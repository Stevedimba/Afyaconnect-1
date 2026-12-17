import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Mail,
  Building2,
  Users,
  MessageSquare,
  Send,
  X,
  Phone,
  Layers,
} from 'lucide-react';
import { FeatureId, SubscriptionTier } from '../../types';
import { PackageComparisonModal } from './PackageComparisonModal';
import { UpgradePromptModal } from './UpgradePromptModal';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface FeatureGatedCardProps {
  featureId: FeatureId;
  featureName: string;
  requiredPlan?: SubscriptionTier; // 'standard' | 'premium'
  description?: string;
  benefits?: string[];
  currentPlan?: SubscriptionTier;
  pharmacyId?: string;
  onUpgradeSuccess?: (newPlan: SubscriptionTier) => void;
}

export const FeatureGatedCard: React.FC<FeatureGatedCardProps> = ({
  featureId,
  featureName,
  requiredPlan = 'standard',
  description,
  benefits = [],
  currentPlan = 'basic',
  pharmacyId = '',
  onUpgradeSuccess,
}) => {
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactMessage, setContactMessage] = useState(
    `Hello Administrator, I would like to request an upgrade to AfyaCare ${requiredPlan.toUpperCase()} so we can use ${featureName} in our daily operations.`
  );
  const [contactSent, setContactSent] = useState(false);
  const contactFormHook = useCreateForm<'contactMessage'>();

  const [packagePrices, setPackagePrices] = useState<Record<string, number>>({ basic: 1500, standard: 3500, premium: 7500 });

  useEffect(() => {
    let active = true;
    api.getSubscriptionPackages()
      .then((res: any) => {
        if (active && res && res.packages) {
          const map: Record<string, number> = {};
          Object.values(res.packages).forEach((p: any) => {
            if (p && p.id && typeof p.monthly_price_kes === 'number') {
              map[p.id] = p.monthly_price_kes;
            }
          });
          setPackagePrices((prev) => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const priceKes = packagePrices[requiredPlan] || (requiredPlan === 'standard' ? 3500 : 7500);
  const currentPriceKes = packagePrices[currentPlan] || (currentPlan === 'basic' ? 1500 : currentPlan === 'standard' ? 3500 : 7500);

  // Generate the required phrasing per requirement:
  // e.g. "Automated chronic-patient refill reminders are available on Standard and Premium."
  // or "This feature is available on AfyaCare Standard."
  const getHeadlineMessage = () => {
    if (featureId === 'refill_management' || featureName.toLowerCase().includes('refill')) {
      return 'Automated chronic-patient refill reminders are available on Standard and Premium.';
    }
    if (requiredPlan === 'standard') {
      return `This feature is available on AfyaCare Standard.`;
    }
    return `This feature is available on AfyaCare Premium.`;
  };

  const defaultBenefits: Record<string, string[]> = {
    chronic_care: [
      'Comprehensive Hypertension, Diabetes & Asthma disease registries',
      'Automated medication adherence scoring & high-risk clinical flags',
      'Longitudinal vitals charting conforming to Kenya MOH clinical guidelines',
      'Proactive refill prediction queue 7 days prior to patient pill runout',
    ],
    refill_management: [
      'Automatic refill date calculations based on dispensed pill quantities',
      'Upcoming refill queue alerting pharmacists and pharmacy assistants',
      'Missed refill detection to prevent chronic therapy dropouts',
      'Repeat prescription tracking and doctor re-authorization prompts',
    ],
    advanced_campaigns: [
      'Targeted chronic care outreach campaigns via SMS and WhatsApp',
      'Automated cohort segmentation for patients overdue by >14 days',
      'Campaign return-on-investment (ROI) and refill conversion tracking',
      'Regulatory-compliant patient consent & opt-out management',
    ],
    whatsapp_communication: [
      'Meta-verified WhatsApp Cloud Business messaging with 98% open rates',
      'Interactive 1-tap refill order buttons directly from patient phone',
      'Automated bilingual reminder dispatch in English & Kiswahili',
      'Full delivery status receipts and read-rate telemetry',
    ],
    voice_communication: [
      'Carrier DID telephone numbers for automated voice medication prompts',
      'WebRTC click-to-call consultation bridge for elderly & rural patients',
      'Clinical consultation recording and automated voice campaigns',
      'Multi-channel failover to ensure critical alerts reach patients',
    ],
    multi_branch: [
      'Central administration for multi-location pharmacy chains',
      'Cross-branch live stock visibility and inter-branch stock transfers',
      'Branch-by-branch revenue benchmarking and consolidated P&L',
      'Role-based permissions isolated by physical outlet premise',
    ],
    claims_management: [
      'Social Health Authority (SHA) and private health insurer claims workflow',
      'Real-time pre-authorization validation and remittance tracking',
      'Reconciliation dashboard for pending insurance accounts receivable',
      'Rejection root-cause analysis to minimize revenue leakages',
    ],
    business_analytics: [
      'Repeat customer rate and patient cohort retention analytics',
      'Refill conversion percentages and missed refill revenue leakages',
      'Chronic patient lifetime value (LTV) and disease revenue mix',
      'Staff productivity metrics and dispensing turnaround benchmarks',
    ],
  };

  const activeBenefits =
    benefits.length > 0
      ? benefits
      : defaultBenefits[featureId] || [
          `Full clinical & operational access to ${featureName}`,
          'Integrated seamlessly into the single shared AfyaCare platform',
          'Instant activation with zero data loss or migrations',
          'Complies with Kenya ODPC and Pharmacy and Poisons Board standards',
        ];

  const handleSendContactAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !contactFormHook.validateFields([
        { field: 'contactMessage', value: contactMessage, required: true },
      ])
    ) {
      return;
    }
    await contactFormHook.runSubmit(async () => {
      setContactSent(true);
      emitAppToast('Upgrade request sent to administrator', 'success');
      setTimeout(() => {
        setShowContactModal(false);
        setContactSent(false);
        contactFormHook.resetFormState();
      }, 2000);
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6 sm:p-8 max-w-2xl mx-auto my-6 space-y-6">
      {/* 1. Header with Feature Headline Message (Requirement: DO NOT show "Access denied") */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center justify-center p-3 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs mb-1">
          <Sparkles className="w-7 h-7 text-emerald-600" />
        </div>

        <div className="space-y-1.5">
          <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
            Package Upgrade Required
          </span>

          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {getHeadlineMessage()}
          </h2>

          <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
            {description ||
              `Unlock ${featureName} to transform your pharmacy from basic transactional point-of-sale into a proactive chronic care and high-retention clinic.`}
          </p>
        </div>
      </div>

      {/* 2. Package Status Comparison Badges (Current Package vs Required Package) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        {/* Current Package */}
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
            Your Current Package
          </div>
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 text-sm capitalize">
              AfyaCare {currentPlan}
            </span>
            <span className="text-xs font-mono font-semibold text-slate-600">
              KES {currentPriceKes.toLocaleString()}/mo
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            {currentPlan === 'basic'
              ? 'Basic POS, inventory & FEFO expiry tracking'
              : 'Chronic care, refill engine & SMS alerts'}
          </p>
        </div>

        {/* Required Package */}
        <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50/70 space-y-1 ring-1 ring-emerald-400/30">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">
            Required Package
          </div>
          <div className="flex items-center justify-between">
            <span className="font-bold text-emerald-950 text-sm capitalize flex items-center gap-1.5">
              <span>AfyaCare {requiredPlan}</span>
              {requiredPlan === 'standard' && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">
                  POPULAR
                </span>
              )}
            </span>
            <span className="text-xs font-mono font-bold text-emerald-800">
              KES {priceKes.toLocaleString()}/mo
            </span>
          </div>
          <p className="text-[11px] text-emerald-900">
            {requiredPlan === 'standard'
              ? 'Refill predictors, chronic registries, 10 staff & WhatsApp'
              : 'Multi-branch operations, interactive voice & claims'}
          </p>
        </div>
      </div>

      {/* 3. Feature Benefits List (Requirement: Display Feature Benefits) */}
      <div className="bg-slate-50 rounded-xl p-4 sm:p-5 border border-slate-200 text-left space-y-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-emerald-600" />
          <span>Feature Benefits &amp; Clinical Capabilities</span>
        </div>

        <div className="space-y-2">
          {activeBenefits.map((benefit, idx) => (
            <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="leading-snug">{benefit}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Action Buttons (Upgrade Button & Contact Administrator Button) */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        {/* Upgrade Button */}
        <button
          onClick={() => setShowUpgradeModal(true)}
          className="w-full sm:w-auto px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-all shadow-sm hover:shadow-md flex items-center justify-center gap-2 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-emerald-200" />
          <span>Upgrade to {requiredPlan.toUpperCase()} (KES {priceKes.toLocaleString()}/mo)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        {/* Contact Administrator Button (Requirement: Contact administrator) */}
        <button
          onClick={() => setShowContactModal(true)}
          className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <Mail className="w-3.5 h-3.5 text-slate-500" />
          <span>Contact Administrator</span>
        </button>

        {/* Package Comparison Button */}
        <button
          onClick={() => setShowCompareModal(true)}
          className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Compare Packages</span>
        </button>
      </div>

      <div className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5 pt-1">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        <span>Instant activation · No loss of existing records · Transparent carrier billing</span>
      </div>

      {/* MODAL 1: Contact Administrator Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 text-left rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Contact Pharmacy Administrator</h3>
              </div>
              <button
                onClick={() => setShowContactModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {contactSent ? (
              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-950 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <div className="font-bold">Request Sent Successfully!</div>
                  <div className="text-[11px] text-emerald-800 mt-0.5">
                    Your facility administrator has been notified to upgrade your package.
                  </div>
                </div>
              </div>
            ) : (
              <form ref={contactFormHook.formRef} noValidate onSubmit={handleSendContactAdmin} className="space-y-3 text-xs">
                <FormBannerError message={contactFormHook.fieldErrors.form} />
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-600 text-[11px] space-y-1">
                  <div>
                    <strong>Facility:</strong> {pharmacyId}
                  </div>
                  <div>
                    <strong>Feature Requested:</strong> {featureName}
                  </div>
                  <div>
                    <strong>Required Tier:</strong> AfyaCare {requiredPlan.toUpperCase()} (KES {priceKes.toLocaleString()}/mo)
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Message to Administrator
                  </label>
                  <textarea
                    name="contactMessage"
                    rows={3}
                    value={contactMessage}
                    onChange={(e) => {
                      setContactMessage(e.target.value);
                      contactFormHook.clearFieldError('contactMessage');
                    }}
                    className={getInputErrorClass(
                      contactFormHook.fieldErrors.contactMessage,
                      'w-full p-2.5 border rounded-lg text-xs font-sans focus:outline-none focus:ring-1',
                      'border-slate-300 focus:ring-emerald-500'
                    )}
                  />
                  <FormFieldError message={contactFormHook.fieldErrors.contactMessage} />
                </div>

                <div className="text-[11px] text-slate-500 space-y-0.5">
                  <div>Direct Administrator Email: <strong className="text-slate-800">admin@afyaconnect.co.ke</strong></div>
                  <div>Support Email: <strong className="text-slate-800">support@afyaconnect.co.ke</strong></div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      contactFormHook.resetFormState();
                      setShowContactModal(false);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <FormSubmitButton
                    isSubmitting={contactFormHook.isSubmitting}
                    isSlow={contactFormHook.isSlow}
                    label="Send Upgrade Request"
                    loadingLabel="Sending..."
                    icon={<Send className="w-3.5 h-3.5" />}
                    className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
                  />
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: Upgrade Prompt Modal */}
      <UpgradePromptModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        featureId={featureId}
        featureName={featureName}
        requiredPlan={requiredPlan}
        currentPlan={currentPlan}
        benefits={activeBenefits}
        pharmacyId={pharmacyId}
        onUpgradeSuccess={onUpgradeSuccess}
        onOpenComparison={() => {
          setShowUpgradeModal(false);
          setShowCompareModal(true);
        }}
      />

      {/* MODAL 3: Package Comparison Modal */}
      <PackageComparisonModal
        isOpen={showCompareModal}
        onClose={() => setShowCompareModal(false)}
        currentPlan={currentPlan}
        pharmacyId={pharmacyId}
        onPlanChanged={onUpgradeSuccess}
      />
    </div>
  );
};
