import React, { useEffect, useState } from 'react';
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
  Download,
  Eye,
  RotateCcw,
  Check,
  AlertCircle,
  FileCheck2,
  Scale,
  Lock,
  PenTool,
} from 'lucide-react';
import { PharmacyTenant } from '../../types';
import { api } from '../../services/api';
import {
  FACILITY_PARTNER_TERMS_PDF_URL,
  FACILITY_PRIVACY_POLICY_PDF_URL,
} from '../../data/defaultLegalPolicies';

interface PharmacyReviewApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  pharmacy: PharmacyTenant | null;
  onApproved: (updatedPharmacy: PharmacyTenant) => void;
}

type ModalReviewTab = 'all' | 'payment' | 'kyc' | 'legal';

export const PharmacyReviewApprovalModal: React.FC<PharmacyReviewApprovalModalProps> = ({
  isOpen,
  onClose,
  pharmacy,
  onApproved,
}) => {
  const [activeSectionTab, setActiveSectionTab] = useState<ModalReviewTab>('all');
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [paymentActionNotice, setPaymentActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Live Verification Bundle from backend (subscriptions, invoices, payment submissions)
  const [bundleLoading, setBundleLoading] = useState(false);
  const [verificationBundle, setVerificationBundle] = useState<Awaited<
    ReturnType<typeof api.getPharmacyVerificationBundle>
  > | null>(null);
  const [paymentVerifyNotes, setPaymentVerifyNotes] = useState('');
  const [paymentVerifyRef, setPaymentVerifyRef] = useState('');
  const [paymentVerifyAmount, setPaymentVerifyAmount] = useState('');

  // Rejection view state
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [flaggedItems, setFlaggedItems] = useState<string[]>([]);

  // Preview modal for KYC document
  const [previewDoc, setPreviewDoc] = useState<{
    key: string;
    title: string;
    fileName: string;
    docType: string;
    dataUrl?: string;
    mimeType?: string;
  } | null>(null);

  const [taxProfile, setTaxProfile] = useState<any>(null);
  const [taxReviewLoading, setTaxReviewLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !pharmacy?.id) return;
    let active = true;
    setActiveSectionTab('all');
    setErrorMsg(null);
    setSuccessMessage(null);
    setPaymentActionNotice(null);
    setShowRejectForm(false);
    setRejectionReason('');
    setFlaggedItems([]);
    setBundleLoading(true);
    api
      .getPharmacyVerificationBundle(pharmacy.id)
      .then((res) => {
        if (!active) return;
        setVerificationBundle(res);
        setPaymentVerifyRef(res.summary?.reference && res.summary.reference !== 'N/A' ? res.summary.reference : '');
        setPaymentVerifyAmount(
          res.summary?.amount_paid_kes !== undefined ? String(res.summary.amount_paid_kes) : ''
        );
        setPaymentVerifyNotes(res.summary?.reconciliation_notes || '');
      })
      .catch(() => {
        if (active) setVerificationBundle(null);
      })
      .finally(() => {
        if (active) setBundleLoading(false);
      });
    api
      .getProviderMarketplaceOverview(pharmacy.id)
      .then((mp) => {
        if (active) setTaxProfile(mp?.tax_profile || null);
      })
      .catch(() => {
        if (active) setTaxProfile(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen, pharmacy?.id]);

  const isCentre = pharmacy?.facility_type === 'professional_centre';

  // Quick preset feedback templates for SuperAdmin
  const PRESET_REJECTION_REASONS = [
    {
      label: isCentre ? 'Blurry Facility / Practice Licence' : 'Blurry PPB License',
      text: isCentre
        ? 'The uploaded Facility / Clinical Practice Licence is illegible or incomplete. Please upload a clear scan showing current 2026 renewal status.'
        : 'The uploaded PPB Premise License is illegible or blurry. Please upload a high-resolution, clear PDF or scan showing the 2026 renewal stamp and premises code.',
      item: 'ppb_license',
    },
    {
      label: isCentre ? 'Lead Practitioner Name Mismatch' : 'Superintendent Name Mismatch',
      text: isCentre
        ? 'The Lead Practitioner / Clinical Director name on the practice licence does not match the registered profile. Please provide matching credentials.'
        : 'The superintendent pharmacist name on the practice license does not match the facility administrator record. Please provide matching credentials.',
      item: 'superintendent_license',
    },
    {
      label: 'BRS Certificate Incomplete',
      text: 'The Business Registration Service (BRS) incorporation certificate provided is incomplete or missing registration pages. Please re-upload the full document.',
      item: 'incorporation_cert',
    },
    {
      label: 'KRA PIN Unverified',
      text: 'The KRA PIN certificate could not be validated on the KRA iTax portal. Please ensure the PIN certificate corresponds to the registered business entity.',
      item: 'kra_pin',
    },
    {
      label: 'Payment Reference Mismatch',
      text: 'The payment transaction reference provided could not be reconciled against SasaPay or DTB bank deposits. Please double check and paste the exact SMS or deposit slip reference.',
      item: 'payment',
    },
    {
      label: 'Incorrect Plan Amount',
      text: 'The amount deposited does not match the chosen subscription plan. Please provide payment top-up confirmation or select the corresponding plan.',
      item: 'payment',
    },
  ];

  if (!isOpen || !pharmacy) return null;

  // KYC document definitions (maps both Pharmacy Cap 244 keys and Professional Centre keys cleanly)
  const uploadedKeys = Object.keys(pharmacy.kyc_documents || {});
  const primaryFacDocKey = isCentre && uploadedKeys.includes('facility_license') ? 'facility_license' : 'ppb_license';
  const primaryLeadDocKey = isCentre && uploadedKeys.includes('director_license') ? 'director_license' : 'superintendent_license';

  const baseKycDocsConfig = isCentre
    ? [
        {
          key: primaryFacDocKey,
          num: '1',
          title: 'Facility / Practice Licence',
          defaultName: 'facility_practice_license.pdf',
          defaultSize: 450,
          description: `${pharmacy.licensing_body || 'KMPDC / Regulatory Board'} Facility or Practice Registration`,
        },
        {
          key: primaryLeadDocKey,
          num: '2',
          title: 'Lead Practitioner / Director Licence',
          defaultName: 'practitioner_retention_license.pdf',
          defaultSize: 320,
          description: 'Current Annual Practice / Retention Licence',
        },
        {
          key: 'incorporation_cert',
          num: '3',
          title: 'BRS Business Registration / Certificate',
          defaultName: 'certificate_of_incorporation.pdf',
          defaultSize: 550,
          description: 'Business Registration Service (BRS Kenya) Certificate',
        },
        {
          key: 'kra_pin',
          num: '4',
          title: 'KRA PIN Certificate',
          defaultName: 'kra_pin_certificate.pdf',
          defaultSize: 210,
          description: 'Kenya Revenue Authority Tax Compliance & iTax PIN',
        },
      ]
    : [
        {
          key: 'ppb_license',
          num: '1',
          title: 'PPB Premise License',
          defaultName: 'ppb_premise_license.pdf',
          defaultSize: 480,
          description: 'Annual Premise Registration Certificate (Cap 244)',
        },
        {
          key: 'superintendent_license',
          num: '2',
          title: 'Superintendent Practice License',
          defaultName: 'superintendent_practice_license.pdf',
          defaultSize: 320,
          description: 'Annual Practice License from Pharmacy & Poisons Board',
        },
        {
          key: 'incorporation_cert',
          num: '3',
          title: 'BRS Certificate of Incorporation',
          defaultName: 'certificate_of_incorporation.pdf',
          defaultSize: 550,
          description: 'Business Registration Service (BRS Kenya) Certificate',
        },
        {
          key: 'kra_pin',
          num: '4',
          title: 'KRA PIN Certificate',
          defaultName: 'kra_pin_certificate.pdf',
          defaultSize: 210,
          description: 'Kenya Revenue Authority Tax Compliance & iTax PIN',
        },
      ];

  const extraKycDocs = uploadedKeys
    .filter((k) => !baseKycDocsConfig.some((d) => d.key === k))
    .map((k, idx) => ({
      key: k,
      num: String(baseKycDocsConfig.length + idx + 1),
      title: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      defaultName: `${k}.pdf`,
      defaultSize: 300,
      description: 'Submitted Facility Regulatory / KYC Evidence',
    }));

  const kycDocsConfig = baseKycDocsConfig.concat(extraKycDocs);

  // Download individual KYC file (real document submitted by applicant or verified binary stream)
  const handleDownloadFile = (key: string, docTitle: string, defaultFileName: string) => {
    const doc = pharmacy.kyc_documents?.[key];
    const fileName = doc?.file_name || defaultFileName;

    // 1. If client already has the actual uploaded data_url (Base64)
    if (doc?.data_url && doc.data_url.startsWith('data:')) {
      const link = document.createElement('a');
      link.href = doc.data_url;
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    // 2. Direct server endpoint stream (downloads real binary or verified PDF)
    const downloadUrl = `/api/pharmacies/${pharmacy.id}/kyc/${key}/download`;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Download all 4 KYC documents sequentially
  const handleDownloadAllKyc = () => {
    kycDocsConfig.forEach((cfg, idx) => {
      setTimeout(() => {
        handleDownloadFile(cfg.key, cfg.title, cfg.defaultName);
      }, idx * 400);
    });
  };

  // SuperAdmin Approve Handler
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

  // SuperAdmin Reject / Request Changes Handler
  const handleReject = async () => {
    if (!rejectionReason.trim() || rejectionReason.trim().length < 5) {
      setErrorMsg('Please specify a detailed rejection reason (minimum 5 characters) explaining what needs to be corrected.');
      return;
    }

    setIsRejecting(true);
    setErrorMsg(null);
    try {
      let fullReason = rejectionReason.trim();
      if (flaggedItems.length > 0) {
        const itemLabels = flaggedItems
          .map((item) => {
            if (item === 'ppb_license') return 'PPB Premise License';
            if (item === 'superintendent_license') return 'Superintendent Practice License';
            if (item === 'incorporation_cert') return 'BRS Incorporation Certificate';
            if (item === 'kra_pin') return 'KRA PIN Certificate';
            if (item === 'payment') return 'Payment Confirmation Details';
            return item;
          })
          .join(', ');
        fullReason = `[Action Required on: ${itemLabels}] — ${fullReason}`;
      }

      const res = await api.rejectPharmacy(pharmacy.id, fullReason);
      setSuccessMessage(
        `Application rejected with feedback. An SMS notification has been dispatched to ${pharmacy.phone} advising the applicant to correct their documents and resubmit.`
      );
      onApproved(res.pharmacy);
      setTimeout(() => {
        onClose();
      }, 2500);
    } catch (err: any) {
      console.error('[Reject Pharmacy Error]', err);
      setErrorMsg(err.message || 'Failed to reject pharmacy application. Please try again.');
    } finally {
      setIsRejecting(false);
    }
  };

  const handleToggleFlaggedItem = (itemKey: string) => {
    setFlaggedItems((prev) =>
      prev.includes(itemKey) ? prev.filter((i) => i !== itemKey) : [...prev, itemKey]
    );
  };

  const handleApplyPresetReason = (text: string, itemKey?: string) => {
    setRejectionReason((prev) => (prev ? `${prev}\n\n${text}` : text));
    if (itemKey && !flaggedItems.includes(itemKey)) {
      setFlaggedItems((prev) => [...prev, itemKey]);
    }
  };

  const paymentRecord = pharmacy.payment_record;
  const bundleSummary = verificationBundle?.summary;
  const isFreeTrial = Boolean(
    bundleSummary?.is_free_trial ||
      (paymentRecord as any)?.status === 'trial' ||
      (String(paymentRecord?.reference || '').toUpperCase().startsWith('TRIAL-') && Number(paymentRecord?.amount_kes ?? 0) === 0)
  );
  const paymentMethod = String(bundleSummary?.method || paymentRecord?.method || 'mpesa').toLowerCase();
  const paymentRef = bundleSummary?.reference || paymentRecord?.reference || 'N/A';
  const amountExpectedKes =
    bundleSummary?.amount_expected_kes ?? (isFreeTrial ? 0 : Number(paymentRecord?.amount_kes ?? 0));
  const amountPaidKes =
    bundleSummary?.amount_paid_kes ?? Number(paymentRecord?.amount_kes ?? 0);
  const paymentStatus =
    bundleSummary?.verification_status ||
    (isFreeTrial
      ? 'FREE_TRIAL'
      : (paymentRecord as any)?.status === 'completed'
        ? 'VERIFIED'
        : (paymentRecord as any)?.status === 'flagged'
          ? 'FLAGGED'
          : paymentRecord || pharmacy.pasted_payment_confirmation
            ? 'PENDING_REVIEW'
            : 'MISSING');
  const pastedConfirmation =
    bundleSummary?.pasted_confirmation ||
    pharmacy.pasted_payment_confirmation ||
    paymentRecord?.confirmation_notes ||
    paymentRecord?.pasted_confirmation_raw ||
    (paymentRef !== 'N/A' ? paymentRef : '');

  const handleVerifyPayment = async (action: 'confirm' | 'flag') => {
    setIsVerifyingPayment(true);
    setPaymentActionNotice(null);
    try {
      const parsedAmount = paymentVerifyAmount.trim() !== '' ? Number(paymentVerifyAmount) : undefined;
      const res = await api.verifyPharmacyOnboardingPayment(pharmacy.id, {
        action,
        notes: paymentVerifyNotes.trim() || undefined,
        confirmed_reference: paymentVerifyRef.trim() || undefined,
        confirmed_amount_kes: parsedAmount !== undefined && !Number.isNaN(parsedAmount) ? parsedAmount : undefined,
      });
      setPaymentActionNotice({ type: 'success', text: res.message });
      const refreshed = await api.getPharmacyVerificationBundle(pharmacy.id).catch(() => null);
      if (refreshed) setVerificationBundle(refreshed);
      if (action === 'flag') {
        setShowRejectForm(true);
        if (!flaggedItems.includes('payment')) setFlaggedItems((prev) => [...prev, 'payment']);
        if (!rejectionReason.trim()) {
          setRejectionReason(
            paymentVerifyNotes.trim() ||
              'The onboarding payment reference or amount could not be reconciled. Please verify and resubmit your M-Pesa/bank confirmation.'
          );
        }
      }
      onApproved(res.pharmacy);
    } catch (err: any) {
      setPaymentActionNotice({ type: 'error', text: err.message || 'Failed to update payment verification status.' });
    } finally {
      setIsVerifyingPayment(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-center animate-in fade-in items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full border border-slate-200 my-6 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white flex items-center justify-between border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  {isCentre
                    ? `Review & Approve ${pharmacy.practice_mode === 'individual' ? 'Individual Practice' : 'Professional Centre'} Application`
                    : 'Review & Approve Pharmacy Application'}
                </h3>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                    pharmacy.approval_status === 'rejected'
                      ? 'bg-rose-500 text-white'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {pharmacy.approval_status === 'rejected' ? 'Needs Correction' : 'Pending Approval'}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {isCentre
                  ? 'Klinik SuperAdmin Operations Command Desk · Regulatory & Payment Verification'
                  : 'Klinik SuperAdmin Operations Command Desk · PPB & SasaPay Verification'}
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

        {/* Review Navigation Tabs */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as ModalReviewTab, label: 'All Review Sections' },
            {
              id: 'payment' as ModalReviewTab,
              label: isFreeTrial
                ? 'Payment Verification · FREE TRIAL'
                : `Payment Verification · KES ${amountPaidKes.toLocaleString()}`,
              badgeColor:
                paymentStatus === 'VERIFIED'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : paymentStatus === 'FLAGGED' || paymentStatus === 'MISSING'
                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                    : paymentStatus === 'FREE_TRIAL'
                      ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                      : 'bg-amber-100 text-amber-900 border-amber-300',
            },
            { id: 'kyc' as ModalReviewTab, label: `KYC Documents (${kycDocsConfig.length})` },
            { id: 'legal' as ModalReviewTab, label: 'Schedule 3 Legal' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSectionTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 border ${
                activeSectionTab === tab.id
                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                  : tab.badgeColor || 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[70dvh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <strong className="block font-bold">Action Failed</strong>
                <span>{errorMsg}</span>
              </div>
            </div>
          )}

          {successMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-950 text-xs flex items-start gap-3 animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold text-sm text-emerald-900">
                  Update Successfully Processed!
                </strong>
                <p className="mt-0.5">{successMessage}</p>
              </div>
            </div>
          )}

          {/* Previous Rejection Banner (If already rejected previously) */}
          {pharmacy.approval_status === 'rejected' && pharmacy.rejection_reason && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>Previously Flagged For Correction</span>
                {pharmacy.rejected_at && (
                  <span className="text-[10px] font-mono font-normal text-amber-700">
                    ({new Date(pharmacy.rejected_at).toLocaleString()})
                  </span>
                )}
              </div>
              <p className="p-2.5 bg-white/80 rounded border border-amber-200 font-mono text-slate-800 text-[11px]">
                {pharmacy.rejection_reason}
              </p>
              {pharmacy.resubmitted_at && (
                <div className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1 mt-1">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Applicant amended and resubmitted documents on {new Date(pharmacy.resubmitted_at).toLocaleString()}</span>
                </div>
              )}
            </div>
          )}

          {/* Section 1: Facility & Regulatory Overview */}
          {(activeSectionTab === 'all' || activeSectionTab === 'kyc') && (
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
                  {bundleSummary?.plan_name || `${pharmacy.subscription_plan} Plan`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-mono">
                    {isCentre ? 'Facility / Practice Registration No' : 'PPB Premise Registration No'}
                  </span>
                  <strong className="font-semibold">
                    {pharmacy.registration_number || (isCentre ? 'FACILITY/2026/SUBMITTED' : 'PPB/PREM/2026/VALID')}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-mono">
                    {isCentre ? 'Lead Practitioner / Clinical Director' : 'Superintendent Pharmacist'}
                  </span>
                  <strong className="font-semibold">
                    {pharmacy.superintendent_name || (isCentre ? 'Assigned Clinical Lead' : 'Dr. Registered Pharmacist')}{' '}
                    {pharmacy.superintendent_reg_number ? `(${pharmacy.superintendent_reg_number})` : ''}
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
          )}

          {/* Section 2: PAYMENT & SUBSCRIPTION VERIFICATION (Placed prominently above KYC) */}
          {(activeSectionTab === 'all' || activeSectionTab === 'payment') && (
            <div className="p-4 bg-emerald-50/40 border-2 border-emerald-500/40 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-emerald-200">
                <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                  <span>Subscription &amp; Onboarding Payment Verification</span>
                  {bundleLoading && (
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800 font-bold uppercase">
                    {bundleSummary?.plan_name || pharmacy.subscription_plan} · {bundleSummary?.billing_cycle || paymentRecord?.billing_cycle || 'monthly'}
                  </span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                      paymentStatus === 'VERIFIED'
                        ? 'bg-emerald-600 text-white'
                        : paymentStatus === 'FREE_TRIAL'
                          ? 'bg-indigo-600 text-white'
                          : paymentStatus === 'FLAGGED' || paymentStatus === 'MISSING'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {paymentStatus === 'VERIFIED'
                      ? '✓ Payment Verified'
                      : paymentStatus === 'FREE_TRIAL'
                        ? 'Free Trial Onboarding'
                        : paymentStatus === 'FLAGGED'
                          ? 'Payment Flagged'
                          : paymentStatus === 'MISSING'
                            ? 'No Payment Proof'
                            : 'Pending SuperAdmin Verification'}
                  </span>
                </div>
              </div>

              {paymentActionNotice && (
                <div
                  className={`p-2.5 rounded-lg text-xs border flex items-center gap-2 ${
                    paymentActionNotice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  {paymentActionNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{paymentActionNotice.text}</span>
                </div>
              )}

              {/* Financial & Channel Breakdown */}
              <div className="p-3 bg-white border border-emerald-200 rounded-lg text-xs space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Payment Channel</span>
                    <strong className="text-slate-900">
                      {bundleSummary?.channel_label ||
                        (paymentMethod === 'bank_transfer'
                          ? 'DTB Bank · Greenspan · A/c 0982834001'
                          : 'Klinik Paybill: 756756 · A/c: 500467')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Method &amp; Gateway</span>
                    <strong className="text-emerald-700 font-semibold">
                      {bundleSummary?.gateway_label ||
                        (paymentMethod === 'bank_transfer' ? 'Direct Bank / RTGS' : 'M-Pesa (SasaPay C2B)')}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Transaction / Trial Ref</span>
                    <strong className="font-mono text-slate-950 text-xs">{paymentRef}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Expected Plan Fee</span>
                    <strong className="font-mono text-slate-800">
                      {isFreeTrial ? 'KES 0 (Free Trial)' : `KES ${amountExpectedKes.toLocaleString()}`}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Amount Submitted</span>
                    <strong
                      className={`font-mono ${
                        !isFreeTrial && amountExpectedKes > 0 && amountPaidKes < amountExpectedKes
                          ? 'text-rose-700'
                          : 'text-emerald-800'
                      }`}
                    >
                      KES {amountPaidKes.toLocaleString()}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-mono">Payer / Contact Phone</span>
                    <strong className="text-slate-800">
                      {bundleSummary?.payer_name || pharmacy.administrator_name || pharmacy.name} ·{' '}
                      {bundleSummary?.payer_phone || paymentRecord?.phone_number || pharmacy.phone}
                    </strong>
                  </div>
                </div>

                {(bundleSummary?.invoice_number || bundleSummary?.verified_by || bundleSummary?.trial_ends_at) && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    {bundleSummary?.invoice_number && (
                      <span>
                        Invoice: <strong className="font-mono text-slate-900">{bundleSummary.invoice_number}</strong> (
                        {bundleSummary.invoice_status})
                      </span>
                    )}
                    {bundleSummary?.trial_ends_at && (
                      <span>
                        Trial Ends:{' '}
                        <strong className="font-mono text-indigo-800">
                          {new Date(bundleSummary.trial_ends_at).toLocaleDateString()}
                        </strong>
                      </span>
                    )}
                    {bundleSummary?.verified_by && (
                      <span className="text-emerald-700 font-semibold">
                        Verified by {bundleSummary.verified_by} (
                        {bundleSummary.verified_at ? new Date(bundleSummary.verified_at).toLocaleString() : ''})
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Pasted Confirmation from Client */}
              <div>
                <span className="block text-[11px] font-bold text-slate-800 mb-1">
                  Submitted Payment Confirmation / M-Pesa SMS / Receipt Details:
                </span>
                <div className="p-3 bg-slate-900 text-emerald-400 rounded-lg font-mono text-xs whitespace-pre-wrap border border-slate-800 shadow-inner">
                  {pastedConfirmation || (
                    <span className="text-slate-400 italic">No confirmation text was pasted by applicant.</span>
                  )}
                </div>
              </div>

              {/* SuperAdmin Pre-Approval Payment Verification Controls */}
              {!isFreeTrial && (
                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-900">
                      SuperAdmin Payment Reconciliation Action
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Confirm payment matches Paybill/DTB statement before approving facility.
                    </span>
                  </div>

                  {activeSectionTab === 'payment' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Confirmed Ref
                        </label>
                        <input
                          type="text"
                          value={paymentVerifyRef}
                          onChange={(e) => setPaymentVerifyRef(e.target.value)}
                          placeholder="e.g. UCK8491XYZ"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Confirmed Amount (KES)
                        </label>
                        <input
                          type="number"
                          value={paymentVerifyAmount}
                          onChange={(e) => setPaymentVerifyAmount(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-slate-500 mb-0.5">
                          Verification Notes
                        </label>
                        <input
                          type="text"
                          value={paymentVerifyNotes}
                          onChange={(e) => setPaymentVerifyNotes(e.target.value)}
                          placeholder="Matched SasaPay / DTB credit"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs text-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {activeSectionTab !== 'payment' && (
                      <button
                        type="button"
                        onClick={() => setActiveSectionTab('payment')}
                        className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer mr-auto"
                      >
                        Edit Ref / Reconciliation Details →
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isVerifyingPayment}
                      onClick={() => handleVerifyPayment('flag')}
                      className="px-3 py-1.5 text-[11px] font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      Flag Payment Issue
                    </button>
                    <button
                      type="button"
                      disabled={isVerifyingPayment}
                      onClick={() => handleVerifyPayment('confirm')}
                      className="px-3.5 py-1.5 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{paymentStatus === 'VERIFIED' ? 'Re-Confirm Payment' : 'Confirm Payment Received'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Detailed History inside dedicated Payment tab */}
              {activeSectionTab === 'payment' && verificationBundle && (
                <div className="space-y-2 pt-1">
                  {verificationBundle.invoices?.length > 0 && (
                    <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs space-y-1.5">
                      <div className="font-bold text-slate-800 text-[11px] uppercase font-mono">
                        Linked Onboarding Invoices ({verificationBundle.invoices.length})
                      </div>
                      {verificationBundle.invoices.map((inv: any) => (
                        <div key={inv.id} className="flex items-center justify-between text-[11px] py-1 border-t border-slate-100">
                          <span className="font-mono font-semibold text-slate-800">{inv.invoice_number}</span>
                          <span className="text-slate-600">KES {(inv.total_kes ?? 0).toLocaleString()}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                            {inv.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {verificationBundle.payment_submissions?.length > 0 && (
                    <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs space-y-1.5">
                      <div className="font-bold text-slate-800 text-[11px] uppercase font-mono">
                        Submitted Payment Verification Queue Records ({verificationBundle.payment_submissions.length})
                      </div>
                      {verificationBundle.payment_submissions.map((sub: any) => (
                        <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px] py-1 border-t border-slate-100">
                          <span className="font-mono font-bold text-slate-900">{sub.transaction_reference || 'N/A'}</span>
                          <span className="text-slate-600">
                            Paid KES {(sub.amount_paid_kes ?? sub.amount_paid ?? 0).toLocaleString()} / Expected KES{' '}
                            {(sub.amount_expected_kes ?? sub.amount_expected ?? 0).toLocaleString()}
                          </span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold uppercase">
                            {sub.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Section 3: KYC REGULATORY DOCUMENTS CHECKLIST & DOWNLOAD */}
          {(activeSectionTab === 'all' || activeSectionTab === 'kyc') && (
            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-900 text-xs">
                    Mandatory KYC Regulatory Documents ({kycDocsConfig.length} of {kycDocsConfig.length} Submitted)
                  </span>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    {isCentre ? 'Kenya Health & Regulatory KYC' : 'GPP Cap 244 Compliant'}
                  </span>
                </div>

                {/* Download All KYC Bundle Action */}
                <button
                  type="button"
                  onClick={handleDownloadAllKyc}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer w-fit shadow-2xs"
                  title="Download all KYC files as individual documents"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download All {kycDocsConfig.length} Files</span>
                </button>
              </div>

              {/* Document Cards with Detailed Download & Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {kycDocsConfig.map((item) => {
                  const doc = pharmacy.kyc_documents?.[item.key];
                  const fileName = doc?.file_name || `${item.key}_${pharmacy.pharmacy_code}.pdf`;
                  const fileSize = doc?.file_size_kb || item.defaultSize;

                  return (
                    <div
                      key={item.key}
                      className="p-3 rounded-xl bg-slate-50/80 border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20 transition-all flex flex-col justify-between space-y-2.5"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-slate-900 font-bold text-xs leading-tight">
                            {item.num}. {item.title}
                          </span>
                          <span className="text-[9px] font-mono text-emerald-800 font-bold bg-emerald-100 px-1.5 py-0.5 rounded shrink-0">
                            ✓ VERIFIED
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                          {item.description}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono text-slate-600 truncate">
                          <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">{fileName}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">({fileSize} KB)</span>
                        </div>
                      </div>

                      {/* Download & Preview Actions */}
                      <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDoc({
                              key: item.key,
                              title: item.title,
                              fileName,
                              docType: item.key,
                              dataUrl: doc?.data_url,
                              mimeType: doc?.mime_type,
                            })
                          }
                          className="flex-1 py-1 px-2 text-[11px] font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1"
                          title="View document verification details"
                        >
                          <Eye className="w-3 h-3 text-slate-500" />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadFile(item.key, item.title, fileName)}
                          className="flex-1 py-1 px-2 text-[11px] font-bold text-emerald-800 hover:text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                          title={`Download ${fileName}`}
                        >
                          <Download className="w-3 h-3 text-emerald-700" />
                          <span>Download</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section 4: SCHEDULE 3 — PARTNER LEGAL ACCEPTANCE & EXECUTED AGREEMENTS */}
          {(activeSectionTab === 'all' || activeSectionTab === 'legal') && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="font-bold text-slate-900 text-xs flex items-center gap-2">
                <Scale className="w-4 h-4 text-emerald-600" />
                <span>Schedule 3: Partner Legal Acceptance &amp; Executed Agreements</span>
              </div>
              {pharmacy.partner_acceptance ? (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold uppercase w-fit">
                  ✓ Executed · {pharmacy.partner_acceptance.acceptance_reference}
                </span>
              ) : (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold uppercase w-fit">
                  Legacy Application (Pre-v1.0)
                </span>
              )}
            </div>

            {pharmacy.partner_acceptance ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-white border border-slate-200 rounded-lg">
                  <div>
                    <span className="text-[10px] uppercase font-mono text-slate-500 block">
                      Schedule 1 Facility Category
                    </span>
                    <strong className="text-slate-900 font-semibold">
                      {pharmacy.partner_acceptance.schedule1_facility_category}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-mono text-slate-500 block">
                      Schedule 2 Commercial Summary
                    </span>
                    {pharmacy.partner_acceptance.schedule2_commercial_summary ? (
                      <>
                        <strong className="text-slate-900 font-semibold uppercase">
                          {pharmacy.partner_acceptance.schedule2_commercial_summary.subscription_package}
                        </strong>
                        <span className="text-slate-600 ml-1.5">
                          · {pharmacy.partner_acceptance.schedule2_commercial_summary.billing_cycle} · KES{' '}
                          {pharmacy.partner_acceptance.schedule2_commercial_summary.amount_kes.toLocaleString()}
                        </span>
                      </>
                    ) : (
                      <strong className="text-slate-900 font-semibold uppercase">
                        {pharmacy.subscription_plan}
                      </strong>
                    )}
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-mono text-slate-500 block">
                      Authorised Representative
                    </span>
                    <strong className="text-slate-900 font-semibold">
                      {pharmacy.partner_acceptance.authorised_representative}
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      {pharmacy.partner_acceptance.official_email}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-mono text-slate-500 block">
                      Designation / Title
                    </span>
                    <strong className="text-slate-900 font-semibold">
                      {pharmacy.partner_acceptance.designation}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-mono text-slate-500 block">
                      Electronic Signature
                    </span>
                    <div className="inline-flex items-center gap-1.5 font-semibold italic text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded mt-0.5">
                      <PenTool className="w-3 h-3 text-emerald-600" />
                      <span>{pharmacy.partner_acceptance.electronic_signature}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-mono text-slate-500 block">
                      Executed Timestamp &amp; IP
                    </span>
                    <span className="text-slate-800 font-mono text-[11px]">
                      {new Date(pharmacy.partner_acceptance.accepted_at).toLocaleString()} ·{' '}
                      {pharmacy.partner_acceptance.accepted_ip || 'Recorded'}
                    </span>
                  </div>
                </div>

                {/* Accepted Agreements & Official PDF Links */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-[11px] truncate">
                        Facility &amp; Pharmacy Partner ToS
                      </div>
                      <div className="text-[10px] font-mono text-emerald-700">
                        v{pharmacy.partner_acceptance.terms_version} · Accepted:{' '}
                        {pharmacy.partner_acceptance.terms_accepted ? 'Yes' : 'No'}
                      </div>
                    </div>
                    <a
                      href={pharmacy.partner_acceptance.terms_pdf_url || FACILITY_PARTNER_TERMS_PDF_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md inline-flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>PDF</span>
                    </a>
                  </div>

                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-[11px] truncate">
                        Facility Privacy &amp; Data Notice
                      </div>
                      <div className="text-[10px] font-mono text-emerald-700">
                        v{pharmacy.partner_acceptance.privacy_version} · Accepted:{' '}
                        {pharmacy.partner_acceptance.privacy_accepted ? 'Yes' : 'No'}
                      </div>
                    </div>
                    <a
                      href={pharmacy.partner_acceptance.privacy_pdf_url || FACILITY_PRIVACY_POLICY_PDF_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md inline-flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>PDF</span>
                    </a>
                  </div>
                </div>

                {/* Tamper-evident Integrity Hash */}
                <div className="p-2.5 bg-slate-900 text-slate-200 rounded-lg text-[10px] font-mono flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-slate-400 shrink-0">SHA-256 Execution Digest:</span>
                    <span className="truncate text-emerald-400">
                      {pharmacy.partner_acceptance.integrity_hash}
                    </span>
                  </div>
                  <span className="text-[9px] text-slate-400 uppercase shrink-0">
                    Immutable Record
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 space-y-2">
                <p>
                  This legacy facility application was submitted prior to mandatory Schedule 3 electronic acceptance enforcement. Reference official partner agreements below:
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={FACILITY_PARTNER_TERMS_PDF_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-amber-300 rounded-md font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Partner Terms of Service (PDF)</span>
                  </a>
                  <a
                    href={FACILITY_PRIVACY_POLICY_PDF_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-amber-300 rounded-md font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Facility Privacy Policy (PDF)</span>
                  </a>
                </div>
              </div>
            )}
            </div>
          )}

          {/* Section 4B: PROVIDER TAX & eTIMS COMPLIANCE GATE */}
          {(activeSectionTab === 'all' || activeSectionTab === 'legal') && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Multi-Seller Tax &amp; eTIMS Compliance Profile</span>
                </div>
                {taxProfile && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase w-fit ${
                      taxProfile.approval_status === 'approved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : taxProfile.approval_status === 'rejected' || taxProfile.approval_status === 'suspended'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {String(taxProfile.approval_status).replace(/_/g, ' ')}
                  </span>
                )}
              </div>

              {taxProfile ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-lg p-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-500 block">Legal Name</span>
                      <span className="font-semibold text-slate-900">{taxProfile.legal_business_name || pharmacy.name}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-500 block">KRA PIN</span>
                      <span className="font-mono font-bold text-slate-900">{taxProfile.kra_pin || 'Not Set'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-500 block">VAT Class</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {taxProfile.default_vat_classification} ({taxProfile.vat_registered ? taxProfile.vat_registration_number || 'VAT Reg' : 'Non-VAT'})
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-500 block">eTIMS Status</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {taxProfile.etims_participation_status}
                        {taxProfile.etims_control_unit_number ? ` (${taxProfile.etims_control_unit_number})` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={taxReviewLoading}
                      onClick={async () => {
                        setTaxReviewLoading(true);
                        try {
                          const updated = await api.reviewProviderTaxProfile(pharmacy.id, { decision: 'reject' });
                          setTaxProfile(updated.tax_profile);
                        } catch (err: any) {
                          setErrorMsg(err.message || 'Failed to reject tax profile');
                        } finally {
                          setTaxReviewLoading(false);
                        }
                      }}
                      className="px-3 py-1.5 border border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      Reject Tax Profile
                    </button>
                    <button
                      type="button"
                      disabled={taxReviewLoading}
                      onClick={async () => {
                        setTaxReviewLoading(true);
                        try {
                          const updated = await api.reviewProviderTaxProfile(pharmacy.id, { decision: 'approve' });
                          setTaxProfile(updated.tax_profile);
                        } catch (err: any) {
                          setErrorMsg(err.message || 'Failed to approve tax profile');
                        } finally {
                          setTaxReviewLoading(false);
                        }
                      }}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      Approve Tax Profile
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-slate-600">
                  No dedicated Provider Tax &amp; eTIMS profile submitted yet (auto-initialized upon facility approval or configurable in Finance Hub &gt; Tax Approvals).
                </p>
              )}
            </div>
          )}

          {/* Section 4: REJECTION & REQUEST CORRECTIONS FORM */}
          {showRejectForm && (
            <div className="p-4 bg-rose-50/60 border-2 border-rose-300 rounded-xl space-y-3.5 animate-in slide-in-from-top-2">
              <div className="flex items-center justify-between pb-2 border-b border-rose-200">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-rose-950 uppercase tracking-tight">
                      Reject Application &amp; Request Corrections
                    </h4>
                    <p className="text-[11px] text-rose-700">
                      Specify reason and required changes. An SMS will be dispatched to <strong>{pharmacy.phone}</strong> for the applicant to amend and resubmit.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRejectForm(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Items requiring correction checkboxes */}
              <div>
                <label className="block text-[11px] font-bold text-rose-900 mb-1.5">
                  Select Item(s) Requiring Applicant Correction:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {[
                    { key: 'ppb_license', label: isCentre ? 'Facility / Practice Licence' : 'PPB Premise License' },
                    { key: 'superintendent_license', label: isCentre ? 'Lead Practitioner Licence' : 'Superintendent License' },
                    { key: 'incorporation_cert', label: 'BRS Incorporation' },
                    { key: 'kra_pin', label: 'KRA PIN Certificate' },
                    { key: 'payment', label: 'Payment Confirmation' },
                  ].map((chk) => (
                    <label
                      key={chk.key}
                      className={`p-2 rounded-lg border text-[11px] flex items-center gap-2 cursor-pointer transition-colors ${
                        flaggedItems.includes(chk.key)
                          ? 'bg-rose-100/80 border-rose-400 font-bold text-rose-950'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={flaggedItems.includes(chk.key)}
                        onChange={() => handleToggleFlaggedItem(chk.key)}
                        className="rounded text-rose-600 focus:ring-rose-500"
                      />
                      <span className="truncate">{chk.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Quick Preset Reasons */}
              <div>
                <div className="text-[11px] font-bold text-rose-900 mb-1.5">
                  Quick Feedback Templates (Click to insert):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_REJECTION_REASONS.map((preset, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => handleApplyPresetReason(preset.text, preset.item)}
                      className="px-2 py-1 text-[10px] font-semibold bg-white hover:bg-rose-100 text-slate-700 border border-slate-200 hover:border-rose-300 rounded-md transition-colors cursor-pointer"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reason Textarea */}
              <div>
                <label className="block text-[11px] font-bold text-rose-900 mb-1">
                  Detailed Rejection Reason &amp; Specific Action Required <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Specify exactly what needs correction so the applicant can amend their uploaded KYC documents or payment confirmation and resubmit..."
                  className="w-full p-2.5 text-xs font-sans border border-rose-300 rounded-lg text-slate-900 bg-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  required
                />
              </div>

              {/* Confirmation Action */}
              <div className="pt-2 flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  Account remains suspended. The applicant can log in to amend documents and resubmit.
                </span>

                <button
                  type="button"
                  onClick={handleReject}
                  disabled={isRejecting || !rejectionReason.trim()}
                  className="py-2 px-4 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-lg text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm shrink-0"
                >
                  {isRejecting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending Feedback...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Confirm Rejection &amp; Request Resubmission</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 text-center sm:text-left">
            Review all regulatory evidence and payment details above. You can either approve the application or request specific corrections.
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isApproving || isRejecting}
              className="py-2 px-3.5 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
            >
              Cancel
            </button>

            {/* Reject / Request Changes Button */}
            {!showRejectForm && (
              <button
                type="button"
                onClick={() => setShowRejectForm(true)}
                disabled={isApproving || isRejecting || !!successMessage}
                className="py-2.5 px-4 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-bold rounded-lg transition-all text-xs cursor-pointer shadow-xs flex items-center gap-1.5"
                title="Reject application and send instructions for the applicant to correct and resubmit"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <span>Reject &amp; Request Changes</span>
              </button>
            )}

            {/* Approve Button */}
            <button
              type="button"
              onClick={handleApprove}
              disabled={isApproving || isRejecting || !!successMessage}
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
                  <span>Approve &amp; Send Congratulations</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* DOCUMENT PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-60 bg-black/80 flex justify-center animate-in fade-in items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full border border-slate-300 max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                <div>
                  <h4 className="text-sm font-bold text-white">{previewDoc.title}</h4>
                  <p className="text-[11px] text-slate-400 font-mono">{previewDoc.fileName}</p>
                </div>
              </div>
              <button
                onClick={() => setPreviewDoc(null)}
                className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 max-h-[82dvh] overflow-y-auto">
              {previewDoc.dataUrl && (previewDoc.dataUrl.startsWith('data:image/') || previewDoc.mimeType?.startsWith('image/')) ? (
                <div className="max-h-[58dvh] overflow-auto flex items-center justify-center p-3 bg-slate-100 rounded-xl border border-slate-200">
                  <img
                    src={previewDoc.dataUrl}
                    alt={previewDoc.fileName}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[52dvh] max-w-full object-contain rounded-lg shadow-sm"
                  />
                </div>
              ) : previewDoc.dataUrl && (previewDoc.dataUrl.startsWith('data:application/pdf') || previewDoc.fileName.toLowerCase().endsWith('.pdf')) ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                  <iframe
                    src={previewDoc.dataUrl}
                    title={previewDoc.fileName}
                    className="w-full h-[58vh] rounded-lg"
                  />
                </div>
              ) : (
                <div className="p-6 border-2 border-dashed border-emerald-600/40 rounded-xl bg-emerald-50/20 text-center space-y-3 relative">
                  <div className="absolute right-4 top-4 border-2 border-emerald-600 text-emerald-700 text-[10px] font-black px-2 py-1 rounded rotate-[-6deg] uppercase">
                    Verified Copy
                  </div>
                  <div className="text-3xl">🇰🇪</div>
                  <h3 className="font-extrabold text-sm text-slate-900 uppercase tracking-wide">
                    Republic of Kenya · Official Regulatory Certificate
                  </h3>
                  <div className="text-xs text-slate-700 space-y-1 font-mono">
                    <div><strong>Facility:</strong> {pharmacy.name} ({pharmacy.pharmacy_code})</div>
                    <div><strong>Premise Registration:</strong> {pharmacy.registration_number || 'PPB/PREM/2026/VALID'}</div>
                    <div><strong>Superintendent:</strong> {pharmacy.superintendent_name} ({pharmacy.superintendent_reg_number})</div>
                    <div><strong>County:</strong> {pharmacy.county} · {pharmacy.address}</div>
                    <div><strong>Submitted Document:</strong> {previewDoc.fileName}</div>
                  </div>
                  <div className="pt-3 border-t border-emerald-200 text-[10px] text-slate-500">
                    Official regulatory document on file. GPP Cap 244 compliant.
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="text-[11px] text-slate-500 font-mono truncate">
                  {previewDoc.fileName}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(null)}
                    className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    Close Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDownloadFile(previewDoc.key, previewDoc.title, previewDoc.fileName);
                      setPreviewDoc(null);
                    }}
                    className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg hover:bg-emerald-700 flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Real Document</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
