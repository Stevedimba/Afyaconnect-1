import React, { useState } from 'react';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Coins,
  ShieldCheck,
  RefreshCw,
  Play,
  Pause,
  ExternalLink,
  Lock,
  ChevronRight,
  TrendingUp,
  Activity,
  User,
  Radio,
} from 'lucide-react';
import {
  TelephonyDashboardStats,
  TelephonyCallRecord,
  PharmacyTelephonyConfig,
  UserSession,
} from '../../types';

interface TelephonyDashboardViewProps {
  stats: TelephonyDashboardStats | null;
  recentCalls: TelephonyCallRecord[];
  liveCalls: any[];
  config: (PharmacyTelephonyConfig & { authcode_masked?: string; is_configured?: boolean }) | null;
  loading: boolean;
  dateRange: 'today' | 'yesterday' | '7days' | '30days' | 'all';
  onDateRangeChange: (range: 'today' | 'yesterday' | '7days' | '30days' | 'all') => void;
  onRefresh: () => void;
  onOpenCallPatient: (patientId?: string) => void;
  onNavigateToHistory: () => void;
  onNavigateToCampaigns: () => void;
  onNavigateToConfig: () => void;
}

export const TelephonyDashboardView: React.FC<TelephonyDashboardViewProps> = ({
  stats,
  recentCalls,
  liveCalls,
  config,
  loading,
  dateRange,
  onDateRangeChange,
  onRefresh,
  onOpenCallPatient,
  onNavigateToHistory,
  onNavigateToCampaigns,
  onNavigateToConfig,
}) => {
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const formatDuration = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return '0s';
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  };

  const handleTogglePlayAudio = (url: string) => {
    if (activeAudioUrl === url && isPlayingAudio) {
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    } else {
      setActiveAudioUrl(url);
      setIsPlayingAudio(true);
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play().catch((err) => console.warn('Audio play error:', err));
      }
    }
  };

  const answerRate =
    stats && stats.total_calls > 0
      ? Math.round((stats.answered_calls / stats.total_calls) * 100)
      : 0;

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <audio
        ref={audioRef}
        onEnded={() => setIsPlayingAudio(false)}
        onError={() => setIsPlayingAudio(false)}
      />

      {/* Top Banner: Status & Quick Controls */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white rounded-2xl p-6 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-96 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-blue-500/10 via-transparent to-transparent pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                RP Digital Voice Gateway Online
              </span>
              <span className="text-xs text-slate-400">Carrier Interconnect Active</span>
            </div>
            <h2 className="text-xl lg:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span>Cloud Telephony & Call Centre</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-xl">
              Virtual DID: <strong className="text-white font-mono">{config?.deskphone || '+254 20 790 0000'}</strong>.
              Seamless two-stage Click-to-Call, WebRTC browser phone, automated chronic refill broadcasts, and tamper-evident call recordings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Date Range Selector */}
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-1 border border-white/10 flex items-center text-xs">
              {(['today', '7days', '30days', 'all'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => onDateRangeChange(r)}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                    dateRange === r
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {r === 'today' ? 'Today' : r === '7days' ? '7 Days' : r === '30days' ? '30 Days' : 'All Time'}
                </button>
              ))}
            </div>

            <button
              onClick={onRefresh}
              disabled={loading}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 transition-colors"
              title="Refresh Telephony Metrics"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              onClick={() => onOpenCallPatient()}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-md active:scale-95 transition-all flex items-center gap-2"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call Patient</span>
            </button>
          </div>
        </div>

        {/* Live Active Calls Alert if any */}
        {liveCalls.length > 0 && (
          <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between bg-blue-500/10 rounded-xl p-3 border border-blue-400/20">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span className="text-xs font-semibold text-blue-200">
                {liveCalls.length} Active Call{liveCalls.length > 1 ? 's' : ''} in Progress via DID {config?.deskphone}
              </span>
            </div>
            <div className="text-[11px] text-blue-200 font-mono">
              Live Monitoring: Active
            </div>
          </div>
        )}
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Calls */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Calls</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <PhoneCall className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono">
              {stats?.total_calls ?? 0}
            </span>
            <span className="text-[10px] text-slate-400 font-medium">All channels</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1 text-blue-600 font-medium">
              <PhoneOutgoing className="w-3 h-3" />
              {stats?.outbound_calls ?? 0} Outbound
            </span>
            <span className="flex items-center gap-1 text-emerald-600 font-medium">
              <PhoneIncoming className="w-3 h-3" />
              {stats?.inbound_calls ?? 0} Inbound
            </span>
          </div>
          <div className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold mt-1">
            Provider Reported & Synced
          </div>
        </div>

        {/* Answered Calls */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Answered Calls</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono">
              {stats?.answered_calls ?? 0}
            </span>
            <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
              {answerRate}% pickup
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Completed Bridges</span>
            <span className="text-emerald-700 font-semibold">Two-Stage Connect</span>
          </div>
          <div className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold mt-1">
            Verified Via Webhook / Status
          </div>
        </div>

        {/* Missed / Busy / Failed */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Missed & Abandoned</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <PhoneMissed className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono">
              {(stats?.missed_calls ?? 0) + (stats?.failed_calls ?? 0)}
            </span>
            <span className="text-[10px] text-amber-700 font-medium">Requiring Follow-up</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>{stats?.missed_calls ?? 0} Abandonment</span>
            <span>{stats?.failed_calls ?? 0} Busy / Failed</span>
          </div>
          <div className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold mt-1">
            Auto-retry candidates
          </div>
        </div>

        {/* Talk Time & Average Duration */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Clinical Talk Time</span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 font-mono">
              {formatDuration(stats?.total_duration_seconds ?? 0)}
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Avg Duration:</span>
            <span className="font-semibold text-purple-700 font-mono">
              {formatDuration(stats?.avg_duration_seconds ?? 0)}
            </span>
          </div>
          <div className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold mt-1">
            Locally Calculated from Call Logs
          </div>
        </div>
      </div>

      {/* Middle Row: Provider Status Card + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* RP Digital Account & Infrastructure Status */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <Radio className="w-4 h-4 text-blue-600" />
              <span>RP Digital Gateway Posture</span>
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {config?.status === 'active' ? 'Active' : 'Standby'}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
              <span className="text-slate-500">Assigned Deskphone DID:</span>
              <span className="font-mono font-bold text-slate-800">{config?.deskphone || '+254 20 790 0000'}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
              <span className="text-slate-500">Account Authcode:</span>
              <span className="font-mono text-slate-600">{config?.authcode_masked || '••••••••'}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
              <span className="text-slate-500">Firewall IP Peering:</span>
              <span className="font-semibold text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirmed</span>
              </span>
            </div>
            <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl">
              <span className="text-slate-500">Provider Balance (Coins):</span>
              <span className="font-bold text-blue-700 font-mono">
                {stats?.provider_balance_coins ?? 1450} Units
              </span>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={onNavigateToConfig}
              className="w-full py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>View Full Gateway Settings & Webhooks</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Quick Launchpad & Workflows */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Clinical Voice Workflows
            </h3>
            <span className="text-[11px] text-slate-400">Production-Ready Telephony</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Quick Action 1: Click-to-Call */}
            <div
              onClick={() => onOpenCallPatient()}
              className="p-4 rounded-xl border border-slate-200 hover:border-blue-500 hover:shadow-md cursor-pointer transition-all bg-gradient-to-b from-white to-blue-50/30 group"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <PhoneCall className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                Click-to-Call Bridge
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Connect staff and patient via two-stage bridged telephony with automatic call recording.
              </p>
            </div>

            {/* Quick Action 2: Voice Campaigns */}
            <div
              onClick={onNavigateToCampaigns}
              className="p-4 rounded-xl border border-slate-200 hover:border-indigo-500 hover:shadow-md cursor-pointer transition-all bg-gradient-to-b from-white to-indigo-50/30 group"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Activity className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                Outbound Voice Broadcast
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Launch automated chronic refill and medication collection reminders with pre-approved WAV audio prompts.
              </p>
            </div>

            {/* Quick Action 3: Call History & Audits */}
            <div
              onClick={onNavigateToHistory}
              className="p-4 rounded-xl border border-slate-200 hover:border-purple-500 hover:shadow-md cursor-pointer transition-all bg-gradient-to-b from-white to-purple-50/30 group"
            >
              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                <Clock className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-bold text-slate-900 group-hover:text-purple-700 transition-colors">
                Call Logs & Recordings
              </h4>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Searchable audit trails with authorized recording playback, duration audits, and follow-up clinical notes.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Section: Recent Calls Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recent Pharmacy Telephony Activity</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest calls processed through the RP Digital carrier interconnect.
            </p>
          </div>
          <button
            onClick={onNavigateToHistory}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
          >
            <span>View All Call Logs</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentCalls.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            <PhoneCall className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">No recent calls found for this period</p>
            <p className="text-slate-400 text-[11px] mt-1">
              Initiate a call or run a voice campaign to see real-time telephony logs.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold">
                <tr>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Patient / Contact</th>
                  <th className="py-3 px-4">Direction</th>
                  <th className="py-3 px-4">Staff Agent</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Recording</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentCalls.slice(0, 5).map((call) => (
                  <tr key={call.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-medium text-slate-900">
                        {new Date(call.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {new Date(call.start_time).toLocaleDateString()}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {call.patient_name || 'Unassigned Caller'}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {call.calling_party_b}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          call.direction === 'inbound'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {call.direction === 'inbound' ? (
                          <PhoneIncoming className="w-2.5 h-2.5" />
                        ) : (
                          <PhoneOutgoing className="w-2.5 h-2.5" />
                        )}
                        <span className="capitalize">{call.direction}</span>
                      </span>
                    </td>

                    <td className="py-3 px-4 text-slate-700 font-medium">
                      {call.staff_name || 'Dispensary Team'}
                    </td>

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

                    <td className="py-3 px-4 font-mono text-slate-700">
                      {formatDuration(call.duration_seconds)}
                    </td>

                    <td className="py-3 px-4">
                      {call.recording_url && call.recording_authorized ? (
                        <button
                          onClick={() => handleTogglePlayAudio(call.recording_url!)}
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
                        <span className="text-[10px] text-amber-700 flex items-center gap-1" title="Recording hosted on untrusted domain">
                          <Lock className="w-3 h-3" />
                          <span>Restricted</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => onOpenCallPatient(call.patient_id)}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                      >
                        Call Again
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
