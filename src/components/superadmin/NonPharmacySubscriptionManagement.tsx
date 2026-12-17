import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Plus,
  RefreshCw,
  Search,
  Edit3,
  Download,
  FileText,
  ShieldCheck,
  XCircle,
  PauseCircle,
  PlayCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  FacilitySubscription,
  FacilitySubscriptionEntitlement,
  MarketplaceFeeAuditRecord,
  MarketplaceFeeConfig,
  NonPharmacyAddonCatalogItem,
  NonPharmacyFacilityCategory,
  NonPharmacyFeatureDefinition,
  NonPharmacySubscriptionInvoice,
  NonPharmacySubscriptionPayment,
  NonPharmacySubscriptionPlan,
  PlatformPaymentConfig,
  SubscriptionAuditLog,
  SubscriptionChangeRequest,
} from '../../types';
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

interface NonPharmacySubscriptionManagementProps {
  onRefreshParent?: () => void;
}

type AdminSubTab =
  | 'packages'
  | 'features_addons'
  | 'facilities'
  | 'payments_queue'
  | 'invoices_reports'
  | 'marketplace_fees';

const CATEGORY_LABELS: Record<NonPharmacyFacilityCategory, string> = {
  individual: 'Individual Professional',
  professional_centre: 'Professional Centre',
  enterprise: 'Enterprise / Network',
};

export const NonPharmacySubscriptionManagement: React.FC<NonPharmacySubscriptionManagementProps> = ({
  onRefreshParent,
}) => {
  const [activeTab, setActiveTab] = useState<AdminSubTab>('packages');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [summary, setSummary] = useState<any>({});
  const [plans, setPlans] = useState<NonPharmacySubscriptionPlan[]>([]);
  const [features, setFeatures] = useState<NonPharmacyFeatureDefinition[]>([]);
  const [addons, setAddons] = useState<NonPharmacyAddonCatalogItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<FacilitySubscription[]>([]);
  const [entitlements, setEntitlements] = useState<FacilitySubscriptionEntitlement[]>([]);
  const [payments, setPayments] = useState<NonPharmacySubscriptionPayment[]>([]);
  const [invoices, setInvoices] = useState<NonPharmacySubscriptionInvoice[]>([]);
  const [changeRequests, setChangeRequests] = useState<SubscriptionChangeRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<SubscriptionAuditLog[]>([]);
  const [feeConfig, setFeeConfig] = useState<MarketplaceFeeConfig | null>(null);
  const [feeAudits, setFeeAudits] = useState<MarketplaceFeeAuditRecord[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig | null>(null);
  const [reports, setReports] = useState<any>(null);

  // Filters
  const [facilitySearch, setFacilitySearch] = useState('');
  const [facilityCategoryFilter, setFacilityCategoryFilter] = useState<string>('all');
  const [facilityStatusFilter, setFacilityStatusFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');

  // Plan Create / Edit Modal
  const [editingPlan, setEditingPlan] = useState<NonPharmacySubscriptionPlan | null>(null);
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [planDraft, setPlanDraft] = useState<Partial<NonPharmacySubscriptionPlan>>({});

  // Addon Edit Modal
  const [editingAddon, setEditingAddon] = useState<NonPharmacyAddonCatalogItem | null>(null);
  const [addonDraft, setAddonDraft] = useState<{
    unit_price_kes: string;
    unit_label: string;
    description: string;
    is_active: boolean;
  }>({ unit_price_kes: '500', unit_label: 'per seat / month', description: '', is_active: true });

  // Facility Action Modals (Trial / Migrate & Override / Suspend)
  const [trialTarget, setTrialTarget] = useState<FacilitySubscription | null>(null);
  const [trialDraft, setTrialDraft] = useState({ plan_code: 'individual_professional', trial_days: '14' });

  const [migrateTarget, setMigrateTarget] = useState<FacilitySubscription | null>(null);
  const [migrateDraft, setMigrateDraft] = useState({
    plan_code: 'professional_centre',
    custom_practitioner_limit: '',
    custom_branch_limit: '',
    grace_period_days: '7',
    apply_latest_plan_terms: true,
  });

  const [suspendTarget, setSuspendTarget] = useState<FacilitySubscription | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  // Payment Verification Modal
  const [verifyTarget, setVerifyTarget] = useState<NonPharmacySubscriptionPayment | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');

  // Invoice Inspection Modal
  const [inspectInvoice, setInspectInvoice] = useState<NonPharmacySubscriptionInvoice | null>(null);

  // Marketplace Fee Form
  const [feeForm, setFeeForm] = useState({
    platform_sourced_fee_pct: '4',
    independent_booking_fee_pct: '0',
    gateway_processing_note: '',
    vat_inclusive: true,
  });

  const planForm = useCreateForm<'code' | 'name'>();
  const addonForm = useCreateForm<'unit_price_kes' | 'unit_label'>();
  const trialForm = useCreateForm<'plan_code' | 'trial_days'>();
  const migrateForm = useCreateForm<'plan_code' | 'grace_period_days'>();
  const suspendForm = useCreateForm<'suspendReason'>();
  const feeEditForm = useCreateForm<'platform_sourced_fee_pct' | 'independent_booking_fee_pct'>();

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [overview, rep] = await Promise.all([
        api.getSuperAdminNonPharmacyOverview(),
        api.getSuperAdminNonPharmacyReports(),
      ]);
      setSummary(overview.summary || {});
      setPlans(overview.plans || []);
      setFeatures(overview.features || []);
      setAddons(overview.addons || []);
      setSubscriptions(overview.subscriptions || []);
      setEntitlements(overview.entitlements || []);
      setPayments(overview.payments || []);
      setInvoices(overview.invoices || []);
      setChangeRequests(overview.change_requests || []);
      setAuditLogs(overview.audit_logs || []);
      setFeeConfig(overview.marketplace_fee_config);
      setFeeAudits(overview.marketplace_fee_audits || []);
      setPaymentConfig(overview.payment_config);
      setReports(rep);
      if (overview.marketplace_fee_config) {
        setFeeForm({
          platform_sourced_fee_pct: String(overview.marketplace_fee_config.platform_sourced_fee_pct ?? 4),
          independent_booking_fee_pct: String(overview.marketplace_fee_config.independent_booking_fee_pct ?? 0),
          gateway_processing_note: overview.marketplace_fee_config.gateway_processing_note || '',
          vat_inclusive: overview.marketplace_fee_config.vat_inclusive !== false,
        });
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
    loadData();
  }, []);

  const entitlementMap = useMemo(() => {
    const map = new Map<string, FacilitySubscriptionEntitlement>();
    entitlements.forEach((e) => map.set(e.facility_id, e));
    return map;
  }, [entitlements]);

  const filteredSubscriptions = useMemo(() => {
    const q = facilitySearch.trim().toLowerCase();
    return subscriptions.filter((s) => {
      if (facilityCategoryFilter !== 'all' && s.facility_category !== facilityCategoryFilter) return false;
      if (facilityStatusFilter !== 'all' && s.status !== facilityStatusFilter) return false;
      if (q) {
        const hay = `${s.facility_name} ${s.plan_name} ${s.plan_code} ${s.facility_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subscriptions, facilitySearch, facilityCategoryFilter, facilityStatusFilter]);

  const filteredPayments = useMemo(() => {
    if (paymentStatusFilter === 'all') return payments;
    return payments.filter((p) => p.status === paymentStatusFilter);
  }, [payments, paymentStatusFilter]);

  const openCreatePlan = () => {
    const defaultFeatureFlags: Record<string, boolean> = {};
    features.forEach((f) => {
      defaultFeatureFlags[f.key] = f.category === 'core';
    });
    setCreatingPlan(true);
    setEditingPlan(null);
    setPlanDraft({
      code: '',
      name: '',
      tagline: '',
      supported_categories: ['professional_centre'],
      monthly_price_kes: 3999,
      quarterly_price_kes: 10999,
      annual_price_kes: 39990,
      is_custom_quoted: false,
      flagship_recommended: false,
      included_practitioners: 5,
      included_branches: 1,
      extra_practitioner_fee_kes: 500,
      extra_branch_fee_kes: 1000,
      trial_days_default: 14,
      grace_period_days_default: 7,
      sms_monthly_credits: 200,
      whatsapp_monthly_credits: 200,
      promo_discount_pct: 0,
      promo_label: '',
      features: defaultFeatureFlags,
      feature_highlights: [],
      status: 'active',
    });
  };

  const openEditPlan = (plan: NonPharmacySubscriptionPlan) => {
    setEditingPlan(plan);
    setCreatingPlan(false);
    setPlanDraft({
      ...plan,
      features: { ...(plan.features || {}) },
      supported_categories: [...(plan.supported_categories || [])],
      feature_highlights: [...(plan.feature_highlights || [])],
    });
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = planForm.validateFields([
      ...(creatingPlan ? [{ field: 'code' as const, value: planDraft.code, required: true }] : []),
      { field: 'name', value: planDraft.name, required: true },
    ]);
    if (!ok) return;

    setErrorMsg(null);
    await planForm.runSubmit(async () => {
      if (creatingPlan) {
        await api.createNonPharmacyPlan({
          ...planDraft,
          code: String(planDraft.code || ''),
          name: String(planDraft.name || ''),
        });
        notify(`Created subscription package "${planDraft.name}".`);
      } else if (editingPlan) {
        await api.updateNonPharmacyPlan(editingPlan.id, planDraft);
        notify(`Updated "${planDraft.name}". Active subscribers remain grandfathered until next renewal.`);
      }
      setCreatingPlan(false);
      setEditingPlan(null);
      planForm.resetFormState();
      await loadData();
      onRefreshParent?.();
    });
  };

  const handleToggleFeatureFlag = async (feat: NonPharmacyFeatureDefinition) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.toggleNonPharmacyFeature(feat.key, { is_active: !feat.is_active });
      notify(`Feature "${feat.name}" is now ${!feat.is_active ? 'enabled' : 'disabled'} globally.`);
      await loadData();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAddon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAddon) return;
    const ok = addonForm.validateFields([
      { field: 'unit_price_kes', value: addonDraft.unit_price_kes, required: true },
      { field: 'unit_label', value: addonDraft.unit_label, required: true },
    ]);
    if (!ok) return;

    setErrorMsg(null);
    await addonForm.runSubmit(async () => {
      await api.updateNonPharmacyAddon(editingAddon.id, {
        unit_price_kes: Math.max(0, Number(addonDraft.unit_price_kes) || 0),
        unit_label: addonDraft.unit_label.trim(),
        description: addonDraft.description.trim(),
        is_active: addonDraft.is_active,
      });
      notify(`Updated add-on "${editingAddon.name}".`);
      setEditingAddon(null);
      addonForm.resetFormState();
      await loadData();
    });
  };

  const handleVerifyPayment = async (action: 'approve' | 'reject') => {
    if (!verifyTarget) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await api.verifyNonPharmacyPayment(verifyTarget.id, {
        action,
        notes: verifyNotes.trim() || undefined,
      });
      notify(res.message);
      setVerifyTarget(null);
      setVerifyNotes('');
      await loadData();
      onRefreshParent?.();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleGrantTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trialTarget) return;
    const ok = trialForm.validateFields([
      { field: 'plan_code', value: trialDraft.plan_code, required: true },
      {
        field: 'trial_days',
        value: trialDraft.trial_days,
        required: true,
        custom: (v) => (Number(v) < 1 || Number(v) > 90 ? 'Enter between 1 and 90 days' : null),
      },
    ]);
    if (!ok) return;

    setErrorMsg(null);
    await trialForm.runSubmit(async () => {
      await api.grantNonPharmacyTrial(trialTarget.facility_id, {
        plan_code: trialDraft.plan_code,
        trial_days: Math.max(1, Number(trialDraft.trial_days) || 14),
      });
      notify(`Started ${trialDraft.trial_days}-day trial for ${trialTarget.facility_name}.`);
      setTrialTarget(null);
      trialForm.resetFormState();
      await loadData();
    });
  };

  const handleMigrateFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!migrateTarget) return;
    const ok = migrateForm.validateFields([
      { field: 'plan_code', value: migrateDraft.plan_code, required: true },
      { field: 'grace_period_days', value: migrateDraft.grace_period_days, required: true },
    ]);
    if (!ok) return;

    setErrorMsg(null);
    await migrateForm.runSubmit(async () => {
      await api.migrateNonPharmacySubscription(migrateTarget.facility_id, {
        plan_code: migrateDraft.plan_code,
        custom_practitioner_limit:
          migrateDraft.custom_practitioner_limit === '' ? null : Number(migrateDraft.custom_practitioner_limit),
        custom_branch_limit:
          migrateDraft.custom_branch_limit === '' ? null : Number(migrateDraft.custom_branch_limit),
        grace_period_days: Math.max(0, Number(migrateDraft.grace_period_days) || 7),
        apply_latest_plan_terms: migrateDraft.apply_latest_plan_terms,
      });
      notify(`Updated subscription configuration for ${migrateTarget.facility_name}.`);
      setMigrateTarget(null);
      migrateForm.resetFormState();
      await loadData();
    });
  };

  const handleSuspendFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    const ok = suspendForm.validateFields([
      { field: 'suspendReason', value: suspendReason, required: true },
    ]);
    if (!ok) return;

    setErrorMsg(null);
    await suspendForm.runSubmit(async () => {
      await api.suspendNonPharmacySubscription(
        suspendTarget.facility_id,
        suspendReason.trim() || 'Administrative suspension'
      );
      notify(`Suspended ${suspendTarget.facility_name}. Marketplace listing paused.`);
      setSuspendTarget(null);
      setSuspendReason('');
      suspendForm.resetFormState();
      await loadData();
    });
  };

  const handleReactivateFacility = async (sub: FacilitySubscription) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.reactivateNonPharmacySubscription(sub.facility_id, 30);
      notify(`Reactivated ${sub.facility_name} for 30 days.`);
      await loadData();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(msg);
      emitAppToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMarketplaceFees = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = feeEditForm.validateFields([
      {
        field: 'platform_sourced_fee_pct',
        value: feeForm.platform_sourced_fee_pct,
        required: true,
        custom: (v) => (Number(v) < 0 || Number(v) > 25 ? 'Enter a fee between 0% and 25%' : null),
      },
      {
        field: 'independent_booking_fee_pct',
        value: feeForm.independent_booking_fee_pct,
        required: true,
        custom: (v) => (Number(v) < 0 || Number(v) > 25 ? 'Enter a fee between 0% and 25%' : null),
      },
    ]);
    if (!ok) return;

    setErrorMsg(null);
    await feeEditForm.runSubmit(async () => {
      await api.updateMarketplaceFeePolicy({
        platform_sourced_fee_pct: Number(feeForm.platform_sourced_fee_pct),
        independent_booking_fee_pct: Number(feeForm.independent_booking_fee_pct),
        gateway_processing_note: feeForm.gateway_processing_note.trim(),
        vat_inclusive: feeForm.vat_inclusive,
      });
      notify('Updated AfyaConnect Marketplace Booking Fee policy.');
      await loadData();
    });
  };

  const handleDownloadCsvReport = () => {
    const rows = [
      [
        'Facility ID',
        'Facility Name',
        'Category',
        'Plan',
        'Cycle',
        'Status',
        'Recurring KES',
        'Practitioner Limit',
        'Branch Limit',
        'Renewal Date',
      ],
      ...subscriptions.map((s) => [
        s.facility_id,
        `"${s.facility_name.replace(/"/g, '""')}"`,
        s.facility_category,
        s.plan_name,
        s.billing_cycle,
        s.status,
        String(s.total_recurring_kes),
        String(s.custom_practitioner_limit ?? s.included_practitioners + s.extra_practitioner_seats),
        String(s.custom_branch_limit ?? s.included_branches + s.extra_branches),
        s.renewal_date.slice(0, 10),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `afyaconnect-non-pharmacy-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            SuperAdmin · Non-Pharmacy Subscription &amp; Billing Engine
          </p>
          <h2 className="text-xl font-bold text-slate-900 mt-0.5">
            Professional Facilities, Clinics &amp; Healthcare Networks
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Dedicated licensing, seat &amp; branch entitlements, M-Pesa/Bank reconciliation, and marketplace fees isolated from Pharmacy billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreatePlan}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Package</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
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

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Subscribed Facilities',
            value: String(summary.total_subscribed_facilities ?? subscriptions.length),
            sub: `${summary.active_count ?? 0} active · ${summary.trial_count ?? 0} free trial`,
          },
          {
            label: 'Monthly Recurring Revenue',
            value: `KES ${(summary.mrr_kes ?? 0).toLocaleString()}`,
            sub: 'Active non-pharmacy plans',
          },
          {
            label: 'Pending Verifications',
            value: String(summary.pending_verification_count ?? 0),
            sub: 'Awaiting M-Pesa / Bank audit',
          },
          {
            label: 'Verified Collected',
            value: `KES ${(summary.total_collected_kes ?? 0).toLocaleString()}`,
            sub: `${reports?.paid_invoices ?? 0} paid invoices`,
          },
          {
            label: 'Lifecycle Alerts',
            value: String(
              (summary.expiring_soon_count ?? 0) +
                (summary.expired_count ?? 0) +
                (summary.suspended_count ?? 0)
            ),
            sub: `${summary.expiring_soon_count ?? 0} expiring · ${summary.expired_count ?? 0} expired`,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{kpi.value}</p>
            <p className="text-xs text-slate-500 mt-1">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Segmented Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
        {([
          { id: 'packages', label: 'Packages & Pricing' },
          { id: 'features_addons', label: 'Features & Add-ons' },
          { id: 'facilities', label: `Subscribed Facilities (${subscriptions.length})` },
          {
            id: 'payments_queue',
            label: `Payment Verification (${payments.filter((p) => p.status === 'pending_verification').length})`,
          },
          { id: 'invoices_reports', label: 'Invoices & Reports' },
          { id: 'marketplace_fees', label: 'Marketplace Fees' },
        ] as Array<{ id: AdminSubTab; label: string }>).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PACKAGES & PRICING */}
      {activeTab === 'packages' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={`bg-white rounded-xl border p-5 flex flex-col justify-between space-y-4 ${
                  plan.flagship_recommended ? 'border-slate-900' : 'border-slate-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-slate-500">
                        {plan.flagship_recommended ? 'Flagship Recommended · ' : ''}
                        {plan.status === 'active' ? 'Active' : plan.status}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5">{plan.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditPlan(plan)}
                      className="px-2.5 py-1 border border-slate-200 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{plan.tagline}</p>

                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                      KES {plan.monthly_price_kes.toLocaleString()}
                      <span className="text-xs font-normal text-slate-500"> / mo</span>
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Quarterly: KES {plan.quarterly_price_kes.toLocaleString()} · Annual: KES{' '}
                      {plan.annual_price_kes.toLocaleString()}
                    </p>
                    {plan.is_custom_quoted && (
                      <p className="text-xs font-medium text-amber-700">
                        Custom-quoted enterprise limits &amp; SLA supported
                      </p>
                    )}
                    {plan.promo_discount_pct && plan.promo_discount_pct > 0 ? (
                      <p className="text-xs font-semibold text-emerald-700">
                        Promo active: {plan.promo_discount_pct}% off ({plan.promo_label || 'Limited offer'})
                      </p>
                    ) : null}
                  </div>

                  <div className="pt-2 border-t border-slate-100 text-xs space-y-1 text-slate-700 font-mono tabular-nums">
                    <p>Practitioners included: {plan.included_practitioners}</p>
                    <p>Branches included: {plan.included_branches}</p>
                    <p>Extra practitioner: KES {plan.extra_practitioner_fee_kes.toLocaleString()}/mo</p>
                    <p>Extra branch: KES {plan.extra_branch_fee_kes.toLocaleString()}/mo</p>
                    <p>
                      Trial:{' '}
                      {plan.code === 'individual_professional' ? `${plan.trial_days_default}d` : 'Not Eligible'} · Grace:{' '}
                      {plan.grace_period_days_default}d
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <p className="text-xs font-semibold text-slate-800">Included Capabilities</p>
                    <ul className="space-y-1 text-xs text-slate-600">
                      {(plan.feature_highlights || []).slice(0, 6).map((hl) => (
                        <li key={hl} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
                  <span>
                    Eligible: {plan.supported_categories.map((c) => CATEGORY_LABELS[c]).join(' · ')}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 flex items-center justify-between gap-3">
            <span>
              Grandfathering Policy: Editing a package updates pricing and limits for new subscriptions and future renewals only. Existing active subscribers retain their locked snapshot until next renewal or authorized migration.
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: FEATURES & ADD-ONS */}
      {activeTab === 'features_addons' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Granular Non-Pharmacy Feature Catalog</h3>
                <p className="text-xs text-slate-500">
                  Enable or disable features globally across non-pharmacy packages.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">{features.length} flags</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Feature</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">State</th>
                    <th className="py-2.5 px-4 text-right">Toggle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {features.map((f) => (
                    <tr key={f.key} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <p className="font-semibold text-slate-900">{f.name}</p>
                        <p className="text-slate-500">{f.description}</p>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600 capitalize">{f.category}</td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span className={f.is_active ? 'text-emerald-700' : 'text-rose-700'}>
                          {f.is_active ? 'Enabled' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleToggleFeatureFlag(f)}
                          className="px-3 py-1 border border-slate-300 rounded-md font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {f.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden self-start">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Configurable Add-On Catalog</h3>
              <p className="text-xs text-slate-500">Extra seats, branches, onboarding &amp; integrations.</p>
            </div>
            <div className="divide-y divide-slate-100">
              {addons.map((addon) => (
                <div key={addon.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{addon.name}</p>
                      <p className="text-slate-500">{addon.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddon(addon);
                        setAddonDraft({
                          unit_price_kes: String(addon.unit_price_kes),
                          unit_label: addon.unit_label,
                          description: addon.description,
                          is_active: addon.is_active,
                        });
                      }}
                      className="px-2.5 py-1 border border-slate-200 rounded-md font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                  <p className="font-mono tabular-nums font-bold text-slate-900">
                    {addon.billing_type === 'quotation'
                      ? 'Quotation-based'
                      : addon.unit_price_kes === 0
                        ? `Free (${addon.unit_label})`
                        : `KES ${addon.unit_price_kes.toLocaleString()} ${addon.unit_label}`}
                    {' · '}
                    <span className={addon.is_active ? 'text-emerald-700' : 'text-slate-400'}>
                      {addon.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUBSCRIBED FACILITIES */}
      {activeTab === 'facilities' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={facilitySearch}
                onChange={(e) => setFacilitySearch(e.target.value)}
                placeholder="Search facility name, plan, or ID..."
                className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={facilityCategoryFilter}
                onChange={(e) => setFacilityCategoryFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Facility Categories</option>
                <option value="individual">Individual Professional</option>
                <option value="professional_centre">Professional Centre</option>
                <option value="enterprise">Enterprise / Network</option>
              </select>
              <select
                value={facilityStatusFilter}
                onChange={(e) => setFacilityStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="FREE TRIAL">FREE TRIAL</option>
                <option value="PAYMENT VERIFICATION PENDING">PAYMENT VERIFICATION PENDING</option>
                <option value="EXPIRING SOON">EXPIRING SOON</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>

          {filteredSubscriptions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No non-pharmacy facility subscriptions match the selected filter.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    <th className="py-3 px-4">Facility</th>
                    <th className="py-3 px-4">Package &amp; Cycle</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Seats / Branches</th>
                    <th className="py-3 px-4">Recurring</th>
                    <th className="py-3 px-4">Renewal</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubscriptions.map((sub) => {
                    const ent = entitlementMap.get(sub.facility_id);
                    const seatsUsed = ent?.practitioners_used ?? 0;
                    const seatLimit = ent?.practitioners_limit ?? sub.included_practitioners + sub.extra_practitioner_seats;
                    const brUsed = ent?.branches_used ?? 1;
                    const brLimit = ent?.branches_limit ?? sub.included_branches + sub.extra_branches;
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{sub.facility_name}</p>
                          <p className="text-slate-500">
                            {CATEGORY_LABELS[sub.facility_category]} · <span className="font-mono">{sub.facility_id}</span>
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{sub.plan_name}</p>
                          <p className="text-slate-500 capitalize">
                            {sub.billing_cycle}
                            {sub.scheduled_downgrade ? ` · Downgrade queued (${sub.scheduled_downgrade.target_plan_name})` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p
                            className={`font-bold ${
                              sub.status === 'ACTIVE' || sub.status === 'FREE TRIAL'
                                ? 'text-emerald-700'
                                : sub.status === 'EXPIRING SOON' || sub.status === 'PAYMENT VERIFICATION PENDING'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                            }`}
                          >
                            {sub.status}
                          </p>
                          <p className="text-slate-500">
                            {sub.is_read_only_restricted
                              ? 'Read-only locked'
                              : sub.marketplace_visible
                                ? 'Marketplace visible'
                                : 'Hidden from marketplace'}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                          <p>
                            Seats: {seatsUsed} / {seatLimit}
                          </p>
                          <p className="text-slate-500">
                            Branches: {brUsed} / {brLimit}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900">
                          KES {sub.total_recurring_kes.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                          {sub.renewal_date.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {sub.plan_code === 'individual_professional' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTrialTarget(sub);
                                  setTrialDraft({ plan_code: 'individual_professional', trial_days: '14' });
                                }}
                                className="px-2.5 py-1 border border-slate-300 rounded-md font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Trial
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setMigrateTarget(sub);
                                setMigrateDraft({
                                  plan_code: sub.plan_code,
                                  custom_practitioner_limit:
                                    sub.custom_practitioner_limit !== null && sub.custom_practitioner_limit !== undefined
                                      ? String(sub.custom_practitioner_limit)
                                      : '',
                                  custom_branch_limit:
                                    sub.custom_branch_limit !== null && sub.custom_branch_limit !== undefined
                                      ? String(sub.custom_branch_limit)
                                      : '',
                                  grace_period_days: String(sub.grace_period_days ?? 7),
                                  apply_latest_plan_terms: true,
                                });
                              }}
                              className="px-2.5 py-1 border border-slate-300 rounded-md font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-3 h-3" />
                              <span>Configure</span>
                            </button>
                            {sub.status === 'SUSPENDED' || sub.status === 'EXPIRED' ? (
                              <button
                                type="button"
                                onClick={() => handleReactivateFacility(sub)}
                                className="px-2.5 py-1 bg-emerald-600 text-white rounded-md font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <PlayCircle className="w-3 h-3" />
                                <span>Reactivate</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendTarget(sub);
                                  setSuspendReason('');
                                }}
                                className="px-2.5 py-1 border border-rose-300 text-rose-700 rounded-md font-semibold hover:bg-rose-50 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <PauseCircle className="w-3 h-3" />
                                <span>Suspend</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PAYMENT & UPGRADE VERIFICATION QUEUE */}
      {activeTab === 'payments_queue' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Subscription Payment Verification Queue</h3>
                <p className="text-slate-500">
                  M-Pesa Paybill {paymentConfig?.mpesa_paybill?.paybill_number || '756756'} &amp; DTB Bank transfers. Paid upgrades never activate until verified here.
                </p>
              </div>
              <select
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Submissions ({payments.length})</option>
                <option value="pending_verification">
                  Pending Verification ({payments.filter((p) => p.status === 'pending_verification').length})
                </option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No subscription payment records found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-3 px-4">Facility</th>
                      <th className="py-3 px-4">Method &amp; Ref</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{pay.facility_name}</p>
                          <p className="text-slate-500">{pay.payer_name || pay.payer_phone || pay.facility_id}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono font-bold text-slate-900">{pay.transaction_reference}</p>
                          <p className="text-slate-500 uppercase">{pay.payment_method}</p>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-slate-900">
                          KES {pay.amount_paid_kes.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                          {pay.submitted_at.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-3 px-4 font-semibold">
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
                        <td className="py-3 px-4 text-right">
                          {pay.status === 'pending_verification' ? (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyTarget(pay);
                                setVerifyNotes('');
                              }}
                              className="px-3 py-1.5 bg-slate-900 text-white rounded-md font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Verify Reference
                            </button>
                          ) : (
                            <span className="text-slate-500">{pay.verified_by_name || 'Audited'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Plan Change, Add-On &amp; Downgrade Requests</h3>
            </div>
            {changeRequests.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No change requests recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-2.5 px-4">Facility</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">From → To</th>
                      <th className="py-2.5 px-4">Net Payable</th>
                      <th className="py-2.5 px-4">Effective</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {changeRequests.slice(0, 30).map((cr) => (
                      <tr key={cr.id}>
                        <td className="py-2.5 px-4 font-semibold text-slate-900">{cr.facility_name}</td>
                        <td className="py-2.5 px-4 uppercase text-slate-600">{cr.request_type.replace('_', ' ')}</td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {cr.current_plan_code} → {cr.target_plan_code} ({cr.target_billing_cycle})
                          {(cr.extra_practitioner_seats_delta > 0 || cr.extra_branches_delta > 0) &&
                            ` · +${cr.extra_practitioner_seats_delta} seats, +${cr.extra_branches_delta} branches`}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums font-bold text-slate-900">
                          KES {cr.total_due_kes.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                          {cr.effective_date.slice(0, 10)}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-slate-800">{cr.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: INVOICES & REPORTS */}
      {activeTab === 'invoices_reports' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Revenue &amp; Subscribers by Package</h3>
                <p className="text-xs text-slate-500">
                  Outstanding balance: KES {(reports?.outstanding_invoices_kes ?? 0).toLocaleString()} · Marketplace Fees Collected: KES {(reports?.total_marketplace_fees_kes ?? 0).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadCsvReport}
                className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV Report</span>
              </button>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                  <th className="py-2.5 px-4">Package</th>
                  <th className="py-2.5 px-4 text-right">Total Subscribers</th>
                  <th className="py-2.5 px-4 text-right">Active</th>
                  <th className="py-2.5 px-4 text-right">Free Trial</th>
                  <th className="py-2.5 px-4 text-right">MRR (KES)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(reports?.by_plan || []).map((row: any) => (
                  <tr key={row.plan_code}>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{row.plan_name}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.subscribers_count}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">{row.active_count}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.trial_count}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      KES {Number(row.mrr_kes || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Itemized Subscription Invoices ({invoices.length})</h3>
            </div>
            {invoices.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No subscription invoices issued yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-2.5 px-4">Invoice #</th>
                      <th className="py-2.5 px-4">Facility</th>
                      <th className="py-2.5 px-4">Plan &amp; Cycle</th>
                      <th className="py-2.5 px-4 text-right">Proration Credit</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">View</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.slice(0, 40).map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{inv.invoice_number}</td>
                        <td className="py-2.5 px-4 text-slate-800">{inv.facility_name}</td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {inv.notes || inv.billing_cycle} · <span className="capitalize">{inv.billing_cycle}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                          -KES {inv.discount_kes.toLocaleString()}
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
                          <button
                            type="button"
                            onClick={() => setInspectInvoice(inv)}
                            className="px-2.5 py-1 border border-slate-300 rounded-md font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Inspect</span>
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
      )}

      {/* TAB 6: MARKETPLACE FEES */}
      {activeTab === 'marketplace_fees' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            ref={feeEditForm.formRef}
            onSubmit={handleSaveMarketplaceFees}
            noValidate
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs self-start"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900">Marketplace Booking Commission Policy</h3>
              <p className="text-slate-500 mt-0.5">
                Configure commission on AfyaConnect marketplace consultation bookings (3%–5% recommended) versus 0% independent bookings.
              </p>
            </div>
            <FormBannerError message={feeEditForm.fieldErrors.form} />
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                AfyaConnect Marketplace Booking Fee (%)
              </label>
              <input
                type="number"
                name="platform_sourced_fee_pct"
                step="0.1"
                min="0"
                max="25"
                value={feeForm.platform_sourced_fee_pct}
                onChange={(e) => {
                  setFeeForm({ ...feeForm, platform_sourced_fee_pct: e.target.value });
                  feeEditForm.clearFieldError('platform_sourced_fee_pct');
                }}
                className={getInputErrorClass(
                  feeEditForm.fieldErrors.platform_sourced_fee_pct,
                  'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              />
              <FormFieldError message={feeEditForm.fieldErrors.platform_sourced_fee_pct} />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">
                Independent / Direct Facility Booking Fee (%)
              </label>
              <input
                type="number"
                name="independent_booking_fee_pct"
                step="0.1"
                min="0"
                max="25"
                value={feeForm.independent_booking_fee_pct}
                onChange={(e) => {
                  setFeeForm({ ...feeForm, independent_booking_fee_pct: e.target.value });
                  feeEditForm.clearFieldError('independent_booking_fee_pct');
                }}
                className={getInputErrorClass(
                  feeEditForm.fieldErrors.independent_booking_fee_pct,
                  'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              />
              <FormFieldError message={feeEditForm.fieldErrors.independent_booking_fee_pct} />
            </div>
            <div>
              <label className="block font-semibold text-slate-800 mb-1">Gateway Processing Note</label>
              <textarea
                rows={2}
                value={feeForm.gateway_processing_note}
                onChange={(e) => setFeeForm({ ...feeForm, gateway_processing_note: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={feeForm.vat_inclusive}
                onChange={(e) => setFeeForm({ ...feeForm, vat_inclusive: e.target.checked })}
              />
              <span>Fee is VAT-inclusive</span>
            </label>
            <div className="w-full [&>div]:items-stretch">
              <FormSubmitButton
                isSubmitting={feeEditForm.isSubmitting}
                isSlow={feeEditForm.isSlow}
                label="Save Marketplace Fee Policy"
                loadingLabel="Saving..."
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
              />
            </div>
            {feeConfig?.updated_at && (
              <p className="text-[11px] text-slate-400">
                Last updated {feeConfig.updated_at.slice(0, 16).replace('T', ' ')} by {feeConfig.updated_by_name || 'SuperAdmin'}
              </p>
            )}
          </form>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Marketplace Fee Audit Ledger</h3>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {feeAudits.length} record(s)
              </span>
            </div>
            {feeAudits.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No paid consultation marketplace fee records logged yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                      <th className="py-2.5 px-4">Appointment</th>
                      <th className="py-2.5 px-4">Source</th>
                      <th className="py-2.5 px-4 text-right">Gross (KES)</th>
                      <th className="py-2.5 px-4 text-right">Rate</th>
                      <th className="py-2.5 px-4 text-right">Platform Fee</th>
                      <th className="py-2.5 px-4 text-right">Facility Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {feeAudits.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 px-4 font-mono text-slate-800">{a.appointment_id}</td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {a.booking_source === 'independent_direct' ? 'Independent Direct' : 'AfyaConnect Marketplace'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {a.gross_amount_kes.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">{a.fee_pct_applied}%</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                          {a.platform_fee_kes.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                          {a.net_facility_kes.toLocaleString()}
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

      {/* MODAL: CREATE / EDIT PACKAGE */}
      {(creatingPlan || editingPlan) && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {creatingPlan ? 'Create Non-Pharmacy Subscription Package' : `Edit Package · ${editingPlan?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  planForm.resetFormState();
                  setCreatingPlan(false);
                  setEditingPlan(null);
                }}
                className="text-slate-500 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={planForm.formRef} onSubmit={handleSavePlan} noValidate className="space-y-4">
              <FormBannerError message={planForm.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Package Code *</label>
                  <input
                    name="code"
                    disabled={!creatingPlan}
                    value={planDraft.code || ''}
                    onChange={(e) => {
                      setPlanDraft({ ...planDraft, code: e.target.value });
                      planForm.clearFieldError('code');
                    }}
                    placeholder="e.g. wellness_enterprise"
                    className={getInputErrorClass(
                      planForm.fieldErrors.code,
                      'w-full px-3 py-2 border rounded-lg font-mono disabled:bg-slate-100 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={planForm.fieldErrors.code} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Package Name *</label>
                  <input
                    name="name"
                    value={planDraft.name || ''}
                    onChange={(e) => {
                      setPlanDraft({ ...planDraft, name: e.target.value });
                      planForm.clearFieldError('name');
                    }}
                    className={getInputErrorClass(planForm.fieldErrors.name)}
                  />
                  <FormFieldError message={planForm.fieldErrors.name} />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Tagline</label>
                  <input
                    value={planDraft.tagline || ''}
                    onChange={(e) => setPlanDraft({ ...planDraft, tagline: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Monthly Price (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={planDraft.monthly_price_kes ?? 0}
                    onChange={(e) => setPlanDraft({ ...planDraft, monthly_price_kes: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Quarterly Price (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={planDraft.quarterly_price_kes ?? 0}
                    onChange={(e) => setPlanDraft({ ...planDraft, quarterly_price_kes: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Annual Price (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={planDraft.annual_price_kes ?? 0}
                    onChange={(e) => setPlanDraft({ ...planDraft, annual_price_kes: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Package Status</label>
                  <select
                    value={planDraft.status || 'active'}
                    onChange={(e) => setPlanDraft({ ...planDraft, status: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Included Practitioners</label>
                  <input
                    type="number"
                    min="1"
                    value={planDraft.included_practitioners ?? 1}
                    onChange={(e) =>
                      setPlanDraft({ ...planDraft, included_practitioners: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Included Branches</label>
                  <input
                    type="number"
                    min="1"
                    value={planDraft.included_branches ?? 1}
                    onChange={(e) => setPlanDraft({ ...planDraft, included_branches: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Extra Practitioner Fee (KES/mo)</label>
                  <input
                    type="number"
                    min="0"
                    value={planDraft.extra_practitioner_fee_kes ?? 500}
                    onChange={(e) =>
                      setPlanDraft({ ...planDraft, extra_practitioner_fee_kes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Extra Branch Fee (KES/mo)</label>
                  <input
                    type="number"
                    min="0"
                    value={planDraft.extra_branch_fee_kes ?? 1000}
                    onChange={(e) =>
                      setPlanDraft({ ...planDraft, extra_branch_fee_kes: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Default Trial Days</label>
                  <input
                    type="number"
                    min="0"
                    disabled={editingPlan?.code !== 'individual_professional'}
                    value={editingPlan?.code === 'individual_professional' ? (planDraft.trial_days_default ?? 14) : 0}
                    onChange={(e) => setPlanDraft({ ...planDraft, trial_days_default: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-100 disabled:text-slate-500"
                  />
                  {editingPlan?.code !== 'individual_professional' && (
                    <p className="text-[10px] text-slate-500 mt-1">Free trial applies only to the Individual plan.</p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold mb-1">Grace Period Days</label>
                  <input
                    type="number"
                    min="0"
                    value={planDraft.grace_period_days_default ?? 7}
                    onChange={(e) =>
                      setPlanDraft({ ...planDraft, grace_period_days_default: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Promo Discount (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    value={planDraft.promo_discount_pct ?? 0}
                    onChange={(e) => setPlanDraft({ ...planDraft, promo_discount_pct: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Promo Label</label>
                  <input
                    value={planDraft.promo_label || ''}
                    onChange={(e) => setPlanDraft({ ...planDraft, promo_label: e.target.value })}
                    placeholder="e.g. Launch Discount"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(planDraft.flagship_recommended)}
                    onChange={(e) => setPlanDraft({ ...planDraft, flagship_recommended: e.target.checked })}
                  />
                  <span>Mark as Flagship Recommended</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(planDraft.is_custom_quoted)}
                    onChange={(e) => setPlanDraft({ ...planDraft, is_custom_quoted: e.target.checked })}
                  />
                  <span>Custom-quoted Enterprise Package</span>
                </label>
              </div>

              <div>
                <p className="font-semibold mb-2">Included Feature Entitlements</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-slate-50">
                  {features.map((f) => {
                    const checked = Boolean((planDraft.features || {})[f.key]);
                    return (
                      <label key={f.key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setPlanDraft({
                              ...planDraft,
                              features: { ...(planDraft.features || {}), [f.key]: e.target.checked },
                            })
                          }
                        />
                        <span className="truncate" title={f.name}>
                          {f.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    planForm.resetFormState();
                    setCreatingPlan(false);
                    setEditingPlan(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={planForm.isSubmitting}
                  isSlow={planForm.isSlow}
                  label={creatingPlan ? 'Create Package' : 'Save Changes'}
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT ADDON */}
      {editingAddon && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Edit Add-On · {editingAddon.name}</h3>
              <button
                type="button"
                onClick={() => {
                  addonForm.resetFormState();
                  setEditingAddon(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={addonForm.formRef} onSubmit={handleSaveAddon} noValidate className="space-y-3">
              <FormBannerError message={addonForm.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Unit Price (KES)</label>
                <input
                  type="number"
                  name="unit_price_kes"
                  min="0"
                  value={addonDraft.unit_price_kes}
                  onChange={(e) => {
                    setAddonDraft({ ...addonDraft, unit_price_kes: e.target.value });
                    addonForm.clearFieldError('unit_price_kes');
                  }}
                  className={getInputErrorClass(
                    addonForm.fieldErrors.unit_price_kes,
                    'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={addonForm.fieldErrors.unit_price_kes} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Unit Label</label>
                <input
                  name="unit_label"
                  value={addonDraft.unit_label}
                  onChange={(e) => {
                    setAddonDraft({ ...addonDraft, unit_label: e.target.value });
                    addonForm.clearFieldError('unit_label');
                  }}
                  className={getInputErrorClass(addonForm.fieldErrors.unit_label)}
                />
                <FormFieldError message={addonForm.fieldErrors.unit_label} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={addonDraft.description}
                  onChange={(e) => setAddonDraft({ ...addonDraft, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addonDraft.is_active}
                  onChange={(e) => setAddonDraft({ ...addonDraft, is_active: e.target.checked })}
                />
                <span>Add-on available for purchase</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    addonForm.resetFormState();
                    setEditingAddon(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={addonForm.isSubmitting}
                  isSlow={addonForm.isSlow}
                  label="Save Add-On"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VERIFY PAYMENT */}
      {verifyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Verify Subscription Payment</h3>
              <button type="button" onClick={() => setVerifyTarget(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <div className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <p className="font-bold text-slate-900">{verifyTarget.facility_name}</p>
              <p className="font-mono text-slate-700">
                Ref: {verifyTarget.transaction_reference} ({verifyTarget.payment_method.toUpperCase()})
              </p>
              <p className="font-mono font-bold text-slate-900">
                Amount: KES {verifyTarget.amount_paid_kes.toLocaleString()}
              </p>
              {verifyTarget.evidence_notes && (
                <p className="text-slate-600">Notes: {verifyTarget.evidence_notes}</p>
              )}
            </div>
            <div>
              <label className="block font-semibold mb-1">Verification / Rejection Notes</label>
              <textarea
                rows={2}
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Confirm M-Pesa statement match or explain rejection reason..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleVerifyPayment('reject')}
                className="px-3.5 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Payment</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleVerifyPayment('approve')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Approve &amp; Activate</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GRANT TRIAL */}
      {trialTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Start Free Trial · {trialTarget.facility_name}</h3>
              <button
                type="button"
                onClick={() => {
                  trialForm.resetFormState();
                  setTrialTarget(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={trialForm.formRef} onSubmit={handleGrantTrial} noValidate className="space-y-3">
              <FormBannerError message={trialForm.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Trial Package</label>
                <select
                  name="plan_code"
                  value={trialDraft.plan_code}
                  onChange={(e) => {
                    setTrialDraft({ ...trialDraft, plan_code: e.target.value });
                    trialForm.clearFieldError('plan_code');
                  }}
                  className={getInputErrorClass(
                    trialForm.fieldErrors.plan_code,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  {plans
                    .filter((p) => p.code === 'individual_professional')
                    .map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                </select>
                <FormFieldError message={trialForm.fieldErrors.plan_code} />
                <p className="text-[10px] text-slate-500 mt-1">
                  Free trial applies exclusively to the Individual Professional plan.
                </p>
              </div>
              <div>
                <label className="block font-semibold mb-1">Trial Duration (Days)</label>
                <input
                  type="number"
                  name="trial_days"
                  min="1"
                  max="90"
                  value={trialDraft.trial_days}
                  onChange={(e) => {
                    setTrialDraft({ ...trialDraft, trial_days: e.target.value });
                    trialForm.clearFieldError('trial_days');
                  }}
                  className={getInputErrorClass(
                    trialForm.fieldErrors.trial_days,
                    'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={trialForm.fieldErrors.trial_days} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    trialForm.resetFormState();
                    setTrialTarget(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={trialForm.isSubmitting}
                  isSlow={trialForm.isSlow}
                  label="Activate Trial"
                  loadingLabel="Activating..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MIGRATE / OVERRIDE LIMITS */}
      {migrateTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Configure Subscription · {migrateTarget.facility_name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  migrateForm.resetFormState();
                  setMigrateTarget(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={migrateForm.formRef} onSubmit={handleMigrateFacility} noValidate className="space-y-3">
              <FormBannerError message={migrateForm.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Assigned Package</label>
                <select
                  name="plan_code"
                  value={migrateDraft.plan_code}
                  onChange={(e) => {
                    setMigrateDraft({ ...migrateDraft, plan_code: e.target.value });
                    migrateForm.clearFieldError('plan_code');
                  }}
                  className={getInputErrorClass(
                    migrateForm.fieldErrors.plan_code,
                    'w-full px-3 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} (KES {p.monthly_price_kes.toLocaleString()}/mo)
                    </option>
                  ))}
                </select>
                <FormFieldError message={migrateForm.fieldErrors.plan_code} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Custom Practitioner Limit</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Default"
                    value={migrateDraft.custom_practitioner_limit}
                    onChange={(e) =>
                      setMigrateDraft({ ...migrateDraft, custom_practitioner_limit: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Custom Branch Limit</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Default"
                    value={migrateDraft.custom_branch_limit}
                    onChange={(e) => setMigrateDraft({ ...migrateDraft, custom_branch_limit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Grace Period (Days)</label>
                <input
                  type="number"
                  name="grace_period_days"
                  min="0"
                  value={migrateDraft.grace_period_days}
                  onChange={(e) => {
                    setMigrateDraft({ ...migrateDraft, grace_period_days: e.target.value });
                    migrateForm.clearFieldError('grace_period_days');
                  }}
                  className={getInputErrorClass(
                    migrateForm.fieldErrors.grace_period_days,
                    'w-full px-3 py-2 border rounded-lg font-mono tabular-nums focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={migrateForm.fieldErrors.grace_period_days} />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={migrateDraft.apply_latest_plan_terms}
                  onChange={(e) => setMigrateDraft({ ...migrateDraft, apply_latest_plan_terms: e.target.checked })}
                />
                <span>Sync package snapshot to latest terms</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    migrateForm.resetFormState();
                    setMigrateTarget(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={migrateForm.isSubmitting}
                  isSlow={migrateForm.isSlow}
                  label="Save Configuration"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUSPEND SUBSCRIPTION */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Suspend Subscription · {suspendTarget.facility_name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  suspendForm.resetFormState();
                  setSuspendTarget(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            <form ref={suspendForm.formRef} onSubmit={handleSuspendFacility} noValidate className="space-y-3">
              <FormBannerError message={suspendForm.fieldErrors.form} />
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Suspending places the facility into read-only mode and hides its profiles from public marketplace discovery while preserving all historical data.
                </span>
              </div>
              <div>
                <label className="block font-semibold mb-1">Suspension Reason *</label>
                <textarea
                  name="suspendReason"
                  rows={2}
                  value={suspendReason}
                  onChange={(e) => {
                    setSuspendReason(e.target.value);
                    suspendForm.clearFieldError('suspendReason');
                  }}
                  placeholder="e.g. Overdue balance after grace window / regulatory review..."
                  className={getInputErrorClass(suspendForm.fieldErrors.suspendReason)}
                />
                <FormFieldError message={suspendForm.fieldErrors.suspendReason} />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    suspendForm.resetFormState();
                    setSuspendTarget(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={suspendForm.isSubmitting}
                  isSlow={suspendForm.isSlow}
                  label="Confirm Suspension"
                  loadingLabel="Suspending..."
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INSPECT INVOICE */}
      {inspectInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="font-mono font-bold text-slate-900">{inspectInvoice.invoice_number}</p>
                <p className="text-slate-500">{inspectInvoice.facility_name}</p>
              </div>
              <button type="button" onClick={() => setInspectInvoice(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <div className="space-y-2 border border-slate-200 rounded-lg p-3">
              {inspectInvoice.items.map((li, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3">
                  <span>
                    {li.description} (x{li.quantity})
                  </span>
                  <span className="font-mono tabular-nums font-semibold">
                    KES {li.total_kes.toLocaleString()}
                  </span>
                </div>
              ))}
              {inspectInvoice.discount_kes > 0 && (
                <div className="flex items-center justify-between text-emerald-700 pt-1 border-t border-slate-100">
                  <span>Discounts / Prorated Credit</span>
                  <span className="font-mono tabular-nums">-KES {inspectInvoice.discount_kes.toLocaleString()}</span>
                </div>
              )}
              <div className="flex items-center justify-between font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total ({inspectInvoice.status})</span>
                <span className="font-mono tabular-nums">KES {inspectInvoice.total_kes.toLocaleString()}</span>
              </div>
            </div>
            {auditLogs.filter((l) => l.facility_id === inspectInvoice.facility_id).length > 0 && (
              <div className="text-[11px] text-slate-500">
                Issued {inspectInvoice.created_at.slice(0, 10)} · Balance due: KES{' '}
                {inspectInvoice.balance_due_kes.toLocaleString()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
