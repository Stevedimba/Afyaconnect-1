import crypto from 'crypto';
import { storageManager } from '../storage.ts';
import {
  DEFAULT_DATA_RETENTION_RULES,
  DEFAULT_DPIA_RECORDS,
  DEFAULT_OUTSTANDING_LEGAL_DECISIONS,
} from '../../data/defaultDataProtectionConfig.ts';
import {
  DataBreachIncident,
  DataRetentionPolicyRule,
  DeletionCertificationRecord,
  LegalHoldRecord,
  UserSession,
} from '../../types/index.ts';
import { ensureProviderDpasSynced } from './ProviderDPAService.ts';

export function convertPeriodToDays(val: number, unit: 'days' | 'months' | 'years'): number {
  const num = Math.max(1, Number(val) || 1);
  if (unit === 'days') return num;
  if (unit === 'months') return num * 30;
  return num * 365;
}

export function getActiveLegalHoldForTarget(params: {
  target_record_id?: string;
  category_code?: string;
  patient_or_facility_id?: string;
}): LegalHoldRecord | undefined {
  const db = storageManager.getState();
  return (db.legalHolds || []).find(
    (h) =>
      h.status === 'active' &&
      ((params.target_record_id && h.target_record_id === params.target_record_id) ||
        (params.patient_or_facility_id && h.patient_or_facility_id === params.patient_or_facility_id))
  );
}

export function placeLegalHold(params: {
  category_code: string;
  target_record_type: string;
  target_record_id: string;
  patient_or_facility_id?: string;
  reason: string;
  authority_or_case_ref?: string;
  actor: UserSession;
}): LegalHoldRecord {
  const db = storageManager.getState();
  db.legalHolds ??= [];
  const now = new Date().toISOString();
  const hold: LegalHoldRecord = {
    id: `lhold-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    hold_reference: `LHOLD-${new Date().getFullYear()}-${String(db.legalHolds.length + 1).padStart(4, '0')}`,
    category_code: params.category_code,
    target_record_type: params.target_record_type,
    target_record_id: params.target_record_id,
    patient_or_facility_id: params.patient_or_facility_id,
    reason: params.reason.trim(),
    authority_or_case_ref: params.authority_or_case_ref?.trim() || undefined,
    status: 'active',
    placed_by_id: params.actor.id,
    placed_by_name: params.actor.name,
    placed_at: now,
  };
  db.legalHolds.unshift(hold);

  db.auditLogs.unshift({
    id: `audit-lhold-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'LEGAL_HOLD_PLACED',
    severity: 'high',
    details: `${hold.hold_reference}: Placed legal hold on ${hold.target_record_type} (${hold.target_record_id}). Reason: ${hold.reason}`,
    timestamp: now,
    ip_address: '127.0.0.1',
  });

  storageManager.saveImmediate();
  return hold;
}

export function releaseLegalHold(params: {
  holdId: string;
  release_notes?: string;
  actor: UserSession;
}): LegalHoldRecord {
  const db = storageManager.getState();
  const hold = (db.legalHolds || []).find((h) => h.id === params.holdId);
  if (!hold) throw new Error('Legal hold not found.');
  const now = new Date().toISOString();
  hold.status = 'released';
  hold.released_by_id = params.actor.id;
  hold.released_by_name = params.actor.name;
  hold.released_at = now;
  hold.release_notes = params.release_notes || 'Legal hold released by Compliance Officer';

  db.auditLogs.unshift({
    id: `audit-lhold-rel-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'LEGAL_HOLD_RELEASED',
    severity: 'info',
    details: `${hold.hold_reference} released by ${params.actor.name}. Notes: ${hold.release_notes}`,
    timestamp: now,
    ip_address: '127.0.0.1',
  });

  storageManager.saveImmediate();
  return hold;
}

export function executeRecordDeletionWithCertificate(params: {
  category_code: string;
  target_record_type: string;
  target_record_id: string;
  subject_id?: string;
  subject_name?: string;
  action_taken?: DeletionCertificationRecord['action_taken'];
  notes?: string;
  actor: UserSession;
}): { blocked: boolean; statusCode: number; error?: string; hold?: LegalHoldRecord; certificate?: DeletionCertificationRecord } {
  const activeHold = getActiveLegalHoldForTarget({
    target_record_id: params.target_record_id,
    patient_or_facility_id: params.subject_id,
  });
  if (activeHold) {
    return {
      blocked: true,
      statusCode: 409,
      hold: activeHold,
      error: `DELETION BLOCKED BY ACTIVE LEGAL HOLD (${activeHold.hold_reference}): ${activeHold.reason}`,
    };
  }

  const db = storageManager.getState();
  db.dataRetentionRules ??= JSON.parse(JSON.stringify(DEFAULT_DATA_RETENTION_RULES));
  const rule = (db.dataRetentionRules || []).find((r) => r.category_code === params.category_code);
  const backupDays = rule?.backup_expiry_days || 90;
  const now = new Date().toISOString();
  db.deletionCertificates ??= [];
  const certNum = `DEL-CERT-${new Date().getFullYear()}-${String(db.deletionCertificates.length + 1).padStart(4, '0')}`;

  const cert: DeletionCertificationRecord = {
    id: `delcert-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    certificate_number: certNum,
    category_code: params.category_code,
    target_record_type: params.target_record_type,
    target_record_id: params.target_record_id,
    subject_id: params.subject_id,
    subject_name: params.subject_name,
    action_taken: params.action_taken || (rule?.deletion_action === 'anonymise' ? 'anonymised' : 'erased'),
    retention_rule_applied: rule
      ? `${rule.category_code} (${rule.retention_period_value} ${rule.retention_period_unit})`
      : params.category_code,
    backup_purge_due_at: new Date(Date.now() + backupDays * 86400000).toISOString(),
    executed_by_id: params.actor.id,
    executed_by_name: params.actor.name,
    executed_at: now,
    integrity_hash: crypto
      .createHash('sha256')
      .update(`${certNum}:${params.target_record_id}:${now}:${params.actor.id}`)
      .digest('hex')
      .slice(0, 32),
    notes: params.notes || 'Secure disposal executed under AfyaConnect Retention Schedule.',
  };

  db.deletionCertificates.unshift(cert);

  db.auditLogs.unshift({
    id: `audit-delcert-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'DATA_DELETION_CERTIFIED',
    severity: 'info',
    details: `${certNum}: ${cert.action_taken} ${cert.target_record_type} (${cert.target_record_id}) under ${cert.retention_rule_applied}.`,
    timestamp: now,
    ip_address: '127.0.0.1',
  });

  storageManager.saveImmediate();
  return { blocked: false, statusCode: 201, certificate: cert };
}

export function scanRetentionExpiryAlerts(): Array<{
  category_code: string;
  category_name: string;
  expiring_count: number;
  retention_rule: string;
  status: 'alert' | 'nominal';
}> {
  const db = storageManager.getState();
  const rules = db.dataRetentionRules || DEFAULT_DATA_RETENTION_RULES;
  const nowMs = Date.now();

  return rules.map((r) => {
    let expiringCount = 0;
    const cutoffMs = r.retention_days_equivalent * 86400000;
    const alertWindowMs = r.auto_alert_days_before_expiry * 86400000;
    const checkDate = (iso?: string) => {
      if (!iso) return;
      const ageMs = nowMs - new Date(iso).getTime();
      if (ageMs >= Math.max(0, cutoffMs - alertWindowMs)) {
        expiringCount += 1;
      }
    };

    if (r.category_code === 'CAT-05-AUDIO-TRANSCRIPTS') {
      (db.consultationTranscriptNotes || []).forEach((n) => checkDate(n.created_at));
    } else if (r.category_code === 'CAT-07-ACCOUNT-LOGS') {
      (db.auditLogs || []).slice(0, 200).forEach((l) => checkDate(l.timestamp));
    } else if (r.category_code === 'CAT-10-COURIER-DELIVERY') {
      (db.deliveryTasks || []).forEach((d) => checkDate((d as any).created_at || d.delivered_at || d.rated_at));
    }
    return {
      category_code: r.category_code,
      category_name: r.category_name,
      expiring_count: expiringCount,
      retention_rule: `${r.retention_period_value} ${r.retention_period_unit}`,
      status: expiringCount > 0 ? 'alert' : 'nominal',
    };
  });
}

export function reportDataBreachIncident(params: {
  title: string;
  description: string;
  breach_category: DataBreachIncident['breach_category'];
  severity: DataBreachIncident['severity'];
  affected_controller: DataBreachIncident['affected_controller'];
  affected_facility_ids?: string[];
  affected_data_categories?: string[];
  estimated_affected_subjects?: number;
  includes_sensitive_health_data?: boolean;
  includes_minor_data?: boolean;
  patient_notification_required?: boolean;
  discovered_at?: string;
  actor: UserSession;
}): DataBreachIncident {
  const db = storageManager.getState();
  db.dataBreachIncidents ??= [];
  const now = new Date().toISOString();
  const discoveredMs = params.discovered_at ? new Date(params.discovered_at).getTime() : Date.now();
  const baseMs = Number.isNaN(discoveredMs) ? Date.now() : discoveredMs;

  const incident: DataBreachIncident = {
    id: `breach-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    incident_reference: `INC-DPA-${new Date().getFullYear()}-${String(db.dataBreachIncidents.length + 1).padStart(4, '0')}`,
    title: params.title.trim(),
    description: params.description.trim(),
    breach_category: params.breach_category,
    severity: params.severity,
    affected_controller: params.affected_controller,
    affected_facility_ids: params.affected_facility_ids || [],
    affected_data_categories: params.affected_data_categories || ['Personal Data'],
    estimated_affected_subjects: Number(params.estimated_affected_subjects || 0),
    includes_sensitive_health_data: Boolean(params.includes_sensitive_health_data),
    includes_minor_data: Boolean(params.includes_minor_data),
    status: 'detected',
    discovered_at: new Date(baseMs).toISOString(),
    internal_assessment_due_at: new Date(baseMs + 24 * 3600000).toISOString(), // 24h SLA
    provider_notification_due_at: new Date(baseMs + 48 * 3600000).toISOString(), // 48h processor-to-controller SLA
    odpc_notification_due_at: new Date(baseMs + 72 * 3600000).toISOString(), // 72h DPA 2019 s.43 SLA
    patient_notification_required:
      params.patient_notification_required !== undefined
        ? Boolean(params.patient_notification_required)
        : params.severity === 'high' || params.severity === 'critical' || Boolean(params.includes_sensitive_health_data),
    containment_actions: [
      {
        id: `cact-${Date.now()}`,
        action: 'Incident logged and 24h/48h/72h statutory clocks initiated.',
        actor_name: params.actor.name,
        timestamp: now,
      },
    ],
    reported_by_id: params.actor.id,
    reported_by_name: params.actor.name,
    created_at: now,
    updated_at: now,
  };

  db.dataBreachIncidents.unshift(incident);
  db.complianceNotifications ??= [];
  db.complianceNotifications.unshift({
    id: `cnotif-br-${Date.now()}`,
    recipient_role: 'superadmin',
    category: 'privacy_request',
    severity: 'urgent',
    title: `Personal Data Breach Logged: ${incident.incident_reference}`,
    message: `${incident.title} (${incident.severity.toUpperCase()}). 24h Internal Assessment due ${incident.internal_assessment_due_at}; 72h ODPC s.43 due ${incident.odpc_notification_due_at}.`,
    reference_id: incident.id,
    is_read: false,
    created_at: now,
  });

  db.auditLogs.unshift({
    id: `audit-breach-${Date.now()}`,
    pharmacy_id: 'klinik_platform',
    user_id: params.actor.id,
    user_name: params.actor.name,
    user_role: params.actor.role,
    event: 'DATA_BREACH_REPORTED',
    severity: 'critical',
    details: `${incident.incident_reference}: ${incident.title} | Severity: ${incident.severity} | Sensitive health: ${incident.includes_sensitive_health_data}.`,
    timestamp: now,
    ip_address: '127.0.0.1',
  });

  storageManager.saveImmediate();
  return incident;
}

export function buildComplianceDashboardOverview() {
  const db = storageManager.getState();
  const dpas = ensureProviderDpasSynced();
  const subProcessors = db.subProcessors || [];
  const rules: DataRetentionPolicyRule[] = db.dataRetentionRules || DEFAULT_DATA_RETENTION_RULES;
  const holds = (db.legalHolds || []).filter((h) => h.status === 'active');
  const breaches = db.dataBreachIncidents || [];
  const dpias = db.dpiaRecords || DEFAULT_DPIA_RECORDS;
  const decisions = db.outstandingLegalDecisions || DEFAULT_OUTSTANDING_LEGAL_DECISIONS;
  const minorConsents = db.minorGuardianConsents || [];
  const settings = db.complianceSettings;

  const activeDpas = dpas.filter((d) => d.status === 'active').length;
  const restrictedDpas = dpas.filter((d) => d.status !== 'active').length;
  const openDsrs = (db.privacyRequests || []).filter(
    (r) => !['COMPLETED', 'PARTIALLY_FULFILLED', 'REJECTED_STATUTORY_RETENTION'].includes(r.status)
  ).length;
  const openBreaches = breaches.filter((b) => b.status !== 'closed');
  const pendingMinorReviews = minorConsents.filter((m) => m.consent_status === 'pending_clinical_legal_review').length;
  const pendingLegalDecisions = decisions.filter((d) => d.status === 'pending_superadmin_approval').length;
  const pendingSubProcessors = subProcessors.filter(
    (s) => s.is_active && (s.dpa_execution_status === 'pending_dpa_execution' || s.dpa_execution_status === 'cross_border_safeguard_pending')
  ).length;

  const isOdpcVerified =
    settings &&
    settings.odpc_registration_reference &&
    !settings.odpc_registration_reference.includes('[') &&
    !settings.dpo_email.includes('[');

  const indicators = [
    {
      key: 'provider_dpa_coverage',
      label: 'Provider DPA Coverage',
      state: dpas.length === 0 ? 'GREY' : restrictedDpas === 0 ? 'GREEN' : activeDpas > 0 ? 'AMBER' : 'RED',
      value: `${activeDpas} / ${dpas.length} Active`,
      detail: `${restrictedDpas} facility DPAs unsigned/restricted (enforced via 403 gate)`,
    },
    {
      key: 'odpc_dpo_governance',
      label: 'ODPC & DPO Designation',
      state: isOdpcVerified ? 'GREEN' : 'AMBER',
      value: isOdpcVerified ? 'Verified' : 'Pending Verification',
      detail: isOdpcVerified
        ? `DPO: ${settings?.dpo_email} | ODPC: ${settings?.odpc_registration_reference}`
        : 'SuperAdmin must populate verified DPO contact, registered address & ODPC certificate',
    },
    {
      key: 'sub_processor_safeguards',
      label: 'Sub-processor & s.48 Safeguards',
      state: pendingSubProcessors === 0 ? 'GREEN' : 'AMBER',
      value: `${subProcessors.length - pendingSubProcessors} / ${subProcessors.length} Verified`,
      detail: `${pendingSubProcessors} configured integrations awaiting executed vendor DPA / s.48 upload`,
    },
    {
      key: 'breach_sla_readiness',
      label: 'Breach & ODPC 72h SLA Status',
      state: openBreaches.some((b) => b.severity === 'critical' || b.severity === 'high')
        ? 'RED'
        : openBreaches.length > 0
          ? 'AMBER'
          : 'GREEN',
      value: openBreaches.length === 0 ? '0 Open Incidents' : `${openBreaches.length} Open`,
      detail: 'Automated 24h internal, 48h provider & 72h ODPC s.43 clocks active',
    },
    {
      key: 'minor_safeguards',
      label: 'Minor & Counselling Safeguards',
      state: pendingMinorReviews > 0 ? 'AMBER' : 'GREEN',
      value: `${pendingMinorReviews} Pending Review`,
      detail: `${minorConsents.length} minor/guardian records tracked; zero corporate leak protection active`,
    },
    {
      key: 'retention_legal_holds',
      label: 'Retention Matrix & Legal Holds',
      state: holds.length > 0 ? 'AMBER' : 'GREEN',
      value: `${rules.length} Categories · ${holds.length} Holds`,
      detail: `${(db.deletionCertificates || []).length} deletion certificates issued`,
    },
  ];

  return {
    metrics: {
      total_facilities: dpas.length,
      active_dpas: activeDpas,
      restricted_dpas: restrictedDpas,
      open_dsrs: openDsrs,
      open_breaches: openBreaches.length,
      active_legal_holds: holds.length,
      pending_minor_reviews: pendingMinorReviews,
      pending_legal_decisions: pendingLegalDecisions,
      pending_sub_processors: pendingSubProcessors,
      total_dpias: dpias.length,
      high_risk_dpias: dpias.filter((d) => d.risk_level === 'high' && d.status !== 'approved').length,
      retention_alerts: scanRetentionExpiryAlerts().filter((a) => a.status === 'alert').length,
    },
    indicators,
    retention_alerts: scanRetentionExpiryAlerts(),
  };
}
