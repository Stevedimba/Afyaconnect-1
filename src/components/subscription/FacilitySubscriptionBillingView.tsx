import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowUpRight,
  Download,
  FileText,
  Plus,
  ShieldCheck,
  Clock,
  Lock,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  FacilitySubscription,
  FacilitySubscriptionEntitlement,
  MarketplaceFeeConfig,
  NonPharmacyAddonCatalogItem,
  NonPharmacyBillingCycle,
  NonPharmacyFeatureDefinition,
  NonPharmacySubscriptionInvoice,
  NonPharmacySubscriptionPayment,
  NonPharmacySubscriptionPlan,
  PlatformPaymentConfig,
  SubscriptionAuditLog,
  SubscriptionNotificationRecord,
} from '../../types';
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

interface FacilitySubscriptionBillingViewProps {
  facilityId: string;
  facilityName: string;
  onSubscriptionUpdated?: () => void;
}

export const FacilitySubscriptionBillingView: React.FC<FacilitySubscriptionBillingViewProps> = ({
  facilityId,
  facilityName,
  onSubscriptionUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [subscription, setSubscription] = useState<FacilitySubscription | null>(null);
  const [entitlements, setEntitlements] = useState<FacilitySubscriptionEntitlement | null>(null);
  const [availablePlans, setAvailablePlans] = useState<NonPharmacySubscriptionPlan[]>([]);
  const [featuresCatalog, setFeaturesCatalog] = useState<NonPharmacyFeatureDefinition[]>([]);
  const [addonCatalog, setAddonCatalog] = useState<NonPharmacyAddonCatalogItem[]>([]);
  const [invoices, setInvoices] = useState<NonPharmacySubscriptionInvoice[]>([]);
  const [payments, setPayments] = useState<NonPharmacySubscriptionPayment[]>([]);
  const [notifications, setNotifications] = useState<SubscriptionNotificationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<SubscriptionAuditLog[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig | null>(null);
  const [marketplaceConfig, setMarketplaceConfig] = useState<MarketplaceFeeConfig | null>(null);

  // Upgrade / Renewal Modal
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeMode, setUpgradeMode] = useState<'upgrade' | 'renewal'>('upgrade');
  const [targetPlanCode, setTargetPlanCode] = useState('professional_centre');
  const [targetCycle, setTargetCycle] = useState<NonPharmacyBillingCycle>('monthly');
  const [upgradeSeatsDelta, setUpgradeSeatsDelta] = useState(0);
  const [upgradeBranchesDelta, setUpgradeBranchesDelta] = useState(0);
  const [quote, setQuote] = useState<any>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [payMethod, setPayMethod] = useState<'mpesa' | 'bank_transfer' | 'card' | 'sasapay'>('mpesa');
  const [txRef, setTxRef] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');

  // Add-on Purchase Modal
  const [showAddonModal, setShowAddonModal] = useState(false);
  const [addonSeats, setAddonSeats] = useState(1);
  const [addonBranches, setAddonBranches] = useState(0);
  const [addonMethod, setAddonMethod] = useState<'mpesa' | 'bank_transfer' | 'card' | 'sasapay'>('mpesa');
  const [addonTxRef, setAddonTxRef] = useState('');
  const [addonNotes, setAddonNotes] = useState('');

  // Downgrade Modal
  const [showDowngradeModal, setShowDowngradeModal] = useState(false);
  const [downgradePlanCode, setDowngradePlanCode] = useState('individual_professional');
  const [downgradeCycle, setDowngradeCycle] = useState<NonPharmacyBillingCycle>('monthly');

  // Invoice Payment Modal & Printable Invoice Viewer
  const [payInvoiceTarget, setPayInvoiceTarget] = useState<NonPharmacySubscriptionInvoice | null>(null);
  const [invPayMethod, setInvPayMethod] = useState<'mpesa' | 'bank_transfer' | 'card' | 'sasapay'>('mpesa');
  const [invPayRef, setInvPayRef] = useState('');
  const [invPayAmount, setInvPayAmount] = useState('');
  const [invPayNotes, setInvPayNotes] = useState('');
  const [viewInvoice, setViewInvoice] = useState<NonPharmacySubscriptionInvoice | null>(null);

  const upgradeFormHook = useCreateForm<'txAmount' | 'targetPlanCode'>();
  const addonFormHook = useCreateForm<'addonSeats' | 'addonBranches'>();
  const downgradeFormHook = useCreateForm<'downgradePlanCode'>();
  const invoicePayFormHook = useCreateForm<'invPayRef' | 'invPayAmount'>();

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadOverview = async () => {
    if (!facilityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.getFacilitySubscriptionOverview(facilityId);
      setSubscription(data.subscription);
      setEntitlements(data.entitlements);
      setAvailablePlans(data.available_plans || []);
      setFeaturesCatalog(data.features_catalog || []);
      setAddonCatalog(data.addon_catalog || []);
      setInvoices(data.invoices || []);
      setPayments(data.payments || []);
      setNotifications(data.notifications || []);
      setAuditLogs(data.audit_logs || []);
      setPaymentConfig(data.payment_config);
      setMarketplaceConfig(data.marketplace_fee_config);
      if (data.subscription) {
        setTargetPlanCode(data.subscription.plan_code);
        setTargetCycle(data.subscription.billing_cycle);
      }
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [facilityId]);

  useEffect(() => {
    if (!showUpgradeModal || !facilityId || !targetPlanCode) return;
    let active = true;
    const fetchQuote = async () => {
      setLoadingQuote(true);
      try {
        const res = await api.previewNonPharmacyQuote(facilityId, {
          target_plan_code: targetPlanCode,
          target_billing_cycle: targetCycle,
          extra_practitioner_seats_delta: upgradeSeatsDelta,
          extra_branches_delta: upgradeBranchesDelta,
        });
        if (active) {
          setQuote(res.quote);
          setTxAmount(String(res.quote?.total_due_kes ?? 0));
        }
      } catch (err: any) {
        if (active) setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
      } finally {
        if (active) setLoadingQuote(false);
      }
    };
    fetchQuote();
    return () => {
      active = false;
    };
  }, [showUpgradeModal, facilityId, targetPlanCode, targetCycle, upgradeSeatsDelta, upgradeBranchesDelta]);

  const handleSubmitUpgradeOrRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const rules: any[] = [];
    if (txRef.trim()) {
      rules.push({
        field: 'txAmount',
        value: txAmount,
        required: true,
        custom: (v: string) => (Number(v) <= 0 ? 'Enter a valid amount paid' : null),
      });
    }
    if (rules.length > 0 && !upgradeFormHook.validateFields(rules)) return;

    setSubmitting(true);
    try {
      await upgradeFormHook.runSubmit(async () => {
        const res = await api.requestNonPharmacyUpgrade(facilityId, {
          request_type: upgradeMode,
          target_plan_code: targetPlanCode,
          target_billing_cycle: targetCycle,
          extra_practitioner_seats_delta: upgradeSeatsDelta,
          extra_branches_delta: upgradeBranchesDelta,
          payment_method: txRef.trim() ? payMethod : undefined,
          transaction_reference: txRef.trim() || undefined,
          amount_paid_kes: txRef.trim() ? Number(txAmount || quote?.total_due_kes || 0) : undefined,
          evidence_notes: txNotes.trim() || undefined,
        });
        setShowUpgradeModal(false);
        setTxRef('');
        setTxNotes('');
        upgradeFormHook.resetFormState();
        notify(res.message);
        await loadOverview();
        onSubscriptionUpdated?.();
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePurchaseAddons = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = addonFormHook.validateFields([
      {
        field: 'addonSeats',
        value: addonSeats,
        custom: () =>
          Number(addonSeats || 0) <= 0 && Number(addonBranches || 0) <= 0
            ? 'Select at least 1 seat or 1 branch'
            : null,
      },
    ]);
    if (!valid) return;

    setSubmitting(true);
    try {
      await addonFormHook.runSubmit(async () => {
        const seatRate = subscription?.extra_practitioner_unit_fee_kes ?? 500;
        const branchRate = subscription?.extra_branch_unit_fee_kes ?? 1000;
        const months =
          subscription?.billing_cycle === 'annual' ? 12 : subscription?.billing_cycle === 'quarterly' ? 3 : 1;
        const totalAddonKes = (addonSeats * seatRate + addonBranches * branchRate) * months;

        const res = await api.purchaseNonPharmacyAddons(facilityId, {
          extra_practitioner_seats: addonSeats,
          extra_branches: addonBranches,
          payment_method: addonTxRef.trim() ? addonMethod : undefined,
          transaction_reference: addonTxRef.trim() || undefined,
          amount_paid_kes: addonTxRef.trim() ? totalAddonKes : undefined,
          evidence_notes: addonNotes.trim() || undefined,
        });
        setShowAddonModal(false);
        setAddonTxRef('');
        setAddonNotes('');
        addonFormHook.resetFormState();
        notify(res.message);
        await loadOverview();
        onSubscriptionUpdated?.();
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleDowngrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (
      !downgradeFormHook.validateFields([
        { field: 'downgradePlanCode', value: downgradePlanCode, required: true },
      ])
    ) {
      return;
    }

    setSubmitting(true);
    try {
      await downgradeFormHook.runSubmit(async () => {
        const res = await api.requestNonPharmacyDowngrade(facilityId, {
          target_plan_code: downgradePlanCode,
          target_billing_cycle: downgradeCycle,
        });
        setShowDowngradeModal(false);
        downgradeFormHook.resetFormState();
        notify(res.message);
        await loadOverview();
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitInvoicePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoiceTarget) return;
    setErrorMsg(null);

    const valid = invoicePayFormHook.validateFields([
      { field: 'invPayRef', value: invPayRef, required: true },
      {
        field: 'invPayAmount',
        value: invPayAmount,
        required: true,
        custom: (v) => (Number(v) <= 0 ? 'Enter a valid amount greater than zero' : null),
      },
    ]);
    if (!valid) return;

    setSubmitting(true);
    try {
      await invoicePayFormHook.runSubmit(async () => {
        const res = await api.submitNonPharmacyPayment(facilityId, {
          invoice_id: payInvoiceTarget.id,
          payment_method: invPayMethod,
          transaction_reference: invPayRef.trim(),
          amount_paid_kes: Number(invPayAmount) || payInvoiceTarget.balance_due_kes,
          evidence_notes: invPayNotes.trim() || undefined,
        });
        setPayInvoiceTarget(null);
        setInvPayRef('');
        setInvPayNotes('');
        invoicePayFormHook.resetFormState();
        notify(res.message);
        await loadOverview();
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportFacilityData = async () => {
    try {
      const data = await api.exportFacilitySubscriptionData(facilityId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${facilityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-subscription-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Exported facility subscription, invoices, practitioner roster & appointment summary.');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleDownloadPrintableInvoice = (inv: NonPharmacySubscriptionInvoice) => {
    const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${inv.invoice_number}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:40px auto;padding:24px;color:#0f172a}
table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:10px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:13px}
.right{text-align:right}.muted{color:#64748b;font-size:12px}</style></head>
<body>
<h1>AfyaConnect Subscription Invoice</h1>
<p class="muted">Invoice #: ${inv.invoice_number} · Status: ${inv.status} · Issued: ${inv.created_at.slice(0, 10)}</p>
<p><strong>Billed To:</strong> ${inv.facility_name}<br/><strong>Details:</strong> ${inv.notes || subscription?.plan_name || 'Facility Subscription'} (${inv.billing_cycle})</p>
<table>
<thead><tr><th>Description</th><th class="right">Qty</th><th class="right">Unit KES</th><th class="right">Line Total KES</th></tr></thead>
<tbody>
${inv.items
  .map(
    (li) =>
      `<tr><td>${li.description}</td><td class="right">${li.quantity}</td><td class="right">${li.unit_price_kes.toLocaleString()}</td><td class="right">${li.total_kes.toLocaleString()}</td></tr>`
  )
  .join('')}
${inv.discount_kes > 0 ? `<tr><td colspan="3">Discounts / Proration Credit</td><td class="right">-KES ${inv.discount_kes.toLocaleString()}</td></tr>` : ''}
<tr><td colspan="3"><strong>Total Payable</strong></td><td class="right"><strong>KES ${inv.total_kes.toLocaleString()}</strong></td></tr>
<tr><td colspan="3">Amount Paid</td><td class="right">KES ${inv.amount_paid_kes.toLocaleString()}</td></tr>
<tr><td colspan="3">Balance Due</td><td class="right">KES ${inv.balance_due_kes.toLocaleString()}</td></tr>
</tbody>
</table>
<p class="muted" style="margin-top:24px">M-Pesa Paybill: ${paymentConfig?.mpesa_paybill?.paybill_number || '756756'} · Account: ${paymentConfig?.mpesa_paybill?.account_number || '500467'} (Powered by SasaPay) · Bank: ${paymentConfig?.bank_transfer?.bank_name || 'DTB Bank'} (${paymentConfig?.bank_transfer?.account_number || '0982834001'})</p>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoice_number}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !subscription) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
        Loading facility subscription &amp; billing entitlements...
      </div>
    );
  }

  const seatsUsed = entitlements?.practitioners_used ?? 0;
  const seatLimit = entitlements?.practitioners_limit ?? 1;
  const seatPct = Math.min(100, Math.round((seatsUsed / Math.max(1, seatLimit)) * 100));

  const branchesUsed = entitlements?.branches_used ?? 1;
  const branchLimit = entitlements?.branches_limit ?? 1;
  const branchPct = Math.min(100, Math.round((branchesUsed / Math.max(1, branchLimit)) * 100));

  const isReadOnly = Boolean(subscription?.is_read_only_restricted);
  const isGraceOrExpiring =
    subscription?.status === 'EXPIRING SOON' || (subscription?.status === 'EXPIRED' && !isReadOnly);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Facility Settings · Subscription &amp; Billing
          </p>
          <h2 className="text-xl font-bold text-slate-900 mt-0.5">{facilityName}</h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage your facility plan, practitioner seats, multi-branch capacity, invoices, and payment verification.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportFacilityData}
            className="px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Data</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setUpgradeMode('renewal');
              setShowUpgradeModal(true);
            }}
            className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Renew Plan
          </button>
          <button
            type="button"
            onClick={() => {
              setUpgradeMode('upgrade');
              setShowUpgradeModal(true);
            }}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Compare &amp; Upgrade</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Post-grace Read-Only Banner */}
      {isReadOnly && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900">
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Read-Only Mode Active ({subscription?.status})</p>
              <p className="mt-0.5">
                All patient, practitioner, and consultation records are safely preserved and exportable. Creating new practitioners, services, schedules, or marketplace bookings is paused until renewal payment is verified.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportFacilityData}
              className="px-3 py-1.5 bg-white border border-rose-300 rounded-lg font-semibold text-rose-800 cursor-pointer"
            >
              Export Records
            </button>
            <button
              type="button"
              onClick={() => {
                setUpgradeMode('renewal');
                setShowUpgradeModal(true);
              }}
              className="px-3.5 py-1.5 bg-rose-700 text-white rounded-lg font-semibold cursor-pointer"
            >
              Renew Now
            </button>
          </div>
        </div>
      )}

      {/* Expiring Soon / Grace Period Banner */}
      {isGraceOrExpiring && subscription && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                {subscription.status === 'EXPIRED'
                  ? `Grace Period Active — Ends ${subscription.grace_ends_at?.slice(0, 10) || 'Soon'}`
                  : `Subscription Expiring Soon — Renewal Due ${subscription.renewal_date.slice(0, 10)}`}
              </p>
              <p className="mt-0.5">
                Submit renewal payment before the grace window closes to maintain uninterrupted marketplace visibility and bookings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setUpgradeMode('renewal');
              setShowUpgradeModal(true);
            }}
            className="px-3.5 py-1.5 bg-amber-900 text-white rounded-lg font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Submit Renewal Payment
          </button>
        </div>
      )}

      {/* Scheduled Downgrade Notice */}
      {subscription?.scheduled_downgrade && (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2.5 text-xs text-slate-800">
          <Clock className="w-4 h-4 text-slate-600 shrink-0" />
          <span>
            Scheduled Downgrade: Switching to <strong>{subscription.scheduled_downgrade.target_plan_name}</strong> ({subscription.scheduled_downgrade.target_billing_cycle}) on{' '}
            <span className="font-mono font-semibold">{subscription.scheduled_downgrade.effective_date.slice(0, 10)}</span>. Current entitlements remain active until then.
          </span>
        </div>
      )}

      {/* Summary Grid */}
      {subscription && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-slate-500">Current Package</p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{subscription.plan_name}</h3>
              </div>
              <span
                className={`font-bold ${
                  subscription.status === 'ACTIVE' || subscription.status === 'FREE TRIAL'
                    ? 'text-emerald-700'
                    : subscription.status === 'EXPIRING SOON' || subscription.status === 'PAYMENT VERIFICATION PENDING'
                      ? 'text-amber-700'
                      : 'text-rose-700'
                }`}
              >
                {subscription.status}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-1 font-mono tabular-nums text-slate-700">
              <p>
                Recurring: <strong className="text-slate-900">KES {subscription.total_recurring_kes.toLocaleString()}</strong> / {subscription.billing_cycle}
              </p>
              <p>Started: {subscription.start_date.slice(0, 10)}</p>
              <p>Renewal Due: {subscription.renewal_date.slice(0, 10)}</p>
              <p>Marketplace Booking Fee: {marketplaceConfig?.platform_sourced_fee_pct ?? 4}% (AfyaConnect) · {marketplaceConfig?.independent_booking_fee_pct ?? 0}% (Direct)</p>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowDowngradeModal(true)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Schedule Downgrade
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-slate-500">Practitioner Seat Quota</p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {seatsUsed} / {seatLimit} seats used
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddonSeats(1);
                  setAddonBranches(0);
                  setShowAddonModal(true);
                }}
                className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Seat (KES {subscription.extra_practitioner_unit_fee_kes}/mo)</span>
              </button>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full ${seatsUsed >= seatLimit ? 'bg-amber-600' : 'bg-emerald-600'}`}
                style={{ width: `${seatPct}%` }}
              />
            </div>
            <p className="text-slate-600">
              Included in plan: {subscription.included_practitioners} · Purchased add-on seats:{' '}
              {subscription.extra_practitioner_seats}
              {subscription.custom_practitioner_limit ? ` · Custom override: ${subscription.custom_practitioner_limit}` : ''}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-slate-500">Branch &amp; Clinic Locations</p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {branchesUsed} / {branchLimit} branches used
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddonSeats(0);
                  setAddonBranches(1);
                  setShowAddonModal(true);
                }}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Branch (KES {subscription.extra_branch_unit_fee_kes}/mo)</span>
              </button>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full ${branchesUsed >= branchLimit ? 'bg-amber-600' : 'bg-slate-900'}`}
                style={{ width: `${branchPct}%` }}
              />
            </div>
            <p className="text-slate-600">
              Included branches: {subscription.included_branches} · Purchased extra branches:{' '}
              {subscription.extra_branches}
            </p>
          </div>
        </div>
      )}

      {/* Package Entitlements */}
      {entitlements && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Active Package Entitlements &amp; Feature Access</h3>
              <p className="text-slate-500">
                Corporate Management, Multi-Room Allocation &amp; Enterprise Integrations unlock automatically on qualifying tiers.
              </p>
            </div>
            <span className="font-mono tabular-nums text-slate-500">
              Marketplace Visibility: {entitlements.marketplace_visible ? 'Eligible' : 'Restricted'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {featuresCatalog.map((f) => {
              const enabled = Boolean(entitlements.features[f.key]);
              return (
                <div
                  key={f.key}
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                    enabled ? 'border-emerald-200 bg-emerald-50/40 text-slate-900' : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  <span className="truncate font-medium" title={f.name}>
                    {f.name}
                  </span>
                  <span className={`font-semibold shrink-0 ${enabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                    {enabled ? 'Included' : 'Locked'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Invoices & Payment History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Subscription Invoices ({invoices.length})</h3>
            <span className="text-xs text-slate-500">Itemized billing history</span>
          </div>
          {invoices.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No invoices generated yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Invoice</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-mono font-bold text-slate-900">{inv.invoice_number}</p>
                        <p className="text-slate-500">
                          {inv.notes || subscription?.plan_name || inv.billing_cycle} · {inv.created_at.slice(0, 10)}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        KES {inv.total_kes.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span
                          className={
                            inv.status === 'PAID'
                              ? 'text-emerald-700'
                              : inv.status === 'OVERDUE' || inv.status === 'VOID'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setViewInvoice(inv)}
                            className="px-2.5 py-1 border border-slate-300 rounded-md font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            View
                          </button>
                          {(inv.status === 'ISSUED' || inv.status === 'OVERDUE') && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayInvoiceTarget(inv);
                                setInvPayAmount(String(inv.balance_due_kes));
                              }}
                              className="px-2.5 py-1 bg-slate-900 text-white rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Submit Ref
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Payment Submissions &amp; Verification</h3>
            <span className="text-xs text-slate-500">
              Paybill {paymentConfig?.mpesa_paybill?.paybill_number || '756756'} · Account {paymentConfig?.mpesa_paybill?.account_number || '500467'} · Powered by SasaPay
            </span>
          </div>
          {payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No subscription payment submissions yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-mono font-bold text-slate-900">{pay.transaction_reference}</p>
                        <p className="text-slate-500 uppercase">{pay.payment_method}</p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        KES {pay.amount_paid_kes.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span
                          className={
                            pay.status === 'verified'
                              ? 'text-emerald-700'
                              : pay.status === 'rejected'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }
                        >
                          {pay.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                        {pay.submitted_at.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: COMPARE & UPGRADE / RENEW */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {upgradeMode === 'renewal' ? 'Renew Facility Subscription' : 'Compare & Upgrade Subscription Package'}
                </h3>
                <p className="text-slate-500">
                  Review itemized package, add-on &amp; proration credit calculation before submitting payment verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="text-slate-500 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <form ref={upgradeFormHook.formRef} noValidate onSubmit={handleSubmitUpgradeOrRenewal} className="space-y-4">
              <FormBannerError message={upgradeFormHook.fieldErrors.form} />
              {/* Billing Cycle Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Select Billing Cycle</span>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  {(['monthly', 'quarterly', 'annual'] as NonPharmacyBillingCycle[]).map((cycle) => (
                    <button
                      key={cycle}
                      type="button"
                      onClick={() => setTargetCycle(cycle)}
                      className={`px-3 py-1 rounded-md font-semibold capitalize cursor-pointer ${
                        targetCycle === cycle ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {cycle}
                    </button>
                  ))}
                </div>
              </div>

              {/* Package Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availablePlans.map((p) => {
                  const selected = targetPlanCode === p.code;
                  const cyclePrice =
                    targetCycle === 'annual'
                      ? p.annual_price_kes
                      : targetCycle === 'quarterly'
                        ? p.quarterly_price_kes
                        : p.monthly_price_kes;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setTargetPlanCode(p.code)}
                      className={`p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-1.5 ${
                        selected ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-900">{p.name}</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          KES {cyclePrice.toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-500">{p.tagline}</p>
                      <p className="font-mono tabular-nums text-slate-700">
                        {p.included_practitioners} practitioners · {p.included_branches} branch(es)
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Optional Add-ons during upgrade */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Additional Practitioner Seats (+KES 500/mo)</label>
                  <input
                    type="number"
                    min="0"
                    value={upgradeSeatsDelta}
                    onChange={(e) => setUpgradeSeatsDelta(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Additional Branches (+KES 1,000/mo)</label>
                  <input
                    type="number"
                    min="0"
                    value={upgradeBranchesDelta}
                    onChange={(e) => setUpgradeBranchesDelta(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Itemized Preview */}
              <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">Itemized Cost &amp; Proration Preview</span>
                  {loadingQuote && <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-500" />}
                </div>
                {quote && (
                  <div className="space-y-1">
                    {(quote.itemized_charges || []).map((li: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-slate-700">
                        <span>{li.label}</span>
                        <span className="font-mono tabular-nums">KES {Number(li.amount_kes).toLocaleString()}</span>
                      </div>
                    ))}
                    {quote.prorated_credit_kes > 0 && (
                      <div className="flex items-center justify-between text-emerald-700 font-semibold">
                        <span>Prorated Credit (Unused Current Cycle)</span>
                        <span className="font-mono tabular-nums">
                          -KES {Number(quote.prorated_credit_kes).toLocaleString()}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between font-bold text-slate-900 pt-2 border-t border-slate-200 text-sm">
                      <span>Total Net Payable</span>
                      <span className="font-mono tabular-nums">
                        KES {Number(quote.total_due_kes).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Reference Submission */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="font-bold text-slate-900">
                  M-Pesa Paybill {paymentConfig?.mpesa_paybill?.paybill_number || '756756'} · Account {paymentConfig?.mpesa_paybill?.account_number || '500467'} (Powered by SasaPay) ·{' '}
                  {paymentConfig?.bank_transfer?.bank_name || 'DTB Bank'} ({paymentConfig?.bank_transfer?.account_number || '0982834001'})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Payment Method</label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="mpesa">M-Pesa</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="sasapay">SasaPay</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Transaction Reference</label>
                    <input
                      value={txRef}
                      onChange={(e) => setTxRef(e.target.value)}
                      placeholder="e.g. UGK7291ABC"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Amount Paid (KES)</label>
                    <input
                      name="txAmount"
                      type="number"
                      min="0"
                      value={txAmount}
                      onChange={(e) => {
                        setTxAmount(e.target.value);
                        upgradeFormHook.clearFieldError('txAmount');
                      }}
                      className={getInputErrorClass(
                        upgradeFormHook.fieldErrors.txAmount,
                        'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                    />
                    <FormFieldError message={upgradeFormHook.fieldErrors.txAmount} />
                  </div>
                </div>
                <input
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="Optional payment confirmation SMS or bank slip notes..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <p className="text-[11px] text-slate-500">
                  Paid upgrades and renewals activate automatically once SuperAdmin confirms the transaction reference.
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    upgradeFormHook.resetFormState();
                    setShowUpgradeModal(false);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={upgradeFormHook.isSubmitting || submitting}
                  isSlow={upgradeFormHook.isSlow}
                  label={txRef.trim() ? 'Submit Upgrade & Payment Reference' : 'Generate Invoice'}
                  loadingLabel="Submitting..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD-ON SEATS / BRANCHES */}
      {showAddonModal && subscription && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Purchase Extra Seats or Branches</h3>
              <button type="button" onClick={() => setShowAddonModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={addonFormHook.formRef} noValidate onSubmit={handlePurchaseAddons} className="space-y-3">
              <FormBannerError message={addonFormHook.fieldErrors.form} />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">
                    Extra Practitioner Seats (KES {subscription.extra_practitioner_unit_fee_kes}/mo)
                  </label>
                  <input
                    name="addonSeats"
                    type="number"
                    min="0"
                    value={addonSeats}
                    onChange={(e) => {
                      setAddonSeats(Math.max(0, Number(e.target.value)));
                      addonFormHook.clearFieldError('addonSeats');
                    }}
                    className={getInputErrorClass(
                      addonFormHook.fieldErrors.addonSeats,
                      'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={addonFormHook.fieldErrors.addonSeats} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Extra Branches (KES {subscription.extra_branch_unit_fee_kes}/mo)
                  </label>
                  <input
                    name="addonBranches"
                    type="number"
                    min="0"
                    value={addonBranches}
                    onChange={(e) => {
                      setAddonBranches(Math.max(0, Number(e.target.value)));
                      addonFormHook.clearFieldError('addonSeats');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between font-bold text-slate-900">
                <span>Add-On Total ({subscription.billing_cycle})</span>
                <span className="font-mono tabular-nums">
                  KES{' '}
                  {(
                    (addonSeats * subscription.extra_practitioner_unit_fee_kes +
                      addonBranches * subscription.extra_branch_unit_fee_kes) *
                    (subscription.billing_cycle === 'annual' ? 12 : subscription.billing_cycle === 'quarterly' ? 3 : 1)
                  ).toLocaleString()}
                </span>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-950">
                M-Pesa Paybill <strong>{paymentConfig?.mpesa_paybill?.paybill_number || '756756'}</strong> · Account{' '}
                <strong>{paymentConfig?.mpesa_paybill?.account_number || '500467'}</strong> (Powered by SasaPay) ·{' '}
                {paymentConfig?.bank_transfer?.bank_name || 'DTB Bank'} ({paymentConfig?.bank_transfer?.account_number || '0982834001'})
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Payment Method</label>
                  <select
                    value={addonMethod}
                    onChange={(e) => setAddonMethod(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="mpesa">M-Pesa</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="sasapay">SasaPay</option>
                    <option value="card">Card</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Transaction Reference</label>
                  <input
                    value={addonTxRef}
                    onChange={(e) => setAddonTxRef(e.target.value)}
                    placeholder="e.g. UGK9182ADD"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
              </div>
              <input
                value={addonNotes}
                onChange={(e) => setAddonNotes(e.target.value)}
                placeholder="Optional M-Pesa confirmation notes..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    addonFormHook.resetFormState();
                    setShowAddonModal(false);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={addonFormHook.isSubmitting || submitting}
                  isSlow={addonFormHook.isSlow}
                  label="Submit Add-On Request"
                  loadingLabel="Submitting..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE DOWNGRADE */}
      {showDowngradeModal && subscription && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Schedule End-of-Cycle Downgrade</h3>
              <button type="button" onClick={() => setShowDowngradeModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form ref={downgradeFormHook.formRef} noValidate onSubmit={handleScheduleDowngrade} className="space-y-3">
              <FormBannerError message={downgradeFormHook.fieldErrors.form} />
              <p className="text-slate-600">
                Your current <strong>{subscription.plan_name}</strong> entitlements remain active until{' '}
                <span className="font-mono font-semibold">{subscription.renewal_date.slice(0, 10)}</span>. The downgrade applies automatically at cycle renewal.
              </p>
              <div>
                <label className="block font-semibold mb-1">Target Package</label>
                <select
                  name="downgradePlanCode"
                  value={downgradePlanCode}
                  onChange={(e) => {
                    setDowngradePlanCode(e.target.value);
                    downgradeFormHook.clearFieldError('downgradePlanCode');
                  }}
                  className={getInputErrorClass(
                    downgradeFormHook.fieldErrors.downgradePlanCode,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  {availablePlans
                    .filter((p) => p.code !== subscription.plan_code)
                    .map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} (KES {p.monthly_price_kes.toLocaleString()}/mo)
                      </option>
                    ))}
                </select>
                <FormFieldError message={downgradeFormHook.fieldErrors.downgradePlanCode} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Target Billing Cycle</label>
                <select
                  value={downgradeCycle}
                  onChange={(e) => setDowngradeCycle(e.target.value as NonPharmacyBillingCycle)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    downgradeFormHook.resetFormState();
                    setShowDowngradeModal(false);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={downgradeFormHook.isSubmitting || submitting}
                  isSlow={downgradeFormHook.isSlow}
                  label="Confirm Scheduled Downgrade"
                  loadingLabel="Scheduling..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT PAYMENT REFERENCE FOR INVOICE */}
      {payInvoiceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Submit Payment · {payInvoiceTarget.invoice_number}
              </h3>
              <button
                type="button"
                onClick={() => {
                  invoicePayFormHook.resetFormState();
                  setPayInvoiceTarget(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={invoicePayFormHook.formRef} noValidate onSubmit={handleSubmitInvoicePayment} className="space-y-3">
              <FormBannerError message={invoicePayFormHook.fieldErrors.form} />
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-950">
                M-Pesa Paybill <strong>{paymentConfig?.mpesa_paybill?.paybill_number || '756756'}</strong> · Account{' '}
                <strong>{paymentConfig?.mpesa_paybill?.account_number || '500467'}</strong> (Powered by SasaPay) ·{' '}
                {paymentConfig?.bank_transfer?.bank_name || 'DTB Bank'} ({paymentConfig?.bank_transfer?.account_number || '0982834001'})
              </div>
              <div>
                <label className="block font-semibold mb-1">Payment Method</label>
                <select
                  value={invPayMethod}
                  onChange={(e) => setInvPayMethod(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="mpesa">M-Pesa</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="sasapay">SasaPay</option>
                  <option value="card">Card</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Transaction Reference *</label>
                <input
                  name="invPayRef"
                  value={invPayRef}
                  onChange={(e) => {
                    setInvPayRef(e.target.value);
                    invoicePayFormHook.clearFieldError('invPayRef');
                  }}
                  placeholder="e.g. UGK5512XYZ"
                  className={getInputErrorClass(
                    invoicePayFormHook.fieldErrors.invPayRef,
                    'w-full px-3 py-2 border rounded-lg font-mono uppercase focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={invoicePayFormHook.fieldErrors.invPayRef} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Amount Paid (KES)</label>
                <input
                  name="invPayAmount"
                  type="number"
                  min="1"
                  value={invPayAmount}
                  onChange={(e) => {
                    setInvPayAmount(e.target.value);
                    invoicePayFormHook.clearFieldError('invPayAmount');
                  }}
                  className={getInputErrorClass(
                    invoicePayFormHook.fieldErrors.invPayAmount,
                    'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={invoicePayFormHook.fieldErrors.invPayAmount} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Confirmation Notes</label>
                <input
                  value={invPayNotes}
                  onChange={(e) => setInvPayNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    invoicePayFormHook.resetFormState();
                    setPayInvoiceTarget(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={invoicePayFormHook.isSubmitting || submitting}
                  isSlow={invoicePayFormHook.isSlow}
                  label="Submit for Verification"
                  loadingLabel="Submitting..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW & DOWNLOAD PRINTABLE INVOICE */}
      {viewInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="font-mono font-bold text-slate-900">{viewInvoice.invoice_number}</p>
                <p className="text-slate-500">
                  {viewInvoice.facility_name} · Issued {viewInvoice.created_at.slice(0, 10)}
                </p>
              </div>
              <button type="button" onClick={() => setViewInvoice(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <div className="space-y-2 border border-slate-200 rounded-lg p-3.5">
              {viewInvoice.items.map((li, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2">
                  <span>
                    {li.description} (x{li.quantity})
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    KES {li.total_kes.toLocaleString()}
                  </span>
                </div>
              ))}
              {viewInvoice.discount_kes > 0 && (
                <div className="flex items-center justify-between text-emerald-700 pt-1 border-t border-slate-100">
                  <span>Discounts / Prorated Credit</span>
                  <span className="font-mono tabular-nums">
                    -KES {viewInvoice.discount_kes.toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total ({viewInvoice.status})</span>
                <span className="font-mono tabular-nums">KES {viewInvoice.total_kes.toLocaleString()}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDownloadPrintableInvoice(viewInvoice)}
                className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Download Printable Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recent Activity / Notifications */}
      {(notifications.length > 0 || auditLogs.length > 0) && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs">
          <h3 className="text-sm font-bold text-slate-900">Subscription Notifications &amp; Audit History</h3>
          <div className="divide-y divide-slate-100">
            {notifications.slice(0, 4).map((n) => (
              <div key={n.id} className="py-2 flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{n.title}</p>
                  <p className="text-slate-600">{n.message}</p>
                </div>
                <span className="font-mono tabular-nums text-slate-400 shrink-0">
                  {n.created_at.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
