import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  PauseCircle,
  PlayCircle,
  SkipForward,
  RotateCcw,
  Send,
  UserCheck,
  Plus,
  Activity,
} from 'lucide-react';
import {
  GrowthCommunicationChannel,
  GrowthCommunicationLog,
  GrowthOwnerTeam,
  GrowthParticipantType,
  JourneyEvent,
  JourneyMilestoneDefinition,
  OnboardingTask,
  ParticipantFeedback,
  ReferralRecord,
  UnifiedParticipantCrmRecord,
} from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage, useCreateForm } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface Participant360DrawerProps {
  participantType: GrowthParticipantType;
  participantId: string;
  onClose: () => void;
  onUpdated: () => void;
}

const OWNER_TEAMS: GrowthOwnerTeam[] = [
  'SuperAdmin',
  'Business Development',
  'Customer Success',
  'Pharmacy Operations',
  'Logistics Operations',
  'Clinical Governance',
  'Finance',
];

export const Participant360Drawer: React.FC<Participant360DrawerProps> = ({
  participantType,
  participantId,
  onClose,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [participant, setParticipant] = useState<UnifiedParticipantCrmRecord | null>(null);
  const [milestones, setMilestones] = useState<JourneyMilestoneDefinition[]>([]);
  const [events, setEvents] = useState<JourneyEvent[]>([]);
  const [tasks, setTasks] = useState<OnboardingTask[]>([]);
  const [commLogs, setCommLogs] = useState<GrowthCommunicationLog[]>([]);
  const [feedback, setFeedback] = useState<ParticipantFeedback[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);

  const [activeSubTab, setActiveSubTab] = useState<'timeline' | 'health' | 'comms' | 'tasks' | 'feedback'>('timeline');
  const [ownerTeam, setOwnerTeam] = useState<GrowthOwnerTeam>('Customer Success');
  const [ownerName, setOwnerName] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Quick message form
  const [msgChannel, setMsgChannel] = useState<GrowthCommunicationChannel>('in_app');
  const [msgCategory, setMsgCategory] = useState<'onboarding' | 'retention' | 'transactional' | 'marketing'>('onboarding');
  const [msgBody, setMsgBody] = useState('');

  // Quick task form
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  const commForm = useCreateForm<'msgBody'>();
  const taskForm = useCreateForm<'newTaskTitle'>();

  const loadDetail = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getGrowthParticipantDetail(participantType, participantId);
      setParticipant(data.participant);
      setMilestones(data.milestones);
      setEvents(data.events);
      setTasks(data.tasks);
      setCommLogs(data.communication_logs);
      setFeedback(data.feedback);
      setReferrals(data.referrals);
      if (data.participant.journey?.assigned_owner_team) {
        setOwnerTeam(data.participant.journey.assigned_owner_team);
      }
      if (data.participant.owner?.owner_user_name) {
        setOwnerName(data.participant.owner.owner_user_name);
      }
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [participantType, participantId]);

  const handleAssignOwner = async () => {
    try {
      setBusy(true);
      setError(null);
      await api.assignGrowthOwner(participantType, participantId, {
        owner_team: ownerTeam,
        owner_user_name: ownerName.trim() || `${ownerTeam} Lead`,
      });
      const msg = `Assigned owner team to ${ownerTeam}.`;
      setNotice(msg);
      emitAppToast(msg, 'success');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleJourneyAction = async (
    action: 'pause' | 'resume' | 'advance_milestone' | 'reverse_milestone' | 'exclude' | 'mark_churned',
    stageKey?: string
  ) => {
    const reason = overrideReason.trim();
    if (!reason) {
      const msg = 'Enter an audit reason in the override box before modifying journey state.';
      setError(msg);
      emitAppToast(msg, 'error');
      return;
    }
    try {
      setBusy(true);
      setError(null);
      await api.executeGrowthJourneyAction(participantType, participantId, {
        action,
        stage_key: stageKey,
        reason,
      });
      setOverrideReason('');
      const msg = `Journey action "${action}" recorded and audited.`;
      setNotice(msg);
      emitAppToast(msg, 'success');
      await loadDetail();
      onUpdated();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendComm = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = commForm.validateFields([
      { field: 'msgBody', value: msgBody, required: true },
    ]);
    if (!ok) return;

    await commForm.runSubmit(async () => {
      setError(null);
      const res = await api.sendGrowthCommunication({
        participant_type: participantType,
        participant_id: participantId,
        channel: msgChannel,
        message_category: msgCategory,
        body_override: msgBody.trim(),
        dedup_suffix: `manual-${Date.now()}`,
      });
      setMsgBody('');
      commForm.resetFormState();
      if (res.suppressed) {
        const msg = `Suppressed: ${res.log.suppression_reason}`;
        setNotice(msg);
        emitAppToast(msg, 'error');
      } else {
        const msg = `Dispatched via ${res.log.channel.toUpperCase()} (${res.log.delivery_status}) at ${res.log.dispatched_at_nairobi}.`;
        setNotice(msg);
        emitAppToast(msg, 'success');
      }
      await loadDetail();
      onUpdated();
    });
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = taskForm.validateFields([
      { field: 'newTaskTitle', value: newTaskTitle, required: true },
    ]);
    if (!ok) return;

    await taskForm.runSubmit(async () => {
      setError(null);
      await api.createGrowthTask({
        participant_type: participantType,
        participant_id: participantId,
        title: newTaskTitle.trim(),
        assigned_team: ownerTeam,
        priority: newTaskPriority,
      });
      setNewTaskTitle('');
      taskForm.resetFormState();
      const msg = 'Follow-up task added to team queue.';
      setNotice(msg);
      emitAppToast(msg, 'success');
      await loadDetail();
      onUpdated();
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white w-full max-w-3xl h-full overflow-y-auto border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 sticky top-0 bg-white z-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 uppercase tracking-wider">
              <span>{participantType.replace('_', ' ')} CRM 360</span>
              <span>·</span>
              <span className="font-mono">{participantId}</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              {participant?.display_name || 'Loading participant...'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {participant?.county} · {participant?.contact_phone_masked || participant?.contact_email || 'Contact protected'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Strict Clinical Privacy Notice */}
        <div className="mx-6 mt-4 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2.5 text-xs text-slate-700">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            {participant?.privacy_notice ||
              'Strict Privacy Boundary: Clinical records, prescriptions, diagnoses, and vitals are never surfaced in Commercial CRM.'}
          </span>
        </div>

        {error && (
          <div className="mx-6 mt-3 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-semibold underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {notice && (
          <div className="mx-6 mt-3 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} className="font-semibold underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {loading || !participant ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading commercial 360 record...</div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Summary Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 border border-slate-200 rounded-lg">
                <div className="text-[11px] text-slate-500">Journey Status</div>
                <div className="text-sm font-bold text-slate-900 mt-1 capitalize">
                  {participant.journey?.journey_status.replace('_', ' ')}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  Day {participant.journey?.current_day ?? 0} of 90
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded-lg">
                <div className="text-[11px] text-slate-500">True Activation</div>
                <div className={`text-sm font-bold mt-1 ${participant.journey?.is_activated ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {participant.journey?.is_activated ? 'Activated' : 'Not Activated'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {participant.journey?.completed_milestones_count}/{participant.journey?.total_milestones_count} stages
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded-lg">
                <div className="text-[11px] text-slate-500">Health Score</div>
                <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-1">
                  {participant.health?.score ?? 'N/A'} / 100
                </div>
                <div className="text-[11px] text-slate-600 font-semibold mt-0.5">
                  Band: {participant.health?.band}
                </div>
              </div>

              <div className="p-3 border border-slate-200 rounded-lg">
                <div className="text-[11px] text-slate-500">Activity & Revenue</div>
                <div className="text-sm font-bold text-slate-900 font-mono tabular-nums mt-1">
                  {participant.metrics.completed_count} / {participant.metrics.orders_or_tasks_count}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {participant.metrics.revenue_or_gmv_kes !== null
                    ? `KES ${participant.metrics.revenue_or_gmv_kes.toLocaleString('en-KE')}`
                    : 'Not Available'}
                </div>
              </div>
            </div>

            {/* Owner Assignment & Manual Override Controls */}
            <div className="p-4 border border-slate-200 rounded-lg space-y-3 bg-slate-50/50">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Assigned Owner Team</label>
                  <select
                    value={ownerTeam}
                    onChange={(e) => setOwnerTeam(e.target.value as GrowthOwnerTeam)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    {OWNER_TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Account Manager Name</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Jane Wambui"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    onClick={handleAssignOwner}
                    disabled={busy}
                    className="w-full py-1.5 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Save Owner</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Mandatory audit reason for manual journey override (pause / resume / advance / reverse)..."
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {participant.journey?.journey_status === 'paused' ? (
                      <button
                        onClick={() => handleJourneyAction('resume')}
                        disabled={busy}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer flex items-center gap-1"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleJourneyAction('pause')}
                        disabled={busy}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 cursor-pointer flex items-center gap-1"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </button>
                    )}
                    <button
                      onClick={() => handleJourneyAction('exclude')}
                      disabled={busy}
                      className="px-2.5 py-1.5 text-xs font-semibold bg-slate-200 text-slate-800 rounded-lg hover:bg-slate-300 cursor-pointer"
                    >
                      Exclude
                    </button>
                  </div>
                </div>
                {participant.journey?.suppressed_promos_reason && (
                  <div className="text-[11px] text-amber-800 font-medium">
                    Promo Suppression Active: {participant.journey.suppressed_promos_reason}
                  </div>
                )}
              </div>
            </div>

            {/* Sub-Navigation */}
            <div className="flex items-center gap-1 border-b border-slate-200 text-xs overflow-x-auto">
              {[
                { id: 'timeline', label: `90-Day Milestones (${milestones.length})` },
                { id: 'health', label: 'Health Score Breakdown' },
                { id: 'comms', label: `Comms & Send (${commLogs.length})` },
                { id: 'tasks', label: `Tasks (${tasks.length})` },
                { id: 'feedback', label: `Feedback & Referrals (${feedback.length + referrals.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveSubTab(t.id as any)}
                  className={`px-3 py-2 font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    activeSubTab === t.id
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            {activeSubTab === 'timeline' && (
              <div className="space-y-3">
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {milestones.map((m) => {
                    const state = participant.journey?.milestone_states?.[m.stage_key];
                    const status = state?.status || 'pending';
                    return (
                      <div key={m.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums w-6">
                              #{m.stage_order}
                            </span>
                            {status === 'completed' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : status === 'overdue' ? (
                              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                            ) : (
                              <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-900 truncate">{m.title}</span>
                            {m.is_activation_milestone && (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">
                                Activation Gate
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 pl-8 mt-0.5">
                            Target Day {m.target_day} · Owner: {m.owner_team}
                            {state?.completed_at && ` · Completed ${new Date(state.completed_at).toLocaleDateString()}`}
                            {state?.evidence_ref && ` · Ref: ${state.evidence_ref}`}
                            {state?.override_note && ` · Override: ${state.override_note}`}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              status === 'completed'
                                ? 'bg-emerald-50 text-emerald-800'
                                : status === 'overdue'
                                ? 'bg-rose-50 text-rose-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {status}
                          </span>
                          {status !== 'completed' ? (
                            <button
                              onClick={() => handleJourneyAction('advance_milestone', m.stage_key)}
                              disabled={busy}
                              title="Manually complete this milestone (requires audit reason above)"
                              className="p-1.5 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <SkipForward className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => handleJourneyAction('reverse_milestone', m.stage_key)}
                              disabled={busy}
                              title="Reverse this milestone (requires audit reason above)"
                              className="p-1.5 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {events.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Recent Journey Events</h4>
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                      {events.slice(0, 10).map((ev) => (
                        <div key={ev.id} className="p-2.5 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-semibold text-slate-800">{ev.event_type}</span>
                            <span className="text-slate-500 ml-2">via {ev.source_system}</span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {new Date(ev.occurred_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeSubTab === 'health' && participant.health && (
              <div className="space-y-4">
                <div className="p-4 border border-slate-200 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-slate-700" />
                      <span className="text-sm font-bold text-slate-900">
                        Composite Score: <span className="font-mono tabular-nums">{participant.health.score} / 100</span>
                      </span>
                    </div>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                      {participant.health.band}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {participant.health.dimensions.map((d) => (
                      <div key={d.key} className="text-xs">
                        <div className="flex justify-between font-medium text-slate-800">
                          <span>
                            {d.label} ({d.weight_pct}% weight)
                          </span>
                          <span className="font-mono tabular-nums">
                            {d.available && d.score !== null ? `${d.score} / 100` : 'Neutral (No Data)'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{d.rationale}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {participant.health.clinical_compliance_summary && (
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs space-y-1">
                    <div className="font-bold text-slate-900">Isolated Clinical Governance Quality Summary</div>
                    <div className="text-slate-600">{participant.health.clinical_compliance_summary.note}</div>
                    <div className="font-mono text-slate-800 pt-1">
                      Board Verified: {participant.health.clinical_compliance_summary.credential_verified ? 'Yes' : 'No'} · Reg:{' '}
                      {participant.health.clinical_compliance_summary.registration_number_masked} · Consult Completion:{' '}
                      {participant.health.clinical_compliance_summary.consultation_completion_rate_pct ?? 'N/A'}%
                    </div>
                  </div>
                )}

                <div className="p-4 border border-slate-200 rounded-lg text-xs space-y-1.5">
                  <div className="font-bold text-slate-900">Recommended Next Actions</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-700">
                    {participant.health.recommended_actions.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {activeSubTab === 'comms' && (
              <div className="space-y-4">
                <form ref={commForm.formRef} onSubmit={handleSendComm} noValidate className="p-4 border border-slate-200 rounded-lg space-y-3">
                  <div className="text-xs font-bold text-slate-900">Send Consent-Checked Message (Africa/Nairobi)</div>
                  <FormBannerError message={commForm.fieldErrors.form} />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Channel</label>
                      <select
                        value={msgChannel}
                        onChange={(e) => setMsgChannel(e.target.value as GrowthCommunicationChannel)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      >
                        <option value="in_app">In-App Notification</option>
                        <option value="sms">SMS</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="email">Email</option>
                        <option value="telephone_task">Telephone Follow-up Task</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Message Category</label>
                      <select
                        value={msgCategory}
                        onChange={(e) => setMsgCategory(e.target.value as any)}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      >
                        <option value="onboarding">Onboarding (Operational)</option>
                        <option value="transactional">Transactional</option>
                        <option value="retention">Retention Check-in</option>
                        <option value="marketing">Marketing / Promotional (Opt-in Checked)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <textarea
                      name="msgBody"
                      rows={3}
                      value={msgBody}
                      onChange={(e) => {
                        commForm.clearFieldError('msgBody');
                        setMsgBody(e.target.value);
                      }}
                      placeholder="Enter non-clinical message text (never include prescriptions or diagnoses)..."
                      className={getInputErrorClass(
                        commForm.fieldErrors.msgBody,
                        'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                    />
                    <FormFieldError message={commForm.fieldErrors.msgBody} />
                  </div>
                  <div className="flex justify-end">
                    <FormSubmitButton
                      isSubmitting={commForm.isSubmitting}
                      isSlow={commForm.isSlow}
                      disabled={busy}
                      label="Dispatch Communication"
                      loadingLabel="Sending..."
                      icon={<Send className="w-3.5 h-3.5" />}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                    />
                  </div>
                </form>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {commLogs.length === 0 ? (
                    <div className="p-6 text-center text-slate-500">No growth communications sent to this participant yet.</div>
                  ) : (
                    commLogs.map((l) => (
                      <div key={l.id} className="p-3 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 uppercase">
                            {l.channel} · {l.message_category}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              l.delivery_status.startsWith('suppressed')
                                ? 'bg-amber-100 text-amber-900'
                                : l.delivery_status === 'failed'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {l.delivery_status}
                          </span>
                        </div>
                        <p className="text-slate-700">{l.rendered_body}</p>
                        {l.suppression_reason && <p className="text-[11px] text-amber-800">{l.suppression_reason}</p>}
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {l.dispatched_at_nairobi} · By {l.dispatched_by_name}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeSubTab === 'tasks' && (
              <div className="space-y-4">
                <form ref={taskForm.formRef} onSubmit={handleCreateTask} noValidate className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <FormBannerError message={taskForm.fieldErrors.form} />
                  <div className="flex flex-col sm:flex-row gap-2 items-start">
                    <div className="flex-1 w-full">
                      <input
                        name="newTaskTitle"
                        type="text"
                        value={newTaskTitle}
                        onChange={(e) => {
                          taskForm.clearFieldError('newTaskTitle');
                          setNewTaskTitle(e.target.value);
                        }}
                        placeholder="New follow-up task title..."
                        className={getInputErrorClass(
                          taskForm.fieldErrors.newTaskTitle,
                          'w-full px-2.5 py-1.5 text-xs border rounded-lg focus:outline-none',
                          'border-slate-300 bg-white'
                        )}
                      />
                      <FormFieldError message={taskForm.fieldErrors.newTaskTitle} />
                    </div>
                    <select
                      value={newTaskPriority}
                      onChange={(e) => setNewTaskPriority(e.target.value as any)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                    <FormSubmitButton
                      isSubmitting={taskForm.isSubmitting}
                      isSlow={taskForm.isSlow}
                      disabled={busy}
                      label="Add Task"
                      loadingLabel="Creating..."
                      icon={<Plus className="w-3.5 h-3.5" />}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                    />
                  </div>
                </form>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {tasks.length === 0 ? (
                    <div className="p-6 text-center text-slate-500">No tasks logged for this participant.</div>
                  ) : (
                    tasks.map((t) => (
                      <div key={t.id} className="p-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-slate-900">
                            {t.task_code} · {t.title}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Team: {t.assigned_team} · Priority: {t.priority} · Due: {new Date(t.due_at).toLocaleDateString()}
                          </div>
                        </div>
                        {t.status !== 'completed' && (
                          <button
                            onClick={async () => {
                              try {
                                await api.updateGrowthTask(t.id, { status: 'completed', resolution_notes: 'Resolved from 360 drawer' });
                                emitAppToast('Follow-up task completed.', 'success');
                                await loadDetail();
                                onUpdated();
                              } catch (err: any) {
                                emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded hover:bg-emerald-700 cursor-pointer"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeSubTab === 'feedback' && (
              <div className="space-y-4 text-xs">
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {feedback.length === 0 ? (
                    <div className="p-6 text-center text-slate-500">No feedback or complaints recorded yet.</div>
                  ) : (
                    feedback.map((f) => (
                      <div key={f.id} className="p-3 space-y-1">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>
                            {f.feedback_code} · {f.feedback_type.toUpperCase()} ({f.category})
                          </span>
                          <span className="uppercase text-[10px] px-2 py-0.5 bg-slate-100 rounded">{f.status}</span>
                        </div>
                        <p className="text-slate-700">{f.comment}</p>
                      </div>
                    ))
                  )}
                </div>

                {referrals.length > 0 && (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {referrals.map((r) => (
                      <div key={r.id} className="p-3 flex justify-between">
                        <span>
                          Referral {r.referral_code}: {r.referrer_name} → {r.referred_name}
                        </span>
                        <span className="font-semibold uppercase">{r.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
