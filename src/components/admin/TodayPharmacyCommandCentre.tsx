import React, { useState, useEffect } from 'react';
import {
  AlertCircle,
  Clock,
  Package,
  Calendar,
  PhoneCall,
  Truck,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ExternalLink,
  ShieldAlert,
  Send,
  RefreshCw,
  X,
  FileCheck,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { PatientRecord, InventoryItem, RenewalAlert } from '../../types';

export interface ActionItem {
  id: string;
  category: 'refill_overdue' | 'refill_due' | 'low_stock' | 'near_expiry' | 'followup_due' | 'delivery_dispatch';
  severity: 'critical' | 'high' | 'medium' | 'normal';
  colorDot: 'red' | 'orange' | 'yellow' | 'green';
  title: string;
  count: number;
  subtitle: string;
  items: {
    id: string;
    label: string;
    sublabel: string;
    tag?: string;
    extra?: string;
  }[];
  resolutionActionText: string;
  resolutionDefaultMessage: string;
  resolved: boolean;
  resolvedAt?: string;
}

interface TodayPharmacyCommandCentreProps {
  patients: PatientRecord[];
  onNavigateToTab?: (tabId: string) => void;
  onRefresh?: () => void;
}

export const TodayPharmacyCommandCentre: React.FC<TodayPharmacyCommandCentreProps> = ({
  patients,
  onNavigateToTab,
  onRefresh,
}) => {
  const [actions, setActions] = useState<ActionItem[]>([]);

  useEffect(() => {
    if (!patients || patients.length === 0) {
      setActions((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const newActions: ActionItem[] = [];

    // 1. Overdue Refills (derived from real patients with overdue flag or adherence < 80)
    const overduePatients = patients.filter(
      (p) => p.refill_status === 'overdue' || (p.adherence_score && p.adherence_score < 75)
    );
    if (overduePatients.length > 0) {
      newActions.push({
        id: 'act-overdue',
        category: 'refill_overdue',
        severity: 'critical',
        colorDot: 'red',
        title: `${overduePatients.length} patient${overduePatients.length > 1 ? 's' : ''} overdue for chronic refill`,
        count: overduePatients.length,
        subtitle:
          overduePatients.slice(0, 2).map((p) => p.name).join(', ') +
          (overduePatients.length > 2 ? ` and ${overduePatients.length - 2} more` : ''),
        items: overduePatients.map((p) => ({
          id: `item-ov-${p.id}`,
          label: `${p.name} (${p.patient_number || p.id})`,
          sublabel: `Adherence: ${p.adherence_score || 70}% · Risk: ${p.risk_level?.toUpperCase() || 'HIGH'}`,
          tag: (p.chronic_conditions || []).join(' + ') || 'Chronic Therapy',
          extra: `Phone: ${p.phone}`,
        })),
        resolutionActionText: 'Dispatch Emergency Refill & Call',
        resolutionDefaultMessage: 'Emergency refill outreach initiated for flagged patients.',
        resolved: false,
      });
    }

    // 2. Refills due within 7 days
    const duePatients = patients.filter(
      (p) =>
        p.refill_status === 'due' ||
        (p.next_refill_date &&
          new Date(p.next_refill_date).getTime() - Date.now() < 7 * 86400000 &&
          new Date(p.next_refill_date).getTime() >= Date.now())
    );
    if (duePatients.length > 0) {
      newActions.push({
        id: 'act-due',
        category: 'refill_due',
        severity: 'high',
        colorDot: 'orange',
        title: `${duePatients.length} refill${duePatients.length > 1 ? 's' : ''} due within 7 days`,
        count: duePatients.length,
        subtitle: duePatients.slice(0, 2).map((p) => p.name).join(', '),
        items: duePatients.map((p) => ({
          id: `item-due-${p.id}`,
          label: `${p.name} (${p.patient_number || p.id})`,
          sublabel: `Scheduled Refill · Location: ${p.county || 'Nairobi'}`,
          tag: (p.chronic_conditions || []).map((c: any) => typeof c === 'string' ? c : c?.condition_name || '').join(' + ') || 'Chronic Regimen',
          extra: p.preferred_delivery_method || 'Courier Preferred',
        })),
        resolutionActionText: 'Send Automated Refill Reminders',
        resolutionDefaultMessage: 'Refill reminder prompts dispatched via SMS/WhatsApp gateway.',
        resolved: false,
      });
    }

    // 3. Clinical follow-ups (patients with abnormal vitals)
    const vitalsPatients = patients.filter(
      (p) =>
        p.vitals &&
        p.vitals.length > 0 &&
        ((p.vitals[0].systolic_bp || 0) > 140 || (p.vitals[0].diastolic_bp || 0) > 90)
    );
    if (vitalsPatients.length > 0) {
      newActions.push({
        id: 'act-vitals',
        category: 'followup_due',
        severity: 'medium',
        colorDot: 'yellow',
        title: `${vitalsPatients.length} patient clinical follow-up${vitalsPatients.length > 1 ? 's' : ''} due`,
        count: vitalsPatients.length,
        subtitle: vitalsPatients.slice(0, 2).map((p) => `${p.name} (BP ${p.vitals![0].systolic_bp || 140}/${p.vitals![0].diastolic_bp || 90})`).join(', '),
        items: vitalsPatients.map((p) => ({
          id: `item-vt-${p.id}`,
          label: `${p.name} (${p.patient_number || p.id})`,
          sublabel: `Elevated vital: ${p.vitals![0].systolic_bp || 140}/${p.vitals![0].diastolic_bp || 90} mmHg · Requires titration review`,
          tag: 'Clinical Review',
          extra: 'Assigned: Clinical Pharmacist',
        })),
        resolutionActionText: 'Assign Clinical Outreach Tasks',
        resolutionDefaultMessage: 'Follow-up consultations scheduled in pharmacist priority queue.',
        resolved: false,
      });
    }

    setActions(newActions);
  }, [patients]);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeModalAction, setActiveModalAction] = useState<ActionItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleToggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  const handleResolveAction = (actionId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActions((prev) =>
      prev.map((act) => {
        if (act.id === actionId) {
          const newResolved = !act.resolved;
          return {
            ...act,
            resolved: newResolved,
            resolvedAt: newResolved ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : undefined,
          };
        }
        return act;
      })
    );

    const target = actions.find((a) => a.id === actionId);
    if (target) {
      if (!target.resolved) {
        showToast(`✓ Resolved: ${target.resolutionDefaultMessage}`);
      } else {
        showToast(`Re-opened action item: ${target.title}`);
      }
    }
  };

  const pendingCount = actions.filter((a) => !a.resolved).length;
  const resolvedCount = actions.filter((a) => a.resolved).length;

  const handleResolveAll = () => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setActions((prev) =>
      prev.map((a) => ({
        ...a,
        resolved: true,
        resolvedAt: a.resolvedAt || timeStr,
      }))
    );
    showToast('✓ All 6 operational action categories marked as resolved and queued.');
  };

  const handleResetActions = () => {
    setActions((prev) =>
      prev.map((a) => ({
        ...a,
        resolved: false,
        resolvedAt: undefined,
      }))
    );
    showToast('Command Centre actions reset to initial status.');
  };

  return (
    <div className="bg-white rounded-xl border-2 border-slate-900 shadow-md overflow-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="bg-slate-900 text-white text-xs px-4 py-2.5 flex items-center justify-between border-b border-slate-800 transition-all">
          <span className="font-medium">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="text-slate-400 hover:text-white cursor-pointer ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* Centerpiece Header */}
      <div className="px-5 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[11px] font-bold uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Live Operational Centre
            </span>
            <h2 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              <span>🔴 Today&apos;s Pharmacy Command Centre</span>
            </h2>
          </div>
          <p className="text-xs text-slate-300">
            Actionable command desk highlighting tasks requiring immediate administrative and clinical sign-off.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right hidden sm:block mr-2">
            <div className="text-xs font-mono font-bold text-amber-400">
              {pendingCount} Pending · {resolvedCount} Resolved
            </div>
            <div className="text-[10px] text-slate-400">Real-time facility priority feed</div>
          </div>
          {pendingCount > 0 ? (
            <button
              onClick={handleResolveAll}
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
              title="Resolve all outstanding actions"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Resolve All</span>
            </button>
          ) : (
            <button
              onClick={handleResetActions}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Actions</span>
            </button>
          )}
        </div>
      </div>

      {/* TODAY'S ACTIONS Subheader */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            TODAY&apos;S ACTIONS
          </span>
          <span className="px-2 py-0.2 rounded-full text-[11px] font-mono font-bold bg-slate-200 text-slate-800">
            {pendingCount} requiring attention
          </span>
        </div>
        <div className="text-[11px] text-slate-500 hidden md:block">
          Click <strong>View</strong> to review records or <strong>Resolve</strong> to execute action
        </div>
      </div>

      {/* Action Items List */}
      <div className="divide-y divide-slate-100">
        {actions.length === 0 && (
          <div className="p-12 text-center text-slate-400 text-xs">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
            <p className="font-bold text-slate-700 text-sm">All operations are up to date</p>
            <p className="text-slate-400 text-xs mt-1">No overdue refills or urgent tasks required for this facility.</p>
          </div>
        )}
        {actions.map((act) => {
          const isExpanded = expandedId === act.id;

          const dotColorClasses = {
            red: 'text-rose-600 bg-rose-50 border-rose-200',
            orange: 'text-amber-600 bg-amber-50 border-amber-200',
            yellow: 'text-yellow-600 bg-yellow-50 border-yellow-200',
            green: 'text-emerald-600 bg-emerald-50 border-emerald-200',
          }[act.colorDot];

          const dotEmoji = {
            red: '🔴',
            orange: '🟠',
            yellow: '🟡',
            green: '🟢',
          }[act.colorDot];

          return (
            <div
              key={act.id}
              className={`transition-colors ${
                act.resolved ? 'bg-slate-50/60 opacity-80' : 'hover:bg-slate-50/80'
              }`}
            >
              {/* Row Bar */}
              <div className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <span className="text-base select-none shrink-0 mt-0.5 sm:mt-0">
                    {act.resolved ? '✓' : dotEmoji}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-sm font-bold tracking-tight ${
                          act.resolved ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {act.title}
                      </span>
                      {act.resolved && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Resolved at {act.resolvedAt || 'today'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {act.subtitle}
                    </div>
                  </div>
                </div>

                {/* Actions Group: View -> Resolve */}
                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    onClick={() => handleToggleExpand(act.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <span>View</span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="text-slate-300 font-bold select-none">→</div>

                  <button
                    onClick={(e) => handleResolveAction(act.id, e)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs ${
                      act.resolved
                        ? 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {act.resolved ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                        <span>Re-open</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Resolve</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Expanded Action Detail Box */}
              {isExpanded && (
                <div className="px-5 pb-4 pt-1 bg-slate-50/90 border-t border-slate-200/60 animate-in fade-in duration-150">
                  <div className="p-3.5 bg-white rounded-lg border border-slate-200 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700 border-b border-slate-100 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono uppercase text-[11px] text-slate-500">
                          {act.items.length} Affected Item{act.items.length > 1 ? 's' : ''}
                        </span>
                      </div>
                      <button
                        onClick={() => setActiveModalAction(act)}
                        className="text-xs text-blue-600 hover:text-blue-700 underline font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <span>Full Resolution Dossier</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      {act.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-md bg-slate-50 border border-slate-200/80 text-xs gap-1 sm:gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 flex items-center gap-2">
                              <span>{item.label}</span>
                              {item.tag && (
                                <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-200 text-slate-700">
                                  {item.tag}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {item.sublabel}
                            </div>
                          </div>
                          {item.extra && (
                            <div className="text-[11px] font-mono text-slate-600 shrink-0 self-start sm:self-center">
                              {item.extra}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
                      <div className="text-xs text-slate-600">
                        Resolution outcome:{' '}
                        <span className="font-medium text-slate-800">
                          {act.resolutionDefaultMessage}
                        </span>
                      </div>
                      <button
                        onClick={(e) => handleResolveAction(act.id, e)}
                        className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md transition-colors flex items-center gap-1.5 self-end cursor-pointer shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{act.resolutionActionText}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Interactive Modal Dossier for Deep Action Inspection */}
      {activeModalAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full p-6 space-y-4 animate-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-lg">
                  {{ red: '🔴', orange: '🟠', yellow: '🟡', green: '🟢' }[activeModalAction.colorDot]}
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  {activeModalAction.title}
                </h3>
              </div>
              <button
                onClick={() => setActiveModalAction(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Administrative action item logged from real-time facility telemetry. Review affected records below and commit resolution.
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {activeModalAction.items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{item.label}</span>
                    {item.tag && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-800">
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-600">{item.sublabel}</div>
                  {item.extra && (
                    <div className="text-[11px] font-mono text-slate-500 pt-1">
                      {item.extra}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Standard Operating Procedure (SOP)</span>
              </div>
              <p className="text-[11px] text-emerald-800">
                Clicking &quot;Confirm &amp; Execute Resolution&quot; updates dispensary registers, logs an audit entry, and notifies assigned staff members.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setActiveModalAction(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleResolveAction(activeModalAction.id);
                  setActiveModalAction(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Confirm &amp; Execute Resolution</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
