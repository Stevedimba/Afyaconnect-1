import type { Response } from 'express';
import {
  CentralizedNotificationPriority,
  FacilityNotificationSettings,
  InAppNotification,
  NotificationAuditEntry,
  NotificationEscalationLog,
  NotificationEscalationRule,
  NotificationLifecycleStatus,
  NotificationModuleCategory,
  NotificationType,
  NotificationWorkflowType,
  UserNotificationPreference,
  UserSession,
} from '../../types';
import { storageManager } from '../storage';
import { supabaseRepository } from '../supabaseRepository';
import { isCentreStaffRole } from '../../data/defaultCentreRbac';
import { notificationRouter } from './framework/NotificationRouter';
import { maskRecipient, normalizeKenyanPhone } from './framework/security';

const PHARMACY_ONLY_TYPES = new Set<NotificationType | string>([
  'new_prescription_ticket',
  'prescription_clarification',
  'prescription_paid',
]);

const PHARMACY_ONLY_WORKFLOWS = new Set<NotificationWorkflowType | string>([
  'prescription_quotation',
  'prescription_fulfillment',
]);

const SUPERADMIN_FORBIDDEN_TYPES = new Set<NotificationType | string>([
  'new_prescription_ticket',
  'prescription_clarification',
  'prescription_paid',
  'new_consultation_request',
  'new_clinical_task',
  'clinical_sos_alert',
  'suicide_crisis_alert',
  'crisis_follow_up_due',
]);

const SUPERADMIN_FORBIDDEN_WORKFLOWS = new Set<NotificationWorkflowType | string>([
  'prescription_quotation',
  'prescription_fulfillment',
  'consultation_request',
  'clinical_task',
  'clinical_crisis',
]);

export interface DispatchNotificationParams {
  id?: string;
  event_key?: string;
  recipient_role: InAppNotification['recipient_role'];
  recipient_roles?: string[];
  recipient_user_id?: string;
  recipient_professional_id?: string;
  pharmacy_id?: string;
  category: 'urgent' | 'action_required' | 'info';
  title: string;
  message: string;
  action_label?: string;
  target_tab?: string;
  reference_id?: string;
  reference_number?: string;
  entity_name?: string;
  notification_type?: NotificationType;
  workflow_type?: NotificationWorkflowType;
  primary_owner_role?: string;
  primary_owner_name?: string;
  escalation_role?: string;
  escalation_reason?: string;
  lifecycle_status?: NotificationLifecycleStatus;
  priority?: 'urgent' | 'pending_review' | 'info';
  priority_level?: CentralizedNotificationPriority;
  module_category?: NotificationModuleCategory;
  related_entity_type?: string;
  related_entity_id?: string;
  action_url?: string;
  metadata?: Record<string, unknown>;
  required_action?: string;
  checklist_items?: string[];
  sla_minutes?: number;
  sms_event?: string;
  sms_payload?: Record<string, unknown>;
  sms_recipients?: string[];
  disable_sms?: boolean;
  enable_escalation?: boolean;
  actor?: { id: string; name: string; role: string };
}

interface SseClientSubscription {
  id: string;
  user: UserSession;
  res: Response;
  connectedAt: number;
}

const sseSubscribers = new Map<string, SseClientSubscription>();
const escalationInFlightKeys = new Set<string>();

function getLiveNotifications(): InAppNotification[] {
  const db = storageManager.getState();
  if (!db.inAppNotifications) {
    db.inAppNotifications = [];
  }
  return db.inAppNotifications;
}

function getFacilitySettingsStore(): FacilityNotificationSettings[] {
  const db = storageManager.getState();
  if (!db.facilityNotificationSettings) {
    db.facilityNotificationSettings = [];
  }
  return db.facilityNotificationSettings;
}

function getEscalationRulesStore(): NotificationEscalationRule[] {
  const db = storageManager.getState();
  if (!db.notificationEscalationRules || db.notificationEscalationRules.length === 0) {
    const now = new Date().toISOString();
    db.notificationEscalationRules = [
      {
        id: 'esc-rule-consultations',
        name: 'Consultation Ticket Unacknowledged SLA',
        event_category: 'Consultations',
        priority_filter: 'ALL',
        reminder_minutes: 5,
        secondary_minutes: 10,
        admin_escalation_minutes: 15,
        max_escalations: 3,
        sms_on_escalation: true,
        is_active: true,
        updated_at: now,
      },
      {
        id: 'esc-rule-pharmacy',
        name: 'Pharmacy Prescription & Order SLA',
        event_category: 'Pharmacy',
        priority_filter: 'HIGH',
        reminder_minutes: 5,
        secondary_minutes: 10,
        admin_escalation_minutes: 15,
        max_escalations: 3,
        sms_on_escalation: true,
        is_active: true,
        updated_at: now,
      },
      {
        id: 'esc-rule-therapy',
        name: 'Therapy & Counselling Allocation SLA',
        event_category: 'Therapy',
        priority_filter: 'HIGH',
        reminder_minutes: 5,
        secondary_minutes: 10,
        admin_escalation_minutes: 15,
        max_escalations: 3,
        sms_on_escalation: true,
        is_active: true,
        updated_at: now,
      },
    ];
  }
  return db.notificationEscalationRules;
}

function getEscalationLogsStore(): NotificationEscalationLog[] {
  const db = storageManager.getState();
  if (!db.notificationEscalationLogs) {
    db.notificationEscalationLogs = [];
  }
  return db.notificationEscalationLogs;
}

function getUserPreferencesStore(): UserNotificationPreference[] {
  const db = storageManager.getState();
  if (!db.userNotificationPreferences) {
    db.userNotificationPreferences = [];
  }
  return db.userNotificationPreferences;
}

function inferPriority(
  category: InAppNotification['category'],
  explicit?: InAppNotification['priority'],
  lifecycle?: NotificationLifecycleStatus,
  priorityLevel?: CentralizedNotificationPriority
): 'urgent' | 'pending_review' | 'info' {
  if (lifecycle === 'OVERDUE' || priorityLevel === 'CRITICAL') return 'urgent';
  if (explicit) return explicit;
  if (priorityLevel === 'HIGH') return 'pending_review';
  if (priorityLevel === 'NORMAL' || priorityLevel === 'LOW') return 'info';
  if (category === 'urgent') return 'urgent';
  if (category === 'action_required') return 'pending_review';
  return 'info';
}

function inferPriorityLevel(
  category: InAppNotification['category'],
  priority: InAppNotification['priority'],
  explicit?: CentralizedNotificationPriority,
  lifecycle?: NotificationLifecycleStatus
): CentralizedNotificationPriority {
  if (explicit) return explicit;
  if (lifecycle === 'OVERDUE') return 'CRITICAL';
  if (category === 'urgent' || priority === 'urgent') return 'CRITICAL';
  if (category === 'action_required' || priority === 'pending_review') return 'HIGH';
  return 'NORMAL';
}

function inferModuleCategory(params: {
  module_category?: NotificationModuleCategory;
  notification_type?: NotificationType;
  workflow_type?: NotificationWorkflowType;
  target_tab?: string;
  title?: string;
  event_key?: string;
}): NotificationModuleCategory {
  if (params.module_category) return params.module_category;
  const tab = (params.target_tab || '').toLowerCase();
  const title = (params.title || '').toLowerCase();
  const key = (params.event_key || '').toLowerCase();
  const wf = String(params.workflow_type || '').toLowerCase();
  const nt = String(params.notification_type || '').toLowerCase();

  if (
    wf === 'clinical_crisis' ||
    tab.includes('counselling') ||
    tab.includes('therapy') ||
    title.includes('counselling') ||
    title.includes('therapy') ||
    title.includes('safeguarding') ||
    key.includes('therapy') ||
    key.includes('counselling')
  ) {
    return 'Therapy';
  }
  if (
    wf === 'prescription_quotation' ||
    wf === 'prescription_fulfillment' ||
    nt === 'new_prescription_ticket' ||
    nt === 'prescription_clarification' ||
    nt === 'prescription_paid' ||
    nt === 'low_stock_alert' ||
    tab.includes('prescription') ||
    tab.includes('inventory') ||
    tab.includes('stock') ||
    title.includes('prescription') ||
    title.includes('otc') ||
    key.includes('pharmacy') ||
    key.includes('rx')
  ) {
    return 'Pharmacy';
  }
  if (
    wf === 'payment_verification' ||
    wf === 'withdrawal_approval' ||
    wf === 'billing_settlement' ||
    wf === 'platform_invoice' ||
    nt === 'payment_verified' ||
    nt === 'payment_failed' ||
    tab.includes('finance') ||
    tab.includes('payment') ||
    tab.includes('settlement') ||
    key.includes('payment') ||
    key.includes('sasapay')
  ) {
    return 'Payments';
  }
  if (
    wf === 'consultation_request' ||
    wf === 'clinical_task' ||
    nt === 'new_consultation_request' ||
    nt === 'consultation_payment_verified' ||
    nt === 'new_clinical_task' ||
    tab.includes('consultation') ||
    title.includes('consultation') ||
    key.includes('consultation')
  ) {
    return 'Consultations';
  }
  return 'System Alerts';
}

function isFinalStatus(status?: NotificationLifecycleStatus): boolean {
  return status === 'COMPLETED' || status === 'REJECTED';
}

function isPrescriptionNotification(n: InAppNotification): boolean {
  if (n.notification_type && PHARMACY_ONLY_TYPES.has(n.notification_type)) return true;
  if (n.workflow_type && PHARMACY_ONLY_WORKFLOWS.has(n.workflow_type)) return true;
  const tab = (n.target_tab || '').toLowerCase();
  if (tab.includes('prescriptions:tickets') || tab === 'prescription_tickets' || tab === 'tickets') return true;
  const t = (n.title || '').toLowerCase();
  if (
    t.includes('new prescription ticket') ||
    t.includes('prescription ticket') ||
    t.includes('quotation') ||
    t.includes('clarification response') ||
    t.includes('paid prescription') ||
    t.includes('order paid – ready to pack')
  ) {
    return true;
  }
  return false;
}

function isClinicalNotification(n: InAppNotification): boolean {
  if (
    n.notification_type === 'new_consultation_request' ||
    n.notification_type === 'consultation_payment_verified' ||
    n.notification_type === 'new_clinical_task' ||
    n.notification_type === 'clinical_sos_alert' ||
    n.notification_type === 'suicide_crisis_alert' ||
    n.notification_type === 'crisis_follow_up_due'
  ) {
    return true;
  }
  if (
    n.workflow_type === 'consultation_request' ||
    n.workflow_type === 'clinical_task' ||
    n.workflow_type === 'clinical_crisis'
  ) {
    return true;
  }
  return false;
}

async function persistNotificationToSupabase(n: InAppNotification): Promise<void> {
  if (!supabaseRepository.isConfigured()) return;
  const client = supabaseRepository.getAdminClient();
  if (!client) return;
  try {
    await client.from('notifications').upsert(
      {
        id: n.id,
        facility_id: n.pharmacy_id || null,
        recipient_user_id: n.recipient_user_id || null,
        recipient_role: n.recipient_role,
        recipient_roles: n.recipient_roles || [],
        recipient_professional_id: n.recipient_professional_id || null,
        module_category: n.module_category || 'System Alerts',
        event_key: n.event_key || n.notification_type || 'system_alert',
        priority_level: n.priority_level || 'NORMAL',
        title: n.title,
        message: n.message,
        related_entity_type: n.related_entity_type || null,
        related_entity_id: n.related_entity_id || n.reference_id || null,
        reference_number: n.reference_number || null,
        action_url: n.action_url || n.target_tab || null,
        lifecycle_status: n.lifecycle_status || 'NEW',
        is_read: Boolean(n.read),
        read_at: n.read_at || null,
        acknowledged_at: n.acknowledged_at || null,
        acknowledged_by_id: n.acknowledged_by_id || null,
        acknowledged_by_name: n.acknowledged_by_name || null,
        dismissed_at: n.dismissed_at || null,
        escalated_level: n.escalated_level || 0,
        escalated_at: n.escalated_at || null,
        next_escalation_at: n.next_escalation_at || null,
        sms_sent: Boolean(n.sms_sent),
        sms_status: n.sms_status || null,
        idempotency_key: n.idempotency_key || n.event_key || null,
        metadata: n.metadata || {},
        created_at: n.timestamp,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch (err: any) {
    console.warn('[NotificationEngine] Supabase notification sync skipped:', err?.message || err);
  }
}

async function persistFacilitySettingsToSupabase(settings: FacilityNotificationSettings): Promise<void> {
  if (!supabaseRepository.isConfigured()) return;
  const client = supabaseRepository.getAdminClient();
  if (!client) return;
  try {
    await client.from('facility_notification_settings').upsert(
      {
        facility_id: settings.facility_id,
        sms_enabled: settings.sms_enabled,
        in_app_enabled: settings.in_app_enabled,
        sound_alert_enabled: settings.sound_alert_enabled,
        primary_contact_user_id: settings.primary_contact_user_id || null,
        primary_contact_name: settings.primary_contact_name || null,
        primary_contact_phone: settings.primary_contact_phone || null,
        primary_contact_email: settings.primary_contact_email || null,
        secondary_contact_user_id: settings.secondary_contact_user_id || null,
        secondary_contact_name: settings.secondary_contact_name || null,
        secondary_contact_phone: settings.secondary_contact_phone || null,
        secondary_contact_email: settings.secondary_contact_email || null,
        sms_recipient_phones: settings.sms_recipient_phones || [],
        in_app_recipient_user_ids: settings.in_app_recipient_user_ids || [],
        category_toggles: settings.category_toggles || {},
        per_doctor_preferences: settings.per_doctor_preferences || {},
        escalation_override: settings.escalation_override || {},
        updated_at: settings.updated_at,
        updated_by_id: settings.updated_by_id || null,
      },
      { onConflict: 'facility_id' }
    );
  } catch (err: any) {
    console.warn('[NotificationEngine] Supabase settings sync skipped:', err?.message || err);
  }
}

async function persistEscalationLogToSupabase(entry: NotificationEscalationLog): Promise<void> {
  if (!supabaseRepository.isConfigured()) return;
  const client = supabaseRepository.getAdminClient();
  if (!client) return;
  try {
    await client.from('notification_escalations').upsert(
      {
        id: entry.id,
        notification_id: entry.notification_id,
        facility_id: entry.facility_id || null,
        escalation_level: entry.escalation_level,
        target_role: entry.target_role,
        target_user_id: entry.target_user_id || null,
        target_phone_masked: entry.target_phone_masked || null,
        channel: entry.channel,
        reason: entry.reason,
        sms_log_id: entry.sms_log_id || null,
        created_at: entry.created_at,
      },
      { onConflict: 'id' }
    );
  } catch (err: any) {
    console.warn('[NotificationEngine] Supabase escalation sync skipped:', err?.message || err);
  }
}

function sendSseFrame(res: Response, eventName: string, data: unknown): void {
  try {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Ignore closed client stream
  }
}

export function subscribeNotificationStream(user: UserSession, res: Response): () => void {
  const id = `sse-${user.id}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sub: SseClientSubscription = { id, user, res, connectedAt: Date.now() };
  sseSubscribers.set(id, sub);

  const snapshot = getNotificationsForUser(user);
  sendSseFrame(res, 'connected', {
    stream_id: id,
    user_id: user.id,
    server_time: new Date().toISOString(),
    unread_count: snapshot.unread_count,
    actionable_count: snapshot.actionable_count,
    overdue_count: snapshot.overdue_count,
  });

  const keepAlive = setInterval(() => {
    sendSseFrame(res, 'ping', { ts: Date.now() });
  }, 20_000);
  keepAlive.unref?.();

  const cleanup = () => {
    clearInterval(keepAlive);
    sseSubscribers.delete(id);
  };
  res.on('close', cleanup);
  res.on('error', cleanup);
  return cleanup;
}

export function broadcastRealtimeNotificationEvent(
  eventName:
    | 'notification:created'
    | 'notification:updated'
    | 'notification:acknowledged'
    | 'notification:escalated'
    | 'queue:refresh',
  notification?: InAppNotification,
  extra?: Record<string, unknown>
): void {
  for (const [subId, sub] of sseSubscribers.entries()) {
    if (sub.res.writableEnded || sub.res.destroyed) {
      sseSubscribers.delete(subId);
      continue;
    }
    if (notification) {
      if (!canUserAccessNotification(sub.user, notification)) continue;
      const summary = getNotificationsForUser(sub.user);
      sendSseFrame(sub.res, eventName, {
        notification,
        unread_count: summary.unread_count,
        actionable_count: summary.actionable_count,
        overdue_count: summary.overdue_count,
        ...(extra || {}),
      });
    } else {
      const targetUserId = typeof extra?.user_id === 'string' ? extra.user_id : undefined;
      const targetFacilityId = typeof extra?.facility_id === 'string' ? extra.facility_id : undefined;
      if (targetUserId && sub.user.id !== targetUserId) continue;
      if (targetFacilityId && sub.user.role !== 'superadmin' && sub.user.pharmacy_id !== targetFacilityId) continue;
      const summary = getNotificationsForUser(sub.user);
      sendSseFrame(sub.res, eventName, {
        unread_count: summary.unread_count,
        actionable_count: summary.actionable_count,
        overdue_count: summary.overdue_count,
        ...(extra || {}),
      });
    }
  }
}

function resolveDefaultRuleForNotification(
  moduleCategory: NotificationModuleCategory,
  facilitySettings?: FacilityNotificationSettings
): {
  reminderMinutes: number;
  secondaryMinutes: number;
  adminMinutes: number;
  smsOnEscalation: boolean;
} {
  if (facilitySettings?.escalation_override?.enabled) {
    return {
      reminderMinutes: Math.max(1, Number(facilitySettings.escalation_override.reminder_minutes || 5)),
      secondaryMinutes: Math.max(2, Number(facilitySettings.escalation_override.secondary_minutes || 10)),
      adminMinutes: Math.max(3, Number(facilitySettings.escalation_override.admin_escalation_minutes || 15)),
      smsOnEscalation: true,
    };
  }
  const rules = getEscalationRulesStore().filter((r) => r.is_active);
  const match =
    rules.find((r) => r.event_category === moduleCategory) ||
    rules.find((r) => r.event_category === 'ALL') ||
    rules[0];
  return {
    reminderMinutes: Math.max(1, Number(match?.reminder_minutes || 5)),
    secondaryMinutes: Math.max(2, Number(match?.secondary_minutes || 10)),
    adminMinutes: Math.max(3, Number(match?.admin_escalation_minutes || 15)),
    smsOnEscalation: match ? Boolean(match.sms_on_escalation) : true,
  };
}

export function getFacilityNotificationSettings(facilityId: string): FacilityNotificationSettings {
  const store = getFacilitySettingsStore();
  const existing = store.find((s) => s.facility_id === facilityId);
  if (existing) return existing;

  const db = storageManager.getState();
  const facility = db.pharmacies.find((f) => f.id === facilityId);
  const facilityAdmins = db.users.filter(
    (u) =>
      u.pharmacy_id === facilityId &&
      u.status === 'active' &&
      ['admin', 'centre_owner', 'centre_admin', 'clinical_director', 'pharmacist'].includes(u.role)
  );
  const primaryUser =
    facilityAdmins.find((u) => ['admin', 'centre_owner', 'centre_admin'].includes(u.role)) || facilityAdmins[0];
  const secondaryUser = facilityAdmins.find((u) => u.id !== primaryUser?.id);

  const phones: string[] = [];
  for (const candidate of [primaryUser?.phone, facility?.phone, secondaryUser?.phone]) {
    if (!candidate) continue;
    const norm = normalizeKenyanPhone(candidate);
    if (norm.ok && norm.e164 && !phones.includes(norm.e164)) {
      phones.push(norm.e164);
    }
  }

  const created: FacilityNotificationSettings = {
    facility_id: facilityId,
    facility_name: facility?.name || 'Facility',
    sms_enabled: true,
    in_app_enabled: true,
    sound_alert_enabled: true,
    primary_contact_user_id: primaryUser?.id,
    primary_contact_name: primaryUser?.name || facility?.name,
    primary_contact_phone: primaryUser?.phone || facility?.phone || '',
    primary_contact_email: primaryUser?.email || facility?.email || '',
    secondary_contact_user_id: secondaryUser?.id,
    secondary_contact_name: secondaryUser?.name || '',
    secondary_contact_phone: secondaryUser?.phone || '',
    secondary_contact_email: secondaryUser?.email || '',
    sms_recipient_phones: phones,
    in_app_recipient_user_ids: facilityAdmins.map((u) => u.id),
    category_toggles: {
      Consultations: { in_app: true, sms: true },
      Pharmacy: { in_app: true, sms: true },
      Therapy: { in_app: true, sms: true },
      Payments: { in_app: true, sms: true },
      'System Alerts': { in_app: true, sms: false },
    },
    per_doctor_preferences: {},
    escalation_override: {
      enabled: false,
      reminder_minutes: 5,
      secondary_minutes: 10,
      admin_escalation_minutes: 15,
    },
    updated_at: new Date().toISOString(),
  };

  store.push(created);
  return created;
}

export function updateFacilityNotificationSettings(
  facilityId: string,
  patch: Partial<FacilityNotificationSettings>,
  actor: UserSession
): FacilityNotificationSettings {
  const current = getFacilityNotificationSettings(facilityId);
  const now = new Date().toISOString();

  if (typeof patch.sms_enabled === 'boolean') current.sms_enabled = patch.sms_enabled;
  if (typeof patch.in_app_enabled === 'boolean') current.in_app_enabled = patch.in_app_enabled;
  if (typeof patch.sound_alert_enabled === 'boolean') current.sound_alert_enabled = patch.sound_alert_enabled;

  if (patch.primary_contact_user_id !== undefined) current.primary_contact_user_id = patch.primary_contact_user_id;
  if (patch.primary_contact_name !== undefined) current.primary_contact_name = patch.primary_contact_name;
  if (patch.primary_contact_phone !== undefined) current.primary_contact_phone = patch.primary_contact_phone;
  if (patch.primary_contact_email !== undefined) current.primary_contact_email = patch.primary_contact_email;

  if (patch.secondary_contact_user_id !== undefined) current.secondary_contact_user_id = patch.secondary_contact_user_id;
  if (patch.secondary_contact_name !== undefined) current.secondary_contact_name = patch.secondary_contact_name;
  if (patch.secondary_contact_phone !== undefined) current.secondary_contact_phone = patch.secondary_contact_phone;
  if (patch.secondary_contact_email !== undefined) current.secondary_contact_email = patch.secondary_contact_email;

  if (Array.isArray(patch.sms_recipient_phones)) {
    const cleanPhones: string[] = [];
    for (const raw of patch.sms_recipient_phones) {
      const trimmed = String(raw || '').trim();
      if (!trimmed) continue;
      const norm = normalizeKenyanPhone(trimmed);
      const val = norm.ok && norm.e164 ? norm.e164 : trimmed;
      if (!cleanPhones.includes(val)) cleanPhones.push(val);
    }
    current.sms_recipient_phones = cleanPhones;
  }
  if (Array.isArray(patch.in_app_recipient_user_ids)) {
    current.in_app_recipient_user_ids = Array.from(new Set(patch.in_app_recipient_user_ids.map(String)));
  }
  if (patch.category_toggles && typeof patch.category_toggles === 'object') {
    current.category_toggles = {
      ...current.category_toggles,
      ...patch.category_toggles,
    };
  }
  if (patch.per_doctor_preferences && typeof patch.per_doctor_preferences === 'object') {
    current.per_doctor_preferences = {
      ...current.per_doctor_preferences,
      ...patch.per_doctor_preferences,
    };
  }
  if (patch.escalation_override && typeof patch.escalation_override === 'object') {
    current.escalation_override = {
      enabled: Boolean(patch.escalation_override.enabled),
      reminder_minutes: Math.max(1, Number(patch.escalation_override.reminder_minutes || 5)),
      secondary_minutes: Math.max(2, Number(patch.escalation_override.secondary_minutes || 10)),
      admin_escalation_minutes: Math.max(3, Number(patch.escalation_override.admin_escalation_minutes || 15)),
    };
  }

  current.updated_at = now;
  current.updated_by_id = actor.id;
  storageManager.saveImmediate();
  void persistFacilitySettingsToSupabase(current);
  return current;
}

export function listAllFacilityNotificationSettings(): FacilityNotificationSettings[] {
  const db = storageManager.getState();
  return (db.pharmacies || []).map((f) => getFacilityNotificationSettings(f.id));
}

export function getEscalationRules(): NotificationEscalationRule[] {
  return getEscalationRulesStore();
}

export function updateEscalationRules(
  rules: NotificationEscalationRule[],
  actor: UserSession
): NotificationEscalationRule[] {
  const db = storageManager.getState();
  const now = new Date().toISOString();
  db.notificationEscalationRules = rules.map((r) => ({
    ...r,
    reminder_minutes: Math.max(1, Number(r.reminder_minutes || 5)),
    secondary_minutes: Math.max(2, Number(r.secondary_minutes || 10)),
    admin_escalation_minutes: Math.max(3, Number(r.admin_escalation_minutes || 15)),
    max_escalations: Math.max(1, Number(r.max_escalations || 3)),
    updated_at: now,
    updated_by_id: actor.id,
  }));
  storageManager.saveImmediate();
  return db.notificationEscalationRules;
}

export function getEscalationLogs(filters?: { facility_id?: string; limit?: number }): NotificationEscalationLog[] {
  let logs = [...getEscalationLogsStore()];
  if (filters?.facility_id) {
    logs = logs.filter((l) => l.facility_id === filters.facility_id);
  }
  return logs.slice(0, filters?.limit || 100);
}

export function getUserNotificationPreferences(userId: string): UserNotificationPreference {
  const store = getUserPreferencesStore();
  const existing = store.find((p) => p.user_id === userId);
  if (existing) return existing;
  const created: UserNotificationPreference = {
    user_id: userId,
    sound_enabled: true,
    banner_enabled: true,
    in_app_categories: {
      Consultations: true,
      Pharmacy: true,
      Therapy: true,
      Payments: true,
      'System Alerts': true,
    },
    updated_at: new Date().toISOString(),
  };
  store.push(created);
  return created;
}

export function updateUserNotificationPreferences(
  userId: string,
  patch: Partial<UserNotificationPreference>
): UserNotificationPreference {
  const current = getUserNotificationPreferences(userId);
  if (typeof patch.sound_enabled === 'boolean') current.sound_enabled = patch.sound_enabled;
  if (typeof patch.banner_enabled === 'boolean') current.banner_enabled = patch.banner_enabled;
  if (patch.in_app_categories && typeof patch.in_app_categories === 'object') {
    current.in_app_categories = {
      ...current.in_app_categories,
      ...patch.in_app_categories,
    };
  }
  current.updated_at = new Date().toISOString();
  storageManager.saveImmediate();
  return current;
}

export async function triggerFacilitySafeTestSms(params: {
  facilityId: string;
  phone?: string;
  actor: UserSession;
  testMode?: boolean;
}) {
  const settings = getFacilityNotificationSettings(params.facilityId);
  const targetPhone =
    (params.phone || '').trim() ||
    settings.primary_contact_phone ||
    settings.sms_recipient_phones[0] ||
    '';

  if (!targetPhone) {
    return {
      ok: false,
      error: 'No valid recipient phone configured for this facility.',
      code: 'NO_RECIPIENT_PHONE',
    };
  }

  const refCode = `TST-${String(Date.now()).slice(-4)}`;
  const smsRes = await notificationRouter.sendNotification({
    userId: params.actor.id,
    actorUserId: params.actor.id,
    role: params.actor.role,
    facilityId: params.facilityId,
    profileType: 'facility',
    event: 'facility_test_sms',
    category: 'transactional',
    priority: 'HIGH',
    channel: 'sms',
    recipient: targetPhone,
    payload: {
      facility_name: settings.facility_name || 'Facility',
      reference_code: refCode,
    },
    testMode: params.testMode === true,
    skipRateLimit: false,
    queueRetryOnFailure: false,
  });

  const notif = dispatchNotification({
    recipient_role: params.actor.role as any,
    recipient_user_id: params.actor.id,
    pharmacy_id: params.facilityId,
    category: 'info',
    priority_level: 'NORMAL',
    module_category: 'System Alerts',
    title: `[TEST] Notification Verification (${refCode})`,
    message: `Test notification & MobileSasa SMS verification triggered for ${settings.facility_name || 'facility'}. Zero patient data included.`,
    reference_number: refCode,
    action_label: 'View Settings',
    target_tab: 'settings',
    disable_sms: true,
    actor: { id: params.actor.id, name: params.actor.name, role: params.actor.role },
  });

  notif.sms_sent = smsRes.ok;
  notif.sms_status = smsRes.deliveryStatus || smsRes.status;

  return {
    ok: smsRes.ok,
    sms_result: smsRes,
    notification: notif,
    error: smsRes.error,
  };
}

function collectScopedSmsRecipients(params: {
  facilityId: string;
  moduleCategory: NotificationModuleCategory;
  priorityLevel: CentralizedNotificationPriority;
  recipientProfessionalId?: string;
  recipientUserId?: string;
  explicitRecipients?: string[];
}): string[] {
  const db = storageManager.getState();
  const settings = getFacilityNotificationSettings(params.facilityId);
  if (!settings.sms_enabled) return [];
  const catCfg = settings.category_toggles?.[params.moduleCategory];
  if (catCfg && catCfg.sms === false) return [];

  const phones: string[] = [];
  const pushPhone = (raw?: string) => {
    if (!raw) return;
    const norm = normalizeKenyanPhone(raw);
    if (norm.ok && norm.e164 && !phones.includes(norm.e164)) {
      phones.push(norm.e164);
    }
  };

  if (Array.isArray(params.explicitRecipients)) {
    for (const r of params.explicitRecipients) pushPhone(r);
  }

  // 1. Assigned doctor / practitioner preference
  if (params.recipientProfessionalId) {
    const docPref = settings.per_doctor_preferences?.[params.recipientProfessionalId];
    if (!docPref || docPref.sms !== false) {
      if (docPref?.phone) pushPhone(docPref.phone);
      const prof = (db.professionals || []).find(
        (p) => p.id === params.recipientProfessionalId && p.facility_id === params.facilityId
      );
      if (prof?.phone) pushPhone(prof.phone);
      if (prof?.user_id) {
        const docUser = (db.users || []).find((u) => u.id === prof.user_id && u.pharmacy_id === params.facilityId);
        if (docUser?.phone) pushPhone(docUser.phone);
      }
    }
  }

  // 2. Direct assigned user within facility
  if (params.recipientUserId) {
    const directUser = (db.users || []).find(
      (u) => u.id === params.recipientUserId && u.pharmacy_id === params.facilityId && u.status === 'active'
    );
    if (directUser?.phone) pushPhone(directUser.phone);
  }

  // 3. Facility Primary Contact (always alert primary contact for operational tickets, NEVER all employees)
  if (settings.primary_contact_phone) {
    pushPhone(settings.primary_contact_phone);
  } else if (settings.primary_contact_user_id) {
    const pcUser = (db.users || []).find(
      (u) => u.id === settings.primary_contact_user_id && u.pharmacy_id === params.facilityId
    );
    if (pcUser?.phone) pushPhone(pcUser.phone);
  }

  // 4. For CRITICAL urgent alerts or when primary contact missing, include secondary/configured recipients (capped at 3)
  if (params.priorityLevel === 'CRITICAL' || phones.length === 0) {
    if (settings.secondary_contact_phone) pushPhone(settings.secondary_contact_phone);
    for (const configured of settings.sms_recipient_phones || []) {
      if (phones.length >= 3) break;
      pushPhone(configured);
    }
    if (phones.length === 0) {
      const fac = (db.pharmacies || []).find((p) => p.id === params.facilityId);
      if (fac?.phone) pushPhone(fac.phone);
    }
  }

  return phones.slice(0, 3);
}

async function dispatchFacilitySmsAsync(params: {
  notification: InAppNotification;
  smsEvent: string;
  smsPayload: Record<string, unknown>;
  explicitRecipients?: string[];
}): Promise<void> {
  const n = params.notification;
  const facilityId = n.pharmacy_id;
  if (!facilityId) return;

  const recipients = collectScopedSmsRecipients({
    facilityId,
    moduleCategory: n.module_category || 'System Alerts',
    priorityLevel: n.priority_level || 'NORMAL',
    recipientProfessionalId: n.recipient_professional_id,
    recipientUserId: n.recipient_user_id,
    explicitRecipients: params.explicitRecipients,
  });

  if (recipients.length === 0) {
    n.sms_sent = false;
    n.sms_status = 'SKIPPED_NO_RECIPIENT_OR_DISABLED';
    void persistNotificationToSupabase(n);
    return;
  }

  let anyAccepted = false;
  let lastStatus = 'FAILED';

  const facilitySettings = getFacilityNotificationSettings(facilityId);
  const resolvedFacilityName = facilitySettings?.facility_name || n.entity_name || 'Facility';

  for (const phone of recipients) {
    const idemp = n.idempotency_key
      ? `sms:${n.idempotency_key}:${params.smsEvent}:${phone}`
      : `sms:${n.id}:${params.smsEvent}:${phone}`;

    try {
      const res = await notificationRouter.sendNotification({
        facilityId,
        userId: n.recipient_user_id,
        role: n.recipient_role,
        profileType: 'facility',
        event: params.smsEvent,
        category: 'transactional',
        priority: n.priority_level || 'NORMAL',
        channel: 'sms',
        recipient: phone,
        payload: {
          facility_name: resolvedFacilityName,
          ...params.smsPayload,
          target_facility_id: facilityId,
        },
        idempotencyKey: idemp,
        queueRetryOnFailure: true,
        notificationId: n.id,
      });
      if (res.ok) {
        anyAccepted = true;
        lastStatus = res.deliveryStatus || res.status || 'ACCEPTED';
      } else {
        lastStatus = res.jobId ? 'FAILED_RETRY_QUEUED' : res.code || 'FAILED';
      }
    } catch (err: any) {
      lastStatus = 'FAILED_RETRY_QUEUED';
      console.warn('[NotificationEngine] Non-blocking SMS dispatch error:', err?.message || err);
    }
  }

  n.sms_sent = anyAccepted;
  n.sms_status = anyAccepted ? 'ACCEPTED' : lastStatus;
  storageManager.scheduleSave();
  void persistNotificationToSupabase(n);
}

/**
 * Centralized role-safe dispatcher with event_key deduplication, escalation schedule,
 * real-time SSE broadcast, and non-blocking MobileSasa SMS integration.
 */
export function dispatchNotification(params: DispatchNotificationParams): InAppNotification {
  const list = getLiveNotifications();
  const now = new Date().toISOString();

  // Enforce strict prescription/clinical isolation: NEVER route Rx tickets to superadmin
  let safeRole = params.recipient_role;
  let safeRoles = params.recipient_roles ? [...params.recipient_roles] : undefined;
  const isRx =
    (params.notification_type && PHARMACY_ONLY_TYPES.has(params.notification_type)) ||
    (params.workflow_type && PHARMACY_ONLY_WORKFLOWS.has(params.workflow_type));

  if (isRx) {
    if (safeRole === 'superadmin' || safeRole === 'all') {
      safeRole = 'pharmacist';
    }
    if (safeRoles) {
      safeRoles = safeRoles.filter((r) => r !== 'superadmin' && r !== 'all');
      if (safeRoles.length === 0) safeRoles = ['pharmacist', 'admin'];
    }
    if (!params.pharmacy_id) {
      throw new Error('Prescription notifications must be scoped to a valid pharmacy_id.');
    }
  }

  const moduleCategory = inferModuleCategory(params);
  const initialLifecycle: NotificationLifecycleStatus = params.lifecycle_status || 'NEW';
  const priority = inferPriority(params.category, params.priority, initialLifecycle, params.priority_level);
  const priorityLevel = inferPriorityLevel(params.category, priority, params.priority_level, initialLifecycle);

  const facilitySettings = params.pharmacy_id ? getFacilityNotificationSettings(params.pharmacy_id) : undefined;
  const slaMinutes =
    params.sla_minutes ??
    (params.category === 'urgent' ? 30 : params.category === 'action_required' ? 120 : undefined);
  const slaDueAt = slaMinutes ? new Date(Date.now() + slaMinutes * 60 * 1000).toISOString() : undefined;

  const shouldScheduleEscalation =
    !isFinalStatus(initialLifecycle) &&
    (params.enable_escalation ??
      (Boolean(params.pharmacy_id) &&
        (moduleCategory === 'Consultations' ||
          moduleCategory === 'Pharmacy' ||
          moduleCategory === 'Therapy' ||
          priorityLevel === 'CRITICAL' ||
          priorityLevel === 'HIGH') &&
        params.category !== 'info'));

  const rule = shouldScheduleEscalation
    ? resolveDefaultRuleForNotification(moduleCategory, facilitySettings)
    : undefined;
  const nextEscalationAt = rule
    ? new Date(Date.now() + rule.reminderMinutes * 60_000).toISOString()
    : undefined;

  // Deduplicate active notification with the same event_key / idempotency_key
  const dedupKey = params.event_key;
  if (dedupKey) {
    const existing = list.find(
      (n) => (n.event_key === dedupKey || n.idempotency_key === dedupKey) && !isFinalStatus(n.lifecycle_status)
    );
    if (existing) {
      existing.title = params.title;
      existing.message = params.message;
      existing.category = params.category;
      existing.priority = priority;
      existing.priority_level = priorityLevel;
      existing.module_category = moduleCategory;
      existing.timestamp = now;
      existing.action_label = params.action_label ?? existing.action_label;
      existing.target_tab = params.target_tab ?? existing.target_tab;
      existing.action_url = params.action_url ?? existing.action_url ?? params.target_tab;
      existing.reference_id = params.reference_id ?? existing.reference_id;
      existing.reference_number = params.reference_number ?? existing.reference_number;
      existing.related_entity_type = params.related_entity_type ?? existing.related_entity_type;
      existing.related_entity_id = params.related_entity_id ?? existing.related_entity_id ?? params.reference_id;
      existing.entity_name = params.entity_name ?? existing.entity_name;
      existing.required_action = params.required_action ?? existing.required_action;
      existing.checklist_items = params.checklist_items ?? existing.checklist_items;
      if (params.metadata) existing.metadata = { ...(existing.metadata || {}), ...params.metadata };
      if (params.lifecycle_status) existing.lifecycle_status = params.lifecycle_status;
      if (params.lifecycle_status === 'ACTION_REQUIRED' || params.lifecycle_status === 'NEW') {
        existing.read = false;
        existing.dismissed_at = undefined;
      }
      if (nextEscalationAt && !existing.acknowledged_at && !existing.next_escalation_at) {
        existing.next_escalation_at = nextEscalationAt;
      }
      existing.audit_trail = existing.audit_trail || [];
      existing.audit_trail.push({
        event: 'UPDATED',
        actor_id: params.actor?.id || 'system',
        actor_name: params.actor?.name || 'System',
        actor_role: params.actor?.role || 'system',
        timestamp: now,
        details: `Notification refreshed via ${dedupKey}`,
      });
      storageManager.scheduleSave();
      void persistNotificationToSupabase(existing);
      broadcastRealtimeNotificationEvent('notification:updated', existing);
      return existing;
    }
  }

  const audit: NotificationAuditEntry = {
    event: 'CREATED',
    actor_id: params.actor?.id || 'system',
    actor_name: params.actor?.name || 'AfyaConnect Workflow',
    actor_role: params.actor?.role || 'system',
    timestamp: now,
    details: params.required_action || params.title,
  };

  const created: InAppNotification = {
    id: params.id || `notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    recipient_role: safeRole,
    recipient_roles: safeRoles,
    recipient_user_id: params.recipient_user_id,
    recipient_professional_id: params.recipient_professional_id,
    pharmacy_id: params.pharmacy_id,
    category: params.category,
    title: params.title,
    message: params.message,
    timestamp: now,
    read: false,
    action_label: params.action_label,
    target_tab: params.target_tab,
    action_url: params.action_url || params.target_tab,
    reference_id: params.reference_id,
    related_entity_type: params.related_entity_type,
    related_entity_id: params.related_entity_id || params.reference_id,
    event_key: params.event_key,
    idempotency_key: params.event_key,
    notification_type: params.notification_type,
    workflow_type: params.workflow_type,
    module_category: moduleCategory,
    primary_owner_role: params.primary_owner_role,
    primary_owner_name: params.primary_owner_name,
    escalation_role: params.escalation_role,
    escalation_reason: params.escalation_reason,
    lifecycle_status: initialLifecycle,
    priority,
    priority_level: priorityLevel,
    reference_number: params.reference_number,
    entity_name: params.entity_name,
    required_action: params.required_action,
    checklist_items: params.checklist_items,
    sla_due_at: slaDueAt,
    escalated_level: 0,
    next_escalation_at: nextEscalationAt,
    sms_sent: false,
    sms_status: params.disable_sms ? 'IN_APP_ONLY' : 'PENDING',
    metadata: params.metadata,
    audit_trail: [audit],
  };

  list.unshift(created);
  if (list.length > 500) {
    const active = list.filter((n) => !isFinalStatus(n.lifecycle_status));
    const finished = list.filter((n) => isFinalStatus(n.lifecycle_status));
    const merged = [...active, ...finished].slice(0, 500);
    list.length = 0;
    list.push(...merged);
  }

  storageManager.scheduleSave();
  void persistNotificationToSupabase(created);
  broadcastRealtimeNotificationEvent('notification:created', created);

  if (!params.disable_sms && params.sms_event && params.pharmacy_id) {
    void dispatchFacilitySmsAsync({
      notification: created,
      smsEvent: params.sms_event,
      smsPayload: params.sms_payload || {
        ticket_ref: params.reference_number || params.reference_id || 'Ticket',
        service_type: moduleCategory,
      },
      explicitRecipients: params.sms_recipients,
    });
  }

  return created;
}

/**
 * Sync notification lifecycle state when the underlying business action progresses or completes.
 * Acknowledging (read=true) is kept strictly separate from action completion (COMPLETED/REJECTED).
 */
export function syncNotificationLifecycle(params: {
  event_key?: string;
  reference_id?: string;
  notification_types?: NotificationType[];
  lifecycle_status: NotificationLifecycleStatus;
  actor?: { id: string; name: string; role: string };
  details?: string;
}): number {
  const list = getLiveNotifications();
  const now = new Date().toISOString();
  let updated = 0;

  for (const n of list) {
    const keyMatch = params.event_key ? n.event_key === params.event_key : false;
    const refMatch = params.reference_id ? n.reference_id === params.reference_id : false;
    if (!keyMatch && !refMatch) continue;
    if (params.notification_types && params.notification_types.length > 0) {
      if (!n.notification_type || !params.notification_types.includes(n.notification_type)) {
        continue;
      }
    }
    if (isFinalStatus(n.lifecycle_status) && params.lifecycle_status !== 'NEW' && params.lifecycle_status !== 'ACTION_REQUIRED') {
      continue;
    }

    n.lifecycle_status = params.lifecycle_status;
    if (params.lifecycle_status === 'OVERDUE') {
      n.priority = 'urgent';
      n.priority_level = 'CRITICAL';
      n.category = 'urgent';
    }
    if (params.lifecycle_status === 'COMPLETED' || params.lifecycle_status === 'REJECTED') {
      n.actioned_at = now;
      n.actioned_by_id = params.actor?.id || 'system';
      n.actioned_by_name = params.actor?.name || 'System';
      n.read = true;
      n.read_at = n.read_at || now;
      n.next_escalation_at = undefined;
    }

    n.audit_trail = n.audit_trail || [];
    n.audit_trail.push({
      event:
        params.lifecycle_status === 'COMPLETED'
          ? 'COMPLETED'
          : params.lifecycle_status === 'REJECTED'
            ? 'REJECTED'
            : params.lifecycle_status === 'IN_PROGRESS'
              ? 'IN_PROGRESS'
              : params.lifecycle_status === 'OVERDUE'
                ? 'ESCALATED'
                : 'UPDATED',
      actor_id: params.actor?.id || 'system',
      actor_name: params.actor?.name || 'System',
      actor_role: params.actor?.role || 'system',
      timestamp: now,
      details: params.details,
    });
    updated += 1;
    void persistNotificationToSupabase(n);
    broadcastRealtimeNotificationEvent('notification:updated', n);
  }
  return updated;
}

/**
 * Automated Escalation Monitor:
 * Level 1 (default 5m): 1st unacknowledged reminder
 * Level 2 (default 10m): Secondary facility contact escalation + SMS
 * Level 3 (default 15m): Facility Admin escalation + CRITICAL OVERDUE state + SMS
 */
export function evaluateEscalationEngine(nowMsOverride?: number): NotificationEscalationLog[] {
  const list = getLiveNotifications();
  const db = storageManager.getState();
  const escalationLogs = getEscalationLogsStore();
  const nowMs = nowMsOverride ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const newLogs: NotificationEscalationLog[] = [];

  for (const n of list) {
    if (isFinalStatus(n.lifecycle_status)) continue;
    if (n.acknowledged_at) continue;

    // 1. Multi-level escalation rules (Consultations, Pharmacy, Therapy, Urgent tickets)
    if (n.next_escalation_at) {
      const nextMs = Date.parse(n.next_escalation_at);
      if (!Number.isNaN(nextMs) && nowMs >= nextMs) {
        const currentLevel = Number(n.escalated_level || 0);
        const targetLevel = currentLevel + 1;
        const facilitySettings = n.pharmacy_id ? getFacilityNotificationSettings(n.pharmacy_id) : undefined;
        const moduleCat = n.module_category || 'System Alerts';
        const ruleCfg = resolveDefaultRuleForNotification(moduleCat, facilitySettings);
        const createdMs = Date.parse(n.timestamp) || nowMs;

        if (targetLevel <= 3) {
          const dedupId = `${n.id}:L${targetLevel}`;
          const alreadyLogged =
            escalationInFlightKeys.has(dedupId) ||
            escalationLogs.some((e) => e.notification_id === n.id && e.escalation_level === targetLevel);

          if (!alreadyLogged) {
            escalationInFlightKeys.add(dedupId);

            let targetRole = 'primary_contact';
            let targetUserId = facilitySettings?.primary_contact_user_id;
            let targetPhone = facilitySettings?.primary_contact_phone;

            if (targetLevel === 2) {
              targetRole = 'secondary_contact';
              targetUserId = facilitySettings?.secondary_contact_user_id || facilitySettings?.primary_contact_user_id;
              targetPhone = facilitySettings?.secondary_contact_phone || facilitySettings?.primary_contact_phone;
            } else if (targetLevel === 3) {
              targetRole = 'admin';
              const adminUser = n.pharmacy_id
                ? db.users.find(
                    (u) =>
                      u.pharmacy_id === n.pharmacy_id &&
                      u.status === 'active' &&
                      ['admin', 'centre_owner', 'centre_admin', 'clinical_director'].includes(u.role)
                  )
                : undefined;
              targetUserId = adminUser?.id || facilitySettings?.primary_contact_user_id;
              targetPhone =
                adminUser?.phone ||
                facilitySettings?.primary_contact_phone ||
                facilitySettings?.sms_recipient_phones?.[0];
            }

            const elapsedMins = Math.max(1, Math.round((nowMs - createdMs) / 60_000));
            const reason =
              targetLevel === 1
                ? `Unacknowledged after ${elapsedMins}m — 1st reminder issued`
                : targetLevel === 2
                  ? `Unacknowledged after ${elapsedMins}m — escalated to secondary facility contact`
                  : `Unacknowledged after ${elapsedMins}m — escalated to Facility Administrator`;

            n.escalated_level = targetLevel;
            n.escalated_at = nowIso;
            if (targetLevel >= 2) {
              n.priority = 'urgent';
              n.priority_level = 'CRITICAL';
              n.category = 'urgent';
              n.lifecycle_status = 'OVERDUE';
              n.escalation_reason = reason;
            }
            n.next_escalation_at =
              targetLevel === 1
                ? new Date(createdMs + ruleCfg.secondaryMinutes * 60_000).toISOString()
                : targetLevel === 2
                  ? new Date(createdMs + ruleCfg.adminMinutes * 60_000).toISOString()
                  : undefined;

            n.audit_trail = n.audit_trail || [];
            n.audit_trail.push({
              event: 'ESCALATED',
              actor_id: 'system-escalation-monitor',
              actor_name: 'Escalation Engine',
              actor_role: 'system',
              timestamp: nowIso,
              details: `[L${targetLevel}] ${reason}`,
            });

            const normPhone = targetPhone ? normalizeKenyanPhone(targetPhone) : { ok: false };
            const e164Phone = normPhone.ok ? normPhone.e164 : undefined;

            const escLog: NotificationEscalationLog = {
              id: `esc-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
              notification_id: n.id,
              facility_id: n.pharmacy_id,
              event_key: n.event_key,
              reference_number: n.reference_number,
              escalation_level: targetLevel,
              target_role: targetRole,
              target_user_id: targetUserId,
              target_phone_masked: e164Phone ? maskRecipient('sms', e164Phone) : undefined,
              channel: e164Phone && ruleCfg.smsOnEscalation && facilitySettings?.sms_enabled ? 'in_app+sms' : 'in_app',
              reason,
              created_at: nowIso,
            };

            escalationLogs.unshift(escLog);
            if (escalationLogs.length > 500) escalationLogs.length = 500;
            newLogs.push(escLog);

            void persistNotificationToSupabase(n);
            void persistEscalationLogToSupabase(escLog);
            broadcastRealtimeNotificationEvent('notification:escalated', n, { escalation: escLog });

            if (
              e164Phone &&
              ruleCfg.smsOnEscalation &&
              facilitySettings?.sms_enabled &&
              n.pharmacy_id
            ) {
              void notificationRouter
                .sendNotification({
                  facilityId: n.pharmacy_id,
                  userId: targetUserId,
                  role: targetRole,
                  profileType: 'facility',
                  event: 'consultation_escalation',
                  category: 'transactional',
                  priority: 'CRITICAL',
                  channel: 'sms',
                  recipient: e164Phone,
                  payload: {
                    booking_ref: n.reference_number || n.reference_id || 'Ticket',
                    ticket_ref: n.reference_number || n.reference_id || 'Ticket',
                    elapsed_minutes: String(elapsedMins),
                    minutes_waiting: String(elapsedMins),
                    escalation_level: String(targetLevel),
                    facility_name: facilitySettings?.facility_name || n.entity_name || 'Facility',
                  },
                  idempotencyKey: `esc:${n.id}:L${targetLevel}:${e164Phone}`,
                  queueRetryOnFailure: true,
                  notificationId: n.id,
                })
                .then((smsRes) => {
                  escLog.sms_log_id = smsRes.id;
                  void persistEscalationLogToSupabase(escLog);
                })
                .catch(() => {});
            }
          }
        } else {
          n.next_escalation_at = undefined;
        }
      }
      continue;
    }

    // 2. Backwards-compatible SLA fallback for notifications without multi-level escalation schedule
    if (!n.sla_due_at) continue;
    if (n.lifecycle_status === 'OVERDUE' || n.category === 'info') continue;
    const dueMs = Date.parse(n.sla_due_at);
    if (!Number.isNaN(dueMs) && nowMs > dueMs) {
      n.lifecycle_status = 'OVERDUE';
      n.priority = 'urgent';
      n.priority_level = 'CRITICAL';
      n.category = 'urgent';
      n.escalated_level = Math.max(1, n.escalated_level || 0);
      n.escalated_at = nowIso;
      n.escalation_reason = n.escalation_reason || 'SLA window exceeded — escalated to supervisory owner';
      n.audit_trail = n.audit_trail || [];
      n.audit_trail.push({
        event: 'ESCALATED',
        actor_id: 'system-sla-monitor',
        actor_name: 'SLA Escalation Monitor',
        actor_role: 'system',
        timestamp: nowIso,
        details: n.escalation_reason,
      });
      void persistNotificationToSupabase(n);
      broadcastRealtimeNotificationEvent('notification:escalated', n);
    }
  }

  if (newLogs.length > 0) {
    storageManager.scheduleSave();
  }
  return newLogs;
}

export function evaluateSlaEscalations(): void {
  evaluateEscalationEngine();
}

// Register server-side 15s worker hook for automatic background escalation even when zero browsers are open
notificationRouter.registerWorkerTickHook(() => {
  evaluateEscalationEngine();
});

/**
 * Resolve ProfessionalProfile ID for a logged-in practitioner user in their facility.
 */
function resolveProfessionalIdsForUser(user: UserSession): Set<string> {
  const ids = new Set<string>();
  const db = storageManager.getState();
  const pros = db.professionals || [];
  const emailLower = (user.email || '').trim().toLowerCase();
  for (const p of pros) {
    if (user.pharmacy_id && p.facility_id !== user.pharmacy_id) continue;
    if (
      p.user_id === user.id ||
      (emailLower && p.email && p.email.trim().toLowerCase() === emailLower)
    ) {
      ids.add(p.id);
    }
  }
  return ids;
}

/**
 * Strict role-based and tenant-isolated authorization check for a single notification.
 */
export function canUserAccessNotification(user: UserSession | undefined | null, n: InAppNotification): boolean {
  if (!user) return false;
  const role = user.role;

  // 1. SuperAdmin: platform governance & oversight ONLY (NEVER prescription tickets or clinical requests)
  if (role === 'superadmin') {
    if (isPrescriptionNotification(n) || isClinicalNotification(n)) return false;
    if (n.notification_type && SUPERADMIN_FORBIDDEN_TYPES.has(n.notification_type)) return false;
    if (n.workflow_type && SUPERADMIN_FORBIDDEN_WORKFLOWS.has(n.workflow_type)) return false;
    return (
      n.recipient_role === 'superadmin' ||
      n.recipient_role === 'finance_officer' ||
      n.recipient_role === 'all' ||
      Boolean(n.recipient_roles?.includes('superadmin') || n.recipient_roles?.includes('finance_officer'))
    );
  }

  // 2. Finance Officer: financial governance ONLY
  if (role === 'finance_officer') {
    if (isPrescriptionNotification(n) || isClinicalNotification(n)) return false;
    if (n.recipient_role === 'finance_officer' || n.recipient_roles?.includes('finance_officer')) return true;
    if (
      n.recipient_role === 'superadmin' &&
      (n.workflow_type === 'payment_verification' || n.workflow_type === 'withdrawal_approval')
    ) {
      return true;
    }
    return false;
  }

  // 3. Courier: courier-targeted alerts only
  if (role === 'courier') {
    return n.recipient_role === 'courier' && (!n.recipient_user_id || n.recipient_user_id === user.id);
  }

  // 3b. CEO – Klinik Group: executive governance, reports & escalations ONLY (never pharmacy/Rx/clinical alerts)
  if (role === 'klinik_group_ceo') {
    if (isPrescriptionNotification(n) || isClinicalNotification(n)) return false;
    if (n.notification_type && SUPERADMIN_FORBIDDEN_TYPES.has(n.notification_type)) return false;
    if (n.workflow_type && SUPERADMIN_FORBIDDEN_WORKFLOWS.has(n.workflow_type)) return false;
    if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;
    return (
      n.recipient_role === 'klinik_group_ceo' ||
      Boolean(n.recipient_roles?.includes('klinik_group_ceo'))
    );
  }

  // 4. Customer / Corporate / Klinik internal staff do not receive staff dashboard facility alerts here
  if (role === 'patient' || role === 'corporate_admin' || role === 'klinik_internal_staff') {
    return Boolean(n.recipient_user_id && n.recipient_user_id === user.id);
  }

  // 5. Facility-scoped enforcement for ALL pharmacy & centre roles
  if (!user.pharmacy_id) return false;
  if (n.pharmacy_id !== user.pharmacy_id) {
    return Boolean(!n.pharmacy_id && n.recipient_user_id === user.id);
  }

  if (n.recipient_role === 'superadmin' && !n.recipient_roles?.includes(role)) {
    return false;
  }

  const db = storageManager.getState();
  const facility = db.pharmacies.find((f) => f.id === user.pharmacy_id);
  const isCentre = isCentreStaffRole(role) || facility?.facility_type === 'professional_centre';

  // 6. Centre Workspace RBAC Isolation
  if (isCentre) {
    if (isPrescriptionNotification(n)) return false;

    const isCrisisAlert =
      n.workflow_type === 'clinical_crisis' ||
      n.notification_type === 'clinical_sos_alert' ||
      n.notification_type === 'suicide_crisis_alert' ||
      n.notification_type === 'crisis_follow_up_due';

    if (isCrisisAlert) {
      if (n.recipient_user_id && n.recipient_user_id === user.id) return true;
      if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;
      if (role === 'clinical_counselling_manager' || role === 'clinical_director') {
        return (
          n.recipient_role === role ||
          n.recipient_role === 'clinical_counselling_manager' ||
          n.recipient_role === 'clinical_director' ||
          Boolean(n.recipient_roles?.some((r) => r === 'clinical_counselling_manager' || r === 'clinical_director' || r === role))
        );
      }
      if (role === 'professional' && (n.recipient_role === 'professional' || n.recipient_roles?.includes('professional'))) {
        const profIds = resolveProfessionalIdsForUser(user);
        if (n.recipient_professional_id && !profIds.has(n.recipient_professional_id)) return false;
        return Boolean(n.recipient_professional_id && profIds.has(n.recipient_professional_id));
      }
      return false;
    }

    if (role === 'professional') {
      const profIds = resolveProfessionalIdsForUser(user);
      if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;
      if (n.recipient_professional_id && !profIds.has(n.recipient_professional_id)) return false;
      if (n.recipient_user_id === user.id || (n.recipient_professional_id && profIds.has(n.recipient_professional_id))) {
        return true;
      }
      return (
        n.recipient_role === 'professional' ||
        Boolean(n.recipient_roles?.includes('professional'))
      );
    }

    if (role === 'clinical_counselling_manager') {
      const explicitMgrRole =
        n.recipient_role === 'clinical_counselling_manager' ||
        n.recipient_role === 'clinical_director' ||
        n.recipient_role === 'all' ||
        Boolean(n.recipient_roles?.some((r) => ['clinical_counselling_manager', 'clinical_director', 'all'].includes(r)));
      if (n.recipient_user_id && n.recipient_user_id !== user.id && !explicitMgrRole) return false;
      return explicitMgrRole || n.recipient_user_id === user.id;
    }

    if (['admin', 'centre_owner', 'centre_admin', 'clinical_director'].includes(role)) {
      const leaderRoles = new Set(['admin', 'centre_owner', 'centre_admin', 'clinical_director', 'all']);
      const explicitLeaderRole =
        leaderRoles.has(n.recipient_role) || Boolean(n.recipient_roles?.some((r) => leaderRoles.has(r)));
      if (n.recipient_user_id && n.recipient_user_id !== user.id && !explicitLeaderRole) return false;
      return explicitLeaderRole || n.recipient_user_id === user.id;
    }

    const explicitStaffRole = n.recipient_role === role || Boolean(n.recipient_roles?.includes(role));
    if (n.recipient_user_id && n.recipient_user_id !== user.id && !n.recipient_roles?.includes(role)) return false;
    if (n.recipient_professional_id && !n.recipient_roles?.includes(role)) return false;
    return explicitStaffRole || n.recipient_user_id === user.id;
  }

  // 7. Pharmacy Staff Workspace Isolation
  if (n.recipient_role === 'professional' || isClinicalNotification(n)) return false;
  if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;

  if (['admin', 'pharmacist', 'pharmTech'].includes(role)) {
    const pharmRoles = new Set(['admin', 'pharmacist', 'pharmTech', 'all']);
    if (pharmRoles.has(n.recipient_role)) return true;
    if (n.recipient_roles?.some((r) => pharmRoles.has(r))) return true;
    return false;
  }

  return n.recipient_role === role || n.recipient_role === 'all' || Boolean(n.recipient_roles?.includes(role));
}

export function getNotificationsForUser(
  user: UserSession,
  options?: {
    unread_only?: boolean;
    lifecycle_status?: string;
    tab?: string;
    category?: string;
    priority?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }
): {
  notifications: InAppNotification[];
  total: number;
  page: number;
  pageSize: number;
  unread_count: number;
  actionable_count: number;
  overdue_count: number;
  popup_alerts: InAppNotification[];
  category_counts: Record<string, number>;
} {
  evaluateEscalationEngine();
  const list = getLiveNotifications();
  const visible = list.filter((n) => canUserAccessNotification(user, n));

  const activeVisible = visible.filter((n) => !isFinalStatus(n.lifecycle_status));
  const unreadCount = visible.filter((n) => !n.read).length;
  const actionableCount = activeVisible.filter(
    (n) => (n.lifecycle_status || 'NEW') !== 'COMPLETED' && (n.lifecycle_status || 'NEW') !== 'REJECTED'
  ).length;
  const overdueCount = activeVisible.filter((n) => n.lifecycle_status === 'OVERDUE').length;
  // Banner popup alerts hide notifications that the user explicitly dismissed from banner without reading/acknowledging
  const popupAlerts = activeVisible.filter((n) => !n.read && !n.dismissed_at);

  const categoryCounts: Record<string, number> = {
    All: visible.length,
    Unread: unreadCount,
    Consultations: 0,
    Pharmacy: 0,
    Therapy: 0,
    Payments: 0,
    'System Alerts': 0,
  };
  for (const n of visible) {
    const mod = n.module_category || inferModuleCategory(n);
    categoryCounts[mod] = (categoryCounts[mod] || 0) + 1;
  }

  let result = visible;
  if (options?.unread_only || options?.tab === 'Unread') {
    result = result.filter((n) => !n.read);
  }
  const modFilter =
    options?.category && options.category !== 'All' && options.category !== 'Unread'
      ? options.category
      : options?.tab && !['All', 'Unread'].includes(options.tab)
        ? options.tab
        : undefined;
  if (modFilter) {
    result = result.filter((n) => (n.module_category || inferModuleCategory(n)) === modFilter);
  }
  if (options?.priority && options.priority !== 'ALL') {
    result = result.filter(
      (n) => (n.priority_level || inferPriorityLevel(n.category, n.priority)) === options.priority
    );
  }
  if (options?.lifecycle_status && options.lifecycle_status !== 'ALL') {
    result = result.filter((n) => (n.lifecycle_status || 'NEW') === options.lifecycle_status);
  }
  if (options?.search && options.search.trim()) {
    const q = options.search.trim().toLowerCase();
    result = result.filter(
      (n) =>
        (n.title || '').toLowerCase().includes(q) ||
        (n.message || '').toLowerCase().includes(q) ||
        (n.reference_number || '').toLowerCase().includes(q) ||
        (n.entity_name || '').toLowerCase().includes(q)
    );
  }

  const total = result.length;
  const pageSize = Math.max(1, Math.min(100, Number(options?.pageSize || 25)));
  const page = Math.max(1, Number(options?.page || 1));
  const paged =
    options?.page || options?.pageSize ? result.slice((page - 1) * pageSize, page * pageSize) : result;

  return {
    notifications: paged,
    total,
    page,
    pageSize,
    unread_count: unreadCount,
    actionable_count: actionableCount,
    overdue_count: overdueCount,
    popup_alerts: popupAlerts,
    category_counts: categoryCounts,
  };
}

export function getAuthorizedNotificationById(
  id: string,
  user: UserSession
): { status: 200; notification: InAppNotification } | { status: 403 | 404; error: string } {
  evaluateEscalationEngine();
  const list = getLiveNotifications();
  const notif = list.find((n) => n.id === id);
  if (!notif) {
    return { status: 404, error: 'Notification not found.' };
  }
  if (!canUserAccessNotification(user, notif)) {
    notif.audit_trail = notif.audit_trail || [];
    notif.audit_trail.push({
      event: 'ACCESS_DENIED',
      actor_id: user.id,
      actor_name: user.name,
      actor_role: user.role,
      timestamp: new Date().toISOString(),
      details: `Unauthorized notification access attempt by ${user.role} (${user.email})`,
    });
    storageManager.saveImmediate();
    return { status: 403, error: 'FORBIDDEN: You are not authorized to access this notification.' };
  }
  return { status: 200, notification: notif };
}

export function acknowledgeNotification(
  id: string,
  user: UserSession
): { status: 200; notification: InAppNotification } | { status: 403 | 404; error: string } {
  const check = getAuthorizedNotificationById(id, user);
  if (check.status !== 200) return check;

  const notif = check.notification;
  const now = new Date().toISOString();
  notif.read = true;
  if (!notif.read_at) notif.read_at = now;
  const alreadyAcknowledged = Boolean(notif.acknowledged_at);
  if (!alreadyAcknowledged) {
    notif.acknowledged_at = now;
    notif.acknowledged_by_id = user.id;
    notif.acknowledged_by_name = user.name;
    notif.next_escalation_at = undefined;
  }

  // Strictly separate Acknowledged (READ) from Actioned (COMPLETED/REJECTED)
  if (!notif.lifecycle_status || notif.lifecycle_status === 'NEW') {
    notif.lifecycle_status = 'READ';
  }

  if (!alreadyAcknowledged) {
    notif.audit_trail = notif.audit_trail || [];
    notif.audit_trail.push({
      event: 'ACKNOWLEDGED',
      actor_id: user.id,
      actor_name: user.name,
      actor_role: user.role,
      timestamp: now,
      details: 'Notification read/acknowledged without marking task completed.',
    });
  }

  storageManager.saveImmediate();
  void persistNotificationToSupabase(notif);
  broadcastRealtimeNotificationEvent('notification:acknowledged', notif);
  return { status: 200, notification: notif };
}

export function dismissNotification(
  id: string,
  user: UserSession
): { status: 200; notification: InAppNotification } | { status: 403 | 404; error: string } {
  const check = getAuthorizedNotificationById(id, user);
  if (check.status !== 200) return check;

  const notif = check.notification;
  const now = new Date().toISOString();
  notif.dismissed_at = now;
  notif.dismissed_by_id = user.id;
  notif.read = true;
  if (!notif.read_at) notif.read_at = now;

  notif.audit_trail = notif.audit_trail || [];
  notif.audit_trail.push({
    event: 'UPDATED',
    actor_id: user.id,
    actor_name: user.name,
    actor_role: user.role,
    timestamp: now,
    details: 'Top banner alert dismissed by user (record remains open).',
  });

  storageManager.saveImmediate();
  void persistNotificationToSupabase(notif);
  broadcastRealtimeNotificationEvent('notification:updated', notif);
  return { status: 200, notification: notif };
}

export function acknowledgeAllNotifications(user: UserSession): number {
  const list = getLiveNotifications();
  const now = new Date().toISOString();
  let count = 0;

  for (const notif of list) {
    if (!canUserAccessNotification(user, notif)) continue;
    if (notif.read && notif.acknowledged_at) continue;
    notif.read = true;
    if (!notif.read_at) notif.read_at = now;
    if (!notif.acknowledged_at) {
      notif.acknowledged_at = now;
      notif.acknowledged_by_id = user.id;
      notif.acknowledged_by_name = user.name;
      notif.next_escalation_at = undefined;
    }
    if (!notif.lifecycle_status || notif.lifecycle_status === 'NEW') {
      notif.lifecycle_status = 'READ';
    }
    notif.audit_trail = notif.audit_trail || [];
    notif.audit_trail.push({
      event: 'ACKNOWLEDGED',
      actor_id: user.id,
      actor_name: user.name,
      actor_role: user.role,
      timestamp: now,
      details: 'Bulk acknowledged via Notification Centre.',
    });
    count += 1;
    void persistNotificationToSupabase(notif);
  }

  if (count > 0) {
    storageManager.saveImmediate();
    broadcastRealtimeNotificationEvent('queue:refresh', undefined, { user_id: user.id });
  }
  return count;
}

export function getNotificationKPIs(period: 'today' | '7d' | '30d' | 'all' = 'all'): {
  total_notifications: number;
  sent_today: number;
  in_app_delivered: number;
  sms_sent: number;
  sms_delivered: number;
  sms_success_rate_pct: number;
  sms_failed_count: number;
  unread_notifications: number;
  unacknowledged_consultation_tickets: number;
  escalated_notifications: number;
  average_acknowledgement_time_seconds: number;
  sms_expenditure_kes: number;
  active_sse_connections: number;
  escalation_logs_count: number;
} {
  evaluateEscalationEngine();
  const list = getLiveNotifications();
  const nowMs = Date.now();
  const cutoffMs =
    period === 'today'
      ? nowMs - 24 * 60 * 60_000
      : period === '7d'
        ? nowMs - 7 * 24 * 60 * 60_000
        : period === '30d'
          ? nowMs - 30 * 24 * 60 * 60_000
          : 0;

  const todayCutoff = nowMs - 24 * 60 * 60_000;
  const scoped = cutoffMs > 0 ? list.filter((n) => Date.parse(n.timestamp) >= cutoffMs) : list;
  const sentToday = list.filter((n) => Date.parse(n.timestamp) >= todayCutoff).length;

  let unreadCount = 0;
  let unackConsultations = 0;
  let escalatedCount = 0;
  let ackSecondsSum = 0;
  let ackSampleCount = 0;

  for (const n of scoped) {
    if (!n.read) unreadCount += 1;
    const mod = n.module_category || inferModuleCategory(n);
    if (mod === 'Consultations' && !n.acknowledged_at && !isFinalStatus(n.lifecycle_status)) {
      unackConsultations += 1;
    }
    if ((n.escalated_level || 0) > 0 || n.lifecycle_status === 'OVERDUE') {
      escalatedCount += 1;
    }
    if (n.acknowledged_at) {
      const ackMs = Date.parse(n.acknowledged_at);
      const createdMs = Date.parse(n.timestamp);
      if (!Number.isNaN(ackMs) && !Number.isNaN(createdMs) && ackMs >= createdMs) {
        ackSecondsSum += (ackMs - createdMs) / 1000;
        ackSampleCount += 1;
      }
    }
  }

  const routerMetrics = notificationRouter.getMetrics(period);
  const avgAckSeconds = ackSampleCount > 0 ? Math.round((ackSecondsSum / ackSampleCount) * 10) / 10 : 0;

  return {
    total_notifications: scoped.length,
    sent_today: sentToday,
    in_app_delivered: scoped.length,
    sms_sent: routerMetrics.sms_sent,
    sms_delivered: routerMetrics.sms_delivered,
    sms_success_rate_pct: routerMetrics.sms_success_rate_pct,
    sms_failed_count: routerMetrics.sms_failed,
    unread_notifications: unreadCount,
    unacknowledged_consultation_tickets: unackConsultations,
    escalated_notifications: escalatedCount,
    average_acknowledgement_time_seconds: avgAckSeconds,
    sms_expenditure_kes: routerMetrics.sms_expenditure_kes,
    active_sse_connections: sseSubscribers.size,
    escalation_logs_count: getEscalationLogsStore().length,
  };
}
