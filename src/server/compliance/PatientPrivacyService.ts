import crypto from 'crypto';
import { storageManager } from '../storage.ts';
import {
  ConsentTouchpointKey,
  DeletionCertificationRecord,
  MinorGuardianConsentRecord,
  UserConsentRecord,
  UserSession,
} from '../../types/index.ts';

export function calculateAgeYears(dobIso?: string): number | null {
  if (!dobIso) return null;
  const parsed = new Date(dobIso);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - parsed.getUTCFullYear();
  const mDiff = now.getUTCMonth() - parsed.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < parsed.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export const TOUCHPOINT_METADATA: Record<
  ConsentTouchpointKey,
  { title: string; summary: string; controller_label: string; clinical_notice: boolean }
> = {
  registration: {
    title: 'Account & Platform Privacy Notice',
    summary:
      'Klinik Telehealth Limited processes your account profile, login security, and platform fee records as Data Controller. Clinical care data is only processed when you choose a licensed provider.',
    controller_label: 'Klinik Telehealth Limited (Account Controller)',
    clinical_notice: false,
  },
  first_booking: {
    title: 'Consultation Booking & Healthcare Processing Notice',
    summary:
      'Your selected clinic or practitioner is the independent Data Controller for your clinical assessment and medical records. Klinik acts as technical processor hosting the booking and consolidated receipt.',
    controller_label: 'Selected Healthcare Provider (Clinical Controller) & Klinik (Platform)',
    clinical_notice: true,
  },
  first_consultation: {
    title: 'Consultation Session & Audio/Summary Governance Notice',
    summary:
      'Clinical notes or optional audio transcription summaries remain strictly draft-only until reviewed and edited by your clinician. They are never shared with couriers, corporate employers, or external AI training models.',
    controller_label: 'Treating Practitioner / Facility (Controller)',
    clinical_notice: true,
  },
  prescription_upload: {
    title: 'Prescription Upload & Dispensing Privacy Notice',
    summary:
      'Your uploaded prescription is routed exclusively to the single licensed pharmacy you selected for clinical verification and dispensing. Other pharmacies and delivery riders cannot view your prescription.',
    controller_label: 'Selected PPB-Licensed Pharmacy (Controller)',
    clinical_notice: true,
  },
  first_purchase: {
    title: 'OTC Order & Courier Minimisation Notice',
    summary:
      'Only your name, delivery coordinates, order reference, and 6-digit handover OTP are shared with the delivery rider. Itemised clinical or sensitive health details are hidden from couriers.',
    controller_label: 'Supplying Pharmacy & Klinik Logistics Coordination',
    clinical_notice: false,
  },
  first_counselling: {
    title: 'Mental Health & Counselling Enhanced Confidentiality Notice',
    summary:
      'Counselling sessions carry heightened clinical privacy. Corporate employers only receive anonymised billing totals. Minor clients under 18 require verified guardian authorisation or safeguarding clinical/legal review.',
    controller_label: 'Selected Counsellor / Psychologist (Controller)',
    clinical_notice: true,
  },
};

export function getLatestCustomerConsentByType(
  userId: string,
  customerId: string | undefined,
  policyType: UserConsentRecord['policy_type']
): UserConsentRecord | undefined {
  const db = storageManager.getState();
  const matches = (db.userConsents || []).filter(
    (c) =>
      c.policy_type === policyType &&
      (c.user_id === userId || (customerId && (c.customer_id === customerId || c.user_id === customerId)))
  );
  if (matches.length === 0) return undefined;
  return matches.sort((a, b) => new Date(b.accepted_at).getTime() - new Date(a.accepted_at).getTime())[0];
}

export function getCustomerMarketingChannelsState(userId: string, customerId?: string): {
  sms: boolean;
  email: boolean;
  whatsapp: boolean;
  any_opted_in: boolean;
  last_updated_at?: string;
} {
  const latest = getLatestCustomerConsentByType(userId, customerId, 'marketing_communications');
  if (!latest) {
    return { sms: false, email: false, whatsapp: false, any_opted_in: false };
  }
  if (latest.consent_status === 'withdrawn' || !latest.marketing_consent) {
    return {
      sms: false,
      email: false,
      whatsapp: false,
      any_opted_in: false,
      last_updated_at: latest.withdrawn_at || latest.accepted_at,
    };
  }
  const ch = latest.marketing_channels || { sms: true, email: true, whatsapp: true };
  const sms = Boolean(ch.sms);
  const email = Boolean(ch.email);
  const whatsapp = Boolean(ch.whatsapp);
  return {
    sms,
    email,
    whatsapp,
    any_opted_in: sms || email || whatsapp,
    last_updated_at: latest.accepted_at,
  };
}

export function getCustomerResearchConsentState(userId: string, customerId?: string): {
  opted_in: boolean;
  research_scope: 'none' | 'anonymous_aggregate' | 'pseudonymised';
  ai_training_opted_in: boolean;
  last_updated_at?: string;
} {
  const latest = getLatestCustomerConsentByType(userId, customerId, 'research_product_improvement');
  if (!latest || latest.consent_status === 'withdrawn') {
    return {
      opted_in: false,
      research_scope: 'none',
      ai_training_opted_in: false,
      last_updated_at: latest?.withdrawn_at || latest?.accepted_at,
    };
  }
  return {
    opted_in: true,
    research_scope: latest.research_scope || 'anonymous_aggregate',
    ai_training_opted_in: false, // Identifiable health data never opted into unconsented external AI model training
    last_updated_at: latest.accepted_at,
  };
}

export function assertMarketingChannelAllowed(params: {
  user_id: string;
  customer_id?: string;
  channel: 'sms' | 'email' | 'whatsapp';
}): { allowed: boolean; reason?: string } {
  const db = storageManager.getState();
  const user = (db.users || []).find((u) => u.id === params.user_id);
  const profile = (db.customerProfiles || []).find(
    (p) => p.id === params.customer_id || p.user_id === params.user_id
  );
  if (user?.status === 'suspended' || (profile as any)?.account_status === 'closed_by_data_subject') {
    return { allowed: false, reason: 'Account closed or suspended; promotional messaging permanently blocked.' };
  }
  const state = getCustomerMarketingChannelsState(params.user_id, params.customer_id || profile?.id);
  if (!state[params.channel]) {
    return {
      allowed: false,
      reason: `Customer has not opted in or has withdrawn promotional ${params.channel.toUpperCase()} consent.`,
    };
  }
  return { allowed: true };
}

export function updateGranularPatientConsents(params: {
  actor: UserSession;
  customer_id: string;
  marketing_channels?: { sms?: boolean; email?: boolean; whatsapp?: boolean };
  withdraw_all_marketing?: boolean;
  research_consent?: boolean;
  research_scope?: 'none' | 'anonymous_aggregate' | 'pseudonymised';
  withdrawal_reason?: string;
  ip_address?: string;
  user_agent?: string;
}) {
  const db = storageManager.getState();
  db.userConsents ??= [];
  const now = new Date().toISOString();
  const profile = db.customerProfiles?.find((p) => p.id === params.customer_id || p.user_id === params.actor.id);
  const effectiveCustomerId = profile?.id || params.customer_id;

  const ppVer = db.legalDocuments?.find((d) => d.slug === 'patient-consent-policy')?.current_version || '1.0';
  const createdRecords: UserConsentRecord[] = [];

  if (params.withdraw_all_marketing || params.marketing_channels !== undefined) {
    const prev = getCustomerMarketingChannelsState(params.actor.id, effectiveCustomerId);
    const nextChannels = params.withdraw_all_marketing
      ? { sms: false, email: false, whatsapp: false }
      : {
          sms: params.marketing_channels?.sms !== undefined ? Boolean(params.marketing_channels.sms) : prev.sms,
          email: params.marketing_channels?.email !== undefined ? Boolean(params.marketing_channels.email) : prev.email,
          whatsapp:
            params.marketing_channels?.whatsapp !== undefined ? Boolean(params.marketing_channels.whatsapp) : prev.whatsapp,
        };
    const anyOn = nextChannels.sms || nextChannels.email || nextChannels.whatsapp;
    const rec: UserConsentRecord = {
      id: `consent-mkt-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      user_id: params.actor.id,
      customer_id: effectiveCustomerId,
      user_name: params.actor.name,
      user_email: params.actor.email,
      user_phone: params.actor.phone,
      policy_type: 'marketing_communications',
      policy_version: ppVer,
      consent_purpose: `Granular Marketing Preferences (SMS:${nextChannels.sms}, Email:${nextChannels.email}, WhatsApp:${nextChannels.whatsapp})`,
      consent_status: anyOn ? 'granted' : 'withdrawn',
      marketing_consent: anyOn,
      marketing_channels: nextChannels,
      touchpoint: 'profile',
      source: 'profile',
      ip_address: params.ip_address,
      user_agent: params.user_agent,
      accepted_at: now,
      withdrawn_at: anyOn ? undefined : now,
      withdrawal_reason: anyOn ? undefined : params.withdrawal_reason || 'Withdrawn by patient in Privacy & Data Rights',
    };
    db.userConsents.unshift(rec);
    createdRecords.push(rec);

    // Sync legacy PatientRecord mirror
    const pt = db.patients?.find((p) => p.id === effectiveCustomerId);
    if (pt && pt.consent) {
      (pt.consent as any).marketing_consent = anyOn;
      (pt.consent as any).sms_consent = nextChannels.sms;
      (pt.consent as any).email_marketing_consent = nextChannels.email;
      (pt.consent as any).whatsapp_consent = nextChannels.whatsapp;
    }
  }

  if (params.research_consent !== undefined || params.research_scope !== undefined) {
    const scope =
      params.research_consent === false || params.research_scope === 'none'
        ? 'none'
        : params.research_scope || 'anonymous_aggregate';
    const granted = scope !== 'none';
    const rec: UserConsentRecord = {
      id: `consent-res-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      user_id: params.actor.id,
      customer_id: effectiveCustomerId,
      user_name: params.actor.name,
      user_email: params.actor.email,
      user_phone: params.actor.phone,
      policy_type: 'research_product_improvement',
      policy_version: ppVer,
      consent_purpose: granted
        ? `Optional Research & Product Improvement (${scope}; zero external AI model training on identifiable health data)`
        : 'Withdrew Research & Product Improvement consent',
      consent_status: granted ? 'granted' : 'withdrawn',
      marketing_consent: false,
      research_scope: scope,
      ai_training_opted_in: false,
      touchpoint: 'profile',
      source: 'profile',
      ip_address: params.ip_address,
      user_agent: params.user_agent,
      accepted_at: now,
      withdrawn_at: granted ? undefined : now,
      withdrawal_reason: granted ? undefined : params.withdrawal_reason || 'Withdrawn by patient',
    };
    db.userConsents.unshift(rec);
    createdRecords.push(rec);
  }

  db.auditLogs.unshift({
    id: `audit-priv-pref-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'PATIENT_CONSENT_PREFERENCES_UPDATED',
    severity: 'info',
    details: `Updated consent preferences (${createdRecords.map((r) => `${r.policy_type}:${r.consent_status}`).join(', ')}).`,
    timestamp: now,
    ip_address: params.ip_address || '127.0.0.1',
  });

  storageManager.saveImmediate();
  return {
    marketing: getCustomerMarketingChannelsState(params.actor.id, effectiveCustomerId),
    research: getCustomerResearchConsentState(params.actor.id, effectiveCustomerId),
    created: createdRecords,
  };
}

export function createOrUpdateMinorGuardianConsent(params: {
  minor_user_id?: string;
  minor_customer_id?: string;
  minor_name: string;
  minor_dob: string;
  guardian_user_id?: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
  guardian_email?: string;
  guardian_id_number_last4?: string;
  service_context: MinorGuardianConsentRecord['service_context'];
  facility_id?: string;
  practitioner_id?: string;
  escalate_clinical_legal_review?: boolean;
  escalation_reason?: string;
}): MinorGuardianConsentRecord {
  const db = storageManager.getState();
  db.minorGuardianConsents ??= [];
  const now = new Date().toISOString();
  const age = calculateAgeYears(params.minor_dob) ?? 17;
  const requiresReview =
    Boolean(params.escalate_clinical_legal_review) ||
    params.service_context === 'counselling' ||
    !params.guardian_name?.trim() ||
    !params.guardian_phone?.trim();

  const rec: MinorGuardianConsentRecord = {
    id: `minor-consent-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    minor_reference_code: `MIN-${new Date().getFullYear()}-${String(db.minorGuardianConsents.length + 1).padStart(4, '0')}`,
    minor_user_id: params.minor_user_id,
    minor_customer_id: params.minor_customer_id,
    minor_name: params.minor_name.trim(),
    minor_dob: params.minor_dob,
    minor_age_years: age,
    guardian_user_id: params.guardian_user_id,
    guardian_name: (params.guardian_name || 'Pending Guardian Verification').trim(),
    guardian_relationship: params.guardian_relationship || 'Parent / Lawful Guardian',
    guardian_phone: (params.guardian_phone || '').trim(),
    guardian_email: params.guardian_email?.trim().toLowerCase(),
    guardian_id_number_last4: params.guardian_id_number_last4?.trim(),
    service_context: params.service_context,
    facility_id: params.facility_id,
    practitioner_id: params.practitioner_id,
    consent_status: requiresReview ? 'pending_clinical_legal_review' : 'granted_by_guardian',
    requires_clinical_legal_review: requiresReview,
    clinical_legal_review_reason: requiresReview
      ? params.escalation_reason ||
        (params.service_context === 'counselling'
          ? 'Adolescent/minor mental health & counselling safeguarding check (DPA 2019 s.33).'
          : 'Guardian verification required by Clinical & Legal Review Queue.')
      : undefined,
    exclude_from_corporate_reporting: true,
    counselling_safeguard_note:
      params.service_context === 'counselling'
        ? 'Strictly excluded from corporate/employer reports; minor mental health protection active.'
        : undefined,
    granted_at: now,
    created_at: now,
    updated_at: now,
  };

  db.minorGuardianConsents.unshift(rec);

  if (requiresReview) {
    db.complianceNotifications ??= [];
    db.complianceNotifications.unshift({
      id: `cnotif-min-${Date.now()}`,
      recipient_role: 'superadmin',
      category: 'privacy_request',
      severity: 'warning',
      title: `Minor Consent Clinical/Legal Review Required (${rec.minor_reference_code})`,
      message: `Minor patient (${rec.minor_age_years} yrs, context: ${rec.service_context}) queued for guardian & safeguarding review.`,
      reference_id: rec.id,
      is_read: false,
      created_at: now,
    });
  }

  storageManager.saveImmediate();
  return rec;
}

export function compilePatientPersonalDataExport(actor: UserSession, customerId: string) {
  const db = storageManager.getState();
  const profile = (db.customerProfiles || []).find(
    (p) => p.id === customerId || p.user_id === actor.id
  );
  const effectiveCustId = profile?.id || customerId;
  const userIds = new Set([actor.id, effectiveCustId, ...(profile?.user_id ? [profile.user_id] : [])]);

  const dependants = (db.customerDependants || []).filter((d) => userIds.has(d.customer_id));
  const minorGuardianConsents = (db.minorGuardianConsents || []).filter(
    (m) =>
      (m.minor_customer_id && userIds.has(m.minor_customer_id)) ||
      (m.guardian_user_id && userIds.has(m.guardian_user_id)) ||
      (m.minor_user_id && userIds.has(m.minor_user_id))
  );
  const consentRecords = (db.userConsents || []).filter(
    (c) => userIds.has(c.user_id) || (c.customer_id && userIds.has(c.customer_id))
  );
  const touchpoints = (db.consentTouchpoints || []).filter(
    (t) => userIds.has(t.user_id) || userIds.has(t.customer_id)
  );
  const uploads = (db.prescriptionUploads || [])
    .filter((p) => userIds.has(p.customer_id))
    .map((p) => ({
      id: p.id,
      pharmacy_id: p.pharmacy_id,
      pharmacy_name: p.pharmacy_name,
      file_name: p.file_name,
      status: p.status,
      delivery_type: p.delivery_type,
      created_at: p.created_at,
    }));
  const rxRecords = (db.consultationPrescriptions || []).filter((r) => userIds.has(r.patient_id));
  const consultations = (db.consultationAppointments || [])
    .filter((a) => userIds.has(a.customer_id))
    .map((a) => ({
      id: a.id,
      appointment_number: a.appointment_number,
      facility_name: a.facility_name,
      professional_name: a.professional_name,
      scheduled_date: a.scheduled_date,
      consultation_mode: a.consultation_mode,
      status: a.status,
      created_at: a.created_at,
    }));
  const orders = (db.customerOrders || []).filter((o) => userIds.has(o.customer_id));
  const bookingReceipts = (db.bookingReceipts || []).filter((r) => userIds.has(r.patient_id));
  const privacyRequests = (db.privacyRequests || []).filter(
    (r) => userIds.has(r.user_id) || (r.customer_id && userIds.has(r.customer_id))
  );

  return {
    export_standard: 'Kenya Data Protection Act, 2019 — Section 26(b) & Section 38 Portability Bundle',
    exported_at: new Date().toISOString(),
    data_controllers: [
      {
        entity: 'Klinik Telehealth Limited',
        scope: 'AfyaConnect Account, Security Audit, Platform Service Fee Billing & Consent Ledger',
      },
      {
        entity: 'Selected Licensed Healthcare Providers / Pharmacies',
        scope: 'Clinical Consultations, Diagnoses, Prescriptions & Dispensing Records',
      },
    ],
    account_profile: profile
      ? {
          id: profile.id,
          user_id: profile.user_id,
          name: profile.name,
          phone: profile.phone,
          email: profile.email,
          dob: profile.dob,
          gender: profile.gender,
          county: profile.county,
          town_estate: profile.town_estate,
          address: profile.address,
          allergies: profile.allergies,
          chronic_conditions: profile.chronic_conditions,
          account_status: (profile as any).account_status || 'active',
          created_at: profile.created_at,
        }
      : { id: effectiveCustId, name: actor.name, phone: actor.phone, email: actor.email },
    dependants,
    minor_guardian_consents: minorGuardianConsents,
    consent_preferences: {
      marketing: getCustomerMarketingChannelsState(actor.id, effectiveCustId),
      research: getCustomerResearchConsentState(actor.id, effectiveCustId),
    },
    consent_records: consentRecords,
    touchpoint_notices_acknowledged: touchpoints,
    prescriptions_uploaded: uploads,
    consultation_prescriptions: rxRecords,
    consultations,
    orders,
    booking_receipts: bookingReceipts,
    privacy_requests: privacyRequests,
  };
}

export function closePatientAccountWithStatutoryRetention(params: {
  actor: UserSession;
  customerId: string;
  reason?: string;
  ip_address?: string;
}) {
  const db = storageManager.getState();
  const now = new Date().toISOString();
  const profile = (db.customerProfiles || []).find(
    (p) => p.id === params.customerId || p.user_id === params.actor.id
  );
  const effectiveCustId = profile?.id || params.customerId;

  // 1. Close account login & revoke marketing immediately
  const user = (db.users || []).find((u) => u.id === params.actor.id);
  if (user) {
    user.status = 'suspended';
    (user as any).account_closed_at = now;
    (user as any).account_closure_reason = params.reason || 'Closed by Data Subject request (DPA 2019 s.40)';
  }
  if (profile) {
    (profile as any).account_status = 'closed_by_data_subject';
    (profile as any).closed_at = now;
    profile.updated_at = now;
  }

  // Withdraw all marketing & research consents immediately
  updateGranularPatientConsents({
    actor: params.actor,
    customer_id: effectiveCustId,
    withdraw_all_marketing: true,
    research_consent: false,
    withdrawal_reason: 'Account closed by Data Subject',
    ip_address: params.ip_address,
  });

  // 2. Lock statutory clinical & tax records (do NOT unlawfully delete prescriptions, clinical notes, or eTIMS invoices)
  let clinicalRetainedCount = 0;
  let taxRetainedCount = 0;

  for (const rx of db.prescriptions || []) {
    if (rx.patient_id === effectiveCustId) {
      (rx as any).statutory_retention_locked = true;
      clinicalRetainedCount += 1;
    }
  }
  for (const up of db.prescriptionUploads || []) {
    if (up.customer_id === effectiveCustId) {
      (up as any).statutory_retention_locked = true;
      clinicalRetainedCount += 1;
    }
  }
  for (const ap of db.consultationAppointments || []) {
    if (ap.customer_id === effectiveCustId) {
      (ap as any).statutory_retention_locked = true;
      clinicalRetainedCount += 1;
    }
  }
  for (const rec of db.bookingReceipts || []) {
    if (rec.patient_id === effectiveCustId) {
      (rec as any).statutory_retention_locked = true;
      taxRetainedCount += 1;
    }
  }
  for (const inv of db.sellerTaxInvoices || []) {
    if ((inv as any).patient_id === effectiveCustId || inv.bill_to_name === profile?.name) {
      (inv as any).statutory_retention_locked = true;
      taxRetainedCount += 1;
    }
  }

  // 3. Record Privacy Request & Deletion Certification
  db.privacyRequests ??= [];
  const dsrCode = `DSR-DEL-${new Date().getFullYear()}-${String(db.privacyRequests.length + 1).padStart(4, '0')}`;
  db.privacyRequests.unshift({
    id: `priv-close-${Date.now()}`,
    request_code: dsrCode,
    user_id: params.actor.id,
    customer_id: effectiveCustId,
    requester_name: params.actor.name,
    requester_email: params.actor.email,
    requester_phone: params.actor.phone,
    request_type: 'delete_data',
    details: params.reason || 'Self-service account closure & erasure request',
    identity_verified: true,
    identity_verified_by: 'Authenticated Session Self-Service',
    identity_verified_at: now,
    status: 'PARTIALLY_FULFILLED',
    lawful_retention_basis:
      'Account login & marketing disabled immediately. Existing clinical/prescription records and eTIMS tax invoices locked under Health Act 2017, Pharmacy & Poisons Act Cap. 244, and Kenya Tax Procedures Act.',
    response_summary: `Platform account closed. ${clinicalRetainedCount} clinical/prescription records and ${taxRetainedCount} financial/tax records remain locked under statutory retention.`,
    due_date: now,
    completed_at: now,
    created_at: now,
    updated_at: now,
  });

  db.deletionCertificates ??= [];
  const certNumber = `DEL-CERT-${new Date().getFullYear()}-${String(db.deletionCertificates.length + 1).padStart(4, '0')}`;
  const backupPurgeAt = new Date(Date.now() + 90 * 86400000).toISOString();
  const cert: DeletionCertificationRecord = {
    id: `delcert-${Date.now()}`,
    certificate_number: certNumber,
    category_code: 'CAT-07-ACCOUNT-LOGS',
    target_record_type: 'customer_account',
    target_record_id: effectiveCustId,
    subject_id: effectiveCustId,
    subject_name: params.actor.name,
    action_taken: 'account_closed_clinical_retained',
    retention_rule_applied: 'CAT-01 / CAT-02 / CAT-06 Statutory Retention Lock Applied on Account Closure',
    backup_purge_due_at: backupPurgeAt,
    executed_by_id: params.actor.id,
    executed_by_name: params.actor.name,
    executed_at: now,
    integrity_hash: crypto
      .createHash('sha256')
      .update(`${certNumber}:${effectiveCustId}:${now}`)
      .digest('hex')
      .slice(0, 32),
    notes: `Login closed & marketing disabled. Preserved ${clinicalRetainedCount} clinical/prescription records & ${taxRetainedCount} eTIMS/tax records per statutory law.`,
  };
  db.deletionCertificates.unshift(cert);

  db.auditLogs.unshift({
    id: `audit-acct-close-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'ACCOUNT_CLOSED_BY_DATA_SUBJECT',
    severity: 'warning',
    details: `${certNumber}: Account closed by patient. Clinical records locked (${clinicalRetainedCount}), tax records locked (${taxRetainedCount}).`,
    timestamp: now,
    ip_address: params.ip_address || '127.0.0.1',
  });

  storageManager.saveImmediate();
  return {
    success: true,
    account_status: 'closed_by_data_subject',
    dsr_reference: dsrCode,
    deletion_certificate: cert,
    retained_summary: {
      clinical_records_locked: clinicalRetainedCount,
      tax_records_locked: taxRetainedCount,
    },
  };
}
