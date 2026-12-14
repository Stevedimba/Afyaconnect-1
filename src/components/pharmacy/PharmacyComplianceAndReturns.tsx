import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  FileText,
  Upload,
  RotateCcw,
  CreditCard,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Send,
  Lock,
} from 'lucide-react';
import {
  ComplianceSupportingDocument,
  PharmacyComplianceProfile,
  PharmacyTenant,
  RefundTransaction,
  ReturnRequest,
  UserSession,
} from '../../types';
import { api, getSession } from '../../services/api';
import { ProviderDpaCompliancePanel } from '../facility/ProviderDpaCompliancePanel';

interface PharmacyComplianceAndReturnsProps {
  activePharmacy?: PharmacyTenant | null;
  currentUser?: UserSession;
  onRefreshParent?: () => void;
}

export const PharmacyComplianceAndReturns: React.FC<PharmacyComplianceAndReturnsProps> = ({
  activePharmacy,
  currentUser: propUser,
  onRefreshParent,
}) => {
  const currentUser = propUser || getSession();
  const pharmacyId = activePharmacy?.id || currentUser.pharmacy_id;

  const [subTab, setSubTab] = useState<'profile' | 'dpa' | 'returns' | 'refunds'>('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Compliance Profile & Docs
  const [profile, setProfile] = useState<Partial<PharmacyComplianceProfile>>({
    legal_entity_name: activePharmacy?.name || '',
    kra_pin: '',
    ppb_premise_license_no: '',
    ppb_license_expiry_date: '',
    superintendent_pharmacist_name: '',
    superintendent_reg_no: '',
    superintendent_license_expiry_date: '',
    physical_address: activePharmacy?.address || '',
    county: activePharmacy?.county || 'Nairobi',
    emergency_contact_phone: activePharmacy?.phone || '',
    direct_mpesa_paybill_or_till: '',
    direct_mpesa_account_owner: '',
  });
  const [docs, setDocs] = useState<ComplianceSupportingDocument[]>([]);
  const [docType, setDocType] = useState<ComplianceSupportingDocument['doc_type']>('ppb_premise_license');
  const [docLabel, setDocLabel] = useState('PPB Annual Premise Licence');

  // Returns & Quality
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [selectedReturn, setSelectedReturn] = useState<ReturnRequest | null>(null);
  const [replyText, setReplyText] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [pharmacyResponseNote, setPharmacyResponseNote] = useState('');

  // Refunds
  const [refunds, setRefunds] = useState<RefundTransaction[]>([]);
  const [refundRecipientType, setRefundRecipientType] =
    useState<RefundTransaction['payment_recipient_type']>('pharmacy_direct');
  const [refundAmountKes, setRefundAmountKes] = useState<string>('');
  const [originalTxRef, setOriginalTxRef] = useState<string>('');
  const [directReversalRef, setDirectReversalRef] = useState<string>('');

  const showToast = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [compRes, retList, refList] = await Promise.all([
        api.getPharmacyCompliance(pharmacyId).catch(() => null),
        api.getPharmacyReturnRequests(pharmacyId).catch(() => []),
        api.getComplianceRefunds().catch(() => []),
      ]);
      if (compRes) {
        const matched = compRes.profiles?.find((p) => p.pharmacy_id === pharmacyId) || compRes.profiles?.[0];
        if (matched) setProfile(matched);
        setDocs((compRes.documents || []).filter((d) => d.pharmacy_id === pharmacyId));
      }
      setReturns(retList || []);
      setRefunds((refList || []).filter((r) => !pharmacyId || r.pharmacy_id === pharmacyId));
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load pharmacy compliance data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [pharmacyId]);

  const applyPendingNotificationAction = React.useCallback(
    (overridePayload?: any, loadedReturns?: ReturnRequest[]) => {
      let payload = overridePayload;
      if (!payload) {
        try {
          const raw = sessionStorage.getItem('afya_pending_notification_action');
          if (raw) payload = JSON.parse(raw);
        } catch {
          // ignore
        }
      }
      if (!payload || typeof payload !== 'object') return;
      const target = String(payload.target_tab || '');
      if (target && target !== 'compliance_returns') return;

      const notifType = String(payload.notification_type || '');
      const workflowType = String(payload.workflow_type || '');
      const refId = String(payload.reference_id || payload.reference_number || '');
      const isRefund =
        notifType === 'refund_completed' ||
        notifType === 'refund_initiated' ||
        refId.startsWith('RFD-');
      const isReturn =
        workflowType === 'return_refund_resolution' ||
        notifType === 'return_issue_submitted' ||
        notifType === 'return_status_updated' ||
        refId.startsWith('RET-') ||
        target === 'compliance_returns';

      if (!isRefund && !isReturn) return;
      setSubTab(isRefund ? 'refunds' : 'returns');
      if (!isRefund && refId) {
        const listToSearch = loadedReturns || returns;
        const matched = listToSearch.find((r) => r.id === refId || r.return_code === refId);
        if (matched) setSelectedReturn(matched);
      }

      try {
        sessionStorage.removeItem('afya_pending_notification_action');
      } catch {
        // ignore
      }
    },
    [returns]
  );

  useEffect(() => {
    if (!loading) {
      applyPendingNotificationAction(undefined, returns);
    }
  }, [loading, returns.length]);

  useEffect(() => {
    const onOpenTask = (ev: Event) => {
      const customEv = ev as CustomEvent;
      applyPendingNotificationAction(customEv.detail, returns);
    };
    window.addEventListener('afya-open-notification-task', onOpenTask);
    return () => window.removeEventListener('afya-open-notification-task', onOpenTask);
  }, [applyPendingNotificationAction, returns]);

  const handleSaveProfile = async (submitForReview: boolean) => {
    if (!pharmacyId) return;
    setSaving(true);
    try {
      const res = await api.updatePharmacyCompliance(pharmacyId, {
        ...profile,
        submit_for_review: submitForReview,
      });
      setProfile(res.profile);
      showToast(
        'success',
        submitForReview
          ? 'Compliance dossier submitted to AfyaConnect SuperAdmin for PPB & entity verification.'
          : 'Compliance draft saved.'
      );
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to save compliance profile');
    } finally {
      setSaving(false);
    }
  };

  const handleDocUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !pharmacyId) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Document must be under 5MB (PDF, PNG, JPG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setSaving(true);
        await api.uploadPharmacyComplianceDocument(pharmacyId, {
          doc_type: docType,
          doc_label: docLabel.trim() || file.name,
          file_name: file.name,
          file_url: String(reader.result),
          mime_type: file.type || 'application/pdf',
          size_bytes: file.size,
        });
        showToast('success', `Uploaded compliance document: ${file.name}`);
        await loadData();
      } catch (err: any) {
        showToast('error', err.message || 'Document upload failed');
      } finally {
        setSaving(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePharmacyReturnAction = async (
    ret: ReturnRequest,
    status: ReturnRequest['status']
  ) => {
    if (status === 'REJECTED' && !rejectReason.trim()) {
      showToast('error', 'A written rejection reason is mandatory under consumer protection policy.');
      return;
    }
    setSaving(true);
    try {
      await api.performPharmacyReturnAction(ret.id, {
        status,
        pharmacy_response: pharmacyResponseNote.trim() || `Pharmacy updated status to ${status}`,
        rejection_reason: status === 'REJECTED' ? rejectReason.trim() : undefined,
      });
      setRejectReason('');
      setPharmacyResponseNote('');
      showToast('success', `Return ${ret.return_code} updated to ${status}.`);
      await loadData();
    } catch (err: any) {
      showToast('error', err.message || 'Failed to update return request');
    } finally {
      setSaving(false);
    }
  };

  const handleInitiateRefund = async (ret: ReturnRequest) => {
    const amt = Number(refundAmountKes || ret.requested_refund_kes || 0);
    if (!amt || amt <= 0) {
      showToast('error', 'Enter a valid refund amount in KES.');
      return;
    }
    setSaving(true);
    try {
      await api.initiateRefund(ret.id, {
        payment_recipient_type: refundRecipientType,
        payment_channel: refundRecipientType === 'pharmacy_direct' ? 'mpesa_paybill_direct' : 'klinik_sasapay_stk',
        original_tx_ref: originalTxRef.trim() || undefined,
        refund_amount_kes: amt,
        refund_channel: refundRecipientType === 'pharmacy_direct' ? 'direct_pharmacy_reversal' : 'original_mpesa',
        idempotency_key: `refund-${ret.id}-${amt}-${refundRecipientType}`,
      });
      showToast(
        'success',
        refundRecipientType === 'pharmacy_direct'
          ? 'Direct pharmacy refund obligation recorded. Enter your M-Pesa reversal reference once paid to customer.'
          : 'Refund request initiated for Klinik SasaPay/Treasury settlement.'
      );
      setRefundAmountKes('');
      setOriginalTxRef('');
      await loadData();
      setSubTab('refunds');
    } catch (err: any) {
      showToast('error', err.message || 'Failed to initiate refund');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Pharmacy Regulatory Compliance, Returns &amp; Refunds
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {activePharmacy?.name || 'Pharmacy Tenant'} · PPB Licence Verification, Customer Returns &amp; Quality Quarantine
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => setSubTab('profile')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'profile' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Compliance Profile &amp; PPB Licences</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('dpa')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'dpa' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Data Protection &amp; DPA</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('returns')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'returns' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Customer Returns &amp; Quality ({returns.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('refunds')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
            subTab === 'refunds' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          <span>Refund Settlement Ledger ({refunds.length})</span>
        </button>
      </div>

      {subTab === 'dpa' && pharmacyId && (
        <ProviderDpaCompliancePanel
          facilityId={pharmacyId}
          facilityName={activePharmacy?.name}
          currentUser={currentUser}
          onUpdated={onRefreshParent}
        />
      )}

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* TAB 1: PHARMACY COMPLIANCE PROFILE */}
      {subTab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Regulatory &amp; Entity Details</h3>
              <span
                className={`font-mono text-[11px] font-bold uppercase px-2.5 py-1 rounded border ${
                  profile.compliance_status === 'VERIFIED'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : profile.compliance_status === 'SUSPENDED' || profile.compliance_status === 'REJECTED'
                    ? 'bg-rose-50 text-rose-800 border-rose-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                Status: {profile.compliance_status || 'DRAFT'}
              </span>
            </div>

            {profile.review_notes && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                <strong>SuperAdmin Review Note:</strong> {profile.review_notes}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Registered Legal Entity Name *</label>
                <input
                  type="text"
                  value={profile.legal_entity_name || ''}
                  onChange={(e) => setProfile({ ...profile, legal_entity_name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">KRA PIN</label>
                <input
                  type="text"
                  value={profile.kra_pin || ''}
                  onChange={(e) => setProfile({ ...profile, kra_pin: e.target.value })}
                  placeholder="P05..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">PPB Premise Licence No. *</label>
                <input
                  type="text"
                  value={profile.ppb_premise_license_no || ''}
                  onChange={(e) => setProfile({ ...profile, ppb_premise_license_no: e.target.value })}
                  placeholder="PPB/..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">PPB Premise Licence Expiry *</label>
                <input
                  type="date"
                  value={profile.ppb_license_expiry_date || ''}
                  onChange={(e) => setProfile({ ...profile, ppb_license_expiry_date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Superintendent Pharmacist Name *</label>
                <input
                  type="text"
                  value={profile.superintendent_pharmacist_name || ''}
                  onChange={(e) =>
                    setProfile({ ...profile, superintendent_pharmacist_name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Superintendent Reg. No. *</label>
                <input
                  type="text"
                  value={profile.superintendent_reg_no || ''}
                  onChange={(e) => setProfile({ ...profile, superintendent_reg_no: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Superintendent Licence Expiry</label>
                <input
                  type="date"
                  value={profile.superintendent_license_expiry_date || ''}
                  onChange={(e) =>
                    setProfile({ ...profile, superintendent_license_expiry_date: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Emergency Clinical Phone</label>
                <input
                  type="tel"
                  value={profile.emergency_contact_phone || ''}
                  onChange={(e) => setProfile({ ...profile, emergency_contact_phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Physical Dispensary Address</label>
                <input
                  type="text"
                  value={profile.physical_address || ''}
                  onChange={(e) => setProfile({ ...profile, physical_address: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Direct M-Pesa Paybill / Buy Goods Till</label>
                <input
                  type="text"
                  value={profile.direct_mpesa_paybill_or_till || ''}
                  onChange={(e) =>
                    setProfile({ ...profile, direct_mpesa_paybill_or_till: e.target.value })
                  }
                  placeholder="Optional if pharmacy accepts direct M-Pesa"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Direct M-Pesa Account Owner</label>
                <input
                  type="text"
                  value={profile.direct_mpesa_account_owner || ''}
                  onChange={(e) =>
                    setProfile({ ...profile, direct_mpesa_account_owner: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveProfile(false)}
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveProfile(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit for SuperAdmin Verification</span>
              </button>
            </div>
          </div>

          {/* Supporting Documents Uploader */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Supporting Regulatory Documents</h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Document Category</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ppb_premise_license">PPB Premise Licence</option>
                  <option value="pharmacist_license">Superintendent Practice Licence</option>
                  <option value="business_registration">Business Registration / CR12</option>
                  <option value="kra_pin_cert">KRA PIN Certificate</option>
                  <option value="other">Other Regulatory Record</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Label</label>
                <input
                  type="text"
                  value={docLabel}
                  onChange={(e) => setDocLabel(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <label className="flex items-center justify-center gap-2 p-3 bg-slate-50 border border-dashed border-slate-300 hover:border-emerald-500 rounded-lg cursor-pointer font-semibold text-slate-700">
                <Upload className="w-4 h-4 text-emerald-600" />
                <span>Upload PDF / PNG / JPG (max 5MB)</span>
                <input
                  type="file"
                  accept="application/pdf,image/png,image/jpeg"
                  onChange={handleDocUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200">
              {docs.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-4">
                  No documents uploaded yet.
                </div>
              ) : (
                docs.map((d) => (
                  <div
                    key={d.id}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{d.doc_label}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">{d.file_name}</div>
                    </div>
                    <span className="font-mono text-[10px] uppercase text-slate-600 shrink-0">
                      {d.verification_status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RETURNS, CANCELLATIONS & QUALITY */}
      {subTab === 'returns' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Customer Return Requests &amp; Medicine Quality Incidents
            </h3>
            <p className="text-xs text-slate-500">
              Review customer returns, communicate in the thread, approve replacement/refund, or provide a documented rejection reason. Quality complaints quarantine affected batches automatically.
            </p>
          </div>

          {returns.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">
              No return or quality complaint requests for your pharmacy.
            </div>
          ) : (
            <div className="space-y-3">
              {returns.map((ret) => (
                <div
                  key={ret.id}
                  className="p-4 border border-slate-200 rounded-xl bg-slate-50/70 space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900">{ret.return_code}</span>
                        <span className="font-semibold text-slate-800">{ret.customer_name}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 bg-white border border-slate-200 rounded uppercase">
                          {ret.category.replace(/_/g, ' ')}
                        </span>
                        {ret.is_medicine_quality_incident && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] px-2 py-0.5 bg-rose-50 text-rose-800 border border-rose-200 rounded font-bold uppercase">
                            <AlertOctagon className="w-3 h-3" />
                            <span>Quality Incident</span>
                          </span>
                        )}
                      </div>
                      <p className="text-slate-700 mt-1">{ret.description}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold uppercase px-2.5 py-1 bg-white border border-slate-200 rounded-lg">
                        {ret.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedReturn(selectedReturn?.id === ret.id ? null : ret)}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>
                  </div>

                  {selectedReturn?.id === ret.id && (
                    <div className="pt-3 border-t border-slate-200 space-y-3 bg-white p-4 rounded-xl border">
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {ret.thread.map((msg) => (
                          <div key={msg.id} className="p-2 bg-slate-50 border border-slate-200 rounded text-[11px]">
                            <span className="font-bold">{msg.sender_name} ({msg.sender_role}): </span>
                            <span>{msg.message}</span>
                          </div>
                        ))}
                      </div>

                      {ret.support_email_dispatches && ret.support_email_dispatches.length > 0 && (
                        <div className="p-2.5 bg-sky-50 border border-sky-200 rounded-lg space-y-1">
                          <div className="text-[11px] font-bold text-sky-900">
                            Klinik Support Follow-Up Dossier ({ret.support_email_dispatches.length} updates sent to support@klinik.co.ke)
                          </div>
                          <div className="space-y-1 max-h-24 overflow-y-auto">
                            {ret.support_email_dispatches.map((em) => (
                              <div key={em.id} className="text-[10px] text-sky-950 flex items-center justify-between gap-2 bg-white/80 px-2 py-1 rounded border border-sky-100">
                                <span className="truncate">{em.stage}</span>
                                <span className="font-mono uppercase shrink-0 px-1.5 py-0.5 rounded bg-sky-100 text-sky-900">
                                  {em.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Reply to customer in this return thread..."
                          className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!replyText.trim()) return;
                            await api.replyToReturnRequest(ret.id, replyText.trim());
                            setReplyText('');
                            await loadData();
                          }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                        >
                          Reply
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Pharmacy Resolution Note
                          </label>
                          <input
                            type="text"
                            value={pharmacyResponseNote}
                            onChange={(e) => setPharmacyResponseNote(e.target.value)}
                            placeholder="Resolution / replacement / verification notes..."
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Rejection Reason (Mandatory if rejecting)
                          </label>
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Mandatory statutory/clinical explanation if rejecting..."
                            className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handlePharmacyReturnAction(ret, 'APPROVED_FOR_REPLACEMENT')}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer"
                        >
                          Approve Replacement
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handlePharmacyReturnAction(ret, 'APPROVED_FOR_REFUND')}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg font-semibold cursor-pointer"
                        >
                          Approve Refund
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handlePharmacyReturnAction(ret, 'REJECTED')}
                          className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-semibold cursor-pointer"
                        >
                          Reject Return
                        </button>
                      </div>

                      {/* Initiate Refund Form when approved */}
                      {ret.status === 'APPROVED_FOR_REFUND' && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                          <div className="font-bold text-slate-900">
                            Initiate Settlement Refund (Dual-Payment Rule Enforced)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={refundRecipientType}
                              onChange={(e) => setRefundRecipientType(e.target.value as any)}
                              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                            >
                              <option value="pharmacy_direct">Paid Direct to Pharmacy (Paybill/Till)</option>
                              <option value="klinik_sasapay">Paid to Klinik (SasaPay/Gateway)</option>
                              <option value="intermediary">Klinik Intermediary Collection</option>
                            </select>
                            <input
                              type="number"
                              value={refundAmountKes}
                              onChange={(e) => setRefundAmountKes(e.target.value)}
                              placeholder={`Amount KES (e.g. ${ret.requested_refund_kes || 500})`}
                              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                            />
                            <input
                              type="text"
                              value={originalTxRef}
                              onChange={(e) => setOriginalTxRef(e.target.value)}
                              placeholder="Original M-Pesa / Order Ref"
                              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleInitiateRefund(ret)}
                            className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                          >
                            Initiate Refund Record
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REFUND SETTLEMENT LEDGER */}
      {subTab === 'refunds' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Pharmacy Refund Ledger</h3>
            <p className="text-xs text-slate-500">
              For funds paid directly to your pharmacy M-Pesa Paybill/Till, your pharmacy is solely responsible for executing the reversal and recording the transaction reference. Klinik cannot trigger gateway refunds on direct pharmacy collections.
            </p>
          </div>

          {refunds.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">
              No refund obligations logged.
            </div>
          ) : (
            <div className="space-y-3">
              {refunds.map((rf) => (
                <div
                  key={rf.id}
                  className="p-4 border border-slate-200 rounded-xl bg-slate-50/70 space-y-2 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        {rf.customer_name} · KES {rf.refund_amount_kes.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Channel: {rf.payment_recipient_type} ({rf.payment_channel})
                      </div>
                    </div>
                    <span className="font-mono text-[11px] font-bold uppercase px-2.5 py-1 bg-white border border-slate-200 rounded-lg">
                      {rf.status}
                    </span>
                  </div>

                  {rf.payment_recipient_type === 'pharmacy_direct' && rf.status !== 'COMPLETED' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200">
                      <input
                        type="text"
                        value={directReversalRef}
                        onChange={(e) => setDirectReversalRef(e.target.value)}
                        placeholder="Enter Pharmacy Direct M-Pesa Reversal Code..."
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono uppercase"
                      />
                      <button
                        type="button"
                        disabled={saving || !directReversalRef.trim()}
                        onClick={async () => {
                          try {
                            setSaving(true);
                            await api.confirmRefundPayment(rf.id, {
                              refund_tx_ref: directReversalRef.trim(),
                              notes: 'Direct pharmacy M-Pesa reversal confirmed',
                            });
                            setDirectReversalRef('');
                            showToast('success', 'Direct refund marked COMPLETED with transaction reference.');
                            await loadData();
                          } catch (err: any) {
                            showToast('error', err.message);
                          } finally {
                            setSaving(false);
                          }
                        }}
                        className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Confirm Direct Payout
                      </button>
                    </div>
                  )}

                  {rf.payment_recipient_type !== 'pharmacy_direct' && rf.status !== 'COMPLETED' && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Klinik Treasury handles SasaPay/Gateway settlement confirmation.</span>
                    </div>
                  )}

                  {rf.refund_tx_ref && (
                    <div className="text-[11px] text-emerald-800 font-mono">
                      Settled Ref: <strong>{rf.refund_tx_ref}</strong>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PharmacyComplianceAndReturns;
