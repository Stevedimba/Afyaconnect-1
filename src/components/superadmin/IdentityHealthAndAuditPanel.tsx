import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Mail,
  Send,
  FileText,
  Users,
  Clock,
  Activity,
} from 'lucide-react';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface IdentityHealthAndAuditPanelProps {
  initialMode?: 'health' | 'report';
}

export const IdentityHealthAndAuditPanel: React.FC<IdentityHealthAndAuditPanelProps> = ({
  initialMode = 'health',
}) => {
  const [viewMode, setViewMode] = useState<'health' | 'report'>(initialMode);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<any | null>(null);
  const [report, setReport] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setViewMode(initialMode);
  }, [initialMode]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [h, r] = await Promise.all([
        api.getSuperAdminIdentityHealth(),
        api.getIdentityAuditReport(),
      ]);
      setHealth(h);
      setReport(r);
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleReconcile = async () => {
    setBusyId('reconcile');
    try {
      const res = await api.reconcileTestMedicalCenterIdentity();
      if (res.health) setHealth(res.health);
      emitAppToast('Test Medical Center accounts reconciled safely', 'success');
      await loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleApprovalDecision = async (reqId: string, decision: 'approve' | 'reject') => {
    setBusyId(reqId);
    try {
      await api.reviewAdminApprovalRequest(reqId, {
        decision,
        notes: decision === 'approve' ? 'Approved via SuperAdmin Identity Governance' : 'Declined by SuperAdmin',
      });
      emitAppToast(
        decision === 'approve'
          ? 'Administrator request approved and provisioned'
          : 'Administrator request rejected cleanly',
        'success'
      );
      await loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRetryInvite = async (invId: string) => {
    setBusyId(invId);
    try {
      const res = await api.retryStaffInvitationEmail(invId);
      emitAppToast(
        res.success ? 'Activation email dispatched successfully' : `Delivery ${res.delivery_status}: ${res.error_message || 'Check SMTP config'}`,
        res.success ? 'success' : 'error'
      );
      await loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const env = health?.environment_readiness;
  const counts = health?.counts || {};
  const tmc = health?.test_medical_center;

  return (
    <div className="space-y-5 text-xs">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Klinik SuperAdmin Platform Governance
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Identity Health, Admin Approval Queue, Email Delivery &amp; Audit Report
          </h2>
          <p className="text-slate-500 mt-0.5">
            Monitors authoritative role integrity, Test Medical Center accounts, transactional SMTP delivery, and SuperAdmin admin approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
            <button
              type="button"
              onClick={() => setViewMode('health')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'health' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Identity &amp; Email Health</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('report')}
              className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'report' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Corrective Audit Report (A–G)</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleReconcile}
            disabled={busyId === 'reconcile'}
            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{busyId === 'reconcile' ? 'Reconciling...' : 'Reconcile Test Medical Center'}</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loading && !health ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          Running platform identity, subscription linkage, and email delivery diagnostics...
        </div>
      ) : viewMode === 'health' ? (
        <div className="space-y-5">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Accounts', value: counts.total_users ?? 0, ok: true },
              { label: 'Duplicate Emails', value: counts.duplicate_emails ?? 0, ok: (counts.duplicate_emails ?? 0) === 0 },
              { label: 'Orphaned Users', value: counts.orphaned_users ?? 0, ok: (counts.orphaned_users ?? 0) === 0 },
              { label: 'Orphan Profiles', value: counts.orphaned_practitioner_profiles ?? 0, ok: (counts.orphaned_practitioner_profiles ?? 0) === 0 },
              { label: 'Admin Approvals', value: counts.pending_admin_approvals ?? 0, ok: (counts.pending_admin_approvals ?? 0) === 0 },
              { label: 'Undelivered Emails', value: counts.failed_or_undelivered_invitations ?? 0, ok: (counts.failed_or_undelivered_invitations ?? 0) === 0 },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
                <p className={`text-xl font-bold font-mono mt-1 ${k.ok ? 'text-slate-900' : 'text-rose-700'}`}>
                  {k.value}
                </p>
              </div>
            ))}
          </div>

          {/* Email & Auth Environment Readiness */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Mail className="w-4 h-4 text-slate-700" />
                <span>Transactional Email Delivery Health</span>
              </div>
              <p className="text-slate-600">
                Sender: <span className="font-mono font-semibold text-slate-900">{env?.sender_identity}</span> (Reply-To:{' '}
                <span className="font-mono">{env?.reply_to}</span>)
              </p>
              <p className={env?.email_transport_ready ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {env?.email_transport_ready
                  ? `Transport Ready (${env?.smtp_configured ? `SMTP ${env.smtp_host}:${env.smtp_port}` : 'Resend API'})`
                  : 'SMTP / Resend API credentials not configured in this runtime — failed deliveries are reported honestly and never faked.'}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Users className="w-4 h-4 text-slate-700" />
                <span>Duplicate-Name Isolation Verification</span>
              </div>
              {(health?.shared_display_names_preserved || []).length === 0 ? (
                <p className="text-slate-500">No shared display names detected.</p>
              ) : (
                health.shared_display_names_preserved.map((group: any) => (
                  <div key={group.display_name} className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
                    <p className="font-semibold text-emerald-950">
                      {group.display_name}: {group.distinct_accounts.length} distinct accounts preserved without merging
                    </p>
                    {group.distinct_accounts.map((acc: any) => (
                      <p key={acc.user_id} className="font-mono text-[11px] text-emerald-900">
                        • {acc.email} → {acc.role} ({acc.user_id})
                      </p>
                    ))}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pending SuperAdmin Admin Approvals Queue */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Clock className="w-4 h-4 text-amber-600" />
                <span>SuperAdmin Approval Queue for Facility Administrators ({health?.pending_admin_approvals?.length || 0})</span>
              </div>
            </div>
            {(health?.pending_admin_approvals || []).length === 0 ? (
              <div className="p-6 text-center text-slate-500">
                No Facility Administrator creation or promotion requests pending review.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {health.pending_admin_approvals.map((req: any) => (
                  <div key={req.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-900">
                        {req.target_name} ({req.target_email}) · {req.facility_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {req.request_type} · Requested by {req.requested_by_name} · Status:{' '}
                        <span className="font-bold text-slate-800">{req.status}</span>
                        {req.justification ? ` · Justification: ${req.justification}` : ''}
                      </p>
                    </div>
                    {req.status === 'PENDING_SUPERADMIN_APPROVAL' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleApprovalDecision(req.id, 'approve')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Admin</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleApprovalDecision(req.id, 'reject')}
                          className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Test Medical Center 6-Account Verification Table */}
          {tmc && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    Reference Facility Audit: Test Medical Center ({tmc.linkage_summary?.linked_auth_accounts} linked login account(s) under{' '}
                    {tmc.linkage_summary?.subscription_count || 1} subscription)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Facility UUID: {tmc.facility_id} · All 6 accounts verified by normalized email &amp; distinct user_id
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded font-bold text-[11px] ${
                    tmc.all_healthy ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {tmc.all_healthy ? 'ALL 6 ACCOUNTS HEALTHY' : 'RECONCILIATION RECOMMENDED'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-2.5 px-4">Expected Staff &amp; Email</th>
                      <th className="py-2.5 px-4">Expected Role</th>
                      <th className="py-2.5 px-4">Live Role Display</th>
                      <th className="py-2.5 px-4">Profile ID / Status</th>
                      <th className="py-2.5 px-4">Health</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tmc.accounts.map((acc: any) => (
                      <tr key={acc.email} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <p className="font-bold text-slate-900">{acc.actual_name || acc.expected_name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{acc.email}</p>
                        </td>
                        <td className="py-2.5 px-4 font-mono">{acc.expected_role}</td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{acc.role_display || '—'}</td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                          {acc.professional_profile_id || 'Non-practitioner'} · {acc.status}
                        </td>
                        <td className="py-2.5 px-4">
                          {acc.healthy ? (
                            <span className="text-emerald-700 font-bold">HEALTHY</span>
                          ) : (
                            <span className="text-rose-700 font-bold">MISMATCH</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Staff Invitations & Delivery Tracking */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 font-bold text-slate-900">
              Staff Invitations &amp; Email Delivery Log ({health?.invitations?.length || 0})
            </div>
            {(health?.invitations || []).length === 0 ? (
              <div className="p-6 text-center text-slate-500">No invitation dispatch attempts logged yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="py-2.5 px-4">Recipient</th>
                      <th className="py-2.5 px-4">Role / Facility</th>
                      <th className="py-2.5 px-4">Invite Status</th>
                      <th className="py-2.5 px-4">Email Delivery &amp; Error</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {health.invitations.slice(0, 25).map((inv: any) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 px-4">
                          <p className="font-semibold text-slate-900">{inv.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{inv.email}</p>
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-semibold">{inv.invited_role}</p>
                          <p className="text-[11px] text-slate-500">{inv.facility_name}</p>
                        </td>
                        <td className="py-2.5 px-4 font-bold">{inv.status}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`font-bold ${
                              inv.delivery_status === 'SENT' || inv.delivery_status === 'ACCEPTED'
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {inv.delivery_status}
                          </span>
                          {inv.delivery_error && (
                            <p className="text-[11px] text-rose-700 max-w-xs">{inv.delivery_error}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {inv.status === 'PENDING' && (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => handleRetryInvite(inv.id)}
                              className="px-2.5 py-1 border border-slate-300 rounded font-semibold hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              <span>{busyId === inv.id ? 'Retrying...' : 'Retry Email'}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Structured Audit Report Sections A - G */
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="border-b border-slate-200 pb-4">
            <h3 className="text-base font-bold text-slate-900">{report?.title}</h3>
            <p className="text-[11px] text-slate-500 font-mono mt-1">Generated: {report?.generated_at}</p>
          </div>

          <section className="space-y-1.5">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Section A — Executive Summary
            </h4>
            <p className="text-slate-700 leading-relaxed">{report?.sections?.A_executive_summary?.summary}</p>
          </section>

          <section className="space-y-2.5">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Section B — Root Causes &amp; Corrective Actions
            </h4>
            <div className="space-y-2">
              {(report?.sections?.B_root_causes_fixed || []).map((rc: any) => (
                <div key={rc.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <p className="font-bold text-slate-900">
                    {rc.id} · {rc.area}
                  </p>
                  <p className="text-rose-800">
                    <strong>Root Cause:</strong> {rc.cause}
                  </p>
                  <p className="text-emerald-800">
                    <strong>Fix Applied:</strong> {rc.fix}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Section C — Schema, Auth &amp; RLS Architecture Changes
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-700">
              {(report?.sections?.C_schema_rls_auth_changes || []).map((line: string, i: number) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Section D — Test Medical Center Account Reconciliation Status
            </h4>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] space-y-1">
              {(report?.sections?.D_test_medical_center_reconciliation?.accounts || []).map((acc: any) => (
                <div key={acc.email} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {acc.actual_name || acc.expected_name} ({acc.email}) → {acc.role_display || acc.expected_role}
                  </span>
                  <span className={acc.healthy ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                    {acc.healthy ? 'VERIFIED ACTIVE' : 'NEEDS SYNC'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Section E — Verification Matrix
            </h4>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {(report?.sections?.E_verification_matrix || []).map((row: any) => (
                <div key={row.item} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{row.item}</p>
                    <p className="text-[11px] text-slate-500">{row.live_note}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px] shrink-0">
                    {row.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-1.5">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
              Section F — Security &amp; Compliance Posture
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-700">
              {(report?.sections?.F_security_compliance_posture || []).map((line: string, i: number) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>

          <section className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span>Section G — Remaining Production Deployment Actions</span>
            </div>
            <ul className="list-disc pl-5 space-y-1 text-amber-900">
              {(report?.sections?.G_remaining_deployment_steps || []).map((line: string, i: number) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
};
