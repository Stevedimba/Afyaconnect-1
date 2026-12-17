import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  CreditCard,
  Smartphone,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  RefreshCw,
  Lock,
  Building2,
  Receipt,
  Check,
  AlertTriangle,
  ExternalLink,
  Sparkles,
  Phone,
} from 'lucide-react';
import { PharmacyInvoice, PaymentTransaction, SasaPayChannelCode } from '../../types';
import { api } from '../../services/api';

interface SasaPayCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: PharmacyInvoice | null;
  onPaymentSuccess?: (transaction: PaymentTransaction, updatedInvoice?: PharmacyInvoice) => void;
}

export const SasaPayCheckoutModal: React.FC<SasaPayCheckoutModalProps> = ({
  isOpen,
  onClose,
  invoice,
  onPaymentSuccess,
}) => {
  const [channel, setChannel] = useState<SasaPayChannelCode>('63902'); // 63902 = M-Pesa
  const [phoneNumber, setPhoneNumber] = useState('');
  const [amountToPay, setAmountToPay] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Flow states: 'idle' | 'prompt_sent' | 'polling' | 'succeeded' | 'failed'
  const [paymentState, setPaymentState] = useState<'idle' | 'prompt_sent' | 'polling' | 'succeeded' | 'failed'>('idle');
  const [activeTransaction, setActiveTransaction] = useState<PaymentTransaction | null>(null);
  const [countdown, setCountdown] = useState<number>(45);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen && invoice) {
      setAmountToPay(invoice.balance_due_kes > 0 ? invoice.balance_due_kes : invoice.total_kes);
      setPhoneNumber(invoice.customer_phone || '+254 7');
      setPaymentState('idle');
      setActiveTransaction(null);
      setErrorMessage(null);
      setCountdown(45);
    }
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [isOpen, invoice]);

  if (!isOpen || !invoice) return null;

  const handleInitiatePayment = async () => {
    setErrorMessage(null);
    if (!phoneNumber || phoneNumber.length < 10) {
      setErrorMessage('Please enter a valid mobile phone number (+254 7XX XXX XXX).');
      return;
    }
    if (amountToPay <= 0) {
      setErrorMessage('Payable amount must be greater than zero.');
      return;
    }
    if (amountToPay > invoice.balance_due_kes && invoice.balance_due_kes > 0) {
      setErrorMessage(`Amount exceeds outstanding balance (KES ${invoice.balance_due_kes.toLocaleString()}).`);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.initiateSasaPayPayment({
        invoice_id: invoice.id,
        phone_number: phoneNumber,
        channel,
        amount: amountToPay,
      });

      setActiveTransaction(res.transaction);
      setPaymentState('prompt_sent');
      setCountdown(45);

      // Start automatic polling every 3 seconds for 30 seconds
      let pollCount = 0;
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);

      pollIntervalRef.current = setInterval(async () => {
        pollCount++;
        setCountdown((c) => Math.max(0, c - 3));

        if (pollCount > 10) {
          if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
          return;
        }

        try {
          const statusRes = await api.checkSasaPayStatus({
            transaction_id: res.transaction.id,
          });

          if (statusRes.transaction.payment_status === 'SUCCEEDED') {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setActiveTransaction(statusRes.transaction);
            setPaymentState('succeeded');
            onPaymentSuccess?.(statusRes.transaction, statusRes.invoice);
          } else if (statusRes.transaction.payment_status === 'FAILED') {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            setActiveTransaction(statusRes.transaction);
            setPaymentState('failed');
            setErrorMessage('Customer cancelled or failed authorization on mobile handset.');
          }
        } catch (e) {
          // Keep polling
        }
      }, 3000);
    } catch (err: any) {
      console.error('[SasaPay Initiation Error]', err);
      setErrorMessage(err.message || 'Failed to dispatch payment prompt. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Manual Status Check Action
  const handleCheckStatus = async () => {
    if (!activeTransaction) return;
    setIsCheckingStatus(true);
    setErrorMessage(null);
    try {
      const statusRes = await api.checkSasaPayStatus({
        transaction_id: activeTransaction.id,
      });
      setActiveTransaction(statusRes.transaction);

      if (statusRes.transaction.payment_status === 'SUCCEEDED') {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        setPaymentState('succeeded');
        onPaymentSuccess?.(statusRes.transaction, statusRes.invoice);
      } else if (statusRes.transaction.payment_status === 'FAILED') {
        if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
        setPaymentState('failed');
        setErrorMessage('Transaction marked failed by provider.');
      } else {
        setErrorMessage('Transaction is still pending handset authorization. Please confirm PIN.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Status check failed.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  // Sandbox Simulated Callback (For Instant Sandbox Testing & Evaluation)
  const handleSimulateSandboxApproval = async () => {
    if (!activeTransaction) return;
    setIsCheckingStatus(true);
    setErrorMessage(null);
    try {
      await api.simulateSasaPayCallback({
        merchant_transaction_reference: activeTransaction.merchant_transaction_reference,
        checkout_request_id: activeTransaction.provider_checkout_request_id,
        amount: activeTransaction.amount,
        result_code: 0,
        result_desc: 'The service request is processed successfully.',
      });

      // Check status immediately after callback
      const statusRes = await api.checkSasaPayStatus({
        transaction_id: activeTransaction.id,
      });

      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      setActiveTransaction(statusRes.transaction);
      setPaymentState('succeeded');
      onPaymentSuccess?.(statusRes.transaction, statusRes.invoice);
    } catch (err: any) {
      setErrorMessage(err.message || 'Sandbox approval simulation failed.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex justify-center animate-in fade-in items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full border border-slate-700/40 flex flex-col rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 text-white p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white text-lg shadow-md">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">SasaPay Payment Checkout</h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase font-semibold">
                  Sandbox Active
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Invoice {invoice.invoice_number} · {invoice.pharmacy_name || 'AfyaConnect Pharmacy'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-xs text-slate-700">
          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-start gap-2 shadow-xs">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMessage}</div>
            </div>
          )}

          {/* Succeeded Screen */}
          {paymentState === 'succeeded' ? (
            <div className="py-6 text-center space-y-4 animate-in zoom-in-95">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center shadow-md ring-8 ring-emerald-50">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Payment Verified &amp; Confirmed
                </span>
                <h4 className="text-lg font-black text-slate-900 mt-2">
                  KES {activeTransaction?.amount.toLocaleString()} Received
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Authoritative SasaPay transaction confirmed. Invoice status updated.
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-left space-y-1.5 max-w-md mx-auto w-full">
                <div className="flex justify-between gap-2 w-full">
                  <span className="text-slate-500 min-w-0">Invoice:</span>
                  <strong className="font-mono break-all text-right">{invoice.invoice_number}</strong>
                </div>
                <div className="flex justify-between gap-2 w-full">
                  <span className="text-slate-500 min-w-0">SasaPay Trans Code:</span>
                  <strong className="font-mono text-emerald-800 break-all text-right">
                    {activeTransaction?.provider_transaction_code || 'SASA9482103'}
                  </strong>
                </div>
                <div className="flex justify-between gap-2 w-full">
                  <span className="text-slate-500 min-w-0">Merchant Reference:</span>
                  <span className="font-mono text-[11px] text-slate-700 break-all text-right">
                    {activeTransaction?.merchant_transaction_reference}
                  </span>
                </div>
                <div className="flex justify-between gap-2 w-full">
                  <span className="text-slate-500 min-w-0">Customer:</span>
                  <span className="break-words text-right">{invoice.customer_name} ({phoneNumber})</span>
                </div>
                <div className="flex justify-between gap-2 w-full border-t border-slate-200 pt-1">
                  <span className="text-slate-500 min-w-0">Updated Balance:</span>
                  <strong className="text-emerald-700 whitespace-nowrap shrink-0">
                    KES {Math.max(0, invoice.balance_due_kes - (activeTransaction?.amount || 0)).toLocaleString()}
                  </strong>
                </div>
              </div>

              <div className="pt-2 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-6 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition-colors cursor-pointer text-xs"
                >
                  Close &amp; View Updated Invoice
                </button>
              </div>
            </div>
          ) : paymentState === 'prompt_sent' ? (
            /* Prompt Sent / Awaiting Handset Authorization Screen */
            <div className="space-y-4 py-2">
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Smartphone className="w-5 h-5 text-amber-700 animate-pulse" />
                  <span>STK Push Dispatched to {phoneNumber}</span>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  A prompt for <strong>KES {amountToPay.toLocaleString()}</strong> has been dispatched to the customer's handset. Please enter your mobile money PIN to authorize payment.
                </p>
                <div className="text-[11px] text-amber-800 flex items-center justify-between pt-1 border-t border-amber-200">
                  <span>M-Pesa Paybill 756756 · Account 500467 · Powered by SasaPay</span>
                  <span className="font-mono font-bold">Auto-check: {countdown}s</span>
                </div>
              </div>

              {/* Progress Indicator */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="flex items-center gap-1.5 text-slate-700">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                    <span>Awaiting Authoritative SasaPay Confirmation...</span>
                  </span>
                  <span className="font-mono text-emerald-700">{countdown}s</span>
                </div>
                <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-600 h-full transition-all duration-1000"
                    style={{ width: `${Math.max(5, (countdown / 45) * 100)}%` }}
                  ></div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Transaction will be verified directly via SasaPay webhook signature and WAAS status check.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCheckStatus}
                  disabled={isCheckingStatus}
                  className="w-full sm:flex-1 py-2.5 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 text-xs shadow-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                  <span>{isCheckingStatus ? 'Checking Status...' : 'Check Status Now'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSimulateSandboxApproval}
                  disabled={isCheckingStatus}
                  className="w-full sm:flex-1 py-2.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 text-xs"
                  title="Simulate successful customer PIN authorization in sandbox mode"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Simulate Sandbox PIN Approval</span>
                </button>
              </div>
            </div>
          ) : (
            /* Initial Payment Input Screen */
            <div className="space-y-4">
              {/* Invoice Summary Box */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="font-semibold text-slate-600">Customer:</span>
                  <span className="font-bold text-slate-900">{invoice.customer_name}</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-slate-600">Invoice Total:</span>
                  <span>KES {invoice.total_kes.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Outstanding Balance:</span>
                  <span className="text-base font-black text-emerald-950">
                    KES {invoice.balance_due_kes.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Channel Selector */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1.5">
                  Select SasaPay Collection Channel
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setChannel('63902')}
                    className={`p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
                      channel === '63902'
                        ? 'border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 mx-auto text-emerald-600 mb-0.5" />
                    <div className="font-bold text-slate-900 text-xs">M-Pesa STK</div>
                    <div className="text-[10px] text-slate-500">Channel 63902</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChannel('63903')}
                    className={`p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
                      channel === '63903'
                        ? 'border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 mx-auto text-rose-600 mb-0.5" />
                    <div className="font-bold text-slate-900 text-xs">Airtel Money</div>
                    <div className="text-[10px] text-slate-500">Channel 63903</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChannel('0')}
                    className={`p-2.5 rounded-xl border-2 text-center transition-all cursor-pointer ${
                      channel === '0'
                        ? 'border-emerald-600 bg-emerald-50/50 shadow-xs ring-1 ring-emerald-500'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 mx-auto text-slate-700 mb-0.5" />
                    <div className="font-bold text-slate-900 text-xs">SasaPay Wallet</div>
                    <div className="text-[10px] text-slate-500">Channel 0</div>
                  </button>
                </div>
              </div>

              {/* Mobile Phone Input */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Customer Mobile Phone Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+254 7XX XXX XXX"
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    required
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Format: 2547XXXXXXXX or 07XXXXXXXX (Will receive SasaPay authorization prompt).
                </p>
              </div>

              {/* Amount to Pay (Allows partial payments) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-800">
                    Amount to Collect (KES) <span className="text-rose-500">*</span>
                  </label>
                  {amountToPay !== invoice.balance_due_kes && (
                    <button
                      type="button"
                      onClick={() => setAmountToPay(invoice.balance_due_kes)}
                      className="text-emerald-700 hover:underline text-[10px] cursor-pointer"
                    >
                      Set to Full Balance (KES {invoice.balance_due_kes.toLocaleString()})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  max={invoice.balance_due_kes}
                  value={amountToPay || ''}
                  onChange={(e) => setAmountToPay(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-900 font-bold focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  required
                />
              </div>

              {/* Compliance & Security Callout */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-950 text-[11px]">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>HMAC-SHA512 Verified Callbacks:</strong> Payments are processed through the SasaPay C2B gateway with constant-time signature verification. Invoices are updated atomically only upon verified success.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {paymentState !== 'succeeded' && (
          <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="py-2 px-4 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold transition-colors cursor-pointer text-xs"
            >
              Cancel
            </button>

            {paymentState === 'idle' && (
              <button
                type="button"
                onClick={handleInitiatePayment}
                disabled={isSubmitting || amountToPay <= 0}
                className="py-2 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer text-xs shadow-xs"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Dispatching Prompt...</span>
                  </>
                ) : (
                  <>
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Pay KES {amountToPay.toLocaleString()} via SasaPay</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
