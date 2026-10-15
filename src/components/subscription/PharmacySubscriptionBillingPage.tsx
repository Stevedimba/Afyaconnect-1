import React, { useState, useEffect } from 'react';
import {
  Layers,
  PhoneCall,
  Activity,
  AlertTriangle,
  AlertOctagon,
  CheckCircle2,
  TrendingUp,
  CreditCard,
  Building2,
  Users,
  MessageSquare,
  HardDrive,
  Cpu,
  Send,
  Bell,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  ChevronRight,
  Sparkles,
  ArrowUpRight,
  Clock,
  Download,
  Receipt,
  FileCheck2,
  DollarSign,
  Phone,
  Zap,
} from 'lucide-react';
import {
  PharmacyTenant,
  SubscriptionTier,
  TenantSubscription,
  PackageDefinition,
  ProviderBouquetConfig,
  CommunicationBouquet,
} from '../../types';
import { api } from '../../services/api';
import { PackageComparisonPage } from './PackageComparisonPage';
import { PackageComparisonModal } from './PackageComparisonModal';
import { UpgradePromptModal } from './UpgradePromptModal';

interface PharmacySubscriptionBillingPageProps {
  activePharmacy: PharmacyTenant;
  onRefreshParent: () => void;
  onTabChange?: (tab: string) => void;
  initialSection?: string;
}

export const PharmacySubscriptionBillingPage: React.FC<PharmacySubscriptionBillingPageProps> = ({
  activePharmacy,
  onRefreshParent,
  onTabChange,
  initialSection,
}) => {
  const getInitialTab = (): 'overview' | 'usage' | 'billing' | 'comparison' => {
    if (initialSection === 'usage') return 'usage';
    if (initialSection === 'billing') return 'billing';
    if (initialSection === 'pricing') return 'comparison';
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<'overview' | 'usage' | 'billing' | 'comparison'>(getInitialTab());

  useEffect(() => {
    if (initialSection === 'usage') setActiveTab('usage');
    else if (initialSection === 'billing') setActiveTab('billing');
    else if (initialSection === 'pricing') setActiveTab('comparison');
    else if (initialSection === 'subscription') setActiveTab('overview');
  }, [initialSection]);
  const [subscription, setSubscription] = useState<TenantSubscription | null>(null);
  const [pkgDetails, setPkgDetails] = useState<PackageDefinition | null>(null);
  const [packages, setPackages] = useState<Record<SubscriptionTier, PackageDefinition> | null>(null);
  const [providerBouquets, setProviderBouquets] = useState<ProviderBouquetConfig[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Modals
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [showChangeBouquetModal, setShowChangeBouquetModal] = useState<boolean>(false);
  const [showMpesaModal, setShowMpesaModal] = useState<boolean>(false);
  const [mpesaPhone, setMpesaPhone] = useState<string>('0712345678');
  const [mpesaAmount, setMpesaAmount] = useState<number>(3500);
  const [mpesaStatus, setMpesaStatus] = useState<'idle' | 'pushing' | 'success'>('idle');

  // Bouquet switch form
  const [targetProviderId, setTargetProviderId] = useState<string>('RP_DIGITAL');
  const [targetBouquetTier, setTargetBouquetTier] = useState<CommunicationBouquet>('STANDARD');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const loadSubscriptionData = async () => {
    setLoading(true);
    try {
      const [subRes, pkgsRes, bouquetsRes] = await Promise.all([
        api.getPharmacySubscription(activePharmacy.id),
        api.getSubscriptionPackages(),
        api.getProviderBouquets(),
      ]);
      setSubscription(subRes.subscription);
      setPkgDetails(subRes.package_details);
      setPackages(pkgsRes.packages);
      setProviderBouquets(bouquetsRes.bouquets || []);
      if (subRes.subscription) {
        setTargetProviderId(subRes.subscription.communication_provider_id || 'RP_DIGITAL');
        setTargetBouquetTier(subRes.subscription.communication_bouquet || 'STANDARD');
        setMpesaAmount(subRes.subscription.total_monthly_bill_kes || 3500);
      }
    } catch (err: any) {
      console.error('Failed to load pharmacy subscription details:', err);
      showToast(`Error loading subscription: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscriptionData();
  }, [activePharmacy.id]);

  const handleChangeBouquet = async () => {
    setActionLoading(true);
    try {
      await api.changePharmacyBouquet(activePharmacy.id, targetProviderId, targetBouquetTier);
      showToast(`Communication bouquet updated to ${targetProviderId} ${targetBouquetTier}!`);
      setShowChangeBouquetModal(false);
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Failed to update communication bouquet: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSimulateMpesa = () => {
    setMpesaStatus('pushing');
    setTimeout(() => {
      setMpesaStatus('success');
      setTimeout(() => {
        setMpesaStatus('idle');
        setShowMpesaModal(false);
        showToast(`M-Pesa STK payment of KES ${mpesaAmount.toLocaleString()} verified successfully! Reference: QK829F1A`);
      }, 1500);
    }, 2000);
  };

  // Safe usage calculations
  const usage = subscription?.usage || {
    staff_users_count: 5,
    branches_count: 1,
    patient_records_count: 1420,
    sms_sent_this_month: 820,
    whatsapp_sent_this_month: 410,
    voice_minutes_this_month: 0,
    api_calls_this_month: 0,
    storage_used_gb: 18.4,
    campaigns_sent_this_month: 3,
    automated_reminders_this_month: 460,
  };

  const limits = subscription?.limits || pkgDetails?.limits || {
    max_staff_users: 5,
    max_branches: 1,
    max_patient_records: 2500,
    sms_monthly_allowance: 1000,
    whatsapp_monthly_allowance: 500,
    voice_monthly_minutes: 60,
    campaigns_monthly_max: 10,
    api_access_allowed: false,
  };

  const storageLimitGb = pkgDetails?.storage_limit_gb || (subscription?.plan === 'basic' ? 5 : subscription?.plan === 'premium' ? 100 : 25);
  const apiLimitCalls = subscription?.plan === 'premium' ? 50000 : subscription?.plan === 'standard' ? 1000 : 0;
  const remindersLimit = (limits.sms_monthly_allowance || 1000) * 1.5;

  interface MeteredMetric {
    id: string;
    name: string;
    icon: any;
    used: number;
    limit: number;
    unit: string;
    overageCost: string;
  }

  // Track each metered resource according to Requirement 11
  const metricsList: MeteredMetric[] = [
    {
      id: 'sms',
      name: 'SMS Messages Sent',
      icon: MessageSquare,
      used: Number(usage.sms_sent_this_month ?? 0),
      limit: Number(limits.sms_monthly_allowance ?? 1000),
      unit: 'SMS',
      overageCost: 'KES 0.85/msg',
    },
    {
      id: 'whatsapp',
      name: 'WhatsApp Messages',
      icon: Send,
      used: Number(usage.whatsapp_sent_this_month ?? 0),
      limit: Number(limits.whatsapp_monthly_allowance ?? 500),
      unit: 'Messages',
      overageCost: 'KES 2.50/msg',
    },
    {
      id: 'voice',
      name: 'Voice Minutes',
      icon: Phone,
      used: Number(usage.voice_minutes_this_month ?? 0),
      limit: Number(limits.voice_monthly_minutes ?? 0),
      unit: 'Minutes',
      overageCost: 'KES 3.20/min',
    },
    {
      id: 'patients',
      name: 'Patient Records',
      icon: Activity,
      used: Number(usage.patient_records_count ?? 0),
      limit: Number(limits.max_patient_records ?? 2500),
      unit: 'Patients',
      overageCost: 'Requires Tier Upgrade',
    },
    {
      id: 'users',
      name: 'Staff User Accounts',
      icon: Users,
      used: Number(usage.staff_users_count ?? 0),
      limit: Number(limits.max_staff_users ?? 5),
      unit: 'Users',
      overageCost: 'Requires Tier Upgrade',
    },
    {
      id: 'branches',
      name: 'Pharmacy Branches',
      icon: Building2,
      used: Number(usage.branches_count ?? 0),
      limit: Number(limits.max_branches ?? 1),
      unit: 'Branches',
      overageCost: 'Add-on KES 1,500/branch',
    },
    {
      id: 'storage',
      name: 'Cloud Document & Image Storage',
      icon: HardDrive,
      used: Number(usage.storage_used_gb ?? 0),
      limit: Number(storageLimitGb ?? 25),
      unit: 'GB',
      overageCost: 'KES 150/10 GB',
    },
    {
      id: 'campaigns',
      name: 'Patient Adherence Campaigns',
      icon: Bell,
      used: Number(usage.campaigns_sent_this_month ?? 0),
      limit: Number(limits.campaigns_monthly_max ?? 10),
      unit: 'Campaigns',
      overageCost: 'Standard Queue',
    },
    {
      id: 'automated_reminders',
      name: 'Automated Refill Reminders',
      icon: Clock,
      used: Number(usage.automated_reminders_this_month ?? 0),
      limit: Math.round(Number(remindersLimit ?? 1000)),
      unit: 'Runs',
      overageCost: 'Standard Engine',
    },
    {
      id: 'api_calls',
      name: 'eTIMS / EMR Developer API Calls',
      icon: Cpu,
      used: Number(usage.api_calls_this_month ?? 0),
      limit: Number(apiLimitCalls ?? 0),
      unit: 'Calls',
      overageCost: 'REST Gateway Tier',
    },
  ];

  // Helper to compute percentage, remaining, overage, and alert level
  const computeStatus = (used: number, limit: number) => {
    if (limit === 0) {
      return {
        pct: used > 0 ? 100 : 0,
        remaining: 0,
        overage: used,
        level: used > 0 ? 'critical' : 'none',
      };
    }
    const pct = Math.round((used / limit) * 100);
    const remaining = Math.max(0, limit - used);
    const overage = Math.max(0, used - limit);
    let level: 'none' | 'warning' | 'strong_warning' | 'critical' = 'none';
    if (pct >= 100) level = 'critical';
    else if (pct >= 90) level = 'strong_warning';
    else if (pct >= 80) level = 'warning';
    return { pct, remaining, overage, level };
  };

  // Find warnings to highlight prominently at top
  const warningMetrics = metricsList
    .map((m) => ({ ...m, ...computeStatus(m.used, m.limit) }))
    .filter((m) => m.level !== 'none');

  const currentPlanTier: SubscriptionTier = (subscription?.plan as SubscriptionTier) || 'standard';
  const planColor =
    currentPlanTier === 'premium'
      ? 'from-blue-900 to-indigo-950 border-blue-700 text-blue-300'
      : currentPlanTier === 'basic'
      ? 'from-amber-950 via-slate-900 to-slate-950 border-amber-700 text-amber-300'
      : 'from-emerald-950 via-slate-900 to-slate-950 border-emerald-700 text-emerald-300';

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border animate-in fade-in slide-in-from-bottom-2 ${
            notification.type === 'success'
              ? 'bg-emerald-950 text-emerald-200 border-emerald-800'
              : 'bg-rose-950 text-rose-200 border-rose-800'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* Top Banner: Pharmacy Subscription Identity & Commercial Posture */}
      <div className={`bg-gradient-to-r ${planColor} text-white p-5 rounded-2xl border shadow-sm relative overflow-hidden`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-white/10 text-white border border-white/20">
                {activePharmacy.pharmacy_code}
              </span>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                Status: {subscription?.status || 'ACTIVE'}
              </span>
              <span className="text-xs text-slate-300">
                Renewal Date:{' '}
                <strong className="text-white font-mono">{subscription?.renewal_date || '2026-10-31'}</strong>
              </span>
            </div>

            <div className="flex items-center gap-3 mt-2">
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {activePharmacy.name}
              </h1>
              <span
                className={`text-xs px-2.5 py-1 rounded-md font-bold uppercase tracking-wider border shadow-xs ${
                  currentPlanTier === 'premium'
                    ? 'bg-blue-600 text-white border-blue-400'
                    : currentPlanTier === 'basic'
                    ? 'bg-amber-600 text-white border-amber-400'
                    : 'bg-emerald-600 text-white border-emerald-400'
                }`}
              >
                AfyaCare {currentPlanTier.toUpperCase()} Plan
              </span>
            </div>

            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              {pkgDetails?.description ||
                'Digital pharmacy operations, chronic patient CRM, automated refills, multi-channel telecommunications gateway, and FEFO inventory tracking.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setShowUpgradeModal(true)}
              className="px-3.5 py-2 text-xs font-bold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Change / Upgrade Plan</span>
            </button>

            <button
              onClick={() => setShowChangeBouquetModal(true)}
              className="px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5 text-emerald-300" />
              <span>Switch Comms Bouquet</span>
            </button>

            <button
              onClick={loadSubscriptionData}
              disabled={loading}
              className="px-2.5 py-2 text-xs text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 rounded-lg transition-colors flex items-center gap-1 cursor-pointer border border-slate-700"
              title="Refresh Quota Readings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Separated Commercial Strip: Software + Communication + Total Monthly Bill */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10 text-xs">
          <div className="bg-black/30 backdrop-blur-xs p-3 rounded-xl border border-white/10">
            <div className="text-[11px] text-slate-300 font-medium">1. Software Subscription</div>
            <div className="text-lg font-bold text-white mt-0.5">
              KES {(subscription?.monthly_fee_kes || 3500).toLocaleString()}{' '}
              <span className="text-[10px] text-slate-400 font-normal">/ month</span>
            </div>
            <div className="text-[10px] text-emerald-400 mt-0.5 font-medium">
              AfyaCare {currentPlanTier.toUpperCase()} Core
            </div>
          </div>

          <div className="bg-black/30 backdrop-blur-xs p-3 rounded-xl border border-white/10">
            <div className="text-[11px] text-slate-300 font-medium">2. Telecom Provider Bouquet</div>
            <div className="text-lg font-bold text-emerald-400 mt-0.5">
              KES {(subscription?.communication_cost_kes || 4500).toLocaleString()}{' '}
              <span className="text-[10px] text-slate-400 font-normal">/ month</span>
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5">
              {subscription?.communication_provider_name || 'RP Digital'}{' '}
              <span className="font-bold text-white">({subscription?.communication_bouquet || 'STANDARD'})</span>
            </div>
          </div>

          <div className="bg-black/30 backdrop-blur-xs p-3 rounded-xl border border-white/10">
            <div className="text-[11px] text-slate-300 font-medium">3. Overages &amp; Add-ons</div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">
              KES {(subscription?.overage_cost_kes || 0).toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5">
              Model: <span className="font-semibold text-white capitalize">{subscription?.communication_billing_model?.replace('_', ' ') || 'Billed Separately'}</span>
            </div>
          </div>

          <div className="bg-black/40 backdrop-blur-xs p-3 rounded-xl border border-emerald-500/40 ring-1 ring-emerald-500/30">
            <div className="text-[11px] text-emerald-300 font-bold">Total Monthly Bill</div>
            <div className="text-xl font-black text-white mt-0.5">
              KES {(subscription?.total_monthly_bill_kes || 8000).toLocaleString()}
            </div>
            <button
              onClick={() => setShowMpesaModal(true)}
              className="mt-1 text-[10px] font-bold text-emerald-300 hover:text-emerald-200 underline flex items-center gap-1 cursor-pointer"
            >
              <span>Pay via M-Pesa STK</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Warning Callout Banners if any resource has hit 80%, 90% or 100% threshold */}
      {warningMetrics.length > 0 && (
        <div className="space-y-2">
          {warningMetrics.map((item) => {
            const isCritical = item.level === 'critical';
            const isStrong = item.level === 'strong_warning';
            return (
              <div
                key={item.id}
                className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                  isCritical
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : isStrong
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-yellow-50 border-yellow-200 text-yellow-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {isCritical ? (
                    <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                  )}
                  <div>
                    <span className="font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded bg-white border mr-2">
                      {item.pct}% Used
                    </span>
                    <strong>{item.name}:</strong> Used {item.used.toLocaleString()} of {item.limit.toLocaleString()} {item.unit}.
                    {isCritical ? (
                      <span className="ml-1 font-semibold text-rose-800">
                        Quota 100% reached! Configured overage policy active ({item.overageCost}).
                      </span>
                    ) : isStrong ? (
                      <span className="ml-1 font-semibold text-amber-800">
                        Strong warning (90%+ quota consumed). Only {item.remaining.toLocaleString()} {item.unit} remaining!
                      </span>
                    ) : (
                      <span className="ml-1 text-yellow-900">
                        Usage warning (80%+ quota consumed). Consider upgrading or topping up.
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <button
                    onClick={() => setShowUpgradeModal(true)}
                    className="px-2.5 py-1 text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors cursor-pointer"
                  >
                    Upgrade Tier
                  </button>
                  <button
                    onClick={() => setShowChangeBouquetModal(true)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors cursor-pointer"
                  >
                    Boost Quota
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-Navigation Strip (UI Requirement 2: Clean dashboard, simple navigation) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'overview'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Subscription &amp; Entitlements</span>
        </button>

        <button
          onClick={() => setActiveTab('usage')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'usage'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Usage Dashboard &amp; Metering</span>
          {warningMetrics.length > 0 && (
            <span className="px-1.5 py-0.2 rounded text-[10px] bg-rose-500 text-white font-bold">
              {warningMetrics.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('billing')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'billing'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Separated Billing &amp; Invoices</span>
        </button>

        <button
          onClick={() => setActiveTab('comparison')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'comparison'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span>Pricing &amp; Package Matrix</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 1. OVERVIEW TAB: Plan Summary, Active Entitlements & Bouquets */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Entitlements & Included Features */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Active Package Entitlements ({pkgDetails?.name || 'AfyaCare Standard'})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Managed by AfyaCare central feature entitlement engine. Permissions apply uniformly across all roles.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowUpgradeModal(true)}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Upgrade Features</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">Point of Sale &amp; Dispensing</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        Cash, M-Pesa Express, card, insurance co-pay, split tender receipting
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">FEFO Expiry Batch Control</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        First-Expired-First-Out dispensing, automated near-expiry quarantine alerts
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">Patient CRM &amp; History</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        Complete prescription timeline, allergies, chronic condition tracking
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    {currentPlanTier === 'basic' ? (
                      <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold text-slate-900">Chronic Refill Prediction Engine</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        {currentPlanTier === 'basic'
                          ? 'Available on Standard & Premium (Upgrade to unlock)'
                          : 'Automated 3-day refill reminders & WhatsApp adherence engagement'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    {currentPlanTier === 'premium' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold text-slate-900">Multi-Branch Real-Time Sync</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        {currentPlanTier === 'premium'
                          ? 'Up to 5 branches included in Premium package'
                          : 'Available on Premium or as KES 1,500/branch add-on'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    {currentPlanTier === 'premium' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold text-slate-900">Insurance Claims &amp; Pre-Auth</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        {currentPlanTier === 'premium'
                          ? 'Automated EDI claims submission & smart pre-authorisation'
                          : 'Enterprise feature included in Premium tier'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Communication Bouquet Card (Requirement 1 & 12) */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <PhoneCall className="w-4 h-4 text-emerald-600" />
                      Active Communication Bouquet (Independent from Software Plan)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Carrier: <strong className="text-slate-900">{subscription?.communication_provider_name || 'RP Digital'}</strong> · Bouquet Tier:{' '}
                      <strong className="text-emerald-700">{subscription?.communication_bouquet || 'STANDARD'}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => setShowChangeBouquetModal(true)}
                    className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Change Provider / Bouquet
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] text-slate-500 font-medium">Monthly SMS Allowance</div>
                    <div className="text-base font-bold text-slate-900 mt-1">
                      {limits.sms_monthly_allowance?.toLocaleString()} SMS
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Overage: KES 0.85/msg</div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] text-slate-500 font-medium">WhatsApp Business Allowance</div>
                    <div className="text-base font-bold text-slate-900 mt-1">
                      {limits.whatsapp_monthly_allowance?.toLocaleString()} Msgs
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Overage: KES 2.50/msg</div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="text-[11px] text-slate-500 font-medium">Interactive Voice Minutes</div>
                    <div className="text-base font-bold text-slate-900 mt-1">
                      {limits.voice_monthly_minutes || 0} Minutes
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Overage: KES 3.20/min</div>
                  </div>
                </div>

                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center justify-between gap-3">
                  <div>
                    <span className="font-bold">Transparent Billing Separation:</span> Communication costs are{' '}
                    <span className="font-semibold underline">
                      {subscription?.communication_billing_model?.replace('_', ' ') || 'billed separately'}
                    </span>
                    . They are never hidden or invisibly bundled into your AfyaCare software licence.
                  </div>
                  <span className="px-2 py-1 bg-emerald-700 text-white font-mono font-bold rounded text-[11px] shrink-0">
                    KES {(subscription?.communication_cost_kes || 4500).toLocaleString()}/mo
                  </span>
                </div>
              </div>
            </div>

            {/* Right Col: Quick Bill Breakdown & Payment */}
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-slate-700" />
                  Monthly Billing Summary
                </h3>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>AfyaCare {currentPlanTier.toUpperCase()} Plan</span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {(subscription?.monthly_fee_kes || 3500).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      {subscription?.communication_provider_name || 'RP Digital'} (
                      {subscription?.communication_bouquet || 'STANDARD'})
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {(subscription?.communication_cost_kes || 4500).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Overages &amp; Add-ons</span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {(subscription?.overage_cost_kes || 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-sm">
                    <span className="font-bold text-slate-900">Total Monthly Due</span>
                    <span className="font-mono font-black text-emerald-700 text-base">
                      KES {(subscription?.total_monthly_bill_kes || 8000).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => setShowMpesaModal(true)}
                    className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Pay KES {(subscription?.total_monthly_bill_kes || 8000).toLocaleString()} via M-Pesa</span>
                  </button>
                  <p className="text-[10px] text-slate-400 text-center mt-2">
                    Automated STK push to registered pharmacist Safaricom number
                  </p>
                </div>
              </div>

              {/* Support & SLA Tier */}
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 text-xs space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Support Level: {pkgDetails?.support_level?.replace('_', ' ').toUpperCase() || 'PRIORITY 24/7 WHATSAPP'}
                </div>
                <p className="text-slate-500 text-[11px]">
                  Includes dedicated Kenya-based clinical support, regulatory PPB compliance updates, and daily automated encrypted cloud backups.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. USAGE DASHBOARD TAB (Requirement 11: USED, LIMIT, REMAINING, OVERAGE) */}
      {/* ========================================================================= */}
      {activeTab === 'usage' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  Live Resource Quota &amp; Usage Metering
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time telemetry tracked across staff seats, patient records, SMS, WhatsApp, and API calls.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="flex items-center gap-1 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> &lt;80% Normal
                </span>
                <span className="flex items-center gap-1 text-amber-700 ml-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> 80% Warning
                </span>
                <span className="flex items-center gap-1 text-orange-700 ml-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" /> 90% Strong
                </span>
                <span className="flex items-center gap-1 text-rose-700 ml-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> 100% Policy
                </span>
              </div>
            </div>

            {/* Grid of 10 Metered Resources */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
              {metricsList.map((m) => {
                const Icon = m.icon;
                const { pct, remaining, overage, level } = computeStatus(m.used, m.limit);

                let barColor = 'bg-emerald-500';
                let cardBorder = 'border-slate-200';
                let badgeColor = 'bg-slate-100 text-slate-800';

                if (level === 'critical') {
                  barColor = 'bg-rose-500';
                  cardBorder = 'border-rose-300 bg-rose-50/20';
                  badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
                } else if (level === 'strong_warning') {
                  barColor = 'bg-orange-500';
                  cardBorder = 'border-orange-300 bg-orange-50/20';
                  badgeColor = 'bg-orange-100 text-orange-800 border-orange-300';
                } else if (level === 'warning') {
                  barColor = 'bg-amber-500';
                  cardBorder = 'border-amber-300 bg-amber-50/20';
                  badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
                }

                return (
                  <div key={m.id} className={`p-4 rounded-xl border ${cardBorder} space-y-3`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-slate-900">{m.name}</h4>
                          <span className="text-[10px] text-slate-400 font-mono">
                            Overage: {m.overageCost}
                          </span>
                        </div>
                      </div>

                      <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold border ${badgeColor}`}>
                        {pct}% Used
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${barColor} transition-all duration-500`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>

                    {/* 4 Quantities Strip: USED, LIMIT, REMAINING, OVERAGE (Requirement 11) */}
                    <div className="grid grid-cols-4 gap-1.5 pt-1 text-[11px] font-mono">
                      <div className="bg-slate-50 p-1.5 rounded border border-slate-100 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Used</div>
                        <div className="font-bold text-slate-800 mt-0.5">{m.used.toLocaleString()}</div>
                      </div>

                      <div className="bg-slate-50 p-1.5 rounded border border-slate-100 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Limit</div>
                        <div className="font-bold text-slate-800 mt-0.5">{m.limit.toLocaleString()}</div>
                      </div>

                      <div className="bg-slate-50 p-1.5 rounded border border-slate-100 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Remaining</div>
                        <div
                          className={`font-bold mt-0.5 ${
                            remaining === 0 ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {remaining.toLocaleString()}
                        </div>
                      </div>

                      <div className="bg-slate-50 p-1.5 rounded border border-slate-100 text-center">
                        <div className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Overage</div>
                        <div
                          className={`font-bold mt-0.5 ${
                            overage > 0 ? 'text-rose-600' : 'text-slate-400'
                          }`}
                        >
                          {overage > 0 ? `+${overage.toLocaleString()}` : '0'}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. BILLING & INVOICES TAB (Requirement 12: Software + Comms + Addons) */}
      {/* ========================================================================= */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          {/* Transparent Line-Item Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  Itemised Billing Breakdown (Current Cycle)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Transparent itemisation separating software licence from carrier telecom charges.
                </p>
              </div>

              <button
                onClick={() => showToast('PDF invoice downloaded: AFYA-INV-2026-10-8219.pdf')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Download Invoice (PDF)</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <tr>
                    <th className="px-4 py-3">Line Item Description</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Rate Model</th>
                    <th className="px-4 py-3 text-right">Amount (KES)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      AfyaCare {currentPlanTier.toUpperCase()} Software Licence (Monthly)
                      <div className="text-[11px] text-slate-500 font-normal">
                        POS, FEFO inventory, chronic care CRM, 5 staff users, 1 facility branch
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        Software Core
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">Fixed Monthly Subscription</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      KES {(subscription?.monthly_fee_kes || 3500).toLocaleString()}
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {subscription?.communication_provider_name || 'RP Digital'} Telecom Bouquet (
                      {subscription?.communication_bouquet || 'STANDARD'})
                      <div className="text-[11px] text-slate-500 font-normal">
                        3,000 SMS messages, 1,000 WhatsApp alerts, 60 interactive voice minutes
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">
                        Telecommunications
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {subscription?.communication_billing_model?.replace('_', ' ').toUpperCase() || 'BILLED SEPARATELY'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      KES {(subscription?.communication_cost_kes || 4500).toLocaleString()}
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      Communication Overages &amp; SMS Add-ons
                      <div className="text-[11px] text-slate-500 font-normal">
                        {subscription?.overage_cost_kes && subscription.overage_cost_kes > 0
                          ? 'Extra consumption billed at standard unit rates'
                          : 'Zero overage incurred this cycle'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                        Consumption Overage
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">Metered Usage</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      KES {(subscription?.overage_cost_kes || 0).toLocaleString()}
                    </td>
                  </tr>

                  <tr className="bg-slate-50/80 font-bold">
                    <td className="px-4 py-3 text-slate-900" colSpan={3}>
                      Total Monthly Due (Inclusive of Kenya Statutory VAT where applicable)
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-800 text-sm font-black">
                      KES {(subscription?.total_monthly_bill_kes || 8000).toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Past Invoices History */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-600" />
              Invoice &amp; Payment History
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <tr>
                    <th className="px-4 py-2.5">Invoice #</th>
                    <th className="px-4 py-2.5">Period</th>
                    <th className="px-4 py-2.5">Amount</th>
                    <th className="px-4 py-2.5">Payment Method</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">INV-2026-09-001</td>
                    <td className="px-4 py-3 text-slate-600">01 Sep 2026 – 30 Sep 2026</td>
                    <td className="px-4 py-3 font-bold text-slate-900">KES 8,000</td>
                    <td className="px-4 py-3 font-sans text-slate-700">M-Pesa STK (0712***678)</td>
                    <td className="px-4 py-3 font-sans">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        PAID
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-sans">
                      <button
                        onClick={() => showToast('Receipt downloaded for INV-2026-09-001')}
                        className="text-emerald-700 hover:text-emerald-800 underline font-semibold"
                      >
                        Receipt
                      </button>
                    </td>
                  </tr>

                  <tr>
                    <td className="px-4 py-3 font-semibold text-slate-900">INV-2026-08-001</td>
                    <td className="px-4 py-3 text-slate-600">01 Aug 2026 – 31 Aug 2026</td>
                    <td className="px-4 py-3 font-bold text-slate-900">KES 8,000</td>
                    <td className="px-4 py-3 font-sans text-slate-700">M-Pesa STK (0712***678)</td>
                    <td className="px-4 py-3 font-sans">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        PAID
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-sans">
                      <button
                        onClick={() => showToast('Receipt downloaded for INV-2026-08-001')}
                        className="text-emerald-700 hover:text-emerald-800 underline font-semibold"
                      >
                        Receipt
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. COMPARISON & PRICING TAB (Requirement 10: Comparison Table) */}
      {/* ========================================================================= */}
      {activeTab === 'comparison' && (
        <PackageComparisonPage
          activePharmacy={activePharmacy}
          onRefreshParent={() => {
            loadSubscriptionData();
            onRefreshParent();
          }}
          onSelectTier={() => {
            loadSubscriptionData();
            onRefreshParent();
          }}
        />
      )}

      {/* MODAL 1: Change / Upgrade Plan Modal (Direct Self-Service Activation, No Approval Needed) */}
      {showUpgradeModal && (
        <PackageComparisonModal
          isOpen={true}
          onClose={() => setShowUpgradeModal(false)}
          currentPlan={currentPlanTier}
          pharmacyId={activePharmacy.id}
          onPlanChanged={(newPlan) => {
            setShowUpgradeModal(false);
            if (activePharmacy) {
              activePharmacy.subscription_plan = newPlan;
            }
            showToast(`Package successfully updated to ${newPlan.toUpperCase()} with immediate effect! (No SuperAdmin approval required)`);
            loadSubscriptionData();
            onRefreshParent();
          }}
        />
      )}

      {/* MODAL 2: Change Communication Provider & Bouquet (Requirement 1 & 3) */}
      {showChangeBouquetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <PhoneCall className="w-5 h-5 text-emerald-600" />
                  Select Carrier &amp; Communication Bouquet
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Change communication provider and bouquet tier independently from your AfyaCare software plan.
                </p>
              </div>
              <button
                onClick={() => setShowChangeBouquetModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Choose Communication Provider (Carrier Gateway)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'RP_DIGITAL', name: 'RP Digital', badge: 'Active Partner' },
                    { id: 'MOBILE_SASA', name: 'Mobile Sasa', badge: 'High Volume SMS' },
                    { id: 'CELLCOM', name: 'Cellcom Africa', badge: 'Interactive Voice' },
                  ].map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => setTargetProviderId(prov.id)}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        targetProviderId === prov.id
                          ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold text-xs text-slate-900">{prov.name}</div>
                      <span className="text-[10px] text-emerald-700 font-medium">{prov.badge}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Select Bouquet Tier for {targetProviderId}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['BASIC', 'STANDARD', 'PREMIUM'] as CommunicationBouquet[]).map((bouquetTier) => {
                    const matched = providerBouquets.find(
                      (b) => b.provider_id === targetProviderId && b.bouquet_tier === bouquetTier
                    );
                    const isSelected = targetBouquetTier === bouquetTier;
                    const price = matched?.monthly_price_kes || (bouquetTier === 'BASIC' ? 1400 : bouquetTier === 'STANDARD' ? 4500 : 9200);

                    return (
                      <div
                        key={bouquetTier}
                        onClick={() => setTargetBouquetTier(bouquetTier)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">{bouquetTier} BOUQUET</span>
                          {bouquetTier === 'STANDARD' && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                              POPULAR
                            </span>
                          )}
                        </div>

                        <div className="text-sm font-black text-emerald-700 mt-2 font-mono">
                          KES {price.toLocaleString()} <span className="text-[10px] font-normal text-slate-500">/ mo</span>
                        </div>

                        <div className="space-y-1 mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                          <div>💬 {matched?.sms_quantity || (bouquetTier === 'BASIC' ? 1000 : bouquetTier === 'STANDARD' ? 3000 : 7500)} SMS</div>
                          <div>📱 {matched?.whatsapp_quantity || (bouquetTier === 'BASIC' ? 0 : bouquetTier === 'STANDARD' ? 1000 : 3500)} WhatsApp</div>
                          <div>🎙️ {matched?.voice_minutes || (bouquetTier === 'BASIC' ? 0 : bouquetTier === 'STANDARD' ? 60 : 180)} Voice Mins</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowChangeBouquetModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleChangeBouquet}
                disabled={actionLoading}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? 'Updating Bouquet...' : 'Confirm Bouquet Selection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: M-Pesa STK Push Payment Modal */}
      {showMpesaModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
                  M
                </span>
                <h3 className="text-sm font-bold text-slate-900">M-Pesa Express STK Payment</h3>
              </div>
              <button
                onClick={() => setShowMpesaModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-950">
              Amount to Pay: <strong className="font-mono text-sm">KES {mpesaAmount.toLocaleString()}</strong> for{' '}
              <strong className="underline">{activePharmacy.name}</strong> monthly subscription.
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Safaricom M-Pesa Phone Number
                </label>
                <input
                  type="text"
                  value={mpesaPhone}
                  onChange={(e) => setMpesaPhone(e.target.value)}
                  placeholder="07XXXXXXXX"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {mpesaStatus === 'pushing' && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2 animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-600" />
                  <span>Pushing PIN prompt to handset {mpesaPhone}... Check your phone.</span>
                </div>
              )}

              {mpesaStatus === 'success' && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>M-Pesa payment received! Receipt sent via SMS.</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowMpesaModal(false)}
                disabled={mpesaStatus !== 'idle'}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSimulateMpesa}
                disabled={mpesaStatus !== 'idle'}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {mpesaStatus === 'pushing' ? 'Sending Prompt...' : 'Send M-Pesa STK Prompt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
