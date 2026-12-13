import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  Plus,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { CorporateClient, CounsellingEapPackage } from '../../types';
import { api } from '../../services/api';
import {
  emitAppToast,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CounsellingReportsAndEapPanelProps {
  facilityId: string;
  metrics: any;
  eapPackages: CounsellingEapPackage[];
  corporateClients: CorporateClient[];
  canManageEap: boolean;
  onRefresh: () => void;
}

export const CounsellingReportsAndEapPanel: React.FC<CounsellingReportsAndEapPanelProps> = ({
  facilityId,
  metrics,
  eapPackages,
  corporateClients,
  canManageEap,
  onRefresh,
}) => {
  const [pkgForm, setPkgForm] = useState({
    corporate_client_id: corporateClients[0]?.id || '',
    package_name: '',
    total_sessions_purchased: '20',
    unit_price_kes: '3500',
    billing_arrangement: 'Monthly corporate invoice',
  });
  const [usagePkgId, setUsagePkgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const pkgFormHook = useCreateForm<
    'corporate_client_id' | 'package_name' | 'total_sessions_purchased' | 'unit_price_kes'
  >();

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = pkgFormHook.validateFields([
      { field: 'corporate_client_id', value: pkgForm.corporate_client_id, required: true },
      { field: 'package_name', value: pkgForm.package_name, required: true },
      {
        field: 'total_sessions_purchased',
        value: pkgForm.total_sessions_purchased,
        required: true,
        custom: (v) => (Number(v) < 1 || Number.isNaN(Number(v)) ? 'Enter at least 1 session' : null),
      },
      {
        field: 'unit_price_kes',
        value: pkgForm.unit_price_kes,
        required: true,
        custom: (v) => (Number(v) < 0 || Number.isNaN(Number(v)) ? 'Enter a valid KES rate' : null),
      },
    ]);
    if (!valid) return;

    await pkgFormHook.runSubmit(async () => {
      await api.createCounsellingEapPackage(facilityId, {
        corporate_client_id: pkgForm.corporate_client_id,
        package_name: pkgForm.package_name.trim(),
        total_sessions_purchased: Number(pkgForm.total_sessions_purchased),
        unit_price_kes: Number(pkgForm.unit_price_kes),
        billing_arrangement: pkgForm.billing_arrangement,
      });
      const msg = 'Corporate EAP session block package created.';
      setSuccessMsg(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setSuccessMsg(null), 4000);
      setPkgForm((p) => ({ ...p, package_name: '' }));
      pkgFormHook.resetFormState();
      onRefresh();
    });
  };

  const handleRecordUsage = async (packageId: string) => {
    if (usagePkgId) return;
    setUsagePkgId(packageId);
    setErrorMsg(null);
    try {
      await api.recordCounsellingEapUsage(facilityId, packageId, { sessions_count: 1, service_category: 'individual' });
      const msg = 'Recorded 1 aggregate EAP session usage.';
      setSuccessMsg(msg);
      emitAppToast(msg, 'success');
      setTimeout(() => setSuccessMsg(null), 3500);
      onRefresh();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setUsagePkgId(null);
    }
  };

  const m = metrics || {};

  return (
    <div className="space-y-6 text-xs">
      <FormBannerError message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* KPI Grid covering operational & consent metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Intake Requests Received', value: String(m.intake_requests_received ?? 0), sub: `${m.completed_intakes ?? 0} completed · ${m.pending_intakes ?? 0} pending` },
          { label: 'Pending Adult Verifications', value: String(m.pending_adult_verifications ?? 0), sub: `${m.pending_guardian_consents ?? 0} pending guardian consents` },
          { label: 'Consent Completion Rate', value: `${m.consent_completion_rate_percent ?? 0}%`, sub: `Avg turnaround: ${m.avg_intake_to_session_turnaround_hours ?? 0} hrs` },
          m.clinical_escalation_count !== null && m.clinical_escalation_count !== undefined
            ? { label: 'Clinical Safety Escalations', value: String(m.clinical_escalation_count), sub: 'Restricted to Clinical Leadership' }
            : { label: 'Corporate EAP Utilization', value: `${m.corporate_eap_utilization?.sessions_used ?? 0} / ${m.corporate_eap_utilization?.total_sessions_purchased ?? 0}`, sub: `${m.corporate_eap_utilization?.sessions_remaining ?? 0} sessions remaining` },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kpi.label}</p>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{kpi.value}</p>
            <p className="text-[11px] text-slate-500 mt-1">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Revenue Breakdown (Only shown when caller has financial visibility) */}
      {m.client_type_revenue_breakdown && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            <span>Revenue by Service &amp; Client Segment (Individual vs Corporate)</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] uppercase font-semibold text-slate-500">Individual Counselling Revenue</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                KES {Number(m.client_type_revenue_breakdown.individual_revenue_kes || 0).toLocaleString()}
              </div>
              <div className="text-slate-500 mt-0.5">{m.client_type_revenue_breakdown.individual_bookings} bookings</div>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] uppercase font-semibold text-slate-500">Corporate &amp; EAP Revenue</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                KES {Number(m.client_type_revenue_breakdown.corporate_revenue_kes || 0).toLocaleString()}
              </div>
              <div className="text-slate-500 mt-0.5">{m.client_type_revenue_breakdown.corporate_bookings} bookings</div>
            </div>
          </div>
        </div>
      )}

      {/* Service Demand & Counsellor Utilization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
            Most Booked Counselling Services
          </div>
          {(m.most_booked_service_categories || []).length === 0 ? (
            <div className="p-6 text-center text-slate-500">No counselling bookings recorded yet.</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <th className="py-2.5 px-4">Service</th>
                  <th className="py-2.5 px-4 text-right">Bookings</th>
                  {m.revenue_per_service && <th className="py-2.5 px-4 text-right">Revenue (KES)</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(m.most_booked_service_categories || []).map((row: any) => (
                  <tr key={row.service_name}>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{row.service_name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.count}</td>
                    {m.revenue_per_service && (
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                        KES {Number(row.revenue_kes || 0).toLocaleString()}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
            Counsellor Utilization
          </div>
          {(m.counsellor_utilization || []).length === 0 ? (
            <div className="p-6 text-center text-slate-500">No counsellor assignments recorded yet.</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                  <th className="py-2.5 px-4">Counsellor</th>
                  <th className="py-2.5 px-4 text-right">Assigned</th>
                  <th className="py-2.5 px-4 text-right">Confirmed / Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(m.counsellor_utilization || []).map((row: any) => (
                  <tr key={row.counsellor_name}>
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{row.counsellor_name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.assigned_cases}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                      {row.confirmed_or_completed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Corporate EAP Session Block Packages (Privacy-Safe Aggregate Utilization) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <span>Corporate EAP Session Block Packages ({eapPackages.length})</span>
            </div>
            <span className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Aggregate Utilization Only</span>
            </span>
          </div>
          {eapPackages.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No Corporate EAP session blocks configured yet.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {eapPackages.map((pkg) => (
                <div key={pkg.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">
                      {pkg.package_name} · {pkg.corporate_client_name}
                    </div>
                    <div className="text-slate-600 font-mono tabular-nums">
                      Used: {pkg.sessions_used} / {pkg.total_sessions_purchased} sessions · Remaining: {pkg.sessions_remaining} · Value: KES{' '}
                      {pkg.total_value_kes.toLocaleString()}
                    </div>
                  </div>
                  {canManageEap && pkg.sessions_remaining > 0 && (
                    <button
                      type="button"
                      disabled={usagePkgId === pkg.id}
                      onClick={() => handleRecordUsage(pkg.id)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {usagePkgId === pkg.id ? 'Recording...' : '+ Log Session Usage'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {canManageEap && (
          <form
            ref={pkgFormHook.formRef}
            noValidate
            onSubmit={handleCreatePackage}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-emerald-600" />
              <span>Create Corporate EAP Block</span>
            </h4>
            <FormBannerError
              message={pkgFormHook.fieldErrors.form}
              onDismiss={() => pkgFormHook.clearFieldError('form')}
            />
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Corporate Client</label>
              <select
                name="corporate_client_id"
                value={pkgForm.corporate_client_id}
                onChange={(e) => {
                  setPkgForm((p) => ({ ...p, corporate_client_id: e.target.value }));
                  pkgFormHook.clearFieldError('corporate_client_id');
                }}
                className={getInputErrorClass(
                  Boolean(pkgFormHook.fieldErrors.corporate_client_id),
                  'w-full px-3 py-2 border rounded-lg bg-white'
                )}
              >
                <option value="">Select corporate client...</option>
                {corporateClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.organization_name}
                  </option>
                ))}
              </select>
              <FormFieldError message={pkgFormHook.fieldErrors.corporate_client_id} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Package Title</label>
              <input
                type="text"
                name="package_name"
                value={pkgForm.package_name}
                onChange={(e) => {
                  setPkgForm((p) => ({ ...p, package_name: e.target.value }));
                  pkgFormHook.clearFieldError('package_name');
                }}
                placeholder="e.g. Q4 Employee Wellness 50-Session Block"
                className={getInputErrorClass(
                  Boolean(pkgFormHook.fieldErrors.package_name),
                  'w-full px-3 py-2 border rounded-lg'
                )}
              />
              <FormFieldError message={pkgFormHook.fieldErrors.package_name} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Total Sessions</label>
                <input
                  type="number"
                  name="total_sessions_purchased"
                  min={1}
                  value={pkgForm.total_sessions_purchased}
                  onChange={(e) => {
                    setPkgForm((p) => ({ ...p, total_sessions_purchased: e.target.value }));
                    pkgFormHook.clearFieldError('total_sessions_purchased');
                  }}
                  className={getInputErrorClass(
                    Boolean(pkgFormHook.fieldErrors.total_sessions_purchased),
                    'w-full px-3 py-2 border rounded-lg font-mono'
                  )}
                />
                <FormFieldError message={pkgFormHook.fieldErrors.total_sessions_purchased} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rate / Session (KES)</label>
                <input
                  type="number"
                  name="unit_price_kes"
                  min={0}
                  value={pkgForm.unit_price_kes}
                  onChange={(e) => {
                    setPkgForm((p) => ({ ...p, unit_price_kes: e.target.value }));
                    pkgFormHook.clearFieldError('unit_price_kes');
                  }}
                  className={getInputErrorClass(
                    Boolean(pkgFormHook.fieldErrors.unit_price_kes),
                    'w-full px-3 py-2 border rounded-lg font-mono'
                  )}
                />
                <FormFieldError message={pkgFormHook.fieldErrors.unit_price_kes} />
              </div>
            </div>
            <div className="w-full [&>div]:items-stretch">
              <FormSubmitButton
                isSubmitting={pkgFormHook.isSubmitting}
                isSlow={pkgFormHook.isSlow}
                label="Create EAP Block Package"
                loadingLabel="Creating..."
                className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60"
              />
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
