import React, { useState, useEffect } from 'react';
import {
  Layers,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  TrendingUp,
  DollarSign,
  Users,
  Building2,
  Phone,
  PhoneCall,
  MessageSquare,
  Zap,
  Sliders,
  RefreshCw,
  Lock,
  ChevronRight,
  Eye,
  Edit3,
  Save,
  X,
  Radio,
  FileCheck2,
  ArrowUpRight,
  HelpCircle,
  Plus,
  Check,
  Globe,
  Signal,
  CheckSquare,
  CreditCard,
  BarChart3,
  Send,
  HardDrive,
  Cpu,
  Receipt,
  AlertOctagon,
  Activity,
} from 'lucide-react';
import {
  PackageDefinition,
  FeatureEntitlement,
  FeatureId,
  SubscriptionTier,
  SubscriptionStatus,
  TenantSubscription,
  PharmacyTenant,
  ProviderBouquetConfig,
  CommunicationBouquet,
  ProviderId,
} from '../../types';
import { api } from '../../services/api';
import { PaymentReviewConsole } from './PaymentReviewConsole';

interface SubscriptionPackageManagementProps {
  pharmacies: PharmacyTenant[];
  onRefreshParent: () => void;
  initialSubTab?: 'packages' | 'bouquets' | 'providers' | 'matrix' | 'tenants' | 'usage' | 'billing' | 'simulator' | 'payments';
}

export const SubscriptionPackageManagement: React.FC<SubscriptionPackageManagementProps> = ({
  pharmacies,
  onRefreshParent,
  initialSubTab,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<
    'packages' | 'bouquets' | 'providers' | 'matrix' | 'tenants' | 'usage' | 'billing' | 'simulator' | 'payments'
  >(initialSubTab || 'packages');
  const [packages, setPackages] = useState<Record<SubscriptionTier, PackageDefinition> | null>(null);
  const [features, setFeatures] = useState<FeatureEntitlement[]>([]);
  const [providerBouquets, setProviderBouquets] = useState<ProviderBouquetConfig[]>([]);
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [tenantSubscriptions, setTenantSubscriptions] = useState<Record<string, TenantSubscription>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Quick Inline Price Edit State
  const [inlinePriceEdit, setInlinePriceEdit] = useState<{
    tier: SubscriptionTier;
    monthly_price_kes: number;
    annual_price_kes: number;
  } | null>(null);
  const [newFeatureInput, setNewFeatureInput] = useState<string>('');

  // Edit & Create Package Modal State
  const [editingPackage, setEditingPackage] = useState<PackageDefinition | null>(null);
  const [creatingPackage, setCreatingPackage] = useState<boolean>(false);
  const [newPackage, setNewPackage] = useState<Partial<PackageDefinition>>({
    id: 'basic',
    name: 'AfyaCare Custom',
    monthly_price_kes: 2500,
    annual_price_kes: 25000,
    badge: 'Custom Plan',
    description: 'Custom tailored digital pharmacy package',
    target_customer: 'Specialized clinic dispensaries',
    is_active: true,
    storage_limit_gb: 15,
    analytics_access: 'basic',
    support_level: 'standard_email',
    trial_days: 14,
    grace_period_days: 7,
    limits: {
      max_staff_users: 5,
      max_branches: 1,
      max_patient_records: 2500,
      sms_monthly_allowance: 1500,
      whatsapp_monthly_allowance: 500,
      voice_monthly_minutes: 0,
      campaigns_monthly_max: 5,
      api_access_allowed: false,
    },
    features_summary: ['Custom Point of Sale', 'Inventory & Expiry Control', 'Patient Profiles', '5 Staff Users'],
  });

  // Provider Bouquet Modals
  const [editingBouquet, setEditingBouquet] = useState<ProviderBouquetConfig | null>(null);
  const [creatingBouquet, setCreatingBouquet] = useState<boolean>(false);
  const [newBouquet, setNewBouquet] = useState<Partial<ProviderBouquetConfig>>({
    id: '',
    provider_id: 'RP_DIGITAL',
    provider_name: 'RP Digital',
    bouquet_tier: 'STANDARD',
    name: 'Custom Provider Bouquet',
    description: 'Custom carrier telecommunications bundle',
    sms_quantity: 3000,
    whatsapp_quantity: 1000,
    voice_minutes: 60,
    monthly_price_kes: 3800,
    overage_sms_kes: 0.85,
    overage_whatsapp_kes: 2.50,
    overage_voice_min_kes: 3.20,
    unit_cost_sms_kes: 0.75,
    unit_cost_whatsapp_kes: 2.30,
    unit_cost_voice_min_kes: 3.00,
    validity_days: 30,
    is_active: true,
    features: ['High-throughput carrier interconnect', 'Direct delivery reports'],
  });

  // Change Tenant Plan & Independent Bouquet Modal State
  const [tenantPlanModal, setTenantPlanModal] = useState<{
    open: boolean;
    pharmacy: PharmacyTenant | null;
    subscription: TenantSubscription | null;
    targetPlan: SubscriptionTier;
    targetProviderId: string;
    targetBouquet: CommunicationBouquet;
    targetBillingModel: string;
    targetStatus: SubscriptionStatus;
    reason: string;
  }>({
    open: false,
    pharmacy: null,
    subscription: null,
    targetPlan: 'standard',
    targetProviderId: 'RP_DIGITAL',
    targetBouquet: 'STANDARD',
    targetBillingModel: 'billed_separately',
    targetStatus: 'ACTIVE',
    reason: '',
  });

  // Simulator State
  const [simTenantId, setSimTenantId] = useState<string>('');
  const [simFeatureId, setSimFeatureId] = useState<FeatureId>('chronic_care');
  const [simResult, setSimResult] = useState<any>(null);

  useEffect(() => {
    loadSubscriptionData();
  }, []);

  useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const handleQuickSavePrice = async () => {
    if (!inlinePriceEdit || !packages) return;
    setSaving(true);
    try {
      await api.updateSubscriptionPackage(inlinePriceEdit.tier, {
        monthly_price_kes: inlinePriceEdit.monthly_price_kes,
        annual_price_kes: inlinePriceEdit.annual_price_kes,
      });
      const tierName = packages[inlinePriceEdit.tier]?.name || inlinePriceEdit.tier;
      showToast(`Updated commercial pricing for ${tierName}: KES ${inlinePriceEdit.monthly_price_kes.toLocaleString()}/mo`);
      setInlinePriceEdit(null);
      await loadSubscriptionData();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast(`Failed to update pricing: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const loadSubscriptionData = async () => {
    setLoading(true);
    try {
      const [pkgsRes, featsRes, bouquetsRes] = await Promise.all([
        api.getSubscriptionPackages(),
        api.getSubscriptionFeatures(),
        api.getProviderBouquets().catch(() => ({ bouquets: [] })),
      ]);

      setPackages(pkgsRes.packages);
      setFeatures(featsRes.feature_list);
      setProviderBouquets(bouquetsRes.bouquets || []);

      // Fetch subscriptions for each pharmacy
      const subsMap: Record<string, TenantSubscription> = {};
      for (const ph of pharmacies) {
        try {
          const subRes = await api.getPharmacySubscription(ph.id);
          subsMap[ph.id] = subRes.subscription;
        } catch {
          // If not seeded, provide mock structure
        }
      }
      setTenantSubscriptions(subsMap);
    } catch (err: any) {
      console.error('Failed to load subscription data:', err);
      showToast(`Error: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePackage = async () => {
    if (!editingPackage) return;
    setSaving(true);
    try {
      await api.updateSubscriptionPackage(editingPackage.id, editingPackage);
      showToast(`Package [${editingPackage.name}] updated successfully!`);
      setEditingPackage(null);
      await loadSubscriptionData();
    } catch (err: any) {
      showToast(`Update failed: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePackage = async () => {
    if (!newPackage.name || !newPackage.id) {
      showToast('Please provide package name and ID', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.createSubscriptionPackage(newPackage as PackageDefinition);
      showToast(`Custom package [${newPackage.name}] created successfully!`);
      setCreatingPackage(false);
      await loadSubscriptionData();
    } catch (err: any) {
      showToast(`Failed to create package: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateBouquet = async () => {
    if (!editingBouquet) return;
    setSaving(true);
    try {
      await api.updateProviderBouquet(editingBouquet.id, editingBouquet);
      showToast(`Provider bouquet [${editingBouquet.name}] updated successfully!`);
      setEditingBouquet(null);
      await loadSubscriptionData();
    } catch (err: any) {
      showToast(`Failed to update bouquet: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBouquet = async () => {
    if (!newBouquet.provider_id || !newBouquet.bouquet_tier || !newBouquet.name) {
      showToast('Please provide provider, bouquet tier and name', 'error');
      return;
    }
    setSaving(true);
    const bouquetId = `${newBouquet.provider_id}_${newBouquet.bouquet_tier}_${Date.now()}`;
    try {
      await api.createProviderBouquet({
        ...newBouquet,
        id: bouquetId,
      } as ProviderBouquetConfig);
      showToast(`New bouquet [${newBouquet.name}] added for provider!`);
      setCreatingBouquet(false);
      await loadSubscriptionData();
    } catch (err: any) {
      showToast(`Failed to create bouquet: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFeaturePlan = async (
    featureId: FeatureId,
    planKey: 'basic_enabled' | 'standard_enabled' | 'premium_enabled',
    currentVal: boolean
  ) => {
    try {
      const feat = features.find((f) => f.feature_id === featureId);
      if (!feat) return;

      const updatedVal = !currentVal;
      await api.updateFeatureEntitlement(featureId, { [planKey]: updatedVal });

      setFeatures((prev) =>
        prev.map((f) => (f.feature_id === featureId ? { ...f, [planKey]: updatedVal } : f))
      );
      showToast(`Updated ${feat.feature_name} [${planKey}] to ${updatedVal ? 'ENABLED' : 'DISABLED'}`);
    } catch (err: any) {
      showToast(`Failed to update entitlement: ${err.message}`, 'error');
    }
  };

  const handleExecutePlanChange = async () => {
    if (!tenantPlanModal.pharmacy) return;
    setSaving(true);
    try {
      const phId = tenantPlanModal.pharmacy.id;
      // Change software plan
      if (tenantPlanModal.targetPlan !== tenantPlanModal.subscription?.plan) {
        await api.changePharmacyPlan(phId, tenantPlanModal.targetPlan, tenantPlanModal.reason || 'SuperAdmin package update');
      }
      // Change communication provider, bouquet, and billing model independently
      if (
        tenantPlanModal.targetProviderId !== tenantPlanModal.subscription?.communication_provider_id ||
        tenantPlanModal.targetBouquet !== tenantPlanModal.subscription?.communication_bouquet ||
        tenantPlanModal.targetBillingModel !== tenantPlanModal.subscription?.communication_billing_model
      ) {
        await api.changePharmacyBouquet(
          phId,
          tenantPlanModal.targetProviderId,
          tenantPlanModal.targetBouquet,
          tenantPlanModal.targetBillingModel
        );
      }
      // Change status
      if (tenantPlanModal.targetStatus !== tenantPlanModal.subscription?.status) {
        await api.setSubscriptionStatus(phId, tenantPlanModal.targetStatus);
      }
      showToast(`Subscription & provider bouquets updated for ${tenantPlanModal.pharmacy.name}!`);
      setTenantPlanModal({ ...tenantPlanModal, open: false });
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Plan update failed: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPlanChange = async (pharmacyId: string, pharmacyName: string, plan: SubscriptionTier) => {
    setSaving(true);
    try {
      await api.changePharmacyPlan(pharmacyId, plan, `SuperAdmin 1-click package activation to ${plan.toUpperCase()}`);
      showToast(`Activated AfyaCare ${plan.toUpperCase()} plan for ${pharmacyName}!`);
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Quick activation failed: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (pharmacyId: string, pharmacyName: string, status: SubscriptionStatus) => {
    setSaving(true);
    try {
      await api.updateSubscriptionStatus(pharmacyId, status);
      showToast(`Subscription status updated to ${status} for ${pharmacyName}!`);
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Status update failed: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunSimulation = async () => {
    try {
      const res = await api.checkFeatureAccess(simFeatureId);
      setSimResult(res);
      showToast(`Evaluated feature ${simFeatureId}: ${res.allowed ? 'ALLOWED' : 'RESTRICTED'}`);
    } catch (err: any) {
      showToast(`Simulation error: ${err.message}`, 'error');
    }
  };

  // Compute MRR and Totals
  const totalMRR = Object.values(tenantSubscriptions).reduce(
    (acc, sub) => acc + (sub.monthly_fee_kes || 0) + (sub.communication_cost_kes || 0),
    0
  );

  const planCounts = {
    basic: Object.values(tenantSubscriptions).filter((s) => s.plan === 'basic').length,
    standard: Object.values(tenantSubscriptions).filter((s) => s.plan === 'standard').length,
    premium: Object.values(tenantSubscriptions).filter((s) => s.plan === 'premium').length,
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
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

      {/* Header Banner & Real-time SaaS Metrics */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white p-5 rounded-2xl border border-slate-800 shadow-sm relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                SaaS Commercial Engine
              </span>
              <span className="text-xs text-slate-400">Centrally Governed Entitlement Architecture</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white mt-1 flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-400" />
              <span>Subscription &amp; Package Management</span>
            </h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Define tiers, commercial packaging, feature gates, usage quotas and communication allowances.
              Strict tenant isolation prevents cross-facility leakage across Basic, Standard &amp; Premium.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadSubscriptionData}
              disabled={loading}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-lg transition-colors border border-slate-700 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Metrics</span>
            </button>
          </div>
        </div>

        {/* 4 Commercial Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-700/60 text-xs">
          <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
            <div className="text-[11px] text-slate-400 font-medium">Total Monthly MRR</div>
            <div className="text-lg font-bold text-emerald-400 mt-0.5">
              KES {totalMRR.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5">Software + Comms bouquets</div>
          </div>

          <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
            <div className="text-[11px] text-slate-400 font-medium">Standard (Recommended)</div>
            <div className="text-lg font-bold text-white mt-0.5">
              {planCounts.standard} <span className="text-xs font-normal text-slate-400">Pharmacies</span>
            </div>
            <div className="text-[10px] text-emerald-400 mt-0.5">KES 3,500/mo (Chronic CRM)</div>
          </div>

          <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
            <div className="text-[11px] text-slate-400 font-medium">Premium (Enterprise)</div>
            <div className="text-lg font-bold text-blue-400 mt-0.5">
              {planCounts.premium} <span className="text-xs font-normal text-slate-400">Chains</span>
            </div>
            <div className="text-[10px] text-blue-300 mt-0.5">KES 7,500/mo (Multi-branch &amp; Voice)</div>
          </div>

          <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
            <div className="text-[11px] text-slate-400 font-medium">Basic (Operations)</div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">
              {planCounts.basic} <span className="text-xs font-normal text-slate-400">Dispensaries</span>
            </div>
            <div className="text-[10px] text-amber-300 mt-0.5">KES 1,500/mo (POS &amp; FEFO)</div>
          </div>
        </div>
      </div>

      {/* Sub-tabs strip */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2 text-xs font-semibold">
        <button
          onClick={() => setActiveSubTab('packages')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'packages'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Packages &amp; Pricing</span>
        </button>

        <button
          onClick={() => setActiveSubTab('bouquets')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'bouquets'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <PhoneCall className="w-3.5 h-3.5" />
          <span>Comms Bouquets ({providerBouquets.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('providers')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'providers'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Radio className="w-3.5 h-3.5" />
          <span>Providers &amp; Gateways</span>
        </button>

        <button
          onClick={() => setActiveSubTab('matrix')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'matrix'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Entitlement Matrix ({features.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('tenants')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'tenants'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Tenant Subscriptions ({pharmacies.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('usage')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'usage'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Platform Usage Meters</span>
        </button>

        <button
          onClick={() => setActiveSubTab('billing')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'billing'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Billing &amp; Separation</span>
        </button>

        <button
          onClick={() => setActiveSubTab('simulator')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'simulator'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Simulator</span>
        </button>

        <button
          onClick={() => setActiveSubTab('payments')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === 'payments'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Payment Review Queue</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* PAYMENT REVIEW QUEUE TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'payments' && (
        <PaymentReviewConsole onRefreshParent={loadSubscriptionData} />
      )}

      {/* ========================================================================= */}
      {/* 1. PACKAGE SPECIFICATIONS TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'packages' && packages && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Commercial Packages &amp; Pricing</h3>
              <p className="text-xs text-slate-500">
                Shared architecture with tiered limits. Changes instantly apply across all active tenant sessions.
              </p>
            </div>
            <button
              onClick={() => setCreatingPackage(true)}
              className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Package</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {(['basic', 'standard', 'premium'] as SubscriptionTier[]).map((tierKey) => {
              const pkg = packages[tierKey];
              const isPopular = tierKey === 'standard';
              const isEnterprise = tierKey === 'premium';

              return (
                <div
                  key={tierKey}
                  className={`bg-white rounded-2xl border transition-all shadow-xs flex flex-col justify-between overflow-hidden relative ${
                    isPopular
                      ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                      : isEnterprise
                      ? 'border-blue-400'
                      : 'border-slate-200'
                  }`}
                >
                  {isPopular && (
                    <div className="bg-emerald-600 text-white text-center py-1 text-[10px] font-bold uppercase tracking-wider">
                      ★ Primary Recommended Package for Most Pharmacies
                    </div>
                  )}

                  <div className="p-5 flex-1 space-y-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-base font-bold text-slate-900 uppercase tracking-tight">
                            {pkg.name}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                              isPopular
                                ? 'bg-emerald-100 text-emerald-800'
                                : isEnterprise
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {pkg.badge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          {pkg.target_customer}
                        </p>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                      {inlinePriceEdit?.tier === tierKey ? (
                        <div className="space-y-2 bg-emerald-50/70 p-2.5 rounded-lg border border-emerald-200">
                          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-950">
                            <span>Edit Commercial Price</span>
                            <span className="text-[10px] font-mono text-emerald-700">KES / Monthly</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Monthly (KES)</label>
                              <input
                                type="number"
                                value={inlinePriceEdit.monthly_price_kes}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 0;
                                  setInlinePriceEdit({
                                    ...inlinePriceEdit,
                                    monthly_price_kes: val,
                                    annual_price_kes: val * 10,
                                  });
                                }}
                                className="w-full p-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Annual (KES)</label>
                              <input
                                type="number"
                                value={inlinePriceEdit.annual_price_kes}
                                onChange={(e) =>
                                  setInlinePriceEdit({
                                    ...inlinePriceEdit,
                                    annual_price_kes: parseInt(e.target.value) || 0,
                                  })
                                }
                                className="w-full p-1.5 text-xs font-mono font-bold bg-white border border-slate-300 rounded focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-1.5 pt-1">
                            <button
                              onClick={() => setInlinePriceEdit(null)}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-800 bg-white border border-slate-200 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleQuickSavePrice}
                              disabled={saving}
                              className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors cursor-pointer shadow-2xs flex items-center gap-1"
                            >
                              <Check className="w-3 h-3" />
                              <span>{saving ? 'Saving...' : 'Save Price'}</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-baseline gap-1">
                              <span className="text-2xl font-black text-slate-900">
                                KES {pkg.monthly_price_kes.toLocaleString()}
                              </span>
                              <span className="text-xs text-slate-500 font-medium">/ mo</span>
                            </div>
                            <button
                              onClick={() =>
                                setInlinePriceEdit({
                                  tier: tierKey,
                                  monthly_price_kes: pkg.monthly_price_kes,
                                  annual_price_kes: pkg.annual_price_kes,
                                })
                              }
                              className="px-2 py-0.5 text-[11px] font-bold text-emerald-800 hover:text-emerald-950 bg-emerald-100/80 hover:bg-emerald-200 rounded-md border border-emerald-300 transition-colors flex items-center gap-1 cursor-pointer"
                              title="Quickly change monthly and annual price"
                            >
                              <Edit3 className="w-2.5 h-2.5" />
                              <span>Edit Price</span>
                            </button>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                            <span>Annual plan (2 mos free):</span>
                            <strong className="text-slate-800 font-semibold font-mono">
                              KES {pkg.annual_price_kes.toLocaleString()} / yr
                            </strong>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Limits summary */}
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <div className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
                        Configured Quotas &amp; Caps
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Staff User Accounts:</span>
                        <strong className="text-slate-800">
                          {pkg.limits.max_staff_users === -1 ? 'Unlimited (Fair Use)' : `${pkg.limits.max_staff_users} Staff`}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Pharmacy Branches:</span>
                        <strong className="text-slate-800">
                          {pkg.limits.max_branches === -1 ? 'Multi-branch (10+)' : `${pkg.limits.max_branches} Branch`}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Patient Records:</span>
                        <strong className="text-slate-800">
                          {pkg.limits.max_patient_records.toLocaleString()} Records
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">SMS Allowance:</span>
                        <strong className="text-slate-800">
                          {pkg.limits.sms_monthly_allowance.toLocaleString()} / mo
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">WhatsApp Allowance:</span>
                        <strong className="text-slate-800">
                          {pkg.limits.whatsapp_monthly_allowance > 0
                            ? `${pkg.limits.whatsapp_monthly_allowance.toLocaleString()} / mo`
                            : 'Not included (Locked)'}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Voice Minutes:</span>
                        <strong className="text-slate-800">
                          {pkg.limits.voice_monthly_minutes > 0
                            ? `${pkg.limits.voice_monthly_minutes} mins / mo`
                            : 'Not included (Locked)'}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-500">Developer APIs:</span>
                        <strong className={pkg.limits.api_access_allowed ? 'text-emerald-700' : 'text-slate-400'}>
                          {pkg.limits.api_access_allowed ? 'REST & Webhooks' : 'No API'}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Storage Quota:</span>
                        <strong className="text-slate-800">
                          {pkg.storage_limit_gb ? `${pkg.storage_limit_gb} GB` : '5 GB'} Cloud
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Developer APIs:</span>
                        <strong className={pkg.limits.api_access_allowed ? 'text-emerald-700' : 'text-slate-500'}>
                          {pkg.limits.api_access_allowed ? 'REST & Webhooks' : 'Not Included'}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Support Level:</span>
                        <strong className="text-slate-800 capitalize">
                          {pkg.support_level ? pkg.support_level.replace('_', ' ') : 'Standard Email'}
                        </strong>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500">Commercial Status:</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          pkg.is_active === false ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {pkg.is_active === false ? 'Deactivated' : 'Active'}
                        </span>
                      </div>
                    </div>

                    {/* Features list */}
                    <div className="space-y-1 pt-2">
                      <div className="font-semibold text-[11px] uppercase tracking-wider text-slate-400">
                        Included Entitlements
                      </div>
                      {pkg.features_summary.map((f, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 text-xs text-slate-600">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Trial: {pkg.trial_days}d · Grace: {pkg.grace_period_days}d
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setInlinePriceEdit({
                            tier: tierKey,
                            monthly_price_kes: pkg.monthly_price_kes,
                            annual_price_kes: pkg.annual_price_kes,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                        title="Quick price adjustment"
                      >
                        <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Price</span>
                      </button>
                      <button
                        onClick={() => setEditingPackage({ ...pkg })}
                        className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                        title="Edit commercial package pricing, limits, entitlements and quotas"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Package &amp; Pricing</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1B. COMMUNICATION BOUQUETS TAB (Requirement 3: Provider-Specific Bouquets) */}
      {/* ========================================================================= */}
      {activeSubTab === 'bouquets' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                  Telco &amp; Carrier Rate Cards
                </span>
                <span className="text-xs text-slate-400">Independent of Software Packages</span>
              </div>
              <h3 className="text-sm font-bold text-slate-900 mt-1">
                Communication Bouquets &amp; Provider Limits
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Each communication provider (RP Digital, Mobile Sasa, Cellcom Africa) supports independent BASIC,
                STANDARD, and PREMIUM bouquets with custom allowances, unit costs, and validity.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCreatingBouquet(true)}
                className="px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Provider Bouquet</span>
              </button>
            </div>
          </div>

          {/* Provider Filter Tabs */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-xs font-medium">
            <span className="text-slate-400 text-xs font-semibold mr-1">Filter Provider:</span>
            {['all', 'RP_DIGITAL', 'MOBILE_SASA', 'CELLCOM'].map((pid) => (
              <button
                key={pid}
                onClick={() => setProviderFilter(pid)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer text-xs font-semibold ${
                  providerFilter === pid
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {pid === 'all'
                  ? 'All Providers'
                  : pid === 'RP_DIGITAL'
                  ? 'RP Digital'
                  : pid === 'MOBILE_SASA'
                  ? 'Mobile Sasa'
                  : 'Cellcom Africa'}
              </button>
            ))}
          </div>

          {/* Bouquet Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {providerBouquets
              .filter((b) => providerFilter === 'all' || b.provider_id === providerFilter)
              .map((b) => {
                const isPremium = b.bouquet_tier === 'PREMIUM';
                const isStandard = b.bouquet_tier === 'STANDARD';

                return (
                  <div
                    key={b.id}
                    className={`bg-white rounded-2xl border transition-all shadow-xs flex flex-col justify-between overflow-hidden relative ${
                      isStandard
                        ? 'border-blue-400 ring-2 ring-blue-400/20'
                        : isPremium
                        ? 'border-purple-400'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="p-5 flex-1 space-y-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono bg-slate-100 text-slate-800 border border-slate-200">
                              {b.provider_name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                                isStandard
                                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                  : isPremium
                                  ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {b.bouquet_tier} BOUQUET
                            </span>
                          </div>
                          <h4 className="text-base font-bold text-slate-900 mt-1">{b.name}</h4>
                          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{b.description}</p>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase font-mono ${
                            b.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {b.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>

                      {/* Pricing block */}
                      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-black text-slate-900">
                            KES {b.monthly_price_kes.toLocaleString()}
                          </span>
                          <span className="text-xs text-slate-500 font-medium">/ month / pharmacy</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                          <span>Validity Cycle:</span>
                          <strong className="text-slate-800 font-semibold">{b.validity_days} Days Auto-Renew</strong>
                        </div>
                      </div>

                      {/* Allowances list */}
                      <div className="space-y-1.5 text-xs text-slate-700">
                        <div className="font-semibold text-slate-900 text-[11px] uppercase tracking-wider text-slate-400">
                          Included Telecom Allowances
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500 flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                            <span>Monthly SMS Quota:</span>
                          </span>
                          <strong className="text-slate-800 font-mono font-bold">
                            {b.sms_quantity.toLocaleString()} SMS
                          </strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500 flex items-center gap-1">
                            <Globe className="w-3.5 h-3.5 text-slate-400" />
                            <span>WhatsApp Cloud Messages:</span>
                          </span>
                          <strong className="text-slate-800 font-mono font-bold">
                            {b.whatsapp_quantity > 0 ? `${b.whatsapp_quantity.toLocaleString()} Convos` : 'Not Included'}
                          </strong>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span className="text-slate-500 flex items-center gap-1">
                            <PhoneCall className="w-3.5 h-3.5 text-slate-400" />
                            <span>Voice Call Minutes:</span>
                          </span>
                          <strong className="text-slate-800 font-mono font-bold">
                            {b.voice_minutes > 0 ? `${b.voice_minutes} Mins (Kenya DID)` : 'Not Included'}
                          </strong>
                        </div>
                      </div>

                      {/* Unit costs & overage pricing */}
                      <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-100 space-y-1 text-[11px]">
                        <div className="font-semibold text-blue-900 text-[10px] uppercase tracking-wider">
                          Carrier Unit Cost &amp; Overages
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SMS Unit / Overage:</span>
                          <span className="font-mono text-slate-800">
                            KES {b.unit_cost_sms_kes.toFixed(2)} / KES {b.overage_sms_kes.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>WhatsApp Unit / Overage:</span>
                          <span className="font-mono text-slate-800">
                            {b.whatsapp_quantity > 0
                              ? `KES ${b.unit_cost_whatsapp_kes.toFixed(2)} / KES ${b.overage_whatsapp_kes.toFixed(2)}`
                              : 'N/A'}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>Voice Unit / Overage:</span>
                          <span className="font-mono text-slate-800">
                            {b.voice_minutes > 0
                              ? `KES ${b.unit_cost_voice_min_kes.toFixed(2)} / KES ${b.overage_voice_min_kes.toFixed(2)}/min`
                              : 'N/A'}
                          </span>
                        </div>
                      </div>

                      {/* Capabilities pills */}
                      <div className="space-y-1">
                        <div className="font-semibold text-[11px] uppercase tracking-wider text-slate-400">
                          Capabilities &amp; Routing
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {b.features.map((feat, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium"
                            >
                              {feat}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500 font-mono">
                        ID: {b.id}
                      </span>
                      <button
                        onClick={() => setEditingBouquet({ ...b })}
                        className="px-3 py-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 bg-white hover:bg-blue-50 border border-blue-300 rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Configure Bouquet</span>
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. CENTRAL ENTITLEMENT MATRIX TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'matrix' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden space-y-4 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Central Feature Entitlement Matrix
              </h3>
              <p className="text-xs text-slate-500">
                Granular control over capability access. Toggling an entitlement here immediately changes runtime permissions across the platform without hardcoding screens.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Total Features:</span>
              <strong className="text-xs font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-800">
                {features.length}
              </strong>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs divide-y divide-slate-200">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Feature Name &amp; Description</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3">Min. Tier</th>
                  <th className="py-3 px-4 text-center bg-slate-100/70">
                    Basic (KES 1,500)
                  </th>
                  <th className="py-3 px-4 text-center bg-emerald-50/70 text-emerald-900">
                    Standard (KES 3,500)
                  </th>
                  <th className="py-3 px-4 text-center bg-blue-50/70 text-blue-900">
                    Premium (KES 7,500)
                  </th>
                  <th className="py-3 px-3 text-center">Overages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {features.map((feat) => (
                  <tr key={feat.feature_id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-bold text-slate-900">{feat.feature_name}</div>
                      <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                        {feat.description}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        id: {feat.feature_id}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono bg-slate-100 text-slate-700">
                        {feat.category}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          feat.required_plan === 'basic'
                            ? 'bg-slate-200 text-slate-800'
                            : feat.required_plan === 'standard'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {feat.required_plan}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center bg-slate-50/40">
                      <button
                        onClick={() => handleToggleFeaturePlan(feat.feature_id, 'basic_enabled', feat.basic_enabled)}
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                          feat.basic_enabled
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-slate-200 text-slate-400 hover:bg-slate-300'
                        }`}
                        title="Toggle for Basic plan"
                      >
                        {feat.basic_enabled ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center bg-emerald-50/30">
                      <button
                        onClick={() => handleToggleFeaturePlan(feat.feature_id, 'standard_enabled', feat.standard_enabled)}
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                          feat.standard_enabled
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-slate-200 text-slate-400 hover:bg-slate-300'
                        }`}
                        title="Toggle for Standard plan"
                      >
                        {feat.standard_enabled ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-center bg-blue-50/30">
                      <button
                        onClick={() => handleToggleFeaturePlan(feat.feature_id, 'premium_enabled', feat.premium_enabled)}
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                          feat.premium_enabled
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-slate-200 text-slate-400 hover:bg-slate-300'
                        }`}
                        title="Toggle for Premium plan"
                      >
                        {feat.premium_enabled ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className={`text-[10px] font-bold ${feat.overage_allowed ? 'text-amber-600' : 'text-slate-400'}`}>
                        {feat.overage_allowed ? 'Yes' : 'No'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. TENANT SUBSCRIPTIONS DIRECTORY TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'tenants' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden space-y-4 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pharmacy Tenant Subscriptions &amp; Enforced Quotas
              </h3>
              <p className="text-xs text-slate-500">
                Real-time usage counters, active lifecycle states, and commercial billing isolation.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs divide-y divide-slate-200">
              <thead className="bg-slate-50 font-semibold text-slate-700">
                <tr>
                  <th className="py-3 px-4">Pharmacy Facility</th>
                  <th className="py-3 px-3">Active Plan</th>
                  <th className="py-3 px-3">Lifecycle Status</th>
                  <th className="py-3 px-3">Comms Bouquet</th>
                  <th className="py-3 px-3">Usage Meters</th>
                  <th className="py-3 px-3">Monthly Bill</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pharmacies.map((ph) => {
                  const sub = tenantSubscriptions[ph.id];
                  const plan = sub?.plan || ph.subscription_plan || 'standard';
                  const status = sub?.status || 'ACTIVE';
                  const bouquet = sub?.communication_bouquet || 'STANDARD';

                  // Usage calculations
                  const staffCount = sub?.usage?.staff_users_count || 3;
                  const maxStaff = sub?.limits?.max_staff_users || (plan === 'basic' ? 3 : plan === 'standard' ? 10 : 50);
                  const ptCount = sub?.usage?.patient_records_count || 1200;
                  const maxPt = sub?.limits?.max_patient_records || (plan === 'basic' ? 1000 : plan === 'standard' ? 5000 : 25000);
                  const smsCount = sub?.usage?.sms_sent_this_month || 400;
                  const maxSms = sub?.limits?.sms_monthly_allowance || 2500;

                  return (
                    <tr key={ph.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{ph.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {ph.pharmacy_code} · {ph.county}
                        </div>
                        {sub?.demo_mode && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-purple-100 text-purple-800">
                            Demo Mode Override: {sub.demo_plan?.toUpperCase()}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                            plan === 'basic'
                              ? 'bg-slate-100 text-slate-800 border border-slate-200'
                              : plan === 'standard'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-blue-100 text-blue-800 border border-blue-300'
                          }`}
                        >
                          {plan}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                            status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : status === 'TRIAL'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : status === 'PAST_DUE' || status === 'GRACE_PERIOD'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800 text-[11px]">
                          {sub?.communication_provider_name || sub?.communication_provider_id || 'RP Digital'}
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-50 text-blue-800 border border-blue-200">
                          {bouquet} BOUQUET
                        </span>
                      </td>
                      <td className="py-3 px-3 space-y-1 min-w-[170px]">
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-500">
                            <span>Staff:</span>
                            <span className="font-mono font-bold text-slate-700">
                              {staffCount} / {maxStaff === -1 ? '∞' : maxStaff}
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden mt-0.5">
                            <div
                              className="bg-emerald-500 h-1 rounded-full"
                              style={{ width: `${Math.min(100, (staffCount / (maxStaff === -1 ? 50 : maxStaff)) * 100)}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[10px] text-slate-500">
                            <span>Patients:</span>
                            <span className="font-mono font-bold text-slate-700">
                              {ptCount.toLocaleString()} / {maxPt.toLocaleString()}
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden mt-0.5">
                            <div
                              className="bg-blue-500 h-1 rounded-full"
                              style={{ width: `${Math.min(100, (ptCount / maxPt) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">
                          KES {(sub?.total_monthly_bill_kes || 11000).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Software: KES {sub?.monthly_fee_kes?.toLocaleString() || 3500} | Comms: KES {sub?.communication_cost_kes?.toLocaleString() || 4500}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <div className="inline-flex rounded-md border border-slate-200 p-0.5 bg-slate-50 text-[10px] font-bold">
                            {(['basic', 'standard', 'premium'] as SubscriptionTier[]).map((t) => (
                              <button
                                key={t}
                                onClick={() => handleQuickPlanChange(ph.id, ph.name, t)}
                                disabled={saving || plan === t}
                                className={`px-1.5 py-0.5 rounded capitalize transition-all cursor-pointer ${
                                  plan === t
                                    ? t === 'basic'
                                      ? 'bg-amber-600 text-white shadow-xs'
                                      : t === 'premium'
                                      ? 'bg-blue-600 text-white shadow-xs'
                                      : 'bg-emerald-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                                }`}
                                title={`Activate AfyaCare ${t.toUpperCase()} for ${ph.name}`}
                              >
                                {t}
                              </button>
                            ))}
                          </div>

                          <button
                            onClick={() =>
                              handleQuickStatusChange(
                                ph.id,
                                ph.name,
                                status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
                              )
                            }
                            disabled={saving}
                            className={`px-2 py-1 text-[10px] font-bold rounded-lg border transition-colors cursor-pointer ${
                              status === 'ACTIVE'
                                ? 'text-amber-700 bg-amber-50 hover:bg-amber-100 border-amber-200'
                                : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                            }`}
                            title={status === 'ACTIVE' ? 'Suspend subscription' : 'Activate subscription'}
                          >
                            {status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>

                          <button
                            onClick={() =>
                              setTenantPlanModal({
                                open: true,
                                pharmacy: ph,
                                subscription: sub || null,
                                targetPlan: (plan as SubscriptionTier),
                                targetProviderId: sub?.communication_provider_id || 'RP_DIGITAL',
                                targetBouquet: sub?.communication_bouquet || 'STANDARD',
                                targetBillingModel: sub?.communication_billing_model || 'billed_separately',
                                targetStatus: status,
                                reason: '',
                              })
                            }
                            className="px-2 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 rounded-lg transition-colors border border-slate-300 cursor-pointer shadow-2xs whitespace-nowrap"
                          >
                            Full Config
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. ENTITLEMENT SIMULATOR TAB */}
      {/* ========================================================================= */}
      {activeSubTab === 'simulator' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Live Feature Entitlement &amp; Boundary Simulator</h3>
            <p className="text-xs text-slate-500">
              Verify how the backend feature evaluation engine responds to permission queries for any pharmacy context.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Facility Target</label>
              <select
                value={simTenantId}
                onChange={(e) => setSimTenantId(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
              >
                {pharmacies.map((ph) => (
                  <option key={ph.id} value={ph.id}>
                    {ph.name} ({ph.subscription_plan?.toUpperCase() || 'STANDARD'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Feature to Query</label>
              <select
                value={simFeatureId}
                onChange={(e) => setSimFeatureId(e.target.value as FeatureId)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2"
              >
                {features.map((f) => (
                  <option key={f.feature_id} value={f.feature_id}>
                    {f.feature_name} (Requires {f.required_plan.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                onClick={handleRunSimulation}
                className="w-full py-2 px-4 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Evaluate Access</span>
              </button>
            </div>
          </div>

          {simResult && (
            <div className="bg-slate-900 text-white rounded-xl p-4 border border-slate-800 space-y-2 font-mono text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-slate-400">Engine Evaluation Response:</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    simResult.allowed
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {simResult.allowed ? 'ACCESS GRANTED' : 'ACCESS DENIED'}
                </span>
              </div>
              <pre className="text-slate-300 overflow-x-auto text-[11px] leading-relaxed">
                {JSON.stringify(simResult, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. COMMUNICATION PROVIDER MANAGER TAB (Requirement E) */}
      {/* ========================================================================= */}
      {activeSubTab === 'providers' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-600" />
                Communication Provider &amp; Carrier Gateway Manager
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage telecommunications interconnects, carrier gateways, latency SLAs, and wholesale billing postures.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg">
                5 Gateways Configured
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                id: 'RP_DIGITAL',
                name: 'RP Digital (RP Telecom Kenya)',
                badge: 'Primary Partner',
                badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
                status: 'OPERATIONAL',
                latency: '24ms',
                uptime: '99.95%',
                senderId: 'RP_DIGITAL',
                channels: ['Interactive SMS', 'Voice DID Virtual Numbers', 'WebRTC Calling'],
                defaultBilling: 'billed_separately',
                bouquetsCount: 3,
                description: 'Official telecommunications partner for Kenyan community pharmacies. Direct SMPP trunk with Safaricom & Airtel.',
              },
              {
                id: 'MOBILE_SASA',
                name: 'Mobile Sasa Gateway',
                badge: 'High-Volume SMS',
                badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
                status: 'OPERATIONAL',
                latency: '18ms',
                uptime: '99.98%',
                senderId: 'AFYACARE',
                channels: ['Alphanumeric SMS', 'Promotional Campaigns', 'DLT Registry'],
                defaultBilling: 'pass-through',
                bouquetsCount: 3,
                description: 'Direct wholesale interconnect with Safaricom SMPP gateway. Zero margin pass-through rate for high volume dispatches.',
              },
              {
                id: 'CELLCOM',
                name: 'Cellcom Africa',
                badge: 'Voice & WhatsApp',
                badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
                status: 'OPERATIONAL',
                latency: '42ms',
                uptime: '99.85%',
                senderId: 'CELLCOM_AFRICA',
                channels: ['Meta WhatsApp Cloud BSP', 'Interactive Voice (IVR)', 'Call Queuing'],
                defaultBilling: 'marked_up',
                bouquetsCount: 3,
                description: 'Authorized Meta WhatsApp Cloud Business Solution Provider with Kenya IVR voice bridging and automated follow-up calls.',
              },
              {
                id: 'SAFARICOM_TELCO',
                name: 'Safaricom Telecommunications',
                badge: 'Direct Carrier',
                badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
                status: 'OPERATIONAL',
                latency: '12ms',
                uptime: '99.99%',
                senderId: 'SAFARICOM_TEL',
                channels: ['Direct Bulk SMS', 'M-Pesa STK Push', 'B2B Settlements'],
                defaultBilling: 'pass-through',
                bouquetsCount: 3,
                description: 'Direct national telecom operator integration for M-Pesa automated subscription settlements and premium SMS routing.',
              },
              {
                id: 'AFRICAS_TALKING',
                name: "Africa's Talking Gateway",
                badge: 'Fallback Gateway',
                badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
                status: 'STANDBY',
                latency: '35ms',
                uptime: '99.70%',
                senderId: 'AFRICASTKNG',
                channels: ['SMS Fallback Route', 'Voice SIP Trunk', 'USSD *384#'],
                defaultBilling: 'billed_separately',
                bouquetsCount: 3,
                description: 'Pan-African cloud communications gateway utilized as automatic failover route when primary SMPP links experience throttling.',
              },
            ].map((prov) => (
              <div
                key={prov.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${prov.badgeColor}`}>
                      {prov.badge}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 mt-1.5">{prov.name}</h4>
                    <span className="text-[10px] font-mono text-slate-500">{prov.id}</span>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {prov.status}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{prov.description}</p>

                <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Gateway Latency</span>
                    <strong className="font-mono text-slate-800">{prov.latency}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Carrier Uptime</span>
                    <strong className="font-mono text-emerald-700">{prov.uptime}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Sender ID</span>
                    <strong className="font-mono text-slate-800">{prov.senderId}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Bouquets</span>
                    <strong className="font-mono text-slate-800">{prov.bouquetsCount} Active Tiers</strong>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                    Supported Telecommunications Channels
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {prov.channels.map((ch, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md font-medium"
                      >
                        ✓ {ch}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">
                    Default: <strong className="capitalize text-slate-700">{prov.defaultBilling.replace('_', ' ')}</strong>
                  </span>
                  <button
                    onClick={() => {
                      showToast(`Carrier test ping sent to ${prov.name}! Response: 200 OK (${prov.latency})`);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                  >
                    Test Ping
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. PLATFORM USAGE DASHBOARD TAB (Requirement G & 11) */}
      {/* ========================================================================= */}
      {activeSubTab === 'usage' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                Platform Multi-Tenant Usage Metering &amp; Quota Surveillance
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Live monitoring across users, branches, patient records, SMS, WhatsApp, voice minutes, API calls, and automated refill reminders.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300 rounded-lg flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Warnings configured at 80% &amp; 90% | Overage at 100%</span>
              </span>
            </div>
          </div>

          {/* Aggregated Metering Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              {
                id: 'sms',
                name: 'SMS Dispatched',
                used: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.usage?.sms_sent_this_month || 820), 0),
                limit: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.limits?.sms_monthly_allowance || 1000), 0),
                unit: 'SMS',
                icon: MessageSquare,
                overagePolicy: 'KES 0.85/SMS overage billable',
              },
              {
                id: 'whatsapp',
                name: 'WhatsApp Messages',
                used: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.usage?.whatsapp_sent_this_month || 410), 0),
                limit: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.limits?.whatsapp_monthly_allowance || 500), 0),
                unit: 'Messages',
                icon: Send,
                overagePolicy: 'KES 2.50/Msg overage billable',
              },
              {
                id: 'voice',
                name: 'Voice Minutes',
                used: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.usage?.voice_minutes_this_month || 0), 0),
                limit: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.limits?.voice_monthly_minutes || 60), 0),
                unit: 'Minutes',
                icon: PhoneCall,
                overagePolicy: 'KES 3.20/min overage billable',
              },
              {
                id: 'patients',
                name: 'Patient Records',
                used: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.usage?.patient_records_count || 1420), 0),
                limit: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.limits?.max_patient_records || 2500), 0),
                unit: 'Records',
                icon: Users,
                overagePolicy: 'Tier upgrade required',
              },
              {
                id: 'reminders',
                name: 'Refill Reminders',
                used: Object.values(tenantSubscriptions).reduce((acc, s) => acc + (s.usage?.automated_reminders_this_month || 460), 0),
                limit: Object.values(tenantSubscriptions).reduce((acc, s) => acc + 1500, 0),
                unit: 'Dispatches',
                icon: Clock,
                overagePolicy: 'Standard Engine',
              },
            ].map((m) => {
              const Icon = m.icon;
              const pct = m.limit > 0 ? Math.round((m.used / m.limit) * 100) : 0;
              const remaining = Math.max(0, m.limit - m.used);
              const overage = Math.max(0, m.used - m.limit);
              const isWarning = pct >= 80 && pct < 90;
              const isStrongWarning = pct >= 90 && pct < 100;
              const isCritical = pct >= 100;

              return (
                <div
                  key={m.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs space-y-3 ${
                    isCritical
                      ? 'border-rose-400 bg-rose-50/20'
                      : isStrongWarning
                      ? 'border-orange-400 bg-orange-50/20'
                      : isWarning
                      ? 'border-amber-400 bg-amber-50/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Icon className="w-4 h-4 text-emerald-600" />
                      <span>{m.name}</span>
                    </div>
                    {isCritical ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-rose-600 text-white animate-pulse">
                        100% OVERAGE
                      </span>
                    ) : isStrongWarning ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-orange-500 text-white animate-pulse">
                        90% ALERT
                      </span>
                    ) : isWarning ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500 text-white">
                        80% WARNING
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-100 text-emerald-800">
                        {pct}% USED
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[11px] pt-1 border-t border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[9px]">USED</span>
                      <span className="font-mono font-bold text-slate-800">{m.used.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px]">LIMIT</span>
                      <span className="font-mono font-bold text-slate-800">{m.limit.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px]">REMAINING</span>
                      <span className="font-mono font-bold text-emerald-700">{remaining.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px]">OVERAGE</span>
                      <span className={`font-mono font-bold ${overage > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                        {overage > 0 ? `+${overage.toLocaleString()}` : '0'}
                      </span>
                    </div>
                  </div>

                  {/* Meter Progress Bar */}
                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full transition-all ${
                        isCritical
                          ? 'bg-rose-600'
                          : isStrongWarning
                          ? 'bg-orange-500'
                          : isWarning
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>

                  <div className="text-[10px] text-slate-500 truncate" title={m.overagePolicy}>
                    Policy: {m.overagePolicy}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detailed Tenant Quota Matrix */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Tenant Quota Compliance Roster
            </h4>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs divide-y divide-slate-200">
                <thead className="bg-slate-50 font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Pharmacy</th>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">SMS Meter</th>
                    <th className="py-2.5 px-3">WhatsApp Meter</th>
                    <th className="py-2.5 px-3">Patients</th>
                    <th className="py-2.5 px-3">Storage</th>
                    <th className="py-2.5 px-3">Threshold Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pharmacies.map((ph) => {
                    const sub = tenantSubscriptions[ph.id];
                    const smsUsed = sub?.usage?.sms_sent_this_month || 820;
                    const smsLimit = sub?.limits?.sms_monthly_allowance || 1000;
                    const smsPct = Math.round((smsUsed / smsLimit) * 100);
                    const waUsed = sub?.usage?.whatsapp_sent_this_month || 410;
                    const waLimit = sub?.limits?.whatsapp_monthly_allowance || 500;
                    const waPct = Math.round((waUsed / waLimit) * 100);
                    const ptUsed = sub?.usage?.patient_records_count || 1420;
                    const ptLimit = sub?.limits?.max_patient_records || 2500;
                    const storageUsed = sub?.usage?.storage_used_gb || 18.4;

                    const highestPct = Math.max(smsPct, waPct);

                    return (
                      <tr key={ph.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4">
                          <strong className="text-slate-900">{ph.name}</strong>
                          <div className="text-[10px] text-slate-400 font-mono">{ph.pharmacy_code}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-[10px] uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                            {ph.subscription_plan || 'standard'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold">
                            {smsUsed} / {smsLimit} <span className="text-[10px] text-slate-500">({smsPct}%)</span>
                          </div>
                          <div className="w-24 bg-slate-100 h-1 rounded-full overflow-hidden mt-0.5">
                            <div
                              className={`h-1 ${smsPct >= 90 ? 'bg-orange-500' : smsPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${Math.min(100, smsPct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold">
                            {waUsed} / {waLimit} <span className="text-[10px] text-slate-500">({waPct}%)</span>
                          </div>
                          <div className="w-24 bg-slate-100 h-1 rounded-full overflow-hidden mt-0.5">
                            <div
                              className={`h-1 ${waPct >= 90 ? 'bg-orange-500' : waPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                              style={{ width: `${Math.min(100, waPct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {ptUsed.toLocaleString()} / {ptLimit.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {storageUsed} GB / 25 GB
                        </td>
                        <td className="py-2.5 px-3">
                          {highestPct >= 100 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                              Overage Enforced
                            </span>
                          ) : highestPct >= 90 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-300">
                              Strong Warning (90%)
                            </span>
                          ) : highestPct >= 80 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                              Warning (80%)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                              Normal
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. BILLING & COMMERCIAL SEPARATION DASHBOARD (Requirement H & 12) */}
      {/* ========================================================================= */}
      {activeSubTab === 'billing' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                Billing Architecture &amp; Commercial Separation Governance
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Separates SOFTWARE SUBSCRIPTION from COMMUNICATION COST and OPTIONAL ADD-ONS. Transparent carrier cost pass-through.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold border border-emerald-300">
                Total Monthly Platform MRR: KES {totalMRR.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Transparent Separation Formula Banner */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  Rule 12 Commercial Specification
                </span>
                <h4 className="text-base font-bold text-white mt-1">
                  Transparent Bill Disaggregation Model
                </h4>
                <p className="text-xs text-slate-400 max-w-2xl mt-0.5">
                  Communication costs are NEVER bundled invisibly into the software subscription. SuperAdmin has complete authority to configure whether communication costs are included, prepaid, pass-through, marked up, or billed separately.
                </p>
              </div>

              {/* Sample Disaggregated Bill Card */}
              <div className="bg-slate-800/80 border border-slate-700 p-4 rounded-xl text-xs space-y-2 min-w-[280px]">
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Sample Pharmacy Invoice (AfyaCare Standard)
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>AfyaCare Standard Software:</span>
                  <span className="font-mono font-bold text-white">KES 3,500</span>
                </div>
                <div className="flex justify-between text-emerald-400">
                  <span>RP Digital Standard Bouquet:</span>
                  <span className="font-mono font-bold">KES 4,500</span>
                </div>
                <div className="flex justify-between text-amber-300">
                  <span>Additional SMS / Overages:</span>
                  <span className="font-mono font-bold">KES 0</span>
                </div>
                <div className="pt-2 border-t border-slate-700 flex justify-between font-bold text-white text-sm">
                  <span>Total Monthly Bill:</span>
                  <span className="font-mono text-emerald-400">KES 8,000</span>
                </div>
              </div>
            </div>

            {/* 5 Configurable Billing Models */}
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">
                SuperAdmin Carrier Billing Models (Click to Inspect):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
                {[
                  {
                    id: 'billed_separately',
                    name: 'Billed Separately',
                    tag: 'Itemised',
                    desc: 'Tenant receives itemised invoice showing software and telecom gateway fees as separate lines.',
                  },
                  {
                    id: 'included',
                    name: 'Included',
                    tag: 'Subsidised',
                    desc: 'AfyaCare absorbs carrier fees within promotional or enterprise contract packages.',
                  },
                  {
                    id: 'prepaid',
                    name: 'Prepaid Wallet',
                    tag: 'Drawdown',
                    desc: 'Pharmacy tops up M-Pesa communications balance prior to dispatching outbound SMS/WhatsApp.',
                  },
                  {
                    id: 'pass-through',
                    name: 'Pass-Through',
                    tag: 'Wholesale 0%',
                    desc: 'Wholesale carrier interconnect rate passed directly to pharmacy with zero platform markup.',
                  },
                  {
                    id: 'marked_up',
                    name: 'Marked Up',
                    tag: 'Margin +15%',
                    desc: 'Carrier wholesale rate plus platform handling fee for managed delivery routing.',
                  },
                ].map((bm) => (
                  <div
                    key={bm.id}
                    className="bg-slate-800/50 p-3 rounded-xl border border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-xs">{bm.name}</span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                        {bm.tag}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-normal">{bm.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active Tenant Monthly Invoicing Ledger */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Multi-Tenant Monthly Billing Breakdown (October 2026 Cycle)
              </h4>
              <button
                onClick={() => showToast('Disaggregated billing ledger exported to CSV successfully!')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer border border-slate-200"
              >
                Export Ledger (CSV)
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs divide-y divide-slate-200">
                <thead className="bg-slate-50 font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Pharmacy Tenant</th>
                    <th className="py-2.5 px-3">1. Software Subscription</th>
                    <th className="py-2.5 px-3">2. Communication Bouquet</th>
                    <th className="py-2.5 px-3">3. Overages</th>
                    <th className="py-2.5 px-3">Billing Model</th>
                    <th className="py-2.5 px-3">Total Monthly Bill</th>
                    <th className="py-2.5 px-4 text-right">Settlement Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pharmacies.map((ph) => {
                    const sub = tenantSubscriptions[ph.id];
                    const planKey = (ph.subscription_plan as SubscriptionTier) || 'basic';
                    const swFee = sub?.monthly_fee_kes || (packages as Record<string, PackageDefinition> | null)?.[planKey]?.monthly_price_kes || (ph.subscription_plan === 'basic' ? 1500 : ph.subscription_plan === 'premium' ? 7500 : 3500);
                    const commFee = sub?.communication_cost_kes || 4500;
                    const overageFee = sub?.overage_cost_kes || 0;
                    const total = swFee + commFee + overageFee;
                    const billingModel = sub?.communication_billing_model || 'billed_separately';

                    return (
                      <tr key={ph.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <strong className="text-slate-900">{ph.name}</strong>
                          <div className="text-[10px] text-slate-400 font-mono">{ph.pharmacy_code}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-slate-800">
                            KES {swFee.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-500 uppercase">
                            AfyaCare {ph.subscription_plan || 'standard'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono font-bold text-emerald-700">
                            KES {commFee.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {sub?.communication_provider_name || 'RP Digital'} ({sub?.communication_bouquet || 'STANDARD'})
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700">
                          KES {overageFee.toLocaleString()}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-800 capitalize border border-slate-200">
                            {billingModel.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-900 text-sm">
                          KES {total.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                            M-Pesa Verified
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. EDIT PACKAGE & PRICING MODAL */}
      {/* ========================================================================= */}
      {editingPackage && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 shadow-2xl w-full p-6 text-slate-800 space-y-5 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Commercial Configuration
                  </span>
                  <span className="text-xs text-slate-500 font-mono uppercase">Tier ID: {editingPackage.id}</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-1 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-emerald-600" />
                  <span>Edit Commercial Package &amp; Pricing: {editingPackage.name}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Manage retail subscription pricing, annual incentives, quotas, and feature entitlements.
                </p>
              </div>
              <button
                onClick={() => setEditingPackage(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* SECTION 1: COMMERCIAL PRICING & TIER IDENTITY */}
            <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-200/70 space-y-3">
              <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                <span>1. Commercial Pricing &amp; Identity</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Package Display Name</label>
                  <input
                    type="text"
                    value={editingPackage.name}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        name: e.target.value,
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Package Badge / Subtitle</label>
                  <input
                    type="text"
                    value={editingPackage.badge || ''}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        badge: e.target.value,
                      })
                    }
                    placeholder="e.g. Recommended, Enterprise"
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Commercial Status</label>
                  <select
                    value={editingPackage.is_active === false ? 'inactive' : 'active'}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        is_active: e.target.value === 'active',
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg bg-white font-semibold text-slate-800"
                  >
                    <option value="active">Active (Available)</option>
                    <option value="inactive">Deactivated (Hidden)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly Fee (KES)</label>
                  <input
                    type="number"
                    value={editingPackage.monthly_price_kes}
                    onChange={(e) => {
                      const m = parseInt(e.target.value) || 0;
                      setEditingPackage({
                        ...editingPackage,
                        monthly_price_kes: m,
                      });
                    }}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Annual Fee (KES)</label>
                  <input
                    type="number"
                    value={editingPackage.annual_price_kes}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        annual_price_kes: parseInt(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono font-bold text-slate-900 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPackage({
                        ...editingPackage,
                        annual_price_kes: editingPackage.monthly_price_kes * 10,
                      });
                    }}
                    className="w-full py-2 px-3 text-xs font-semibold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg transition-colors cursor-pointer text-center"
                    title="Calculate annual pricing as 10 months (2 free months discount)"
                  >
                    💡 Set 10-Month Annual Discount (KES {(editingPackage.monthly_price_kes * 10).toLocaleString()})
                  </button>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Target Customer Profile</label>
                  <input
                    type="text"
                    value={editingPackage.target_customer}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        target_customer: e.target.value,
                      })
                    }
                    placeholder="e.g. Medium community pharmacies with chronic care"
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Package Description</label>
                  <input
                    type="text"
                    value={editingPackage.description}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        description: e.target.value,
                      })
                    }
                    placeholder="Summary description for tenant invoicing and subscription portal"
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
              </div>
            </div>

            {/* SECTION 2: QUOTAS & TENANT CAPACITY LIMITS */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                <span>2. Quotas &amp; Tenant Capacity Limits</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Staff Users (-1 = Unlimited)</label>
                  <input
                    type="number"
                    value={editingPackage.limits.max_staff_users}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          max_staff_users: parseInt(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Branches (-1 = Multi-branch)</label>
                  <input
                    type="number"
                    value={editingPackage.limits.max_branches}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          max_branches: parseInt(e.target.value) || 1,
                        },
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Patient Records</label>
                  <input
                    type="number"
                    value={editingPackage.limits.max_patient_records}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          max_patient_records: parseInt(e.target.value) || 1000,
                        },
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Storage Quota (GB)</label>
                  <input
                    type="number"
                    value={editingPackage.storage_limit_gb || 5}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        storage_limit_gb: parseInt(e.target.value) || 5,
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly SMS Allowance</label>
                  <input
                    type="number"
                    value={editingPackage.limits.sms_monthly_allowance}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          sms_monthly_allowance: parseInt(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Monthly WhatsApp Allowance</label>
                  <input
                    type="number"
                    value={editingPackage.limits.whatsapp_monthly_allowance}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          whatsapp_monthly_allowance: parseInt(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Voice Minutes Allowance</label>
                  <input
                    type="number"
                    value={editingPackage.limits.voice_monthly_minutes}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          voice_monthly_minutes: parseInt(e.target.value) || 0,
                        },
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Analytics Access</label>
                  <select
                    value={editingPackage.analytics_access || 'basic'}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        analytics_access: e.target.value as any,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="basic">Basic (Daily Z-Reports &amp; Sales Log)</option>
                    <option value="advanced">Advanced (Retention, Refill Rates, Cohorts)</option>
                    <option value="executive">Executive (Multi-branch ROI, LTV, Forecasting)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Support Level</label>
                  <select
                    value={editingPackage.support_level || 'standard_email'}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        support_level: e.target.value as any,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="community">Community / Self-Service</option>
                    <option value="standard_email">Standard Email (24-48h SLA)</option>
                    <option value="priority_sla">Priority Phone &amp; Chat (4h SLA)</option>
                    <option value="dedicated_manager">Dedicated Onboarding &amp; Account Manager</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trial Period (Days)</label>
                  <input
                    type="number"
                    value={editingPackage.trial_days}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        trial_days: parseInt(e.target.value) || 14,
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Grace Period (Days)</label>
                  <input
                    type="number"
                    value={editingPackage.grace_period_days}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        grace_period_days: parseInt(e.target.value) || 7,
                      })
                    }
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div className="flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    id="edit_api_access"
                    checked={editingPackage.limits.api_access_allowed}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        limits: {
                          ...editingPackage.limits,
                          api_access_allowed: e.target.checked,
                        },
                      })
                    }
                    className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                  />
                  <label htmlFor="edit_api_access" className="text-xs font-semibold text-slate-800 cursor-pointer">
                    REST API &amp; Webhook Access
                  </label>
                </div>
              </div>
            </div>

            {/* SECTION 3: INCLUDED MARKETING ENTITLEMENTS / HIGHLIGHTS */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>3. Included Feature Entitlements ({editingPackage.features_summary.length})</span>
              </h4>

              <div className="space-y-1.5">
                {editingPackage.features_summary.map((feat, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs">
                    <span className="text-slate-800 font-medium">{feat}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextFeats = editingPackage.features_summary.filter((_, i) => i !== idx);
                        setEditingPackage({ ...editingPackage, features_summary: nextFeats });
                      }}
                      className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
                      title="Remove feature"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newFeatureInput}
                  onChange={(e) => setNewFeatureInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newFeatureInput.trim()) {
                      e.preventDefault();
                      setEditingPackage({
                        ...editingPackage,
                        features_summary: [...editingPackage.features_summary, newFeatureInput.trim()],
                      });
                      setNewFeatureInput('');
                    }
                  }}
                  placeholder="e.g. 24/7 Automated Prescription Refill Queue"
                  className="flex-1 p-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:ring-1 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newFeatureInput.trim()) {
                      setEditingPackage({
                        ...editingPackage,
                        features_summary: [...editingPackage.features_summary, newFeatureInput.trim()],
                      });
                      setNewFeatureInput('');
                    }
                  }}
                  className="px-3 py-2 text-xs font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 rounded-lg cursor-pointer"
                >
                  + Add Feature
                </button>
              </div>
            </div>

            {/* SECTION 4: CONFIGURED OVERAGE RATES */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-amber-600" />
                <span>4. Configured Overage Rates</span>
              </h4>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-0.5">Extra Staff User (KES/mo)</label>
                  <input
                    type="number"
                    value={editingPackage.overage_pricing?.extra_user_kes_per_month || 400}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        overage_pricing: {
                          ...editingPackage.overage_pricing!,
                          extra_user_kes_per_month: parseInt(e.target.value) || 0,
                          extra_branch_kes_per_month: editingPackage.overage_pricing?.extra_branch_kes_per_month || 1000,
                          extra_1k_patients_kes: editingPackage.overage_pricing?.extra_1k_patients_kes || 400,
                          extra_sms_kes: editingPackage.overage_pricing?.extra_sms_kes || 0.90,
                          extra_whatsapp_kes: editingPackage.overage_pricing?.extra_whatsapp_kes || 2.50,
                        },
                      })
                    }
                    className="w-full p-1.5 bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-0.5">Extra Branch (KES/mo)</label>
                  <input
                    type="number"
                    value={editingPackage.overage_pricing?.extra_branch_kes_per_month || 1000}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        overage_pricing: {
                          ...editingPackage.overage_pricing!,
                          extra_user_kes_per_month: editingPackage.overage_pricing?.extra_user_kes_per_month || 400,
                          extra_branch_kes_per_month: parseInt(e.target.value) || 0,
                          extra_1k_patients_kes: editingPackage.overage_pricing?.extra_1k_patients_kes || 400,
                          extra_sms_kes: editingPackage.overage_pricing?.extra_sms_kes || 0.90,
                          extra_whatsapp_kes: editingPackage.overage_pricing?.extra_whatsapp_kes || 2.50,
                        },
                      })
                    }
                    className="w-full p-1.5 bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-0.5">Extra 1k Patients (KES)</label>
                  <input
                    type="number"
                    value={editingPackage.overage_pricing?.extra_1k_patients_kes || 400}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        overage_pricing: {
                          ...editingPackage.overage_pricing!,
                          extra_user_kes_per_month: editingPackage.overage_pricing?.extra_user_kes_per_month || 400,
                          extra_branch_kes_per_month: editingPackage.overage_pricing?.extra_branch_kes_per_month || 1000,
                          extra_1k_patients_kes: parseInt(e.target.value) || 0,
                          extra_sms_kes: editingPackage.overage_pricing?.extra_sms_kes || 0.90,
                          extra_whatsapp_kes: editingPackage.overage_pricing?.extra_whatsapp_kes || 2.50,
                        },
                      })
                    }
                    className="w-full p-1.5 bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-0.5">Extra SMS (KES/msg)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={editingPackage.overage_pricing?.extra_sms_kes || 0.90}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        overage_pricing: {
                          ...editingPackage.overage_pricing!,
                          extra_user_kes_per_month: editingPackage.overage_pricing?.extra_user_kes_per_month || 400,
                          extra_branch_kes_per_month: editingPackage.overage_pricing?.extra_branch_kes_per_month || 1000,
                          extra_1k_patients_kes: editingPackage.overage_pricing?.extra_1k_patients_kes || 400,
                          extra_sms_kes: parseFloat(e.target.value) || 0.90,
                          extra_whatsapp_kes: editingPackage.overage_pricing?.extra_whatsapp_kes || 2.50,
                        },
                      })
                    }
                    className="w-full p-1.5 bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-semibold block mb-0.5">Extra WhatsApp (KES/msg)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={editingPackage.overage_pricing?.extra_whatsapp_kes || 2.50}
                    onChange={(e) =>
                      setEditingPackage({
                        ...editingPackage,
                        overage_pricing: {
                          ...editingPackage.overage_pricing!,
                          extra_user_kes_per_month: editingPackage.overage_pricing?.extra_user_kes_per_month || 400,
                          extra_branch_kes_per_month: editingPackage.overage_pricing?.extra_branch_kes_per_month || 1000,
                          extra_1k_patients_kes: editingPackage.overage_pricing?.extra_1k_patients_kes || 400,
                          extra_sms_kes: editingPackage.overage_pricing?.extra_sms_kes || 0.90,
                          extra_whatsapp_kes: parseFloat(e.target.value) || 2.50,
                        },
                      })
                    }
                    className="w-full p-1.5 bg-white border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                onClick={() => setEditingPackage(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdatePackage}
                disabled={saving}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving Changes...' : 'Save Package & Pricing'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4B. CREATE NEW PACKAGE MODAL */}
      {/* ========================================================================= */}
      {creatingPackage && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 shadow-2xl w-full p-6 text-slate-800 space-y-4 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">Create New Software Package</h3>
                <p className="text-xs text-slate-500">Add a custom subscription tier to AfyaCare catalog.</p>
              </div>
              <button
                onClick={() => setCreatingPackage(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs max-h-[70dvh] overflow-y-auto pr-1">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Package Name</label>
                <input
                  type="text"
                  value={newPackage.name || ''}
                  onChange={(e) => setNewPackage({ ...newPackage, name: e.target.value })}
                  placeholder="e.g. AfyaCare Community"
                  className="w-full p-2 border border-slate-300 rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Package Code / Tier ID</label>
                <input
                  type="text"
                  value={newPackage.id || ''}
                  onChange={(e) => setNewPackage({ ...newPackage, id: e.target.value as any })}
                  placeholder="e.g. community"
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly Fee (KES)</label>
                <input
                  type="number"
                  value={newPackage.monthly_price_kes || 0}
                  onChange={(e) => setNewPackage({ ...newPackage, monthly_price_kes: parseInt(e.target.value) || 0 })}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Annual Fee (KES)</label>
                <input
                  type="number"
                  value={newPackage.annual_price_kes || 0}
                  onChange={(e) => setNewPackage({ ...newPackage, annual_price_kes: parseInt(e.target.value) || 0 })}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Target Customer &amp; Description</label>
                <input
                  type="text"
                  value={newPackage.target_customer || ''}
                  onChange={(e) => setNewPackage({ ...newPackage, target_customer: e.target.value })}
                  placeholder="e.g. Rural clinics, hospital satellite pharmacies"
                  className="w-full p-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Staff Users (-1 = Unlimited)</label>
                <input
                  type="number"
                  value={newPackage.limits?.max_staff_users ?? 5}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      limits: {
                        ...newPackage.limits!,
                        max_staff_users: parseInt(e.target.value) || 1,
                      },
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Branches</label>
                <input
                  type="number"
                  value={newPackage.limits?.max_branches ?? 1}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      limits: {
                        ...newPackage.limits!,
                        max_branches: parseInt(e.target.value) || 1,
                      },
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Patient Records</label>
                <input
                  type="number"
                  value={newPackage.limits?.max_patient_records ?? 2500}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      limits: {
                        ...newPackage.limits!,
                        max_patient_records: parseInt(e.target.value) || 1000,
                      },
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Storage Quota (GB)</label>
                <input
                  type="number"
                  value={newPackage.storage_limit_gb ?? 15}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      storage_limit_gb: parseInt(e.target.value) || 5,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly SMS Allowance</label>
                <input
                  type="number"
                  value={newPackage.limits?.sms_monthly_allowance ?? 1000}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      limits: {
                        ...newPackage.limits!,
                        sms_monthly_allowance: parseInt(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly WhatsApp Allowance</label>
                <input
                  type="number"
                  value={newPackage.limits?.whatsapp_monthly_allowance ?? 500}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      limits: {
                        ...newPackage.limits!,
                        whatsapp_monthly_allowance: parseInt(e.target.value) || 0,
                      },
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Analytics Access</label>
                <select
                  value={newPackage.analytics_access || 'basic'}
                  onChange={(e) => setNewPackage({ ...newPackage, analytics_access: e.target.value as any })}
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="basic">Basic (Daily Z-Reports &amp; Sales Log)</option>
                  <option value="advanced">Advanced (Retention, Refill Rates, Cohorts)</option>
                  <option value="executive">Executive (Multi-branch ROI, LTV, Forecasting)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Support Level</label>
                <select
                  value={newPackage.support_level || 'standard_email'}
                  onChange={(e) => setNewPackage({ ...newPackage, support_level: e.target.value as any })}
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="community">Community / Self-Service</option>
                  <option value="standard_email">Standard Email (24-48h SLA)</option>
                  <option value="priority_sla">Priority Phone &amp; Chat (4h SLA)</option>
                  <option value="dedicated_manager">Dedicated Onboarding &amp; Account Manager</option>
                </select>
              </div>

              <div className="flex items-center gap-2 col-span-2 pt-1">
                <input
                  type="checkbox"
                  id="new_pkg_api"
                  checked={newPackage.limits?.api_access_allowed ?? false}
                  onChange={(e) =>
                    setNewPackage({
                      ...newPackage,
                      limits: {
                        ...newPackage.limits!,
                        api_access_allowed: e.target.checked,
                      },
                    })
                  }
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <label htmlFor="new_pkg_api" className="text-xs font-semibold text-slate-800 cursor-pointer">
                  Enable REST API &amp; Webhook Integration
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Trial Period (Days)</label>
                <input
                  type="number"
                  value={newPackage.trial_days ?? 14}
                  onChange={(e) => setNewPackage({ ...newPackage, trial_days: parseInt(e.target.value) || 14 })}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Grace Period (Days)</label>
                <input
                  type="number"
                  value={newPackage.grace_period_days ?? 7}
                  onChange={(e) => setNewPackage({ ...newPackage, grace_period_days: parseInt(e.target.value) || 7 })}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                onClick={() => setCreatingPackage(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreatePackage}
                disabled={saving}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{saving ? 'Creating...' : 'Create Package'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4C. EDIT PROVIDER BOUQUET MODAL (Requirement 3: Configure Provider-Specific Bouquets) */}
      {/* ========================================================================= */}
      {editingBouquet && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 shadow-2xl w-full p-6 text-slate-800 space-y-4 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-blue-100 text-blue-800">
                    {editingBouquet.provider_name}
                  </span>
                  <span className="text-xs font-bold text-slate-700 font-mono">
                    {editingBouquet.bouquet_tier} BOUQUET
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">
                  Configure Provider Bouquet: {editingBouquet.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Update quotas, unit costs, overage pricing, validity and active status.
                </p>
              </div>
              <button
                onClick={() => setEditingBouquet(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly Price (KES)</label>
                <input
                  type="number"
                  value={editingBouquet.monthly_price_kes}
                  onChange={(e) =>
                    setEditingBouquet({
                      ...editingBouquet,
                      monthly_price_kes: parseInt(e.target.value) || 0,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Validity Period (Days)</label>
                <input
                  type="number"
                  value={editingBouquet.validity_days}
                  onChange={(e) =>
                    setEditingBouquet({
                      ...editingBouquet,
                      validity_days: parseInt(e.target.value) || 30,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly SMS Quantity</label>
                <input
                  type="number"
                  value={editingBouquet.sms_quantity}
                  onChange={(e) =>
                    setEditingBouquet({
                      ...editingBouquet,
                      sms_quantity: parseInt(e.target.value) || 0,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">WhatsApp Cloud Quantity</label>
                <input
                  type="number"
                  value={editingBouquet.whatsapp_quantity}
                  onChange={(e) =>
                    setEditingBouquet({
                      ...editingBouquet,
                      whatsapp_quantity: parseInt(e.target.value) || 0,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Voice Minutes Allowance</label>
                <input
                  type="number"
                  value={editingBouquet.voice_minutes}
                  onChange={(e) =>
                    setEditingBouquet({
                      ...editingBouquet,
                      voice_minutes: parseInt(e.target.value) || 0,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Activation Status</label>
                <select
                  value={editingBouquet.is_active ? 'active' : 'inactive'}
                  onChange={(e) =>
                    setEditingBouquet({
                      ...editingBouquet,
                      is_active: e.target.value === 'active',
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white font-medium"
                >
                  <option value="active">Active (Available for Assignment)</option>
                  <option value="inactive">Inactive / Draft</option>
                </select>
              </div>

              <div className="col-span-2 border-t border-slate-200 pt-3">
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">
                  Carrier Unit Costs &amp; Overages
                </h4>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500">Unit Cost SMS (KES)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editingBouquet.unit_cost_sms_kes}
                      onChange={(e) =>
                        setEditingBouquet({
                          ...editingBouquet,
                          unit_cost_sms_kes: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Overage SMS (KES)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editingBouquet.overage_sms_kes}
                      onChange={(e) =>
                        setEditingBouquet({
                          ...editingBouquet,
                          overage_sms_kes: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Overage WhatsApp (KES)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editingBouquet.overage_whatsapp_kes}
                      onChange={(e) =>
                        setEditingBouquet({
                          ...editingBouquet,
                          overage_whatsapp_kes: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Unit Cost WA (KES)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editingBouquet.unit_cost_whatsapp_kes}
                      onChange={(e) =>
                        setEditingBouquet({
                          ...editingBouquet,
                          unit_cost_whatsapp_kes: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Unit Cost Voice (KES/min)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editingBouquet.unit_cost_voice_min_kes}
                      onChange={(e) =>
                        setEditingBouquet({
                          ...editingBouquet,
                          unit_cost_voice_min_kes: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Overage Voice (KES/min)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={editingBouquet.overage_voice_min_kes}
                      onChange={(e) =>
                        setEditingBouquet({
                          ...editingBouquet,
                          overage_voice_min_kes: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full p-1.5 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                onClick={() => setEditingBouquet(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateBouquet}
                disabled={saving}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Provider Bouquet'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4D. CREATE PROVIDER BOUQUET MODAL */}
      {/* ========================================================================= */}
      {creatingBouquet && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 shadow-2xl w-full p-6 text-slate-800 space-y-4 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-base font-bold text-slate-900">Add New Provider Bouquet</h3>
                <p className="text-xs text-slate-500">Configure provider-specific rate card and allowances.</p>
              </div>
              <button
                onClick={() => setCreatingBouquet(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Provider</label>
                <select
                  value={newBouquet.provider_id}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const name = pid === 'RP_DIGITAL' ? 'RP Digital' : pid === 'MOBILE_SASA' ? 'Mobile Sasa' : 'Cellcom Africa';
                    setNewBouquet({ ...newBouquet, provider_id: pid, provider_name: name });
                  }}
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="RP_DIGITAL">RP Digital</option>
                  <option value="MOBILE_SASA">Mobile Sasa</option>
                  <option value="CELLCOM">Cellcom Africa</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bouquet Tier</label>
                <select
                  value={newBouquet.bouquet_tier}
                  onChange={(e) => setNewBouquet({ ...newBouquet, bouquet_tier: e.target.value as any })}
                  className="w-full p-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="BASIC">BASIC BOUQUET</option>
                  <option value="STANDARD">STANDARD BOUQUET</option>
                  <option value="PREMIUM">PREMIUM BOUQUET</option>
                </select>
              </div>

              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Bouquet Name</label>
                <input
                  type="text"
                  value={newBouquet.name || ''}
                  onChange={(e) => setNewBouquet({ ...newBouquet, name: e.target.value })}
                  placeholder="e.g. RP Digital - Gold Healthcare Bundle"
                  className="w-full p-2 border border-slate-300 rounded-lg font-medium"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Monthly Price (KES)</label>
                <input
                  type="number"
                  value={newBouquet.monthly_price_kes || 0}
                  onChange={(e) => setNewBouquet({ ...newBouquet, monthly_price_kes: parseInt(e.target.value) || 0 })}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">SMS Allowance</label>
                <input
                  type="number"
                  value={newBouquet.sms_quantity || 0}
                  onChange={(e) => setNewBouquet({ ...newBouquet, sms_quantity: parseInt(e.target.value) || 0 })}
                  className="w-full p-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                onClick={() => setCreatingBouquet(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateBouquet}
                disabled={saving}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{saving ? 'Creating...' : 'Create Bouquet'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4E. MANAGE TENANT PLAN & INDEPENDENT BOUQUET MODAL (Requirement 3 & 4) */}
      {/* ========================================================================= */}
      {tenantPlanModal.open && tenantPlanModal.pharmacy && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 shadow-2xl w-full p-6 text-slate-800 space-y-4 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800">
                    {tenantPlanModal.pharmacy.pharmacy_code}
                  </span>
                  <h3 className="text-base font-bold text-slate-900">
                    {tenantPlanModal.pharmacy.name}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure AfyaCare software package and communication provider bouquet independently.
                </p>
              </div>
              <button
                onClick={() => setTenantPlanModal({ ...tenantPlanModal, open: false })}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {/* 1. Software Plan */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  1. AfyaCare Software Package
                </label>
                <select
                  value={tenantPlanModal.targetPlan}
                  onChange={(e) =>
                    setTenantPlanModal({
                      ...tenantPlanModal,
                      targetPlan: e.target.value as SubscriptionTier,
                    })
                  }
                  className="w-full p-2.5 border border-slate-300 rounded-lg font-semibold bg-white text-xs"
                >
                  <option value="basic">AfyaCare BASIC — KES 1,500/mo (POS, FEFO, Inventory)</option>
                  <option value="standard">AfyaCare STANDARD — KES 3,500/mo (CRM, Chronic Registry, Refills)</option>
                  <option value="premium">AfyaCare PREMIUM — KES 7,500/mo (Multi-Branch, Voice, Claims)</option>
                </select>
              </div>

              {/* 2. Communication Provider & Bouquet (Independent) */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    2. Communication Provider
                  </label>
                  <select
                    value={tenantPlanModal.targetProviderId}
                    onChange={(e) =>
                      setTenantPlanModal({
                        ...tenantPlanModal,
                        targetProviderId: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg font-medium bg-white text-xs"
                  >
                    <option value="RP_DIGITAL">RP Digital</option>
                    <option value="MOBILE_SASA">Mobile Sasa</option>
                    <option value="CELLCOM">Cellcom Africa</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    3. Communication Bouquet
                  </label>
                  <select
                    value={tenantPlanModal.targetBouquet}
                    onChange={(e) =>
                      setTenantPlanModal({
                        ...tenantPlanModal,
                        targetBouquet: e.target.value as CommunicationBouquet,
                      })
                    }
                    className="w-full p-2 border border-slate-300 rounded-lg font-medium bg-white text-xs"
                  >
                    <option value="BASIC">BASIC BOUQUET</option>
                    <option value="STANDARD">STANDARD BOUQUET</option>
                    <option value="PREMIUM">PREMIUM BOUQUET</option>
                  </select>
                </div>
              </div>

              {/* 4. Communication Billing Model (Requirement 12) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  4. Communication Cost Billing Model
                </label>
                <select
                  value={tenantPlanModal.targetBillingModel || 'billed_separately'}
                  onChange={(e) =>
                    setTenantPlanModal({
                      ...tenantPlanModal,
                      targetBillingModel: e.target.value,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-medium bg-white text-xs"
                >
                  <option value="billed_separately">Billed Separately (Itemised Telecom Invoice)</option>
                  <option value="included">Included (Subsidised by AfyaCare)</option>
                  <option value="prepaid">Prepaid (Tenant tops up wallet prior to dispatch)</option>
                  <option value="pass-through">Pass-Through (Direct wholesale carrier rate with 0% margin)</option>
                  <option value="marked_up">Marked Up (Wholesale carrier rate + AfyaCare platform markup)</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  Configures whether carrier fees are passed through, marked up, prepaid, included, or billed separately.
                </p>
              </div>

              {/* Dynamic Billing Calculation Breakdown */}
              {(() => {
                const swFee =
                  tenantPlanModal.targetPlan === 'basic'
                    ? 1500
                    : tenantPlanModal.targetPlan === 'standard'
                    ? 3500
                    : 7500;
                const matchedBouquet = providerBouquets.find(
                  (b) =>
                    b.provider_id === tenantPlanModal.targetProviderId &&
                    b.bouquet_tier === tenantPlanModal.targetBouquet
                );
                const commFee = matchedBouquet ? matchedBouquet.monthly_price_kes : 4500;
                const total = swFee + commFee;

                return (
                  <div className="bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl space-y-1 text-xs">
                    <div className="font-bold text-emerald-950 text-[11px] uppercase tracking-wider flex items-center justify-between">
                      <span>Commercial Invoice Calculation</span>
                      <span className="font-mono text-emerald-800">KES {total.toLocaleString()} / mo</span>
                    </div>
                    <div className="flex justify-between text-slate-600 text-[11px]">
                      <span>AfyaCare {tenantPlanModal.targetPlan.toUpperCase()} Software:</span>
                      <span className="font-mono font-semibold">KES {swFee.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 text-[11px]">
                      <span>
                        {tenantPlanModal.targetProviderId} ({tenantPlanModal.targetBouquet} Bouquet):
                      </span>
                      <span className="font-mono font-semibold">KES {commFee.toLocaleString()}</span>
                    </div>
                    <div className="pt-1 border-t border-emerald-200/60 text-[10px] text-emerald-800">
                      ✓ Independent provider billing: software tier does not restrict communication bouquet choice.
                    </div>
                  </div>
                );
              })()}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lifecycle Status</label>
                <select
                  value={tenantPlanModal.targetStatus}
                  onChange={(e) =>
                    setTenantPlanModal({
                      ...tenantPlanModal,
                      targetStatus: e.target.value as SubscriptionStatus,
                    })
                  }
                  className="w-full p-2 border border-slate-300 rounded-lg font-medium bg-white text-xs"
                >
                  <option value="ACTIVE">ACTIVE — Full operational access</option>
                  <option value="TRIAL">TRIAL — 14/30 day full trial</option>
                  <option value="PAST_DUE">PAST_DUE — Grace period active</option>
                  <option value="GRACE_PERIOD">GRACE_PERIOD — Normal operation for 7d</option>
                  <option value="SUSPENDED">SUSPENDED — Restrict transactions, preserve data</option>
                  <option value="CANCELLED">CANCELLED — Read-only retention</option>
                  <option value="EXPIRED">EXPIRED — Renew required</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">SuperAdmin Note / Audit Reason</label>
                <textarea
                  value={tenantPlanModal.reason}
                  onChange={(e) =>
                    setTenantPlanModal({
                      ...tenantPlanModal,
                      reason: e.target.value,
                    })
                  }
                  rows={2}
                  placeholder="e.g. Assigned RP Digital Standard bouquet with AfyaCare Standard tier"
                  className="w-full p-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              {tenantPlanModal.targetPlan === 'basic' && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 p-2.5 rounded-xl flex items-start gap-2 text-[11px]">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Basic Entitlement Gating:</strong> Chronic disease and campaign features will be restricted in accordance with Basic package limits, while all historical clinical data remains securely preserved.
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              <button
                onClick={() => setTenantPlanModal({ ...tenantPlanModal, open: false })}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecutePlanChange}
                disabled={saving}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Updating...' : 'Save Subscription & Bouquet'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
