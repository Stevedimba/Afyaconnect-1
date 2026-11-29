import { GoogleGenAI, Type } from '@google/genai';
import type { ConsultationStructuredSummary } from '../types/index.ts';

export const TRANSCRIPTION_MODEL = 'gemini-3.5-transcribe';
export const SUMMARY_MODEL = 'gemini-4-hydrogen';

const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB
const MIN_AUDIO_BYTES = 100;

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
  'audio/aac',
]);

export class ConsultationAiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 500, code = 'CONSULTATION_AI_ERROR') {
    super(message);
    this.name = 'ConsultationAiError';
    this.status = status;
    this.code = code;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (
    !apiKey ||
    apiKey === 'YOUR_GEMINI_API_KEY_HERE' ||
    apiKey.toLowerCase().includes('placeholder')
  ) {
    throw new ConsultationAiError(
      'Server GEMINI_API_KEY is not configured. Configure GEMINI_API_KEY in platform secrets to enable audio transcription and clinical note summarization.',
      503,
      'GEMINI_API_KEY_MISSING'
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const status = Number(err?.status || err?.statusCode || 0);
      const rawMsg = String(err?.message || '');
      const isTransient =
        status === 429 ||
        status === 503 ||
        status === 504 ||
        /UNAVAILABLE|high demand|RESOURCE_EXHAUSTED|try again later/i.test(rawMsg);
      if (!isTransient || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt - 1);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

export function validateAndNormalizeAudioPayload(params: {
  audioBase64: unknown;
  mimeType: unknown;
}): { cleanBase64: string; cleanMime: string; sizeBytes: number } {
  const rawMime = String(params.mimeType || '').trim().toLowerCase();
  const cleanMime = rawMime.split(';')[0].trim();

  if (!cleanMime || !ALLOWED_AUDIO_MIMES.has(cleanMime)) {
    throw new ConsultationAiError(
      `Unsupported audio MIME type "${rawMime || 'unknown'}". Supported formats: audio/webm, audio/mp4, audio/mpeg, audio/wav, audio/ogg, audio/flac, audio/aac.`,
      400,
      'INVALID_AUDIO_MIME'
    );
  }

  let rawData = String(params.audioBase64 || '').trim();
  if (!rawData) {
    throw new ConsultationAiError('audio_base64 payload is required.', 400, 'EMPTY_AUDIO_PAYLOAD');
  }

  const dataUrlPrefixMatch = rawData.match(/^data:[^;]+;base64,(.+)$/i);
  if (dataUrlPrefixMatch) {
    rawData = dataUrlPrefixMatch[1].trim();
  }

  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(rawData)) {
    throw new ConsultationAiError('Invalid base64 encoding in audio payload.', 400, 'INVALID_AUDIO_BASE64');
  }

  const cleanBase64 = rawData.replace(/\s+/g, '');
  const buf = Buffer.from(cleanBase64, 'base64');
  if (buf.byteLength < MIN_AUDIO_BYTES) {
    throw new ConsultationAiError(
      'Audio recording is too short or empty. Please record at least a couple of seconds of speech.',
      400,
      'AUDIO_TOO_SHORT'
    );
  }
  if (buf.byteLength > MAX_AUDIO_BYTES) {
    throw new ConsultationAiError(
      `Audio file exceeds maximum allowed size of ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} MB.`,
      413,
      'AUDIO_TOO_LARGE'
    );
  }

  return {
    cleanBase64,
    cleanMime: cleanMime === 'audio/x-m4a' ? 'audio/mp4' : cleanMime === 'audio/mp3' ? 'audio/mpeg' : cleanMime,
    sizeBytes: buf.byteLength,
  };
}

function mapGeminiUpstreamError(err: any, fallbackMessage: string): ConsultationAiError {
  if (err instanceof ConsultationAiError) return err;
  const rawMsg = String(err?.message || err || fallbackMessage);
  const status = Number(err?.status || err?.statusCode || 502);
  if (status === 401 || status === 403 || /api key|permission|unauth/i.test(rawMsg)) {
    return new ConsultationAiError(
      'Gemini API authentication failed. Please verify the server GEMINI_API_KEY configuration.',
      502,
      'GEMINI_AUTH_ERROR'
    );
  }
  if (status === 429 || /quota|rate limit|resource exhausted/i.test(rawMsg)) {
    return new ConsultationAiError(
      'Gemini API rate limit or quota reached. Please wait a moment and try again.',
      429,
      'GEMINI_RATE_LIMIT'
    );
  }
  return new ConsultationAiError(
    `${fallbackMessage}: ${rawMsg.slice(0, 220)}`,
    status >= 400 && status < 600 ? status : 502,
    'GEMINI_UPSTREAM_ERROR'
  );
}

export async function transcribeConsultationAudio(params: {
  audioBase64: string;
  mimeType: string;
  consultationType: 'medical' | 'counselling';
  practitionerDiscipline?: string;
}): Promise<{ transcript: string; model: string; sizeBytes: number; mimeType: string }> {
  const { cleanBase64, cleanMime, sizeBytes } = validateAndNormalizeAudioPayload({
    audioBase64: params.audioBase64,
    mimeType: params.mimeType,
  });

  const ai = getGeminiClient();
  const contextLabel =
    params.consultationType === 'counselling'
      ? 'counselling and mental health therapy consultation'
      : 'clinical medical / pharmacy consultation';

  const prompt = [
    `Transcribe this ${contextLabel} audio accurately verbatim.`,
    'The conversation may include Kenyan English, Kiswahili phrases, medication names, dosages, or clinical/psychological terminology.',
    'Label speaker turns clearly if multiple speakers are distinguishable (e.g., Clinician:, Client: / Patient:), otherwise return clean punctuated verbatim paragraphs.',
    'Do not invent dialogue or add clinical facts not spoken in the recording.',
  ].join(' ');

  try {
    const response = await withTransientRetry(() =>
      ai.models.generateContent({
        model: TRANSCRIPTION_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: cleanBase64,
              },
            },
            { text: prompt },
          ],
        },
      })
    );

    const transcript = (response.text || '').trim();
    if (!transcript) {
      throw new ConsultationAiError(
        'No speech transcript could be extracted from the audio recording. Ensure the microphone was active and speech was audible.',
        422,
        'EMPTY_TRANSCRIPT'
      );
    }

    return {
      transcript,
      model: TRANSCRIPTION_MODEL,
      sizeBytes,
      mimeType: cleanMime,
    };
  } catch (err: any) {
    throw mapGeminiUpstreamError(err, 'Audio transcription failed');
  }
}

export async function generateConsultationSummary(params: {
  transcript: string;
  consultationType: 'medical' | 'counselling';
  patientName?: string;
  practitionerName?: string;
  practitionerDiscipline?: string;
}): Promise<{ summary: ConsultationStructuredSummary; model: string }> {
  const cleanTranscript = String(params.transcript || '').trim();
  if (cleanTranscript.length < 5) {
    throw new ConsultationAiError(
      'Transcript must contain at least 5 characters to generate summary notes.',
      400,
      'TRANSCRIPT_TOO_SHORT'
    );
  }
  if (cleanTranscript.length > 120_000) {
    throw new ConsultationAiError('Transcript exceeds maximum length (120,000 characters).', 400, 'TRANSCRIPT_TOO_LONG');
  }

  const ai = getGeminiClient();
  const isCounselling = params.consultationType === 'counselling';

  const systemGuidance = isCounselling
    ? [
        'You are assisting a licensed counsellor / psychologist in drafting structured session summary notes for consultant review.',
        'Base your draft strictly on the provided consultation transcript. Do NOT fabricate diagnoses, risk events, or statements not present in the transcript.',
        'Populate every field clearly so the counsellor can review and edit before saving to the client profile:',
        '- subject_or_theme: primary session theme/focus (3-10 words).',
        '- chief_complaint: presenting emotional, relational, or psychosocial concern.',
        '- subjective_notes: client narrative, reported stressors, feelings, and triggers.',
        '- objective_findings: observable engagement, mood/affect cues, and key behavioural observations mentioned.',
        '- assessment_diagnosis: therapeutic formulation / clinical impression (use non-diagnostic wording if preliminary).',
        '- plan_and_follow_up: therapeutic interventions used, coping strategies agreed, homework, and next session focus.',
        '- patient_friendly_summary: supportive, clear summary suitable for client continuity of care.',
        '- recommendations: 2-5 concise coping or follow-up action items.',
        '- clinical_summary_text: cohesive structured therapy summary paragraph(s) ready for the counsellor to review and edit.',
        '- risk_level: "low", "moderate", or "high" based strictly on any safeguarding, self-harm, or crisis indicators spoken in the transcript (default "low" if none mentioned).',
      ].join('\n')
    : [
        'You are assisting a licensed healthcare practitioner (doctor / clinician / pharmacist) in drafting structured SOAP consultation summary notes for consultant review.',
        'Base your draft strictly on the provided consultation transcript. Do NOT invent vital signs, lab results, diagnoses, or prescriptions not mentioned in the transcript.',
        'Populate every field clearly so the practitioner can review and edit before saving to the client profile:',
        '- subject_or_theme: concise clinical consultation header (3-10 words).',
        '- chief_complaint: primary reason for encounter / presenting symptoms.',
        '- subjective_notes: Subjective (S) — symptom history, onset, severity, relevant context reported by the patient.',
        '- objective_findings: Objective (O) — observations, vitals, examination or test findings discussed.',
        '- assessment_diagnosis: Assessment (A) — clinical impression or working diagnosis mentioned.',
        '- plan_and_follow_up: Plan (P) — treatment plan, medications/investigations discussed, red-flag warnings, follow-up timeline.',
        '- patient_friendly_summary: clear, plain-language summary and guidance for the patient.',
        '- recommendations: 2-5 concise actionable care recommendations.',
        '- clinical_summary_text: cohesive SOAP-structured clinical note ready for the doctor/clinician to review and edit.',
        '- risk_level: "low", "moderate", or "high" reflecting clinical urgency spoken in the transcript.',
      ].join('\n');

  const userPrompt = [
    systemGuidance,
    '',
    `Consultation Type: ${isCounselling ? 'Counselling / Therapy' : 'Medical / Clinical Consultation'}`,
    params.practitionerName ? `Consultant: ${params.practitionerName}` : '',
    params.practitionerDiscipline ? `Discipline: ${params.practitionerDiscipline}` : '',
    params.patientName ? `Client/Patient Reference: ${params.patientName}` : '',
    '',
    'CONSULTATION TRANSCRIPT:',
    cleanTranscript,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const response = await withTransientRetry(() =>
      ai.models.generateContent({
        model: SUMMARY_MODEL,
        contents: userPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject_or_theme: { type: Type.STRING },
              chief_complaint: { type: Type.STRING },
              subjective_notes: { type: Type.STRING },
              objective_findings: { type: Type.STRING },
              assessment_diagnosis: { type: Type.STRING },
              plan_and_follow_up: { type: Type.STRING },
              patient_friendly_summary: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              clinical_summary_text: { type: Type.STRING },
              risk_level: {
                type: Type.STRING,
                enum: ['low', 'moderate', 'high'],
              },
            },
            required: [
              'subject_or_theme',
              'chief_complaint',
              'subjective_notes',
              'objective_findings',
              'assessment_diagnosis',
              'plan_and_follow_up',
              'patient_friendly_summary',
              'recommendations',
              'clinical_summary_text',
              'risk_level',
            ],
          },
        },
      })
    );

    const rawText = (response.text || '').trim();
    if (!rawText) {
      throw new ConsultationAiError(
        'Summary model returned an empty response. Please retry generating notes.',
        502,
        'EMPTY_SUMMARY_RESPONSE'
      );
    }

    const parsed = JSON.parse(rawText);
    const riskRaw = String(parsed?.risk_level || 'low').toLowerCase();
    const riskLevel: 'low' | 'moderate' | 'high' =
      riskRaw === 'high' ? 'high' : riskRaw === 'moderate' ? 'moderate' : 'low';

    const summary: ConsultationStructuredSummary = {
      subject_or_theme: String(parsed?.subject_or_theme || (isCounselling ? 'Counselling Consultation Summary' : 'Clinical Consultation Summary')).trim(),
      chief_complaint: String(parsed?.chief_complaint || '').trim(),
      subjective_notes: String(parsed?.subjective_notes || '').trim(),
      objective_findings: String(parsed?.objective_findings || '').trim(),
      assessment_diagnosis: String(parsed?.assessment_diagnosis || '').trim(),
      plan_and_follow_up: String(parsed?.plan_and_follow_up || '').trim(),
      patient_friendly_summary: String(parsed?.patient_friendly_summary || '').trim(),
      recommendations: Array.isArray(parsed?.recommendations)
        ? parsed.recommendations.map((x: any) => String(x || '').trim()).filter(Boolean)
        : [],
      clinical_summary_text: String(parsed?.clinical_summary_text || '').trim(),
      risk_level: riskLevel,
    };

    return {
      summary,
      model: SUMMARY_MODEL,
    };
  } catch (err: any) {
    throw mapGeminiUpstreamError(err, 'Summary note generation failed');
  }
}
