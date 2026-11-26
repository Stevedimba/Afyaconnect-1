import express, { Request, Response } from 'express';
import {
  ClientSafetyPlan,
  CounsellingCrisisEscalationConfig,
  CounsellingSosIncident,
  PharmacyTenant,
  SafetyPlanSupportContact,
  SosAuditEntry,
  SosCallLogEntry,
  SosEmergencyDisclosureEntry,
  SosEmergencyOutcomeOption,
  SosEmergencyType,
  SosInterventionEntry,
  SosInterventionOption,
  SosNotificationAttempt,
  SosRiskClassification,
  SuicideRiskAssessment,
  SuicideRiskLevel,
  UserSession,
} from '../types/index.ts';
import { storageManager } from './storage.ts';
import { centreRbacEngine } from './rbac/CentreRbacEngine.ts';
import { dispatchNotification, syncNotificationLifecycle } from './notifications/notificationEngine.ts';
import { communicationRouter } from './communicationProvider.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const counsellingCrisisRouter = express.Router();

const SUICIDE_RISK_RANK: Record<SuicideRiskLevel, number> = {
  'Low concern': 1,
  'Moderate concern': 2,
  'High concern': 3,
  'Imminent danger / emergency': 4,
};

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

function ensureCrisisCollections() {
  const db = centreRbacEngine.ensureRbacCollections();
  if (!db.counsellingCrisisConfigs) db.counsellingCrisisConfigs = [];
  if (!db.counsellingSosIncidents) db.counsellingSosIncidents = [];
  if (!db.suicideRiskAssessments) db.suicideRiskAssessments = [];
  if (!db.clientSafetyPlans) db.clientSafetyPlans = [];
  if (!db.counsellingBookingCases) db.counsellingBookingCases = [];
  if (!db.counsellingClientProfiles) db.counsellingClientProfiles = [];
  if (!db.counsellingIntakeRecords) db.counsellingIntakeRecords = [];
  if (!db.counsellingSafeguardingAlerts) db.counsellingSafeguardingAlerts = [];
  return db;
}

function makeAudit(
  action: string,
  user: UserSession,
  roleLabel: string,
  details: string
): SosAuditEntry {
  return {
    id: `sos-audit-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    action,
    actor_id: user.id,
    actor_name: user.name,
    actor_role: roleLabel,
    timestamp: new Date().toISOString(),
    details,
  };
}

function normalizePhone(p?: string): string {
  return String(p || '').replace(/[\s\-()]/g, '').trim();
}

function resolveUserAccess(reqUser: UserSession | undefined, facilityId: string) {
  if (!reqUser) return { ok: false as const, status: 401, error: 'UNAUTHORIZED' };
  const role = reqUser.role;
  if (
    ['patient', 'courier', 'pharmacist', 'pharmTech', 'corporate_admin', 'finance_officer', 'klinik_internal_staff'].includes(
      role
    )
  ) {
    return {
      ok: false as const,
      status: 403,
      error: 'FORBIDDEN: Role is not authorised to access counselling crisis systems.',
    };
  }
  if (role === 'superadmin' || role === 'klinik_group_ceo') {
    return {
      ok: false as const,
      status: 403,
      error: 'FORBIDDEN: Platform / executive roles must use strictly redacted governance/health endpoints only.',
    };
  }
  const resolved = centreRbacEngine.resolveUserFacilityContext(reqUser, facilityId);
  if (!resolved.ok) {
    return {
      ok: false as const,
      status: resolved.status,
      error: resolved.error || `FORBIDDEN: Cross-facility crisis access denied for ${facilityId}.`,
    };
  }
  return { ok: true as const, user: reqUser, ctx: resolved.context, roleCode: resolved.context.role_code };
}

function getOrCreateCrisisConfig(facilityId: string): CounsellingCrisisEscalationConfig {
  const db = ensureCrisisCollections();
  let config = db.counsellingCrisisConfigs!.find((c) => c.facility_id === facilityId);
  if (config) return config;

  // Auto-discover existing clinical managers/directors in this facility without hardcoding external tenants
  const assignments = (db.facilityUserAssignments || []).filter(
    (a) => a.facility_id === facilityId && a.status === 'active'
  );
  const findStaffByRole = (targetRole: string) => {
    const a = assignments.find((x) => x.role_code === targetRole);
    const u = a
      ? db.users.find((usr) => usr.id === a.user_id)
      : db.users.find((usr) => usr.pharmacy_id === facilityId && usr.role === targetRole);
    return u;
  };

  const primaryMgr =
    findStaffByRole('clinical_counselling_manager') ||
    findStaffByRole('clinical_director') ||
    findStaffByRole('centre_owner');
  const director = findStaffByRole('clinical_director') || primaryMgr;

  config = {
    facility_id: facilityId,
    primary_clinical_manager_user_id: primaryMgr?.id,
    primary_clinical_manager_name: primaryMgr?.name || 'Primary Clinical Manager',
    primary_clinical_manager_phone: primaryMgr?.phone || '+254700000101',
    primary_clinical_manager_email: primaryMgr?.email || '',
    secondary_clinical_manager_user_id: director?.id !== primaryMgr?.id ? director?.id : undefined,
    secondary_clinical_manager_name:
      director && director.id !== primaryMgr?.id ? director.name : 'Secondary On-Call Clinical Manager',
    secondary_clinical_manager_phone: director?.phone || '+254700000102',
    secondary_clinical_manager_email: director?.email || '',
    clinical_governance_officer_user_id: director?.id,
    clinical_governance_officer_name: director?.name || 'Clinical Governance Officer',
    clinical_governance_officer_phone: director?.phone || '+254700000103',
    clinical_governance_officer_email: director?.email || '',
    on_call_emergency_name: 'On-Call Crisis Lead',
    on_call_emergency_phone: director?.phone || '+254700000109',
    escalation_timeout_minutes: 5,
    channels: {
      in_app_enabled: true,
      sms_enabled: true,
      whatsapp_enabled: true,
      email_enabled: true,
      simulate_gateway_failure: false,
    },
    emergency_numbers: {
      sha_ambulance: '922',
      police_primary: '999',
      police_secondary: '112',
    },
    updated_at: new Date().toISOString(),
    updated_by_name: 'System Initialization',
  };
  db.counsellingCrisisConfigs!.push(config);
  storageManager.scheduleSave();
  return config;
}

function isClinicalManagerOrDirector(
  roleCode: string,
  user: UserSession,
  config?: CounsellingCrisisEscalationConfig
): boolean {
  if (['clinical_counselling_manager', 'clinical_director'].includes(roleCode)) return true;
  if (config) {
    if (
      config.primary_clinical_manager_user_id === user.id ||
      config.secondary_clinical_manager_user_id === user.id ||
      config.clinical_governance_officer_user_id === user.id
    ) {
      return true;
    }
  }
  return false;
}

function isGovernanceOfficer(
  roleCode: string,
  user: UserSession,
  config?: CounsellingCrisisEscalationConfig
): boolean {
  if (['clinical_director', 'clinical_counselling_manager'].includes(roleCode)) return true;
  if (config?.clinical_governance_officer_user_id === user.id) return true;
  return false;
}

function isCentreAdminOrOwner(roleCode: string): boolean {
  return ['centre_owner', 'centre_admin', 'admin'].includes(roleCode);
}

function isClinicalPractitionerOrIntake(roleCode: string): boolean {
  return ['professional', 'intake_counsellor', 'intake_officer'].includes(roleCode);
}

function buildTenantCommConfig(facility?: PharmacyTenant) {
  return (
    facility?.communications || {
      voice_enabled: true,
      did_number: '+254 20 790 0000',
      did_provider: 'RP Digital Phone',
      voice_mode: 'shared' as const,
      sms_enabled: true,
      sms_mode: 'shared' as const,
      sms_sender: 'AFYACARE',
      whatsapp_enabled: true,
      whatsapp_number: '+254 700 000 111',
      whatsapp_mode: 'shared' as const,
      status: 'active' as const,
      usage: {
        sms_count: 0,
        whatsapp_count: 0,
        voice_minutes: 0,
        calls_count: 0,
        failed_count: 0,
      },
    }
  );
}

/**
 * Multi-channel notification dispatcher with real SMS fallback and honest failure logging.
 * PRIVACY RULE: External SMS/WhatsApp payloads NEVER contain diagnosis, suicide ideation details, or medical history.
 */
async function dispatchSosNotifications(params: {
  incident: CounsellingSosIncident;
  config: CounsellingCrisisEscalationConfig;
  facility?: PharmacyTenant;
  tier: 'primary' | 'secondary_escalation';
  actor: UserSession;
}): Promise<SosNotificationAttempt[]> {
  const { incident, config, facility, tier, actor } = params;
  const attempts: SosNotificationAttempt[] = [];
  const now = new Date().toISOString();
  const commConfig = buildTenantCommConfig(facility);

  const recipients: Array<{
    roleLabel: string;
    userId?: string;
    name: string;
    phone?: string;
    email?: string;
  }> = [];

  if (tier === 'primary') {
    recipients.push({
      roleLabel: 'clinical_counselling_manager',
      userId: config.primary_clinical_manager_user_id,
      name: config.primary_clinical_manager_name || 'Primary Clinical Manager',
      phone: config.primary_clinical_manager_phone,
      email: config.primary_clinical_manager_email,
    });
    if (
      config.clinical_governance_officer_user_id &&
      config.clinical_governance_officer_user_id !== config.primary_clinical_manager_user_id
    ) {
      recipients.push({
        roleLabel: 'clinical_governance_officer',
        userId: config.clinical_governance_officer_user_id,
        name: config.clinical_governance_officer_name || 'Clinical Governance Officer',
        phone: config.clinical_governance_officer_phone,
        email: config.clinical_governance_officer_email,
      });
    }
  } else {
    recipients.push({
      roleLabel: 'secondary_clinical_manager',
      userId: config.secondary_clinical_manager_user_id,
      name: config.secondary_clinical_manager_name || 'Secondary Clinical Manager',
      phone: config.secondary_clinical_manager_phone,
      email: config.secondary_clinical_manager_email,
    });
    recipients.push({
      roleLabel: 'clinical_governance_officer',
      userId: config.clinical_governance_officer_user_id,
      name: config.clinical_governance_officer_name || 'Clinical Governance Officer',
      phone: config.clinical_governance_officer_phone,
      email: config.clinical_governance_officer_email,
    });
    if (config.on_call_emergency_phone) {
      recipients.push({
        roleLabel: 'on_call_emergency_contact',
        name: config.on_call_emergency_name || 'On-Call Emergency Lead',
        phone: config.on_call_emergency_phone,
      });
    }
  }

  // Operational-only external text (NO clinical / suicide narrative)
  const neutralAlertText =
    tier === 'primary'
      ? `URGENT AFYACONNECT SOS ALERT [${incident.incident_reference}] at ${incident.facility_name}. Priority: ${incident.risk_classification}. Sign into AfyaConnect Emergency SOS & Crisis Centre immediately.`
      : `ESCALATED AFYACONNECT SOS ALERT [${incident.incident_reference}] at ${incident.facility_name}. Unacknowledged past ${config.escalation_timeout_minutes}m SLA. Immediate response required in AfyaConnect.`;

  for (const r of recipients) {
    let inAppDelivered = false;
    // 1. In-App Restricted Urgent Alert
    if (config.channels.in_app_enabled) {
      if (config.channels.simulate_gateway_failure) {
        attempts.push({
          id: `sos-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          channel: 'in_app',
          recipient_role: r.roleLabel,
          recipient_user_id: r.userId,
          recipient_name: r.name,
          status: 'failed',
          fallback_triggered: false,
          retry_count: 0,
          error_message: 'Simulated gateway failure: real-time push dispatcher unavailable.',
          sent_at: now,
        });
      } else {
        dispatchNotification({
          event_key: `sos:${incident.id}:${tier}:${r.userId || r.roleLabel}`,
          recipient_role: 'clinical_counselling_manager',
          recipient_roles: ['clinical_counselling_manager', 'clinical_director'],
          recipient_user_id: r.userId,
          pharmacy_id: incident.facility_id,
          category: 'urgent',
          priority: 'urgent',
          notification_type: 'clinical_sos_alert',
          workflow_type: 'clinical_crisis',
          title:
            tier === 'primary'
              ? `EMERGENCY SOS ALERT · ${incident.incident_reference}`
              : `ESCALATED SOS SLA BREACH · ${incident.incident_reference}`,
          message: `${incident.risk_classification} initiated during ${incident.consultation_mode} session by ${incident.counsellor_name}. Acknowledge and coordinate emergency response immediately.`,
          action_label: 'Open Emergency SOS',
          target_tab: 'counselling:crisis',
          reference_id: incident.id,
          reference_number: incident.incident_reference,
          entity_name: incident.facility_name,
          required_action: 'Acknowledge SOS, confirm client safety, and coordinate emergency intervention.',
          sla_minutes: config.escalation_timeout_minutes,
          actor: { id: actor.id, name: actor.name, role: actor.role },
        });
        inAppDelivered = true;
        attempts.push({
          id: `sos-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          channel: 'in_app',
          recipient_role: r.roleLabel,
          recipient_user_id: r.userId,
          recipient_name: r.name,
          status: 'delivered',
          fallback_triggered: false,
          retry_count: 0,
          provider_ref: `INAPP-${incident.incident_reference}`,
          sent_at: now,
        });
      }
    }

    // 2. WhatsApp channel (if enabled & phone present)
    let whatsappFailed = false;
    if (config.channels.whatsapp_enabled && r.phone) {
      try {
        if (config.channels.simulate_gateway_failure) {
          throw new Error('WhatsApp Business API gateway timeout (simulated failure).');
        }
        const waRes = await communicationRouter.sendWhatsApp(
          { ...commConfig, whatsapp_enabled: true },
          r.phone,
          'afyaconnect_sos_escalation_v1',
          {
            incident_ref: incident.incident_reference,
            facility: incident.facility_name,
            tier,
          }
        );
        attempts.push({
          id: `sos-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          channel: 'whatsapp',
          recipient_role: r.roleLabel,
          recipient_user_id: r.userId,
          recipient_name: r.name,
          recipient_contact: r.phone,
          status: waRes.status === 'failed' || waRes.status === 'rejected' ? 'failed' : 'delivered',
          fallback_triggered: false,
          retry_count: 0,
          provider_ref: waRes.provider_id,
          sent_at: now,
        });
      } catch (err: any) {
        whatsappFailed = true;
        attempts.push({
          id: `sos-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          channel: 'whatsapp',
          recipient_role: r.roleLabel,
          recipient_user_id: r.userId,
          recipient_name: r.name,
          recipient_contact: r.phone,
          status: 'failed',
          fallback_triggered: config.channels.sms_enabled,
          fallback_channel: config.channels.sms_enabled ? 'sms' : undefined,
          retry_count: 0,
          error_message: err?.message || 'WhatsApp dispatch failed.',
          sent_at: now,
        });
      }
    }

    // 3. SMS channel (direct or fallback when WhatsApp/In-App fails)
    const shouldSendSms = Boolean(
      r.phone && (config.channels.sms_enabled || whatsappFailed || !inAppDelivered)
    );
    if (shouldSendSms && r.phone) {
      try {
        if (config.channels.simulate_gateway_failure) {
          throw new Error('SMS gateway unreachable (simulated failure).');
        }
        const smsRes = await communicationRouter.sendSMS(
          { ...commConfig, sms_enabled: true },
          r.phone,
          neutralAlertText
        );
        attempts.push({
          id: `sos-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          channel: 'sms',
          recipient_role: r.roleLabel,
          recipient_user_id: r.userId,
          recipient_name: r.name,
          recipient_contact: r.phone,
          status: smsRes.status === 'failed' || smsRes.status === 'rejected' ? 'failed' : 'delivered',
          fallback_triggered: whatsappFailed || !inAppDelivered,
          retry_count: 0,
          provider_ref: smsRes.provider_id,
          sent_at: now,
        });
      } catch (err: any) {
        attempts.push({
          id: `sos-notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          channel: 'sms',
          recipient_role: r.roleLabel,
          recipient_user_id: r.userId,
          recipient_name: r.name,
          recipient_contact: r.phone,
          status: 'failed',
          fallback_triggered: whatsappFailed || !inAppDelivered,
          retry_count: 0,
          error_message: err?.message || 'SMS dispatch failed.',
          sent_at: now,
        });
      }
    }
  }

  return attempts;
}

/**
 * Evaluate unacknowledged SOS incidents against escalation timeout SLA.
 * Automatically promotes to Secondary Clinical Manager & Clinical Governance Officer.
 */
export async function evaluateSosEscalationsForFacility(facilityId?: string): Promise<void> {
  const db = ensureCrisisCollections();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const systemActor: UserSession = {
    id: 'system-sos-sla',
    name: 'SOS SLA Escalation Monitor',
    email: 'sos-monitor@afyaconnect.internal',
    role: 'clinical_director',
    pharmacy_id: facilityId || '',
    phone: '',
    mfa_enabled: false,
    status: 'active',
  };

  for (const incident of db.counsellingSosIncidents || []) {
    if (facilityId && incident.facility_id !== facilityId) continue;
    if (incident.status !== 'active_unacknowledged' || incident.acknowledged_at || incident.escalated_to_secondary) {
      continue;
    }
    const dueMs = Date.parse(incident.escalation_due_at);
    if (Number.isNaN(dueMs) || nowMs < dueMs) continue;

    const config = getOrCreateCrisisConfig(incident.facility_id);
    const facility = db.pharmacies.find((f) => f.id === incident.facility_id);

    incident.escalated_to_secondary = true;
    incident.escalated_at = nowIso;
    incident.status = 'escalated';
    incident.escalation_reason = `Unacknowledged after ${config.escalation_timeout_minutes} minute(s) — auto-escalated to Secondary Clinical Manager & Clinical Governance Officer.`;
    incident.updated_at = nowIso;

    const escalationAttempts = await dispatchSosNotifications({
      incident,
      config,
      facility,
      tier: 'secondary_escalation',
      actor: systemActor,
    });
    incident.notification_attempts.push(...escalationAttempts);
    incident.has_delivery_failures = incident.notification_attempts.some((a: SosNotificationAttempt) => a.status === 'failed');
    incident.alert_sent = incident.notification_attempts.some((a: SosNotificationAttempt) => a.status === 'delivered');

    incident.audit_trail.push({
      id: `sos-audit-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      action: 'AUTO_ESCALATED_TIMEOUT',
      actor_id: systemActor.id,
      actor_name: systemActor.name,
      actor_role: 'system',
      timestamp: nowIso,
      details: incident.escalation_reason,
    });
    storageManager.scheduleSave();
  }
}

// Background SLA check every 60 seconds
setInterval(() => {
  evaluateSosEscalationsForFacility().catch(() => {});
}, 60 * 1000);

function redactSosIncidentForAdmin(inc: CounsellingSosIncident) {
  return {
    id: inc.id,
    incident_reference: inc.incident_reference,
    facility_id: inc.facility_id,
    facility_name: inc.facility_name,
    status: inc.status,
    risk_classification: inc.risk_classification,
    alert_sent: inc.alert_sent,
    emergency_services_contacted: inc.emergency_services_contacted,
    response_confirmed: inc.response_confirmed,
    escalated_to_secondary: inc.escalated_to_secondary,
    has_delivery_failures: inc.has_delivery_failures,
    triggered_at: inc.triggered_at,
    acknowledged_at: inc.acknowledged_at,
    closed_at: inc.closure?.closed_at,
    notification_attempts: inc.notification_attempts,
    clinical_details_redacted: true,
    redaction_notice: 'Confidential clinical details, client notes, and emergency disclosures are restricted to Clinical Leadership.',
  };
}

// ==========================================
// 1. CRISIS ESCALATION CONFIG & PROTOCOL APPROVAL
// ==========================================

counsellingCrisisRouter.get(
  '/api/counselling/facilities/:facilityId/crisis-config',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const { roleCode, user } = access;
    if (
      !isCentreAdminOrOwner(roleCode) &&
      !isClinicalManagerOrDirector(roleCode, user) &&
      !isClinicalPractitionerOrIntake(roleCode)
    ) {
      return res.status(403).json({ error: 'FORBIDDEN: Role cannot read crisis escalation configuration.' });
    }

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const staffMembers = (db.facilityUserAssignments || [])
      .filter((a) => a.facility_id === req.params.facilityId && a.status === 'active')
      .map((a) => {
        const u = db.users.find((x) => x.id === a.user_id);
        return {
          user_id: a.user_id,
          full_name: u?.name || 'Staff Member',
          email: u?.email || '',
          phone: u?.phone || '',
          role_code: a.role_code,
        };
      });

    return res.json({ config, staff_members: staffMembers });
  }
);

counsellingCrisisRouter.put(
  '/api/counselling/facilities/:facilityId/crisis-config',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const { roleCode, user } = access;
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    if (!isCentreAdminOrOwner(roleCode) && !isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Only Centre Administrator or Clinical Manager/Director may configure SOS escalation settings.',
      });
    }

    const body = req.body || {};
    const timeout = Number(body.escalation_timeout_minutes ?? config.escalation_timeout_minutes);
    if (!Number.isFinite(timeout) || timeout < 1 || timeout > 60) {
      return res.status(400).json({ error: 'Escalation timeout must be between 1 and 60 minutes.' });
    }

    Object.assign(config, {
      primary_clinical_manager_user_id: body.primary_clinical_manager_user_id ?? config.primary_clinical_manager_user_id,
      primary_clinical_manager_name: body.primary_clinical_manager_name ?? config.primary_clinical_manager_name,
      primary_clinical_manager_phone: body.primary_clinical_manager_phone ?? config.primary_clinical_manager_phone,
      primary_clinical_manager_email: body.primary_clinical_manager_email ?? config.primary_clinical_manager_email,
      secondary_clinical_manager_user_id:
        body.secondary_clinical_manager_user_id ?? config.secondary_clinical_manager_user_id,
      secondary_clinical_manager_name: body.secondary_clinical_manager_name ?? config.secondary_clinical_manager_name,
      secondary_clinical_manager_phone: body.secondary_clinical_manager_phone ?? config.secondary_clinical_manager_phone,
      secondary_clinical_manager_email: body.secondary_clinical_manager_email ?? config.secondary_clinical_manager_email,
      clinical_governance_officer_user_id:
        body.clinical_governance_officer_user_id ?? config.clinical_governance_officer_user_id,
      clinical_governance_officer_name: body.clinical_governance_officer_name ?? config.clinical_governance_officer_name,
      clinical_governance_officer_phone:
        body.clinical_governance_officer_phone ?? config.clinical_governance_officer_phone,
      clinical_governance_officer_email:
        body.clinical_governance_officer_email ?? config.clinical_governance_officer_email,
      on_call_emergency_name: body.on_call_emergency_name ?? config.on_call_emergency_name,
      on_call_emergency_phone: body.on_call_emergency_phone ?? config.on_call_emergency_phone,
      escalation_timeout_minutes: timeout,
      channels: body.channels ? { ...config.channels, ...body.channels } : config.channels,
      emergency_numbers: body.emergency_numbers
        ? { ...config.emergency_numbers, ...body.emergency_numbers }
        : config.emergency_numbers,
      updated_at: new Date().toISOString(),
      updated_by_name: user.name,
    });
    storageManager.scheduleSave();
    return res.json({ config });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/crisis-config/approve-protocol',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const { roleCode, user } = access;
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    if (!isGovernanceOfficer(roleCode, user, config)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Only Clinical Governance Officer, Clinical Director, or Clinical Manager may sign off the Suicide & Crisis Protocol.',
      });
    }

    const { protocol_version, governance_notes } = req.body || {};
    config.protocol_approval = {
      approved: true,
      protocol_version: String(protocol_version || 'v1.0-Kenya-Crisis-SOP'),
      approved_by_id: user.id,
      approved_by_name: user.name,
      approved_by_role: roleCode,
      approved_at: new Date().toISOString(),
      governance_notes: governance_notes ? String(governance_notes) : undefined,
    };
    config.updated_at = new Date().toISOString();
    config.updated_by_name = user.name;
    storageManager.scheduleSave();
    return res.json({ config });
  }
);

// ==========================================
// 2. EMERGENCY SOS TRIGGER & LIFECYCLE ENDPOINTS
// ==========================================

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const { roleCode, user } = access;
    const facilityId = req.params.facilityId;
    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(facilityId);

    if (
      !isClinicalPractitionerOrIntake(roleCode) &&
      !isClinicalManagerOrDirector(roleCode, user, config)
    ) {
      return res.status(403).json({
        error: 'FORBIDDEN: Only clinical practitioners or clinical managers may trigger clinical SOS alerts.',
      });
    }

    const body = req.body || {};
    const consultationId = body.consultation_id ? String(body.consultation_id) : undefined;
    const bookingCaseId = body.booking_case_id ? String(body.booking_case_id) : undefined;
    const suicideAssessmentId = body.suicide_assessment_id ? String(body.suicide_assessment_id) : undefined;
    const sourceTrigger: CounsellingSosIncident['source_trigger'] =
      body.source_trigger || 'consultation_sos_button';

    // Duplicate SOS protection: preserve existing non-closed incident for the same active session/case
    const existingActive = (db.counsellingSosIncidents || []).find(
      (inc) =>
        inc.facility_id === facilityId &&
        inc.status !== 'closed' &&
        ((consultationId && inc.consultation_id === consultationId) ||
          (bookingCaseId && inc.booking_case_id === bookingCaseId))
    );

    const nowIso = new Date().toISOString();
    const facility = db.pharmacies.find((f) => f.id === facilityId);

    if (existingActive) {
      existingActive.duplicate_trigger_events.push({
        triggered_by_id: user.id,
        triggered_by_name: user.name,
        triggered_at: nowIso,
        source: sourceTrigger,
        note: body.description ? String(body.description) : 'Repeated SOS trigger pressed on active session.',
      });
      if (suicideAssessmentId && !existingActive.suicide_assessment_id) {
        existingActive.suicide_assessment_id = suicideAssessmentId;
      }
      existingActive.audit_trail.push(
        makeAudit(
          'DUPLICATE_SOS_PRESERVED',
          user,
          roleCode,
          `Repeated SOS trigger logged from ${sourceTrigger}; original incident ${existingActive.incident_reference} and prior audit trail preserved.`
        )
      );
      existingActive.updated_at = nowIso;
      storageManager.scheduleSave();
      return res.json({ incident: existingActive, deduplicated: true });
    }

    // Lookup linked records (ZERO duplicate client or contact store)
    const appt = consultationId
      ? (db.consultationAppointments || []).find(
          (a) => a.id === consultationId && a.facility_id === facilityId
        )
      : undefined;
    const booking = bookingCaseId
      ? db.counsellingBookingCases!.find(
          (b) => b.id === bookingCaseId && b.facility_id === facilityId
        )
      : appt
        ? db.counsellingBookingCases!.find(
            (b) => b.appointment_id === appt.id && b.facility_id === facilityId
          )
        : undefined;

    const clientProfile = (db.counsellingClientProfiles || []).find(
      (c) =>
        c.facility_id === facilityId &&
        ((booking && c.id === booking.client_profile_id) ||
          (body.client_profile_id && c.id === body.client_profile_id) ||
          (appt?.customer_id && c.linked_user_id === appt.customer_id))
    );

    const intakeRecord = (db.counsellingIntakeRecords || []).find(
      (r) =>
        r.facility_id === facilityId &&
        ((booking?.intake_record_id && r.id === booking.intake_record_id) ||
          (booking && r.booking_case_id === booking.id) ||
          (clientProfile && r.client_profile_id === clientProfile.id))
    );

    const centrePatient = (db.centrePatientRegistrations || []).find(
      (p) =>
        p.facility_id === facilityId &&
        ((appt?.customer_id && p.customer_id === appt.customer_id) ||
          (clientProfile?.phone && normalizePhone(p.phone) === normalizePhone(clientProfile.phone)))
    );

    const safetyPlan = (db.clientSafetyPlans || []).find(
      (sp) =>
        sp.facility_id === facilityId &&
        ((booking && sp.booking_case_id === booking.id) ||
          (consultationId && sp.consultation_id === consultationId) ||
          (clientProfile && sp.client_profile_id === clientProfile.id))
    );

    // Aggregate emergency contacts automatically
    const contactsSnapshot: CounsellingSosIncident['emergency_contacts_snapshot'] = [];
    const seenPhones = new Set<string>();
    const addContact = (
      item: CounsellingSosIncident['emergency_contacts_snapshot'][number]
    ) => {
      const norm = normalizePhone(item.phone);
      if (!item.name || !norm || seenPhones.has(norm)) return;
      seenPhones.add(norm);
      contactsSnapshot.push(item);
    };

    if (intakeRecord?.section_9_emergency_contact?.phone_number) {
      addContact({
        source: 'intake_record',
        name: intakeRecord.section_9_emergency_contact.name,
        phone: intakeRecord.section_9_emergency_contact.phone_number,
        relationship: intakeRecord.section_9_emergency_contact.relationship || 'Emergency Contact',
      });
    }
    if (clientProfile?.guardian_details?.emergency_contact_phone) {
      addContact({
        source: 'client_profile',
        name: clientProfile.guardian_details.emergency_contact_name,
        phone: clientProfile.guardian_details.emergency_contact_phone,
        relationship: clientProfile.guardian_details.relationship_to_minor || 'Parent / Guardian',
      });
    }
    if (centrePatient?.emergency_contact_phone) {
      addContact({
        source: 'centre_patient',
        name: centrePatient.emergency_contact_name || 'Next of Kin',
        phone: centrePatient.emergency_contact_phone,
        relationship: 'Registered Emergency Contact',
      });
    }
    if (safetyPlan) {
      for (const spc of safetyPlan.personal_support_contacts) {
        addContact({
          source: 'safety_plan',
          name: spc.full_name,
          phone: spc.phone,
          relationship: spc.relationship,
          consent_status: spc.consent_status,
        });
      }
    }

    const practitioner = (db.professionals || []).find(
      (p) =>
        p.facility_id === facilityId &&
        (p.user_id === user.id || p.id === appt?.professional_id || p.id === booking?.assigned_counsellor_id)
    );

    const mode: CounsellingSosIncident['consultation_mode'] =
      (appt?.consultation_mode as any) ||
      (booking?.consultation_mode as any) ||
      (body.consultation_mode as any) ||
      'unknown';

    const registeredResidence =
      clientProfile?.residence ||
      intakeRecord?.section_2_personal?.residence ||
      '';
    const manualLocText = body.manual_location_text ? String(body.manual_location_text).trim() : '';

    const sessionLocation: CounsellingSosIncident['session_location'] =
      mode === 'physical'
        ? {
            location_type: 'facility_premises',
            facility_address: `${facility?.name || 'Counselling Centre'}${facility?.address ? `, ${facility.address}` : ''}${facility?.county ? `, ${facility.county}` : ''}`,
            landmarks_or_notes: body.landmarks_or_notes ? String(body.landmarks_or_notes) : appt?.consultation_room,
            location_confirmed: true,
          }
        : {
            location_type: manualLocText ? 'remote_manual_or_unverified' : 'remote_client_residence',
            client_location_text:
              manualLocText ||
              (registeredResidence
                ? `Registered residence (NOT confirmed as live remote location): ${registeredResidence}`
                : 'Remote session — live physical location not yet confirmed'),
            landmarks_or_notes: body.landmarks_or_notes ? String(body.landmarks_or_notes) : undefined,
            location_confirmed: Boolean(manualLocText),
          };

    const clientName =
      body.client_name ||
      appt?.customer_name ||
      clientProfile?.full_name ||
      booking?.client_display_name ||
      centrePatient?.full_name ||
      'Unnamed Client';
    const clientPhone =
      body.client_phone ||
      appt?.customer_phone ||
      clientProfile?.phone ||
      booking?.payment_phone ||
      centrePatient?.phone;

    const seqNum = (db.counsellingSosIncidents || []).length + 1;
    const incidentRef = `SOS-${new Date().getFullYear()}-${String(seqNum).padStart(4, '0')}`;
    const timeoutMinutes = config.escalation_timeout_minutes || 5;
    const escalationDueAt = new Date(Date.now() + timeoutMinutes * 60 * 1000).toISOString();

    const incident: CounsellingSosIncident = {
      id: `sos-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      incident_reference: incidentRef,
      facility_id: facilityId,
      facility_name: facility?.name || 'Counselling Facility',
      source_trigger: sourceTrigger,
      consultation_id: appt?.id || consultationId,
      appointment_number: appt?.appointment_number,
      booking_case_id: booking?.id || bookingCaseId,
      booking_reference: booking?.booking_reference,
      suicide_assessment_id: suicideAssessmentId,
      client_profile_id: clientProfile?.id,
      client_code: clientProfile?.client_code || booking?.client_code,
      client_name: clientName,
      client_phone: clientPhone,
      counsellor_id: practitioner?.id || user.id,
      counsellor_user_id: user.id,
      counsellor_name: practitioner?.full_name || user.name,
      counsellor_phone: practitioner?.phone || user.phone,
      consultation_mode: mode,
      session_location: sessionLocation,
      emergency_contacts_snapshot: contactsSnapshot,
      missing_emergency_contact: contactsSnapshot.length === 0,
      emergency_type: body.emergency_type as SosEmergencyType | undefined,
      risk_classification:
        (body.risk_classification as SosRiskClassification) || 'Critical – Immediate danger',
      description: body.description ? String(body.description) : undefined,
      status: 'active_unacknowledged',
      alert_sent: false,
      emergency_services_contacted: false,
      response_confirmed: false,
      triggered_at: nowIso,
      duplicate_trigger_events: [],
      escalation_due_at: escalationDueAt,
      escalated_to_secondary: false,
      notification_attempts: [],
      has_delivery_failures: false,
      call_logs: [],
      interventions: [],
      emergency_disclosures: [],
      audit_trail: [
        makeAudit(
          'SOS_TRIGGERED',
          user,
          roleCode,
          `Single-click SOS triggered (${sourceTrigger}). Mode: ${mode}. Emergency contacts found: ${contactsSnapshot.length}.`
        ),
      ],
      created_at: nowIso,
      updated_at: nowIso,
    };

    // Dispatch alerts to configured responders & log delivery truthfully
    const attempts = await dispatchSosNotifications({
      incident,
      config,
      facility,
      tier: 'primary',
      actor: user,
    });
    incident.notification_attempts = attempts;
    incident.has_delivery_failures = attempts.some((a) => a.status === 'failed');
    incident.alert_sent = attempts.some((a) => a.status === 'delivered');

    db.counsellingSosIncidents!.unshift(incident);
    storageManager.scheduleSave();

    return res.status(201).json({ incident, deduplicated: false });
  }
);

counsellingCrisisRouter.get(
  '/api/counselling/facilities/:facilityId/sos',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const facilityId = req.params.facilityId;
    await evaluateSosEscalationsForFacility(facilityId);

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(facilityId);
    const { roleCode, user } = access;
    const list = (db.counsellingSosIncidents || []).filter((i) => i.facility_id === facilityId);

    if (isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.json({ incidents: list, full_clinical_access: true });
    }
    if (isClinicalPractitionerOrIntake(roleCode)) {
      // Practitioners see incidents for their own sessions/cases; Intake sees only cases they initiated or assigned
      const prof = (db.professionals || []).find(
        (p) => p.facility_id === facilityId && p.user_id === user.id
      );
      const filtered = list.filter(
        (i) =>
          i.counsellor_user_id === user.id ||
          (prof && i.counsellor_id === prof.id) ||
          i.audit_trail.some((a) => a.actor_id === user.id)
      );
      return res.json({ incidents: filtered, full_clinical_access: true });
    }
    if (isCentreAdminOrOwner(roleCode)) {
      // Centre Admin cannot view confidential clinical notes or therapy context
      return res.json({
        incidents: list.map(redactSosIncidentForAdmin),
        full_clinical_access: false,
      });
    }
    return res.status(403).json({ error: 'FORBIDDEN: Role does not have permission to view SOS incidents.' });
  }
);

counsellingCrisisRouter.patch(
  '/api/counselling/facilities/:facilityId/sos/:incidentId',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const isOwnerPractitioner = inc.counsellor_user_id === user.id;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isOwnerPractitioner) {
      return res.status(403).json({ error: 'FORBIDDEN: Only involved clinician or Clinical Manager may update SOS context.' });
    }

    const body = req.body || {};
    if (body.emergency_type) inc.emergency_type = body.emergency_type;
    if (body.risk_classification) inc.risk_classification = body.risk_classification;
    if (body.description !== undefined) inc.description = String(body.description);
    if (body.client_location_text !== undefined) {
      inc.session_location.client_location_text = String(body.client_location_text);
      inc.session_location.location_confirmed = Boolean(String(body.client_location_text).trim());
    }
    if (body.landmarks_or_notes !== undefined) {
      inc.session_location.landmarks_or_notes = String(body.landmarks_or_notes);
    }
    if (body.safeguarding_warning) {
      inc.safeguarding_warning = {
        suspected_perpetrator_contact: Boolean(body.safeguarding_warning.suspected_perpetrator_contact),
        do_not_contact_emergency_contact: Boolean(body.safeguarding_warning.do_not_contact_emergency_contact),
        warning_reason: body.safeguarding_warning.warning_reason
          ? String(body.safeguarding_warning.warning_reason)
          : undefined,
        updated_by_name: user.name,
        updated_at: new Date().toISOString(),
      };
    }

    inc.updated_at = new Date().toISOString();
    inc.audit_trail.push(
      makeAudit(
        'SOS_CONTEXT_UPDATED',
        user,
        roleCode,
        `Updated classification=${inc.emergency_type || 'unspecified'}, risk=${inc.risk_classification}, locationConfirmed=${inc.session_location.location_confirmed}.`
      )
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/acknowledge',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Only Clinical Counselling Manager, Clinical Director, or designated Governance Officer may acknowledge SOS alerts.',
      });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const nowIso = new Date().toISOString();
    if (!inc.acknowledged_at) {
      inc.acknowledged_at = nowIso;
      inc.acknowledged_by_id = user.id;
      inc.acknowledged_by_name = user.name;
      const trigMs = Date.parse(inc.triggered_at);
      inc.acknowledgement_sla_seconds = Number.isNaN(trigMs)
        ? 0
        : Math.max(0, Math.round((Date.now() - trigMs) / 1000));
    }
    if (inc.status === 'active_unacknowledged' || inc.status === 'escalated') {
      inc.status = 'acknowledged';
    }
    if (!inc.owner_manager_id) {
      inc.owner_manager_id = user.id;
      inc.owner_manager_name = user.name;
      inc.ownership_taken_at = nowIso;
    }
    inc.updated_at = nowIso;
    inc.audit_trail.push(
      makeAudit(
        'SOS_ACKNOWLEDGED',
        user,
        roleCode,
        `SOS acknowledged by ${user.name} in ${inc.acknowledgement_sla_seconds ?? 0}s.`
      )
    );
    syncNotificationLifecycle({
      reference_id: inc.id,
      notification_types: ['clinical_sos_alert'],
      lifecycle_status: 'IN_PROGRESS',
      actor: { id: user.id, name: user.name, role: roleCode },
      details: `Acknowledged by ${user.name}`,
    });
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/take-ownership',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.status(403).json({ error: 'FORBIDDEN: Only Clinical Leadership can take SOS case ownership.' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const nowIso = new Date().toISOString();
    inc.owner_manager_id = user.id;
    inc.owner_manager_name = user.name;
    inc.ownership_taken_at = nowIso;
    if (!inc.acknowledged_at) {
      inc.acknowledged_at = nowIso;
      inc.acknowledged_by_id = user.id;
      inc.acknowledged_by_name = user.name;
    }
    if (inc.status !== 'closed') inc.status = 'in_progress';
    inc.updated_at = nowIso;
    inc.audit_trail.push(
      makeAudit('SOS_OWNERSHIP_TAKEN', user, roleCode, `${user.name} took clinical incident ownership.`)
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/escalate',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const nowIso = new Date().toISOString();
    inc.escalated_to_secondary = true;
    inc.escalated_at = nowIso;
    if (inc.status !== 'closed') inc.status = 'escalated';
    inc.escalation_reason = String(
      req.body?.reason || `Manually escalated by ${user.name} to Secondary Clinical Manager & Governance Officer.`
    );
    const facility = db.pharmacies.find((f) => f.id === req.params.facilityId);
    const attempts = await dispatchSosNotifications({
      incident: inc,
      config,
      facility,
      tier: 'secondary_escalation',
      actor: user,
    });
    inc.notification_attempts.push(...attempts);
    inc.has_delivery_failures = inc.notification_attempts.some((a) => a.status === 'failed');
    inc.alert_sent = inc.notification_attempts.some((a) => a.status === 'delivered');
    inc.updated_at = nowIso;
    inc.audit_trail.push(makeAudit('SOS_MANUAL_ESCALATION', user, roleCode, inc.escalation_reason));
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/retry-notifications',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (
      !isClinicalManagerOrDirector(roleCode, user, config) &&
      !isClinicalPractitionerOrIntake(roleCode) &&
      !isCentreAdminOrOwner(roleCode)
    ) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const facility = db.pharmacies.find((f) => f.id === req.params.facilityId);
    const freshAttempts = await dispatchSosNotifications({
      incident: inc,
      config,
      facility,
      tier: inc.escalated_to_secondary ? 'secondary_escalation' : 'primary',
      actor: user,
    });
    for (const a of freshAttempts) {
      a.retry_count = 1;
    }
    inc.notification_attempts.push(...freshAttempts);
    inc.has_delivery_failures = freshAttempts.some((a) => a.status === 'failed');
    inc.alert_sent = inc.notification_attempts.some((a) => a.status === 'delivered');
    inc.updated_at = new Date().toISOString();
    inc.audit_trail.push(
      makeAudit('SOS_NOTIFICATIONS_RETRIED', user, roleCode, 'Retried SOS alert delivery across configured channels.')
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/call-log',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN: Only clinical staff may log crisis call outreach.' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const { target_party, target_label, dialed_number, call_outcome } = req.body || {};
    if (!target_party || !call_outcome) {
      return res.status(400).json({ error: 'target_party and call_outcome are required.' });
    }
    if (
      target_party === 'emergency_contact' &&
      inc.safeguarding_warning?.do_not_contact_emergency_contact
    ) {
      return res.status(409).json({
        error: 'SAFEGUARDING HOLD: Emergency contact is flagged as suspected perpetrator / unsafe to contact.',
      });
    }

    const isExternalServiceCall = ['sha_ambulance_922', 'police_999', 'police_112'].includes(target_party);
    const entry: SosCallLogEntry = {
      id: `sos-call-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      target_party,
      target_label: String(target_label || target_party),
      dialed_number: dialed_number ? String(dialed_number) : undefined,
      call_outcome: String(call_outcome),
      emergency_services_contacted_flag: isExternalServiceCall,
      actor_id: user.id,
      actor_name: user.name,
      timestamp: new Date().toISOString(),
    };
    inc.call_logs.unshift(entry);
    // CRITICAL REQUIREMENT: Calling emergency services sets emergency_services_contacted, NEVER response_confirmed!
    if (isExternalServiceCall) {
      inc.emergency_services_contacted = true;
    }
    if (inc.status === 'active_unacknowledged' || inc.status === 'acknowledged') {
      inc.status = 'in_progress';
    }
    inc.updated_at = entry.timestamp;
    inc.audit_trail.push(
      makeAudit(
        'SOS_CALL_LOGGED',
        user,
        roleCode,
        `Logged call to ${entry.target_label} (${entry.dialed_number || 'n/a'}): ${entry.call_outcome}.`
      )
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/confirm-dispatch',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Only Clinical Counselling Manager or Clinical Director may mark external response confirmed.',
      });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const { service_name, dispatch_reference, notes } = req.body || {};
    if (!service_name || !String(service_name).trim()) {
      return res.status(400).json({ error: 'External service name confirming dispatch is required.' });
    }

    const nowIso = new Date().toISOString();
    inc.emergency_services_contacted = true;
    inc.response_confirmed = true;
    inc.external_dispatch_confirmation = {
      service_name: String(service_name).trim(),
      dispatch_reference: dispatch_reference ? String(dispatch_reference).trim() : undefined,
      confirmed_by_name: user.name,
      confirmed_at: nowIso,
      notes: notes ? String(notes).trim() : undefined,
    };
    if (inc.status !== 'closed') inc.status = 'in_progress';
    inc.updated_at = nowIso;
    inc.audit_trail.push(
      makeAudit(
        'EXTERNAL_RESPONSE_CONFIRMED',
        user,
        roleCode,
        `External emergency response independently confirmed by ${inc.external_dispatch_confirmation.service_name} (Ref: ${inc.external_dispatch_confirmation.dispatch_reference || 'N/A'}).`
      )
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/disclosures',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN: Only clinical staff may record emergency disclosures.' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const {
      recipient_name,
      recipient_relationship_or_agency,
      recipient_contact,
      consent_obtained,
      emergency_justification,
      information_shared_summary,
      safeguard_perpetrator_check_confirmed,
    } = req.body || {};

    if (!recipient_name || !emergency_justification || !information_shared_summary) {
      return res.status(400).json({
        error: 'Recipient name, emergency justification, and summary of information disclosed are required.',
      });
    }
    if (!safeguard_perpetrator_check_confirmed) {
      return res.status(400).json({
        error: 'You must confirm the safeguarding check verifying the recipient is not an alleged perpetrator or source of harm.',
      });
    }

    const entry: SosEmergencyDisclosureEntry = {
      id: `sos-disc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      recipient_name: String(recipient_name),
      recipient_relationship_or_agency: String(recipient_relationship_or_agency || 'Emergency / Next of Kin'),
      recipient_contact: recipient_contact ? String(recipient_contact) : undefined,
      consent_obtained: Boolean(consent_obtained),
      emergency_justification: String(emergency_justification),
      information_shared_summary: String(information_shared_summary),
      safeguard_perpetrator_check_confirmed: true,
      actor_id: user.id,
      actor_name: user.name,
      actor_role: roleCode,
      timestamp: new Date().toISOString(),
    };
    inc.emergency_disclosures.unshift(entry);
    inc.updated_at = entry.timestamp;
    inc.audit_trail.push(
      makeAudit(
        'EMERGENCY_DISCLOSURE_RECORDED',
        user,
        roleCode,
        `Recorded ${entry.consent_obtained ? 'consented' : 'emergency non-consensual'} disclosure to ${entry.recipient_name} (${entry.recipient_relationship_or_agency}). Justification logged.`
      )
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/interventions',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const { intervention_type, outcome, notes } = req.body || {};
    if (!intervention_type || !notes) {
      return res.status(400).json({ error: 'Intervention type and clinical action notes are required.' });
    }

    const nowIso = new Date().toISOString();
    const entry: SosInterventionEntry = {
      id: `sos-int-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      intervention_type: intervention_type as SosInterventionOption,
      outcome: outcome as SosEmergencyOutcomeOption | undefined,
      notes: String(notes),
      actor_id: user.id,
      actor_name: user.name,
      actor_role: roleCode,
      timestamp: nowIso,
    };
    inc.interventions.unshift(entry);
    if (outcome) inc.emergency_response_outcome = outcome;
    if (['Called SHA ambulance 922', 'Called police 999/112'].includes(intervention_type)) {
      inc.emergency_services_contacted = true;
    }
    if (inc.status !== 'closed') inc.status = 'in_progress';
    inc.updated_at = nowIso;
    inc.audit_trail.push(
      makeAudit('INTERVENTION_RECORDED', user, roleCode, `${intervention_type}${outcome ? ` -> ${outcome}` : ''}: ${notes}`)
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.put(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/follow-up',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const body = req.body || {};
    if (!body.client_wellbeing_follow_up || !body.clinical_review_summary) {
      return res.status(400).json({
        error: 'Client wellbeing follow-up and clinical review summary are required.',
      });
    }

    const nowIso = new Date().toISOString();
    let reminderNotifId = inc.follow_up?.reminder_notification_id;
    if (body.follow_up_appointment_date) {
      const notif = dispatchNotification({
        event_key: `crisis-followup:${inc.id}`,
        recipient_role: 'clinical_counselling_manager',
        recipient_roles: ['clinical_counselling_manager', 'clinical_director'],
        recipient_user_id: body.assigned_responsible_clinician_id || inc.counsellor_user_id,
        pharmacy_id: req.params.facilityId,
        category: 'action_required',
        priority: 'pending_review',
        notification_type: 'crisis_follow_up_due',
        workflow_type: 'clinical_crisis',
        title: `Post-Crisis Follow-Up Scheduled · ${inc.incident_reference}`,
        message: `Follow-up scheduled for ${body.follow_up_appointment_date} (${body.assigned_responsible_clinician_name || inc.counsellor_name}). Verify client wellbeing and updated safety plan.`,
        action_label: 'Open Follow-Up Record',
        target_tab: 'counselling:crisis',
        reference_id: inc.id,
        reference_number: inc.incident_reference,
        entity_name: inc.facility_name,
        required_action: 'Complete post-incident clinical review and wellbeing check.',
        actor: { id: user.id, name: user.name, role: roleCode },
      });
      reminderNotifId = notif.id;
    }

    inc.follow_up = {
      client_wellbeing_follow_up: String(body.client_wellbeing_follow_up),
      clinical_review_summary: String(body.clinical_review_summary),
      nok_engagement_status: body.nok_engagement_status || 'pending',
      nok_engagement_notes: body.nok_engagement_notes ? String(body.nok_engagement_notes) : undefined,
      referral_to_higher_care: body.referral_to_higher_care ? String(body.referral_to_higher_care) : undefined,
      updated_safety_plan_id: body.updated_safety_plan_id ? String(body.updated_safety_plan_id) : undefined,
      follow_up_appointment_date: body.follow_up_appointment_date ? String(body.follow_up_appointment_date) : undefined,
      assigned_responsible_clinician_id: body.assigned_responsible_clinician_id,
      assigned_responsible_clinician_name: body.assigned_responsible_clinician_name,
      intervention_outcome: body.intervention_outcome ? String(body.intervention_outcome) : undefined,
      reminder_notification_id: reminderNotifId,
      updated_by_id: user.id,
      updated_by_name: user.name,
      updated_at: nowIso,
    };
    inc.updated_at = nowIso;
    inc.audit_trail.push(
      makeAudit(
        'POST_INCIDENT_FOLLOW_UP_UPDATED',
        user,
        roleCode,
        `Post-incident follow-up documented. NOK status: ${inc.follow_up.nok_engagement_status}. Next appt: ${inc.follow_up.follow_up_appointment_date || 'N/A'}.`
      )
    );
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/sos/:incidentId/close',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Only Clinical Counselling Manager or Clinical Director may formally close an SOS incident.',
      });
    }

    const inc = db.counsellingSosIncidents!.find(
      (i) => i.id === req.params.incidentId && i.facility_id === req.params.facilityId
    );
    if (!inc) return res.status(404).json({ error: 'SOS incident not found.' });

    const {
      incident_outcome,
      referrals_summary,
      safeguarding_actions_taken,
      follow_up_requirements,
      closure_note,
      next_review_date,
    } = req.body || {};

    if (!incident_outcome || !String(follow_up_requirements || '').trim() || !String(closure_note || '').trim()) {
      return res.status(400).json({
        error: 'Incident outcome, follow-up requirements, and formal closure note are mandatory to close an SOS incident.',
      });
    }

    const nowIso = new Date().toISOString();
    inc.status = 'closed';
    inc.emergency_response_outcome = incident_outcome;
    inc.closure = {
      closed_by_id: user.id,
      closed_by_name: user.name,
      closed_by_role: roleCode,
      closed_at: nowIso,
      incident_outcome,
      referrals_summary: referrals_summary ? String(referrals_summary) : undefined,
      safeguarding_actions_taken: safeguarding_actions_taken ? String(safeguarding_actions_taken) : undefined,
      follow_up_requirements: String(follow_up_requirements).trim(),
      closure_note: String(closure_note).trim(),
      next_review_date: next_review_date ? String(next_review_date) : undefined,
    };
    inc.updated_at = nowIso;
    inc.audit_trail.push(
      makeAudit(
        'INCIDENT_CLOSED',
        user,
        roleCode,
        `Incident formally closed by ${user.name}. Outcome: ${incident_outcome}.`
      )
    );

    syncNotificationLifecycle({
      reference_id: inc.id,
      notification_types: ['clinical_sos_alert', 'suicide_crisis_alert'],
      lifecycle_status: 'COMPLETED',
      actor: { id: user.id, name: user.name, role: roleCode },
      details: `Closed with outcome: ${incident_outcome}`,
    });
    storageManager.scheduleSave();
    return res.json({ incident: inc });
  }
);

// ==========================================
// 3. SUICIDE RISK ASSESSMENT PROTOCOL ENDPOINTS
// ==========================================

counsellingCrisisRouter.get(
  '/api/counselling/facilities/:facilityId/suicide-assessments',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Suicide risk assessments are strictly restricted to authorised clinical personnel.',
      });
    }

    const list = (db.suicideRiskAssessments || []).filter((a) => a.facility_id === req.params.facilityId);
    if (isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.json({ assessments: list });
    }
    const prof = (db.professionals || []).find(
      (p) => p.facility_id === req.params.facilityId && p.user_id === user.id
    );
    const scoped = list.filter(
      (a) => a.counsellor_user_id === user.id || (prof && a.counsellor_id === prof.id)
    );
    return res.json({ assessments: scoped });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/suicide-assessments',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN: Only clinical staff may document suicide risk assessments.' });
    }

    const b = req.body || {};
    if (!b.presenting_concern || !b.clinician_risk_classification) {
      return res.status(400).json({
        error: 'Presenting concern and clinician-confirmed risk classification are required.',
      });
    }

    const nowIso = new Date().toISOString();
    const seq = (db.suicideRiskAssessments || []).length + 1;
    const ref = `SRA-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
    const practitioner = (db.professionals || []).find(
      (p) => p.facility_id === req.params.facilityId && p.user_id === user.id
    );

    const riskLevel = b.clinician_risk_classification as SuicideRiskLevel;
    const isHighOrImminent =
      riskLevel === 'Imminent danger / emergency' ||
      riskLevel === 'High concern' ||
      Boolean(b.immediate_intervention_required);

    const assessment: SuicideRiskAssessment = {
      id: `sra-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      assessment_reference: ref,
      facility_id: req.params.facilityId,
      consultation_id: b.consultation_id,
      appointment_number: b.appointment_number,
      booking_case_id: b.booking_case_id,
      booking_reference: b.booking_reference,
      client_profile_id: b.client_profile_id,
      client_code: b.client_code,
      client_name: b.client_name || 'Client',
      client_phone: b.client_phone,
      counsellor_id: practitioner?.id || user.id,
      counsellor_user_id: user.id,
      counsellor_name: practitioner?.full_name || user.name,
      disclosure_timestamp: b.disclosure_timestamp || nowIso,
      presenting_concern: String(b.presenting_concern),
      clinical_observations: String(b.clinical_observations || ''),
      thoughts_of_self_harm_or_suicide: b.thoughts_of_self_harm_or_suicide === 'yes' ? 'yes' : 'no',
      thoughts_timing: b.thoughts_timing || 'not_applicable',
      suicidal_intent: b.suicidal_intent === 'yes' ? 'yes' : 'no',
      suicidal_intent_details: b.suicidal_intent_details ? String(b.suicidal_intent_details) : undefined,
      plan_made: b.plan_made === 'yes' ? 'yes' : 'no',
      plan_summary: b.plan_summary ? String(b.plan_summary) : undefined,
      access_to_means_summary: b.access_to_means_summary ? String(b.access_to_means_summary) : undefined,
      previous_history_summary: b.previous_history_summary ? String(b.previous_history_summary) : undefined,
      distress_level: b.distress_level || 'moderate',
      protective_factors_and_support: String(b.protective_factors_and_support || ''),
      substance_or_contributing_concerns: b.substance_or_contributing_concerns
        ? String(b.substance_or_contributing_concerns)
        : undefined,
      overall_risk_assessment: String(b.overall_risk_assessment || ''),
      immediate_intervention_required: Boolean(b.immediate_intervention_required),
      clinical_notes: String(b.clinical_notes || ''),
      clinician_risk_classification: riskLevel,
      assessment_status:
        riskLevel === 'Imminent danger / emergency'
          ? 'escalated'
          : b.assessment_status || 'completed',
      linked_sos_incident_id: b.linked_sos_incident_id,
      linked_safety_plan_id: b.linked_safety_plan_id,
      quick_tips_acknowledged: Boolean(b.quick_tips_acknowledged),
      audit_trail: [
        makeAudit(
          'SUICIDE_ASSESSMENT_RECORDED',
          user,
          roleCode,
          `Structured Suicide Risk Assessment ${ref} recorded with clinician classification: ${riskLevel}.`
        ),
      ],
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.suicideRiskAssessments!.unshift(assessment);

    if (isHighOrImminent) {
      dispatchNotification({
        event_key: `sra-escalation:${assessment.id}`,
        recipient_role: 'clinical_counselling_manager',
        recipient_roles: ['clinical_counselling_manager', 'clinical_director'],
        recipient_user_id: config.primary_clinical_manager_user_id,
        pharmacy_id: req.params.facilityId,
        category: 'urgent',
        priority: 'urgent',
        notification_type: 'suicide_crisis_alert',
        workflow_type: 'clinical_crisis',
        title: `SUICIDE RISK ESCALATION · ${ref}`,
        message: `${riskLevel} documented by ${assessment.counsellor_name}. Immediate Clinical Manager review and support coordination required.`,
        action_label: 'Review Crisis Assessment',
        target_tab: 'counselling:crisis',
        reference_id: assessment.id,
        reference_number: ref,
        required_action: 'Review risk assessment, verify safety plan, and coordinate clinical escalation.',
        sla_minutes: config.escalation_timeout_minutes || 5,
        actor: { id: user.id, name: user.name, role: roleCode },
      });
    }

    storageManager.scheduleSave();
    return res.status(201).json({ assessment });
  }
);

counsellingCrisisRouter.patch(
  '/api/counselling/facilities/:facilityId/suicide-assessments/:assessmentId',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;

    const assessment = db.suicideRiskAssessments!.find(
      (a) => a.id === req.params.assessmentId && a.facility_id === req.params.facilityId
    );
    if (!assessment) return res.status(404).json({ error: 'Suicide risk assessment not found.' });

    const isMgr = isClinicalManagerOrDirector(roleCode, user, config);
    const isOwner = assessment.counsellor_user_id === user.id;
    if (!isMgr && !isOwner) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const b = req.body || {};
    // CRITICAL RULE: Never automatically downgrade a risk level without explicit Clinical Manager review
    if (b.clinician_risk_classification && b.clinician_risk_classification !== assessment.clinician_risk_classification) {
      if (!Object.prototype.hasOwnProperty.call(SUICIDE_RISK_RANK, b.clinician_risk_classification)) {
        return res.status(400).json({ error: 'Invalid clinician_risk_classification value.' });
      }
      const prevRank = SUICIDE_RISK_RANK[assessment.clinician_risk_classification];
      const nextRank = SUICIDE_RISK_RANK[b.clinician_risk_classification as SuicideRiskLevel];
      if (nextRank < prevRank && !isMgr) {
        return res.status(403).json({
          error: 'GOVERNANCE RULE: Risk classification cannot be downgraded automatically or without Clinical Manager review.',
        });
      }
      assessment.clinician_risk_classification = b.clinician_risk_classification as SuicideRiskLevel;
    }

    if (b.assessment_status) assessment.assessment_status = b.assessment_status;
    if (b.linked_sos_incident_id) assessment.linked_sos_incident_id = b.linked_sos_incident_id;
    if (b.linked_safety_plan_id) assessment.linked_safety_plan_id = b.linked_safety_plan_id;
    if (b.clinical_notes !== undefined) assessment.clinical_notes = String(b.clinical_notes);

    if (isMgr && b.review_notes) {
      assessment.clinical_manager_review = {
        reviewed_by_id: user.id,
        reviewed_by_name: user.name,
        reviewed_at: new Date().toISOString(),
        review_notes: String(b.review_notes),
        supervisor_escalation_override: b.supervisor_escalation_override,
      };
      assessment.assessment_status = 'reviewed';
    }

    assessment.updated_at = new Date().toISOString();
    assessment.audit_trail.push(
      makeAudit('SUICIDE_ASSESSMENT_UPDATED', user, roleCode, `Updated status=${assessment.assessment_status}, risk=${assessment.clinician_risk_classification}.`)
    );
    storageManager.scheduleSave();
    return res.json({ assessment });
  }
);

// ==========================================
// 4. COLLABORATIVE CLIENT SAFETY PLAN ENDPOINTS
// ==========================================

counsellingCrisisRouter.get(
  '/api/counselling/facilities/:facilityId/safety-plans',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN: Safety plans are strictly clinical records.' });
    }

    const list = (db.clientSafetyPlans || []).filter((sp) => sp.facility_id === req.params.facilityId);
    if (isClinicalManagerOrDirector(roleCode, user, config)) {
      return res.json({ safety_plans: list });
    }
    const prof = (db.professionals || []).find(
      (p) => p.facility_id === req.params.facilityId && p.user_id === user.id
    );
    const scoped = list.filter((sp) => !prof || sp.counsellor_id === prof.id || sp.counsellor_id === user.id);
    return res.json({ safety_plans: scoped });
  }
);

counsellingCrisisRouter.post(
  '/api/counselling/facilities/:facilityId/safety-plans',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const b = req.body || {};
    const contactsRaw: any[] = Array.isArray(b.personal_support_contacts) ? b.personal_support_contacts : [];
    const validContacts: SafetyPlanSupportContact[] = contactsRaw
      .filter((c) => c && String(c.full_name || '').trim() && String(c.phone || '').trim() && String(c.relationship || '').trim())
      .map((c, idx) => ({
        id: c.id || `spc-${Date.now()}-${idx}`,
        full_name: String(c.full_name).trim(),
        phone: String(c.phone).trim(),
        relationship: String(c.relationship).trim(),
        consent_status: c.consent_status || 'consent_given',
        emergency_contact: Boolean(c.emergency_contact ?? true),
        preferred_contact_method: c.preferred_contact_method || 'call',
        verification_status: c.verification_status === 'Verified' ? 'Verified' : 'Pending',
        verified_by_name: c.verification_status === 'Verified' ? c.verified_by_name || user.name : undefined,
        verified_at: c.verification_status === 'Verified' ? c.verified_at || new Date().toISOString() : undefined,
      }));

    if (validContacts.length < 2) {
      return res.status(400).json({
        error: 'Safety Plan Contact Requirement: Minimum 2 personal support / emergency contacts (name, phone, relationship) are required.',
      });
    }

    const facility = db.pharmacies.find((f) => f.id === req.params.facilityId);
    const practitioner = (db.professionals || []).find(
      (p) => p.facility_id === req.params.facilityId && p.user_id === user.id
    );
    const nowIso = new Date().toISOString();
    const seq = (db.clientSafetyPlans || []).length + 1;
    const planRef = `CSP-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const plan: ClientSafetyPlan = {
      id: `csp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      plan_reference: planRef,
      facility_id: req.params.facilityId,
      assessment_id: b.assessment_id,
      consultation_id: b.consultation_id,
      booking_case_id: b.booking_case_id,
      client_profile_id: b.client_profile_id,
      client_code: b.client_code,
      client_name: b.client_name || 'Client',
      counsellor_id: practitioner?.id || user.id,
      counsellor_name: practitioner?.full_name || user.name,
      section_a_support_commitment_accepted: Boolean(b.section_a_support_commitment_accepted ?? true),
      section_b_professional_support: {
        centre_name: facility?.name || 'AfyaConnect Counselling Centre',
        centre_phone: facility?.phone || '+254 700 000 111',
        centre_address: `${facility?.address || ''} ${facility?.county || ''}`.trim() || 'Facility Premises',
        counsellor_name: practitioner?.full_name || user.name,
        counsellor_phone: practitioner?.phone || (user as any).phone || '',
        emergency_escalation_instructions:
          'Call SHA Ambulance 922, Police 999 / 112, or go to the nearest emergency hospital immediately if at risk of immediate harm.',
      },
      personal_support_contacts: validContacts,
      section_d_safety_actions: {
        people_to_contact_in_distress: String(b.section_d_safety_actions?.people_to_contact_in_distress || ''),
        professional_services_to_contact: String(b.section_d_safety_actions?.professional_services_to_contact || ''),
        safe_environments_or_actions: String(b.section_d_safety_actions?.safe_environments_or_actions || ''),
        steps_to_reduce_access_to_means: String(b.section_d_safety_actions?.steps_to_reduce_access_to_means || ''),
        follow_up_arrangements: String(b.section_d_safety_actions?.follow_up_arrangements || ''),
        additional_clinical_interventions: String(b.section_d_safety_actions?.additional_clinical_interventions || ''),
      },
      section_e_acknowledgement: {
        client_signed: Boolean(b.section_e_acknowledgement?.client_signed && !b.section_e_acknowledgement?.client_declined_to_sign),
        client_signature_name: b.section_e_acknowledgement?.client_signature_name,
        client_signed_at: b.section_e_acknowledgement?.client_signed ? nowIso : undefined,
        client_declined_to_sign: Boolean(b.section_e_acknowledgement?.client_declined_to_sign),
        client_decline_reason: b.section_e_acknowledgement?.client_decline_reason,
        counsellor_confirmed: true,
        counsellor_confirmed_by_name: user.name,
        counsellor_confirmed_at: nowIso,
      },
      status: 'active',
      audit_trail: [
        makeAudit(
          'SAFETY_PLAN_CREATED',
          user,
          roleCode,
          `Safety Plan ${planRef} created with ${validContacts.length} personal contacts. Client declined to sign: ${Boolean(b.section_e_acknowledgement?.client_declined_to_sign)}.`
        ),
      ],
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.clientSafetyPlans!.unshift(plan);
    if (b.assessment_id) {
      const sra = db.suicideRiskAssessments!.find((a) => a.id === b.assessment_id);
      if (sra) sra.linked_safety_plan_id = plan.id;
    }
    storageManager.scheduleSave();
    return res.status(201).json({ safety_plan: plan });
  }
);

counsellingCrisisRouter.put(
  '/api/counselling/facilities/:facilityId/safety-plans/:planId',
  (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const db = ensureCrisisCollections();
    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isClinicalPractitionerOrIntake(roleCode)) {
      return res.status(403).json({ error: 'FORBIDDEN' });
    }

    const plan = db.clientSafetyPlans!.find(
      (p) => p.id === req.params.planId && p.facility_id === req.params.facilityId
    );
    if (!plan) return res.status(404).json({ error: 'Safety plan not found.' });

    const b = req.body || {};
    if (Array.isArray(b.personal_support_contacts)) {
      const valid = b.personal_support_contacts.filter(
        (c: any) => c && String(c.full_name || '').trim() && String(c.phone || '').trim() && String(c.relationship || '').trim()
      );
      if (valid.length < 2) {
        return res.status(400).json({ error: 'Minimum 2 personal support contacts required.' });
      }
      plan.personal_support_contacts = valid.map((c: any, idx: number) => ({
        id: c.id || `spc-${Date.now()}-${idx}`,
        full_name: String(c.full_name).trim(),
        phone: String(c.phone).trim(),
        relationship: String(c.relationship).trim(),
        consent_status: c.consent_status || 'consent_given',
        emergency_contact: Boolean(c.emergency_contact ?? true),
        preferred_contact_method: c.preferred_contact_method || 'call',
        verification_status: c.verification_status === 'Verified' ? 'Verified' : 'Pending',
        verified_by_name: c.verification_status === 'Verified' ? c.verified_by_name || user.name : undefined,
        verified_at: c.verification_status === 'Verified' ? c.verified_at || new Date().toISOString() : undefined,
      }));
    }
    if (b.section_d_safety_actions) {
      plan.section_d_safety_actions = { ...plan.section_d_safety_actions, ...b.section_d_safety_actions };
    }
    if (b.section_e_acknowledgement) {
      plan.section_e_acknowledgement = { ...plan.section_e_acknowledgement, ...b.section_e_acknowledgement };
    }
    if (isClinicalManagerOrDirector(roleCode, user, config) && b.mark_reviewed) {
      plan.section_e_acknowledgement.clinical_manager_reviewed_by_name = user.name;
      plan.section_e_acknowledgement.clinical_manager_reviewed_at = new Date().toISOString();
      plan.status = 'reviewed';
    } else {
      plan.status = 'updated';
    }

    plan.updated_at = new Date().toISOString();
    plan.audit_trail.push(makeAudit('SAFETY_PLAN_UPDATED', user, roleCode, `Safety plan updated (${plan.status}).`));
    storageManager.scheduleSave();
    return res.json({ safety_plan: plan });
  }
);

// ==========================================
// 5. RESTRICTED CLINICAL GOVERNANCE ANALYTICS & EXPORTS
// ==========================================

function computeGovernanceAnalyticsForFacility(facilityId?: string) {
  const db = ensureCrisisCollections();
  const incidents = (db.counsellingSosIncidents || []).filter(
    (i) => !facilityId || i.facility_id === facilityId
  );
  const assessments = (db.suicideRiskAssessments || []).filter(
    (a) => !facilityId || a.facility_id === facilityId
  );
  const safetyPlans = (db.clientSafetyPlans || []).filter(
    (p) => !facilityId || p.facility_id === facilityId
  );

  const ackSeconds = incidents
    .map((i) => i.acknowledgement_sla_seconds)
    .filter((s): s is number => typeof s === 'number');
  const avgAckMinutes =
    ackSeconds.length > 0
      ? Number((ackSeconds.reduce((a, b) => a + b, 0) / ackSeconds.length / 60).toFixed(2))
      : 0;

  const riskDistribution = {
    low: assessments.filter((a) => a.clinician_risk_classification === 'Low concern').length,
    moderate: assessments.filter((a) => a.clinician_risk_classification === 'Moderate concern').length,
    high: assessments.filter((a) => a.clinician_risk_classification === 'High concern').length,
    imminent: assessments.filter((a) => a.clinician_risk_classification === 'Imminent danger / emergency').length,
  };

  const closedIncidents = incidents.filter((i) => i.status === 'closed').length;
  const outstandingIncidents = incidents.filter((i) => i.status !== 'closed').length;
  const followUpCompleted = incidents.filter((i) => Boolean(i.follow_up?.client_wellbeing_follow_up)).length;
  const nokEngaged = incidents.filter((i) => i.follow_up?.nok_engagement_status === 'engaged').length;

  const outcomeCounts: Record<string, number> = {};
  for (const inc of incidents) {
    const key = inc.closure?.incident_outcome || inc.emergency_response_outcome || inc.status;
    outcomeCounts[key] = (outcomeCounts[key] || 0) + 1;
  }

  return {
    total_assessments: assessments.length,
    risk_distribution: riskDistribution,
    sos_incidents_total: incidents.length,
    sos_escalations_triggered: incidents.filter((i) => i.escalated_to_secondary).length,
    average_acknowledgement_minutes: avgAckMinutes,
    outstanding_incidents: outstandingIncidents,
    resolved_incidents: closedIncidents,
    emergency_services_contacted_count: incidents.filter((i) => i.emergency_services_contacted).length,
    external_response_confirmed_count: incidents.filter((i) => i.response_confirmed).length,
    safety_plans_total: safetyPlans.length,
    nok_engagement_completed_count: nokEngaged,
    follow_up_completion_rate_pct:
      incidents.length > 0 ? Math.round((followUpCompleted / incidents.length) * 100) : 0,
    escalation_outcomes: outcomeCounts,
  };
}

counsellingCrisisRouter.get(
  '/api/counselling/facilities/:facilityId/crisis-analytics',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    const access = resolveUserAccess(reqUser, req.params.facilityId);
    if (!access.ok) return res.status(access.status).json({ error: access.error });

    const config = getOrCreateCrisisConfig(req.params.facilityId);
    const { roleCode, user } = access;
    if (!isClinicalManagerOrDirector(roleCode, user, config) && !isGovernanceOfficer(roleCode, user, config)) {
      return res.status(403).json({
        error: 'FORBIDDEN: Crisis & Suicide Governance Analytics are strictly restricted to Clinical Manager / Governance Officer.',
      });
    }

    await evaluateSosEscalationsForFacility(req.params.facilityId);
    const analytics = computeGovernanceAnalyticsForFacility(req.params.facilityId);

    if (req.query.format === 'csv') {
      const rows = [
        ['Metric', 'Value'],
        ['Total Suicide Assessments', String(analytics.total_assessments)],
        ['Low Concern', String(analytics.risk_distribution.low)],
        ['Moderate Concern', String(analytics.risk_distribution.moderate)],
        ['High Concern', String(analytics.risk_distribution.high)],
        ['Imminent Danger / Emergency', String(analytics.risk_distribution.imminent)],
        ['SOS Incidents Total', String(analytics.sos_incidents_total)],
        ['Escalations Triggered', String(analytics.sos_escalations_triggered)],
        ['Avg Acknowledgement (min)', String(analytics.average_acknowledgement_minutes)],
        ['Outstanding Incidents', String(analytics.outstanding_incidents)],
        ['Resolved Incidents', String(analytics.resolved_incidents)],
        ['Follow-up Completion Rate (%)', String(analytics.follow_up_completion_rate_pct)],
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(rows.map((r) => r.join(',')).join('\n'));
    }

    return res.json({ analytics });
  }
);

// ==========================================
// 6. SUPERADMIN TECHNICAL DELIVERY HEALTH (ZERO CLINICAL NOTES OR PATIENT NAMES)
// ==========================================

counsellingCrisisRouter.get(
  '/api/counselling/superadmin/sos-delivery-health',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    if (!reqUser) return res.status(401).json({ error: 'UNAUTHORIZED' });
    if (reqUser.role !== 'superadmin') {
      return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin technical SOS gateway access only.' });
    }

    await evaluateSosEscalationsForFacility();
    const db = ensureCrisisCollections();
    const incidents = db.counsellingSosIncidents || [];

    const deliveryLogs = incidents.flatMap((inc) =>
      inc.notification_attempts.map((a) => ({
        incident_reference: inc.incident_reference,
        facility_id: inc.facility_id,
        facility_name: inc.facility_name,
        channel: a.channel,
        recipient_role: a.recipient_role,
        status: a.status,
        fallback_triggered: a.fallback_triggered,
        fallback_channel: a.fallback_channel,
        retry_count: a.retry_count,
        provider_ref: a.provider_ref,
        error_message: a.error_message,
        sent_at: a.sent_at,
      }))
    );

    return res.json({
      summary: {
        total_incidents: incidents.length,
        total_notification_attempts: deliveryLogs.length,
        delivered_count: deliveryLogs.filter((l) => l.status === 'delivered').length,
        failed_count: deliveryLogs.filter((l) => l.status === 'failed').length,
        fallback_triggered_count: deliveryLogs.filter((l) => l.fallback_triggered).length,
      },
      delivery_logs: deliveryLogs.slice(0, 100),
      privacy_notice: 'Zero client identifiers or clinical notes are exposed on platform technical monitoring.',
    });
  }
);

// ==========================================
// 7. GROUP CEO AGGREGATE CRISIS GOVERNANCE KPI SUMMARY (ZERO IDENTIFIABLE PATIENT DATA)
// ==========================================

counsellingCrisisRouter.get(
  '/api/counselling/ceo/crisis-governance-summary',
  async (req: AuthedReq, res: Response) => {
    const reqUser = resolveReqUser(req);
    if (!reqUser) return res.status(401).json({ error: 'UNAUTHORIZED' });
    if (reqUser.role !== 'klinik_group_ceo') {
      return res.status(403).json({ error: 'FORBIDDEN: Executive CEO governance access only.' });
    }

    await evaluateSosEscalationsForFacility();
    const metrics = computeGovernanceAnalyticsForFacility();
    return res.json({
      governance_summary: metrics,
      privacy_notice: 'Aggregate enterprise governance KPIs only — patient identifiers and clinical notes are strictly redacted.',
    });
  }
);
