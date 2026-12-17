import React, { useState, useEffect } from 'react';
import {
  FileText,
  ShieldCheck,
  Building2,
  Truck,
  Lock,
  RotateCcw,
  CreditCard,
  ScrollText,
  Settings,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Save,
  Send,
  Search,
  UserCheck,
  AlertOctagon,
  Eye,
  Clock,
  Globe,
} from 'lucide-react';
import {
  AuditLog,
  ComplianceNotification,
  ComplianceSettings,
  ComplianceSupportingDocument,
  DeliveryIncident,
  LegalDocumentSlug,
  LegalDocumentSummary,
  LegalDocumentVersion,
  PharmacyComplianceProfile,
  PharmacyTenant,
  PrivacyRequest,
  RefundTransaction,
  ReturnRequest,
  UserConsentRecord,
} from '../../types';
import { api } from '../../services/api';
import { DEFAULT_COMPLIANCE_SETTINGS } from '../../data/defaultLegalPolicies';
import {
  DataProtectionOverviewTab,
  ProviderDpasAndSubProcessorsTab,
} from './DataProtectionGovernanceTabs';
import {
  MinorSafeguardingReviewPanel,
  RetentionHoldsAndCertificatesPanel,
  DataBreachRegisterTab,
} from './RetentionBreachComplianceTabs';
import {
  emitAppToast,
  isValidEmail,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

type ComplianceSectionId =
  | 'overview'
  | 'policies'
  | 'consents'
  | 'provider_dpas'
  | 'pharmacies'
  | 'courier'
  | 'privacy_requests'
  | 'returns'
  | 'refunds'
  | 'audit_logs'
  | 'settings'
  | 'breaches';

const SECTION_TABS: Array<{ id: ComplianceSectionId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview & Roles', icon: ShieldCheck },
  { id: 'policies', label: 'A. Policy Management', icon: FileText },
  { id: 'consents', label: 'B. Consent & Minors', icon: UserCheck },
  { id: 'provider_dpas', label: 'Provider DPAs & Sub-processors', icon: Globe },
  { id: 'pharmacies', label: 'C. Pharmacy Compliance', icon: Building2 },
  { id: 'courier', label: 'D. Courier Compliance', icon: Truck },
  { id: 'privacy_requests', label: 'E. Data Protection & Retention', icon: Lock },
  { id: 'returns', label: 'F. Returns & Quality', icon: RotateCcw },
  { id: 'refunds', label: 'G. Refund & Disputes', icon: CreditCard },
  { id: 'audit_logs', label: 'H. Audit Logs', icon: ScrollText },
  { id: 'settings', label: 'I. Compliance Settings', icon: Settings },
  { id: 'breaches', label: 'J. Breach Register (24h/48h/72h)', icon: AlertOctagon },
];

export const LegalComplianceDashboard: React.FC<{ onRefreshParent?: () => void }> = ({
  onRefreshParent,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<ComplianceSectionId>('overview');
  const [loading, setLoading] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // A. Policy Management State
  const [policySummaries, setPolicySummaries] = useState<LegalDocumentSummary[]>([]);
  const [policyVersions, setPolicyVersions] = useState<LegalDocumentVersion[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<LegalDocumentSlug>('privacy-policy');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftVersion, setDraftVersion] = useState('1.1');
  const [draftEffectiveDate, setDraftEffectiveDate] = useState('2026-11-15');
  const [draftChangeSummary, setDraftChangeSummary] = useState('');
  const [draftIsMaterial, setDraftIsMaterial] = useState(false);
  const [draftRequiresReconsent, setDraftRequiresReconsent] = useState(false);
  const [draftSections, setDraftSections] = useState<LegalDocumentVersion['sections']>([]);
  const [confirmPublishModal, setConfirmPublishModal] = useState<LegalDocumentVersion | null>(null);

  // B. Consent Register
  const [consents, setConsents] = useState<UserConsentRecord[]>([]);
  const [consentQuery, setConsentQuery] = useState('');
  const [consentTypeFilter, setConsentTypeFilter] = useState('');

  // C. Pharmacy Compliance
  const [pharmacyProfiles, setPharmacyProfiles] = useState<PharmacyComplianceProfile[]>([]);
  const [pharmacyDocs, setPharmacyDocs] = useState<ComplianceSupportingDocument[]>([]);
  const [pharmacyList, setPharmacyList] = useState<PharmacyTenant[]>([]);
  const [verifyTargetId, setVerifyTargetId] = useState<string>('');
  const [verifyNotes, setVerifyNotes] = useState<string>('');

  // D. Courier Compliance
  const [deliveryIncidents, setDeliveryIncidents] = useState<DeliveryIncident[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<DeliveryIncident | null>(null);
  const [incidentStatus, setIncidentStatus] = useState<DeliveryIncident['status']>('UNDER_INVESTIGATION');
  const [incidentParty, setIncidentParty] = useState<NonNullable<DeliveryIncident['responsible_party']>>('undetermined');
  const [incidentOutcome, setIncidentOutcome] = useState('');
  const [incidentResolution, setIncidentResolution] = useState('');

  // E. Privacy Requests (DSR)
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequest[]>([]);
  const [selectedDsr, setSelectedDsr] = useState<PrivacyRequest | null>(null);
  const [dsrStatus, setDsrStatus] = useState<PrivacyRequest['status']>('UNDER_REVIEW');
  const [dsrRetentionBasis, setDsrRetentionBasis] = useState('');
  const [dsrResponseSummary, setDsrResponseSummary] = useState('');

  // F. Customer Returns & Complaints
  const [returnRequests, setReturnRequests] = useState<ReturnRequest[]>([]);
  const [selectedReturn, setSelectedReturn] = useState<ReturnRequest | null>(null);
  const [returnReplyMsg, setReturnReplyMsg] = useState('');
  const [unquarantineReason, setUnquarantineReason] = useState('');

  // G. Refund & Dispute Register
  const [refunds, setRefunds] = useState<RefundTransaction[]>([]);
  const [confirmPayoutRefund, setConfirmPayoutRefund] = useState<RefundTransaction | null>(null);
  const [payoutTxRef, setPayoutTxRef] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');

  // H. Audit Logs & Notifications
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [notifications, setNotifications] = useState<ComplianceNotification[]>([]);

  // I. Compliance Settings
  const [settings, setSettings] = useState<ComplianceSettings>(DEFAULT_COMPLIANCE_SETTINGS);
  const [saving, setSaving] = useState(false);

  const policyForm = useCreateForm<
    'draftTitle' | 'draftVersion' | 'draftEffectiveDate' | 'draftChangeSummary'
  >();
  const incidentForm = useCreateForm<'incidentOutcome' | 'incidentResolution'>();
  const settingsForm = useCreateForm<
    'registered_legal_entity' | 'registered_office_address' | 'dpo_name_or_title' | 'dpo_email'
  >();
  const payoutForm = useCreateForm<'payoutTxRef'>();

  const showToast = (type: 'success' | 'error', message: string) => {
    const clean = type === 'error' ? sanitizeFriendlyErrorMessage(message) : message;
    setFeedback({ type, message: clean });
    emitAppToast(clean, type);
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [
        polRes,
        consList,
        phRes,
        incList,
        dsrList,
        retList,
        refList,
        logList,
        notifList,
      ] = await Promise.all([
        api.getCompliancePolicies().catch(() => null),
        api.getAllConsents().catch(() => []),
        api.getPharmacyCompliance().catch(() => null),
        api.getDeliveryIncidents().catch(() => []),
        api.getAllPrivacyRequests().catch(() => []),
        api.getAllReturnRequests().catch(() => []),
        api.getComplianceRefunds().catch(() => []),
        api.getComplianceAuditLogs().catch(() => []),
        api.getComplianceNotifications().catch(() => []),
      ]);

      if (polRes) {
        setPolicySummaries(polRes.documents || []);
        setPolicyVersions(polRes.versions || []);
        setSettings(polRes.settings || DEFAULT_COMPLIANCE_SETTINGS);
        syncDraftEditorFromSlug(selectedSlug, polRes.versions || []);
      }
      setConsents(consList || []);
      if (phRes) {
        setPharmacyProfiles(phRes.profiles || []);
        setPharmacyDocs(phRes.documents || []);
        setPharmacyList(phRes.pharmacies || []);
      }
      setDeliveryIncidents(incList || []);
      setPrivacyRequests(dsrList || []);
      setReturnRequests(retList || []);
      setRefunds(refList || []);
      setAuditLogs(logList || []);
      setNotifications(notifList || []);
    } catch (err: any) {
      showToast('error', err.message || 'Failed to load compliance register');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const applyPendingComplianceAction = React.useCallback(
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
      if (target && target !== 'legal_compliance') return;

      const notifType = String(payload.notification_type || '');
      const workflowType = String(payload.workflow_type || '');
      const refId = String(payload.reference_id || payload.reference_number || '');
      const titleMsg = `${payload.title || ''} ${payload.message || ''}`;

      const isRefundFocus =
        notifType === 'refund_initiated' ||
        notifType === 'refund_completed' ||
        notifType === 'payment_failed' ||
        refId.startsWith('RFD-') ||
        /refund approved|open refund register|confirm payout ref/i.test(titleMsg);

      const isReturnFocus =
        workflowType === 'return_refund_resolution' ||
        notifType === 'return_issue_submitted' ||
        notifType === 'return_status_updated' ||
        refId.startsWith('RET-');

      if (!isRefundFocus && !isReturnFocus) return;

      setActiveSubTab(isRefundFocus ? 'refunds' : 'returns');
      if (!isRefundFocus && refId) {
        const listToSearch = loadedReturns || returnRequests;
        const matched = listToSearch.find((r) => r.id === refId || r.return_code === refId);
        if (matched) {
          setSelectedReturn(matched);
        }
      }

      try {
        sessionStorage.removeItem('afya_pending_notification_action');
      } catch {
        // ignore
      }
    },
    [returnRequests]
  );

  useEffect(() => {
    if (!loading) {
      applyPendingComplianceAction(undefined, returnRequests);
    }
  }, [loading, returnRequests.length]);

  useEffect(() => {
    const onOpenTask = (ev: Event) => {
      const customEv = ev as CustomEvent;
      applyPendingComplianceAction(customEv.detail, returnRequests);
    };
    window.addEventListener('afya-open-notification-task', onOpenTask);
    return () => window.removeEventListener('afya-open-notification-task', onOpenTask);
  }, [applyPendingComplianceAction, returnRequests]);

  const syncDraftEditorFromSlug = (slug: LegalDocumentSlug, versions: LegalDocumentVersion[]) => {
    const slugVersions = versions.filter((v) => v.slug === slug);
    const activeDraft = slugVersions.find((v) => v.status === 'draft');
    const published = slugVersions.find((v) => v.status === 'published');
    const source = activeDraft || published || slugVersions[0];
    if (source) {
      setDraftTitle(source.document_title);
      if (activeDraft) {
        setDraftVersion(activeDraft.version);
      } else {
        const parts = (source.version || '1.0').split('.');
        const minor = Number(parts[1] || 0) + 1;
        setDraftVersion(`${parts[0] || '1'}.${minor}`);
      }
      setDraftEffectiveDate(source.effective_date || new Date().toISOString().slice(0, 10));
      setDraftChangeSummary(activeDraft?.change_summary || '');
      setDraftIsMaterial(Boolean(activeDraft?.is_material_change));
      setDraftRequiresReconsent(Boolean(activeDraft?.requires_reconsent));
      setDraftSections(source.sections ? JSON.parse(JSON.stringify(source.sections)) : []);
    }
  };

  const handleSelectSlug = (slug: LegalDocumentSlug) => {
    setSelectedSlug(slug);
    syncDraftEditorFromSlug(slug, policyVersions);
  };

  const handleSavePolicyDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = policyForm.validateFields([
      { field: 'draftTitle', value: draftTitle, required: true },
      { field: 'draftVersion', value: draftVersion, required: true },
      { field: 'draftEffectiveDate', value: draftEffectiveDate, required: true },
      { field: 'draftChangeSummary', value: draftChangeSummary, required: true },
    ]);
    if (!ok) return;

    await policyForm.runSubmit(async () => {
      const res = await api.saveCompliancePolicyDraft(selectedSlug, {
        document_title: draftTitle,
        version: draftVersion,
        effective_date: draftEffectiveDate,
        change_summary: draftChangeSummary || 'Updated draft policy wording.',
        is_material_change: draftIsMaterial,
        requires_reconsent: draftRequiresReconsent,
        sections: draftSections,
      });
      showToast('success', `Saved draft ${res.version.document_title} v${res.version.version}. Public live policy remains unchanged until published.`);
      await loadAll();
    });
  };

  const handlePublishPolicy = async (ver: LegalDocumentVersion) => {
    setSaving(true);
    try {
      const res = await api.publishCompliancePolicyVersion(ver.slug, ver.id);
      setConfirmPublishModal(null);
      showToast(
        'success',
        `Published ${res.published.document_title} v${res.published.version}. Previous version archived.`
      );
      await loadAll();
    } catch (err: any) {
      showToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSaving(false);
    }
  };

  const handleTransitionPolicy = async (
    ver: LegalDocumentVersion,
    nextStatus: 'under_review' | 'approved' | 'archived'
  ) => {
    setSaving(true);
    try {
      await api.transitionCompliancePolicyStatus(ver.slug, ver.id, nextStatus);
      showToast('success', `${ver.document_title} v${ver.version} moved to ${nextStatus}.`);
      await loadAll();
    } catch (err: any) {
      showToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyPharmacy = async (
    pharmacyId: string,
    status: PharmacyComplianceProfile['compliance_status']
  ) => {
    setSaving(true);
    try {
      await api.verifyPharmacyCompliance(pharmacyId, {
        status,
        review_notes: verifyNotes.trim() || `Updated by SuperAdmin to ${status}`,
      });
      setVerifyTargetId('');
      setVerifyNotes('');
      showToast('success', `Pharmacy compliance updated to ${status}.`);
      await loadAll();
      if (onRefreshParent) onRefreshParent();
    } catch (err: any) {
      showToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    await incidentForm.runSubmit(async () => {
      await api.updateDeliveryIncident(selectedIncident.id, {
        status: incidentStatus,
        responsible_party: incidentParty,
        investigation_outcome: incidentOutcome,
        resolution: incidentResolution,
      });
      showToast('success', `Incident ${selectedIncident.incident_code} updated.`);
      setSelectedIncident(null);
      incidentForm.resetFormState();
      await loadAll();
    });
  };

  const handleUpdateDsr = async (verifyIdentityOnly?: boolean) => {
    if (!selectedDsr) return;
    setSaving(true);
    try {
      await api.updatePrivacyRequest(selectedDsr.id, {
        identity_verified: verifyIdentityOnly ? true : selectedDsr.identity_verified,
        status: verifyIdentityOnly ? 'IDENTITY_VERIFIED' : dsrStatus,
        lawful_retention_basis: dsrRetentionBasis.trim() || undefined,
        response_summary: dsrResponseSummary.trim() || undefined,
      });
      showToast('success', `Privacy request ${selectedDsr.request_code} updated.`);
      setSelectedDsr(null);
      await loadAll();
    } catch (err: any) {
      showToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmPayoutRefund) return;
    const ok = payoutForm.validateFields([
      { field: 'payoutTxRef', value: payoutTxRef, required: true },
    ]);
    if (!ok) return;

    await payoutForm.runSubmit(async () => {
      await api.confirmRefundPayment(confirmPayoutRefund.id, {
        refund_tx_ref: payoutTxRef.trim(),
        notes: payoutNotes.trim() || undefined,
      });
      showToast('success', `Refund marked COMPLETED with reference ${payoutTxRef.trim()}.`);
      setConfirmPayoutRefund(null);
      setPayoutTxRef('');
      setPayoutNotes('');
      payoutForm.resetFormState();
      await loadAll();
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = settingsForm.validateFields([
      { field: 'registered_legal_entity', value: settings.registered_legal_entity, required: true },
      { field: 'registered_office_address', value: settings.registered_office_address, required: true },
      { field: 'dpo_name_or_title', value: settings.dpo_name_or_title, required: true },
      {
        field: 'dpo_email',
        value: settings.dpo_email,
        required: true,
        custom: (v) => (!isValidEmail(String(v || '')) ? 'Enter a valid email address' : null),
      },
    ]);
    if (!ok) return;

    await settingsForm.runSubmit(async () => {
      const res = await api.updateComplianceSettings(settings);
      setSettings(res.settings);
      showToast('success', 'Compliance entity, DPO & regulatory placeholder settings updated.');
    });
  };

  const filteredConsents = consents.filter((c) => {
    if (consentTypeFilter && c.policy_type !== consentTypeFilter) return false;
    if (consentQuery.trim()) {
      const q = consentQuery.toLowerCase();
      return (
        (c.user_name || '').toLowerCase().includes(q) ||
        (c.user_email || '').toLowerCase().includes(q) ||
        (c.user_phone || '').toLowerCase().includes(q) ||
        (c.policy_type || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredAuditLogs = auditLogs.filter((l) => {
    if (!auditQuery.trim()) return true;
    const q = auditQuery.toLowerCase();
    return (
      l.event.toLowerCase().includes(q) ||
      l.user_name.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });

  const currentSlugVersions = policyVersions.filter((v) => v.slug === selectedSlug);
  const currentDraftVersion = currentSlugVersions.find(
    (v) => v.status === 'draft' || v.status === 'under_review' || v.status === 'approved'
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Legal, Privacy, Risk &amp; Compliance Management
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            SuperAdmin regulatory control plane · Kenya ODPC, PPB &amp; Consumer Protection governance
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 tabular-nums">
            Alerts: <strong className="text-slate-900">{notifications.filter((n) => !n.is_read).length}</strong> unread
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Register</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Published Policies</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {policySummaries.length || 3}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Consent Records</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">{consents.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Verified Pharmacies</div>
          <div className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
            {pharmacyProfiles.filter((p) => p.compliance_status === 'VERIFIED').length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Open Returns</div>
          <div className="text-xl font-bold text-amber-700 tabular-nums mt-1">
            {returnRequests.filter((r) => !['RESOLVED', 'CLOSED', 'REJECTED'].includes(r.status)).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Pending Refunds</div>
          <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
            {refunds.filter((r) => r.status !== 'COMPLETED' && r.status !== 'REJECTED').length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] font-medium text-slate-500">Open DSR / Incidents</div>
          <div className="text-xl font-bold text-rose-700 tabular-nums mt-1">
            {privacyRequests.filter((p) => p.status !== 'COMPLETED').length +
              deliveryIncidents.filter((d) => d.status !== 'RESOLVED' && d.status !== 'CLOSED').length}
          </div>
        </div>
      </div>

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

      {/* Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {SECTION_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================ */}
      {/* OVERVIEW, ROLES, DPIAS & LEGAL RECONCILIATION MATRIX              */}
      {/* ================================================================ */}
      {activeSubTab === 'overview' && <DataProtectionOverviewTab onToast={showToast} />}

      {/* ================================================================ */}
      {/* A. POLICY MANAGEMENT (ALL 11 LEGAL DOCUMENTS)                    */}
      {/* ================================================================ */}
      {activeSubTab === 'policies' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 max-h-[520px] overflow-y-auto">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Select Platform Legal Document (11)
              </h3>
              {(
                [
                  { slug: 'privacy-policy', title: 'Customer Privacy Policy' },
                  { slug: 'terms-of-service', title: 'Customer Terms of Service' },
                  { slug: 'return-refund-policy', title: 'Return, Cancellation & Refund Policy' },
                  { slug: 'facility-partner-terms', title: 'Facility & Pharmacy Partner Terms of Service' },
                  { slug: 'facility-privacy-policy', title: 'Facility Privacy Policy & Data Protection Notice' },
                  { slug: 'patient-privacy-notice', title: 'Patient Privacy Notice' },
                  { slug: 'patient-consent-policy', title: 'Patient Consent Policy' },
                  { slug: 'provider-dpa', title: 'Provider Data Processing Agreement (22 Clauses)' },
                  { slug: 'sub-processor-register', title: 'Schedule 1 Sub-processor Register' },
                  { slug: 'data-retention-policy', title: 'Data Retention & Disposal Policy' },
                  { slug: 'data-breach-policy', title: 'Personal Data Breach Policy (24h/48h/72h)' },
                ] as Array<{ slug: LegalDocumentSlug; title: string }>
              ).map((item) => {
                const pub = policyVersions.find(
                  (v) => v.slug === item.slug && v.status === 'published'
                );
                const dr = policyVersions.find(
                  (v) =>
                    v.slug === item.slug &&
                    (v.status === 'draft' || v.status === 'under_review' || v.status === 'approved')
                );
                return (
                  <button
                    key={item.slug}
                    type="button"
                    onClick={() => handleSelectSlug(item.slug)}
                    className={`w-full text-left p-3 rounded-lg border text-xs transition-colors cursor-pointer ${
                      selectedSlug === item.slug
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <div className="font-bold">{item.title}</div>
                    <div
                      className={`text-[11px] mt-1 font-mono tabular-nums ${
                        selectedSlug === item.slug ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Live: v{pub?.version || '1.0'} {dr ? `· Draft: v${dr.version}` : ''}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Version History for selected policy */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Version History ({currentSlugVersions.length})
              </h3>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {currentSlugVersions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        v{ver.version}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                          ver.status === 'published'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : ver.status === 'draft'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {ver.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Effective: <span className="font-mono">{ver.effective_date}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{ver.change_summary}</div>
                    {(ver.status === 'draft' || ver.status === 'under_review' || ver.status === 'approved') && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ver.status === 'draft' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleTransitionPolicy(ver, 'under_review')}
                            className="flex-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg text-[11px] cursor-pointer whitespace-nowrap"
                          >
                            Submit Review
                          </button>
                        )}
                        {ver.status === 'under_review' && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleTransitionPolicy(ver, 'approved')}
                            className="flex-1 py-1.5 px-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-[11px] cursor-pointer whitespace-nowrap"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmPublishModal(ver)}
                          className="flex-1 py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3 h-3" />
                          <span>Publish v{ver.version}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Draft Editor */}
          <form
            ref={policyForm.formRef}
            onSubmit={handleSavePolicyDraft}
            noValidate
            className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Policy Draft Editor — {selectedSlug}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Drafts remain private until explicitly published. Publishing archives the prior live version.
                </p>
              </div>
              {currentDraftVersion && (
                <button
                  type="button"
                  onClick={() => setConfirmPublishModal(currentDraftVersion)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publish Draft v{currentDraftVersion.version}</span>
                </button>
              )}
            </div>

            <FormBannerError message={policyForm.fieldErrors.form} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Document Title</label>
                <input
                  type="text"
                  name="draftTitle"
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                    policyForm.clearFieldError('draftTitle');
                  }}
                  className={getInputErrorClass(policyForm.fieldErrors.draftTitle)}
                />
                <FormFieldError message={policyForm.fieldErrors.draftTitle} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">New Version</label>
                <input
                  type="text"
                  name="draftVersion"
                  value={draftVersion}
                  onChange={(e) => {
                    setDraftVersion(e.target.value);
                    policyForm.clearFieldError('draftVersion');
                  }}
                  placeholder="1.1"
                  className={getInputErrorClass(
                    policyForm.fieldErrors.draftVersion,
                    'w-full px-3 py-2 text-xs border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={policyForm.fieldErrors.draftVersion} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Effective Date</label>
                <input
                  type="date"
                  name="draftEffectiveDate"
                  value={draftEffectiveDate}
                  onChange={(e) => {
                    setDraftEffectiveDate(e.target.value);
                    policyForm.clearFieldError('draftEffectiveDate');
                  }}
                  className={getInputErrorClass(
                    policyForm.fieldErrors.draftEffectiveDate,
                    'w-full px-3 py-2 text-xs border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={policyForm.fieldErrors.draftEffectiveDate} />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Change Summary</label>
                <input
                  type="text"
                  name="draftChangeSummary"
                  value={draftChangeSummary}
                  onChange={(e) => {
                    setDraftChangeSummary(e.target.value);
                    policyForm.clearFieldError('draftChangeSummary');
                  }}
                  placeholder="Describe legal or operational updates in this version"
                  className={getInputErrorClass(policyForm.fieldErrors.draftChangeSummary)}
                />
                <FormFieldError message={policyForm.fieldErrors.draftChangeSummary} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftIsMaterial}
                  onChange={(e) => setDraftIsMaterial(e.target.checked)}
                  className="w-4 h-4 rounded text-slate-900"
                />
                <span className="font-medium text-slate-800">Mark as Material Legal Change</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftRequiresReconsent}
                  onChange={(e) => setDraftRequiresReconsent(e.target.checked)}
                  className="w-4 h-4 rounded text-slate-900"
                />
                <span className="font-medium text-slate-800">Require Customer Re-Consent on Login</span>
              </label>
            </div>

            {/* Editable Policy Sections */}
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {draftSections.map((sec, idx) => (
                <div
                  key={sec.id || idx}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-500">§{sec.number}</span>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => {
                        const next = [...draftSections];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setDraftSections(next);
                      }}
                      className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded font-semibold"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={sec.content}
                    onChange={(e) => {
                      const next = [...draftSections];
                      next[idx] = { ...next[idx], content: e.target.value };
                      setDraftSections(next);
                    }}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded leading-relaxed"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-200">
              <FormSubmitButton
                isSubmitting={policyForm.isSubmitting}
                isSlow={policyForm.isSlow}
                label="Save Policy Draft"
                loadingLabel="Saving Draft..."
                icon={<Save className="w-3.5 h-3.5" />}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs whitespace-nowrap"
              />
            </div>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* B. CONSENT REGISTER & MINOR SAFEGUARDING                         */}
      {/* ================================================================ */}
      {activeSubTab === 'consents' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Immutable Consent Audit Register ({filteredConsents.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Append-only log of registration, checkout, re-consent, and marketing opt-in/withdrawal events.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={consentQuery}
                    onChange={(e) => setConsentQuery(e.target.value)}
                    placeholder="Search user, email or phone..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={consentTypeFilter}
                  onChange={(e) => setConsentTypeFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Policy Types</option>
                  <option value="terms_of_service">Terms of Service</option>
                  <option value="privacy_policy">Privacy Policy</option>
                  <option value="return_refund_policy">Return &amp; Refund Policy</option>
                  <option value="patient_privacy_notice">Patient Privacy Notice</option>
                  <option value="health_data_processing">Health Data Processing</option>
                  <option value="research_analytics">Research &amp; Analytics</option>
                  <option value="marketing_sms">Marketing (SMS)</option>
                  <option value="marketing_email">Marketing (Email)</option>
                  <option value="marketing_whatsapp">Marketing (WhatsApp)</option>
                  <option value="marketing_communications">Marketing Communications</option>
                  <option value="provider_dpa">Provider DPA</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <tr>
                    <th className="px-3.5 py-2.5">Timestamp</th>
                    <th className="px-3.5 py-2.5">User / Contact</th>
                    <th className="px-3.5 py-2.5">Policy Type &amp; Version</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5">Source</th>
                    <th className="px-3.5 py-2.5">IP Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConsents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No consent events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredConsents.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono text-[11px] tabular-nums text-slate-600">
                          {new Date(c.accepted_at).toLocaleString()}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">{c.user_name || c.user_id}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {c.user_email || c.user_phone || '—'}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="font-semibold text-slate-800">{c.policy_type}</span>
                          <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                            v{c.policy_version}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                              c.consent_status === 'granted'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}
                          >
                            {c.consent_status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] uppercase text-slate-600">
                          {c.source}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                          {c.ip_address || '127.0.0.1'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <MinorSafeguardingReviewPanel onToast={showToast} />
        </div>
      )}

      {/* ================================================================ */}
      {/* PROVIDER DPAs & SCHEDULE 1 SUB-PROCESSOR REGISTER                */}
      {/* ================================================================ */}
      {activeSubTab === 'provider_dpas' && <ProviderDpasAndSubProcessorsTab onToast={showToast} />}

      {/* ================================================================ */}
      {/* C. PHARMACY COMPLIANCE                                           */}
      {/* ================================================================ */}
      {activeSubTab === 'pharmacies' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Pharmacy Regulatory Dossiers &amp; Licensing Register
            </h3>
            <p className="text-xs text-slate-500">
              Verify PPB premise licences, superintendent pharmacist registrations, and licence expiry dates. Setting status to SUSPENDED, REJECTED, or EXPIRED suspends storefront operations automatically.
            </p>
          </div>

          <div className="space-y-3">
            {pharmacyList.length === 0 && pharmacyProfiles.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">
                No facilities registered yet.
              </div>
            ) : (
              (pharmacyList.length > 0 ? pharmacyList : pharmacyProfiles.map((pr) => ({ id: pr.pharmacy_id, name: pr.pharmacy_name, status: 'active' } as any))).map((ph: PharmacyTenant) => {
                const profile = pharmacyProfiles.find((p) => p.pharmacy_id === ph.id);
                const docs = pharmacyDocs.filter((d) => d.pharmacy_id === ph.id);
                return (
                  <div
                    key={ph.id}
                    className="p-4 border border-slate-200 rounded-xl bg-slate-50/60 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">{ph.name}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 uppercase">
                            Tenant: {ph.status}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${
                              profile?.compliance_status === 'VERIFIED'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : profile?.compliance_status === 'SUSPENDED' ||
                                  profile?.compliance_status === 'REJECTED' ||
                                  profile?.compliance_status === 'EXPIRED'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            Compliance: {profile?.compliance_status || 'UNSUBMITTED'}
                          </span>
                        </div>
                        {profile && (
                          <div className="text-xs text-slate-600 mt-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <span>
                              Entity: <strong>{profile.legal_entity_name}</strong>
                            </span>
                            <span>
                              PPB Premise: <strong className="font-mono">{profile.ppb_premise_license_no}</strong> (Exp: {profile.ppb_license_expiry_date})
                            </span>
                            <span>
                              Superintendent: <strong>{profile.superintendent_pharmacist_name}</strong> ({profile.superintendent_reg_no})
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setVerifyTargetId(verifyTargetId === ph.id ? '' : ph.id)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Review &amp; Decide
                        </button>
                      </div>
                    </div>

                    {docs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {docs.map((doc) => (
                          <span
                            key={doc.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-700"
                          >
                            <FileText className="w-3 h-3 text-slate-400" />
                            <span>{doc.doc_label} ({doc.file_name})</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {verifyTargetId === ph.id && (
                      <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-2.5 text-xs">
                        <label className="block font-semibold text-slate-700">
                          SuperAdmin Compliance Verification Notes
                        </label>
                        <input
                          type="text"
                          value={verifyNotes}
                          onChange={(e) => setVerifyNotes(e.target.value)}
                          placeholder="Verification reference or reason for rejection/suspension..."
                          className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleVerifyPharmacy(ph.id, 'VERIFIED')}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Approve &amp; Verify
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleVerifyPharmacy(ph.id, 'REJECTED')}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Reject Submission
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleVerifyPharmacy(ph.id, 'EXPIRED')}
                            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-800 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Mark Licence Expired
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleVerifyPharmacy(ph.id, 'SUSPENDED')}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            Suspend Pharmacy
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* D. COURIER & DELIVERY INCIDENTS                                  */}
      {/* ================================================================ */}
      {activeSubTab === 'courier' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Courier Delivery Incidents &amp; Liability Register ({deliveryIncidents.length})
            </h3>
            <p className="text-xs text-slate-500">
              Audit non-delivery, tampering, wrong recipient, or delay reports. Strictly segregated from patient clinical &amp; prescription records.
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-3.5 py-2.5">Code / Order</th>
                  <th className="px-3.5 py-2.5">Incident Type</th>
                  <th className="px-3.5 py-2.5">Courier / Pharmacy</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Responsible Party</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveryIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No delivery incidents logged.
                    </td>
                  </tr>
                ) : (
                  deliveryIncidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5">
                        <div className="font-mono font-bold text-slate-900">{inc.incident_code}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{inc.order_code}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-slate-800">
                          {inc.incident_type.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-slate-500 line-clamp-1">
                          {inc.description}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-[11px] text-slate-600">
                        <div>{inc.courier_name || inc.reported_by_name}</div>
                        <div className="text-slate-400">{inc.pharmacy_name || inc.pharmacy_id}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] uppercase">
                        {inc.status}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px]">
                        {inc.responsible_party || 'undetermined'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIncident(inc);
                            setIncidentStatus(inc.status);
                            setIncidentParty(inc.responsible_party || 'undetermined');
                            setIncidentOutcome(inc.investigation_outcome || '');
                            setIncidentResolution(inc.resolution || '');
                          }}
                          className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer"
                        >
                          Investigate
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {selectedIncident && (
            <form
              ref={incidentForm.formRef}
              onSubmit={handleUpdateIncident}
              noValidate
              className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs"
            >
              <div className="font-bold text-slate-900">
                Investigate {selectedIncident.incident_code} — {selectedIncident.description}
              </div>
              <FormBannerError message={incidentForm.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={incidentStatus}
                    onChange={(e) => setIncidentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="UNDER_INVESTIGATION">UNDER_INVESTIGATION</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Responsible Party</label>
                  <select
                    value={incidentParty}
                    onChange={(e) => setIncidentParty(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="undetermined">Undetermined</option>
                    <option value="courier_partner">Courier Partner</option>
                    <option value="pharmacy_partner">Pharmacy Partner</option>
                    <option value="customer">Customer</option>
                    <option value="platform">Platform</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Investigation Outcome</label>
                  <input
                    type="text"
                    value={incidentOutcome}
                    onChange={(e) => setIncidentOutcome(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Resolution Summary</label>
                  <input
                    type="text"
                    value={incidentResolution}
                    onChange={(e) => setIncidentResolution(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    incidentForm.resetFormState();
                    setSelectedIncident(null);
                  }}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={incidentForm.isSubmitting}
                  isSlow={incidentForm.isSlow}
                  label="Save Incident Outcome"
                  loadingLabel="Saving..."
                  className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                />
              </div>
            </form>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* E. DATA PROTECTION, PRIVACY REQUESTS (DSR), RETENTION & HOLDS    */}
      {/* ================================================================ */}
      {activeSubTab === 'privacy_requests' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Data Subject Rights &amp; Privacy Request Register ({privacyRequests.length})
              </h3>
              <p className="text-xs text-slate-500">
                Verify requester identity before fulfilling access/deletion requests. Statutory retention refusals require an explicit Kenyan legal retention justification.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <tr>
                    <th className="px-3.5 py-2.5">Code / Due Date</th>
                    <th className="px-3.5 py-2.5">Requester</th>
                    <th className="px-3.5 py-2.5">Request Type</th>
                    <th className="px-3.5 py-2.5">Identity Verified</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {privacyRequests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No data subject privacy requests submitted yet.
                      </td>
                    </tr>
                  ) : (
                    privacyRequests.map((pr) => (
                      <tr key={pr.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono tabular-nums">
                          <div className="font-bold text-slate-900">{pr.request_code}</div>
                          <div className="text-[11px] text-slate-500">Due: {pr.due_date?.slice(0, 10)}</div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">{pr.requester_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {pr.requester_email || pr.requester_phone}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-800">
                          {pr.request_type.replace(/_/g, ' ')}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px]">
                          {pr.identity_verified ? (
                            <span className="text-emerald-700 font-bold">VERIFIED</span>
                          ) : (
                            <span className="text-amber-700 font-bold">PENDING</span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] uppercase">
                          {pr.status}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDsr(pr);
                              setDsrStatus(pr.status);
                              setDsrRetentionBasis(pr.lawful_retention_basis || '');
                              setDsrResponseSummary(pr.response_summary || '');
                            }}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {selectedDsr && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900">
                    {selectedDsr.request_code} · {selectedDsr.request_type.replace(/_/g, ' ')}
                  </div>
                  {!selectedDsr.identity_verified && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleUpdateDsr(true)}
                      className="px-3 py-1 bg-emerald-600 text-white rounded font-semibold cursor-pointer"
                    >
                      Mark Identity Verified
                    </button>
                  )}
                </div>
                <p className="text-slate-700 bg-white p-2.5 rounded border border-slate-200">
                  {selectedDsr.details}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Status</label>
                    <select
                      value={dsrStatus}
                      onChange={(e) => setDsrStatus(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="SUBMITTED">SUBMITTED</option>
                      <option value="IDENTITY_VERIFIED">IDENTITY_VERIFIED</option>
                      <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="PARTIALLY_FULFILLED">PARTIALLY_FULFILLED</option>
                      <option value="REJECTED_STATUTORY_RETENTION">REJECTED_STATUTORY_RETENTION</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Lawful Retention Basis (Required if refusing/limiting deletion)
                    </label>
                    <input
                      type="text"
                      value={dsrRetentionBasis}
                      onChange={(e) => setDsrRetentionBasis(e.target.value)}
                      placeholder="e.g. Pharmacy & Poisons Act Cap. 244 prescription retention & KRA tax archive"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Response to Requester</label>
                    <textarea
                      rows={2}
                      value={dsrResponseSummary}
                      onChange={(e) => setDsrResponseSummary(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDsr(null)}
                    className="px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleUpdateDsr(false)}
                    className="px-4 py-1.5 bg-slate-900 text-white font-semibold rounded-lg cursor-pointer"
                  >
                    Save DSR Decision
                  </button>
                </div>
              </div>
            )}
          </div>

          <RetentionHoldsAndCertificatesPanel onToast={showToast} />
        </div>
      )}

      {/* ================================================================ */}
      {/* F. CUSTOMER COMPLAINTS, RETURNS & MEDICINE QUARANTINE            */}
      {/* ================================================================ */}
      {activeSubTab === 'returns' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Returns, Cancellations, Medicine Quality &amp; Quarantined Stock ({returnRequests.length})
            </h3>
            <p className="text-xs text-slate-500">
              Quality/safety/expired/counterfeit reports automatically quarantine affected inventory batches across OTC &amp; POS until cleared by SuperAdmin or Lead Pharmacist.
            </p>
          </div>

          <div className="space-y-3">
            {returnRequests.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-slate-200 rounded-xl">
                No customer returns or quality complaints submitted yet.
              </div>
            ) : (
              returnRequests.map((ret) => (
                <div
                  key={ret.id}
                  className="p-4 border border-slate-200 rounded-xl bg-slate-50/70 space-y-2.5 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-slate-900">{ret.return_code}</span>
                        <span className="font-semibold text-slate-800">{ret.pharmacy_name}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 uppercase">
                          {ret.category.replace(/_/g, ' ')}
                        </span>
                        {ret.is_medicine_quality_incident && (
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold uppercase">
                            Quality Quarantine Triggered
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-1">{ret.description}</p>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Customer: {ret.customer_name} · Requested: <strong>{ret.requested_resolution}</strong>
                        {ret.requested_refund_kes ? ` (KES ${ret.requested_refund_kes.toLocaleString()})` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] font-bold uppercase px-2.5 py-1 bg-white border border-slate-200 rounded-lg">
                        {ret.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedReturn(selectedReturn?.id === ret.id ? null : ret)}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect</span>
                      </button>
                    </div>
                  </div>

                  {selectedReturn?.id === ret.id && (
                    <div className="pt-3 border-t border-slate-200 space-y-3">
                      {ret.quarantined_inventory_ids && ret.quarantined_inventory_ids.length > 0 && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg space-y-2">
                          <div className="font-bold text-rose-900 flex items-center gap-1.5">
                            <AlertOctagon className="w-4 h-4" />
                            <span>Quarantined Inventory Batches: {ret.quarantined_inventory_ids.join(', ')}</span>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={unquarantineReason}
                              onChange={(e) => setUnquarantineReason(e.target.value)}
                              placeholder="Enter clinical clearance justification to release batch..."
                              className="flex-1 px-2.5 py-1.5 bg-white border border-rose-300 rounded text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!unquarantineReason.trim()) return;
                                try {
                                  for (const invId of ret.quarantined_inventory_ids || []) {
                                    await api.unquarantineInventoryItem(invId, unquarantineReason.trim());
                                  }
                                  setUnquarantineReason('');
                                  showToast('success', 'Batch released from quarantine and logged.');
                                  await loadAll();
                                } catch (err: any) {
                                  showToast('error', err.message);
                                }
                              }}
                              className="px-3 py-1.5 bg-rose-700 text-white rounded font-semibold whitespace-nowrap cursor-pointer"
                            >
                              Release Quarantined Batch
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {ret.thread.map((msg) => (
                          <div key={msg.id} className="p-2 bg-white border border-slate-200 rounded text-[11px]">
                            <span className="font-bold">{msg.sender_name} ({msg.sender_role}): </span>
                            <span>{msg.message}</span>
                          </div>
                        ))}
                      </div>

                      {ret.support_email_dispatches && ret.support_email_dispatches.length > 0 && (
                        <div className="p-2.5 bg-sky-50 border border-sky-200 rounded-lg space-y-1">
                          <div className="text-[11px] font-bold text-sky-900">
                            Klinik Support Email Follow-Up Dossier ({ret.support_email_dispatches.length} dispatched)
                          </div>
                          <div className="space-y-1 max-h-28 overflow-y-auto">
                            {ret.support_email_dispatches.map((em) => (
                              <div key={em.id} className="text-[10px] text-sky-950 flex items-center justify-between gap-2 bg-white/80 px-2 py-1 rounded border border-sky-100">
                                <span className="truncate">
                                  <strong>{em.stage}</strong> → {em.recipient}
                                </span>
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
                          value={returnReplyMsg}
                          onChange={(e) => setReturnReplyMsg(e.target.value)}
                          placeholder="Post SuperAdmin compliance note to thread..."
                          className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!returnReplyMsg.trim()) return;
                            try {
                              await api.replyToReturnRequest(ret.id, returnReplyMsg.trim());
                              setReturnReplyMsg('');
                              showToast('success', 'Compliance note posted to return thread.');
                              await loadAll();
                            } catch (err: any) {
                              showToast('error', sanitizeFriendlyErrorMessage(err?.message));
                            }
                          }}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                        >
                          Send Note
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* G. REFUND & DISPUTE REGISTER (DUAL-PAYMENT SEPARATION)           */}
      {/* ================================================================ */}
      {activeSubTab === 'refunds' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Refund Settlement &amp; Dual-Payment Dispute Register ({refunds.length})
            </h3>
            <p className="text-xs text-slate-500">
              Strictly separates Direct Pharmacy M-Pesa/Paybill/Till payments from Klinik SasaPay/Intermediary collections. Gateway refunds require an authentic payout transaction reference before COMPLETED status.
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-3.5 py-2.5">Customer / Pharmacy</th>
                  <th className="px-3.5 py-2.5">Recipient Model</th>
                  <th className="px-3.5 py-2.5">Amount (KES)</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Refund Tx Ref</th>
                  <th className="px-3.5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refunds.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No refund transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  refunds.map((rf) => (
                    <tr key={rf.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-slate-900">{rf.customer_name}</div>
                        <div className="text-[11px] text-slate-500">{rf.pharmacy_name}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            rf.payment_recipient_type === 'pharmacy_direct'
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          {rf.payment_recipient_type}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-bold tabular-nums">
                        KES {rf.refund_amount_kes.toLocaleString()}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] uppercase">
                        {rf.status}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                        {rf.refund_tx_ref || 'Pending confirmation'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {rf.status !== 'COMPLETED' && rf.status !== 'REJECTED' && (
                          <button
                            type="button"
                            onClick={() => setConfirmPayoutRefund(rf)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirm Tx Ref
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* H. AUDIT LOGS                                                    */}
      {/* ================================================================ */}
      {activeSubTab === 'audit_logs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Read-Only Immutable Compliance Audit Trail ({filteredAuditLogs.length})
              </h3>
              <p className="text-xs text-slate-500">
                Chronological ledger of policy publications, consent actions, verifications, quarantines, refunds &amp; DSRs.
              </p>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="Filter event or actor..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[500px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px] sticky top-0">
                <tr>
                  <th className="px-3.5 py-2.5">Timestamp</th>
                  <th className="px-3.5 py-2.5">Event</th>
                  <th className="px-3.5 py-2.5">Actor / Role</th>
                  <th className="px-3.5 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No audit events logged yet.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2 font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="px-3.5 py-2 font-mono font-bold text-[11px] text-slate-900">
                        {log.event}
                      </td>
                      <td className="px-3.5 py-2 text-slate-700 whitespace-nowrap">
                        {log.user_name} <span className="text-slate-400">({log.user_role})</span>
                      </td>
                      <td className="px-3.5 py-2 text-slate-600">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* I. COMPLIANCE SETTINGS (CONFIGURABLE ENTITY & DPO PLACEHOLDERS)  */}
      {/* ================================================================ */}
      {activeSubTab === 'settings' && (
        <form
          ref={settingsForm.formRef}
          onSubmit={handleSaveSettings}
          noValidate
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Platform Legal Entity, DPO &amp; Regulatory Status Configuration
            </h3>
            <p className="text-xs text-slate-500">
              Update Klinik&apos;s verified corporate entity, physical Kenyan office address, DPO contact details, and official ODPC/PPB references. Never display unverified claims.
            </p>
          </div>

          <FormBannerError message={settingsForm.fieldErrors.form} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Registered Legal Entity</label>
              <input
                type="text"
                name="registered_legal_entity"
                value={settings.registered_legal_entity}
                onChange={(e) => {
                  setSettings({ ...settings, registered_legal_entity: e.target.value });
                  settingsForm.clearFieldError('registered_legal_entity');
                }}
                className={getInputErrorClass(settingsForm.fieldErrors.registered_legal_entity)}
              />
              <FormFieldError message={settingsForm.fieldErrors.registered_legal_entity} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Registered Office Address</label>
              <input
                type="text"
                name="registered_office_address"
                value={settings.registered_office_address}
                onChange={(e) => {
                  setSettings({ ...settings, registered_office_address: e.target.value });
                  settingsForm.clearFieldError('registered_office_address');
                }}
                className={getInputErrorClass(settingsForm.fieldErrors.registered_office_address)}
              />
              <FormFieldError message={settingsForm.fieldErrors.registered_office_address} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Data Protection Officer Name / Title</label>
              <input
                type="text"
                name="dpo_name_or_title"
                value={settings.dpo_name_or_title}
                onChange={(e) => {
                  setSettings({ ...settings, dpo_name_or_title: e.target.value });
                  settingsForm.clearFieldError('dpo_name_or_title');
                }}
                className={getInputErrorClass(settingsForm.fieldErrors.dpo_name_or_title)}
              />
              <FormFieldError message={settingsForm.fieldErrors.dpo_name_or_title} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">DPO Email</label>
              <input
                type="email"
                name="dpo_email"
                value={settings.dpo_email}
                onChange={(e) => {
                  setSettings({ ...settings, dpo_email: e.target.value });
                  settingsForm.clearFieldError('dpo_email');
                }}
                className={getInputErrorClass(settingsForm.fieldErrors.dpo_email)}
              />
              <FormFieldError message={settingsForm.fieldErrors.dpo_email} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">DPO Phone</label>
              <input
                type="text"
                value={settings.dpo_phone}
                onChange={(e) => setSettings({ ...settings, dpo_phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Support Email</label>
              <input
                type="text"
                value={settings.support_email}
                onChange={(e) => setSettings({ ...settings, support_email: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Support Phone</label>
              <input
                type="text"
                value={settings.support_phone}
                onChange={(e) => setSettings({ ...settings, support_phone: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Website URL</label>
              <input
                type="text"
                value={settings.website_url}
                onChange={(e) => setSettings({ ...settings, website_url: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">ODPC Registration Status</label>
              <input
                type="text"
                value={settings.odpc_registration_status}
                onChange={(e) => setSettings({ ...settings, odpc_registration_status: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">ODPC Certificate Reference</label>
              <input
                type="text"
                value={settings.odpc_registration_reference}
                onChange={(e) => setSettings({ ...settings, odpc_registration_reference: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">PPB Regulatory Status</label>
              <input
                type="text"
                value={settings.ppb_regulatory_status}
                onChange={(e) => setSettings({ ...settings, ppb_regulatory_status: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">PPB Regulatory Reference</label>
              <input
                type="text"
                value={settings.ppb_reference}
                onChange={(e) => setSettings({ ...settings, ppb_reference: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-200">
            <FormSubmitButton
              isSubmitting={settingsForm.isSubmitting}
              isSlow={settingsForm.isSlow}
              label="Save Verified Compliance Details"
              loadingLabel="Saving..."
              icon={<Save className="w-3.5 h-3.5" />}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs whitespace-nowrap"
            />
          </div>
        </form>
      )}

      {/* ================================================================ */}
      {/* J. PERSONAL DATA BREACH REGISTER (24h/48h/72h)                   */}
      {/* ================================================================ */}
      {activeSubTab === 'breaches' && (
        <DataBreachRegisterTab pharmacies={pharmacyList} onToast={showToast} />
      )}

      {/* Modal: Explicit Publish Confirmation */}
      {confirmPublishModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <h3 className="text-sm font-bold text-slate-900">
              Confirm Public Policy Publication
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Publishing <strong>{confirmPublishModal.document_title} v{confirmPublishModal.version}</strong> will make this wording immediately visible on the public legal URL and archive the prior live version.
              {confirmPublishModal.requires_reconsent && (
                <span className="block mt-2 font-semibold text-amber-800">
                  Re-consent is enabled: customers will be prompted to accept this version.
                </span>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmPublishModal(null)}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handlePublishPolicy(confirmPublishModal)}
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Confirm &amp; Publish Live
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Refund Payout with Mandatory Tx Reference */}
      {confirmPayoutRefund && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={payoutForm.formRef}
            onSubmit={handleConfirmPayout}
            noValidate
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Confirm Refund Payout Completion
            </h3>
            <FormBannerError message={payoutForm.fieldErrors.form} />
            <p className="text-slate-600">
              Enter the verified M-Pesa / Bank / SasaPay refund transaction reference for{' '}
              <strong>KES {confirmPayoutRefund.refund_amount_kes.toLocaleString()}</strong> ({confirmPayoutRefund.payment_recipient_type}).
            </p>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Verified Refund Transaction Reference *
              </label>
              <input
                type="text"
                name="payoutTxRef"
                value={payoutTxRef}
                onChange={(e) => {
                  setPayoutTxRef(e.target.value);
                  payoutForm.clearFieldError('payoutTxRef');
                }}
                placeholder="e.g. UKE9283741 or BNK-REV-4821"
                className={getInputErrorClass(
                  payoutForm.fieldErrors.payoutTxRef,
                  'w-full px-3 py-2 text-xs border rounded-lg font-mono uppercase focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              />
              <FormFieldError message={payoutForm.fieldErrors.payoutTxRef} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Settlement Notes</label>
              <input
                type="text"
                value={payoutNotes}
                onChange={(e) => setPayoutNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  payoutForm.resetFormState();
                  setConfirmPayoutRefund(null);
                }}
                className="px-3.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={payoutForm.isSubmitting}
                isSlow={payoutForm.isSlow}
                label="Complete Refund"
                loadingLabel="Completing..."
                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold"
              />
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default LegalComplianceDashboard;
