import crypto from 'crypto';
import { storageManager } from '../storage.ts';
import {
  DEFAULT_PROVIDER_DPA_SECURITY_CONTROLS,
  DEFAULT_SUB_PROCESSORS,
  PROVIDER_DPA_SECTIONS,
} from '../../data/defaultDataProtectionConfig.ts';
import {
  ComplianceNotification,
  PharmacyTenant,
  ProviderDPAAgreement,
  ProviderDPAStatus,
  SubProcessorRecord,
  UserSession,
} from '../../types/index.ts';

function getCurrentDpaVersion(db = storageManager.getState()): string {
  const summary = (db.legalDocuments || []).find((d) => d.slug === 'provider-dpa');
  return summary?.current_version || '1.0';
}

function getCurrentSubProcessorVersion(db = storageManager.getState()): string {
  const summary = (db.legalDocuments || []).find((d) => d.slug === 'sub-processor-register');
  return summary?.current_version || '1.0';
}

export function buildProviderDpaSeedForFacility(
  facility: PharmacyTenant,
  existingPartnerAcceptance?: any
): ProviderDPAAgreement {
  const db = storageManager.getState();
  const dpaVersion = getCurrentDpaVersion(db);
  const subVer = getCurrentSubProcessorVersion(db);
  const now = new Date().toISOString();

  // Only treat as active automatically if facility was already active/verified prior to migration OR partner_acceptance explicitly signed DPA
  const hasPartnerSigned = Boolean(
    existingPartnerAcceptance?.declarations_confirmed?.acknowledges_privacy_and_dpa &&
      existingPartnerAcceptance?.electronic_signature
  );
  const isBaselineActive =
    facility.status === 'active' &&
    facility.approval_status !== 'pending_approval' &&
    facility.approval_status !== 'rejected';

  const status: ProviderDPAStatus = hasPartnerSigned || isBaselineActive ? 'active' : 'unsigned';
  const ref = `DPA-${facility.pharmacy_code || facility.id.toUpperCase()}-V${dpaVersion.replace(/\./g, '_')}`;
  const sig =
    existingPartnerAcceptance?.electronic_signature ||
    (isBaselineActive ? `${facility.administrator_name || facility.superintendent_name} (Legacy Baseline Active)` : undefined);
  const acceptedAt = existingPartnerAcceptance?.accepted_at || (isBaselineActive ? facility.created_at || now : undefined);

  const hashPayload = JSON.stringify({
    ref,
    facility_id: facility.id,
    dpaVersion,
    subVer,
    sig: sig || 'UNSIGNED',
    acceptedAt: acceptedAt || '',
  });

  return {
    id: `dpa-${facility.id}`,
    dpa_reference: ref,
    facility_id: facility.id,
    facility_name: facility.name,
    facility_type: facility.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    provider_legal_name: existingPartnerAcceptance?.facility_legal_name || facility.name,
    provider_registration_number: facility.registration_number,
    provider_licence_number: facility.registration_number,
    provider_kra_pin: (facility as any).kra_pin || undefined,
    provider_odpc_registration: undefined,
    provider_address: facility.address,
    provider_contact_email: facility.email || facility.administrator_email,
    klinik_entity_name: 'Klinik Telehealth Limited',
    dpa_version: dpaVersion,
    status,
    mandatory_clauses_count: PROVIDER_DPA_SECTIONS.length,
    clauses_acknowledged: status === 'active',
    security_controls_checklist: JSON.parse(JSON.stringify(DEFAULT_PROVIDER_DPA_SECURITY_CONTROLS)),
    sub_processor_snapshot_version: subVer,
    cross_border_transfer_basis: 'Section 48 DPA 2019 — Standard Safeguards & Schedule 1 Register',
    accepted_by_user_id: existingPartnerAcceptance ? facility.id : undefined,
    accepted_by_name:
      existingPartnerAcceptance?.authorised_representative ||
      (isBaselineActive ? facility.administrator_name : undefined),
    accepted_by_designation:
      existingPartnerAcceptance?.designation || (isBaselineActive ? 'Facility Administrator' : undefined),
    electronic_signature: sig,
    accepted_at: acceptedAt,
    effective_from: acceptedAt,
    integrity_hash:
      status === 'active'
        ? crypto.createHash('sha256').update(hashPayload).digest('hex').slice(0, 32)
        : undefined,
    pdf_url: `/api/compliance/provider-dpa/${encodeURIComponent(facility.id)}/pdf`,
    created_at: now,
    updated_at: now,
  };
}

export function ensureProviderDpasSynced(): ProviderDPAAgreement[] {
  const db = storageManager.getState();
  db.providerDpaAgreements ??= [];
  if (!db.subProcessors || db.subProcessors.length === 0) {
    db.subProcessors = JSON.parse(JSON.stringify(DEFAULT_SUB_PROCESSORS));
  }
  let changed = false;
  for (const fac of db.pharmacies || []) {
    const existing = db.providerDpaAgreements.find((d) => d.facility_id === fac.id);
    if (!existing) {
      db.providerDpaAgreements.push(buildProviderDpaSeedForFacility(fac, fac.partner_acceptance));
      changed = true;
    } else {
      // Sync live tax profile KRA PIN if available
      const taxProf = (db.providerTaxProfiles || []).find((t) => t.facility_id === fac.id);
      if (taxProf?.kra_pin && existing.provider_kra_pin !== taxProf.kra_pin) {
        existing.provider_kra_pin = taxProf.kra_pin;
        existing.provider_legal_name = taxProf.legal_business_name || existing.provider_legal_name;
        changed = true;
      }
    }
  }
  if (changed) {
    storageManager.scheduleSave();
  }
  return db.providerDpaAgreements;
}

export function getFacilityDpaAgreement(facilityId: string): ProviderDPAAgreement | undefined {
  const list = ensureProviderDpasSynced();
  return list.find((d) => d.facility_id === facilityId);
}

export function assertFacilityHasActiveDPA(facilityId: string): {
  allowed: boolean;
  statusCode: number;
  error?: string;
  dpa_status?: ProviderDPAStatus;
  dpa?: ProviderDPAAgreement;
} {
  if (!facilityId || facilityId === 'all') {
    return { allowed: true, statusCode: 200 };
  }
  const dpa = getFacilityDpaAgreement(facilityId);
  if (!dpa) {
    return {
      allowed: false,
      statusCode: 403,
      dpa_status: 'unsigned',
      error:
        'DATA PROTECTION GATE (403): Facility does not have an executed Provider Data Processing Agreement (DPA) with Klinik Telehealth Limited.',
    };
  }
  if (dpa.status === 'active') {
    if (dpa.expires_at && new Date(dpa.expires_at).getTime() < Date.now()) {
      dpa.status = 'expired';
      dpa.updated_at = new Date().toISOString();
      storageManager.scheduleSave();
    } else {
      return { allowed: true, statusCode: 200, dpa_status: dpa.status, dpa };
    }
  }
  return {
    allowed: false,
    statusCode: 403,
    dpa_status: dpa.status,
    dpa,
    error: `DATA PROTECTION GATE (403): Restricted provider workflow blocked because Provider DPA status is "${dpa.status}". Please review and execute the current Provider DPA v${dpa.dpa_version}.`,
  };
}

export function acceptFacilityDpa(params: {
  facilityId: string;
  actor: UserSession;
  provider_legal_name?: string;
  provider_kra_pin?: string;
  provider_odpc_registration?: string;
  accepted_by_name: string;
  accepted_by_designation: string;
  electronic_signature: string;
  clauses_acknowledged: boolean;
  ip_address?: string;
  user_agent?: string;
}): ProviderDPAAgreement {
  const db = storageManager.getState();
  ensureProviderDpasSynced();
  const fac = db.pharmacies.find((p) => p.id === params.facilityId);
  if (!fac) throw new Error('Facility not found.');

  let dpa = db.providerDpaAgreements!.find((d) => d.facility_id === params.facilityId);
  if (!dpa) {
    dpa = buildProviderDpaSeedForFacility(fac);
    db.providerDpaAgreements!.push(dpa);
  }

  const now = new Date().toISOString();
  const currentVer = getCurrentDpaVersion(db);
  const subVer = getCurrentSubProcessorVersion(db);

  if (params.provider_legal_name?.trim()) dpa.provider_legal_name = params.provider_legal_name.trim();
  if (params.provider_kra_pin !== undefined) dpa.provider_kra_pin = params.provider_kra_pin.trim() || undefined;
  if (params.provider_odpc_registration !== undefined) {
    dpa.provider_odpc_registration = params.provider_odpc_registration.trim() || undefined;
  }

  dpa.dpa_version = currentVer;
  dpa.sub_processor_snapshot_version = subVer;
  dpa.clauses_acknowledged = Boolean(params.clauses_acknowledged);
  dpa.accepted_by_user_id = params.actor.id;
  dpa.accepted_by_name = params.accepted_by_name.trim();
  dpa.accepted_by_designation = params.accepted_by_designation.trim();
  dpa.electronic_signature = params.electronic_signature.trim();
  dpa.accepted_at = now;
  dpa.effective_from = now;
  dpa.expires_at = new Date(Date.now() + 365 * 86400000).toISOString();
  dpa.terminated_at = undefined;
  dpa.termination_reason = undefined;
  dpa.accepted_ip = params.ip_address;
  dpa.accepted_user_agent = params.user_agent;
  dpa.status = 'active';
  dpa.updated_at = now;

  const hashPayload = JSON.stringify({
    dpa_reference: dpa.dpa_reference,
    facility_id: dpa.facility_id,
    dpa_version: dpa.dpa_version,
    sub_processor_snapshot_version: dpa.sub_processor_snapshot_version,
    electronic_signature: dpa.electronic_signature,
    accepted_by_name: dpa.accepted_by_name,
    accepted_at: now,
  });
  dpa.integrity_hash = crypto.createHash('sha256').update(hashPayload).digest('hex');

  // Append immutable consent ledger row
  db.userConsents ??= [];
  db.userConsents.unshift({
    id: `consent-dpa-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    user_id: params.actor.id,
    user_name: params.accepted_by_name.trim(),
    user_email: params.actor.email,
    policy_type: 'provider_dpa',
    policy_version: currentVer,
    consent_purpose: `Provider DPA Execution (${dpa.dpa_reference}) — ${dpa.provider_legal_name}`,
    consent_status: 'granted',
    marketing_consent: false,
    touchpoint: 'facility_onboarding',
    source: 'facility_portal',
    order_or_ticket_id: dpa.facility_id,
    ip_address: params.ip_address,
    user_agent: params.user_agent,
    accepted_at: now,
  });

  db.auditLogs.unshift({
    id: `audit-dpa-${Date.now()}`,
    pharmacy_id: dpa.facility_id,
    user_id: params.actor.id,
    user_name: params.accepted_by_name.trim(),
    user_role: params.actor.role,
    event: 'PROVIDER_DPA_ACCEPTED',
    severity: 'info',
    details: `Executed Provider DPA ${dpa.dpa_reference} v${dpa.dpa_version} with signature "${dpa.electronic_signature}". Hash: ${dpa.integrity_hash.slice(0, 16)}.`,
    timestamp: now,
    ip_address: params.ip_address || '127.0.0.1',
  });

  storageManager.saveImmediate();
  return dpa;
}

export function updateFacilityDpaStatus(params: {
  facilityId: string;
  status: ProviderDPAStatus;
  reason?: string;
  actor: UserSession;
}): ProviderDPAAgreement {
  const db = storageManager.getState();
  ensureProviderDpasSynced();
  const dpa = db.providerDpaAgreements!.find((d) => d.facility_id === params.facilityId);
  if (!dpa) throw new Error('Provider DPA record not found.');

  const now = new Date().toISOString();
  dpa.status = params.status;
  dpa.updated_at = now;
  if (params.status === 'terminated') {
    dpa.terminated_at = now;
    dpa.termination_reason = params.reason || 'Terminated by Compliance Administration';
  }
  if (params.status === 'expired') {
    dpa.expires_at = now;
  }

  db.complianceNotifications ??= [];
  const notif: ComplianceNotification = {
    id: `cnotif-dpa-${Date.now()}`,
    recipient_role: 'pharmacy',
    pharmacy_id: dpa.facility_id,
    category: 'reconsent_required',
    severity: params.status === 'active' ? 'info' : 'urgent',
    title: `Provider DPA Status Updated: ${params.status.toUpperCase()}`,
    message:
      params.status === 'active'
        ? `Provider DPA ${dpa.dpa_reference} is active.`
        : `Restricted clinical/payout workflows are paused because your Provider DPA is "${params.status}". ${params.reason || 'Please review and re-accept the DPA.'}`,
    reference_id: dpa.id,
    is_read: false,
    created_at: now,
  };
  db.complianceNotifications.unshift(notif);

  db.auditLogs.unshift({
    id: `audit-dpa-stat-${Date.now()}`,
    pharmacy_id: dpa.facility_id,
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'PROVIDER_DPA_STATUS_UPDATED',
    severity: params.status === 'active' ? 'info' : 'high',
    details: `Provider DPA status set to ${params.status}. Reason: ${params.reason || 'Compliance update'}.`,
    timestamp: now,
    ip_address: '127.0.0.1',
  });

  storageManager.saveImmediate();
  return dpa;
}

export function propagateSubProcessorChangeToDpas(params: {
  summary: string;
  actor: UserSession;
}): { new_version: string; affected_facilities: number } {
  const db = storageManager.getState();
  const now = new Date().toISOString();
  const summaryDoc = db.legalDocuments?.find((d) => d.slug === 'sub-processor-register');
  const current = summaryDoc?.current_version || '1.0';
  const parts = current.split('.').map((n) => Number(n) || 0);
  const nextVer = `${parts[0] || 1}.${(parts[1] ?? 0) + 1}`;

  if (summaryDoc) {
    summaryDoc.current_version = nextVer;
    summaryDoc.last_updated_date = now.slice(0, 10);
    summaryDoc.updated_at = now;
  }

  ensureProviderDpasSynced();
  let affected = 0;
  db.complianceNotifications ??= [];
  for (const dpa of db.providerDpaAgreements || []) {
    dpa.sub_processor_snapshot_version = nextVer;
    dpa.updated_at = now;
    if (dpa.status === 'active') {
      affected += 1;
      db.complianceNotifications.unshift({
        id: `cnotif-sp-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        recipient_role: 'pharmacy',
        pharmacy_id: dpa.facility_id,
        category: 'policy_update',
        severity: 'warning',
        title: `Schedule 1 Sub-processor Register Updated (v${nextVer})`,
        message: `${params.summary} Review the updated Schedule 1 list in Facility Portal → Data Protection & DPA.`,
        reference_id: dpa.id,
        is_read: false,
        created_at: now,
      });
    }
  }

  db.auditLogs.unshift({
    id: `audit-subproc-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'SUB_PROCESSOR_REGISTER_UPDATED',
    severity: 'info',
    details: `Schedule 1 updated to v${nextVer}: ${params.summary}. Notified ${affected} active facilities.`,
    timestamp: now,
    ip_address: '127.0.0.1',
  });

  storageManager.saveImmediate();
  return { new_version: nextVer, affected_facilities: affected };
}
