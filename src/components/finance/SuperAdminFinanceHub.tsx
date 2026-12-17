import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileCheck2,
  FileText,
  Landmark,
  Lock,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Unlock,
  Wallet,
} from 'lucide-react';
import { api } from '../../services/api';
import {
  FacilityBillingProfile,
  FacilityCreditAccount,
  FacilityFeeStructure,
  FacilityInvoicePaymentSubmission,
  FacilityPlatformInvoice,
  FinanceAuditLog,
  FinanceDispute,
  FinancePaymentDestination,
  FinanceSettingsVersion,
  FinanceWallet,
  FinancialReconciliationItem,
  PharmacyTenant,
  SettlementJobLog,
  SettlementTransaction,
  WithdrawalBatch,
  WithdrawalRequest,
  ConsultationPaymentSubmission,
  SuspiciousPaymentFlag,
  ReconciliationException,
} from '../../types';
import { CorporateClientPortalView } from './CorporateClientPortalView';
import { SuperAdminMarketplaceFinanceSuite } from './SuperAdminMarketplaceFinanceSuite';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface SuperAdminFinanceHubProps {
  activeSubTab?: string;
  onSubTabChange?: (tab: string) => void;
  pharmacies?: PharmacyTenant[];
}

const fmtKes = (val: number | undefined | null) =>
  `KES ${Number(val || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const FINANCE_TABS = [
  { id: 'finance:dashboard', label: 'Finance Dashboard' },
  { id: 'finance:global_wallet', label: 'Global Wallet (Read-Only)' },
  { id: 'finance:company_wallets', label: 'Company Wallets' },
  { id: 'finance:rider_wallets', label: 'Rider Wallets' },
  { id: 'finance:corporate_billing', label: 'Corporate Billing Rules' },
  { id: 'finance:credit_management', label: 'Facility Credit Limits' },
  { id: 'finance:debt', label: 'Outstanding Debt' },
  { id: 'finance:pnd', label: 'PND Accounts' },
  { id: 'finance:settlements', label: 'Pending Settlements (24h)' },
  { id: 'finance:disputes', label: 'Disputed Funds' },
  { id: 'finance:withdrawals', label: 'Withdrawal Requests' },
  { id: 'finance:batches', label: 'Payment Batches' },
  { id: 'finance:refunds', label: 'Refund Management' },
  { id: 'finance:invoices', label: 'Facility Invoices & Proof' },
  { id: 'finance:consultation_payments', label: 'Pending Consultation Payments' },
  { id: 'finance:reconciliation', label: 'Reconciliation (12 Rules)' },
  { id: 'finance:reports', label: 'Financial Reports' },
  { id: 'finance:audit', label: 'Audit Logs' },
  { id: 'finance:settings', label: 'Finance Settings' },
  { id: 'finance:corporate_portal', label: 'Corporate Portal View' },
  { id: 'finance:split_ledger', label: 'Split Billing & 8-Point Recon' },
  { id: 'finance:gl_accounts', label: 'Double-Entry GL' },
  { id: 'finance:etims', label: 'eTIMS Integrations' },
  { id: 'finance:tax_approvals', label: 'Tax Approvals' },
  { id: 'finance:refunds_cn', label: 'Split Refunds & Credit Notes' },
];

export const SuperAdminFinanceHub: React.FC<SuperAdminFinanceHubProps> = ({
  activeSubTab = 'finance:dashboard',
  onSubTabChange,
  pharmacies = [],
}) => {
  const [subTab, setSubTab] = useState<string>(activeSubTab);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [sasaPayConfig, setSasaPayConfig] = useState<any>(null);

  useEffect(() => {
    api.getSasaPayConfig().then(setSasaPayConfig).catch(() => {});
  }, []);

  const isLiveSasaPay = useMemo(() => {
    if (!sasaPayConfig) return false;
    const baseUrl = String(sasaPayConfig.api_base_url || '').toLowerCase();
    const env = String(sasaPayConfig.environment || '').toUpperCase();
    return env === 'PRODUCTION' || (baseUrl.includes('api.sasapay.app') && !baseUrl.includes('sandbox'));
  }, [sasaPayConfig]);

  const [overview, setOverview] = useState<any>(null);
  const [wallets, setWallets] = useState<
    Array<FinanceWallet & { credit_account?: FacilityCreditAccount; billing_profile?: FacilityBillingProfile }>
  >([]);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('');
  const [facilitySearch, setFacilitySearch] = useState<string>('');
  const [facilityProfileData, setFacilityProfileData] = useState<any>(null);

  const [settlementsData, setSettlementsData] = useState<{
    settlements: SettlementTransaction[];
    job_logs: SettlementJobLog[];
  }>({ settlements: [], job_logs: [] });
  const [disputesData, setDisputesData] = useState<{ disputes: FinanceDispute[]; refunds: any[] }>({
    disputes: [],
    refunds: [],
  });
  const [withdrawalsData, setWithdrawalsData] = useState<{
    withdrawals: WithdrawalRequest[];
    batches: WithdrawalBatch[];
    destinations: FinancePaymentDestination[];
  }>({ withdrawals: [], batches: [], destinations: [] });
  const [invoicesData, setInvoicesData] = useState<{
    invoices: FacilityPlatformInvoice[];
    submissions: FacilityInvoicePaymentSubmission[];
    credit_accounts: FacilityCreditAccount[];
    restrictions: any[];
  }>({ invoices: [], submissions: [], credit_accounts: [], restrictions: [] });
  const [reconItems, setReconItems] = useState<FinancialReconciliationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<FinanceAuditLog[]>([]);
  const [settingsData, setSettingsData] = useState<{
    current: FinanceSettingsVersion;
    history: FinanceSettingsVersion[];
  } | null>(null);
  const [reportsData, setReportsData] = useState<any>(null);

  // Forms & Modals
  const [billingDraft, setBillingDraft] = useState<Partial<FacilityBillingProfile> & { change_reason?: string }>({});
  const [pndReasonDraft, setPndReasonDraft] = useState('');
  const [manualInvForm, setManualInvForm] = useState({
    facility_id: '',
    invoice_type: 'combined_platform_dues' as FacilityPlatformInvoice['invoice_type'],
    custom_description: '',
    custom_amount_kes: '',
  });
  const [verifyModalSub, setVerifyModalSub] = useState<FacilityInvoicePaymentSubmission | null>(null);
  const [verifyDraft, setVerifyDraft] = useState({
    action: 'verify_and_allocate' as 'verify_and_allocate' | 'reject' | 'request_evidence',
    verified_amount_kes: '',
    notes: '',
  });
  const [settingsDraft, setSettingsDraft] = useState<Partial<FinanceSettingsVersion> & { change_reason: string }>({
    change_reason: '',
  });
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [lastBatchCsv, setLastBatchCsv] = useState<{ batch_number: string; csv: string } | null>(null);

  // Module 1.3 Pending Consultation Payments Console State
  const [consultPaymentsData, setConsultPaymentsData] = useState<{
    submissions: ConsultationPaymentSubmission[];
    suspicious_flags: SuspiciousPaymentFlag[];
    summary: { pending_count: number; underpaid_count?: number; verified_count: number; rejected_count: number; flagged_count?: number; flagged_duplicates_count?: number };
  }>({
    submissions: [],
    suspicious_flags: [],
    summary: { pending_count: 0, underpaid_count: 0, verified_count: 0, rejected_count: 0, flagged_count: 0 },
  });
  const [gatewayReconExceptions, setGatewayReconExceptions] = useState<ReconciliationException[]>([]);
  const [consultPayStatusFilter, setConsultPayStatusFilter] = useState<'ALL' | 'PENDING_VERIFICATION' | 'UNDERPAID' | 'VERIFIED' | 'REJECTED'>('ALL');
  const [consultPayDetailTarget, setConsultPayDetailTarget] = useState<ConsultationPaymentSubmission | null>(null);
  const [consultPayRejectTarget, setConsultPayRejectTarget] = useState<ConsultationPaymentSubmission | null>(null);
  const [consultPayRejectReason, setConsultPayRejectReason] = useState('');
  const [consultPayApproveNotes, setConsultPayApproveNotes] = useState<Record<string, string>>({});
  const [consultPayMpesaCodes, setConsultPayMpesaCodes] = useState<Record<string, string>>({});
  const [consultPayInternalNote, setConsultPayInternalNote] = useState('');
  const [consultPayPreviewDoc, setConsultPayPreviewDoc] = useState<{
    title: string;
    url: string;
    downloadUrl: string;
    mime?: string;
    submission?: ConsultationPaymentSubmission;
  } | null>(null);
  const [consultPaySubmitting, setConsultPaySubmitting] = useState(false);

  const isRealMpesaCode = (raw?: string, method?: string) => {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean || /^(TXN-SASA-|STK-|N\/A$|PENDING|AUTO)/i.test(clean) || clean.length < 6) {
      return false;
    }
    return method === 'personal_dtb' ? clean.length >= 6 : /^[A-Z0-9]{8,14}$/.test(clean);
  };

  const billingFormHook = useCreateForm<'corporate_commission_pct'>();
  const manualInvFormHook = useCreateForm<'facility_id' | 'custom_amount_kes'>();
  const verifyFormHook = useCreateForm<'verified_amount_kes'>();
  const settingsFormHook = useCreateForm<'change_reason'>();
  const consultNoteFormHook = useCreateForm<'consult_internal_note'>();
  const consultRejectFormHook = useCreateForm<'reject_reason'>();

  const isConsultSubmissionActionable = (status?: string) => {
    const normalized = String(status || '').toUpperCase();
    return (
      normalized === 'PENDING_VERIFICATION' ||
      normalized === 'PENDING_APPROVAL' ||
      normalized === 'SUBMITTED' ||
      normalized === 'UNDERPAID'
    );
  };

  useEffect(() => {
    if (activeSubTab && activeSubTab.startsWith('finance')) {
      setSubTab(activeSubTab);
    }
  }, [activeSubTab]);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, walRes, stlRes, dispRes, wdrRes, invRes, recRes, audRes, setRes, repRes] = await Promise.all([
        api.getSuperAdminFinanceOverview(),
        api.getFinanceWallets(),
        api.getFinanceSettlements(),
        api.getFinanceDisputes(),
        api.getSuperAdminWithdrawals(),
        api.getSuperAdminFacilityInvoices(),
        api.getFinanceReconciliation(),
        api.getFinanceAuditLogs(),
        api.getFinanceSettings(),
        api.getFinanceReports(),
      ]);
      setOverview(ov);
      setWallets(walRes.wallets || []);
      setSettlementsData(stlRes);
      setDisputesData(dispRes);
      setWithdrawalsData(wdrRes);
      setInvoicesData(invRes);
      setReconItems(recRes.items || []);
      setAuditLogs(audRes.audit_logs || []);
      setSettingsData(setRes);
      setSettingsDraft({ ...setRes.current, change_reason: '' });
      setReportsData(repRes);

      try {
        const [cpRes, gwRecon] = await Promise.all([
          api.getSuperAdminConsultationPayments(),
          api.getReconciliationReport(),
        ]);
        setConsultPaymentsData({
          submissions: cpRes.submissions || [],
          suspicious_flags: cpRes.suspicious_flags || [],
          summary: cpRes.summary || { pending_count: 0, underpaid_count: 0, verified_count: 0, rejected_count: 0, flagged_count: 0 },
        });
        setGatewayReconExceptions(gwRecon?.exceptions || []);
      } catch {
        // fallback cleanly
      }

      const firstFac = (walRes.wallets || []).find((w) => w.owner_type === 'facility');
      const targetFacId = selectedFacilityId || firstFac?.owner_id || pharmacies[0]?.id || '';
      if (targetFacId && !selectedFacilityId) {
        setSelectedFacilityId(targetFacId);
      }
      if (!manualInvForm.facility_id && targetFacId) {
        setManualInvForm((p) => ({ ...p, facility_id: targetFacId }));
      }
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  const refreshConsultationPayments = async () => {
    try {
      const cpRes = await api.getSuperAdminConsultationPayments();
      setConsultPaymentsData({
        submissions: cpRes.submissions || [],
        suspicious_flags: cpRes.suspicious_flags || [],
        summary: cpRes.summary || { pending_count: 0, verified_count: 0, rejected_count: 0, flagged_count: 0 },
      });
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleApproveConsultationPayment = async (sub: ConsultationPaymentSubmission) => {
    const typedCode = String(consultPayMpesaCodes[sub.id] || '').trim().toUpperCase();
    const existingCode = String(sub.mpesa_receipt_number || sub.transaction_reference || '').trim().toUpperCase();
    const finalMpesaCode = typedCode || (isRealMpesaCode(existingCode, sub.payment_method) ? existingCode : '');

    if (!isRealMpesaCode(finalMpesaCode, sub.payment_method)) {
      const errTxt =
        sub.payment_method === 'personal_dtb'
          ? 'Enter a valid DTB Bank transaction reference before confirming payment.'
          : 'M-Pesa transaction code (8–14 characters, e.g. ULF915NSKB) is required to manually confirm this payment.';
      setErrorMsg(errTxt);
      emitAppToast(errTxt, 'error');
      return;
    }

    setConsultPaySubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.approveConsultationPayment(sub.id, {
        notes: consultPayApproveNotes[sub.id] || 'Verified by SuperAdmin',
        mpesa_code: finalMpesaCode,
        sasapay_account: sub.sasapay_account || sub.paybill_account || '500467',
      });
      notify(`Consultation payment ${finalMpesaCode} approved. Receipt ${res.receipt_number} issued and booking confirmed.`);
      await refreshConsultationPayments();
      if (consultPayDetailTarget?.id === sub.id) {
        setConsultPayDetailTarget(res.submission);
      }
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setConsultPaySubmitting(false);
    }
  };

  const handleRejectConsultationPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultPayRejectTarget) return;
    if (
      !consultRejectFormHook.validateFields([
        {
          field: 'reject_reason',
          value: consultPayRejectReason,
          required: true,
          custom: (v) =>
            String(v || '').trim().length < 5 ? 'Rejection reason must be at least 5 characters.' : null,
        },
      ])
    ) {
      return;
    }

    setConsultPaySubmitting(true);
    setErrorMsg(null);
    await consultRejectFormHook.runSubmit(async () => {
      try {
        const res = await api.rejectConsultationPayment(consultPayRejectTarget.id, consultPayRejectReason.trim());
        notify(`Consultation payment ${consultPayRejectTarget.transaction_reference} rejected. Reserved slot released.`);
        setConsultPayRejectTarget(null);
        setConsultPayRejectReason('');
        consultRejectFormHook.resetFormState();
        await refreshConsultationPayments();
        if (consultPayDetailTarget?.id === res.submission.id) {
          setConsultPayDetailTarget(res.submission);
        }
      } finally {
        setConsultPaySubmitting(false);
      }
    });
  };

  const handleAddConsultPaymentNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultPayDetailTarget) return;
    if (
      !consultNoteFormHook.validateFields([
        { field: 'consult_internal_note', value: consultPayInternalNote, required: true },
      ])
    ) {
      return;
    }

    setConsultPaySubmitting(true);
    await consultNoteFormHook.runSubmit(async () => {
      try {
        const res = await api.addConsultationPaymentNote(consultPayDetailTarget.id, consultPayInternalNote.trim());
        setConsultPayDetailTarget(res.submission);
        setConsultPayInternalNote('');
        consultNoteFormHook.resetFormState();
        await refreshConsultationPayments();
        notify('Internal verification note logged.');
      } finally {
        setConsultPaySubmitting(false);
      }
    });
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (subTab === 'finance:consultation_payments') {
      refreshConsultationPayments();
    }
  }, [subTab]);

  useEffect(() => {
    const trySelectPendingSubmission = (detail?: { id?: string; refNumber?: string }) => {
      let target = detail;
      if (!target) {
        try {
          const raw = sessionStorage.getItem('afya_selected_consult_payment');
          if (!raw) return;
          target = JSON.parse(raw);
        } catch {
          return;
        }
      }
      if (!target || (!target.id && !target.refNumber)) return;
      const match = consultPaymentsData.submissions.find(
        (s) =>
          (target!.id && s.id === target!.id) ||
          (target!.refNumber && s.booking_reference === target!.refNumber)
      );
      if (match) {
        setConsultPayDetailTarget(match);
        try {
          sessionStorage.removeItem('afya_selected_consult_payment');
        } catch {
          // ignore
        }
      }
    };

    trySelectPendingSubmission();
    const onSelected = (ev: Event) => {
      const ce = ev as CustomEvent;
      trySelectPendingSubmission(ce.detail);
    };
    window.addEventListener('afya-selected-consult-payment-changed', onSelected);
    return () => window.removeEventListener('afya-selected-consult-payment-changed', onSelected);
  }, [consultPaymentsData.submissions]);

  useEffect(() => {
    if (!selectedFacilityId) return;
    api
      .getFacilityFinancialProfile(selectedFacilityId)
      .then((res) => {
        setFacilityProfileData(res);
        setBillingDraft({ ...res.billing_profile, change_reason: '' });
      })
      .catch(() => {});
  }, [selectedFacilityId]);

  const facilityWallets = useMemo(
    () =>
      wallets.filter(
        (w) =>
          w.owner_type === 'facility' &&
          (!facilitySearch.trim() ||
            w.owner_name.toLowerCase().includes(facilitySearch.toLowerCase()) ||
            w.wallet_code.toLowerCase().includes(facilitySearch.toLowerCase()))
      ),
    [wallets, facilitySearch]
  );

  const riderWallets = useMemo(() => wallets.filter((w) => w.owner_type === 'rider'), [wallets]);

  const switchTab = (t: string) => {
    setSubTab(t);
    onSubTabChange?.(t);
  };

  const handleSaveFacilityBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFacilityId) return;
    setErrorMsg(null);
    await billingFormHook.runSubmit(async () => {
      await api.updateFacilityBillingProfile(selectedFacilityId, billingDraft);
      notify('Facility fee & credit profile updated cleanly (historical records preserved).');
      await loadAll();
      const refreshed = await api.getFacilityFinancialProfile(selectedFacilityId);
      setFacilityProfileData(refreshed);
    });
  };

  const handleActivatePnd = async (facId: string) => {
    const reason = pndReasonDraft.trim() || 'SuperAdmin compliance & overdue settlement review hold';
    setErrorMsg(null);
    try {
      await api.activateFacilityPnd(facId, { trigger_reason: 'manual_superadmin_hold', reason_details: reason });
      setPndReasonDraft('');
      notify('Post No Debit (PND) activated for facility.');
      await loadAll();
      if (selectedFacilityId === facId) {
        setFacilityProfileData(await api.getFacilityFinancialProfile(facId));
      }
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleLiftPnd = async (facId: string, force = false) => {
    setErrorMsg(null);
    try {
      await api.liftFacilityPnd(facId, { lift_reason: 'Verified clearance by SuperAdmin Treasury', force });
      notify('ACCOUNT RESTORED – Financial restrictions lifted.');
      await loadAll();
      if (selectedFacilityId === facId) {
        setFacilityProfileData(await api.getFacilityFinancialProfile(facId));
      }
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleRunSettlements = async () => {
    setErrorMsg(null);
    try {
      const res = await api.runSettlementReleaseProcessor();
      notify(
        `Settlement Job ${res.job.run_ref}: Released ${res.job.released_count} items (${fmtKes(res.job.released_amount_kes)}), Recovered Debt ${fmtKes(res.job.recovered_debt_kes)}.`
      );
      await loadAll();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleResolveDispute = async (disputeId: string, resolution: 'refund_customer' | 'release_to_facility') => {
    setErrorMsg(null);
    try {
      await api.resolveFinanceDispute(disputeId, {
        resolution,
        resolution_notes:
          resolution === 'refund_customer'
            ? 'SuperAdmin authorized customer refund from disputed funds'
            : 'SuperAdmin verified delivery/service fulfillment & released funds to facility',
      });
      notify(`Dispute ${resolution === 'refund_customer' ? 'refunded to customer' : 'released to facility'}.`);
      await loadAll();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleVerifySubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyModalSub) return;
    if (verifyDraft.action === 'verify_and_allocate') {
      if (
        !verifyFormHook.validateFields([
          {
            field: 'verified_amount_kes',
            value: verifyDraft.verified_amount_kes,
            required: true,
            custom: (v) => (!(Number(v) > 0) ? 'Enter a valid verified amount greater than 0.' : null),
          },
        ])
      ) {
        return;
      }
    }

    setErrorMsg(null);
    await verifyFormHook.runSubmit(async () => {
      const res = await api.verifyFacilityInvoicePayment(verifyModalSub.id, {
        action: verifyDraft.action,
        verified_amount_kes:
          verifyDraft.action === 'verify_and_allocate' && verifyDraft.verified_amount_kes
            ? Number(verifyDraft.verified_amount_kes)
            : undefined,
        notes: verifyDraft.notes || undefined,
      });
      setVerifyModalSub(null);
      verifyFormHook.resetFormState();
      notify(
        verifyDraft.action === 'verify_and_allocate'
          ? `Payment verified & allocated. Remaining facility debt: ${fmtKes(res.credit_account?.current_debt_kes)}.`
          : `Submission marked ${verifyDraft.action.replace(/_/g, ' ')}.`
      );
      await loadAll();
    });
  };

  const handleCreateManualInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !manualInvFormHook.validateFields([
        { field: 'facility_id', value: manualInvForm.facility_id, required: true },
        ...(manualInvForm.custom_amount_kes
          ? [
              {
                field: 'custom_amount_kes' as const,
                value: manualInvForm.custom_amount_kes,
                custom: (v: any) => (!(Number(v) > 0) ? 'Enter a positive amount or leave blank.' : null),
              },
            ]
          : []),
      ])
    ) {
      return;
    }

    setErrorMsg(null);
    await manualInvFormHook.runSubmit(async () => {
      const custom_items =
        manualInvForm.custom_amount_kes && Number(manualInvForm.custom_amount_kes) > 0
          ? [
              {
                description: manualInvForm.custom_description || 'AfyaConnect Platform Settlement Dues',
                quantity: 1,
                unit_amount_kes: Number(manualInvForm.custom_amount_kes),
              },
            ]
          : undefined;
      const res = await api.createFacilityPlatformInvoice(manualInvForm.facility_id, {
        invoice_type: manualInvForm.invoice_type,
        custom_items,
      });
      setManualInvForm((p) => ({ ...p, custom_description: '', custom_amount_kes: '' }));
      manualInvFormHook.resetFormState();
      notify(`Issued facility invoice ${res.invoice.invoice_number} for ${fmtKes(res.invoice.total_amount_kes)}.`);
      await loadAll();
    });
  };

  const handleCreateBatch = async () => {
    setErrorMsg(null);
    try {
      const res = await api.createWithdrawalBatch(batchSelectedIds.length > 0 ? batchSelectedIds : undefined);
      setBatchSelectedIds([]);
      setLastBatchCsv({ batch_number: res.batch.batch_number, csv: res.csv });
      notify(`Created payout batch ${res.batch.batch_number} (${res.batch.total_requests} requests · ${fmtKes(res.batch.total_amount_kes)}).`);
      await loadAll();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const downloadCsvString = (filename: string, csvText: string) => {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunRecon = async () => {
    setErrorMsg(null);
    try {
      const res = await api.runFinanceReconciliation();
      notify(`12-Rule Reconciliation Check completed: ${res.checked_rules} checks, ${res.discrepancies_found} discrepancy alert(s).`);
      await loadAll();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            AfyaConnect Global Treasury &amp; Control Tower · Strict Double-Entry Minor-Unit Ledger
          </p>
          <h1 className="text-lg font-bold text-slate-900 mt-0.5">
            Finance, Wallets, Corporate Billing, Credit &amp; PND Operations
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Platform revenues, facility custodial wallets, rider payouts, 24h holding windows, facility debt recovery, and 12-rule reconciliation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Treasury</span>
          </button>
          <button
            type="button"
            onClick={handleRunSettlements}
            className="px-3 py-2 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            Run 24h Release Job
          </button>
          <button
            type="button"
            onClick={handleRunRecon}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Run Reconciliation</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Compact Sub-Nav Strip */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
        {FINANCE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => switchTab(t.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subTab === t.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. GLOBAL FINANCE DASHBOARD */}
      {(subTab === 'finance:dashboard' || subTab === 'finance') && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Consolidated Platform Custody Total</span>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {fmtKes(overview.consolidated_total_kes)}
              </p>
              <span className="text-[11px] text-slate-400">Read-Only Sum Across All Segregated Wallets</span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">AfyaConnect Net Platform Revenue</span>
              <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {fmtKes(overview.platform_own_revenue?.available_kes)}
              </p>
              <span className="text-[11px] text-slate-400">Commissions + Corporate Fees + Verified Dues</span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Facility Custody Liability</span>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {fmtKes(overview.facility_wallets_aggregate?.total_kes)}
              </p>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                Pending {fmtKes(overview.facility_wallets_aggregate?.pending_kes)} · Avail {fmtKes(overview.facility_wallets_aggregate?.available_kes)}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs text-slate-500">Outstanding Facility Debt / PND</span>
              <p className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-1">
                {fmtKes(overview.facility_debt?.total_outstanding_kes)}
              </p>
              <span className="text-[11px] text-slate-500">
                {overview.counters?.pnd_restricted_facilities_count || 0} PND Restricted Facilities
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <button
              type="button"
              onClick={() => switchTab('finance:withdrawals')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left cursor-pointer"
            >
              <span className="text-slate-500">Pending Withdrawals</span>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {overview.counters?.pending_withdrawals_count || 0} ({fmtKes(overview.counters?.pending_withdrawals_kes)})
              </p>
            </button>
            <button
              type="button"
              onClick={() => switchTab('finance:invoices')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left cursor-pointer"
            >
              <span className="text-slate-500">Invoice Proofs Awaiting Verification</span>
              <p className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
                {overview.counters?.pending_payment_verifications_count || 0}
              </p>
            </button>
            <button
              type="button"
              onClick={() => switchTab('finance:consultation_payments')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left cursor-pointer"
            >
              <span className="text-slate-500">Pending Consultation Payments</span>
              <p className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
                {consultPaymentsData.summary?.pending_count || 0}
              </p>
            </button>
            <button
              type="button"
              onClick={() => switchTab('finance:disputes')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left cursor-pointer"
            >
              <span className="text-slate-500">Open Disputes</span>
              <p className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">
                {overview.counters?.open_disputes_count || 0} ({fmtKes(overview.counters?.open_disputes_kes)})
              </p>
            </button>
            <button
              type="button"
              onClick={() => switchTab('finance:reconciliation')}
              className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 text-left cursor-pointer"
            >
              <span className="text-slate-500">Unmatched Reconciliation Alerts</span>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {(overview.counters?.unmatched_reconciliation_count || 0) + gatewayReconExceptions.filter((e) => e.status === 'OPEN').length}
              </p>
            </button>
          </div>
        </div>
      )}

      {/* 2. GLOBAL WALLET (READ-ONLY CONSOLIDATED BREAKDOWN) */}
      {subTab === 'finance:global_wallet' && overview && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Consolidated Global Wallet (Strictly Read-Only Aggregate)
              </h2>
              <p className="text-slate-500">
                Segregates Klinik Telehealth Platform Revenue, Pharmacy/Centre Custody Liabilities, Rider Payables, Pending Settlements, and Disputed Holds. Direct balance edits are blocked at ledger level.
              </p>
            </div>
            <span className="font-mono font-bold text-slate-900 text-sm">
              TOTAL POOL: {fmtKes(overview.consolidated_total_kes)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-slate-900">01. AfyaConnect Platform Revenue</h3>
              <div className="flex justify-between">
                <span className="text-slate-500">Available Revenue</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700">
                  {fmtKes(overview.platform_own_revenue?.available_kes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pending</span>
                <span className="font-mono tabular-nums">{fmtKes(overview.platform_own_revenue?.pending_kes)}</span>
              </div>
            </div>
            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-slate-900">02. Healthcare Facilities Custody</h3>
              <div className="flex justify-between">
                <span className="text-slate-500">Pending Settlement (24h)</span>
                <span className="font-mono tabular-nums text-amber-700">
                  {fmtKes(overview.facility_wallets_aggregate?.pending_kes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Available</span>
                <span className="font-mono tabular-nums font-bold">
                  {fmtKes(overview.facility_wallets_aggregate?.available_kes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Disputed Locked</span>
                <span className="font-mono tabular-nums text-rose-700">
                  {fmtKes(overview.facility_wallets_aggregate?.disputed_kes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Reserved for Withdrawal</span>
                <span className="font-mono tabular-nums">
                  {fmtKes(overview.facility_wallets_aggregate?.reserved_withdrawal_kes)}
                </span>
              </div>
            </div>
            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <h3 className="font-bold text-slate-900">03. Courier Riders Payables</h3>
              <div className="flex justify-between">
                <span className="text-slate-500">Pending Earnings</span>
                <span className="font-mono tabular-nums text-amber-700">
                  {fmtKes(overview.rider_wallets_aggregate?.pending_kes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Available Withdrawable</span>
                <span className="font-mono tabular-nums font-bold">
                  {fmtKes(overview.rider_wallets_aggregate?.available_kes)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Reserved Withdrawals</span>
                <span className="font-mono tabular-nums">
                  {fmtKes(overview.rider_wallets_aggregate?.reserved_withdrawal_kes)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. COMPANY WALLETS (SEARCHABLE DROPDOWN + FULL PROFILE) */}
      {(subTab === 'finance:company_wallets' ||
        subTab === 'finance:corporate_billing' ||
        subTab === 'finance:credit_management') && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Registered Facilities · Searchable Wallet, Fee Rules &amp; Credit Management
                </h2>
                <p className="text-xs text-slate-500">
                  Each Pharmacy and Professional Centre maintains its own independent fee contract, credit limit, PND state, and double-entry wallet.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={facilitySearch}
                    onChange={(e) => setFacilitySearch(e.target.value)}
                    placeholder="Filter facility name..."
                    className="pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <select
                  value={selectedFacilityId}
                  onChange={(e) => setSelectedFacilityId(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white min-w-[260px]"
                >
                  <option value="">Select Facility Financial Profile...</option>
                  {facilityWallets.map((w) => (
                    <option key={w.owner_id} value={w.owner_id}>
                      {w.owner_name} ({w.facility_type === 'professional_centre' ? 'Centre' : 'Pharmacy'}) · Avail {fmtKes(w.available_balance_kes)}{w.is_pnd_active ? ' [PND]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {facilityProfileData && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 1 Col: Wallet & PND Controls */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{facilityProfileData.facility.name}</h3>
                    <p className="font-mono text-[11px] text-slate-500">
                      {facilityProfileData.wallet.wallet_code} · {facilityProfileData.facility.facility_type}
                    </p>
                  </div>
                  <span
                    className={`font-bold uppercase text-[11px] ${
                      facilityProfileData.pnd_state.is_pnd_active ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {facilityProfileData.pnd_state.is_pnd_active ? 'PND RESTRICTED' : 'ACTIVE'}
                  </span>
                </div>

                <div className="space-y-2 divide-y divide-slate-100">
                  <div className="pt-1 flex justify-between">
                    <span className="text-slate-500">Total Balance</span>
                    <span className="font-mono font-bold tabular-nums">{fmtKes(facilityProfileData.wallet.total_balance_kes)}</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-slate-500">Pending (24h Hold)</span>
                    <span className="font-mono tabular-nums text-amber-700">{fmtKes(facilityProfileData.wallet.pending_settlement_kes)}</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-slate-500">Available / Withdrawable</span>
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      {fmtKes(facilityProfileData.wallet.available_balance_kes)} ({fmtKes(facilityProfileData.wallet.withdrawable_balance_kes)})
                    </span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-slate-500">Disputed Held</span>
                    <span className="font-mono tabular-nums text-rose-700">{fmtKes(facilityProfileData.wallet.disputed_amount_kes)}</span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-slate-500">Current Facility Debt</span>
                    <span className="font-mono tabular-nums font-bold text-rose-700">
                      {fmtKes(facilityProfileData.credit_account.current_debt_kes)}
                    </span>
                  </div>
                  <div className="pt-2 flex justify-between">
                    <span className="text-slate-500">Approved Credit Limit</span>
                    <span className="font-mono tabular-nums font-bold">
                      {fmtKes(facilityProfileData.credit_account.approved_credit_limit_kes)}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <input
                    value={pndReasonDraft}
                    onChange={(e) => setPndReasonDraft(e.target.value)}
                    placeholder="Reason to place PND hold..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleActivatePnd(facilityProfileData.facility.id)}
                      className="flex-1 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
                    >
                      Activate PND
                    </button>
                    {facilityProfileData.pnd_state.is_pnd_active && (
                      <button
                        type="button"
                        onClick={() => handleLiftPnd(facilityProfileData.facility.id, false)}
                        className="flex-1 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold cursor-pointer"
                      >
                        Verify &amp; Lift PND
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right 2 Cols: Contractual Fee & Credit Config Form */}
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Independent Facility Corporate Fee &amp; Credit Rules (Version {facilityProfileData.billing_profile.version_no})
                    </h3>
                    <p className="text-slate-500">
                      Changes apply forward only — historical fee transactions keep their rate snapshot.
                    </p>
                  </div>
                  <span className="font-mono text-slate-500">{facilityProfileData.billing_profile.corporate_agreement_ref}</span>
                </div>

                <form ref={billingFormHook.formRef} noValidate onSubmit={handleSaveFacilityBilling} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-3">
                    <FormBannerError message={billingFormHook.fieldErrors.form} />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Fee Structure</label>
                    <select
                      value={billingDraft.fee_structure || 'percentage'}
                      onChange={(e) => setBillingDraft({ ...billingDraft, fee_structure: e.target.value as FacilityFeeStructure })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="percentage">Percentage Per Corporate Tx</option>
                      <option value="fixed">Fixed Per Corporate Tx</option>
                      <option value="monthly_subscription">Monthly Subscription Only</option>
                      <option value="combined">Combined (% + Fixed)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Corporate Fee (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={billingDraft.corporate_commission_pct ?? 5}
                      onChange={(e) => setBillingDraft({ ...billingDraft, corporate_commission_pct: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Corporate Fixed Fee (KES)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={billingDraft.corporate_fixed_fee_kes ?? 0}
                      onChange={(e) => setBillingDraft({ ...billingDraft, corporate_fixed_fee_kes: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Customer Order Commission (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={billingDraft.customer_order_commission_pct ?? 5}
                      onChange={(e) => setBillingDraft({ ...billingDraft, customer_order_commission_pct: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Consultation Commission (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={billingDraft.consultation_commission_pct ?? 10}
                      onChange={(e) => setBillingDraft({ ...billingDraft, consultation_commission_pct: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Monthly Subscription (KES)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={billingDraft.monthly_subscription_fee_kes ?? 0}
                      onChange={(e) => setBillingDraft({ ...billingDraft, monthly_subscription_fee_kes: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Approved Credit Limit (KES)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={billingDraft.credit_limit_kes ?? 50000}
                      onChange={(e) => setBillingDraft({ ...billingDraft, credit_limit_kes: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Grace Period (Days)</label>
                    <input
                      type="number"
                      value={billingDraft.grace_period_days ?? 7}
                      onChange={(e) => setBillingDraft({ ...billingDraft, grace_period_days: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Auto-Recovery Rate (%)</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={billingDraft.partial_debt_recovery_pct ?? 100}
                      onChange={(e) => setBillingDraft({ ...billingDraft, partial_debt_recovery_pct: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Audit Change Reason</label>
                    <input
                      value={billingDraft.change_reason || ''}
                      onChange={(e) => setBillingDraft({ ...billingDraft, change_reason: e.target.value })}
                      placeholder="e.g. Q4 Enterprise Pharmacy Credit Review"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex items-end gap-4">
                    <label className="flex items-center gap-2 cursor-pointer py-2">
                      <input
                        type="checkbox"
                        checked={Boolean(billingDraft.overdraft_allowed)}
                        onChange={(e) => setBillingDraft({ ...billingDraft, overdraft_allowed: e.target.checked })}
                      />
                      <span>Overdraft Allowed</span>
                    </label>
                  </div>
                  <div className="sm:col-span-3 flex justify-end gap-2 pt-2">
                    <FormSubmitButton
                      isSubmitting={billingFormHook.isSubmitting}
                      isSlow={billingFormHook.isSlow}
                      label="Save Facility Contract & Credit Rules"
                      loadingLabel="Saving..."
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                    />
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. RIDER WALLETS */}
      {subTab === 'finance:rider_wallets' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Individual Courier Rider Wallets ({riderWallets.length})</h2>
            <span className="font-mono text-slate-500">Strict per-rider segregation</span>
          </div>
          {riderWallets.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No courier rider wallets created yet.</div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Rider</th>
                  <th className="py-2.5 px-4 font-semibold">Wallet Code</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Pending (24h)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Available</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Reserved</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {riderWallets.map((w) => (
                  <tr key={w.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{w.owner_name}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{w.wallet_code}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{fmtKes(w.pending_settlement_kes)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">{fmtKes(w.available_balance_kes)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{fmtKes(w.reserved_withdrawal_kes)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">{fmtKes(w.total_balance_kes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 5. OUTSTANDING FACILITY DEBT & PND ACCOUNTS */}
      {(subTab === 'finance:debt' || subTab === 'finance:pnd') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">
              {subTab === 'finance:pnd' ? 'Post No Debit (PND) Restricted Accounts' : 'Outstanding Facility Debt & Credit Accounts'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Facility</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Current Debt</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Overdue Debt</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Credit Limit</th>
                  <th className="py-2.5 px-4 font-semibold">PND Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {facilityWallets
                  .filter((w) => subTab !== 'finance:pnd' || w.is_pnd_active)
                  .map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900">{w.owner_name}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
                        {fmtKes(w.credit_account?.current_debt_kes)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {fmtKes(w.credit_account?.overdue_debt_kes)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {fmtKes(w.credit_account?.approved_credit_limit_kes)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`font-bold uppercase text-[11px] ${w.is_pnd_active ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {w.is_pnd_active ? 'PND ACTIVE' : 'ACTIVE'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const r = await api.recoverFacilityDebt(w.owner_id);
                              notify(`Recovered ${fmtKes(r.recovered_kes)}. Remaining debt: ${fmtKes(r.remaining_debt_kes)}.`);
                              loadAll();
                            } catch (err: any) {
                              const friendly = sanitizeFriendlyErrorMessage(err?.message);
                              setErrorMsg(friendly);
                              emitAppToast(friendly, 'error');
                            }
                          }}
                          className="px-2.5 py-1 border border-slate-300 rounded font-semibold cursor-pointer hover:bg-slate-50"
                        >
                          Recover From Wallet
                        </button>
                        {w.is_pnd_active ? (
                          <button
                            type="button"
                            onClick={() => handleLiftPnd(w.owner_id, false)}
                            className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold cursor-pointer"
                          >
                            Verify &amp; Lift PND
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleActivatePnd(w.owner_id)}
                            className="px-2.5 py-1 bg-rose-700 text-white rounded font-semibold cursor-pointer"
                          >
                            Apply PND
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. PENDING SETTLEMENTS & 24H JOB LOGS */}
      {subTab === 'finance:settlements' && (
        <div className="space-y-6 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Settlement Holding Queue ({settlementsData.settlements.length})</h2>
              <button
                type="button"
                onClick={handleRunSettlements}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
              >
                Process Eligible Now
              </button>
            </div>
            {settlementsData.settlements.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No settlement transactions posted yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Ref</th>
                      <th className="py-2.5 px-4 font-semibold">Owner</th>
                      <th className="py-2.5 px-4 font-semibold">Source</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Net Wallet Credit</th>
                      <th className="py-2.5 px-4 font-semibold">Release Eligible</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {settlementsData.settlements.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{s.settlement_ref}</td>
                        <td className="py-2.5 px-4">{s.owner_name} ({s.owner_type})</td>
                        <td className="py-2.5 px-4 font-mono">{s.source_type}:{s.source_id}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">{fmtKes(s.net_wallet_credit_kes)}</td>
                        <td className="py-2.5 px-4 font-mono tabular-nums">{new Date(s.release_eligible_at).toLocaleString()}</td>
                        <td className="py-2.5 px-4 uppercase font-bold text-[11px]">{s.status.replace(/_/g, ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. DISPUTED FUNDS & REFUNDS */}
      {(subTab === 'finance:disputes' || subTab === 'finance:refunds') && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Disputed Funds &amp; Refund Governance</h2>
              <p className="text-slate-500">Only SuperAdmin or Finance Officer can resolve disputes or release disputed holds.</p>
            </div>
          </div>
          {disputesData.disputes.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No open or resolved financial disputes.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Dispute #</th>
                    <th className="py-2.5 px-4 font-semibold">Facility &amp; Reason</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Disputed Amount</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">SuperAdmin Resolution</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {disputesData.disputes.map((d) => (
                    <tr key={d.id}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{d.dispute_code}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">{d.facility_name}</span>
                        <span className="text-slate-500">{d.reason}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
                        {fmtKes(d.disputed_amount_kes)}
                      </td>
                      <td className="py-3 px-4 uppercase font-bold text-[11px]">{d.status.replace(/_/g, ' ')}</td>
                      <td className="py-3 px-4 text-right space-x-2">
                        {['open', 'under_review'].includes(d.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleResolveDispute(d.id, 'release_to_facility')}
                              className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold cursor-pointer"
                            >
                              Release to Facility
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolveDispute(d.id, 'refund_customer')}
                              className="px-2.5 py-1 bg-rose-700 text-white rounded font-semibold cursor-pointer"
                            >
                              Refund Customer
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 8. WITHDRAWALS & PAYMENT BATCHES */}
      {(subTab === 'finance:withdrawals' || subTab === 'finance:batches') && (
        <div className="space-y-6 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Withdrawal Requests &amp; Batch Payout Engine ({withdrawalsData.withdrawals.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCreateBatch}
                  className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                >
                  Generate Payout Batch &amp; CSV
                </button>
                {lastBatchCsv && (
                  <button
                    type="button"
                    onClick={() => downloadCsvString(`${lastBatchCsv.batch_number}.csv`, lastBatchCsv.csv)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {lastBatchCsv.batch_number}.csv</span>
                  </button>
                )}
              </div>
            </div>

            {withdrawalsData.withdrawals.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No facility or rider withdrawal requests queued.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Ref</th>
                      <th className="py-2.5 px-4 font-semibold">Beneficiary</th>
                      <th className="py-2.5 px-4 font-semibold">Channel</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {withdrawalsData.withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{w.withdrawal_ref}</td>
                        <td className="py-3 px-4">{w.owner_name} ({w.owner_type})</td>
                        <td className="py-3 px-4">{w.destination_summary}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">{fmtKes(w.net_payout_kes)}</td>
                        <td className="py-3 px-4 uppercase font-bold text-[11px]">{w.status.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {w.status === 'pending_approval' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await api.reviewWithdrawalRequest(w.id, { action: 'approve' });
                                    notify(`Approved withdrawal ${w.withdrawal_ref}`);
                                    emitAppToast(`Approved withdrawal ${w.withdrawal_ref}`, 'success');
                                    loadAll();
                                  } catch (err: any) {
                                    const msg = sanitizeFriendlyErrorMessage(err?.message);
                                    setErrorMsg(msg);
                                    emitAppToast(msg, 'error');
                                  }
                                }}
                                className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await api.reviewWithdrawalRequest(w.id, { action: 'reject', rejection_reason: 'Finance check rejected' });
                                    notify(`Rejected withdrawal ${w.withdrawal_ref}`);
                                    emitAppToast(`Rejected withdrawal ${w.withdrawal_ref}`, 'success');
                                    loadAll();
                                  } catch (err: any) {
                                    const msg = sanitizeFriendlyErrorMessage(err?.message);
                                    setErrorMsg(msg);
                                    emitAppToast(msg, 'error');
                                  }
                                }}
                                className="px-2.5 py-1 bg-rose-700 text-white rounded font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {(w.status === 'approved_queued_for_batch' || w.status === 'batch_exported') && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.confirmWithdrawalPayout(w.id, `MPE-${Date.now().toString().slice(-6)}`);
                                  notify(`Confirmed payout & debited wallet for ${w.withdrawal_ref}`);
                                  emitAppToast(`Confirmed payout for ${w.withdrawal_ref}`, 'success');
                                  loadAll();
                                } catch (err: any) {
                                  const msg = sanitizeFriendlyErrorMessage(err?.message);
                                  setErrorMsg(msg);
                                  emitAppToast(msg, 'error');
                                }
                              }}
                              className="px-2.5 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                            >
                              Confirm Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pending Payment Destinations Verification */}
          {withdrawalsData.destinations.some((d) => d.verification_status === 'pending') && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Payout Destinations Awaiting Verification</h3>
              {withdrawalsData.destinations
                .filter((d) => d.verification_status === 'pending')
                .map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2 border-t border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-900">{d.owner_name}</span> ·{' '}
                      <span className="font-mono text-slate-600">{d.bank_or_provider_name} · {d.account_number}</span>
                    </div>
                    <div className="space-x-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.verifyPaymentDestination(d.id, 'verified');
                            notify(`Verified payout destination ${d.account_number}`);
                            emitAppToast(`Verified payout destination ${d.account_number}`, 'success');
                            loadAll();
                          } catch (err: any) {
                            const msg = sanitizeFriendlyErrorMessage(err?.message);
                            setErrorMsg(msg);
                            emitAppToast(msg, 'error');
                          }
                        }}
                        className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold cursor-pointer"
                      >
                        Verify Channel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.verifyPaymentDestination(d.id, 'rejected');
                            notify(`Rejected payout destination ${d.account_number}`);
                            emitAppToast(`Rejected payout destination ${d.account_number}`, 'success');
                            loadAll();
                          } catch (err: any) {
                            const msg = sanitizeFriendlyErrorMessage(err?.message);
                            setErrorMsg(msg);
                            emitAppToast(msg, 'error');
                          }
                        }}
                        className="px-2.5 py-1 bg-rose-700 text-white rounded font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* 9. FACILITY INVOICES & SUPERADMIN VERIFICATION */}
      {subTab === 'finance:invoices' && (
        <div className="space-y-6 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Issue Facility Platform Dues / Subscription Invoice</h3>
            <form ref={manualInvFormHook.formRef} noValidate onSubmit={handleCreateManualInvoice} className="space-y-3">
              <FormBannerError message={manualInvFormHook.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-start">
                <div>
                  <select
                    name="facility_id"
                    value={manualInvForm.facility_id}
                    onChange={(e) => {
                      setManualInvForm({ ...manualInvForm, facility_id: e.target.value });
                      manualInvFormHook.clearFieldError('facility_id');
                    }}
                    className={getInputErrorClass(
                      manualInvFormHook.fieldErrors.facility_id,
                      'w-full px-3 py-2 border rounded-lg focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  >
                    <option value="">Select Facility...</option>
                    {facilityWallets.map((w) => (
                      <option key={w.owner_id} value={w.owner_id}>
                        {w.owner_name}
                      </option>
                    ))}
                  </select>
                  <FormFieldError message={manualInvFormHook.fieldErrors.facility_id} />
                </div>
                <select
                  value={manualInvForm.invoice_type}
                  onChange={(e) => setManualInvForm({ ...manualInvForm, invoice_type: e.target.value as any })}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="combined_platform_dues">Combined Platform Dues</option>
                  <option value="corporate_commission">Corporate Commission Dues</option>
                  <option value="subscription">Monthly Subscription</option>
                </select>
                <input
                  value={manualInvForm.custom_description}
                  onChange={(e) => setManualInvForm({ ...manualInvForm, custom_description: e.target.value })}
                  placeholder="Optional custom line description"
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
                <div>
                  <input
                    name="custom_amount_kes"
                    type="number"
                    step="0.01"
                    value={manualInvForm.custom_amount_kes}
                    onChange={(e) => {
                      setManualInvForm({ ...manualInvForm, custom_amount_kes: e.target.value });
                      manualInvFormHook.clearFieldError('custom_amount_kes');
                    }}
                    placeholder="Optional custom KES amount"
                    className={getInputErrorClass(
                      manualInvFormHook.fieldErrors.custom_amount_kes,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={manualInvFormHook.fieldErrors.custom_amount_kes} />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={manualInvFormHook.isSubmitting}
                    isSlow={manualInvFormHook.isSlow}
                    label="Issue Invoice"
                    loadingLabel="Issuing..."
                    className="w-full px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                  />
                </div>
              </div>
            </form>
          </div>

          {/* Pending Payment Proof Verifications */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Facility Invoice Payment Proof Queue ({invoicesData.submissions.length})
              </h3>
            </div>
            {invoicesData.submissions.length === 0 ? (
              <div className="p-6 text-center text-slate-500">No facility payment proof submissions yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Submission</th>
                      <th className="py-2.5 px-4 font-semibold">Facility &amp; Invoice</th>
                      <th className="py-2.5 px-4 font-semibold">External Ref</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Submitted KES</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Verify &amp; Allocate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoicesData.submissions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{sub.submission_ref}</td>
                        <td className="py-3 px-4">
                          {sub.facility_name} · <span className="font-mono">{sub.invoice_number}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{sub.external_payment_ref}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                          {fmtKes(sub.submitted_amount_kes)}
                        </td>
                        <td className="py-3 px-4 uppercase font-bold text-[11px]">{sub.status.replace(/_/g, ' ')}</td>
                        <td className="py-3 px-4 text-right">
                          {sub.status !== 'verified_and_allocated' && (
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyModalSub(sub);
                                setVerifyDraft({
                                  action: 'verify_and_allocate',
                                  verified_amount_kes: String(sub.submitted_amount_kes),
                                  notes: '',
                                });
                              }}
                              className="px-3 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Review &amp; Allocate
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 10. 12-RULE & GATEWAY RECONCILIATION ENGINE */}
      {subTab === 'finance:reconciliation' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  SasaPay / M-Pesa Payment Shortfall &amp; Reconciliation Exceptions ({gatewayReconExceptions.filter((e) => e.status === 'OPEN').length} open)
                </h2>
                <p className="text-slate-500 mt-0.5">
                  Flags any booking or invoice where gateway amountPaid differed from amountRequested (including UNDERPAID shortfalls).
                </p>
              </div>
            </div>
            {gatewayReconExceptions.length === 0 ? (
              <div className="p-6 text-center text-emerald-700 font-semibold">
                No SasaPay or consultation payment shortfall exceptions detected.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Booking / Ref</th>
                      <th className="py-2.5 px-4 font-semibold">M-Pesa / SasaPay Code</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Requested</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Paid</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Shortfall</th>
                      <th className="py-2.5 px-4 font-semibold">Details</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gatewayReconExceptions.map((exc) => {
                      const reqAmt = exc.amount_requested ?? exc.amount_expected ?? 0;
                      const paidAmt = exc.amount_paid ?? exc.amount_received ?? 0;
                      const shortfallAmt = exc.shortfall ?? Math.max(0, Math.round((reqAmt - paidAmt) * 100) / 100);
                      return (
                        <tr key={exc.id} className={exc.status === 'OPEN' ? 'bg-rose-50/40' : ''}>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {exc.merchant_reference || exc.transaction_id || exc.id}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {exc.sasapay_transaction_code || '—'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {fmtKes(reqAmt)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {fmtKes(paidAmt)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 font-bold whitespace-nowrap">
                            {fmtKes(shortfallAmt)}
                          </td>
                          <td className="py-3 px-4 text-slate-700 min-w-[220px]">{exc.details}</td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                                exc.status === 'OPEN'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {exc.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {exc.status === 'OPEN' ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await api.resolveReconciliationException(
                                      exc.id,
                                      'Shortfall verified and reconciled by SuperAdmin'
                                    );
                                    notify(`Resolved exception ${exc.merchant_reference || exc.id}`);
                                    await loadAll();
                                  } catch (err: any) {
                                    const msg = sanitizeFriendlyErrorMessage(err?.message);
                                    setErrorMsg(msg);
                                    emitAppToast(msg, 'error');
                                  }
                                }}
                                className="px-2.5 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                              >
                                Mark Resolved
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-500">Resolved</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">12-Rule Financial Reconciliation Exceptions</h2>
              <button
                type="button"
                onClick={handleRunRecon}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
              >
                Run 12-Rule Verification
              </button>
            </div>
            {reconItems.length === 0 ? (
              <div className="p-8 text-center text-emerald-700 font-semibold">
                All 12 financial reconciliation checks are clean. Zero unmatched variances.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Ref</th>
                      <th className="py-2.5 px-4 font-semibold">Discrepancy Type</th>
                      <th className="py-2.5 px-4 font-semibold">Summary</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Variance</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reconItems.map((item) => (
                      <tr key={item.id}>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">{item.reconciliation_ref}</td>
                        <td className="py-3 px-4 font-mono">{item.discrepancy_type}</td>
                        <td className="py-3 px-4">{item.details}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700 font-bold">
                          {fmtKes(item.variance_kes)}
                        </td>
                        <td className="py-3 px-4 uppercase font-bold">{item.status}</td>
                        <td className="py-3 px-4 text-right">
                          {item.status === 'Unmatched' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.resolveFinanceReconciliationItem(item.id, 'Investigated and reconciled by Finance Officer');
                                  notify(`Resolved reconciliation item ${item.reconciliation_ref}`);
                                  emitAppToast(`Resolved reconciliation item ${item.reconciliation_ref}`, 'success');
                                  loadAll();
                                } catch (err: any) {
                                  const msg = sanitizeFriendlyErrorMessage(err?.message);
                                  setErrorMsg(msg);
                                  emitAppToast(msg, 'error');
                                }
                              }}
                              className="px-2.5 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 11. FINANCIAL REPORTS */}
      {subTab === 'finance:reports' && reportsData && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="text-sm font-bold text-slate-900">AfyaConnect Revenue Streams &amp; Facility Position Report</h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Order &amp; Consult Commissions</span>
              <p className="text-base font-bold font-mono tabular-nums mt-1">
                {fmtKes(reportsData.platform_revenue_streams?.transaction_commissions_kes)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Corporate Service Fees Billed</span>
              <p className="text-base font-bold font-mono tabular-nums mt-1">
                {fmtKes(reportsData.platform_revenue_streams?.corporate_service_fees_billed_kes)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Subscription Dues Invoiced</span>
              <p className="text-base font-bold font-mono tabular-nums mt-1">
                {fmtKes(reportsData.platform_revenue_streams?.subscription_dues_invoiced_kes)}
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3">
              <span className="text-slate-500">Total Paid Payouts</span>
              <p className="text-base font-bold font-mono tabular-nums mt-1">
                {fmtKes(reportsData.payouts_summary?.total_paid_withdrawals_kes)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 12. IMMUTABLE AUDIT LOGS */}
      {subTab === 'finance:audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Immutable Finance Audit Trail ({auditLogs.length})</h2>
          </div>
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-500">No financial audit events logged yet.</div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Event</th>
                  <th className="py-2.5 px-4 font-semibold">Actor</th>
                  <th className="py-2.5 px-4 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.slice(0, 100).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-800">{log.event_type}</td>
                    <td className="py-2.5 px-4">{log.actor_name} ({log.actor_role})</td>
                    <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* 13. VERSIONED FINANCE SETTINGS */}
      {subTab === 'finance:settings' && settingsData && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="border-b border-slate-200 pb-3">
            <h2 className="text-sm font-bold text-slate-900">
              Platform Finance Policy Settings (Current v{settingsData.current.version_no})
            </h2>
          </div>
          <form
            ref={settingsFormHook.formRef}
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                !settingsFormHook.validateFields([
                  { field: 'change_reason', value: settingsDraft.change_reason, required: true },
                ])
              ) {
                return;
              }
              await settingsFormHook.runSubmit(async () => {
                await api.updateFinanceSettings(settingsDraft);
                notify('Finance policy settings saved as a new version.');
                settingsFormHook.resetFormState();
                loadAll();
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            <div className="sm:col-span-3">
              <FormBannerError message={settingsFormHook.fieldErrors.form} />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Holding Hours</label>
              <input
                type="number"
                value={settingsDraft.default_holding_hours ?? 24}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, default_holding_hours: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Customer Commission (%)</label>
              <input
                type="number"
                step="0.01"
                value={settingsDraft.default_customer_commission_pct ?? 5}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, default_customer_commission_pct: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Default Corporate Commission (%)</label>
              <input
                type="number"
                step="0.01"
                value={settingsDraft.default_corporate_commission_pct ?? 5}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, default_corporate_commission_pct: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Minimum Withdrawal (KES)</label>
              <input
                type="number"
                value={settingsDraft.min_withdrawal_kes ?? 500}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, min_withdrawal_kes: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Change Reason *</label>
              <input
                name="change_reason"
                value={settingsDraft.change_reason}
                onChange={(e) => {
                  setSettingsDraft({ ...settingsDraft, change_reason: e.target.value });
                  settingsFormHook.clearFieldError('change_reason');
                }}
                placeholder="Reason for updating treasury policy..."
                className={getInputErrorClass(settingsFormHook.fieldErrors.change_reason)}
              />
              <FormFieldError message={settingsFormHook.fieldErrors.change_reason} />
            </div>
            <div className="sm:col-span-3 flex justify-end">
              <FormSubmitButton
                isSubmitting={settingsFormHook.isSubmitting}
                isSlow={settingsFormHook.isSlow}
                label="Publish New Finance Settings Version"
                loadingLabel="Publishing..."
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
              />
            </div>
          </form>
        </div>
      )}

      {/* 14. CORPORATE CLIENT PORTAL EMBED */}
      {subTab === 'finance:corporate_portal' && <CorporateClientPortalView />}

      {/* 14B. MULTI-SELLER INVOICING, SPLIT BILLING, GL & eTIMS SUITE */}
      {(subTab === 'finance:split_ledger' ||
        subTab === 'finance:gl_accounts' ||
        subTab === 'finance:etims' ||
        subTab === 'finance:tax_approvals' ||
        subTab === 'finance:refunds_cn') && (
        <SuperAdminMarketplaceFinanceSuite
          initialSection={
            subTab === 'finance:gl_accounts'
              ? 'gl_accounts'
              : subTab === 'finance:etims'
                ? 'etims'
                : subTab === 'finance:tax_approvals'
                  ? 'tax_approvals'
                  : subTab === 'finance:refunds_cn'
                    ? 'refunds_cn'
                    : 'split_ledger'
          }
          pharmacies={pharmacies}
        />
      )}

      {/* 15. PENDING CONSULTATION PAYMENTS VERIFICATION CONSOLE */}
      {subTab === 'finance:consultation_payments' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Pending Consultation Payments Verification Console
              </h2>
              <p className="text-slate-500 mt-0.5">
                Verify client M-Pesa / Airtel Money / DTB Bank references against AfyaConnect Paybill collections, or review automated SasaPay callback confirmations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['ALL', 'PENDING_VERIFICATION', 'UNDERPAID', 'VERIFIED', 'REJECTED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setConsultPayStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      consultPayStatusFilter === st ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st.replace('_', ' ')}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={refreshConsultationPayments}
                className="px-3 py-1.5 border border-slate-300 hover:bg-slate-50 rounded-lg font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-slate-500">Pending Verification</span>
              <p className="text-lg font-bold font-mono tabular-nums text-amber-700 mt-1">
                {consultPaymentsData.summary?.pending_count || 0}
              </p>
            </div>
            <div className="bg-white border border-rose-200 rounded-xl p-4">
              <span className="text-rose-700 font-semibold">Underpaid / Shortfall</span>
              <p className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">
                {consultPaymentsData.summary?.underpaid_count || 0}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-slate-500">Verified &amp; Confirmed</span>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {consultPaymentsData.summary?.verified_count || 0}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-slate-500">Rejected Submissions</span>
              <p className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">
                {consultPaymentsData.summary?.rejected_count || 0}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-slate-500">Duplicate Ref Flags</span>
              <p className="text-lg font-bold font-mono tabular-nums text-rose-700 mt-1">
                {consultPaymentsData.suspicious_flags.filter((f) => f.status === 'open').length}
              </p>
            </div>
          </div>

          {consultPaymentsData.suspicious_flags.filter((f) => f.status === 'open').length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-900">
                <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Duplicate / Suspicious Transaction Reference Alerts</span>
              </div>
              <div className="divide-y divide-rose-200">
                {consultPaymentsData.suspicious_flags
                  .filter((f) => f.status === 'open')
                  .map((flag) => (
                    <div key={flag.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-rose-900">
                      <span>
                        Ref <strong className="font-mono">{flag.transaction_reference}</strong> · Attempted by{' '}
                        {flag.attempted_by_name}
                        {flag.existing_booking_reference ? ` (Orig: ${flag.existing_booking_reference})` : ''} · {flag.reason}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-rose-700">
                        {flag.created_at.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">Booking &amp; Client</th>
                  <th className="py-3 px-3">Practitioner &amp; Centre</th>
                  <th className="py-3 px-3">Consultation Service</th>
                  <th className="py-3 px-3">Payment Details</th>
                  <th className="py-3 px-3">Amount &amp; Status</th>
                  <th className="py-3 px-3 text-right sticky right-0 bg-slate-50">SuperAdmin Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {consultPaymentsData.submissions.filter(
                  (s) => consultPayStatusFilter === 'ALL' || s.status === consultPayStatusFilter
                ).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No consultation payment submissions match the selected status filter.
                    </td>
                  </tr>
                ) : (
                  consultPaymentsData.submissions
                    .filter((s) => consultPayStatusFilter === 'ALL' || s.status === consultPayStatusFilter)
                    .map((sub) => {
                      const canAct = isConsultSubmissionActionable(sub.status);
                      const hasExistingMpesa = isRealMpesaCode(
                        sub.mpesa_receipt_number || sub.transaction_reference,
                        sub.payment_method
                      );
                      const rowMpesaInput =
                        consultPayMpesaCodes[sub.id] ??
                        (hasExistingMpesa ? (sub.mpesa_receipt_number || sub.transaction_reference) : '');
                      return (
                        <tr
                          key={sub.id}
                          onClick={() => setConsultPayDetailTarget(sub)}
                          className="group hover:bg-slate-50/80 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-3 align-top">
                            <p className="font-mono font-bold text-slate-900 whitespace-nowrap">
                              {sub.booking_reference}
                            </p>
                            <p className="text-slate-800 font-medium mt-0.5">{sub.customer_name}</p>
                            <p className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                              {sub.payment_phone || '—'}
                            </p>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <p className="font-semibold text-slate-900">{sub.professional_name}</p>
                            <p className="text-slate-600 mt-0.5">{sub.facility_name}</p>
                            <p className="font-mono tabular-nums text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">
                              {sub.submitted_at.slice(0, 16).replace('T', ' ')}
                            </p>
                          </td>
                          <td className="py-3 px-3 align-top max-w-[200px]">
                            <p className="text-slate-800 font-medium leading-snug">{sub.service_name}</p>
                            <p className="text-[11px] text-slate-500 uppercase font-semibold mt-0.5">
                              {sub.consultation_mode}
                              {sub.scheduled_date ? ` · ${sub.scheduled_date}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <p className="font-mono font-bold text-slate-900 whitespace-nowrap">
                              {sub.mpesa_receipt_number || sub.transaction_reference}
                            </p>
                            <p className="text-slate-600 mt-0.5 whitespace-nowrap">
                              {sub.payment_method.replace(/_/g, ' ')}
                              {(sub.sasapay_account || sub.paybill_account) && (
                                <span className="ml-1 font-mono text-[10px] text-slate-500">
                                  · Acc {sub.sasapay_account || sub.paybill_account}
                                </span>
                              )}
                            </p>
                            {sub.checkout_request_id && (
                              <p className="font-mono text-[10px] text-slate-400 truncate max-w-[170px]" title={sub.checkout_request_id}>
                                Checkout: {sub.checkout_request_id}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top">
                            <p className="font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                              {fmtKes(sub.amount_paid_kes ?? sub.amount_kes)}
                            </p>
                            {sub.amount_requested_kes !== undefined && (sub.shortfall_kes || 0) > 0.01 && (
                              <p className="font-mono tabular-nums text-[10px] text-rose-700 font-semibold whitespace-nowrap">
                                Req: {fmtKes(sub.amount_requested_kes)} · Shortfall: {fmtKes(sub.shortfall_kes)}
                              </p>
                            )}
                            <p
                              className={`font-bold uppercase text-[11px] mt-0.5 whitespace-nowrap ${
                                sub.status === 'VERIFIED'
                                  ? 'text-emerald-700'
                                  : sub.status === 'REJECTED' || sub.status === 'UNDERPAID'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {sub.status === 'PENDING_VERIFICATION' ? 'Pending Verification' : sub.status}
                            </p>
                            {sub.receipt_number && (
                              <p className="font-mono text-[10px] text-emerald-700 whitespace-nowrap">
                                {sub.receipt_number}
                              </p>
                            )}
                          </td>
                          <td
                            className="py-3 px-3 text-right align-top sticky right-0 bg-white group-hover:bg-slate-50"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex flex-col items-end gap-1.5">
                              {canAct && (
                                <div className="flex flex-col items-end gap-1.5">
                                  <input
                                    type="text"
                                    value={rowMpesaInput}
                                    onChange={(e) =>
                                      setConsultPayMpesaCodes((p) => ({
                                        ...p,
                                        [sub.id]: e.target.value.toUpperCase(),
                                      }))
                                    }
                                    placeholder={
                                      sub.payment_method === 'personal_dtb'
                                        ? 'DTB Ref (required)'
                                        : 'M-Pesa Code e.g. ULF915NSKB'
                                    }
                                    className="w-44 px-2 py-1 border border-slate-300 rounded font-mono text-[11px] uppercase bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  />
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={
                                        consultPaySubmitting ||
                                        !isRealMpesaCode(rowMpesaInput, sub.payment_method)
                                      }
                                      onClick={() => handleApproveConsultationPayment(sub)}
                                      title={
                                        !isRealMpesaCode(rowMpesaInput, sub.payment_method)
                                          ? 'Enter M-Pesa transaction code to confirm'
                                          : 'Confirm Payment'
                                      }
                                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      Confirm Payment
                                    </button>
                                    <button
                                      type="button"
                                      disabled={consultPaySubmitting}
                                      onClick={() => {
                                        setConsultPayRejectTarget(sub);
                                        setConsultPayRejectReason('');
                                      }}
                                      className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-md font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                </div>
                              )}
                              <div className="inline-flex items-center gap-1.5">
                                {sub.signed_attachment_preview_url && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConsultPayPreviewDoc({
                                        title: `${sub.booking_reference} · ${sub.payment_method} Proof`,
                                        url: sub.signed_attachment_preview_url!,
                                        downloadUrl:
                                          sub.signed_attachment_download_url || sub.signed_attachment_preview_url!,
                                        mime: sub.attachment_mime,
                                        submission: sub,
                                      })
                                    }
                                    className="px-2.5 py-1 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    Verify Proof
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConsultPayDetailTarget(sub)}
                                  className="px-2.5 py-1 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded font-semibold cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  Details
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: VERIFY & ALLOCATE FACILITY INVOICE PAYMENT */}
      {verifyModalSub && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-start justify-center sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Verify Facility Payment · {verifyModalSub.submission_ref}
              </h3>
              <button type="button" onClick={() => setVerifyModalSub(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <p className="text-slate-600">
              Facility: <strong>{verifyModalSub.facility_name}</strong> · Ref:{' '}
              <span className="font-mono font-bold text-slate-900">{verifyModalSub.external_payment_ref}</span>
            </p>
            <form ref={verifyFormHook.formRef} noValidate onSubmit={handleVerifySubmission} className="space-y-3">
              <FormBannerError message={verifyFormHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Verification Decision</label>
                <select
                  value={verifyDraft.action}
                  onChange={(e) => {
                    setVerifyDraft({ ...verifyDraft, action: e.target.value as any });
                    verifyFormHook.clearFieldError('verified_amount_kes');
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="verify_and_allocate">Verify &amp; Allocate Payment</option>
                  <option value="request_evidence">Request Additional Evidence</option>
                  <option value="reject">Reject Unmatched Payment</option>
                </select>
              </div>
              {verifyDraft.action === 'verify_and_allocate' && (
                <div>
                  <label className="block font-semibold mb-1">Verified Amount (KES)</label>
                  <input
                    name="verified_amount_kes"
                    type="number"
                    step="0.01"
                    value={verifyDraft.verified_amount_kes}
                    onChange={(e) => {
                      setVerifyDraft({ ...verifyDraft, verified_amount_kes: e.target.value });
                      verifyFormHook.clearFieldError('verified_amount_kes');
                    }}
                    className={getInputErrorClass(
                      verifyFormHook.fieldErrors.verified_amount_kes,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={verifyFormHook.fieldErrors.verified_amount_kes} />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Verification Notes</label>
                <textarea
                  rows={2}
                  value={verifyDraft.notes}
                  onChange={(e) => setVerifyDraft({ ...verifyDraft, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setVerifyModalSub(null);
                    verifyFormHook.resetFormState();
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={verifyFormHook.isSubmitting}
                  isSlow={verifyFormHook.isSlow}
                  label="Confirm Decision"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONSULTATION PAYMENT DETAILS & AUDIT TRAIL */}
      {consultPayDetailTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-start justify-center sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 break-words">
                  Consultation Payment Record · {consultPayDetailTarget.booking_reference}
                </h3>
                <p className="text-slate-500 break-words">
                  {consultPayDetailTarget.customer_name} · {consultPayDetailTarget.facility_name} ·{' '}
                  {fmtKes(consultPayDetailTarget.amount_paid_kes ?? consultPayDetailTarget.amount_kes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConsultPayDetailTarget(null)}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            {(consultPayDetailTarget.status === 'UNDERPAID' || (consultPayDetailTarget.shortfall_kes || 0) > 0.01) && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 space-y-1">
                <p className="font-bold">
                  UNDERPAID SHORTFALL FLAGGED: {fmtKes(consultPayDetailTarget.shortfall_kes)}
                </p>
                <p>
                  Requested: <span className="font-mono font-semibold">{fmtKes(consultPayDetailTarget.amount_requested_kes)}</span>{' '}
                  · Collected: <span className="font-mono font-semibold">{fmtKes(consultPayDetailTarget.amount_paid_kes ?? consultPayDetailTarget.amount_kes)}</span>{' '}
                  · Shortfall: <span className="font-mono font-bold text-rose-700">{fmtKes(consultPayDetailTarget.shortfall_kes)}</span>
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <span className="text-slate-500">Transaction Reference</span>
                <p className="font-mono font-bold text-slate-900 mt-0.5 break-all">{consultPayDetailTarget.transaction_reference}</p>
              </div>
              <div className="min-w-0">
                <span className="text-slate-500">Payment Method</span>
                <p className="font-semibold text-slate-900 mt-0.5">{consultPayDetailTarget.payment_method}</p>
              </div>
              <div className="min-w-0">
                <span className="text-slate-500">Payment Phone / Account</span>
                <p className="font-mono text-slate-900 mt-0.5 break-all">{consultPayDetailTarget.payment_phone || consultPayDetailTarget.account_holder_name || '—'}</p>
              </div>
              <div className="min-w-0">
                <span className="text-slate-500">Transaction Date &amp; Time</span>
                <p className="font-mono tabular-nums text-slate-900 mt-0.5">
                  {consultPayDetailTarget.transaction_date} {consultPayDetailTarget.transaction_time || ''}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-slate-500">Verification Status</span>
                <p className="font-bold text-slate-900 mt-0.5">{consultPayDetailTarget.status}</p>
              </div>
              {consultPayDetailTarget.receipt_number && (
                <div className="min-w-0">
                  <span className="text-slate-500">Issued Receipt</span>
                  <p className="font-mono font-bold text-emerald-700 mt-0.5 break-all">{consultPayDetailTarget.receipt_number}</p>
                </div>
              )}
            </div>

            {consultPayDetailTarget.rejection_reason && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
                <strong>Rejection Reason:</strong> {consultPayDetailTarget.rejection_reason}
              </div>
            )}

            {consultPayDetailTarget.signed_attachment_preview_url && (
              <div className="flex items-center justify-between border border-slate-200 rounded-lg p-3">
                <span className="font-semibold text-slate-800">
                  Attachment: {consultPayDetailTarget.attachment_name || 'Payment Proof'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setConsultPayPreviewDoc({
                        title: `${consultPayDetailTarget.booking_reference} · Attachment`,
                        url: consultPayDetailTarget.signed_attachment_preview_url!,
                        downloadUrl:
                          consultPayDetailTarget.signed_attachment_download_url ||
                          consultPayDetailTarget.signed_attachment_preview_url!,
                        mime: consultPayDetailTarget.attachment_mime,
                        submission: consultPayDetailTarget,
                      })
                    }
                    className="px-3 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                  >
                    Preview Proof
                  </button>
                  <a
                    href={consultPayDetailTarget.signed_attachment_download_url || consultPayDetailTarget.signed_attachment_preview_url}
                    download={consultPayDetailTarget.attachment_name || 'payment-proof'}
                    className="px-3 py-1 border border-slate-300 text-slate-700 rounded font-semibold"
                  >
                    Download
                  </a>
                </div>
              </div>
            )}

            {isConsultSubmissionActionable(consultPayDetailTarget.status) && (
              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    type="text"
                    value={
                      consultPayMpesaCodes[consultPayDetailTarget.id] ??
                      (isRealMpesaCode(
                        consultPayDetailTarget.mpesa_receipt_number || consultPayDetailTarget.transaction_reference,
                        consultPayDetailTarget.payment_method
                      )
                        ? consultPayDetailTarget.mpesa_receipt_number || consultPayDetailTarget.transaction_reference
                        : '')
                    }
                    onChange={(e) =>
                      setConsultPayMpesaCodes((p) => ({
                        ...p,
                        [consultPayDetailTarget.id]: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="M-Pesa Code (required, e.g. ULF915NSKB)"
                    className="sm:w-56 px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                  />
                  <input
                    type="text"
                    value={consultPayApproveNotes[consultPayDetailTarget.id] || ''}
                    onChange={(e) =>
                      setConsultPayApproveNotes((p) => ({ ...p, [consultPayDetailTarget.id]: e.target.value }))
                    }
                    placeholder="Optional approval verification note..."
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={
                      consultPaySubmitting ||
                      !isRealMpesaCode(
                        consultPayMpesaCodes[consultPayDetailTarget.id] ??
                          consultPayDetailTarget.mpesa_receipt_number ??
                          consultPayDetailTarget.transaction_reference,
                        consultPayDetailTarget.payment_method
                      )
                    }
                    onClick={() => handleApproveConsultationPayment(consultPayDetailTarget)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Confirm &amp; Approve Payment
                  </button>
                  <button
                    type="button"
                    disabled={consultPaySubmitting}
                    onClick={() => {
                      setConsultPayRejectTarget(consultPayDetailTarget);
                      setConsultPayRejectReason('');
                    }}
                    className="px-3.5 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Reject Payment
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h4 className="font-bold text-slate-900">Internal Verification Notes</h4>
              {(consultPayDetailTarget.internal_notes || []).length === 0 ? (
                <p className="text-slate-500">No internal notes added yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {(consultPayDetailTarget.internal_notes || []).map((n) => (
                    <div key={n.id} className="p-2.5 flex items-center justify-between gap-2">
                      <span className="text-slate-800">{n.note}</span>
                      <span className="text-[11px] font-mono text-slate-500 shrink-0">
                        {n.author_name} · {n.created_at.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <form ref={consultNoteFormHook.formRef} noValidate onSubmit={handleAddConsultPaymentNote} className="space-y-2">
                <FormBannerError message={consultNoteFormHook.fieldErrors.form} />
                <div className="flex gap-2 items-start">
                  <div className="flex-1">
                    <input
                      name="consult_internal_note"
                      value={consultPayInternalNote}
                      onChange={(e) => {
                        setConsultPayInternalNote(e.target.value);
                        consultNoteFormHook.clearFieldError('consult_internal_note');
                      }}
                      placeholder="Add an internal SuperAdmin audit note..."
                      className={getInputErrorClass(consultNoteFormHook.fieldErrors.consult_internal_note)}
                    />
                    <FormFieldError message={consultNoteFormHook.fieldErrors.consult_internal_note} />
                  </div>
                  <FormSubmitButton
                    isSubmitting={consultNoteFormHook.isSubmitting || consultPaySubmitting}
                    isSlow={consultNoteFormHook.isSlow}
                    label="Save Note"
                    loadingLabel="Saving..."
                    className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
                  />
                </div>
              </form>
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h4 className="font-bold text-slate-900">Verification Audit Trail</h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg max-h-40 overflow-y-auto">
                {(consultPayDetailTarget.audit_trail || []).map((a, idx) => (
                  <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-800">
                      <strong className="font-mono">{a.action}</strong> — {a.details}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 shrink-0">
                      {a.actor_name} · {a.timestamp.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REJECT CONSULTATION PAYMENT */}
      {consultPayRejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-start justify-center sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 break-all">
                Reject Payment · {consultPayRejectTarget.transaction_reference}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setConsultPayRejectTarget(null);
                  consultRejectFormHook.resetFormState();
                }}
                className="text-slate-500 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>
            <p className="text-slate-600">
              Rejecting this submission immediately releases the temporarily reserved consultation slot and notifies {consultPayRejectTarget.customer_name}.
            </p>
            <form ref={consultRejectFormHook.formRef} noValidate onSubmit={handleRejectConsultationPaymentSubmit} className="space-y-3">
              <FormBannerError message={consultRejectFormHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold mb-1">Mandatory Rejection Reason (min 5 chars) *</label>
                <textarea
                  name="reject_reason"
                  rows={3}
                  value={consultPayRejectReason}
                  onChange={(e) => {
                    setConsultPayRejectReason(e.target.value);
                    consultRejectFormHook.clearFieldError('reject_reason');
                  }}
                  placeholder="e.g. Transaction reference not found on AfyaConnect M-Pesa statement..."
                  className={getInputErrorClass(consultRejectFormHook.fieldErrors.reject_reason)}
                />
                <FormFieldError message={consultRejectFormHook.fieldErrors.reject_reason} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setConsultPayRejectTarget(null);
                    consultRejectFormHook.resetFormState();
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={consultRejectFormHook.isSubmitting || consultPaySubmitting}
                  isSlow={consultRejectFormHook.isSlow}
                  label="Confirm Rejection"
                  loadingLabel="Rejecting..."
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SIGNED ATTACHMENT PREVIEW */}
      {consultPayPreviewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-start justify-center sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">{consultPayPreviewDoc.title}</h3>
              <div className="flex items-center gap-2">
                <a
                  href={consultPayPreviewDoc.downloadUrl}
                  download
                  className="px-3 py-1 bg-slate-900 text-white rounded font-semibold"
                >
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setConsultPayPreviewDoc(null)}
                  className="px-3 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            {consultPayPreviewDoc.mime && consultPayPreviewDoc.mime.startsWith('image/') ? (
              <div className="flex justify-center bg-slate-100 rounded-lg p-3 max-h-[70dvh] overflow-auto">
                <img src={consultPayPreviewDoc.url} alt={consultPayPreviewDoc.title} loading="lazy" decoding="async" className="max-h-[65dvh] object-contain" />
              </div>
            ) : (
              <iframe
                title={consultPayPreviewDoc.title}
                src={consultPayPreviewDoc.url}
                className="w-full h-[65vh] border border-slate-200 rounded-lg"
              />
            )}
            {consultPayPreviewDoc.submission && isConsultSubmissionActionable(consultPayPreviewDoc.submission.status) && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
                <span className="text-slate-600">
                  Ref <strong className="font-mono text-slate-900">{consultPayPreviewDoc.submission.transaction_reference}</strong> ·{' '}
                  <strong className="font-mono text-slate-900">{fmtKes(consultPayPreviewDoc.submission.amount_kes)}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={consultPaySubmitting}
                    onClick={() => {
                      const target = consultPayPreviewDoc.submission!;
                      setConsultPayPreviewDoc(null);
                      setConsultPayRejectTarget(target);
                      setConsultPayRejectReason('');
                    }}
                    className="px-3.5 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Reject Payment
                  </button>
                  <button
                    type="button"
                    disabled={consultPaySubmitting}
                    onClick={async () => {
                      const target = consultPayPreviewDoc.submission!;
                      setConsultPayPreviewDoc(null);
                      await handleApproveConsultationPayment(target);
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    Confirm &amp; Approve Payment
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
