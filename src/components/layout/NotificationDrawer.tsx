import React, { useState } from 'react';
import { X, Bell, CheckCircle2, ChevronRight, Check } from 'lucide-react';
import { InAppNotification, NotificationLifecycleStatus, Role } from '../../types';
import { api } from '../../services/api';
import { isCentreStaffRole } from '../../data/defaultCentreRbac';

export interface GlobalNotification {
  id: string;
  category: 'urgent' | 'action_required' | 'info';
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  actionLabel?: string;
  targetTab?: string;
  referenceId?: string;
  referenceNumber?: string;
  entityName?: string;
  lifecycleStatus?: NotificationLifecycleStatus;
  primaryOwnerRole?: string;
  escalationRole?: string;
  requiredAction?: string;
  notificationType?: string;
  workflowType?: string;
  isPersistentInApp?: boolean;
}

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  role: Role;
  onNavigate?: (tab: string) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  role,
  onNavigate,
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'urgent' | 'action_required' | 'info'>('all');
  const [notifications, setNotifications] = useState<GlobalNotification[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  React.useEffect(() => {
    if (!isOpen) return;
    loadRealNotifications();
    const onRefresh = () => loadRealNotifications();
    window.addEventListener('afya-notifications-updated', onRefresh);
    return () => window.removeEventListener('afya-notifications-updated', onRefresh);
  }, [isOpen, role]);

  const loadRealNotifications = async () => {
    setLoading(true);
    try {
      const notifs: GlobalNotification[] = [];
      const isPharmacyClinicalRole = ['admin', 'pharmacist', 'pharmTech', 'assistant'].includes(role) && !isCentreStaffRole(role);

      const [renewalAlerts, vitalAlerts, inAppRes] = await Promise.all([
        isPharmacyClinicalRole
          ? fetch('/api/renewal-alerts').then((r) => (r.ok ? r.json() : [])).catch(() => [])
          : Promise.resolve([]),
        isPharmacyClinicalRole
          ? fetch('/api/vital-alerts').then((r) => (r.ok ? r.json() : [])).catch(() => [])
          : Promise.resolve([]),
        api.getInAppNotifications().catch(() => ({ success: true, notifications: [], unread_count: 0 })),
      ]);

      if (inAppRes && Array.isArray(inAppRes.notifications)) {
        inAppRes.notifications.forEach((item: InAppNotification) => {
          notifs.push({
            id: item.id,
            category: item.category || 'info',
            title: item.title,
            description: item.message,
            timestamp: item.timestamp
              ? new Date(item.timestamp).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Recent',
            read: item.read,
            actionLabel: item.action_label || 'Open Task',
            targetTab: item.target_tab || 'dashboard',
            referenceId: item.reference_id,
            referenceNumber: item.reference_number,
            entityName: item.entity_name,
            lifecycleStatus: item.lifecycle_status,
            primaryOwnerRole: item.primary_owner_role,
            escalationRole: item.escalation_role,
            requiredAction: item.required_action,
            notificationType: item.notification_type,
            workflowType: item.workflow_type,
            isPersistentInApp: true,
          });
        });
      }

      if (isPharmacyClinicalRole && Array.isArray(vitalAlerts)) {
        vitalAlerts.forEach((va: any) => {
          notifs.push({
            id: `va-${va.id}`,
            category: 'urgent',
            title: `Abnormal vital: ${va.metric || 'Vitals reading'} alert`,
            description:
              va.message ||
              `Clinical threshold alert recorded for ${va.patient_name || 'patient'}. Requires pharmacist review.`,
            timestamp: va.created_at
              ? new Date(va.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Recent',
            read: false,
            actionLabel: 'Review Patient',
            targetTab: 'patients',
            lifecycleStatus: 'ACTION_REQUIRED',
            primaryOwnerRole: 'Pharmacist',
          });
        });
      }

      if (isPharmacyClinicalRole && Array.isArray(renewalAlerts)) {
        renewalAlerts
          .filter((ra: any) => ra.status === 'overdue' || ra.status === 'due_today')
          .forEach((ra: any) => {
            notifs.push({
              id: `ra-${ra.id}`,
              category: ra.status === 'overdue' ? 'urgent' : 'action_required',
              title: ra.status === 'overdue' ? 'Overdue Chronic Refill' : 'Refill Due Today',
              description: `${ra.patient_name || 'Patient'} is due for ${ra.medication_name || 'medication'}.`,
              timestamp: 'Today',
              read: false,
              actionLabel: 'Process Refill',
              targetTab: 'prescriptions',
              lifecycleStatus: ra.status === 'overdue' ? 'OVERDUE' : 'ACTION_REQUIRED',
              primaryOwnerRole: 'Pharmacist',
            });
          });
      }

      setNotifications(notifs);
    } catch (e) {
      console.warn('Could not load notifications', e);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const filtered = notifications.filter((n) => {
    if (activeFilter === 'all') return true;
    return n.category === activeFilter;
  });

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = () => {
    api.markAllInAppNotificationsRead().catch(() => {});
    setNotifications((prev) =>
      prev.map((n) => ({
        ...n,
        read: true,
        lifecycleStatus: n.lifecycleStatus === 'NEW' ? 'READ' : n.lifecycleStatus,
      }))
    );
  };

  const markItemRead = (item: GlobalNotification) => {
    if (item.isPersistentInApp) {
      api.markInAppNotificationRead(item.id).catch(() => {});
    }
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === item.id
          ? {
              ...n,
              read: true,
              lifecycleStatus: n.lifecycleStatus === 'NEW' ? 'READ' : n.lifecycleStatus,
            }
          : n
      )
    );
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/40 backdrop-blur-xs flex justify-end animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-white shadow-2xl h-full flex flex-col justify-between border-l border-slate-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {unreadCount > 0 ? `${unreadCount} unread items require attention` : 'All caught up'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs text-slate-600 hover:text-slate-900 font-medium px-2.5 py-1 rounded hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Acknowledge all unread alerts without completing pending tasks"
              >
                Acknowledge all
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close notifications drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Priority Filter Tabs */}
        <div className="px-4 py-2 border-b border-slate-100 bg-slate-50 flex items-center gap-1 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
              activeFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            onClick={() => setActiveFilter('urgent')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums ${
              activeFilter === 'urgent' ? 'bg-rose-100 text-rose-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
            Urgent ({notifications.filter((n) => n.category === 'urgent').length})
          </button>
          <button
            onClick={() => setActiveFilter('action_required')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums ${
              activeFilter === 'action_required' ? 'bg-amber-100 text-amber-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
            Action ({notifications.filter((n) => n.category === 'action_required').length})
          </button>
          <button
            onClick={() => setActiveFilter('info')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 tabular-nums ${
              activeFilter === 'info' ? 'bg-sky-100 text-sky-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sky-600" />
            Info ({notifications.filter((n) => n.category === 'info').length})
          </button>
        </div>

        {/* Notification Items List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
          {loading ? (
            <div className="py-12 text-center text-slate-400 text-xs">Loading notifications...</div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 opacity-80" />
              <p className="font-medium text-slate-700">No notifications in this category</p>
              <p className="text-slate-400 mt-0.5">Everything is up to date.</p>
            </div>
          ) : (
            filtered.map((item) => {
              const isUrgent = item.category === 'urgent' || item.lifecycleStatus === 'OVERDUE';
              const isAction = item.category === 'action_required' || item.lifecycleStatus === 'ACTION_REQUIRED';
              const isDone = item.lifecycleStatus === 'COMPLETED' || item.lifecycleStatus === 'REJECTED';

              return (
                <div
                  key={item.id}
                  onClick={() => markItemRead(item)}
                  className={`p-3.5 rounded-xl border text-xs transition-colors cursor-pointer ${
                    isUrgent
                      ? 'bg-rose-50/70 border-rose-200'
                      : isAction
                        ? 'bg-amber-50/70 border-amber-200'
                        : 'bg-sky-50/40 border-sky-200 hover:bg-sky-50/70'
                  } ${isDone ? 'opacity-75' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isUrgent && <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />}
                      {!isUrgent && isAction && <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />}
                      {!isUrgent && !isAction && <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0" />}
                      <span className="font-semibold text-slate-900 text-xs truncate">{item.title}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono tabular-nums shrink-0">{item.timestamp}</span>
                  </div>

                  {(item.referenceNumber || item.entityName || item.lifecycleStatus) && (
                    <div className="pl-3.5 mb-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-600">
                      {item.referenceNumber && <span className="font-mono font-semibold text-slate-800 tabular-nums">{item.referenceNumber}</span>}
                      {item.referenceNumber && item.entityName && <span className="text-slate-400">·</span>}
                      {item.entityName && <span className="font-medium text-slate-700">{item.entityName}</span>}
                      {item.lifecycleStatus && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono uppercase font-semibold text-slate-800">
                            {item.lifecycleStatus.replace(/_/g, ' ')}
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  <p className="text-slate-700 text-[11px] leading-relaxed mb-2 pl-3.5">{item.description}</p>

                  {(item.primaryOwnerRole || item.requiredAction) && (
                    <div className="pl-3.5 mb-2 text-[10px] text-slate-500 space-y-0.5">
                      {item.primaryOwnerRole && (
                        <div>
                          Owner: <span className="font-semibold text-slate-700">{item.primaryOwnerRole}</span>
                          {item.escalationRole ? ` · Escalation: ${item.escalationRole}` : ''}
                        </div>
                      )}
                      {item.requiredAction && (
                        <div>
                          Required: <span className="text-slate-700">{item.requiredAction}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pl-3.5 flex items-center justify-between pt-1.5 border-t border-slate-200/70">
                    {item.actionLabel ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          markItemRead(item);
                          const rawTarget = item.targetTab || 'dashboard';
                          const target = rawTarget === 'pharmacies' ? 'tenants' : rawTarget;
                          if (
                            item.referenceId &&
                            (target.startsWith('prescriptions:tickets') ||
                              target === 'prescription_tickets' ||
                              target === 'tickets')
                          ) {
                            try {
                              sessionStorage.setItem('afya_selected_ticket_id', item.referenceId);
                              window.dispatchEvent(new Event('afya-selected-ticket-changed'));
                            } catch {
                              // ignore
                            }
                          }
                          const taskPayload = {
                            id: item.id,
                            target_tab: target,
                            notification_type: item.notificationType,
                            workflow_type: item.workflowType,
                            reference_id: item.referenceId,
                            reference_number: item.referenceNumber,
                            entity_name: item.entityName,
                            title: item.title,
                            message: item.description,
                            ts: Date.now(),
                          };
                          try {
                            sessionStorage.setItem(
                              'afya_pending_notification_action',
                              JSON.stringify(taskPayload)
                            );
                            window.dispatchEvent(
                              new CustomEvent('afya-open-notification-task', { detail: taskPayload })
                            );
                          } catch {
                            // ignore
                          }
                          onClose();
                          if (onNavigate) {
                            onNavigate(target);
                          }
                        }}
                        className={`text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          isUrgent
                            ? 'text-rose-700 hover:text-rose-900'
                            : isAction
                              ? 'text-amber-800 hover:text-amber-950'
                              : 'text-sky-700 hover:text-sky-900'
                        }`}
                      >
                        <span>{item.actionLabel.replace(/\s*→$/, '')}</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    ) : (
                      <span />
                    )}

                    {!item.read ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          markItemRead(item);
                        }}
                        className="text-[10px] text-slate-600 hover:text-slate-900 font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3 h-3" />
                        <span>Mark Read</span>
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-medium">Acknowledged</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 text-center">
          <p className="text-[11px] text-slate-500">
            Role-routed notifications · Read status kept separate from task completion
          </p>
        </div>
      </div>
    </div>
  );
};
