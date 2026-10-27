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
  Lock,
  ArrowRight,
  Calendar,
  X,
  Check,
  Info,
} from 'lucide-react';
import {
  PharmacyTenant,
  SubscriptionTier,
  TenantSubscription,
  PackageDefinition,
  ProviderBouquetConfig,
  CommunicationBouquet,
  PlatformPaymentConfig,
  SubscriptionExpiryReminder,
  PaymentSubmissionRecord,
  PendingPackageUpgrade,
  ScheduledPackageDowngrade,
} from '../../types';
import { api } from '../../services/api';
import { PackageComparisonPage } from './PackageComparisonPage';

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
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig | null>(null);
  const [notifications, setNotifications] = useState<SubscriptionExpiryReminder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Upgrade Request Modal State
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [targetUpgradePlan, setTargetUpgradePlan] = useState<SubscriptionTier>('standard');
  const [targetBillingCycle, setTargetBillingCycle] = useState<'monthly' | 'quarterly' | 'annual'>('monthly');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'SASAPAY_MPESA' | 'BANK_TRANSFER'>('BANK_TRANSFER');

  // Downgrade Request Modal State
  const [showDowngradeModal, setShowDowngradeModal] = useState<boolean>(false);
  const [downgradeTargetPlan, setDowngradeTargetPlan] = useState<SubscriptionTier>('basic');
  const [downgradeReason, setDowngradeReason] = useState<string>('');

  // Bank Transfer Details Submission Form State
  const [showBankFormModal, setShowBankFormModal] = useState<boolean>(false);
  const [bankTxRef, setBankTxRef] = useState<string>('');
  const [bankTxDate, setBankTxDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [bankAmount, setBankAmount] = useState<number>(3500);
  const [bankPayerName, setBankPayerName] = useState<string>('');
  const [bankPayerPhone, setBankPayerPhone] = useState<string>('');
  const [bankEvidenceNotes, setBankEvidenceNotes] = useState<string>('');
  const [bankInvoiceId, setBankInvoiceId] = useState<string>('');

  // SasaPay M-Pesa STK Push State
  const [showSasaPayModal, setShowSasaPayModal] = useState<boolean>(false);
  const [mpesaPhone, setMpesaPhone] = useState<string>('0712345678');
  const [mpesaAmount, setMpesaAmount] = useState<number>(3500);
  const [mpesaStatus, setMpesaStatus] = useState<'idle' | 'pushing' | 'success' | 'error'>('idle');
  const [mpesaMessage, setMpesaMessage] = useState<string>('');

  // Bouquet switch form
  const [showChangeBouquetModal, setShowChangeBouquetModal] = useState<boolean>(false);
  const [targetProviderId, setTargetProviderId] = useState<string>('RP_DIGITAL');
  const [targetBouquetTier, setTargetBouquetTier] = useState<CommunicationBouquet>('STANDARD');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const loadSubscriptionData = async () => {
    setLoading(true);
    try {
      const [subRes, pkgsRes, bouquetsRes, configRes, notifsRes] = await Promise.all([
        api.getPharmacySubscription(activePharmacy.id),
        api.getSubscriptionPackages(),
        api.getProviderBouquets(),
        api.getSubscriptionPaymentConfig(),
        api.getSubscriptionNotifications(activePharmacy.id).catch(() => ({ success: true, notifications: [] })),
      ]);

      setSubscription(subRes.subscription);
      setPkgDetails(subRes.package_details);
      setPackages(pkgsRes.packages);
      setProviderBouquets(bouquetsRes.bouquets || []);
      if (configRes.config) setPaymentConfig(configRes.config);
      if (notifsRes.notifications) setNotifications(notifsRes.notifications);

      if (subRes.subscription) {
        setTargetProviderId(subRes.subscription.communication_provider_id || 'RP_DIGITAL');
        setTargetBouquetTier(subRes.subscription.communication_bouquet || 'STANDARD');
        setMpesaAmount(subRes.subscription.total_monthly_bill_kes || 3500);
        setBankAmount(subRes.subscription.total_monthly_bill_kes || 3500);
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

  // Request Upgrade Submission
  const handleExecuteUpgradeRequest = async () => {
    setActionLoading(true);
    try {
      const payload: any = {
        target_plan: targetUpgradePlan,
        billing_cycle: targetBillingCycle,
        payment_method: selectedPaymentMethod,
      };

      if (selectedPaymentMethod === 'BANK_TRANSFER') {
        payload.bank_details = {
          transaction_reference: bankTxRef.trim(),
          transaction_date: bankTxDate,
          payer_name: bankPayerName.trim() || activePharmacy.name,
          payer_phone: bankPayerPhone.trim() || activePharmacy.phone,
          evidence_notes: bankEvidenceNotes.trim(),
        };
      } else {
        payload.mpesa_phone = mpesaPhone.trim();
      }

      const res = await api.requestSubscriptionUpgrade(activePharmacy.id, payload);
      showToast(res.message || 'Upgrade request submitted to Super Admin for verification!');
      setShowUpgradeModal(false);
      setBankTxRef('');
      setBankEvidenceNotes('');
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Upgrade request failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Submit Bank Transfer Details
  const handleSubmitBankTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankTxRef || !bankTxRef.trim()) {
      showToast('Please enter the bank transaction reference number.', 'error');
      return;
    }
    setActionLoading(true);
    try {
      const res = await api.submitBankTransferDetails({
        pharmacy_id: activePharmacy.id,
        invoice_id: bankInvoiceId || subscription?.pending_upgrade?.invoice_id,
        transaction_reference: bankTxRef.trim(),
        transaction_date: bankTxDate,
        amount: Number(bankAmount),
        payer_name: bankPayerName.trim() || activePharmacy.name,
        payer_phone: bankPayerPhone.trim() || activePharmacy.phone,
        evidence_notes: bankEvidenceNotes.trim(),
      });
      showToast(res.message || 'Bank transfer details submitted for Super Admin verification!');
      setShowBankFormModal(false);
      setBankTxRef('');
      setBankEvidenceNotes('');
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Submission failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Cancel Upgrade Request
  const handleCancelUpgrade = async () => {
    if (!confirm('Are you sure you want to cancel the pending upgrade request?')) return;
    setActionLoading(true);
    try {
      const res = await api.cancelSubscriptionUpgrade(activePharmacy.id);
      showToast(res.message || 'Upgrade request cancelled.');
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Cancel failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Request Downgrade
  const handleExecuteDowngrade = async () => {
    setActionLoading(true);
    try {
      const res = await api.requestSubscriptionDowngrade(activePharmacy.id, {
        target_plan: downgradeTargetPlan,
        reason: downgradeReason.trim(),
      });
      showToast(res.message || 'Downgrade scheduled successfully.');
      setShowDowngradeModal(false);
      setDowngradeReason('');
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Downgrade failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Cancel Downgrade
  const handleCancelDowngrade = async () => {
    if (!confirm('Cancel the scheduled downgrade and keep your current subscription tier?')) return;
    setActionLoading(true);
    try {
      const res = await api.cancelSubscriptionDowngrade(activePharmacy.id);
      showToast(res.message || 'Scheduled downgrade cancelled.');
      await loadSubscriptionData();
      onRefreshParent();
    } catch (err: any) {
      showToast(`Cancel failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Initiate real SasaPay M-Pesa STK Push
  const handleInitiateSasaPay = async () => {
    setMpesaStatus('pushing');
    setMpesaMessage('Connecting to SasaPay M-Pesa payment gateway...');
    try {
      const res = await fetch('/api/payments/sasapay/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-pharmacy-id': activePharmacy.id,
        },
        body: JSON.stringify({
          phone_number: mpesaPhone,
          amount: mpesaAmount,
          account_reference: `AFYA-${activePharmacy.pharmacy_code}`,
          transaction_desc: `Subscription Payment for ${activePharmacy.name}`,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to initiate SasaPay STK push');

      setMpesaStatus('success');
      setMpesaMessage(data.message || `STK push initiated! Check phone ${mpesaPhone} and enter your M-Pesa PIN.`);
      showToast(`SasaPay M-Pesa STK Prompt sent to ${mpesaPhone}. Complete on handset.`);
      setTimeout(() => {
        setMpesaStatus('idle');
        setShowSasaPayModal(false);
        loadSubscriptionData();
      }, 3500);
    } catch (err: any) {
      setMpesaStatus('error');
      setMpesaMessage(err.message || 'Payment initiation failed.');
    }
  };

  // Bouquet Switch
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

  // Safe usage calculations
  const usage = subscription?.usage || {
    staff_users_count: 3,
    branches_count: 1,
    patient_records_count: 850,
    sms_sent_this_month: 420,
    whatsapp_sent_this_month: 120,
    voice_minutes_this_month: 0,
    api_calls_this_month: 0,
    storage_used_gb: 4.2,
    campaigns_sent_this_month: 1,
    automated_reminders_this_month: 210,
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

  interface MeteredMetric {
    id: string;
    name: string;
    icon: any;
    used: number;
    limit: number;
    unit: string;
    overageCost: string;
  }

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
      name: 'WhatsApp Cloud Messages',
      icon: MessageSquare,
      used: Number(usage.whatsapp_sent_this_month ?? 0),
      limit: Number(limits.whatsapp_monthly_allowance ?? 500),
      unit: 'msgs',
      overageCost: 'KES 2.50/msg',
    },
    {
      id: 'voice',
      name: 'Cloud Voice Call Minutes',
      icon: Phone,
      used: Number(usage.voice_minutes_this_month ?? 0),
      limit: Number(limits.voice_monthly_minutes ?? 0),
      unit: 'mins',
      overageCost: 'KES 3.20/min',
    },
    {
      id: 'staff',
      name: 'Active Staff User Seats',
      icon: Users,
      used: Number(usage.staff_users_count ?? 2),
      limit: Number(limits.max_staff_users ?? 5),
      unit: 'seats',
      overageCost: 'KES 400/user/mo',
    },
    {
      id: 'patients',
      name: 'Registered Patient Records',
      icon: Users,
      used: Number(usage.patient_records_count ?? 850),
      limit: Number(limits.max_patient_records ?? 2500),
      unit: 'patients',
      overageCost: 'KES 400/1k records',
    },
    {
      id: 'branches',
      name: 'Pharmacy Branch Facilities',
      icon: Building2,
      used: Number(usage.branches_count ?? 1),
      limit: Number(limits.max_branches ?? 1),
      unit: 'facilities',
      overageCost: 'KES 1,000/branch/mo',
    },
  ];

  const computeStatus = (used: number, limit: number) => {
    if (limit === -1 || limit === 0) {
      return { pct: 0, remaining: 999999, overage: 0, level: 'normal' };
    }
    const pct = Math.round((used / limit) * 100);
    const remaining = Math.max(0, limit - used);
    const overage = Math.max(0, used - limit);
    let level: 'normal' | 'warning' | 'strong_warning' | 'critical' = 'normal';
    if (pct >= 100) level = 'critical';
    else if (pct >= 90) level = 'strong_warning';
    else if (pct >= 80) level = 'warning';
    return { pct, remaining, overage, level };
  };

  const warningMetrics = metricsList
    .map((m) => ({ ...m, ...computeStatus(m.used, m.limit) }))
    .filter((m) => m.level !== 'normal');

  const currentPlanTier: SubscriptionTier = subscription?.plan || 'standard';
  const planColor =
    currentPlanTier === 'premium'
      ? 'from-blue-900 to-indigo-950 border-blue-500/30'
      : currentPlanTier === 'basic'
      ? 'from-slate-900 to-amber-950 border-amber-500/30'
      : 'from-emerald-950 to-slate-900 border-emerald-500/30';

  const pendingUpgrade = subscription?.pending_upgrade;
  const scheduledDowngrade = subscription?.scheduled_downgrade;

  // Authoritative prices from Super Admin packages
  const basicPrice = packages?.basic?.monthly_price_kes || 1500;
  const standardPrice = packages?.standard?.monthly_price_kes || 3500;
  const premiumPrice = packages?.premium?.monthly_price_kes || 7500;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`p-3.5 text-xs font-semibold rounded-xl border flex items-center justify-between shadow-xs transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600" />
            )}
            <span>{notification.message}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Expiry Reminders Banner (Automated 7-day, 3-day, 1-day, on-expiry) */}
      {notifications.length > 0 && (
        <div className="space-y-2">
          {notifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                notif.interval_type === 'ON_EXPIRY'
                  ? 'bg-red-50 border-red-300 text-red-950'
                  : notif.interval_type === '1_DAY_BEFORE'
                  ? 'bg-orange-50 border-orange-300 text-orange-950'
                  : 'bg-amber-50 border-amber-300 text-amber-950'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 shrink-0 text-amber-600" />
                <div>
                  <span className="font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded bg-white border mr-2">
                    {notif.interval_type.replace(/_/g, ' ')}
                  </span>
                  <span>{notif.message}</span>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('billing')}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg shrink-0 cursor-pointer text-xs"
              >
                Pay Renewal
              </button>
            </div>
          ))}
        </div>
      )}

      {/* PENDING UPGRADE BANNER (Awaiting Super Admin Review) */}
      {(pendingUpgrade || subscription?.status === 'UPGRADE_PENDING') && (
        <div className="p-4 bg-amber-50 border-2 border-amber-400 rounded-2xl text-amber-950 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-amber-200/80 rounded-xl text-amber-900 shrink-0 mt-0.5">
              <Clock className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-200 text-amber-900 border border-amber-300">
                  Upgrade Request Pending Super Admin Review
                </span>
                <span className="text-xs font-mono font-bold text-amber-800">
                  Inv: {pendingUpgrade?.invoice_number || 'UPG-PENDING'}
                </span>
              </div>
              <h4 className="text-sm font-bold text-amber-950 mt-1">
                Target Plan: AfyaCare {pendingUpgrade?.target_plan?.toUpperCase()} (KES{' '}
                {pendingUpgrade?.amount_kes?.toLocaleString()}) · {pendingUpgrade?.payment_method?.replace('_', ' ')}
              </h4>
              <p className="text-xs text-amber-800/90 mt-0.5 leading-relaxed">
                Your upgrade request has been submitted and is queued in the Super Admin Payment Review Console.
                Current plan features remain active until payment is verified and approved.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              onClick={() => {
                setBankInvoiceId(pendingUpgrade?.invoice_id || '');
                setBankAmount(pendingUpgrade?.amount_kes || 3500);
                setShowBankFormModal(true);
              }}
              className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
            >
              Submit / Update Bank Ref
            </button>
            <button
              onClick={handleCancelUpgrade}
              disabled={actionLoading}
              className="px-3 py-2 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Cancel Request
            </button>
          </div>
        </div>
      )}

      {/* SCHEDULED DOWNGRADE BANNER */}
      {(scheduledDowngrade || subscription?.status === 'DOWNGRADE_SCHEDULED') && (
        <div className="p-4 bg-blue-50 border-2 border-blue-400 rounded-2xl text-blue-950 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-blue-200/80 rounded-xl text-blue-900 shrink-0 mt-0.5">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-200 text-blue-900 border border-blue-300">
                  Downgrade Scheduled
                </span>
                <span className="text-xs text-blue-800">
                  Effective Date:{' '}
                  <strong className="font-mono">{scheduledDowngrade?.effective_date || subscription?.renewal_date}</strong>
                </span>
              </div>
              <h4 className="text-sm font-bold text-blue-950 mt-1">
                Scheduled Plan: AfyaCare {scheduledDowngrade?.target_plan?.toUpperCase()}
              </h4>
              <p className="text-xs text-blue-800/90 mt-0.5 leading-relaxed">
                SAFE DOWNGRADE: Your current <strong>{currentPlanTier.toUpperCase()}</strong> plan features and operational caps remain 100% active until your paid cycle expires.
              </p>
            </div>
          </div>

          <div className="shrink-0 self-end sm:self-auto">
            <button
              onClick={handleCancelDowngrade}
              disabled={actionLoading}
              className="px-3.5 py-2 bg-white hover:bg-blue-100 text-blue-900 border border-blue-300 font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Cancel Scheduled Downgrade
            </button>
          </div>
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
                Billing Renewal Date:{' '}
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

            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              {pkgDetails?.description ||
                'Digital pharmacy operations, chronic patient CRM, automated refills, multi-channel telecommunications gateway, and FEFO inventory tracking.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {currentPlanTier !== 'premium' && (
              <button
                onClick={() => {
                  setTargetUpgradePlan(currentPlanTier === 'basic' ? 'standard' : 'premium');
                  setShowUpgradeModal(true);
                }}
                className="px-3.5 py-2 text-xs font-bold text-slate-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Upgrade Package</span>
              </button>
            )}

            {currentPlanTier !== 'basic' && (
              <button
                onClick={() => {
                  setDowngradeTargetPlan(currentPlanTier === 'premium' ? 'standard' : 'basic');
                  setShowDowngradeModal(true);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors cursor-pointer"
              >
                <span>Schedule Downgrade</span>
              </button>
            )}

            <button
              onClick={() => setShowChangeBouquetModal(true)}
              className="px-3 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5 text-emerald-300" />
              <span>Bouquet Options</span>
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
              KES {(subscription?.monthly_fee_kes || (currentPlanTier === 'basic' ? basicPrice : currentPlanTier === 'premium' ? premiumPrice : standardPrice)).toLocaleString()}{' '}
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
              KES {(subscription?.total_monthly_bill_kes || (standardPrice + 4500)).toLocaleString()}
            </div>
            <button
              onClick={() => setActiveTab('billing')}
              className="mt-1 text-[10px] font-bold text-emerald-300 hover:text-emerald-200 underline flex items-center gap-1 cursor-pointer"
            >
              <span>View Payment Options</span>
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
                        Quota 100% reached! Upgrade your package to avoid operational interruptions.
                      </span>
                    ) : isStrong ? (
                      <span className="ml-1 font-semibold text-amber-800">
                        Strong warning (90%+ quota consumed). Only {item.remaining.toLocaleString()} {item.unit} remaining!
                      </span>
                    ) : (
                      <span className="ml-1 text-yellow-900">
                        Usage notice (80%+ quota consumed).
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <button
                    onClick={() => {
                      setTargetUpgradePlan(currentPlanTier === 'basic' ? 'standard' : 'premium');
                      setShowUpgradeModal(true);
                    }}
                    className="px-2.5 py-1 text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors cursor-pointer"
                  >
                    Upgrade Plan
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-Navigation Strip */}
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
          onClick={() => setActiveTab('billing')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'billing'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Billing &amp; Payment Channels</span>
          {pendingUpgrade && (
            <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse"></span>
          )}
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
          onClick={() => setActiveTab('comparison')}
          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'comparison'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Package Comparison</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 1. OVERVIEW TAB */}
      {/* ========================================================================= */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Entitlements Catalogue */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      Active Package Entitlements ({currentPlanTier.toUpperCase()})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Features unlocked for your retail facility under the current plan.
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab('comparison')}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Compare All Plans</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">Point of Sale &amp; Dispensing</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        Cash, M-Pesa Express, split tender receipting &amp; FEFO batch control
                      </p>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900">Patient CRM &amp; History</div>
                      <p className="text-slate-500 text-[11px] mt-0.5">
                        Prescription timeline, allergies, and patient profiling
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
                          ? 'Up to 5 branches included with centralized stock transfers'
                          : 'Available on Premium tier with cross-branch dispensing'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Col: Quick Bill Breakdown */}
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
                <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-slate-700" />
                  Monthly Billing Summary
                </h3>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>AfyaCare {currentPlanTier.toUpperCase()} Software</span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {(subscription?.monthly_fee_kes || (currentPlanTier === 'basic' ? basicPrice : currentPlanTier === 'premium' ? premiumPrice : standardPrice)).toLocaleString()}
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
                    <span>Overages</span>
                    <span className="font-mono font-bold text-slate-900">
                      KES {(subscription?.overage_cost_kes || 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-sm">
                    <span className="font-bold text-slate-900">Total Monthly Bill</span>
                    <span className="font-mono font-black text-emerald-700 text-base">
                      KES {(subscription?.total_monthly_bill_kes || (standardPrice + 4500)).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    onClick={() => setActiveTab('billing')}
                    className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Open Payment Channels</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. BILLING TAB (REDESIGNED WITH SASAPAY MPESA, BANK TRANSFER & COMING SOON CARD) */}
      {/* ========================================================================= */}
      {activeTab === 'billing' && (
        <div className="space-y-6">
          {/* Active Bill Summary Card */}
          <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Authoritative Invoice Total
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  Cycle: {subscription?.billing_cycle || 'monthly'}
                </span>
              </div>
              <h2 className="text-2xl font-black text-white mt-1">
                KES {(subscription?.total_monthly_bill_kes || (standardPrice + 4500)).toLocaleString()}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Next Renewal Due Date:{' '}
                <strong className="text-emerald-400 font-mono">{subscription?.renewal_date || '2026-10-31'}</strong>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setTargetUpgradePlan(currentPlanTier === 'basic' ? 'standard' : 'premium');
                  setShowUpgradeModal(true);
                }}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-bold rounded-xl text-xs transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Request Plan Upgrade</span>
              </button>
            </div>
          </div>

          {/* TWO PRIMARY PAYMENT CHANNELS & CARD COMING SOON */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* OPTION A: M-PESA PAYBILL (POWERED BY SASAPAY) */}
            <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                    M
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Option A: M-Pesa Paybill
                    </h3>
                    <span className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider">
                      Powered by SasaPay
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                  Instant STK Push
                </span>
              </div>

              {/* Dynamic Paybill Instructions */}
              <div className="p-4 bg-emerald-50/70 rounded-xl border border-emerald-200 space-y-2 text-xs">
                <div className="font-semibold text-emerald-950">Manual Paybill Instructions:</div>
                <ol className="list-decimal pl-4 space-y-1 text-emerald-900 text-[11px] leading-relaxed">
                  <li>Go to <strong>M-PESA</strong> on your mobile device</li>
                  <li>Select <strong>Lipa na M-PESA</strong> &gt; <strong>Paybill</strong></li>
                  <li>
                    Enter Business Number:{' '}
                    <strong className="font-mono text-emerald-950 bg-white px-1.5 py-0.5 rounded border border-emerald-300">
                      {paymentConfig?.mpesa_paybill.paybill_number || '600100'}
                    </strong>
                  </li>
                  <li>
                    Enter Account Number:{' '}
                    <strong className="font-mono text-emerald-950 bg-white px-1.5 py-0.5 rounded border border-emerald-300">
                      AFYA-{activePharmacy.pharmacy_code}
                    </strong>
                  </li>
                  <li>
                    Enter Amount:{' '}
                    <strong className="font-mono text-emerald-950">
                      KES {(subscription?.total_monthly_bill_kes || 8000).toLocaleString()}
                    </strong>
                  </li>
                  <li>Enter your M-Pesa PIN and press OK</li>
                </ol>
              </div>

              {/* Direct SasaPay STK Push Trigger */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Send Automated STK Prompt to Phone</span>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 font-medium mb-1">
                    Safaricom Phone Number (Kenyan E.164)
                  </label>
                  <input
                    type="text"
                    value={mpesaPhone}
                    onChange={(e) => setMpesaPhone(e.target.value)}
                    placeholder="07XXXXXXXX or +2547XXXXXXXX"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>

                {mpesaStatus === 'pushing' && (
                  <div className="p-2.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg text-[11px] flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
                    <span>{mpesaMessage}</span>
                  </div>
                )}

                {mpesaStatus === 'success' && (
                  <div className="p-2.5 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg text-[11px] flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{mpesaMessage}</span>
                  </div>
                )}

                {mpesaStatus === 'error' && (
                  <div className="p-2.5 bg-red-50 text-red-900 border border-red-200 rounded-lg text-[11px] flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                    <span>{mpesaMessage}</span>
                  </div>
                )}

                <button
                  onClick={handleInitiateSasaPay}
                  disabled={mpesaStatus === 'pushing'}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Send M-Pesa STK Prompt (KES {(subscription?.total_monthly_bill_kes || 8000).toLocaleString()})</span>
                </button>
              </div>
            </div>

            {/* OPTION B: BANK TRANSFER DETAILS & REFERENCE SUBMISSION FORM */}
            <div className="bg-white p-5 rounded-2xl border border-blue-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Option B: Bank Transfer / EFT / RTGS
                    </h3>
                    <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wider">
                      Direct Deposit
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                  SuperAdmin Verification
                </span>
              </div>

              {/* Official Platform Bank Details */}
              <div className="p-3.5 bg-blue-50/70 rounded-xl border border-blue-200 text-xs space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase">Bank Name</span>
                    <div className="font-bold text-slate-900">
                      {paymentConfig?.bank_transfer.bank_name || 'Equity Bank Kenya'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase">Account Number</span>
                    <div className="font-mono font-bold text-slate-900">
                      {paymentConfig?.bank_transfer.account_number || '0180299834120'}
                    </div>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-500 uppercase">Account Name (Beneficiary)</span>
                  <div className="font-bold text-slate-900">
                    {paymentConfig?.bank_transfer.account_name || 'AfyaConnect Healthcare Technologies Ltd'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase">Branch</span>
                    <div className="text-slate-800">
                      {paymentConfig?.bank_transfer.branch_name || 'Upper Hill Branch, Nairobi'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase">Swift Code</span>
                    <div className="font-mono text-slate-800">
                      {paymentConfig?.bank_transfer.swift_code || 'EQBLKENA'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Submit Bank Transfer Reference Form */}
              <form onSubmit={handleSubmitBankTransfer} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3 text-xs">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-blue-600" />
                  <span>Submit Bank Transfer Reference</span>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Bank Transaction / Deposit Slip Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={bankTxRef}
                    onChange={(e) => setBankTxRef(e.target.value)}
                    placeholder="e.g. FT2610280912 or EQ-DEP-9812"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Date of Payment</label>
                    <input
                      type="date"
                      value={bankTxDate}
                      onChange={(e) => setBankTxDate(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Amount Paid (KES)</label>
                    <input
                      type="number"
                      value={bankAmount}
                      onChange={(e) => setBankAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Payer / Depositor Name</label>
                    <input
                      type="text"
                      value={bankPayerName}
                      onChange={(e) => setBankPayerName(e.target.value)}
                      placeholder={activePharmacy.name}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Payer Phone</label>
                    <input
                      type="text"
                      value={bankPayerPhone}
                      onChange={(e) => setBankPayerPhone(e.target.value)}
                      placeholder={activePharmacy.phone}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Notes / Slip Description</label>
                  <input
                    type="text"
                    value={bankEvidenceNotes}
                    onChange={(e) => setBankEvidenceNotes(e.target.value)}
                    placeholder="e.g. Paid via Equity Mobile App by Dr. Kamau"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-xs"
                >
                  {actionLoading ? 'Submitting Reference...' : 'Submit Bank Transfer for SuperAdmin Approval'}
                </button>
              </form>
            </div>
          </div>

          {/* OPTION C: CREDIT / DEBIT CARD - COMING SOON BANNER */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl opacity-80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-slate-200 rounded-xl text-slate-500">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-slate-800">Visa / Mastercard / Debit Card</h4>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                    Coming Soon
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Direct debit &amp; credit card settlement channel is currently completing regulatory integration. Please use M-Pesa Paybill or Bank Transfer.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200/80 text-[11px] font-medium shrink-0">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              <span>Channel Under Certification</span>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. USAGE TAB */}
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

            {/* Grid of Metered Resources */}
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
      {/* 4. COMPARISON TAB */}
      {/* ========================================================================= */}
      {activeTab === 'comparison' && (
        <PackageComparisonPage
          activePharmacy={activePharmacy}
          onRefreshParent={() => {
            loadSubscriptionData();
            onRefreshParent();
          }}
          onSelectTier={(tier) => {
            if (tier !== currentPlanTier) {
              setTargetUpgradePlan(tier);
              setShowUpgradeModal(true);
            }
          }}
        />
      )}

      {/* MODAL: REQUEST UPGRADE MODAL */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Request Subscription Upgrade</h3>
              </div>
              <button onClick={() => setShowUpgradeModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Select Target Package</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    onClick={() => setTargetUpgradePlan('standard')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      targetUpgradePlan === 'standard'
                        ? 'border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-bold text-slate-900 text-xs">AfyaCare Standard</div>
                    <div className="text-sm font-black text-emerald-700 mt-1 font-mono">
                      KES {standardPrice.toLocaleString()} / mo
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Chronic-care CRM, automated refill reminders, 10 staff seats, 5k patients.
                    </p>
                  </div>

                  <div
                    onClick={() => setTargetUpgradePlan('premium')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      targetUpgradePlan === 'premium'
                        ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-bold text-slate-900 text-xs">AfyaCare Premium</div>
                    <div className="text-sm font-black text-blue-700 mt-1 font-mono">
                      KES {premiumPrice.toLocaleString()} / mo
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1">
                      Multi-branch network, cloud voice IVR, unlimited staff seats, 25k patients.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Select Billing Cycle</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'monthly', name: 'Monthly', discount: 'Standard' },
                    { id: 'quarterly', name: 'Quarterly', discount: '5% Off' },
                    { id: 'annual', name: 'Annual', discount: '15% Off' },
                  ].map((cycle) => (
                    <button
                      key={cycle.id}
                      type="button"
                      onClick={() => setTargetBillingCycle(cycle.id as any)}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        targetBillingCycle === cycle.id
                          ? 'border-emerald-600 bg-emerald-50/60 font-bold text-emerald-950'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs">{cycle.name}</div>
                      <span className="text-[10px] text-emerald-700 font-semibold">{cycle.discount}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Choose Payment Channel</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    onClick={() => setSelectedPaymentMethod('BANK_TRANSFER')}
                    className={`p-3 rounded-xl border cursor-pointer ${
                      selectedPaymentMethod === 'BANK_TRANSFER'
                        ? 'border-blue-600 bg-blue-50 text-blue-950 font-bold'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <Building2 className="w-4 h-4 mb-1 text-blue-600" />
                    <div>Bank Transfer</div>
                    <span className="text-[10px] font-normal text-slate-500">Deposit Reference</span>
                  </div>

                  <div
                    onClick={() => setSelectedPaymentMethod('SASAPAY_MPESA')}
                    className={`p-3 rounded-xl border cursor-pointer ${
                      selectedPaymentMethod === 'SASAPAY_MPESA'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 mb-1 text-emerald-600" />
                    <div>M-Pesa Paybill</div>
                    <span className="text-[10px] font-normal text-slate-500">SasaPay STK Push</span>
                  </div>
                </div>
              </div>

              {selectedPaymentMethod === 'BANK_TRANSFER' && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="font-semibold text-slate-800">Bank Payment Reference (Optional now, can submit later):</div>
                  <input
                    type="text"
                    value={bankTxRef}
                    onChange={(e) => setBankTxRef(e.target.value)}
                    placeholder="e.g. Deposit Slip or EFT Ref (FT261028...)"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
              )}

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 text-[11px] leading-relaxed">
                <strong>Super Admin Verification Notice:</strong> Upgrades are never auto-activated on click. Your request generates an official upgrade invoice and enters review. The Super Admin team will verify your payment evidence before activating the new plan.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteUpgradeRequest}
                disabled={actionLoading}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                {actionLoading ? 'Submitting Request...' : 'Submit Upgrade Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SCHEDULE DOWNGRADE MODAL */}
      {showDowngradeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Schedule Subscription Downgrade</h3>
              </div>
              <button onClick={() => setShowDowngradeModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <p className="text-slate-700 leading-relaxed">
                Downgrading from <strong>{currentPlanTier.toUpperCase()}</strong> to{' '}
                <strong>{downgradeTargetPlan.toUpperCase()}</strong>:
              </p>

              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-950 leading-relaxed">
                <strong>Safe Downgrade Rule:</strong> Your current package features, limits, and patient records remain{' '}
                <strong>100% active</strong> until your current paid billing cycle expires on{' '}
                <strong className="font-mono">{subscription?.renewal_date || '2026-10-31'}</strong>. No immediate feature reduction will occur.
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Package</label>
                <select
                  value={downgradeTargetPlan}
                  onChange={(e) => setDowngradeTargetPlan(e.target.value as SubscriptionTier)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-bold"
                >
                  <option value="basic">AfyaCare Basic (KES {basicPrice.toLocaleString()}/mo)</option>
                  {currentPlanTier === 'premium' && (
                    <option value="standard">AfyaCare Standard (KES {standardPrice.toLocaleString()}/mo)</option>
                  )}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason for Downgrade (Optional)</label>
                <textarea
                  rows={2}
                  value={downgradeReason}
                  onChange={(e) => setDowngradeReason(e.target.value)}
                  placeholder="e.g. Operational downsizing or branch restructuring"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowDowngradeModal(false)}
                className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
              >
                Keep Current Plan
              </button>
              <button
                onClick={handleExecuteDowngrade}
                disabled={actionLoading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-colors cursor-pointer"
              >
                {actionLoading ? 'Scheduling...' : 'Schedule Downgrade for Expiry Date'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SUBMIT BANK TRANSFER DETAILS */}
      {showBankFormModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-xs animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Submit Bank Transfer Details</h3>
              </div>
              <button onClick={() => setShowBankFormModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBankTransfer} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Bank Transaction Reference *
                </label>
                <input
                  type="text"
                  required
                  value={bankTxRef}
                  onChange={(e) => setBankTxRef(e.target.value)}
                  placeholder="e.g. FT2610280912 or EQ-DEP-9812"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Payment</label>
                  <input
                    type="date"
                    value={bankTxDate}
                    onChange={(e) => setBankTxDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount Paid (KES)</label>
                  <input
                    type="number"
                    value={bankAmount}
                    onChange={(e) => setBankAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payer Name</label>
                  <input
                    type="text"
                    value={bankPayerName}
                    onChange={(e) => setBankPayerName(e.target.value)}
                    placeholder={activePharmacy.name}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payer Phone</label>
                  <input
                    type="text"
                    value={bankPayerPhone}
                    onChange={(e) => setBankPayerPhone(e.target.value)}
                    placeholder={activePharmacy.phone}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Evidence Notes / Slip Details</label>
                <textarea
                  rows={2}
                  value={bankEvidenceNotes}
                  onChange={(e) => setBankEvidenceNotes(e.target.value)}
                  placeholder="e.g. Deposited via Equity Bank Upper Hill branch teller"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBankFormModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
                >
                  {actionLoading ? 'Submitting...' : 'Submit Reference'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CHANGE BOUQUET MODAL */}
      {showChangeBouquetModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto text-xs animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Configure Telecommunications Bouquet</h3>
              </div>
              <button onClick={() => setShowChangeBouquetModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Choose Telecom Carrier</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'RP_DIGITAL', name: 'RP Digital', badge: 'Active Partner' },
                    { id: 'MOBILE_SASA', name: 'Mobile Sasa', badge: 'High-Volume SMS' },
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
                <label className="block font-bold text-slate-700 mb-1.5">Select Bouquet Tier</label>
                <div className="grid grid-cols-3 gap-3">
                  {(['BASIC', 'STANDARD', 'PREMIUM'] as CommunicationBouquet[]).map((bouquetTier) => {
                    const isSelected = targetBouquetTier === bouquetTier;
                    const price = bouquetTier === 'BASIC' ? 1400 : bouquetTier === 'STANDARD' ? 4500 : 9200;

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
                          <span className="text-xs font-bold text-slate-900">{bouquetTier}</span>
                          {bouquetTier === 'STANDARD' && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                              POPULAR
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-black text-emerald-700 mt-2 font-mono">
                          KES {price.toLocaleString()} <span className="text-[10px] font-normal text-slate-500">/ mo</span>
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
                className="px-4 py-2 font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleChangeBouquet}
                disabled={actionLoading}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                {actionLoading ? 'Updating...' : 'Save Bouquet Selection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
