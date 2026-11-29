import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../services/api';
import { ConsultationStructuredSummary, ConsultationTranscriptNoteRecord } from '../../types';

export interface ReviewedConsultationDraft {
  consultationType: 'medical' | 'counselling';
  subjectOrTheme: string;
  chiefComplaint: string;
  diagnosisOrFormulation: string;
  summaryNotes: string;
  treatmentOrActionPlan: string;
  patientFriendlySummary: string;
  recommendationsText: string;
  riskLevel: 'low' | 'moderate' | 'high';
  transcript: string;
  aiGeneratedSummary: string;
  aiTranscriptionModel: string;
  aiSummaryModel: string;
  consultantEdited: boolean;
  consultantReviewedAt: string;
  shareWithCareTeam: boolean;
}

interface ConsultationAudioScribePanelProps {
  consultationType: 'medical' | 'counselling';
  facilityId?: string;
  patientId?: string;
  patientName?: string;
  patientPhone?: string;
  appointmentId?: string;
  modality?: string;
  readOnly?: boolean;
  allowDirectSave?: boolean;
  applyButtonLabel?: string;
  onApplyToForm?: (draft: ReviewedConsultationDraft) => void;
  onSavedToProfile?: (note: ConsultationTranscriptNoteRecord, draft: ReviewedConsultationDraft) => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio data.'));
    reader.readAsDataURL(blob);
  });
}

export const ConsultationAudioScribePanel: React.FC<ConsultationAudioScribePanelProps> = ({
  consultationType,
  facilityId,
  patientId,
  patientName,
  patientPhone,
  appointmentId,
  modality,
  readOnly = false,
  allowDirectSave = false,
  applyButtonLabel,
  onApplyToForm,
  onSavedToProfile,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioMime, setAudioMime] = useState<string>('audio/webm');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioFileName, setAudioFileName] = useState<string>('');

  const [transcribing, setTranscribing] = useState(false);
  const [resummarizing, setResummarizing] = useState(false);
  const [savingDirect, setSavingDirect] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Editable draft state for Consultant Review before saving
  const [hasDraft, setHasDraft] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [originalTranscript, setOriginalTranscript] = useState('');
  const [aiGeneratedSummaryText, setAiGeneratedSummaryText] = useState('');
  const [transcriptionModel, setTranscriptionModel] = useState('gemini-3.5-transcribe');
  const [summaryModel, setSummaryModel] = useState('gemini-4-hydrogen');

  const [subjectOrTheme, setSubjectOrTheme] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosisOrFormulation, setDiagnosisOrFormulation] = useState('');
  const [summaryNotes, setSummaryNotes] = useState('');
  const [treatmentOrActionPlan, setTreatmentOrActionPlan] = useState('');
  const [patientFriendlySummary, setPatientFriendlySummary] = useState('');
  const [recommendationsText, setRecommendationsText] = useState('');
  const [riskLevel, setRiskLevel] = useState<'low' | 'moderate' | 'high'>('low');
  const [shareWithCareTeam, setShareWithCareTeam] = useState(true);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [consultantEdited, setConsultantEdited] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
  };

  useEffect(() => {
    return () => {
      cleanupMedia();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const startLevelMeter = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / Math.max(1, dataArray.length);
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Non-fatal if AudioContext is restricted
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Browser microphone recording is unavailable here. Use "Upload Audio Clip" instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chosenMime = pickSupportedRecorderMime();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (audioUrl) URL.revokeObjectURL(audioUrl);
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioMime(finalMime);
        setAudioUrl(url);
        setAudioFileName(`consultation-${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.webm`);
        cleanupMedia();
        setIsRecording(false);
        setIsPaused(false);
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);
      setIsPaused(false);
      setElapsedSec(0);
      startLevelMeter(stream);

      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err: any) {
      cleanupMedia();
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? 'Microphone access was denied. Enable microphone permission in your browser settings or upload a recorded audio clip.'
          : err?.message || 'Unable to access microphone.'
      );
    }
  };

  const handlePauseResume = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setIsPaused(true);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    } else if (rec.state === 'paused') {
      rec.resume();
      setIsPaused(false);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    }
  };

  const handleStopRecording = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanupMedia();
      setIsRecording(false);
      setIsPaused(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('Audio file exceeds the 20 MB limit.');
      return;
    }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(file);
    setAudioBlob(file);
    setAudioMime(file.type || 'audio/mpeg');
    setAudioUrl(url);
    setAudioFileName(file.name);
  };

  const handleClearAudio = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setAudioFileName('');
    setElapsedSec(0);
  };

  const applyStructuredSummary = (s: ConsultationStructuredSummary) => {
    setSubjectOrTheme(s.subject_or_theme || '');
    setChiefComplaint(s.chief_complaint || '');
    setDiagnosisOrFormulation(s.assessment_diagnosis || '');
    const combinedClinical = [
      s.clinical_summary_text,
      s.subjective_notes ? `Subjective: ${s.subjective_notes}` : '',
      s.objective_findings ? `Objective: ${s.objective_findings}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    setSummaryNotes(s.clinical_summary_text || combinedClinical);
    setAiGeneratedSummaryText(s.clinical_summary_text || combinedClinical);
    setTreatmentOrActionPlan(s.plan_and_follow_up || '');
    setPatientFriendlySummary(s.patient_friendly_summary || '');
    setRecommendationsText((s.recommendations || []).join(', '));
    setRiskLevel(s.risk_level || 'low');
    setReviewConfirmed(false);
    setConsultantEdited(false);
  };

  const handleTranscribeAndGenerate = async () => {
    if (!audioBlob) {
      setErrorMsg('Record consultation audio or upload an audio clip first.');
      return;
    }
    setTranscribing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const base64 = await blobToBase64(audioBlob);
      const res = await api.transcribeConsultationAudio({
        audio_base64: base64,
        mime_type: audioMime || 'audio/webm',
        consultation_type: consultationType,
        facility_id: facilityId,
        patient_id: patientId,
        appointment_id: appointmentId,
        patient_name: patientName,
        generate_summary: true,
      });

      setHasDraft(true);
      setTranscript(res.transcript);
      setOriginalTranscript(res.transcript);
      setTranscriptionModel(res.transcription_model);
      if (res.summary_model) setSummaryModel(res.summary_model);
      if (res.summary) {
        applyStructuredSummary(res.summary);
      }
      setStatusMsg(
        'Audio transcribed and draft summary generated. Review and edit the notes below before saving to the client profile.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to transcribe consultation audio.');
    } finally {
      setTranscribing(false);
    }
  };

  const handleRegenerateSummaryFromTranscript = async () => {
    if (transcript.trim().length < 5) {
      setErrorMsg('Transcript must contain at least 5 characters to regenerate summary notes.');
      return;
    }
    setResummarizing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.summarizeConsultationTranscript({
        transcript: transcript.trim(),
        consultation_type: consultationType,
        facility_id: facilityId,
        patient_id: patientId,
        appointment_id: appointmentId,
        patient_name: patientName,
      });
      setSummaryModel(res.summary_model);
      applyStructuredSummary(res.summary);
      setConsultantEdited(true);
      setStatusMsg('Draft summary regenerated from your edited transcript. Confirm review before saving.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to regenerate summary notes.');
    } finally {
      setResummarizing(false);
    }
  };

  const buildDraftPayload = (): ReviewedConsultationDraft => ({
    consultationType,
    subjectOrTheme: subjectOrTheme.trim() || (consultationType === 'counselling' ? 'Counselling Session' : 'Clinical Consultation'),
    chiefComplaint: chiefComplaint.trim(),
    diagnosisOrFormulation: diagnosisOrFormulation.trim(),
    summaryNotes: summaryNotes.trim(),
    treatmentOrActionPlan: treatmentOrActionPlan.trim(),
    patientFriendlySummary: patientFriendlySummary.trim(),
    recommendationsText: recommendationsText.trim(),
    riskLevel,
    transcript: transcript.trim(),
    aiGeneratedSummary: aiGeneratedSummaryText.trim(),
    aiTranscriptionModel: transcriptionModel,
    aiSummaryModel: summaryModel,
    consultantEdited: consultantEdited || transcript.trim() !== originalTranscript.trim() || summaryNotes.trim() !== aiGeneratedSummaryText.trim(),
    consultantReviewedAt: new Date().toISOString(),
    shareWithCareTeam,
  });

  const handleApplyDraft = () => {
    if (!reviewConfirmed) {
      setErrorMsg('Please check the review confirmation box before applying notes.');
      return;
    }
    if (!summaryNotes.trim()) {
      setErrorMsg('Summary notes cannot be empty.');
      return;
    }
    setErrorMsg(null);
    const draft = buildDraftPayload();
    onApplyToForm?.(draft);
    setStatusMsg('Reviewed notes applied to the consultation form. Review final fields and save.');
  };

  const handleDirectSaveToProfile = async () => {
    if (!patientId) {
      setErrorMsg('Select a patient/client before saving directly to their profile.');
      return;
    }
    if (!reviewConfirmed) {
      setErrorMsg('Please check the consultant review confirmation box before saving to the client profile.');
      return;
    }
    if (!summaryNotes.trim()) {
      setErrorMsg('Summary notes cannot be empty.');
      return;
    }
    setSavingDirect(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const draft = buildDraftPayload();
      const res = await api.saveReviewedConsultationNote({
        patient_id: patientId,
        facility_id: facilityId,
        appointment_id: appointmentId,
        consultation_type: consultationType,
        modality,
        subject_or_theme: draft.subjectOrTheme,
        chief_complaint: draft.chiefComplaint || undefined,
        clinical_findings: draft.patientFriendlySummary || undefined,
        diagnosis_summary: draft.diagnosisOrFormulation || undefined,
        treatment_plan: draft.treatmentOrActionPlan || undefined,
        summary_notes: draft.summaryNotes,
        patient_friendly_summary: draft.patientFriendlySummary || undefined,
        recommendations: draft.recommendationsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        risk_assessment_level: draft.riskLevel,
        audio_transcript: draft.transcript || undefined,
        ai_generated_summary: draft.aiGeneratedSummary || undefined,
        ai_transcription_model: draft.aiTranscriptionModel,
        ai_summary_model: draft.aiSummaryModel,
        consultant_reviewed: true,
        consultant_edited: draft.consultantEdited,
        share_with_care_team: draft.shareWithCareTeam,
        patient_name: patientName,
        patient_phone: patientPhone,
      });
      setStatusMsg('Reviewed consultation notes and transcript saved to client clinical history.');
      onSavedToProfile?.(res.note, draft);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save reviewed consultation notes.');
    } finally {
      setSavingDirect(false);
    }
  };

  if (readOnly) return null;

  const isCounselling = consultationType === 'counselling';

  return (
    <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
            <Mic className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {isCounselling
                ? 'Counselling Session Audio Scribe & Summary Draft'
                : 'Consultation Audio Scribe & Clinical Summary Draft'}
            </span>
          </h4>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Record consultation audio to transcribe speech and draft structured notes for your review and editing before saving to the client profile.
          </p>
        </div>
        {isRecording && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-mono font-bold text-[11px] tabular-nums">
            <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
            {isPaused ? 'PAUSED' : 'REC'} {formatDuration(elapsedSec)}
          </span>
        )}
      </div>

      {/* Audio Recorder Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {!isRecording ? (
            <button
              type="button"
              onClick={handleStartRecording}
              className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>{audioBlob ? 'Record New Audio' : 'Start Mic Recording'}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handlePauseResume}
                className="px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isPaused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={handleStopRecording}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Recording</span>
              </button>
            </>
          )}

          {!isRecording && (
            <label className="px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Audio Clip</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          )}

          {audioBlob && !isRecording && (
            <>
              <button
                type="button"
                onClick={handleTranscribeAndGenerate}
                disabled={transcribing}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {transcribing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{transcribing ? 'Transcribing & Summarizing...' : 'Transcribe & Generate Draft Notes'}</span>
              </button>
              <button
                type="button"
                onClick={handleClearAudio}
                disabled={transcribing}
                className="p-2 border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-lg cursor-pointer"
                title="Clear recorded audio"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        {/* Live Audio Input Meter */}
        {isRecording && (
          <div className="space-y-1">
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-100"
                style={{ width: `${Math.max(4, audioLevel)}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Microphone active — speak clearly. Click Stop Recording when finished to review and transcribe.
            </p>
          </div>
        )}

        {/* Audio Playback Preview */}
        {audioUrl && !isRecording && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 shrink-0">
              <FileAudio className="w-3.5 h-3.5 text-emerald-700" />
              <span className="font-mono truncate max-w-[180px]">{audioFileName || 'Recorded clip'}</span>
            </div>
            <audio controls src={audioUrl} className="h-8 flex-1 min-w-0" />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="p-2.5 bg-emerald-100/70 border border-emerald-300 rounded-lg text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Consultant Review & Edit Draft Section */}
      {hasDraft && (
        <div className="bg-white border border-amber-300 rounded-xl p-3.5 space-y-3">
          <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold">Draft Notes — Mandatory Consultant Review &amp; Edit Before Saving</p>
              <p className="text-[11px] text-amber-800">
                Verify clinical accuracy, edit any phrasing, and confirm review below. Nothing is saved to the client profile until you confirm and save.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRegenerateSummaryFromTranscript}
              disabled={resummarizing || transcript.trim().length < 5}
              className="px-2.5 py-1.5 border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {resummarizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Regenerate Summary from Transcript</span>
            </button>
          </div>

          {/* Editable Transcript */}
          <div>
            <label className="block font-semibold text-slate-800 mb-1">
              Consultation Audio Transcript (Editable)
            </label>
            <textarea
              rows={4}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value);
                setConsultantEdited(true);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-sans text-xs leading-relaxed"
              placeholder="Transcribed audio will appear here for consultant verification..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {isCounselling ? 'Session Theme / Focus *' : 'Consultation Subject / Chief Header *'}
              </label>
              <input
                value={subjectOrTheme}
                onChange={(e) => {
                  setSubjectOrTheme(e.target.value);
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {isCounselling ? 'Therapeutic Formulation / Impression' : 'Assessment / Working Diagnosis'}
              </label>
              <input
                value={diagnosisOrFormulation}
                onChange={(e) => {
                  setDiagnosisOrFormulation(e.target.value);
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {!isCounselling && (
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Presenting Complaint</label>
              <input
                value={chiefComplaint}
                onChange={(e) => {
                  setChiefComplaint(e.target.value);
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          )}

          <div>
            <label className="block font-semibold text-slate-800 mb-1">
              {isCounselling
                ? 'Editable Counselling Summary Notes *'
                : 'Editable Clinical Summary Notes (SOAP) *'}
            </label>
            <textarea
              rows={4}
              value={summaryNotes}
              onChange={(e) => {
                setSummaryNotes(e.target.value);
                setConsultantEdited(true);
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {isCounselling ? 'Interventions & Next Session Plan' : 'Treatment Plan & Follow-Up'}
              </label>
              <textarea
                rows={2}
                value={treatmentOrActionPlan}
                onChange={(e) => {
                  setTreatmentOrActionPlan(e.target.value);
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Client / Patient Summary
              </label>
              <textarea
                rows={2}
                value={patientFriendlySummary}
                onChange={(e) => {
                  setPatientFriendlySummary(e.target.value);
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Recommendations (comma-separated)
              </label>
              <input
                value={recommendationsText}
                onChange={(e) => {
                  setRecommendationsText(e.target.value);
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                {isCounselling ? 'Safeguarding / Risk Level' : 'Clinical Urgency / Risk Level'}
              </label>
              <select
                value={riskLevel}
                onChange={(e) => {
                  setRiskLevel(e.target.value as 'low' | 'moderate' | 'high');
                  setConsultantEdited(true);
                }}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="flex items-start gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={shareWithCareTeam}
                onChange={(e) => setShareWithCareTeam(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                Include in client&apos;s shared clinical history accessible to other authorized healthcare professionals.
              </span>
            </label>

            <label className="flex items-start gap-2 cursor-pointer font-semibold text-slate-900">
              <input
                type="checkbox"
                checked={reviewConfirmed}
                onChange={(e) => setReviewConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I confirm I have reviewed and edited this consultation transcript and summary notes for accuracy before saving.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {onApplyToForm && (
              <button
                type="button"
                onClick={handleApplyDraft}
                disabled={!reviewConfirmed}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-45"
              >
                {applyButtonLabel || 'Apply Reviewed Notes to Form'}
              </button>
            )}
            {allowDirectSave && patientId && (
              <button
                type="button"
                onClick={handleDirectSaveToProfile}
                disabled={!reviewConfirmed || savingDirect}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                {savingDirect ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{savingDirect ? 'Saving...' : 'Save Reviewed Note to Client Profile'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
