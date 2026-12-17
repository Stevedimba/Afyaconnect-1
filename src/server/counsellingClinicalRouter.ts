import express, { Request, Response } from 'express';
import {
  ConsultationMode,
  CounsellingClientPreferenceRecord,
  CounsellingClinicalNoteRecord,
  CounsellingPhysicalStatus,
  CounsellingRiskLevel,
  CounsellingScreeningRecord,
  CounsellingScreeningToolName,
  CounsellingSessionType,
  CounsellorAllocationRecord,
  CounsellorDutyRosterRecord,
  CounsellorDutyStatus,
  Role,
  UserSession,
} from '../types/index.ts';
import { storageManager } from './storage.ts';
import { supabaseRepository } from './supabaseRepository.ts';
import { centreRbacEngine } from './rbac/CentreRbacEngine.ts';
import { dispatchNotification } from './notifications/notificationEngine.ts';
import { buildBrandedClinicalSummaryPdf } from './clinicalIntakeTriageRouter.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const counsellingClinicalRouter = express.Router();

// ============================================================================
// CONSTANTS & CATALOGUES (§6.1, §6.4, §6.7, §7.4)
// ============================================================================

export const COUNSELLING_SESSION_TYPES: CounsellingSessionType[] = [
  'Initial counselling assessment',
  'Individual counselling',
  'Couple counselling',
  'Family counselling',
  'Group counselling',
  'Psychological assessment',
  'Follow-up counselling',
  'Crisis intervention',
  'Psychosocial support',
];

export const COUNSELLING_INTERVENTION_CATALOGUE = [
  'Supportive counselling',
  'Cognitive Behavioural Therapy',
  'Solution-Focused Brief Therapy',
  'Motivational Interviewing',
  'Psychoeducation',
  'Stress management',
  'Grief counselling',
  'Trauma-informed support',
  'Relationship counselling',
  'Family counselling',
  'Emotional regulation',
  'Behavioural activation',
  'Relaxation techniques',
  'Coping skills',
  'Crisis intervention',
  'Specialist referral',
] as const;

export const COUNSELLING_SPECIALISATIONS = [
  'Anxiety and stress',
  'Depression support',
  'Trauma-informed counselling',
  'Grief and bereavement',
  'Relationship counselling',
  'Marriage counselling',
  'Family counselling',
  'Adolescent and youth counselling',
  "Women's mental health support",
  "Men's mental health support",
  'GBV psychosocial support',
  'Substance use support',
  'Workplace stress',
  'Parenting support',
  'General psychosocial support',
] as const;

const COUNSELLOR_SUBTYPES = new Set([
  'Counsellor',
  'Psychologist',
  'Doctor',
  'Nurse',
  'Clinical Officer',
]);

async function resolveReqUserAsync(req: AuthedReq): Promise<UserSession | undefined> {
  if (req.user) return req.user;
  const db = centreRbacEngine.ensureRbacCollections();
  const auth = req.headers['authorization'] as string | undefined;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const u = db.users.find((x) => token.includes(x.id) || (x as any).session_token === token);
    if (u) {
      req.user = u;
      return u;
    }
  }
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) {
    const u = db.users.find((x) => x.id === uid);
    if (u) {
      req.user = u;
      return u;
    }
  }

  const supaToken = (req.headers['x-supabase-token'] as string | undefined)?.trim();
  const candidateJwt =
    supaToken || (auth && auth.startsWith('Bearer ') && auth.length > 40 ? auth.slice(7).trim() : undefined);
  if (!candidateJwt || !supabaseRepository.isConfigured()) return undefined;

  try {
    const verified = await supabaseRepository.verifyAccessToken(candidateJwt);
    if (!verified.ok || !verified.userId) return undefined;
    const existing =
      db.users.find((u) => u.id === verified.userId) ||
      (verified.email
        ? db.users.find((u) => u.email && u.email.trim().toLowerCase() === verified.email!.trim().toLowerCase())
        : undefined);
    if (existing) {
      req.user = existing;
      return existing;
    }
    const profileRes = await supabaseRepository.getProfileById(verified.userId, candidateJwt);
    const pRow = profileRes.row;
    const reqFacId = (req.params?.facilityId || req.headers['x-pharmacy-id'] || '') as string;
    const emailLower = String(pRow?.email || verified.email || '').trim().toLowerCase();
    const rawRole = String(pRow?.role || '').trim().toLowerCase();
    const resolvedRole: Role =
      rawRole === 'pharmacy_admin' || rawRole === 'facility' || rawRole === 'facility_admin' || rawRole === 'owner'
        ? 'admin'
        : ((pRow?.role as Role) || ((req.headers['x-user-role'] as Role) || 'centre_admin'));

    const hydrated: UserSession = {
      id: verified.userId,
      pharmacy_id: String(pRow?.facility_id || reqFacId || 'all').trim(),
      name:
        [pRow?.first_name, pRow?.last_name].filter(Boolean).join(' ').trim() ||
        String(pRow?.full_name || '').trim() ||
        (emailLower ? emailLower.split('@')[0] : 'Facility User'),
      email: emailLower,
      phone: String(pRow?.phone || '').trim(),
      role: resolvedRole,
      status: 'active',
      mfa_enabled: false,
    };
    req.user = hydrated;
    return hydrated;
  } catch {
    return undefined;
  }
}

function getClientMeta(req: Request) {
  return {
    ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1',
    deviceInfo: String(req.headers['user-agent'] || 'Unknown Client').slice(0, 120),
  };
}

function isNonClinicalRole(roleCode?: string): boolean {
  return [
    'receptionist',
    'centre_admin',
    'centre_owner',
    'admin',
    'centre_finance_officer',
    'customer_care_officer',
    'corporate_account_manager',
    'reports_compliance_officer',
  ].includes(roleCode || '');
}

function canReadPrivateCounsellingRecord(
  note: CounsellingClinicalNoteRecord,
  user: UserSession,
  roleCode: string
): boolean {
  if (isNonClinicalRole(roleCode)) return false;
  if (['clinical_counselling_manager', 'clinical_director'].includes(roleCode)) return true;
  if (note.counsellor_id === user.id) return true;
  // Also allow if practitioner profile maps to current user and matches counsellor_id
  const db = centreRbacEngine.ensureRbacCollections();
  const prof = db.professionals.find((p) => p.user_id === user.id && p.facility_id === note.facility_id);
  if (prof && (note.counsellor_id === prof.id || note.counsellor_id === user.id)) return true;
  // Prevent unrelated counsellors / non-counselling staff from reading private client therapy notes
  return false;
}

function scoreScreeningTool(
  tool: CounsellingScreeningToolName,
  responses: Array<{ item_index: number; question: string; score: number; answer_label?: string }>
): { totalScore: number; band: string; maxPossible: number } {
  const numericScores = responses.map((r) => Number(r.score || 0)).filter((n) => !Number.isNaN(n) && n >= 0);
  const sum = numericScores.reduce((acc, v) => acc + v, 0);

  if (tool === 'PHQ-9') {
    let band = 'Minimal depression symptoms (0-4)';
    if (sum >= 20) band = 'Severe depressive symptom severity (20-27)';
    else if (sum >= 15) band = 'Moderately severe depressive symptom severity (15-19)';
    else if (sum >= 10) band = 'Moderate depressive symptom severity (10-14)';
    else if (sum >= 5) band = 'Mild depressive symptom severity (5-9)';
    return { totalScore: sum, band: `${band} — Advisory screening score only, NOT a psychiatric diagnosis.`, maxPossible: 27 };
  }

  if (tool === 'GAD-7') {
    let band = 'Minimal anxiety symptoms (0-4)';
    if (sum >= 15) band = 'Severe anxiety symptom severity (15-21)';
    else if (sum >= 10) band = 'Moderate anxiety symptom severity (10-14)';
    else if (sum >= 5) band = 'Mild anxiety symptom severity (5-9)';
    return { totalScore: sum, band: `${band} — Advisory screening score only, NOT a psychiatric diagnosis.`, maxPossible: 21 };
  }

  if (tool === 'WHO-5') {
    // WHO-5 raw score 0-25, percentage = raw * 4 (0-100)
    const percentage = Math.min(100, sum * 4);
    const band =
      percentage <= 28
        ? `Low well-being index (${percentage}%, raw ${sum}/25) — Further clinical discussion recommended.`
        : percentage <= 50
        ? `Reduced well-being index (${percentage}%, raw ${sum}/25) — Monitor supportive care.`
        : `Moderate-to-high well-being index (${percentage}%, raw ${sum}/25).`;
    return { totalScore: percentage, band: `${band} — Advisory well-being index only, NOT a diagnosis.`, maxPossible: 100 };
  }

  // PCL-5 (0-80)
  const band =
    sum >= 33
      ? `Elevated post-traumatic stress symptom screen (${sum}/80, >=33 provisional threshold)`
      : `Below provisional screening cut-off (${sum}/80)`;
  return { totalScore: sum, band: `${band} — Advisory trauma symptom screen only, NOT a formal diagnosis.`, maxPossible: 80 };
}

// ============================================================================
// 1. COUNSELLING CLINICAL NOTES & STRUCTURED WORKFLOW (§6.1 - §6.10, §12, §13)
// ============================================================================

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/counselling-notes',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({
        error: 'Receptionists and non-clinical administrators cannot read confidential counselling clinical records.',
        code: 'COUNSELLING_CONFIDENTIALITY_BLOCKED',
      });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const { client_id } = req.query as { client_id?: string };
    const visibleNotes = (db.counsellingClinicalNotes || []).filter((n) => {
      if (n.facility_id !== facilityId) return false;
      if (client_id && n.client_id !== client_id) return false;
      return canReadPrivateCounsellingRecord(n, user!, auth.context.role_code);
    });

    res.json({
      notes: visibleNotes,
      session_types: COUNSELLING_SESSION_TYPES,
      intervention_catalogue: COUNSELLING_INTERVENTION_CATALOGUE,
    });
  }
);

counsellingClinicalRouter.post(
  '/api/centre/:facilityId/counselling-notes',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'CREATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Only authorised counselling clinicians may document clinical counselling sessions.' });
    }

    const body = req.body || {};
    const {
      client_id,
      appointment_id,
      session_date_time,
      session_number = 1,
      consultation_channel = 'physical',
      session_duration_minutes = 50,
      referral_source,
      session_type = 'Individual counselling',
      note_category = 'initial_assessment',
      initial_assessment,
      mental_status_observations,
      screening_ids,
      formulation,
      smart_goals,
      interventions_applied,
      progress_note,
      closure_discharge,
      channel_adaptation,
      private_process_notes,
      approved_client_facing_plan,
      submit_status = 'draft',
    } = body;

    if (!client_id) {
      return res.status(400).json({ error: 'client_id is required to save a counselling clinical record.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const client = db.centrePatientRegistrations.find(
      (p) => p.id === client_id && p.facility_id === facilityId && p.patient_status !== 'merged'
    );
    if (!client) return res.status(404).json({ error: 'Client record not found in this facility.' });

    const channel = String(consultation_channel).toLowerCase() as ConsultationMode;
    // §6.3 Rule: Do not record appearance as observed during a phone consultation!
    if (channel === 'phone' && mental_status_observations?.appearance && String(mental_status_observations.appearance).trim() !== '') {
      return res.status(400).json({
        error: 'Visual appearance cannot be recorded as an observation during a phone consultation (§6.3).',
        code: 'PHONE_APPEARANCE_DISALLOWED',
      });
    }

    // §6.7 Rule: Validate interventions against approved catalogue and scope
    if (Array.isArray(interventions_applied) && interventions_applied.length > 0) {
      const subtype = auth.context.practitioner_subtype || 'Counsellor';
      if (!COUNSELLOR_SUBTYPES.has(subtype) && !['clinical_counselling_manager', 'clinical_director', 'intake_counsellor', 'intake_officer'].includes(auth.context.role_code)) {
        return res.status(403).json({
          error: 'Recorded intervention is outside the user professional scope and competence (§6.7).',
          code: 'INTERVENTION_SCOPE_VIOLATION',
        });
      }
      const allowedSet = new Set<string>(COUNSELLING_INTERVENTION_CATALOGUE);
      const invalid = interventions_applied.filter((i: string) => !allowedSet.has(i));
      if (invalid.length > 0) {
        return res.status(400).json({ error: `Unsupported interventions not in facility catalogue: ${invalid.join(', ')}` });
      }
    }

    const sanitizedMse = mental_status_observations
      ? {
          ...mental_status_observations,
          ...(channel === 'phone' ? { appearance: undefined } : {}),
        }
      : undefined;

    const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
    const now = new Date().toISOString();
    const docStatus = submit_status === 'signed' ? 'signed' : submit_status === 'pending_signoff' ? 'pending_signoff' : 'draft';

    const note: CounsellingClinicalNoteRecord = {
      id: `cnote-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      client_id: client.id,
      client_name: client.full_name,
      counsellor_id: myProf?.id || user!.id,
      counsellor_name: myProf?.full_name || user!.name,
      professional_designation: myProf?.category_name || auth.context.practitioner_subtype || auth.context.role_display_name,
      appointment_id: appointment_id || undefined,
      encounter_reference: `CNS-${new Date().getFullYear()}-${String((db.counsellingClinicalNotes?.length || 0) + 1).padStart(4, '0')}`,
      session_date_time: session_date_time || now,
      session_number: Number(session_number || 1),
      consultation_channel: channel,
      session_duration_minutes: Number(session_duration_minutes || 50),
      referral_source: referral_source ? String(referral_source) : undefined,
      session_type: session_type as CounsellingSessionType,
      note_category,
      initial_assessment: initial_assessment || undefined,
      mental_status_observations: sanitizedMse,
      screening_ids: Array.isArray(screening_ids) ? screening_ids : [],
      formulation: formulation || undefined,
      smart_goals: Array.isArray(smart_goals) ? smart_goals : [],
      interventions_applied: Array.isArray(interventions_applied) ? interventions_applied : [],
      progress_note: progress_note || undefined,
      closure_discharge: closure_discharge || undefined,
      channel_adaptation: channel_adaptation || undefined,
      private_process_notes: private_process_notes ? String(private_process_notes) : undefined,
      approved_client_facing_plan: approved_client_facing_plan ? String(approved_client_facing_plan) : undefined,
      document_status: docStatus,
      signed_at: docStatus === 'signed' ? now : undefined,
      signed_by_id: docStatus === 'signed' ? user!.id : undefined,
      signed_by_name: docStatus === 'signed' ? user!.name : undefined,
      addenda: [],
      created_at: now,
      updated_at: now,
    };

    db.counsellingClinicalNotes = db.counsellingClinicalNotes || [];
    db.counsellingClinicalNotes.unshift(note);

    // Update linked physical counselling check-in status to In Session or Completed
    if (appointment_id || client_id) {
      const activeChk = (db.patientCheckIns || []).find(
        (c) =>
          c.facility_id === facilityId &&
          c.service_track === 'counselling' &&
          ((appointment_id && c.appointment_id === appointment_id) || c.patient_id === client_id) &&
          !['Completed', 'Cancelled', 'No-show'].includes(c.operational_status)
      );
      if (activeChk) {
        const nextStatus: CounsellingPhysicalStatus = docStatus === 'signed' ? 'Completed' : 'In Session';
        activeChk.status_history.push({
          from_status: activeChk.operational_status,
          to_status: nextStatus,
          changed_by_id: user!.id,
          changed_by_name: user!.name,
          reason: `Counselling note recorded (${note.encounter_reference})`,
          timestamp: now,
        });
        activeChk.operational_status = nextStatus;
        activeChk.updated_at = now;
      }
    }

    storageManager.saveImmediate();
    res.status(201).json({ success: true, note });
  }
);

counsellingClinicalRouter.put(
  '/api/centre/:facilityId/counselling-notes/:noteId',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Only authorised counselling clinicians may edit draft counselling notes.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling clinical note not found.' });
    if (!canReadPrivateCounsellingRecord(note, user!, auth.context.role_code)) {
      return res.status(403).json({ error: 'You are not authorised to modify another counsellor private note.' });
    }

    // §12 Rule: Signed notes are immutable
    if (note.document_status === 'signed' || note.document_status === 'amended_addendum') {
      return res.status(409).json({
        error: 'Signed counselling notes are immutable. Submit an addendum to record corrections.',
        code: 'SIGNED_COUNSELLING_NOTE_IMMUTABLE',
      });
    }

    const patch = req.body || {};
    if (note.consultation_channel === 'phone' && patch.mental_status_observations?.appearance) {
      return res.status(400).json({ error: 'Appearance cannot be recorded for phone consultations (§6.3).' });
    }

    const editableKeys: Array<keyof CounsellingClinicalNoteRecord> = [
      'initial_assessment',
      'mental_status_observations',
      'formulation',
      'smart_goals',
      'interventions_applied',
      'progress_note',
      'closure_discharge',
      'channel_adaptation',
      'private_process_notes',
      'approved_client_facing_plan',
      'document_status',
    ];
    for (const k of editableKeys) {
      if (patch[k] !== undefined && k !== 'document_status') {
        (note as any)[k] = patch[k];
      }
    }
    if (patch.document_status === 'pending_signoff') {
      note.document_status = 'pending_signoff';
    }
    note.updated_at = new Date().toISOString();
    storageManager.saveImmediate();

    res.json({ success: true, note });
  }
);

counsellingClinicalRouter.post(
  '/api/centre/:facilityId/counselling-notes/:noteId/sign',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Receptionists and non-clinical staff cannot sign clinical counselling notes.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling clinical note not found.' });
    if (note.document_status === 'signed' || note.document_status === 'amended_addendum') {
      return res.status(409).json({ error: 'Counselling clinical note is already signed.' });
    }

    const now = new Date().toISOString();
    note.document_status = 'signed';
    note.signed_at = now;
    note.signed_by_id = user!.id;
    note.signed_by_name = user!.name;
    note.updated_at = now;
    storageManager.saveImmediate();

    res.json({ success: true, note });
  }
);

counsellingClinicalRouter.post(
  '/api/centre/:facilityId/counselling-notes/:noteId/addenda',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Only authorised counselling clinicians may append addenda.' });
    }

    const { reason, addendum_text } = req.body || {};
    if (!reason || !addendum_text) {
      return res.status(400).json({ error: 'Addendum reason and text are required.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling clinical note not found.' });

    const now = new Date().toISOString();
    note.addenda = note.addenda || [];
    note.addenda.push({
      id: `cadd-${Date.now()}`,
      record_id: note.id,
      facility_id: facilityId,
      appointment_id: note.appointment_id,
      reason_for_correction: String(reason).trim(),
      addendum_text: String(addendum_text).trim(),
      author_id: user!.id,
      author_name: user!.name,
      author_role: auth.context.role_display_name,
      created_at: now,
    });
    note.document_status = 'amended_addendum';
    note.updated_at = now;
    storageManager.saveImmediate();

    res.status(201).json({ success: true, note });
  }
);

// ============================================================================
// 2. SCREENING TOOLS (PHQ-9, GAD-7, WHO-5, PCL-5) (§6.4)
// ============================================================================

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/counselling-screenings',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Receptionists and non-clinical admins cannot view detailed mental health screening responses.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const { client_id } = req.query as { client_id?: string };
    const screenings = (db.counsellingScreenings || []).filter(
      (s) => s.facility_id === facilityId && (!client_id || s.client_id === client_id)
    );
    res.json({ screenings });
  }
);

counsellingClinicalRouter.post(
  '/api/centre/:facilityId/counselling-screenings',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'CREATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Only authorised clinicians may administer mental health screenings.' });
    }

    const {
      client_id,
      session_note_id,
      appointment_id,
      tool_name,
      tool_version = 'Standard Validated',
      administration_date,
      responses,
      practitioner_comments,
      recommended_action,
      follow_up_assessment_date,
    } = req.body || {};

    if (!client_id || !['PHQ-9', 'GAD-7', 'WHO-5', 'PCL-5'].includes(tool_name) || !Array.isArray(responses) || responses.length === 0) {
      return res.status(400).json({ error: 'client_id, valid tool_name (PHQ-9/GAD-7/WHO-5/PCL-5), and responses are required.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const client = db.centrePatientRegistrations.find((p) => p.id === client_id && p.facility_id === facilityId);
    if (!client) return res.status(404).json({ error: 'Client not found in this facility.' });

    const scored = scoreScreeningTool(tool_name as CounsellingScreeningToolName, responses);
    const now = new Date().toISOString();

    const record: CounsellingScreeningRecord = {
      id: `scr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      client_id: client.id,
      client_name: client.full_name,
      session_note_id: session_note_id || undefined,
      appointment_id: appointment_id || undefined,
      tool_name: tool_name as CounsellingScreeningToolName,
      tool_version,
      administration_date: administration_date || now.slice(0, 10),
      responses: responses.map((r: any, idx: number) => ({
        item_index: Number(r.item_index ?? idx + 1),
        question: String(r.question || `Item ${idx + 1}`),
        score: Number(r.score || 0),
        answer_label: r.answer_label ? String(r.answer_label) : undefined,
      })),
      total_score: scored.totalScore,
      interpretation_band: scored.band,
      practitioner_comments: practitioner_comments ? String(practitioner_comments) : undefined,
      recommended_action: recommended_action ? String(recommended_action) : undefined,
      follow_up_assessment_date: follow_up_assessment_date || undefined,
      is_automated_diagnosis: false, // STRICT GUARDRAIL §6.4
      administered_by_id: user!.id,
      administered_by_name: user!.name,
      created_at: now,
    };

    db.counsellingScreenings = db.counsellingScreenings || [];
    db.counsellingScreenings.unshift(record);

    if (session_note_id) {
      const note = (db.counsellingClinicalNotes || []).find((n) => n.id === session_note_id && n.facility_id === facilityId);
      if (note) {
        note.screening_ids = Array.from(new Set([...(note.screening_ids || []), record.id]));
      }
    }

    storageManager.saveImmediate();
    res.status(201).json({
      success: true,
      screening: record,
      advisory_notice: 'Screening tools support human clinical judgement and never generate an automated psychiatric diagnosis.',
    });
  }
);

// ============================================================================
// 3. MENTAL HEALTH RISK & SAFEGUARDING ESCALATION (§6.5)
// ============================================================================

counsellingClinicalRouter.post(
  '/api/centre/:facilityId/counselling-notes/:noteId/risk-assessment',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Only authorised human clinicians may determine mental health risk and safeguarding.' });
    }

    const body = req.body || {};
    const { risk_classification } = body;
    const allowedRisks: CounsellingRiskLevel[] = [
      'No immediate risk identified',
      'Low',
      'Moderate',
      'High',
      'Imminent',
      'Further assessment required',
    ];
    if (!allowedRisks.includes(risk_classification)) {
      return res.status(400).json({ error: 'Valid human-assigned risk_classification is required.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling clinical note not found.' });

    const now = new Date().toISOString();
    const isHighOrImminent = risk_classification === 'High' || risk_classification === 'Imminent';

    let supervisorUser = db.users.find(
      (u) => u.pharmacy_id === facilityId && ['clinical_counselling_manager', 'clinical_director'].includes(u.role)
    );
    if (!supervisorUser && body.supervisor_notified_id) {
      supervisorUser = db.users.find((u) => u.id === body.supervisor_notified_id && u.pharmacy_id === facilityId);
    }

    note.risk_safeguarding = {
      suicidal_thoughts: body.suicidal_thoughts,
      self_harm_thoughts_or_behaviours: body.self_harm_thoughts_or_behaviours,
      previous_suicide_attempts: body.previous_suicide_attempts,
      intent: body.intent,
      plan: body.plan,
      access_to_means: body.access_to_means,
      harm_to_others: body.harm_to_others,
      abuse_or_violence: body.abuse_or_violence,
      gbv_concerns: body.gbv_concerns,
      child_or_vulnerable_adult_safeguarding: body.child_or_vulnerable_adult_safeguarding,
      severe_psychological_distress: body.severe_psychological_distress,
      substance_related_risks: body.substance_related_risks,
      immediate_safety_concerns: body.immediate_safety_concerns,
      protective_factors: body.protective_factors,
      risk_classification,
      assessed_by_human_id: user!.id,
      assessed_by_human_name: user!.name,
      assessed_at: now,
      escalation_actions: body.escalation_actions,
      safety_plan_created: Boolean(body.safety_plan_created),
      referral_details: body.referral_details,
      supervisor_notified_id: isHighOrImminent ? (supervisorUser?.id || body.supervisor_notified_id || user!.id) : undefined,
      supervisor_notified_name: isHighOrImminent ? (supervisorUser?.name || 'Clinical Supervisor / Lead') : undefined,
      supervisor_notified_at: isHighOrImminent ? now : undefined,
      follow_up_arrangements: body.follow_up_arrangements,
    };
    note.updated_at = now;

    if (isHighOrImminent) {
      // Minimal alert to linked check-in WITHOUT exposing sensitive risk/GBV/suicide narratives (§6.5)
      const activeChk = (db.patientCheckIns || []).find(
        (c) =>
          c.facility_id === facilityId &&
          c.service_track === 'counselling' &&
          c.patient_id === note.client_id &&
          !['Completed', 'Cancelled'].includes(c.operational_status)
      );
      if (activeChk) {
        activeChk.minimal_reception_instruction = 'Urgent clinician/supervisor assistance required.';
        activeChk.emergency_override_active = true;
        activeChk.updated_at = now;
      }

      const supervisorIds = db.users
        .filter((u) => u.pharmacy_id === facilityId && ['clinical_counselling_manager', 'clinical_director'].includes(u.role))
        .map((u) => u.id);
      supervisorIds.forEach((uid) => {
        dispatchNotification({
          event_key: 'counselling_safeguarding_escalation',
          category: 'urgent',
          module_category: 'Consultations',
          priority: 'urgent',
          recipient_user_id: uid,
          recipient_role: 'clinical_counselling_manager',
          pharmacy_id: facilityId,
          related_entity_type: 'patient',
          related_entity_id: note.client_id,
          title: `Urgent Counselling Risk Escalation (${risk_classification}) · ${note.encounter_reference}`,
          message: `Urgent clinician/supervisor assistance required for ${note.client_name}. Open restricted clinical safeguarding portal for details.`,
          target_tab: 'counselling:clinical_notes',
          action_label: 'Open Safeguarding Escalation',
        });
      });
    }

    storageManager.saveImmediate();
    res.json({
      success: true,
      risk_safeguarding: note.risk_safeguarding,
      human_led_escalation_triggered: isHighOrImminent,
    });
  }
);

// ============================================================================
// 4. COUNSELLOR PREFERENCES, PROFILES, DUTY ROSTER & 8-LEVEL ALLOCATION (§7)
// ============================================================================

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/counselling/preferences/:clientId',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, clientId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'appointments',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const pref = (db.counsellingClientPreferences || []).find(
      (p) => p.facility_id === facilityId && p.client_id === clientId
    );
    res.json({ preference: pref || null, specialisations: COUNSELLING_SPECIALISATIONS });
  }
);

counsellingClinicalRouter.put(
  '/api/centre/:facilityId/counselling/preferences/:clientId',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, clientId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'appointments',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const client = db.centrePatientRegistrations.find((p) => p.id === clientId && p.facility_id === facilityId);
    if (!client) return res.status(404).json({ error: 'Client not found in this facility.' });

    const body = req.body || {};
    const prefProf = body.preferred_counsellor_id
      ? db.professionals.find((p) => p.id === body.preferred_counsellor_id && p.facility_id === facilityId)
      : undefined;
    const now = new Date().toISOString();

    db.counsellingClientPreferences = db.counsellingClientPreferences || [];
    let existing = db.counsellingClientPreferences.find(
      (p) => p.facility_id === facilityId && p.client_id === client.id
    );

    const nextRecord: CounsellingClientPreferenceRecord = {
      id: existing?.id || `cpref-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      client_id: client.id,
      client_name: client.full_name,
      selection_mode: body.selection_mode || existing?.selection_mode || 'no_preference',
      preferred_counsellor_id: prefProf?.id ?? body.preferred_counsellor_id ?? existing?.preferred_counsellor_id,
      preferred_counsellor_name: prefProf?.full_name ?? body.preferred_counsellor_name ?? existing?.preferred_counsellor_name,
      previous_counsellor_id: body.previous_counsellor_id ?? existing?.previous_counsellor_id,
      preferred_gender: body.preferred_gender || existing?.preferred_gender || 'No preference',
      preferred_age_bracket: body.preferred_age_bracket || existing?.preferred_age_bracket || 'No preference',
      preferred_languages: Array.isArray(body.preferred_languages)
        ? body.preferred_languages
        : existing?.preferred_languages || ['English'],
      specialisations: Array.isArray(body.specialisations) ? body.specialisations : existing?.specialisations || [],
      optional_preferences: body.optional_preferences ?? existing?.optional_preferences,
      updated_by_id: user!.id,
      updated_by_name: user!.name,
      updated_at: now,
    };

    if (existing) {
      Object.assign(existing, nextRecord);
    } else {
      db.counsellingClientPreferences.unshift(nextRecord);
    }
    storageManager.saveImmediate();

    res.json({ success: true, preference: nextRecord });
  }
);

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/counselling/roster',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'appointments',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const rosters = (db.counsellorDutyRosters || []).filter((r) => r.facility_id === facilityId);
    const eligiblePractitioners = (db.professionals || []).filter(
      (p) =>
        p.facility_id === facilityId &&
        ['Counsellor', 'Psychologist', 'Doctor', 'Clinical Officer', 'Nurse'].includes(p.category_name)
    );

    res.json({
      rosters,
      practitioners: eligiblePractitioners.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        category_name: p.category_name,
        specializations: p.specializations,
        qualifications: p.qualifications,
        registration_number: p.registration_number,
        languages: p.languages || ['English'],
        photo_url: p.photo_url,
        consultation_modes: {
          physical: p.physical_enabled,
          video: p.video_enabled,
          phone: p.phone_enabled,
          chat: p.chat_enabled,
        },
        verification_status: p.verification_status,
      })),
    });
  }
);

counsellingClinicalRouter.put(
  '/api/centre/:facilityId/counselling/roster',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'appointments',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const body = req.body || {};
    const { counsellor_id } = body;
    if (!counsellor_id) {
      return res.status(400).json({ error: 'counsellor_id is required to update duty roster.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const prof = (db.professionals || []).find((p) => p.id === counsellor_id && p.facility_id === facilityId);
    if (!prof) return res.status(404).json({ error: 'Counsellor profile not found in this facility.' });

    const validStatuses: CounsellorDutyStatus[] = [
      'On Duty',
      'Available',
      'In Session',
      'On Break',
      'Unavailable',
      'Off Duty',
      'On Leave',
    ];
    if (body.duty_status && !validStatuses.includes(body.duty_status)) {
      return res.status(400).json({ error: `Invalid duty_status. Allowed: ${validStatuses.join(', ')}` });
    }

    const now = new Date().toISOString();
    db.counsellorDutyRosters = db.counsellorDutyRosters || [];
    let existing = db.counsellorDutyRosters.find(
      (r) => r.facility_id === facilityId && r.counsellor_id === prof.id
    );

    const nextRoster: CounsellorDutyRosterRecord = {
      id: existing?.id || `roster-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      counsellor_id: prof.id,
      counsellor_name: prof.full_name,
      professional_designation: prof.category_name,
      gender: body.gender ?? existing?.gender,
      age_bracket: body.age_bracket ?? existing?.age_bracket,
      languages: Array.isArray(body.languages) ? body.languages : existing?.languages || prof.languages || ['English'],
      specialisations: Array.isArray(body.specialisations) ? body.specialisations : existing?.specialisations || prof.specializations || [],
      qualifications: body.qualifications ?? existing?.qualifications ?? (prof.qualifications || []).join(', '),
      registration_number: prof.registration_number,
      years_experience: prof.years_experience,
      photo_url: prof.photo_url,
      working_days: Array.isArray(body.working_days) ? body.working_days : existing?.working_days || [1, 2, 3, 4, 5],
      working_hours_start: body.working_hours_start || existing?.working_hours_start || '08:00',
      working_hours_end: body.working_hours_end || existing?.working_hours_end || '17:00',
      available_slots: Array.isArray(body.available_slots) ? body.available_slots : existing?.available_slots || [],
      break_windows: Array.isArray(body.break_windows) ? body.break_windows : existing?.break_windows || [],
      leave_dates: Array.isArray(body.leave_dates) ? body.leave_dates : existing?.leave_dates || [],
      max_daily_sessions: Number(body.max_daily_sessions ?? existing?.max_daily_sessions ?? 8),
      current_daily_sessions: Number(body.current_daily_sessions ?? existing?.current_daily_sessions ?? 0),
      channel_availability: body.channel_availability || existing?.channel_availability || {
        physical: true,
        video: true,
        phone: true,
        chat: true,
      },
      duty_status: (body.duty_status || existing?.duty_status || 'Available') as CounsellorDutyStatus,
      updated_at: now,
    };

    if (existing) Object.assign(existing, nextRoster);
    else db.counsellorDutyRosters.unshift(nextRoster);
    storageManager.saveImmediate();

    res.json({ success: true, roster: nextRoster });
  }
);

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/counselling/reception-dashboard',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'appointments',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const todayIso = new Date().toISOString().slice(0, 10);
    const appts = (db.consultationAppointments || []).filter(
      (a) =>
        a.facility_id === facilityId &&
        (String(a.service_name || '').toLowerCase().includes('counsell') ||
          String(a.professional_category || '').toLowerCase().includes('counsell') ||
          String(a.professional_category || '').toLowerCase().includes('psycholog'))
    );
    const checkins = (db.patientCheckIns || []).filter(
      (c) => c.facility_id === facilityId && c.service_track === 'counselling'
    );
    const rosters = (db.counsellorDutyRosters || []).filter((r) => r.facility_id === facilityId);
    const allocations = (db.counsellorAllocations || []).filter((a) => a.facility_id === facilityId);

    const metrics = {
      todays_appointments: appts.filter((a) => a.scheduled_date === todayIso).length,
      expected_arrivals: appts.filter((a) => a.scheduled_date === todayIso && ['confirmed', 'pending'].includes(a.status)).length,
      checked_in_clients: checkins.filter((c) => !['Completed', 'Cancelled', 'No-show'].includes(c.operational_status)).length,
      walk_ins: checkins.filter((c) => c.is_walk_in).length,
      payment_pending: checkins.filter((c) => ['Pending', 'Awaiting Verification'].includes(c.payment_status)).length,
      awaiting_assignment: checkins.filter((c) => c.operational_status === 'Awaiting Assignment').length,
      waiting_queue: checkins.filter((c) => ['Checked In', 'Payment Cleared', 'Awaiting Assignment', 'Ready for Session'].includes(c.operational_status)).length,
      available_counsellors: rosters.filter((r) => ['Available', 'On Duty'].includes(r.duty_status)).length,
      in_session_clients: checkins.filter((c) => c.operational_status === 'In Session').length,
      completed_sessions: checkins.filter((c) => c.operational_status === 'Completed').length,
      rescheduled_appointments: appts.filter((a) => a.status === 'rescheduled').length,
      cancelled_appointments: appts.filter((a) => a.status === 'cancelled').length,
      no_shows: checkins.filter((c) => c.operational_status === 'No-show').length,
    };

    res.json({
      metrics,
      checkins: checkins.map((c) => ({
        ...c,
        // Never expose clinical notes or risk narratives to reception (§7.1, §13)
      })),
      rosters,
      allocations,
      today_appointments: appts.filter((a) => a.scheduled_date === todayIso),
    });
  }
);

counsellingClinicalRouter.post(
  '/api/centre/:facilityId/counselling/allocate',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'appointments',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const {
      checkin_id,
      client_id,
      selected_counsellor_id,
      client_choice_if_preferred_unavailable,
      reassignment_reason,
    } = req.body || {};

    const db = centreRbacEngine.ensureRbacCollections();
    const checkin = checkin_id
      ? (db.patientCheckIns || []).find((c) => c.id === checkin_id && c.facility_id === facilityId && c.service_track === 'counselling')
      : undefined;
    const resolvedClientId = checkin?.patient_id || client_id;
    if (!resolvedClientId) {
      return res.status(400).json({ error: 'checkin_id or client_id is required.' });
    }

    const client = db.centrePatientRegistrations.find((p) => p.id === resolvedClientId && p.facility_id === facilityId);
    if (!client) return res.status(404).json({ error: 'Client not found.' });

    const pref = (db.counsellingClientPreferences || []).find(
      (p) => p.facility_id === facilityId && p.client_id === client.id
    );
    const rosters = (db.counsellorDutyRosters || []).filter((r) => r.facility_id === facilityId);
    const allocations = db.counsellorAllocations || [];
    const todayIso = new Date().toISOString().slice(0, 10);

    const isRosterAvailable = (r: CounsellorDutyRosterRecord) => {
      if (!['Available', 'On Duty'].includes(r.duty_status)) return false;
      if ((r.leave_dates || []).includes(todayIso)) return false;
      if (r.current_daily_sessions >= r.max_daily_sessions) return false;
      if (!r.channel_availability.physical) return false;
      // Double-booking check: ensure counsellor does not already have an active In Session / Assigned / Ready for Session check-in unless different client? Wait: active simultaneous physical session guard!
      const alreadyActiveSession = (db.patientCheckIns || []).some(
        (c) =>
          c.facility_id === facilityId &&
          c.id !== checkin?.id &&
          c.service_track === 'counselling' &&
          c.assigned_practitioner_id === r.counsellor_id &&
          ['Assigned', 'Counsellor Notified', 'Ready for Session', 'In Session'].includes(c.operational_status)
      );
      return !alreadyActiveSession;
    };

    const scoreCandidate = (r: CounsellorDutyRosterRecord): { score: number; priority: number; reason: string } => {
      let score = 0;
      let priority = 8;
      const reasons: string[] = [];

      if (selected_counsellor_id && r.counsellor_id === selected_counsellor_id) {
        score += 1000;
        priority = Math.min(priority, 1);
        reasons.push('Explicitly selected counsellor');
      }
      if (pref?.previous_counsellor_id && r.counsellor_id === pref.previous_counsellor_id) {
        score += 500;
        priority = Math.min(priority, 2);
        reasons.push('Previous preferred counsellor');
      }
      if (pref?.preferred_counsellor_id && r.counsellor_id === pref.preferred_counsellor_id) {
        score += 450;
        priority = Math.min(priority, 1);
        reasons.push('Preferred counsellor profile');
      }
      // Specialisation match (Priority 4)
      const specOverlap = (pref?.specialisations || []).filter((s) => r.specialisations.includes(s)).length;
      if (specOverlap > 0) {
        score += specOverlap * 40;
        priority = Math.min(priority, 4);
        reasons.push(`${specOverlap} matching specialisation(s)`);
      }
      // Language compatibility (Priority 5)
      const langOverlap = (pref?.preferred_languages || []).filter((l) => r.languages.includes(l)).length;
      if (langOverlap > 0) {
        score += langOverlap * 25;
        priority = Math.min(priority, 5);
        reasons.push('Language match');
      }
      // Client demographic preferences (Priority 6 — gender / age bracket)
      if (pref?.preferred_gender && ['Male', 'Female'].includes(pref.preferred_gender) && r.gender === pref.preferred_gender) {
        score += 20;
        priority = Math.min(priority, 6);
        reasons.push(`Gender preference (${pref.preferred_gender})`);
      }
      if (
        pref?.preferred_age_bracket &&
        ['20-30', '31-40', '41-50', 'Above 50'].includes(pref.preferred_age_bracket) &&
        r.age_bracket === pref.preferred_age_bracket
      ) {
        score += 10;
        priority = Math.min(priority, 6);
      }
      // Workload tie-breaker (Priority 8 — lower workload preferred)
      score += Math.max(0, 10 - r.current_daily_sessions);

      return { score, priority, reason: reasons.join('; ') || 'Available qualified on-duty counsellor' };
    };

    const preferredId =
      selected_counsellor_id ||
      (pref?.selection_mode === 'specific_counsellor' ? pref.preferred_counsellor_id : undefined) ||
      (pref?.selection_mode === 'previous_preferred_counsellor' ? pref.previous_counsellor_id : undefined);

    const preferredRoster = preferredId ? rosters.find((r) => r.counsellor_id === preferredId) : undefined;
    const preferredAvailable = preferredRoster ? isRosterAvailable(preferredRoster) : false;

    const qualifiedAlternatives = rosters
      .filter((r) => r.counsellor_id !== preferredId && isRosterAvailable(r))
      .map((r) => ({ roster: r, ...scoreCandidate(r) }))
      .sort((a, b) => b.score - a.score);

    // Handle explicit wait or reschedule options when preferred is unavailable
    if (preferredRoster && !preferredAvailable && !client_choice_if_preferred_unavailable) {
      return res.json({
        success: false,
        preferred_unavailable: true,
        preferred_counsellor: {
          counsellor_id: preferredRoster.counsellor_id,
          counsellor_name: preferredRoster.counsellor_name,
          duty_status: preferredRoster.duty_status,
          current_daily_sessions: preferredRoster.current_daily_sessions,
          max_daily_sessions: preferredRoster.max_daily_sessions,
        },
        message: `${preferredRoster.counsellor_name} is currently ${preferredRoster.duty_status} or at session capacity. Obtain explicit client agreement before substitute allocation.`,
        qualified_alternatives: qualifiedAlternatives.map((q) => ({
          counsellor_id: q.roster.counsellor_id,
          counsellor_name: q.roster.counsellor_name,
          professional_designation: q.roster.professional_designation,
          gender: q.roster.gender,
          languages: q.roster.languages,
          specialisations: q.roster.specialisations,
          duty_status: q.roster.duty_status,
          matching_priority: q.priority,
          matching_reason: q.reason,
        })),
        available_choices: ['accepted_substitute', 'waiting_for_preferred', 'rescheduled'],
      });
    }

    const now = new Date().toISOString();
    if (client_choice_if_preferred_unavailable === 'waiting_for_preferred' || client_choice_if_preferred_unavailable === 'rescheduled') {
      if (checkin) {
        const nextSt: CounsellingPhysicalStatus =
          client_choice_if_preferred_unavailable === 'rescheduled' ? 'Rescheduled' : 'Awaiting Assignment';
        checkin.status_history.push({
          from_status: checkin.operational_status,
          to_status: nextSt,
          changed_by_id: user!.id,
          changed_by_name: user!.name,
          reason: `Client opted: ${client_choice_if_preferred_unavailable}`,
          timestamp: now,
        });
        checkin.operational_status = nextSt;
        checkin.updated_at = now;
        storageManager.saveImmediate();
      }
      return res.json({
        success: true,
        client_choice: client_choice_if_preferred_unavailable,
        checkin,
      });
    }

    // Check double-booking explicitly if user forced selected_counsellor_id for substitute
    let chosenRoster: CounsellorDutyRosterRecord | undefined;
    let isSubstitute = false;
    let matchMeta = { priority: 8, reason: 'Best available match' };

    if (preferredRoster && preferredAvailable && client_choice_if_preferred_unavailable !== 'accepted_substitute') {
      chosenRoster = preferredRoster;
      matchMeta = scoreCandidate(preferredRoster);
    } else if (client_choice_if_preferred_unavailable === 'accepted_substitute') {
      isSubstitute = true;
      const requestedSubId = (req.body || {}).substitute_counsellor_id;
      if (requestedSubId) {
        const subR = rosters.find((r) => r.counsellor_id === requestedSubId);
        if (!subR) return res.status(404).json({ error: 'Selected substitute counsellor roster not found.' });
        if (!isRosterAvailable(subR)) {
          return res.status(409).json({
            error: `${subR.counsellor_name} is already busy or unavailable (double-booking prevented).`,
            code: 'DOUBLE_BOOKING_PREVENTED',
          });
        }
        chosenRoster = subR;
        matchMeta = scoreCandidate(subR);
      } else {
        chosenRoster = qualifiedAlternatives[0]?.roster;
        if (qualifiedAlternatives[0]) matchMeta = qualifiedAlternatives[0];
      }
    } else if (!preferredRoster) {
      chosenRoster = qualifiedAlternatives[0]?.roster;
      if (qualifiedAlternatives[0]) matchMeta = qualifiedAlternatives[0];
    }

    if (!chosenRoster) {
      return res.status(409).json({
        error: 'No available rostered counsellor meets qualifications and capacity right now.',
        code: 'NO_AVAILABLE_COUNSELLOR',
      });
    }

    if (isSubstitute && !reassignment_reason && !preferredRoster) {
      // Allow substitute with clear audit trail
    }

    const allocation: CounsellorAllocationRecord = {
      id: `alloc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      checkin_id: checkin?.id || '',
      appointment_id: checkin?.appointment_id,
      client_id: client.id,
      client_name: client.full_name,
      preferred_counsellor_id: preferredRoster?.counsellor_id,
      preferred_counsellor_name: preferredRoster?.counsellor_name,
      assigned_counsellor_id: chosenRoster.counsellor_id,
      assigned_counsellor_name: chosenRoster.counsellor_name,
      is_substitute_assignment: isSubstitute,
      client_agreed_to_substitute: isSubstitute ? true : false,
      client_choice_if_preferred_unavailable: isSubstitute ? 'accepted_substitute' : 'direct_match',
      matching_priority_used: matchMeta.priority,
      matching_reason: matchMeta.reason,
      reassignment_reason: isSubstitute ? String(reassignment_reason || `Preferred counsellor ${preferredRoster?.counsellor_name || ''} unavailable`) : undefined,
      allocated_by_id: user!.id,
      allocated_by_name: user!.name,
      notified_counsellor_at: now,
      session_status: 'Counsellor Notified',
      created_at: now,
      updated_at: now,
    };

    db.counsellorAllocations = allocations;
    db.counsellorAllocations.unshift(allocation);

    chosenRoster.current_daily_sessions += 1;
    chosenRoster.updated_at = now;

    if (checkin) {
      checkin.assigned_practitioner_id = chosenRoster.counsellor_id;
      checkin.assigned_practitioner_name = chosenRoster.counsellor_name;
      checkin.status_history.push({
        from_status: checkin.operational_status,
        to_status: 'Counsellor Notified',
        changed_by_id: user!.id,
        changed_by_name: user!.name,
        reason: allocation.reassignment_reason || allocation.matching_reason,
        timestamp: now,
      });
      checkin.operational_status = 'Counsellor Notified';
      checkin.queue_type = 'counselling_allocation';
      checkin.updated_at = now;
    }

    storageManager.saveImmediate();

    const pracProf = db.professionals.find((p) => p.id === chosenRoster!.counsellor_id && p.facility_id === facilityId);
    if (pracProf?.user_id) {
      dispatchNotification({
        event_key: 'counsellor_assigned',
        category: 'action_required',
        module_category: 'Consultations',
        priority: 'info',
        recipient_user_id: pracProf.user_id,
        recipient_role: 'professional',
        pharmacy_id: facilityId,
        related_entity_type: 'patient',
        related_entity_id: client.id,
        title: `Client Assigned for Counselling: ${client.full_name}`,
        message: `${client.full_name} (${client.patient_number}) is checked in and waiting for session start.`,
        target_tab: 'counselling:clinical_notes',
        action_label: 'Open Counselling Clinical Workspace',
      });
    }

    res.status(201).json({ success: true, allocation, checkin });
  }
);

// ============================================================================
// 5. COUNSELLING PDF EXPORTS WITH STRICT CONFIDENTIALITY FILTERING (§20)
// ============================================================================

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/exports/counselling-session/:noteId/pdf',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Receptionists and non-clinical staff cannot export clinical counselling summaries.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling clinical note not found.' });
    if (!canReadPrivateCounsellingRecord(note, user!, auth.context.role_code)) {
      return res.status(403).json({ error: 'Access restricted to responsible counsellor or clinical lead.' });
    }

    // §20 Rule: Do NOT include private counselling process notes or restricted trauma/GBV disclosures in general exports!
    const buf = buildBrandedClinicalSummaryPdf({
      title: `Counselling Session Summary (${note.session_type})`,
      facilityName: auth.facility.name,
      facilityContact: auth.facility.phone,
      encounterRef: note.encounter_reference,
      patientName: note.client_name,
      patientIdLabel: note.client_id,
      authorLine: `${note.counsellor_name} (${note.professional_designation})`,
      timestampIso: note.session_date_time,
      signOffLine: note.signed_by_name
        ? `Signed by ${note.signed_by_name} on ${new Date(note.signed_at!).toLocaleString('en-KE')}`
        : `Draft / Pending Sign-Off`,
      sections: [
        {
          heading: 'Session & Formulation Summary',
          lines: [
            `Channel: ${note.consultation_channel.toUpperCase()}  |  Session #${note.session_number}  |  Duration: ${note.session_duration_minutes} mins`,
            `Presenting Problems: ${note.formulation?.presenting_problems || note.initial_assessment?.presenting_concerns.main_reason || 'Documented in restricted clinical file'}`,
            `Interventions Applied: ${(note.interventions_applied || []).join(', ') || 'Supportive counselling'}`,
          ],
        },
        {
          heading: 'Progress & Agreed Actions',
          lines: [
            `Progress: ${note.progress_note?.progress_since_previous_session || 'N/A'}`,
            `Agreed Actions: ${note.progress_note?.agreed_actions || 'Continue supportive follow-up'}`,
            'Note: Private counselling process notes and safeguarding disclosures are redacted from general exports.',
          ],
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${note.encounter_reference}-session-summary.pdf"`);
    res.send(buf);
  }
);

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/exports/counselling-discharge/:noteId/pdf',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });
    if (isNonClinicalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling record not found.' });
    if (!canReadPrivateCounsellingRecord(note, user!, auth.context.role_code)) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const cd = note.closure_discharge;
    const buf = buildBrandedClinicalSummaryPdf({
      title: 'Counselling Closure & Discharge Summary',
      facilityName: auth.facility.name,
      facilityContact: auth.facility.phone,
      encounterRef: note.encounter_reference,
      patientName: note.client_name,
      patientIdLabel: note.client_id,
      authorLine: `${note.counsellor_name} (${note.professional_designation})`,
      timestampIso: cd?.closure_date || note.updated_at,
      signOffLine: note.signed_by_name
        ? `Signed by ${note.signed_by_name}`
        : 'Pending Counsellor Sign-Off',
      sections: [
        {
          heading: 'Closure & Outcomes',
          lines: [
            `Reason for Closure: ${cd?.reason_for_closure || 'Planned completion'}`,
            `Total Sessions Completed: ${cd?.total_sessions_completed ?? note.session_number}`,
            `Goals Achieved: ${cd?.goals_achieved || 'Reviewed with client'}`,
            `Progress Made: ${cd?.progress_made || 'Recorded in file'}`,
          ],
        },
        {
          heading: 'Relapse Prevention & Onward Care',
          lines: [
            `Coping / Relapse Plan: ${cd?.coping_or_relapse_prevention_plan || note.approved_client_facing_plan || 'Maintain coping strategies'}`,
            `Referral / Onward Care: ${cd?.referral_or_onward_care || 'None required'}`,
            `Recommendations: ${cd?.recommendations || 'Follow-up if needed'}`,
          ],
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${note.encounter_reference}-discharge.pdf"`);
    res.send(buf);
  }
);

counsellingClinicalRouter.get(
  '/api/centre/:facilityId/exports/counselling-client-plan/:noteId/pdf',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.counsellingClinicalNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'Counselling record not found.' });

    const client = db.centrePatientRegistrations.find((p) => p.id === note.client_id && p.facility_id === facilityId);
    const isClientSelf =
      user.role === 'patient' &&
      (client?.customer_id === user.id || note.client_id === user.id);

    if (!isClientSelf) {
      const auth = centreRbacEngine.authorize({
        user,
        facilityId,
        category: 'counselling_therapy',
        action: 'READ',
        ...getClientMeta(req),
      });
      if (!auth.allowed || isNonClinicalRole(auth.context.role_code)) {
        return res.status(403).json({ error: 'Only the client or authorised counselling clinician may export the approved client-facing plan.' });
      }
    }

    const facility = db.pharmacies.find((f) => f.id === facilityId);
    const goalLines =
      (note.smart_goals || []).length > 0
        ? (note.smart_goals || []).map((g) => `- ${g.goal_description} (Outcome: ${g.desired_outcome})`)
        : ['Agreed wellness and coping goals reviewed with your counsellor.'];

    // Strictly export ONLY approved client-facing plan & SMART goals — NEVER private_process_notes!
    const buf = buildBrandedClinicalSummaryPdf({
      title: 'Approved Client-Facing Counselling Plan',
      facilityName: facility?.name || 'AfyaConnect Facility',
      facilityContact: facility?.phone,
      encounterRef: note.encounter_reference,
      patientName: note.client_name,
      patientIdLabel: client?.patient_number || note.client_id,
      authorLine: `${note.counsellor_name} (${note.professional_designation})`,
      timestampIso: note.session_date_time,
      signOffLine: 'Client-Facing Wellness Plan (Private clinician process notes omitted)',
      sections: [
        {
          heading: 'Approved Client Support Plan',
          lines: [
            note.approved_client_facing_plan || 'Continue agreed grounding, self-care, and follow-up schedule.',
          ],
        },
        {
          heading: 'Shared SMART Goals',
          lines: goalLines,
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${note.encounter_reference}-client-plan.pdf"`);
    res.send(buf);
  }
);
