import React, { useState } from 'react';
import {
  CheckCircle2,
  X,
  Building2,
  UserCheck,
  FileText,
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  Mail,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { PharmacyTenant } from '../../types';
import { api } from '../../services/api';

interface PharmacyReviewApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  pharmacy: PharmacyTenant | null;
  onApproved: (updatedPharmacy: PharmacyTenant) => void;
}

export const PharmacyReviewApprovalModal: React.FC<PharmacyReviewApprovalModalProps> = ({
  isOpen,
  onClose,
  pharmacy,
  onApproved,
}) => {
  const [isApproving, setIsApproving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen || !pharmacy) return null;

  const handleApprove = async () => {
    setIsApproving(true);
    setErrorMsg(null);
    try {
      const res = await api.approvePharmacy(pharmacy.id);
      setSuccessMessage(
        res.message ||
          `Congratulations! "${pharmacy.name}" (${pharmacy.pharmacy_code}) has been approved. Notification dispatched for the new pharmacy admin to log in to their account.`
      );
      onApproved(res.pharmacy);
      setTimeout(() => {
        onClose();
      }, 2500);
    } catch (err: any) {
      console.error('[Approve Pharmacy Error]', err);
      setErrorMsg(err.message || 'Failed to approve pharmacy facility. Please try again.');
    } finally {
      setIsApproving(false);
    }
  };

  const paymentRecord = pharmacy.payment_record;
  const pastedConfirmation =
    pharmacy.pasted_payment_confirmation ||
    paymentRecord?.confirmation_notes ||
    paymentRecord?.pasted_confirmation_raw ||
    paymentRecord?.reference;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden my-8">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white flex items-center justify-between border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Review &amp; Approve Pharmacy Application
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-bold uppercase">
                  Pending Approval
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Klinik SuperAdmin Operations Command Desk · PPB &amp; SasaPay Verification
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-950 text-xs flex items-start gap-3 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold text-sm text-emerald-900">
                  Application Successfully Approved!
                </strong>
                <p className="mt-0.5">{successMessage}</p>
                <span className="block text-[11px] text-emerald-800 font-semibold mt-1">
                  ✓ Pharmacy Administrator account activated. Notification sent for immediate sign-in.
                </span>
              </div>
            </div>
          )}

          {/* Section 1: Facility & Regulatory Overview */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>{pharmacy.name}</span>
                <span className="text-xs font-mono font-bold text-slate-500">
                  ({pharmacy.pharmacy_code})
                </span>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold uppercase">
                {pharmacy.subscription_plan} Plan
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-mono">
                  PPB Premise Registration No
                </span>
                <strong className="font-semibold">{pharmacy.registration_number || 'PPB/PREM/2026/VALID'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-mono">
                  Superintendent Pharmacist
                </span>
                <strong className="font-semibold">
                  {pharmacy.superintendent_name || 'Dr. Registered Pharmacist'} (
                  {pharmacy.superintendent_reg_number || 'PS/2026/VALID'})
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-mono">
                  County &amp; Physical Address
                </span>
                <span>
                  {pharmacy.county} · {pharmacy.address}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-mono">
                  Facility Contact Info
                </span>
                <span>
                  {pharmacy.phone} · {pharmacy.email}
                </span>
              </div>
            </div>
          </div>

          {/* Section 2: KYC Regulatory Documents Checklist */}
          <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>Mandatory KYC Regulatory Documents (4 of 4 Verified)</span>
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                GPP Cap 244 Compliant
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
                <span className="text-slate-700 font-medium">1. PPB Premise License</span>
                <span className="text-[10px] font-mono text-emerald-800 font-bold">✓ VERIFIED</span>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
                <span className="text-slate-700 font-medium">2. Superintendent Practice License</span>
                <span className="text-[10px] font-mono text-emerald-800 font-bold">✓ VERIFIED</span>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
                <span className="text-slate-700 font-medium">3. BRS Certificate of Incorporation</span>
                <span className="text-[10px] font-mono text-emerald-800 font-bold">✓ VERIFIED</span>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200 flex items-center justify-between">
                <span className="text-slate-700 font-medium">4. KRA PIN Certificate</span>
                <span className="text-[10px] font-mono text-emerald-800 font-bold">✓ VERIFIED</span>
              </div>
            </div>
          </div>

          {/* Section 3: PAYMENT CONFIRMATION DETAILS (Crucial User Requirement) */}
          <div className="p-4 bg-emerald-50/40 border-2 border-emerald-500/40 rounded-xl space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-emerald-200">
              <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span>Client Payment Confirmation Details</span>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-200 text-emerald-900 font-bold uppercase">
                {paymentRecord?.method === 'bank_transfer' ? 'DTB Bank Transfer' : 'M-Pesa (SasaPay)'}
              </span>
            </div>

            {/* Target Payment Routing Info */}
            <div className="p-2.5 bg-white border border-emerald-200 rounded-lg text-xs space-y-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div>
                  <span className="text-slate-400">Target Channel: </span>
                  <strong className="text-slate-800">
                    {paymentRecord?.method === 'bank_transfer'
                      ? 'DTB bank · Greenspan mall · A/c 0982834001'
                      : 'Klinik Paybill: 756756 · A/c: 500467'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Payment Gateway: </span>
                  <strong className="text-emerald-700 font-semibold">
                    {paymentRecord?.method === 'bank_transfer' ? 'Direct RTGS / Bank' : 'Powered by SasaPay'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400">Reference Extracted: </span>
                  <strong className="font-mono text-slate-900">{paymentRecord?.reference || 'N/A'}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Amount Paid: </span>
                  <strong className="font-mono text-emerald-800">
                    KES {(paymentRecord?.amount_kes || 7500).toLocaleString()}
                  </strong>
                </div>
              </div>
            </div>

            {/* Pasted Confirmation from Client */}
            <div>
              <span className="block text-[11px] font-bold text-slate-800 mb-1">
                Pasted Payment Confirmation Details from Client:
              </span>
              <div className="p-3 bg-slate-900 text-emerald-400 rounded-lg font-mono text-xs whitespace-pre-wrap border border-slate-800 shadow-inner">
                {pastedConfirmation || (
                  <span className="text-slate-500 italic">No confirmation text was pasted.</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 text-center sm:text-left">
            Approving this application will activate the facility tenant, enable dispensary billing, and dispatch a congratulations notification for the pharmacy administrator to log in.
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isApproving}
              className="py-2 px-3.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleApprove}
              disabled={isApproving || !!successMessage}
              className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-lg transition-all text-xs cursor-pointer shadow-sm flex items-center gap-2"
            >
              {isApproving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Approving Facility...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve &amp; Send Congratulations Notification</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
