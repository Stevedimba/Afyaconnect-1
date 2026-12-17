import express, { Request, Response } from 'express';
import crypto from 'crypto';
import {
  CentrePatientRegistration,
  ClinicalInformationSource,
  ClinicalTriageAssessmentRecord,
  ClinicalTriageEmergencyEscalation,
  ClinicalTriageReassessmentRecord,
  ConsultationMode,
  MedicalPhysicalStatus,
  PatientCheckInRecord,
  PatientDuplicateReconciliationLog,
  Role,
  StructuredMedicalSoapNote,
  TriageUrgencyCategory,
  TriageVitalObservation,
  UserSession,
  ValidatedPaymentMethod,
  ValidatedPaymentStatus,
} from '../types/index.ts';
import { storageManager } from './storage.ts';
import { supabaseRepository } from './supabaseRepository.ts';
import {
  centreRbacEngine,
  normalizeKenyanPhoneDigits,
} from './rbac/CentreRbacEngine.ts';
import { dispatchNotification } from './notifications/notificationEngine.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const clinicalIntakeTriageRouter = express.Router();

// ============================================================================
// AUTHENTICATION & CLIENT METADATA HELPERS
// ============================================================================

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

function isNonClinicalOperationalRole(roleCode?: string): boolean {
  return [
    'receptionist',
    'centre_admin',
    'centre_owner',
    'centre_finance_officer',
    'customer_care_officer',
    'corporate_account_manager',
    'reports_compliance_officer',
  ].includes(roleCode || '');
}

function computeAgeFromDob(dob?: string): number | null {
  if (!dob) return null;
  const dt = new Date(dob);
  if (Number.isNaN(dt.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dt.getFullYear();
  const m = now.getMonth() - dt.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dt.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

// ============================================================================
// PDF GENERATOR FOR TRIAGE, SOAP NOTES & PATIENT REGISTRATION SUMMARY (§20)
// ============================================================================

function pdfEscape(str: string): string {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapPdfLines(text: string, maxChars = 88): string[] {
  const out: string[] = [];
  for (const para of String(text || '').split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let curr = '';
    for (const w of words) {
      if ((curr + ' ' + w).trim().length <= maxChars) {
        curr = (curr + ' ' + w).trim();
      } else {
        if (curr) out.push(curr);
        curr = w.length > maxChars ? w.slice(0, maxChars) : w;
      }
    }
    if (curr) out.push(curr);
  }
  return out.length > 0 ? out : [''];
}

export function buildBrandedClinicalSummaryPdf(input: {
  title: string;
  facilityName: string;
  facilityContact?: string;
  encounterRef: string;
  patientName: string;
  patientIdLabel: string;
  authorLine: string;
  timestampIso: string;
  signOffLine?: string;
  sections: Array<{ heading: string; lines: string[] }>;
}): Buffer {
  const ops: string[] = [];
  const drawText = (x: number, y: number, text: string, size = 9.5, bold = false) => {
    ops.push('BT');
    ops.push(`/${bold ? 'F2' : 'F1'} ${size} Tf`);
    ops.push(`${x} ${y} Td`);
    ops.push(`(${pdfEscape(text)}) Tj`);
    ops.push('ET');
  };
  const drawRule = (y: number) => {
    ops.push('0.75 w 0.84 0.87 0.90 RG');
    ops.push(`42 ${y} m 553 ${y} l S`);
  };

  // Header Banner (Healthcare Navy #17324D)
  ops.push('0.09 0.20 0.30 rg');
  ops.push('40 742 515 62 re f');
  ops.push('1 1 1 rg');
  drawText(52, 782, `AFYACONNECT · ${input.title.toUpperCase()}`, 12.5, true);
  drawText(52, 764, `${input.facilityName}${input.facilityContact ? ` · ${input.facilityContact}` : ''}`, 9, false);
  drawText(52, 750, `Ref: ${input.encounterRef}  |  Generated: ${new Date(input.timestampIso).toLocaleString('en-KE')}`, 8.5, false);

  // Patient & Practitioner Block
  ops.push('0.09 0.12 0.16 rg');
  let y = 720;
  drawText(44, y, `Patient / Client: ${input.patientName} (${input.patientIdLabel})`, 9.5, true);
  y -= 13;
  drawText(44, y, `Responsible Professional / Officer: ${input.authorLine}`, 9, false);
  y -= 11;
  drawRule(y);
  y -= 16;

  for (const sec of input.sections) {
    if (y < 95) break;
    ops.push('0.07 0.50 0.46 rg');
    drawText(44, y, sec.heading.toUpperCase(), 9, true);
    ops.push('0.09 0.12 0.16 rg');
    y -= 12;
    for (const rawLine of sec.lines) {
      for (const wrapped of wrapPdfLines(rawLine, 92)) {
        if (y < 85) break;
        drawText(50, y, wrapped, 8.5, false);
        y -= 11;
      }
    }
    y -= 6;
  }

  // Confidentiality & Sign-Off Footer
  drawRule(76);
  ops.push('0.18 0.23 0.29 rg');
  if (input.signOffLine) {
    drawText(44, 62, `Sign-Off / Verification: ${input.signOffLine}`, 8.5, true);
  }
  drawText(
    44,
    49,
    'CONFIDENTIAL HEALTH RECORD: Issued under Kenya Data Protection Act 2019. Unauthorised disclosure is prohibited.',
    7.5,
    false
  );
  drawText(44, 37, 'AfyaConnect Clinical Governance · Powered by Klinik Telehealth Ltd.', 7.5, false);

  const streamContent = ops.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

// ============================================================================
// STATUS LIFECYCLE VALIDATORS (§9.1 & §9.2)
// ============================================================================

const VALID_MEDICAL_PHYSICAL_STATUSES = new Set<MedicalPhysicalStatus>([
  'Booked',
  'Awaiting Check-in',
  'Checked In',
  'Payment Pending',
  'Payment Cleared',
  'Awaiting Triage',
  'Triage in Progress',
  'Emergency Escalation',
  'Very Urgent',
  'Urgent',
  'Routine',
  'Reassessment Required',
  'Awaiting Practitioner',
  'Assigned',
  'In Consultation',
  'Completed',
  'Follow-up Required',
  'Referred',
  'Rescheduled',
  'Cancelled',
  'No-show',
]);

function deriveMedicalQueueForStatus(status: MedicalPhysicalStatus): PatientCheckInRecord['queue_type'] {
  if (
    [
      'Awaiting Triage',
      'Triage in Progress',
      'Emergency Escalation',
      'Very Urgent',
      'Urgent',
      'Routine',
      'Reassessment Required',
    ].includes(status)
  ) {
    return 'medical_triage';
  }
  if (['Awaiting Practitioner', 'Assigned', 'In Consultation', 'Completed', 'Follow-up Required', 'Referred'].includes(status)) {
    return 'medical_consultation';
  }
  return 'medical_reception';
}

// ============================================================================
// 1. UNIFIED PATIENT REGISTRATION & DUPLICATE PREVENTION (§2.1 - §2.4)
// ============================================================================

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/patients/search-duplicates',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_registration',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const qGeneric = String(req.query.q || '').trim();
    const qGenericLower = qGeneric.toLowerCase();
    const qGenericDigits = normalizeKenyanPhoneDigits(qGeneric);
    const qPhone = String(req.query.phone || '').trim();
    const qEmail = String(req.query.email || '').trim().toLowerCase();
    const qNationalId = String(req.query.national_id || '').trim().toLowerCase();
    const qPatientNumber = String(req.query.patient_number || req.query.patient_id || '').trim().toLowerCase();
    const qName = String(req.query.full_name || '').trim().toLowerCase();
    const qDob = String(req.query.date_of_birth || '').trim();

    const db = centreRbacEngine.ensureRbacCollections();
    const phoneDigits = normalizeKenyanPhoneDigits(qPhone);

    const matches = (db.centrePatientRegistrations || [])
      .filter((p) => p.facility_id === facilityId && p.patient_status !== 'merged')
      .map((p) => {
        const matchedOn: string[] = [];
        if (qGenericLower) {
          if (p.patient_number.toLowerCase() === qGenericLower || p.id.toLowerCase() === qGenericLower || p.patient_number.toLowerCase().includes(qGenericLower)) {
            matchedOn.push('Patient ID / Number');
          }
          if (qGenericDigits && qGenericDigits.length >= 4 && p.phone && normalizeKenyanPhoneDigits(p.phone).includes(qGenericDigits)) {
            matchedOn.push('Phone number');
          }
          if (p.email && p.email.trim().toLowerCase().includes(qGenericLower)) {
            matchedOn.push('Email address');
          }
          if (p.national_id && p.national_id.trim().toLowerCase() === qGenericLower) {
            matchedOn.push('National ID / Document');
          }
          if (
            p.full_name.trim().toLowerCase().includes(qGenericLower) ||
            (p.preferred_name && p.preferred_name.trim().toLowerCase().includes(qGenericLower))
          ) {
            matchedOn.push('Name match');
          }
        }
        if (qPatientNumber && (p.patient_number.toLowerCase() === qPatientNumber || p.id.toLowerCase() === qPatientNumber)) {
          if (!matchedOn.includes('Patient ID / Number')) matchedOn.push('Patient ID / Number');
        }
        if (phoneDigits && p.phone && normalizeKenyanPhoneDigits(p.phone) === phoneDigits) {
          if (!matchedOn.includes('Phone number')) matchedOn.push('Phone number');
        }
        if (qEmail && p.email && p.email.trim().toLowerCase() === qEmail) {
          if (!matchedOn.includes('Email address')) matchedOn.push('Email address');
        }
        if (qNationalId && p.national_id && p.national_id.trim().toLowerCase() === qNationalId) {
          if (!matchedOn.includes('National ID / Document')) matchedOn.push('National ID / Document');
        }
        if (qName && p.full_name.trim().toLowerCase().includes(qName)) {
          if (qDob && p.date_of_birth === qDob) {
            matchedOn.push('Full name + Date of birth');
          } else if (qName.length >= 3 && !matchedOn.includes('Name match')) {
            matchedOn.push('Name similarity');
          }
        }
        return { p, matchedOn };
      })
      .filter((x) => x.matchedOn.length > 0)
      .map(({ p, matchedOn }) => {
        const { national_id: _omitRawId, ...safePatient } = p as any;
        const age = computeAgeFromDob(p.date_of_birth);
        const patientObj = {
          ...safePatient,
          age,
          identity_verified: Boolean(p.identity_verified),
          consent_status: p.consent_status || 'pending',
          is_minor_or_vulnerable: Boolean(p.is_minor_or_vulnerable),
        };
        return {
          patient: patientObj,
          match_reasons: matchedOn,
          score: matchedOn.length * 25,
          id: p.id,
          patient_number: p.patient_number,
          full_name: p.full_name,
          preferred_name: p.preferred_name,
          phone: p.phone,
          email: p.email,
          date_of_birth: p.date_of_birth,
          age,
          gender: p.gender,
          national_id_masked: p.national_id_masked,
          identity_verified: Boolean(p.identity_verified),
          consent_status: p.consent_status || 'pending',
          is_minor_or_vulnerable: Boolean(p.is_minor_or_vulnerable),
          matched_on: matchedOn,
        };
      });

    res.json({
      matches,
      rule_notice:
        'Potential existing records are returned for authorised human confirmation. Do not silently auto-merge records based on name or phone alone.',
    });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/patients/unified-register',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_registration',
      action: 'CREATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const {
      full_name,
      preferred_name,
      date_of_birth,
      gender,
      gender_identity,
      id_document_type,
      national_id,
      nationality,
      phone,
      alternative_phone,
      email,
      residential_location,
      county,
      sub_county_or_town,
      preferred_communication_channel,
      emergency_contact_name,
      emergency_contact_relationship,
      emergency_contact_phone,
      emergency_contact_reachable,
      patient_reported_medical_info,
      registration_source,
      preferred_facility_id,
      is_minor_or_vulnerable,
      guardian_details,
      structured_consents,
      identity_verified,
      corporate_client_id,
      department_id,
      assigned_practitioner_id,
      emergency_override,
      confirm_new_distinct_patient,
      confirm_link_existing_patient_id,
    } = req.body || {};

    if (confirm_link_existing_patient_id) {
      const existing = (db.centrePatientRegistrations || []).find(
        (p) => p.facility_id === facilityId && p.id === confirm_link_existing_patient_id && p.patient_status !== 'merged'
      );
      if (!existing) {
        return res.status(404).json({ error: 'Selected existing patient record not found in this facility.' });
      }
      const meta = getClientMeta(req);
      centreRbacEngine.recordAudit({
        facility_id: facilityId,
        user: user!,
        action: 'CONFIRM_RETURNING_PATIENT_IDENTITY',
        resource: 'patient_registration',
        resource_id: existing.id,
        outcome: 'allowed',
        access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
        after_state: { patient_number: existing.patient_number },
        ip_address: meta.ipAddress,
        device_info: meta.deviceInfo,
      });
      storageManager.saveImmediate();
      return res.json({ success: true, linked_existing: true, patient: existing });
    }

    if (!full_name || (!phone && !emergency_override)) {
      return res.status(400).json({
        error: 'Full legal name and primary phone number are required (unless emergency safety override is active).',
      });
    }

    const phoneKey = normalizeKenyanPhoneDigits(phone);
    const cleanEmail = email ? String(email).trim().toLowerCase() : '';
    const cleanNationalId = national_id ? String(national_id).trim().toLowerCase() : '';

    // Duplicate prevention check (§2.2) unless explicitly bypassed or emergency override
    if (!emergency_override && !confirm_new_distinct_patient) {
      const matchedWithReasons = (db.centrePatientRegistrations || [])
        .filter((p) => p.facility_id === facilityId && p.patient_status !== 'merged')
        .map((p) => {
          const reasons: string[] = [];
          if (phoneKey && normalizeKenyanPhoneDigits(p.phone) === phoneKey) reasons.push('Phone number');
          if (cleanEmail && p.email && p.email.trim().toLowerCase() === cleanEmail) reasons.push('Email address');
          if (cleanNationalId && p.national_id && p.national_id.trim().toLowerCase() === cleanNationalId) reasons.push('National ID');
          if (
            date_of_birth &&
            p.date_of_birth === date_of_birth &&
            p.full_name.trim().toLowerCase() === String(full_name).trim().toLowerCase()
          ) {
            reasons.push('Full name + Date of birth');
          }
          return { p, reasons };
        })
        .filter((x) => x.reasons.length > 0);

      if (matchedWithReasons.length > 0) {
        return res.status(409).json({
          error: 'Potential duplicate patient record(s) found. Confirm identity and link encounter to existing record instead of creating a duplicate.',
          message: 'Potential duplicate patient record(s) found. Confirm identity and link encounter to existing record instead of creating a duplicate.',
          code: 'DUPLICATE_PATIENT_CANDIDATES',
          matches: matchedWithReasons.map(({ p, reasons }) => ({
            patient: { ...p, national_id: undefined },
            match_reasons: reasons,
            score: reasons.length * 25,
          })),
          potential_matches: matchedWithReasons.map(({ p }) => ({
            id: p.id,
            patient_number: p.patient_number,
            full_name: p.full_name,
            phone: p.phone,
            email: p.email,
            date_of_birth: p.date_of_birth,
            national_id_masked: p.national_id_masked,
          })),
        });
      }
    }

    // Check minor age safeguard (§2.3)
    const calculatedAge = computeAgeFromDob(date_of_birth);
    const minorFlag = Boolean(is_minor_or_vulnerable || (calculatedAge !== null && calculatedAge < 18));
    if (minorFlag && !emergency_override && (!guardian_details?.guardian_name || !guardian_details?.guardian_phone)) {
      return res.status(400).json({
        error: 'Parent/guardian name and contact phone are required for minor or vulnerable patient registration (unless emergency override).',
      });
    }

    const now = new Date().toISOString();
    const patientNumber = `PAT-${new Date().getFullYear()}-${String((db.centrePatientRegistrations?.length || 0) + 1001)}`;
    const corp = corporate_client_id ? db.corporateClients.find((c) => c.id === corporate_client_id) : undefined;
    const prac = assigned_practitioner_id ? db.professionals.find((p) => p.id === assigned_practitioner_id) : undefined;

    const normalizedConsents = Array.isArray(structured_consents)
      ? structured_consents.map((c: any) => ({
          purpose: c.purpose || c.consent_type || 'patient_registration',
          granted: Boolean(c.granted ?? c.accepted),
          version: String(c.version || '2026.1'),
          captured_at: c.captured_at || now,
          captured_by_name: user!.name,
          signatory_name: String(c.signatory_name || guardian_details?.guardian_name || full_name),
          signatory_capacity: c.signatory_capacity || (minorFlag ? 'guardian' : 'patient'),
          capture_method: c.capture_method || 'digital_signature',
        }))
      : [];

    const grantedCount = normalizedConsents.filter((c) => c.granted).length;
    const consentStatus: CentrePatientRegistration['consent_status'] = emergency_override
      ? 'emergency_deferred'
      : grantedCount >= 2
      ? 'complete'
      : grantedCount === 1
      ? 'partial'
      : 'pending';

    const maskedId = national_id
      ? `${String(national_id).slice(0, 2)}****${String(national_id).slice(-2)}`
      : undefined;

    const patient: CentrePatientRegistration = {
      id: `cpat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      patient_number: patientNumber,
      full_name: String(full_name).trim(),
      preferred_name: preferred_name ? String(preferred_name).trim() : undefined,
      phone: phone ? String(phone).trim() : 'EMERGENCY-PENDING',
      alternative_phone: alternative_phone ? String(alternative_phone).trim() : undefined,
      email: email ? String(email).trim() : undefined,
      date_of_birth: date_of_birth || undefined,
      gender: gender || undefined,
      gender_identity: gender_identity || undefined,
      id_document_type: id_document_type || (national_id ? 'national_id' : undefined),
      national_id: national_id ? String(national_id).trim() : undefined,
      national_id_masked: maskedId,
      nationality: nationality || undefined,
      residential_location: residential_location || undefined,
      county: county || undefined,
      sub_county_or_town: sub_county_or_town || undefined,
      preferred_communication_channel: preferred_communication_channel || 'sms',
      emergency_contact_name: emergency_contact_name || undefined,
      emergency_contact_relationship: emergency_contact_relationship || undefined,
      emergency_contact_phone: emergency_contact_phone || undefined,
      emergency_contact_reachable:
        emergency_contact_reachable !== undefined ? Boolean(emergency_contact_reachable) : true,
      patient_reported_medical_info: patient_reported_medical_info
        ? {
            known_allergies: patient_reported_medical_info.known_allergies || undefined,
            existing_conditions: patient_reported_medical_info.existing_conditions || undefined,
            current_medication: patient_reported_medical_info.current_medication || undefined,
            medical_alerts: patient_reported_medical_info.medical_alerts || undefined,
            previous_patient_reference: patient_reported_medical_info.previous_patient_reference || undefined,
            is_clinically_verified: false, // Always patient-reported until clinician verifies (§2.1.D)
          }
        : undefined,
      registration_source: emergency_override ? 'emergency_override' : (registration_source || 'facility_reception'),
      registering_user_id: user!.id,
      registering_user_name: user!.name,
      preferred_facility_id: preferred_facility_id || facilityId,
      patient_status: emergency_override ? 'provisional_emergency' : 'active',
      identity_verified: Boolean(identity_verified),
      identity_verified_by: identity_verified ? user!.name : undefined,
      identity_verified_at: identity_verified ? now : undefined,
      is_minor_or_vulnerable: minorFlag,
      guardian_details: minorFlag && guardian_details ? guardian_details : undefined,
      consent_status: consentStatus,
      structured_consents: normalizedConsents,
      corporate_client_id: corp?.id,
      corporate_client_name: corp?.organization_name,
      department_id: department_id || undefined,
      assigned_practitioner_id: prac?.id,
      assigned_practitioner_name: prac?.full_name,
      intake_status: 'registered',
      created_by_id: user!.id,
      created_at: now,
      updated_at: now,
    };

    db.centrePatientRegistrations.unshift(patient);
    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: emergency_override ? 'EMERGENCY_PROVISIONAL_PATIENT_REGISTERED' : 'UNIFIED_PATIENT_REGISTERED',
      resource: 'patient_registration',
      resource_id: patient.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      after_state: {
        patient_number: patient.patient_number,
        registration_source: patient.registration_source,
        consent_status: patient.consent_status,
        is_minor_or_vulnerable: patient.is_minor_or_vulnerable,
      },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.status(201).json({
      success: true,
      patient,
      calculated_age: calculatedAge,
    });
  }
);

clinicalIntakeTriageRouter.put(
  '/api/centre/:facilityId/patients/:patientId/unified-profile',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, patientId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_registration',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const patient = db.centrePatientRegistrations.find(
      (p) => p.id === patientId && p.facility_id === facilityId
    );
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found in this facility.' });
    }

    const before = { ...patient };
    const b = req.body || {};
    const updatableFields = [
      'full_name',
      'preferred_name',
      'phone',
      'alternative_phone',
      'email',
      'date_of_birth',
      'gender',
      'gender_identity',
      'id_document_type',
      'national_id',
      'nationality',
      'residential_location',
      'county',
      'sub_county_or_town',
      'preferred_communication_channel',
      'emergency_contact_name',
      'emergency_contact_relationship',
      'emergency_contact_phone',
      'emergency_contact_reachable',
      'preferred_facility_id',
      'is_minor_or_vulnerable',
      'guardian_details',
    ] as const;

    for (const f of updatableFields) {
      if (b[f] !== undefined) {
        (patient as any)[f] = b[f];
      }
    }
    if (b.national_id) {
      patient.national_id_masked = `${String(b.national_id).slice(0, 2)}****${String(b.national_id).slice(-2)}`;
    }
    if (b.identity_verified === true && !patient.identity_verified) {
      patient.identity_verified = true;
      patient.identity_verified_by = user!.name;
      patient.identity_verified_at = new Date().toISOString();
    }
    if (b.patient_reported_medical_info) {
      // Clinician verification requires clinical permission
      const canVerifyClinically = !isNonClinicalOperationalRole(auth.context.role_code);
      patient.patient_reported_medical_info = {
        ...patient.patient_reported_medical_info,
        ...b.patient_reported_medical_info,
        is_clinically_verified:
          b.patient_reported_medical_info.is_clinically_verified && canVerifyClinically
            ? true
            : Boolean(patient.patient_reported_medical_info?.is_clinically_verified),
        ...(b.patient_reported_medical_info.is_clinically_verified && canVerifyClinically
          ? { verified_by_id: user!.id, verified_by_name: user!.name, verified_at: new Date().toISOString() }
          : {}),
      };
    }
    if (Array.isArray(b.structured_consents)) {
      const now = new Date().toISOString();
      patient.structured_consents = b.structured_consents.map((c: any) => ({
        purpose: c.purpose || c.consent_type || 'patient_registration',
        granted: Boolean(c.granted ?? c.accepted),
        version: String(c.version || '2026.1'),
        captured_at: c.captured_at || now,
        captured_by_name: c.captured_by_name || user!.name,
        signatory_name: String(c.signatory_name || patient.full_name),
        signatory_capacity: c.signatory_capacity || 'patient',
        capture_method: c.capture_method || 'digital_signature',
      }));
      const granted = (patient.structured_consents || []).filter((c) => c.granted).length;
      patient.consent_status = granted >= 2 ? 'complete' : granted === 1 ? 'partial' : 'pending';
    }
    if (patient.patient_status === 'provisional_emergency' && patient.phone && patient.phone !== 'EMERGENCY-PENDING') {
      patient.patient_status = 'active';
    }
    patient.updated_at = new Date().toISOString();
    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'PATIENT_PROFILE_UPDATED',
      resource: 'patient_registration',
      resource_id: patient.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      before_state: { phone: before.phone, identity_verified: before.identity_verified, consent_status: before.consent_status },
      after_state: { phone: patient.phone, identity_verified: patient.identity_verified, consent_status: patient.consent_status },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.json({ success: true, patient });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/patients/reconcile-duplicate',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_registration',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (!['centre_owner', 'centre_admin', 'clinical_director', 'admin', 'superadmin'].includes(auth.context.role_code)) {
      return res.status(403).json({
        error: 'Controlled duplicate reconciliation requires Facility Administrator, Facility Owner, or Clinical Director approval.',
      });
    }

    const { primary_patient_id, duplicate_patient_id, reason } = req.body || {};
    if (!primary_patient_id || !duplicate_patient_id || primary_patient_id === duplicate_patient_id || !reason) {
      return res.status(400).json({ error: 'Distinct primary_patient_id, duplicate_patient_id, and reconciliation reason are required.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const primary = db.centrePatientRegistrations.find((p) => p.id === primary_patient_id && p.facility_id === facilityId);
    const dup = db.centrePatientRegistrations.find((p) => p.id === duplicate_patient_id && p.facility_id === facilityId);
    if (!primary || !dup) {
      return res.status(404).json({ error: 'Both patient records must belong to this facility.' });
    }

    const log: PatientDuplicateReconciliationLog = {
      id: `reconcile-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      primary_patient_id: primary.id,
      duplicate_patient_id: dup.id,
      reason: String(reason).trim(),
      reconciled_by_id: user!.id,
      reconciled_by_name: user!.name,
      reconciled_at: new Date().toISOString(),
      preserved_snapshot: JSON.parse(JSON.stringify(dup)),
    };

    // Preserve duplicate record cleanly in audit & mark merged rather than silently deleting
    dup.patient_status = 'merged';
    dup.merged_into_patient_id = primary.id;
    dup.updated_at = log.reconciled_at;

    // Re-link facility operational & clinical records to primary patient ID
    (db.patientCheckIns || []).forEach((c) => {
      if (c.facility_id === facilityId && c.patient_id === dup.id) {
        c.patient_id = primary.id;
        c.patient_number = primary.patient_number;
      }
    });
    (db.clinicalTriageAssessments || []).forEach((t) => {
      if (t.facility_id === facilityId && t.patient_id === dup.id) {
        t.patient_id = primary.id;
      }
    });
    (db.structuredMedicalSoapNotes || []).forEach((s) => {
      if (s.facility_id === facilityId && s.patient_id === dup.id) {
        s.patient_id = primary.id;
      }
    });

    db.patientDuplicateReconciliationLogs = db.patientDuplicateReconciliationLogs || [];
    db.patientDuplicateReconciliationLogs.unshift(log);
    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'PATIENT_DUPLICATE_RECONCILED',
      resource: 'patient_registration',
      resource_id: primary.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      after_state: { primary_id: primary.id, merged_duplicate_id: dup.id, reason },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.json({ success: true, primary_patient: primary, reconciliation_log: log });
  }
);

// ============================================================================
// 2. PHYSICAL MEDICAL RECEPTION DASHBOARD & SEPARATE QUEUES (§3, §8, §9)
// ============================================================================

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/reception/dashboard',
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
      (a) => a.facility_id === facilityId && !String(a.service_name || '').toLowerCase().includes('counsell')
    );
    const todayAppts = appts.filter((a) => a.scheduled_date === todayIso);
    const checkins = (db.patientCheckIns || []).filter(
      (c) => c.facility_id === facilityId && c.service_track === 'medical'
    );
    const activeEscalations = (db.clinicalTriageEscalations || []).filter(
      (e) => e.facility_id === facilityId && e.status === 'active'
    );

    const triages = (db.clinicalTriageAssessments || []).filter((t) => t.facility_id === facilityId);

    const metrics = {
      todays_appointments: todayAppts.length,
      expected_arrivals: todayAppts.filter((a) => ['confirmed', 'pending', 'pending_payment'].includes(a.status)).length,
      checked_in_patients: checkins.filter((c) => c.operational_status !== 'Completed' && c.operational_status !== 'Cancelled' && c.operational_status !== 'No-show').length,
      new_registrations_today: (db.centrePatientRegistrations || []).filter(
        (p) => p.facility_id === facilityId && p.created_at.startsWith(todayIso)
      ).length,
      returning_patients: checkins.filter((c) => c.is_returning_patient).length,
      walk_in_patients: checkins.filter((c) => c.is_walk_in).length,
      payment_pending: checkins.filter((c) => c.payment_status === 'Pending' || c.payment_status === 'Awaiting Verification').length,
      payment_cleared: checkins.filter((c) => ['Paid', 'Corporate Sponsored', 'Prepaid', 'Waived / Approved Exemption'].includes(c.payment_status)).length,
      awaiting_triage: checkins.filter((c) => c.operational_status === 'Awaiting Triage').length,
      triage_in_progress: checkins.filter((c) => c.operational_status === 'Triage in Progress').length,
      triage_completed: triages.filter((t) => t.document_status === 'signed' || Boolean(t.handover)).length,
      awaiting_practitioner: checkins.filter((c) => ['Awaiting Practitioner', 'Assigned', 'Very Urgent', 'Urgent', 'Routine', 'Emergency Escalation'].includes(c.operational_status)).length,
      currently_consulting: checkins.filter((c) => c.operational_status === 'In Consultation').length,
      completed_consultations: checkins.filter((c) => c.operational_status === 'Completed').length,
      rescheduled_appointments: appts.filter((a) => a.status === 'rescheduled').length,
      cancelled_appointments: appts.filter((a) => a.status === 'cancelled').length,
      no_shows: checkins.filter((c) => c.operational_status === 'No-show').length + appts.filter((a) => a.status === 'no_show').length,
      active_emergencies_count: activeEscalations.length,
    };

    // Strip any clinical notes from checkins returned to reception
    const sanitizedCheckins = checkins.map((c) => ({
      ...c,
      minimal_reception_instruction:
        c.emergency_override_active && !c.minimal_reception_instruction
          ? 'Immediate clinical assistance required'
          : c.minimal_reception_instruction,
    }));

    res.json({
      metrics,
      checkins: sanitizedCheckins,
      today_appointments: todayAppts.map((a) => ({
        id: a.id,
        appointment_number: a.appointment_number,
        customer_id: a.customer_id,
        customer_name: a.customer_name,
        customer_phone: a.customer_phone,
        consultation_mode: a.consultation_mode,
        service_name: a.service_name,
        professional_id: a.professional_id,
        professional_name: a.professional_name,
        scheduled_date: a.scheduled_date,
        scheduled_time: a.scheduled_time,
        status: a.status,
        payment_status: a.payment_status,
        payment_method: a.payment_method,
        total_payable_kes: a.total_payable_kes || a.fee_kes,
      })),
      // Receptionists see ONLY minimal alert banner for emergencies (no clinical narrative)
      emergency_banner: activeEscalations.map((e) => ({
        id: e.id,
        patient_name: e.patient_name,
        escalated_at: e.escalated_at,
        instruction: 'Immediate clinical assistance required',
      })),
    });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/reception/checkin',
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

    const db = centreRbacEngine.ensureRbacCollections();
    const {
      patient_id,
      appointment_id,
      service_track = 'medical',
      consultation_channel = 'physical',
      is_walk_in = false,
      requested_service = 'Outpatient Medical Consultation',
      preferred_practitioner_id,
      identity_confirmed = true,
      identity_confirmation_method = 'National ID / Phone Match',
      consent_verified = true,
      payment_method = 'mpesa',
      payment_reference,
      amount_due_kes = 0,
      amount_paid_kes = 0,
      emergency_override = false,
    } = req.body || {};

    // Rule §9.3: Remote consultations must NOT be sent to physical reception or triage queue
    if (['video', 'phone', 'chat'].includes(String(consultation_channel).toLowerCase())) {
      return res.status(400).json({
        error: 'Remote consultations (video, phone, chat) must use digital check-in and must NOT be routed into physical reception or triage queues.',
        code: 'REMOTE_CANNOT_ENTER_PHYSICAL_QUEUE',
      });
    }

    if (!patient_id) {
      return res.status(400).json({ error: 'patient_id is required for check-in.' });
    }

    const patient = db.centrePatientRegistrations.find(
      (p) => p.id === patient_id && p.facility_id === facilityId && p.patient_status !== 'merged'
    );
    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found in this facility.' });
    }

    const appt = appointment_id
      ? db.consultationAppointments.find((a) => a.id === appointment_id && a.facility_id === facilityId)
      : undefined;

    // Prevent double check-in on same active appointment
    if (appt) {
      const alreadyChecked = (db.patientCheckIns || []).find(
        (c) =>
          c.facility_id === facilityId &&
          c.appointment_id === appt.id &&
          !['Completed', 'Cancelled', 'No-show', 'Rescheduled'].includes(c.operational_status)
      );
      if (alreadyChecked) {
        return res.json({ success: true, checkin: alreadyChecked, deduplicated: true });
      }
    }

    // Payment validation rules (§8): Check authoritative payment records; NEVER let receptionist mark unverified M-Pesa/SasaPay as Paid
    let paymentStatus: ValidatedPaymentStatus = 'Pending';
    let verifiedSource: PatientCheckInRecord['payment_verified_source'] | undefined;
    let resolvedAmountPaid = Number(amount_paid_kes || 0);
    const resolvedDue = Number(amount_due_kes || appt?.total_payable_kes || appt?.fee_kes || 0);

    if (emergency_override) {
      paymentStatus = 'Pending';
      verifiedSource = 'emergency_bypass';
    } else if (appt && appt.payment_status === 'paid') {
      paymentStatus = 'Paid';
      verifiedSource = 'sasapay_gateway';
      resolvedAmountPaid = resolvedDue;
    } else if (appt && appt.payment_status === 'corporate_billed') {
      paymentStatus = 'Corporate Sponsored';
      verifiedSource = 'corporate_eligibility';
      resolvedAmountPaid = resolvedDue;
    } else if (payment_method === 'corporate_sponsorship') {
      paymentStatus = patient.corporate_client_id ? 'Corporate Sponsored' : 'Awaiting Verification';
      verifiedSource = patient.corporate_client_id ? 'corporate_eligibility' : undefined;
    } else if (payment_method === 'insurance_coverage') {
      paymentStatus = payment_reference ? 'Corporate Sponsored' : 'Awaiting Verification';
      verifiedSource = payment_reference ? 'insurance_auth' : undefined;
    } else if (payment_method === 'prepaid_package') {
      paymentStatus = payment_reference ? 'Prepaid' : 'Awaiting Verification';
      verifiedSource = payment_reference ? 'prepaid_entitlement' : undefined;
    } else if (payment_method === 'approved_complimentary' || payment_method === 'approved_exemption') {
      const canApproveWaiver = ['centre_owner', 'centre_admin', 'centre_finance_officer', 'admin', 'clinical_director'].includes(
        auth.context.role_code
      );
      paymentStatus = canApproveWaiver ? 'Waived / Approved Exemption' : 'Awaiting Verification';
      verifiedSource = canApproveWaiver ? 'manager_waiver' : undefined;
    } else if (payment_method === 'cash') {
      if (resolvedAmountPaid >= resolvedDue && resolvedDue > 0 && payment_reference) {
        paymentStatus = 'Paid';
        verifiedSource = 'cash_receipt';
      } else if (resolvedAmountPaid > 0 && resolvedAmountPaid < resolvedDue) {
        paymentStatus = 'Partially Paid';
        verifiedSource = 'cash_receipt';
      } else {
        paymentStatus = 'Pending';
      }
    } else if (payment_method === 'mpesa' || payment_method === 'sasapay') {
      // Strictly verify against paymentTransactions or consultationAppointments authoritative record!
      const txMatch = payment_reference
        ? (db.paymentTransactions || []).find(
            (tx) =>
              (tx.merchant_transaction_reference === payment_reference ||
                tx.provider_transaction_code === payment_reference ||
                tx.provider_transaction_id === payment_reference) &&
              ['verified', 'paid', 'completed'].includes(String(tx.payment_status).toLowerCase())
          )
        : undefined;
      if (txMatch) {
        paymentStatus = 'Paid';
        verifiedSource = 'sasapay_gateway';
        resolvedAmountPaid = Number(txMatch.amount_paid || txMatch.amount || resolvedDue);
      } else {
        paymentStatus = payment_reference ? 'Awaiting Verification' : 'Pending';
      }
    }

    const prac = preferred_practitioner_id
      ? db.professionals.find((p) => p.id === preferred_practitioner_id && p.facility_id === facilityId)
      : undefined;

    const priorCount = (db.patientCheckIns || []).filter(
      (c) => c.facility_id === facilityId && c.patient_id === patient.id
    ).length;

    const initialOpStatus =
      emergency_override
        ? 'Emergency Escalation'
        : service_track === 'counselling'
        ? paymentStatus === 'Paid' ||
          paymentStatus === 'Corporate Sponsored' ||
          paymentStatus === 'Prepaid' ||
          paymentStatus === 'Waived / Approved Exemption'
          ? 'Awaiting Assignment'
          : 'Payment Pending'
        : 'Awaiting Triage';

    const queueType: PatientCheckInRecord['queue_type'] =
      service_track === 'counselling' ? 'counselling_reception' : 'medical_triage';

    const now = new Date().toISOString();
    const checkin: PatientCheckInRecord = {
      id: `chk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      service_track: service_track === 'counselling' ? 'counselling' : 'medical',
      consultation_channel: 'physical',
      queue_type: queueType,
      patient_id: patient.id,
      patient_name: patient.full_name,
      patient_number: patient.patient_number,
      appointment_id: appt?.id,
      appointment_reference: appt?.appointment_number,
      is_walk_in: Boolean(is_walk_in || !appt),
      is_returning_patient: priorCount > 0,
      requested_service: String(requested_service || appt?.service_name || 'Physical Consultation'),
      preferred_practitioner_id: prac?.id || appt?.professional_id,
      preferred_practitioner_name: prac?.full_name || appt?.professional_name,
      assigned_practitioner_id: service_track === 'medical' ? prac?.id || appt?.professional_id : undefined,
      assigned_practitioner_name: service_track === 'medical' ? prac?.full_name || appt?.professional_name : undefined,
      identity_confirmed: Boolean(identity_confirmed),
      identity_confirmation_method: identity_confirmation_method || 'Reception verification',
      consent_verified: Boolean(consent_verified),
      payment_method: payment_method as ValidatedPaymentMethod,
      payment_status: paymentStatus,
      payment_reference: payment_reference || appt?.payment_reference,
      payment_verified_source: verifiedSource,
      amount_due_kes: resolvedDue,
      amount_paid_kes: resolvedAmountPaid,
      operational_status: initialOpStatus,
      emergency_override_active: Boolean(emergency_override),
      minimal_reception_instruction: emergency_override ? 'Immediate clinical assistance required' : undefined,
      checked_in_by_id: user!.id,
      checked_in_by_name: user!.name,
      checked_in_at: now,
      status_history: [
        {
          to_status: 'Checked In',
          changed_by_id: user!.id,
          changed_by_name: user!.name,
          timestamp: now,
        },
        {
          from_status: 'Checked In',
          to_status: initialOpStatus,
          changed_by_id: user!.id,
          changed_by_name: user!.name,
          reason: emergency_override ? 'Emergency safety override' : 'Intake routing completed',
          timestamp: now,
        },
      ],
      created_at: now,
      updated_at: now,
    };

    db.patientCheckIns = db.patientCheckIns || [];
    db.patientCheckIns.unshift(checkin);

    if (appt && ['confirmed', 'pending'].includes(appt.status)) {
      appt.status = 'checked_in';
      appt.checked_in_at = now;
    }

    storageManager.saveImmediate();

    const clinicalRecipients = (db.users || [])
      .filter((u) => u.pharmacy_id === facilityId && ['intake_officer', 'clinical_director', 'professional'].includes(u.role))
      .map((u) => u.id);
    clinicalRecipients.forEach((uid) => {
      dispatchNotification({
        event_key: emergency_override ? 'triage_emergency_escalation' : 'patient_awaiting_triage',
        category: emergency_override ? 'urgent' : 'action_required',
        module_category: 'Consultations',
        priority: emergency_override ? 'urgent' : 'info',
        recipient_user_id: uid,
        recipient_role: 'intake_counsellor',
        pharmacy_id: facilityId,
        related_entity_type: 'patient',
        related_entity_id: patient.id,
        title: emergency_override
          ? `EMERGENCY ESCALATION: ${patient.full_name} requires immediate clinical assistance`
          : `Patient Checked In: ${patient.full_name} (${checkin.patient_number})`,
        message: emergency_override
          ? `Immediate clinical assistance required at Medical Triage / Reception (${patient.patient_number}).`
          : `${patient.full_name} has arrived and is awaiting ${service_track === 'counselling' ? 'counselling allocation' : 'clinical triage'}.`,
        target_tab: service_track === 'counselling' ? 'counselling:reception' : 'centre:triage',
        action_label: service_track === 'counselling' ? 'Open Counselling Reception' : 'Open Triage Queue',
      });
    });

    res.status(201).json({ success: true, checkin });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/reception/checkins/:checkinId/validate-payment',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, checkinId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'payments',
      action: 'CREATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const checkin = (db.patientCheckIns || []).find(
      (c) => c.id === checkinId && c.facility_id === facilityId
    );
    if (!checkin) return res.status(404).json({ error: 'Check-in record not found.' });

    const { payment_method, payment_reference, amount_paid_kes, approve_waiver, waiver_reason } = req.body || {};
    const method: ValidatedPaymentMethod = payment_method || checkin.payment_method;

    // Rule §8.2: Receptionists cannot manually mark unverified M-Pesa or SasaPay payments as paid
    if ((method === 'mpesa' || method === 'sasapay') && auth.context.role_code === 'receptionist') {
      const txMatch = payment_reference
        ? (db.paymentTransactions || []).find(
            (tx) =>
              (tx.merchant_transaction_reference === payment_reference ||
                tx.provider_transaction_code === payment_reference ||
                tx.provider_transaction_id === payment_reference) &&
              ['verified', 'paid', 'completed'].includes(String(tx.payment_status).toLowerCase())
          )
        : undefined;
      if (!txMatch) {
        return res.status(403).json({
          error: 'Receptionists cannot manually mark unverified M-Pesa or SasaPay payments as Paid. Authoritative gateway verification is required.',
          code: 'UNVERIFIED_DIGITAL_PAYMENT_BLOCKED',
        });
      }
      checkin.payment_status = 'Paid';
      checkin.payment_reference = payment_reference;
      checkin.payment_verified_source = 'sasapay_gateway';
      checkin.amount_paid_kes = Number(txMatch.amount_paid || txMatch.amount || checkin.amount_due_kes);
    } else if (method === 'approved_complimentary' || method === 'approved_exemption' || approve_waiver) {
      if (!['centre_owner', 'centre_admin', 'centre_finance_officer', 'admin', 'clinical_director', 'superadmin'].includes(auth.context.role_code)) {
        return res.status(403).json({
          error: 'Authorised Finance Officer or Administrator approval is required to grant payment waivers or exemptions.',
        });
      }
      checkin.payment_status = 'Waived / Approved Exemption';
      checkin.payment_method = method;
      checkin.payment_reference = payment_reference || waiver_reason || 'APPROVED-EXEMPTION';
      checkin.payment_verified_source = 'manager_waiver';
    } else if (method === 'cash') {
      const paidNum = Number(amount_paid_kes || 0);
      if (!payment_reference) {
        return res.status(400).json({ error: 'Authorised cash receipt number is required.' });
      }
      // Prevent duplicate receipt reference
      const dupReceipt = (db.patientCheckIns || []).find(
        (other) => other.id !== checkin.id && other.facility_id === facilityId && other.payment_reference === payment_reference
      );
      if (dupReceipt) {
        return res.status(409).json({ error: 'Duplicate payment receipt reference detected.' });
      }
      checkin.payment_method = 'cash';
      checkin.payment_reference = payment_reference;
      checkin.amount_paid_kes = paidNum;
      checkin.payment_verified_source = 'cash_receipt';
      checkin.payment_status = paidNum >= checkin.amount_due_kes ? 'Paid' : 'Partially Paid';
    } else if (method === 'corporate_sponsorship' || method === 'insurance_coverage' || method === 'prepaid_package') {
      if (!payment_reference) {
        return res.status(400).json({ error: 'Authorisation / corporate voucher / package reference is required.' });
      }
      checkin.payment_method = method;
      checkin.payment_reference = payment_reference;
      checkin.payment_status = method === 'prepaid_package' ? 'Prepaid' : 'Corporate Sponsored';
      checkin.payment_verified_source =
        method === 'prepaid_package'
          ? 'prepaid_entitlement'
          : method === 'insurance_coverage'
          ? 'insurance_auth'
          : 'corporate_eligibility';
    } else {
      return res.status(400).json({ error: 'Payment reference could not be verified automatically against gateway records.' });
    }

    if (checkin.operational_status === 'Payment Pending' && ['Paid', 'Corporate Sponsored', 'Prepaid', 'Waived / Approved Exemption'].includes(checkin.payment_status)) {
      const nextOp = checkin.service_track === 'counselling' ? 'Awaiting Assignment' : 'Awaiting Triage';
      checkin.status_history.push({
        from_status: checkin.operational_status,
        to_status: nextOp,
        changed_by_id: user!.id,
        changed_by_name: user!.name,
        reason: `Payment validated (${checkin.payment_status})`,
        timestamp: new Date().toISOString(),
      });
      checkin.operational_status = nextOp;
    }
    checkin.updated_at = new Date().toISOString();
    storageManager.saveImmediate();

    res.json({ success: true, checkin });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/reception/checkins/:checkinId/transition',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, checkinId } = req.params;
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

    const { next_status, reason } = req.body || {};
    if (!next_status) return res.status(400).json({ error: 'next_status is required.' });

    const clinicalUrgencyStatuses = new Set(['Emergency Escalation', 'Very Urgent', 'Urgent', 'Routine', 'Reassessment Required', 'Triage in Progress']);
    if (clinicalUrgencyStatuses.has(next_status) && isNonClinicalOperationalRole(auth.context.role_code)) {
      return res.status(403).json({
        error: 'Receptionists and non-clinical staff cannot assign clinical triage urgency categories.',
        code: 'RECEPTIONIST_TRIAGE_FORBIDDEN',
      });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const checkin = (db.patientCheckIns || []).find((c) => c.id === checkinId && c.facility_id === facilityId);
    if (!checkin) return res.status(404).json({ error: 'Check-in record not found.' });

    // Prevent contradictory statuses (e.g., Completed -> No-show)
    if (checkin.operational_status === 'Completed' && ['No-show', 'Awaiting Check-in', 'Checked In'].includes(next_status)) {
      return res.status(400).json({ error: `Invalid status transition from Completed to ${next_status}.` });
    }

    const now = new Date().toISOString();
    checkin.status_history.push({
      from_status: checkin.operational_status,
      to_status: next_status,
      changed_by_id: user!.id,
      changed_by_name: user!.name,
      reason: reason || undefined,
      timestamp: now,
    });
    checkin.operational_status = next_status;
    if (checkin.service_track === 'medical' && VALID_MEDICAL_PHYSICAL_STATUSES.has(next_status as MedicalPhysicalStatus)) {
      checkin.queue_type = deriveMedicalQueueForStatus(next_status as MedicalPhysicalStatus);
    }
    checkin.updated_at = now;
    storageManager.saveImmediate();

    res.json({ success: true, checkin });
  }
);

// Remote Consultation Digital Check-in (§9.3) — confirms identity, consent, payment & practitioner readiness WITHOUT physical queues
clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/remote-checkin',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    if (!user) return res.status(401).json({ error: 'Authentication required.' });

    const {
      appointment_id,
      patient_id,
      consultation_channel,
      identity_confirmed,
      consent_confirmed,
      privacy_confirmed,
      payment_reference,
    } = req.body || {};

    const channel = String(consultation_channel || '').toLowerCase();
    if (!['video', 'phone', 'chat'].includes(channel)) {
      return res.status(400).json({ error: 'Remote check-in requires consultation_channel of video, phone, or chat.' });
    }
    if (!identity_confirmed || !consent_confirmed) {
      return res.status(400).json({ error: 'Digital identity confirmation and consultation consent acknowledgement are required.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const appt = appointment_id
      ? (db.consultationAppointments || []).find((a) => a.id === appointment_id && a.facility_id === facilityId)
      : undefined;
    const isPatientOwner =
      user.role === 'patient' &&
      appt &&
      (appt.customer_id === user.id ||
        normalizeKenyanPhoneDigits(appt.customer_phone) === normalizeKenyanPhoneDigits(user.phone));

    if (!isPatientOwner) {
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
    }

    const targetPatient = db.centrePatientRegistrations.find(
      (p) =>
        p.facility_id === facilityId &&
        p.patient_status !== 'merged' &&
        (p.id === patient_id || (appt && p.customer_id === appt.customer_id))
    );

    // Check practitioner readiness if linked
    const practitioner = appt?.professional_id
      ? db.professionals.find((p) => p.id === appt.professional_id && p.facility_id === facilityId)
      : undefined;

    const paymentValid =
      !appt ||
      ['paid', 'corporate_billed'].includes(String(appt.payment_status)) ||
      Boolean(
        payment_reference &&
          (db.paymentTransactions || []).some(
            (tx) =>
              (tx.merchant_transaction_reference === payment_reference ||
                tx.provider_transaction_code === payment_reference ||
                tx.provider_transaction_id === payment_reference) &&
              ['verified', 'paid', 'completed'].includes(String(tx.payment_status).toLowerCase())
          )
      );

    const now = new Date().toISOString();
    if (appt) {
      (appt as any).remote_checkin = {
        identity_confirmed: true,
        consent_confirmed: true,
        privacy_confirmed: Boolean(privacy_confirmed),
        payment_validated: paymentValid,
        checked_in_at: now,
        checked_in_by_id: user.id,
        channel,
      };
      if (paymentValid && ['confirmed', 'pending'].includes(appt.status)) {
        appt.status = 'awaiting_consultation';
      }
      appt.updated_at = now;
    }

    if (targetPatient) {
      targetPatient.identity_verified = true;
      targetPatient.structured_consents = targetPatient.structured_consents || [];
      targetPatient.structured_consents.push({
        purpose: 'telehealth_consultation',
        granted: true,
        version: 'v2.0',
        captured_at: now,
        captured_by_name: user.name,
        signatory_name: user.name,
        signatory_capacity: 'patient',
        capture_method: 'patient_portal',
      });
      targetPatient.updated_at = now;
    }

    storageManager.saveImmediate();

    res.json({
      success: true,
      routed_to_physical_queue: false,
      channel,
      digital_checkin: {
        appointment_id: appt?.id,
        patient_id: targetPatient?.id || patient_id,
        identity_confirmed: true,
        consent_confirmed: true,
        privacy_confirmed: Boolean(privacy_confirmed),
        payment_validated: paymentValid,
        practitioner_ready: practitioner ? practitioner.verification_status === 'verified' : true,
        practitioner_name: practitioner?.full_name || appt?.professional_name,
        checked_in_at: now,
      },
    });
  }
);

// ============================================================================
// 3. CLINICAL INTAKE TRIAGE, REASSESSMENTS & EMERGENCY OVERRIDE (§4.1 - §4.8)
// ============================================================================

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/triage/dashboard',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const checkins = (db.patientCheckIns || []).filter(
      (c) => c.facility_id === facilityId && c.service_track === 'medical' && c.consultation_channel === 'physical'
    );
    const assessments = (db.clinicalTriageAssessments || []).filter((t) => t.facility_id === facilityId);
    const reassessments = (db.clinicalTriageReassessments || []).filter((r) => r.facility_id === facilityId);
    const escalations = (db.clinicalTriageEscalations || []).filter((e) => e.facility_id === facilityId);

    const summary = {
      awaiting_triage: checkins.filter((c) => c.operational_status === 'Awaiting Triage').length,
      triage_in_progress: checkins.filter((c) => c.operational_status === 'Triage in Progress').length,
      emergency_escalations: escalations.filter((e) => e.status === 'active').length,
      very_urgent: assessments.filter((a) => a.urgency_category === 'Very Urgent' && !a.handover).length,
      urgent: assessments.filter((a) => a.urgency_category === 'Urgent' && !a.handover).length,
      routine: assessments.filter((a) => a.urgency_category === 'Routine' && !a.handover).length,
      reassessment_required: assessments.filter((a) => a.urgency_category === 'Reassessment Required').length,
      awaiting_practitioner: checkins.filter((c) => c.operational_status === 'Awaiting Practitioner' || c.operational_status === 'Assigned').length,
      handed_over: assessments.filter((a) => Boolean(a.handover)).length,
      completed_triages: assessments.filter((a) => a.document_status === 'signed').length,
      total_reassessments: reassessments.length,
    };

    const metrics = {
      awaiting_triage: summary.awaiting_triage,
      triage_in_progress: summary.triage_in_progress,
      reassessments_count: reassessments.length,
      handed_over: summary.handed_over,
      urgency_counts: {
        Emergency: escalations.filter((e) => e.status === 'active').length + assessments.filter((a) => a.urgency_category === 'Emergency').length,
        'Very Urgent': assessments.filter((a) => a.urgency_category === 'Very Urgent').length,
        Urgent: assessments.filter((a) => a.urgency_category === 'Urgent').length,
        Routine: assessments.filter((a) => a.urgency_category === 'Routine').length,
        'Reassessment Required': assessments.filter((a) => a.urgency_category === 'Reassessment Required').length,
      },
    };

    res.json({
      summary,
      metrics,
      queue: checkins,
      triage_queue: checkins,
      assessments,
      reassessments,
      escalations,
    });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/assessments',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'CREATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalOperationalRole(auth.context.role_code)) {
      return res.status(403).json({
        error: 'Receptionists and non-clinical staff are strictly prohibited from conducting or documenting clinical triage.',
      });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const {
      patient_id,
      checkin_id,
      appointment_id,
      consultation_type = 'Outpatient Medical Consultation',
      visit_origin = 'scheduled_appointment',
      presenting_complaint,
      vital_observations,
      initial_clinical_assessment,
      urgency_category = 'Routine',
      sign_immediately = false,
      sign_off_now = false,
      handover_practitioner_id,
      handover_service,
      handover_notes,
    } = req.body || {};
    const shouldSignNow = Boolean(sign_immediately || sign_off_now);

    if (!patient_id || !presenting_complaint?.main_reason) {
      return res.status(400).json({ error: 'patient_id and presenting complaint main reason are required.' });
    }

    const patient = db.centrePatientRegistrations.find(
      (p) => p.id === patient_id && p.facility_id === facilityId
    );
    if (!patient) return res.status(404).json({ error: 'Patient not found in this facility.' });

    const now = new Date().toISOString();
    // STRICT RULE (§4.2.C): Only persist vital observations actually supplied; NEVER auto-populate missing vitals as normal!
    const cleanVitals: TriageVitalObservation[] = Array.isArray(vital_observations)
      ? vital_observations
          .filter((v: any) => v && v.value !== undefined && v.value !== null && String(v.value).trim() !== '')
          .map((v: any) => ({
            vital_type: v.vital_type,
            label: String(v.label || v.vital_type),
            value: v.value,
            unit: String(v.unit || ''),
            measured_at: v.measured_at || now,
            method: v.method ? String(v.method) : undefined,
            source: v.source === 'patient_reported' ? 'patient_reported' : 'measured_directly',
            recorded_by_id: user!.id,
            recorded_by_name: user!.name,
          }))
      : [];

    // Calculate BMI ONLY if both weight (kg) and height (cm or m) are explicitly measured
    const weightObs = cleanVitals.find((v) => v.vital_type === 'weight');
    const heightObs = cleanVitals.find((v) => v.vital_type === 'height');
    let calculatedBmi: number | undefined;
    if (weightObs && heightObs) {
      const wKg = Number(weightObs.value);
      let hM = Number(heightObs.value);
      if (heightObs.unit.toLowerCase().includes('cm') || hM > 3) hM = hM / 100;
      if (wKg > 0 && hM > 0.3) {
        calculatedBmi = Number((wKg / (hM * hM)).toFixed(1));
      }
    }

    // Advisory Decision Support Alerts (never diagnoses or declares patient safe — §4.3)
    const advisoryAlerts: ClinicalTriageAssessmentRecord['decision_support_alerts'] = [];
    const spo2Obs = cleanVitals.find((v) => v.vital_type === 'spo2');
    if (spo2Obs && Number(spo2Obs.value) > 0 && Number(spo2Obs.value) < 92) {
      advisoryAlerts.push({
        rule_id: 'adv-spo2-low',
        label: 'Decision Support Advisory: Low SpO₂ Recorded',
        advisory_message: `SpO₂ ${spo2Obs.value}% requires immediate clinical review under facility hypoxia protocol (advisory decision support only).`,
        reviewed_by_name: user!.name,
        reviewed_at: now,
        action_taken: `Clinician selected urgency: ${urgency_category}`,
      });
    }
    const tempObs = cleanVitals.find((v) => v.vital_type === 'temperature');
    if (tempObs && Number(tempObs.value) >= 39.0) {
      advisoryAlerts.push({
        rule_id: 'adv-high-pyrexia',
        label: 'Decision Support Advisory: High Temperature Recorded',
        advisory_message: `Temperature ${tempObs.value}°C flagged for prompt clinical evaluation (advisory decision support only).`,
        reviewed_by_name: user!.name,
        reviewed_at: now,
      });
    }

    const prac = handover_practitioner_id
      ? db.professionals.find((p) => p.id === handover_practitioner_id && p.facility_id === facilityId)
      : undefined;

    const checkin = checkin_id
      ? (db.patientCheckIns || []).find((c) => c.id === checkin_id && c.facility_id === facilityId)
      : undefined;

    const appt = appointment_id
      ? db.consultationAppointments.find((a) => a.id === appointment_id && a.facility_id === facilityId)
      : undefined;

    const triageRecord: ClinicalTriageAssessmentRecord = {
      id: `trg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      patient_id: patient.id,
      patient_name: patient.full_name,
      patient_number: patient.patient_number,
      checkin_id: checkin?.id,
      appointment_id: appt?.id || checkin?.appointment_id,
      appointment_reference: appt?.appointment_number || checkin?.appointment_reference,
      encounter_reference: `TRG-${new Date().getFullYear()}-${String((db.clinicalTriageAssessments?.length || 0) + 101)}`,
      arrival_at: checkin?.checked_in_at || now,
      triage_at: now,
      triage_officer_id: user!.id,
      triage_officer_name: user!.name,
      professional_designation: auth.context.practitioner_subtype || auth.context.role_display_name || 'Nurse / Triage Clinician',
      consultation_type,
      visit_origin,
      presenting_complaint: {
        main_reason: String(presenting_complaint.main_reason),
        symptom_description: String(presenting_complaint.symptom_description || ''),
        onset: presenting_complaint.onset || undefined,
        duration: presenting_complaint.duration || undefined,
        severity: presenting_complaint.severity || undefined,
        progression: presenting_complaint.progression || undefined,
        associated_symptoms: presenting_complaint.associated_symptoms || undefined,
        relevant_history: presenting_complaint.relevant_history || undefined,
        immediate_concern: presenting_complaint.immediate_concern || presenting_complaint.immediate_patient_concern || undefined,
        source_of_information: presenting_complaint.source_of_information || 'patient',
      },
      vital_observations: cleanVitals,
      calculated_bmi: calculatedBmi,
      initial_clinical_assessment: initial_clinical_assessment || {},
      decision_support_alerts: advisoryAlerts,
      urgency_category: urgency_category as TriageUrgencyCategory,
      handover:
        prac || handover_service || handover_notes
          ? {
              routed_to_practitioner_id: prac?.id,
              routed_to_practitioner_name: prac?.full_name,
              routed_to_service: handover_service || 'Medical Consultation',
              handover_notes: String(handover_notes || ''),
              handed_over_at: now,
              handed_over_by_id: user!.id,
              handed_over_by_name: user!.name,
            }
          : undefined,
      document_status: shouldSignNow ? 'signed' : 'draft',
      signed_at: shouldSignNow ? now : undefined,
      signed_by_id: shouldSignNow ? user!.id : undefined,
      signed_by_name: shouldSignNow ? user!.name : undefined,
      addenda: [],
      reassessment_ids: [],
      created_at: now,
      updated_at: now,
    };

    db.clinicalTriageAssessments = db.clinicalTriageAssessments || [];
    db.clinicalTriageAssessments.unshift(triageRecord);

    patient.intake_status = 'triage_completed';
    patient.updated_at = now;

    if (checkin) {
      checkin.triage_id = triageRecord.id;
      const opNext: MedicalPhysicalStatus =
        urgency_category === 'Emergency'
          ? 'Emergency Escalation'
          : urgency_category === 'Reassessment Required'
          ? 'Reassessment Required'
          : triageRecord.handover
          ? 'Awaiting Practitioner'
          : (urgency_category as MedicalPhysicalStatus);
      checkin.status_history.push({
        from_status: checkin.operational_status,
        to_status: opNext,
        changed_by_id: user!.id,
        changed_by_name: user!.name,
        reason: `Triage completed (${urgency_category})`,
        timestamp: now,
      });
      checkin.operational_status = opNext;
      checkin.queue_type = deriveMedicalQueueForStatus(opNext);
      if (prac) {
        checkin.assigned_practitioner_id = prac.id;
        checkin.assigned_practitioner_name = prac.full_name;
      }
      checkin.updated_at = now;
    }

    // Auto-create escalation record if Emergency urgency selected
    if (urgency_category === 'Emergency') {
      const escalation: ClinicalTriageEmergencyEscalation = {
        id: `esc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        facility_id: facilityId,
        patient_id: patient.id,
        patient_name: patient.full_name,
        checkin_id: checkin?.id,
        triage_assessment_id: triageRecord.id,
        appointment_id: triageRecord.appointment_id,
        bypassed_registration: patient.patient_status === 'provisional_emergency',
        bypassed_payment: !checkin || checkin.payment_status === 'Pending',
        emergency_reason: presenting_complaint.main_reason,
        clinical_indicators: Object.values(initial_clinical_assessment || {}).filter((v): v is string => typeof v === 'string' && v.trim().length > 0),
        escalated_to_practitioner_id: prac?.id,
        escalated_to_practitioner_name: prac?.full_name,
        response_team_notified_ids: (db.users || [])
          .filter((u) => u.pharmacy_id === facilityId && ['clinical_director', 'professional', 'intake_officer'].includes(u.role))
          .map((u) => u.id),
        actions_taken: initial_clinical_assessment?.actions_taken || 'Emergency triage classification activated; patient moved out of routine queue.',
        status: 'active',
        triggered_by_id: user!.id,
        triggered_by_name: user!.name,
        triggered_by_role: auth.context.role_code as Role,
        escalated_at: now,
      };
      triageRecord.escalation_id = escalation.id;
      db.clinicalTriageEscalations = db.clinicalTriageEscalations || [];
      db.clinicalTriageEscalations.unshift(escalation);
      if (checkin) {
        checkin.emergency_override_active = true;
        checkin.minimal_reception_instruction = 'Immediate clinical assistance required';
      }
    }

    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'TRIAGE_ASSESSMENT_CREATED',
      resource: 'clinical_triage',
      resource_id: triageRecord.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      after_state: {
        urgency_category,
        vitals_recorded_count: cleanVitals.length,
        document_status: triageRecord.document_status,
      },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.status(201).json({ success: true, assessment: triageRecord });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/assessments/:triageId/sign',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, triageId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'APPROVE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const rec = (db.clinicalTriageAssessments || []).find((t) => t.id === triageId && t.facility_id === facilityId);
    if (!rec) return res.status(404).json({ error: 'Triage assessment not found.' });
    if (rec.document_status === 'signed' || rec.document_status === 'amended_addendum') {
      return res.status(409).json({ error: 'Triage record is already signed and immutable. Use an addendum to record amendments.' });
    }

    const now = new Date().toISOString();
    rec.document_status = 'signed';
    rec.signed_at = now;
    rec.signed_by_id = user!.id;
    rec.signed_by_name = user!.name;
    rec.updated_at = now;
    storageManager.saveImmediate();

    res.json({ success: true, assessment: rec });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/assessments/:triageId/addenda',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, triageId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const { reason, text } = req.body || {};
    if (!reason || !text) return res.status(400).json({ error: 'Addendum reason and text are required.' });

    const db = centreRbacEngine.ensureRbacCollections();
    const rec = (db.clinicalTriageAssessments || []).find((t) => t.id === triageId && t.facility_id === facilityId);
    if (!rec) return res.status(404).json({ error: 'Triage assessment not found.' });

    rec.addenda = rec.addenda || [];
    rec.addenda.push({
      id: `tadd-${Date.now()}`,
      reason: String(reason).trim(),
      text: String(text).trim(),
      author_id: user!.id,
      author_name: user!.name,
      created_at: new Date().toISOString(),
    });
    rec.document_status = 'amended_addendum';
    rec.updated_at = new Date().toISOString();
    storageManager.saveImmediate();

    res.status(201).json({ success: true, assessment: rec });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/assessments/:triageId/reassess',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, triageId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const parent = (db.clinicalTriageAssessments || []).find((t) => t.id === triageId && t.facility_id === facilityId);
    if (!parent) return res.status(404).json({ error: 'Original triage assessment not found.' });

    const { new_observations, clinical_findings_update, updated_urgency, reason_for_reassessment, action_taken } = req.body || {};
    if (!reason_for_reassessment || !updated_urgency || !action_taken) {
      return res.status(400).json({ error: 'Reason for reassessment, updated urgency, and action taken are required.' });
    }

    const now = new Date().toISOString();
    const cleanObs: TriageVitalObservation[] = Array.isArray(new_observations)
      ? new_observations
          .filter((v: any) => v && v.value !== undefined && String(v.value).trim() !== '')
          .map((v: any) => ({
            vital_type: v.vital_type,
            label: String(v.label || v.vital_type),
            value: v.value,
            unit: String(v.unit || ''),
            measured_at: v.measured_at || now,
            method: v.method || undefined,
            source: v.source === 'patient_reported' ? 'patient_reported' : 'measured_directly',
            recorded_by_id: user!.id,
            recorded_by_name: user!.name,
          }))
      : [];

    // §4.5: Create a separate reassessment record preserving the original triage assessment history!
    const reassessment: ClinicalTriageReassessmentRecord = {
      id: `reass-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      triage_assessment_id: parent.id,
      facility_id: facilityId,
      patient_id: parent.patient_id,
      patient_name: parent.patient_name,
      reassessed_at: now,
      new_observations: cleanObs,
      clinical_findings_update: String(clinical_findings_update || ''),
      previous_urgency: parent.urgency_category,
      updated_urgency: updated_urgency as TriageUrgencyCategory,
      reason_for_reassessment: String(reason_for_reassessment).trim(),
      action_taken: String(action_taken).trim(),
      responsible_professional_id: user!.id,
      responsible_professional_name: user!.name,
      responsible_designation: auth.context.practitioner_subtype || auth.context.role_display_name,
      created_at: now,
    };

    db.clinicalTriageReassessments = db.clinicalTriageReassessments || [];
    db.clinicalTriageReassessments.unshift(reassessment);
    parent.reassessment_ids = parent.reassessment_ids || [];
    parent.reassessment_ids.push(reassessment.id);

    // Update operational queue urgency without overwriting original initial vital_observations
    if (parent.checkin_id) {
      const checkin = (db.patientCheckIns || []).find((c) => c.id === parent.checkin_id);
      if (checkin) {
        const nextOp: MedicalPhysicalStatus =
          updated_urgency === 'Emergency' ? 'Emergency Escalation' : (updated_urgency as MedicalPhysicalStatus);
        checkin.status_history.push({
          from_status: checkin.operational_status,
          to_status: nextOp,
          changed_by_id: user!.id,
          changed_by_name: user!.name,
          reason: `Reassessment: ${reason_for_reassessment}`,
          timestamp: now,
        });
        checkin.operational_status = nextOp;
        checkin.updated_at = now;
      }
    }

    storageManager.saveImmediate();
    res.status(201).json({ success: true, reassessment, original_triage_preserved: true });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/assessments/:triageId/handover',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, triageId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const { routed_to_practitioner_id, routed_to_service, handover_notes } = req.body || {};
    const db = centreRbacEngine.ensureRbacCollections();
    const triage = (db.clinicalTriageAssessments || []).find((t) => t.id === triageId && t.facility_id === facilityId);
    if (!triage) return res.status(404).json({ error: 'Triage assessment not found.' });

    const prac = routed_to_practitioner_id
      ? db.professionals.find((p) => p.id === routed_to_practitioner_id && p.facility_id === facilityId)
      : undefined;

    const now = new Date().toISOString();
    triage.handover = {
      routed_to_practitioner_id: prac?.id,
      routed_to_practitioner_name: prac?.full_name,
      routed_to_service: String(routed_to_service || 'Medical Consultation'),
      handover_notes: String(handover_notes || ''),
      handed_over_at: now,
      handed_over_by_id: user!.id,
      handed_over_by_name: user!.name,
    };
    triage.updated_at = now;

    if (triage.checkin_id) {
      const checkin = (db.patientCheckIns || []).find((c) => c.id === triage.checkin_id);
      if (checkin) {
        checkin.assigned_practitioner_id = prac?.id;
        checkin.assigned_practitioner_name = prac?.full_name;
        const nextSt: MedicalPhysicalStatus = prac ? 'Assigned' : 'Awaiting Practitioner';
        checkin.status_history.push({
          from_status: checkin.operational_status,
          to_status: nextSt,
          changed_by_id: user!.id,
          changed_by_name: user!.name,
          reason: `Triage handover to ${prac?.full_name || triage.handover.routed_to_service}`,
          timestamp: now,
        });
        checkin.operational_status = nextSt;
        checkin.queue_type = 'medical_consultation';
        checkin.updated_at = now;
      }
    }

    storageManager.saveImmediate();

    if (prac?.user_id) {
      dispatchNotification({
        event_key: 'triage_handover',
        category: triage.urgency_category === 'Emergency' || triage.urgency_category === 'Very Urgent' ? 'urgent' : 'action_required',
        module_category: 'Consultations',
        priority: triage.urgency_category === 'Emergency' || triage.urgency_category === 'Very Urgent' ? 'urgent' : 'pending_review',
        recipient_user_id: prac.user_id,
        recipient_role: 'professional',
        pharmacy_id: facilityId,
        related_entity_type: 'patient',
        related_entity_id: triage.patient_id,
        title: `Triage Handover (${triage.urgency_category}): ${triage.patient_name}`,
        message: `Patient ${triage.patient_name} (${triage.patient_number}) handed over from triage by ${user!.name}.`,
        target_tab: 'centre:clinical',
        action_label: 'Review Triage & Start Consultation',
      });
    }

    res.json({ success: true, assessment: triage });
  }
);

// MANDATORY SAFETY FEATURE (§4.4): Emergency Escalation Bypass — never blocked by payment, incomplete registration, or appointment!
clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/emergency-escalations',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    // Allow any authenticated facility staff member (receptionist, nurse, clinician, admin) to trigger emergency alert immediately
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'dashboard',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const {
      patient_id,
      patient_name,
      checkin_id,
      triage_assessment_id,
      appointment_id,
      emergency_reason,
      clinical_indicators = [],
      escalated_to_practitioner_id,
      actions_taken,
      referral_or_transfer_record,
    } = req.body || {};

    if (!emergency_reason || (!patient_id && !patient_name)) {
      return res.status(400).json({ error: 'Emergency reason and patient identifier or temporary patient name are required.' });
    }

    const now = new Date().toISOString();
    let resolvedPatient = patient_id
      ? db.centrePatientRegistrations.find((p) => p.id === patient_id && p.facility_id === facilityId)
      : undefined;

    let bypassedRegistration = false;
    if (!resolvedPatient) {
      bypassedRegistration = true;
      // Create provisional emergency patient record without requiring full registration or phone
      resolvedPatient = {
        id: `cpat-emerg-${Date.now()}`,
        facility_id: facilityId,
        patient_number: `PAT-EMG-${String((db.centrePatientRegistrations?.length || 0) + 101)}`,
        full_name: String(patient_name || 'Unidentified Emergency Patient').trim(),
        phone: 'EMERGENCY-DEFERRED',
        registration_source: 'emergency_override',
        patient_status: 'provisional_emergency',
        consent_status: 'emergency_deferred',
        intake_status: 'registered',
        created_by_id: user!.id,
        created_at: now,
        updated_at: now,
      };
      db.centrePatientRegistrations.unshift(resolvedPatient);
    }

    const checkin = checkin_id
      ? (db.patientCheckIns || []).find((c) => c.id === checkin_id && c.facility_id === facilityId)
      : undefined;

    const prac = escalated_to_practitioner_id
      ? db.professionals.find((p) => p.id === escalated_to_practitioner_id && p.facility_id === facilityId)
      : undefined;

    const clinicalTeamIds = Array.from(
      new Set(
        (db.users || [])
          .filter(
            (u) =>
              u.pharmacy_id === facilityId &&
              u.status === 'active' &&
              ['clinical_director', 'intake_officer', 'professional', 'clinical_support_assistant'].includes(u.role)
          )
          .map((u) => u.id)
      )
    );

    const escalation: ClinicalTriageEmergencyEscalation = {
      id: `esc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      patient_id: resolvedPatient.id,
      patient_name: resolvedPatient.full_name,
      checkin_id: checkin?.id,
      triage_assessment_id,
      appointment_id,
      bypassed_registration: bypassedRegistration || resolvedPatient.patient_status === 'provisional_emergency',
      bypassed_payment: !checkin || checkin.payment_status === 'Pending' || checkin.payment_status === 'Awaiting Verification',
      emergency_reason: String(emergency_reason).trim(),
      clinical_indicators: Array.isArray(clinical_indicators) ? clinical_indicators : [],
      escalated_to_practitioner_id: prac?.id,
      escalated_to_practitioner_name: prac?.full_name,
      response_team_notified_ids: clinicalTeamIds,
      actions_taken: String(actions_taken || 'Emergency safety override triggered; routine administrative & payment queues bypassed.'),
      referral_or_transfer_record: referral_or_transfer_record || undefined,
      status: 'active',
      triggered_by_id: user!.id,
      triggered_by_name: user!.name,
      triggered_by_role: auth.context.role_code as Role,
      escalated_at: now,
    };

    db.clinicalTriageEscalations = db.clinicalTriageEscalations || [];
    db.clinicalTriageEscalations.unshift(escalation);

    if (checkin) {
      checkin.emergency_override_active = true;
      checkin.minimal_reception_instruction = 'Immediate clinical assistance required';
      checkin.status_history.push({
        from_status: checkin.operational_status,
        to_status: 'Emergency Escalation',
        changed_by_id: user!.id,
        changed_by_name: user!.name,
        reason: 'Emergency safety override',
        timestamp: now,
      });
      checkin.operational_status = 'Emergency Escalation';
      checkin.queue_type = 'medical_triage';
      checkin.updated_at = now;
    }

    storageManager.saveImmediate();

    clinicalTeamIds.forEach((uid) => {
      dispatchNotification({
        event_key: 'triage_emergency_escalation',
        category: 'urgent',
        module_category: 'Consultations',
        priority: 'urgent',
        recipient_user_id: uid,
        recipient_role: 'clinical_director',
        pharmacy_id: facilityId,
        related_entity_type: 'patient',
        related_entity_id: resolvedPatient.id,
        title: `URGENT EMERGENCY ESCALATION: ${resolvedPatient.full_name}`,
        message: `Immediate clinical response required (${escalation.emergency_reason}). Escalated by ${user!.name}.`,
        target_tab: 'centre:triage',
        action_label: 'Respond Immediately',
      });
    });

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'EMERGENCY_SAFETY_OVERRIDE_TRIGGERED',
      resource: 'clinical_triage',
      resource_id: escalation.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      emergency_reason: escalation.emergency_reason,
      after_state: {
        bypassed_registration: escalation.bypassed_registration,
        bypassed_payment: escalation.bypassed_payment,
        notified_count: clinicalTeamIds.length,
      },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.status(201).json({ success: true, escalation, patient: resolvedPatient });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/triage/emergency-escalations/:escalationId/resolve',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, escalationId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'APPROVE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const esc = (db.clinicalTriageEscalations || []).find((e) => e.id === escalationId && e.facility_id === facilityId);
    if (!esc) return res.status(404).json({ error: 'Emergency escalation record not found.' });

    const { status = 'stabilised', actions_taken, referral_or_transfer_record } = req.body || {};
    esc.status = status;
    if (actions_taken) esc.actions_taken = `${esc.actions_taken} | ${actions_taken}`;
    if (referral_or_transfer_record) esc.referral_or_transfer_record = referral_or_transfer_record;
    esc.resolved_at = new Date().toISOString();
    esc.resolved_by_name = user!.name;
    storageManager.saveImmediate();

    res.json({ success: true, escalation: esc });
  }
);

// ============================================================================
// 4. STRUCTURED MEDICAL SOAP NOTES, TEMPLATES & LONGITUDINAL RECORD (§5, §11, §12)
// ============================================================================

const MEDICAL_CONSULTATION_TEMPLATES = [
  {
    id: 'tpl-general',
    name: 'General Consultation',
    advisory_note: 'Template starting point only — practitioner must review and confirm all clinical content.',
    chief_complaint_prompt: 'Primary reason for today’s visit',
    ros_focus: 'Constitutional, Cardiorespiratory, GI, Neurological screening',
    plan_prompts: 'Evidence-based management, patient education, return precautions',
  },
  { id: 'tpl-migraine', name: 'Migraine', advisory_note: 'Starting point only — rule out red-flag headache causes.', chief_complaint_prompt: 'Unilateral/throbbing headache ± aura, photophobia, nausea', ros_focus: 'Neurological, visual changes, neck stiffness', plan_prompts: 'Acute abortive/preventive plan + red-flag warnings' },
  { id: 'tpl-tension-headache', name: 'Tension Headache', advisory_note: 'Starting point only — confirm clinical findings.', chief_complaint_prompt: 'Bilateral pressing/tightening headache', ros_focus: 'Musculoskeletal neck/scalp tenderness, stress/sleep', plan_prompts: 'Analgesic guidance + ergonomic/stress advice' },
  { id: 'tpl-urti', name: 'Upper Respiratory Tract Infection', advisory_note: 'Starting point only — differentiate viral vs bacterial etiology.', chief_complaint_prompt: 'Rhinorrhoea, sore throat, cough, mild fever', ros_focus: 'ENT, respiratory rate, chest auscultation, SpO2', plan_prompts: 'Supportive care, hydration, antibiotics only if clinically indicated' },
  { id: 'tpl-malaria', name: 'Malaria', advisory_note: 'Starting point only — confirm parasitological RDT/microscopy per Kenyan guidelines.', chief_complaint_prompt: 'Fever, chills, myalgia, headache, malaise', ros_focus: 'Temperature, pallor, hepatosplenomegaly, neurological status', plan_prompts: 'Diagnostic RDT/BS confirmatory test + MOH ACT regimen if positive' },
  { id: 'tpl-hypertension', name: 'Hypertension', advisory_note: 'Starting point only — review BP series & target organ status.', chief_complaint_prompt: 'Routine BP review / elevated BP reading / headaches', ros_focus: 'Serial BP readings, cardiovascular exam, visual/renal symptoms', plan_prompts: 'Antihypertensive adherence, DASH diet, home BP log, labs' },
  { id: 'tpl-diabetes', name: 'Diabetes', advisory_note: 'Starting point only — assess glycaemic trends & foot/eye screen.', chief_complaint_prompt: 'Glycaemic review / polyuria / polydipsia', ros_focus: 'FBS/RBS, HbA1c review, monofilament foot exam, BP', plan_prompts: 'Medication review, nutrition guidance, HbA1c follow-up' },
  { id: 'tpl-dyspepsia', name: 'Dyspepsia', advisory_note: 'Starting point only — screen for alarm features.', chief_complaint_prompt: 'Epigastric burning/discomfort, bloating, post-prandial fullness', ros_focus: 'GI abdomen exam, NSAID use, H. pylori testing history', plan_prompts: 'Acid suppression trial, H. pylori workup if indicated, red flags' },
  { id: 'tpl-uti', name: 'Urinary Tract Infection', advisory_note: 'Starting point only — evaluate upper vs lower tract involvement.', chief_complaint_prompt: 'Dysuria, urgency, frequency, suprapubic discomfort', ros_focus: 'Urinalysis, costovertebral angle tenderness, fever', plan_prompts: 'Urinalysis/MC&S, targeted antimicrobial therapy, hydration' },
  { id: 'tpl-followup', name: 'Follow-up Consultation', advisory_note: 'Starting point only — compare against prior baseline encounter.', chief_complaint_prompt: 'Scheduled clinical review & treatment response check', ros_focus: 'Symptom progression, medication tolerance/adherence, lab review', plan_prompts: 'Continuation/step-up/step-down therapy & next review date' },
  { id: 'tpl-mh-screen', name: 'Mental Health Screening (Primary Care)', advisory_note: 'Starting point only — does not auto-diagnose psychiatric disorders.', chief_complaint_prompt: 'Sleep disturbance, fatigue, mood/anxiety concerns', ros_focus: 'Medical mimics (thyroid/anaemia), safety screen, referral readiness', plan_prompts: 'Psychosocial support / warm referral to accredited Counsellor or Psychologist' },
];

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/soap-notes/templates',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    res.json({
      notice: 'Templates are structured starting points only; clinicians must review and confirm all clinical content.',
      templates: MEDICAL_CONSULTATION_TEMPLATES,
    });
  }
);

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/soap-notes',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    let notes = (db.structuredMedicalSoapNotes || []).filter((n) => n.facility_id === facilityId);
    const patientId = req.query.patient_id as string | undefined;
    if (patientId) notes = notes.filter((n) => n.patient_id === patientId);

    // Restrict practitioner scope unless clinical_director / break-glass / assigned
    if (auth.context.role_code === 'professional') {
      const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
      notes = notes.filter(
        (n) =>
          n.practitioner_id === user!.id ||
          n.practitioner_id === myProf?.id ||
          centreRbacEngine.hasActiveBreakGlassFor(user!.id, facilityId, { patient_id: n.patient_id })
      );
    }

    res.json({ soap_notes: notes });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/soap-notes',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'CREATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalOperationalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Non-clinical staff cannot create clinical SOAP documentation.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const {
      patient_id,
      appointment_id,
      triage_assessment_id,
      consultation_type = 'Outpatient Medical Consultation',
      consultation_channel = 'physical',
      template_used,
      subjective,
      objective,
      channel_specific,
      assessment,
      plan,
      document_status = 'draft',
    } = req.body || {};

    if (!patient_id || !subjective?.chief_complaint) {
      return res.status(400).json({ error: 'patient_id and Subjective Chief Complaint are required.' });
    }

    const patient = db.centrePatientRegistrations.find((p) => p.id === patient_id && p.facility_id === facilityId);
    if (!patient) return res.status(404).json({ error: 'Patient not found in this facility.' });

    // Prevent duplicate encounter creation for same appointment_id on repeated click/refresh (§5, §16)
    if (appointment_id) {
      const existingForAppt = (db.structuredMedicalSoapNotes || []).find(
        (n) => n.facility_id === facilityId && n.appointment_id === appointment_id && n.patient_id === patient_id
      );
      if (existingForAppt) {
        return res.status(409).json({
          error: 'An encounter SOAP note already exists for this appointment. Update the existing draft or append an addendum.',
          existing_note: existingForAppt,
        });
      }
    }

    const appt = appointment_id
      ? db.consultationAppointments.find((a) => a.id === appointment_id && a.facility_id === facilityId)
      : undefined;

    const now = new Date().toISOString();
    const isSigned = document_status === 'signed';
    const note: StructuredMedicalSoapNote = {
      id: `soap-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      facility_id: facilityId,
      patient_id: patient.id,
      patient_name: patient.full_name,
      practitioner_id: user!.id,
      practitioner_name: user!.name,
      practitioner_designation: auth.context.practitioner_subtype || auth.context.role_display_name || 'Clinician',
      appointment_id: appt?.id,
      appointment_reference: appt?.appointment_number,
      encounter_reference: `MED-${new Date().getFullYear()}-${String((db.structuredMedicalSoapNotes?.length || 0) + 1001)}`,
      triage_assessment_id,
      consultation_date_time: now,
      consultation_type,
      consultation_channel: consultation_channel as ConsultationMode,
      template_used: template_used || undefined,
      subjective: {
        ...subjective,
        source_classification: subjective.source_classification || ('Patient Reported' as ClinicalInformationSource),
      },
      objective: objective || {},
      channel_specific: channel_specific || {},
      assessment: assessment || { primary_diagnosis: '' },
      plan: plan || { treatment_plan: '' },
      document_status: isSigned ? 'signed' : document_status === 'pending_signoff' ? 'pending_signoff' : 'draft',
      signed_at: isSigned ? now : undefined,
      signed_by_id: isSigned ? user!.id : undefined,
      signed_by_name: isSigned ? user!.name : undefined,
      addenda: [],
      created_by_id: user!.id,
      created_at: now,
      updated_at: now,
    };

    db.structuredMedicalSoapNotes = db.structuredMedicalSoapNotes || [];
    db.structuredMedicalSoapNotes.unshift(note);

    patient.intake_status = 'in_care';
    patient.updated_at = now;
    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: isSigned ? 'MEDICAL_SOAP_SIGNED' : 'MEDICAL_SOAP_DRAFT_CREATED',
      resource: 'clinical_consultations',
      resource_id: note.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      after_state: { channel: note.consultation_channel, status: note.document_status },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.status(201).json({ success: true, soap_note: note });
  }
);

clinicalIntakeTriageRouter.put(
  '/api/centre/:facilityId/soap-notes/:noteId',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.structuredMedicalSoapNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'SOAP clinical note not found.' });

    // Rule §12: Signed notes are strictly immutable; only Draft/Pending Sign-off notes can be edited
    if (note.document_status === 'signed' || note.document_status === 'amended_addendum') {
      return res.status(409).json({
        error: 'Signed clinical SOAP notes are permanently immutable. Append an addendum instead.',
        code: 'SIGNED_NOTE_IMMUTABLE',
      });
    }

    const b = req.body || {};
    if (b.subjective) note.subjective = { ...note.subjective, ...b.subjective };
    if (b.objective) note.objective = { ...note.objective, ...b.objective };
    if (b.channel_specific) note.channel_specific = { ...note.channel_specific, ...b.channel_specific };
    if (b.assessment) note.assessment = { ...note.assessment, ...b.assessment };
    if (b.plan) note.plan = { ...note.plan, ...b.plan };
    if (b.document_status === 'pending_signoff' || b.document_status === 'draft') {
      note.document_status = b.document_status;
    }
    note.updated_by_id = user!.id;
    note.updated_at = new Date().toISOString();
    storageManager.saveImmediate();

    res.json({ success: true, soap_note: note });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/soap-notes/:noteId/sign',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.structuredMedicalSoapNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'SOAP clinical note not found.' });
    if (note.document_status === 'signed' || note.document_status === 'amended_addendum') {
      return res.status(409).json({ error: 'Clinical note is already signed.' });
    }
    if (!note.assessment?.primary_diagnosis) {
      return res.status(400).json({ error: 'Primary clinical assessment/diagnosis must be confirmed before signing off.' });
    }

    const now = new Date().toISOString();
    note.document_status = 'signed';
    note.signed_at = now;
    note.signed_by_id = user!.id;
    note.signed_by_name = user!.name;
    note.updated_at = now;
    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'MEDICAL_SOAP_SIGNED',
      resource: 'clinical_consultations',
      resource_id: note.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.json({ success: true, soap_note: note });
  }
);

clinicalIntakeTriageRouter.post(
  '/api/centre/:facilityId/soap-notes/:noteId/addenda',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'UPDATE',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const { reason_for_correction, addendum_text, diagnosis_update, treatment_plan_update } = req.body || {};
    if (!reason_for_correction || !addendum_text) {
      return res.status(400).json({ error: 'reason_for_correction and addendum_text are required.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.structuredMedicalSoapNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'SOAP clinical note not found.' });

    const now = new Date().toISOString();
    note.addenda = note.addenda || [];
    note.addenda.push({
      id: `soap-add-${Date.now()}`,
      record_id: note.id,
      facility_id: facilityId,
      appointment_id: note.appointment_id,
      author_id: user!.id,
      author_name: user!.name,
      author_role: auth.context.practitioner_subtype || user!.role,
      reason_for_correction: String(reason_for_correction).trim(),
      addendum_text: String(addendum_text).trim(),
      diagnosis_update: diagnosis_update || undefined,
      treatment_plan_update: treatment_plan_update || undefined,
      created_at: now,
    });
    note.document_status = 'amended_addendum';
    note.updated_at = now;
    storageManager.saveImmediate();

    const meta = getClientMeta(req);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'MEDICAL_SOAP_ADDENDUM_APPENDED',
      resource: 'clinical_consultations',
      resource_id: note.id,
      outcome: 'allowed',
      access_scope: auth.context.role_code === 'superadmin' ? 'platform' : 'entire_facility',
      after_state: { reason_for_correction },
      ip_address: meta.ipAddress,
      device_info: meta.deviceInfo,
    });

    res.status(201).json({ success: true, soap_note: note });
  }
);

// LONGITUDINAL PATIENT RECORD (§11 & §13): Connects registration, triage, medical encounters, Rx, labs, referrals & ONLY non-private approved counselling summaries
clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/longitudinal-record/:patientId',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, patientId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_records',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (isNonClinicalOperationalRole(auth.context.role_code)) {
      return res.status(403).json({ error: 'Receptionists and non-clinical administrators cannot view full longitudinal clinical records.' });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const patient = db.centrePatientRegistrations.find((p) => p.id === patientId && p.facility_id === facilityId);
    if (!patient) return res.status(404).json({ error: 'Patient not found in this facility.' });

    const triages = (db.clinicalTriageAssessments || []).filter((t) => t.facility_id === facilityId && t.patient_id === patientId);
    const reassessments = (db.clinicalTriageReassessments || []).filter((r) => r.facility_id === facilityId && r.patient_id === patientId);
    const soapNotes = (db.structuredMedicalSoapNotes || []).filter((n) => n.facility_id === facilityId && n.patient_id === patientId);
    const legacyClinical = (db.centreClinicalRecords || []).filter((c) => c.facility_id === facilityId && c.patient_id === patientId);
    const prescriptions = (db.centrePrescriptions || []).filter((r) => r.facility_id === facilityId && r.patient_id === patientId);
    const labs = (db.centreLabRequests || []).filter((l) => l.facility_id === facilityId && l.patient_id === patientId);
    const referrals = (db.clinicalSpecialistReferrals || []).filter(
      (r) => r.facility_id === facilityId && r.patient_id === patientId
    );
    const checkins = (db.patientCheckIns || []).filter((c) => c.facility_id === facilityId && c.patient_id === patientId);

    // §11 & §13: Do NOT merge private counselling process notes into the general medical longitudinal summary!
    // Expose only approved metadata / client-facing plan to medical clinicians, never private_process_notes or restricted trauma disclosures.
    const counsellingApprovedSummaries = (db.counsellingClinicalNotes || [])
      .filter((c) => c.facility_id === facilityId && c.client_id === patientId)
      .map((c) => ({
        id: c.id,
        encounter_reference: c.encounter_reference,
        session_date_time: c.session_date_time,
        session_type: c.session_type,
        counsellor_name: c.counsellor_name,
        consultation_channel: c.consultation_channel,
        approved_client_facing_plan: c.approved_client_facing_plan || 'Confidential counselling summary (restricted).',
        risk_classification: c.risk_safeguarding?.risk_classification,
      }));

    res.json({
      patient,
      checkins,
      triage_assessments: triages,
      triage_reassessments: reassessments,
      medical_soap_notes: soapNotes,
      legacy_clinical_records: legacyClinical,
      prescriptions,
      investigations: labs,
      referrals,
      approved_counselling_summaries: counsellingApprovedSummaries,
    });
  }
);

// ============================================================================
// 5. AGGREGATED MANAGEMENT REPORTING DASHBOARDS (§19) — ZERO NARRATIVE EXPOSURE
// ============================================================================

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/management-dashboard',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'reports',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const patients = (db.centrePatientRegistrations || []).filter((p) => p.facility_id === facilityId && p.patient_status !== 'merged');
    const appts = (db.consultationAppointments || []).filter((a) => a.facility_id === facilityId);
    const checkins = (db.patientCheckIns || []).filter((c) => c.facility_id === facilityId);
    const triages = (db.clinicalTriageAssessments || []).filter((t) => t.facility_id === facilityId);
    const escalations = (db.clinicalTriageEscalations || []).filter((e) => e.facility_id === facilityId);
    const reassessments = (db.clinicalTriageReassessments || []).filter((r) => r.facility_id === facilityId);
    const counsellingNotes = (db.counsellingClinicalNotes || []).filter((c) => c.facility_id === facilityId);
    const rosters = (db.counsellorDutyRosters || []).filter((r) => r.facility_id === facilityId);

    const paidTotalKes = checkins.reduce((acc, c) => acc + Number(c.amount_paid_kes || 0), 0);

    res.json({
      facility_administrator: {
        total_registrations: patients.length,
        new_patients_count: patients.filter((p) => !checkins.some((c) => c.patient_id === p.id && c.is_returning_patient)).length,
        returning_patients_count: checkins.filter((c) => c.is_returning_patient).length,
        physical_consultations: appts.filter((a) => a.consultation_mode === 'physical').length + checkins.filter((c) => c.is_walk_in).length,
        remote_consultations: appts.filter((a) => a.consultation_mode !== 'physical').length,
        triage_volumes: triages.length,
        emergency_escalations: escalations.length,
        completed_consultations: appts.filter((a) => a.status === 'completed').length + checkins.filter((c) => c.operational_status === 'Completed').length,
        counselling_sessions: counsellingNotes.length + checkins.filter((c) => c.service_track === 'counselling').length,
        no_shows: checkins.filter((c) => c.operational_status === 'No-show').length + appts.filter((a) => a.status === 'no_show').length,
        revenue_collected_kes: paidTotalKes,
      },
      clinical_triage_summary: {
        awaiting_triage: checkins.filter((c) => c.service_track === 'medical' && c.operational_status === 'Awaiting Triage').length,
        urgency_distribution: {
          Emergency: triages.filter((t) => t.urgency_category === 'Emergency').length,
          'Very Urgent': triages.filter((t) => t.urgency_category === 'Very Urgent').length,
          Urgent: triages.filter((t) => t.urgency_category === 'Urgent').length,
          Routine: triages.filter((t) => t.urgency_category === 'Routine').length,
          'Reassessment Required': triages.filter((t) => t.urgency_category === 'Reassessment Required').length,
        },
        reassessments_count: reassessments.length,
        handover_completed: triages.filter((t) => Boolean(t.handover)).length,
      },
      counselling_management_aggregated: {
        total_sessions: counsellingNotes.length,
        active_rostered_counsellors: rosters.filter((r) => ['On Duty', 'Available', 'In Session'].includes(r.duty_status)).length,
        workload_by_counsellor: rosters.map((r) => ({
          counsellor_id: r.counsellor_id,
          counsellor_name: r.counsellor_name,
          duty_status: r.duty_status,
          current_daily_sessions: r.current_daily_sessions,
          max_daily_sessions: r.max_daily_sessions,
        })),
        high_or_imminent_escalations_count: counsellingNotes.filter((n) =>
          ['High', 'Imminent'].includes(n.risk_safeguarding?.risk_classification || '')
        ).length,
      },
    });
  }
);

// ============================================================================
// 6. PDF / PRINT EXPORTS FOR TRIAGE, SOAP & PATIENT REGISTRATION (§20)
// ============================================================================

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/exports/patient-registration/:patientId/pdf',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, patientId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_registration',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const patient = db.centrePatientRegistrations.find((p) => p.id === patientId && p.facility_id === facilityId);
    if (!patient) return res.status(404).json({ error: 'Patient not found.' });

    const buf = buildBrandedClinicalSummaryPdf({
      title: 'Patient Registration Summary',
      facilityName: auth.facility.name,
      facilityContact: auth.facility.phone,
      encounterRef: patient.patient_number,
      patientName: patient.full_name,
      patientIdLabel: patient.patient_number,
      authorLine: patient.registering_user_name || user!.name,
      timestampIso: patient.created_at,
      signOffLine: `Consent Status: ${patient.consent_status || 'recorded'} · Identity Verified: ${patient.identity_verified ? 'Yes' : 'Pending'}`,
      sections: [
        {
          heading: 'Demographics & Contact',
          lines: [
            `Preferred Name: ${patient.preferred_name || patient.full_name}  |  Sex: ${patient.gender || 'N/A'}  |  DOB: ${patient.date_of_birth || 'N/A'}`,
            `Phone: ${patient.phone}${patient.alternative_phone ? `  |  Alt: ${patient.alternative_phone}` : ''}  |  Email: ${patient.email || 'N/A'}`,
            `Location: ${patient.residential_location || ''} ${patient.sub_county_or_town || ''} ${patient.county || ''}`.trim() || 'Location: On file',
          ],
        },
        {
          heading: 'Emergency Contact & Guardian',
          lines: [
            `Emergency Contact: ${patient.emergency_contact_name || 'N/A'} (${patient.emergency_contact_relationship || 'Contact'}) - ${patient.emergency_contact_phone || 'N/A'}`,
            patient.is_minor_or_vulnerable && patient.guardian_details
              ? `Guardian: ${patient.guardian_details.guardian_name} (${patient.guardian_details.relationship_to_patient}) - ${patient.guardian_details.guardian_phone}`
              : 'Adult / independent registration.',
          ],
        },
        {
          heading: 'Patient-Reported Alerts (Unverified Until Clinically Confirmed)',
          lines: [
            `Allergies: ${patient.patient_reported_medical_info?.known_allergies || 'None reported'}`,
            `Existing Conditions: ${patient.patient_reported_medical_info?.existing_conditions || 'None reported'}`,
            `Current Medication: ${patient.patient_reported_medical_info?.current_medication || 'None reported'}`,
          ],
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${patient.patient_number}-registration.pdf"`);
    res.send(buf);
  }
);

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/exports/triage/:triageId/pdf',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, triageId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_triage',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const triage = (db.clinicalTriageAssessments || []).find((t) => t.id === triageId && t.facility_id === facilityId);
    if (!triage) return res.status(404).json({ error: 'Triage assessment not found.' });

    const vitalLines =
      triage.vital_observations.length > 0
        ? triage.vital_observations.map(
            (v) => `- ${v.label}: ${v.value} ${v.unit} (${v.source === 'measured_directly' ? 'Directly Measured' : 'Patient Reported'})`
          )
        : ['No vital signs recorded (Unassessed findings not defaulted to normal).'];

    const buf = buildBrandedClinicalSummaryPdf({
      title: 'Clinical Triage Summary',
      facilityName: auth.facility.name,
      facilityContact: auth.facility.phone,
      encounterRef: triage.encounter_reference,
      patientName: triage.patient_name,
      patientIdLabel: triage.patient_number,
      authorLine: `${triage.triage_officer_name} (${triage.professional_designation})`,
      timestampIso: triage.triage_at,
      signOffLine: triage.signed_by_name
        ? `Signed by ${triage.signed_by_name} on ${new Date(triage.signed_at!).toLocaleString('en-KE')}`
        : `Status: ${triage.document_status.toUpperCase()}`,
      sections: [
        {
          heading: `Urgency Classification: ${triage.urgency_category}`,
          lines: [
            `Main Reason: ${triage.presenting_complaint.main_reason}`,
            `Symptom Description: ${triage.presenting_complaint.symptom_description || 'N/A'}`,
            `Source of Information: ${triage.presenting_complaint.source_of_information}`,
          ],
        },
        {
          heading: 'Recorded Vital Signs & Observations',
          lines: vitalLines.concat(triage.calculated_bmi ? [`Calculated BMI: ${triage.calculated_bmi} kg/m2`] : []),
        },
        {
          heading: 'Initial Clinical Assessment & Handover',
          lines: [
            `Consciousness: ${triage.initial_clinical_assessment?.level_of_consciousness || 'Not assessed'} | Distress: ${triage.initial_clinical_assessment?.visible_distress || 'Not assessed'}`,
            `Actions Taken: ${triage.initial_clinical_assessment?.actions_taken || 'None recorded'}`,
            triage.handover
              ? `Handed Over To: ${triage.handover.routed_to_practitioner_name || triage.handover.routed_to_service} - ${triage.handover.handover_notes}`
              : 'Handover pending.',
          ],
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${triage.encounter_reference}-triage.pdf"`);
    res.send(buf);
  }
);

clinicalIntakeTriageRouter.get(
  '/api/centre/:facilityId/exports/soap/:noteId/pdf',
  async (req: AuthedReq, res: Response) => {
    const user = await resolveReqUserAsync(req);
    const { facilityId, noteId } = req.params;
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'READ',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const note = (db.structuredMedicalSoapNotes || []).find((n) => n.id === noteId && n.facility_id === facilityId);
    if (!note) return res.status(404).json({ error: 'SOAP clinical note not found.' });

    const buf = buildBrandedClinicalSummaryPdf({
      title: `Medical Consultation Note (${note.consultation_channel.toUpperCase()})`,
      facilityName: auth.facility.name,
      facilityContact: auth.facility.phone,
      encounterRef: note.encounter_reference,
      patientName: note.patient_name,
      patientIdLabel: note.patient_id,
      authorLine: `${note.practitioner_name} (${note.practitioner_designation})`,
      timestampIso: note.consultation_date_time,
      signOffLine: note.signed_by_name
        ? `Electronically Signed by ${note.signed_by_name} at ${new Date(note.signed_at!).toLocaleString('en-KE')}`
        : `Draft / Pending Sign-Off`,
      sections: [
        {
          heading: 'Subjective',
          lines: [
            `Chief Complaint: ${note.subjective.chief_complaint}`,
            `History of Presenting Complaint: ${note.subjective.history_of_presenting_complaint || 'N/A'}`,
            `Allergies: ${note.subjective.allergies_and_adverse_reactions || 'Not assessed'}`,
          ],
        },
        {
          heading: 'Objective & Channel Observations',
          lines: [
            `Physical Exam / Observations: ${note.objective.physical_examination || note.objective.relevant_clinical_observations || 'Recorded per channel'}`,
            `Investigations: ${note.objective.investigation_results || 'None attached'}`,
          ],
        },
        {
          heading: 'Assessment & Plan',
          lines: [
            `Primary Diagnosis: ${note.assessment.primary_diagnosis || 'Pending'}${note.assessment.icd10_code ? ` (ICD-10: ${note.assessment.icd10_code})` : ''}`,
            `Treatment Plan: ${note.plan.treatment_plan || 'N/A'}`,
            `Follow-Up: ${note.plan.follow_up_date || 'As clinically advised'} - ${note.plan.follow_up_instructions || ''}`,
          ],
        },
      ],
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${note.encounter_reference}-soap-note.pdf"`);
    res.send(buf);
  }
);
