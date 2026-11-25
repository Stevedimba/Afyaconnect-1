import React, { useEffect, useState } from 'react';
import { Building2, Download, Printer, RefreshCw, Users } from 'lucide-react';
import { api } from '../../services/api';
import { CorporateClient, CorporateInvoice, CorporateMember, CorporatePayment, CorporateTransaction } from '../../types';

interface CorporateClientPortalViewProps {
  initialClientId?: string;
}

const fmtKes = (val: number | undefined | null) =>
  `KES ${Number(val || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const CorporateClientPortalView: React.FC<CorporateClientPortalViewProps> = ({ initialClientId }) => {
  const [selectedClientId, setSelectedClientId] = useState<string>(initialClientId || '');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'overview' | 'members' | 'transactions' | 'invoices'>('overview');

  const [data, setData] = useState<{
    clients: CorporateClient[];
    selected_client: CorporateClient | null;
    members: CorporateMember[];
    transactions: CorporateTransaction[];
    invoices: CorporateInvoice[];
    payments: CorporatePayment[];
    services_used_breakdown: Array<{ category: string; count: number; gross_kes: number; covered_kes: number }>;
    summary: {
      credit_limit_kes: number;
      outstanding_amount_kes: number;
      total_billed_kes: number;
      total_collected_kes: number;
      active_members_count: number;
      services_used_count: number;
    };
  } | null>(null);

  const [eapSummary, setEapSummary] = useState<{
    total_sessions_purchased: number;
    sessions_used: number;
    sessions_remaining: number;
    total_booked_counselling_sessions: number;
    privacy_guarantee: string;
    packages: Array<{
      id: string;
      package_name: string;
      total_sessions_purchased: number;
      sessions_used: number;
      sessions_remaining: number;
      total_value_kes: number;
      billing_arrangement: string;
      status: string;
    }>;
  } | null>(null);

  const loadData = async (clientId?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.getCorporatePortalFinanceOverview(clientId || selectedClientId || undefined);
      setData(res);
      if (res.selected_client && !selectedClientId) {
        setSelectedClientId(res.selected_client.id);
      }
      if (res.selected_client?.id) {
        api
          .getCorporateCounsellingEapUtilization(res.selected_client.id)
          .then((u) => setEapSummary(u))
          .catch(() => setEapSummary(null));
      } else {
        setEapSummary(null);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load corporate client financial portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(initialClientId || selectedClientId);
  }, [initialClientId, selectedClientId]);

  const handleDownloadStatement = () => {
    if (!data || !data.selected_client) return;
    const header = 'Date,TxID,Member,ServiceCategory,Description,GrossKES,CorporateCoveredKES,CopayKES,Status';
    const rows = data.transactions.map((t) =>
      [
        t.created_at,
        t.id,
        `"${t.member_name.replace(/"/g, '""')}"`,
        t.service_category,
        `"${t.description.replace(/"/g, '""')}"`,
        t.gross_amount_kes.toFixed(2),
        t.corporate_covered_kes.toFixed(2),
        t.customer_copay_kes.toFixed(2),
        t.status,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `corporate-statement-${data.selected_client.organization_name.replace(/\s+/g, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Loading Corporate Client Account Portal...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Corporate Client Account Portal · Employer Healthcare Receivables &amp; Beneficiary Utilization
          </p>
          <h1 className="text-lg font-bold text-slate-900 mt-0.5">
            {data?.selected_client ? data.selected_client.organization_name : 'Corporate Healthcare Portal'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {data?.selected_client
              ? `Facility Partner: ${data.selected_client.facility_name} · Terms: ${data.selected_client.payment_terms} · Status: ${data.selected_client.status.toUpperCase()}`
              : 'View corporate employees covered, healthcare services utilized, invoices, payments, and account statements.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data && data.clients.length > 1 && (
            <select
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.organization_name} ({c.facility_name})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => loadData()}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadStatement}
            disabled={!data?.selected_client}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Statement (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Statement</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">{errorMsg}</div>
      )}

      {!data?.selected_client ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 text-xs text-slate-500">
          <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="font-semibold text-slate-900">No Corporate Account Linked Yet</p>
          <p>
            Corporate organizations onboarded by an accredited AfyaConnect facility appear here with full employee utilization, invoices, and statements.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Approved Credit Limit</span>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {fmtKes(data.summary.credit_limit_kes)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Outstanding Amount</span>
              <p className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">
                {fmtKes(data.summary.outstanding_amount_kes)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Total Billed</span>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {fmtKes(data.summary.total_billed_kes)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Total Collected</span>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {fmtKes(data.summary.total_collected_kes)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Covered Employees</span>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {data.summary.active_members_count} / {data.members.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {[
              { id: 'overview', label: 'Healthcare Services Used' },
              { id: 'members', label: `Employees & Beneficiaries (${data.members.length})` },
              { id: 'transactions', label: `Service Transactions (${data.transactions.length})` },
              { id: 'invoices', label: `Corporate Invoices & Payments (${data.invoices.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as any)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  subTab === t.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {subTab === 'overview' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Healthcare Services Utilization Breakdown</h3>
                </div>
                {data.services_used_breakdown.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No corporate healthcare services utilized under this account yet.
                  </div>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Service Category</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Encounters / Orders</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Gross Service Value</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Corporate Covered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.services_used_breakdown.map((row) => (
                        <tr key={row.category}>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {row.category.replace(/_/g, ' ').toUpperCase()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{row.count}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{fmtKes(row.gross_kes)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                            {fmtKes(row.covered_kes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {eapSummary && eapSummary.packages.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Counselling EAP Session Block Utilization (Aggregate Only)
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">{eapSummary.privacy_guarantee}</p>
                    </div>
                    <div className="flex items-center gap-4 font-mono tabular-nums">
                      <span>Purchased: <strong>{eapSummary.total_sessions_purchased}</strong></span>
                      <span>Used: <strong>{eapSummary.sessions_used}</strong></span>
                      <span className="text-emerald-700">Remaining: <strong>{eapSummary.sessions_remaining}</strong></span>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {eapSummary.packages.map((pkg) => (
                      <div key={pkg.id} className="border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-slate-900">{pkg.package_name}</div>
                          <div className="text-[11px] text-slate-500">{pkg.billing_arrangement}</div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="font-bold text-slate-900">{pkg.sessions_used} / {pkg.total_sessions_purchased}</div>
                          <div className="text-[11px] text-slate-500">{pkg.sessions_remaining} remaining</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {subTab === 'members' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-500" />
                  <span>Whitelisted Employees &amp; Benefit Utilization</span>
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Employee / Member</th>
                      <th className="py-2.5 px-4 font-semibold">Member #</th>
                      <th className="py-2.5 px-4 font-semibold">Department</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Benefit Cap</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Used Benefit</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {m.full_name}
                          <span className="block text-[11px] font-normal text-slate-500 font-mono">
                            {m.phone} {m.email ? `· ${m.email}` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{m.employee_member_number}</td>
                        <td className="py-3 px-4 text-slate-600">{m.department || 'General'}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {m.benefit_limit_kes ? fmtKes(m.benefit_limit_kes) : 'Plan Limit'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {fmtKes(m.used_benefit_kes)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-bold uppercase ${
                              m.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'transactions' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">Corporate Service Transactions</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Date</th>
                      <th className="py-2.5 px-4 font-semibold">Beneficiary</th>
                      <th className="py-2.5 px-4 font-semibold">Service Description</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Gross</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Corporate Share</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Employee Co-Pay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {new Date(t.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{t.member_name}</td>
                        <td className="py-2.5 px-4 text-slate-700">{t.description}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{fmtKes(t.gross_amount_kes)}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {fmtKes(t.corporate_covered_kes)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          {fmtKes(t.customer_copay_kes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'invoices' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Corporate Monthly Invoices</h3>
                </div>
                {data.invoices.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">No invoices generated yet.</div>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {data.invoices.map((inv) => (
                      <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-slate-900">{inv.invoice_number}</p>
                          <p className="text-[11px] text-slate-500">
                            Period {inv.billing_period_start} to {inv.billing_period_end} · Due {inv.due_date}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-bold text-slate-900">{fmtKes(inv.balance_due_kes)} due</p>
                          <span className="text-[11px] uppercase text-slate-500">{inv.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">Payments Recorded</h3>
                </div>
                {data.payments.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">No corporate invoice settlements recorded yet.</div>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {data.payments.map((p) => (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-slate-900">{p.payment_reference}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.payment_method.replace(/_/g, ' ')} · {new Date(p.paid_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-emerald-700">{fmtKes(p.amount_kes)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
