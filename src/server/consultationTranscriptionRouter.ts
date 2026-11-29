import crypto from 'crypto';
import express, { Request, Response } from 'express';
import {
  CentreClinicalRecord,
  CentreCounsellingRecord,
  ClinicalConsultationNote,
  ConsultationTranscriptNoteRecord,
  UserSession,
} from '../types/index.ts';
import { storageManager } from './storage.ts';
import { centreRbacEngine } from './rbac/CentreRbacEngine.ts';
import {
  ConsultationAiError,
  generateConsultationSummary,
  SUMMARY_MODEL,
  TRANSCRIPTION_MODEL,
  transcribeConsultationAudio,
} from './geminiConsultationAi.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const consultationTranscriptionRouter = express.Router();

const BLOCKED_ROLES = new Set([
  'patient',
  'courier',
  'superadmin',
  'group_ceo',
  'receptionist',
  'centre_admin',
  'centre_owner',
  'centre_finance_officer',
  'corporate_account_manager',
  'billing',
]);

const CLINICAL_CENTRE_ROLES = new Set([
  'professional',
  'clinical_director',
  'clinical_counselling_manager',
  'intake_counsellor',
  'intake_officer',
]);

const PHARMACY_CLINICAL_ROLES = new Set(['pharmacist', 'pharmTech', 'assistant', 'admin']);

function resolveReqUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = storageManager.getState();
  const authHeader = req.headers['authorization'] as string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const tokenUser = db.users.find((u) => token.includes(u.id) || (u as any).session_token === token);
    if (tokenUser) return tokenUser;
  }
  const reqUserId = req.headers['x-user-id'] as string | undefined;
  if (reqUserId) {
    return db.users.find((u) => u.id === reqUserId);
  }
  return undefined;
}

function normalizePhone(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) return digits;
  if (digits.startsWith('0') && digits.length >= 10) return `254${digits.slice(1)}`;
  if (digits.length === 9) return `254${digits}`;
  return digits;
}

function ensureTranscriptNotesCollection() {
  const db = centreRbacEngine.ensureRbacCollections();
  if (!db.consultationTranscriptNotes) db.consultationTranscriptNotes = [];
  if (!db.centreClinicalRecords) db.centreClinicalRecords = [];
  if (!db.centreCounsellingRecords) db.centreCounsellingRecords = [];
  if (!db.consultationAppointments) db.consultationAppointments = [];
  if (!db.consultationSessions) db.consultationSessions = [];
  if (!db.customerProfiles) db.customerProfiles = [];
  if (!db.patients) db.patients = [];
  if (!db.auditLogs) db.auditLogs = [];
  return db;
}

function authorizeClinicalActor(params: {
  req: AuthedReq;
  res: Response;
  facilityId?: string;
  consultationType: 'medical' | 'counselling';
  patientId?: string;
  appointmentId?: string;
  action: 'READ' | 'CREATE';
}): {
  user: UserSession;
  facilityId: string;
  facilityName: string;
  discipline: string;
  regNumber?: string;
  isMentalHealthAuthorised: boolean;
} | null {
  const { req, res, consultationType, patientId, appointmentId, action } = params;
  const user = resolveReqUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.status !== 'active') {
    res.status(403).json({ error: 'User account is inactive.' });
    return null;
  }
  if (BLOCKED_ROLES.has(user.role)) {
    res.status(403).json({
      error: 'Clinical Confidentiality Enforced: Only authorized treating doctors, counsellors, and clinical professionals may access consultation audio transcription and clinical history.',
      code: 'CLINICAL_TRANSCRIPTION_ACCESS_DENIED',
    });
    return null;
  }

  const db = ensureTranscriptNotesCollection();
  const targetFacilityId = params.facilityId || user.pharmacy_id;
  const facility = db.pharmacies.find((p) => p.id === targetFacilityId);
  const facilityType = facility?.facility_type || 'pharmacy';
  const myProf = db.professionals.find(
    (p) =>
      p.facility_id === targetFacilityId &&
      (p.user_id === user.id || (user.email && p.email?.toLowerCase() === user.email.toLowerCase()))
  );

  // If this is a pharmacy tenant, allow pharmacists/pharmacy clinical staff for medical/MTM reviews
  if (facilityType === 'pharmacy' && PHARMACY_CLINICAL_ROLES.has(user.role)) {
    if (user.pharmacy_id !== targetFacilityId && !(user.assigned_facility_ids || []).includes(targetFacilityId)) {
      res.status(403).json({ error: 'Cross-tenant clinical access denied.' });
      return null;
    }
    return {
      user,
      facilityId: targetFacilityId,
      facilityName: facility?.name || 'Pharmacy Practice',
      discipline: myProf?.category_name || (user.role === 'pharmacist' ? 'Pharmacist' : 'Clinical Pharmacy Staff'),
      regNumber: myProf?.registration_number,
      isMentalHealthAuthorised: false,
    };
  }

  // Professional centre / Clinic / Counselling Centre: enforce CentreRbacEngine
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, targetFacilityId);
  if (!resolved.ok) {
    res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
    return null;
  }

  const roleCode = resolved.context.role_code;
  if (!CLINICAL_CENTRE_ROLES.has(roleCode)) {
    res.status(403).json({
      error: `Clinical Confidentiality Enforced: Role "${resolved.context.role_display_name}" is not authorized for consultation transcription or notes.`,
      code: 'CLINICAL_TRANSCRIPTION_ROLE_DENIED',
    });
    return null;
  }

  const permCategory =
    action === 'READ'
      ? 'patient_records'
      : consultationType === 'counselling'
        ? 'counselling_therapy'
        : 'clinical_consultations';

  // Intake roles can transcribe during intake assessment when counselling_therapy is restricted to counsellors,
  // or check clinical_consultations/patient_records. Try primary category, fallback to patient_records UPDATE/READ for intake roles.
  let auth = centreRbacEngine.authorize({
    user,
    facilityId: targetFacilityId,
    category: permCategory,
    action,
    target: { patient_id: patientId, appointment_id: appointmentId },
  });

  if (!auth.allowed && (roleCode === 'intake_counsellor' || roleCode === 'intake_officer')) {
    auth = centreRbacEngine.authorize({
      user,
      facilityId: targetFacilityId,
      category: 'patient_records',
      action: action === 'CREATE' ? 'UPDATE' : 'READ',
      target: { patient_id: patientId, appointment_id: appointmentId },
    });
  }

  // If a doctor/medical practitioner is viewing cross-professional history, they have patient_records READ
  if (!auth.allowed) {
    res.status(auth.status).json({ error: auth.error, code: auth.code });
    return null;
  }

  const discipline =
    myProf?.category_name ||
    resolved.context.practitioner_subtype ||
    resolved.context.role_display_name ||
    'Healthcare Professional';

  const isMentalHealthAuthorised =
    roleCode === 'clinical_director' ||
    roleCode === 'clinical_counselling_manager' ||
    roleCode === 'intake_counsellor' ||
    /psycholog|counsell|mental|therap/i.test(discipline);

  return {
    user,
    facilityId: targetFacilityId,
    facilityName: resolved.facility.name,
    discipline,
    regNumber: myProf?.registration_number,
    isMentalHealthAuthorised,
  };
}

export function resolveCanonicalPatientIdentity(
  db: ReturnType<typeof ensureTranscriptNotesCollection>,
  rawPatientId: string,
  facilityId?: string
) {
  const reg = db.centrePatientRegistrations.find(
    (r) =>
      (r.id === rawPatientId || r.customer_id === rawPatientId) &&
      (!facilityId || r.facility_id === facilityId)
  ) || db.centrePatientRegistrations.find((r) => r.id === rawPatientId || r.customer_id === rawPatientId);

  const cust = (db.customerProfiles || []).find(
    (c) =>
      c.id === rawPatientId ||
      c.user_id === rawPatientId ||
      (reg?.customer_id && (c.id === reg.customer_id || c.user_id === reg.customer_id)) ||
      (reg?.phone && normalizePhone(c.phone) && normalizePhone(c.phone) === normalizePhone(reg.phone))
  );

  const pharmPatient = db.patients.find(
    (p) =>
      p.id === rawPatientId ||
      (cust?.phone && normalizePhone(p.phone) && normalizePhone(p.phone) === normalizePhone(cust.phone)) ||
      (reg?.phone && normalizePhone(p.phone) && normalizePhone(p.phone) === normalizePhone(reg.phone))
  );

  const apptMatch = db.consultationAppointments.find(
    (a) =>
      a.customer_id === rawPatientId ||
      (cust && a.customer_id === cust.id) ||
      (reg?.customer_id && a.customer_id === reg.customer_id)
  );

  const primaryPhone = reg?.phone || cust?.phone || pharmPatient?.phone || apptMatch?.customer_phone || '';
  const normPhone = normalizePhone(primaryPhone);
  const primaryEmail = (reg?.email || cust?.email || pharmPatient?.email || apptMatch?.customer_email || '')
    .trim()
    .toLowerCase();

  // Collect ALL IDs representing this person across centre registrations, customer profiles, and pharmacy records
  const allMatchingRegs = db.centrePatientRegistrations.filter(
    (r) =>
      r.id === rawPatientId ||
      (cust && (r.customer_id === cust.id || r.customer_id === cust.user_id)) ||
      (normPhone && normalizePhone(r.phone) === normPhone) ||
      (primaryEmail && r.email?.toLowerCase() === primaryEmail)
  );
  const allMatchingPharmPatients = db.patients.filter(
    (p) =>
      p.id === rawPatientId ||
      (normPhone && normalizePhone(p.phone) === normPhone) ||
      (primaryEmail && p.email?.toLowerCase() === primaryEmail)
  );

  const matchIds = new Set<string>(
    [
      rawPatientId,
      reg?.id,
      reg?.customer_id,
      cust?.id,
      cust?.user_id,
      pharmPatient?.id,
      apptMatch?.customer_id,
      ...allMatchingRegs.flatMap((r) => [r.id, r.customer_id]),
      ...allMatchingPharmPatients.map((p) => p.id),
    ].filter((v): v is string => Boolean(v))
  );

  return {
    canonicalCustomerId: cust?.id || reg?.customer_id || apptMatch?.customer_id,
    primaryRegId: reg?.id,
    primaryPharmPatientId: pharmPatient?.id,
    fullName: reg?.full_name || cust?.full_name || pharmPatient?.name || apptMatch?.customer_name || 'Client',
    phone: primaryPhone,
    email: primaryEmail || undefined,
    normPhone,
    matchIds,
    reg,
    cust,
    pharmPatient,
  };
}

// ============================================================================
// 1. TRANSCRIBE CONSULTATION AUDIO (gemini-3.5-transcribe + optional gemini-4-hydrogen summary)
//    Returns draft output for Consultant Review & Editing — NEVER auto-saves!
// ============================================================================
consultationTranscriptionRouter.post('/api/consultations/ai/transcribe', async (req: AuthedReq, res: Response) => {
  const {
    audio_base64,
    mime_type,
    consultation_type = 'medical',
    facility_id,
    patient_id,
    appointment_id,
    patient_name,
    generate_summary = true,
  } = req.body || {};

  const consultType: 'medical' | 'counselling' =
    consultation_type === 'counselling' ? 'counselling' : 'medical';

  const actor = authorizeClinicalActor({
    req,
    res,
    facilityId: facility_id,
    consultationType: consultType,
    patientId: patient_id,
    appointmentId: appointment_id,
    action: 'CREATE',
  });
  if (!actor) return;

  try {
    const transcription = await transcribeConsultationAudio({
      audioBase64: audio_base64,
      mimeType: mime_type,
      consultationType: consultType,
      practitionerDiscipline: actor.discipline,
    });

    let summaryPayload = null;
    if (generate_summary !== false) {
      const sumRes = await generateConsultationSummary({
        transcript: transcription.transcript,
        consultationType: consultType,
        patientName: patient_name ? String(patient_name).trim() : undefined,
        practitionerName: actor.user.name,
        practitionerDiscipline: actor.discipline,
      });
      summaryPayload = sumRes.summary;
    }

    const db = ensureTranscriptNotesCollection();
    db.auditLogs.unshift({
      id: `audit-tx-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      pharmacy_id: actor.facilityId,
      user_id: actor.user.id,
      user_name: actor.user.name,
      user_role: actor.user.role,
      event: 'CONSULTATION_AUDIO_TRANSCRIBED',
      severity: 'info',
      details: `${actor.user.name} (${actor.discipline}) transcribed ${consultType} consultation audio (${transcription.sizeBytes} bytes) via ${TRANSCRIPTION_MODEL} for consultant review.`,
      timestamp: new Date().toISOString(),
      ip_address: req.ip || '0.0.0.0',
    });
    storageManager.scheduleSave();

    return res.json({
      success: true,
      reviewed_required: true,
      persisted: false,
      transcript: transcription.transcript,
      summary: summaryPayload,
      transcription_model: TRANSCRIPTION_MODEL,
      summary_model: summaryPayload ? SUMMARY_MODEL : undefined,
      audio_size_bytes: transcription.sizeBytes,
      audio_mime_type: transcription.mimeType,
    });
  } catch (err: any) {
    if (err instanceof ConsultationAiError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    return res.status(500).json({ error: err?.message || 'Failed to process consultation audio.' });
  }
});

// ============================================================================
// 2. GENERATE / RE-GENERATE DRAFT SUMMARY FROM EDITED TRANSCRIPT (gemini-4-hydrogen)
//    Returns draft summary for Consultant Review & Editing — NEVER auto-saves!
// ============================================================================
consultationTranscriptionRouter.post('/api/consultations/ai/summarize', async (req: AuthedReq, res: Response) => {
  const {
    transcript,
    consultation_type = 'medical',
    facility_id,
    patient_id,
    appointment_id,
    patient_name,
  } = req.body || {};

  const consultType: 'medical' | 'counselling' =
    consultation_type === 'counselling' ? 'counselling' : 'medical';

  const actor = authorizeClinicalActor({
    req,
    res,
    facilityId: facility_id,
    consultationType: consultType,
    patientId: patient_id,
    appointmentId: appointment_id,
    action: 'CREATE',
  });
  if (!actor) return;

  try {
    const sumRes = await generateConsultationSummary({
      transcript,
      consultationType: consultType,
      patientName: patient_name ? String(patient_name).trim() : undefined,
      practitionerName: actor.user.name,
      practitionerDiscipline: actor.discipline,
    });

    return res.json({
      success: true,
      reviewed_required: true,
      persisted: false,
      summary: sumRes.summary,
      summary_model: sumRes.model,
    });
  } catch (err: any) {
    if (err instanceof ConsultationAiError) {
      return res.status(err.status).json({ error: err.message, code: err.code });
    }
    return res.status(500).json({ error: err?.message || 'Failed to generate consultation summary.' });
  }
});

// ============================================================================
// 3. SAVE CONSULTANT-REVIEWED & EDITED TRANSCRIPT + SUMMARY TO CLIENT PROFILE
//    Makes saved consultation part of client history accessible to other professionals
// ============================================================================
consultationTranscriptionRouter.post('/api/consultations/notes/save', (req: AuthedReq, res: Response) => {
  const {
    patient_id,
    facility_id,
    appointment_id,
    consultation_type = 'medical',
    modality,
    subject_or_theme,
    chief_complaint,
    clinical_findings,
    diagnosis_summary,
    treatment_plan,
    summary_notes,
    patient_friendly_summary,
    recommendations,
    risk_assessment_level = 'low',
    follow_up_date,
    audio_transcript,
    ai_generated_summary,
    ai_transcription_model,
    ai_summary_model,
    consultant_reviewed,
    consultant_edited = true,
    share_with_care_team = true,
    patient_name,
    patient_phone,
  } = req.body || {};

  const consultType: 'medical' | 'counselling' =
    consultation_type === 'counselling' ? 'counselling' : 'medical';

  if (consultant_reviewed !== true) {
    return res.status(400).json({
      error: 'Consultant Review Required: Please review and edit the summary notes and confirm review before saving to the client profile.',
      code: 'CONSULTANT_REVIEW_REQUIRED',
    });
  }

  if (!patient_id || !String(patient_id).trim()) {
    return res.status(400).json({ error: 'patient_id is required to save consultation notes to the client profile.' });
  }

  const cleanSummary = String(summary_notes || '').trim();
  const cleanSubject = String(subject_or_theme || chief_complaint || '').trim();
  if (cleanSummary.length < 5 || !cleanSubject) {
    return res.status(400).json({
      error: 'subject_or_theme and summary_notes (minimum 5 characters) are required.',
    });
  }

  const actor = authorizeClinicalActor({
    req,
    res,
    facilityId: facility_id,
    consultationType: consultType,
    patientId: String(patient_id).trim(),
    appointmentId: appointment_id,
    action: 'CREATE',
  });
  if (!actor) return;

  const db = ensureTranscriptNotesCollection();
  const identity = resolveCanonicalPatientIdentity(db, String(patient_id).trim(), actor.facilityId);
  const now = new Date().toISOString();
  const cleanRisk: 'low' | 'moderate' | 'high' =
    risk_assessment_level === 'high' ? 'high' : risk_assessment_level === 'moderate' ? 'moderate' : 'low';

  const noteId = `ctn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  let linkedRecordId: string | undefined;

  // 1) Mirror into CentreClinicalRecord or CentreCounsellingRecord when inside a facility registration
  if (consultType === 'counselling' && identity.primaryRegId) {
    const counsellingRec: CentreCounsellingRecord = {
      id: `ccoun-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: actor.facilityId,
      patient_id: identity.primaryRegId,
      patient_name: patient_name ? String(patient_name).trim() : identity.fullName,
      appointment_id,
      clinician_id: actor.user.id,
      clinician_name: actor.user.name,
      clinician_subtype: actor.discipline as any,
      modality: (modality as any) || 'individual_therapy',
      session_number:
        db.centreCounsellingRecords.filter(
          (c) => c.facility_id === actor.facilityId && identity.matchIds.has(c.patient_id)
        ).length + 1,
      session_theme: cleanSubject,
      confidential_therapy_notes: cleanSummary,
      risk_assessment_level: cleanRisk,
      next_session_date: follow_up_date || undefined,
      audio_transcript: audio_transcript ? String(audio_transcript).trim() : undefined,
      ai_generated_summary: ai_generated_summary ? String(ai_generated_summary).trim() : undefined,
      ai_transcription_model: ai_transcription_model || (audio_transcript ? TRANSCRIPTION_MODEL : undefined),
      ai_summary_model: ai_summary_model || (ai_generated_summary ? SUMMARY_MODEL : undefined),
      consultant_reviewed_at: now,
      consultant_edited: Boolean(consultant_edited),
      share_with_care_team: Boolean(share_with_care_team),
      created_at: now,
      updated_at: now,
    };
    db.centreCounsellingRecords.unshift(counsellingRec);
    linkedRecordId = counsellingRec.id;
  } else if (consultType === 'medical' && identity.primaryRegId) {
    const clinRec: CentreClinicalRecord = {
      id: `clin-rec-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: actor.facilityId,
      patient_id: identity.primaryRegId,
      patient_name: patient_name ? String(patient_name).trim() : identity.fullName,
      appointment_id,
      practitioner_id: actor.user.id,
      practitioner_name: actor.user.name,
      practitioner_subtype: actor.discipline as any,
      record_type: 'consultation',
      chief_complaint: String(chief_complaint || cleanSubject).trim(),
      clinical_findings: String(clinical_findings || patient_friendly_summary || cleanSummary).trim(),
      diagnosis_summary: String(diagnosis_summary || cleanSubject).trim(),
      confidential_clinical_notes: cleanSummary,
      treatment_plan: String(treatment_plan || patient_friendly_summary || 'Follow consultation recommendations').trim(),
      follow_up_date: follow_up_date || undefined,
      is_locked: true,
      completed_at: now,
      addenda: [],
      audio_transcript: audio_transcript ? String(audio_transcript).trim() : undefined,
      ai_generated_summary: ai_generated_summary ? String(ai_generated_summary).trim() : undefined,
      ai_transcription_model: ai_transcription_model || (audio_transcript ? TRANSCRIPTION_MODEL : undefined),
      ai_summary_model: ai_summary_model || (ai_generated_summary ? SUMMARY_MODEL : undefined),
      consultant_reviewed_at: now,
      consultant_edited: Boolean(consultant_edited),
      created_at: now,
      updated_at: now,
    };
    db.centreClinicalRecords.unshift(clinRec);
    linkedRecordId = clinRec.id;
  }

  // 2) Mirror into PatientRecord.clinical_notes if a pharmacy patient profile matches
  if (identity.pharmPatient) {
    identity.pharmPatient.clinical_notes = identity.pharmPatient.clinical_notes || [];
    const soapNote: ClinicalConsultationNote = {
      id: `note-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      patient_id: identity.pharmPatient.id,
      pharmacy_id: actor.facilityId,
      author_id: actor.user.id,
      author_name: actor.user.name,
      author_role: actor.user.role,
      author_discipline: actor.discipline,
      facility_name: actor.facilityName,
      created_at: now,
      note_type: consultType === 'counselling' ? 'adherence_counseling' : 'consultation',
      subject: cleanSubject,
      content: cleanSummary,
      plan: treatment_plan ? String(treatment_plan).trim() : patient_friendly_summary ? String(patient_friendly_summary).trim() : undefined,
      audio_transcript: audio_transcript ? String(audio_transcript).trim() : undefined,
      ai_generated_summary: ai_generated_summary ? String(ai_generated_summary).trim() : undefined,
      ai_transcription_model: ai_transcription_model || (audio_transcript ? TRANSCRIPTION_MODEL : undefined),
      ai_summary_model: ai_summary_model || (ai_generated_summary ? SUMMARY_MODEL : undefined),
      consultant_reviewed_at: now,
      consultant_edited: Boolean(consultant_edited),
      consultation_discipline: consultType,
    };
    identity.pharmPatient.clinical_notes.unshift(soapNote);
    linkedRecordId = linkedRecordId || soapNote.id;
  }

  // 3) Update active ConsultationSessionRecord if appointment_id is linked and not locked
  if (appointment_id) {
    const session = db.consultationSessions.find((s) => s.appointment_id === appointment_id);
    if (session && !session.is_locked) {
      session.confidential_clinical_notes = cleanSummary;
      if (patient_friendly_summary) session.customer_summary = String(patient_friendly_summary).trim();
      if (diagnosis_summary) session.diagnosis_summary = String(diagnosis_summary).trim();
      if (treatment_plan) session.treatment_plan = String(treatment_plan).trim();
      if (Array.isArray(recommendations)) session.recommendations = recommendations.map((x: any) => String(x).trim()).filter(Boolean);
      session.audio_transcript = audio_transcript ? String(audio_transcript).trim() : session.audio_transcript;
      session.ai_generated_summary = ai_generated_summary ? String(ai_generated_summary).trim() : session.ai_generated_summary;
      session.ai_transcription_model = ai_transcription_model || session.ai_transcription_model;
      session.ai_summary_model = ai_summary_model || session.ai_summary_model;
      session.consultant_reviewed_at = now;
      session.consultant_edited = Boolean(consultant_edited);
      session.updated_at = now;
    }
  }

  // 4) Persist canonical cross-professional ConsultationTranscriptNoteRecord
  const savedNote: ConsultationTranscriptNoteRecord = {
    id: noteId,
    patient_id: String(patient_id).trim(),
    customer_id: identity.canonicalCustomerId,
    patient_reg_id: identity.primaryRegId,
    patient_name: patient_name ? String(patient_name).trim() : identity.fullName,
    patient_phone: patient_phone ? String(patient_phone).trim() : identity.phone || undefined,
    facility_id: actor.facilityId,
    facility_name: actor.facilityName,
    appointment_id: appointment_id || undefined,
    consultation_type: consultType,
    modality: modality || undefined,
    author_id: actor.user.id,
    author_name: actor.user.name,
    author_role: actor.user.role,
    author_discipline: actor.discipline,
    author_reg_number: actor.regNumber,
    subject_or_theme: cleanSubject,
    chief_complaint: chief_complaint ? String(chief_complaint).trim() : undefined,
    clinical_findings: clinical_findings ? String(clinical_findings).trim() : undefined,
    diagnosis_summary: diagnosis_summary ? String(diagnosis_summary).trim() : undefined,
    treatment_plan: treatment_plan ? String(treatment_plan).trim() : undefined,
    summary_notes: cleanSummary,
    patient_friendly_summary: patient_friendly_summary ? String(patient_friendly_summary).trim() : undefined,
    recommendations: Array.isArray(recommendations)
      ? recommendations.map((x: any) => String(x).trim()).filter(Boolean)
      : undefined,
    risk_assessment_level: cleanRisk,
    follow_up_date: follow_up_date || undefined,
    audio_transcript: audio_transcript ? String(audio_transcript).trim() : undefined,
    ai_generated_summary: ai_generated_summary ? String(ai_generated_summary).trim() : undefined,
    ai_transcription_model: ai_transcription_model || (audio_transcript ? TRANSCRIPTION_MODEL : undefined),
    ai_summary_model: ai_summary_model || (ai_generated_summary ? SUMMARY_MODEL : undefined),
    consultant_reviewed: true,
    consultant_reviewed_at: now,
    consultant_edited: Boolean(consultant_edited),
    share_with_care_team: Boolean(share_with_care_team),
    linked_record_id: linkedRecordId,
    created_at: now,
    updated_at: now,
  };

  (db.consultationTranscriptNotes = db.consultationTranscriptNotes || []).unshift(savedNote);

  db.auditLogs.unshift({
    id: `audit-save-cn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    pharmacy_id: actor.facilityId,
    user_id: actor.user.id,
    user_name: actor.user.name,
    user_role: actor.user.role,
    event: 'CONSULTATION_NOTE_REVIEWED_AND_SAVED',
    severity: 'info',
    details: `${actor.user.name} (${actor.discipline}) reviewed and saved ${consultType} consultation note "${cleanSubject}" to client profile (${savedNote.patient_name}).`,
    timestamp: now,
    ip_address: req.ip || '0.0.0.0',
  });

  storageManager.saveImmediate();
  return res.status(201).json({ success: true, note: savedNote });
});

// ============================================================================
// 4. CROSS-PROFESSIONAL CLIENT CONSULTATION HISTORY
//    Accessible to authorized healthcare professionals caring for the client
// ============================================================================
export function buildSharedClientConsultationHistory(params: {
  db: ReturnType<typeof ensureTranscriptNotesCollection>;
  rawPatientId: string;
  requestingUser: UserSession;
  requestingFacilityId: string;
  isMentalHealthAuthorised: boolean;
}) {
  const { db, rawPatientId, requestingFacilityId, isMentalHealthAuthorised } = params;
  const identity = resolveCanonicalPatientIdentity(db, rawPatientId, requestingFacilityId);

  const matchesRecordPatient = (pid?: string, cid?: string, phone?: string) => {
    if (pid && identity.matchIds.has(pid)) return true;
    if (cid && identity.matchIds.has(cid)) return true;
    if (identity.normPhone && phone && normalizePhone(phone) === identity.normPhone) return true;
    return false;
  };

  const facilityNameMap = new Map(db.pharmacies.map((p) => [p.id, p.name]));
  const items: Array<{
    id: string;
    source: string;
    consultation_type: 'medical' | 'counselling';
    facility_id: string;
    facility_name: string;
    author_name: string;
    author_discipline: string;
    author_reg_number?: string;
    subject_or_theme: string;
    chief_complaint?: string;
    diagnosis_summary?: string;
    treatment_plan?: string;
    summary_notes: string;
    patient_friendly_summary?: string;
    recommendations?: string[];
    risk_assessment_level?: string;
    follow_up_date?: string;
    audio_transcript?: string;
    ai_transcription_model?: string;
    ai_summary_model?: string;
    consultant_reviewed: boolean;
    consultant_reviewed_at?: string;
    consultant_edited?: boolean;
    restricted_to_mental_health?: boolean;
    created_at: string;
  }> = [];

  const seenLinkedIds = new Set<string>();

  for (const n of db.consultationTranscriptNotes || []) {
    if (!matchesRecordPatient(n.patient_id, n.customer_id, n.patient_phone) && !matchesRecordPatient(n.patient_reg_id)) {
      continue;
    }
    const restricted = n.consultation_type === 'counselling' && n.share_with_care_team === false && !isMentalHealthAuthorised;
    if (n.linked_record_id) seenLinkedIds.add(n.linked_record_id);
    items.push({
      id: n.id,
      source: 'consultation_transcript_note',
      consultation_type: n.consultation_type,
      facility_id: n.facility_id,
      facility_name: n.facility_name || facilityNameMap.get(n.facility_id) || 'AfyaConnect Facility',
      author_name: n.author_name,
      author_discipline: n.author_discipline,
      author_reg_number: n.author_reg_number,
      subject_or_theme: n.subject_or_theme,
      chief_complaint: restricted ? undefined : n.chief_complaint,
      diagnosis_summary: restricted ? undefined : n.diagnosis_summary,
      treatment_plan: restricted ? undefined : n.treatment_plan,
      summary_notes: restricted
        ? 'Confidential counselling note marked private by the treating therapist.'
        : n.summary_notes,
      patient_friendly_summary: restricted ? undefined : n.patient_friendly_summary,
      recommendations: restricted ? undefined : n.recommendations,
      risk_assessment_level: n.risk_assessment_level,
      follow_up_date: n.follow_up_date,
      audio_transcript: restricted ? undefined : n.audio_transcript,
      ai_transcription_model: n.ai_transcription_model,
      ai_summary_model: n.ai_summary_model,
      consultant_reviewed: n.consultant_reviewed,
      consultant_reviewed_at: n.consultant_reviewed_at,
      consultant_edited: n.consultant_edited,
      restricted_to_mental_health: restricted,
      created_at: n.created_at,
    });
  }

  for (const r of db.centreClinicalRecords || []) {
    if (seenLinkedIds.has(r.id)) continue;
    if (!matchesRecordPatient(r.patient_id)) continue;
    items.push({
      id: r.id,
      source: 'centre_clinical_record',
      consultation_type: 'medical',
      facility_id: r.facility_id,
      facility_name: facilityNameMap.get(r.facility_id) || 'Clinical Facility',
      author_name: r.practitioner_name,
      author_discipline: r.practitioner_subtype || 'Medical Practitioner',
      subject_or_theme: r.diagnosis_summary || r.chief_complaint,
      chief_complaint: r.chief_complaint,
      diagnosis_summary: r.diagnosis_summary,
      treatment_plan: r.treatment_plan,
      summary_notes: r.confidential_clinical_notes || r.clinical_findings,
      patient_friendly_summary: r.clinical_findings,
      follow_up_date: r.follow_up_date,
      audio_transcript: r.audio_transcript,
      ai_transcription_model: r.ai_transcription_model,
      ai_summary_model: r.ai_summary_model,
      consultant_reviewed: Boolean(r.consultant_reviewed_at || r.is_locked),
      consultant_reviewed_at: r.consultant_reviewed_at || r.completed_at,
      consultant_edited: r.consultant_edited,
      created_at: r.created_at,
    });
  }

  for (const c of db.centreCounsellingRecords || []) {
    if (seenLinkedIds.has(c.id)) continue;
    if (!matchesRecordPatient(c.patient_id)) continue;
    const canSeeNarrative = c.share_with_care_team !== false || isMentalHealthAuthorised;
    items.push({
      id: c.id,
      source: 'centre_counselling_record',
      consultation_type: 'counselling',
      facility_id: c.facility_id,
      facility_name: facilityNameMap.get(c.facility_id) || 'Counselling Centre',
      author_name: c.clinician_name,
      author_discipline: c.clinician_subtype || 'Counsellor / Psychologist',
      subject_or_theme: c.session_theme,
      summary_notes: canSeeNarrative
        ? c.confidential_therapy_notes
        : 'Confidential counselling session recorded (restricted to mental health care team).',
      risk_assessment_level: c.risk_assessment_level,
      follow_up_date: c.next_session_date,
      audio_transcript: canSeeNarrative ? c.audio_transcript : undefined,
      ai_transcription_model: c.ai_transcription_model,
      ai_summary_model: c.ai_summary_model,
      consultant_reviewed: Boolean(c.consultant_reviewed_at || true),
      consultant_reviewed_at: c.consultant_reviewed_at || c.created_at,
      consultant_edited: c.consultant_edited,
      restricted_to_mental_health: !canSeeNarrative,
      created_at: c.created_at,
    });
  }

  for (const p of db.patients || []) {
    if (!matchesRecordPatient(p.id, undefined, p.phone)) continue;
    for (const note of p.clinical_notes || []) {
      if (seenLinkedIds.has(note.id)) continue;
      items.push({
        id: note.id,
        source: 'pharmacy_clinical_note',
        consultation_type: note.consultation_discipline || (note.note_type === 'adherence_counseling' ? 'counselling' : 'medical'),
        facility_id: note.pharmacy_id,
        facility_name: note.facility_name || facilityNameMap.get(note.pharmacy_id) || 'Pharmacy Practice',
        author_name: note.author_name,
        author_discipline: note.author_discipline || note.author_role,
        subject_or_theme: note.subject,
        treatment_plan: note.plan,
        summary_notes: note.content,
        audio_transcript: note.audio_transcript,
        ai_transcription_model: note.ai_transcription_model,
        ai_summary_model: note.ai_summary_model,
        consultant_reviewed: Boolean(note.consultant_reviewed_at || true),
        consultant_reviewed_at: note.consultant_reviewed_at || note.created_at,
        consultant_edited: note.consultant_edited,
        created_at: note.created_at,
      });
    }
  }

  items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return {
    patient_summary: {
      id: rawPatientId,
      full_name: identity.fullName,
      phone: identity.phone || undefined,
      email: identity.email,
    },
    records: items,
  };
}

consultationTranscriptionRouter.get('/api/consultations/patients/:patientId/history', (req: AuthedReq, res: Response) => {
  const facilityId = (req.query.facility_id as string | undefined) || undefined;
  const actor = authorizeClinicalActor({
    req,
    res,
    facilityId,
    consultationType: 'medical',
    patientId: req.params.patientId,
    action: 'READ',
  });
  if (!actor) return;

  const db = ensureTranscriptNotesCollection();
  const data = buildSharedClientConsultationHistory({
    db,
    rawPatientId: req.params.patientId,
    requestingUser: actor.user,
    requestingFacilityId: actor.facilityId,
    isMentalHealthAuthorised: actor.isMentalHealthAuthorised,
  });

  db.auditLogs.unshift({
    id: `audit-hist-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    pharmacy_id: actor.facilityId,
    user_id: actor.user.id,
    user_name: actor.user.name,
    user_role: actor.user.role,
    event: 'CROSS_PROFESSIONAL_HISTORY_VIEWED',
    severity: 'info',
    details: `${actor.user.name} (${actor.discipline}) viewed shared client consultation history for ${data.patient_summary.full_name} (${data.records.length} record(s)).`,
    timestamp: new Date().toISOString(),
    ip_address: req.ip || '0.0.0.0',
  });
  storageManager.scheduleSave();

  return res.json({
    read_only: true,
    ...data,
  });
});
