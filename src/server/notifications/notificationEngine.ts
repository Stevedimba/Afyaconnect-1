import {
  InAppNotification,
  NotificationAuditEntry,
  NotificationLifecycleStatus,
  NotificationType,
  NotificationWorkflowType,
  UserSession,
} from '../../types';
import { storageManager } from '../storage';
import { isCentreStaffRole } from '../../data/defaultCentreRbac';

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
  required_action?: string;
  checklist_items?: string[];
  sla_minutes?: number;
  actor?: { id: string; name: string; role: string };
}

function getLiveNotifications(): InAppNotification[] {
  const db = storageManager.getState();
  if (!db.inAppNotifications) {
    db.inAppNotifications = [];
  }
  return db.inAppNotifications;
}

function inferPriority(
  category: InAppNotification['category'],
  explicit?: InAppNotification['priority'],
  lifecycle?: NotificationLifecycleStatus
): 'urgent' | 'pending_review' | 'info' {
  if (lifecycle === 'OVERDUE') return 'urgent';
  if (explicit) return explicit;
  if (category === 'urgent') return 'urgent';
  if (category === 'action_required') return 'pending_review';
  return 'info';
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

/**
 * Centralized role-safe dispatcher with event_key deduplication & SLA metadata.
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

  const slaMinutes =
    params.sla_minutes ??
    (params.category === 'urgent' ? 30 : params.category === 'action_required' ? 120 : undefined);
  const slaDueAt = slaMinutes ? new Date(Date.now() + slaMinutes * 60 * 1000).toISOString() : undefined;
  const initialLifecycle: NotificationLifecycleStatus = params.lifecycle_status || 'NEW';
  const priority = inferPriority(params.category, params.priority, initialLifecycle);

  // Deduplicate active notification with the same event_key
  if (params.event_key) {
    const existing = list.find(
      (n) => n.event_key === params.event_key && !isFinalStatus(n.lifecycle_status)
    );
    if (existing) {
      existing.title = params.title;
      existing.message = params.message;
      existing.category = params.category;
      existing.priority = priority;
      existing.timestamp = now;
      existing.action_label = params.action_label ?? existing.action_label;
      existing.target_tab = params.target_tab ?? existing.target_tab;
      existing.reference_id = params.reference_id ?? existing.reference_id;
      existing.reference_number = params.reference_number ?? existing.reference_number;
      existing.entity_name = params.entity_name ?? existing.entity_name;
      existing.required_action = params.required_action ?? existing.required_action;
      existing.checklist_items = params.checklist_items ?? existing.checklist_items;
      if (params.lifecycle_status) existing.lifecycle_status = params.lifecycle_status;
      if (params.lifecycle_status === 'ACTION_REQUIRED' || params.lifecycle_status === 'NEW') {
        existing.read = false;
      }
      existing.audit_trail = existing.audit_trail || [];
      existing.audit_trail.push({
        event: 'UPDATED',
        actor_id: params.actor?.id || 'system',
        actor_name: params.actor?.name || 'System',
        actor_role: params.actor?.role || 'system',
        timestamp: now,
        details: `Notification refreshed via ${params.event_key}`,
      });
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
    reference_id: params.reference_id,
    event_key: params.event_key,
    notification_type: params.notification_type,
    workflow_type: params.workflow_type,
    primary_owner_role: params.primary_owner_role,
    primary_owner_name: params.primary_owner_name,
    escalation_role: params.escalation_role,
    escalation_reason: params.escalation_reason,
    lifecycle_status: initialLifecycle,
    priority,
    reference_number: params.reference_number,
    entity_name: params.entity_name,
    required_action: params.required_action,
    checklist_items: params.checklist_items,
    sla_due_at: slaDueAt,
    audit_trail: [audit],
  };

  list.unshift(created);
  if (list.length > 300) {
    // Preserve active/uncompleted notifications while pruning oldest completed entries
    const active = list.filter((n) => !isFinalStatus(n.lifecycle_status));
    const finished = list.filter((n) => isFinalStatus(n.lifecycle_status));
    const merged = [...active, ...finished].slice(0, 300);
    list.length = 0;
    list.push(...merged);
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
      n.category = 'urgent';
    }
    if (params.lifecycle_status === 'COMPLETED' || params.lifecycle_status === 'REJECTED') {
      n.actioned_at = now;
      n.actioned_by_id = params.actor?.id || 'system';
      n.actioned_by_name = params.actor?.name || 'System';
      n.read = true;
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
  }
  return updated;
}

/**
 * Evaluate active SLAs and escalate overdue items without duplicating records.
 */
export function evaluateSlaEscalations(): void {
  const list = getLiveNotifications();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  for (const n of list) {
    if (!n.sla_due_at) continue;
    if (isFinalStatus(n.lifecycle_status) || n.lifecycle_status === 'OVERDUE') continue;
    if (n.category === 'info') continue;
    const dueMs = Date.parse(n.sla_due_at);
    if (!Number.isNaN(dueMs) && nowMs > dueMs) {
      n.lifecycle_status = 'OVERDUE';
      n.priority = 'urgent';
      n.category = 'urgent';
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
    }
  }
}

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
    // Allow only explicit direct user-addressed alerts with no facility mismatch
    return Boolean(!n.pharmacy_id && n.recipient_user_id === user.id);
  }

  // Never expose superadmin alerts to facility staff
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
      // If targeted to a specific user or practitioner, MUST belong to this practitioner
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
      if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;
      return (
        n.recipient_role === 'clinical_counselling_manager' ||
        n.recipient_role === 'clinical_director' ||
        n.recipient_role === 'all' ||
        Boolean(n.recipient_roles?.some((r) => ['clinical_counselling_manager', 'clinical_director', 'all'].includes(r)))
      );
    }

    if (['admin', 'centre_owner', 'centre_admin', 'clinical_director'].includes(role)) {
      if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;
      const leaderRoles = new Set(['admin', 'centre_owner', 'centre_admin', 'clinical_director', 'all']);
      if (leaderRoles.has(n.recipient_role)) return true;
      if (n.recipient_roles?.some((r) => leaderRoles.has(r))) return true;
      return false;
    }

    // Other centre staff (nurse, receptionist, triage_officer, lab_technician, cashier, centre_finance_officer)
    if (n.recipient_user_id && n.recipient_user_id !== user.id) return false;
    if (n.recipient_professional_id) return false;
    return n.recipient_role === role || Boolean(n.recipient_roles?.includes(role));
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
  options?: { unread_only?: boolean; lifecycle_status?: string }
): {
  notifications: InAppNotification[];
  unread_count: number;
  actionable_count: number;
  overdue_count: number;
  popup_alerts: InAppNotification[];
} {
  evaluateSlaEscalations();
  const list = getLiveNotifications();
  const visible = list.filter((n) => canUserAccessNotification(user, n));

  const activeVisible = visible.filter((n) => !isFinalStatus(n.lifecycle_status));
  const unreadCount = visible.filter((n) => !n.read).length;
  const actionableCount = activeVisible.filter(
    (n) => (n.lifecycle_status || 'NEW') !== 'COMPLETED' && (n.lifecycle_status || 'NEW') !== 'REJECTED'
  ).length;
  const overdueCount = activeVisible.filter((n) => n.lifecycle_status === 'OVERDUE').length;
  const popupAlerts = activeVisible.filter((n) => !n.read);

  let result = visible;
  if (options?.unread_only) {
    result = result.filter((n) => !n.read);
  }
  if (options?.lifecycle_status) {
    result = result.filter((n) => (n.lifecycle_status || 'NEW') === options.lifecycle_status);
  }

  return {
    notifications: result,
    unread_count: unreadCount,
    actionable_count: actionableCount,
    overdue_count: overdueCount,
    popup_alerts: popupAlerts,
  };
}

export function getAuthorizedNotificationById(
  id: string,
  user: UserSession
): { status: 200; notification: InAppNotification } | { status: 403 | 404; error: string } {
  evaluateSlaEscalations();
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
  if (!notif.acknowledged_at) notif.acknowledged_at = now;
  notif.acknowledged_by_id = user.id;
  notif.acknowledged_by_name = user.name;

  // Strictly separate Acknowledged (READ) from Actioned (COMPLETED/REJECTED)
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
    details: 'Notification read/acknowledged without marking task completed.',
  });

  storageManager.saveImmediate();
  return { status: 200, notification: notif };
}

export function acknowledgeAllNotifications(user: UserSession): number {
  const list = getLiveNotifications();
  const now = new Date().toISOString();
  let count = 0;

  for (const notif of list) {
    if (!canUserAccessNotification(user, notif)) continue;
    if (notif.read) continue;
    notif.read = true;
    if (!notif.acknowledged_at) notif.acknowledged_at = now;
    notif.acknowledged_by_id = user.id;
    notif.acknowledged_by_name = user.name;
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
      details: 'Bulk acknowledged via Notification Drawer.',
    });
    count += 1;
  }

  if (count > 0) {
    storageManager.saveImmediate();
  }
  return count;
}
