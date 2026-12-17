import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { PharmacyTenant } from '../../types';
import { ThreeLayerDocumentViewerModal } from './ThreeLayerDocumentViewerModal';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface SuperAdminMarketplaceFinanceSuiteProps {
  initialSection?: 'split_ledger' | 'etims' | 'tax_approvals' | 'refunds_cn' | 'gl_accounts';
  pharmacies?: PharmacyTenant[];
}

const fmtKes = (val: number | undefined | null) =>
  `KES ${Number(val || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const SuperAdminMarketplaceFinanceSuite: React.FC<SuperAdminMarketplaceFinanceSuiteProps> = ({
  initialSection = 'split_ledger',
  pharmacies = [],
}) => {
  const [section, setSection] = useState(initialSection);
  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const [filters, setFilters] = useState({
    search: '',
    provider_id: 'all',
    facility_type: 'all',
    etims_status: 'all',
    vat_category: 'all',
    reconciliation_status: 'all',
    date_from: '',
    date_to: '',
  });

  const [viewerBookingId, setViewerBookingId] = useState<string | null>(null);

  // Klinik Tax Config Draft
  const [klinikDraft, setKlinikDraft] = useState<any>({});
  const [klinikCredDraft, setKlinikCredDraft] = useState({ client_id: '', client_secret: '', api_key: '' });

  // Provider eTIMS / Tax Edit Draft
  const [selectedProvFacilityId, setSelectedProvFacilityId] = useState('');
  const [provRejectReasons, setProvRejectReasons] = useState<Record<string, string>>({});

  // Split Refund Draft
  const [refundDraft, setRefundDraft] = useState({
    booking_id: '',
    refund_type: 'partial_provider_refund',
    provider_refund_kes: '',
    platform_refund_kes: '',
    refund_reason: '',
    refund_transaction_reference: '',
  });

  // Expense Journal Draft
  const [expenseDraft, setExpenseDraft] = useState({
    expense_account_code: '5010',
    clearing_account_code: '1020',
    amount_kes: '',
    description: '',
    reference: '',
  });

  const expenseFormHook = useCreateForm<'amount_kes' | 'description'>();
  const klinikFormHook = useCreateForm<'kra_pin' | 'etims_api_base_url'>();
  const refundFormHook = useCreateForm<
    'booking_id' | 'provider_refund_kes' | 'platform_refund_kes' | 'refund_reason'
  >();

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadOverview = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const cleanFilters: Record<string, string> = {};
      Object.entries(filters).forEach(([k, v]) => {
        if (v && v !== 'all') cleanFilters[k] = v;
      });
      const res = await api.getSuperAdminMarketplaceOverview(cleanFilters);
      setData(res);
      if (res.klinik_tax_config) {
        setKlinikDraft({ ...res.klinik_tax_config });
      }
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [filters.provider_id, filters.etims_status, filters.vat_category, filters.reconciliation_status]);

  const handleSaveKlinikConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    await klinikFormHook.runSubmit(async () => {
      const credentials_payload: Record<string, string> = {};
      if (klinikCredDraft.client_id.trim()) credentials_payload.client_id = klinikCredDraft.client_id.trim();
      if (klinikCredDraft.client_secret.trim()) credentials_payload.client_secret = klinikCredDraft.client_secret.trim();
      if (klinikCredDraft.api_key.trim()) credentials_payload.api_key = klinikCredDraft.api_key.trim();

      await api.updateKlinikTaxConfig({
        ...klinikDraft,
        ...(Object.keys(credentials_payload).length > 0 ? { credentials_payload } : {}),
      });
      setKlinikCredDraft({ client_id: '', client_secret: '', api_key: '' });
      notify('Klinik Telehealth Ltd tax & eTIMS configuration saved.');
      await loadOverview();
    });
  };

  const handleReviewTaxProfile = async (
    facilityId: string,
    decision: 'approve' | 'reject' | 'suspend'
  ) => {
    setErrorMsg(null);
    try {
      await api.reviewProviderTaxProfile(facilityId, {
        decision,
        rejection_reason:
          decision === 'approve'
            ? undefined
            : provRejectReasons[facilityId] || 'Incomplete or mismatched tax registration documents',
      });
      notify(`Provider tax profile ${decision}d successfully.`);
      await loadOverview();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleExecuteRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    const needsProviderAmt =
      refundDraft.refund_type === 'partial_provider_refund' || refundDraft.refund_type === 'combined_refund';
    const needsPlatformAmt =
      refundDraft.refund_type === 'platform_fee_refund' || refundDraft.refund_type === 'combined_refund';

    if (
      !refundFormHook.validateFields([
        { field: 'booking_id', value: refundDraft.booking_id, required: true },
        ...(needsProviderAmt
          ? [
              {
                field: 'provider_refund_kes' as const,
                value: refundDraft.provider_refund_kes,
                required: true,
                custom: (v: any) => (!(Number(v) > 0) ? 'Enter a valid provider refund amount greater than 0.' : null),
              },
            ]
          : []),
        ...(needsPlatformAmt
          ? [
              {
                field: 'platform_refund_kes' as const,
                value: refundDraft.platform_refund_kes,
                required: true,
                custom: (v: any) => (!(Number(v) > 0) ? 'Enter a valid platform fee refund amount greater than 0.' : null),
              },
            ]
          : []),
        { field: 'refund_reason', value: refundDraft.refund_reason, required: true },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await refundFormHook.runSubmit(async () => {
      const res = await api.executeMarketplaceSplitRefund({
        booking_id: refundDraft.booking_id,
        refund_type: refundDraft.refund_type,
        provider_refund_kes: refundDraft.provider_refund_kes ? Number(refundDraft.provider_refund_kes) : undefined,
        platform_refund_kes: refundDraft.platform_refund_kes ? Number(refundDraft.platform_refund_kes) : undefined,
        refund_reason: refundDraft.refund_reason.trim(),
        refund_transaction_reference: refundDraft.refund_transaction_reference.trim() || undefined,
      });
      setRefundDraft({
        booking_id: '',
        refund_type: 'partial_provider_refund',
        provider_refund_kes: '',
        platform_refund_kes: '',
        refund_reason: '',
        refund_transaction_reference: '',
      });
      refundFormHook.resetFormState();
      notify(`Split refund ${res.refund?.refund_reference} executed and credit notes generated.`);
      await loadOverview();
    });
  };

  const handlePostExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !expenseFormHook.validateFields([
        {
          field: 'amount_kes',
          value: expenseDraft.amount_kes,
          required: true,
          custom: (v) => (!(Number(v) > 0) ? 'Enter a valid amount greater than 0.' : null),
        },
        { field: 'description', value: expenseDraft.description, required: true },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await expenseFormHook.runSubmit(async () => {
      await api.postMarketplaceExpenseJournal({
        expense_account_code: expenseDraft.expense_account_code,
        clearing_account_code: expenseDraft.clearing_account_code,
        amount_kes: Number(expenseDraft.amount_kes),
        description: expenseDraft.description.trim(),
        reference: expenseDraft.reference.trim() || undefined,
      });
      setExpenseDraft({
        expense_account_code: '5010',
        clearing_account_code: '1020',
        amount_kes: '',
        description: '',
        reference: '',
      });
      expenseFormHook.resetFormState();
      notify('Balanced expense journal entry posted to General Ledger.');
      await loadOverview();
    });
  };

  const exportReport = (
    reportType: 'transaction_split' | 'klinik_revenue_vat' | 'provider_payables' | 'provider_etims_status' | 'refund_credit_notes',
    format: 'csv' | 'excel' | 'pdf'
  ) => {
    const qs = new URLSearchParams({ report_type: reportType, format });
    Object.entries(filters).forEach(([k, v]) => {
      if (v && v !== 'all') qs.set(k, v);
    });
    const ext = format === 'excel' ? 'xls' : format;
    api.downloadMarketplaceBinary(
      `/api/marketplace/superadmin/reports/export?${qs.toString()}`,
      `afyaconnect-${reportType}.${ext}`
    );
  };

  const kpis = data?.kpis || {};
  const trace = data?.trace || [];
  const providerProfiles = data?.provider_tax_profiles || [];
  const taxInvoices = data?.tax_invoices || [];
  const glTrial = data?.gl_trial_balances || [];
  const glJournals = data?.gl_journal_entries || [];
  const splitRefunds = data?.split_refunds || [];
  const creditNotes = data?.tax_credit_notes || [];
  const reconExceptions = data?.reconciliation_exceptions || [];

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'split_ledger', label: 'Split Transactions & 8-Point Trace' },
            { id: 'gl_accounts', label: 'Double-Entry GL & Trial Balance' },
            { id: 'etims', label: 'eTIMS Integrations (Klinik & Providers)' },
            { id: 'tax_approvals', label: 'Provider Tax Approvals' },
            { id: 'refunds_cn', label: 'Split Refunds & Tax Credit Notes' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition whitespace-nowrap shrink-0 ${
                section === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: 'Total Collected (Gross)', value: fmtKes(kpis.total_collections_kes), sub: `${kpis.total_transactions_count || 0} split txns` },
          { label: 'Provider Collections (Payable)', value: fmtKes(kpis.total_provider_collections_kes), sub: 'Liability — NOT Klinik revenue' },
          { label: 'Klinik Platform Rev (Ex-VAT)', value: fmtKes(kpis.klinik_platform_revenue_ex_vat_kes), sub: `Gross Fee: ${fmtKes(kpis.klinik_gross_platform_fees_kes)}` },
          { label: 'Klinik Output VAT Payable', value: fmtKes(kpis.klinik_output_vat_payable_kes), sub: 'Payable to KRA' },
          { label: 'Pending eTIMS / Recon Exceptions', value: `${kpis.pending_etims_invoices_count || 0} / ${kpis.reconciliation_exceptions_count || 0}`, sub: `Shortfalls: ${fmtKes(kpis.total_shortfall_kes)} · Refunds: ${fmtKes(kpis.refunds_and_credit_notes_kes)}` },
        ].map((k, idx) => (
          <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{k.label}</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">{k.value}</p>
            <p className="text-[11px] text-slate-500 mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* SECTION 1: SPLIT TRANSACTIONS, RECONCILIATION & REPORTS */}
      {section === 'split_ledger' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-6 gap-2.5">
            <div className="md:col-span-2 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search booking, receipt, invoice, M-Pesa ref..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && loadOverview()}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <select
              value={filters.provider_id}
              onChange={(e) => setFilters({ ...filters, provider_id: e.target.value })}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All Providers</option>
              {pharmacies.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={filters.etims_status}
              onChange={(e) => setFilters({ ...filters, etims_status: e.target.value })}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All eTIMS Statuses</option>
              <option value="ISSUED">Issued</option>
              <option value="PENDING_ETIMS_ISSUANCE">Pending eTIMS Issuance</option>
              <option value="PENDING_MANUAL_UPLOAD">Pending Manual Upload</option>
              <option value="MANUAL_UPLOADED_PENDING_VERIFICATION">Manual Pending Verification</option>
              <option value="FAILED">Failed</option>
            </select>
            <select
              value={filters.reconciliation_status}
              onChange={(e) => setFilters({ ...filters, reconciliation_status: e.target.value })}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">All Recon Statuses</option>
              <option value="Matched">Matched</option>
              <option value="Needs Review">Needs Review</option>
              <option value="Unreconciled">Unreconciled</option>
            </select>
            <button
              type="button"
              onClick={loadOverview}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Apply Filters
            </button>
          </div>

          {/* 5 Downloadable Reports Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-800 mr-1">Reports:</span>
              {[
                { id: 'transaction_split', label: 'A. Transaction Split' },
                { id: 'klinik_revenue_vat', label: 'B. Klinik Revenue & VAT' },
                { id: 'provider_payables', label: 'C. Provider Payables' },
                { id: 'provider_etims_status', label: 'D. Provider eTIMS Status' },
                { id: 'refund_credit_notes', label: 'E. Refunds & Credit Notes' },
              ].map((rep) => (
                <div key={rep.id} className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                  <span className="px-2.5 py-1 text-[11px] font-semibold text-slate-700">{rep.label}</span>
                  <button
                    type="button"
                    onClick={() => exportReport(rep.id as any, 'csv')}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 border-l border-slate-200"
                    title="Export CSV"
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportReport(rep.id as any, 'excel')}
                    className="px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 border-l border-slate-200"
                    title="Export Excel"
                  >
                    XLS
                  </button>
                  <button
                    type="button"
                    onClick={() => exportReport(rep.id as any, 'pdf')}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-900 hover:bg-slate-200 border-l border-slate-200"
                    title="Export PDF"
                  >
                    PDF
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.runMarketplaceHistoricalMigration();
                  notify(`Historical backfill complete: ${res.migrated_count} legacy verified bookings indexed without mutating historical balances.`);
                  loadOverview();
                } catch (err: any) {
                  const friendly = sanitizeFriendlyErrorMessage(err?.message);
                  setErrorMsg(friendly);
                  emitAppToast(friendly, 'error');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Run Historical Backfill
            </button>
          </div>

          {/* Payment Shortfall & Reconciliation Exceptions Panel */}
          {reconExceptions.length > 0 && (
            <div className="bg-white border border-rose-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    Payment Shortfall &amp; Reconciliation Exceptions ({reconExceptions.filter((e: any) => e.status === 'OPEN').length} open)
                  </span>
                </div>
                <span className="text-[11px] font-mono font-semibold text-rose-800">
                  Open Shortfall: {fmtKes(kpis.total_shortfall_kes)}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <tr>
                      <th className="text-left px-4 py-2 font-semibold">Booking / Ref</th>
                      <th className="text-left px-4 py-2 font-semibold">M-Pesa / SasaPay Ref</th>
                      <th className="text-right px-4 py-2 font-semibold">Requested</th>
                      <th className="text-right px-4 py-2 font-semibold">Paid</th>
                      <th className="text-right px-4 py-2 font-semibold">Shortfall</th>
                      <th className="text-left px-4 py-2 font-semibold">Exception Detail</th>
                      <th className="text-left px-4 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {reconExceptions.map((exc: any) => {
                      const reqAmt = exc.amount_requested ?? exc.amount_expected ?? 0;
                      const paidAmt = exc.amount_paid ?? exc.amount_received ?? 0;
                      const sfAmt = exc.shortfall ?? Math.max(0, Math.round((reqAmt - paidAmt) * 100) / 100);
                      return (
                        <tr key={exc.id} className={exc.status === 'OPEN' ? 'bg-rose-50/40' : ''}>
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {exc.merchant_reference || exc.transaction_id || exc.id}
                          </td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {exc.sasapay_transaction_code || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">{fmtKes(reqAmt)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">{fmtKes(paidAmt)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-rose-700 whitespace-nowrap">{fmtKes(sfAmt)}</td>
                          <td className="px-4 py-2.5 text-slate-700 min-w-[200px]">{exc.details}</td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${exc.status === 'OPEN' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              {exc.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 8-Point Trace Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Booking / Receipt</th>
                  <th className="text-left px-4 py-3 font-semibold">Patient & Provider</th>
                  <th className="text-right px-4 py-3 font-semibold">Collected</th>
                  <th className="text-right px-4 py-3 font-semibold">Provider Payable</th>
                  <th className="text-right px-4 py-3 font-semibold">Klinik Fee + VAT</th>
                  <th className="text-left px-4 py-3 font-semibold">Provider eTIMS</th>
                  <th className="text-left px-4 py-3 font-semibold">Klinik eTIMS</th>
                  <th className="text-left px-4 py-3 font-semibold">8-Point Recon</th>
                  <th className="text-right px-4 py-3 font-semibold">Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {trace.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                      No split billing transactions match the current filter.
                    </td>
                  </tr>
                ) : (
                  trace.map((r: any) => (
                    <tr key={r.booking_id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-mono font-semibold text-slate-900">{r.booking_reference}</p>
                        <p className="font-mono text-[11px] text-slate-500">{r.receipt_number || 'No Receipt'}</p>
                        <p className="font-mono text-[11px] text-slate-400">{r.mpesa_reference}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{r.patient_name}</p>
                        <p className="text-slate-600">{r.facility_name}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        <p>{fmtKes(r.amount_paid_kes ?? r.total_collected_kes)}</p>
                        {(r.shortfall_kes > 0.01 || r.payment_status === 'underpaid') && (
                          <p className="text-[10px] text-rose-700 font-bold">
                            Req {fmtKes(r.amount_requested_kes)} · Shortfall {fmtKes(r.shortfall_kes)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-800 tabular-nums">
                        {fmtKes(r.provider_payable_kes)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-emerald-800 tabular-nums">
                        <p>{fmtKes(r.platform_fee_ex_vat_kes)}</p>
                        <p className="text-[11px] text-slate-500">VAT: {fmtKes(r.platform_output_vat_kes)}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        <p className="font-semibold text-slate-800">
                          {r.provider_invoice_number || 'Pending Issuance'}
                        </p>
                        <p className="text-slate-500">{r.provider_invoice_status}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        <p className="font-semibold text-slate-800">
                          {r.klinik_invoice_number || 'Pending Issuance'}
                        </p>
                        <p className="text-slate-500">{r.klinik_invoice_status}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            r.reconciliation_status === 'Matched'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : r.reconciliation_status === 'Needs Review'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-red-50 text-red-800 border-red-200'
                          }`}
                        >
                          {r.payment_status === 'underpaid' ? 'UNDERPAID' : r.reconciliation_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setViewerBookingId(r.booking_id)}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold whitespace-nowrap shrink-0"
                        >
                          3-Layer Docs
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: DOUBLE-ENTRY GL & TRIAL BALANCE */}
      {section === 'gl_accounts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Chart of Accounts Trial Balance</h3>
              <span className="text-xs font-mono text-slate-500">16 Ledger Accounts</span>
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="text-left px-4 py-2.5 font-semibold">Code & Account</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Class</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Total Debit</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Total Credit</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {glTrial.map((acc: any) => (
                  <tr key={acc.code}>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-semibold text-slate-900 mr-2">{acc.code}</span>
                      <span className="text-slate-800">{acc.name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] font-semibold text-slate-600">{acc.account_type}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtKes(acc.total_debit_kes)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{fmtKes(acc.total_credit_kes)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{fmtKes(acc.net_balance_kes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <form ref={expenseFormHook.formRef} noValidate onSubmit={handlePostExpense} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Record Gateway / SMS Expense</h3>
              <FormBannerError message={expenseFormHook.fieldErrors.form} />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expense Account</label>
                <select
                  value={expenseDraft.expense_account_code}
                  onChange={(e) => setExpenseDraft({ ...expenseDraft, expense_account_code: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="5010">5010 – Payment Gateway Charges</option>
                  <option value="5020">5020 – SMS & Notification Charges</option>
                  <option value="5030">5030 – Refund Processing Costs</option>
                  <option value="5040">5040 – Operational Expenses</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amount (KES)</label>
                <input
                  name="amount_kes"
                  type="number"
                  step="0.01"
                  value={expenseDraft.amount_kes}
                  onChange={(e) => {
                    setExpenseDraft({ ...expenseDraft, amount_kes: e.target.value });
                    expenseFormHook.clearFieldError('amount_kes');
                  }}
                  className={getInputErrorClass(
                    expenseFormHook.fieldErrors.amount_kes,
                    'w-full px-3 py-2 text-xs border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={expenseFormHook.fieldErrors.amount_kes} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <input
                  name="description"
                  type="text"
                  value={expenseDraft.description}
                  onChange={(e) => {
                    setExpenseDraft({ ...expenseDraft, description: e.target.value });
                    expenseFormHook.clearFieldError('description');
                  }}
                  className={getInputErrorClass(expenseFormHook.fieldErrors.description)}
                />
                <FormFieldError message={expenseFormHook.fieldErrors.description} />
              </div>
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={expenseFormHook.isSubmitting}
                  isSlow={expenseFormHook.isSlow}
                  label="Post Balanced GL Entry"
                  loadingLabel="Posting..."
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800"
                />
              </div>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5 max-h-96 overflow-y-auto">
              <h3 className="text-sm font-bold text-slate-900">Recent Balanced Journal Entries</h3>
              {glJournals.slice(0, 12).map((j: any) => (
                <div key={j.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <div className="flex justify-between font-mono font-semibold text-slate-900">
                    <span>{j.journal_number}</span>
                    <span>{fmtKes(j.total_debit_kes)}</span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{j.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: TWO INDEPENDENT eTIMS INTEGRATIONS */}
      {section === 'etims' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* A. Klinik Telehealth Ltd eTIMS */}
          <form ref={klinikFormHook.formRef} noValidate onSubmit={handleSaveKlinikConfig} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <FormBannerError message={klinikFormHook.fieldErrors.form} />
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">A. Klinik Telehealth Ltd eTIMS</h3>
                <p className="text-xs text-slate-500">Platform fee invoicing, VAT treatment & marketplace fee engine</p>
              </div>
              <span className="px-2.5 py-1 rounded text-xs font-semibold border border-slate-200 bg-slate-50">
                {klinikDraft.etims_integration_status || 'Not Configured'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">KRA PIN</label>
                <input
                  type="text"
                  value={klinikDraft.kra_pin || ''}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, kra_pin: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Klinik VAT Registration No</label>
                <input
                  type="text"
                  value={klinikDraft.vat_registration_number || ''}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, vat_registration_number: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">eTIMS Environment</label>
                <select
                  value={klinikDraft.etims_environment || 'sandbox'}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, etims_environment: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="sandbox">Sandbox</option>
                  <option value="production">Production</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Integration Status</label>
                <select
                  value={klinikDraft.etims_integration_status || 'Not Configured'}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, etims_integration_status: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Not Configured">Not Configured</option>
                  <option value="Pending Verification">Pending Verification</option>
                  <option value="Connected">Connected</option>
                  <option value="Failed">Failed</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Control Unit (CU) Number</label>
                <input
                  type="text"
                  value={klinikDraft.etims_control_unit_number || ''}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, etims_control_unit_number: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">eTIMS Endpoint URL (HTTPS)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={klinikDraft.etims_api_base_url || ''}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, etims_api_base_url: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Fee Collection Model</label>
                <select
                  value={klinikDraft.fee_collection_model || 'patient_surcharge'}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, fee_collection_model: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="patient_surcharge">Patient Platform Surcharge (Added at Checkout)</option>
                  <option value="provider_commission">Provider Commission Deduction</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Platform Fee Pricing Mode</label>
                <select
                  value={klinikDraft.fee_pricing_mode || 'percentage'}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, fee_pricing_mode: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Fee (KES)</option>
                  <option value="percentage_plus_fixed">Hybrid (% + Fixed KES)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Default Platform Fee (%)</label>
                <input
                  type="number"
                  step="0.1"
                  value={klinikDraft.default_platform_fee_pct ?? 15}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, default_platform_fee_pct: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Default Fixed Fee (KES)</label>
                <input
                  type="number"
                  step="0.01"
                  value={klinikDraft.default_platform_fee_fixed_kes ?? 0}
                  onChange={(e) => setKlinikDraft({ ...klinikDraft, default_platform_fee_fixed_kes: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
              <p className="font-semibold text-slate-700">
                Update Encrypted Credentials ({klinikDraft.has_credentials ? 'Encrypted Vault Active' : 'No Vault Secret Set'})
              </p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="New Client ID"
                  value={klinikCredDraft.client_id}
                  onChange={(e) => setKlinikCredDraft({ ...klinikCredDraft, client_id: e.target.value })}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <input
                  type="password"
                  placeholder="New Client Secret"
                  value={klinikCredDraft.client_secret}
                  onChange={(e) => setKlinikCredDraft({ ...klinikCredDraft, client_secret: e.target.value })}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <input
                  type="password"
                  placeholder="New API Key"
                  value={klinikCredDraft.api_key}
                  onChange={(e) => setKlinikCredDraft({ ...klinikCredDraft, api_key: e.target.value })}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="w-full [&>div]:items-stretch">
              <FormSubmitButton
                isSubmitting={klinikFormHook.isSubmitting}
                isSlow={klinikFormHook.isSlow}
                label="Save Klinik Tax & eTIMS Configuration"
                loadingLabel="Saving..."
                className="w-full py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
              />
            </div>
          </form>

          {/* B. Healthcare Provider eTIMS Queue & Manual Verification */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">B. Healthcare Provider eTIMS & Invoice Queue</h3>
              <p className="text-xs text-slate-500">
                Isolated tenant eTIMS statuses, retry dispatch, and manual upload verification
              </p>
            </div>

            <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
              {taxInvoices.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No seller tax invoices queued yet.</p>
              ) : (
                taxInvoices.map((inv: any) => (
                  <div key={inv.id} className="border border-slate-200 rounded-lg p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900">{inv.seller_legal_name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          [{inv.issuer_type === 'platform' ? 'Klinik' : 'Provider'} · {inv.booking_reference}]
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono text-[11px] font-semibold">
                        {inv.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                      <span>
                        Invoice No: <strong className="font-mono text-slate-900">{inv.invoice_number || 'Pending eTIMS Issuance'}</strong>
                        {' · '}Total: <strong className="font-mono">{fmtKes(inv.total_kes)}</strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {inv.status === 'MANUAL_UPLOADED_PENDING_VERIFICATION' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.verifyManualProviderEtimsInvoice(inv.id, { approve: true });
                                  notify(`Verified uploaded tax invoice ${inv.invoice_number}.`);
                                  loadOverview();
                                } catch (err: any) {
                                  const friendly = sanitizeFriendlyErrorMessage(err?.message);
                                  setErrorMsg(friendly);
                                  emitAppToast(friendly, 'error');
                                }
                              }}
                              className="px-2 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0"
                            >
                              Verify Upload
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.verifyManualProviderEtimsInvoice(inv.id, {
                                    approve: false,
                                    notes: 'Rejected during SuperAdmin verification',
                                  });
                                  notify('Manual invoice upload rejected.');
                                  loadOverview();
                                } catch (err: any) {
                                  const friendly = sanitizeFriendlyErrorMessage(err?.message);
                                  setErrorMsg(friendly);
                                  emitAppToast(friendly, 'error');
                                }
                              }}
                              className="px-2 py-1 rounded border border-red-300 text-red-700 font-semibold hover:bg-red-50 whitespace-nowrap shrink-0"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {inv.status !== 'ISSUED' && inv.status !== 'CREDIT_NOTE_ISSUED' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const r = await api.retrySuperAdminEtimsInvoice(inv.id);
                                notify(r.issued ? `Issued: ${r.invoice?.invoice_number}` : `Retry recorded (${r.invoice?.status})`);
                                loadOverview();
                              } catch (err: any) {
                                const friendly = sanitizeFriendlyErrorMessage(err?.message);
                                setErrorMsg(friendly);
                                emitAppToast(friendly, 'error');
                              }
                            }}
                            className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 font-semibold whitespace-nowrap shrink-0"
                          >
                            Retry eTIMS
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: PROVIDER TAX APPROVALS & ONBOARDING GATE */}
      {section === 'tax_approvals' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Provider Tax & Invoicing Compliance Gate</h3>
              <p className="text-xs text-slate-500">
                Facilities must hold an approved KRA PIN & VAT configuration before accepting paid bookings
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {providerProfiles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No provider tax & invoicing profiles submitted yet.
              </div>
            ) : (
              providerProfiles.map((p: any) => (
                <div key={p.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{p.legal_business_name}</span>
                      <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 font-mono text-[11px]">
                        KRA PIN: {p.kra_pin || 'MISSING'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          p.approval_status === 'approved'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : p.approval_status === 'pending_approval'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-red-50 text-red-800 border-red-200'
                        }`}
                      >
                        {p.approval_status.replace(/_/g, ' ').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      VAT: <strong>{p.vat_registered ? `Registered (${p.vat_registration_number || 'No Reg#'})` : 'Not VAT Registered'}</strong>
                      {' · '}Classification: <strong className="font-mono">{p.default_vat_classification}</strong>
                      {' · '}eTIMS Mode: <strong>{p.etims_participation_status}</strong> ({p.etims_integration_status})
                    </p>
                    <p className="text-slate-500">
                      Licence: {p.licensing_body} {p.professional_licence_number} · Address: {p.business_address}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Rejection / suspension note..."
                      value={provRejectReasons[p.facility_id] || ''}
                      onChange={(e) =>
                        setProvRejectReasons({ ...provRejectReasons, [p.facility_id]: e.target.value })
                      }
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs w-48"
                    />
                    <button
                      type="button"
                      onClick={() => handleReviewTaxProfile(p.facility_id, 'approve')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewTaxProfile(p.facility_id, 'reject')}
                      className="px-3 py-1.5 rounded-lg border border-red-300 text-red-700 font-semibold hover:bg-red-50 whitespace-nowrap shrink-0"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewTaxProfile(p.facility_id, 'suspend')}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Suspend
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: SPLIT REFUNDS & TAX CREDIT NOTES */}
      {section === 'refunds_cn' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form ref={refundFormHook.formRef} noValidate onSubmit={handleExecuteRefund} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Execute Split Refund & Credit Note</h3>
            <p className="text-slate-500">
              Refunds adjust provider payable liabilities vs Klinik revenue/VAT separately without overwriting issued invoices.
            </p>
            <FormBannerError message={refundFormHook.fieldErrors.form} />
            <div>
              <label className="block font-medium text-slate-700 mb-1">Booking / Allocation</label>
              <select
                name="booking_id"
                value={refundDraft.booking_id}
                onChange={(e) => {
                  setRefundDraft({ ...refundDraft, booking_id: e.target.value });
                  refundFormHook.clearFieldError('booking_id');
                }}
                className={getInputErrorClass(
                  refundFormHook.fieldErrors.booking_id,
                  'w-full px-3 py-2 border rounded-lg focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              >
                <option value="">Select transaction...</option>
                {trace.map((r: any) => (
                  <option key={r.booking_id} value={r.booking_id}>
                    {r.booking_reference} – {r.facility_name} ({fmtKes(r.total_collected_kes)})
                  </option>
                ))}
              </select>
              <FormFieldError message={refundFormHook.fieldErrors.booking_id} />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Refund Scenario</label>
              <select
                value={refundDraft.refund_type}
                onChange={(e) => {
                  setRefundDraft({ ...refundDraft, refund_type: e.target.value });
                  refundFormHook.clearFieldError('provider_refund_kes');
                  refundFormHook.clearFieldError('platform_refund_kes');
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="full_refund">Full Refund (Provider + Platform Fee)</option>
                <option value="partial_provider_refund">Partial / Full Provider Medical Share Only</option>
                <option value="platform_fee_refund">Platform Fee Refund Only (Klinik)</option>
                <option value="combined_refund">Custom Combined Split Refund</option>
                <option value="payment_reversal">Payment Reversal</option>
                <option value="disputed_payment">Disputed Payment Refund</option>
              </select>
            </div>
            {(refundDraft.refund_type === 'partial_provider_refund' || refundDraft.refund_type === 'combined_refund') && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Provider Refund Amount (KES)</label>
                <input
                  name="provider_refund_kes"
                  type="number"
                  step="0.01"
                  value={refundDraft.provider_refund_kes}
                  onChange={(e) => {
                    setRefundDraft({ ...refundDraft, provider_refund_kes: e.target.value });
                    refundFormHook.clearFieldError('provider_refund_kes');
                  }}
                  className={getInputErrorClass(
                    refundFormHook.fieldErrors.provider_refund_kes,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={refundFormHook.fieldErrors.provider_refund_kes} />
              </div>
            )}
            {(refundDraft.refund_type === 'platform_fee_refund' || refundDraft.refund_type === 'combined_refund') && (
              <div>
                <label className="block font-medium text-slate-700 mb-1">Platform Fee Refund Amount (KES)</label>
                <input
                  name="platform_refund_kes"
                  type="number"
                  step="0.01"
                  value={refundDraft.platform_refund_kes}
                  onChange={(e) => {
                    setRefundDraft({ ...refundDraft, platform_refund_kes: e.target.value });
                    refundFormHook.clearFieldError('platform_refund_kes');
                  }}
                  className={getInputErrorClass(
                    refundFormHook.fieldErrors.platform_refund_kes,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={refundFormHook.fieldErrors.platform_refund_kes} />
              </div>
            )}
            <div>
              <label className="block font-medium text-slate-700 mb-1">Refund Transaction Reference</label>
              <input
                type="text"
                placeholder="e.g. MPESA-REV-001"
                value={refundDraft.refund_transaction_reference}
                onChange={(e) => setRefundDraft({ ...refundDraft, refund_transaction_reference: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Reason / Audit Justification</label>
              <textarea
                name="refund_reason"
                rows={2}
                value={refundDraft.refund_reason}
                onChange={(e) => {
                  setRefundDraft({ ...refundDraft, refund_reason: e.target.value });
                  refundFormHook.clearFieldError('refund_reason');
                }}
                className={getInputErrorClass(refundFormHook.fieldErrors.refund_reason)}
              />
              <FormFieldError message={refundFormHook.fieldErrors.refund_reason} />
            </div>
            <div className="w-full [&>div]:items-stretch">
              <FormSubmitButton
                isSubmitting={refundFormHook.isSubmitting}
                isSlow={refundFormHook.isSlow}
                label="Execute Refund & Generate Credit Notes"
                loadingLabel="Processing..."
                className="w-full py-2 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800"
              />
            </div>
          </form>

          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900">Split Refund & Credit Note Ledger</h3>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Refund / Booking</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Seller Refunded</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Provider KES</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Klinik Fee + VAT</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Credit Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {splitRefunds.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No split refunds executed yet.
                      </td>
                    </tr>
                  ) : (
                    splitRefunds.map((rf: any) => (
                      <tr key={rf.id}>
                        <td className="px-4 py-3">
                          <p className="font-mono font-semibold text-slate-900">{rf.refund_reference}</p>
                          <p className="text-slate-500">{rf.original_booking_reference} · {rf.facility_name}</p>
                        </td>
                        <td className="px-4 py-3 uppercase font-semibold text-slate-700">{rf.refunded_seller}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{fmtKes(rf.provider_refund_kes)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {fmtKes(rf.platform_refund_gross_kes)} (VAT: {fmtKes(rf.platform_vat_adjustment_kes)})
                        </td>
                        <td className="px-4 py-3 space-y-1">
                          {rf.provider_credit_note_id && (
                            <button
                              type="button"
                              onClick={() =>
                                api.downloadMarketplaceBinary(
                                  `/api/marketplace/credit-notes/${encodeURIComponent(rf.provider_credit_note_id)}/pdf`,
                                  `${rf.provider_credit_note_number}.pdf`
                                )
                              }
                              className="block text-emerald-700 font-mono font-semibold hover:underline"
                            >
                              {rf.provider_credit_note_number} (PDF)
                            </button>
                          )}
                          {rf.klinik_credit_note_id && (
                            <button
                              type="button"
                              onClick={() =>
                                api.downloadMarketplaceBinary(
                                  `/api/marketplace/credit-notes/${encodeURIComponent(rf.klinik_credit_note_id)}/pdf`,
                                  `${rf.klinik_credit_note_number}.pdf`
                                )
                              }
                              className="block text-slate-800 font-mono font-semibold hover:underline"
                            >
                              {rf.klinik_credit_note_number} (PDF)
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
        </div>
      )}

      <ThreeLayerDocumentViewerModal
        bookingOrReceiptId={viewerBookingId}
        onClose={() => setViewerBookingId(null)}
        viewerRole="superadmin"
      />
    </div>
  );
};
