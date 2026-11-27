import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, CheckCircle2, Building2 } from 'lucide-react';
import { api } from '../../services/api';

export const StockIntelligenceGovernanceView: React.FC = () => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<string>('');
  const [summary, setSummary] = useState<any>(null);
  const [facilities, setFacilities] = useState<
    Array<{
      pharmacy_id: string;
      pharmacy_name: string;
      county: string;
      subscription_tier: string;
      feature_enabled: boolean;
      adoption_active: boolean;
      stocktakes_used: boolean;
      purchasing_workflow_used: boolean;
    }>
  >([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadGovernance = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSuperAdminStockIntelligenceGovernance();
      setPrivacyNotice(res.privacy_notice);
      setSummary(res.summary);
      setFacilities(res.facilities || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load Stock Intelligence governance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGovernance();
  }, []);

  const handleToggle = async (pharmacyId: string, nextVal: boolean) => {
    setBusyId(pharmacyId);
    try {
      await api.toggleSuperAdminStockIntelligenceFacility(pharmacyId, nextVal);
      setFacilities((prev) =>
        prev.map((f) => (f.pharmacy_id === pharmacyId ? { ...f, feature_enabled: nextVal } : f))
      );
      await loadGovernance();
    } catch (err: any) {
      setError(err.message || 'Failed to update availability toggle.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
            Platform Module Governance
          </div>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Stock Intelligence Availability &amp; Anonymised Adoption
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {privacyNotice ||
              'Control module availability across partner pharmacies. Individual pharmacy valuations, batches, supplier costs, and commercial sales remain strictly private.'}
          </p>
        </div>

        <button
          type="button"
          onClick={loadGovernance}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Anonymised Platform Adoption KPIs */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Pharmacy Tenants', val: summary.total_pharmacy_tenants },
            { label: 'Module Enabled', val: summary.feature_enabled_count },
            { label: 'Active Adoption', val: summary.anonymized_active_adoption_count },
            { label: 'Stocktakes Initiated', val: summary.total_stocktakes_initiated_platform },
            { label: 'Approved Stocktakes', val: summary.total_approved_stocktakes_platform },
            { label: 'Health Snapshots', val: summary.total_health_snapshots_generated },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">{k.label}</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">{k.val ?? 0}</div>
            </div>
          ))}
        </div>
      )}

      {/* Tenant Toggle Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2 text-xs font-semibold text-slate-700">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>Tenant Availability Controls (Standard Core Feature · Zero Financial Exposure)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">Pharmacy Tenant</th>
                <th className="px-4 py-3">County</th>
                <th className="px-4 py-3">Package</th>
                <th className="px-4 py-3">Adoption Signals (Anonymised)</th>
                <th className="px-4 py-3 text-right">Module Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {facilities.map((fac) => (
                <tr key={fac.pharmacy_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{fac.pharmacy_name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{fac.county}</td>
                  <td className="px-4 py-3 uppercase font-mono text-[11px] text-slate-700">
                    {fac.subscription_tier}
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-600">
                    {fac.adoption_active ? (
                      <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          Active
                          {fac.stocktakes_used ? ' · Stocktakes' : ''}
                          {fac.purchasing_workflow_used ? ' · Purchasing' : ''}
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-400">Enabled · Awaiting first count or report</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busyId === fac.pharmacy_id}
                      onClick={() => handleToggle(fac.pharmacy_id, !fac.feature_enabled)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                        fac.feature_enabled
                          ? 'bg-emerald-800 text-white hover:bg-emerald-900'
                          : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                      }`}
                    >
                      {fac.feature_enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
