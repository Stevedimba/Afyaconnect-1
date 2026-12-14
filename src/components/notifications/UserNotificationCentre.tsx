import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CentralizedNotificationPriority,
  InAppNotification,
  PharmacyTenant,
  Role,
  UserSession,
} from '../../types';
import { api } from '../../services/api';

interface UserNotificationCentreProps {
  currentUser: UserSession;
  currentRole: Role;
  activePharmacy?: PharmacyTenant | null;
  onNavigateTab: (tab: string) => void;
  onOpenNotification?: (notif: InAppNotification) => void;
}

type CentreTab =
  | 'all'
  | 'unread'
  | 'consultations'
  | 'pharmacy'
  | 'therapy'
  | 'payments'
  | 'system_alerts';

const TAB_CONFIG: Array<{
  id: CentreTab;
  label: string;
  countKey: 'all' | 'unread' | 'consultations' | 'pharmacy' | 'therapy' | 'payments' | 'system_alerts';
}> = [
  { id: 'all', label: 'All', countKey: 'all' },
  { id: 'unread', label: 'Unread', countKey: 'unread' },
  { id: 'consultations', label: 'Consultations', countKey: 'consultations' },
  { id: 'pharmacy', label: 'Pharmacy', countKey: 'pharmacy' },
  { id: 'therapy', label: 'Therapy', countKey: 'therapy' },
  { id: 'payments', label: 'Payments', countKey: 'payments' },
  { id: 'system_alerts', label: 'System Alerts', countKey: 'system_alerts' },
];

const FACILITY_SETTINGS_ROLES = new Set<Role>([
  'admin',
  'centre_owner',
  'centre_admin',
  'clinical_director',
  'clinical_counselling_manager',
  'pharmacist',
  'superadmin',
]);

function getPriorityStyle(notif: InAppNotification): {
  dot: string;
  label: CentralizedNotificationPriority;
  labelColor: string;
  rowBg: string;
} {
  const prio: CentralizedNotificationPriority =
    notif.priority_level ||
    (notif.lifecycle_status === 'OVERDUE' || notif.priority === 'urgent'
      ? 'CRITICAL'
      : notif.priority === 'pending_review' || notif.lifecycle_status === 'ACTION_REQUIRED'
      ? 'HIGH'
      : 'NORMAL');

  if (prio === 'CRITICAL') {
    return {
      dot: 'bg-rose-600',
      label: 'CRITICAL',
      labelColor: 'text-rose-700',
      rowBg: notif.read ? 'bg-white' : 'bg-rose-50/40',
    };
  }
  if (prio === 'HIGH') {
    return {
      dot: 'bg-amber-600',
      label: 'HIGH',
      labelColor: 'text-amber-800',
      rowBg: notif.read ? 'bg-white' : 'bg-amber-50/40',
    };
  }
  if (prio === 'LOW') {
    return {
      dot: 'bg-slate-400',
      label: 'LOW',
      labelColor: 'text-slate-600',
      rowBg: 'bg-white',
    };
  }
  return {
    dot: 'bg-sky-600',
    label: 'NORMAL',
    labelColor: 'text-sky-700',
    rowBg: notif.read ? 'bg-white' : 'bg-sky-50/30',
  };
}

export const UserNotificationCentre: React.FC<UserNotificationCentreProps> = ({
  currentRole,
  activePharmacy,
  onNavigateTab,
  onOpenNotification,
}) => {
  const [activeTab, setActiveTab] = useState<CentreTab>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 20;

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [items, setItems] = useState<InAppNotification[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [counts, setCounts] = useState({
    all: 0,
    unread: 0,
    consultations: 0,
    pharmacy: 0,
    therapy: 0,
    payments: 0,
    system_alerts: 0,
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [bannerEnabled, setBannerEnabled] = useState<boolean>(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const loadPreferences = useCallback(async () => {
    try {
      const res = await api.getMyNotificationPreferences();
      if (res?.preferences) {
        setSoundEnabled(res.preferences.sound_enabled);
        setBannerEnabled(res.preferences.banner_enabled);
      }
    } catch {
      // default values remain
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getNotifications({
        tab: activeTab,
        priority: priorityFilter,
        lifecycle_status: statusFilter,
        search: debouncedSearch || undefined,
        page,
        pageSize,
      });
      setItems(res.notifications || []);
      setTotal(res.total ?? (res.notifications || []).length);
      setTotalPages(res.totalPages || 1);
      if (res.counts) {
        setCounts(res.counts);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, priorityFilter, statusFilter, debouncedSearch, page]);

  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const handleUpdate = () => loadNotifications();
    window.addEventListener('afya-notifications-updated', handleUpdate);
    return () => window.removeEventListener('afya-notifications-updated', handleUpdate);
  }, [loadNotifications]);

  const handleTogglePref = async (key: 'sound_enabled' | 'banner_enabled') => {
    const nextVal = key === 'sound_enabled' ? !soundEnabled : !bannerEnabled;
    if (key === 'sound_enabled') {
      setSoundEnabled(nextVal);
      try {
        localStorage.setItem('afya_notif_sound_enabled', String(nextVal));
      } catch {
        // ignore
      }
    } else {
      setBannerEnabled(nextVal);
    }
    try {
      await api.updateMyNotificationPreferences({ [key]: nextVal });
    } catch {
      // keep optimistic UI
    }
  };

  const handleAcknowledge = async (id: string) => {
    try {
      await api.acknowledgeNotification(id);
      await loadNotifications();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not acknowledge notification.');
    }
  };

  const handleDismiss = async (id: string) => {
    try {
      await api.dismissInAppNotification(id);
      await loadNotifications();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not dismiss notification banner.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.readAllNotifications();
      await loadNotifications();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not mark all notifications as read.');
    }
  };

  const handleOpenRecord = async (notif: InAppNotification) => {
    if (!notif.read) {
      await api.acknowledgeNotification(notif.id).catch(() => {});
    }
    if (onOpenNotification) {
      onOpenNotification(notif);
      return;
    }
    const rawTarget = notif.target_tab || 'dashboard';
    const target = rawTarget === 'pharmacies' ? 'tenants' : rawTarget;
    if (
      notif.reference_id &&
      (target.startsWith('prescriptions:tickets') ||
        target === 'prescription_tickets' ||
        target === 'tickets')
    ) {
      try {
        sessionStorage.setItem('afya_selected_ticket_id', notif.reference_id);
        window.dispatchEvent(new Event('afya-selected-ticket-changed'));
      } catch {
        // ignore
      }
    }
    onNavigateTab(target);
  };

  const canManageFacilitySettings =
    Boolean(activePharmacy?.id) && FACILITY_SETTINGS_ROLES.has(currentRole);

  return (
    <div className="space-y-5" data-testid="user-notification-centre">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-slate-900" />
            <h1 className="text-lg font-bold text-slate-900">Notification &amp; Alert Centre</h1>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Real-time operational queue · Acknowledgement is tracked separately from task completion · SMS escalation via MobileSasa
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleTogglePref('sound_enabled')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              soundEnabled
                ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'border-slate-200 bg-slate-100 text-slate-500'
            }`}
            title="Toggle chime alert for incoming critical or high priority alerts"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-700" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>Sound: {soundEnabled ? 'On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleTogglePref('banner_enabled')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              bannerEnabled
                ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'border-slate-200 bg-slate-100 text-slate-500'
            }`}
          >
            <span>Top Banners: {bannerEnabled ? 'Visible' : 'Hidden'}</span>
          </button>

          {counts.unread > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All Read ({counts.unread})</span>
            </button>
          )}

          {canManageFacilitySettings && (
            <button
              type="button"
              onClick={() => onNavigateTab('settings:notifications')}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-600" />
              <span>Facility SMS &amp; Routing Settings</span>
            </button>
          )}

          <button
            type="button"
            onClick={loadNotifications}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Module Category Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-1.5 overflow-x-auto">
          {TAB_CONFIG.map((tab) => {
            const count = counts[tab.countKey] ?? 0;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  selected
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    selected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reference, booking code, patient or message..."
                className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
              />
            </div>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800"
            >
              <option value="ALL">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="NORMAL">Normal</option>
              <option value="LOW">Low</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-slate-800"
            >
              <option value="ALL">All Lifecycle States</option>
              <option value="NEW">New</option>
              <option value="ACTION_REQUIRED">Action Required</option>
              <option value="OVERDUE">Overdue / Escalated</option>
              <option value="READ">Acknowledged / Read</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {items.length} of {total} alert{total === 1 ? '' : 's'}
          </div>
        </div>

        {/* Notifications List */}
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">Loading operational alerts...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 space-y-1.5">
            <p className="font-semibold text-slate-800 text-sm">No notifications match your filters</p>
            <p>Incoming consultation, pharmacy, therapy, and payment alerts appear here in real time.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {items.map((notif) => {
              const prioStyle = getPriorityStyle(notif);
              const meta = (notif.metadata || {}) as Record<string, any>;
              const formattedTime = notif.timestamp
                ? new Date(notif.timestamp).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <div
                  key={notif.id}
                  className={`p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4 transition-colors hover:bg-slate-50/70 ${prioStyle.rowBg}`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Metadata Line */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                      <span className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${prioStyle.labelColor}`}>
                        <span className={`w-2 h-2 rounded-full ${prioStyle.dot}`} />
                        {prioStyle.label}
                      </span>
                      {notif.module_category && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-slate-700">{notif.module_category}</span>
                        </>
                      )}
                      {notif.reference_number && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {notif.reference_number}
                          </span>
                        </>
                      )}
                      {formattedTime && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono tabular-nums text-slate-500">{formattedTime}</span>
                        </>
                      )}
                      {notif.lifecycle_status && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono uppercase text-slate-600">
                            {notif.lifecycle_status.replace(/_/g, ' ')}
                          </span>
                        </>
                      )}
                      {(notif.escalated_level || 0) > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono font-bold text-rose-700">
                            ESCALATED L{notif.escalated_level}
                          </span>
                        </>
                      )}
                      {notif.sms_status && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                            <Smartphone className="w-3 h-3" />
                            SMS: {notif.sms_status}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <h3 className={`text-sm ${notif.read ? 'font-semibold text-slate-800' : 'font-bold text-slate-950'}`}>
                        {notif.title}
                      </h3>
                      {!notif.read && (
                        <span className="text-[10px] font-mono font-bold uppercase text-emerald-700">
                          [UNREAD]
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{notif.message}</p>

                    {(meta.patient_name || meta.service_name || meta.scheduled_time || notif.entity_name) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-0.5">
                        {meta.patient_name && (
                          <span>
                            <strong className="text-slate-800">Patient:</strong> {String(meta.patient_name)}
                          </span>
                        )}
                        {meta.service_name && (
                          <span>
                            <strong className="text-slate-800">Service:</strong> {String(meta.service_name)}
                          </span>
                        )}
                        {meta.scheduled_time && (
                          <span className="font-mono tabular-nums">
                            <strong className="font-sans text-slate-800">Scheduled:</strong> {String(meta.scheduled_time)}
                          </span>
                        )}
                        {!meta.patient_name && notif.entity_name && (
                          <span>
                            <strong className="text-slate-800">Entity:</strong> {notif.entity_name}
                          </span>
                        )}
                      </div>
                    )}

                    {notif.acknowledged_at && (
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Acknowledged{notif.acknowledged_by_name ? ` by ${notif.acknowledged_by_name}` : ''} at{' '}
                        {new Date(notif.acknowledged_at).toLocaleString()}
                      </div>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!notif.read && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledge(notif.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                        title="Acknowledge notification without completing the underlying task"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Acknowledge</span>
                      </button>
                    )}

                    {!notif.dismissed_at && (
                      <button
                        type="button"
                        onClick={() => handleDismiss(notif.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
                        title="Hide from top alert banner without resolving or acknowledging"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Dismiss</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenRecord(notif)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <span>{(notif.action_label || 'Open Record').replace(/\s*→$/, '')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
            <span className="font-mono tabular-nums text-slate-600">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
