import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  X,
  AlertCircle,
  Plus,
  Sparkles,
  ShieldCheck,
  Building2,
  Users,
  MessageSquare,
  PhoneCall,
  Activity,
  ArrowRight,
  Zap,
  TrendingUp,
  FileCheck2,
  Clock,
  Layers,
  ChevronRight,
  Info,
} from 'lucide-react';
import { SubscriptionTier, PharmacyTenant } from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface PackageComparisonPageProps {
  activePharmacy: PharmacyTenant | null;
  onRefreshParent?: () => void;
  onSelectTier?: (tier: SubscriptionTier) => void;
}

type FeatureAvailability = 'included' | 'limited' | 'addon' | 'unavailable';

interface ComparisonRow {
  name: string;
  category: 'core' | 'clinical' | 'communication' | 'advanced';
  description: string;
  basic: {
    status: FeatureAvailability;
    label?: string;
  };
  standard: {
    status: FeatureAvailability;
    label?: string;
  };
  premium: {
    status: FeatureAvailability;
    label?: string;
  };
}

export const PackageComparisonPage: React.FC<PackageComparisonPageProps> = ({
  activePharmacy,
  onRefreshParent,
  onSelectTier,
}) => {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [selectedPlanModal, setSelectedPlanModal] = useState<SubscriptionTier | null>(null);
  const [changing, setChanging] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const currentPlan = (activePharmacy?.subscription_plan as SubscriptionTier) || 'standard';

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    const clean = type === 'error' ? sanitizeFriendlyErrorMessage(message) : message;
    setNotification({ message: clean, type });
    emitAppToast(clean, type);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleConfirmPlanChange = async (tier: SubscriptionTier) => {
    if (!activePharmacy) return;
    setChanging(true);
    try {
      await api.changePharmacyPlan(
        activePharmacy.id,
        tier,
        `Pharmacy requested switch to ${tier.toUpperCase()} via comparison page`
      );
      showToast(`Successfully switched to AfyaCare ${tier.toUpperCase()} plan!`);
      setSelectedPlanModal(null);
      if (onSelectTier) onSelectTier(tier);
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setChanging(false);
    }
  };

  const comparisonRows: ComparisonRow[] = [
    // 1. Core Operations
    {
      name: 'Monthly Software Price',
      category: 'core',
      description: 'Transparent base fee per pharmacy facility (billed monthly or annually with 2 mos free)',
      basic: { status: 'included', label: 'KES 1,500 / mo' },
      standard: { status: 'included', label: 'KES 3,500 / mo' },
      premium: { status: 'included', label: 'KES 7,500 / mo' },
    },
    {
      name: 'Pharmacy Branches',
      category: 'core',
      description: 'Physical premise licenses and dispensaries supported under single management',
      basic: { status: 'limited', label: '1 Branch' },
      standard: { status: 'limited', label: '1 Branch' },
      premium: { status: 'included', label: 'Multiple (10+)' },
    },
    {
      name: 'Staff User Accounts',
      category: 'core',
      description: 'Pharmacist, pharm tech, cashier, and assistant credentials with RBAC',
      basic: { status: 'limited', label: '3 Staff Users' },
      standard: { status: 'limited', label: '10 Staff Users' },
      premium: { status: 'included', label: 'Unlimited (Fair Use)' },
    },
    {
      name: 'Patient Records',
      category: 'core',
      description: 'Complete patient demographic and historical therapy profiles',
      basic: { status: 'limited', label: '1,000 Records' },
      standard: { status: 'limited', label: '5,000 Records' },
      premium: { status: 'included', label: '25,000+ Records' },
    },
    {
      name: 'POS (Point of Sale)',
      category: 'core',
      description: 'Rapid dispensing, M-Pesa & Cash tender splits, and shift Z-reports',
      basic: { status: 'included', label: 'Included' },
      standard: { status: 'included', label: 'Included' },
      premium: { status: 'included', label: 'Included' },
    },
    {
      name: 'Inventory Management',
      category: 'core',
      description: 'Stock ledger, purchase orders, reorder point alerts & suppliers directory',
      basic: { status: 'included', label: 'Included' },
      standard: { status: 'included', label: 'Included' },
      premium: { status: 'included', label: 'Included' },
    },
    {
      name: 'FEFO & Batch Expiry Tracking',
      category: 'core',
      description: 'First-Expired-First-Out dispensing enforcement & automated 30/60/90d warnings',
      basic: { status: 'included', label: 'Included' },
      standard: { status: 'included', label: 'Included' },
      premium: { status: 'included', label: 'Included' },
    },

    // 2. Clinical & CRM
    {
      name: 'Patient CRM',
      category: 'clinical',
      description: 'Patient 360 timeline, clinical consultation notes, and tag taxonomy',
      basic: { status: 'limited', label: 'Limited (Basic Profile)' },
      standard: { status: 'included', label: 'Included (Full 360)' },
      premium: { status: 'included', label: 'Included (Advanced Tags)' },
    },
    {
      name: 'Chronic Care Registry',
      category: 'clinical',
      description: 'Kenya MOH condition registries (Hypertension, Diabetes, Asthma) and adherence scoring',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'included', label: 'Included' },
      premium: { status: 'included', label: 'Included (Risk Stratified)' },
    },
    {
      name: 'Refills Management',
      category: 'clinical',
      description: 'Automated refill calculation, D-7 alert queue, and missed refill escalation',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'included', label: 'Included (Refill Queue)' },
      premium: { status: 'included', label: 'Included (Auto Escalation)' },
    },

    // 3. Communications
    {
      name: 'SMS Messaging',
      category: 'communication',
      description: 'Transactional dispensing receipts, OTPs and patient alerts on carrier interconnects',
      basic: { status: 'included', label: 'Included (500 SMS)' },
      standard: { status: 'included', label: 'Included (2,500 SMS)' },
      premium: { status: 'included', label: 'Included (10,000 SMS)' },
    },
    {
      name: 'WhatsApp Cloud Messaging',
      category: 'communication',
      description: 'Interactive WhatsApp buttons for 1-tap refill approvals with verified sender mark',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'included', label: 'Included (1,000 WA)' },
      premium: { status: 'included', label: 'Included (5,000 WA)' },
    },
    {
      name: 'Voice Calls & Virtual DIDs',
      category: 'communication',
      description: 'Outbound automated IVR calling, doctor click-to-call, and dedicated Kenyan DIDs',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'addon', label: 'Add-on (KES 3.50/min)' },
      premium: { status: 'included', label: 'Included (200 Mins)' },
    },
    {
      name: 'Patient Campaigns',
      category: 'communication',
      description: 'Broadcast health education, seasonal alerts (flu, malaria) and wellness tips',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'included', label: 'Included (10 / mo)' },
      premium: { status: 'included', label: 'Included (50 / mo)' },
    },
    {
      name: 'Patient Reactivation Engine',
      category: 'communication',
      description: 'Identifies lapsed patients (45+ days without refill) and triggers automated win-backs',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'included', label: 'Included' },
      premium: { status: 'included', label: 'Included (Automated Loops)' },
    },

    // 4. Advanced & Enterprise
    {
      name: 'Business Analytics',
      category: 'advanced',
      description: 'Retention percentage, repeat customer rate, and chronic cohort contribution',
      basic: { status: 'limited', label: 'Limited (Sales Log)' },
      standard: { status: 'included', label: 'Included (Retention & Refills)' },
      premium: { status: 'included', label: 'Included (Executive Dashboard)' },
    },
    {
      name: 'SHA / Insurance Claims',
      category: 'advanced',
      description: 'Social Health Authority (SHA) and private health insurer pre-auth and reconciliation',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'addon', label: 'Add-on (Claims Portal)' },
      premium: { status: 'included', label: 'Included (Full Workflow)' },
    },
    {
      name: 'Multi-Branch Transfers & Visibility',
      category: 'advanced',
      description: 'Real-time stock balancing across branches, branch-level user access and transfers',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'unavailable', label: 'Not available' },
      premium: { status: 'included', label: 'Included' },
    },
    {
      name: 'Developer REST API & Webhooks',
      category: 'advanced',
      description: 'Direct programmatic interconnect for hospital EMRs, eTIMS middleware and ERPs',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'unavailable', label: 'Not available' },
      premium: { status: 'included', label: 'Included' },
    },
    {
      name: 'Advanced Reporting & Export',
      category: 'advanced',
      description: 'Automated PDF/Excel scheduled reports, patient lifetime value (LTV) models',
      basic: { status: 'unavailable', label: 'Not available' },
      standard: { status: 'included', label: 'Included' },
      premium: { status: 'included', label: 'Included (Executive ROI)' },
    },
    {
      name: 'Priority Support & SLA',
      category: 'advanced',
      description: 'Response time commitment and dedicated technical account manager',
      basic: { status: 'limited', label: 'Standard Email (24-48h)' },
      standard: { status: 'included', label: 'Priority SLA (4h)' },
      premium: { status: 'included', label: 'Dedicated 24/7 Account Mgr' },
    },
  ];

  const renderBadge = (item: { status: FeatureAvailability; label?: string }) => {
    switch (item.status) {
      case 'included':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 stroke-[2.5]" />
            <span>{item.label || 'Included'}</span>
          </span>
        );
      case 'limited':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>{item.label || 'Limited'}</span>
          </span>
        );
      case 'addon':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-200">
            <Plus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>{item.label || 'Add-on'}</span>
          </span>
        );
      case 'unavailable':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-slate-400 bg-slate-100">
            <X className="w-3 h-3 text-slate-400 shrink-0" />
            <span>{item.label || 'Not available'}</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border animate-in fade-in slide-in-from-bottom-2 ${
            notification.type === 'success'
              ? 'bg-emerald-950 text-emerald-200 border-emerald-800'
              : 'bg-rose-950 text-rose-200 border-rose-800'
          }`}
        >
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification.message}</span>
        </div>
      )}

      {/* Hero Banner with Modern Kenyan SaaS Branding */}
      <div className="text-center max-w-3xl mx-auto space-y-4 pt-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold border border-emerald-200">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span>Transparent Kenyan Healthcare SaaS Pricing</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          Choose the Right Plan for Your Pharmacy
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
          From independent dispensaries to multi-branch hospital chains. Every plan runs on our unified AfyaCare architecture with automated FEFO expiry control, eTIMS readiness, and direct telecommunication interconnects.
        </p>

        {/* Monthly vs Annual Toggle */}
        <div className="pt-2 flex items-center justify-center gap-3 text-xs font-semibold">
          <span className={billingCycle === 'monthly' ? 'text-slate-900 font-bold' : 'text-slate-500'}>
            Billed Monthly
          </span>
          <button
            onClick={() => setBillingCycle(billingCycle === 'monthly' ? 'annual' : 'monthly')}
            className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${
              billingCycle === 'annual' ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
            }`}
            aria-label="Toggle annual or monthly billing"
          >
            <div className="bg-white w-4 h-4 rounded-full shadow-md transition-transform" />
          </button>
          <span className={billingCycle === 'annual' ? 'text-emerald-700 font-bold flex items-center gap-1.5' : 'text-slate-500'}>
            <span>Billed Annually</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
              Save 2 Months (17% OFF)
            </span>
          </span>
        </div>

        {/* Direct Self-Service Activation Notice */}
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex flex-col sm:flex-row items-center justify-between gap-2 max-w-2xl mx-auto shadow-2xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-left">
              <strong>Direct Self-Service Activation:</strong> As a Pharmacy Administrator, you can change your package at any time. Changes take effect immediately without requiring SuperAdmin approval.
            </span>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-200/80 text-emerald-900 border border-emerald-300 uppercase shrink-0">
            Immediate Effect
          </span>
        </div>
      </div>

      {/* 3 Pricing Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto items-stretch">
        {/* BASIC PLAN */}
        <div
          className={`bg-white rounded-3xl border transition-all p-6 flex flex-col justify-between shadow-xs relative ${
            currentPlan === 'basic' ? 'ring-2 ring-emerald-500 border-emerald-500' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          {currentPlan === 'basic' && (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-600 text-white shadow-xs">
              Current Active Plan
            </div>
          )}

          <div className="space-y-4">
            <div>
              <span className="text-[11px] font-bold uppercase font-mono tracking-wider text-slate-500">
                Independent Dispensary
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">BASIC</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Small independent pharmacy that primarily needs digital pharmacy operations, POS, inventory &amp; FEFO.
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-black text-slate-900">
                  KES {billingCycle === 'annual' ? '1,250' : '1,500'}
                </span>
                <span className="text-xs text-slate-500 font-medium">/ month</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                {billingCycle === 'annual' ? 'KES 15,000 billed annually' : 'KES 1,500 billed monthly'}
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-700 pt-2">
              <div className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
                Key Inclusions
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>3 Staff Users · 1 Branch</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>1,000 Patient Records</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Point of Sale (POS) &amp; Cashbook</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>FEFO &amp; Batch Expiry Tracking</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Basic SMS Receipts &amp; Notifications</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <X className="w-4 h-4 text-slate-300 shrink-0" />
                <span className="line-through">Chronic Care Disease Registry</span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <X className="w-4 h-4 text-slate-300 shrink-0" />
                <span className="line-through">Automated Refill Reminders</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 mt-6">
            <button
              onClick={() => setSelectedPlanModal('basic')}
              disabled={currentPlan === 'basic'}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                currentPlan === 'basic'
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
              }`}
            >
              <span>{currentPlan === 'basic' ? 'Current Active Tier' : 'Choose Basic'}</span>
              {currentPlan !== 'basic' && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* STANDARD PLAN (MOST POPULAR) */}
        <div
          className={`bg-white rounded-3xl border-2 transition-all p-6 flex flex-col justify-between shadow-lg relative ${
            currentPlan === 'standard'
              ? 'border-emerald-600 ring-4 ring-emerald-500/20'
              : 'border-emerald-500 shadow-emerald-500/10'
          }`}
        >
          {/* Most Popular Badge */}
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md flex items-center gap-1.5 whitespace-nowrap">
            <Sparkles className="w-3 h-3 text-amber-300 fill-amber-300" />
            <span>PRIMARY RECOMMENDED · MOST POPULAR</span>
          </div>

          <div className="space-y-4 pt-1">
            <div>
              <span className="text-[11px] font-bold uppercase font-mono tracking-wider text-emerald-700">
                Growing Community Pharmacy
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">STANDARD</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                For established pharmacies seeking chronic condition loyalty, automated refill queues &amp; repeat sales.
              </p>
            </div>

            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-black text-emerald-950">
                  KES {billingCycle === 'annual' ? '2,916' : '3,500'}
                </span>
                <span className="text-xs text-emerald-800 font-medium">/ month</span>
              </div>
              <div className="text-[11px] text-emerald-700 mt-1 font-mono">
                {billingCycle === 'annual' ? 'KES 35,000 billed annually (Save KES 7,000)' : 'KES 3,500 billed monthly'}
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-700 pt-2">
              <div className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
                Everything in Basic PLUS:
              </div>
              <div className="flex items-center gap-2 font-medium text-emerald-900">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>10 Staff Users · 5,000 Patient Records</span>
              </div>
              <div className="flex items-center gap-2 font-medium text-emerald-900">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Chronic-Disease Registry (Hypertension, Diabetes)</span>
              </div>
              <div className="flex items-center gap-2 font-medium text-emerald-900">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Automated Refill Prediction &amp; Alert Queue</span>
              </div>
              <div className="flex items-center gap-2 font-medium text-emerald-900">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Meta WhatsApp Cloud &amp; Multi-Channel Reminders</span>
              </div>
              <div className="flex items-center gap-2 font-medium text-emerald-900">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Patient Reactivation Campaigns (Win-Back Lost Rx)</span>
              </div>
              <div className="flex items-center gap-2 font-medium text-emerald-900">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Repeat Customer &amp; Adherence Growth Analytics</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 mt-6">
            <button
              onClick={() => setSelectedPlanModal('standard')}
              disabled={currentPlan === 'standard'}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                currentPlan === 'standard'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20'
              }`}
            >
              <span>{currentPlan === 'standard' ? 'Current Active Tier' : 'Choose Standard (Recommended)'}</span>
              {currentPlan !== 'standard' && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* PREMIUM PLAN */}
        <div
          className={`bg-white rounded-3xl border transition-all p-6 flex flex-col justify-between shadow-xs relative ${
            currentPlan === 'premium' ? 'ring-2 ring-blue-500 border-blue-500' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          {currentPlan === 'premium' && (
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-600 text-white shadow-xs">
              Current Active Plan
            </div>
          )}

          <div className="space-y-4">
            <div>
              <span className="text-[11px] font-bold uppercase font-mono tracking-wider text-blue-600">
                Chains &amp; Institutions
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">PREMIUM</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                For pharmacy chains, hospital dispensaries, and institutions seeking multi-branch, voice DID &amp; APIs.
              </p>
            </div>

            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-black text-slate-900">
                  KES {billingCycle === 'annual' ? '6,250' : '7,500'}
                </span>
                <span className="text-xs text-slate-500 font-medium">/ month</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono">
                {billingCycle === 'annual' ? 'KES 75,000 billed annually (Save KES 15,000)' : 'KES 7,500 billed monthly'}
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-700 pt-2">
              <div className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
                Everything in Standard PLUS:
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Unlimited Staff Users · Multiple Branches</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                <span>25,000+ Patient Records (Scalable)</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Cross-Branch Stock Visibility &amp; Transfers</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Interactive Voice (IVR) &amp; Outbound Voice DID</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                <span>SHA &amp; Private Insurance Claims Workflow</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Developer REST APIs, Webhooks &amp; 24/7 SLA</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 mt-6">
            <button
              onClick={() => setSelectedPlanModal('premium')}
              disabled={currentPlan === 'premium'}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                currentPlan === 'premium'
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
              }`}
            >
              <span>{currentPlan === 'premium' ? 'Current Active Tier' : 'Choose Premium'}</span>
              {currentPlan !== 'premium' && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 10. DETAILED PACKAGE COMPARISON TABLE */}
      {/* ========================================================================= */}
      <div className="max-w-6xl mx-auto space-y-4 pt-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Detailed Package Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Comprehensive side-by-side feature breakdown across Basic, Standard, and Premium packages.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span>Included</span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span>Limited</span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <span>Add-on</span>
            </span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
              <span>Not available</span>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-3xl bg-white shadow-xs">
          <table className="w-full text-left text-xs divide-y divide-slate-200">
            <thead>
              <tr className="bg-slate-50 text-slate-800">
                <th className="py-4 px-5 font-bold text-xs uppercase tracking-wider text-slate-500 w-2/5">
                  Capability / Limit
                </th>
                <th className="py-4 px-4 font-bold text-center text-slate-700 w-1/5">
                  <div className="text-sm font-black text-slate-900">BASIC</div>
                  <div className="text-[11px] text-slate-500 font-normal">KES 1,500/mo</div>
                </th>
                <th className="py-4 px-4 font-bold text-center text-emerald-950 bg-emerald-50/70 border-x border-emerald-200 w-1/5 relative">
                  <div className="text-[9px] font-black uppercase text-emerald-800 tracking-wider">
                    ★ MOST POPULAR
                  </div>
                  <div className="text-sm font-black text-emerald-950">STANDARD</div>
                  <div className="text-[11px] text-emerald-700 font-normal">KES 3,500/mo</div>
                </th>
                <th className="py-4 px-4 font-bold text-center text-slate-700 w-1/5">
                  <div className="text-sm font-black text-slate-900">PREMIUM</div>
                  <div className="text-[11px] text-slate-500 font-normal">KES 7,500/mo</div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparisonRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-5">
                    <div className="font-bold text-slate-900">{row.name}</div>
                    <div className="text-[11px] text-slate-500 leading-snug">{row.description}</div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {renderBadge(row.basic)}
                  </td>
                  <td className="py-3 px-4 text-center bg-emerald-50/30 border-x border-emerald-100">
                    {renderBadge(row.standard)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    {renderBadge(row.premium)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50/80">
                <td className="py-4 px-5 font-bold text-slate-700">
                  Select Package
                </td>
                <td className="py-4 px-4 text-center">
                  <button
                    onClick={() => setSelectedPlanModal('basic')}
                    disabled={currentPlan === 'basic'}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      currentPlan === 'basic'
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        : 'bg-slate-800 text-white hover:bg-slate-900'
                    }`}
                  >
                    {currentPlan === 'basic' ? 'Active' : 'Choose Basic'}
                  </button>
                </td>
                <td className="py-4 px-4 text-center bg-emerald-50/70 border-x border-emerald-200">
                  <button
                    onClick={() => setSelectedPlanModal('standard')}
                    disabled={currentPlan === 'standard'}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      currentPlan === 'standard'
                        ? 'bg-emerald-200 text-emerald-900 cursor-not-allowed'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
                    }`}
                  >
                    {currentPlan === 'standard' ? 'Active' : 'Choose Standard'}
                  </button>
                </td>
                <td className="py-4 px-4 text-center">
                  <button
                    onClick={() => setSelectedPlanModal('premium')}
                    disabled={currentPlan === 'premium'}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      currentPlan === 'premium'
                        ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        : 'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {currentPlan === 'premium' ? 'Active' : 'Choose Premium'}
                  </button>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Confirmation Modal */}
      {selectedPlanModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 shadow-2xl w-full p-6 text-slate-800 space-y-4 animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold">
                ✓
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Confirm Plan Selection: AfyaCare {selectedPlanModal.toUpperCase()}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedPlanModal === 'basic' && 'KES 1,500 / month · POS & FEFO Operations'}
                  {selectedPlanModal === 'standard' && 'KES 3,500 / month · Full Chronic Care & CRM'}
                  {selectedPlanModal === 'premium' && 'KES 7,500 / month · Multi-Branch & IVR Voice'}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5 text-slate-600">
              <div className="flex justify-between">
                <span>Facility:</span>
                <strong className="text-slate-900">{activePharmacy?.name}</strong>
              </div>
              <div className="flex justify-between">
                <span>New Monthly Base Fee:</span>
                <strong className="text-slate-900">
                  KES {selectedPlanModal === 'basic' ? '1,500' : selectedPlanModal === 'standard' ? '3,500' : '7,500'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span>Data Preservation Guarantee:</span>
                <span className="text-emerald-700 font-semibold">100% Safe (No data lost)</span>
              </div>
              <div className="flex justify-between">
                <span>Approval Status:</span>
                <span className="text-emerald-700 font-bold">Direct Activation (No SuperAdmin Approval Required)</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedPlanModal(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleConfirmPlanChange(selectedPlanModal)}
                disabled={changing}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span>{changing ? 'Processing...' : `Confirm Switch to ${selectedPlanModal.toUpperCase()}`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
