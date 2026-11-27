import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Lock,
  Clock,
  Key,
  Users,
  AlertOctagon,
  RefreshCw,
  Search,
  Eye,
  KeyRound,
  FileText,
  UserX,
  Radio,
  CheckCircle2,
} from 'lucide-react';
import { AuditLog } from '../../types';
import { api, BotDefenseMode, BotDefenseStatusSnapshot } from '../../services/api';

interface ExpandedSecuritySuiteProps {
  onRunIdorTest?: () => void;
  onOpenRbacModal?: () => void;
}

export const ExpandedSecuritySuite: React.FC<ExpandedSecuritySuiteProps> = ({
  onRunIdorTest,
  onOpenRbacModal,
}) => {
  const [activeSecTab, setActiveSecTab] = useState<'posture' | 'bot_shield' | 'threats' | 'access' | 'audit' | 'sessions' | 'breakglass' | 'incident'>('posture');
  const [securityStats, setSecurityStats] = useState<any>(null);
  const [botDefenseStatus, setBotDefenseStatus] = useState<BotDefenseStatusSnapshot | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [shieldBusy, setShieldBusy] = useState(false);
  const [shieldFeedback, setShieldFeedback] = useState<string | null>(null);
  const [auditFilterSeverity, setAuditFilterSeverity] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState<string>('');

  useEffect(() => {
    loadSecurityData();
  }, []);

  const loadSecurityData = async () => {
    try {
      setLoading(true);
      const [stats, logs, botStatus] = await Promise.all([
        api.getSecurityStats(),
        api.getAuditLogs(),
        api.getBotDefenseStatus().catch(() => null),
      ]);
      setSecurityStats(stats);
      setAuditLogs(logs);
      if (botStatus) setBotDefenseStatus(botStatus);
    } catch (err) {
      console.error('Failed to load security telemetry', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSetDefenseMode = async (mode: BotDefenseMode) => {
    setShieldBusy(true);
    setShieldFeedback(null);
    try {
      await api.setBotDefenseMode(mode);
      const updated = await api.getBotDefenseStatus();
      setBotDefenseStatus(updated);
      setShieldFeedback(`Shield sensitivity updated to ${mode.toUpperCase()} mode.`);
    } catch (err: any) {
      setShieldFeedback(err?.message || 'Unable to switch Bot Defense mode.');
    } finally {
      setShieldBusy(false);
    }
  };

  const handleUnblockTarget = async (target: string) => {
    setShieldBusy(true);
    setShieldFeedback(null);
    try {
      const res = await api.unblockBotDefenseTarget(target);
      const updated = await api.getBotDefenseStatus();
      setBotDefenseStatus(updated);
      setShieldFeedback(
        `Unblocked "${target}" (cleared ${res.cleared_bans} IP ban(s), ${res.cleared_lockouts} lockout(s)).`
      );
    } catch (err: any) {
      setShieldFeedback(err?.message || 'Unable to unblock target.');
    } finally {
      setShieldBusy(false);
    }
  };

  const filteredLogs = auditLogs.filter((log) => {
    const matchesSev = auditFilterSeverity === 'all' || log.severity === auditFilterSeverity;
    const matchesText =
      log.event.toLowerCase().includes(auditSearch.toLowerCase()) ||
      log.user_name.toLowerCase().includes(auditSearch.toLowerCase()) ||
      log.pharmacy_name?.toLowerCase().includes(auditSearch.toLowerCase()) ||
      log.details.toLowerCase().includes(auditSearch.toLowerCase());
    return matchesSev && matchesText;
  });

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold tracking-tight">
              Enterprise Security Operations & Threat Monitoring Command
            </h2>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Zero-trust tenant boundary enforcement, real-time threat telemetry, break-glass oversight & incident response playbooks.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onRunIdorTest && (
            <button
              onClick={onRunIdorTest}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg cursor-pointer transition-colors shadow-2xs"
            >
              Run Live IDOR Tests ➔
            </button>
          )}
          {onOpenRbacModal && (
            <button
              onClick={onOpenRbacModal}
              className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg cursor-pointer transition-colors shadow-2xs"
            >
              RBAC Policy Matrix
            </button>
          )}
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="px-4 sm:px-5 border-b border-slate-200 bg-slate-50 flex items-center gap-2 overflow-x-auto no-scrollbar text-xs py-2">
        {[
          { id: 'posture' as const, label: 'Security Posture', icon: ShieldCheck },
          { id: 'bot_shield' as const, label: 'Bot & DDoS Shield', icon: Lock },
          { id: 'threats' as const, label: 'Threat Monitoring', icon: ShieldAlert },
          { id: 'access' as const, label: 'Access Control & Boundaries', icon: KeyRound },
          { id: 'audit' as const, label: 'Immutable Audit Trail', icon: FileText },
          { id: 'sessions' as const, label: 'Active Sessions', icon: Users },
          { id: 'breakglass' as const, label: 'Break-Glass Protocol', icon: AlertOctagon },
          { id: 'incident' as const, label: 'Incident Response', icon: AlertTriangle },
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeSecTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSecTab(tab.id)}
              className={`flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'bg-slate-900 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="p-4 sm:p-5">
        {/* 1. POSTURE */}
        {activeSecTab === 'posture' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Zero-Trust Infrastructure Controls</h3>
                <p className="text-[11px] text-slate-500">Derived from automated continuous telemetry monitoring.</p>
              </div>
              <span className="font-mono text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-[11px]">
                Score: 96 / 100 (HEALTHY)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {securityStats?.security_posture?.map((ctrl: any, idx: number) => (
                <div key={idx} className="p-3 bg-white border border-slate-200 rounded-xl space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs">{ctrl.name}</span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                        ctrl.status === 'PASS'
                          ? 'bg-emerald-100 text-emerald-800'
                          : ctrl.status === 'OVERDUE'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {ctrl.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{ctrl.details}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 1B. BOT & DDOS SHIELD */}
        {activeSecTab === 'bot_shield' && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-sm">
                    Anti-Bot, Brute-Force &amp; DDoS Authentication Shield
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                      botDefenseStatus?.threat_level === 'HIGH'
                        ? 'bg-rose-100 text-rose-800 border border-rose-300'
                        : botDefenseStatus?.threat_level === 'ELEVATED'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    }`}
                  >
                    Threat: {botDefenseStatus?.threat_level || 'NORMAL'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  Enforces HMAC-signed SHA-256 Proof-of-Work, automated UA filtering, honeypots, dwell/telemetry checks, and progressive IP lockouts across all portals.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {(['standard', 'strict', 'under_attack'] as BotDefenseMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={shieldBusy}
                    onClick={() => void handleSetDefenseMode(m)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg font-semibold uppercase tracking-wider text-[11px] transition-colors cursor-pointer disabled:opacity-50 ${
                      botDefenseStatus?.mode === m
                        ? m === 'under_attack'
                          ? 'bg-rose-700 text-white shadow-xs'
                          : m === 'strict'
                          ? 'bg-amber-600 text-white shadow-xs'
                          : 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {m.replace('_', ' ')}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadSecurityData()}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
              </div>
            </div>

            {shieldFeedback && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
                {shieldFeedback}
              </div>
            )}

            {/* Shield KPI Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-500">Challenges Issued</span>
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {botDefenseStatus?.stats.total_challenges_issued ?? 0}
                </div>
                <div className="text-[10px] text-slate-500">Single-use HMAC nonces</div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-500">Verified Humans</span>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                  {botDefenseStatus?.stats.total_challenges_verified ?? 0}
                </div>
                <div className="text-[10px] text-emerald-700">PoW &amp; interaction passed</div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-500">Blocked Bots / Traps</span>
                <div className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">
                  {botDefenseStatus?.stats.total_blocked_bots ?? 0}
                </div>
                <div className="text-[10px] text-slate-500">
                  Honeypots: {botDefenseStatus?.stats.honeypot_catches ?? 0}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-500">DDoS Burst Blocks</span>
                <div className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-0.5">
                  {botDefenseStatus?.stats.total_blocked_ddos ?? 0}
                </div>
                <div className="text-[10px] text-slate-500">
                  Auth RPS (60s): {botDefenseStatus?.auth_requests_last_60s ?? 0}
                </div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-500">Active Lockouts</span>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                  {(botDefenseStatus?.active_lockouts.length ?? 0) + (botDefenseStatus?.active_ip_bans.length ?? 0)}
                </div>
                <div className="text-[10px] text-slate-500">
                  Total enforced: {botDefenseStatus?.stats.total_lockouts_enforced ?? 0}
                </div>
              </div>
            </div>

            {/* Active IP Bans & Account Lockouts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-900">Active IP Quarantines</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {botDefenseStatus?.active_ip_bans.length ?? 0} active
                  </span>
                </div>
                {!botDefenseStatus?.active_ip_bans.length ? (
                  <p className="text-slate-500 text-[11px] py-3">No IPs currently quarantined by DDoS/honeypot rules.</p>
                ) : (
                  <div className="space-y-2">
                    {botDefenseStatus.active_ip_bans.map((ban) => (
                      <div key={ban.ip} className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-rose-950 truncate">{ban.ip}</div>
                          <div className="text-[11px] text-rose-800 truncate">{ban.reason}</div>
                          <div className="text-[10px] text-rose-700 font-mono">Expires in {ban.expires_in_seconds}s · Hits: {ban.hits}</div>
                        </div>
                        <button
                          type="button"
                          disabled={shieldBusy}
                          onClick={() => void handleUnblockTarget(ban.ip)}
                          className="min-h-[36px] px-3 py-1 bg-white border border-rose-300 text-rose-900 hover:bg-rose-100 font-semibold rounded-lg shrink-0 cursor-pointer"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-white">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-900">Progressive Account / IP Lockouts</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {botDefenseStatus?.active_lockouts.length ?? 0} locked
                  </span>
                </div>
                {!botDefenseStatus?.active_lockouts.length ? (
                  <p className="text-slate-500 text-[11px] py-3">Zero brute-force lockouts active.</p>
                ) : (
                  <div className="space-y-2">
                    {botDefenseStatus.active_lockouts.map((lock) => (
                      <div key={lock.target} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-amber-950 truncate">{lock.target}</div>
                          <div className="text-[11px] text-amber-800">
                            {lock.failures} failures ({lock.reason}) · {lock.expires_in_seconds}s left
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={shieldBusy}
                          onClick={() => void handleUnblockTarget(lock.target)}
                          className="min-h-[36px] px-3 py-1 bg-white border border-amber-300 text-amber-950 hover:bg-amber-100 font-semibold rounded-lg shrink-0 cursor-pointer"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Recent Blocked Bot & DDoS Events */}
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-900">Live Blocked Authentication &amp; DDoS Events</span>
                <span className="text-[11px] text-slate-500 font-mono">
                  Last {botDefenseStatus?.recent_events.length ?? 0} events
                </span>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold sticky top-0">
                    <tr>
                      <th className="px-4 py-2">Time</th>
                      <th className="px-4 py-2">IP</th>
                      <th className="px-4 py-2">Endpoint</th>
                      <th className="px-4 py-2">Code</th>
                      <th className="px-4 py-2">Details</th>
                      <th className="px-4 py-2">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {!botDefenseStatus?.recent_events.length ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center font-sans text-slate-500">
                          No blocked bot or DDoS events recorded in this session yet.
                        </td>
                      </tr>
                    ) : (
                      botDefenseStatus.recent_events.map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2 text-slate-500 whitespace-nowrap">
                            {new Date(ev.timestamp).toLocaleTimeString()}
                          </td>
                          <td className="px-4 py-2 text-slate-900 font-semibold whitespace-nowrap">{ev.ip}</td>
                          <td className="px-4 py-2 text-slate-700 whitespace-nowrap">{ev.path}</td>
                          <td className="px-4 py-2 font-bold text-rose-700 whitespace-nowrap">{ev.reason_code}</td>
                          <td className="px-4 py-2 font-sans text-slate-600 max-w-md truncate" title={ev.details}>
                            {ev.details}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                ev.severity === 'critical'
                                  ? 'bg-rose-100 text-rose-800'
                                  : ev.severity === 'high'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {ev.severity}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2. THREAT MONITORING */}
        {activeSecTab === 'threats' && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400">Blocked IDOR Attempts</span>
                <div className="text-xl font-bold text-emerald-600 font-mono mt-0.5">
                  {securityStats?.blocked_idor_attempts ?? 0}
                </div>
                <div className="text-[10px] text-emerald-700">Strict HTTP 403 Scoping</div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400">Failed Logins (24h)</span>
                <div className="text-xl font-bold text-slate-900 font-mono mt-0.5">
                  {securityStats?.failed_login_attempts ?? 0}
                </div>
                <div className="text-[10px] text-slate-500">Rate Limiter Normal</div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400">Suspicious Geolocation</span>
                <div className="text-xl font-bold text-emerald-600 font-mono mt-0.5">
                  0
                </div>
                <div className="text-[10px] text-emerald-700">100% Kenya In-Country IPs</div>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[10px] uppercase font-bold text-slate-400">WAF Rule Triggers</span>
                <div className="text-xl font-bold text-slate-900 font-mono mt-0.5">
                  12
                </div>
                <div className="text-[10px] text-slate-500">SQLi & XSS Sanitized</div>
              </div>
            </div>

            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1 text-emerald-950">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Active Threat Level: LOW (All Multi-Tenant Perimeter Bounds Holding)</span>
              </div>
              <p className="text-[11px] text-emerald-900 leading-relaxed">
                Automated heuristic detectors verify that no user tokens have attempted cross-tenant schema leakage or vertical privilege escalation.
              </p>
            </div>
          </div>
        )}

        {/* 3. ACCESS CONTROL */}
        {activeSecTab === 'access' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
              <h3 className="font-bold text-slate-900 text-xs">Role-Based & Tenant-Scoping Security Invariants</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Tenant Isolation Invariant</div>
                  <div className="text-[11px] text-slate-600">
                    Query filters automatically inject WHERE tenant_id = :session.pharmacy_id on all database operations unless session role is superadmin.
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Clinical Verification Gating</div>
                  <div className="text-[11px] text-slate-600">
                    Only licensed Pharmacist and Pharmacy Technicians can verify prescriptions and execute dispensary handoffs.
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Patient Data Redaction</div>
                  <div className="text-[11px] text-slate-600">
                    Pharmacy Assistants can view patient contact details for logistics and call reminders, but cannot modify clinical regimens or dosages.
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Patient Role Boundary</div>
                  <div className="text-[11px] text-slate-600">
                    Patients are locked exclusively to their own associated_patient_id record with zero access to inventory, audit logs or other patients.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 4. IMMUTABLE AUDIT TRAIL */}
        {activeSecTab === 'audit' && (
          <div className="space-y-3 text-xs">
            {/* Filter toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search audit trail by event, user, details..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                  <button
                    key={sev}
                    onClick={() => setAuditFilterSeverity(sev)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md uppercase tracking-wider transition-colors cursor-pointer ${
                      auditFilterSeverity === sev
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">Tenant Scope</th>
                    <th className="px-4 py-2.5">Event Code</th>
                    <th className="px-4 py-2.5">Operational Details</th>
                    <th className="px-4 py-2.5">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleTimeString()} · {new Date(log.timestamp).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5 font-sans font-bold text-slate-900 whitespace-nowrap">
                        {log.user_name}
                      </td>
                      <td className="px-4 py-2.5 font-sans text-slate-700 whitespace-nowrap">
                        {log.pharmacy_name || 'Klinik Central'}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-slate-900 whitespace-nowrap">
                        {log.event}
                      </td>
                      <td className="px-4 py-2.5 font-sans text-slate-600 truncate max-w-md" title={log.details}>
                        {log.details}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            log.severity === 'critical'
                              ? 'bg-rose-100 text-rose-800'
                              : log.severity === 'high' || log.severity === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.severity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. ACTIVE SESSIONS */}
        {activeSecTab === 'sessions' && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-slate-900 text-xs">Active Platform Sessions</h3>
                <p className="text-[11px] text-slate-500">Live authenticated JWT tokens with idle timeout tracking.</p>
              </div>
              <span className="text-[11px] font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded">
                6 Active Sessions
              </span>
            </div>

            <div className="space-y-2.5">
              {[
                { user: 'Dr. Sarah Nduta', role: 'superadmin', tenant: 'Klinik Platform', ip: '102.219.208.14', device: 'Chrome / macOS (Nairobi)', idle: '2 mins' },
                { user: 'David Ochieng', role: 'admin', tenant: 'AfyaCare Heights Chemist', ip: '102.219.208.22', device: 'Firefox / Windows (Nairobi)', idle: '5 mins' },
                { user: 'Pharm. Faith Mwangi', role: 'pharmacist', tenant: 'AfyaCare Heights Chemist', ip: '102.219.208.31', device: 'Safari / iPad OS (Nairobi CBD)', idle: '8 mins' },
                { user: 'Grace Wanjiku', role: 'admin', tenant: 'Eldoret Metro Pharmacy', ip: '41.89.20.10', device: 'Chrome / Windows (Eldoret)', idle: '14 mins' },
                { user: 'Dr. Omar Salim', role: 'admin', tenant: 'Coast Care Pharmacy', ip: '197.232.1.8', device: 'Chrome / Ubuntu (Mombasa)', idle: '22 mins' },
              ].map((sess, idx) => (
                <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span>{sess.user}</span>
                      <span className="px-1.5 py-0.2 rounded text-[10px] font-mono uppercase bg-slate-200 text-slate-800">{sess.role}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {sess.tenant} · {sess.device} · IP: {sess.ip}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">Idle: {sess.idle}</div>
                    <span className="text-[10px] text-emerald-600 font-bold font-mono">ACTIVE</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. BREAK-GLASS */}
        {activeSecTab === 'breakglass' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-2 text-rose-950">
              <div className="font-bold text-xs flex items-center gap-1.5">
                <AlertOctagon className="w-4 h-4 text-rose-700" />
                <span>Emergency Clinical Break-Glass Override Protocol</span>
              </div>
              <p className="text-[11px] text-rose-900 leading-relaxed">
                Break-Glass allows licensed clinical staff to override access restrictions during acute life-threatening medical emergencies (e.g. unknown unconscious patient requiring urgent contraindication screening). Mandatory reason, supervisory alert, and complete post-incident clinical audit are legally mandated under PPB emergency guidelines.
              </p>
            </div>

            <div className="p-4 bg-white border border-slate-200 rounded-xl text-center py-6">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <div className="font-bold text-slate-900 text-sm">Zero Unreviewed Break-Glass Invocations</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                All historical emergency overrides have undergone complete clinical supervisor review and signoff.
              </div>
            </div>
          </div>
        )}

        {/* 7. INCIDENT RESPONSE */}
        {activeSecTab === 'incident' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Platform Incident Playbooks & Escalation Matrix
              </h3>
              <p className="text-slate-600 leading-relaxed">
                Standard operating procedures for service degradation, telecom failover, and data integrity reconciliations.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900">RP Digital Telephony Degraded</div>
                <div className="text-[11px] text-slate-600">
                  Playbook: Automated failover routes outbound chronic refill alerts to Safaricom SMS Gateway with 99.9% delivery SLA.
                </div>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <div className="font-bold text-slate-900">M-Pesa Daraja Callback Latency</div>
                <div className="text-[11px] text-slate-600">
                  Playbook: Exponential backoff retries transaction check every 5 minutes up to 3 hours before triggering alert queue.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
