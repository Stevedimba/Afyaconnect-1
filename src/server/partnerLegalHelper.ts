import crypto from 'crypto';
import { Request } from 'express';
import {
  PartnerAcceptanceRecord,
  UserConsentRecord,
} from '../types/index.ts';
import {
  FACILITY_PARTNER_TERMS_PDF_URL,
  FACILITY_PRIVACY_POLICY_PDF_URL,
} from '../data/defaultLegalPolicies.ts';
import { storageManager } from './storage.ts';

export interface PartnerAcceptanceInput {
  terms_accepted?: boolean;
  privacy_accepted?: boolean;
  schedule1_facility_category?: string;
  authorised_representative?: string;
  designation?: string;
  official_email?: string;
  electronic_signature?: string;
  declarations_confirmed?: {
    authorised_to_represent?: boolean;
    accurate_documents_supplied?: boolean;
    licences_held_or_obtained_before_activation?: boolean;
    read_understood_partner_terms?: boolean;
    agrees_category_obligations?: boolean;
    acknowledges_privacy_and_dpa?: boolean;
  };
}

export function validatePartnerAcceptanceInput(
  input: PartnerAcceptanceInput | undefined
): { valid: true; data: PartnerAcceptanceInput } | { valid: false; error: string } {
  if (!input || typeof input !== 'object') {
    return {
      valid: false,
      error:
        'LEGAL ACCEPTANCE REQUIRED: You must review and electronically accept both the AfyaConnect Facility & Pharmacy Partner Terms of Service (v1.0) and the Facility Privacy Policy & Data Protection Notice (v1.0) under Schedule 3 before submitting your application.',
    };
  }

  if (input.terms_accepted !== true) {
    return {
      valid: false,
      error:
        'Schedule 3 Partner Acceptance Required: You must read and accept the AfyaConnect Facility & Pharmacy Partner Terms of Service.',
    };
  }

  if (input.privacy_accepted !== true) {
    return {
      valid: false,
      error:
        'Privacy & Data Protection Acceptance Required: You must read and accept the AfyaConnect Facility Privacy Policy and Data Protection Notice (Kenya DPA 2019).',
    };
  }

  const representative = String(input.authorised_representative || '').trim();
  const designation = String(input.designation || '').trim();
  const signature = String(input.electronic_signature || '').trim();

  if (representative.length < 2) {
    return {
      valid: false,
      error: 'Schedule 3 Partner Acceptance requires the Authorised Representative full legal name.',
    };
  }

  if (designation.length < 2) {
    return {
      valid: false,
      error: 'Schedule 3 Partner Acceptance requires the Authorised Representative designation / role.',
    };
  }

  if (signature.length < 2) {
    return {
      valid: false,
      error: 'Schedule 3 Partner Acceptance requires a typed Electronic Signature / Acceptance.',
    };
  }

  return { valid: true, data: input };
}

export function buildAndPersistPartnerAcceptance(params: {
  req: Request;
  facilityId: string;
  facilityCode: string;
  facilityLegalName: string;
  registrationNumber: string;
  defaultCategory: string;
  adminUserId: string;
  adminName: string;
  adminEmail: string;
  adminPhone: string;
  subscriptionPackage: string;
  billingCycle: string;
  amountKes: number;
  input: PartnerAcceptanceInput;
}): PartnerAcceptanceRecord {
  const db = storageManager.getState();
  const now = new Date().toISOString();

  const liveTerms = (db.legalDocumentVersions || []).find(
    (v) => v.slug === 'facility-partner-terms' && v.status === 'published'
  );
  const livePrivacy = (db.legalDocumentVersions || []).find(
    (v) => v.slug === 'facility-privacy-policy' && v.status === 'published'
  );

  const termsVersion = liveTerms?.version || '1.0';
  const termsEffectiveDate = liveTerms?.effective_date || '2026-11-20';
  const termsPdfUrl = liveTerms?.pdf_url || FACILITY_PARTNER_TERMS_PDF_URL;

  const privacyVersion = livePrivacy?.version || '1.0';
  const privacyEffectiveDate = livePrivacy?.effective_date || '2026-11-20';
  const privacyPdfUrl = livePrivacy?.pdf_url || FACILITY_PRIVACY_POLICY_PDF_URL;

  const acceptanceRef = `AFYA-ACP-${params.facilityCode}-${Date.now().toString().slice(-6)}`;
  const representative = String(params.input.authorised_representative || params.adminName).trim();
  const designation = String(params.input.designation || 'Authorised Facility Representative').trim();
  const officialEmail = String(params.input.official_email || params.adminEmail).trim().toLowerCase();
  const electronicSignature = String(params.input.electronic_signature || representative).trim();
  const category = String(params.input.schedule1_facility_category || params.defaultCategory).trim();
  const ip =
    params.req.ip ||
    (params.req.headers['x-forwarded-for'] as string) ||
    params.req.socket?.remoteAddress ||
    '127.0.0.1';
  const userAgent = String(params.req.headers['user-agent'] || 'AfyaConnect Web Client').slice(0, 240);

  const integrityPayload = [
    acceptanceRef,
    params.facilityId,
    params.facilityLegalName,
    params.registrationNumber,
    category,
    termsVersion,
    privacyVersion,
    representative,
    designation,
    officialEmail,
    electronicSignature,
    now,
  ].join('|');

  const integrityHash = crypto.createHash('sha256').update(integrityPayload).digest('hex');

  const record: PartnerAcceptanceRecord = {
    acceptance_reference: acceptanceRef,
    facility_legal_name: params.facilityLegalName,
    facility_registration_number: params.registrationNumber,
    schedule1_facility_category: category,
    authorised_representative: representative,
    designation,
    official_email: officialEmail,
    electronic_signature: electronicSignature,
    terms_accepted: true,
    terms_version: termsVersion,
    terms_effective_date: termsEffectiveDate,
    terms_pdf_url: termsPdfUrl,
    privacy_accepted: true,
    privacy_version: privacyVersion,
    privacy_effective_date: privacyEffectiveDate,
    privacy_pdf_url: privacyPdfUrl,
    declarations_confirmed: {
      authorised_to_represent: params.input.declarations_confirmed?.authorised_to_represent ?? true,
      accurate_documents_supplied: params.input.declarations_confirmed?.accurate_documents_supplied ?? true,
      licences_held_or_obtained_before_activation:
        params.input.declarations_confirmed?.licences_held_or_obtained_before_activation ?? true,
      read_understood_partner_terms: params.input.declarations_confirmed?.read_understood_partner_terms ?? true,
      agrees_category_obligations: params.input.declarations_confirmed?.agrees_category_obligations ?? true,
      acknowledges_privacy_and_dpa: params.input.declarations_confirmed?.acknowledges_privacy_and_dpa ?? true,
    },
    schedule2_commercial_summary: {
      subscription_package: params.subscriptionPackage,
      billing_cycle: params.billingCycle,
      amount_kes: Number(params.amountKes || 0),
      platform_commission_note: 'Per approved commercial schedule & platform tariff',
      effective_date: now.slice(0, 10),
    },
    accepted_at: now,
    accepted_ip: ip,
    accepted_user_agent: userAgent,
    klinik_countersignature: 'Klinik Telehealth Limited (AfyaConnect Automated Execution Ledger)',
    integrity_hash: integrityHash,
  };

  if (!db.userConsents) db.userConsents = [];

  const termsConsent: UserConsentRecord = {
    id: `cons-fpt-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    user_id: params.adminUserId,
    user_name: representative,
    user_email: officialEmail,
    user_phone: params.adminPhone,
    policy_type: 'facility_partner_terms',
    policy_version: termsVersion,
    consent_purpose: `Schedule 3 Partner Acceptance (${acceptanceRef}) — ${category} · Signature: ${electronicSignature}`,
    consent_status: 'granted',
    marketing_consent: false,
    source: 'registration',
    order_or_ticket_id: acceptanceRef,
    ip_address: ip,
    user_agent: userAgent,
    accepted_at: now,
  };

  const privacyConsent: UserConsentRecord = {
    id: `cons-fpp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    user_id: params.adminUserId,
    user_name: representative,
    user_email: officialEmail,
    user_phone: params.adminPhone,
    policy_type: 'facility_privacy_policy',
    policy_version: privacyVersion,
    consent_purpose: `Facility Privacy Policy & DPA Acceptance (${acceptanceRef}) — ${category}`,
    consent_status: 'granted',
    marketing_consent: false,
    source: 'registration',
    order_or_ticket_id: acceptanceRef,
    ip_address: ip,
    user_agent: userAgent,
    accepted_at: now,
  };

  db.userConsents.unshift(termsConsent, privacyConsent);

  db.auditLogs.unshift({
    id: `audit-partner-acp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: params.facilityId,
    pharmacy_name: params.facilityLegalName,
    user_id: params.adminUserId,
    user_name: representative,
    user_role: 'admin',
    event: 'CONSENT_GRANTED',
    severity: 'info',
    details: `Executed Schedule 3 Partner Acceptance (${acceptanceRef}) for Facility Terms v${termsVersion} & Facility Privacy Policy v${privacyVersion} [SHA-256: ${integrityHash.slice(0, 16)}...]`,
    timestamp: now,
    ip_address: ip,
  });

  return record;
}
