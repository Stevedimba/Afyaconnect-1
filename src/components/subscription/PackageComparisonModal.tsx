import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  Minus,
  Sparkles,
  Zap,
  ArrowRight,
  ShieldCheck,
  Building2,
  CreditCard,
  Copy,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import { SubscriptionTier, PackageDefinition } from '../../types';
import { api } from '../../services/api';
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

interface PackageComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPlan?: SubscriptionTier;
  pharmacyId?: string;
  onPlanChanged?: (newPlan: SubscriptionTier) => void;
}

export const PackageComparisonModal: React.FC<PackageComparisonModalProps> = ({
  isOpen,
  onClose,
  currentPlan = 'standard',
  pharmacyId = '',
  onPlanChanged,
}) => {
  const [updating, setUpdating] = useState<string | null>(null);
  const [packages, setPackages] = useState<Record<string, PackageDefinition> | null>(null);

  // Upgrade Payment Submission State
  const [selectedUpgradePlan, setSelectedUpgradePlan] = useState<SubscriptionTier | null>(null);
  const [upgradeBillingCycle, setUpgradeBillingCycle] = useState<'monthly' | 'quarterly' | 'annual'>('monthly');
  const [upgradePaymentMethod, setUpgradePaymentMethod] = useState<'SASAPAY_MPESA' | 'BANK_TRANSFER'>('SASAPAY_MPESA');
  const [upgradeTxRef, setUpgradeTxRef] = useState<string>('');
  const [upgradeTxDate, setUpgradeTxDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [upgradePayerPhone, setUpgradePayerPhone] = useState<string>('');
  const [upgradePayerName, setUpgradePayerName] = useState<string>('');
  const [pendingDowngradePlan, setPendingDowngradePlan] = useState<SubscriptionTier | null>(null);
  const [modalNotice, setModalNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const upgradeFormHook = useCreateForm<'upgradeTxRef' | 'upgradePayerPhone'>();

  useEffect(() => {
    let active = true;
    if (isOpen) {
      api.getSubscriptionPackages()
        .then((res) => {
          if (active && res && res.packages) {
            setPackages(res.packages);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const getCostForPlan = (plan: SubscriptionTier, cycle: 'monthly' | 'quarterly' | 'annual') => {
    const pkg = packages?.[plan];
    const baseMonthly = pkg?.monthly_price_kes || (plan === 'premium' ? 7500 : plan === 'standard' ? 3500 : 1500);
    if (cycle === 'annual') return pkg?.annual_price_kes || Math.round(baseMonthly * 12 * 0.85);
    if (cycle === 'quarterly') return pkg?.quarterly_price_kes || Math.round(baseMonthly * 3 * 0.95);
    return baseMonthly;
  };

  const basicMonthly = packages?.basic ? `KES ${packages.basic.monthly_price_kes.toLocaleString()}` : 'KES 1,500';
  const standardMonthly = packages?.standard ? `KES ${packages.standard.monthly_price_kes.toLocaleString()}` : 'KES 3,500';
  const premiumMonthly = packages?.premium ? `KES ${packages.premium.monthly_price_kes.toLocaleString()}` : 'KES 7,500';

  const basicAnnual = packages?.basic ? `KES ${(packages.basic.annual_price_kes || packages.basic.monthly_price_kes * 10).toLocaleString()} / yr` : 'KES 15,000 / yr';
  const standardAnnual = packages?.standard ? `KES ${(packages.standard.annual_price_kes || packages.standard.monthly_price_kes * 10).toLocaleString()} / yr` : 'KES 35,000 / yr';
  const premiumAnnual = packages?.premium ? `KES ${(packages.premium.annual_price_kes || packages.premium.monthly_price_kes * 10).toLocaleString()} / yr` : 'KES 75,000 / yr';

  const basicSeats = packages?.basic?.limits ? `${packages.basic.limits.max_staff_users} Users` : '3 Users';
  const standardSeats = packages?.standard?.limits ? `${packages.standard.limits.max_staff_users} Users` : '10 Users';
  const premiumSeats = packages?.premium?.limits ? `${packages.premium.limits.max_staff_users} Users (Fair Use)` : 'Unlimited (Fair Use)';

  const basicBranches = packages?.basic?.limits ? `${packages.basic.limits.max_branches} Branch` : '1 Branch';
  const standardBranches = packages?.standard?.limits ? `${packages.standard.limits.max_branches} Branch` : '1 Branch';
  const premiumBranches = packages?.premium?.limits ? `Multiple Branches (${packages.premium.limits.max_branches}+)` : 'Multiple Branches (10+)';

  const basicPatients = packages?.basic?.limits ? `${packages.basic.limits.max_patient_records.toLocaleString()} Patients` : '1,000 Patients';
  const standardPatients = packages?.standard?.limits ? `${packages.standard.limits.max_patient_records.toLocaleString()} Patients` : '5,000 Patients';
  const premiumPatients = packages?.premium?.limits ? `${packages.premium.limits.max_patient_records.toLocaleString()}+ Patients` : '25,000+ Patients';

  const handleSelectPlan = async (plan: SubscriptionTier) => {
    setModalNotice(null);
    if (plan === currentPlan) {
      const msg = `Your pharmacy is already on the AfyaCare ${plan.toUpperCase()} package.`;
      setModalNotice({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
      return;
    }

    const isDowngrade = (currentPlan === 'premium' && plan !== 'premium') || (currentPlan === 'standard' && plan === 'basic');

    if (isDowngrade) {
      setPendingDowngradePlan(plan);
    } else {
      setPendingDowngradePlan(null);
      upgradeFormHook.resetFormState();
      setSelectedUpgradePlan(plan);
    }
  };

  const handleConfirmDowngrade = async () => {
    if (!pendingDowngradePlan) return;
    const plan = pendingDowngradePlan;
    setModalNotice(null);
    try {
      setUpdating(plan);
      const res = await api.requestSubscriptionDowngrade(pharmacyId, {
        target_plan: plan,
        reason: 'Requested via package comparison modal',
      });
      emitAppToast(res.message || `Downgrade to AfyaCare ${plan.toUpperCase()} successfully scheduled.`, 'success');
      setPendingDowngradePlan(null);
      if (onPlanChanged) onPlanChanged(plan);
      onClose();
    } catch (e: any) {
      const msg = sanitizeFriendlyErrorMessage(e?.message);
      setModalNotice({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    } finally {
      setUpdating(null);
    }
  };

  const handleExecuteUpgradePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUpgradePlan) return;

    const valid = upgradeFormHook.validateFields([
      { field: 'upgradeTxRef', value: upgradeTxRef, required: true },
      { field: 'upgradePayerPhone', value: upgradePayerPhone, type: 'phone' },
    ]);
    if (!valid) return;

    const cost = getCostForPlan(selectedUpgradePlan, upgradeBillingCycle);

    await upgradeFormHook.runSubmit(async () => {
      const res = await api.requestSubscriptionUpgrade(pharmacyId, {
        target_plan: selectedUpgradePlan,
        billing_cycle: upgradeBillingCycle,
        payment_method: upgradePaymentMethod,
        transaction_reference: upgradeTxRef.trim().toUpperCase(),
        transaction_date: upgradeTxDate,
        amount_paid: cost,
        payer_phone: upgradePayerPhone.trim() || undefined,
        payer_name: upgradePayerName.trim() || undefined,
      });

      emitAppToast(
        res.message || `Upgrade request to AfyaCare ${selectedUpgradePlan.toUpperCase()} submitted for review!`,
        'success'
      );
      setUpgradeTxRef('');
      setUpgradePayerPhone('');
      upgradeFormHook.resetFormState();
      if (onPlanChanged) onPlanChanged(selectedUpgradePlan);
      onClose();
    });
  };

  const rows: {
    category: string;
    features: {
      name: string;
      basic: string | boolean;
      standard: string | boolean;
      premium: string | boolean;
      hint?: string;
    }[];
  }[] = [
    {
      category: 'Commercial Plan & Scope',
      features: [
        { name: 'Monthly Fee', basic: basicMonthly, standard: standardMonthly, premium: premiumMonthly },
        { name: 'Annual Rate (2 Mos Free)', basic: basicAnnual, standard: standardAnnual, premium: premiumAnnual },
        { name: 'Staff User Seats', basic: basicSeats, standard: standardSeats, premium: premiumSeats },
        { name: 'Pharmacy Branches', basic: basicBranches, standard: standardBranches, premium: premiumBranches },
        { name: 'Patient Record Capacity', basic: basicPatients, standard: standardPatients, premium: premiumPatients },
      ],
    },
    {
      category: 'Core Pharmacy Operations',
      features: [
        { name: 'Point of Sale (POS) & Receipting', basic: true, standard: true, premium: true },
        { name: 'Inventory & Stock Management', basic: true, standard: true, premium: true },
        { name: 'FEFO Batch & Expiry Tracking', basic: true, standard: true, premium: true },
        { name: 'Suppliers & Purchase Orders', basic: true, standard: true, premium: true },
        { name: 'Compliance Audit Trail', basic: true, standard: true, premium: true },
      ],
    },
    {
      category: 'Patient CRM & Care Continuity',
      features: [
        { name: 'Patient CRM & Tags', basic: 'Basic Only', standard: true, premium: true },
        { name: 'Patient Cohort Segmentation', basic: false, standard: true, premium: true },
        { name: 'Interaction Timeline & Clinical Notes', basic: false, standard: true, premium: true },
        { name: 'Patient Reactivation Engine', basic: false, standard: true, premium: true },
      ],
    },
    {
      category: 'Chronic Care & Refill Management',
      features: [
        { name: 'Chronic-Disease Registry', basic: false, standard: true, premium: true },
        { name: 'Automated Refill Prediction Queue', basic: false, standard: true, premium: true },
        { name: 'Missed-Refill & Therapy Due Alerts', basic: false, standard: true, premium: true },
        { name: 'Medication Adherence Scoring', basic: false, standard: true, premium: true },
        { name: 'Risk Stratification & Clinical Escalation', basic: false, standard: false, premium: true },
      ],
    },
    {
      category: 'Omni-Channel Patient Communication',
      features: [
        { name: 'SMS Transactional Messaging', basic: '500 included', standard: '2,500 included', premium: '10,000 included' },
        { name: 'WhatsApp Cloud Messaging', basic: false, standard: '1,000 included', premium: '5,000 included' },
        { name: 'Voice Calls & Automated IVR', basic: false, standard: 'Add-on', premium: '200 Min included' },
        { name: 'Scheduled Reminders (D-7, D-3, D0)', basic: false, standard: true, premium: true },
        { name: 'Provider Failover & Health Routing', basic: false, standard: true, premium: true },
      ],
    },
    {
      category: 'Analytics, Multi-Branch & Integrations',
      features: [
        { name: 'Business & Retention Analytics', basic: 'Basic Sales', standard: true, premium: true },
        { name: 'Executive Dashboard & LTV', basic: false, standard: false, premium: true },
        { name: 'Multi-Branch Central Operations', basic: false, standard: false, premium: true },
        { name: 'Cross-Branch Stock Visibility', basic: false, standard: false, premium: true },
        { name: 'SHA / Insurance Claims Reconciliation', basic: false, standard: false, premium: true },
        { name: 'Developer REST APIs & Webhooks', basic: false, standard: false, premium: true },
        { name: 'Dedicated Onboarding & 24/7 SLA', basic: 'Standard Support', standard: 'Priority Email', premium: '24/7 Dedicated Pharmacist Support' },
      ],
    },
  ];

  const renderBadge = (val: string | boolean) => {
    if (val === true) {
      return (
        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[11px]">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Included</span>
        </span>
      );
    }
    if (val === false) {
      return (
        <span className="inline-flex items-center gap-1 text-slate-400 text-[11px]">
          <Minus className="w-3.5 h-3.5 text-slate-300" />
          <span>Not Available</span>
        </span>
      );
    }
    return (
      <span className="font-semibold text-slate-800 text-[11px] font-mono">
        {val}
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 shadow-2xl w-full flex flex-col text-slate-800 animate-in fade-in zoom-in-95 duration-150 my-auto rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="min-w-0 pr-2">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                Official Commercial Matrix
              </span>
              <span className="text-xs text-slate-400">
                Current Package: <strong className="text-white uppercase font-mono">{currentPlan}</strong>
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">AfyaCare Commercial Packages &amp; Feature Entitlements</h2>
            <p className="text-xs text-slate-300 mt-0.5 hidden sm:block">
              One shared platform architecture. Select the package that matches your pharmacy scale.
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 sm:p-2.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SuperAdmin Approval & Verification Banner */}
        <div className="px-4 sm:px-6 py-2.5 bg-amber-50/80 border-b border-amber-200 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Verified Billing &amp; Upgrade Workflow:</strong> Upgrades require external payment via official M-Pesa Paybill or Bank Transfer. Package activation requires explicit Super Admin payment verification.
            </span>
          </div>
          <span className="self-start sm:self-auto text-[10px] font-mono font-bold uppercase bg-amber-200/80 px-2 py-0.5 rounded text-amber-900 shrink-0">
            Manual Verification
          </span>
        </div>

        {/* Modal Notice & Pending Downgrade Inline Confirmation */}
        {modalNotice && (
          <div className="px-4 sm:px-6 pt-3 shrink-0">
            <FormBannerError message={modalNotice.message} />
          </div>
        )}

        {pendingDowngradePlan && (
          <div className="px-4 sm:px-6 py-3 bg-blue-50 border-b border-blue-200 text-xs text-blue-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
            <div>
              <strong>Schedule downgrade to AfyaCare {pendingDowngradePlan.toUpperCase()}?</strong>{' '}
              Your current features and limits remain 100% active until your current billing cycle expires.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPendingDowngradePlan(null)}
                className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updating !== null}
                onClick={handleConfirmDowngrade}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
              >
                {updating ? 'Scheduling...' : 'Confirm Scheduled Downgrade'}
              </button>
            </div>
          </div>
        )}

        {/* Selected Upgrade Plan Payment Form Modal/Drawer */}
        {selectedUpgradePlan && (
          <div className="p-4 sm:p-6 bg-emerald-50/70 border-b border-emerald-200 shrink-0 animate-in fade-in">
            <form ref={upgradeFormHook.formRef} noValidate onSubmit={handleExecuteUpgradePayment} className="space-y-4 max-w-2xl mx-auto">
              <FormBannerError message={upgradeFormHook.fieldErrors.form} />
              <div className="flex items-center justify-between border-b border-emerald-200 pb-3">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-emerald-700" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Submit Upgrade Payment for AfyaCare {selectedUpgradePlan.toUpperCase()}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    upgradeFormHook.resetFormState();
                    setSelectedUpgradePlan(null);
                  }}
                  className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Billing Cycle Selector */}
              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5">
                  Select Billing Cycle:
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setUpgradeBillingCycle('monthly')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      upgradeBillingCycle === 'monthly'
                        ? 'border-emerald-600 bg-white font-bold text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <div>Monthly</div>
                    <div className="font-mono text-xs font-bold text-emerald-700 mt-0.5">
                      KES {getCostForPlan(selectedUpgradePlan, 'monthly').toLocaleString()}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUpgradeBillingCycle('quarterly')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer relative ${
                      upgradeBillingCycle === 'quarterly'
                        ? 'border-emerald-600 bg-white font-bold text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span className="absolute -top-2 right-2 px-1.5 py-0.2 text-[9px] font-bold bg-amber-500 text-white rounded-full">
                      5% OFF
                    </span>
                    <div>Quarterly</div>
                    <div className="font-mono text-xs font-bold text-emerald-700 mt-0.5">
                      KES {getCostForPlan(selectedUpgradePlan, 'quarterly').toLocaleString()}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUpgradeBillingCycle('annual')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer relative ${
                      upgradeBillingCycle === 'annual'
                        ? 'border-emerald-600 bg-white font-bold text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <span className="absolute -top-2 right-2 px-1.5 py-0.2 text-[9px] font-bold bg-emerald-600 text-white rounded-full">
                      15% OFF
                    </span>
                    <div>Annual</div>
                    <div className="font-mono text-xs font-bold text-emerald-700 mt-0.5">
                      KES {getCostForPlan(selectedUpgradePlan, 'annual').toLocaleString()}
                    </div>
                  </button>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block text-slate-700 font-bold text-xs mb-1.5">
                  Payment Channel:
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setUpgradePaymentMethod('SASAPAY_MPESA')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      upgradePaymentMethod === 'SASAPAY_MPESA'
                        ? 'border-emerald-600 bg-white font-bold text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="text-[10px] uppercase font-bold text-emerald-700">Mobile Money</div>
                    <div>M-Pesa Paybill (Powered by SasaPay)</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUpgradePaymentMethod('BANK_TRANSFER')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      upgradePaymentMethod === 'BANK_TRANSFER'
                        ? 'border-emerald-600 bg-white font-bold text-emerald-950 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    <div className="text-[10px] uppercase font-bold text-emerald-700">Bank Transfer</div>
                    <div>Diamond Trust Bank (DTB)</div>
                  </button>
                </div>
              </div>

              {/* Official Payment Coordinates */}
              {upgradePaymentMethod === 'SASAPAY_MPESA' ? (
                <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Paybill (Business No):</span>
                    <span className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      756756
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText('756756')}
                        className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        title="Copy"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Account No:</span>
                    <span className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      500467
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText('500467')}
                        className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        title="Copy"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1.5 border-t border-slate-100">
                    <span>Authoritative Amount to Pay:</span>
                    <span className="font-mono font-bold text-emerald-800 text-sm">
                      KES {getCostForPlan(selectedUpgradePlan, upgradeBillingCycle).toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Bank Name:</span>
                    <span className="font-semibold text-slate-900">Diamond Trust Bank (DTB) · Greenspan</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Account Name:</span>
                    <span className="font-semibold text-slate-900">Klinik Telehealth Limited</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Account Number:</span>
                    <span className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      0982834001
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText('0982834001')}
                        className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        title="Copy"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1.5 border-t border-slate-100">
                    <span>Authoritative Amount to Pay:</span>
                    <span className="font-mono font-bold text-emerald-800 text-sm">
                      KES {getCostForPlan(selectedUpgradePlan, upgradeBillingCycle).toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {/* Reference and details input */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1">
                    Transaction Code / Reference <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="upgradeTxRef"
                    type="text"
                    placeholder={upgradePaymentMethod === 'SASAPAY_MPESA' ? 'e.g. QHJ8991XYZ' : 'e.g. FT262991000'}
                    value={upgradeTxRef}
                    onChange={(e) => {
                      setUpgradeTxRef(e.target.value.toUpperCase());
                      upgradeFormHook.clearFieldError('upgradeTxRef');
                    }}
                    className={getInputErrorClass(
                      upgradeFormHook.fieldErrors.upgradeTxRef,
                      'w-full px-3 py-2 border rounded-lg text-xs font-mono font-bold text-slate-900 focus:outline-none',
                      'bg-white border-emerald-300'
                    )}
                  />
                  <FormFieldError message={upgradeFormHook.fieldErrors.upgradeTxRef} />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium text-xs mb-1">
                    Payer Phone / Mobile
                  </label>
                  <input
                    name="upgradePayerPhone"
                    type="text"
                    placeholder="07XX XXX XXX"
                    value={upgradePayerPhone}
                    onChange={(e) => {
                      setUpgradePayerPhone(e.target.value);
                      upgradeFormHook.clearFieldError('upgradePayerPhone');
                    }}
                    className={getInputErrorClass(
                      upgradeFormHook.fieldErrors.upgradePayerPhone,
                      'w-full px-3 py-2 border rounded-lg text-xs text-slate-900 focus:outline-none',
                      'bg-white border-slate-300'
                    )}
                  />
                  <FormFieldError message={upgradeFormHook.fieldErrors.upgradePayerPhone} />
                </div>
              </div>

              {/* Audit Policy Notice */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Super Admin Approval Required:</strong> Submitting this payment code creates an upgrade request in <code className="font-bold">PENDING_APPROVAL</code> status. Your existing operational quotas and features remain 100% active until Super Admin verifies the funds.
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    upgradeFormHook.resetFormState();
                    setSelectedUpgradePlan(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={upgradeFormHook.isSubmitting}
                  isSlow={upgradeFormHook.isSlow}
                  label="Submit Payment Reference for Super Admin Approval"
                  loadingLabel="Submitting..."
                  icon={<Zap className="w-3.5 h-3.5" />}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs"
                />
              </div>
            </form>
          </div>
        )}

        {/* Pricing Cards Row */}
        <div className="p-3.5 sm:p-6 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 shrink-0 overflow-y-auto max-h-[35dvh] sm:max-h-none">
          {/* BASIC CARD */}
          <div className={`p-4 rounded-xl border-2 flex flex-col justify-between transition-all ${
            currentPlan === 'basic' ? 'border-slate-900 bg-white shadow-sm' : 'border-slate-200 bg-white'
          }`}>
            <div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">BASIC</span>
                {currentPlan === 'basic' && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-900 text-white font-bold">
                    CURRENT PLAN
                  </span>
                )}
              </div>
              <p className="text-slate-500 text-[11px] mt-1">Digital pharmacy operations, inventory, FEFO & POS.</p>
              <div className="mt-3 text-lg font-bold font-mono text-slate-900">
                KES 1,500 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
              </div>
              <div className="text-[10px] text-slate-500">3 Staff · 1 Branch · 1,000 Patients</div>
            </div>

            <button
              onClick={() => handleSelectPlan('basic')}
              disabled={currentPlan === 'basic' || updating !== null}
              className={`mt-4 w-full py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                currentPlan === 'basic'
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {currentPlan === 'basic' ? 'Active Plan' : 'Select Basic (KES 1,500)'}
            </button>
          </div>

          {/* STANDARD CARD (RECOMMENDED / MOST POPULAR) */}
          <div className={`p-4 rounded-xl border-2 flex flex-col justify-between relative transition-all ${
            currentPlan === 'standard' ? 'border-emerald-600 bg-emerald-50/40 shadow-md ring-2 ring-emerald-500/20' : 'border-emerald-500 bg-white shadow-xs'
          }`}>
            <div className="absolute -top-2.5 right-4 bg-emerald-600 text-white text-[9px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-2xs">
              ★ Most Popular
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">STANDARD</span>
                {currentPlan === 'standard' && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-700 text-white font-bold">
                    CURRENT PLAN
                  </span>
                )}
              </div>
              <p className="text-slate-500 text-[11px] mt-1">Patient CRM, chronic-care registry, refills & WhatsApp reminders.</p>
              <div className="mt-3 text-lg font-bold font-mono text-emerald-800">
                KES 3,500 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
              </div>
              <div className="text-[10px] text-slate-500">10 Staff · 1 Branch · 5,000 Patients</div>
            </div>

            <button
              onClick={() => handleSelectPlan('standard')}
              disabled={currentPlan === 'standard' || updating !== null}
              className={`mt-4 w-full py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-50 ${
                currentPlan === 'standard'
                  ? 'bg-emerald-100 text-emerald-800 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {currentPlan === 'standard' ? 'Active Plan' : 'Select Standard (KES 3,500)'}
            </button>
          </div>

          {/* PREMIUM CARD */}
          <div className={`p-4 rounded-xl border-2 flex flex-col justify-between transition-all ${
            currentPlan === 'premium' ? 'border-purple-600 bg-purple-50/40 shadow-md ring-2 ring-purple-500/20' : 'border-slate-200 bg-white'
          }`}>
            <div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">PREMIUM</span>
                {currentPlan === 'premium' && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-700 text-white font-bold">
                    CURRENT PLAN
                  </span>
                )}
              </div>
              <p className="text-slate-500 text-[11px] mt-1">Multi-branch chain, automated voice calls, claims & executive analytics.</p>
              <div className="mt-3 text-lg font-bold font-mono text-purple-900">
                KES 7,500 <span className="text-xs text-slate-400 font-sans font-normal">/ month</span>
              </div>
              <div className="text-[10px] text-slate-500">Unlimited Staff · Multi-Branch · 25,000+ Patients</div>
            </div>

            <button
              onClick={() => handleSelectPlan('premium')}
              disabled={currentPlan === 'premium' || updating !== null}
              className={`mt-4 w-full py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
                currentPlan === 'premium'
                  ? 'bg-purple-100 text-purple-800 cursor-not-allowed'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              {currentPlan === 'premium' ? 'Active Plan' : 'Select Premium (KES 7,500)'}
            </button>
          </div>
        </div>

        {/* Feature Comparison Table */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 text-xs">
          <div className="border border-slate-200 rounded-xl overflow-x-auto shadow-xs">
            <table className="w-full min-w-[620px] text-left">
              <thead className="bg-slate-900 text-white text-[10px] uppercase font-mono tracking-wider sticky top-0 z-10">
                <tr>
                  <th className="p-3 w-2/5">Feature / Capability</th>
                  <th className="p-3 w-1/5 text-center">BASIC (KES 1,500)</th>
                  <th className="p-3 w-1/5 text-center bg-emerald-950/80 border-x border-emerald-800">
                    STANDARD (KES 3,500)
                  </th>
                  <th className="p-3 w-1/5 text-center">PREMIUM (KES 7,500)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {rows.map((section, sIdx) => (
                  <React.Fragment key={sIdx}>
                    <tr className="bg-slate-100/90 text-slate-900 font-bold text-[11px]">
                      <td colSpan={4} className="p-2.5 pl-3 uppercase tracking-wider font-mono">
                        {section.category}
                      </td>
                    </tr>
                    {section.features.map((f, fIdx) => (
                      <tr key={fIdx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-medium text-slate-900">
                          {f.name}
                          {f.hint && <span className="block text-[10px] text-slate-400 font-normal">{f.hint}</span>}
                        </td>
                        <td className="p-3 text-center">{renderBadge(f.basic)}</td>
                        <td className="p-3 text-center bg-emerald-50/30 border-x border-emerald-100">
                          {renderBadge(f.standard)}
                        </td>
                        <td className="p-3 text-center">{renderBadge(f.premium)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-500 shrink-0">
          <div className="text-[11px] text-center sm:text-left">
            Data Retention Policy: Downgrading plans permanently preserves all historical patient, clinical and prescription records.
          </div>
          <button
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2 font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer min-h-[40px]"
          >
            Close Comparison
          </button>
        </div>
      </div>
    </div>
  );
};
