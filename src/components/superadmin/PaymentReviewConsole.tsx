import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  Filter,
  Check,
  X,
  CreditCard,
  Building2,
  Phone,
  FileText,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  DollarSign,
  Settings,
  Save,
  CheckSquare,
} from 'lucide-react';
import { PaymentSubmissionRecord, PlatformPaymentConfig, SubscriptionTier } from '../../types';
import { api } from '../../services/api';

interface PaymentReviewConsoleProps {
  onRefreshParent?: () => void;
}

export const PaymentReviewConsole: React.FC<PaymentReviewConsoleProps> = ({ onRefreshParent }) => {
  const [submissions, setSubmissions] = useState<PaymentSubmissionRecord[]>([]);
  const [counts, setCounts] = useState<{ total: number; pending_review: number; approved: number; rejected: number }>({
    total: 0,
    pending_review: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [planFilter, setPlanFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Inspector & Action Modal State
  const [activeSubmission, setActiveSubmission] = useState<PaymentSubmissionRecord | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | 'REQUEST_INFO' | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [clarificationNotes, setClarificationNotes] = useState<string>('');
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);

  // Payment Config Editor State
  const [showConfigEditor, setShowConfigEditor] = useState<boolean>(false);
  const [paymentConfig, setPaymentConfig] = useState<PlatformPaymentConfig | null>(null);
  const [configSaving, setConfigSaving] = useState<boolean>(false);

  useEffect(() => {
    loadSubmissions();
    loadPaymentConfig();
  }, [statusFilter, methodFilter, planFilter]);

  const loadSubmissions = async () => {
    setLoading(true);
    try {
      const res = await api.getPaymentSubmissions({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        payment_method: methodFilter !== 'ALL' ? methodFilter : undefined,
        target_plan: planFilter !== 'ALL' ? planFilter : undefined,
        search: searchQuery.trim() || undefined,
      });
      setSubmissions(res.submissions || []);
      setCounts(res.counts || { total: 0, pending_review: 0, approved: 0, rejected: 0 });
    } catch (err: any) {
      showToast(`Failed to load payment submissions: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadPaymentConfig = async () => {
    try {
      const res = await api.getSubscriptionPaymentConfig();
      if (res.config) {
        setPaymentConfig(res.config);
      }
    } catch (err) {
      console.error('Failed to load payment config', err);
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleApprove = async (sub: PaymentSubmissionRecord) => {
    setActionLoading(true);
    try {
      const res = await api.approvePaymentSubmission(sub.id);
      showToast(res.message || `Payment approved and ${sub.target_plan.toUpperCase()} activated!`);
      setActiveSubmission(null);
      setActionType(null);
      await loadSubmissions();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast(`Approval failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (sub: PaymentSubmissionRecord) => {
    if (!rejectionReason || rejectionReason.trim().length < 5) {
      showToast('Please provide a specific rejection reason (at least 5 characters).', 'error');
      return;
    }
    setActionLoading(true);
    try {
      const res = await api.rejectPaymentSubmission(sub.id, rejectionReason.trim());
      showToast(res.message || 'Payment submission rejected.');
      setActiveSubmission(null);
      setActionType(null);
      setRejectionReason('');
      await loadSubmissions();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast(`Rejection failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestInfo = async (sub: PaymentSubmissionRecord) => {
    if (!clarificationNotes || clarificationNotes.trim().length < 5) {
      showToast('Please specify the information or document clarification needed (at least 5 characters).', 'error');
      return;
    }
    setActionLoading(true);
    try {
      const res = await api.requestAdditionalInfoOnSubmission(sub.id, clarificationNotes.trim());
      showToast(res.message || 'Clarification request dispatched to pharmacy admin.');
      setActiveSubmission(null);
      setActionType(null);
      setClarificationNotes('');
      await loadSubmissions();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast(`Action failed: ${err.message}`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSavePaymentConfig = async () => {
    if (!paymentConfig) return;
    setConfigSaving(true);
    try {
      await api.updateSubscriptionPaymentConfig(paymentConfig);
      showToast('Official platform Paybill & Bank details saved successfully!');
      setShowConfigEditor(false);
    } catch (err: any) {
      showToast(`Failed to update payment settings: ${err.message}`, 'error');
    } finally {
      setConfigSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`p-3 text-xs font-semibold rounded-xl border flex items-center justify-between transition-all ${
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

      {/* Header & Metrics Strip */}
      <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-sm border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 rounded-md border border-amber-500/30 uppercase tracking-wider">
                SuperAdmin Payment Console
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-300 rounded-md border border-emerald-500/30 uppercase tracking-wider">
                Two-Party Verification
              </span>
            </div>
            <h2 className="text-lg font-bold mt-1 text-white flex items-center gap-2">
              Subscription Payment &amp; Upgrade Verification Queue
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
              Strict governance &amp; anti-fraud: Review bank transfer reference slips and SasaPay M-Pesa receipts.
              Upgrades only activate upon explicit Super Admin verification and authorization.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowConfigEditor(!showConfigEditor)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-300" />
              <span>Configure Paybill &amp; Bank</span>
            </button>
            <button
              onClick={loadSubmissions}
              disabled={loading}
              className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Queue</span>
            </button>
          </div>
        </div>

        {/* 4 Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-800 text-xs">
          <div
            onClick={() => setStatusFilter('ALL')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              statusFilter === 'ALL'
                ? 'bg-slate-800/80 border-slate-600'
                : 'bg-slate-800/40 border-slate-800 hover:bg-slate-800/60'
            }`}
          >
            <div className="text-[11px] text-slate-400 font-medium">Total Submissions</div>
            <div className="text-lg font-bold text-white mt-0.5">{counts.total}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">All time records</div>
          </div>

          <div
            onClick={() => setStatusFilter('PENDING_REVIEW')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              statusFilter === 'PENDING_REVIEW'
                ? 'bg-amber-950/40 border-amber-500/60'
                : 'bg-amber-950/20 border-amber-900/40 hover:bg-amber-950/30'
            }`}
          >
            <div className="text-[11px] text-amber-300 font-medium flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
              Awaiting SuperAdmin Review
            </div>
            <div className="text-lg font-bold text-amber-400 mt-0.5">{counts.pending_review}</div>
            <div className="text-[10px] text-amber-300/80 mt-0.5">Requires approval to activate</div>
          </div>

          <div
            onClick={() => setStatusFilter('APPROVED')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              statusFilter === 'APPROVED'
                ? 'bg-emerald-950/40 border-emerald-500/60'
                : 'bg-emerald-950/20 border-emerald-900/40 hover:bg-emerald-950/30'
            }`}
          >
            <div className="text-[11px] text-emerald-300 font-medium">Verified &amp; Activated</div>
            <div className="text-lg font-bold text-emerald-400 mt-0.5">{counts.approved}</div>
            <div className="text-[10px] text-emerald-300/80 mt-0.5">Upgrades live &amp; active</div>
          </div>

          <div
            onClick={() => setStatusFilter('REJECTED')}
            className={`p-3 rounded-xl border cursor-pointer transition-all ${
              statusFilter === 'REJECTED'
                ? 'bg-red-950/40 border-red-500/60'
                : 'bg-red-950/20 border-red-900/40 hover:bg-red-950/30'
            }`}
          >
            <div className="text-[11px] text-red-300 font-medium">Rejected / Unverified</div>
            <div className="text-lg font-bold text-red-400 mt-0.5">{counts.rejected}</div>
            <div className="text-[10px] text-red-300/80 mt-0.5">Invalid or duplicate refs</div>
          </div>
        </div>
      </div>

      {/* Platform Payment Config Drawer / Card */}
      {showConfigEditor && paymentConfig && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-600" />
                Platform Payment Instructions &amp; Bank Settings
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Central Super Admin profile: These details are dynamically rendered to all pharmacies in their Billing Tab.
              </p>
            </div>
            <button
              onClick={() => setShowConfigEditor(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            {/* M-Pesa Paybill */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                M-Pesa Paybill (Powered by SasaPay)
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Paybill Business Name</label>
                <input
                  type="text"
                  value={paymentConfig.mpesa_paybill.business_name}
                  onChange={(e) =>
                    setPaymentConfig({
                      ...paymentConfig,
                      mpesa_paybill: { ...paymentConfig.mpesa_paybill, business_name: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Paybill Business Number</label>
                  <input
                    type="text"
                    value={paymentConfig.mpesa_paybill.paybill_number}
                    onChange={(e) =>
                      setPaymentConfig({
                        ...paymentConfig,
                        mpesa_paybill: { ...paymentConfig.mpesa_paybill, paybill_number: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Account Number</label>
                  <input
                    type="text"
                    value={paymentConfig.mpesa_paybill.account_number || '500467'}
                    onChange={(e) =>
                      setPaymentConfig({
                        ...paymentConfig,
                        mpesa_paybill: { ...paymentConfig.mpesa_paybill, account_number: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Account Reference Instructions</label>
                <textarea
                  rows={2}
                  value={paymentConfig.mpesa_paybill.account_reference_instructions}
                  onChange={(e) =>
                    setPaymentConfig({
                      ...paymentConfig,
                      mpesa_paybill: { ...paymentConfig.mpesa_paybill, account_reference_instructions: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            {/* Bank Transfer */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 font-bold">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                Official Bank Transfer Details
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={paymentConfig.bank_transfer.bank_name}
                    onChange={(e) =>
                      setPaymentConfig({
                        ...paymentConfig,
                        bank_transfer: { ...paymentConfig.bank_transfer, bank_name: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Account Number</label>
                  <input
                    type="text"
                    value={paymentConfig.bank_transfer.account_number}
                    onChange={(e) =>
                      setPaymentConfig({
                        ...paymentConfig,
                        bank_transfer: { ...paymentConfig.bank_transfer, account_number: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Account Name (Beneficiary)</label>
                <input
                  type="text"
                  value={paymentConfig.bank_transfer.account_name}
                  onChange={(e) =>
                    setPaymentConfig({
                      ...paymentConfig,
                      bank_transfer: { ...paymentConfig.bank_transfer, account_name: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Branch Name</label>
                  <input
                    type="text"
                    value={paymentConfig.bank_transfer.branch_name}
                    onChange={(e) =>
                      setPaymentConfig({
                        ...paymentConfig,
                        bank_transfer: { ...paymentConfig.bank_transfer, branch_name: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Swift Code</label>
                  <input
                    type="text"
                    value={paymentConfig.bank_transfer.swift_code || ''}
                    onChange={(e) =>
                      setPaymentConfig({
                        ...paymentConfig,
                        bank_transfer: { ...paymentConfig.bank_transfer, swift_code: e.target.value },
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Transfer Deposit Instructions</label>
                <input
                  type="text"
                  value={paymentConfig.bank_transfer.reference_instructions}
                  onChange={(e) =>
                    setPaymentConfig({
                      ...paymentConfig,
                      bank_transfer: { ...paymentConfig.bank_transfer, reference_instructions: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 text-[11px]"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={() => setShowConfigEditor(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              onClick={handleSavePaymentConfig}
              disabled={configSaving}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{configSaving ? 'Saving...' : 'Save Payment Configuration'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by pharmacy name, invoice #, transaction ref, payer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadSubmissions()}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-emerald-500"
            />
          </div>
          <button
            onClick={loadSubmissions}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg cursor-pointer"
          >
            Search
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-slate-500 font-medium">
            <Filter className="w-3.5 h-3.5" />
            <span>Status:</span>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold focus:outline-emerald-500"
          >
            <option value="ALL">All Statuses ({counts.total})</option>
            <option value="PENDING_REVIEW">Awaiting Review ({submissions.filter((s) => s.status === 'PENDING_REVIEW' || s.status === 'PENDING_APPROVAL').length})</option>
            <option value="ACTION_REQUIRED">Action Required ({submissions.filter((s) => s.status === 'ACTION_REQUIRED').length})</option>
            <option value="APPROVED">Approved ({submissions.filter((s) => s.status === 'APPROVED').length})</option>
            <option value="REJECTED">Rejected ({submissions.filter((s) => s.status === 'REJECTED').length})</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold focus:outline-emerald-500"
          >
            <option value="ALL">All Requested Plans</option>
            <option value="basic">AfyaCare Basic</option>
            <option value="standard">AfyaCare Standard</option>
            <option value="premium">AfyaCare Premium</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-semibold focus:outline-emerald-500"
          >
            <option value="ALL">All Payment Channels</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="SASAPAY_MPESA">M-Pesa Paybill (SasaPay)</option>
          </select>
        </div>
      </div>

      {/* Submissions Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <th className="p-3.5">Submission Date</th>
                <th className="p-3.5">Pharmacy</th>
                <th className="p-3.5">Plan Upgrade</th>
                <th className="p-3.5">Amount (KES)</th>
                <th className="p-3.5">Payment Method</th>
                <th className="p-3.5">Reference / Slip</th>
                <th className="p-3.5">Payer Details</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                    <span>Loading payment verification queue...</span>
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-12 text-center text-slate-400">
                    <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-600 text-sm">No payment submissions found</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {statusFilter !== 'ALL'
                        ? `No submissions match status [${statusFilter}]. Try selecting All Statuses.`
                        : 'Submissions from pharmacy upgrades and bank transfers will appear here for review.'}
                    </p>
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => {
                  const isPending = sub.status === 'PENDING_REVIEW' || sub.status === 'PENDING_APPROVAL';
                  const isActionRequired = sub.status === 'ACTION_REQUIRED';
                  const isApproved = sub.status === 'APPROVED';
                  const isRejected = sub.status === 'REJECTED';

                  return (
                    <tr
                      key={sub.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isPending ? 'bg-amber-50/20' : isActionRequired ? 'bg-purple-50/20' : ''
                      }`}
                    >
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">
                        <div className="font-medium text-slate-800">
                          {new Date(sub.submitted_at).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(sub.submitted_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      <td className="p-3.5">
                        <div className="font-bold text-slate-900">{sub.pharmacy_name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {sub.pharmacy_code || sub.pharmacy_id} • Inv: {sub.invoice_number}
                        </div>
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span className="capitalize text-slate-600">{sub.current_plan}</span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span
                            className={`capitalize px-2 py-0.5 rounded text-[11px] ${
                              sub.target_plan === 'premium'
                                ? 'bg-blue-100 text-blue-700 font-bold'
                                : sub.target_plan === 'standard'
                                ? 'bg-emerald-100 text-emerald-700 font-bold'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {sub.target_plan}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 capitalize mt-0.5">
                          {sub.billing_cycle} cycle
                        </div>
                      </td>

                      <td className="p-3.5 font-bold text-slate-900 whitespace-nowrap">
                        KES {sub.amount_paid.toLocaleString()}
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        {sub.payment_method === 'BANK_TRANSFER' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            <Building2 className="w-3 h-3" />
                            Bank Transfer
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CreditCard className="w-3 h-3" />
                            M-Pesa (SasaPay)
                          </span>
                        )}
                      </td>

                      <td className="p-3.5">
                        <div className="font-mono font-bold text-slate-900">{sub.transaction_reference}</div>
                        <div className="text-[10px] text-slate-500">Date: {sub.transaction_date}</div>
                        {sub.receipt_url && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewReceiptUrl(sub.receipt_url || null);
                            }}
                            className="inline-flex items-center gap-1 mt-1 text-[10px] text-blue-600 hover:text-blue-800 font-semibold underline cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            <span>View Proof Slip</span>
                          </button>
                        )}
                      </td>

                      <td className="p-3.5 text-slate-600">
                        <div className="font-medium">{sub.payer_name || 'N/A'}</div>
                        <div className="text-[10px] text-slate-400">{sub.payer_phone || ''}</div>
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        {isPending && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                            Awaiting Review
                          </span>
                        )}
                        {isActionRequired && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-300">
                            <AlertTriangle className="w-3 h-3 text-purple-600" />
                            Action Required
                          </span>
                        )}
                        {isApproved && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Approved &amp; Live
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-100 text-red-800 border border-red-300">
                            <XCircle className="w-3 h-3 text-red-600" />
                            Rejected
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => {
                            setActiveSubmission(sub);
                            setActionType(null);
                            setRejectionReason('');
                            setClarificationNotes('');
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isPending || isActionRequired
                              ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          {isPending || isActionRequired ? 'Review & Action' : 'View Details'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspector & Decision Modal */}
      {activeSubmission && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full shadow-2xl border border-slate-200 text-xs animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Header */}
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Payment Review &amp; Activation Inspector
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">ID: {activeSubmission.id}</span>
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">
                  {activeSubmission.pharmacy_name}
                </h3>
              </div>
              <button
                onClick={() => {
                  setActiveSubmission(null);
                  setActionType(null);
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 space-y-5 max-h-[75dvh] overflow-y-auto">
              {/* Target Package Banner */}
              <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-emerald-800 tracking-wider">
                    Requested Package Upgrade
                  </div>
                  <div className="text-base font-bold text-emerald-950 mt-0.5 capitalize flex items-center gap-2">
                    <span className="text-slate-500 font-normal">{activeSubmission.current_plan}</span>
                    <ArrowRight className="w-4 h-4 text-emerald-600" />
                    <span>AfyaCare {activeSubmission.target_plan}</span>
                  </div>
                  <div className="text-xs text-emerald-700 capitalize mt-0.5">
                    {activeSubmission.billing_cycle} billing cycle
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-emerald-700 font-medium">Authoritative Bill</div>
                  <div className="text-lg font-bold text-emerald-950">
                    KES {activeSubmission.amount_paid.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Payment Proof Inspector */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 border-b border-slate-100 pb-1.5 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-500" />
                  Submitted Payment Evidence &amp; Verification Details
                </h4>

                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div>
                    <div className="text-[10px] text-slate-500 font-medium uppercase">Payment Channel</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {activeSubmission.payment_method === 'BANK_TRANSFER'
                        ? 'Bank Deposit / EFT / RTGS'
                        : 'M-Pesa Paybill (Powered by SasaPay)'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-500 font-medium uppercase">Transaction Reference</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5 bg-white px-2 py-1 rounded border border-slate-200 inline-block">
                      {activeSubmission.transaction_reference}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-500 font-medium uppercase">Transaction Date</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {activeSubmission.transaction_date || 'N/A'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-500 font-medium uppercase">Invoice Number</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {activeSubmission.invoice_number}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-500 font-medium uppercase">Payer / Depositor Name</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {activeSubmission.payer_name || 'N/A'}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-500 font-medium uppercase">Payer Contact Mobile</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {activeSubmission.payer_phone || 'N/A'}
                    </div>
                  </div>
                </div>

                {activeSubmission.receipt_url && (
                  <div className="p-3 bg-blue-50/70 rounded-xl border border-blue-200 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                      <div>
                        <div className="font-bold text-blue-950">Payment Proof Document Attached</div>
                        <div className="text-[10px] text-blue-700">
                          {activeSubmission.receipt_filename || 'Payment Slip / Transfer Evidence'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewReceiptUrl(activeSubmission.receipt_url || null)}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-2xs"
                    >
                      View Document
                    </button>
                  </div>
                )}

                {activeSubmission.action_required_notes && (
                  <div className="p-3.5 bg-purple-50 rounded-xl border border-purple-200">
                    <div className="text-[10px] text-purple-700 font-bold uppercase tracking-wider flex items-center gap-1.5 mb-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Clarification Requested from Pharmacy Admin</span>
                    </div>
                    <p className="text-purple-950 font-medium leading-relaxed">{activeSubmission.action_required_notes}</p>
                  </div>
                )}

                {activeSubmission.evidence_notes && (
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="text-[10px] text-slate-500 font-medium uppercase mb-0.5">Evidence Notes / Comments</div>
                    <p className="text-slate-800 leading-relaxed">{activeSubmission.evidence_notes}</p>
                  </div>
                )}
              </div>

              {/* Status & Review History */}
              {(activeSubmission.reviewed_at || (activeSubmission.history && activeSubmission.history.length > 0)) && (
                <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Verification History &amp; Audit Trail</div>
                  {activeSubmission.history && activeSubmission.history.length > 0 ? (
                    <div className="space-y-1.5 border-l-2 border-slate-200 pl-3 ml-1">
                      {activeSubmission.history.map((h, i) => (
                        <div key={i} className="text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{h.status}</span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(h.timestamp).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-slate-600 text-[11px]">
                            {h.actor_name}: {h.notes}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-slate-800 text-xs">
                      Reviewed by <strong className="text-slate-900">{activeSubmission.reviewed_by_name}</strong> on{' '}
                      {new Date(activeSubmission.reviewed_at!).toLocaleString()}
                      {activeSubmission.rejection_reason && (
                        <div className="text-red-700 mt-1 font-semibold">
                          Rejection Reason: {activeSubmission.rejection_reason}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action Form: Approve, Request Info, or Reject */}
              {(activeSubmission.status === 'PENDING_REVIEW' || activeSubmission.status === 'PENDING_APPROVAL' || activeSubmission.status === 'ACTION_REQUIRED') && (
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  {actionType === 'REJECT' ? (
                    <div className="p-4 bg-red-50 rounded-xl border border-red-200 space-y-3">
                      <div className="flex items-center gap-2 text-red-900 font-bold">
                        <AlertTriangle className="w-4 h-4 text-red-600" />
                        Reject Payment Submission
                      </div>
                      <p className="text-red-700 text-xs">
                        Specify why this payment cannot be verified (e.g. invalid reference, amount mismatch, duplicate receipt). This will be communicated to the pharmacy administrator.
                      </p>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">
                          Mandatory Rejection Reason *
                        </label>
                        <textarea
                          rows={3}
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          placeholder="e.g. Reference MP2481028 does not match Diamond Trust Bank (DTB) deposits. Please verify bank slip."
                          className="w-full px-3 py-2 bg-white border border-red-200 rounded-lg text-slate-900 focus:outline-red-500"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          onClick={() => setActionType(null)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          onClick={() => handleReject(activeSubmission)}
                          disabled={actionLoading}
                          className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg cursor-pointer"
                        >
                          {actionLoading ? 'Rejecting...' : 'Confirm Rejection'}
                        </button>
                      </div>
                    </div>
                  ) : actionType === 'REQUEST_INFO' ? (
                    <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 space-y-3">
                      <div className="flex items-center gap-2 text-purple-900 font-bold">
                        <AlertTriangle className="w-4 h-4 text-purple-600" />
                        Request Additional Information / Payment Evidence
                      </div>
                      <p className="text-purple-800 text-xs leading-relaxed">
                        Notify the pharmacy admin that their payment submission requires clarification (e.g. illegible slip, missing bank stamp, or partial amount). The pharmacy admin will receive an in-app action request to update their submission.
                      </p>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">
                          Clarification Required *
                        </label>
                        <textarea
                          rows={3}
                          value={clarificationNotes}
                          onChange={(e) => setClarificationNotes(e.target.value)}
                          placeholder="e.g. The uploaded receipt is cut off at the bottom. Please re-upload the complete bank deposit confirmation slip showing the transaction reference code and date."
                          className="w-full px-3 py-2 bg-white border border-purple-200 rounded-lg text-slate-900 focus:outline-purple-500"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          onClick={() => setActionType(null)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                        >
                          Back
                        </button>
                        <button
                          onClick={() => handleRequestInfo(activeSubmission)}
                          disabled={actionLoading}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg cursor-pointer"
                        >
                          {actionLoading ? 'Sending...' : 'Send Clarification Request'}
                        </button>
                      </div>
                    </div>
                  ) : actionType === 'APPROVE' ? (
                    <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 space-y-3">
                      <div className="flex items-center gap-2 text-emerald-900 font-bold">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        Confirm Approval &amp; Activate {activeSubmission.target_plan.toUpperCase()}
                      </div>
                      <p className="text-emerald-800 leading-relaxed text-xs">
                        By approving, you certify that the payment of{' '}
                        <strong>KES {activeSubmission.amount_paid.toLocaleString()}</strong> has been verified. The system will immediately:
                      </p>
                      <ul className="list-disc pl-5 space-y-1 text-emerald-900 text-xs">
                        <li>Activate AfyaCare <strong>{activeSubmission.target_plan.toUpperCase()}</strong> entitlements</li>
                        <li>Update the billing renewal date for the new cycle</li>
                        <li>Mark Invoice {activeSubmission.invoice_number} as PAID</li>
                        <li>Dispatch a persistent in-app notification and email confirmation to the pharmacy admin</li>
                      </ul>
                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          onClick={() => setActionType(null)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleApprove(activeSubmission)}
                          disabled={actionLoading}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-xs"
                        >
                          <Check className="w-4 h-4" />
                          <span>{actionLoading ? 'Activating Plan...' : 'Authorize & Activate Now'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2.5 pt-2 flex-wrap">
                      <button
                        onClick={() => setActionType('REJECT')}
                        className="px-3.5 py-2.5 rounded-xl font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Reject</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setActionType('REQUEST_INFO')}
                          className="px-3.5 py-2.5 rounded-xl font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <AlertTriangle className="w-4 h-4" />
                          <span>Request Info</span>
                        </button>

                        <button
                          onClick={() => setActionType('APPROVE')}
                          className="px-4 py-2.5 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>Verify &amp; Approve</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                AfyaConnect Anti-Fraud &amp; Commercial Compliance Framework
              </span>
              <button
                onClick={() => {
                  setActiveSubmission(null);
                  setActionType(null);
                }}
                className="px-4 py-1.5 font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECEIPT / PROOF PREVIEW MODAL */}
      {previewReceiptUrl && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white w-full p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Payment Proof Document Preview</h3>
              </div>
              <button
                onClick={() => setPreviewReceiptUrl(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-[70dvh] overflow-y-auto flex items-center justify-center bg-slate-50 rounded-xl p-3 border border-slate-200">
              {previewReceiptUrl.startsWith('data:image/') || previewReceiptUrl.startsWith('http') ? (
                <img
                  src={previewReceiptUrl}
                  alt="Payment Receipt Slip"
                  loading="lazy"
                  decoding="async"
                  className="max-h-[60dvh] max-w-full rounded-lg object-contain shadow-xs"
                />
              ) : (
                <div className="p-8 text-center space-y-3">
                  <FileText className="w-12 h-12 text-slate-400 mx-auto" />
                  <p className="text-slate-600 text-xs font-medium">Document attached as file</p>
                  <a
                    href={previewReceiptUrl}
                    download="payment-proof"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white font-bold rounded-lg text-xs"
                  >
                    Download Proof Document
                  </a>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                onClick={() => setPreviewReceiptUrl(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
