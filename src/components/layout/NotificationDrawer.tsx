import React, { useState } from 'react';
import { X, Bell, AlertTriangle, Clock, CheckCircle2, Info, ChevronRight, PhoneCall, Check } from 'lucide-react';
import { Role } from '../../types';
import { api } from '../../services/api';

export interface GlobalNotification {
  id: string;
  category: 'urgent' | 'action_required' | 'info';
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  actionLabel?: string;
  onAction?: () => void;
  targetTab?: string;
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
    if (isOpen) {
      loadRealNotifications();
    }
  }, [isOpen]);

  const loadRealNotifications = async () => {
    setLoading(true);
    try {
      const notifs: GlobalNotification[] = [];
      const [renewalAlerts, vitalAlerts, inAppRes] = await Promise.all([
        fetch('/api/renewal-alerts').then((r) => r.ok ? r.json() : []).catch(() => []),
        fetch('/api/vital-alerts').then((r) => r.ok ? r.json() : []).catch(() => []),
        api.getInAppNotifications().catch(() => ({ success: true, notifications: [] })),
      ]);

      if (inAppRes && Array.isArray(inAppRes.notifications)) {
        inAppRes.notifications.forEach((item: any) => {
          notifs.push({
            id: item.id,
            category: item.category || 'info',
            title: item.title,
            description: item.message,
            timestamp: item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
            read: item.read,
            actionLabel: item.action_label || 'View Details',
            targetTab: item.target_tab || 'subscriptions',
            isPersistentInApp: true,
          });
        });
      }

      if (Array.isArray(vitalAlerts)) {
        vitalAlerts.forEach((va: any) => {
          notifs.push({
            id: `va-${va.id}`,
            category: 'urgent',
            title: `Abnormal vital: ${va.metric || 'Vitals reading'} alert`,
            description: va.message || `Clinical threshold alert recorded for ${va.patient_name || 'patient'}. Requires pharmacist review.`,
            timestamp: va.created_at ? new Date(va.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent',
            read: false,
            actionLabel: 'Review Patient',
            targetTab: 'patients',
          });
        });
      }

      if (Array.isArray(renewalAlerts)) {
        renewalAlerts.filter((ra: any) => ra.status === 'overdue' || ra.status === 'due_today').forEach((ra: any) => {
          notifs.push({
            id: `ra-${ra.id}`,
            category: ra.status === 'overdue' ? 'urgent' : 'action_required',
            title: ra.status === 'overdue' ? 'Overdue Chronic Refill' : 'Refill Due Today',
            description: `${ra.patient_name || 'Patient'} is due for ${ra.medication_name || 'medication'}.`,
            timestamp: 'Today',
            read: false,
            actionLabel: 'Process Refill',
            targetTab: 'prescriptions',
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
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const markItemRead = (id: string) => {
    if (id.startsWith('notif-')) {
      api.markInAppNotificationRead(id).catch(() => {});
    }
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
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
              <p className="text-xs text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread items require attention` : 'All caught up'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs text-slate-500 hover:text-slate-800 font-medium px-2 py-1 rounded hover:bg-slate-100 transition-colors"
                title="Mark all as read"
              >
                Mark read
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Priority Filter Tabs */}
        <div className="px-4 py-2 border-b border-slate-100 bg-slate-50 flex items-center gap-1 text-xs overflow-x-auto">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              activeFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            onClick={() => setActiveFilter('urgent')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 ${
              activeFilter === 'urgent' ? 'bg-rose-100 text-rose-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
            Urgent ({notifications.filter((n) => n.category === 'urgent').length})
          </button>
          <button
            onClick={() => setActiveFilter('action_required')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer flex items-center gap-1 ${
              activeFilter === 'action_required' ? 'bg-amber-100 text-amber-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
            Action ({notifications.filter((n) => n.category === 'action_required').length})
          </button>
          <button
            onClick={() => setActiveFilter('info')}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
              activeFilter === 'info' ? 'bg-blue-100 text-blue-900 font-semibold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Info ({notifications.filter((n) => n.category === 'info').length})
          </button>
        </div>

        {/* Notification Items List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-3 sm:p-4 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-xs">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 opacity-80" />
              <p className="font-medium text-slate-700">No notifications in this category</p>
              <p className="text-slate-400 mt-0.5">Everything is up to date.</p>
            </div>
          ) : (
            filtered.map((item) => {
              const isUrgent = item.category === 'urgent';
              const isAction = item.category === 'action_required';

              return (
                <div
                  key={item.id}
                  onClick={() => markItemRead(item.id)}
                  className={`p-3.5 rounded-xl border text-xs transition-all cursor-pointer ${
                    isUrgent
                      ? 'bg-rose-50/60 border-rose-200'
                      : isAction
                      ? 'bg-amber-50/60 border-amber-200'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  } ${!item.read ? 'ring-1 ring-emerald-500/30' : 'opacity-85'}`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5">
                      {isUrgent && <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />}
                      {isAction && <span className="w-2 h-2 rounded-full bg-amber-600 shrink-0" />}
                      {!isUrgent && !isAction && <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
                      <span className="font-semibold text-slate-900 text-xs">{item.title}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono shrink-0">{item.timestamp}</span>
                  </div>

                  <p className="text-slate-600 text-[11px] leading-relaxed mb-2.5 pl-3.5">
                    {item.description}
                  </p>

                  {item.actionLabel && (
                    <div className="pl-3.5 flex items-center justify-between pt-1 border-t border-slate-100">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          markItemRead(item.id);
                          onClose();
                          if (item.targetTab && onNavigate) {
                            onNavigate(item.targetTab);
                          }
                        }}
                        className={`text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          isUrgent
                            ? 'text-rose-700 hover:text-rose-900'
                            : isAction
                            ? 'text-amber-800 hover:text-amber-950'
                            : 'text-emerald-700 hover:text-emerald-900'
                        }`}
                      >
                        <span>{item.actionLabel}</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>

                      {!item.read && (
                        <span className="text-[10px] text-emerald-700 font-medium">New</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 text-center">
          <p className="text-[11px] text-slate-500">
            Real-time alerts connected to AfyaCare Core
          </p>
        </div>
      </div>
    </div>
  );
};
