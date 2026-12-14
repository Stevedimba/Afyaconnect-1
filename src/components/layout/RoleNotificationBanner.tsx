import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  Check,
  ClipboardList,
  CreditCard,
  FileText,
  Info,
  Landmark,
  PackageCheck,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react';
import { InAppNotification, Role } from '../../types';

interface RoleNotificationBannerProps {
  currentRole: Role;
  isCentreWorkspace: boolean;
  popupAlerts: InAppNotification[];
  unreadTicketsCount: number;
  paidTicketsCount: number;
  onAcknowledge: (notifId: string) => void;
  onDismiss?: (notifId: string) => void;
  onAction: (notif: InAppNotification) => void;
  onNavigateTab: (tab: string) => void;
}

const PRIORITY_STYLES = {
  urgent: {
    container: 'bg-rose-50/90 border-rose-200 text-rose-950',
    iconWrap: 'bg-rose-100 text-rose-700',
    dot: 'bg-rose-600',
    cta: 'bg-rose-700 hover:bg-rose-800 text-white',
    label: 'URGENT / OVERDUE',
    labelText: 'text-rose-700',
  },
  pending_review: {
    container: 'bg-amber-50/90 border-amber-200 text-amber-950',
    iconWrap: 'bg-amber-100 text-amber-800',
    dot: 'bg-amber-600',
    cta: 'bg-slate-900 hover:bg-slate-800 text-white',
    label: 'ACTION REQUIRED',
    labelText: 'text-amber-800',
  },
  info: {
    container: 'bg-sky-50/90 border-sky-200 text-sky-950',
    iconWrap: 'bg-sky-100 text-sky-700',
    dot: 'bg-sky-600',
    cta: 'bg-sky-700 hover:bg-sky-800 text-white',
    label: 'STATUS UPDATE',
    labelText: 'text-sky-700',
  },
} as const;

function getVisualPriority(notif: InAppNotification): 'urgent' | 'pending_review' | 'info' {
  if (
    notif.priority_level === 'CRITICAL' ||
    notif.lifecycle_status === 'OVERDUE' ||
    notif.priority === 'urgent' ||
    notif.category === 'urgent'
  ) {
    return 'urgent';
  }
  if (
    notif.priority_level === 'HIGH' ||
    notif.priority === 'pending_review' ||
    notif.category === 'action_required' ||
    notif.lifecycle_status === 'ACTION_REQUIRED'
  ) {
    return 'pending_review';
  }
  return 'info';
}

function getCategoryLabel(notif: InAppNotification): string {
  switch (notif.notification_type) {
    case 'new_prescription_ticket':
      return 'NEW PRESCRIPTION TICKET ALERT';
    case 'prescription_clarification':
      return 'PRESCRIPTION CLARIFICATION ALERT';
    case 'prescription_paid':
      return 'PAID PRESCRIPTION FULFILLMENT';
    case 'new_consultation_request':
      return 'NEW CONSULTATION REQUEST';
    case 'consultation_payment_verified':
      return 'PAYMENT VERIFIED · PROCEED';
    case 'new_clinical_task':
      return 'ASSIGNED CLINICAL TASK';
    case 'facility_approval':
      return 'FACILITY / PHARMACY APPLICATION';
    case 'practitioner_verification':
      return 'PRACTITIONER CREDENTIAL VERIFICATION';
    case 'consultation_payment_verification':
      return 'CONSULTATION PAYMENT VERIFICATION';
    case 'withdrawal_request':
      return 'WITHDRAWAL APPROVAL REQUEST';
    case 'clinical_sos_alert':
      return 'EMERGENCY SOS – IMMEDIATE CLINICAL ESCALATION';
    case 'suicide_crisis_alert':
      return 'SUICIDE RISK CRISIS ESCALATION';
    case 'crisis_follow_up_due':
      return 'POST-INCIDENT CRISIS FOLLOW-UP DUE';
    default:
      if (notif.workflow_type === 'payment_verification' || notif.target_tab === 'subscriptions') {
        return 'SUBSCRIPTION & BILLING';
      }
      if (notif.target_tab === 'pharmacies' || notif.target_tab === 'tenants' || /facility|pharmacy|centre/i.test(notif.title || '')) {
        return 'FACILITY / PHARMACY APPLICATION';
      }
      return (notif.workflow_type || 'SYSTEM ALERT').replace(/_/g, ' ').toUpperCase();
  }
}

function getIcon(notif: InAppNotification) {
  switch (notif.notification_type) {
    case 'clinical_sos_alert':
    case 'suicide_crisis_alert':
    case 'crisis_follow_up_due':
      return <ShieldAlert className="w-5 h-5" />;
    case 'new_prescription_ticket':
    case 'prescription_clarification':
      return <FileText className="w-5 h-5" />;
    case 'prescription_paid':
      return <PackageCheck className="w-5 h-5" />;
    case 'new_consultation_request':
    case 'consultation_payment_verified':
      return <CalendarCheck className="w-5 h-5" />;
    case 'new_clinical_task':
      return <ClipboardList className="w-5 h-5" />;
    case 'facility_approval':
      return <Building2 className="w-5 h-5" />;
    case 'practitioner_verification':
      return <Stethoscope className="w-5 h-5" />;
    case 'consultation_payment_verification':
      return <CreditCard className="w-5 h-5" />;
    case 'withdrawal_request':
      return <Landmark className="w-5 h-5" />;
    default:
      if (notif.target_tab === 'pharmacies' || notif.target_tab === 'tenants') {
        return <Building2 className="w-5 h-5" />;
      }
      return notif.category === 'urgent' ? (
        <AlertTriangle className="w-5 h-5" />
      ) : notif.category === 'info' ? (
        <Info className="w-5 h-5" />
      ) : (
        <ShieldCheck className="w-5 h-5" />
      );
  }
}

export const RoleNotificationBanner: React.FC<RoleNotificationBannerProps> = ({
  currentRole,
  isCentreWorkspace,
  popupAlerts,
  unreadTicketsCount,
  paidTicketsCount,
  onAcknowledge,
  onDismiss,
  onAction,
  onNavigateTab,
}) => {
  if (
    currentRole === 'patient' ||
    currentRole === 'courier' ||
    currentRole === 'corporate_admin' ||
    currentRole === 'klinik_internal_staff'
  ) {
    return null;
  }

  const isSuperAdminOrFinance = currentRole === 'superadmin' || currentRole === 'finance_officer';
  const isPharmacyOps = !isCentreWorkspace && ['admin', 'pharmacist', 'pharmTech'].includes(currentRole);

  // Strict defensive UI-level filter matching backend RBAC + hide dismissed banners
  const visiblePopups = popupAlerts.filter((n) => {
    if (n.dismissed_at) return false;
    const isCrisisNotif =
      n.workflow_type === 'clinical_crisis' ||
      n.notification_type === 'clinical_sos_alert' ||
      n.notification_type === 'suicide_crisis_alert' ||
      n.notification_type === 'crisis_follow_up_due';

    if (isSuperAdminOrFinance || currentRole === 'klinik_group_ceo') {
      if (
        isCrisisNotif ||
        n.notification_type === 'new_prescription_ticket' ||
        n.notification_type === 'prescription_clarification' ||
        n.notification_type === 'prescription_paid' ||
        n.notification_type === 'new_consultation_request' ||
        n.notification_type === 'new_clinical_task' ||
        n.workflow_type === 'prescription_quotation' ||
        n.workflow_type === 'prescription_fulfillment'
      ) {
        return false;
      }
      return true;
    }
    if (isPharmacyOps) {
      return !isCrisisNotif && n.notification_type !== 'new_consultation_request' && n.notification_type !== 'new_clinical_task';
    }
    if (isCentreWorkspace) {
      return (
        n.notification_type !== 'new_prescription_ticket' &&
        n.notification_type !== 'prescription_clarification' &&
        n.notification_type !== 'prescription_paid'
      );
    }
    return false;
  });

  // Prioritize unread actionable popups (show top 2 crisp cards so workspace stays clean)
  const sortedPopups = [...visiblePopups].sort((a, b) => {
    const rank = (n: InAppNotification) =>
      getVisualPriority(n) === 'urgent' ? 0 : getVisualPriority(n) === 'pending_review' ? 1 : 2;
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return Date.parse(b.timestamp) - Date.parse(a.timestamp);
  });

  const topPopups = sortedPopups.slice(0, 2);

  // Pharmacy fallback persistent ticket indicator ONLY if no unacknowledged Rx popup is already displayed
  const hasUnreadRxPopup = topPopups.some((n) => n.notification_type === 'new_prescription_ticket');
  const hasUnreadPaidPopup = topPopups.some((n) => n.notification_type === 'prescription_paid');

  if (
    topPopups.length === 0 &&
    !(isPharmacyOps && (unreadTicketsCount > 0 || paidTicketsCount > 0))
  ) {
    return null;
  }

  return (
    <div className="mb-5 space-y-3" data-testid="role-notification-banners">
      {topPopups.map((notif) => {
        const prio = getVisualPriority(notif);
        const styles = PRIORITY_STYLES[prio];
        const formattedTime = notif.timestamp
          ? new Date(notif.timestamp).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : 'Just now';

        return (
          <div
            key={notif.id}
            data-testid={`popup-alert-${notif.notification_type || 'system'}`}
            className={`rounded-xl border p-4 transition-colors ${styles.container}`}
          >
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${styles.iconWrap}`}>
                  {getIcon(notif)}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
                    <span className={`inline-flex items-center gap-1.5 uppercase tracking-wide ${styles.labelText}`}>
                      <span className={`w-2 h-2 rounded-full ${styles.dot}`} />
                      {getCategoryLabel(notif)}
                    </span>
                    {notif.reference_number && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono tabular-nums text-slate-800">{notif.reference_number}</span>
                      </>
                    )}
                    <span className="text-slate-400">·</span>
                    <span className="tabular-nums text-slate-600 font-medium">{formattedTime}</span>
                    {notif.lifecycle_status && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="uppercase font-mono text-[10px] tracking-wide text-slate-700">
                          Status: {notif.lifecycle_status.replace(/_/g, ' ')}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{notif.title}</h3>
                    {isPharmacyOps && notif.notification_type === 'new_prescription_ticket' && unreadTicketsCount > 0 && (
                      <span className="text-xs font-mono font-bold tabular-nums text-amber-900">
                        ({unreadTicketsCount} outstanding)
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">{notif.message}</p>

                  {notif.checklist_items && notif.checklist_items.length > 0 && (
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1 text-xs text-slate-700">
                      {notif.checklist_items.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-slate-400 font-mono tabular-nums mt-0.5">{idx + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {(notif.metadata &&
                    ((notif.metadata as any).patient_name ||
                      (notif.metadata as any).service_name ||
                      (notif.metadata as any).scheduled_time)) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-slate-700">
                      {(notif.metadata as any).patient_name && (
                        <span>
                          <strong className="text-slate-900">Patient:</strong>{' '}
                          {String((notif.metadata as any).patient_name)}
                        </span>
                      )}
                      {(notif.metadata as any).service_name && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span>
                            <strong className="text-slate-900">Service:</strong>{' '}
                            {String((notif.metadata as any).service_name)}
                          </span>
                        </>
                      )}
                      {(notif.metadata as any).scheduled_time && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono tabular-nums">
                            <strong className="font-sans text-slate-900">Scheduled:</strong>{' '}
                            {String((notif.metadata as any).scheduled_time)}
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-slate-600">
                    {notif.entity_name && (
                      <span>
                        <strong className="text-slate-800">Entity:</strong> {notif.entity_name}
                      </span>
                    )}
                    {notif.primary_owner_role && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span>
                          <strong className="text-slate-800">Owner:</strong> {notif.primary_owner_role}
                        </span>
                      </>
                    )}
                    {notif.escalation_role && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span>
                          <strong className="text-slate-800">Escalation:</strong> {notif.escalation_role}
                        </span>
                      </>
                    )}
                    {notif.required_action && (
                      <>
                        <span className="text-slate-400">·</span>
                        <span>
                          <strong className="text-slate-800">Required:</strong> {notif.required_action}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-center">
                <button
                  type="button"
                  onClick={() => onAction(notif)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${styles.cta}`}
                >
                  <span>{notif.action_label || 'View Ticket'}</span>
                  {!(notif.action_label || 'View Ticket').includes('→') && (
                    <ArrowRight className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onAcknowledge(notif.id)}
                  className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white/80 hover:bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  title="Acknowledge notification without marking the underlying task completed"
                >
                  <Check className="w-3.5 h-3.5 text-slate-500" />
                  <span>Acknowledge</span>
                </button>
                {onDismiss && (
                  <button
                    type="button"
                    onClick={() => onDismiss(notif.id)}
                    className="p-2 text-slate-500 hover:text-slate-900 bg-white/70 hover:bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1"
                    title="Dismiss banner without acknowledging or resolving the underlying task"
                    aria-label="Dismiss notification banner"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-medium">Dismiss</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {isPharmacyOps && paidTicketsCount > 0 && !hasUnreadPaidPopup && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <PackageCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 tabular-nums">
                {paidTicketsCount} Paid Prescription Ticket{paidTicketsCount > 1 ? 's' : ''} Ready for Fulfillment
              </div>
              <div className="text-[11px] text-slate-600">
                Customer payment confirmed · Pack medication &amp; assign courier or verify pickup PIN.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('prescriptions:tickets:paid')}
            className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Proceed to Pack &amp; Dispatch ({paidTicketsCount}) →
          </button>
        </div>
      )}

      {isPharmacyOps && unreadTicketsCount > 0 && !hasUnreadRxPopup && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-slate-900 tabular-nums">
                {unreadTicketsCount} Outstanding Prescription Ticket{unreadTicketsCount > 1 ? 's' : ''} Awaiting Quotation
              </div>
              <div className="text-[11px] text-slate-600">
                Notification acknowledged · Task remains open until itemised quotation is submitted to customer.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('prescriptions:tickets:new')}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Open Prescription Tickets →
          </button>
        </div>
      )}

      {sortedPopups.length > 2 && (
        <div className="text-[11px] text-slate-500 flex items-center justify-end gap-1.5">
          <span className="tabular-nums">
            +{sortedPopups.length - 2} additional unread alert{sortedPopups.length - 2 > 1 ? 's' : ''} in Notification Drawer
          </span>
        </div>
      )}
    </div>
  );
};
