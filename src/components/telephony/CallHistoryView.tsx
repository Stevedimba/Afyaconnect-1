import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  Download,
  RefreshCw,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  Pause,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileText,
  User,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TelephonyCallRecord, PharmacyTelephonyConfig, PatientRecord } from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CallHistoryViewProps {
  pharmacyId?: string;
  config: (PharmacyTelephonyConfig & { authcode_masked?: string }) | null;
  patients: PatientRecord[];
  onOpenCallPatient: (patientId?: string) => void;
}

export const CallHistoryView: React.FC<CallHistoryViewProps> = ({
  pharmacyId,
  config,
  patients,
  onOpenCallPatient,
}) => {
  const [calls, setCalls] = useState<TelephonyCallRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<'all' | 'inbound' | 'outbound'>('all');
  const [status, setStatus] = useState<string>('ALL');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [maskNumbers, setMaskNumbers] = useState<boolean>(true);

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Follow-up notes modal
  const [editingCall, setEditingCall] = useState<TelephonyCallRecord | null>(null);
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [nextAction, setNextAction] = useState('');
  const followUpFormHook = useCreateForm<'followUpNotes' | 'nextAction'>();

  // Audio playback state
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    loadCalls();
  }, [page, direction, status, selectedPatientId, maskNumbers, pharmacyId]);

  const loadCalls = async () => {
    try {
      setLoading(true);
      const res = await api.getTelephonyCalls({
        search: search.trim() || undefined,
        direction: direction !== 'all' ? direction : undefined,
        status: status !== 'ALL' ? status : undefined,
        patient_id: selectedPatientId !== 'all' ? selectedPatientId : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        page,
        limit: 25, // Documented 25 page size
        mask: maskNumbers,
        pharmacy_id: pharmacyId,
      });

      setCalls(res.calls || []);
      setTotal(res.total || 0);
      setTotalPages(res.total_pages || 1);
    } catch (err: any) {
      console.error('Failed to load call logs', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    loadCalls();
  };

  const handleSyncLogs = async () => {
    try {
      setIsSyncing(true);
      setSyncFeedback(null);
      const res = await api.syncTelephonyLogs({
        pharmacy_id: pharmacyId,
      });
      setSyncFeedback(
        `Synchronized with RP Digital: ${res.synced_new_records} new call records imported. Total remote records: ${res.total_remote_reported}.`
      );
      setPage(1);
      await loadCalls();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setSyncFeedback(`Sync failed: ${msg}`);
      emitAppToast(msg, 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCall) return;
    const ok = followUpFormHook.validateFields([
      {
        field: 'followUpNotes',
        value: followUpNotes,
        required: true,
        requiredMessage: 'This field is required',
      },
    ]);
    if (!ok) return;

    await followUpFormHook.runSubmit(async () => {
      await api.updateCallFollowUp(editingCall.id, {
        notes: followUpNotes.trim(),
        next_action: nextAction.trim(),
        patient_id: editingCall.patient_id,
      });
      setEditingCall(null);
      setFollowUpNotes('');
      setNextAction('');
      followUpFormHook.resetFormState();
      emitAppToast('Clinical follow-up note saved.', 'success');
      await loadCalls();
    });
  };

  const handleToggleAudio = (url: string) => {
    if (activeAudioUrl === url && isPlayingAudio) {
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    } else {
      setActiveAudioUrl(url);
      setIsPlayingAudio(true);
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play().catch((err) => console.warn('Audio play error', err));
      }
    }
  };

  const formatDuration = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return '0s';
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <audio
        ref={audioRef}
        onEnded={() => setIsPlayingAudio(false)}
        onError={() => setIsPlayingAudio(false)}
      />

      {/* Header with Title & Action Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <span>Call History & Recording Repository</span>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              {total} Logged Calls
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit-grade logs synchronized with RP Digital Call List API & Webhook events.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Privacy Mask Toggle */}
          <button
            onClick={() => setMaskNumbers(!maskNumbers)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              maskNumbers
                ? 'bg-slate-100 text-slate-700 border-slate-300'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
            title={maskNumbers ? 'Click to reveal full telephone numbers' : 'Click to mask telephone numbers for privacy'}
          >
            {maskNumbers ? <EyeOff className="w-3.5 h-3.5 text-slate-500" /> : <Eye className="w-3.5 h-3.5 text-amber-600" />}
            <span>{maskNumbers ? 'Numbers Masked' : 'Full Numbers Revealed'}</span>
          </button>

          {/* Sync Button */}
          <button
            onClick={handleSyncLogs}
            disabled={isSyncing}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync with RP Digital'}</span>
          </button>
        </div>
      </div>

      {/* Sync Feedback Message */}
      {syncFeedback && (
        <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
            <span>{syncFeedback}</span>
          </div>
          <button
            onClick={() => setSyncFeedback(null)}
            className="text-xs text-blue-700 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <form onSubmit={handleSearchSubmit} noValidate className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by patient, phone number, staff, or Call SID..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Direction */}
            <select
              value={direction}
              onChange={(e) => {
                setDirection(e.target.value as any);
                setPage(1);
              }}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 font-medium"
            >
              <option value="all">All Directions</option>
              <option value="outbound">Outbound Calls</option>
              <option value="inbound">Inbound Calls</option>
            </select>

            {/* Status */}
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 font-medium"
            >
              <option value="ALL">All Statuses</option>
              <option value="ANSWER">ANSWER</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="BUSY">BUSY</option>
              <option value="ABANDONMENT">ABANDONMENT</option>
              <option value="FAILED">FAILED</option>
            </select>

            {/* Patient */}
            <select
              value={selectedPatientId}
              onChange={(e) => {
                setSelectedPatientId(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white text-slate-700 font-medium max-w-[180px] truncate"
            >
              <option value="all">All Patients</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs"
            >
              Filter
            </button>
          </div>
        </form>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-slate-400">Loading call logs from storage...</div>
        ) : calls.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-500">
            <PhoneCall className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">No call records match the specified filters</p>
            <p className="text-[11px] text-slate-400 mt-1">Try resetting filters or initiating a test call.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold">
                <tr>
                  <th className="py-3 px-4">Date / Time</th>
                  <th className="py-3 px-4">Patient / Contact</th>
                  <th className="py-3 px-4">Source & Destination</th>
                  <th className="py-3 px-4">Staff Agent</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Provider Call SID</th>
                  <th className="py-3 px-4">Recording</th>
                  <th className="py-3 px-4">Clinical Follow-up</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calls.map((call) => (
                  <tr key={call.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Date / Time */}
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-semibold text-slate-900" title={`UTC: ${call.start_time}`}>
                        {new Date(call.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(call.start_time).toLocaleDateString()}
                      </div>
                    </td>

                    {/* Patient */}
                    <td className="py-3 px-4">
                      {call.patient_name ? (
                        <div>
                          <span className="font-semibold text-slate-900 block">{call.patient_name}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            Linked Chart
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-500 font-medium italic">Unmatched Contact</span>
                      )}
                    </td>

                    {/* Source & Destination */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            call.direction === 'inbound' ? 'bg-emerald-500' : 'bg-blue-500'
                          }`}
                        />
                        <span className="font-mono text-slate-800 text-[11px]">
                          {call.calling_party_b}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        DID: {call.deskphone}
                      </div>
                    </td>

                    {/* Staff Agent */}
                    <td className="py-3 px-4 text-slate-700 font-medium">
                      {call.staff_name || 'System Broadcast'}
                    </td>

                    {/* Status */}
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          call.status === 'ANSWER' || call.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : call.status === 'BUSY'
                            ? 'bg-amber-100 text-amber-800'
                            : call.status === 'ABANDONMENT'
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {call.status}
                      </span>
                    </td>

                    {/* Duration */}
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                      {formatDuration(call.duration_seconds)}
                    </td>

                    {/* Call SID */}
                    <td className="py-3 px-4 font-mono text-[10px] text-slate-500 truncate max-w-[120px]">
                      {call.call_sid || call.uid}
                    </td>

                    {/* Recording Access */}
                    <td className="py-3 px-4">
                      {call.recording_url && call.recording_authorized ? (
                        <button
                          onClick={() => handleToggleAudio(call.recording_url!)}
                          className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          {activeAudioUrl === call.recording_url && isPlayingAudio ? (
                            <>
                              <Pause className="w-3 h-3 text-emerald-600" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3 text-emerald-600" />
                              <span>Play</span>
                            </>
                          )}
                        </button>
                      ) : call.recording_url && !call.recording_authorized ? (
                        <span className="text-[10px] text-amber-700 flex items-center gap-1" title="Security policy: Recording domain not allowlisted">
                          <Lock className="w-3 h-3" />
                          <span>Restricted</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>

                    {/* Follow-up Note */}
                    <td className="py-3 px-4 max-w-[160px]">
                      {call.follow_up_notes ? (
                        <div className="truncate" title={call.follow_up_notes}>
                          <span className="text-[11px] text-slate-800 block truncate font-medium">
                            {call.follow_up_notes}
                          </span>
                          {call.follow_up_action && (
                            <span className="text-[9px] text-blue-600 font-semibold block truncate">
                              Next: {call.follow_up_action}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">None logged</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => {
                          setEditingCall(call);
                          setFollowUpNotes(call.follow_up_notes || '');
                          setNextAction(call.follow_up_action || '');
                          followUpFormHook.resetFormState();
                        }}
                        className="p-1 rounded hover:bg-slate-100 text-slate-600"
                        title="Add/Edit Clinical Follow-up Note"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>

                      {call.patient_id && (
                        <button
                          onClick={() => onOpenCallPatient(call.patient_id)}
                          className="px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium text-[11px]"
                        >
                          Call
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
          <span>
            Showing Page <strong>{page}</strong> of <strong>{totalPages}</strong> (25 per page)
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-semibold text-slate-800 px-2">{page}</span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Follow-up Note Modal */}
      {editingCall && (
        <div className="fixed inset-0 z-60 flex justify-center bg-slate-900/40 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl border border-slate-200 w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Clinical Consultation Follow-up</h4>
                <p className="text-[11px] text-slate-500">
                  Call ID: {editingCall.id} • {editingCall.patient_name || editingCall.calling_party_b}
                </p>
              </div>
              <button
                onClick={() => setEditingCall(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form ref={followUpFormHook.formRef} onSubmit={handleSaveFollowUp} noValidate className="space-y-3">
              <FormBannerError message={followUpFormHook.fieldErrors.form} />
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clinical Consultation Notes <span className="text-rose-500">*</span>
                </label>
                <textarea
                  name="followUpNotes"
                  rows={4}
                  value={followUpNotes}
                  onChange={(e) => {
                    setFollowUpNotes(e.target.value);
                    followUpFormHook.clearFieldError('followUpNotes');
                  }}
                  placeholder="Document medication counseling points, patient reported symptoms, adherence confirmation..."
                  className={getInputErrorClass(
                    followUpFormHook.fieldErrors.followUpNotes,
                    'w-full px-3 py-2 border rounded-lg text-xs outline-none',
                    'border-slate-300 focus:ring-2 focus:ring-blue-500'
                  )}
                />
                <FormFieldError message={followUpFormHook.fieldErrors.followUpNotes} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Next Action Required
                </label>
                <input
                  name="nextAction"
                  type="text"
                  value={nextAction}
                  onChange={(e) => setNextAction(e.target.value)}
                  placeholder="e.g. Schedule follow-up in 14 days, alert prescribing physician..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCall(null);
                    followUpFormHook.resetFormState();
                  }}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={followUpFormHook.isSubmitting}
                  isSlow={followUpFormHook.isSlow}
                  label="Save Follow-up Note"
                  loadingLabel="Saving..."
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
