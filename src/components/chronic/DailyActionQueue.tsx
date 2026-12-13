import React, { useState, useEffect } from 'react';
import {
  Clock,
  AlertTriangle,
  PhoneCall,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
  Filter,
  UserCheck,
  Calendar,
} from 'lucide-react';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

export interface DailyActionItem {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  condition: string;
  event: 'refill_due' | '3_days_overdue' | '14_days_overdue' | 'interaction_alert' | 'follow_up_due' | 'no_response_escalation';
  system_action: string;
  priority: 'critical' | 'high' | 'medium' | 'normal';
  days_overdue?: number;
  medication: string;
  suggested_channel: 'sms' | 'whatsapp' | 'call' | 'clinical_review' | 'escalation';
  status: 'pending' | 'resolved';
}

interface DailyActionQueueProps {
  onRefresh: () => void;
  onOpenPatient360: (patientId: string) => void;
}

export const DailyActionQueue: React.FC<DailyActionQueueProps> = ({ onRefresh, onOpenPatient360 }) => {
  const [actions, setActions] = useState<DailyActionItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadRealActions();
  }, []);

  const loadRealActions = async () => {
    setLoading(true);
    try {
      const alerts = await api.getRenewalAlerts().catch(() => []);
      if (Array.isArray(alerts) && alerts.length > 0) {
        const mapped: DailyActionItem[] = alerts.map((a: any, idx: number) => ({
          id: `act-${a.id || idx}`,
          patient_id: a.patient_id,
          patient_name: a.patient_name || 'Registered Patient',
          patient_phone: a.patient_phone || '+254 700 000 000',
          condition: a.condition || 'Chronic Therapy',
          event: a.status === 'overdue' ? '3_days_overdue' : 'refill_due',
          system_action: a.status === 'overdue'
            ? 'Outbound Refill Follow-up Call via RP Digital'
            : 'Automated SMS / WhatsApp Refill Reminder Dispatch',
          priority: a.status === 'overdue' ? 'high' : 'medium',
          days_overdue: a.status === 'overdue' ? 3 : 0,
          medication: a.medication_name || 'Prescribed Regimen',
          suggested_channel: a.status === 'overdue' ? 'call' : 'whatsapp',
          status: 'pending',
        }));
        setActions(mapped);
      } else {
        setActions([]);
      }
    } catch (e) {
      setActions([]);
    } finally {
      setLoading(false);
    }
  };

  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [executingId, setExecutingId] = useState<string | null>(null);

  const handleExecuteAction = async (item: DailyActionItem) => {
    if (executingId) return;
    if (item.suggested_channel === 'call') {
      if (confirm(`Bridge clinical consultation call to ${item.patient_name} (${item.patient_phone}) via RP Digital Phone?`)) {
        setExecutingId(item.id);
        try {
          await api.initiateClickToCall({
            patient_id: item.patient_id,
            recipient: item.patient_phone,
          });
          setActions((prev) =>
            prev.map((a) => (a.id === item.id ? { ...a, status: 'resolved' } : a))
          );
          emitAppToast('Call bridged via RP Digital Phone. Recording reference logged.', 'success');
          onRefresh();
        } catch (e: any) {
          emitAppToast(sanitizeFriendlyErrorMessage(e?.message) || 'Could not bridge call. Please try again.', 'error');
        } finally {
          setExecutingId(null);
        }
      }
    } else if (item.suggested_channel === 'whatsapp' || item.suggested_channel === 'sms') {
      setExecutingId(item.id);
      try {
        await api.sendPatientMessage({
          patient_id: item.patient_id,
          channel: item.suggested_channel,
          template_id: 'refill_reminder',
        });
        setActions((prev) =>
          prev.map((a) => (a.id === item.id ? { ...a, status: 'resolved' } : a))
        );
        emitAppToast(`Dispatched automated ${item.suggested_channel.toUpperCase()} message via RP Digital.`, 'success');
        onRefresh();
      } catch (e: any) {
        emitAppToast(sanitizeFriendlyErrorMessage(e?.message) || 'Could not send message. Please try again.', 'error');
      } finally {
        setExecutingId(null);
      }
    } else {
      // Clinical review / escalation: opens Patient 360
      onOpenPatient360(item.patient_id);
      setActions((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, status: 'resolved' } : a))
      );
    }
  };

  const filteredActions = actions.filter((a) => {
    if (filterPriority !== 'all' && a.priority !== filterPriority) return false;
    return true;
  });

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4 p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              Chronic Care Engine — Today's Action Queue
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Operating system for proactive chronic care: automated triggers, adherence follow-ups & clinical escalations
          </p>
        </div>

        {/* Priority Filter */}
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="all">All Priorities ({actions.length})</option>
            <option value="critical">Critical Escalations</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
          </select>
        </div>
      </div>

      {/* Action Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
            <tr>
              <th className="px-3.5 py-2.5">Patient</th>
              <th className="px-3.5 py-2.5">Chronic Condition & Regimen</th>
              <th className="px-3.5 py-2.5">Triggered Clinical Event</th>
              <th className="px-3.5 py-2.5">Automated System Action</th>
              <th className="px-3.5 py-2.5">Priority</th>
              <th className="px-3.5 py-2.5 text-right">Execute</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredActions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                  <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500 mb-2 opacity-80" />
                  <p className="font-semibold text-slate-700 text-xs">No pending chronic care actions</p>
                  <p className="text-slate-400 text-[11px] mt-0.5">
                    All patient follow-ups, clinical reviews, and refills are currently on schedule.
                  </p>
                </td>
              </tr>
            ) : (
              filteredActions.map((item) => (
              <tr
                key={item.id}
                className={`transition-colors ${
                  item.status === 'resolved' ? 'bg-slate-50/60 opacity-60' : 'hover:bg-slate-50/80'
                }`}
              >
                <td className="px-3.5 py-3">
                  <button
                    onClick={() => onOpenPatient360(item.patient_id)}
                    className="font-bold text-slate-900 hover:text-emerald-700 block text-left cursor-pointer"
                  >
                    {item.patient_name}
                  </button>
                  <span className="text-[11px] text-slate-400 font-mono">{item.patient_phone}</span>
                </td>
                <td className="px-3.5 py-3 max-w-[200px]">
                  <span className="font-medium text-slate-800 block truncate">{item.condition}</span>
                  <span className="text-[11px] text-slate-500 truncate block">{item.medication}</span>
                </td>
                <td className="px-3.5 py-3">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold text-[11px] px-2 py-0.5 rounded ${
                      item.event === 'interaction_alert' || item.event === '14_days_overdue'
                        ? 'bg-rose-100 text-rose-900'
                        : item.event === '3_days_overdue'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-blue-100 text-blue-900'
                    }`}
                  >
                    {item.event.replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-3.5 py-3 text-slate-700 font-medium">
                  {item.system_action}
                </td>
                <td className="px-3.5 py-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      item.priority === 'critical'
                        ? 'bg-rose-600 text-white'
                        : item.priority === 'high'
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {item.priority}
                  </span>
                </td>
                <td className="px-3.5 py-3 text-right">
                  {item.status === 'resolved' ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolved
                    </span>
                  ) : (
                    <button
                      onClick={() => handleExecuteAction(item)}
                      disabled={executingId === item.id}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50 ${
                        item.suggested_channel === 'call'
                          ? 'bg-emerald-700 hover:bg-emerald-800'
                          : item.suggested_channel === 'whatsapp' || item.suggested_channel === 'sms'
                          ? 'bg-slate-900 hover:bg-slate-800'
                          : 'bg-rose-700 hover:bg-rose-800'
                      }`}
                    >
                      {item.suggested_channel === 'call' && <PhoneCall className="w-3 h-3" />}
                      {item.suggested_channel === 'whatsapp' && <Send className="w-3 h-3" />}
                      {item.suggested_channel === 'clinical_review' && <ShieldAlert className="w-3 h-3" />}
                      <span>
                        {executingId === item.id
                          ? 'Working...'
                          : item.suggested_channel === 'call'
                          ? 'Call Patient'
                          : item.suggested_channel === 'whatsapp'
                          ? 'Send WhatsApp'
                          : 'Review in 360'}
                      </span>
                    </button>
                  )}
                </td>
              </tr>
            ))
          )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
