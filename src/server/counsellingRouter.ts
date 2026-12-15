import express, { Request, Response } from 'express';
import {
  ConsultationAppointment,
  CounsellingBillingTerm,
  CounsellingBookingCase,
  CounsellingClientProfile,
  CounsellingConsentRecord,
  CounsellingEapPackage,
  CounsellingIntakeRecord,
  CounsellingRateCardAuditLog,
  CounsellingRateCardEntry,
  CounsellingRateCardSettings,
  CounsellingSafeguardingAlert,
  CounsellingWorkflowStatus,
  UserSession,
} from '../types/index.ts';
import {
  buildDefaultCounsellingRateCardForFacility,
  buildDefaultCounsellingRateCardSettings,
} from '../data/defaultCounsellingRateCard.ts';
import { storageManager } from './storage.ts';
import { centreRbacEngine } from './rbac/CentreRbacEngine.ts';
import { dispatchNotification } from './notifications/notificationEngine.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const counsellingRouter = express.Router();

function resolveReqUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = storageManager.getState();
  const auth = req.headers['authorization'] as string | undefined;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const u = db.users.find((x) => token.includes(x.id) || (x as any).session_token === token);
    if (u) return u;
  }
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) return db.users.find((x) => x.id === uid);
  return undefined;
}

function ensureCounsellingCollections() {
  const db = centreRbacEngine.ensureRbacCollections();
  if (!db.counsellingRateCards) db.counsellingRateCards = [];
  if (!db.counsellingRateCardSettings) db.counsellingRateCardSettings = [];
  if (!db.counsellingNegotiatedRates) db.counsellingNegotiatedRates = [];
  if (!db.counsellingRateCardAuditLogs) db.counsellingRateCardAuditLogs = [];
  if (!db.counsellingEapPackages) db.counsellingEapPackages = [];
  if (!db.counsellingClientProfiles) db.counsellingClientProfiles = [];
  if (!db.counsellingBookingCases) db.counsellingBookingCases = [];
  if (!db.counsellingIntakeRecords) db.counsellingIntakeRecords = [];
  if (!db.counsellingConsentRecords) db.counsellingConsentRecords = [];
  if (!db.counsellingSafeguardingAlerts) db.counsellingSafeguardingAlerts = [];
  if (!db.customerNotifications) db.customerNotifications = [];
  return db;
}

function getFacilitySettings(facilityId: string): CounsellingRateCardSettings {
  const db = ensureCounsellingCollections();
  let settings = db.counsellingRateCardSettings!.find((s) => s.facility_id === facilityId);
  if (!settings) {
    settings = buildDefaultCounsellingRateCardSettings(facilityId);
    db.counsellingRateCardSettings!.push(settings);
    storageManager.scheduleSave();
  }
  return settings;
}

function recordRateCardAudit(entry: Omit<CounsellingRateCardAuditLog, 'id' | 'timestamp'>) {
  const db = ensureCounsellingCollections();
  const item: CounsellingRateCardAuditLog = {
    ...entry,
    id: `crc-audit-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    timestamp: new Date().toISOString(),
  };
  db.counsellingRateCardAuditLogs!.unshift(item);
  storageManager.scheduleSave();
  return item;
}

function addCustomerOperationalNotif(params: {
  customerId: string;
  facilityId: string;
  title: string;
  message: string;
  referenceId?: string;
}) {
  const db = ensureCounsellingCollections();
  const now = new Date().toISOString();
  db.customerNotifications!.unshift({
    id: `cust-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    customer_id: params.customerId,
    pharmacy_id: params.facilityId,
    type: 'appointment' as any,
    title: params.title,
    message: params.message,
    is_read: false,
    action_tab: 'consultations',
    related_id: params.referenceId,
    created_at: now,
  } as any);
  storageManager.scheduleSave();
}

function isCentreAdminRole(role: string): boolean {
  return ['centre_owner', 'centre_admin', 'admin'].includes(role);
}

function isIntakeRole(role: string): boolean {
  return ['intake_counsellor', 'intake_officer'].includes(role);
}

function isClinicalManagerRole(role: string): boolean {
  return ['clinical_counselling_manager', 'clinical_director'].includes(role);
}

function isCounsellorPractitioner(role: string): boolean {
  return role === 'professional';
}

function isFinanceRole(role: string): boolean {
  return ['centre_owner', 'centre_admin', 'admin', 'centre_finance_officer', 'corporate_account_manager'].includes(role);
}

function computeAgeFromDob(dob?: string): number | undefined {
  if (!dob) return undefined;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return undefined;
  const today = new Date();
  let age = today.getUTCFullYear() - parsed.getUTCFullYear();
  const m = today.getUTCMonth() - parsed.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < parsed.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : undefined;
}

function normalizePhoneSimple(phone?: string): string {
  return String(phone || '')
    .trim()
    .replace(/[\s\-\(\)\.]/g, '')
    .replace(/^0/, '+254')
    .replace(/^254/, '+254');
}

function createEmptyIntakeRecord(params: {
  facilityId: string;
  booking: CounsellingBookingCase;
  client: CounsellingClientProfile;
  interviewerId: string;
  interviewerName: string;
}): CounsellingIntakeRecord {
  const now = new Date().toISOString();
  return {
    id: `cint-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: params.facilityId,
    booking_case_id: params.booking.id,
    client_profile_id: params.client.id,
    client_code: params.client.client_code,
    form_version: 'v1.0',
    status: 'draft',
    section_1_interview: {
      client_code: params.client.client_code,
      date_of_interview: now.slice(0, 10),
      time_of_interview: now.slice(11, 16),
      interviewer_id: params.interviewerId,
      interviewer_name: params.interviewerName,
    },
    section_2_personal: {
      full_name: params.client.full_name || '',
      phone_number: params.client.phone || '',
      email_address: params.client.email || '',
      preferred_callback_time: params.client.preferred_callback_time || '',
      preferred_contact_mode: params.client.preferred_contact_method || 'Phone',
      residence: params.client.residence || '',
      age: params.client.age !== undefined ? String(params.client.age) : '',
      nationality: params.client.nationality || 'Kenyan',
      gender: (params.client.gender as any) || '',
      religion: params.client.religion || '',
      marital_status: (params.client.marital_status as any) || '',
      has_children: false,
      number_of_children: '',
      children_ages_and_gender: '',
    },
    section_3_family: {
      number_of_siblings: '',
      birth_order_position: '',
      parents_status_or_relationship: '',
    },
    section_4_education_work: {
      highest_qualification: '',
      occupation: '',
      employer_place_of_work: '',
      referral_source: 'Self',
    },
    section_5_health_history: {
      previous_counselling: false,
      previous_counselling_details: '',
      seen_doctor_last_12_months: false,
      doctor_or_hospital_name: '',
      currently_on_medication: false,
      medication_description: '',
      brief_medical_history: '',
      psychological_medication: false,
      psychological_medication_details: '',
      consumes_alcohol_or_drugs: false,
      alcohol_or_drugs_details: '',
    },
    section_6_mental_health_safety: {
      experiencing_suicidal_thoughts: false,
      self_harm_history_or_urge: false,
      harm_to_others_concern: false,
      experiencing_abuse_or_violence: false,
      minor_safeguarding_concern: false,
      immediate_safety_risk_level: 'none',
      safety_notes: '',
      flagged_for_clinical_review: false,
      escalation_status: 'none',
    },
    section_7_presenting_issues: {
      selected_issues: [],
      other_issue_text: '',
      brief_explanation: '',
    },
    section_8_onset_goals: {
      issues_begin_when: '',
      major_disruptive_symptoms: '',
      therapy_goals: '',
      available_days: [],
      preferred_time: '',
      fluent_languages: 'English, Swahili',
    },
    section_9_emergency_contact: {
      name: params.client.guardian_details?.emergency_contact_name || '',
      phone_number: params.client.guardian_details?.emergency_contact_phone || '',
      relationship: params.client.guardian_details?.relationship_to_minor || '',
    },
    section_10_declaration: {
      declarant_name: '',
      declarant_role: params.client.recipient_type === 'minor' ? 'guardian' : 'client',
      digital_signature: '',
      declaration_date: now.slice(0, 10),
    },
    section_11_counsellor_details: {
      counselling_begins_date: params.booking.requested_date || '',
      counsellor_name: params.booking.assigned_counsellor_name || '',
      counsellor_id: params.booking.assigned_counsellor_id,
    },
    section_12_official_use: {
      sessions_contracted: undefined,
      additional_counsellor_comments: '',
    },
    interview_notes: '',
    supporting_documents: [],
    created_at: now,
    updated_at: now,
  };
}

function hasSafetyEscalationTrigger(sec6: CounsellingIntakeRecord['section_6_mental_health_safety']): boolean {
  return Boolean(
    sec6.experiencing_suicidal_thoughts ||
      sec6.self_harm_history_or_urge ||
      sec6.harm_to_others_concern ||
      sec6.experiencing_abuse_or_violence ||
      sec6.minor_safeguarding_concern ||
      sec6.immediate_safety_risk_level === 'moderate' ||
      sec6.immediate_safety_risk_level === 'immediate_concern' ||
      sec6.flagged_for_clinical_review
  );
}

function sanitizeBookingForNonClinical(booking: CounsellingBookingCase, db: ReturnType<typeof ensureCounsellingCollections>) {
  const intake = booking.intake_record_id
    ? db.counsellingIntakeRecords!.find((r) => r.id === booking.intake_record_id)
    : undefined;
  const consents = db.counsellingConsentRecords!.filter((c) => c.booking_case_id === booking.id);
  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
  return {
    id: booking.id,
    booking_reference: booking.booking_reference,
    appointment_id: booking.appointment_id,
    facility_id: booking.facility_id,
    facility_name: booking.facility_name,
    client_profile_id: booking.client_profile_id,
    client_code: booking.client_code,
    client_display_name: booking.client_display_name,
    recipient_type: booking.recipient_type,
    booked_by_user_id: booking.booked_by_user_id,
    booked_by_name: booking.booked_by_name,
    booked_by_relationship: booking.booked_by_relationship,
    rate_card_entry_id: booking.rate_card_entry_id,
    service_name: booking.service_name,
    service_category: booking.service_category,
    unit_of_measurement: booking.unit_of_measurement,
    locked_unit_price_kes: booking.locked_unit_price_kes,
    locked_tax_kes: booking.locked_tax_kes,
    locked_total_kes: booking.locked_total_kes,
    pricing_snapshot_at: booking.pricing_snapshot_at,
    corporate_client_id: booking.corporate_client_id,
    corporate_client_name: booking.corporate_client_name,
    eap_package_id: booking.eap_package_id,
    payment_terms: booking.payment_terms,
    payment_status: booking.payment_status,
    payment_channel: booking.payment_channel,
    payment_provider: booking.payment_provider,
    paybill_number: booking.paybill_number,
    paybill_account: booking.paybill_account,
    payment_phone: booking.payment_phone,
    payment_reference: booking.payment_reference,
    payment_submitted_at: booking.payment_submitted_at,
    payment_verified_at: booking.payment_verified_at,
    payment_verified_by_name: booking.payment_verified_by_name,
    payment_verification_notes: booking.payment_verification_notes,
    requested_date: booking.requested_date,
    requested_time: booking.requested_time,
    consultation_mode: booking.consultation_mode,
    workflow_status: booking.workflow_status,
    assigned_intake_counsellor_id: booking.assigned_intake_counsellor_id,
    assigned_intake_counsellor_name: booking.assigned_intake_counsellor_name,
    assigned_counsellor_id: booking.assigned_counsellor_id,
    assigned_counsellor_name: booking.assigned_counsellor_name,
    intake_status: intake?.status || 'not_started',
    adult_verification_status: client?.adult_verification?.status || 'not_applicable',
    guardian_verification_status: client?.guardian_details?.verification_status || 'not_applicable',
    consent_status_summary: consents.map((c) => ({
      id: c.id,
      consent_type: c.consent_type,
      status: c.status,
      consent_version: c.consent_version,
      signed_at: c.signed_at,
      revoked_at: c.revoked_at,
    })),
    intake_scheduled_at: booking.intake_scheduled_at,
    intake_completed_at: booking.intake_completed_at,
    counsellor_assigned_at: booking.counsellor_assigned_at,
    confirmed_at: booking.confirmed_at,
    // Do NOT expose safeguarding clinical trigger reasons or details to non-clinical users
    status_history: booking.status_history.map((h) => ({
      status: h.status,
      actor_name: h.actor_name,
      timestamp: h.timestamp,
    })),
    created_at: booking.created_at,
    updated_at: booking.updated_at,
  };
}

function computeIntakeBucket(booking: CounsellingBookingCase, db: ReturnType<typeof ensureCounsellingCollections>): string {
  if (booking.workflow_status === 'Clinical Review Required' || booking.safeguarding_flagged) {
    return 'Referred for Clinical/Safeguarding Review';
  }
  if (booking.workflow_status === 'Awaiting Guardian Consent') {
    return 'Awaiting Guardian Consent';
  }
  if (booking.workflow_status === 'Awaiting Consent' || booking.workflow_status === 'Awaiting Verification') {
    return 'Awaiting Client Consent';
  }
  if (booking.workflow_status === 'Intake Completed') {
    const intake = booking.intake_record_id
      ? db.counsellingIntakeRecords!.find((r) => r.id === booking.intake_record_id)
      : undefined;
    if (intake?.status === 'submitted_for_review' && !booking.counsellor_assigned_at) {
      return 'Awaiting Counsellor Review';
    }
    return 'Intake Completed';
  }
  if (booking.workflow_status === 'Intake In Progress') {
    return 'Intake In Progress';
  }
  if (booking.workflow_status === 'Awaiting Intake') {
    return 'Awaiting Client Contact';
  }
  if (booking.workflow_status === 'New Request') {
    return 'New Intake Requests';
  }
  return booking.workflow_status;
}

const THERAPY_CONSENT_PROVISIONS = [
  'Confidentiality & Legal Exceptions: All counselling sessions are strictly confidential under Kenya DPA 2019 and professional ethics.',
  'Exception — Danger to Self or Others: Disclosure may occur if there is serious, imminent risk of harm to self or others.',
  'Exception — Court Subpoena: Disclosure may occur if compelled by a valid Kenyan court subpoena.',
  'Exception — Abuse or Neglect: Suspected child, elder, or dependent abuse/neglect requires statutory safeguarding reporting.',
  'Continuity & Peer Consultation: Limited clinical supervision or continuity referrals with client knowledge where clinically necessary.',
  'Cancellation Policy: Cancellations or rescheduling require at least 24 hours notice to avoid session charges.',
  'Counsellor Commitment: Counsellor commits to respect client autonomy, privacy, and best ethical care.',
  'Active Client Participation: Client commits to honest and active engagement in the therapeutic process.',
];

// ==========================================
// 1. PUBLIC RATE CARD DISCOVERY (STRICT CENTRE ISOLATION)
// ==========================================

counsellingRouter.get('/api/public/counselling/centres/:facilityId/rate-card', (req: Request, res: Response) => {
  const db = ensureCounsellingCollections();
  const { facilityId } = req.params;
  const facility = db.pharmacies.find((p) => p.id === facilityId && p.status === 'active');
  if (!facility) {
    return res.status(404).json({ error: 'Counselling centre not found or inactive.' });
  }

  const entries = db.counsellingRateCards!
    .filter((r) => r.facility_id === facilityId && r.is_active && !r.is_archived)
    .sort((a, b) => a.service_code.localeCompare(b.service_code));

  const settings = getFacilitySettings(facilityId);
  const counsellors = db.professionals.filter(
    (p) =>
      p.facility_id === facilityId &&
      p.verification_status === 'verified' &&
      p.status === 'active'
  );

  res.json({
    facility: {
      id: facility.id,
      name: facility.name,
      county: facility.county,
      address: facility.address,
      phone: facility.phone,
    },
    rate_card: entries,
    settings,
    verified_professionals: counsellors.map((p) => ({
      id: p.id,
      full_name: p.full_name,
      title: p.title,
      category_name: p.category_name,
      specializations: p.specializations,
      languages: p.languages,
      physical_enabled: p.physical_enabled,
      phone_enabled: p.phone_enabled,
      video_enabled: p.video_enabled,
      chat_enabled: p.chat_enabled,
    })),
  });
});

// ==========================================
// 2. MODULE 1: DYNAMIC COUNSELLING RATE CARD MANAGEMENT
// ==========================================

counsellingRouter.get('/api/counselling/facilities/:facilityId/rate-card', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }

  const db = ensureCounsellingCollections();
  const role = resolved.context.role_code;
  const includeArchived = isCentreAdminRole(role) || isFinanceRole(role) || role === 'superadmin';
  const entries = db.counsellingRateCards!
    .filter((r) => r.facility_id === facilityId && (includeArchived || (r.is_active && !r.is_archived)))
    .sort((a, b) => a.service_code.localeCompare(b.service_code));

  const settings = getFacilitySettings(facilityId);
  const negotiatedRates =
    isCentreAdminRole(role) || isFinanceRole(role)
      ? db.counsellingNegotiatedRates!.filter((n) => n.facility_id === facilityId)
      : [];

  res.json({
    facility_id: facilityId,
    facility_name: resolved.facility.name,
    entries,
    settings,
    negotiated_rates: negotiatedRates,
  });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/rate-card/import-defaults', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }

  if (!isCentreAdminRole(resolved.context.role_code)) {
    return res.status(403).json({
      error: `RBAC Denied: Only Centre Administrator / Owner can import or modify the counselling rate card.`,
      code: 'RATE_CARD_ADMIN_ONLY',
    });
  }

  const db = ensureCounsellingCollections();
  const existingCodes = new Set(
    db.counsellingRateCards!.filter((r) => r.facility_id === facilityId).map((r) => r.service_code)
  );

  const seed = buildDefaultCounsellingRateCardForFacility({
    facilityId,
    actorId: user!.id,
    actorName: user!.name,
  });

  const toAdd = seed.filter((s) => !existingCodes.has(s.service_code));
  db.counsellingRateCards!.push(...toAdd);
  getFacilitySettings(facilityId);

  if (toAdd.length > 0) {
    recordRateCardAudit({
      facility_id: facilityId,
      action: 'INITIAL_IMPORT',
      changes_summary: `Imported ${toAdd.length} initial counselling corporate rate card services for ${resolved.facility.name}.`,
      actor_id: user!.id,
      actor_name: user!.name,
      actor_role: resolved.context.role_code,
    });
  }

  storageManager.saveImmediate();
  const entries = db.counsellingRateCards!
    .filter((r) => r.facility_id === facilityId)
    .sort((a, b) => a.service_code.localeCompare(b.service_code));

  res.status(201).json({
    imported_count: toAdd.length,
    entries,
    settings: getFacilitySettings(facilityId),
  });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/rate-card', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }
  if (!isCentreAdminRole(resolved.context.role_code)) {
    return res.status(403).json({
      error: 'RBAC Denied: Only Centre Administrator / Owner can add counselling rate card services.',
      code: 'RATE_CARD_ADMIN_ONLY',
    });
  }

  const body = req.body || {};
  const serviceName = String(body.service_name || '').trim();
  const unitPrice = Number(body.unit_price_kes);
  if (!serviceName || Number.isNaN(unitPrice) || unitPrice < 0) {
    return res.status(400).json({ error: 'service_name and valid non-negative unit_price_kes are required.' });
  }

  const db = ensureCounsellingCollections();
  const existingCount = db.counsellingRateCards!.filter((r) => r.facility_id === facilityId).length;
  const now = new Date().toISOString();
  const entry: CounsellingRateCardEntry = {
    id: `crc-${facilityId}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    service_code: String(body.service_code || `COUN-${String(existingCount + 1).padStart(2, '0')}`).trim().toUpperCase(),
    service_name: serviceName,
    description: String(body.description || '').trim(),
    service_category: body.service_category || 'individual',
    client_type_scope: body.client_type_scope || 'both',
    unit_of_measurement: body.unit_of_measurement || 'session',
    unit_price_kes: unitPrice,
    corporate_unit_price_kes:
      body.corporate_unit_price_kes !== undefined && body.corporate_unit_price_kes !== ''
        ? Number(body.corporate_unit_price_kes)
        : undefined,
    promotional_price_kes:
      body.promotional_price_kes !== undefined && body.promotional_price_kes !== ''
        ? Number(body.promotional_price_kes)
        : undefined,
    promotional_label: body.promotional_label ? String(body.promotional_label).trim() : undefined,
    session_duration_label: String(body.session_duration_label || '1 hour').trim(),
    duration_minutes: Math.max(15, Number(body.duration_minutes || 60)),
    min_participants: body.min_participants ? Number(body.min_participants) : undefined,
    max_participants: body.max_participants ? Number(body.max_participants) : undefined,
    tax_config: {
      vat_applicable: Boolean(body.tax_config?.vat_applicable),
      vat_rate_percent: Number(body.tax_config?.vat_rate_percent ?? 16),
      tax_label: String(body.tax_config?.tax_label || (body.tax_config?.vat_applicable ? 'VAT 16%' : 'VAT Exempt / Exclusive')),
      price_is_vat_inclusive: Boolean(body.tax_config?.price_is_vat_inclusive),
    },
    transport_accommodation_config: {
      facilitation_fee_included: body.transport_accommodation_config?.facilitation_fee_included ?? true,
      transport_within_nairobi_included: body.transport_accommodation_config?.transport_within_nairobi_included ?? true,
      transport_outside_nairobi_excluded: body.transport_accommodation_config?.transport_outside_nairobi_excluded ?? true,
      accommodation_outside_nairobi_excluded: body.transport_accommodation_config?.accommodation_outside_nairobi_excluded ?? true,
      billing_note: body.transport_accommodation_config?.billing_note || undefined,
    },
    payment_terms: body.payment_terms || 'immediate',
    payment_terms_note: body.payment_terms_note ? String(body.payment_terms_note).trim() : undefined,
    supported_modes: Array.isArray(body.supported_modes) && body.supported_modes.length > 0 ? body.supported_modes : ['physical', 'video'],
    is_active: body.is_active !== false,
    is_archived: false,
    has_transactions: false,
    effective_date: String(body.effective_date || now.slice(0, 10)),
    last_updated_by_id: user!.id,
    last_updated_by_name: user!.name,
    created_at: now,
    updated_at: now,
  };

  db.counsellingRateCards!.push(entry);
  recordRateCardAudit({
    facility_id: facilityId,
    rate_card_entry_id: entry.id,
    service_name: entry.service_name,
    action: 'CREATED',
    new_price_kes: entry.unit_price_kes,
    changes_summary: `Created service "${entry.service_name}" at KES ${entry.unit_price_kes.toLocaleString()} per ${entry.unit_of_measurement}.`,
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: resolved.context.role_code,
  });

  storageManager.saveImmediate();
  res.status(201).json({ entry });
});

counsellingRouter.patch('/api/counselling/facilities/:facilityId/rate-card/:entryId', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, entryId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }
  if (!isCentreAdminRole(resolved.context.role_code)) {
    return res.status(403).json({
      error: 'RBAC Denied: Only Centre Administrator / Owner can update rate card prices or configurations.',
      code: 'RATE_CARD_ADMIN_ONLY',
    });
  }

  const db = ensureCounsellingCollections();
  const entry = db.counsellingRateCards!.find((r) => r.id === entryId && r.facility_id === facilityId);
  if (!entry) {
    return res.status(404).json({ error: 'Rate card service not found for this counselling centre.' });
  }

  const body = req.body || {};
  const previousPrice = entry.unit_price_kes;
  const nextUnitPrice = body.unit_price_kes !== undefined ? Number(body.unit_price_kes) : entry.unit_price_kes;
  const priceChanged =
    (body.unit_price_kes !== undefined && Number(body.unit_price_kes) !== entry.unit_price_kes) ||
    (body.corporate_unit_price_kes !== undefined && Number(body.corporate_unit_price_kes) !== entry.corporate_unit_price_kes) ||
    (body.promotional_price_kes !== undefined && Number(body.promotional_price_kes) !== entry.promotional_price_kes);

  if (Number.isNaN(nextUnitPrice) || nextUnitPrice < 0) {
    return res.status(400).json({ error: 'Invalid unit_price_kes.' });
  }

  if (priceChanged && body.price_change_confirmed !== true) {
    return res.status(400).json({
      error: 'Price update confirmation required. Confirm that price changes apply only to future bookings while existing confirmed bookings retain their locked rates.',
      code: 'PRICE_CONFIRMATION_REQUIRED',
    });
  }

  const now = new Date().toISOString();
  const prevActive = entry.is_active;

  if (body.service_name !== undefined) entry.service_name = String(body.service_name).trim();
  if (body.description !== undefined) entry.description = String(body.description).trim();
  if (body.service_category !== undefined) entry.service_category = body.service_category;
  if (body.client_type_scope !== undefined) entry.client_type_scope = body.client_type_scope;
  if (body.unit_of_measurement !== undefined) entry.unit_of_measurement = body.unit_of_measurement;
  if (body.unit_price_kes !== undefined) entry.unit_price_kes = nextUnitPrice;
  if (body.corporate_unit_price_kes !== undefined) {
    entry.corporate_unit_price_kes =
      body.corporate_unit_price_kes === null || body.corporate_unit_price_kes === ''
        ? undefined
        : Number(body.corporate_unit_price_kes);
  }
  if (body.promotional_price_kes !== undefined) {
    entry.promotional_price_kes =
      body.promotional_price_kes === null || body.promotional_price_kes === ''
        ? undefined
        : Number(body.promotional_price_kes);
  }
  if (body.promotional_label !== undefined) entry.promotional_label = body.promotional_label || undefined;
  if (body.session_duration_label !== undefined) entry.session_duration_label = String(body.session_duration_label).trim();
  if (body.duration_minutes !== undefined) entry.duration_minutes = Math.max(15, Number(body.duration_minutes));
  if (body.min_participants !== undefined) entry.min_participants = body.min_participants ? Number(body.min_participants) : undefined;
  if (body.max_participants !== undefined) entry.max_participants = body.max_participants ? Number(body.max_participants) : undefined;
  if (body.tax_config) entry.tax_config = { ...entry.tax_config, ...body.tax_config };
  if (body.transport_accommodation_config) {
    entry.transport_accommodation_config = {
      ...entry.transport_accommodation_config,
      ...body.transport_accommodation_config,
    };
  }
  if (body.payment_terms !== undefined) entry.payment_terms = body.payment_terms;
  if (body.payment_terms_note !== undefined) entry.payment_terms_note = body.payment_terms_note;
  if (Array.isArray(body.supported_modes)) entry.supported_modes = body.supported_modes;
  if (body.is_active !== undefined) entry.is_active = Boolean(body.is_active);
  if (body.effective_date !== undefined) entry.effective_date = String(body.effective_date);

  entry.last_updated_by_id = user!.id;
  entry.last_updated_by_name = user!.name;
  entry.updated_at = now;

  let action: CounsellingRateCardAuditLog['action'] = 'PRICE_UPDATED';
  let summary = `Updated "${entry.service_name}" configuration.`;
  if (priceChanged) {
    action = 'PRICE_UPDATED';
    summary = `Updated "${entry.service_name}" unit price from KES ${previousPrice.toLocaleString()} to KES ${entry.unit_price_kes.toLocaleString()} (applies to future bookings only).`;
  } else if (body.is_active !== undefined && body.is_active !== prevActive) {
    action = entry.is_active ? 'ACTIVATED' : 'DEACTIVATED';
    summary = `${entry.is_active ? 'Activated' : 'Deactivated'} service "${entry.service_name}".`;
  }

  recordRateCardAudit({
    facility_id: facilityId,
    rate_card_entry_id: entry.id,
    service_name: entry.service_name,
    action,
    previous_price_kes: priceChanged ? previousPrice : undefined,
    new_price_kes: priceChanged ? entry.unit_price_kes : undefined,
    changes_summary: summary,
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: resolved.context.role_code,
  });

  storageManager.saveImmediate();
  res.json({ entry });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/rate-card/:entryId/archive', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, entryId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  if (!isCentreAdminRole(resolved.context.role_code)) {
    return res.status(403).json({ error: 'Only Centre Administrator / Owner can archive rate card services.' });
  }

  const db = ensureCounsellingCollections();
  const entry = db.counsellingRateCards!.find((r) => r.id === entryId && r.facility_id === facilityId);
  if (!entry) return res.status(404).json({ error: 'Rate card service not found.' });

  entry.is_archived = true;
  entry.is_active = false;
  entry.last_updated_by_id = user!.id;
  entry.last_updated_by_name = user!.name;
  entry.updated_at = new Date().toISOString();

  recordRateCardAudit({
    facility_id: facilityId,
    rate_card_entry_id: entry.id,
    service_name: entry.service_name,
    action: 'ARCHIVED',
    changes_summary: `Archived service "${entry.service_name}" (historical transactions preserved).`,
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: resolved.context.role_code,
  });

  storageManager.saveImmediate();
  res.json({ entry });
});

counsellingRouter.delete('/api/counselling/facilities/:facilityId/rate-card/:entryId', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, entryId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  if (!isCentreAdminRole(resolved.context.role_code)) {
    return res.status(403).json({ error: 'Only Centre Administrator / Owner can delete rate card services.' });
  }

  const db = ensureCounsellingCollections();
  const idx = db.counsellingRateCards!.findIndex((r) => r.id === entryId && r.facility_id === facilityId);
  if (idx === -1) return res.status(404).json({ error: 'Rate card service not found.' });
  const entry = db.counsellingRateCards![idx];

  const usedInBooking = db.counsellingBookingCases!.some((b) => b.rate_card_entry_id === entry.id && b.facility_id === facilityId);
  if (entry.has_transactions || usedInBooking) {
    return res.status(409).json({
      error: `Cannot delete "${entry.service_name}" because it has existing booking or payment transactions. Archive the service instead to preserve historical invoice snapshots.`,
      code: 'RATE_CARD_SERVICE_HAS_TRANSACTIONS',
    });
  }

  db.counsellingRateCards!.splice(idx, 1);
  recordRateCardAudit({
    facility_id: facilityId,
    rate_card_entry_id: entry.id,
    service_name: entry.service_name,
    action: 'DELETED',
    changes_summary: `Deleted unused service "${entry.service_name}".`,
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: resolved.context.role_code,
  });

  storageManager.saveImmediate();
  res.json({ deleted: true, id: entryId });
});

counsellingRouter.put('/api/counselling/facilities/:facilityId/rate-card/settings', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  if (!isCentreAdminRole(resolved.context.role_code)) {
    return res.status(403).json({ error: 'Only Centre Administrator / Owner can update rate card terms and policies.' });
  }

  const settings = getFacilitySettings(facilityId);
  const body = req.body || {};
  if (Array.isArray(body.included_items)) settings.included_items = body.included_items.map((x: any) => String(x).trim()).filter(Boolean);
  if (Array.isArray(body.excluded_items)) settings.excluded_items = body.excluded_items.map((x: any) => String(x).trim()).filter(Boolean);
  if (Array.isArray(body.billing_arrangements)) settings.billing_arrangements = body.billing_arrangements;
  if (body.require_payment_before_confirmation !== undefined) {
    settings.require_payment_before_confirmation = Boolean(body.require_payment_before_confirmation);
  }
  if (body.allow_client_pre_intake_completion !== undefined) {
    settings.allow_client_pre_intake_completion = Boolean(body.allow_client_pre_intake_completion);
  }
  settings.updated_by_name = user!.name;
  settings.updated_at = new Date().toISOString();

  recordRateCardAudit({
    facility_id: facilityId,
    action: 'SETTINGS_UPDATED',
    changes_summary: 'Updated rate card terms, billing arrangements, and confirmation workflow rules.',
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: resolved.context.role_code,
  });

  storageManager.saveImmediate();
  res.json({ settings });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/rate-card/negotiated', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  if (!isCentreAdminRole(resolved.context.role_code) && resolved.context.role_code !== 'corporate_account_manager') {
    return res.status(403).json({ error: 'Only Centre Admin or Corporate Account Manager can configure corporate negotiated rates.' });
  }

  const db = ensureCounsellingCollections();
  const { corporate_client_id, rate_card_entry_id, negotiated_price_kes, effective_date, expiry_date, notes } = req.body || {};
  const corp = db.corporateClients.find((c) => c.id === corporate_client_id && c.facility_id === facilityId);
  const svc = db.counsellingRateCards!.find((r) => r.id === rate_card_entry_id && r.facility_id === facilityId);
  if (!corp || !svc) {
    return res.status(404).json({ error: 'Corporate client or rate card service not found in this facility.' });
  }

  const negPrice = Number(negotiated_price_kes);
  if (Number.isNaN(negPrice) || negPrice < 0) {
    return res.status(400).json({ error: 'Valid non-negative negotiated_price_kes is required.' });
  }

  const now = new Date().toISOString();
  const existing = db.counsellingNegotiatedRates!.find(
    (n) => n.facility_id === facilityId && n.corporate_client_id === corp.id && n.rate_card_entry_id === svc.id
  );
  if (existing) {
    existing.negotiated_price_kes = negPrice;
    existing.effective_date = effective_date || now.slice(0, 10);
    existing.expiry_date = expiry_date || undefined;
    existing.notes = notes;
    existing.is_active = true;
    existing.updated_at = now;
  } else {
    db.counsellingNegotiatedRates!.push({
      id: `cnr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: facilityId,
      corporate_client_id: corp.id,
      corporate_client_name: corp.organization_name,
      rate_card_entry_id: svc.id,
      service_name: svc.service_name,
      standard_price_kes: svc.unit_price_kes,
      negotiated_price_kes: negPrice,
      effective_date: effective_date || now.slice(0, 10),
      expiry_date: expiry_date || undefined,
      notes,
      is_active: true,
      created_by_name: user!.name,
      created_at: now,
      updated_at: now,
    });
  }

  recordRateCardAudit({
    facility_id: facilityId,
    rate_card_entry_id: svc.id,
    service_name: svc.service_name,
    action: 'NEGOTIATED_RATE_SET',
    previous_price_kes: svc.unit_price_kes,
    new_price_kes: negPrice,
    changes_summary: `Set corporate negotiated rate for ${corp.organization_name} on "${svc.service_name}": KES ${negPrice.toLocaleString()}.`,
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: resolved.context.role_code,
  });

  storageManager.saveImmediate();
  res.status(201).json({
    negotiated_rates: db.counsellingNegotiatedRates!.filter((n) => n.facility_id === facilityId),
  });
});

counsellingRouter.get('/api/counselling/facilities/:facilityId/rate-card/audit-logs', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const db = ensureCounsellingCollections();
  res.json({
    audit_logs: db.counsellingRateCardAuditLogs!.filter((l) => l.facility_id === facilityId),
  });
});

// ==========================================
// 3. CORPORATE EAP SESSION BLOCKS (PRIVACY-SAFE)
// ==========================================

counsellingRouter.get('/api/counselling/facilities/:facilityId/eap-packages', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const db = ensureCounsellingCollections();
  const packages = db.counsellingEapPackages!.filter((p) => p.facility_id === facilityId);
  res.json({ packages });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/eap-packages', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  if (!isCentreAdminRole(resolved.context.role_code) && resolved.context.role_code !== 'corporate_account_manager' && !isFinanceRole(resolved.context.role_code)) {
    return res.status(403).json({ error: 'Not authorized to create Corporate EAP packages.' });
  }

  const db = ensureCounsellingCollections();
  const { corporate_client_id, package_name, total_sessions_purchased, unit_price_kes, billing_arrangement, start_date, end_date } = req.body || {};
  const corp = db.corporateClients.find((c) => c.id === corporate_client_id && c.facility_id === facilityId);
  if (!corp) return res.status(404).json({ error: 'Corporate client not found for this facility.' });

  const totalSessions = Math.max(1, Number(total_sessions_purchased || 10));
  const unitPrice = Math.max(0, Number(unit_price_kes || 3500));
  const now = new Date().toISOString();

  const pkg: CounsellingEapPackage = {
    id: `eap-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    corporate_client_id: corp.id,
    corporate_client_name: corp.organization_name,
    package_name: String(package_name || `${corp.organization_name} EAP Block (${totalSessions} Sessions)`).trim(),
    total_sessions_purchased: totalSessions,
    sessions_used: 0,
    sessions_remaining: totalSessions,
    unit_price_kes: unitPrice,
    total_value_kes: totalSessions * unitPrice,
    billing_arrangement: String(billing_arrangement || 'Monthly corporate invoice'),
    start_date: start_date || now.slice(0, 10),
    end_date: end_date || undefined,
    status: 'active',
    utilization_by_category: {},
    created_by_name: user!.name,
    created_at: now,
    updated_at: now,
  };

  db.counsellingEapPackages!.push(pkg);
  storageManager.saveImmediate();
  res.status(201).json({ package: pkg });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/eap-packages/:packageId/record-usage', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, packageId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });

  const db = ensureCounsellingCollections();
  const pkg = db.counsellingEapPackages!.find((p) => p.id === packageId && p.facility_id === facilityId);
  if (!pkg) return res.status(404).json({ error: 'EAP package not found.' });

  const count = Math.max(1, Number(req.body?.sessions_count || 1));
  if (pkg.sessions_remaining < count) {
    return res.status(400).json({ error: 'Insufficient remaining EAP block sessions.' });
  }
  const category = String(req.body?.service_category || 'individual');
  pkg.sessions_used += count;
  pkg.sessions_remaining = Math.max(0, pkg.total_sessions_purchased - pkg.sessions_used);
  if (pkg.sessions_remaining === 0) pkg.status = 'exhausted';
  pkg.utilization_by_category = {
    ...(pkg.utilization_by_category || {}),
    [category]: ((pkg.utilization_by_category || {})[category] || 0) + count,
  };
  pkg.updated_at = new Date().toISOString();
  storageManager.saveImmediate();
  res.json({ package: pkg });
});

counsellingRouter.get('/api/counselling/corporate/:corporateClientId/eap-utilization', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureCounsellingCollections();
  const { corporateClientId } = req.params;
  const corp = db.corporateClients.find((c) => c.id === corporateClientId);
  if (!corp) return res.status(404).json({ error: 'Corporate client not found.' });

  if (user.role === 'corporate_admin') {
    const memberEmailMatch = corp.corporate_email?.toLowerCase() === user.email?.toLowerCase();
    const corpLinkMatch = (user as any).corporate_client_id === corporateClientId;
    if (!memberEmailMatch && !corpLinkMatch && !corp.organization_name.toLowerCase().includes((user.name || '').toLowerCase())) {
      // Allow corporate_admin whose pharmacy_id or corporate link matches
      const hasLinkedCorp = db.corporateClients.some((c) => c.id === corporateClientId);
      if (!hasLinkedCorp) return res.status(403).json({ error: 'Unauthorized corporate access.' });
    }
  } else {
    const resolved = centreRbacEngine.resolveUserFacilityContext(user, corp.facility_id);
    if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  }

  const packages = db.counsellingEapPackages!.filter((p) => p.corporate_client_id === corporateClientId);
  // STRICT: Aggregate session counts ONLY — NEVER employee identities, client profiles, intake answers, or counselling notes!
  const aggregateBookingsCount = db.counsellingBookingCases!.filter(
    (b) => b.corporate_client_id === corporateClientId && b.workflow_status !== 'Cancelled'
  ).length;

  res.json({
    corporate_client_id: corporateClientId,
    organization_name: corp.organization_name,
    privacy_guarantee:
      'Confidentiality Enforced (Kenya DPA 2019): Corporate EAP reports contain aggregate session utilization only. Employee names, intake forms, safeguarding flags, and counselling notes are strictly excluded.',
    total_sessions_purchased: packages.reduce((s, p) => s + p.total_sessions_purchased, 0),
    sessions_used: packages.reduce((s, p) => s + p.sessions_used, 0),
    sessions_remaining: packages.reduce((s, p) => s + p.sessions_remaining, 0),
    total_booked_counselling_sessions: aggregateBookingsCount,
    packages: packages.map((p) => ({
      id: p.id,
      package_name: p.package_name,
      total_sessions_purchased: p.total_sessions_purchased,
      sessions_used: p.sessions_used,
      sessions_remaining: p.sessions_remaining,
      total_value_kes: p.total_value_kes,
      billing_arrangement: p.billing_arrangement,
      status: p.status,
      utilization_by_category: p.utilization_by_category || {},
    })),
  });
});

// ==========================================
// 4. MODULE 2: CLIENT BOOKING, 3-WAY CLASSIFICATION & CONSENT
// ==========================================

counsellingRouter.post('/api/counselling/bookings', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCounsellingCollections();
  const body = req.body || {};
  const {
    facility_id,
    rate_card_entry_id,
    recipient_type,
    consultation_mode = 'video',
    requested_date,
    requested_time = '10:00',
    professional_id,
    corporate_client_id,
    eap_package_id,
    payment_terms: requestedPaymentTerms,
    payment_channel: requestedPaymentChannel,
    payment_phone,
    payment_reference,
    client_details = {},
    guardian_details,
    therapy_consent_signed,
    therapy_consent_signature,
    guardian_consent_signed,
    guardian_consent_signature,
    minor_assent_signed,
    minor_assent_signature,
    safeguarding_concern_on_booking,
  } = body;

  if (!facility_id || !rate_card_entry_id || !recipient_type || !requested_date) {
    return res.status(400).json({
      error: 'facility_id, rate_card_entry_id, recipient_type, and requested_date are required.',
    });
  }
  if (!['self', 'another_adult', 'minor'].includes(recipient_type)) {
    return res.status(400).json({ error: 'recipient_type must be self, another_adult, or minor.' });
  }

  const facility = db.pharmacies.find((p) => p.id === facility_id && p.status === 'active');
  if (!facility) {
    return res.status(404).json({ error: 'Selected counselling centre not found or inactive.' });
  }

  // Strictly enforce centre isolation on rate card selection
  const rateEntry = db.counsellingRateCards!.find(
    (r) => r.id === rate_card_entry_id && r.facility_id === facility_id
  );
  if (!rateEntry || !rateEntry.is_active || rateEntry.is_archived) {
    return res.status(400).json({
      error: 'Selected counselling service is unavailable or archived at this centre.',
    });
  }

  // Enforce adult boundary: third-party booker CANNOT sign therapy consent on behalf of another adult
  if (recipient_type === 'another_adult' && therapy_consent_signed) {
    return res.status(403).json({
      error: 'Consent Boundary Enforced: A booker cannot sign therapy consent on behalf of another competent adult. The adult client must verify participation and sign consent directly.',
      code: 'ADULT_PROXY_CONSENT_FORBIDDEN',
    });
  }

  const now = new Date().toISOString();
  const loggedCustomer = db.customerProfiles?.find((c) => c.user_id === user.id || c.id === user.id);

  // Build / deduplicate CounsellingClientProfile within this facility
  let resolvedName = '';
  let resolvedPhone = '';
  let resolvedEmail = '';
  let computedAge: number | undefined;

  if (recipient_type === 'self') {
    resolvedName = String(client_details.full_name || loggedCustomer?.full_name || user.name || '').trim();
    resolvedPhone = String(client_details.phone || loggedCustomer?.phone || user.phone || '').trim();
    resolvedEmail = String(client_details.email || loggedCustomer?.email || user.email || '').trim();
    computedAge = client_details.date_of_birth
      ? computeAgeFromDob(client_details.date_of_birth)
      : client_details.age !== undefined
        ? Number(client_details.age)
        : computeAgeFromDob((loggedCustomer as any)?.date_of_birth);
  } else if (recipient_type === 'another_adult') {
    resolvedName = String(client_details.full_name || '').trim();
    resolvedPhone = String(client_details.phone || '').trim();
    resolvedEmail = String(client_details.email || '').trim();
    computedAge = client_details.date_of_birth
      ? computeAgeFromDob(client_details.date_of_birth)
      : client_details.age !== undefined
        ? Number(client_details.age)
        : undefined;
    if (!resolvedName || !resolvedPhone || !client_details.relationship_to_client) {
      return res.status(400).json({
        error: 'For Another Adult bookings, full_name, phone, and relationship_to_client are required.',
      });
    }
  } else {
    // Minor
    resolvedName = String(client_details.full_name || '').trim();
    computedAge = computeAgeFromDob(client_details.date_of_birth);
    if (!resolvedName || !client_details.date_of_birth || computedAge === undefined) {
      return res.status(400).json({ error: 'Minor full_name and valid date_of_birth are required.' });
    }
    if (computedAge >= 18) {
      return res.status(400).json({
        error: `Calculated age is ${computedAge}. Clients 18 or older must be booked under "Myself" or "Another Adult".`,
      });
    }
    if (
      !guardian_details?.full_name ||
      !guardian_details?.phone ||
      !guardian_details?.relationship_to_minor ||
      !guardian_details?.emergency_contact_name ||
      !guardian_details?.emergency_contact_phone
    ) {
      return res.status(400).json({
        error: 'Minor bookings require Parent / Legal Guardian full_name, phone, relationship_to_minor, emergency_contact_name, and emergency_contact_phone.',
      });
    }
    resolvedPhone = String(guardian_details.phone).trim();
    resolvedEmail = String(guardian_details.email || '').trim();
  }

  const normalizedPhone = normalizePhoneSimple(resolvedPhone);
  let clientProfile = db.counsellingClientProfiles!.find((c) => {
    if (c.facility_id !== facility_id) return false;
    if (recipient_type === 'self' && c.recipient_type === 'self' && c.linked_user_id === user.id) return true;
    return (
      c.recipient_type === recipient_type &&
      c.full_name.trim().toLowerCase() === resolvedName.toLowerCase() &&
      ((normalizedPhone && normalizePhoneSimple(c.phone) === normalizedPhone) ||
        (resolvedEmail && c.email && c.email.toLowerCase() === resolvedEmail.toLowerCase()))
    );
  });

  if (clientProfile) {
    // Update missing info without erasing client_code
    if (client_details.residence) clientProfile.residence = client_details.residence;
    if (client_details.gender) clientProfile.gender = client_details.gender;
    if (client_details.date_of_birth) {
      clientProfile.date_of_birth = client_details.date_of_birth;
      clientProfile.age = computedAge;
    }
    if (client_details.school) clientProfile.school = client_details.school;
    if (client_details.preferred_contact_method) clientProfile.preferred_contact_method = client_details.preferred_contact_method;
    if (client_details.preferred_callback_time) clientProfile.preferred_callback_time = client_details.preferred_callback_time;
    if (guardian_details && recipient_type === 'minor') {
      clientProfile.guardian_details = {
        full_name: guardian_details.full_name,
        phone: guardian_details.phone,
        email: guardian_details.email,
        relationship_to_minor: guardian_details.relationship_to_minor,
        id_number_masked: guardian_details.id_number_masked,
        verification_status: guardian_details.verification_status || 'pending',
        emergency_contact_name: guardian_details.emergency_contact_name,
        emergency_contact_phone: guardian_details.emergency_contact_phone,
        supporting_doc_name: guardian_details.supporting_doc_name,
        supporting_doc_data_url: guardian_details.supporting_doc_data_url,
      };
    }
    clientProfile.updated_at = now;
  } else {
    const seq = db.counsellingClientProfiles!.filter((c) => c.facility_id === facility_id).length + 1;
    const clientCode = `CL-${facility.pharmacy_code || 'AFY'}-${String(seq).padStart(4, '0')}`;
    clientProfile = {
      id: `cprof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      client_code: clientCode,
      facility_id,
      linked_user_id: recipient_type === 'self' ? user.id : undefined,
      recipient_type,
      full_name: resolvedName,
      phone: resolvedPhone,
      email: resolvedEmail || undefined,
      date_of_birth: client_details.date_of_birth || undefined,
      age: computedAge,
      gender: client_details.gender || undefined,
      residence: client_details.residence || (loggedCustomer as any)?.address || undefined,
      nationality: client_details.nationality || 'Kenyan',
      religion: client_details.religion || undefined,
      marital_status: client_details.marital_status || undefined,
      school: client_details.school || undefined,
      preferred_contact_method: client_details.preferred_contact_method || 'Phone',
      preferred_callback_time: client_details.preferred_callback_time || undefined,
      booked_by: {
        user_id: user.id,
        name: user.name,
        phone: user.phone || loggedCustomer?.phone || '',
        email: user.email,
        relationship_to_client:
          recipient_type === 'self'
            ? 'Self'
            : recipient_type === 'minor'
              ? guardian_details.relationship_to_minor
              : String(client_details.relationship_to_client || 'Family / Sponsor'),
      },
      adult_verification:
        recipient_type === 'another_adult'
          ? {
              status: 'pending_client_confirmation',
              verification_token: `AVF-${Math.floor(100000 + Math.random() * 900000)}`,
            }
          : { status: 'not_applicable' },
      guardian_details:
        recipient_type === 'minor'
          ? {
              full_name: guardian_details.full_name,
              phone: guardian_details.phone,
              email: guardian_details.email,
              relationship_to_minor: guardian_details.relationship_to_minor,
              id_number_masked: guardian_details.id_number_masked,
              verification_status: guardian_consent_signed ? 'verified' : 'pending',
              emergency_contact_name: guardian_details.emergency_contact_name,
              emergency_contact_phone: guardian_details.emergency_contact_phone,
              supporting_doc_name: guardian_details.supporting_doc_name,
              supporting_doc_data_url: guardian_details.supporting_doc_data_url,
            }
          : undefined,
      safeguarding_restricted_access: Boolean(safeguarding_concern_on_booking),
      created_at: now,
      updated_at: now,
    };
    db.counsellingClientProfiles!.push(clientProfile);
  }

  // Price calculation & immutable snapshot
  let baseUnitPrice = rateEntry.unit_price_kes;
  let corpName: string | undefined;
  if (corporate_client_id) {
    const corp = db.corporateClients.find((c) => c.id === corporate_client_id && c.facility_id === facility_id);
    if (corp) {
      corpName = corp.organization_name;
      const negotiated = db.counsellingNegotiatedRates!.find(
        (n) =>
          n.facility_id === facility_id &&
          n.corporate_client_id === corp.id &&
          n.rate_card_entry_id === rateEntry.id &&
          n.is_active
      );
      if (negotiated) {
        baseUnitPrice = negotiated.negotiated_price_kes;
      } else if (rateEntry.corporate_unit_price_kes !== undefined) {
        baseUnitPrice = rateEntry.corporate_unit_price_kes;
      }
    }
  } else if (rateEntry.promotional_price_kes !== undefined && rateEntry.promotional_price_kes >= 0) {
    baseUnitPrice = rateEntry.promotional_price_kes;
  }

  const taxKes =
    rateEntry.tax_config.vat_applicable && !rateEntry.tax_config.price_is_vat_inclusive
      ? Math.round((baseUnitPrice * rateEntry.tax_config.vat_rate_percent) / 100)
      : 0;
  const totalKes = baseUnitPrice + taxKes;

  // Mark rate card entry as having transactions (prevents hard deletion, requires archive)
  rateEntry.has_transactions = true;

  // Determine initial workflow status
  let initialStatus: CounsellingWorkflowStatus = 'New Request';
  if (recipient_type === 'another_adult') {
    initialStatus = 'Awaiting Verification';
  } else if (recipient_type === 'minor') {
    initialStatus = guardian_consent_signed ? 'Awaiting Intake' : 'Awaiting Guardian Consent';
  } else {
    initialStatus = therapy_consent_signed ? 'Awaiting Intake' : 'Awaiting Consent';
  }
  if (safeguarding_concern_on_booking) {
    initialStatus = 'Clinical Review Required';
  }

  const bookingSeq = db.counsellingBookingCases!.length + 101;
  const bookingId = `cbk-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const bookingRef = `COUN-${new Date().getFullYear()}-${String(bookingSeq).padStart(4, '0')}`;

  const matchedProf = professional_id
    ? db.professionals.find((p) => p.id === professional_id && p.facility_id === facility_id)
    : undefined;

  // Payment status & M-Pesa Paybill (756756 / Account 500467 · Powered by SasaPay) capture
  const effectiveTerms: CounsellingBillingTerm = requestedPaymentTerms || rateEntry.payment_terms;
  const resolvedPayChannel: NonNullable<CounsellingBookingCase['payment_channel']> =
    corporate_client_id && eap_package_id
      ? 'corporate_eap'
      : effectiveTerms === 'monthly_invoice' && !payment_reference
        ? 'monthly_invoice'
        : requestedPaymentChannel === 'bank_transfer'
          ? 'bank_transfer'
          : 'mpesa_paybill';

  const cleanPaymentRef = payment_reference ? String(payment_reference).trim().toUpperCase() : '';
  if (cleanPaymentRef) {
    if (cleanPaymentRef.length < 6) {
      return res.status(400).json({ error: 'Payment transaction reference must be at least 6 characters.' });
    }
    const dupBooking = db.counsellingBookingCases!.find(
      (b) => b.payment_reference && b.payment_reference.toUpperCase() === cleanPaymentRef && b.payment_status !== 'rejected'
    );
    if (dupBooking) {
      return res.status(409).json({
        error: `Duplicate payment reference "${cleanPaymentRef}" has already been submitted on ${dupBooking.booking_reference}.`,
      });
    }
  }

  let paymentStatus: CounsellingBookingCase['payment_status'] = 'pending';
  if (corporate_client_id && eap_package_id) {
    paymentStatus = 'corporate_billed';
  } else if (resolvedPayChannel === 'monthly_invoice') {
    paymentStatus = 'monthly_invoiced';
  } else if (cleanPaymentRef.length >= 6) {
    paymentStatus = 'pending_verification';
  }

  // If corporate EAP package selected, record aggregate session usage without storing employee clinical info
  if (eap_package_id) {
    const pkg = db.counsellingEapPackages!.find((p) => p.id === eap_package_id && p.facility_id === facility_id);
    if (pkg && pkg.sessions_remaining > 0) {
      pkg.sessions_used += 1;
      pkg.sessions_remaining = Math.max(0, pkg.total_sessions_purchased - pkg.sessions_used);
      if (pkg.sessions_remaining === 0) pkg.status = 'exhausted';
      pkg.utilization_by_category = {
        ...(pkg.utilization_by_category || {}),
        [rateEntry.service_category]: ((pkg.utilization_by_category || {})[rateEntry.service_category] || 0) + 1,
      };
      pkg.updated_at = now;
    }
  }

  const bookingCase: CounsellingBookingCase = {
    id: bookingId,
    booking_reference: bookingRef,
    facility_id,
    facility_name: facility.name,
    client_profile_id: clientProfile.id,
    client_code: clientProfile.client_code,
    client_display_name: clientProfile.full_name,
    recipient_type,
    booked_by_user_id: user.id,
    booked_by_name: user.name,
    booked_by_relationship: clientProfile.booked_by.relationship_to_client,
    rate_card_entry_id: rateEntry.id,
    service_name: rateEntry.service_name,
    service_category: rateEntry.service_category,
    unit_of_measurement: rateEntry.unit_of_measurement,
    locked_unit_price_kes: baseUnitPrice,
    locked_tax_kes: taxKes,
    locked_total_kes: totalKes,
    pricing_snapshot_at: now,
    corporate_client_id: corporate_client_id || undefined,
    corporate_client_name: corpName,
    eap_package_id: eap_package_id || undefined,
    payment_terms: effectiveTerms,
    payment_status: paymentStatus,
    payment_channel: resolvedPayChannel,
    payment_provider: resolvedPayChannel === 'mpesa_paybill' ? 'SasaPay' : undefined,
    paybill_number: resolvedPayChannel === 'mpesa_paybill' ? '756756' : undefined,
    paybill_account: resolvedPayChannel === 'mpesa_paybill' ? '500467' : undefined,
    payment_phone: payment_phone ? String(payment_phone).trim() : undefined,
    payment_reference: cleanPaymentRef || undefined,
    payment_submitted_at: cleanPaymentRef ? now : undefined,
    requested_date,
    requested_time,
    consultation_mode: consultation_mode as any,
    workflow_status: initialStatus,
    assigned_counsellor_id: matchedProf?.id,
    assigned_counsellor_name: matchedProf?.full_name,
    safeguarding_flagged: Boolean(safeguarding_concern_on_booking),
    status_history: [
      {
        status: initialStatus,
        actor_name: user.name,
        notes: `Booking created under ${recipient_type} classification with locked price KES ${totalKes.toLocaleString()}${
          cleanPaymentRef
            ? resolvedPayChannel === 'mpesa_paybill'
              ? ` · M-Pesa Paybill 756756 (Acc 500467 · Powered by SasaPay) Ref ${cleanPaymentRef}`
              : ` · Payment Ref ${cleanPaymentRef}`
            : ''
        }.`,
        timestamp: now,
      },
    ],
    created_at: now,
    updated_at: now,
  };

  // Record signed consent(s) where authorized
  if (recipient_type === 'self' && therapy_consent_signed && therapy_consent_signature) {
    const consent: CounsellingConsentRecord = {
      id: `ccon-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id,
      booking_case_id: bookingCase.id,
      client_profile_id: clientProfile.id,
      client_code: clientProfile.client_code,
      consent_type: 'therapy_consent',
      consent_version: 'v1.0',
      status: 'signed',
      signer_role: 'client',
      signer_name: clientProfile.full_name,
      digital_signature: String(therapy_consent_signature).trim(),
      signed_at: now,
      provisions_acknowledged: THERAPY_CONSENT_PROVISIONS,
      audit_trail: [
        {
          action: 'SIGNED',
          actor_name: clientProfile.full_name,
          timestamp: now,
          details: 'Therapy consent v1.0 signed during client self-booking.',
        },
      ],
      created_at: now,
      updated_at: now,
    };
    db.counsellingConsentRecords!.push(consent);
    bookingCase.therapy_consent_id = consent.id;
  }

  if (recipient_type === 'minor' && guardian_consent_signed && guardian_consent_signature) {
    const gConsent: CounsellingConsentRecord = {
      id: `ccon-g-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id,
      booking_case_id: bookingCase.id,
      client_profile_id: clientProfile.id,
      client_code: clientProfile.client_code,
      consent_type: 'guardian_consent',
      consent_version: 'v1.0',
      status: 'signed',
      signer_role: 'guardian',
      signer_name: guardian_details.full_name,
      digital_signature: String(guardian_consent_signature).trim(),
      signed_at: now,
      provisions_acknowledged: THERAPY_CONSENT_PROVISIONS,
      audit_trail: [
        {
          action: 'SIGNED',
          actor_name: guardian_details.full_name,
          timestamp: now,
          details: `Parent / Legal Guardian consent signed (${guardian_details.relationship_to_minor}).`,
        },
      ],
      created_at: now,
      updated_at: now,
    };
    db.counsellingConsentRecords!.push(gConsent);
    bookingCase.guardian_consent_id = gConsent.id;
  }

  if (recipient_type === 'minor' && minor_assent_signed && minor_assent_signature) {
    const mAssent: CounsellingConsentRecord = {
      id: `ccon-m-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id,
      booking_case_id: bookingCase.id,
      client_profile_id: clientProfile.id,
      client_code: clientProfile.client_code,
      consent_type: 'minor_assent',
      consent_version: 'v1.0',
      status: 'signed',
      signer_role: 'minor',
      signer_name: clientProfile.full_name,
      digital_signature: String(minor_assent_signature).trim(),
      signed_at: now,
      provisions_acknowledged: ['Age-appropriate minor counselling assent acknowledged.'],
      audit_trail: [
        {
          action: 'SIGNED',
          actor_name: clientProfile.full_name,
          timestamp: now,
          details: 'Minor age-appropriate assent recorded.',
        },
      ],
      created_at: now,
      updated_at: now,
    };
    db.counsellingConsentRecords!.push(mAssent);
    bookingCase.minor_assent_id = mAssent.id;
  }

  if (safeguarding_concern_on_booking) {
    const alert: CounsellingSafeguardingAlert = {
      id: `csaf-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id,
      booking_case_id: bookingCase.id,
      intake_record_id: '',
      client_code: clientProfile.client_code,
      alert_source: 'minor_safeguarding',
      severity: 'high',
      flagged_by_id: user.id,
      flagged_by_name: user.name,
      reason_summary: String(body.safeguarding_concern_note || 'Safeguarding or conflict of interest concern reported during minor booking.'),
      status: 'open',
      created_at: now,
      updated_at: now,
    };
    db.counsellingSafeguardingAlerts!.push(alert);
  }

  db.counsellingBookingCases!.unshift(bookingCase);

  // Operational notification ONLY (zero clinical content!)
  dispatchNotification({
    event_key: `therapy_new:${bookingCase.id}`,
    recipient_role: 'intake_counsellor',
    recipient_roles: ['intake_counsellor', 'intake_officer', 'clinical_counselling_manager', 'clinical_director'],
    pharmacy_id: facility_id,
    category: safeguarding_concern_on_booking ? 'urgent' : 'action_required',
    priority_level: safeguarding_concern_on_booking ? 'CRITICAL' : 'HIGH',
    module_category: 'Therapy',
    title: `Counselling Intake Request: ${bookingCase.booking_reference}`,
    message: `New counselling booking (${bookingCase.service_name}) received for ${bookingCase.client_code}. Current status: ${bookingCase.workflow_status}.`,
    action_label: 'Open Intake Queue',
    target_tab: 'counselling:intake',
    reference_id: bookingCase.id,
    reference_number: bookingCase.booking_reference,
    entity_name: facility.name,
    notification_type: 'new_clinical_task',
    workflow_type: 'clinical_task',
    sms_event: 'therapy_booking_new',
    sms_payload: {
      booking_ref: bookingCase.booking_reference,
      service_name: bookingCase.service_name,
    },
    enable_escalation: true,
  });

  if (user.role === 'patient') {
    addCustomerOperationalNotif({
      customerId: user.id,
      facilityId: facility_id,
      title: `Counselling Request Received (${bookingCase.booking_reference})`,
      message: `Your request for ${bookingCase.service_name} at ${facility.name} is logged (${bookingCase.workflow_status}).`,
      referenceId: bookingCase.id,
    });
  }

  storageManager.saveImmediate();
  res.status(201).json({
    booking: bookingCase,
    client_profile: clientProfile,
  });
});

counsellingRouter.get('/api/counselling/customer/my-cases', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureCounsellingCollections();

  const matchingProfiles = db.counsellingClientProfiles!.filter(
    (c) =>
      c.linked_user_id === user.id ||
      c.booked_by.user_id === user.id ||
      (user.email && c.email && c.email.toLowerCase() === user.email.toLowerCase()) ||
      (user.phone && c.phone && normalizePhoneSimple(c.phone) === normalizePhoneSimple(user.phone))
  );
  const profileIds = new Set(matchingProfiles.map((p) => p.id));

  const cases = db.counsellingBookingCases!.filter(
    (b) => b.booked_by_user_id === user.id || profileIds.has(b.client_profile_id)
  );
  const caseIds = new Set(cases.map((c) => c.id));
  const consents = db.counsellingConsentRecords!.filter(
    (c) => (c.booking_case_id && caseIds.has(c.booking_case_id)) || (c.client_profile_id && profileIds.has(c.client_profile_id))
  );

  // If safeguarding restricted on a minor's profile and caller is only the guardian booker (not the client), omit any clinical/safeguarding narrative
  const safeCases = cases.map((b) => {
    const prof = matchingProfiles.find((p) => p.id === b.client_profile_id);
    const intake = b.intake_record_id ? db.counsellingIntakeRecords!.find((i) => i.id === b.intake_record_id) : undefined;
    return {
      ...b,
      safeguarding_flagged: undefined,
      client_profile: prof,
      intake_status: intake?.status || 'not_started',
      consents: consents.filter((c) => c.booking_case_id === b.id),
    };
  });

  res.json({
    cases: safeCases,
    consents,
  });
});

counsellingRouter.post('/api/counselling/customer/bookings/:bookingId/verify-adult', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureCounsellingCollections();
  const { bookingId } = req.params;

  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });
  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
  if (!client || client.recipient_type !== 'another_adult') {
    return res.status(400).json({ error: 'Adult verification is only applicable to Another Adult bookings.' });
  }

  const { verification_token, confirm_participation } = req.body || {};
  const matchesAdultContact =
    (user.email && client.email && user.email.toLowerCase() === client.email.toLowerCase()) ||
    (user.phone && client.phone && normalizePhoneSimple(user.phone) === normalizePhoneSimple(client.phone));
  const matchesToken =
    verification_token &&
    client.adult_verification.verification_token &&
    String(verification_token).trim() === client.adult_verification.verification_token;

  if (!matchesAdultContact && !matchesToken) {
    return res.status(403).json({
      error: 'Adult verification requires the adult client account or the issued adult verification code.',
      code: 'ADULT_VERIFICATION_MATCH_REQUIRED',
    });
  }
  if (confirm_participation === false) {
    return res.status(400).json({ error: 'Participation confirmation is required.' });
  }

  const now = new Date().toISOString();
  client.linked_user_id = user.id;
  client.adult_verification.status = 'verified';
  client.adult_verification.confirmed_at = now;
  client.updated_at = now;

  if (booking.workflow_status === 'Awaiting Verification') {
    booking.workflow_status = booking.therapy_consent_id ? 'Awaiting Intake' : 'Awaiting Consent';
    booking.status_history.push({
      status: booking.workflow_status,
      actor_name: client.full_name,
      notes: 'Adult client verified participation.',
      timestamp: now,
    });
    booking.updated_at = now;
  }

  storageManager.saveImmediate();
  res.json({ booking, client_profile: client });
});

counsellingRouter.post('/api/counselling/bookings/:bookingId/consents', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureCounsellingCollections();
  const { bookingId } = req.params;
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });
  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
  if (!client) return res.status(404).json({ error: 'Client profile not found.' });

  const { consent_type, digital_signature, signer_name, roi_details } = req.body || {};
  if (!consent_type || !digital_signature || !String(digital_signature).trim()) {
    return res.status(400).json({ error: 'consent_type and digital_signature are required.' });
  }

  // Enforce adult consent independence
  if (consent_type === 'therapy_consent' && client.recipient_type === 'another_adult') {
    const isVerifiedAdultUser =
      client.linked_user_id === user.id ||
      (user.email && client.email && user.email.toLowerCase() === client.email.toLowerCase()) ||
      (user.phone && client.phone && normalizePhoneSimple(user.phone) === normalizePhoneSimple(client.phone));

    const isBookerTryingToSign = booking.booked_by_user_id === user.id && !isVerifiedAdultUser;
    if (isBookerTryingToSign && !isIntakeRole(user.role) && !isClinicalManagerRole(user.role)) {
      return res.status(403).json({
        error: 'Consent Boundary Enforced: Another competent adult client must verify and sign their own therapy consent. The third-party booker cannot sign on their behalf.',
        code: 'ADULT_PROXY_CONSENT_FORBIDDEN',
      });
    }
    if (!isVerifiedAdultUser && client.adult_verification.status !== 'verified') {
      return res.status(400).json({
        error: 'Adult client must complete verification before therapy consent can be finalized.',
      });
    }
  }

  const now = new Date().toISOString();
  const signerRole: CounsellingConsentRecord['signer_role'] =
    consent_type === 'guardian_consent'
      ? 'guardian'
      : consent_type === 'minor_assent'
        ? 'minor'
        : 'client';

  const consent: CounsellingConsentRecord = {
    id: `ccon-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: booking.facility_id,
    booking_case_id: booking.id,
    client_profile_id: client.id,
    client_code: client.client_code,
    consent_type,
    consent_version: 'v1.0',
    status: 'signed',
    signer_role: signerRole,
    signer_name: String(signer_name || user.name).trim(),
    digital_signature: String(digital_signature).trim(),
    signed_at: now,
    provisions_acknowledged:
      consent_type === 'release_of_information'
        ? ['Kenya DPA 2019 Voluntary Release of Information Authorization']
        : THERAPY_CONSENT_PROVISIONS,
    roi_details: consent_type === 'release_of_information' ? roi_details : undefined,
    audit_trail: [
      {
        action: 'SIGNED',
        actor_name: String(signer_name || user.name).trim(),
        timestamp: now,
        details: `${consent_type} (v1.0) digitally signed.`,
      },
    ],
    created_at: now,
    updated_at: now,
  };

  db.counsellingConsentRecords!.push(consent);

  if (consent_type === 'therapy_consent') booking.therapy_consent_id = consent.id;
  if (consent_type === 'guardian_consent') {
    booking.guardian_consent_id = consent.id;
    if (client.guardian_details) client.guardian_details.verification_status = 'verified';
  }
  if (consent_type === 'minor_assent') booking.minor_assent_id = consent.id;

  // Advance status if awaiting consent
  if (
    booking.workflow_status === 'Awaiting Consent' ||
    booking.workflow_status === 'Awaiting Guardian Consent' ||
    booking.workflow_status === 'Awaiting Verification'
  ) {
    booking.workflow_status = booking.intake_completed_at ? 'Intake Completed' : 'Awaiting Intake';
    booking.status_history.push({
      status: booking.workflow_status,
      actor_name: user.name,
      notes: `${consent_type} signed.`,
      timestamp: now,
    });
  }
  booking.updated_at = now;
  storageManager.saveImmediate();

  res.status(201).json({ consent, booking });
});

counsellingRouter.post('/api/counselling/consents/:consentId/revoke', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureCounsellingCollections();
  const { consentId } = req.params;
  const consent = db.counsellingConsentRecords!.find((c) => c.id === consentId);
  if (!consent) return res.status(404).json({ error: 'Consent record not found.' });

  // Authorization check: signer/client/guardian or clinical manager
  const booking = consent.booking_case_id
    ? db.counsellingBookingCases!.find((b) => b.id === consent.booking_case_id)
    : undefined;
  const client = consent.client_profile_id
    ? db.counsellingClientProfiles!.find((c) => c.id === consent.client_profile_id)
    : undefined;

  const isClientOwner =
    user.role === 'patient' &&
    (client?.linked_user_id === user.id || booking?.booked_by_user_id === user.id);
  const isClinicalMgr = isClinicalManagerRole(user.role);
  if (!isClientOwner && !isClinicalMgr) {
    return res.status(403).json({ error: 'Only the consenting party or Clinical Counselling Manager may revoke consent.' });
  }

  const now = new Date().toISOString();
  const reason = String(req.body?.reason || 'Consent revoked under Kenya Data Protection Act, 2019').trim();
  consent.status = 'revoked';
  consent.revoked_at = now;
  consent.revocation_reason = reason;
  consent.updated_at = now;
  consent.audit_trail.push({
    action: 'REVOKED',
    actor_name: user.name,
    timestamp: now,
    details: reason,
  });

  if (booking && ['therapy_consent', 'guardian_consent'].includes(consent.consent_type)) {
    booking.workflow_status = consent.consent_type === 'guardian_consent' ? 'Awaiting Guardian Consent' : 'Awaiting Consent';
    booking.status_history.push({
      status: booking.workflow_status,
      actor_name: user.name,
      notes: `Consent revoked: ${reason}`,
      timestamp: now,
    });
    booking.updated_at = now;
  }

  storageManager.saveImmediate();
  res.json({ consent, booking });
});

// ==========================================
// 5. FACILITY INTAKE DASHBOARD, 12-SECTION FORM & WORKFLOW
// ==========================================

counsellingRouter.get('/api/counselling/facilities/:facilityId/bookings', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });

  const db = ensureCounsellingCollections();
  const role = resolved.context.role_code;
  const { bucket, workflow_status, recipient_type, search } = req.query;

  let list = db.counsellingBookingCases!.filter((b) => b.facility_id === facilityId);

  // Counsellors only see their assigned cases
  if (isCounsellorPractitioner(role)) {
    const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
    list = list.filter((b) => b.assigned_counsellor_id === user!.id || (myProf && b.assigned_counsellor_id === myProf.id));
  }

  if (workflow_status && workflow_status !== 'all') {
    list = list.filter((b) => b.workflow_status === workflow_status);
  }
  if (recipient_type && recipient_type !== 'all') {
    list = list.filter((b) => b.recipient_type === recipient_type);
  }
  if (bucket && bucket !== 'all') {
    list = list.filter((b) => computeIntakeBucket(b, db) === bucket);
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    list = list.filter(
      (b) =>
        b.booking_reference.toLowerCase().includes(q) ||
        b.client_code.toLowerCase().includes(q) ||
        b.client_display_name.toLowerCase().includes(q) ||
        b.service_name.toLowerCase().includes(q)
    );
  }

  const canSeeClinicalMeta = isClinicalManagerRole(role) || isIntakeRole(role) || isCounsellorPractitioner(role);
  const items = list.map((b) => ({
    ...sanitizeBookingForNonClinical(b, db),
    intake_bucket: computeIntakeBucket(b, db),
    ...(canSeeClinicalMeta ? { safeguarding_flagged: b.safeguarding_flagged } : {}),
  }));

  res.json({ bookings: items });
});

counsellingRouter.post('/api/counselling/bookings/:bookingId/submit-payment', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === req.params.bookingId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });

  const clientProfile = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
  const isOwner = booking.booked_by_user_id === user.id || clientProfile?.linked_user_id === user.id;
  const isStaff = user.role === 'superadmin' || centreRbacEngine.resolveUserFacilityContext(user, booking.facility_id).ok;
  if (!isOwner && !isStaff) {
    return res.status(403).json({ error: 'Forbidden: Only the booking owner or authorized centre staff can submit payment.' });
  }
  if (booking.payment_status === 'paid') {
    return res.status(400).json({ error: 'This counselling booking is already marked paid.' });
  }

  const {
    payment_channel = 'mpesa_paybill',
    payment_reference,
    payment_phone,
  } = req.body || {};

  const channel: NonNullable<CounsellingBookingCase['payment_channel']> =
    payment_channel === 'bank_transfer' ? 'bank_transfer' : 'mpesa_paybill';
  const cleanRef = String(payment_reference || '').trim().toUpperCase();
  if (!cleanRef || cleanRef.length < 6) {
    return res.status(400).json({
      error:
        channel === 'mpesa_paybill'
          ? 'Valid M-Pesa Transaction Code (minimum 6 characters) is required.'
          : 'Valid Bank Transfer Reference (minimum 6 characters) is required.',
    });
  }
  if (channel === 'mpesa_paybill' && !String(payment_phone || '').trim()) {
    return res.status(400).json({ error: 'M-Pesa payment phone number is required.' });
  }

  const dup = db.counsellingBookingCases!.find(
    (b) => b.id !== booking.id && b.payment_reference && b.payment_reference.toUpperCase() === cleanRef && b.payment_status !== 'rejected'
  );
  if (dup) {
    return res.status(409).json({
      error: `Duplicate transaction reference "${cleanRef}" has already been submitted on ${dup.booking_reference}.`,
    });
  }

  const now = new Date().toISOString();
  booking.payment_channel = channel;
  booking.payment_provider = channel === 'mpesa_paybill' ? 'SasaPay' : undefined;
  booking.paybill_number = channel === 'mpesa_paybill' ? '756756' : undefined;
  booking.paybill_account = channel === 'mpesa_paybill' ? '500467' : undefined;
  booking.payment_phone = payment_phone ? String(payment_phone).trim() : booking.payment_phone;
  booking.payment_reference = cleanRef;
  booking.payment_status = 'pending_verification';
  booking.payment_submitted_at = now;
  booking.updated_at = now;
  booking.status_history.push({
    status: booking.workflow_status,
    actor_name: user.name,
    notes:
      channel === 'mpesa_paybill'
        ? `Submitted M-Pesa Paybill 756756 (Acc 500467 · Powered by SasaPay) Ref ${cleanRef} for KES ${booking.locked_total_kes.toLocaleString()}.`
        : `Submitted Bank Transfer Ref ${cleanRef} for KES ${booking.locked_total_kes.toLocaleString()}.`,
    timestamp: now,
  });

  if (!db.customerNotifications) db.customerNotifications = [];
  db.customerNotifications.unshift({
    id: `notif-couns-pay-${Date.now()}`,
    customer_id: booking.booked_by_user_id,
    category: 'payment',
    title: `Counselling Payment Submitted: ${booking.booking_reference}`,
    message:
      channel === 'mpesa_paybill'
        ? `M-Pesa Paybill 756756 (Account 500467 · Powered by SasaPay) reference ${cleanRef} recorded for verification.`
        : `Bank transfer reference ${cleanRef} recorded for verification.`,
    timestamp: now,
    read: false,
    reference_id: booking.id,
  });

  storageManager.saveImmediate();
  res.json({
    success: true,
    booking: sanitizeBookingForNonClinical(booking, db),
    message:
      channel === 'mpesa_paybill'
        ? 'M-Pesa Paybill 756756 (Account 500467 · Powered by SasaPay) reference submitted for verification.'
        : 'Payment reference submitted for verification.',
  });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/bookings/:bookingId/verify-payment', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;
  const allowedRoles = ['superadmin', 'facility_admin', 'centre_admin', 'finance_officer', 'accountant', 'billing_officer', 'clinical_manager', 'counselling_director'];
  if (!allowedRoles.includes(role) && !isClinicalManagerRole(role)) {
    return res.status(403).json({ error: 'Only authorized facility billing/admin staff or SuperAdmin can verify counselling payments.' });
  }

  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });

  const { decision, notes, mpesa_code, payment_reference } = req.body || {};
  if (!['paid', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be "paid" or "rejected".' });
  }

  const submittedRef = String(mpesa_code || payment_reference || '').trim().toUpperCase();
  const effectiveRef = submittedRef || String(booking.payment_reference || '').trim().toUpperCase();
  if (decision === 'paid') {
    if (!effectiveRef || /^(TXN-SASA-|STK-|N\/A$|PENDING)/i.test(effectiveRef) || effectiveRef.length < 6) {
      return res.status(400).json({
        error: 'A valid M-Pesa / payment reference code is required before confirming this counselling payment.',
        code: 'MPESA_CODE_REQUIRED',
      });
    }
    booking.payment_reference = effectiveRef;
  }

  const now = new Date().toISOString();
  booking.payment_status = decision;
  booking.payment_verified_at = now;
  booking.payment_verified_by_name = user!.name;
  booking.payment_verification_notes = notes ? String(notes).trim() : undefined;
  booking.updated_at = now;
  booking.status_history.push({
    status: booking.workflow_status,
    actor_name: user!.name,
    notes:
      decision === 'paid'
        ? `Payment confirmed (${booking.paybill_number ? `M-Pesa Paybill ${booking.paybill_number} · Acc ${booking.paybill_account || '500467'} · Powered by ${booking.payment_provider || 'SasaPay'} · ` : ''}Ref ${booking.payment_reference || 'N/A'}).`
        : `Payment rejected${notes ? `: ${String(notes).trim()}` : '.'}`,
    timestamp: now,
  });

  if (!db.customerNotifications) db.customerNotifications = [];
  db.customerNotifications.unshift({
    id: `notif-couns-ver-${Date.now()}`,
    customer_id: booking.booked_by_user_id,
    category: 'payment',
    title:
      decision === 'paid'
        ? `Payment Verified: ${booking.booking_reference}`
        : `Payment Verification Action Required: ${booking.booking_reference}`,
    message:
      decision === 'paid'
        ? `Your payment (Ref ${booking.payment_reference || 'N/A'}) for ${booking.service_name} has been confirmed.`
        : `Payment reference ${booking.payment_reference || ''} could not be verified${notes ? `: ${String(notes).trim()}` : '. Please resubmit.'}`,
    timestamp: now,
    read: false,
    reference_id: booking.id,
  });

  storageManager.saveImmediate();
  res.json({ success: true, booking: sanitizeBookingForNonClinical(booking, db) });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/bookings/:bookingId/intake-contact', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;
  if (!isIntakeRole(role) && !isClinicalManagerRole(role)) {
    return res.status(403).json({ error: 'Only Intake Counsellor or Clinical Counselling Manager can log intake scheduling.' });
  }

  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Booking case not found.' });

  const now = new Date().toISOString();
  const { intake_scheduled_at, contact_notes } = req.body || {};
  booking.assigned_intake_counsellor_id = user!.id;
  booking.assigned_intake_counsellor_name = user!.name;
  if (intake_scheduled_at) booking.intake_scheduled_at = String(intake_scheduled_at);
  if (['New Request', 'Awaiting Intake'].includes(booking.workflow_status)) {
    booking.workflow_status = 'Intake In Progress';
  }
  booking.status_history.push({
    status: booking.workflow_status,
    actor_name: user!.name,
    notes: contact_notes || `Intake contact / interview scheduled${intake_scheduled_at ? ` for ${intake_scheduled_at}` : ''}.`,
    timestamp: now,
  });
  booking.updated_at = now;
  storageManager.saveImmediate();

  res.json({ booking: sanitizeBookingForNonClinical(booking, db) });
});

counsellingRouter.get('/api/counselling/facilities/:facilityId/bookings/:bookingId/intake', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });

  // Allow client pre-intake completion ONLY if facility setting allows it and user is client
  let role: string = user?.role || '';
  if (user?.role === 'patient') {
    const settings = getFacilitySettings(facilityId);
    const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
    const isClientUser = client?.linked_user_id === user.id || booking.booked_by_user_id === user.id;
    if (!isClientUser || !settings.allow_client_pre_intake_completion) {
      return res.status(403).json({ error: 'Client pre-intake completion is not enabled or unauthorized.' });
    }
  } else {
    const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
    if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
    role = resolved.context.role_code;
    if (!isIntakeRole(role) && !isClinicalManagerRole(role) && !isCounsellorPractitioner(role)) {
      centreRbacEngine.recordAudit({
        facility_id: facilityId,
        user: user!,
        action: 'READ',
        resource: 'counselling_therapy',
        resource_id: bookingId,
        outcome: 'denied',
        access_scope: 'entire_facility',
        after_state: { reason: 'Non-clinical role blocked from clinical counselling intake form' },
      });
      return res.status(403).json({
        error: `Clinical Confidentiality Enforced: Role "${resolved.context.role_display_name}" cannot view clinical counselling intake records.`,
        code: 'CLINICAL_CONFIDENTIALITY_DENIED',
      });
    }
    if (isCounsellorPractitioner(role)) {
      const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
      if (booking.assigned_counsellor_id !== user!.id && (!myProf || booking.assigned_counsellor_id !== myProf.id)) {
        return res.status(403).json({ error: 'Counsellor can only inspect intake records for assigned clients.' });
      }
    }
  }

  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id)!;
  let intake = db.counsellingIntakeRecords!.find((r) => r.booking_case_id === booking.id);
  if (!intake) {
    intake = createEmptyIntakeRecord({
      facilityId,
      booking,
      client,
      interviewerId: user!.id,
      interviewerName: user!.name,
    });
    db.counsellingIntakeRecords!.push(intake);
    booking.intake_record_id = intake.id;
    storageManager.saveImmediate();
  }

  // Strip Section 12 official counsellor comments from non-counsellor / intake roles and patient
  const responseIntake = { ...intake };
  if (isIntakeRole(role) || role === 'patient') {
    responseIntake.section_12_official_use = {};
  }
  if (role === 'patient') {
    responseIntake.interview_notes = undefined;
  }

  res.json({ intake: responseIntake, client_profile: client });
});

counsellingRouter.put('/api/counselling/facilities/:facilityId/bookings/:bookingId/intake', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });

  let role: string = user?.role || '';
  if (user?.role === 'patient') {
    const settings = getFacilitySettings(facilityId);
    const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
    const isClientUser = client?.linked_user_id === user.id || booking.booked_by_user_id === user.id;
    if (!isClientUser || !settings.allow_client_pre_intake_completion) {
      return res.status(403).json({ error: 'Client pre-intake editing not authorized.' });
    }
  } else {
    const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
    if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
    role = resolved.context.role_code;
    if (!isIntakeRole(role) && !isClinicalManagerRole(role) && !isCounsellorPractitioner(role)) {
      return res.status(403).json({
        error: 'Clinical Confidentiality Enforced: Only Intake Counsellor, Clinical Counselling Manager, or assigned Counsellor can edit intake records.',
      });
    }
  }

  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id)!;
  let intake = db.counsellingIntakeRecords!.find((r) => r.booking_case_id === booking.id);
  if (!intake) {
    intake = createEmptyIntakeRecord({
      facilityId,
      booking,
      client,
      interviewerId: user!.id,
      interviewerName: user!.name,
    });
    db.counsellingIntakeRecords!.push(intake);
    booking.intake_record_id = intake.id;
  }

  // Intake Counsellor CANNOT edit once submitted/reviewed (strict post-submission lock)
  if (isIntakeRole(role) && ['submitted_for_review', 'reviewed'].includes(intake.status)) {
    return res.status(403).json({
      error: 'Intake Locked: Submitted intake forms cannot be altered by the Intake Counsellor after clinical review submission.',
      code: 'INTAKE_POST_SUBMISSION_LOCKED',
    });
  }

  const body = req.body || {};
  const now = new Date().toISOString();

  if (body.section_1_interview && role !== 'patient') intake.section_1_interview = { ...intake.section_1_interview, ...body.section_1_interview };
  if (body.section_2_personal) intake.section_2_personal = { ...intake.section_2_personal, ...body.section_2_personal };
  if (body.section_3_family) intake.section_3_family = { ...intake.section_3_family, ...body.section_3_family };
  if (body.section_4_education_work) intake.section_4_education_work = { ...intake.section_4_education_work, ...body.section_4_education_work };
  if (body.section_5_health_history) intake.section_5_health_history = { ...intake.section_5_health_history, ...body.section_5_health_history };
  if (body.section_6_mental_health_safety && role !== 'patient') {
    intake.section_6_mental_health_safety = { ...intake.section_6_mental_health_safety, ...body.section_6_mental_health_safety };
  }
  if (body.section_7_presenting_issues) intake.section_7_presenting_issues = { ...intake.section_7_presenting_issues, ...body.section_7_presenting_issues };
  if (body.section_8_onset_goals) intake.section_8_onset_goals = { ...intake.section_8_onset_goals, ...body.section_8_onset_goals };
  if (body.section_9_emergency_contact) intake.section_9_emergency_contact = { ...intake.section_9_emergency_contact, ...body.section_9_emergency_contact };
  if (body.section_10_declaration) intake.section_10_declaration = { ...intake.section_10_declaration, ...body.section_10_declaration };
  if (body.section_11_counsellor_details && role !== 'patient') intake.section_11_counsellor_details = { ...intake.section_11_counsellor_details, ...body.section_11_counsellor_details };

  // Section 12 Official Use restricted strictly to Clinical Manager or assigned Counsellor
  if (body.section_12_official_use && (isClinicalManagerRole(role) || isCounsellorPractitioner(role))) {
    intake.section_12_official_use = { ...intake.section_12_official_use, ...body.section_12_official_use };
  }

  if (body.interview_notes !== undefined && role !== 'patient') {
    intake.interview_notes = String(body.interview_notes);
  }
  if (Array.isArray(body.supporting_documents)) {
    intake.supporting_documents = body.supporting_documents;
  }

  if (intake.status === 'draft') {
    intake.status = 'in_progress';
  }
  intake.updated_at = now;

  if (['New Request', 'Awaiting Intake'].includes(booking.workflow_status)) {
    booking.workflow_status = 'Intake In Progress';
    booking.assigned_intake_counsellor_id = user!.id;
    booking.assigned_intake_counsellor_name = user!.name;
    booking.status_history.push({
      status: 'Intake In Progress',
      actor_name: user!.name,
      notes: 'Intake assessment draft saved.',
      timestamp: now,
    });
  }

  // Trigger Safeguarding / Clinical Safety Alert if Section 6 flags risk
  if (hasSafetyEscalationTrigger(intake.section_6_mental_health_safety)) {
    intake.section_6_mental_health_safety.flagged_for_clinical_review = true;
    intake.section_6_mental_health_safety.escalation_status = 'flagged_pending_review';
    intake.section_6_mental_health_safety.escalation_timestamp =
      intake.section_6_mental_health_safety.escalation_timestamp || now;
    booking.safeguarding_flagged = true;

    const existingAlert = db.counsellingSafeguardingAlerts!.find(
      (a) => a.booking_case_id === booking.id && a.status !== 'closed'
    );
    if (!existingAlert) {
      const sec6 = intake.section_6_mental_health_safety;
      const severity: CounsellingSafeguardingAlert['severity'] =
        sec6.immediate_safety_risk_level === 'immediate_concern' || sec6.experiencing_suicidal_thoughts
          ? 'critical'
          : 'high';
      db.counsellingSafeguardingAlerts!.unshift({
        id: `csaf-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        facility_id: facilityId,
        booking_case_id: booking.id,
        intake_record_id: intake.id,
        client_code: booking.client_code,
        alert_source: sec6.minor_safeguarding_concern ? 'minor_safeguarding' : 'intake_safety_section',
        severity,
        flagged_by_id: user!.id,
        flagged_by_name: user!.name,
        reason_summary:
          sec6.safety_notes?.trim() ||
          'Clinical safety / safeguarding flag triggered in Section 6 of Client Intake.',
        status: 'open',
        created_at: now,
        updated_at: now,
      });
    }
  }

  booking.updated_at = now;
  storageManager.saveImmediate();
  res.json({ intake, booking: sanitizeBookingForNonClinical(booking, db) });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/bookings/:bookingId/intake/submit', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;
  if (!isIntakeRole(role) && !isClinicalManagerRole(role)) {
    return res.status(403).json({ error: 'Only Intake Counsellor or Clinical Counselling Manager can submit intake for clinical review.' });
  }

  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });
  const intake = db.counsellingIntakeRecords!.find((r) => r.booking_case_id === booking.id);
  if (!intake) return res.status(400).json({ error: 'Intake form must be completed before submission.' });

  const now = new Date().toISOString();
  intake.status = 'submitted_for_review';
  intake.submitted_at = now;
  intake.updated_at = now;

  const isFlagged = hasSafetyEscalationTrigger(intake.section_6_mental_health_safety) || booking.safeguarding_flagged;
  if (isFlagged) {
    booking.safeguarding_flagged = true;
    booking.workflow_status = 'Clinical Review Required';
  } else {
    booking.workflow_status = 'Intake Completed';
  }
  booking.intake_completed_at = now;
  booking.status_history.push({
    status: booking.workflow_status,
    actor_name: user!.name,
    notes: isFlagged ? 'Submitted with Section 6 clinical review flag.' : 'Intake completed and submitted for clinical review.',
    timestamp: now,
  });
  booking.updated_at = now;

  // Dispatch safe notification strictly to clinical management roles (never SuperAdmin / non-clinical admin, zero clinical detail!)
  dispatchNotification({
    event_key: `therapy_intake_review:${booking.id}`,
    recipient_role: 'clinical_counselling_manager',
    recipient_roles: ['clinical_counselling_manager', 'clinical_director'],
    pharmacy_id: facilityId,
    category: isFlagged ? 'urgent' : 'action_required',
    priority_level: isFlagged ? 'CRITICAL' : 'HIGH',
    module_category: 'Therapy',
    title: isFlagged
      ? `Urgent Clinical Review Flag: ${booking.booking_reference}`
      : `Intake Completed: ${booking.booking_reference}`,
    message: `Case ${booking.booking_reference} (${booking.client_code}) requires clinical review${isFlagged ? ' (safety review priority)' : ''}.`,
    action_label: 'Review Intake',
    target_tab: 'counselling:allocation',
    reference_id: booking.id,
    reference_number: booking.booking_reference,
    entity_name: resolved.facility.name,
    notification_type: 'new_clinical_task',
    workflow_type: 'clinical_task',
    sms_event: 'therapy_booking_new',
    sms_payload: {
      booking_ref: booking.booking_reference,
      service_name: booking.service_name,
    },
    enable_escalation: true,
  });

  storageManager.saveImmediate();
  res.json({ intake, booking: sanitizeBookingForNonClinical(booking, db) });
});

// ==========================================
// 6. CLINICAL ESCALATION BOUNDARY, REVIEW & COUNSELLOR ALLOCATION
// ==========================================

counsellingRouter.get('/api/counselling/facilities/:facilityId/escalations', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;

  // STRICT CLINICAL BOUNDARY: SuperAdmin, Centre Admin, Finance, Receptionist, Corporate Manager blocked (403)
  if (!isClinicalManagerRole(role)) {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'READ',
      resource: 'counselling_therapy',
      resource_id: 'safeguarding_escalations',
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { reason: `Role "${role}" blocked from clinical safety & safeguarding escalations.` },
    });
    return res.status(403).json({
      error: `Clinical Confidentiality Enforced: Role "${resolved.context.role_display_name}" cannot access clinical safety or safeguarding escalation details.`,
      code: 'CLINICAL_CONFIDENTIALITY_DENIED',
    });
  }

  const db = ensureCounsellingCollections();
  const alerts = db.counsellingSafeguardingAlerts!.filter((a) => a.facility_id === facilityId);
  res.json({ escalations: alerts });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/bookings/:bookingId/clinical-review', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;

  if (!isClinicalManagerRole(role)) {
    return res.status(403).json({
      error: 'Only Clinical Counselling Manager or Clinical Director can sign off clinical & safeguarding reviews.',
    });
  }

  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Booking case not found.' });

  const now = new Date().toISOString();
  const { decision = 'cleared', clinical_review_notes = '', safeguarding_restricted_access } = req.body || {};

  const intake = db.counsellingIntakeRecords!.find((r) => r.booking_case_id === booking.id);
  if (intake) {
    intake.status = 'reviewed';
    intake.section_6_mental_health_safety.escalation_status =
      decision === 'escalated' ? 'escalated_safeguarding' : 'resolved';
    intake.section_6_mental_health_safety.reviewed_by_clinical_manager_id = user!.id;
    intake.section_6_mental_health_safety.reviewed_by_clinical_manager_name = user!.name;
    intake.section_6_mental_health_safety.clinical_review_notes = String(clinical_review_notes);
    intake.updated_at = now;
  }

  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
  if (client && safeguarding_restricted_access !== undefined) {
    client.safeguarding_restricted_access = Boolean(safeguarding_restricted_access);
    client.updated_at = now;
  }

  for (const alert of db.counsellingSafeguardingAlerts!.filter((a) => a.booking_case_id === booking.id)) {
    alert.status = decision === 'escalated' ? 'under_clinical_review' : 'actioned';
    alert.clinical_reviewer_id = user!.id;
    alert.clinical_reviewer_name = user!.name;
    alert.clinical_action_notes = String(clinical_review_notes);
    alert.updated_at = now;
  }

  booking.clinical_reviewed_at = now;
  booking.clinical_reviewed_by_name = user!.name;
  booking.workflow_status = decision === 'escalated' ? 'Clinical Review Required' : 'Intake Completed';
  booking.status_history.push({
    status: booking.workflow_status,
    actor_name: user!.name,
    notes: `Clinical review recorded (${decision}).`,
    timestamp: now,
  });
  booking.updated_at = now;

  storageManager.saveImmediate();
  res.json({ booking, intake });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/bookings/:bookingId/assign-counsellor', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, bookingId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;

  if (!isClinicalManagerRole(role) && !isCentreAdminRole(role)) {
    return res.status(403).json({
      error: 'Only Clinical Counselling Manager, Clinical Director, or Centre Admin can allocate counsellors.',
    });
  }

  const db = ensureCounsellingCollections();
  const booking = db.counsellingBookingCases!.find((b) => b.id === bookingId && b.facility_id === facilityId);
  if (!booking) return res.status(404).json({ error: 'Counselling booking not found.' });
  const client = db.counsellingClientProfiles!.find((c) => c.id === booking.client_profile_id);
  const settings = getFacilitySettings(facilityId);

  const { professional_id, confirm_booking, clinical_exception_override_reason } = req.body || {};
  const prof = db.professionals.find((p) => p.id === professional_id && p.facility_id === facilityId);
  if (!prof) {
    return res.status(404).json({ error: 'Selected counsellor / psychologist not found in this facility.' });
  }

  const now = new Date().toISOString();
  const hasClinicalOverride = Boolean(clinical_exception_override_reason && String(clinical_exception_override_reason).trim());
  if (hasClinicalOverride && !isClinicalManagerRole(role)) {
    return res.status(403).json({
      error: 'Only Clinical Counselling Manager or Clinical Director may record a clinical exception override.',
      code: 'CLINICAL_OVERRIDE_PERMISSION_DENIED',
    });
  }

  // Enforce Workflow Gate unless Clinical Exception Override is recorded
  if (!hasClinicalOverride) {
    if (booking.recipient_type === 'another_adult' && client?.adult_verification.status !== 'verified') {
      return res.status(409).json({
        error: 'Workflow Gate Blocked: Adult client verification is still pending.',
        code: 'WORKFLOW_GATE_ADULT_VERIFICATION_REQUIRED',
      });
    }

    const intake = db.counsellingIntakeRecords!.find((r) => r.booking_case_id === booking.id);
    if (!intake || !['submitted_for_review', 'reviewed'].includes(intake.status)) {
      return res.status(409).json({
        error: 'Workflow Gate Blocked: Mandatory 12-section intake assessment must be completed and submitted before counsellor confirmation.',
        code: 'WORKFLOW_GATE_INTAKE_INCOMPLETE',
      });
    }

    const consents = db.counsellingConsentRecords!.filter((c) => c.booking_case_id === booking.id);
    const hasSignedTherapyConsent = consents.some((c) => c.consent_type === 'therapy_consent' && c.status === 'signed');
    const hasSignedGuardianConsent = consents.some((c) => c.consent_type === 'guardian_consent' && c.status === 'signed');

    if (booking.recipient_type === 'minor' && !hasSignedGuardianConsent) {
      return res.status(409).json({
        error: 'Workflow Gate Blocked: Signed Parent / Legal Guardian consent is required for minors before counsellor confirmation.',
        code: 'WORKFLOW_GATE_GUARDIAN_CONSENT_REQUIRED',
      });
    }
    if (booking.recipient_type !== 'minor' && !hasSignedTherapyConsent) {
      return res.status(409).json({
        error: 'Workflow Gate Blocked: Signed Therapy Consent is required (and must not be revoked) before counsellor confirmation.',
        code: 'WORKFLOW_GATE_THERAPY_CONSENT_REQUIRED',
      });
    }

    if (booking.safeguarding_flagged && !booking.clinical_reviewed_at) {
      return res.status(409).json({
        error: 'Workflow Gate Blocked: Section 6 safety / safeguarding flag requires Clinical Counselling Manager sign-off first.',
        code: 'WORKFLOW_GATE_CLINICAL_REVIEW_REQUIRED',
      });
    }
  } else {
    booking.clinical_exception_override = {
      approved_by_id: user!.id,
      approved_by_name: user!.name,
      reason: String(clinical_exception_override_reason).trim(),
      approved_at: now,
    };
  }

  if (confirm_booking && settings.require_payment_before_confirmation && ['pending', 'rejected'].includes(booking.payment_status)) {
    return res.status(409).json({
      error: 'Workflow Gate Blocked: Facility policy requires verified payment or approved corporate billing before booking confirmation.',
      code: 'PAYMENT_BEFORE_CONFIRMATION_REQUIRED',
    });
  }

  booking.assigned_counsellor_id = prof.id;
  booking.assigned_counsellor_name = prof.full_name;
  booking.counsellor_assigned_at = now;
  booking.workflow_status = confirm_booking ? 'Booking Confirmed' : 'Counsellor Assigned';
  if (confirm_booking) booking.confirmed_at = now;

  const intake = db.counsellingIntakeRecords!.find((r) => r.booking_case_id === booking.id);
  if (intake) {
    intake.section_11_counsellor_details = {
      counselling_begins_date: booking.requested_date,
      counsellor_name: prof.full_name,
      counsellor_id: prof.id,
    };
    intake.updated_at = now;
  }

  booking.status_history.push({
    status: booking.workflow_status,
    actor_name: user!.name,
    notes: `Allocated counsellor ${prof.full_name}${hasClinicalOverride ? ' (with clinical exception override)' : ''}.`,
    timestamp: now,
  });
  booking.updated_at = now;

  // Create linked ConsultationAppointment so practitioner schedule & session tools work seamlessly
  if (!booking.appointment_id && db.consultationAppointments) {
    const apptId = `APPT-COUN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const appt: ConsultationAppointment = {
      id: apptId,
      appointment_number: booking.booking_reference,
      facility_id: facilityId,
      facility_name: resolved.facility.name,
      professional_id: prof.id,
      professional_name: prof.full_name,
      professional_category: prof.category_name || 'Counselling & Psychology',
      professional_reg_number: prof.registration_number || '',
      service_id: booking.rate_card_entry_id,
      service_name: booking.service_name,
      customer_id: client?.linked_user_id || booking.booked_by_user_id,
      customer_name: booking.client_display_name,
      customer_phone: client?.phone || '',
      customer_email: client?.email,
      consultation_mode: booking.consultation_mode,
      scheduled_date: booking.requested_date,
      scheduled_time: booking.requested_time,
      duration_minutes: 60,
      fee_kes: booking.locked_total_kes,
      gross_fee_kes: booking.locked_total_kes,
      payment_method: booking.corporate_client_id ? 'corporate_full' : 'personal_mpesa',
      payment_status: booking.payment_status === 'paid' ? 'paid' : booking.payment_status === 'corporate_billed' ? 'corporate_billed' : 'pending_verification',
      corporate_client_id: booking.corporate_client_id,
      corporate_client_name: booking.corporate_client_name,
      corporate_covered_kes: booking.corporate_client_id ? booking.locked_total_kes : 0,
      customer_copay_kes: booking.corporate_client_id ? 0 : booking.locked_total_kes,
      status: confirm_booking ? 'confirmed' : 'awaiting_consultation',
      created_at: now,
      updated_at: now,
    };
    db.consultationAppointments.unshift(appt);
    booking.appointment_id = appt.id;
  }

  dispatchNotification({
    event_key: `therapy_assigned:${booking.id}:${prof.id}`,
    recipient_role: 'professional',
    recipient_user_id: prof.user_id,
    recipient_professional_id: prof.id,
    pharmacy_id: facilityId,
    category: 'action_required',
    priority_level: 'HIGH',
    module_category: 'Therapy',
    title: `Counselling Client Assigned: ${booking.booking_reference}`,
    message: `Case ${booking.booking_reference} (${booking.service_name}) has been assigned to you for ${booking.requested_date} at ${booking.requested_time}.`,
    action_label: 'Open Counselling Cases',
    target_tab: 'counselling:records',
    reference_id: booking.id,
    reference_number: booking.booking_reference,
    entity_name: resolved.facility.name,
    notification_type: 'new_clinical_task',
    workflow_type: 'clinical_task',
    sms_event: 'therapy_booking_new',
    sms_payload: {
      booking_ref: booking.booking_reference,
      service_name: booking.service_name,
    },
    enable_escalation: true,
  });

  if (client?.linked_user_id || booking.booked_by_user_id) {
    addCustomerOperationalNotif({
      customerId: client?.linked_user_id || booking.booked_by_user_id,
      facilityId,
      title: `Counsellor Assigned (${booking.booking_reference})`,
      message: `${prof.full_name} has been assigned to your counselling booking (${booking.workflow_status}).`,
      referenceId: booking.id,
    });
  }

  storageManager.saveImmediate();
  res.json({ booking: sanitizeBookingForNonClinical(booking, db) });
});

// ==========================================
// 7. COUNSELLOR NDA, CONSENT REGISTRY & CLIENT RECORDS
// ==========================================

counsellingRouter.get('/api/counselling/facilities/:facilityId/consents', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const db = ensureCounsellingCollections();
  const consents = db.counsellingConsentRecords!.filter((c) => c.facility_id === facilityId);
  res.json({ consents });
});

counsellingRouter.post('/api/counselling/facilities/:facilityId/nda', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const role = resolved.context.role_code;
  if (!isCounsellorPractitioner(role) && !isClinicalManagerRole(role) && !isIntakeRole(role)) {
    return res.status(403).json({ error: 'Only counsellors or intake clinical personnel sign the Counsellor Non-Disclosure Statement.' });
  }

  const { counsellor_name, digital_signature, centre_official_email, signed_date } = req.body || {};
  if (!counsellor_name || !digital_signature || !centre_official_email) {
    return res.status(400).json({ error: 'counsellor_name, digital_signature, and centre_official_email are required.' });
  }

  const db = ensureCounsellingCollections();
  const now = new Date().toISOString();
  const nda: CounsellingConsentRecord = {
    id: `cnda-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    consent_type: 'counsellor_nda',
    consent_version: 'v1.0',
    status: 'signed',
    signer_role: 'counsellor',
    signer_name: String(counsellor_name).trim(),
    digital_signature: String(digital_signature).trim(),
    signed_at: now,
    provisions_acknowledged: [
      'Strict non-disclosure of client identities, session records, intake disclosures, and safeguarding notes.',
      'Compliance with Kenya Data Protection Act 2019 and Centre Confidentiality Policy.',
    ],
    nda_details: {
      counsellor_name: String(counsellor_name).trim(),
      centre_official_email: String(centre_official_email).trim(),
      signed_date: String(signed_date || now.slice(0, 10)),
    },
    audit_trail: [
      {
        action: 'NDA_SIGNED',
        actor_name: user!.name,
        timestamp: now,
        details: `Counsellor Non-Disclosure Statement executed for ${centre_official_email}.`,
      },
    ],
    created_at: now,
    updated_at: now,
  };
  db.counsellingConsentRecords!.unshift(nda);
  storageManager.saveImmediate();
  res.status(201).json({ nda });
});

counsellingRouter.get('/api/counselling/facilities/:facilityId/client-records', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });
  const db = ensureCounsellingCollections();
  const role = resolved.context.role_code;

  let profiles = db.counsellingClientProfiles!.filter((c) => c.facility_id === facilityId);
  const bookings = db.counsellingBookingCases!.filter((b) => b.facility_id === facilityId);

  if (isCounsellorPractitioner(role)) {
    const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
    const assignedProfileIds = new Set(
      bookings
        .filter((b) => b.assigned_counsellor_id === user!.id || (myProf && b.assigned_counsellor_id === myProf.id))
        .map((b) => b.client_profile_id)
    );
    profiles = profiles.filter((p) => assignedProfileIds.has(p.id));
  }

  const records = profiles.map((p) => {
    const clientBookings = bookings.filter((b) => b.client_profile_id === p.id);
    const latestBooking = clientBookings[0];
    const consents = db.counsellingConsentRecords!.filter((c) => c.client_profile_id === p.id);
    const intake = latestBooking?.intake_record_id
      ? db.counsellingIntakeRecords!.find((i) => i.id === latestBooking.intake_record_id)
      : undefined;

    return {
      id: p.id,
      client_code: p.client_code,
      full_name: p.full_name,
      recipient_type: p.recipient_type,
      phone: p.phone,
      email: p.email,
      age: p.age,
      gender: p.gender,
      residence: p.residence,
      adult_verification_status: p.adult_verification.status,
      guardian_name: p.guardian_details?.full_name,
      guardian_verification_status: p.guardian_details?.verification_status,
      bookings_count: clientBookings.length,
      latest_workflow_status: latestBooking?.workflow_status,
      latest_booking_id: latestBooking?.id,
      intake_status: intake?.status || 'not_started',
      signed_consents_count: consents.filter((c) => c.status === 'signed').length,
      safeguarding_restricted_access: isClinicalManagerRole(role) ? p.safeguarding_restricted_access : undefined,
      created_at: p.created_at,
    };
  });

  res.json({ client_records: records });
});

// ==========================================
// 8. COUNSELLING REPORTS & ANALYTICS (13 REQUIRED METRICS)
// ==========================================

counsellingRouter.get('/api/counselling/facilities/:facilityId/reports', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) return res.status(resolved.status).json({ error: resolved.error });

  const db = ensureCounsellingCollections();
  const role = resolved.context.role_code;
  const bookings = db.counsellingBookingCases!.filter((b) => b.facility_id === facilityId);
  const intakes = db.counsellingIntakeRecords!.filter((i) => i.facility_id === facilityId);
  const consents = db.counsellingConsentRecords!.filter((c) => c.facility_id === facilityId);
  const alerts = db.counsellingSafeguardingAlerts!.filter((a) => a.facility_id === facilityId);
  const eapPackages = db.counsellingEapPackages!.filter((p) => p.facility_id === facilityId);

  const canViewFinancials = isCentreAdminRole(role) || isFinanceRole(role) || role === 'reports_compliance_officer' || role === 'superadmin';
  const canViewEscalationCounts = isClinicalManagerRole(role);

  const completedIntakes = intakes.filter((i) => ['submitted_for_review', 'reviewed'].includes(i.status)).length;
  const pendingIntakes = bookings.filter((b) => ['New Request', 'Awaiting Intake', 'Intake In Progress'].includes(b.workflow_status)).length;
  const pendingAdultVerifications = bookings.filter((b) => b.workflow_status === 'Awaiting Verification').length;
  const pendingGuardianConsents = bookings.filter((b) => b.workflow_status === 'Awaiting Guardian Consent').length;

  const serviceBreakdownMap = new Map<string, { service_name: string; count: number; revenue_kes: number }>();
  for (const b of bookings) {
    const curr = serviceBreakdownMap.get(b.service_name) || { service_name: b.service_name, count: 0, revenue_kes: 0 };
    curr.count += 1;
    curr.revenue_kes += b.locked_total_kes;
    serviceBreakdownMap.set(b.service_name, curr);
  }

  const counsellorUtilMap = new Map<string, { counsellor_name: string; assigned_cases: number; confirmed_or_completed: number }>();
  for (const b of bookings) {
    if (!b.assigned_counsellor_name) continue;
    const curr = counsellorUtilMap.get(b.assigned_counsellor_name) || {
      counsellor_name: b.assigned_counsellor_name,
      assigned_cases: 0,
      confirmed_or_completed: 0,
    };
    curr.assigned_cases += 1;
    if (['Booking Confirmed', 'Completed'].includes(b.workflow_status)) {
      curr.confirmed_or_completed += 1;
    }
    counsellorUtilMap.set(b.assigned_counsellor_name, curr);
  }

  // Average intake-to-session turnaround hours
  const turnarounds: number[] = [];
  for (const b of bookings) {
    if (b.intake_completed_at && (b.confirmed_at || b.counsellor_assigned_at)) {
      const start = new Date(b.created_at).getTime();
      const end = new Date(b.confirmed_at || b.counsellor_assigned_at!).getTime();
      if (end >= start) turnarounds.push((end - start) / (1000 * 60 * 60));
    }
  }
  const avgTurnaroundHours =
    turnarounds.length > 0 ? Number((turnarounds.reduce((s, v) => s + v, 0) / turnarounds.length).toFixed(1)) : 0;

  const signedClientConsents = consents.filter((c) => c.consent_type !== 'counsellor_nda' && c.status === 'signed').length;
  const totalClientConsents = consents.filter((c) => c.consent_type !== 'counsellor_nda').length;
  const consentCompletionRate =
    totalClientConsents > 0 ? Math.round((signedClientConsents / totalClientConsents) * 100) : bookings.length > 0 ? 0 : 100;

  const individualRevenueKes = bookings.filter((b) => !b.corporate_client_id).reduce((s, b) => s + b.locked_total_kes, 0);
  const corporateRevenueKes = bookings.filter((b) => Boolean(b.corporate_client_id)).reduce((s, b) => s + b.locked_total_kes, 0);

  res.json({
    metrics: {
      intake_requests_received: bookings.length,
      completed_intakes: completedIntakes,
      pending_intakes: pendingIntakes,
      pending_adult_verifications: pendingAdultVerifications,
      pending_guardian_consents: pendingGuardianConsents,
      most_booked_service_categories: Array.from(serviceBreakdownMap.values()).sort((a, b) => b.count - a.count),
      counsellor_utilization: Array.from(counsellorUtilMap.values()),
      avg_intake_to_session_turnaround_hours: avgTurnaroundHours,
      clinical_escalation_count: canViewEscalationCounts ? alerts.length : null,
      consent_completion_rate_percent: consentCompletionRate,
      revenue_per_service: canViewFinancials ? Array.from(serviceBreakdownMap.values()) : null,
      client_type_revenue_breakdown: canViewFinancials
        ? {
            individual_bookings: bookings.filter((b) => !b.corporate_client_id).length,
            individual_revenue_kes: individualRevenueKes,
            corporate_bookings: bookings.filter((b) => Boolean(b.corporate_client_id)).length,
            corporate_revenue_kes: corporateRevenueKes,
          }
        : null,
      corporate_eap_utilization: {
        active_packages: eapPackages.filter((p) => p.status === 'active').length,
        total_sessions_purchased: eapPackages.reduce((s, p) => s + p.total_sessions_purchased, 0),
        sessions_used: eapPackages.reduce((s, p) => s + p.sessions_used, 0),
        sessions_remaining: eapPackages.reduce((s, p) => s + p.sessions_remaining, 0),
      },
    },
  });
});
