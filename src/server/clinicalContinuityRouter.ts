import crypto from 'crypto';
import express, { Request, Response } from 'express';
import {
  CentreLabRequestRecord,
  ClinicalDocumentAccessLogRecord,
  ClinicalDocumentRecord,
  ClinicalDocumentStatus,
  ClinicalDocumentType,
  ClinicalLaboratoryRequestRecord,
  ClinicalPrescriptionMedicationEntry,
  ClinicalPrescriptionRecord,
  ClinicalResultUploadedFile,
  ClinicalResultsUploadRecord,
  ClinicalResultsWorkflowStatus,
  ClinicalSpecialistReferralRecord,
  ConsultationPrescriptionPdfRecord,
  DocumentNotificationRecord,
  PractitionerResultsReviewRecord,
  PrescriptionFulfilmentRequest,
  PrescriptionTicket,
  ReferralFacilityResponseFile,
  ReferralFacilityResponseRecord,
  ReferralSubmissionRecord,
  UserSession,
} from '../types/index.ts';
import { DatabaseState, storageManager } from './storage.ts';
import { centreRbacEngine, PHARMACY_ONLY_ROLES } from './rbac/CentreRbacEngine.ts';
import { dispatchNotification } from './notifications/notificationEngine.ts';
import {
  createSignedDocToken,
  validateClinicalResultFileUpload,
  verifySignedDocToken,
} from './utils/documentSecurity.ts';
import { generateClinicalDocumentPdfBuffer } from './utils/clinicalPdfGenerator.ts';
import {
  validatePrescriptionSafety,
  StructuredMedicationLine,
  PrescribingPatientContext,
  PrescribingPractitionerContext,
  PrescribingEncounterContext,
  PrescriptionSafetyValidationResult,
} from './clinical/prescriptionSafetyEngine.ts';
import { supabaseRepository } from './supabaseRepository.ts';

export const clinicalContinuityRouter = express.Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

type ContinuityDbState = DatabaseState &
  Required<
    Pick<
      DatabaseState,
      | 'pharmacies'
      | 'users'
      | 'auditLogs'
      | 'inAppNotifications'
      | 'customerProfiles'
      | 'customerNotifications'
      | 'communications'
      | 'professionals'
      | 'professionalServices'
      | 'consultationAppointments'
      | 'consultationSessions'
      | 'consultationPrescriptions'
      | 'prescriptionFulfilmentRequests'
      | 'prescriptionTickets'
      | 'centreLabRequests'
      | 'clinicalDocuments'
      | 'clinicalPrescriptions'
      | 'clinicalLaboratoryRequests'
      | 'clinicalSpecialistReferrals'
      | 'referralSubmissions'
      | 'referralFacilityResponses'
      | 'clinicalResultsUploads'
      | 'practitionerResultsReviews'
      | 'clinicalDocumentAccessLogs'
      | 'documentNotifications'
    >
  >;

function ensureContinuityCollections(): ContinuityDbState {
  const db = storageManager.getState();
  if (!db.pharmacies) db.pharmacies = [];
  if (!db.users) db.users = [];
  if (!db.auditLogs) db.auditLogs = [];
  if (!db.inAppNotifications) db.inAppNotifications = [];
  if (!db.customerProfiles) db.customerProfiles = [];
  if (!db.customerNotifications) db.customerNotifications = [];
  if (!db.communications) db.communications = [];
  if (!db.professionals) db.professionals = [];
  if (!db.professionalServices) db.professionalServices = [];
  if (!db.consultationAppointments) db.consultationAppointments = [];
  if (!db.consultationSessions) db.consultationSessions = [];
  if (!db.consultationPrescriptions) db.consultationPrescriptions = [];
  if (!db.prescriptionFulfilmentRequests) db.prescriptionFulfilmentRequests = [];
  if (!db.prescriptionTickets) db.prescriptionTickets = [];
  if (!db.centreLabRequests) db.centreLabRequests = [];
  if (!db.clinicalDocuments) db.clinicalDocuments = [];
  if (!db.clinicalPrescriptions) db.clinicalPrescriptions = [];
  if (!db.clinicalLaboratoryRequests) db.clinicalLaboratoryRequests = [];
  if (!db.clinicalSpecialistReferrals) db.clinicalSpecialistReferrals = [];
  if (!db.referralSubmissions) db.referralSubmissions = [];
  if (!db.referralFacilityResponses) db.referralFacilityResponses = [];
  if (!db.clinicalResultsUploads) db.clinicalResultsUploads = [];
  if (!db.practitionerResultsReviews) db.practitionerResultsReviews = [];
  if (!db.clinicalDocumentAccessLogs) db.clinicalDocumentAccessLogs = [];
  if (!db.documentNotifications) db.documentNotifications = [];
  return db as ContinuityDbState;
}

function getClientIp(req: Request): string {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1';
}

function resolveUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = ensureContinuityCollections();
  const authHeader = req.headers['authorization'] as string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    const tokenUser = db.users.find((u) => token.includes(u.id) || (u as any).session_token === token);
    if (tokenUser) return tokenUser;
  }
  const reqUserId = req.headers['x-user-id'] as string | undefined;
  if (reqUserId) {
    const u = db.users.find((x) => x.id === reqUserId);
    if (u) return u;
  }
  const reqCustomerId = req.headers['x-customer-id'] as string | undefined;
  if (reqCustomerId) {
    const cust = db.customerProfiles.find((c) => c.id === reqCustomerId);
    if (cust) {
      return {
        id: cust.id,
        pharmacy_id: 'customer_portal',
        name: cust.full_name || 'AfyaConnect Patient',
        email: cust.email,
        phone: cust.phone,
        role: 'patient',
        status: 'active',
        mfa_enabled: false,
      };
    }
  }
  return undefined;
}

function isFacilityMember(user: UserSession | undefined, facilityId: string): boolean {
  if (!user || user.status !== 'active') return false;
  if (user.role === 'patient' || user.role === 'courier' || user.role === 'superadmin') return false;
  const assignments = centreRbacEngine.getUserFacilityAssignments(user.id);
  if (assignments.length > 0) {
    return assignments.some((a) => a.facility_id === facilityId && a.status === 'active');
  }
  return user.pharmacy_id === facilityId;
}

function resolveUserPractitioner(db: ContinuityDbState, user: UserSession) {
  return db.professionals.find(
    (p) =>
      p.user_id === user.id ||
      (user.email && p.email && p.email.toLowerCase() === user.email.toLowerCase() && p.facility_id === user.pharmacy_id)
  );
}

function logDocAccess(params: {
  db: ContinuityDbState;
  document_id: string;
  document_reference?: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id?: string;
  actor: { id: string; name: string; role: string };
  action: ClinicalDocumentAccessLogRecord['action'];
  outcome: 'allowed' | 'denied';
  details: string;
  ip_address: string;
}) {
  const now = new Date().toISOString();
  const entry: ClinicalDocumentAccessLogRecord = {
    id: `cdlog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    document_id: params.document_id,
    document_reference: params.document_reference,
    patient_id: params.patient_id,
    consultation_id: params.consultation_id,
    practitioner_id: params.practitioner_id,
    facility_id: params.facility_id,
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    action: params.action,
    outcome: params.outcome,
    details: params.details,
    ip_address: params.ip_address,
    status: params.outcome,
    created_at: now,
    updated_at: now,
  };
  params.db.clinicalDocumentAccessLogs.unshift(entry);
  return entry;
}

function addDocumentNotification(params: {
  db: ContinuityDbState;
  document_id: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id?: string;
  recipient_user_id?: string;
  recipient_role: string;
  event_type: DocumentNotificationRecord['event_type'];
  title: string;
  message: string;
  channel_sms_whatsapp?: boolean;
}) {
  const now = new Date().toISOString();
  const rec: DocumentNotificationRecord = {
    id: `docnotif-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    document_id: params.document_id,
    patient_id: params.patient_id,
    consultation_id: params.consultation_id,
    practitioner_id: params.practitioner_id,
    facility_id: params.facility_id,
    recipient_user_id: params.recipient_user_id,
    recipient_role: params.recipient_role,
    event_type: params.event_type,
    title: params.title,
    message: params.message,
    channel_in_app: true,
    channel_sms_whatsapp: Boolean(params.channel_sms_whatsapp),
    read: false,
    status: 'sent',
    created_at: now,
    updated_at: now,
  };
  params.db.documentNotifications.unshift(rec);
  return rec;
}

function getDocPrefix(type: ClinicalDocumentType): string {
  switch (type) {
    case 'medication_prescription':
      return 'DOC-RX';
    case 'laboratory_request':
      return 'DOC-LAB';
    case 'imaging_request':
      return 'DOC-IMG';
    case 'specialist_referral':
      return 'DOC-REF';
    default:
      return 'DOC-CLN';
  }
}

function getDefaultTitle(type: ClinicalDocumentType, detailLabel?: string): string {
  switch (type) {
    case 'medication_prescription':
      return detailLabel ? `Medication Prescription – ${detailLabel}` : 'Medication Prescription';
    case 'laboratory_request':
      return detailLabel ? `Laboratory Request – ${detailLabel}` : 'Laboratory Investigation Request';
    case 'imaging_request':
      return detailLabel ? `Imaging / Diagnostic Request – ${detailLabel}` : 'Diagnostic & Imaging Request';
    case 'specialist_referral':
      return detailLabel ? `Specialist Referral – ${detailLabel}` : 'Specialist Clinical Referral';
    default:
      return detailLabel ? `Clinical Referral – ${detailLabel}` : 'Clinical Referral & Request';
  }
}

function getEligibleFacilityCategories(type: ClinicalDocumentType): Array<ReferralSubmissionRecord['target_facility_category']> {
  switch (type) {
    case 'medication_prescription':
      return ['pharmacy'];
    case 'laboratory_request':
      return ['laboratory', 'clinical_partner', 'hospital_specialist'];
    case 'imaging_request':
      return ['imaging_centre', 'laboratory', 'hospital_specialist', 'clinical_partner'];
    case 'specialist_referral':
    case 'other_clinical_referral':
      return ['hospital_specialist', 'clinical_partner', 'laboratory', 'imaging_centre'];
  }
}

function inferFacilityPartnerCategory(
  facility: DatabaseState['pharmacies'][number],
  services: DatabaseState['professionalServices'],
  pros: DatabaseState['professionals']
): ReferralSubmissionRecord['target_facility_category'] {
  if ((facility.facility_type || 'pharmacy') === 'pharmacy') {
    return 'pharmacy';
  }
  const text = [
    facility.name,
    ...(services || []).map((s) => `${s.name} ${s.service_category || ''} ${s.description || ''}`),
    ...(pros || []).map((p) => `${p.category_name} ${(p.specializations || []).join(' ')}`),
  ]
    .join(' ')
    .toLowerCase();

  if (text.includes('imaging') || text.includes('radiology') || text.includes('ultrasound') || text.includes('x-ray') || text.includes('mri') || text.includes('scan')) {
    return 'imaging_centre';
  }
  if (text.includes('lab') || text.includes('pathology') || text.includes('diagnostic') || text.includes('haematology')) {
    return 'laboratory';
  }
  return 'hospital_specialist';
}

function buildSignedDocumentUrls(docId: string, userId: string, db: ContinuityDbState, document: ClinicalDocumentRecord) {
  const pdfToken = createSignedDocToken({ docType: 'clinical_document_pdf', docId, userId, ttlSeconds: 900 });
  const uploads = db.clinicalResultsUploads.filter((u) => u.document_id === docId);
  const signedUploads = uploads.map((u) => ({
    ...u,
    files: u.files.map((f) => {
      const fTok = createSignedDocToken({
        docType: 'clinical_result_file',
        docId: u.id,
        subId: f.id,
        userId,
        ttlSeconds: 900,
      });
      return {
        id: f.id,
        file_name: f.file_name,
        mime_type: f.mime_type,
        size_bytes: f.size_bytes,
        signed_url: `/api/clinical-continuity/signed/${fTok}`,
        signed_download_url: `/api/clinical-continuity/signed/${fTok}?download=1`,
      };
    }),
  }));

  const prescription = document.linked_prescription_id
    ? db.clinicalPrescriptions.find((p) => p.id === document.linked_prescription_id)
    : undefined;
  const labRequest = document.linked_lab_request_id
    ? db.clinicalLaboratoryRequests.find((l) => l.id === document.linked_lab_request_id)
    : undefined;
  const rawReferral = document.linked_referral_id
    ? db.clinicalSpecialistReferrals.find((r) => r.id === document.linked_referral_id)
    : undefined;

  const referral = rawReferral
    ? {
        ...rawReferral,
        attachments: (rawReferral.attachments || []).map((att) => {
          const attTok = createSignedDocToken({
            docType: 'referral_attachment',
            docId: rawReferral.id,
            subId: att.id,
            userId,
            ttlSeconds: 900,
          });
          return {
            id: att.id,
            file_name: att.file_name,
            mime_type: att.mime_type,
            size_bytes: att.size_bytes,
            signed_url: `/api/clinical-continuity/signed/${attTok}`,
            signed_download_url: `/api/clinical-continuity/signed/${attTok}?download=1`,
          };
        }),
      }
    : undefined;

  return {
    signed_pdf_url: `/api/clinical-continuity/signed/${pdfToken}`,
    signed_download_url: `/api/clinical-continuity/signed/${pdfToken}?download=1`,
    prescription,
    lab_request: labRequest,
    referral,
    results_uploads: signedUploads,
  };
}

// ============================================================================
// HARD COURIER & ACCESS GUARD ACROSS ALL /api/clinical-continuity/* ROUTES
// ============================================================================
clinicalContinuityRouter.use('/api/clinical-continuity', (req: AuthedReq, res: Response, next) => {
  const user = resolveUser(req);
  if (user?.role === 'courier') {
    const db = ensureContinuityCollections();
    logDocAccess({
      db,
      document_id: 'route-guard',
      patient_id: 'redacted',
      consultation_id: 'redacted',
      practitioner_id: 'redacted',
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'ACCESS_DENIED',
      outcome: 'denied',
      details: `Blocked courier ${user.id} from clinical continuity endpoint ${req.method} ${req.path}`,
      ip_address: getClientIp(req),
    });
    storageManager.saveImmediate();
    return res.status(403).json({
      error: 'FORBIDDEN: Courier accounts have zero access to clinical prescriptions, referrals, or medical results.',
      code: 'COURIER_CLINICAL_ACCESS_DENIED',
    });
  }
  next();
});

// ============================================================================
// 1. TIME-LIMITED SIGNED DOCUMENT ACCESS (ZERO PUBLIC UNPROTECTED URLS)
// ============================================================================
clinicalContinuityRouter.get('/api/clinical-continuity/signed/:token', (req: AuthedReq, res: Response) => {
  const verification = verifySignedDocToken(req.params.token);
  if (!verification.valid) {
    return res.status(403).json({ error: `Document access denied: ${verification.reason}` });
  }

  const db = ensureContinuityCollections();
  const { docType, docId, subId, userId } = verification.claims;
  const download = req.query.download === '1' || req.query.download === 'true';
  const reqUser = resolveUser(req);

  // Enforce active session boundary when caller headers are present
  if (reqUser && reqUser.id !== userId && reqUser.role !== 'superadmin') {
    return res.status(403).json({ error: 'Signed document token is bound to a different user session.' });
  }
  if (reqUser?.role === 'superadmin' && docType === 'clinical_result_file') {
    return res.status(403).json({ error: 'Kenya DPA 2019: SuperAdmin cannot inspect raw clinical result files.' });
  }

  // Validate token owner still has non-revoked access
  const tokenOwner = db.users.find((u) => u.id === userId);
  if (tokenOwner && tokenOwner.status !== 'active') {
    return res.status(403).json({ error: 'User account is no longer active.' });
  }

  if (docType === 'clinical_document_pdf') {
    const doc = db.clinicalDocuments.find((d) => d.id === docId);
    if (!doc) return res.status(404).json({ error: 'Clinical document not found.' });

    // If token was issued to a partner facility staff user, ensure consent has not been revoked
    if (tokenOwner && tokenOwner.role !== 'patient' && tokenOwner.pharmacy_id !== doc.facility_id) {
      const activeSub = db.referralSubmissions.find(
        (s) => s.document_id === doc.id && s.target_facility_id === tokenOwner.pharmacy_id && s.consent_granted && !s.consent_revoked
      );
      if (!activeSub) {
        return res.status(403).json({ error: 'Partner facility access has been revoked or was not granted.' });
      }
    }

    const prescription = doc.linked_prescription_id
      ? db.clinicalPrescriptions.find((p) => p.id === doc.linked_prescription_id)
      : undefined;
    const labRequest = doc.linked_lab_request_id
      ? db.clinicalLaboratoryRequests.find((l) => l.id === doc.linked_lab_request_id)
      : undefined;
    const referral = doc.linked_referral_id
      ? db.clinicalSpecialistReferrals.find((r) => r.id === doc.linked_referral_id)
      : undefined;

    const pdfBuf =
      doc.document_type === 'medication_prescription' || !doc.pdf_base64
        ? generateClinicalDocumentPdfBuffer({ document: doc, prescription, labRequest, referral })
        : Buffer.from(doc.pdf_base64, 'base64');

    if (download) {
      const now = new Date().toISOString();
      if (doc.status === 'Issued' || doc.status === 'Viewed by Patient') {
        doc.status = 'Downloaded';
      }
      doc.downloaded_at = doc.downloaded_at || now;
      doc.updated_at = now;
      logDocAccess({
        db,
        document_id: doc.id,
        document_reference: doc.document_reference,
        patient_id: doc.patient_id,
        consultation_id: doc.consultation_id,
        practitioner_id: doc.practitioner_id,
        facility_id: doc.facility_id,
        actor: {
          id: userId,
          name: reqUser?.name || tokenOwner?.name || doc.patient_name,
          role: reqUser?.role || tokenOwner?.role || 'patient',
        },
        action: 'DOWNLOADED_PDF',
        outcome: 'allowed',
        details: `Downloaded PDF for ${doc.document_reference}`,
        ip_address: getClientIp(req),
      });
      storageManager.saveImmediate();
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${doc.pdf_file_name.replace(/"/g, '')}"`);
    return res.send(pdfBuf);
  }

  if (docType === 'clinical_result_file') {
    const upload = db.clinicalResultsUploads.find((u) => u.id === docId);
    if (!upload) return res.status(404).json({ error: 'Result upload record not found.' });
    const file = upload.files.find((f) => f.id === subId) || upload.files[0];
    if (!file) return res.status(404).json({ error: 'Result file not found.' });

    const buf = Buffer.from(file.data_base64, 'base64');
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${file.file_name.replace(/"/g, '')}"`);
    return res.send(buf);
  }

  if (docType === 'referral_attachment') {
    const ref = db.clinicalSpecialistReferrals.find((r) => r.id === docId);
    if (!ref || !ref.attachments) return res.status(404).json({ error: 'Referral attachment not found.' });
    const file = ref.attachments.find((a) => a.id === subId) || ref.attachments[0];
    if (!file) return res.status(404).json({ error: 'Attachment file not found.' });

    const buf = Buffer.from(file.data_base64, 'base64');
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${file.file_name.replace(/"/g, '')}"`);
    return res.send(buf);
  }

  return res.status(400).json({ error: 'Unsupported clinical signed document type.' });
});

// ============================================================================
// 2. PRACTITIONER WORKFLOW: PREVIEW, ISSUE MULTIPLE DOCS & VERSIONED AMENDMENTS
// ============================================================================
function buildDraftDocumentBundle(params: {
  db: ContinuityDbState;
  appt: NonNullable<DatabaseState['consultationAppointments']>[number];
  prof?: NonNullable<DatabaseState['professionals']>[number];
  user: UserSession;
  item: any;
  indexOffset: number;
  ipAddress: string;
}) {
  const { db, appt, prof, user, item, indexOffset, ipAddress } = params;
  const docType = String(item.document_type || '') as ClinicalDocumentType;
  const validTypes: ClinicalDocumentType[] = [
    'medication_prescription',
    'laboratory_request',
    'specialist_referral',
    'imaging_request',
    'other_clinical_referral',
  ];
  if (!validTypes.includes(docType)) {
    return { error: `Unsupported document_type "${docType}".` };
  }

  const facility = db.pharmacies.find((f) => f.id === appt.facility_id);
  const cust = db.customerProfiles.find((c) => c.id === appt.customer_id);
  const discipline = prof?.category_name || appt.professional_category || 'Doctor';

  if (docType === 'medication_prescription' && ['Counsellor', 'Psychologist', 'Nutritionist & Dietitian'].includes(discipline)) {
    return { error: `Prescribing Scope Enforced: Practitioners under "${discipline}" cannot issue medication prescriptions.` };
  }

  const now = new Date().toISOString();
  const docId = `cdoc-${Date.now()}-${indexOffset}-${crypto.randomBytes(2).toString('hex')}`;
  const seq = db.clinicalDocuments.length + 101 + indexOffset;
  const docRef = `${getDocPrefix(docType)}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
  const verifyCode = `AFYA-DOC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const qrPayload = `AFYA:DOC:${docRef}:${verifyCode}:${appt.appointment_number}`;
  const signature = String(
    item.practitioner_signature ||
      `${prof?.full_name || appt.professional_name} (Reg: ${prof?.registration_number || appt.professional_reg_number})`
  ).trim();

  let detailSummaryTitle = '';
  let linkedRx: ClinicalPrescriptionRecord | undefined;
  let linkedLab: ClinicalLaboratoryRequestRecord | undefined;
  let linkedRef: ClinicalSpecialistReferralRecord | undefined;
  let rxSafetyMeta:
    | {
        patientCtx: PrescribingPatientContext;
        pracCtx: PrescribingPractitionerContext;
        encCtx: PrescribingEncounterContext;
        safetyResult: PrescriptionSafetyValidationResult;
        patient_instructions?: string;
        internal_notes?: string;
        stewardship_override_reason?: string;
      }
    | undefined;
  let priority: 'Routine' | 'Urgent' = item.priority === 'Urgent' ? 'Urgent' : 'Routine';

  if (docType === 'medication_prescription') {
    const meds = Array.isArray(item.medications) ? item.medications : [];
    if (meds.length === 0) {
      return { error: 'Medication Prescription requires at least one medication entry.' };
    }

    const resolvedAllergyStatus =
      item.allergy_status ||
      (Array.isArray(item.allergies) && item.allergies.length > 0
        ? 'ALLERGIES_RECORDED'
        : 'UNVERIFIED');

    const patientCtx: PrescribingPatientContext = {
      id: appt.customer_id || 'patient-anon',
      patient_number: cust?.id || appt.customer_id,
      full_name: item.patient_name || appt.customer_name || cust?.name || 'Patient',
      phone: item.patient_phone || appt.customer_phone || cust?.phone || '',
      dob: item.patient_dob || cust?.dob,
      age_years: item.patient_age !== undefined ? Number(item.patient_age) : undefined,
      sex: item.patient_sex || cust?.gender,
      weight_kg: item.patient_weight_kg ? Number(item.patient_weight_kg) : undefined,
      address: item.patient_address || cust?.physical_address || cust?.town_estate || '',
      allergy_status: resolvedAllergyStatus,
      allergies: item.allergies,
      allergy_verified_at: item.allergy_last_verified_at || item.allergy_verified_at || now,
      allergy_verified_by: item.allergy_verified_by || prof?.full_name || user.name,
      is_pregnant: Boolean(item.is_pregnant || item.pregnancy_status === 'pregnant'),
      is_breastfeeding: Boolean(item.is_breastfeeding),
      renal_impairment: Boolean(item.renal_impairment),
      hepatic_impairment: Boolean(item.hepatic_impairment),
    };

    const pracCtx: PrescribingPractitionerContext = {
      id: prof?.id || appt.professional_id || user.id,
      user_id: prof?.user_id || user.id,
      full_name: prof?.full_name || appt.professional_name || user.name,
      designation: discipline,
      qualifications: prof?.qualifications?.join(', ') || discipline,
      registration_number: prof?.registration_number || appt.professional_reg_number || '',
      regulator: prof?.licensing_body || 'KMPDC',
      facility_id: appt.facility_id,
      facility_name: facility?.name || appt.facility_name || '',
      facility_license_number: facility?.registration_number || (facility as any)?.license_number || '',
      facility_phone: facility?.phone || '',
      facility_email: facility?.email || '',
      facility_address: facility?.address || '',
    };

    const consultDate = appt.scheduled_date || appt.created_at || now;
    const encCtx: PrescribingEncounterContext = {
      consultation_id: appt.id,
      appointment_number: appt.appointment_number,
      consultation_date: consultDate,
      consultation_time: appt.scheduled_time,
      issued_at: now,
      diagnosis_summary: String(item.diagnosis_indication || appt.reason_notes || 'Clinical consultation evaluation').trim(),
      late_signing_reason: item.late_signing_reason ? String(item.late_signing_reason).trim() : undefined,
    };

    const structuredMeds: StructuredMedicationLine[] = meds.map((m: any) => {
      const doseAmount = Number(
        m.dose_amount || (typeof m.dosage === 'string' ? m.dosage.match(/\d+(\.\d+)?/)?.[0] || 1 : 1)
      );
      const durationVal = Number(
        m.duration_value || (typeof m.duration === 'string' ? m.duration.match(/\d+/)?.[0] || 7 : 7)
      );
      const parsedQty =
        typeof m.quantity === 'number'
          ? m.quantity
          : Number(String(m.quantity || '').match(/\d+(\.\d+)?/)?.[0] || 0);
      return {
        medicine_name: String(m.medicine_name || '').trim(),
        brand_name: m.brand_name ? String(m.brand_name).trim() : undefined,
        strength: String(m.strength || '').trim(),
        strength_unit: m.strength_unit,
        dosage_form: String(m.dosage_form || 'Tablet').trim(),
        dose_amount: doseAmount,
        dose_unit: String(m.dose_unit || m.dosage_form || 'tablets').trim(),
        route: String(m.route || 'Oral').trim(),
        frequency: String(m.frequency || 'three_times_daily').trim(),
        timing: m.timing ? String(m.timing).trim() : undefined,
        duration_value: durationVal,
        duration_unit: (m.duration_unit || 'days') as any,
        start_date: m.start_date || encCtx.consultation_date,
        indication: m.indication ? String(m.indication).trim() : undefined,
        patient_instructions: m.patient_instructions || m.clinical_instructions || m.additional_instructions,
        warnings: m.warnings,
        prn_max_doses_24h: m.prn_max_doses_24h ? Number(m.prn_max_doses_24h) : undefined,
        prn_max_dose_24h_desc: m.prn_max_dose_24h_desc,
        substitution_allowed: m.substitution_allowed !== false,
        quantity: parsedQty,
        refills_count: m.refills_count ? Number(m.refills_count) : 0,
        refill_expiry_date: m.refill_expiry_date,
        refill_instructions: m.refill_instructions,
      };
    });

    const safetyResult = validatePrescriptionSafety({
      patient: patientCtx,
      practitioner: pracCtx,
      encounter: encCtx,
      medications: structuredMeds,
      general_instructions: item.general_instructions,
      patient_instructions: item.patient_instructions,
      internal_notes: item.practitioner_notes,
      stewardship_override_reason: item.stewardship_override_reason,
      controlled_drug_pin: item.controlled_drug_pin,
    });

    if (!safetyResult.valid) {
      return { error: safetyResult.errors[0] };
    }

    const cleanedMeds: ClinicalPrescriptionMedicationEntry[] = safetyResult.sanitized_medications.map((line) => ({
      medicine_name: line.medicine_name,
      strength: line.strength,
      dosage: line.plain_language_directions || `${line.dose_amount} ${line.dose_unit}`,
      route: line.route,
      frequency: line.frequency_label || line.frequency,
      duration: `${line.duration_value} ${line.duration_unit}`,
      quantity: String(line.quantity),
      refill_instructions: line.refills_count
        ? `${line.refills_count} refill(s) until ${line.refill_expiry_date || 'validity end'}`
        : 'NONE',
      clinical_instructions: line.patient_instructions,
      additional_instructions: line.warnings,
    }));

    detailSummaryTitle = cleanedMeds.map((m) => m.medicine_name).slice(0, 2).join(', ');
    linkedRx = {
      id: `crx-${Date.now()}-${indexOffset}-${crypto.randomBytes(2).toString('hex')}`,
      document_id: docId,
      document_reference: docRef,
      patient_id: appt.customer_id,
      consultation_id: appt.id,
      practitioner_id: prof?.id || appt.professional_id,
      facility_id: appt.facility_id,
      diagnosis_indication: String(item.diagnosis_indication || encCtx.diagnosis_summary).trim(),
      general_instructions: item.general_instructions ? String(item.general_instructions).trim() : undefined,
      practitioner_notes: item.practitioner_notes ? String(item.practitioner_notes).trim() : undefined,
      medications: cleanedMeds,
      status: 'Issued',
      audit_metadata: { created_by: user.id },
      created_at: now,
      updated_at: now,
    };
    rxSafetyMeta = {
      patientCtx,
      pracCtx,
      encCtx,
      safetyResult,
      patient_instructions: item.patient_instructions ? String(item.patient_instructions).trim() : undefined,
      internal_notes: item.practitioner_notes ? String(item.practitioner_notes).trim() : undefined,
      stewardship_override_reason: item.stewardship_override_reason
        ? String(item.stewardship_override_reason).trim()
        : undefined,
    };
  } else if (docType === 'laboratory_request' || docType === 'imaging_request') {
    const investigations = Array.isArray(item.investigations)
      ? item.investigations.filter((i: any) => i?.test_name && String(i.test_name).trim())
      : item.test_name
        ? [{ test_name: String(item.test_name).trim(), specimen_or_modality: item.specimen_or_modality, notes: item.notes }]
        : [];
    if (investigations.length === 0) {
      return { error: `${docType === 'imaging_request' ? 'Imaging' : 'Laboratory'} Request requires at least one investigation/test.` };
    }
    if (!item.clinical_indication || !String(item.clinical_indication).trim()) {
      return { error: 'Clinical indication is required for laboratory/imaging requests.' };
    }
    detailSummaryTitle = investigations.map((i: any) => i.test_name).slice(0, 2).join(', ');
    linkedLab = {
      id: `clab-${Date.now()}-${indexOffset}-${crypto.randomBytes(2).toString('hex')}`,
      document_id: docId,
      document_reference: docRef,
      patient_id: appt.customer_id,
      consultation_id: appt.id,
      practitioner_id: prof?.id || appt.professional_id,
      facility_id: appt.facility_id,
      request_subtype: docType === 'imaging_request' ? 'imaging' : 'laboratory',
      investigations: investigations.map((inv: any) => ({
        test_name: String(inv.test_name).trim(),
        specimen_or_modality: inv.specimen_or_modality ? String(inv.specimen_or_modality).trim() : undefined,
        notes: inv.notes ? String(inv.notes).trim() : undefined,
      })),
      clinical_indication: String(item.clinical_indication).trim(),
      relevant_clinical_notes: item.relevant_clinical_notes ? String(item.relevant_clinical_notes).trim() : undefined,
      priority,
      additional_instructions: item.additional_instructions ? String(item.additional_instructions).trim() : undefined,
      status: 'Issued',
      audit_metadata: { created_by: user.id },
      created_at: now,
      updated_at: now,
    };
  } else {
    if (!item.specialty_required || !item.reason_for_referral || !item.requested_assessment_or_intervention) {
      return {
        error: 'Specialist Referral requires specialty_required, reason_for_referral, and requested_assessment_or_intervention.',
      };
    }
    const attachments: NonNullable<ClinicalSpecialistReferralRecord['attachments']> = [];
    if (Array.isArray(item.attachments)) {
      for (const att of item.attachments) {
        if (!att?.file_name || !att?.data_base64) continue;
        const check = validateClinicalResultFileUpload({
          file_name: att.file_name,
          mime_type: att.mime_type,
          data_base64: att.data_base64,
        });
        if (!check.valid) return { error: check.error };
        attachments.push({
          id: `refatt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          file_name: String(att.file_name).trim(),
          mime_type: check.normalizedMime,
          size_bytes: check.sizeBytes,
          data_base64: check.cleanBase64,
        });
      }
    }
    detailSummaryTitle = String(item.specialty_required).trim();
    linkedRef = {
      id: `cref-${Date.now()}-${indexOffset}-${crypto.randomBytes(2).toString('hex')}`,
      document_id: docId,
      document_reference: docRef,
      patient_id: appt.customer_id,
      consultation_id: appt.id,
      practitioner_id: prof?.id || appt.professional_id,
      facility_id: appt.facility_id,
      specialty_required: String(item.specialty_required).trim(),
      preferred_facility_or_specialist: item.preferred_facility_or_specialist
        ? String(item.preferred_facility_or_specialist).trim()
        : undefined,
      reason_for_referral: String(item.reason_for_referral).trim(),
      relevant_clinical_history: String(item.relevant_clinical_history || appt.reason_notes || appt.customer_summary || 'Evaluated during consultation').trim(),
      working_diagnosis: item.working_diagnosis ? String(item.working_diagnosis).trim() : undefined,
      requested_assessment_or_intervention: String(item.requested_assessment_or_intervention).trim(),
      priority,
      attachments,
      status: 'Issued',
      audit_metadata: { created_by: user.id },
      created_at: now,
      updated_at: now,
    };
  }

  const expiresDate = new Date();
  expiresDate.setDate(expiresDate.getDate() + (docType === 'medication_prescription' ? 30 : 90));

  const doc: ClinicalDocumentRecord = {
    id: docId,
    document_reference: docRef,
    verification_code: verifyCode,
    qr_payload: qrPayload,
    document_type: docType,
    title: String(item.title || getDefaultTitle(docType, detailSummaryTitle)).trim(),
    patient_id: appt.customer_id,
    patient_name: appt.customer_name,
    patient_phone: appt.customer_phone,
    patient_dob: cust?.dob,
    consultation_id: appt.id,
    appointment_number: appt.appointment_number,
    consultation_date: appt.scheduled_date || appt.created_at.split('T')[0],
    practitioner_id: prof?.id || appt.professional_id,
    practitioner_user_id: prof?.user_id || user.id,
    practitioner_name: prof?.full_name || appt.professional_name,
    practitioner_reg_number: prof?.registration_number || appt.professional_reg_number,
    practitioner_category: discipline,
    practitioner_qualifications: prof?.qualifications?.join(', ') || discipline,
    facility_id: appt.facility_id,
    facility_name: appt.facility_name,
    facility_phone: facility?.phone,
    facility_address: facility?.address,
    status: 'Issued',
    results_status: 'Awaiting Results',
    linked_prescription_id: linkedRx?.id,
    linked_lab_request_id: linkedLab?.id,
    linked_referral_id: linkedRef?.id,
    priority,
    expires_at: expiresDate.toISOString(),
    practitioner_signature: signature,
    signed_at: now,
    issued_at: now,
    version: 1,
    version_history: [
      {
        version: 1,
        document_id: docId,
        document_reference: docRef,
        reason: 'Initial practitioner issuance',
        updated_by_id: user.id,
        updated_by_name: user.name,
        timestamp: now,
      },
    ],
    pdf_base64: '',
    pdf_file_name: `${docRef}_${appt.customer_name.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`,
    audit_metadata: {
      created_by: user.id,
      ip_address: ipAddress,
      source_context: item.source_context === 'results_review' ? 'results_review' : 'consultation',
    },
    created_at: now,
    updated_at: now,
  };

  doc.pdf_base64 = generateClinicalDocumentPdfBuffer({
    document: doc,
    prescription: linkedRx,
    labRequest: linkedLab,
    referral: linkedRef,
  }).toString('base64');

  return { doc, linkedRx, linkedLab, linkedRef, rxSafetyMeta };
}

function authorizePractitionerForConsultation(
  req: AuthedReq,
  res: Response,
  db: ContinuityDbState,
  consultationId: string,
  action: 'READ' | 'CREATE' | 'UPDATE'
) {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role === 'patient' || user.role === 'superadmin') {
    res.status(403).json({ error: 'Only authorised clinical practitioners may preview or issue clinical documents.' });
    return null;
  }

  const appt = db.consultationAppointments.find((a) => a.id === consultationId);
  if (!appt) {
    res.status(404).json({ error: 'Consultation appointment not found.' });
    return null;
  }

  const auth = centreRbacEngine.authorize({
    user,
    facilityId: appt.facility_id,
    category: 'clinical_consultations',
    action,
    target: { appointment_id: appt.id, patient_id: appt.customer_id, professional_id: appt.professional_id },
  });
  if (!auth.allowed) {
    res.status(auth.status).json({ error: auth.error, code: auth.code });
    return null;
  }

  const prof = db.professionals.find((p) => p.id === appt.professional_id) || resolveUserPractitioner(db, user);
  return { user, appt, prof };
}

clinicalContinuityRouter.post('/api/clinical-continuity/consultations/:consultationId/preview', (req: AuthedReq, res: Response) => {
  const db = ensureContinuityCollections();
  const ctx = authorizePractitionerForConsultation(req, res, db, req.params.consultationId, 'READ');
  if (!ctx) return;

  const items = Array.isArray(req.body?.documents) ? req.body.documents : [req.body];
  if (items.length === 0) {
    return res.status(400).json({ error: 'Provide at least one clinical document to preview.' });
  }

  const previews = [];
  for (let i = 0; i < items.length; i++) {
    const built = buildDraftDocumentBundle({
      db,
      appt: ctx.appt,
      prof: ctx.prof,
      user: ctx.user,
      item: items[i],
      indexOffset: i,
      ipAddress: getClientIp(req),
    });
    if ('error' in built) {
      return res.status(400).json({ error: built.error });
    }
    previews.push({
      document: { ...built.doc, status: 'Draft' as ClinicalDocumentStatus },
      prescription: built.linkedRx,
      lab_request: built.linkedLab,
      referral: built.linkedRef,
    });
  }

  res.json({ success: true, previews });
});

clinicalContinuityRouter.post('/api/clinical-continuity/consultations/:consultationId/issue', async (req: AuthedReq, res: Response) => {
  const db = ensureContinuityCollections();
  const ctx = authorizePractitionerForConsultation(req, res, db, req.params.consultationId, 'CREATE');
  if (!ctx) return;

  const { user, appt, prof } = ctx;
  const items = Array.isArray(req.body?.documents) ? req.body.documents : [req.body];
  if (items.length === 0) {
    return res.status(400).json({ error: 'Provide at least one clinical document to issue.' });
  }

  const builtList = [];
  for (let i = 0; i < items.length; i++) {
    const built = buildDraftDocumentBundle({
      db,
      appt,
      prof,
      user,
      item: items[i],
      indexOffset: i,
      ipAddress: getClientIp(req),
    });
    if ('error' in built) {
      return res.status(400).json({ error: built.error });
    }
    builtList.push(built);
  }

  const createdDocs = [];
  const now = new Date().toISOString();

  const insertedDocIds: string[] = [];
  const insertedRxIds: string[] = [];
  const insertedLegacyRxIds: string[] = [];
  const insertedLabIds: string[] = [];
  const insertedRefIds: string[] = [];
  const legacyRxBatch: ConsultationPrescriptionPdfRecord[] = [];

  for (const b of builtList) {
    db.clinicalDocuments.unshift(b.doc);
    insertedDocIds.push(b.doc.id);
    if (b.linkedRx && b.rxSafetyMeta) {
      db.clinicalPrescriptions.unshift(b.linkedRx);
      insertedRxIds.push(b.linkedRx.id);

      const { patientCtx, pracCtx, encCtx, safetyResult, patient_instructions, internal_notes, stewardship_override_reason } = b.rxSafetyMeta;
      // Full-parity ConsultationPrescriptionPdfRecord (same fields as facilityRouter rxRecord — never stripped)
      const legacyRx: ConsultationPrescriptionPdfRecord = {
        id: b.doc.id,
        prescription_reference: b.doc.document_reference,
        verification_code: b.doc.verification_code,
        appointment_id: appt.id,
        appointment_number: appt.appointment_number,
        facility_id: appt.facility_id,
        facility_name: pracCtx.facility_name,
        facility_phone: pracCtx.facility_phone,
        facility_address: pracCtx.facility_address,
        facility_license_number: pracCtx.facility_license_number,
        facility_email: pracCtx.facility_email,
        patient_id: patientCtx.id,
        patient_number: patientCtx.patient_number,
        patient_name: patientCtx.full_name,
        patient_phone: patientCtx.phone,
        patient_dob: patientCtx.dob,
        patient_sex: patientCtx.sex,
        patient_weight_kg: patientCtx.weight_kg,
        patient_address: patientCtx.address,
        allergy_status: patientCtx.allergy_status,
        patient_allergies: patientCtx.allergies,
        allergy_verified_by: patientCtx.allergy_verified_by,
        allergy_verified_at: patientCtx.allergy_verified_at,
        practitioner_id: pracCtx.id,
        practitioner_name: pracCtx.full_name,
        practitioner_qualifications: pracCtx.qualifications || b.doc.practitioner_category,
        practitioner_category: b.doc.practitioner_category,
        practitioner_reg_number: pracCtx.registration_number,
        practitioner_regulator: pracCtx.regulator,
        diagnosis_indication: encCtx.diagnosis_summary,
        general_instructions: b.linkedRx.general_instructions,
        patient_instructions,
        internal_notes,
        stewardship_override_reason,
        late_signing_reason: encCtx.late_signing_reason,
        consultation_date: encCtx.consultation_date,
        valid_until: safetyResult.calculated_valid_until,
        medications: safetyResult.sanitized_medications as any,
        practitioner_signature: b.doc.practitioner_signature,
        issued_at: b.doc.issued_at,
        pdf_base64: b.doc.pdf_base64,
        pdf_file_name: b.doc.pdf_file_name,
        status: 'issued',
        quantity_dispensed_total: 0,
        dispensing_history: [],
        shared_pharmacy_ids: [],
        fulfilment_request_ids: [],
        audit_flags: safetyResult.audit_flags,
        created_at: now,
        updated_at: now,
      };
      db.consultationPrescriptions.unshift(legacyRx);
      insertedLegacyRxIds.push(legacyRx.id);
      legacyRxBatch.push(legacyRx);
    }
    if (b.linkedLab) {
      db.clinicalLaboratoryRequests.unshift(b.linkedLab);
      insertedLabIds.push(b.linkedLab.id);
    }
    if (b.linkedRef) {
      db.clinicalSpecialistReferrals.unshift(b.linkedRef);
      insertedRefIds.push(b.linkedRef.id);
    }
  }

  storageManager.saveImmediate();

  // Dual-write all issued prescriptions to Supabase; fail closed before issuing PDF/QR response
  const mustPersistSupabase = process.env.NODE_ENV === 'production' || supabaseRepository.isConfigured();
  if (mustPersistSupabase && legacyRxBatch.length > 0) {
    for (const lrx of legacyRxBatch) {
      const supaRes = await supabaseRepository.insertConsultationPrescriptionToSupabase(lrx);
      if (!supaRes.ok) {
        db.clinicalDocuments = db.clinicalDocuments.filter((d) => !insertedDocIds.includes(d.id));
        db.clinicalPrescriptions = db.clinicalPrescriptions.filter((r) => !insertedRxIds.includes(r.id));
        db.consultationPrescriptions = db.consultationPrescriptions.filter((r) => !insertedLegacyRxIds.includes(r.id));
        db.clinicalLaboratoryRequests = db.clinicalLaboratoryRequests.filter((r) => !insertedLabIds.includes(r.id));
        db.clinicalSpecialistReferrals = db.clinicalSpecialistReferrals.filter((r) => !insertedRefIds.includes(r.id));
        storageManager.saveImmediate();
        return res.status(500).json({
          error: 'Authoritative database persistence failed. Clinical prescription PDF and QR verification code were not issued.',
          code: 'PRESCRIPTION_PERSISTENCE_FAILED',
          prescription_reference: lrx.prescription_reference,
        });
      }
      await supabaseRepository.emitSafetyAuditLogsFromFlags(lrx);
    }
  }

  for (const b of builtList) {
    if (b.linkedRx) {
      appt.prescription_ids = appt.prescription_ids || [];
      appt.prescription_ids.push(b.doc.id);
      appt.prescribed_medications = b.linkedRx.medications.map((m) => ({
        name: `${m.medicine_name} ${m.strength}`,
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
      }));
    }

    // Log clinical issuance audit
    logDocAccess({
      db,
      document_id: b.doc.id,
      document_reference: b.doc.document_reference,
      patient_id: b.doc.patient_id,
      consultation_id: appt.id,
      practitioner_id: b.doc.practitioner_id,
      facility_id: appt.facility_id,
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'DOCUMENT_ISSUED',
      outcome: 'allowed',
      details: `${b.doc.practitioner_name} signed and issued ${b.doc.document_type} (${b.doc.document_reference}) for consultation ${appt.appointment_number}.`,
      ip_address: getClientIp(req),
    });

    // Notify patient
    db.customerNotifications.unshift({
      id: `notif-cdoc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      customer_id: appt.customer_id,
      category: 'prescription',
      title: `New Clinical Document Ready (${b.doc.document_reference})`,
      message: `${b.doc.practitioner_name} issued "${b.doc.title}" (Ref: ${b.doc.document_reference}). View, download PDF, send to an AfyaConnect partner facility, or upload offline results under My Clinical Documents.`,
      timestamp: now,
      read: false,
      link_tab: 'clinical_documents',
      reference_id: b.doc.id,
    });

    addDocumentNotification({
      db,
      document_id: b.doc.id,
      patient_id: appt.customer_id,
      consultation_id: appt.id,
      practitioner_id: b.doc.practitioner_id,
      facility_id: appt.facility_id,
      recipient_user_id: appt.customer_id,
      recipient_role: 'patient',
      event_type: b.doc.document_type === 'medication_prescription' ? 'new_prescription_issued' : 'new_referral_issued',
      title: `New ${b.doc.title}`,
      message: `${b.doc.practitioner_name} (${b.doc.facility_name}) issued ${b.doc.document_reference}.`,
    });

    const signed = buildSignedDocumentUrls(b.doc.id, user.id, db, b.doc);
    createdDocs.push({
      ...b.doc,
      pdf_base64: undefined,
      ...signed,
    });
  }

  appt.updated_at = now;
  storageManager.saveImmediate();

  res.status(201).json({
    success: true,
    issued_count: createdDocs.length,
    documents: createdDocs,
  });
});

// Audited Practitioner Amendment (preserves original immutable document)
clinicalContinuityRouter.post('/api/clinical-continuity/documents/:docId/amend', async (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({
      error: 'IMMUTABLE_CLINICAL_DOCUMENT: Only authorised practitioners may issue an audited amendment.',
    });
  }

  const db = ensureContinuityCollections();
  const orig = db.clinicalDocuments.find((d) => d.id === req.params.docId);
  if (!orig) return res.status(404).json({ error: 'Original clinical document not found.' });

  const auth = centreRbacEngine.authorize({
    user,
    facilityId: orig.facility_id,
    category: 'clinical_consultations',
    action: 'UPDATE',
    target: { appointment_id: orig.consultation_id, patient_id: orig.patient_id, professional_id: orig.practitioner_id },
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const reason = String(req.body?.amendment_reason || '').trim();
  if (!reason || reason.length < 4) {
    return res.status(400).json({ error: 'An explicit clinical amendment_reason is required.' });
  }

  const appt = db.consultationAppointments.find((a) => a.id === orig.consultation_id);
  if (!appt) return res.status(404).json({ error: 'Linked consultation not found.' });

  const prof = db.professionals.find((p) => p.id === orig.practitioner_id) || resolveUserPractitioner(db, user);
  const built = buildDraftDocumentBundle({
    db,
    appt,
    prof,
    user,
    item: {
      ...req.body,
      document_type: orig.document_type,
      source_context: 'amendment',
    },
    indexOffset: 1,
    ipAddress: getClientIp(req),
  });
  if ('error' in built) {
    return res.status(400).json({ error: built.error });
  }

  const now = new Date().toISOString();
  const nextVersion = orig.version + 1;
  built.doc.version = nextVersion;
  built.doc.amended_from_document_id = orig.id;
  built.doc.amendment_reason = reason;
  built.doc.version_history = [
    ...orig.version_history,
    {
      version: nextVersion,
      document_id: built.doc.id,
      document_reference: built.doc.document_reference,
      reason,
      updated_by_id: user.id,
      updated_by_name: user.name,
      timestamp: now,
    },
  ];
  built.doc.pdf_base64 = generateClinicalDocumentPdfBuffer({
    document: built.doc,
    prescription: built.linkedRx,
    labRequest: built.linkedLab,
    referral: built.linkedRef,
  }).toString('base64');

  // Preserve original document record untouched clinically; only mark superseded metadata
  orig.superseded_by_document_id = built.doc.id;
  orig.updated_at = now;

  db.clinicalDocuments.unshift(built.doc);
  let amendedLegacyRx: ConsultationPrescriptionPdfRecord | undefined;
  if (built.linkedRx && built.rxSafetyMeta) {
    db.clinicalPrescriptions.unshift(built.linkedRx);
    const { patientCtx, pracCtx, encCtx, safetyResult, patient_instructions, internal_notes, stewardship_override_reason } = built.rxSafetyMeta;
    amendedLegacyRx = {
      id: built.doc.id,
      prescription_reference: built.doc.document_reference,
      verification_code: built.doc.verification_code,
      appointment_id: appt.id,
      appointment_number: appt.appointment_number,
      facility_id: appt.facility_id,
      facility_name: pracCtx.facility_name,
      facility_phone: pracCtx.facility_phone,
      facility_address: pracCtx.facility_address,
      facility_license_number: pracCtx.facility_license_number,
      facility_email: pracCtx.facility_email,
      patient_id: patientCtx.id,
      patient_number: patientCtx.patient_number,
      patient_name: patientCtx.full_name,
      patient_phone: patientCtx.phone,
      patient_dob: patientCtx.dob,
      patient_sex: patientCtx.sex,
      patient_weight_kg: patientCtx.weight_kg,
      patient_address: patientCtx.address,
      allergy_status: patientCtx.allergy_status,
      patient_allergies: patientCtx.allergies,
      allergy_verified_by: patientCtx.allergy_verified_by,
      allergy_verified_at: patientCtx.allergy_verified_at,
      practitioner_id: pracCtx.id,
      practitioner_name: pracCtx.full_name,
      practitioner_qualifications: pracCtx.qualifications || built.doc.practitioner_category,
      practitioner_category: built.doc.practitioner_category,
      practitioner_reg_number: pracCtx.registration_number,
      practitioner_regulator: pracCtx.regulator,
      diagnosis_indication: encCtx.diagnosis_summary,
      general_instructions: built.linkedRx.general_instructions,
      patient_instructions,
      internal_notes,
      stewardship_override_reason,
      late_signing_reason: encCtx.late_signing_reason,
      consultation_date: encCtx.consultation_date,
      valid_until: safetyResult.calculated_valid_until,
      medications: safetyResult.sanitized_medications as any,
      practitioner_signature: built.doc.practitioner_signature,
      issued_at: built.doc.issued_at,
      pdf_base64: built.doc.pdf_base64,
      pdf_file_name: built.doc.pdf_file_name,
      status: 'issued',
      quantity_dispensed_total: 0,
      dispensing_history: [],
      shared_pharmacy_ids: [],
      fulfilment_request_ids: [],
      supersedes_ref: orig.document_reference,
      audit_flags: safetyResult.audit_flags,
      created_at: now,
      updated_at: now,
    };
    db.consultationPrescriptions.unshift(amendedLegacyRx);
  }
  if (built.linkedLab) db.clinicalLaboratoryRequests.unshift(built.linkedLab);
  if (built.linkedRef) db.clinicalSpecialistReferrals.unshift(built.linkedRef);

  const origLegacyRx = db.consultationPrescriptions.find((r) => r.id === orig.id);
  const prevOrigStatus = origLegacyRx?.status;
  if (origLegacyRx) {
    origLegacyRx.status = 'superseded';
    origLegacyRx.superseded_by_ref = built.doc.document_reference;
    origLegacyRx.updated_at = now;
  }

  storageManager.saveImmediate();

  const mustPersistSupabase = process.env.NODE_ENV === 'production' || supabaseRepository.isConfigured();
  if (mustPersistSupabase && amendedLegacyRx) {
    const supaRes = await supabaseRepository.insertConsultationPrescriptionToSupabase(amendedLegacyRx);
    if (!supaRes.ok) {
      db.clinicalDocuments = db.clinicalDocuments.filter((d) => d.id !== built.doc.id);
      if (built.linkedRx) db.clinicalPrescriptions = db.clinicalPrescriptions.filter((r) => r.id !== built.linkedRx!.id);
      db.consultationPrescriptions = db.consultationPrescriptions.filter((r) => r.id !== amendedLegacyRx!.id);
      delete orig.superseded_by_document_id;
      if (origLegacyRx && prevOrigStatus) {
        origLegacyRx.status = prevOrigStatus;
        delete origLegacyRx.superseded_by_ref;
      }
      storageManager.saveImmediate();
      return res.status(500).json({
        error: 'Authoritative database persistence failed. Amended prescription PDF and QR code were not issued.',
        code: 'PRESCRIPTION_PERSISTENCE_FAILED',
        prescription_reference: amendedLegacyRx.prescription_reference,
      });
    }
    await supabaseRepository.updateConsultationPrescriptionInSupabase(orig.id, {
      prescription_reference: orig.document_reference,
      status: 'superseded',
      superseded_by_ref: built.doc.document_reference,
      updated_at: now,
    });
    await supabaseRepository.insertPrescriptionSafetyAuditLog({
      prescription_id: orig.id,
      prescription_reference: orig.document_reference,
      facility_id: orig.facility_id,
      prescriber_id: user.id,
      prescriber_name: user.name,
      event_type: 'PRESCRIPTION_SUPERSEDED',
      reason,
      metadata: { superseded_by_ref: built.doc.document_reference, new_version: nextVersion },
    });
    await supabaseRepository.emitSafetyAuditLogsFromFlags(amendedLegacyRx);
  }

  logDocAccess({
    db,
    document_id: built.doc.id,
    document_reference: built.doc.document_reference,
    patient_id: orig.patient_id,
    consultation_id: orig.consultation_id,
    practitioner_id: orig.practitioner_id,
    facility_id: orig.facility_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'DOCUMENT_AMENDED',
    outcome: 'allowed',
    details: `${user.name} issued v${nextVersion} (${built.doc.document_reference}) superseding ${orig.document_reference}. Reason: ${reason}`,
    ip_address: getClientIp(req),
  });

  db.customerNotifications.unshift({
    id: `notif-amend-${Date.now()}`,
    customer_id: orig.patient_id,
    category: 'prescription',
    title: `Amended Clinical Document Issued (${built.doc.document_reference})`,
    message: `${user.name} issued an updated version (v${nextVersion}) of ${orig.document_reference}. Reason: ${reason}. Original document remains preserved in Document History.`,
    timestamp: now,
    read: false,
    link_tab: 'clinical_documents',
    reference_id: built.doc.id,
  });

  storageManager.saveImmediate();
  const signed = buildSignedDocumentUrls(built.doc.id, user.id, db, built.doc);
  res.status(201).json({
    success: true,
    amended_document: { ...built.doc, pdf_base64: undefined, ...signed },
    original_document_id: orig.id,
  });
});

clinicalContinuityRouter.get('/api/clinical-continuity/consultations/:consultationId/documents', (req: AuthedReq, res: Response) => {
  const db = ensureContinuityCollections();
  const ctx = authorizePractitionerForConsultation(req, res, db, req.params.consultationId, 'READ');
  if (!ctx) return;

  const docs = db.clinicalDocuments
    .filter((d) => d.consultation_id === ctx.appt.id)
    .map((doc) => {
      const signed = buildSignedDocumentUrls(doc.id, ctx.user.id, db, doc);
      const submissions = db.referralSubmissions.filter((s) => s.document_id === doc.id);
      const reviews = db.practitionerResultsReviews.filter((r) => r.document_id === doc.id);
      const access_logs = db.clinicalDocumentAccessLogs.filter((l) => l.document_id === doc.id);
      return {
        ...doc,
        pdf_base64: undefined,
        ...signed,
        submissions,
        reviews,
        access_logs,
      };
    });

  res.json({ consultation: ctx.appt, documents: docs });
});

// ============================================================================
// 3. PATIENT WORKFLOW: MY CLINICAL DOCUMENTS, IMMUTABILITY & HISTORY
// ============================================================================
clinicalContinuityRouter.get('/api/clinical-continuity/patient/documents', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const requestedPatientId = (req.query.patient_id as string) || user.id;

  // Enforce strict patient isolation
  if (user.role === 'patient' && requestedPatientId !== user.id) {
    logDocAccess({
      db,
      document_id: 'cross-patient-query',
      patient_id: requestedPatientId,
      consultation_id: 'unknown',
      practitioner_id: 'unknown',
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'ACCESS_DENIED',
      outcome: 'denied',
      details: `Patient ${user.id} attempted to list clinical documents for patient ${requestedPatientId}.`,
      ip_address: getClientIp(req),
    });
    storageManager.saveImmediate();
    return res.status(403).json({ error: 'FORBIDDEN: You can only view your own clinical documents.' });
  }
  if (user.role === 'superadmin') {
    return res.status(403).json({ error: 'Kenya DPA 2019: SuperAdmin cannot read patient clinical documents.' });
  }
  if (user.role !== 'patient' && !db.consultationAppointments.some((a) => a.customer_id === requestedPatientId && isFacilityMember(user, a.facility_id))) {
    return res.status(403).json({ error: 'No clinical relationship with requested patient.' });
  }

  const docs = db.clinicalDocuments
    .filter((d) => d.patient_id === requestedPatientId)
    .map((doc) => {
      const signed = buildSignedDocumentUrls(doc.id, user.id, db, doc);
      const submissions = db.referralSubmissions
        .filter((s) => s.document_id === doc.id)
        .map((sub) => {
          const ticket = sub.linked_ticket_id ? db.prescriptionTickets.find((t) => t.id === sub.linked_ticket_id) : undefined;
          let syncedStatus = sub.status;
          if (ticket) {
            if (ticket.status === 'COMPLETED' || ticket.status === 'READY FOR COLLECTION' || ticket.status === 'OUT FOR DELIVERY') {
              syncedStatus = ticket.status === 'COMPLETED' ? 'Fulfilled' : 'In Progress';
            } else if (ticket.opened_by_pharmacy && sub.status === 'Submitted to Partner Facility') {
              syncedStatus = 'Acknowledged by Facility';
            }
          }
          const responses = db.referralFacilityResponses
            .filter((r) => r.submission_id === sub.id)
            .map((r) => ({
              ...r,
              report_files: (r.report_files || []).map((rf) => ({
                id: rf.id,
                file_name: rf.file_name,
                mime_type: rf.mime_type,
                size_bytes: rf.size_bytes,
              })),
            }));
          return {
            ...sub,
            status: syncedStatus,
            ticket_status: ticket?.status,
            quotation_total_kes: ticket?.quotation?.grand_total_kes,
            responses,
          };
        });
      const reviews = db.practitionerResultsReviews.filter((r) => r.document_id === doc.id);
      const access_logs = db.clinicalDocumentAccessLogs.filter((l) => l.document_id === doc.id);
      return {
        ...doc,
        pdf_base64: undefined,
        ...signed,
        submissions,
        reviews,
        access_logs,
      };
    });

  const notifications = db.documentNotifications.filter((n) => n.patient_id === requestedPatientId && n.recipient_role === 'patient');
  res.json({ documents: docs, notifications });
});

clinicalContinuityRouter.post('/api/clinical-continuity/documents/:docId/track-event', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const doc = db.clinicalDocuments.find((d) => d.id === req.params.docId);
  if (!doc) return res.status(404).json({ error: 'Clinical document not found.' });

  if (user.role === 'patient' && doc.patient_id !== user.id) {
    logDocAccess({
      db,
      document_id: doc.id,
      document_reference: doc.document_reference,
      patient_id: doc.patient_id,
      consultation_id: doc.consultation_id,
      practitioner_id: doc.practitioner_id,
      facility_id: doc.facility_id,
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'ACCESS_DENIED',
      outcome: 'denied',
      details: `Blocked cross-patient track-event attempt on ${doc.document_reference}.`,
      ip_address: getClientIp(req),
    });
    storageManager.saveImmediate();
    return res.status(403).json({ error: 'FORBIDDEN: Document belongs to another patient.' });
  }

  const event = String(req.body?.event || 'view');
  const now = new Date().toISOString();

  if (event === 'view') {
    if (doc.status === 'Issued') doc.status = 'Viewed by Patient';
    doc.viewed_at = doc.viewed_at || now;
    logDocAccess({
      db,
      document_id: doc.id,
      document_reference: doc.document_reference,
      patient_id: doc.patient_id,
      consultation_id: doc.consultation_id,
      practitioner_id: doc.practitioner_id,
      facility_id: doc.facility_id,
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'VIEWED_BY_PATIENT',
      outcome: 'allowed',
      details: `Patient viewed clinical document ${doc.document_reference}`,
      ip_address: getClientIp(req),
    });
  } else if (event === 'download') {
    if (doc.status === 'Issued' || doc.status === 'Viewed by Patient') doc.status = 'Downloaded';
    doc.downloaded_at = doc.downloaded_at || now;
    logDocAccess({
      db,
      document_id: doc.id,
      document_reference: doc.document_reference,
      patient_id: doc.patient_id,
      consultation_id: doc.consultation_id,
      practitioner_id: doc.practitioner_id,
      facility_id: doc.facility_id,
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'DOWNLOADED_PDF',
      outcome: 'allowed',
      details: `Patient downloaded PDF of ${doc.document_reference}`,
      ip_address: getClientIp(req),
    });
  } else if (event === 'archive' || event === 'unarchive') {
    doc.archived_by_patient = event === 'archive';
  }

  doc.updated_at = now;
  storageManager.saveImmediate();
  res.json({ success: true, status: doc.status, archived_by_patient: Boolean(doc.archived_by_patient) });
});

// Explicit Patient Modification Block
clinicalContinuityRouter.all('/api/clinical-continuity/documents/:docId', (req: AuthedReq, res: Response, next) => {
  if (!['PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const doc = db.clinicalDocuments.find((d) => d.id === req.params.docId);
  logDocAccess({
    db,
    document_id: req.params.docId,
    document_reference: doc?.document_reference,
    patient_id: doc?.patient_id || user.id,
    consultation_id: doc?.consultation_id || 'unknown',
    practitioner_id: doc?.practitioner_id || 'unknown',
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'ACCESS_DENIED',
    outcome: 'denied',
    details: `Blocked ${req.method} modification attempt on immutable clinical document ${req.params.docId}.`,
    ip_address: getClientIp(req),
  });
  storageManager.saveImmediate();
  return res.status(403).json({
    error: 'IMMUTABLE_CLINICAL_DOCUMENT: Patients and external actors cannot alter practitioner-issued clinical documents.',
    code: 'IMMUTABLE_CLINICAL_DOCUMENT',
  });
});

// Single Document Read (Strict Patient Ownership, Issuing Facility, or Active Consented Partner Facility)
clinicalContinuityRouter.get('/api/clinical-continuity/documents/:docId', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const doc = db.clinicalDocuments.find((d) => d.id === req.params.docId);
  if (!doc) return res.status(404).json({ error: 'Clinical document not found.' });

  if (user.role === 'superadmin') {
    logDocAccess({
      db,
      document_id: doc.id,
      document_reference: doc.document_reference,
      patient_id: doc.patient_id,
      consultation_id: doc.consultation_id,
      practitioner_id: doc.practitioner_id,
      actor: { id: user.id, name: user.name, role: user.role },
      action: 'ACCESS_DENIED',
      outcome: 'denied',
      details: 'Kenya DPA 2019: SuperAdmin blocked from direct raw clinical document inspection.',
      ip_address: getClientIp(req),
    });
    storageManager.saveImmediate();
    return res.status(403).json({ error: 'Kenya DPA 2019: SuperAdmin cannot read raw patient clinical documents.' });
  }

  if (user.role === 'patient') {
    if (doc.patient_id !== user.id) {
      logDocAccess({
        db,
        document_id: doc.id,
        document_reference: doc.document_reference,
        patient_id: doc.patient_id,
        consultation_id: doc.consultation_id,
        practitioner_id: doc.practitioner_id,
        actor: { id: user.id, name: user.name, role: user.role },
        action: 'ACCESS_DENIED',
        outcome: 'denied',
        details: `Patient ${user.id} attempted unauthorized access to clinical document ${doc.document_reference} owned by ${doc.patient_id}.`,
        ip_address: getClientIp(req),
      });
      storageManager.saveImmediate();
      return res.status(403).json({ error: 'FORBIDDEN: You can only access your own clinical documents.' });
    }
  } else {
    const isIssuingFacility = isFacilityMember(user, doc.facility_id);
    const hasActivePartnerConsent = db.referralSubmissions.some(
      (s) =>
        s.document_id === doc.id &&
        isFacilityMember(user, s.target_facility_id) &&
        s.consent_granted &&
        !s.consent_revoked
    );
    if (!isIssuingFacility && !hasActivePartnerConsent) {
      logDocAccess({
        db,
        document_id: doc.id,
        document_reference: doc.document_reference,
        patient_id: doc.patient_id,
        consultation_id: doc.consultation_id,
        practitioner_id: doc.practitioner_id,
        facility_id: user.pharmacy_id,
        actor: { id: user.id, name: user.name, role: user.role },
        action: 'ACCESS_DENIED',
        outcome: 'denied',
        details: `Facility actor ${user.id} (${user.pharmacy_id}) attempted unauthorized/revoked access to ${doc.document_reference}.`,
        ip_address: getClientIp(req),
      });
      storageManager.saveImmediate();
      return res.status(403).json({ error: 'FORBIDDEN: No active patient consent or clinical authorization for this document.' });
    }
  }

  const signed = buildSignedDocumentUrls(doc.id, user.id, db, doc);
  const submissions = db.referralSubmissions.filter((s) => s.document_id === doc.id);
  const reviews = db.practitionerResultsReviews.filter((r) => r.document_id === doc.id);
  const access_logs = db.clinicalDocumentAccessLogs.filter((l) => l.document_id === doc.id);

  res.json({
    document: {
      ...doc,
      pdf_base64: undefined,
      ...signed,
      submissions,
      reviews,
      access_logs,
    },
  });
});

// ============================================================================
// 4. PARTNER FACILITY DIRECTORY, SUBMISSION & CONSENT REVOCATION
// ============================================================================
clinicalContinuityRouter.get('/api/clinical-continuity/partner-directory', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const docType = (req.query.document_type as ClinicalDocumentType) || 'medication_prescription';
  const search = String(req.query.search || '').trim().toLowerCase();
  const county = String(req.query.county || '').trim().toLowerCase();
  const eligible = getEligibleFacilityCategories(docType);

  const facilities = db.pharmacies
    .filter((f) => f.status === 'active')
    .map((f) => {
      const fServices = db.professionalServices.filter((s) => s.facility_id === f.id && s.is_active);
      const fPros = db.professionals.filter((p) => p.facility_id === f.id && p.verification_status === 'verified' && p.status === 'active');
      const category = inferFacilityPartnerCategory(f, fServices, fPros);
      return {
        facility: f,
        category,
        services: fServices,
        practitioners: fPros,
      };
    })
    .filter((item) => eligible.includes(item.category))
    .filter((item) => {
      if (county && county !== 'all' && item.facility.county.toLowerCase() !== county) return false;
      if (search) {
        const hay = [
          item.facility.name,
          item.facility.county,
          item.facility.address,
          item.category,
          ...item.services.map((s) => `${s.name} ${s.service_category || ''}`),
          ...item.practitioners.map((p) => `${p.full_name} ${p.category_name} ${(p.specializations || []).join(' ')}`),
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(search);
      }
      return true;
    })
    .sort((a, b) => {
      // Prioritize exact specialty category match first (e.g., laboratory before hospital_specialist for lab requests)
      const aPrimary = a.category === eligible[0] ? 0 : 1;
      const bPrimary = b.category === eligible[0] ? 0 : 1;
      return aPrimary - bPrimary;
    })
    .map((item) => ({
      id: item.facility.id,
      name: item.facility.name,
      facility_type: item.facility.facility_type || 'pharmacy',
      partner_category: item.category,
      county: item.facility.county,
      address: item.facility.address,
      phone: item.facility.phone,
      email: item.facility.email,
      operating_hours: item.facility.consultation_config
        ? `${item.facility.consultation_config.start_time} – ${item.facility.consultation_config.end_time}`
        : 'Mon–Sat · 08:00 – 18:00',
      services: item.services.map((s) => ({ id: s.id, name: s.name, category_name: s.service_category, fee_kes: s.fee_kes })),
      practitioners: item.practitioners.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        category_name: p.category_name,
        specialties: p.specializations,
      })),
    }));

  res.json({ document_type: docType, eligible_categories: eligible, facilities });
});

clinicalContinuityRouter.post('/api/clinical-continuity/documents/:docId/submit-partner', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const doc = db.clinicalDocuments.find((d) => d.id === req.params.docId);
  if (!doc) return res.status(404).json({ error: 'Clinical document not found.' });

  if (user.role === 'patient' && doc.patient_id !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN: You can only submit your own clinical documents.' });
  }
  if (user.role !== 'patient' && !isFacilityMember(user, doc.facility_id)) {
    return res.status(403).json({ error: 'Unauthorised actor for partner referral submission.' });
  }

  const { target_facility_id, target_practitioner_id, consent_granted, fulfilment_mode, delivery_address, patient_notes } = req.body || {};
  if (!consent_granted) {
    return res.status(400).json({ error: 'Explicit patient consent is required before sharing clinical documents with a partner facility.' });
  }
  if (!target_facility_id) {
    return res.status(400).json({ error: 'target_facility_id is required.' });
  }

  const targetFacility = db.pharmacies.find((p) => p.id === target_facility_id && p.status === 'active');
  if (!targetFacility) return res.status(404).json({ error: 'Selected active partner facility not found.' });

  const fServices = db.professionalServices.filter((s) => s.facility_id === targetFacility.id && s.is_active);
  const fPros = db.professionals.filter((p) => p.facility_id === targetFacility.id && p.status === 'active');
  const partnerCategory = inferFacilityPartnerCategory(targetFacility, fServices, fPros);
  const eligible = getEligibleFacilityCategories(doc.document_type);
  if (!eligible.includes(partnerCategory)) {
    return res.status(400).json({
      error: `Selected facility "${targetFacility.name}" (${partnerCategory}) is not eligible to receive ${doc.document_type} documents.`,
    });
  }

  const targetPrac = target_practitioner_id ? db.professionals.find((p) => p.id === target_practitioner_id) : undefined;
  const now = new Date().toISOString();
  const subId = `rsub-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const trackingId = `TRK-${new Date().getFullYear()}-${String(db.referralSubmissions.length + 1001).padStart(4, '0')}`;

  let linkedTicketId: string | undefined;
  let linkedLabReqId: string | undefined;

  // Integrate with Pharmacy Prescription Ticket workflow
  if (doc.document_type === 'medication_prescription' && partnerCategory === 'pharmacy') {
    const rxDetail = db.clinicalPrescriptions.find((r) => r.id === doc.linked_prescription_id);
    const ticketId = `TKT-DRX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const medsSummaryText = (rxDetail?.medications || [])
      .map((m, idx) => `${idx + 1}. ${m.medicine_name} ${m.strength} (${m.dosage}, ${m.frequency} x ${m.duration}, Qty ${m.quantity})`)
      .join('; ');

    const freshPdfBase64 = generateClinicalDocumentPdfBuffer({
      document: doc,
      prescription: rxDetail,
    }).toString('base64');
    doc.pdf_base64 = freshPdfBase64;

    const newTicket: PrescriptionTicket = {
      id: ticketId,
      ticket_number: ticketId,
      customer_id: doc.patient_id,
      customer_name: doc.patient_name,
      customer_phone: doc.patient_phone || '+254 700 000 000',
      customer_email: user.email || 'patient@afyaconnect.co.ke',
      pharmacy_id: targetFacility.id,
      pharmacy_name: targetFacility.name,
      file_url: `data:application/pdf;base64,${freshPdfBase64}`,
      file_name: doc.pdf_file_name,
      file_type: 'pdf',
      submission_date: now,
      delivery_type: fulfilment_mode === 'collection' ? 'collection' : 'delivery',
      delivery_address: fulfilment_mode === 'delivery' ? delivery_address : undefined,
      status: 'NEW – AWAITING PHARMACY RESPONSE',
      opened_by_pharmacy: false,
      customer_notes: `Verified Clinical Rx ${doc.document_reference} (Code: ${doc.verification_code}) from ${doc.practitioner_name} (${doc.practitioner_reg_number}). Items: ${medsSummaryText}${patient_notes ? ` | Patient Note: ${patient_notes}` : ''}`,
      allow_generic: true,
      pickup_verification_code: fulfilment_mode === 'collection' ? String(Math.floor(100000 + Math.random() * 900000)) : undefined,
      pickup_verification_status: fulfilment_mode === 'collection' ? 'unverified' : undefined,
      clarification_thread: [],
      audit_trail: [
        {
          timestamp: now,
          user_id: user.id,
          user_name: doc.patient_name,
          user_role: 'customer',
          previous_status: 'NONE',
          new_status: 'NEW – AWAITING PHARMACY RESPONSE',
          comments: `Patient submitted Clinical Document ${doc.document_reference} to ${targetFacility.name} (Tracking: ${trackingId}). Consultation notes excluded.`,
        },
      ],
      created_at: now,
      updated_at: now,
    };
    db.prescriptionTickets.unshift(newTicket);
    linkedTicketId = ticketId;

    if (rxDetail) {
      const fReq: PrescriptionFulfilmentRequest = {
        id: `rxshare-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        request_reference: ticketId,
        prescription_id: doc.id,
        prescription_reference: doc.document_reference,
        verification_code: doc.verification_code,
        ticket_id: ticketId,
        customer_id: doc.patient_id,
        customer_name: doc.patient_name,
        customer_phone: doc.patient_phone || '+254 700 000 000',
        target_pharmacy_id: targetFacility.id,
        target_pharmacy_name: targetFacility.name,
        prescriber_name: doc.practitioner_name,
        prescriber_reg_number: doc.practitioner_reg_number,
        issuing_facility_name: doc.facility_name,
        medications: rxDetail.medications,
        patient_notes: patient_notes ? String(patient_notes).trim() : undefined,
        consent_confirmed: true,
        consent_timestamp: now,
        status: 'Submitted',
        created_at: now,
        updated_at: now,
      };
      db.prescriptionFulfilmentRequests.unshift(fReq);
    }

    dispatchNotification({
      event_key: `rx_ticket_new:${ticketId}`,
      recipient_role: 'pharmacist',
      recipient_roles: ['pharmacist', 'admin', 'pharmTech'],
      pharmacy_id: targetFacility.id,
      category: 'action_required',
      priority: 'pending_review',
      notification_type: 'new_prescription_ticket',
      workflow_type: 'prescription_quotation',
      title: 'New Prescription Ticket – Awaiting Response!',
      message: `${doc.patient_name} submitted Clinical Rx ${doc.document_reference} (Tracking: ${trackingId}) for availability verification & quotation.`,
      checklist_items: [
        'Review digital prescription & QR/Verification ID.',
        'Confirm medicine availability and inventory.',
        'Prepare and submit an itemised quotation.',
      ],
      action_label: 'Open Prescription Tickets →',
      target_tab: 'prescriptions:tickets:new',
      reference_id: ticketId,
      reference_number: doc.document_reference,
      entity_name: targetFacility.name,
      primary_owner_role: 'Pharmacist',
      escalation_role: 'Pharmacy Administrator',
      required_action: 'Review digital prescription & submit itemised quotation',
      sla_minutes: 30,
    });
  } else {
    // Integrate Lab / Imaging / Specialist request ticket in receiving centre
    if (doc.document_type === 'laboratory_request' || doc.document_type === 'imaging_request') {
      const labDetail = db.clinicalLaboratoryRequests.find((l) => l.id === doc.linked_lab_request_id);
      const labTicketId = `CLAB-${new Date().getFullYear()}-${String(db.centreLabRequests.length + 101).padStart(4, '0')}`;
      const labTicket: CentreLabRequestRecord = {
        id: labTicketId,
        facility_id: targetFacility.id,
        patient_id: doc.patient_id,
        patient_name: doc.patient_name,
        appointment_id: doc.consultation_id,
        requested_by_id: doc.practitioner_id,
        requested_by_name: `${doc.practitioner_name} (${doc.facility_name})`,
        test_panel: labDetail?.investigations.map((i) => i.test_name).join(', ') || doc.title,
        urgency: labDetail?.priority === 'Urgent' ? 'urgent' : 'routine',
        clinical_findings: `${labDetail?.clinical_indication || ''}${patient_notes ? ` | Patient Note: ${patient_notes}` : ''}`.trim(),
        status: 'ordered',
        created_at: now,
        updated_at: now,
      };
      db.centreLabRequests.unshift(labTicket);
      linkedLabReqId = labTicketId;
    }

    dispatchNotification({
      event_key: `clinical_referral:${trackingId}`,
      recipient_role: 'professional',
      recipient_roles: ['doctor', 'nurse', 'lab_technician', 'centre_admin', 'admin', 'pharmacist', 'professional'],
      pharmacy_id: targetFacility.id,
      category: doc.priority === 'Urgent' ? 'urgent' : 'action_required',
      priority: doc.priority === 'Urgent' ? 'urgent' : 'pending_review',
      notification_type: 'referral_submission_received',
      workflow_type: 'clinical_continuity',
      title: `New Incoming ${doc.document_type === 'specialist_referral' ? 'Specialist Referral' : 'Diagnostic/Lab Request'} (${trackingId})`,
      message: `${doc.patient_name} submitted ${doc.document_reference} from ${doc.practitioner_name} (${doc.facility_name}). Acknowledge & process in Receiving Desk.`,
      action_label: 'Open Receiving Desk →',
      target_tab: 'referrals_receiving',
      reference_id: subId,
      reference_number: trackingId,
      entity_name: targetFacility.name,
      primary_owner_role: doc.document_type === 'specialist_referral' ? 'Specialist Practitioner' : 'Laboratory / Diagnostic Lead',
      required_action: 'Acknowledge receipt and respond to referral/investigation ticket',
      sla_minutes: 60,
    });
  }

  const submission: ReferralSubmissionRecord = {
    id: subId,
    tracking_id: trackingId,
    document_id: doc.id,
    document_reference: doc.document_reference,
    document_type: doc.document_type,
    patient_id: doc.patient_id,
    patient_name: doc.patient_name,
    patient_phone: doc.patient_phone,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    practitioner_name: doc.practitioner_name,
    issuing_facility_id: doc.facility_id,
    issuing_facility_name: doc.facility_name,
    target_facility_id: targetFacility.id,
    target_facility_name: targetFacility.name,
    target_facility_category: partnerCategory,
    target_practitioner_id: targetPrac?.id,
    target_practitioner_name: targetPrac?.full_name,
    consent_granted: true,
    consent_timestamp: now,
    fulfilment_mode: fulfilment_mode || 'in_person',
    delivery_address: delivery_address ? String(delivery_address).trim() : undefined,
    patient_notes: patient_notes ? String(patient_notes).trim() : undefined,
    linked_ticket_id: linkedTicketId,
    linked_lab_request_id: linkedLabReqId,
    status: 'Submitted to Partner Facility',
    audit_metadata: { submitted_by: user.id, ip_address: getClientIp(req) },
    created_at: now,
    updated_at: now,
  };

  db.referralSubmissions.unshift(submission);
  if (['Issued', 'Viewed by Patient', 'Downloaded'].includes(doc.status)) {
    doc.status = 'Submitted to Partner Facility';
  }
  doc.updated_at = now;

  addDocumentNotification({
    db,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: targetFacility.id,
    recipient_role: 'facility',
    event_type: 'new_partner_submission',
    title: `Incoming Referral ${trackingId}`,
    message: `${doc.patient_name} shared ${doc.document_reference} with ${targetFacility.name}.`,
  });

  logDocAccess({
    db,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: targetFacility.id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'SHARED_WITH_PARTNER',
    outcome: 'allowed',
    details: `Shared ${doc.document_reference} with ${targetFacility.name} (${partnerCategory}) under Tracking ID ${trackingId}. Explicit consent recorded.`,
    ip_address: getClientIp(req),
  });

  storageManager.saveImmediate();
  res.status(201).json({
    success: true,
    submission,
    linked_ticket_id: linkedTicketId,
    linked_lab_request_id: linkedLabReqId,
    document_status: doc.status,
  });
});

clinicalContinuityRouter.post('/api/clinical-continuity/submissions/:submissionId/revoke-consent', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const sub = db.referralSubmissions.find((s) => s.id === req.params.submissionId);
  if (!sub) return res.status(404).json({ error: 'Referral submission not found.' });

  if (user.role === 'patient' && sub.patient_id !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN: Only the owning patient can revoke sharing consent.' });
  }
  if (sub.status === 'Fulfilled') {
    return res.status(400).json({ error: 'Cannot revoke consent after service has already been fulfilled.' });
  }

  const now = new Date().toISOString();
  sub.consent_revoked = true;
  sub.consent_revoked_at = now;
  sub.consent_granted = false;
  sub.status = 'Cancelled';
  sub.updated_at = now;

  if (sub.linked_ticket_id) {
    const ticket = db.prescriptionTickets.find((t) => t.id === sub.linked_ticket_id);
    if (ticket && ticket.status !== 'COMPLETED' && ticket.status !== 'PAID') {
      ticket.status = 'CANCELLED';
      ticket.updated_at = now;
    }
  }

  const doc = db.clinicalDocuments.find((d) => d.id === sub.document_id);
  logDocAccess({
    db,
    document_id: sub.document_id,
    document_reference: sub.document_reference,
    patient_id: sub.patient_id,
    consultation_id: sub.consultation_id,
    practitioner_id: sub.practitioner_id,
    facility_id: sub.target_facility_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'CONSENT_REVOKED',
    outcome: 'allowed',
    details: `Patient revoked access consent for ${sub.target_facility_name} (Tracking ${sub.tracking_id}).`,
    ip_address: getClientIp(req),
  });

  if (doc && doc.status === 'Submitted to Partner Facility') {
    const otherActive = db.referralSubmissions.some((s) => s.document_id === doc.id && s.id !== sub.id && s.consent_granted && !s.consent_revoked);
    if (!otherActive) {
      doc.status = 'Issued';
      doc.updated_at = now;
    }
  }

  storageManager.saveImmediate();
  res.json({ success: true, submission: sub });
});

// ============================================================================
// 5. PARTNER FACILITY RECEIVING DESK & QR AUTHENTICITY VERIFIER
// ============================================================================
clinicalContinuityRouter.get('/api/clinical-continuity/facility/incoming', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({ error: 'Facility staff account required.' });
  }

  const db = ensureContinuityCollections();
  const facilityId = (req.query.facility_id as string) || user.pharmacy_id;
  if (!isFacilityMember(user, facilityId)) {
    return res.status(403).json({ error: 'Cross-facility access denied.' });
  }

  // Strictly only non-revoked consented submissions targeting this facility
  const incoming = db.referralSubmissions
    .filter((s) => s.target_facility_id === facilityId && s.consent_granted && !s.consent_revoked)
    .map((sub) => {
      const doc = db.clinicalDocuments.find((d) => d.id === sub.document_id);
      if (!doc) return null;
      const signed = buildSignedDocumentUrls(doc.id, user.id, db, doc);
      const responses = db.referralFacilityResponses.filter((r) => r.submission_id === sub.id);
      const ticket = sub.linked_ticket_id ? db.prescriptionTickets.find((t) => t.id === sub.linked_ticket_id) : undefined;
      return {
        submission: sub,
        document: {
          id: doc.id,
          document_reference: doc.document_reference,
          verification_code: doc.verification_code,
          document_type: doc.document_type,
          title: doc.title,
          patient_name: doc.patient_name,
          patient_phone: doc.patient_phone,
          consultation_id: doc.consultation_id,
          consultation_date: doc.consultation_date,
          practitioner_name: doc.practitioner_name,
          practitioner_reg_number: doc.practitioner_reg_number,
          practitioner_category: doc.practitioner_category,
          issuing_facility_name: doc.facility_name,
          priority: doc.priority,
          issued_at: doc.issued_at,
          status: doc.status,
          signed_pdf_url: signed.signed_pdf_url,
          signed_download_url: signed.signed_download_url,
        },
        prescription: signed.prescription,
        lab_request: signed.lab_request,
        referral: signed.referral,
        responses,
        linked_ticket_status: ticket?.status,
      };
    })
    .filter(Boolean);

  res.json({ facility_id: facilityId, incoming });
});

clinicalContinuityRouter.post('/api/clinical-continuity/facility/submissions/:submissionId/respond', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({ error: 'Partner facility staff account required.' });
  }

  const db = ensureContinuityCollections();
  const sub = db.referralSubmissions.find((s) => s.id === req.params.submissionId);
  if (!sub) return res.status(404).json({ error: 'Referral submission not found.' });

  if (!isFacilityMember(user, sub.target_facility_id)) {
    return res.status(403).json({ error: 'Cross-facility access denied.' });
  }
  if (!sub.consent_granted || sub.consent_revoked) {
    return res.status(403).json({ error: 'Patient consent for this referral was revoked.' });
  }

  const doc = db.clinicalDocuments.find((d) => d.id === sub.document_id);
  if (!doc) return res.status(404).json({ error: 'Clinical document not found.' });

  const { action, message, status_update, decision, report_files, report_summary } = req.body || {};
  const now = new Date().toISOString();
  let responseType: ReferralFacilityResponseRecord['response_type'] = 'status_update';
  let logAction: ClinicalDocumentAccessLogRecord['action'] = 'FACILITY_RESPONDED';
  let parsedFiles: ReferralFacilityResponseFile[] = [];

  if (action === 'acknowledge') {
    // Important rule: acknowledging does NOT mark Fulfilled or auto-book an appointment!
    sub.status = 'Acknowledged by Facility';
    sub.acknowledged_at = sub.acknowledged_at || now;
    sub.acknowledged_by = user.name;
    if (['Submitted to Partner Facility', 'Issued', 'Viewed by Patient', 'Downloaded'].includes(doc.status)) {
      doc.status = 'Acknowledged by Facility';
    }
    responseType = 'acknowledgement';
    logAction = 'FACILITY_ACKNOWLEDGED';
  } else if (action === 'accept_referral' || action === 'decline_referral') {
    responseType = 'specialist_decision';
    if (action === 'accept_referral') {
      sub.status = 'Acknowledged by Facility';
      sub.acknowledged_at = sub.acknowledged_at || now;
      sub.acknowledged_by = user.name;
      if (['Submitted to Partner Facility', 'Issued', 'Viewed by Patient', 'Downloaded'].includes(doc.status)) {
        doc.status = 'Acknowledged by Facility';
      }
    } else {
      sub.status = 'Declined';
    }
  } else if (action === 'upload_report') {
    const rawFiles = Array.isArray(report_files) ? report_files : [];
    if (rawFiles.length === 0) {
      return res.status(400).json({ error: 'At least one service report file (PDF, JPG, JPEG, PNG) is required.' });
    }
    for (const f of rawFiles) {
      const check = validateClinicalResultFileUpload({
        file_name: f.file_name,
        mime_type: f.mime_type,
        data_base64: f.data_base64,
      });
      if (!check.valid) return res.status(400).json({ error: check.error });
      parsedFiles.push({
        id: `frep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        file_name: String(f.file_name).trim(),
        mime_type: check.normalizedMime,
        size_bytes: check.sizeBytes,
        data_base64: check.cleanBase64,
      });
    }
    responseType = 'service_report';
    sub.status = 'Fulfilled';
    sub.fulfilled_at = now;
    doc.status = 'Fulfilled';

    // Also persist as a linked ClinicalResultsUploadRecord from the partner facility
    const uploadRec: ClinicalResultsUploadRecord = {
      id: `cres-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      document_id: doc.id,
      document_reference: doc.document_reference,
      patient_id: doc.patient_id,
      patient_name: doc.patient_name,
      consultation_id: doc.consultation_id,
      practitioner_id: doc.practitioner_id,
      practitioner_name: doc.practitioner_name,
      facility_id: sub.target_facility_id,
      source_type: 'partner_facility',
      classification_label: 'PARTNER FACILITY REPORT',
      verified_clinically: false,
      result_document_type: doc.document_type === 'specialist_referral' ? 'Specialist Consultation Report' : 'Partner Investigation Report',
      external_facility_name: sub.target_facility_name,
      service_date: now.split('T')[0],
      external_practitioner_name: user.name,
      patient_comments: report_summary || message || 'Submitted by partner facility',
      files: parsedFiles,
      sent_to_practitioner: false,
      status: 'Results Uploaded',
      audit_metadata: { uploaded_by: user.id },
      created_at: now,
      updated_at: now,
    };
    db.clinicalResultsUploads.unshift(uploadRec);
    if (doc.results_status === 'Awaiting Results') {
      doc.results_status = 'Results Uploaded';
    }
  } else if (action === 'update_status') {
    const allowedSubStatuses = ['Acknowledged by Facility', 'In Progress', 'Fulfilled', 'Declined'];
    if (status_update && allowedSubStatuses.includes(status_update)) {
      sub.status = status_update;
      if (status_update === 'Fulfilled') {
        sub.fulfilled_at = now;
        doc.status = 'Fulfilled';
      } else if (status_update === 'In Progress') {
        doc.status = 'In Progress';
      } else if (status_update === 'Acknowledged by Facility') {
        sub.acknowledged_at = sub.acknowledged_at || now;
        doc.status = 'Acknowledged by Facility';
      }
    }
  } else if (action === 'message_patient') {
    responseType = 'patient_message';
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }
  }

  sub.updated_at = now;
  doc.updated_at = now;

  if (sub.linked_lab_request_id) {
    const labTkt = db.centreLabRequests.find((l) => l.id === sub.linked_lab_request_id);
    if (labTkt) {
      labTkt.status = sub.status === 'Fulfilled' ? 'results_ready' : sub.status === 'In Progress' ? 'sample_collected' : labTkt.status;
      labTkt.updated_at = now;
    }
  }

  const respRec: ReferralFacilityResponseRecord = {
    id: `rfresp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    submission_id: sub.id,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: sub.target_facility_id,
    facility_name: sub.target_facility_name,
    responder_id: user.id,
    responder_name: user.name,
    responder_role: user.role,
    response_type: responseType,
    decision: decision || (action === 'accept_referral' ? 'accepted' : action === 'decline_referral' ? 'declined' : undefined),
    message: String(message || report_summary || `${sub.target_facility_name} updated status to ${sub.status}`).trim(),
    report_files: parsedFiles.length > 0 ? parsedFiles : undefined,
    status: sub.status,
    audit_metadata: { ip_address: getClientIp(req) },
    created_at: now,
    updated_at: now,
  };
  db.referralFacilityResponses.unshift(respRec);

  db.customerNotifications.unshift({
    id: `notif-facresp-${Date.now()}`,
    customer_id: doc.patient_id,
    category: 'prescription',
    title: `${sub.target_facility_name}: ${sub.status}`,
    message: `${respRec.message} (Tracking: ${sub.tracking_id})`,
    timestamp: now,
    read: false,
    link_tab: 'clinical_documents',
    reference_id: doc.id,
  });

  addDocumentNotification({
    db,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: sub.target_facility_id,
    recipient_user_id: doc.patient_id,
    recipient_role: 'patient',
    event_type: action === 'acknowledge' ? 'partner_acknowledged' : 'facility_responded',
    title: `${sub.target_facility_name} updated ${doc.document_reference}`,
    message: respRec.message,
  });

  logDocAccess({
    db,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: sub.target_facility_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: logAction,
    outcome: 'allowed',
    details: `${sub.target_facility_name} (${user.name}) performed ${action || 'update'}: ${respRec.message}`,
    ip_address: getClientIp(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, submission: sub, response: respRec, document_status: doc.status });
});

// QR Code & Document Reference Authenticity Verifier
clinicalContinuityRouter.post('/api/clinical-continuity/verify-qr', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const { qr_payload, document_reference, verification_code } = req.body || {};

  let refCandidate = String(document_reference || '').trim();
  let codeCandidate = String(verification_code || '').trim();

  if (qr_payload && typeof qr_payload === 'string') {
    const parts = qr_payload.trim().split(':');
    if (parts[0] === 'AFYA' && parts[1] === 'DOC') {
      refCandidate = refCandidate || parts[2] || '';
      codeCandidate = codeCandidate || parts[3] || '';
    }
  }

  if (!refCandidate && !codeCandidate) {
    return res.status(400).json({ error: 'Provide a scanned QR payload, document_reference, or verification_code.' });
  }

  const doc = db.clinicalDocuments.find(
    (d) =>
      (refCandidate && d.document_reference.toUpperCase() === refCandidate.toUpperCase()) ||
      (codeCandidate && d.verification_code.toUpperCase() === codeCandidate.toUpperCase())
  );

  if (!doc) {
    return res.status(404).json({ verified: false, error: 'No authentic AfyaConnect clinical document matches this QR or verification code.' });
  }

  if (codeCandidate && doc.verification_code.toUpperCase() !== codeCandidate.toUpperCase()) {
    return res.status(400).json({ verified: false, error: 'Verification code mismatch. Possible tampered document.' });
  }

  const hasSharedConsent = db.referralSubmissions.some(
    (s) => s.document_id === doc.id && s.target_facility_id === user.pharmacy_id && s.consent_granted && !s.consent_revoked
  );
  const canInspectFullDetails =
    (user.role === 'patient' && doc.patient_id === user.id) ||
    isFacilityMember(user, doc.facility_id) ||
    hasSharedConsent;

  logDocAccess({
    db,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: user.pharmacy_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'QR_VERIFIED',
    outcome: 'allowed',
    details: `Verified authenticity of ${doc.document_reference} (${doc.verification_code})`,
    ip_address: getClientIp(req),
  });
  storageManager.saveImmediate();

  res.json({
    verified: true,
    superseded: Boolean(doc.superseded_by_document_id),
    superseded_by_document_id: doc.superseded_by_document_id,
    document_summary: {
      document_reference: doc.document_reference,
      verification_code: doc.verification_code,
      document_type: doc.document_type,
      title: canInspectFullDetails ? doc.title : 'Authentic AfyaConnect Clinical Document',
      patient_name: canInspectFullDetails ? doc.patient_name : `${doc.patient_name.split(' ')[0]} ***`,
      practitioner_name: doc.practitioner_name,
      practitioner_reg_number: doc.practitioner_reg_number,
      facility_name: doc.facility_name,
      issued_at: doc.issued_at,
      status: doc.status,
      version: doc.version,
      shared_consent_active: hasSharedConsent,
    },
  });
});

// ============================================================================
// 6. OFFLINE / NON-PARTNER RESULTS UPLOAD & SEND TO ORIGINAL PRACTITIONER
// ============================================================================
clinicalContinuityRouter.post('/api/clinical-continuity/documents/:docId/upload-results', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const doc = db.clinicalDocuments.find((d) => d.id === req.params.docId);
  if (!doc) return res.status(404).json({ error: 'Clinical document not found.' });

  if (user.role === 'patient' && doc.patient_id !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN: You can only upload results to your own clinical documents.' });
  }
  if (user.role !== 'patient' && !isFacilityMember(user, doc.facility_id)) {
    return res.status(403).json({ error: 'Unauthorised user for result upload.' });
  }

  const {
    result_document_type,
    external_facility_name,
    service_date,
    external_practitioner_name,
    patient_comments,
    files,
    confirmed_submission,
  } = req.body || {};

  if (!confirmed_submission) {
    return res.status(400).json({ error: 'Please review and confirm your external results submission before submitting.' });
  }
  if (!result_document_type || !external_facility_name || !service_date) {
    return res.status(400).json({ error: 'result_document_type, external_facility_name, and service_date are required.' });
  }
  if (!Array.isArray(files) || files.length === 0) {
    return res.status(400).json({ error: 'At least one result file (PDF, JPG, JPEG, or PNG) is required.' });
  }

  const validatedFiles: ClinicalResultUploadedFile[] = [];
  for (const f of files) {
    const check = validateClinicalResultFileUpload({
      file_name: f?.file_name,
      mime_type: f?.mime_type,
      data_base64: f?.data_base64,
    });
    if (!check.valid) {
      return res.status(400).json({ error: check.error, code: 'INVALID_RESULT_FILE' });
    }
    validatedFiles.push({
      id: `crfile-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      file_name: String(f.file_name).trim(),
      mime_type: check.normalizedMime,
      size_bytes: check.sizeBytes,
      data_base64: check.cleanBase64,
    });
  }

  const now = new Date().toISOString();
  const uploadRec: ClinicalResultsUploadRecord = {
    id: `cres-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    patient_name: doc.patient_name,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    practitioner_name: doc.practitioner_name,
    facility_id: doc.facility_id,
    source_type: 'patient_external',
    classification_label: 'PATIENT-SUBMITTED / EXTERNAL FACILITY DOCUMENT',
    verified_clinically: false,
    result_document_type: String(result_document_type).trim(),
    external_facility_name: String(external_facility_name).trim(),
    service_date: String(service_date).trim(),
    external_practitioner_name: external_practitioner_name ? String(external_practitioner_name).trim() : undefined,
    patient_comments: patient_comments ? String(patient_comments).trim() : undefined,
    files: validatedFiles,
    sent_to_practitioner: false,
    status: 'Results Uploaded',
    audit_metadata: { uploaded_by: user.id, ip_address: getClientIp(req) },
    created_at: now,
    updated_at: now,
  };

  db.clinicalResultsUploads.unshift(uploadRec);
  doc.results_status = 'Results Uploaded';
  doc.updated_at = now;

  logDocAccess({
    db,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: doc.facility_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'RESULTS_UPLOADED',
    outcome: 'allowed',
    details: `Uploaded ${validatedFiles.length} PATIENT-SUBMITTED / EXTERNAL FACILITY DOCUMENT file(s) from "${uploadRec.external_facility_name}" for ${doc.document_reference}.`,
    ip_address: getClientIp(req),
  });

  addDocumentNotification({
    db,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: doc.facility_id,
    recipient_user_id: doc.patient_id,
    recipient_role: 'patient',
    event_type: 'results_uploaded',
    title: `External Results Saved (${doc.document_reference})`,
    message: `Your results from ${uploadRec.external_facility_name} are uploaded as PATIENT-SUBMITTED / EXTERNAL FACILITY DOCUMENT. Click "Send Results to My Practitioner" to send them to ${doc.practitioner_name}.`,
  });

  storageManager.saveImmediate();
  res.status(201).json({
    success: true,
    upload: {
      ...uploadRec,
      files: uploadRec.files.map((f) => ({ id: f.id, file_name: f.file_name, mime_type: f.mime_type, size_bytes: f.size_bytes })),
    },
    document_results_status: doc.results_status,
  });
});

clinicalContinuityRouter.post('/api/clinical-continuity/results/:uploadId/send-to-practitioner', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureContinuityCollections();
  const upload = db.clinicalResultsUploads.find((u) => u.id === req.params.uploadId);
  if (!upload) return res.status(404).json({ error: 'Uploaded results record not found.' });

  if (user.role === 'patient' && upload.patient_id !== user.id) {
    return res.status(403).json({ error: 'FORBIDDEN: Only the owning patient can submit these results.' });
  }

  const doc = db.clinicalDocuments.find((d) => d.id === upload.document_id);
  if (!doc) return res.status(404).json({ error: 'Original clinical document not found.' });

  const { patient_question, follow_up_requested, interpretation_requested, notify_sms_whatsapp } = req.body || {};
  const now = new Date().toISOString();

  upload.sent_to_practitioner = true;
  upload.sent_to_practitioner_at = now;
  upload.patient_question = patient_question ? String(patient_question).trim() : upload.patient_question;
  upload.follow_up_requested = Boolean(follow_up_requested);
  upload.interpretation_requested = interpretation_requested !== false;
  upload.status = 'Awaiting Practitioner Review';
  upload.updated_at = now;

  doc.results_status = 'Awaiting Practitioner Review';
  doc.updated_at = now;

  // Dispatch prominent alert to the original prescribing/referring practitioner
  const prof = db.professionals.find((p) => p.id === doc.practitioner_id);
  const practitionerUserId = prof?.user_id || doc.practitioner_user_id;

  dispatchNotification({
    event_key: `clinical_results_review:${upload.id}`,
    recipient_role: 'professional',
    recipient_roles: ['doctor', 'nurse', 'clinical_officer', 'pharmacist', 'centre_admin', 'professional'],
    recipient_user_id: practitionerUserId,
    recipient_professional_id: doc.practitioner_id,
    pharmacy_id: doc.facility_id,
    category: 'action_required',
    priority: 'urgent',
    notification_type: 'clinical_results_submitted',
    workflow_type: 'clinical_continuity',
    title: 'NEW CLINICAL RESULTS AWAITING REVIEW',
    message: `${doc.patient_name} submitted ${upload.result_document_type} (${upload.classification_label}) linked to consultation ${doc.appointment_number || doc.consultation_id} and ${doc.document_reference}.`,
    checklist_items: [
      'Open Clinical Results Inbox & compare with original consultation.',
      'Review patient-uploaded / partner files and record clinical interpretation.',
      'Indicate whether results are normal, abnormal, or require urgent follow-up.',
    ],
    action_label: 'Open Results Inbox →',
    target_tab: 'clinical_results_inbox',
    reference_id: upload.id,
    reference_number: doc.document_reference,
    entity_name: doc.facility_name,
    primary_owner_role: doc.practitioner_name,
    required_action: 'Review patient clinical results & send guidance',
    sla_minutes: 120,
  });

  // Optional SMS/WhatsApp notification log when enabled
  const smsWhatsAppTriggered = Boolean(notify_sms_whatsapp !== false && (prof?.phone || doc.facility_phone));
  if (smsWhatsAppTriggered) {
    db.communications.unshift({
      id: `comm-res-${Date.now()}`,
      pharmacy_id: doc.facility_id,
      patient_id: doc.patient_id,
      patient_name: doc.practitioner_name,
      channel: 'whatsapp',
      direction: 'outbound',
      type: 'clinical_results_alert',
      status: 'delivered',
      message: `AfyaConnect Alert: ${doc.patient_name} uploaded new clinical results (${doc.document_reference}) for review by ${doc.practitioner_name}.`,
      timestamp: now,
    } as any);
  }

  addDocumentNotification({
    db,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: doc.facility_id,
    recipient_user_id: practitionerUserId,
    recipient_role: 'practitioner',
    event_type: 'results_sent_to_practitioner',
    title: 'NEW CLINICAL RESULTS AWAITING REVIEW',
    message: `${doc.patient_name} sent results for ${doc.document_reference} to ${doc.practitioner_name}.`,
    channel_sms_whatsapp: smsWhatsAppTriggered,
  });

  db.customerNotifications.unshift({
    id: `notif-sentprac-${Date.now()}`,
    customer_id: doc.patient_id,
    category: 'prescription',
    title: `Results Sent to ${doc.practitioner_name}`,
    message: `Status: RESULTS SUBMITTED – AWAITING PRACTITIONER REVIEW. Linked to ${doc.document_reference} and consultation ${doc.appointment_number || doc.consultation_id}.`,
    timestamp: now,
    read: false,
    link_tab: 'clinical_documents',
    reference_id: doc.id,
  });

  logDocAccess({
    db,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: doc.facility_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: 'RESULTS_SENT_TO_PRACTITIONER',
    outcome: 'allowed',
    details: `Patient sent results (${upload.id}) back to ${doc.practitioner_name} (${doc.facility_name}). Status: Awaiting Practitioner Review.`,
    ip_address: getClientIp(req),
  });

  storageManager.saveImmediate();
  res.json({
    success: true,
    status_display: 'RESULTS SUBMITTED – AWAITING PRACTITIONER REVIEW',
    upload: {
      ...upload,
      files: upload.files.map((f) => ({ id: f.id, file_name: f.file_name, mime_type: f.mime_type, size_bytes: f.size_bytes })),
    },
    document_results_status: doc.results_status,
  });
});

// ============================================================================
// 7. CONSOLIDATED PRACTITIONER RESULTS INBOX, REVIEW & ABNORMAL ESCALATION
// ============================================================================
clinicalContinuityRouter.get('/api/clinical-continuity/practitioner/inbox', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({ error: 'Practitioner clinical access required.' });
  }

  const db = ensureContinuityCollections();
  const facilityId = (req.query.facility_id as string) || user.pharmacy_id;
  if (!isFacilityMember(user, facilityId)) {
    return res.status(403).json({ error: 'Cross-facility clinical access denied.' });
  }

  const myProf = resolveUserPractitioner(db, user);
  const filterByPractitioner = req.query.mine_only === 'true' && myProf;

  const items = db.clinicalResultsUploads
    .filter((u) => u.facility_id === facilityId)
    .filter((u) => (!filterByPractitioner ? true : u.practitioner_id === myProf!.id))
    .map((u) => {
      const doc = db.clinicalDocuments.find((d) => d.id === u.document_id);
      const appt = db.consultationAppointments.find((a) => a.id === u.consultation_id);
      const session = db.consultationSessions.find((s) => s.appointment_id === u.consultation_id);
      const reviews = db.practitionerResultsReviews.filter((r) => r.upload_id === u.id);
      const signedFiles = u.files.map((f) => {
        const fTok = createSignedDocToken({
          docType: 'clinical_result_file',
          docId: u.id,
          subId: f.id,
          userId: user.id,
          ttlSeconds: 900,
        });
        return {
          id: f.id,
          file_name: f.file_name,
          mime_type: f.mime_type,
          size_bytes: f.size_bytes,
          signed_url: `/api/clinical-continuity/signed/${fTok}`,
          signed_download_url: `/api/clinical-continuity/signed/${fTok}?download=1`,
        };
      });
      return {
        upload: { ...u, files: signedFiles },
        document: doc
          ? {
              id: doc.id,
              document_reference: doc.document_reference,
              document_type: doc.document_type,
              title: doc.title,
              status: doc.status,
              results_status: doc.results_status,
              issued_at: doc.issued_at,
              practitioner_id: doc.practitioner_id,
              practitioner_name: doc.practitioner_name,
            }
          : null,
        original_consultation: appt
          ? {
              id: appt.id,
              appointment_number: appt.appointment_number,
              scheduled_date: appt.scheduled_date,
              chief_complaint: appt.reason_notes || appt.customer_summary,
              customer_summary: appt.customer_summary,
              clinical_notes_excerpt: session?.confidential_clinical_notes || undefined,
              status: appt.status,
            }
          : null,
        reviews,
      };
    });

  const pendingReviewCount = items.filter(
    (i) => i.upload.sent_to_practitioner && ['Awaiting Practitioner Review', 'Practitioner Reviewing', 'Submitted for Practitioner Review'].includes(i.upload.status)
  ).length;

  res.json({
    facility_id: facilityId,
    pending_review_count: pendingReviewCount,
    items,
  });
});

clinicalContinuityRouter.post('/api/clinical-continuity/practitioner/results/:uploadId/review', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({ error: 'Only authorised clinical practitioners may submit clinical result reviews.' });
  }

  const db = ensureContinuityCollections();
  const upload = db.clinicalResultsUploads.find((u) => u.id === req.params.uploadId);
  if (!upload) return res.status(404).json({ error: 'Uploaded results record not found.' });

  const doc = db.clinicalDocuments.find((d) => d.id === upload.document_id);
  if (!doc) return res.status(404).json({ error: 'Linked clinical document not found.' });

  const auth = centreRbacEngine.authorize({
    user,
    facilityId: doc.facility_id,
    category: 'clinical_consultations',
    action: 'UPDATE',
    target: { appointment_id: doc.consultation_id, patient_id: doc.patient_id, professional_id: doc.practitioner_id },
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const {
    review_status,
    clinical_notes,
    interpretation_guidance,
    next_step_guidance,
    abnormal_flag,
    escalation_triggered,
    escalation_reason,
    escalation_action_taken,
    follow_up_required_before_advice,
    follow_up_recommended_date,
    follow_up_document_ids,
  } = req.body || {};

  if (!clinical_notes || !interpretation_guidance) {
    return res.status(400).json({ error: 'Both clinical_notes and patient interpretation_guidance are required.' });
  }

  const isCriticalOrAbnormal = abnormal_flag === 'critical_urgent' || abnormal_flag === 'abnormal';
  const escalated = Boolean(escalation_triggered || abnormal_flag === 'critical_urgent');

  const allowedReviewStatuses: PractitionerResultsReviewRecord['review_status'][] = [
    'Practitioner Reviewing',
    'Further Action Required',
    'Follow-up Recommended',
    'Review Completed',
  ];
  let resolvedStatus: PractitionerResultsReviewRecord['review_status'] = allowedReviewStatuses.includes(review_status)
    ? review_status
    : escalated
      ? 'Further Action Required'
      : 'Review Completed';

  const now = new Date().toISOString();
  const reviewRec: PractitionerResultsReviewRecord = {
    id: `prev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    upload_id: upload.id,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    practitioner_name: user.name,
    facility_id: doc.facility_id,
    review_status: resolvedStatus,
    clinical_notes: String(clinical_notes).trim(),
    interpretation_guidance: String(interpretation_guidance).trim(),
    next_step_guidance: next_step_guidance ? String(next_step_guidance).trim() : undefined,
    abnormal_flag: isCriticalOrAbnormal ? abnormal_flag : 'normal',
    escalation_triggered: escalated,
    escalation_reason: escalation_reason ? String(escalation_reason).trim() : undefined,
    escalation_action_taken: escalation_action_taken ? String(escalation_action_taken).trim() : undefined,
    follow_up_required_before_advice: Boolean(follow_up_required_before_advice),
    follow_up_recommended_date: follow_up_recommended_date ? String(follow_up_recommended_date).trim() : undefined,
    follow_up_document_ids: Array.isArray(follow_up_document_ids) ? follow_up_document_ids : [],
    reviewed_at: now,
    status: resolvedStatus,
    audit_metadata: { reviewed_by: user.id, ip_address: getClientIp(req) },
    created_at: now,
    updated_at: now,
  };

  db.practitionerResultsReviews.unshift(reviewRec);
  upload.status = resolvedStatus;
  upload.verified_clinically = true;
  upload.updated_at = now;

  doc.results_status = resolvedStatus;
  if (doc.status !== 'Fulfilled') {
    doc.status = resolvedStatus === 'Review Completed' ? 'Fulfilled' : 'In Progress';
  }
  doc.updated_at = now;

  // Notify patient (with urgent critical escalation alert if abnormal/critical)
  db.customerNotifications.unshift({
    id: `notif-rev-${Date.now()}`,
    customer_id: doc.patient_id,
    category: escalated ? 'appointment' : 'prescription',
    title: escalated
      ? `URGENT CLINICAL FOLLOW-UP REQUIRED (${doc.document_reference})`
      : `Practitioner Reviewed Your Results (${doc.document_reference})`,
    message: escalated
      ? `${user.name} flagged urgent findings: ${reviewRec.interpretation_guidance}${reviewRec.follow_up_recommended_date ? ` · Book urgent follow-up for ${reviewRec.follow_up_recommended_date}.` : ''}`
      : `${user.name} reviewed your results (${resolvedStatus}): ${reviewRec.interpretation_guidance}`,
    timestamp: now,
    read: false,
    link_tab: 'clinical_documents',
    reference_id: doc.id,
  });

  if (escalated) {
    db.communications.unshift({
      id: `comm-esc-${Date.now()}`,
      pharmacy_id: doc.facility_id,
      patient_id: doc.patient_id,
      patient_name: doc.patient_name,
      channel: 'sms',
      direction: 'outbound',
      type: 'critical_result_escalation',
      status: 'delivered',
      message: `URGENT AfyaConnect Notice: ${user.name} has reviewed your results (${doc.document_reference}) and requests prompt clinical follow-up. Please log in immediately.`,
      timestamp: now,
    } as any);
  }

  addDocumentNotification({
    db,
    document_id: doc.id,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: doc.facility_id,
    recipient_user_id: doc.patient_id,
    recipient_role: 'patient',
    event_type: escalated
      ? 'abnormal_result_escalation'
      : resolvedStatus === 'Further Action Required' || resolvedStatus === 'Follow-up Recommended'
        ? 'further_action_required'
        : 'practitioner_reviewed_results',
    title: escalated ? 'URGENT: Clinical Follow-Up Required' : `Clinical Review Completed (${doc.document_reference})`,
    message: reviewRec.interpretation_guidance,
    channel_sms_whatsapp: escalated,
  });

  logDocAccess({
    db,
    document_id: doc.id,
    document_reference: doc.document_reference,
    patient_id: doc.patient_id,
    consultation_id: doc.consultation_id,
    practitioner_id: doc.practitioner_id,
    facility_id: doc.facility_id,
    actor: { id: user.id, name: user.name, role: user.role },
    action: escalated ? 'ABNORMAL_RESULT_ESCALATED' : 'PRACTITIONER_REVIEWED',
    outcome: 'allowed',
    details: `${user.name} completed clinical review (${resolvedStatus}, flag: ${reviewRec.abnormal_flag})${escalated ? ' — Urgent escalation & follow-up triggered' : ''}.`,
    ip_address: getClientIp(req),
  });

  storageManager.saveImmediate();
  res.status(201).json({
    success: true,
    review: reviewRec,
    upload_status: upload.status,
    document_results_status: doc.results_status,
  });
});

// ============================================================================
// 8. SUPER ADMIN CLINICAL DOCUMENT & REFERRAL MANAGEMENT (PRIVACY-MASKED)
// ============================================================================
clinicalContinuityRouter.get('/api/clinical-continuity/superadmin/overview', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (!['superadmin', 'klinik_internal_staff'].includes(user.role)) {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin or authorized Klinik internal governance role required.' });
  }

  const db = ensureContinuityCollections();
  const {
    date_from,
    date_to,
    practitioner_id,
    facility_id,
    document_type,
    status,
    results_status,
    destination_type,
  } = req.query;

  const filteredDocs = db.clinicalDocuments.filter((doc) => {
    const issuedDay = doc.issued_at.slice(0, 10);
    if (date_from && issuedDay < String(date_from)) return false;
    if (date_to && issuedDay > String(date_to)) return false;
    if (practitioner_id && practitioner_id !== 'all' && doc.practitioner_id !== String(practitioner_id)) return false;
    if (document_type && document_type !== 'all' && doc.document_type !== String(document_type)) return false;
    if (status && status !== 'all' && doc.status !== String(status)) return false;
    if (results_status && results_status !== 'all' && doc.results_status !== String(results_status)) return false;

    const subs = db.referralSubmissions.filter((s) => s.document_id === doc.id && !s.consent_revoked);
    const extUploads = db.clinicalResultsUploads.filter((u) => u.document_id === doc.id && u.source_type === 'patient_external');

    if (facility_id && facility_id !== 'all') {
      const matchesIssuer = doc.facility_id === String(facility_id);
      const matchesPartner = subs.some((s) => s.target_facility_id === String(facility_id));
      if (!matchesIssuer && !matchesPartner) return false;
    }
    if (destination_type === 'partner' && subs.length === 0) return false;
    if (destination_type === 'offline' && extUploads.length === 0) return false;
    if (destination_type === 'unassigned' && (subs.length > 0 || extUploads.length > 0)) return false;

    return true;
  });

  // Compute turnaround time to practitioner review (hours)
  const turnaroundHours: number[] = [];
  for (const rev of db.practitionerResultsReviews) {
    const upl = db.clinicalResultsUploads.find((u) => u.id === rev.upload_id);
    if (upl?.sent_to_practitioner_at) {
      const diffMs = new Date(rev.reviewed_at).getTime() - new Date(upl.sent_to_practitioner_at).getTime();
      if (diffMs >= 0) turnaroundHours.push(diffMs / (1000 * 60 * 60));
    }
  }
  const avgTurnaroundHours =
    turnaroundHours.length > 0 ? Number((turnaroundHours.reduce((a, b) => a + b, 0) / turnaroundHours.length).toFixed(1)) : 0;

  const totalDocs = filteredDocs.length;
  const partnerSubmissionsCount = db.referralSubmissions.filter(
    (s) => !s.consent_revoked && filteredDocs.some((d) => d.id === s.document_id)
  ).length;
  const offlineUploadsCount = db.clinicalResultsUploads.filter(
    (u) => u.source_type === 'patient_external' && filteredDocs.some((d) => d.id === u.document_id)
  ).length;
  const resultsPendingReview = filteredDocs.filter((d) =>
    ['Awaiting Practitioner Review', 'Submitted for Practitioner Review', 'Practitioner Reviewing'].includes(d.results_status)
  ).length;
  const reviewsCompleted = filteredDocs.filter((d) => d.results_status === 'Review Completed').length;
  const outstandingReferrals = filteredDocs.filter(
    (d) =>
      ['Submitted to Partner Facility', 'Acknowledged by Facility', 'In Progress'].includes(d.status) &&
      d.status !== 'Fulfilled'
  ).length;
  const fulfilledCount = filteredDocs.filter((d) => d.status === 'Fulfilled').length;

  const byType: Record<string, number> = {
    medication_prescription: 0,
    laboratory_request: 0,
    imaging_request: 0,
    specialist_referral: 0,
    other_clinical_referral: 0,
  };
  for (const d of filteredDocs) {
    byType[d.document_type] = (byType[d.document_type] || 0) + 1;
  }

  // Strictly privacy-masked rows (Kenya DPA 2019: zero diagnoses, zero medication names, zero clinical notes, zero file contents)
  const maskedRows = filteredDocs.map((doc) => {
    const subs = db.referralSubmissions.filter((s) => s.document_id === doc.id && !s.consent_revoked);
    const uploads = db.clinicalResultsUploads.filter((u) => u.document_id === doc.id);
    const latestReview = db.practitionerResultsReviews.find((r) => r.document_id === doc.id);
    return {
      id: doc.id,
      document_reference: doc.document_reference,
      document_type: doc.document_type,
      priority: doc.priority || 'Routine',
      patient_masked: `${doc.patient_name.split(' ')[0]} · ID-${doc.patient_id.slice(-4)}`,
      practitioner_id: doc.practitioner_id,
      practitioner_name: doc.practitioner_name,
      issuing_facility_id: doc.facility_id,
      issuing_facility_name: doc.facility_name,
      destination_type: subs.length > 0 ? 'AfyaConnect Partner Facility' : uploads.some((u) => u.source_type === 'patient_external') ? 'Offline / External Provider' : 'Direct Patient Copy',
      partner_facilities: subs.map((s) => ({
        tracking_id: s.tracking_id,
        facility_name: s.target_facility_name,
        category: s.target_facility_category,
        status: s.status,
      })),
      results_uploaded_count: uploads.length,
      escalation_flagged: Boolean(latestReview?.escalation_triggered),
      status: doc.status,
      results_status: doc.results_status,
      version: doc.version,
      issued_at: doc.issued_at,
      updated_at: doc.updated_at,
    };
  });

  res.json({
    kpis: {
      total_documents_issued: totalDocs,
      by_type: byType,
      partner_submissions_count: partnerSubmissionsCount,
      offline_uploads_count: offlineUploadsCount,
      results_pending_review: resultsPendingReview,
      reviews_completed: reviewsCompleted,
      outstanding_referrals: outstandingReferrals,
      fulfilment_completion_rate_pct: totalDocs > 0 ? Math.round((fulfilledCount / totalDocs) * 100) : 0,
      avg_hours_to_practitioner_review: avgTurnaroundHours,
    },
    filter_options: {
      practitioners: db.professionals.map((p) => ({ id: p.id, name: p.full_name, category: p.category_name })),
      facilities: db.pharmacies.filter((f) => f.status === 'active').map((f) => ({ id: f.id, name: f.name, facility_type: f.facility_type || 'pharmacy' })),
    },
    records: maskedRows,
    audit_logs: db.clinicalDocumentAccessLogs.slice(0, 120).map((log) => ({
      id: log.id,
      document_id: log.document_id,
      document_reference: log.document_reference,
      facility_id: log.facility_id,
      actor_name: log.actor_name,
      actor_role: log.actor_role,
      action: log.action,
      outcome: log.outcome,
      details: `${log.action} (${log.outcome.toUpperCase()}) on ${log.document_reference || log.document_id} [Clinical Details Masked — DPA 2019]`,
      created_at: log.created_at,
    })),
  });
});

// Prevent any unmatched /api/clinical-continuity/* path from falling through to HTML SPA fallback
clinicalContinuityRouter.use('/api/clinical-continuity', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Clinical continuity API endpoint not found.' });
});
