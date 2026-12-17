import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { api, getCurrentFacility } from '../../services/api';
import { ThreeLayerDocumentViewerModal } from './ThreeLayerDocumentViewerModal';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';
import {
  CorporateServiceFeeRecord,
  FacilityAccountRestriction,
  FacilityBillingProfile,
  FacilityCreditAccount,
  FacilityDebtLedgerEntry,
  FacilityInvoicePaymentSubmission,
  FacilityPlatformInvoice,
  FinanceDispute,
  FinancePaymentDestination,
  FinanceWallet,
  PharmacyTenant,
  PlatformPaymentConfig,
  SettlementTransaction,
  WalletLedgerEntry,
  WithdrawalRequest,
} from '../../types';

interface FacilityFinanceDashboardProps {
  facilityId?: string;
  facilityName?: string;
  activeSubTab?: string;
  onSubTabChange?: (tab: string) => void;
}

const fmtKes = (val: number | undefined | null) =>
  `KES ${Number(val || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const FacilityFinanceDashboard: React.FC<FacilityFinanceDashboardProps> = ({
  facilityId,
  facilityName,
  activeSubTab = 'finance:wallet',
  onSubTabChange,
}) => {
  const [subTab, setSubTab] = useState<string>(activeSubTab);
  const [resolvedFacility, setResolvedFacility] = useState<PharmacyTenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [data, setData] = useState<{
    facility: { id: string; name: string; facility_type: string };
    wallet: FinanceWallet;
    billing_profile: FacilityBillingProfile;
    credit_account: FacilityCreditAccount;
    pnd_state: {
      is_pnd_active: boolean;
      banner: string;
      pnd_details?: {
        code: string;
        banner: string;
        reason: string;
        trigger_reason?: string;
        invoice_ref?: string;
        activated_at?: string;
        outstanding_debt_kes: number;
        overdue_debt_kes: number;
        amount_required_to_clear_kes: number;
      } | null;
      active_restrictions: FacilityAccountRestriction[];
    };
    platform_payment_config?: Partial<PlatformPaymentConfig> & {
      mpesa_paybill_number?: string;
      mpesa_account_name?: string;
      bank_name?: string;
      bank_account_name?: string;
      bank_account_number?: string;
    };
    settlements: SettlementTransaction[];
    ledger_entries: WalletLedgerEntry[];
    corporate_fee_records: CorporateServiceFeeRecord[];
    debt_ledger: FacilityDebtLedgerEntry[];
    invoices: FacilityPlatformInvoice[];
    payment_submissions: FacilityInvoicePaymentSubmission[];
    withdrawals: WithdrawalRequest[];
    destinations: FinancePaymentDestination[];
    disputes: FinanceDispute[];
    restrictions: FacilityAccountRestriction[];
  } | null>(null);

  // Payment proof modal
  const [payInvoiceTarget, setPayInvoiceTarget] = useState<FacilityPlatformInvoice | null>(null);
  const [payForm, setPayForm] = useState({
    submitted_amount_kes: '',
    payment_channel: 'mpesa_paybill' as FacilityInvoicePaymentSubmission['payment_channel'],
    external_payment_ref: '',
    evidence_filename: '',
    evidence_url: '',
  });

  // Payment destination modal
  const [showDestModal, setShowDestModal] = useState(false);
  const [destForm, setDestForm] = useState({
    channel_type: 'mpesa_till' as FinancePaymentDestination['channel_type'],
    account_name: '',
    account_number: '',
    bank_or_provider_name: 'Safaricom M-Pesa',
    branch_or_paybill: '',
    is_default: true,
  });

  // Withdrawal form
  const [withdrawForm, setWithdrawForm] = useState({
    destination_id: '',
    requested_amount_kes: '',
  });

  const [ledgerFilter, setLedgerFilter] = useState('all');
  const [marketplaceOverview, setMarketplaceOverview] = useState<any>(null);
  const [viewerBookingId, setViewerBookingId] = useState<string | null>(null);
  const [taxDraft, setTaxDraft] = useState({
    legal_business_name: '',
    kra_pin: '',
    vat_registered: false,
    vat_registration_number: '',
    default_vat_classification: 'EX',
    etims_participation_status: 'pending_setup',
    etims_integration_status: 'Not Configured',
    etims_control_unit_number: '',
    etims_api_base_url: '',
    client_id: '',
    client_secret: '',
    api_key: '',
  });

  const withdrawFormHook = useCreateForm<'destination_id' | 'requested_amount_kes'>();
  const taxFormHook = useCreateForm<'legal_business_name' | 'kra_pin'>();
  const payFormHook = useCreateForm<'submitted_amount_kes' | 'payment_channel' | 'external_payment_ref'>();
  const destFormHook = useCreateForm<'bank_or_provider_name' | 'account_name' | 'account_number'>();

  useEffect(() => {
    if (activeSubTab && activeSubTab.startsWith('finance')) {
      setSubTab(activeSubTab);
    }
  }, [activeSubTab]);

  const loadSummary = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const currentFac = await getCurrentFacility(facilityId);
      setResolvedFacility(currentFac);
      const targetFacilityId = currentFac.id;

      const [res, mp] = await Promise.all([
        api.getFacilityFinanceSummary(targetFacilityId),
        api.getProviderMarketplaceOverview(targetFacilityId).catch(() => null),
      ]);
      setData(res);
      setMarketplaceOverview(mp);
      if (mp?.tax_profile) {
        setTaxDraft({
          legal_business_name: mp.tax_profile.legal_business_name || '',
          kra_pin: mp.tax_profile.kra_pin || '',
          vat_registered: Boolean(mp.tax_profile.vat_registered),
          vat_registration_number: mp.tax_profile.vat_registration_number || '',
          default_vat_classification: mp.tax_profile.default_vat_classification || 'EX',
          etims_participation_status: mp.tax_profile.etims_participation_status || 'pending_setup',
          etims_integration_status: mp.tax_profile.etims_integration_status || 'Not Configured',
          etims_control_unit_number: mp.tax_profile.etims_control_unit_number || '',
          etims_api_base_url: mp.tax_profile.etims_api_base_url || '',
          client_id: '',
          client_secret: '',
          api_key: '',
        });
      }
      const verifiedDest = (res.destinations || []).find((d: FinancePaymentDestination) => d.verification_status === 'verified');
      if (verifiedDest && !withdrawForm.destination_id) {
        setWithdrawForm((prev) => ({ ...prev, destination_id: verifiedDest.id }));
      }
    } catch (err: any) {
      console.error('[FacilityFinanceDashboard] Failed to load facility finance data:', {
        facilityId,
        activeSubTab,
        error: err?.message || err,
      });
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSummary();
  }, [facilityId, activeSubTab]);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const handleSubmitInvoicePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoiceTarget) return;
    if (
      !payFormHook.validateFields([
        {
          field: 'submitted_amount_kes',
          value: payForm.submitted_amount_kes,
          required: true,
          custom: (v) => (!(Number(v) > 0) ? 'Enter a valid amount greater than 0.' : null),
        },
        { field: 'payment_channel', value: payForm.payment_channel, required: true },
        { field: 'external_payment_ref', value: payForm.external_payment_ref, required: true },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await payFormHook.runSubmit(async () => {
      const currentFac = resolvedFacility || (await getCurrentFacility(facilityId));
      const res = await api.submitFacilityInvoicePayment(currentFac.id, payInvoiceTarget.id, {
        submitted_amount_kes: Number(payForm.submitted_amount_kes),
        payment_channel: payForm.payment_channel,
        external_payment_ref: payForm.external_payment_ref.trim(),
        evidence_filename: payForm.evidence_filename || undefined,
        evidence_url: payForm.evidence_url || undefined,
      });
      setPayInvoiceTarget(null);
      payFormHook.resetFormState();
      setPayForm({
        submitted_amount_kes: '',
        payment_channel: 'mpesa_paybill',
        external_payment_ref: '',
        evidence_filename: '',
        evidence_url: '',
      });
      notify(res.message || 'Payment proof submitted for SuperAdmin verification.');
      await loadSummary();
    });
  };

  const handleCreateDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !destFormHook.validateFields([
        { field: 'bank_or_provider_name', value: destForm.bank_or_provider_name, required: true },
        { field: 'account_name', value: destForm.account_name, required: true },
        {
          field: 'account_number',
          value: destForm.account_number,
          required: true,
          type: destForm.channel_type === 'mpesa_phone' ? 'phone' : undefined,
        },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await destFormHook.runSubmit(async () => {
      const currentFac = resolvedFacility || (await getCurrentFacility(facilityId));
      await api.createFacilityPaymentDestination(currentFac.id, {
        ...destForm,
        bank_or_provider_name: destForm.bank_or_provider_name.trim(),
        account_name: destForm.account_name.trim(),
        account_number: destForm.account_number.trim(),
      });
      setShowDestModal(false);
      destFormHook.resetFormState();
      setDestForm({
        channel_type: 'mpesa_till',
        account_name: '',
        account_number: '',
        bank_or_provider_name: 'Safaricom M-Pesa',
        branch_or_paybill: '',
        is_default: true,
      });
      notify('Payment destination registered. Finance Officer verification is required before payout.');
      await loadSummary();
    });
  };

  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !withdrawFormHook.validateFields([
        {
          field: 'destination_id',
          value: withdrawForm.destination_id,
          required: true,
          requiredMessage:
            verifiedDestinations.length === 0
              ? 'Register and verify a payout destination before withdrawing.'
              : FRIENDLY_FORM_ERRORS.REQUIRED,
        },
        {
          field: 'requested_amount_kes',
          value: withdrawForm.requested_amount_kes,
          required: true,
          custom: (v) => {
            const num = Number(v);
            if (!(num > 0)) return 'Enter a valid withdrawal amount greater than 0.';
            if (data && num > data.wallet.withdrawable_balance_kes) {
              return `Amount exceeds withdrawable balance (${fmtKes(data.wallet.withdrawable_balance_kes)}).`;
            }
            return null;
          },
        },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await withdrawFormHook.runSubmit(async () => {
      const currentFac = resolvedFacility || (await getCurrentFacility(facilityId));
      const res = await api.submitFacilityWithdrawal(currentFac.id, {
        destination_id: withdrawForm.destination_id,
        requested_amount_kes: Number(withdrawForm.requested_amount_kes),
      });
      setWithdrawForm((prev) => ({ ...prev, requested_amount_kes: '' }));
      withdrawFormHook.resetFormState();
      notify(
        `Withdrawal ${res.withdrawal.withdrawal_ref} for ${fmtKes(res.withdrawal.requested_amount_kes)} submitted and reserved.`
      );
      await loadSummary();
    });
  };

  const handleDownloadCsvStatement = () => {
    if (!data) return;
    const header = 'Timestamp,EntryRef,Bucket,Type,AmountKES,BalanceAfterKES,Category,Source,Narration';
    const rows = data.ledger_entries.map((e) =>
      [
        e.created_at,
        e.entry_ref,
        e.bucket,
        e.entry_type,
        e.amount_kes.toFixed(2),
        e.balance_after_kes.toFixed(2),
        e.category,
        `${e.source_type}:${e.source_id}`,
        `"${(e.narration || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `afyaconnect-statement-${data.wallet.wallet_code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintStatement = () => {
    if (!data) return;
    window.print();
  };

  const handleSaveTaxProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !taxFormHook.validateFields([
        { field: 'legal_business_name', value: taxDraft.legal_business_name, required: true },
        { field: 'kra_pin', value: taxDraft.kra_pin, required: true },
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await taxFormHook.runSubmit(async () => {
      const currentFac = resolvedFacility || (await getCurrentFacility(facilityId));
      const payload: any = {
        legal_business_name: taxDraft.legal_business_name.trim(),
        kra_pin: taxDraft.kra_pin.trim().toUpperCase(),
        vat_registered: taxDraft.vat_registered,
        vat_registration_number: taxDraft.vat_registration_number.trim() || undefined,
        default_vat_classification: taxDraft.default_vat_classification,
        etims_participation_status: taxDraft.etims_participation_status,
        etims_integration_status: taxDraft.etims_integration_status,
        etims_control_unit_number: taxDraft.etims_control_unit_number.trim() || undefined,
        etims_api_base_url: taxDraft.etims_api_base_url.trim() || undefined,
      };
      if (taxDraft.client_id.trim() || taxDraft.client_secret.trim() || taxDraft.api_key.trim()) {
        payload.credentials_payload = {
          ...(taxDraft.client_id.trim() ? { client_id: taxDraft.client_id.trim() } : {}),
          ...(taxDraft.client_secret.trim() ? { client_secret: taxDraft.client_secret.trim() } : {}),
          ...(taxDraft.api_key.trim() ? { api_key: taxDraft.api_key.trim() } : {}),
        };
      }
      await api.updateProviderTaxProfile(currentFac.id, payload);
      setTaxDraft((prev) => ({ ...prev, client_id: '', client_secret: '', api_key: '' }));
      notify('Provider tax & eTIMS profile updated cleanly.');
      await loadSummary();
    });
  };

  const handleDownloadProviderReport = async (
    reportType: 'provider_settlement_report' | 'provider_etims_invoices',
    format: 'csv' | 'excel' | 'pdf'
  ) => {
    try {
      const currentFac = resolvedFacility || (await getCurrentFacility(facilityId));
      const ext = format === 'excel' ? 'xls' : format;
      await api.downloadMarketplaceBinary(
        `/api/marketplace/provider/${encodeURIComponent(currentFac.id)}/reports/export?report_type=${reportType}&format=${format}`,
        `${reportType}-${currentFac.id.slice(0, 8)}.${ext}`
      );
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Loading Facility Wallet &amp; Financial Ledger...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-xs text-rose-700 flex items-center justify-between gap-4">
        <span>{errorMsg || 'Unable to load financial workspace.'}</span>
        <button
          type="button"
          onClick={() => void loadSummary()}
          className="px-3 py-1.5 bg-rose-700 text-white rounded-lg font-semibold hover:bg-rose-800 shrink-0 cursor-pointer flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const { wallet, credit_account, billing_profile, pnd_state } = data;
  const creditUtilPct =
    credit_account.approved_credit_limit_kes > 0
      ? Math.min(100, Math.round((credit_account.current_debt_kes / credit_account.approved_credit_limit_kes) * 100))
      : credit_account.current_debt_kes > 0
      ? 100
      : 0;
  const verifiedDestinations = data.destinations.filter((d) => d.verification_status === 'verified');
  const switchSubTab = (t: string) => {
    setSubTab(t);
    onSubTabChange?.(t);
  };

  return (
    <div className="space-y-6">
      {/* Persistent PND Restriction or Restored Banner */}
      {pnd_state.is_pnd_active && (
        <div className="bg-rose-950 text-white border border-rose-700 rounded-xl p-5 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold tracking-tight text-white">
                  POST NO DEBIT – FINANCIAL ACCOUNT RESTRICTED
                </h2>
                <p className="text-xs text-rose-100 mt-1">
                  {pnd_state.pnd_details?.reason || 'Withdrawals and unsecured corporate credit debits are suspended pending debt clearance.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => switchSubTab('finance:invoices')}
              className="px-4 py-2 bg-white text-rose-950 hover:bg-rose-50 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Invoices &amp; Clear Balance
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-rose-800/80 text-xs">
            <div>
              <span className="text-rose-300 block">Outstanding Debt</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {fmtKes(pnd_state.pnd_details?.outstanding_debt_kes ?? credit_account.current_debt_kes)}
              </span>
            </div>
            <div>
              <span className="text-rose-300 block">Amount Required to Clear</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {fmtKes(pnd_state.pnd_details?.amount_required_to_clear_kes ?? credit_account.current_debt_kes)}
              </span>
            </div>
            <div>
              <span className="text-rose-300 block">Invoice Reference</span>
              <span className="font-mono font-bold text-white">
                {pnd_state.pnd_details?.invoice_ref || 'Account Debt Ledger'}
              </span>
            </div>
            <div>
              <span className="text-rose-300 block">Paybill / Settlement Channel</span>
              <span className="font-mono font-bold text-white">
                Paybill {data.platform_payment_config?.mpesa_paybill?.paybill_number || '756756'} · Account {data.platform_payment_config?.mpesa_paybill?.account_number || '500467'} · Powered by SasaPay
              </span>
            </div>
          </div>
        </div>
      )}

      {!pnd_state.is_pnd_active && pnd_state.banner === 'ACCOUNT RESTORED – FINANCIAL RESTRICTIONS LIFTED' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-5 py-3.5 flex items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>ACCOUNT RESTORED – FINANCIAL RESTRICTIONS LIFTED:</strong> Verified payments cleared overdue obligations and normal withdrawal access is active.
            </span>
          </div>
        </div>
      )}

      {/* Top Header & Action Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Facility Wallet &amp; Treasury · {resolvedFacility?.name || facilityName || data.facility.name} · <span className="font-mono">{wallet.wallet_code}</span>
          </p>
          <h1 className="text-lg font-bold text-slate-900 mt-0.5">
            Financial Wallet, Credit Exposure &amp; Payouts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Total = Pending (24h Hold) + Available + Disputed · Fee Tier: {billing_profile.fee_structure.replace(/_/g, ' ')} ({billing_profile.corporate_commission_pct}% corporate, {billing_profile.customer_order_commission_pct}% customer)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadSummary}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsvStatement}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV Statement</span>
          </button>
          <button
            type="button"
            onClick={handlePrintStatement}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Statement</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Navigation Sub-tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        {[
          { id: 'finance:wallet', label: 'Wallet & Ledger' },
          { id: 'finance:invoices', label: `Platform Invoices & Debt (${data.invoices.length})` },
          { id: 'finance:withdrawals', label: 'Withdrawals & Destinations' },
          { id: 'finance:statements', label: 'Statements & Credit Status' },
          { id: 'finance:tax_etims', label: 'Tax, eTIMS & Invoices' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchSubTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subTab === t.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* KPI Strip: Total = Pending + Available + Disputed + Credit Debt */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Total Wallet Balance</span>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {fmtKes(wallet.total_balance_kes)}
          </p>
          <span className="text-[11px] text-slate-400">Pending + Available + Disputed</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Pending Settlement (24h)</span>
          <p className="text-lg font-bold text-amber-700 font-mono tabular-nums mt-1">
            {fmtKes(wallet.pending_settlement_kes)}
          </p>
          <span className="text-[11px] text-slate-400">Clearing automatically after 24h</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Available Balance</span>
          <p className="text-lg font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {fmtKes(wallet.available_balance_kes)}
          </p>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            Withdrawable: {fmtKes(wallet.withdrawable_balance_kes)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Disputed / Held Funds</span>
          <p className="text-lg font-bold text-rose-700 font-mono tabular-nums mt-1">
            {fmtKes(wallet.disputed_amount_kes)}
          </p>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums">
            Reserved Payouts: {fmtKes(wallet.reserved_withdrawal_kes)}
          </span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Facility Debt vs Limit</span>
          <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-1">
            {fmtKes(credit_account.current_debt_kes)}
          </p>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full ${
                creditUtilPct >= 90 ? 'bg-rose-600' : creditUtilPct >= 70 ? 'bg-amber-600' : 'bg-emerald-600'
              }`}
              style={{ width: `${creditUtilPct}%` }}
            />
          </div>
          <span className="text-[11px] text-slate-500 font-mono tabular-nums mt-1 block">
            Limit {fmtKes(credit_account.approved_credit_limit_kes)} ({creditUtilPct}%)
          </span>
        </div>
      </div>

      {/* TAB 1: WALLET & LEDGER */}
      {subTab === 'finance:wallet' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Immutable Double-Entry Wallet Ledger</h3>
                <p className="text-xs text-slate-500">
                  Every credit, 24-hour release, corporate fee deduction, dispute hold, and payout debit is recorded chronologically.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'pending_settlement', label: 'Pending' },
                  { id: 'available_balance', label: 'Available' },
                  { id: 'disputed_amount', label: 'Disputed' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLedgerFilter(f.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                      ledgerFilter === f.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {data.ledger_entries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No wallet ledger entries posted yet. Verified customer payments and corporate service settlements appear here automatically.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                      <th className="py-2.5 px-4 font-semibold">Ref</th>
                      <th className="py-2.5 px-4 font-semibold">Bucket</th>
                      <th className="py-2.5 px-4 font-semibold">Narration</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Bucket After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.ledger_entries
                      .filter((e) => ledgerFilter === 'all' || e.bucket === ledgerFilter)
                      .map((e) => (
                        <tr key={e.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {new Date(e.created_at).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">{e.entry_ref}</td>
                          <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{e.bucket.replace(/_/g, ' ')}</td>
                          <td className="py-2.5 px-4 text-slate-800">{e.narration}</td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                              e.entry_type === 'credit' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {e.entry_type === 'credit' ? '+' : '-'} {fmtKes(e.amount_kes)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                            {fmtKes(e.balance_after_kes)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 24-Hour Holding Queue & Corporate Fees */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Settlement Holding Windows (24h)</h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">{data.settlements.length} Records</span>
              </div>
              {data.settlements.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No settlement transactions recorded yet.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.settlements.slice(0, 12).map((s) => (
                    <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900 font-mono">
                          {s.settlement_ref} · {s.source_type.replace(/_/g, ' ')}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          Releases: {new Date(s.release_eligible_at).toLocaleString()} · Fee {fmtKes(s.platform_fee_kes)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">{fmtKes(s.net_wallet_credit_kes)}</p>
                        <span
                          className={`text-[11px] font-semibold uppercase ${
                            s.status === 'released'
                              ? 'text-emerald-700'
                              : s.status === 'disputed_hold'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {s.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">AfyaConnect Corporate Service Fee Ledger</h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {data.corporate_fee_records.length} Events
                </span>
              </div>
              {data.corporate_fee_records.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No corporate healthcare fee deductions posted yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.corporate_fee_records.slice(0, 12).map((cf) => (
                    <div key={cf.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {cf.corporate_client_name} · {cf.member_name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {cf.service_reference_id} · Gross {fmtKes(cf.gross_amount_kes)} · Wallet Paid {fmtKes(cf.fee_collected_from_wallet_kes)} · Debt {fmtKes(cf.fee_recorded_as_debt_kes)}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">{fmtKes(cf.platform_fee_kes)}</p>
                        <span className="text-[11px] text-slate-500 uppercase">{cf.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FACILITY PLATFORM INVOICES & DEBT */}
      {subTab === 'finance:invoices' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Platform Fee &amp; Subscription Invoices</h3>
                <p className="text-xs text-slate-500">
                  Submit verified bank or M-Pesa transfer proof below. Invoices are marked paid and PND is lifted only after SuperAdmin treasury verification.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                Total Debt: {fmtKes(credit_account.current_debt_kes)}
              </span>
            </div>

            {data.invoices.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No platform invoices issued to this facility.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Invoice #</th>
                      <th className="py-2.5 px-4 font-semibold">Type</th>
                      <th className="py-2.5 px-4 font-semibold">Due / Grace Expiry</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Paid</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Balance Due</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{inv.invoice_number}</td>
                        <td className="py-3 px-4 text-slate-700">{inv.invoice_type.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                          {inv.due_date} · Grace {inv.grace_expires_date}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{fmtKes(inv.total_amount_kes)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                          {fmtKes(inv.amount_paid_kes)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {fmtKes(inv.balance_due_kes)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold uppercase text-[11px] ${
                              inv.status === 'paid'
                                ? 'text-emerald-700'
                                : inv.status === 'overdue'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {inv.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          {inv.balance_due_kes > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayInvoiceTarget(inv);
                                setPayForm({
                                  submitted_amount_kes: String(inv.balance_due_kes),
                                  payment_channel: 'mpesa_paybill',
                                  external_payment_ref: '',
                                  evidence_filename: '',
                                  evidence_url: '',
                                });
                              }}
                              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Submit Payment Proof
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

          {/* Payment Submissions History & Debt Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">Submitted Payment Verifications</h3>
              </div>
              {data.payment_submissions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">No invoice payment proofs submitted yet.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.payment_submissions.map((sub) => (
                    <div key={sub.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900 font-mono">
                          {sub.submission_ref} · {sub.invoice_number} · Ref: {sub.external_payment_ref}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {sub.payment_channel.replace(/_/g, ' ')} · Submitted {new Date(sub.created_at).toLocaleString()}
                          {sub.verification_notes ? ` · Note: ${sub.verification_notes}` : ''}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-slate-900">{fmtKes(sub.submitted_amount_kes)}</p>
                        <span
                          className={`text-[11px] font-semibold uppercase ${
                            sub.status === 'verified_and_allocated'
                              ? 'text-emerald-700'
                              : sub.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {sub.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900">Facility Debt &amp; Auto-Recovery Ledger</h3>
              </div>
              {data.debt_ledger.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">Zero facility debt history. Account in good standing.</div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.debt_ledger.map((d) => (
                    <div key={d.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {d.entry_type.replace(/_/g, ' ').toUpperCase()} · <span className="font-mono">{d.debt_ref}</span>
                        </p>
                        <p className="text-[11px] text-slate-500">{d.notes}</p>
                      </div>
                      <div className="text-right font-mono tabular-nums whitespace-nowrap">
                        <p className={`font-bold ${d.entry_type === 'debt_incurred' ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {d.entry_type === 'debt_incurred' ? '+' : '-'} {fmtKes(d.amount_kes)}
                        </p>
                        <span className="text-[11px] text-slate-500">Bal: {fmtKes(d.balance_after_kes)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WITHDRAWALS & DESTINATIONS */}
      {subTab === 'finance:withdrawals' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Request Payout Withdrawal</h3>
              <Wallet className="w-4 h-4 text-slate-500" />
            </div>

            {pnd_state.is_pnd_active ? (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Withdrawals Locked (PND Active)</span>
                </div>
                <p>
                  Clear overdue debt ({fmtKes(pnd_state.pnd_details?.amount_required_to_clear_kes ?? credit_account.current_debt_kes)}) via Platform Invoices &amp; Verification to unlock withdrawals.
                </p>
              </div>
            ) : (
              <form ref={withdrawFormHook.formRef} noValidate onSubmit={handleSubmitWithdrawal} className="space-y-3 text-xs">
                <FormBannerError message={withdrawFormHook.fieldErrors.form} />
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Approved Payment Destination</label>
                  <select
                    name="destination_id"
                    value={withdrawForm.destination_id}
                    onChange={(e) => {
                      setWithdrawForm({ ...withdrawForm, destination_id: e.target.value });
                      withdrawFormHook.clearFieldError('destination_id');
                    }}
                    className={getInputErrorClass(
                      withdrawFormHook.fieldErrors.destination_id,
                      'w-full px-3 py-2 border rounded-lg focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  >
                    <option value="">Select verified payout destination...</option>
                    {verifiedDestinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.bank_or_provider_name} · {d.account_number} ({d.account_name})
                      </option>
                    ))}
                  </select>
                  <FormFieldError message={withdrawFormHook.fieldErrors.destination_id} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Amount (KES) · Max {fmtKes(wallet.withdrawable_balance_kes)}
                  </label>
                  <input
                    name="requested_amount_kes"
                    type="number"
                    min={1}
                    step="0.01"
                    value={withdrawForm.requested_amount_kes}
                    onChange={(e) => {
                      setWithdrawForm({ ...withdrawForm, requested_amount_kes: e.target.value });
                      withdrawFormHook.clearFieldError('requested_amount_kes');
                    }}
                    placeholder="e.g. 5000"
                    className={getInputErrorClass(
                      withdrawFormHook.fieldErrors.requested_amount_kes,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={withdrawFormHook.fieldErrors.requested_amount_kes} />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={withdrawFormHook.isSubmitting}
                    isSlow={withdrawFormHook.isSlow}
                    label="Reserve & Submit Withdrawal"
                    loadingLabel="Submitting..."
                    className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                  />
                </div>
              </form>
            )}

            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900">Payment Destinations</h4>
                <button
                  type="button"
                  onClick={() => {
                    destFormHook.resetFormState();
                    setShowDestModal(true);
                  }}
                  className="text-xs font-semibold text-slate-900 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Channel</span>
                </button>
              </div>
              {data.destinations.length === 0 ? (
                <p className="text-xs text-slate-500">No bank or M-Pesa payout destination registered yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {data.destinations.map((d) => (
                    <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{d.bank_or_provider_name}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {d.channel_type.replace(/_/g, ' ')} · {d.account_number}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold uppercase ${
                          d.verification_status === 'verified'
                            ? 'text-emerald-700'
                            : d.verification_status === 'rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {d.verification_status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Withdrawal Request &amp; Payout History</h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">{data.withdrawals.length} Requests</span>
            </div>
            {data.withdrawals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No withdrawal requests submitted yet. Verified available wallet funds can be withdrawn once a payout destination is approved.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Ref</th>
                      <th className="py-2.5 px-4 font-semibold">Destination</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold">Payout Ref / Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.withdrawals.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{w.withdrawal_ref}</td>
                        <td className="py-3 px-4 text-slate-700">{w.destination_summary}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {fmtKes(w.net_payout_kes)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold uppercase text-[11px] ${
                              w.status === 'paid'
                                ? 'text-emerald-700'
                                : w.status === 'rejected'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {w.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 text-[11px]">
                          {w.payout_reference || new Date(w.requested_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: STATEMENTS & ACCOUNT CREDIT STATUS */}
      {subTab === 'finance:statements' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">Facility Credit Policy &amp; Standing</h3>
            <div className="divide-y divide-slate-100">
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Account Standing</span>
                <span className={`font-bold uppercase ${pnd_state.is_pnd_active ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {credit_account.credit_status.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Corporate Agreement Reference</span>
                <span className="font-mono font-semibold text-slate-900">{billing_profile.corporate_agreement_ref}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Approved Credit Limit</span>
                <span className="font-mono tabular-nums font-bold text-slate-900">{fmtKes(credit_account.approved_credit_limit_kes)}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Available Credit Remaining</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700">{fmtKes(credit_account.available_credit_kes)}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Grace Period / Invoice Terms</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {billing_profile.grace_period_days} days grace · Net {billing_profile.invoice_due_days} days
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-slate-500">Auto-Recovery From Available Wallet</span>
                <span className="font-semibold text-slate-900">{billing_profile.partial_debt_recovery_pct}% of newly settled available balance</span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">PND &amp; Compliance Audit History</h3>
            {data.restrictions.length === 0 ? (
              <p className="text-slate-500 py-4">No financial restrictions or PND flags have ever been triggered on this facility.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.restrictions.map((r) => (
                  <div key={r.id} className="py-2.5 space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span className="font-mono text-slate-900">{r.restriction_ref}</span>
                      <span className={r.is_active ? 'text-rose-700 uppercase' : 'text-emerald-700 uppercase'}>
                        {r.is_active ? 'ACTIVE PND' : 'LIFTED'}
                      </span>
                    </div>
                    <p className="text-slate-600">{r.reason_details}</p>
                    <p className="text-[11px] font-mono text-slate-400">
                      Activated: {new Date(r.activated_at).toLocaleString()}
                      {r.lifted_at ? ` · Lifted: ${new Date(r.lifted_at).toLocaleString()}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: TAX, eTIMS & PROVIDER INVOICES */}
      {subTab === 'finance:tax_etims' && (
        <div className="space-y-6 text-xs">
          {/* 7-Metric Provider Wallet Breakdown (Excludes Klinik Platform Fees) */}
          {marketplaceOverview?.wallet_metrics && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Provider Settlement &amp; Collections Summary</h3>
                  <p className="text-slate-500">
                    Reflects your earned medical service revenue only. AfyaConnect platform fees billed by Klinik Ltd are excluded.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadProviderReport('provider_settlement_report', 'csv')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Settlement CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadProviderReport('provider_settlement_report', 'excel')}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    Settlement Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadProviderReport('provider_etims_invoices', 'pdf')}
                    className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    eTIMS Invoices PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {[
                  { label: 'Total Collections', value: marketplaceOverview.wallet_metrics.total_collections_kes, cls: 'text-slate-900' },
                  { label: 'Provider Payable', value: marketplaceOverview.wallet_metrics.payable_balance_kes, cls: 'text-slate-900' },
                  { label: 'Held Pending Settlement', value: marketplaceOverview.wallet_metrics.on_hold_kes, cls: 'text-amber-700' },
                  { label: 'Available for Withdrawal', value: marketplaceOverview.wallet_metrics.available_for_withdrawal_kes, cls: 'text-emerald-700' },
                  { label: 'Paid Out', value: marketplaceOverview.wallet_metrics.paid_out_kes, cls: 'text-slate-700' },
                  { label: 'Refunded / Reversed', value: marketplaceOverview.wallet_metrics.refunds_reversals_kes, cls: 'text-rose-700' },
                  { label: 'Disputed', value: marketplaceOverview.wallet_metrics.disputed_amounts_kes, cls: 'text-rose-700' },
                ].map((m) => (
                  <div key={m.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <span className="text-[11px] text-slate-500 block leading-tight">{m.label}</span>
                    <span className={`font-mono font-bold tabular-nums text-sm mt-1 block ${m.cls}`}>
                      {fmtKes(m.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Provider Tax & eTIMS Identity Form */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Tax &amp; eTIMS Configuration</h3>
                <p className="text-slate-500">
                  Your facility issues independent eTIMS medical tax invoices under your legal business identity and encrypted credentials.
                </p>
              </div>
              {marketplaceOverview?.tax_profile && (
                <span
                  className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase w-fit ${
                    marketplaceOverview.tax_profile.approval_status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : marketplaceOverview.tax_profile.approval_status === 'rejected' ||
                          marketplaceOverview.tax_profile.approval_status === 'suspended'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Tax Profile: {String(marketplaceOverview.tax_profile.approval_status).replace(/_/g, ' ')}
                </span>
              )}
            </div>

            <form ref={taxFormHook.formRef} noValidate onSubmit={handleSaveTaxProfile} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-3">
                <FormBannerError message={taxFormHook.fieldErrors.form} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Registered Legal Name *</label>
                <input
                  name="legal_business_name"
                  value={taxDraft.legal_business_name}
                  onChange={(e) => {
                    setTaxDraft({ ...taxDraft, legal_business_name: e.target.value });
                    taxFormHook.clearFieldError('legal_business_name');
                  }}
                  className={getInputErrorClass(taxFormHook.fieldErrors.legal_business_name)}
                />
                <FormFieldError message={taxFormHook.fieldErrors.legal_business_name} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">KRA PIN *</label>
                <input
                  name="kra_pin"
                  value={taxDraft.kra_pin}
                  onChange={(e) => {
                    setTaxDraft({ ...taxDraft, kra_pin: e.target.value.toUpperCase() });
                    taxFormHook.clearFieldError('kra_pin');
                  }}
                  placeholder="P051234567X"
                  className={getInputErrorClass(
                    taxFormHook.fieldErrors.kra_pin,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={taxFormHook.fieldErrors.kra_pin} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Default VAT Classification</label>
                <select
                  value={taxDraft.default_vat_classification}
                  onChange={(e) => setTaxDraft({ ...taxDraft, default_vat_classification: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="EX">EX – Exempt Supply (Medical)</option>
                  <option value="ZR">ZR – Zero-Rated Supply</option>
                  <option value="B_16">B_16 – Standard Rated (16%)</option>
                  <option value="NON_VAT">NON_VAT – Non-VAT Registered</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">VAT Registered</label>
                <select
                  value={taxDraft.vat_registered ? 'yes' : 'no'}
                  onChange={(e) => setTaxDraft({ ...taxDraft, vat_registered: e.target.value === 'yes' })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">VAT Registration No.</label>
                <input
                  value={taxDraft.vat_registration_number}
                  onChange={(e) => setTaxDraft({ ...taxDraft, vat_registration_number: e.target.value })}
                  placeholder="Optional if VAT exempt/unregistered"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">eTIMS Participation</label>
                <select
                  value={taxDraft.etims_participation_status}
                  onChange={(e) => setTaxDraft({ ...taxDraft, etims_participation_status: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="api_integrated">API Integrated (Active eTIMS API/CU)</option>
                  <option value="manual_upload_only">Manual Invoice Upload Only</option>
                  <option value="pending_setup">Pending eTIMS Setup</option>
                  <option value="exempt_non_etims">Exempt / Non-eTIMS</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">eTIMS Control Unit (CU) Number</label>
                <input
                  value={taxDraft.etims_control_unit_number}
                  onChange={(e) => setTaxDraft({ ...taxDraft, etims_control_unit_number: e.target.value })}
                  placeholder="e.g. KRACU0300001234"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">eTIMS API Base URL (HTTPS)</label>
                <input
                  value={taxDraft.etims_api_base_url}
                  onChange={(e) => setTaxDraft({ ...taxDraft, etims_api_base_url: e.target.value })}
                  placeholder="https://etims-provider-gateway.example/api/v1"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  New API Secret / CMC Key {marketplaceOverview?.tax_profile?.has_credentials ? '(Stored Encrypted)' : ''}
                </label>
                <input
                  type="password"
                  value={taxDraft.client_secret}
                  onChange={(e) => setTaxDraft({ ...taxDraft, client_secret: e.target.value })}
                  placeholder="Leave blank to keep existing"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-3 flex justify-end pt-1">
                <FormSubmitButton
                  isSubmitting={taxFormHook.isSubmitting}
                  isSlow={taxFormHook.isSlow}
                  label="Save Provider Tax & eTIMS Profile"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold whitespace-nowrap"
                />
              </div>
            </form>
          </div>

          {/* Provider Medical Service Invoices & Consolidated Receipts */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Provider Medical Service Tax Invoices</h3>
                <p className="text-slate-500">
                  Independent eTIMS invoices issued under your facility&apos;s identity, or pending manual upload / retry.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Booking Receipt</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Service</th>
                    <th className="py-3 px-4">Provider Taxable Amt</th>
                    <th className="py-3 px-4">eTIMS Status</th>
                    <th className="py-3 px-4">Invoice No / CU</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!(marketplaceOverview?.invoices || []).length ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No medical service split invoices recorded for this facility yet.
                      </td>
                    </tr>
                  ) : (
                    (marketplaceOverview.invoices as any[]).map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{inv.receipt_number || inv.booking_id}</td>
                        <td className="py-3 px-4">{inv.bill_to_name}</td>
                        <td className="py-3 px-4">{inv.line_items?.[0]?.description || 'Medical Service'}</td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900">{fmtKes(inv.total_kes)}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              inv.status === 'ISSUED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inv.status === 'FAILED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                          {inv.invoice_number || 'Pending Issuance'}
                          {inv.etims_control_unit_number ? ` · CU ${inv.etims_control_unit_number}` : ''}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setViewerBookingId(inv.booking_id)}
                            className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded font-semibold cursor-pointer whitespace-nowrap"
                          >
                            View / Upload / Download
                          </button>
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

      {/* MODAL: SUBMIT PAYMENT PROOF */}
      {payInvoiceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Submit Payment Proof · {payInvoiceTarget.invoice_number}</h3>
              <button type="button" onClick={() => setPayInvoiceTarget(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <p className="text-slate-600">
              Balance Due: <strong className="font-mono text-slate-900">{fmtKes(payInvoiceTarget.balance_due_kes)}</strong>. Submitted proof enters treasury verification and does not lift PND until confirmed by SuperAdmin.
            </p>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-950 space-y-0.5">
              <div className="font-bold">M-Pesa Paybill · Powered by SasaPay</div>
              <div>
                Business / Paybill No: <strong className="font-mono">{data.platform_payment_config?.mpesa_paybill?.paybill_number || '756756'}</strong> · Account No:{' '}
                <strong className="font-mono">{data.platform_payment_config?.mpesa_paybill?.account_number || '500467'}</strong>
              </div>
              <div className="text-emerald-800">Account Name: Klinik Telehealth Limited</div>
            </div>
            <form ref={payFormHook.formRef} noValidate onSubmit={handleSubmitInvoicePayment} className="space-y-3">
              <FormBannerError message={payFormHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Amount Paid (KES) *</label>
                <input
                  name="submitted_amount_kes"
                  type="number"
                  step="0.01"
                  value={payForm.submitted_amount_kes}
                  onChange={(e) => {
                    setPayForm({ ...payForm, submitted_amount_kes: e.target.value });
                    payFormHook.clearFieldError('submitted_amount_kes');
                  }}
                  className={getInputErrorClass(
                    payFormHook.fieldErrors.submitted_amount_kes,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={payFormHook.fieldErrors.submitted_amount_kes} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Payment Channel *</label>
                <select
                  name="payment_channel"
                  value={payForm.payment_channel}
                  onChange={(e) => {
                    setPayForm({ ...payForm, payment_channel: e.target.value as any });
                    payFormHook.clearFieldError('payment_channel');
                  }}
                  className={getInputErrorClass(
                    payFormHook.fieldErrors.payment_channel,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  <option value="mpesa_paybill">M-Pesa Paybill</option>
                  <option value="bank_transfer">Bank EFT / RTGS / PesaLink</option>
                  <option value="cheque">Cheque Deposit</option>
                </select>
                <FormFieldError message={payFormHook.fieldErrors.payment_channel} />
              </div>
              <div>
                <label className="block font-semibold mb-1">External Transaction Reference (M-Pesa / Bank Ref) *</label>
                <input
                  name="external_payment_ref"
                  value={payForm.external_payment_ref}
                  onChange={(e) => {
                    setPayForm({ ...payForm, external_payment_ref: e.target.value });
                    payFormHook.clearFieldError('external_payment_ref');
                  }}
                  placeholder="e.g. SLK8923PQ1"
                  className={getInputErrorClass(
                    payFormHook.fieldErrors.external_payment_ref,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={payFormHook.fieldErrors.external_payment_ref} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Evidence Filename / Receipt Note (Optional)</label>
                <input
                  value={payForm.evidence_filename}
                  onChange={(e) => setPayForm({ ...payForm, evidence_filename: e.target.value })}
                  placeholder="e.g. bank_slip_nov2026.pdf"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPayInvoiceTarget(null);
                    payFormHook.resetFormState();
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={payFormHook.isSubmitting}
                  isSlow={payFormHook.isSlow}
                  label="Submit for Verification"
                  loadingLabel="Submitting..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD PAYMENT DESTINATION */}
      {showDestModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">Register Facility Payout Destination</h3>
              <button
                type="button"
                onClick={() => {
                  setShowDestModal(false);
                  destFormHook.resetFormState();
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={destFormHook.formRef} noValidate onSubmit={handleCreateDestination} className="space-y-3">
              <FormBannerError message={destFormHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Payout Channel</label>
                <select
                  value={destForm.channel_type}
                  onChange={(e) => {
                    setDestForm({ ...destForm, channel_type: e.target.value as any });
                    destFormHook.clearFieldError('account_number');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="mpesa_till">M-Pesa Buy Goods Till</option>
                  <option value="mpesa_paybill">M-Pesa Paybill</option>
                  <option value="mpesa_phone">M-Pesa Business Phone</option>
                  <option value="bank_account">Kenyan Bank Account (EFT / PesaLink)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Bank / Mobile Provider Name *</label>
                <input
                  name="bank_or_provider_name"
                  value={destForm.bank_or_provider_name}
                  onChange={(e) => {
                    setDestForm({ ...destForm, bank_or_provider_name: e.target.value });
                    destFormHook.clearFieldError('bank_or_provider_name');
                  }}
                  className={getInputErrorClass(destFormHook.fieldErrors.bank_or_provider_name)}
                />
                <FormFieldError message={destFormHook.fieldErrors.bank_or_provider_name} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Account / Business Name *</label>
                <input
                  name="account_name"
                  value={destForm.account_name}
                  onChange={(e) => {
                    setDestForm({ ...destForm, account_name: e.target.value });
                    destFormHook.clearFieldError('account_name');
                  }}
                  className={getInputErrorClass(destFormHook.fieldErrors.account_name)}
                />
                <FormFieldError message={destFormHook.fieldErrors.account_name} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Account / Till / Phone Number *</label>
                <input
                  name="account_number"
                  value={destForm.account_number}
                  onChange={(e) => {
                    setDestForm({ ...destForm, account_number: e.target.value });
                    destFormHook.clearFieldError('account_number');
                  }}
                  className={getInputErrorClass(
                    destFormHook.fieldErrors.account_number,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={destFormHook.fieldErrors.account_number} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDestModal(false);
                    destFormHook.resetFormState();
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={destFormHook.isSubmitting}
                  isSlow={destFormHook.isSlow}
                  label="Register Destination"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {viewerBookingId && (
        <ThreeLayerDocumentViewerModal
          bookingOrReceiptId={viewerBookingId}
          viewerRole="provider"
          facilityId={resolvedFacility?.id || data.facility.id}
          onClose={() => {
            setViewerBookingId(null);
            loadSummary();
          }}
        />
      )}
    </div>
  );
};
