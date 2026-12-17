import React, { useState } from 'react';
import {
  CreditCard,
  Building2,
  Copy,
  Check,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Info,
  Send,
  FileText,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { LegalDocumentSlug, LegalDocumentVersion } from '../../types';
import { getDefaultPolicyBySlug } from '../../data/defaultLegalPolicies';
import { validateAndNormalizePhoneNumber } from '../../utils/phoneValidation';

export interface KlinikPaymentDetailsCardProps {
  amount: number;
  referenceId?: string;
  isPaid?: boolean;
  mpesaReceipt?: string;
  defaultPhone?: string;
  onSimulateMpesaStk?: (phone: string) => Promise<void> | void;
  onConfirmBankReference?: (referenceCode: string) => Promise<void> | void;
  onSubmitManualMpesaCode?: (code: string, phone: string) => Promise<void> | void;
  isLoading?: boolean;
  isVerifyingManualCode?: boolean;
  manualCodeError?: string | null;
  stkSucceeded?: boolean;
  requireConsent?: boolean;
  compact?: boolean;
  title?: string;
  subtitle?: string;
  className?: string;
}

export const KLINIK_PAYMENT_DETAILS = {
  mpesa: {
    businessName: 'Klinik Telehealth Limited',
    paybillNumber: '756756',
    defaultAccount: '500467',
    provider: 'Powered by SasaPay',
  },
  bank: {
    bankName: 'Diamond Trust Bank (DTB)',
    accountName: 'Klinik Telehealth Limited',
    accountNumber: '0982834001',
    branchName: 'Greenspan Mall',
    branchCode: '098',
    swiftCode: 'DTBKENA',
    channel: 'Direct RTGS / EFT / Pesalink / Cash Deposit',
  },
};

export const KlinikPaymentDetailsCard: React.FC<KlinikPaymentDetailsCardProps> = ({
  amount,
  referenceId,
  isPaid = false,
  mpesaReceipt,
  defaultPhone = '',
  onSimulateMpesaStk,
  onConfirmBankReference,
  onSubmitManualMpesaCode,
  isLoading = false,
  isVerifyingManualCode = false,
  manualCodeError = null,
  stkSucceeded = false,
  requireConsent = true,
  compact = false,
  title,
  subtitle,
  className = '',
}) => {
  const [activeTab, setActiveTab] = useState<'mpesa' | 'bank'>('mpesa');
  const [phoneInput, setPhoneInput] = useState(defaultPhone);
  const [bankRefInput, setBankRefInput] = useState('');
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [manualPhoneInput, setManualPhoneInput] = useState(defaultPhone);
  const [manualCodeTouched, setManualCodeTouched] = useState(false);
  const [manualPhoneTouched, setManualPhoneTouched] = useState(false);
  const [localManualError, setLocalManualError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [checkoutConsentAccepted, setCheckoutConsentAccepted] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<LegalDocumentVersion | null>(null);

  React.useEffect(() => {
    if (defaultPhone) {
      setPhoneInput((prev) => prev || defaultPhone);
      setManualPhoneInput((prev) => prev || defaultPhone);
    }
  }, [defaultPhone]);

  const normalizedManualCode = manualCodeInput.replace(/\s+/g, '').trim().toUpperCase();
  const isManualCodeValid = /^[A-Z0-9]{10}$/.test(normalizedManualCode);
  const manualPhoneCheck = validateAndNormalizePhoneNumber(manualPhoneInput);
  const needsConsent = requireConsent && Boolean(onSimulateMpesaStk || onConfirmBankReference || onSubmitManualMpesaCode);
  const consentSatisfied = !needsConsent || checkoutConsentAccepted;

  const openPolicyPreview = async (slug: LegalDocumentSlug) => {
    const fb = getDefaultPolicyBySlug(slug).version;
    setPreviewDoc(fb);
    try {
      const res = await api.getPublicLegalDocument(slug);
      if (res?.document) setPreviewDoc(res.document);
    } catch {
      // keep baseline
    }
  };

  const recordCheckoutConsent = async () => {
    try {
      await api.recordConsents({
        source: 'checkout',
        order_or_ticket_id: referenceId || undefined,
        consents: [
          { policy_type: 'terms_of_service', consent_purpose: 'Checkout order acceptance' },
          { policy_type: 'privacy_policy', consent_purpose: 'Checkout health & delivery data notice' },
          { policy_type: 'return_refund_policy', consent_purpose: 'Checkout return & refund terms acceptance' },
        ],
      });
    } catch {
      // non-blocking if session absent during preview
    }
  };

  const accountRef = KLINIK_PAYMENT_DETAILS.mpesa.defaultAccount;

  const handleCopy = (text: string, fieldName: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (e) {
      console.warn('Copy fallback:', e);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
    }
  };

  return (
    <div
      className={`rounded-2xl border transition-all ${
        isPaid
          ? 'bg-gradient-to-br from-emerald-950/90 via-slate-900 to-teal-950 text-white border-emerald-500/40 shadow-sm'
          : 'bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white border-indigo-800/60 shadow-md'
      } ${compact ? 'p-4' : 'p-5'} ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-white/10">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded ${
                isPaid
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
              }`}
            >
              {isPaid ? 'Payment Confirmed & Verified' : 'Official Settlement Details'}
            </span>
            <span className="text-[10px] text-slate-300 font-medium">Klinik Telehealth Ltd</span>
          </div>
          <h4 className="text-sm font-bold text-white mt-1">
            {title || (isPaid ? 'Klinik Payment Receipt & Verified Channels' : 'Klinik Payment Details (M-Pesa & Bank)')}
          </h4>
          {subtitle && <p className="text-[11px] text-slate-300 mt-0.5">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2">
          <div className="text-right">
            <span className="text-[10px] text-slate-400 block">Total Payable:</span>
            <span className="text-sm sm:text-base font-extrabold text-emerald-400 font-mono">
              KES {amount.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* If Paid: Show Verified Settlement Details with Receipt */}
      {isPaid ? (
        <div className="pt-3.5 space-y-3.5 text-xs">
          <div className="p-3 bg-emerald-500/10 border border-emerald-400/30 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center shrink-0 text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-white text-xs">
                  Settled to Klinik Telehealth Limited
                </div>
                <div className="text-[11px] text-emerald-200">
                  {mpesaReceipt
                    ? `Receipt / Ref: ${mpesaReceipt}`
                    : `Verified via M-Pesa Paybill 756756 · Acc ${accountRef} · Powered by SasaPay`}
                </div>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] bg-emerald-500 text-slate-950 font-extrabold px-2 py-0.5 rounded">
                PAID &amp; CLEARED
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* M-Pesa Record */}
            <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-slate-300">
                <span className="font-bold flex items-center gap-1 text-emerald-400">
                  <CreditCard className="w-3.5 h-3.5" /> M-Pesa Paybill · Powered by SasaPay
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(KLINIK_PAYMENT_DETAILS.mpesa.paybillNumber, 'paid-paybill')}
                  className="text-[10px] text-slate-300 hover:text-white flex items-center gap-0.5 cursor-pointer"
                >
                  {copiedField === 'paid-paybill' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedField === 'paid-paybill' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-white text-xs">
                Business No: <strong>{KLINIK_PAYMENT_DETAILS.mpesa.paybillNumber}</strong>
              </div>
              <div className="text-slate-300 text-[10px]">
                Account No: <strong className="text-white">{accountRef}</strong>
                {referenceId ? ` · Order/Booking Ref: ${referenceId}` : ''}
              </div>
            </div>

            {/* Bank Record */}
            <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-slate-300">
                <span className="font-bold flex items-center gap-1 text-cyan-400">
                  <Building2 className="w-3.5 h-3.5" /> DTB Bank Account
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(KLINIK_PAYMENT_DETAILS.bank.accountNumber, 'paid-bank')}
                  className="text-[10px] text-slate-300 hover:text-white flex items-center gap-0.5 cursor-pointer"
                >
                  {copiedField === 'paid-bank' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedField === 'paid-bank' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="text-white text-xs">
                A/c: <strong>{KLINIK_PAYMENT_DETAILS.bank.accountNumber}</strong>
              </div>
              <div className="text-slate-300 text-[10px] truncate">
                {KLINIK_PAYMENT_DETAILS.bank.accountName} • Greenspan
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* If Pending/Checkout: Active Payment Selector & Details */
        <div className="pt-3.5 space-y-4 text-xs">
          {/* Method Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 rounded-xl border border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('mpesa')}
              className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'mpesa'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Safaricom M-Pesa</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bank')}
              className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'bank'
                  ? 'bg-cyan-700 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>DTB Bank Account</span>
            </button>
          </div>

          {/* TAB 1: M-PESA DETAILS & STK PUSH */}
          {activeTab === 'mpesa' && (
            <div className="space-y-3 animate-in fade-in duration-150">
              <div className="p-3.5 bg-slate-950/80 rounded-xl border border-emerald-500/30 space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="font-bold text-emerald-400 text-xs flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4" />
                    M-Pesa Paybill · Powered by SasaPay
                  </span>
                  <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800">
                    Paybill 756756 · Acc 500467
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono text-[11px]">
                  {/* Paybill Number Box */}
                  <div className="p-2.5 bg-white/5 rounded-lg border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Business / Paybill No:</span>
                      <strong className="text-white text-sm font-bold tracking-wider">
                        {KLINIK_PAYMENT_DETAILS.mpesa.paybillNumber}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(KLINIK_PAYMENT_DETAILS.mpesa.paybillNumber, 'paybill')}
                      className="px-2 py-1 bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 rounded border border-emerald-700 text-[10px] font-sans flex items-center gap-1 cursor-pointer transition-all"
                    >
                      {copiedField === 'paybill' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'paybill' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  {/* Account Number Box */}
                  <div className="p-2.5 bg-white/5 rounded-lg border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Account Number:</span>
                      <strong className="text-white text-sm font-bold tracking-wider">
                        {accountRef}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(accountRef, 'account')}
                      className="px-2 py-1 bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 rounded border border-emerald-700 text-[10px] font-sans flex items-center gap-1 cursor-pointer transition-all"
                    >
                      {copiedField === 'account' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'account' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-300 space-y-1">
                  <div>
                    Account Name: <strong className="text-white">{KLINIK_PAYMENT_DETAILS.mpesa.businessName}</strong>
                    {referenceId ? (
                      <span className="ml-2 text-slate-400">
                        · Ref: <span className="font-mono text-slate-200">{referenceId}</span>
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Instructions (Powered by SasaPay): Go to M-Pesa ➔ Lipa na M-Pesa ➔ Paybill ➔ Enter <strong>756756</strong> ➔ Account <strong>500467</strong> ➔ Enter Amount KES {amount.toLocaleString()} ➔ Enter PIN.
                  </div>
                </div>
              </div>

              {/* Instant STK Push Box */}
              {onSimulateMpesaStk && (
                <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-2.5">
                  <label className="block text-[11px] font-semibold text-slate-300">
                    Fast Checkout: Send STK Push to Phone
                  </label>
                  <div className="flex flex-col sm:flex-row items-center gap-2">
                    <input
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="+254 712 345 678"
                      className="w-full sm:flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white font-mono focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isLoading || !phoneInput.trim() || !checkoutConsentAccepted}
                      onClick={async () => {
                        await recordCheckoutConsent();
                        await onSimulateMpesaStk(phoneInput);
                      }}
                      className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all whitespace-nowrap"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>{isLoading ? 'Sending STK Prompt...' : `Pay KES ${amount.toLocaleString()}`}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BANK TRANSFER DETAILS (DTB) */}
          {activeTab === 'bank' && (
            <div className="space-y-3 animate-in fade-in duration-150">
              <div className="p-3.5 bg-slate-950/80 rounded-xl border border-cyan-500/30 space-y-2.5">
                <div className="flex items-center justify-between pb-2 border-b border-white/10">
                  <span className="font-bold text-cyan-300 text-xs flex items-center gap-1.5">
                    <Building2 className="w-4 h-4" />
                    Diamond Trust Bank (DTB) Settlement Details
                  </span>
                  <span className="text-[10px] bg-cyan-950 text-cyan-300 px-2 py-0.5 rounded border border-cyan-800">
                    EFT / RTGS / Pesalink
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono text-[11px]">
                  {/* Bank Account Number Box */}
                  <div className="p-2.5 bg-white/5 rounded-lg border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Account Number:</span>
                      <strong className="text-white text-sm font-bold tracking-wider">
                        {KLINIK_PAYMENT_DETAILS.bank.accountNumber}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(KLINIK_PAYMENT_DETAILS.bank.accountNumber, 'bank-account')}
                      className="px-2 py-1 bg-cyan-950 hover:bg-cyan-900 text-cyan-200 rounded border border-cyan-700 text-[10px] font-sans flex items-center gap-1 cursor-pointer transition-all"
                    >
                      {copiedField === 'bank-account' ? <Check className="w-3 h-3 text-cyan-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'bank-account' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  {/* Account Name Box */}
                  <div className="p-2.5 bg-white/5 rounded-lg border border-white/10 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">Account Name:</span>
                      <strong className="text-white text-xs font-bold truncate block max-w-[150px]">
                        {KLINIK_PAYMENT_DETAILS.bank.accountName}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(KLINIK_PAYMENT_DETAILS.bank.accountName, 'bank-name')}
                      className="px-2 py-1 bg-cyan-950 hover:bg-cyan-900 text-cyan-200 rounded border border-cyan-700 text-[10px] font-sans flex items-center gap-1 cursor-pointer transition-all"
                    >
                      {copiedField === 'bank-name' ? <Check className="w-3 h-3 text-cyan-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedField === 'bank-name' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 font-mono pt-1">
                  <div>
                    Bank: <strong className="text-white">{KLINIK_PAYMENT_DETAILS.bank.bankName}</strong>
                  </div>
                  <div>
                    Branch: <strong className="text-white">{KLINIK_PAYMENT_DETAILS.bank.branchName}</strong>
                  </div>
                  <div>
                    Branch Code: <strong className="text-white">{KLINIK_PAYMENT_DETAILS.bank.branchCode}</strong>
                  </div>
                  <div>
                    Swift Code: <strong className="text-white">{KLINIK_PAYMENT_DETAILS.bank.swiftCode}</strong>
                  </div>
                </div>

                <div className="text-[10px] text-slate-400 pt-1 border-t border-white/5">
                  Reference Instructions: Please enter <strong>{accountRef}</strong> as your payment reference so our treasury team automatically credits your medicine order.
                </div>
              </div>

              {/* Enter Bank Confirmation Slip Code */}
              {onConfirmBankReference && (
                <div className="p-3 bg-white/5 rounded-xl border border-white/10 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-300">
                    Paid via Bank Transfer? Enter Reference Code / Deposit Slip No:
                  </label>
                  <div className="flex flex-col sm:flex-row items-center gap-2">
                    <input
                      type="text"
                      value={bankRefInput}
                      onChange={(e) => setBankRefInput(e.target.value)}
                      placeholder="e.g. DTB-RTGS-982847 or Deposit Slip Ref"
                      className="w-full sm:flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white font-mono focus:border-cyan-500 focus:outline-none uppercase"
                    />
                    <button
                      type="button"
                      disabled={isLoading || !bankRefInput.trim() || !checkoutConsentAccepted}
                      onClick={async () => {
                        await recordCheckoutConsent();
                        await onConfirmBankReference(bankRefInput);
                      }}
                      className="w-full sm:w-auto px-4 py-2 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isLoading ? 'Verifying...' : 'Submit Bank Reference'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Already Paid? Manual M-Pesa Code Confirmation (Shown below Paybill/Bank instructions for BOTH options; hidden when STK / order is paid) */}
          {onSubmitManualMpesaCode && !isPaid && !stkSucceeded && (
            <div className="p-3.5 bg-white/5 rounded-xl border border-amber-400/30 space-y-3">
              <div className="space-y-0.5">
                <h5 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Already paid? Confirm your payment</span>
                </h5>
                <p className="text-[10px] text-slate-300">
                  Paid manually via Lipa na M-Pesa Paybill 756756 (Account 500467)? Submit your SMS code below for verification.
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-200 mb-1">
                    M-Pesa Transaction Code
                  </label>
                  <input
                    type="text"
                    value={manualCodeInput}
                    maxLength={10}
                    autoCapitalize="characters"
                    autoComplete="off"
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/\s+/g, '').toUpperCase().slice(0, 10);
                      setManualCodeInput(cleaned);
                      if (localManualError) setLocalManualError(null);
                    }}
                    onBlur={() => setManualCodeTouched(true)}
                    placeholder="e.g. QK7X9AB123"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white font-mono tracking-wider uppercase focus:border-amber-400 focus:outline-none"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Find it in your M-Pesa SMS — e.g. QK7X... Confirmed.
                  </p>
                  {((manualCodeTouched && !isManualCodeValid) ||
                    (manualCodeInput.length > 0 && !isManualCodeValid && manualCodeInput.length < 10)) && (
                    <p className="text-[11px] text-rose-300 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Enter the 10-character code from your M-Pesa SMS.</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-200 mb-1">
                    Phone number used to pay
                  </label>
                  <input
                    type="tel"
                    value={manualPhoneInput}
                    onChange={(e) => {
                      setManualPhoneInput(e.target.value);
                      if (localManualError) setLocalManualError(null);
                    }}
                    onBlur={() => setManualPhoneTouched(true)}
                    placeholder="0712 345 678 or +254712345678"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white font-mono focus:border-amber-400 focus:outline-none"
                  />
                  {manualPhoneTouched && !manualPhoneCheck.valid && (
                    <p className="text-[11px] text-rose-300 mt-1">
                      {manualPhoneCheck.error || 'Enter a valid M-Pesa mobile number.'}
                    </p>
                  )}
                </div>

                {(localManualError || manualCodeError) && (
                  <div className="p-2 bg-rose-950/70 border border-rose-500/40 rounded-lg text-[11px] text-rose-200 flex items-start gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                    <span>{localManualError || manualCodeError}</span>
                  </div>
                )}

                {needsConsent && !checkoutConsentAccepted && isManualCodeValid && manualPhoneCheck.valid && (
                  <p className="text-[10px] text-amber-300">
                    Please accept the checkout terms below to verify your payment.
                  </p>
                )}

                <button
                  type="button"
                  disabled={
                    isVerifyingManualCode ||
                    isLoading ||
                    !isManualCodeValid ||
                    !manualPhoneCheck.valid ||
                    !consentSatisfied
                  }
                  onClick={async () => {
                    if (isVerifyingManualCode || isLoading) return;
                    setManualCodeTouched(true);
                    setManualPhoneTouched(true);
                    if (!isManualCodeValid) {
                      setLocalManualError('Enter the 10-character code from your M-Pesa SMS.');
                      return;
                    }
                    if (!manualPhoneCheck.valid) {
                      setLocalManualError(manualPhoneCheck.error || 'Enter a valid M-Pesa phone number.');
                      return;
                    }
                    setLocalManualError(null);
                    if (needsConsent) {
                      await recordCheckoutConsent();
                    }
                    await onSubmitManualMpesaCode(normalizedManualCode, manualPhoneCheck.normalized);
                  }}
                  className="w-full py-2 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
                >
                  {isVerifyingManualCode ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verify Payment</span>
                    </>
                  )}
                </button>

                <p className="text-[10px] text-slate-400 text-center">
                  Paid via STK? No need to enter a code — we&apos;ll confirm automatically.
                </p>
              </div>
            </div>
          )}

          {/* Mandatory Checkout Policy Consent */}
          {needsConsent && (
            <label className="flex items-start gap-2.5 p-3 bg-white/5 border border-white/15 rounded-xl cursor-pointer text-[11px] text-slate-200 leading-relaxed">
              <input
                type="checkbox"
                checked={checkoutConsentAccepted}
                onChange={(e) => setCheckoutConsentAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-emerald-500 shrink-0 cursor-pointer"
                required
              />
              <span>
                I have reviewed the order summary and agree to the AfyaConnect{' '}
                <button
                  type="button"
                  onClick={() => openPolicyPreview('terms-of-service')}
                  className="text-cyan-300 underline font-semibold cursor-pointer"
                >
                  Terms of Service
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={() => openPolicyPreview('privacy-policy')}
                  className="text-cyan-300 underline font-semibold cursor-pointer"
                >
                  Privacy Policy
                </button>
                , and{' '}
                <button
                  type="button"
                  onClick={() => openPolicyPreview('return-refund-policy')}
                  className="text-cyan-300 underline font-semibold cursor-pointer"
                >
                  Return, Cancellation and Refund Policy
                </button>
                .
              </span>
            </label>
          )}
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex justify-center text-slate-900 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 w-full flex flex-col shadow-2xl rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold">
                <FileText className="w-4 h-4 text-[#00A3FF]" />
                <span>{previewDoc.document_title} (v{previewDoc.version})</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="text-[11px] text-slate-500 font-mono">
                Effective: {previewDoc.effective_date} · Last Updated: {previewDoc.last_updated_date}
              </div>
              {previewDoc.sections.map((s) => (
                <div key={s.id} className="space-y-1.5">
                  <h4 className="font-bold text-slate-900">{s.number}. {s.title}</h4>
                  {s.content && <p className="text-slate-700 leading-relaxed">{s.content}</p>}
                  {s.bullets && s.bullets.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      {s.bullets.map((b, i) => <li key={i}>{b}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <div className="sticky bottom-0 z-10 px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Close Policy Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KlinikPaymentDetailsCard;
