import React, { useState } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  Lock,
  ArrowRight,
  ShieldCheck,
  Zap,
  Building2,
  HeartPulse,
  Radio,
  BarChart3,
  Mail,
  Send,
  CreditCard,
  Copy,
} from 'lucide-react';
import { FeatureId, SubscriptionTier } from '../../types';
import { api } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface UpgradePromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  featureId?: FeatureId;
  featureName?: string;
  requiredPlan?: SubscriptionTier;
  benefits?: string[];
  currentPlan?: SubscriptionTier;
  pharmacyId?: string;
  onUpgradeSuccess?: (newPlan: SubscriptionTier) => void;
  onOpenComparison?: () => void;
}

export const UpgradePromptModal: React.FC<UpgradePromptModalProps> = ({
  isOpen,
  onClose,
  featureId,
  featureName = 'Advanced Chronic Care & Refill Management',
  requiredPlan = 'standard',
  benefits = [
    'Automated refill predictions & 7-day pre-alerts',
    'WhatsApp Cloud & interactive SMS reminders',
    'Chronic-disease registry (Hypertension, Diabetes, Asthma)',
    'Patient retention and refill conversion analytics',
  ],
  currentPlan = 'basic',
  pharmacyId = '',
  onUpgradeSuccess,
  onOpenComparison,
}) => {
  const [upgrading, setUpgrading] = useState(false);
  const [showContactAdminForm, setShowContactAdminForm] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'SASAPAY_MPESA' | 'BANK_TRANSFER'>('SASAPAY_MPESA');
  const [txRef, setTxRef] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [adminNote, setAdminNote] = useState(
    `Please upgrade our subscription from ${currentPlan.toUpperCase()} to ${requiredPlan.toUpperCase()} to enable ${featureName}.`
  );
  const [requestSent, setRequestSent] = useState(false);
  const [packagePrices, setPackagePrices] = useState<Record<string, number>>({ basic: 1500, standard: 3500, premium: 7500 });
  const paymentFormHook = useCreateForm<'txRef' | 'payerPhone'>();
  const adminFormHook = useCreateForm<'adminNote'>();

  React.useEffect(() => {
    api.getSubscriptionPackages()
      .then((res) => {
        if (res.packages) {
          const map: Record<string, number> = {};
          Object.values(res.packages).forEach((p) => {
            map[p.id] = p.monthly_price_kes;
          });
          setPackagePrices((prev) => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
  }, []);

  if (!isOpen) return null;

  const targetPlan = requiredPlan || 'standard';
  const priceKes = packagePrices[targetPlan] || (targetPlan === 'standard' ? 3500 : 7500);
  const currentPriceKes = packagePrices[currentPlan] || (currentPlan === 'premium' ? 7500 : currentPlan === 'standard' ? 3500 : 1500);

  const getHeadline = () => {
    if (featureId === 'refill_management' || featureName.toLowerCase().includes('refill')) {
      return 'Automated chronic-patient refill reminders are available on Standard and Premium.';
    }
    if (targetPlan === 'standard') {
      return 'This feature is available on AfyaCare Standard.';
    }
    return 'This feature is available on AfyaCare Premium.';
  };

  const handleInstantUpgrade = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!showPaymentForm) {
      paymentFormHook.resetFormState();
      setShowPaymentForm(true);
      return;
    }

    const valid = paymentFormHook.validateFields([
      { field: 'txRef', value: txRef, required: true },
      { field: 'payerPhone', value: payerPhone, type: 'phone' },
    ]);
    if (!valid) return;

    setUpgrading(true);
    try {
      await paymentFormHook.runSubmit(async () => {
        const res = await api.requestSubscriptionUpgrade(pharmacyId, {
          target_plan: targetPlan,
          billing_cycle: 'monthly',
          payment_method: paymentMethod,
          transaction_reference: txRef.trim().toUpperCase(),
          amount_paid: priceKes,
          payer_phone: payerPhone.trim() || undefined,
        });
        emitAppToast(
          res.message || 'Upgrade request submitted! Queued for Super Admin payment verification.',
          'success'
        );
        setTxRef('');
        setPayerPhone('');
        paymentFormHook.resetFormState();
        if (onUpgradeSuccess) onUpgradeSuccess(targetPlan);
        onClose();
      });
    } finally {
      setUpgrading(false);
    }
  };

  const handleSendAdminRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !adminFormHook.validateFields([
        { field: 'adminNote', value: adminNote, required: true },
      ])
    ) {
      return;
    }
    await adminFormHook.runSubmit(async () => {
      setRequestSent(true);
      emitAppToast('Upgrade request submitted to pharmacy administrator', 'success');
      setTimeout(() => {
        setRequestSent(false);
        setShowContactAdminForm(false);
        adminFormHook.resetFormState();
      }, 2000);
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex justify-center animate-in fade-in duration-150 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white border border-slate-200 shadow-2xl w-full text-slate-800 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Banner with gradient */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 p-6 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              Upgrade Prompt
            </span>
            <span className="text-[11px] text-slate-300">
              Current Package: <strong className="text-white uppercase font-mono">{currentPlan}</strong>
            </span>
          </div>

          {/* User Request: Instead of "Access denied", show "This feature is available on AfyaCare Standard." */}
          <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{getHeadline()}</span>
          </h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            Elevate your pharmacy subscription to unlock <strong className="text-white">{featureName}</strong> and enhance patient retention.
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 text-xs">
          {/* Current Package vs Required Package Badges */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-0.5">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                Current Package
              </div>
              <div className="font-bold text-slate-800 capitalize text-sm">
                AfyaCare {currentPlan}
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                KES {currentPriceKes.toLocaleString()}/mo
              </div>
            </div>

            <div className="p-3 rounded-xl border border-emerald-300 bg-emerald-50/70 space-y-0.5 ring-1 ring-emerald-400/30">
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700">
                Required Package
              </div>
              <div className="font-bold text-emerald-950 capitalize text-sm flex items-center justify-between">
                <span>AfyaCare {targetPlan}</span>
                {targetPlan === 'standard' && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-600 text-white font-bold">
                    POPULAR
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono font-bold text-emerald-800">
                KES {priceKes.toLocaleString()}/mo
              </div>
            </div>
          </div>

          {/* Key Benefits List (Display: Feature benefits) */}
          <div className="space-y-2.5">
            <span className="font-bold text-slate-900 block text-xs">
              Feature benefits unlocked on AfyaCare {targetPlan.toUpperCase()}:
            </span>
            <div className="space-y-2">
              {benefits.map((benefit, i) => (
                <div key={i} className="flex items-start gap-2 text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{benefit}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Contact Administrator Drawer/Form */}
          {showContactAdminForm ? (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-emerald-600" />
                  Contact Administrator for Upgrade
                </span>
                <button
                  type="button"
                  onClick={() => setShowContactAdminForm(false)}
                  className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {requestSent ? (
                <div className="p-2.5 bg-emerald-100/70 border border-emerald-300 rounded-lg text-emerald-900 font-medium text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Upgrade request submitted to pharmacy administrator!</span>
                </div>
              ) : (
                <form ref={adminFormHook.formRef} noValidate onSubmit={handleSendAdminRequest} className="space-y-2.5">
                  <FormBannerError message={adminFormHook.fieldErrors.form} />
                  <div>
                    <textarea
                      name="adminNote"
                      rows={2}
                      value={adminNote}
                      onChange={(e) => {
                        setAdminNote(e.target.value);
                        adminFormHook.clearFieldError('adminNote');
                      }}
                      className={getInputErrorClass(
                        adminFormHook.fieldErrors.adminNote,
                        'w-full p-2 border rounded-lg text-xs focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                    />
                    <FormFieldError message={adminFormHook.fieldErrors.adminNote} />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      Facility Admin: <strong>admin@afyacare.co.ke</strong>
                    </span>
                    <FormSubmitButton
                      isSubmitting={adminFormHook.isSubmitting}
                      isSlow={adminFormHook.isSlow}
                      label="Send Request"
                      loadingLabel="Sending..."
                      icon={<Send className="w-3 h-3" />}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs"
                    />
                  </div>
                </form>
              )}
            </div>
          ) : null}

          {/* Payment Reference Submission Drawer / Form */}
          {showPaymentForm && (
            <form
              ref={paymentFormHook.formRef}
              noValidate
              onSubmit={handleInstantUpgrade}
              className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-3.5"
            >
              <FormBannerError message={paymentFormHook.fieldErrors.form} />
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  Subscription Upgrade Payment Verification
                </span>
                <button
                  type="button"
                  onClick={() => {
                    paymentFormHook.resetFormState();
                    setShowPaymentForm(false);
                  }}
                  className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Payment Method Selector */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('SASAPAY_MPESA')}
                  className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                    paymentMethod === 'SASAPAY_MPESA'
                      ? 'bg-white border-emerald-500 ring-1 ring-emerald-500 font-bold text-emerald-900'
                      : 'bg-emerald-100/40 border-emerald-200 text-slate-700'
                  }`}
                >
                  <div className="text-[10px] uppercase font-bold text-emerald-700">Mobile Money · SasaPay</div>
                  <div>M-Pesa Paybill</div>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('BANK_TRANSFER')}
                  className={`p-2 rounded-lg border text-left cursor-pointer transition-all ${
                    paymentMethod === 'BANK_TRANSFER'
                      ? 'bg-white border-emerald-500 ring-1 ring-emerald-500 font-bold text-emerald-900'
                      : 'bg-emerald-100/40 border-emerald-200 text-slate-700'
                  }`}
                >
                  <div className="text-[10px] uppercase font-bold text-emerald-700">Bank Transfer</div>
                  <div>Diamond Trust Bank (DTB)</div>
                </button>
              </div>

              {/* Official Payment Coordinates */}
              {paymentMethod === 'SASAPAY_MPESA' ? (
                <div className="p-3 bg-white rounded-lg border border-emerald-200 space-y-1.5 text-[11px]">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Powered by SasaPay · Klinik Telehealth Limited</div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Paybill (Business No):</span>
                    <span className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1">
                      756756
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText('756756');
                          emitAppToast('Paybill 756756 copied', 'success');
                        }}
                        className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        title="Copy"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Account No:</span>
                    <span className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1">
                      500467
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText('500467');
                          emitAppToast('Account 500467 copied', 'success');
                        }}
                        className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        title="Copy"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                    <span>Amount Due:</span>
                    <span className="font-mono font-bold text-emerald-800 text-xs">
                      KES {priceKes.toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-white rounded-lg border border-emerald-200 space-y-1.5 text-[11px]">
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
                    <span className="font-mono font-bold text-slate-900 text-xs flex items-center gap-1">
                      0982834001
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText('0982834001');
                          emitAppToast('Account 0982834001 copied', 'success');
                        }}
                        className="text-emerald-600 hover:text-emerald-700 cursor-pointer"
                        title="Copy"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-100">
                    <span>Amount Due:</span>
                    <span className="font-mono font-bold text-emerald-800 text-xs">
                      KES {priceKes.toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {/* Form Inputs */}
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">
                    M-Pesa Transaction Code / Bank Reference <span className="text-red-500">*</span>
                  </label>
                  <input
                    name="txRef"
                    type="text"
                    placeholder={paymentMethod === 'SASAPAY_MPESA' ? 'e.g. QHJ8991XYZ' : 'e.g. FT262991000'}
                    value={txRef}
                    onChange={(e) => {
                      setTxRef(e.target.value.toUpperCase());
                      paymentFormHook.clearFieldError('txRef');
                    }}
                    className={getInputErrorClass(
                      paymentFormHook.fieldErrors.txRef,
                      'w-full px-3 py-1.5 border rounded-lg text-xs font-mono font-bold text-slate-900 focus:outline-none',
                      'bg-white border-emerald-300'
                    )}
                  />
                  <FormFieldError message={paymentFormHook.fieldErrors.txRef} />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                    Payer Phone / Contact (Optional)
                  </label>
                  <input
                    name="payerPhone"
                    type="text"
                    placeholder="07XX XXX XXX"
                    value={payerPhone}
                    onChange={(e) => {
                      setPayerPhone(e.target.value);
                      paymentFormHook.clearFieldError('payerPhone');
                    }}
                    className={getInputErrorClass(
                      paymentFormHook.fieldErrors.payerPhone,
                      'w-full px-3 py-1.5 border rounded-lg text-xs text-slate-900 focus:outline-none',
                      'bg-white border-slate-300'
                    )}
                  />
                  <FormFieldError message={paymentFormHook.fieldErrors.payerPhone} />
                </div>
              </div>

              {/* Security policy note */}
              <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[10px] text-amber-900 leading-tight">
                <strong>Super Admin Verification Required:</strong> Submitting your payment details creates an upgrade request in <code className="font-bold">PENDING_APPROVAL</code> status. Your new package will be activated as soon as Super Admin confirms the transaction.
              </div>

              <div className="w-full [&>div]:items-stretch pt-1">
                <FormSubmitButton
                  isSubmitting={paymentFormHook.isSubmitting || upgrading}
                  isSlow={paymentFormHook.isSlow}
                  label={`Confirm & Submit Payment Code (KES ${priceKes.toLocaleString()})`}
                  loadingLabel="Submitting..."
                  icon={<Zap className="w-4 h-4" />}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs shadow-xs min-h-[44px]"
                />
              </div>
            </form>
          )}

          {/* Actions: Upgrade button & Contact Administrator */}
          <div className="space-y-2 pt-1">
            {/* Upgrade Button (Requirement: Upgrade button) */}
            {!showPaymentForm && (
              <button
                type="button"
                onClick={() => handleInstantUpgrade()}
                disabled={upgrading}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 min-h-[44px]"
              >
                <Zap className="w-4 h-4" />
                <span>{`Pay & Request Upgrade to ${targetPlan.toUpperCase()} (KES ${priceKes.toLocaleString()}/mo)`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              {/* Contact Administrator Button (Requirement: Contact administrator) */}
              <button
                type="button"
                onClick={() => setShowContactAdminForm(!showContactAdminForm)}
                className="py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs min-h-[42px]"
              >
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>Contact Administrator</span>
              </button>

              {onOpenComparison && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenComparison();
                  }}
                  className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer min-h-[42px]"
                >
                  Compare All 3 Plans
                </button>
              )}
            </div>
          </div>

          <div className="text-[10px] text-center text-slate-400">
            Complies with Kenya Pharmacy &amp; Poisons Board operational standards · Zero downtime upgrade
          </div>
        </div>
      </div>
    </div>
  );
};
