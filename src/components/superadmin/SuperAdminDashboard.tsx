import React, { useState, useEffect } from 'react';
import {
  Building2,
  Phone,
  MessageSquare,
  Smartphone,
  Plus,
  PlusCircle,
  ShieldCheck,
  Activity,
  AlertOctagon,
  RefreshCw,
  Send,
  Radio,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Lock,
  Upload,
  Key,
  Image as ImageIcon,
  BarChart3,
  TrendingUp,
  MapPin,
  Users,
  Share2,
  FileCheck2,
  Eye,
  Clock,
  ShieldAlert,
  Calendar,
  Layers,
  FileText,
  Stethoscope,
  Briefcase,
  Wallet,
} from 'lucide-react';
import {
  PharmacyTenant,
  AuditLog,
  PharmacyBranch,
  SupportModeSession,
  UserSession,
  ProfessionalProfile,
  ProfessionalCredential,
  ProfessionalCategory,
  PlatformServiceCategory,
  CorporateClient,
  CorporateInvoice,
  CentreRbacAuditLog,
  CentreRoleCode,
  CentreRoleDefinition,
  Role,
} from '../../types';
import { api, mapFacilityRowToTenant } from '../../services/api';
import { supabase, isSupabaseConfigured } from '../../services/supabaseClient';
import { ALL_PERMISSION_ACTIONS, CENTRE_PERMISSION_CATEGORIES } from '../../data/defaultCentreRbac';
import { PharmacyLogoUploadModal } from '../pharmacy/PharmacyLogoUploadModal';
import { CreateUserModal } from '../users/CreateUserModal';
import { PerformanceMetricsDashboard } from './PerformanceMetricsDashboard';
import { DigitalHealthCertificationCentre } from '../regulatory/DigitalHealthCertificationCentre';
import { SuperAdminClinicalDocumentsView } from './SuperAdminClinicalDocumentsView';
import { PrivacyRegulatoryPosture } from './PrivacyRegulatoryPosture';
import { ActionRequiredPanel } from './ActionRequiredPanel';
import { ClickableHierarchyBreadcrumb } from './ClickableHierarchyBreadcrumb';
import { Tenant360Modal } from './Tenant360Modal';
import { BranchDetailsModal } from './BranchDetailsModal';
import { GrowthSuccessCentre, GrowthSubView } from './GrowthSuccessCentre';
import { SupportModeModal } from './SupportModeModal';
import { AccessReviewPanel } from './AccessReviewPanel';
import { OnboardingEngineView } from './OnboardingEngineView';
import { DataGovernanceSuite } from './DataGovernanceSuite';
import { IntegrationHealthView } from './IntegrationHealthView';
import { DataFlowMapView } from './DataFlowMapView';
import { PlatformHealthKPIs } from './PlatformHealthKPIs';
import { ExpandedSecuritySuite } from './ExpandedSecuritySuite';
import { AddPharmacyWizardModal } from './AddPharmacyWizardModal';
import { CreateFacilityModal } from './CreateFacilityModal';
import { CommunicationProviderSettingsModal } from './CommunicationProviderSettingsModal';
import { SubscriptionPackageManagement } from './SubscriptionPackageManagement';
import { NonPharmacySubscriptionManagement } from './NonPharmacySubscriptionManagement';
import { RoleReportsView } from '../reports/RoleReportsView';
import { ResetAdminPasswordModal } from './ResetAdminPasswordModal';
import { PharmacyReviewApprovalModal } from './PharmacyReviewApprovalModal';
import { CustomerManagementView } from './CustomerManagementView';
import { SuperAdminTicketAnalytics } from './SuperAdminTicketAnalytics';
import { FleetManagementView } from './FleetManagementView';
import { PlatformHardeningConsole } from './PlatformHardeningConsole';
import { LegalComplianceDashboard } from './LegalComplianceDashboard';
import { SuperAdminFinanceHub } from '../finance/SuperAdminFinanceHub';
import { KlinikStaffDepartmentsAdminView } from '../klinik/KlinikStaffDepartmentsAdminView';
import { StockIntelligenceGovernanceView } from './StockIntelligenceGovernanceView';
import { NotificationCentreView } from './NotificationCentreView';
import { IdentityHealthAndAuditPanel } from './IdentityHealthAndAuditPanel';
import { useCreateForm, emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface SuperAdminDashboardProps {
  pharmacies: PharmacyTenant[];
  onRefresh: () => void;
  activeTab: string;
  onPharmacyUpdated?: (pharmacy: PharmacyTenant) => void;
  onTabChange?: (tab: string) => void;
  onImpersonateTenant?: (pharmacy: PharmacyTenant) => void;
  onStartSupportModeSession?: (session: SupportModeSession) => void;
  onOpenSecurityModal?: () => void;
  onOpenRbacModal?: () => void;
}

export const SuperAdminDashboard: React.FC<SuperAdminDashboardProps> = ({
  pharmacies,
  onRefresh,
  activeTab,
  onPharmacyUpdated,
  onTabChange,
  onImpersonateTenant,
  onStartSupportModeSession,
  onOpenSecurityModal,
  onOpenRbacModal,
}) => {
  const [selectedPharmacy, setSelectedPharmacy] = useState<PharmacyTenant | null>(pharmacies[0] || null);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [showCreateFacilityModal, setShowCreateFacilityModal] = useState(false);
  const [showCommProvidersModal, setShowCommProvidersModal] = useState(false);
  const [logoModalPharmacy, setLogoModalPharmacy] = useState<PharmacyTenant | null>(null);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showResetAdminModal, setShowResetAdminModal] = useState(false);
  const [resetAdminModalTarget, setResetAdminModalTarget] = useState<UserSession | null>(null);
  const [resetAdminPharmacyId, setResetAdminPharmacyId] = useState<string | null>(null);
  const [reviewApprovalTarget, setReviewApprovalTarget] = useState<PharmacyTenant | null>(null);
  const [internalTab, setInternalTab] = useState<string>(activeTab || 'tenants');
  const [subscriptionDomainTab, setSubscriptionDomainTab] = useState<'professional' | 'pharmacy'>('professional');
  const [facilityTypeFilter, setFacilityTypeFilter] = useState<'all' | 'pharmacy' | 'professional_centre'>('all');

  // Multi-Facility Governance State
  const [saProfessionals, setSaProfessionals] = useState<
    Array<
      ProfessionalProfile & {
        verification_state?: string;
        credentials: Array<
          ProfessionalCredential & {
            signed_preview_url?: string;
            signed_download_url?: string;
            is_expired?: boolean;
            days_until_expiry?: number | null;
          }
        >;
        facility_status: string;
      }
    >
  >([]);
  const [profStatusFilter, setProfStatusFilter] = useState<string>('all');
  const [profRejectNotes, setProfRejectNotes] = useState<Record<string, string>>({});
  const [saCredPreview, setSaCredPreview] = useState<{
    title: string;
    url: string;
    downloadUrl: string;
    mime?: string;
  } | null>(null);
  const [saReviewActionMsg, setSaReviewActionMsg] = useState<string | null>(null);
  const [highlightedProfId, setHighlightedProfId] = useState<string | null>(null);
  const notificationRefreshRequestedRef = React.useRef<string | null>(null);
  const [saCalendars, setSaCalendars] = useState<
    Array<{
      facility_id: string;
      facility_name: string;
      consultation_config: any;
      practitioners_count: number;
      availability_rules_count: number;
      rules: any[];
    }>
  >([]);
  const [saCategories, setSaCategories] = useState<{
    professional_categories: ProfessionalCategory[];
    service_categories: PlatformServiceCategory[];
  }>({ professional_categories: [], service_categories: [] });
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryBody, setNewCategoryBody] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [newServiceCatName, setNewServiceCatName] = useState('');
  const [newServiceCatDesc, setNewServiceCatDesc] = useState('');
  const catForm = useCreateForm<'name' | 'body'>({ identifierLabel: 'Category' });
  const serviceCatForm = useCreateForm<'name' | 'desc'>({ identifierLabel: 'Service Category' });
  const [saCorporateOverview, setSaCorporateOverview] = useState<{
    totals: any;
    clients: CorporateClient[];
    invoices: CorporateInvoice[];
    recent_transactions: any[];
  } | null>(null);
  const [saConsultOverview, setSaConsultOverview] = useState<{
    summary: any;
    appointments: any[];
    privacy_notice: string;
  } | null>(null);
  const [saCentreRbac, setSaCentreRbac] = useState<{
    centres: Array<{
      facility_id: string;
      name: string;
      pharmacy_code: string;
      county: string;
      registration_status: string;
      facility_status: string;
      subscription_status: string;
      staff_count: number;
      active_staff_count: number;
      admins_and_owners: Array<{
        user_id: string;
        name: string;
        email: string;
        role_code: Role;
        status: string;
      }>;
      break_glass_count: number;
      denied_security_events: number;
    }>;
    role_definitions: CentreRoleDefinition[];
    recent_security_events: CentreRbacAuditLog[];
    privacy_notice: string;
  } | null>(null);
  const [selectedGlobalRoleCode, setSelectedGlobalRoleCode] = useState<CentreRoleCode>('receptionist');
  const [roleTemplateNotice, setRoleTemplateNotice] = useState<string | null>(null);
  const [governanceLoading, setGovernanceLoading] = useState(false);

  const [directoryFacilities, setDirectoryFacilities] = useState<PharmacyTenant[] | null>(null);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [activationNotice, setActivationNotice] = useState<string | null>(null);

  const displayedFacilities = directoryFacilities !== null ? directoryFacilities : pharmacies;

  const loadDirectoryFromSupabase = React.useCallback(async () => {
    if (!isSupabaseConfigured() || !supabase) {
      setDirectoryFacilities(null);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .order('created_at', { ascending: false });
      console.log('[SuperAdmin Facilities List] supabase.from("facilities").select result:', {
        count: data?.length ?? 0,
        error,
      });
      if (error) {
        setDirectoryError(
          sanitizeFriendlyErrorMessage(error.message) || 'Could not load facilities. Please refresh and try again.'
        );
        return;
      }
      setDirectoryError(null);
      setDirectoryFacilities((data || []).map((row) => mapFacilityRowToTenant(row)));
    } catch (err: any) {
      setDirectoryError(sanitizeFriendlyErrorMessage(err?.message) || 'Could not load facilities. Please refresh and try again.');
    }
  }, []);

  const pendingApprovals = React.useMemo(
    () =>
      displayedFacilities
        .filter((p) => p.status === 'pending_approval' || (p as any).approval_status === 'pending_approval')
        .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()),
    [displayedFacilities]
  );

  // Synchronously compute effectiveTab so switching tabs from AppShell or subnav is immediate
  const effectiveTab = React.useMemo(() => {
    const raw = activeTab || internalTab || 'tenants';
    if (raw === 'security_suite' || raw === 'security') return 'security';
    if (raw === 'dashboard' || raw === 'pharmacies') return 'tenants';
    return raw;
  }, [activeTab, internalTab]);

  // Hierarchy Navigation & Modals
  const [activeHierarchyLevel, setActiveHierarchyLevel] = useState<'organisation' | 'tenant' | 'branch' | 'user' | 'patient'>('organisation');
  const [tenant360Target, setTenant360Target] = useState<PharmacyTenant | null>(null);
  const [branchDetailsTarget, setBranchDetailsTarget] = useState<PharmacyTenant | null>(null);
  const [branchDetailsActiveBranch, setBranchDetailsActiveBranch] = useState<PharmacyBranch | null>(null);
  const [supportModeTarget, setSupportModeTarget] = useState<PharmacyTenant | null>(null);
  const [showPatientNoticeModal, setShowPatientNoticeModal] = useState(false);

  // Communications Test Bench state
  const [testChannel, setTestChannel] = useState<'voice' | 'sms' | 'whatsapp'>('sms');
  const [testRecipient, setTestRecipient] = useState('');
  const [testOutput, setTestOutput] = useState<any>(null);
  const [testing, setTesting] = useState(false);

  // Synchronize internalTab with activeTab prop
  useEffect(() => {
    if (activeTab) {
      if (activeTab === 'security_suite' || activeTab === 'security') {
        setInternalTab('security');
      } else if (activeTab === 'dashboard' || activeTab === 'pharmacies') {
        setInternalTab('tenants');
      } else {
        setInternalTab(activeTab);
      }
    }
  }, [activeTab]);

  const onTabChangeRef = React.useRef(onTabChange);
  const onRefreshRef = React.useRef(onRefresh);
  onTabChangeRef.current = onTabChange;
  onRefreshRef.current = onRefresh;

  // Open underlying review modal / task content whenever SuperAdmin clicks "Open Task" from banner or Notification Drawer
  const processPendingNotificationAction = React.useCallback(
    (incomingPayload?: any) => {
      let payload = incomingPayload;
      if (!payload) {
        try {
          const raw = sessionStorage.getItem('afya_pending_notification_action');
          if (!raw) return;
          payload = JSON.parse(raw);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;

      // Ignore stale deep links older than 5 minutes
      if (payload.ts && Date.now() - Number(payload.ts) > 5 * 60 * 1000) {
        try {
          sessionStorage.removeItem('afya_pending_notification_action');
        } catch {
          // ignore
        }
        return;
      }

      const rawTarget = String(payload.target_tab || '');
      const normalizedTarget = rawTarget === 'pharmacies' || rawTarget === 'dashboard' ? 'tenants' : rawTarget;
      const notifType = String(payload.notification_type || '');
      const refId = payload.reference_id ? String(payload.reference_id) : '';
      const refNumber = payload.reference_number ? String(payload.reference_number) : '';
      const entityName = payload.entity_name ? String(payload.entity_name) : '';
      const msgText = `${payload.title || ''} ${payload.message || ''}`;

      // 1. Facility / Pharmacy / Professional Centre onboarding & tenant task
      const isFacilityTask =
        normalizedTarget === 'tenants' ||
        notifType === 'facility_approval' ||
        (!!refId && pharmacies.some((p) => p.id === refId));

      if (isFacilityTask) {
        setInternalTab('tenants');
        if (onTabChangeRef.current) onTabChangeRef.current('tenants');
        setFacilityTypeFilter('all');

        // Extract facility code like AFPC-130 or AFYA-101 from message if reference_number omitted
        const codeMatch = msgText.match(/\(([A-Z]{2,6}-\d+)\)/i);
        const extractedCode = (refNumber || (codeMatch ? codeMatch[1] : '')).toLowerCase();

        const matchedFacility =
          (refId ? pharmacies.find((p) => p.id === refId) : undefined) ||
          (extractedCode ? pharmacies.find((p) => p.pharmacy_code?.toLowerCase() === extractedCode) : undefined) ||
          (entityName ? pharmacies.find((p) => p.name.toLowerCase() === entityName.toLowerCase()) : undefined);

        if (matchedFacility) {
          setSelectedPharmacy(matchedFacility);
          const needsApprovalModal =
            matchedFacility.status === 'pending_approval' ||
            (matchedFacility as any).approval_status === 'pending_approval' ||
            (matchedFacility as any).approval_status === 'rejected' ||
            notifType === 'facility_approval' ||
            /registration|application|approval|kyc/i.test(msgText);

          if (needsApprovalModal) {
            setReviewApprovalTarget(matchedFacility);
          } else {
            setTenant360Target(matchedFacility);
          }

          try {
            sessionStorage.removeItem('afya_pending_notification_action');
          } catch {
            // ignore
          }
          notificationRefreshRequestedRef.current = null;
          return;
        }

        // If newly created facility isn't in current pharmacies prop yet, refresh once
        if (payload.id && notificationRefreshRequestedRef.current !== String(payload.id)) {
          notificationRefreshRequestedRef.current = String(payload.id);
          onRefreshRef.current();
        }
        return;
      }

      // 2. Practitioner Credential Verification Queue
      if (normalizedTarget === 'professionals_review' || notifType === 'practitioner_verification') {
        setInternalTab('professionals_review');
        if (onTabChangeRef.current) onTabChangeRef.current('professionals_review');
        setProfStatusFilter('all');
        if (refId) {
          setHighlightedProfId(refId);
          setTimeout(() => {
            const el = document.getElementById(`sa-prof-${refId}`);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 250);
        }
        try {
          sessionStorage.removeItem('afya_pending_notification_action');
        } catch {
          // ignore
        }
        return;
      }

      // 3. Subscriptions Queue
      if (normalizedTarget === 'subscriptions') {
        setInternalTab('subscriptions');
        if (onTabChangeRef.current) onTabChangeRef.current('subscriptions');
        if (/pharmacy/i.test(msgText) && !/professional|centre|clinic/i.test(msgText)) {
          setSubscriptionDomainTab('pharmacy');
        } else if (/professional|centre|clinic|practitioner/i.test(msgText)) {
          setSubscriptionDomainTab('professional');
        }
        try {
          sessionStorage.removeItem('afya_pending_notification_action');
        } catch {
          // ignore
        }
        return;
      }

      // 4. Consultation Payments / Finance Withdrawals / Other tabs
      if (normalizedTarget) {
        if (
          (normalizedTarget === 'consultation_payments' ||
            normalizedTarget === 'finance:consultation_payments' ||
            notifType === 'consultation_payment_verification') &&
          (refId || refNumber)
        ) {
          try {
            const payTarget = { id: refId, refNumber };
            sessionStorage.setItem('afya_selected_consult_payment', JSON.stringify(payTarget));
            window.dispatchEvent(new CustomEvent('afya-selected-consult-payment-changed', { detail: payTarget }));
          } catch {
            // ignore
          }
        }
        setInternalTab(normalizedTarget);
        if (onTabChangeRef.current) onTabChangeRef.current(normalizedTarget);
        if (normalizedTarget !== 'legal_compliance') {
          try {
            sessionStorage.removeItem('afya_pending_notification_action');
          } catch {
            // ignore
          }
        }
      }
    },
    [pharmacies]
  );

  useEffect(() => {
    processPendingNotificationAction();
  }, [processPendingNotificationAction]);

  useEffect(() => {
    const onOpenTask = (ev: Event) => {
      const customEv = ev as CustomEvent;
      processPendingNotificationAction(customEv.detail);
    };
    window.addEventListener('afya-open-notification-task', onOpenTask);
    return () => window.removeEventListener('afya-open-notification-task', onOpenTask);
  }, [processPendingNotificationAction]);

  // Keep SuperAdmin facilities & pending approvals synchronized when notifications arrive or window regains focus
  const lastAutoRefreshRef = React.useRef<number>(0);
  useEffect(() => {
    const triggerThrottledRefresh = () => {
      const now = Date.now();
      if (now - lastAutoRefreshRef.current < 10_000) return;
      lastAutoRefreshRef.current = now;
      onRefreshRef.current();
    };
    window.addEventListener('afya-notifications-updated', triggerThrottledRefresh);
    window.addEventListener('focus', triggerThrottledRefresh);
    return () => {
      window.removeEventListener('afya-notifications-updated', triggerThrottledRefresh);
      window.removeEventListener('focus', triggerThrottledRefresh);
    };
  }, []);

  useEffect(() => {
    if (effectiveTab === 'tenants') {
      void loadDirectoryFromSupabase();
    }
    if (effectiveTab === 'professionals_review' || effectiveTab === 'calendars_overview') {
      setGovernanceLoading(true);
      Promise.all([
        api.getSuperAdminProfessionals().then((res) => setSaProfessionals(res.professionals || [])).catch(() => {}),
        api.getSuperAdminCalendarsOverview().then((res) => setSaCalendars(res.calendars || [])).catch(() => {}),
      ]).finally(() => setGovernanceLoading(false));
    } else if (effectiveTab === 'facility_governance') {
      setGovernanceLoading(true);
      api
        .getSuperAdminCategories()
        .then((res) => setSaCategories(res))
        .catch(() => {})
        .finally(() => setGovernanceLoading(false));
    } else if (effectiveTab === 'corporate_consultations') {
      setGovernanceLoading(true);
      Promise.all([
        api.getSuperAdminCorporateOverview().catch(() => null),
        api.getSuperAdminConsultationsOverview().catch(() => null),
      ])
        .then(([corp, cons]) => {
          setSaCorporateOverview(corp);
          setSaConsultOverview(cons);
        })
        .finally(() => setGovernanceLoading(false));
    } else if (effectiveTab === 'centre_rbac') {
      setGovernanceLoading(true);
      api
        .getSuperAdminCentreRbacOverview()
        .then((res) => setSaCentreRbac(res))
        .catch(() => {})
        .finally(() => setGovernanceLoading(false));
    }
  }, [effectiveTab]);

  // Keep selectedPharmacy synchronized with real facilities list (reset to null when empty)
  useEffect(() => {
    if (pharmacies.length === 0) {
      setSelectedPharmacy((prev) => (prev === null ? prev : null));
      return;
    }
    setSelectedPharmacy((prev) =>
      prev && pharmacies.some((p) => p.id === prev.id) ? prev : pharmacies[0]
    );
  }, [pharmacies]);

  const handleTabClick = (tabId: string) => {
    setInternalTab(tabId);
    if (onTabChange) {
      onTabChange(tabId);
    }
  };

  const handleHierarchySelect = (level: 'organisation' | 'tenant' | 'branch' | 'user' | 'patient') => {
    setActiveHierarchyLevel(level);
    if (level === 'organisation') {
      setInternalTab('tenants');
      if (onTabChange) onTabChange('tenants');
    } else if (level === 'tenant') {
      const target = selectedPharmacy || pharmacies[0];
      if (target) setTenant360Target(target);
    } else if (level === 'branch') {
      const target = selectedPharmacy || pharmacies[0];
      if (target) {
        setBranchDetailsTarget(target);
        setBranchDetailsActiveBranch(target.branches?.[0] || null);
      }
    } else if (level === 'user') {
      setInternalTab('access_review');
      if (onTabChange) onTabChange('access_review');
    } else if (level === 'patient') {
      setShowPatientNoticeModal(true);
    }
  };

  const handleSupportModeSessionStarted = (session: SupportModeSession) => {
    const target = pharmacies.find((p) => p.id === session.target_tenant_id) || selectedPharmacy;
    if (onStartSupportModeSession) {
      onStartSupportModeSession(session);
    }
    if (target && onImpersonateTenant) {
      onImpersonateTenant(target);
    }
    onRefresh();
  };

  const handleToggleStatus = async (pharmacy: PharmacyTenant) => {
    const nextStatus = pharmacy.status === 'active' ? 'suspended' : 'active';
    if (confirm(`Are you sure you want to change status of ${pharmacy.name} to ${nextStatus.toUpperCase()}?`)) {
      await api.setPharmacyStatus(pharmacy.id, nextStatus);
      onRefresh();
    }
  };

  const handleTestCommunication = async (channel: 'voice' | 'sms' | 'whatsapp') => {
    if (!selectedPharmacy) return;
    setTesting(true);
    setTestOutput(null);
    try {
      const res = await api.testCommunicationChannel({
        pharmacy_id: selectedPharmacy.id,
        channel,
        test_recipient: testRecipient,
      });
      setTestOutput(res.result);
      onRefresh();
    } catch (err: any) {
      setTestOutput({ details: `Failed: ${err.message}`, status: 'failed' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Platform Owner Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-emerald-600" />
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Klinik Platform — SuperAdmin Operations Command Centre
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Production multi-tenant infrastructure, regulatory evidence verification, zero-trust security & gateway telemetry
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => handleTabClick('subscriptions')}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-950 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            title="Configure Software Packages, Tiers, Feature Gates & Quotas"
          >
            <Layers className="w-3.5 h-3.5 text-emerald-700" />
            <span>Packages &amp; Entitlements</span>
          </button>

          <button
            onClick={() => setShowCommProvidersModal(true)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            title="Configure Telecom Gateways, Global Defaults & Margins"
          >
            <Radio className="w-3.5 h-3.5 text-blue-600" />
            <span>Communication Providers</span>
          </button>

          <button
            onClick={() => {
              const target = selectedPharmacy || pharmacies[0];
              if (target) setSupportModeTarget(target);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            title="Start an audited SuperAdmin support mode session on a tenant"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Support Mode</span>
          </button>

          <button
            onClick={() => {
              setResetAdminModalTarget(null);
              setResetAdminPharmacyId(null);
              setShowResetAdminModal(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            title="Reset administrator password across any tenant facility"
          >
            <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>Reset Admin Password</span>
          </button>

          <button
            onClick={() => setShowCreateUserModal(true)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
          >
            <Key className="w-3.5 h-3.5 text-slate-600 shrink-0" />
            <span>Provision User</span>
          </button>

          <button
            onClick={() => setShowCreateFacilityModal(true)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            title="Create a new Pharmacy Facility or Professional Centre directly"
          >
            <Plus className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>Create Facility</span>
          </button>

          <button
            onClick={() => setShowOnboardingWizard(true)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            title="Launch 8-Stage Onboarding with Communication Bouquet Allocation"
          >
            <PlusCircle className="w-4 h-4 shrink-0 text-white" />
            <span>Add Pharmacy (8 Steps)</span>
          </button>
        </div>
      </div>

      {/* 1. Production Command Centre Sub-Navigation Strip */}
      <div className="border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth text-xs py-0.5">
          {[
            { id: 'tenants', label: 'Facilities & Tenants', icon: Building2 },
            { id: 'klinik_staff', label: 'Klinik Staff & Departments', icon: Users },
            { id: 'professionals_review', label: 'Practitioner Verification', icon: Stethoscope },
            { id: 'consultation_payments', label: 'Pending Consultation Payments', icon: Wallet },
            { id: 'calendars_overview', label: 'Global Calendars', icon: Calendar },
            { id: 'facility_governance', label: 'Categories & Services', icon: Layers },
            { id: 'corporate_consultations', label: 'Corporate & Consultations', icon: Briefcase },
            { id: 'centre_rbac', label: 'Centre RBAC & Privacy', icon: ShieldCheck },
            { id: 'identity_health', label: 'Identity & Email Health', icon: ShieldCheck },
            { id: 'identity_audit_report', label: 'Identity Audit Report', icon: FileText },
            { id: 'finance:dashboard', label: 'Finance & Wallets', icon: Wallet },
            { id: 'growth:executive', label: 'Growth & Success Centre', icon: TrendingUp },
            { id: 'tickets:analytics', label: 'Prescription Tickets & SLAs', icon: FileText },
            { id: 'onboarding', label: 'Onboarding Engine', icon: PlusCircle },
            { id: 'subscriptions', label: 'Packages & Billing', icon: Layers },
            { id: 'metrics', label: 'Performance Metrics', icon: BarChart3 },
            { id: 'reports', label: 'Platform Reports & Audits', icon: FileText },
            { id: 'notifications_centre', label: 'Notification Centre', icon: Send },
            { id: 'communications', label: 'Carrier Bouquets', icon: Radio },
            { id: 'integrations', label: 'Integrations', icon: Activity },
            { id: 'data_flow', label: 'Data Flow Map', icon: Share2 },
            { id: 'security', label: 'Security Operations', icon: ShieldCheck },
            { id: 'infrastructure', label: 'Platform & Cyber Hardening', icon: ShieldCheck },
            { id: 'access_review', label: 'Access Review', icon: Users },
            { id: 'governance', label: 'Data Governance', icon: Lock },
            { id: 'stock_intelligence_gov', label: 'Stock Intelligence Governance', icon: TrendingUp },
            { id: 'legal_compliance', label: 'Legal & Compliance', icon: ShieldCheck },
            { id: 'certification', label: 'Health Certification', icon: FileCheck2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = effectiveTab === tab.id || (tab.id === 'tenants' && effectiveTab === 'dashboard');
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg font-medium text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isCurrent
                    ? 'bg-slate-900 text-white font-semibold shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main View Router based on effectiveTab */}
      {effectiveTab === 'notifications_centre' ? (
        <NotificationCentreView />
      ) : effectiveTab === 'identity_health' || effectiveTab === 'identity_audit_report' ? (
        <IdentityHealthAndAuditPanel
          initialMode={effectiveTab === 'identity_audit_report' ? 'report' : 'health'}
        />
      ) : effectiveTab === 'klinik_staff' ? (
        <KlinikStaffDepartmentsAdminView />
      ) : effectiveTab === 'consultation_payments' ? (
        <SuperAdminFinanceHub
          activeSubTab="finance:consultation_payments"
          onSubTabChange={(sub) => handleTabClick(sub)}
          pharmacies={pharmacies}
        />
      ) : effectiveTab === 'finance' || effectiveTab.startsWith('finance:') ? (
        <SuperAdminFinanceHub
          activeSubTab={effectiveTab === 'finance' ? 'finance:dashboard' : effectiveTab}
          onSubTabChange={(sub) => handleTabClick(sub)}
          pharmacies={pharmacies}
        />
      ) : effectiveTab === 'growth' || effectiveTab.startsWith('growth:') ? (
        <GrowthSuccessCentre
          activeSubView={
            ((effectiveTab.startsWith('growth:') ? effectiveTab.split(':')[1] : 'executive') as GrowthSubView) ||
            'executive'
          }
          onNavigateSubView={(sub) => handleTabClick(`growth:${sub}`)}
        />
      ) : effectiveTab === 'fleets' || effectiveTab === 'fleet-couriers' || effectiveTab === 'couriers' ? (
        <FleetManagementView mode="superadmin" pharmacies={pharmacies} />
      ) : effectiveTab === 'tickets:analytics' || effectiveTab === 'tickets' || effectiveTab === 'prescription_tickets' ? (
        <SuperAdminTicketAnalytics allPharmacies={pharmacies} />
      ) : effectiveTab === 'subscriptions' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
            <div className="text-xs text-slate-600">
              Select Subscription Scope: Pharmacy facilities and Non-Pharmacy professional facilities maintain separate packages, quotas, and billing rules.
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setSubscriptionDomainTab('professional')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subscriptionDomainTab === 'professional'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Professional Facilities
              </button>
              <button
                type="button"
                onClick={() => setSubscriptionDomainTab('pharmacy')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  subscriptionDomainTab === 'pharmacy'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pharmacy Subscriptions
              </button>
            </div>
          </div>

          {subscriptionDomainTab === 'professional' ? (
            <NonPharmacySubscriptionManagement onRefreshParent={onRefresh} />
          ) : (
            <SubscriptionPackageManagement
              pharmacies={pharmacies}
              onRefreshParent={onRefresh}
              initialSubTab="packages"
            />
          )}
        </div>
      ) : effectiveTab === 'customers' ? (
        <CustomerManagementView />
      ) : effectiveTab === 'onboarding' ? (
        <OnboardingEngineView onRefreshParent={onRefresh} />
      ) : effectiveTab === 'security' ? (
        <ExpandedSecuritySuite
          onRunIdorTest={onOpenSecurityModal}
          onOpenRbacModal={onOpenRbacModal}
        />
      ) : effectiveTab === 'infrastructure' || effectiveTab === 'platform_hardening' ? (
        <PlatformHardeningConsole />
      ) : effectiveTab === 'access_review' ? (
        <AccessReviewPanel
          pharmacies={pharmacies}
          onResetPassword={(target) => {
            setResetAdminModalTarget(target);
            setShowResetAdminModal(true);
          }}
        />
      ) : effectiveTab === 'governance' ? (
        <DataGovernanceSuite pharmacies={pharmacies} />
      ) : effectiveTab === 'stock_intelligence_gov' ? (
        <StockIntelligenceGovernanceView />
      ) : effectiveTab === 'legal_compliance' ? (
        <LegalComplianceDashboard onRefreshParent={onRefresh} />
      ) : effectiveTab === 'integrations' ? (
        <IntegrationHealthView />
      ) : effectiveTab === 'data_flow' ? (
        <DataFlowMapView />
      ) : effectiveTab === 'certification' ? (
        <DigitalHealthCertificationCentre />
      ) : effectiveTab === 'metrics' ? (
        <PerformanceMetricsDashboard
          pharmacies={pharmacies}
          onRefresh={onRefresh}
        />
      ) : effectiveTab === 'reports' ? (
        <RoleReportsView
          role="superadmin"
          pharmacy={selectedPharmacy}
          onRefresh={onRefresh}
        />
      ) : effectiveTab === 'communications' ? (
        /* Communication Carrier Bouquets & Engine Test Bench */
        <div className="space-y-6">
          <SubscriptionPackageManagement
            pharmacies={pharmacies}
            onRefreshParent={onRefresh}
            initialSubTab="bouquets"
          />

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-600" />
                  RP Digital Phone &amp; Telecom Integration Test Bench
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Active Tenant Scope: <strong className="text-slate-800">{selectedPharmacy?.name}</strong> ({selectedPharmacy?.communications?.did_number || selectedPharmacy?.phone || 'Not Assigned'})
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Recipient Test Phone Number (Kenya MSISDN)
                  </label>
                  <input
                    type="text"
                    value={testRecipient}
                    onChange={(e) => setTestRecipient(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleTestCommunication('sms')}
                    disabled={testing}
                    className="flex-1 py-2 px-3 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Test SMS Gateway
                  </button>
                  <button
                    onClick={() => handleTestCommunication('whatsapp')}
                    disabled={testing}
                    className="flex-1 py-2 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Test WhatsApp Cloud
                  </button>
                  <button
                    onClick={() => handleTestCommunication('voice')}
                    disabled={testing}
                    className="flex-1 py-2 px-3 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Test Voice DID Call
                  </button>
                </div>
              </div>

              {testOutput && (
                <div className="p-3 bg-slate-900 text-slate-100 rounded-xl text-xs font-mono space-y-1">
                  <div className="text-emerald-400 font-bold">
                    ✓ RP Digital Telephony Response
                  </div>
                  <div>Message ID: {testOutput.provider_id || 'RP-MSG-881294'}</div>
                  <div>Delivery Status: {testOutput.status?.toUpperCase() || 'DELIVERED'}</div>
                  <div className="text-slate-400 text-[11px] mt-1">{testOutput.details}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : effectiveTab === 'professionals_review' ? (
        /* PRACTITIONER CREDENTIAL VERIFICATION QUEUE (TWO-TIER + GLOBAL OVERSIGHT) */
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Practitioner Credential Verification Queue</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                SuperAdmin regulatory verification &amp; global oversight. First practitioners require SuperAdmin sign-off; approved practitioners show permanent APPROVED status and can be suspended if a licence expires or is found invalid.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              {[
                { id: 'all', label: 'All' },
                { id: 'PENDING_REVIEW', label: 'Pending Review' },
                { id: 'ADDITIONAL_INFO_REQUIRED', label: 'Info Required' },
                { id: 'APPROVED', label: 'Approved' },
                { id: 'REJECTED', label: 'Rejected' },
                { id: 'SUSPENDED', label: 'Suspended' },
                { id: 'EXPIRED_CREDENTIALS', label: 'Expired Licences' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setProfStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    profStatusFilter === st.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {saReviewActionMsg && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 flex items-center justify-between">
              <span>{saReviewActionMsg}</span>
              <button type="button" onClick={() => setSaReviewActionMsg(null)} className="underline font-semibold cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {governanceLoading ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              Loading practitioners...
            </div>
          ) : (
            <div className="space-y-3">
              {saProfessionals
                .filter((p) => {
                  if (profStatusFilter === 'all') return true;
                  const state = p.verification_state || (p.verification_status === 'verified' ? 'APPROVED' : 'PENDING_REVIEW');
                  if (profStatusFilter === 'EXPIRED_CREDENTIALS') {
                    return state === 'EXPIRED_CREDENTIALS' || (p.credentials || []).some((c) => c.is_expired);
                  }
                  return state === profStatusFilter;
                })
                .map((prof) => {
                  const lifecycleState =
                    prof.verification_state ||
                    (prof.verification_status === 'verified'
                      ? 'APPROVED'
                      : prof.verification_status === 'rejected'
                      ? 'REJECTED'
                      : 'PENDING_REVIEW');
                  const isApproved = lifecycleState === 'APPROVED' || prof.verification_status === 'verified';
                  const isSuspended = lifecycleState === 'SUSPENDED';

                  return (
                    <div
                      key={prof.id}
                      id={`sa-prof-${prof.id}`}
                      className={`bg-white rounded-xl p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 transition-all ${
                        highlightedProfId === prof.id
                          ? 'border-2 border-emerald-500 ring-2 ring-emerald-200/70 shadow-sm'
                          : 'border border-slate-200'
                      }`}
                    >
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 text-sm">{prof.full_name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-semibold">{prof.category_name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600">{prof.facility_name}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-bold uppercase text-[11px] ${
                              isApproved
                                ? 'text-emerald-700'
                                : isSuspended || lifecycleState === 'REJECTED' || lifecycleState === 'EXPIRED_CREDENTIALS'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {lifecycleState.replace(/_/g, ' ')}
                          </span>
                          {prof.is_first_practitioner && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[11px] font-semibold text-blue-700">First Organisation Practitioner</span>
                            </>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 font-mono tabular-nums">
                          {prof.licensing_body} · License No: {prof.registration_number} · Fee: KES{' '}
                          {(prof.consultation_fee_kes || 0).toLocaleString()}
                        </div>

                        {prof.credentials && prof.credentials.length > 0 && (
                          <div className="border-t border-slate-100 pt-2 space-y-1.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              Uploaded Licensing Credentials
                            </p>
                            <div className="divide-y divide-slate-100">
                              {prof.credentials.map((c) => (
                                <div key={c.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div>
                                    <span className="font-semibold text-slate-800">{c.document_name}</span>{' '}
                                    <span className="text-slate-500 font-mono">({c.file_name})</span>
                                    {c.expiry_date && (
                                      <span
                                        className={`ml-2 font-mono tabular-nums text-[11px] font-semibold ${
                                          c.is_expired ? 'text-rose-700' : 'text-slate-500'
                                        }`}
                                      >
                                        {c.is_expired
                                          ? `EXPIRED (${c.expiry_date})`
                                          : `Exp: ${c.expiry_date}${typeof c.days_until_expiry === 'number' && c.days_until_expiry <= 30 ? ` (${c.days_until_expiry}d left)` : ''}`}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {c.signed_preview_url && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSaCredPreview({
                                            title: `${prof.full_name} · ${c.document_name}`,
                                            url: c.signed_preview_url!,
                                            downloadUrl: c.signed_download_url || c.signed_preview_url!,
                                            mime: c.mime_type,
                                          })
                                        }
                                        className="px-2.5 py-1 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded font-semibold cursor-pointer whitespace-nowrap"
                                      >
                                        Preview
                                      </button>
                                    )}
                                    {c.signed_download_url && (
                                      <a
                                        href={c.signed_download_url}
                                        download={c.file_name}
                                        className="px-2.5 py-1 border border-slate-300 text-slate-700 hover:bg-slate-50 rounded font-semibold whitespace-nowrap"
                                      >
                                        Download
                                      </a>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {prof.rejection_reason && (
                          <div className="text-xs text-rose-700">Regulatory / Rejection Note: {prof.rejection_reason}</div>
                        )}
                      </div>

                      <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0 min-w-[260px]">
                        {isApproved ? (
                          <div className="space-y-2 text-right">
                            <div className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
                              ✓ APPROVED · by {prof.verified_by || 'Verifier'}{' '}
                              {prof.verified_at ? `on ${prof.verified_at.slice(0, 10)}` : ''}
                            </div>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                value={profRejectNotes[prof.id] || ''}
                                onChange={(e) =>
                                  setProfRejectNotes((prev) => ({ ...prev, [prof.id]: e.target.value }))
                                }
                                placeholder="Reason for suspension (min 5 chars)..."
                                className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const reason = (profRejectNotes[prof.id] || '').trim();
                                  if (reason.length < 5) {
                                    setSaReviewActionMsg('Enter a clear suspension reason (min 5 characters) before suspending.');
                                    return;
                                  }
                                  try {
                                    const res = await api.reviewProfessionalCredentials(prof.id, {
                                      action: 'suspend',
                                      notes: reason,
                                    });
                                    setSaProfessionals((prev) =>
                                      prev.map((x) => (x.id === prof.id ? { ...x, ...res.professional } : x))
                                    );
                                    setSaReviewActionMsg(`Practitioner ${prof.full_name} suspended.`);
                                  } catch (err: any) {
                                    setSaReviewActionMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Could not suspend practitioner.');
                                  }
                                }}
                                className="px-3.5 py-2 border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Suspend Practitioner
                              </button>
                            </div>
                          </div>
                        ) : isSuspended ? (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="text"
                              value={profRejectNotes[prof.id] || ''}
                              onChange={(e) =>
                                setProfRejectNotes((prev) => ({ ...prev, [prof.id]: e.target.value }))
                              }
                              placeholder="Reactivation note..."
                              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await api.reviewProfessionalCredentials(prof.id, {
                                    action: 'reactivate',
                                    notes: profRejectNotes[prof.id] || 'Reactivated by SuperAdmin after licence check',
                                  });
                                  setSaProfessionals((prev) =>
                                    prev.map((x) => (x.id === prof.id ? { ...x, ...res.professional } : x))
                                  );
                                  setSaReviewActionMsg(`Practitioner ${prof.full_name} reactivated.`);
                                } catch (err: any) {
                                  setSaReviewActionMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Could not reactivate practitioner.');
                                }
                              }}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Reactivate Practitioner
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2 w-full">
                            <input
                              type="text"
                              value={profRejectNotes[prof.id] || ''}
                              onChange={(e) =>
                                setProfRejectNotes((prev) => ({ ...prev, [prof.id]: e.target.value }))
                              }
                              placeholder="Verification / info request / rejection note..."
                              className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await api.reviewProfessionalCredentials(prof.id, {
                                      action: 'approve',
                                      notes: profRejectNotes[prof.id] || 'Approved by SuperAdmin',
                                    });
                                    setSaProfessionals((prev) =>
                                      prev.map((x) => (x.id === prof.id ? { ...x, ...res.professional } : x))
                                    );
                                    setSaReviewActionMsg(`Practitioner ${prof.full_name} approved.`);
                                  } catch (err: any) {
                                    setSaReviewActionMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Could not approve practitioner.');
                                  }
                                }}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Approve Practitioner
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const notes = (profRejectNotes[prof.id] || '').trim() || 'Additional licensing information required';
                                  try {
                                    const res = await api.reviewProfessionalCredentials(prof.id, {
                                      action: 'request_info',
                                      notes,
                                    });
                                    setSaProfessionals((prev) =>
                                      prev.map((x) => (x.id === prof.id ? { ...x, ...res.professional } : x))
                                    );
                                    setSaReviewActionMsg(`Requested additional info from ${prof.full_name}.`);
                                  } catch (err: any) {
                                    setSaReviewActionMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Could not request info.');
                                  }
                                }}
                                className="px-3 py-1.5 border border-amber-300 text-amber-800 hover:bg-amber-50 font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Request Info
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const notes = (profRejectNotes[prof.id] || '').trim() || 'Incomplete licensing evidence';
                                  try {
                                    const res = await api.reviewProfessionalCredentials(prof.id, {
                                      action: 'reject',
                                      notes,
                                    });
                                    setSaProfessionals((prev) =>
                                      prev.map((x) => (x.id === prof.id ? { ...x, ...res.professional } : x))
                                    );
                                    setSaReviewActionMsg(`Practitioner ${prof.full_name} rejected.`);
                                  } catch (err: any) {
                                    setSaReviewActionMsg(sanitizeFriendlyErrorMessage(err?.message) || 'Could not reject practitioner.');
                                  }
                                }}
                                className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {saCredPreview && (
            <div className="fixed inset-0 z-50 bg-slate-950/80 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
              <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-3 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">{saCredPreview.title}</h3>
                  <div className="flex items-center gap-2">
                    <a
                      href={saCredPreview.downloadUrl}
                      download
                      className="px-3 py-1 bg-slate-900 text-white rounded font-semibold"
                    >
                      Download
                    </a>
                    <button
                      type="button"
                      onClick={() => setSaCredPreview(null)}
                      className="px-3 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
                {saCredPreview.mime && saCredPreview.mime.startsWith('image/') ? (
                  <div className="flex justify-center bg-slate-100 rounded-lg p-3 max-h-[70dvh] overflow-auto">
                    <img src={saCredPreview.url} alt={saCredPreview.title} loading="lazy" decoding="async" className="max-h-[65dvh] object-contain" />
                  </div>
                ) : (
                  <iframe
                    title={saCredPreview.title}
                    src={saCredPreview.url}
                    className="w-full h-[70vh] border border-slate-200 rounded-lg"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      ) : effectiveTab === 'calendars_overview' ? (
        /* GLOBAL PRACTITIONER & ORGANISATION CALENDARS OVERVIEW (MODULE 11) */
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Global Practitioner &amp; Organisation Calendars</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Read-only operational overview of company operating hours, slot intervals, holidays, and practitioner availability rules across all Professional Centres.
              </p>
            </div>
          </div>
          {saCalendars.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No Professional Centre calendar configurations loaded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {saCalendars.map((cal) => (
                <div key={cal.facility_id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <span className="font-bold text-slate-900 text-sm">{cal.facility_name}</span>
                      <span className="ml-2 text-slate-500 font-mono">
                        {cal.practitioners_count} practitioners · {cal.availability_rules_count} schedule rules
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                      Slot: {cal.consultation_config?.slot_duration_minutes || 30} min · Notice:{' '}
                      {cal.consultation_config?.min_booking_notice_hours ?? 2}h · Advance:{' '}
                      {cal.consultation_config?.max_advance_booking_days ?? 30}d
                    </span>
                  </div>
                  <div className="text-slate-600">
                    Operating Hours: <strong className="text-slate-900">{cal.consultation_config?.operating_hours || '08:00 - 18:00'}</strong>
                    {(cal.consultation_config?.operating_days || []).length > 0 && (
                      <span> · Days: {(cal.consultation_config.operating_days || []).join(', ')}</span>
                    )}
                  </div>
                  {(cal.consultation_config?.public_holidays || []).length > 0 && (
                    <div className="text-amber-800 font-mono text-[11px]">
                      Holidays: {(cal.consultation_config.public_holidays || []).map((h: any) => `${h.date} (${h.name})`).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : effectiveTab === 'facility_governance' ? (
        /* DYNAMIC PRACTITIONER CATEGORIES & SERVICE CATEGORIES */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Practitioner Categories</h3>
              <p className="text-xs text-slate-500">
                Dynamically add or toggle healthcare practitioner categories without code changes.
              </p>
            </div>

            <form
              ref={catForm.formRef}
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = catForm.validateFields([
                  { field: 'name', value: newCategoryName, required: true },
                ]);
                if (!ok) return;
                await catForm.runSubmit(async () => {
                  const createdName = newCategoryName.trim();
                  const res = await api.createSuperAdminProfessionalCategory({
                    name: createdName,
                    licensing_body: newCategoryBody.trim() || 'Regulatory Council',
                    description: newCategoryDesc.trim(),
                  });
                  setSaCategories((prev) => ({
                    ...prev,
                    professional_categories: [...prev.professional_categories, res.category],
                  }));
                  setNewCategoryName('');
                  setNewCategoryBody('');
                  setNewCategoryDesc('');
                  catForm.resetFormState();
                  emitAppToast(`Category ${createdName} created successfully`, 'success');
                });
              }}
              className="space-y-2 text-xs p-3 bg-slate-50 rounded-lg border border-slate-200"
            >
              <FormBannerError message={catForm.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <div>
                  <input
                    name="name"
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => {
                      setNewCategoryName(e.target.value);
                      catForm.clearFieldError('name');
                    }}
                    placeholder="Category Name (e.g. Physiotherapist)"
                    className={getInputErrorClass(catForm.fieldErrors.name, 'w-full px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none', 'border-slate-300 bg-white')}
                  />
                  <FormFieldError message={catForm.fieldErrors.name} />
                </div>
                <div>
                  <input
                    name="body"
                    type="text"
                    value={newCategoryBody}
                    onChange={(e) => {
                      setNewCategoryBody(e.target.value);
                      catForm.clearFieldError('body');
                    }}
                    placeholder="Licensing Body"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={catForm.isSubmitting}
                    isSlow={catForm.isSlow}
                    label="Add Category"
                    loadingLabel="Adding..."
                    className="w-full px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs"
                  />
                </div>
              </div>
            </form>

            <div className="divide-y divide-slate-100">
              {saCategories.professional_categories.map((cat) => (
                <div key={cat.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{cat.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {cat.licensing_body} · {cat.slug}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await api.updateSuperAdminProfessionalCategory(cat.id, {
                          is_active: !cat.is_active,
                        });
                        setSaCategories((prev) => ({
                          ...prev,
                          professional_categories: prev.professional_categories.map((c) =>
                            c.id === cat.id ? res.category : c
                          ),
                        }));
                        emitAppToast(
                          `${cat.name} ${res.category.is_active ? 'activated' : 'disabled'}`,
                          'success'
                        );
                      } catch (err: any) {
                        emitAppToast(sanitizeFriendlyErrorMessage(err?.message, err?.status), 'error');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      cat.is_active
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {cat.is_active ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Platform Service Categories</h3>
              <p className="text-xs text-slate-500">
                Service domains available for facility service configuration and corporate entitlements.
              </p>
            </div>

            <form
              ref={serviceCatForm.formRef}
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = serviceCatForm.validateFields([
                  { field: 'name', value: newServiceCatName, required: true },
                ]);
                if (!ok) return;
                await serviceCatForm.runSubmit(async () => {
                  const createdName = newServiceCatName.trim();
                  const res = await api.createSuperAdminServiceCategory({
                    name: createdName,
                    description: newServiceCatDesc.trim(),
                    applicable_facility_types: ['pharmacy', 'professional_centre'],
                  });
                  setSaCategories((prev) => ({
                    ...prev,
                    service_categories: [...prev.service_categories, res.service_category],
                  }));
                  setNewServiceCatName('');
                  setNewServiceCatDesc('');
                  serviceCatForm.resetFormState();
                  emitAppToast(`Service category ${createdName} created successfully`, 'success');
                });
              }}
              className="space-y-2 text-xs p-3 bg-slate-50 rounded-lg border border-slate-200"
            >
              <FormBannerError message={serviceCatForm.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                <div>
                  <input
                    name="name"
                    type="text"
                    value={newServiceCatName}
                    onChange={(e) => {
                      setNewServiceCatName(e.target.value);
                      serviceCatForm.clearFieldError('name');
                    }}
                    placeholder="Service Category Name"
                    className={getInputErrorClass(serviceCatForm.fieldErrors.name, 'w-full px-2.5 py-1.5 rounded-lg text-xs border focus:outline-none', 'border-slate-300 bg-white')}
                  />
                  <FormFieldError message={serviceCatForm.fieldErrors.name} />
                </div>
                <div>
                  <input
                    name="desc"
                    type="text"
                    value={newServiceCatDesc}
                    onChange={(e) => {
                      setNewServiceCatDesc(e.target.value);
                      serviceCatForm.clearFieldError('desc');
                    }}
                    placeholder="Description"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={serviceCatForm.isSubmitting}
                    isSlow={serviceCatForm.isSlow}
                    label="Add Service Category"
                    loadingLabel="Adding..."
                    className="w-full px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs"
                  />
                </div>
              </div>
            </form>

            <div className="divide-y divide-slate-100">
              {saCategories.service_categories.map((sc) => (
                <div key={sc.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{sc.name}</div>
                    <div className="text-[11px] text-slate-500">{sc.description || sc.code}</div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">{sc.code}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : effectiveTab === 'clinical_documents_governance' ? (
        <SuperAdminClinicalDocumentsView />
      ) : effectiveTab === 'corporate_consultations' ? (
        /* CORPORATE BILLING & NON-CLINICAL CONSULTATIONS OVERSIGHT */
        <div className="space-y-6">
          <div className="p-4 bg-slate-900 text-white rounded-xl flex items-center gap-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <span className="font-bold block">Clinical Confidentiality Enforcement</span>
              <span className="text-slate-300">
                {saConsultOverview?.privacy_notice ||
                  'SuperAdmin platform oversight only displays aggregate operational counts and billing totals. Confidential clinical notes and private chat transcripts are strictly restricted to the customer and attending professional.'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Corporate Accounts</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {saCorporateOverview?.totals?.total_clients || 0}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Corporate Billed</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                KES {(saCorporateOverview?.totals?.total_billed_kes || 0).toLocaleString()}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Corporate Collected</div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
                KES {(saCorporateOverview?.totals?.total_collected_kes || 0).toLocaleString()}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Platform Consultations</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                {saConsultOverview?.summary?.total_appointments || 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Corporate Accounts Across Facilities</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(saCorporateOverview?.clients || []).length === 0 ? (
                  <p className="py-4 text-slate-400">No corporate client accounts onboarded yet.</p>
                ) : (
                  saCorporateOverview?.clients.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">{c.organization_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {c.facility_name} · {c.payment_terms} · {c.status}
                        </div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="font-bold text-slate-900">
                          Bal: KES {(c.current_balance_kes || 0).toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Limit: KES {(c.credit_limit_kes || 0).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Recent Appointments (Metadata Only)</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(saConsultOverview?.appointments || []).length === 0 ? (
                  <p className="py-4 text-slate-400">No consultation appointments recorded yet.</p>
                ) : (
                  saConsultOverview?.appointments.slice(0, 10).map((a: any) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">
                          {a.appointment_number} · {a.facility_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {a.consultation_mode?.toUpperCase()} · {a.scheduled_date} {a.scheduled_time} · {a.status}
                        </div>
                      </div>
                      <div className="font-bold text-slate-900 tabular-nums">
                        KES {(a.fee_kes || 0).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : effectiveTab === 'centre_rbac' ? (
        <div className="space-y-6">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">SuperAdmin Clinical Tenancy &amp; ODPC Privacy Isolation</p>
              <p className="text-[11px] text-emerald-800 mt-0.5">
                {saCentreRbac?.privacy_notice ||
                  'SuperAdmin governs Professional Centre tenant status, facility ownership, global RBAC role templates, and security telemetry. Confidential clinical consultation notes, diagnoses, prescriptions, and therapy narratives are strictly inaccessible.'}
              </p>
            </div>
          </div>

          {roleTemplateNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-medium">
              {roleTemplateNotice}
            </div>
          )}

          {/* Professional Centres Oversight Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Professional Centres RBAC &amp; Compliance Oversight ({saCentreRbac?.centres?.length || 0})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Monitor facility status, active staff counts, owners/admins, Break-Glass alerts, and denied security events.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGovernanceLoading(true);
                  api
                    .getSuperAdminCentreRbacOverview()
                    .then((res) => setSaCentreRbac(res))
                    .finally(() => setGovernanceLoading(false));
                }}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Refresh Oversight
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Professional Centre</th>
                    <th className="px-4 py-3">Status &amp; Subscription</th>
                    <th className="px-4 py-3">Authorized Owners &amp; Admins</th>
                    <th className="px-4 py-3 text-right">Staff (Active/Total)</th>
                    <th className="px-4 py-3 text-right">Break-Glass / Denials</th>
                    <th className="px-4 py-3 text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {governanceLoading && !saCentreRbac ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Loading Professional Centre RBAC telemetry...
                      </td>
                    </tr>
                  ) : (saCentreRbac?.centres || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        No Professional Centres registered yet.
                      </td>
                    </tr>
                  ) : (
                    (saCentreRbac?.centres || []).map((c) => (
                      <tr key={c.facility_id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{c.name}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {c.pharmacy_code} · {c.county}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          <p className="font-bold uppercase text-slate-800">{c.facility_status}</p>
                          <p className="text-slate-500">
                            Reg: {c.registration_status} · Sub: {c.subscription_status}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          {c.admins_and_owners.length === 0 ? (
                            <span className="text-slate-400">No owner/admin mapped</span>
                          ) : (
                            c.admins_and_owners.map((ao) => (
                              <p key={ao.user_id} className="text-slate-700">
                                {ao.name} ({ao.role_code}) · <span className="font-mono">{ao.email}</span>
                              </p>
                            ))
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          {c.active_staff_count} / {c.staff_count}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[11px]">
                          <span className="text-amber-700 font-bold">{c.break_glass_count} BG</span> ·{' '}
                          <span className="text-rose-700 font-bold">{c.denied_security_events} 403</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = c.facility_status === 'active' ? 'suspended' : 'active';
                              await api.suspendSuperAdminCentre(c.facility_id, nextStatus);
                              const refreshed = await api.getSuperAdminCentreRbacOverview();
                              setSaCentreRbac(refreshed);
                              onRefresh();
                            }}
                            className={`px-3 py-1.5 rounded-lg font-semibold text-[11px] cursor-pointer whitespace-nowrap ${
                              c.facility_status === 'active'
                                ? 'border border-rose-300 text-rose-700 hover:bg-rose-50'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {c.facility_status === 'active' ? 'Suspend Centre' : 'Reactivate Centre'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Global 11-Role Template Editor */}
          {saCentreRbac && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Global Professional Centre RBAC Role Templates</h3>
                  <p className="text-[11px] text-slate-500">
                    Configure platform-wide permission defaults for any of the 11 Centre roles. Changes take effect dynamically on active sessions.
                  </p>
                </div>
                <select
                  value={selectedGlobalRoleCode}
                  onChange={(e) => setSelectedGlobalRoleCode(e.target.value as CentreRoleCode)}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  {saCentreRbac.role_definitions.map((r) => (
                    <option key={r.role_code} value={r.role_code}>
                      {r.display_name} ({r.role_code})
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const activeRoleDef = saCentreRbac.role_definitions.find(
                  (r) => r.role_code === selectedGlobalRoleCode
                );
                if (!activeRoleDef) return null;
                return (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                      <div>
                        <p className="font-bold text-slate-900">{activeRoleDef.display_name}</p>
                        <p className="text-[11px] text-slate-600">{activeRoleDef.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await api.updateSuperAdminCentreRbacRole(activeRoleDef.role_code, {
                            default_permissions: activeRoleDef.default_permissions,
                            requires_owner_approval_to_assign: activeRoleDef.requires_owner_approval_to_assign,
                          });
                          setSaCentreRbac((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  role_definitions: prev.role_definitions.map((r) =>
                                    r.role_code === res.role.role_code ? res.role : r
                                  ),
                                }
                              : prev
                          );
                          setRoleTemplateNotice(
                            `Saved live RBAC template for ${res.role.display_name}. Active staff permissions updated.`
                          );
                        }}
                        className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Save Template Changes
                      </button>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                          <tr>
                            <th className="py-2 px-3">Category</th>
                            {ALL_PERMISSION_ACTIONS.map((act) => (
                              <th key={act} className="py-2 px-2 text-center">
                                {act}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {CENTRE_PERMISSION_CATEGORIES.map((cat) => {
                            const entry = activeRoleDef.default_permissions.find(
                              (p) => p.category === cat.id
                            );
                            return (
                              <tr key={cat.id}>
                                <td className="py-2 px-3 font-semibold text-slate-800">{cat.label}</td>
                                {ALL_PERMISSION_ACTIONS.map((act) => {
                                  const checked = Boolean(entry?.actions.includes(act));
                                  return (
                                    <td key={act} className="py-2 px-2 text-center">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => {
                                          const nextPerms = [...activeRoleDef.default_permissions];
                                          const idx = nextPerms.findIndex((p) => p.category === cat.id);
                                          if (idx >= 0) {
                                            const cur = nextPerms[idx];
                                            const nextActions = e.target.checked
                                              ? Array.from(new Set([...cur.actions, act]))
                                              : cur.actions.filter((x) => x !== act);
                                            nextPerms[idx] = { ...cur, actions: nextActions };
                                          } else if (e.target.checked) {
                                            nextPerms.push({
                                              category: cat.id,
                                              actions: [act],
                                              scope: 'entire_facility',
                                              clinical_restricted: cat.is_clinical,
                                            });
                                          }
                                          setSaCentreRbac((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  role_definitions: prev.role_definitions.map((r) =>
                                                    r.role_code === activeRoleDef.role_code
                                                      ? { ...r, default_permissions: nextPerms }
                                                      : r
                                                  ),
                                                }
                                              : prev
                                          );
                                        }}
                                      />
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Recent RBAC Security & Break-Glass Events */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-900">
                Recent Cross-Tenant RBAC Security Events &amp; Break-Glass Alerts ({saCentreRbac?.recent_security_events?.length || 0})
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {(saCentreRbac?.recent_security_events || []).length === 0 ? (
                <div className="p-6 text-center text-slate-500">No denied access or Break-Glass alerts recorded.</div>
              ) : (
                (saCentreRbac?.recent_security_events || []).slice(0, 25).map((ev) => (
                  <div key={ev.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {ev.user_name} ({ev.user_role}) · {ev.action} · {ev.resource}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ev.facility_name || ev.facility_id} · {ev.timestamp.slice(0, 19).replace('T', ' ')}
                        {ev.emergency_reason ? ` · Reason: ${ev.emergency_reason}` : ''}
                      </p>
                    </div>
                    <span
                      className={`font-bold uppercase text-[11px] ${
                        ev.outcome === 'denied' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      {ev.outcome === 'denied' ? 'DENIED (403)' : 'BREAK-GLASS'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        /* FACILITIES & TENANTS OVERVIEW DIRECTORY VIEW */
        <div className="space-y-5 sm:space-y-6">
          {/* 1. Clickable Hierarchy Breadcrumb (Rule 4: Organisation -> Tenant -> Branch -> User -> Patient) */}
          <ClickableHierarchyBreadcrumb
            activeTenant={selectedPharmacy}
            activeLevel={activeHierarchyLevel}
            onSelectLevel={handleHierarchySelect}
          />

          {/* 2. Platform Health Real-Time Aggregate KPIs (Rule 14) */}
          <PlatformHealthKPIs
            onNavigateToTab={handleTabClick}
            onOpenPatientNotice={() => setShowPatientNoticeModal(true)}
            onScrollToActionRequired={() => {
              const el = document.getElementById('action-required-panel-root');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
          />

          {/* 3. Action Required Panel (Rule 3) */}
          <div id="action-required-panel-root">
            <ActionRequiredPanel
              onRefreshParent={onRefresh}
              onNavigateToTab={handleTabClick}
            />
          </div>

          {/* 4. Privacy & Regulatory Posture (Rule 2 & Rule 17: Replaces old ODPC badge with real evidence records) */}
          <PrivacyRegulatoryPosture />

          {/* 5. Tenants Directory Table */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Tenants Directory Table */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-semibold text-slate-900">Registered Facilities Directory</h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-[11px]">
                  {(['all', 'pharmacy', 'professional_centre'] as const).map((ft) => (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setFacilityTypeFilter(ft)}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                        facilityTypeFilter === ft ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {ft === 'all' ? 'All' : ft === 'pharmacy' ? 'Pharmacies' : 'Centres'}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {displayedFacilities.length} Facilities
                </span>
                <button
                  type="button"
                  onClick={() => setShowCreateFacilityModal(true)}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 shadow-2xs whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Facility</span>
                </button>
              </div>
            </div>

            {activationNotice && (
              <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{activationNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActivationNotice(null)}
                  className="text-emerald-700 hover:text-emerald-950 font-semibold cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {directoryError && (
              <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex items-center justify-between text-xs text-rose-900">
                <div className="flex items-center gap-2 font-medium">
                  <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{directoryError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadDirectoryFromSupabase()}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Pending Self Sign-Up Approvals Alert Banner */}
            {pendingApprovals.length > 0 && (
              <div className="p-3.5 bg-gradient-to-r from-amber-500/10 via-amber-500/20 to-orange-500/10 border-b border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span>{pendingApprovals.length} Facility Partner Account{pendingApprovals.length > 1 ? 's' : ''} Awaiting SuperAdmin Approval</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold uppercase">
                        Action Required
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] mt-0.5">
                      New facility partners have self-registered and submitted KYC documents &amp; payment confirmation for approval.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setReviewApprovalTarget(pendingApprovals[0])}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Review &amp; Approve ({pendingApprovals[0].name})</span>
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Facility / Code</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Branches / Locations</th>
                    <th className="px-4 py-3">Voice DID</th>
                    <th className="px-4 py-3">SMS Sender</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {displayedFacilities.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                        <Building2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-700 text-sm">No facilities registered yet</p>
                        <p className="text-slate-400 text-xs mt-1 mb-4">
                          Onboard your first facility tenant to initialize multi-tenant operations.
                        </p>
                        <button
                          onClick={() => setShowOnboardingWizard(true)}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Onboard First Facility</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    displayedFacilities
                      .filter((p) => {
                        const ft = p.facility_type || 'pharmacy';
                        return facilityTypeFilter === 'all' || ft === facilityTypeFilter;
                      })
                      .map((pharmacy) => {
                    const isSelected = selectedPharmacy?.id === pharmacy.id;
                    const branchCount = pharmacy.branches?.length || 1;
                    const isCentre =
                      pharmacy.facility_type === 'professional_centre' ||
                      String(pharmacy.pharmacy_code || '').toUpperCase().startsWith('AFPC-');
                    return (
                      <tr
                        key={pharmacy.id}
                        onClick={() => setSelectedPharmacy(pharmacy)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div
                              className="w-8 h-8 rounded-lg border flex items-center justify-center overflow-hidden bg-slate-50 shrink-0 shadow-2xs"
                              style={{ borderColor: pharmacy.brand_color || '#cbd5e1' }}
                            >
                              {pharmacy.logo_url ? (
                                <img
                                  src={pharmacy.logo_url}
                                  alt={pharmacy.name}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Building2 className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{pharmacy.name}</div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {pharmacy.pharmacy_code} ·{' '}
                                {isCentre
                                  ? `Centre (${pharmacy.practice_mode === 'individual' ? 'Individual' : 'Multi'})`
                                  : 'Pharmacy'}{' '}
                                · {pharmacy.county}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono tracking-wider ${
                              pharmacy.subscription_plan === 'basic'
                                ? 'bg-slate-100 text-slate-800 border border-slate-200'
                                : pharmacy.subscription_plan === 'standard'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-blue-100 text-blue-800 border border-blue-300'
                            }`}
                          >
                            {pharmacy.subscription_plan || 'standard'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setBranchDetailsTarget(pharmacy);
                              setBranchDetailsActiveBranch(pharmacy.branches?.[0] || null);
                            }}
                            className="inline-flex items-center gap-1 font-mono font-semibold text-blue-700 hover:text-blue-900 hover:underline cursor-pointer"
                            title={
                              isCentre
                                ? 'Inspect clinic / practice location & licensing'
                                : 'Inspect PPB physical premise licences for this branch'
                            }
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>
                              {branchCount}{' '}
                              {isCentre
                                ? branchCount === 1
                                  ? 'location'
                                  : 'locations'
                                : branchCount === 1
                                ? 'outlet'
                                : 'outlets'}
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {pharmacy.communications?.did_number || pharmacy.phone || 'Not Assigned'}
                          <span className="block text-[10px] text-slate-400 capitalize font-sans">
                            {pharmacy.communications?.voice_mode || 'shared'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {pharmacy.communications?.sms_sender || 'AFYACONNECT'}
                          <span className="block text-[10px] text-slate-400 capitalize font-sans">
                            {pharmacy.communications?.sms_mode || 'shared'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              pharmacy.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : (pharmacy as any).approval_status === 'rejected'
                                ? 'bg-rose-100 text-rose-900 border border-rose-300 font-bold'
                                : pharmacy.status === 'pending_approval' || (pharmacy as any).approval_status === 'pending_approval'
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 font-bold animate-pulse'
                                : pharmacy.status === 'pending_onboarding' || pharmacy.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {(pharmacy as any).approval_status === 'rejected'
                              ? 'Needs Correction'
                              : pharmacy.status === 'pending_approval' || (pharmacy as any).approval_status === 'pending_approval'
                              ? 'Pending Approval'
                              : pharmacy.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {(pharmacy.status === 'pending_approval' || (pharmacy as any).approval_status === 'pending_approval' || (pharmacy as any).approval_status === 'rejected') && (
                              <button
                                onClick={() => setReviewApprovalTarget(pharmacy)}
                                className={`px-2.5 py-1 text-[11px] font-bold text-white rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs flex items-center gap-1 ${
                                  (pharmacy as any).approval_status === 'rejected'
                                    ? 'bg-rose-700 hover:bg-rose-800'
                                    : 'bg-emerald-600 hover:bg-emerald-700'
                                }`}
                                title={`Review KYC documents and payment confirmation for ${pharmacy.name}`}
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{(pharmacy as any).approval_status === 'rejected' ? 'Re-inspect / Review' : 'Review & Approve'}</span>
                              </button>
                            )}

                            <button
                              onClick={() => setTenant360Target(pharmacy)}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                              title="Open Tenant 360 detailed view"
                            >
                              Tenant 360
                            </button>

                            <button
                              onClick={() => {
                                setResetAdminModalTarget(null);
                                setResetAdminPharmacyId(pharmacy.id);
                                setShowResetAdminModal(true);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs flex items-center gap-1"
                              title={`Reset administrator password for ${pharmacy.name}`}
                            >
                              <Lock className="w-3 h-3 text-amber-700 shrink-0" />
                              <span>Reset Admin</span>
                            </button>

                            <button
                              onClick={() => setSupportModeTarget(pharmacy)}
                              title="Start audited SuperAdmin support mode"
                              className="px-2 py-1 text-[11px] font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                            >
                              Support Mode ➔
                            </button>

                            <button
                              onClick={() => handleToggleStatus(pharmacy)}
                              className="text-[11px] text-slate-500 hover:text-slate-900 underline cursor-pointer ml-1"
                            >
                              {pharmacy.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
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

          {/* Right 1 Col: Selected Pharmacy Quick Profile & Telemetry Bench */}
          {selectedPharmacy && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div
                    className="w-12 h-12 rounded-xl border flex items-center justify-center overflow-hidden bg-slate-50 shrink-0 shadow-xs"
                    style={{ borderColor: selectedPharmacy.brand_color || '#059669' }}
                  >
                    {selectedPharmacy.logo_url ? (
                      <img
                        src={selectedPharmacy.logo_url}
                        alt={selectedPharmacy.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Building2 className="w-6 h-6 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{selectedPharmacy.name}</h3>
                    <p className="text-xs text-slate-500">Fast Operations Bench</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setLogoModalPharmacy(selectedPharmacy)}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                    title="Upload Pharmacy Brand Logo"
                  >
                    <Upload className="w-3 h-3 text-slate-500" />
                    <span>Logo</span>
                  </button>
                  <button
                    onClick={() => setTenant360Target(selectedPharmacy)}
                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer shrink-0 shadow-2xs"
                  >
                    360 View
                  </button>
                </div>
              </div>

              {/* Profile Overview */}
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-500">Voice DID Line:</span>
                  <span className="font-mono font-medium text-slate-800">
                    {selectedPharmacy.communications?.did_number || selectedPharmacy.phone || 'Not Assigned'} ({selectedPharmacy.communications?.voice_mode || 'shared'})
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-500">SMS Alphanumeric:</span>
                  <span className="font-mono font-medium text-slate-800">
                    {selectedPharmacy.communications?.sms_sender || 'AFYACONNECT'} ({selectedPharmacy.communications?.sms_mode || 'shared'})
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-500">WhatsApp WABA:</span>
                  <span className="font-mono font-medium text-slate-800">
                    {selectedPharmacy.communications?.whatsapp_number || 'Not Assigned'}
                  </span>
                </div>
              </div>

              {/* Usage Telemetry */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">Usage Telemetry (Month)</div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div>SMS Sent: <span className="font-semibold text-slate-900">{selectedPharmacy.communications?.usage?.sms_count ?? 0}</span></div>
                  <div>WhatsApp: <span className="font-semibold text-slate-900">{selectedPharmacy.communications?.usage?.whatsapp_count ?? 0}</span></div>
                  <div>Calls: <span className="font-semibold text-slate-900">{selectedPharmacy.communications?.usage?.calls_count ?? 0}</span></div>
                  <div>Voice Mins: <span className="font-semibold text-slate-900">{selectedPharmacy.communications?.usage?.voice_minutes ?? 0}m</span></div>
                </div>
              </div>

              {/* Quick Support Button */}
              <div className="pt-2">
                <button
                  onClick={() => setSupportModeTarget(selectedPharmacy)}
                  className="w-full py-2 px-3 text-xs font-bold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer shadow-2xs flex items-center justify-center gap-1.5"
                >
                  <ShieldAlert className="w-4 h-4 text-amber-950" />
                  <span>Start Audited Support Session on {selectedPharmacy.name}</span>
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      )}

      {/* MODAL 1: Tenant 360 Full Modal (Rule 5) */}
      {tenant360Target && (
        <Tenant360Modal
          tenant={tenant360Target}
          onClose={() => setTenant360Target(null)}
          onPharmacyUpdated={(updatedPh) => {
            if (onPharmacyUpdated) onPharmacyUpdated(updatedPh);
            setTenant360Target(updatedPh);
            onRefresh();
          }}
          onEnterSupportMode={(tenant) => {
            setTenant360Target(null);
            setSupportModeTarget(tenant);
          }}
        />
      )}

      {/* MODAL 2: Branch Details Modal (Rule 4) */}
      {branchDetailsTarget && (
        <BranchDetailsModal
          tenant={branchDetailsTarget}
          branch={branchDetailsActiveBranch}
          onClose={() => setBranchDetailsTarget(null)}
          onSelectBranch={(b) => setBranchDetailsActiveBranch(b)}
        />
      )}

      {/* MODAL 3: Controlled Support Mode Modal (Rule 8) */}
      {supportModeTarget && (
        <SupportModeModal
          tenant={supportModeTarget}
          allPharmacies={pharmacies}
          onClose={() => setSupportModeTarget(null)}
          onSessionStarted={handleSupportModeSessionStarted}
        />
      )}

      {/* MODAL 4: Patient Notice Modal (Rule 15: SuperAdmin does not expose clinical features directly) */}
      {showPatientNoticeModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 p-6 space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center gap-2 text-slate-900">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm font-bold tracking-tight">Clinical Tenancy Boundary Enforcement</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              In accordance with Kenya Data Protection Act regulations and PPB Cap 244 telepharmacy standards, clinical medication dispensing and patient clinical consultation charts cannot be accessed from the SuperAdmin console.
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              To operate in clinical dispensing or patient care roles, switch your active persona to <strong>Clinical Pharmacist</strong> or initiate an <strong>Audited Support Mode Session</strong>.
            </p>
            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setShowPatientNoticeModal(false)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer shadow-2xs"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Pharmacy Logo Upload */}
      {logoModalPharmacy && (
        <PharmacyLogoUploadModal
          isOpen={true}
          pharmacy={logoModalPharmacy}
          onClose={() => setLogoModalPharmacy(null)}
          onLogoUpdated={(updated: PharmacyTenant) => {
            if (onPharmacyUpdated) onPharmacyUpdated(updated);
            onRefresh();
          }}
        />
      )}

      {/* MODAL 6: Create / Provision User */}
      {showCreateUserModal && (
        <CreateUserModal
          isOpen={true}
          currentUserRole="superadmin"
          currentPharmacyId="klinik_platform"
          allPharmacies={pharmacies}
          onClose={() => setShowCreateUserModal(false)}
          onUserCreated={() => onRefresh()}
        />
      )}

      {/* MODAL 7: 8-Stage Onboarding Wizard with Communication Bouquet Engine (Rule 10 & 51) */}
      <AddPharmacyWizardModal
        isOpen={showOnboardingWizard}
        onClose={() => setShowOnboardingWizard(false)}
        onSuccess={(newPharm) => {
          if (onPharmacyUpdated) onPharmacyUpdated(newPharm);
          setSelectedPharmacy(newPharm);
          void loadDirectoryFromSupabase();
          onRefresh();
          setActivationNotice(
            `Pharmacy "${newPharm.name}" (${newPharm.pharmacy_code}) saved to Supabase and activated successfully.`
          );
        }}
      />

      {/* MODAL 7b: Quick SuperAdmin Create Facility Modal (Pharmacy or Professional Centre) */}
      <CreateFacilityModal
        isOpen={showCreateFacilityModal}
        onClose={() => setShowCreateFacilityModal(false)}
        onSuccess={(newFacility) => {
          if (onPharmacyUpdated) onPharmacyUpdated(newFacility);
          setSelectedPharmacy(newFacility);
          void loadDirectoryFromSupabase();
          onRefresh();
          setActivationNotice(
            `Facility "${newFacility.name}" (${newFacility.pharmacy_code}) saved to Supabase and created successfully.`
          );
        }}
      />

      {/* MODAL 8: Communication Provider Governance & Defaults Modal (Rule 13, 14, 30, 31) */}
      <CommunicationProviderSettingsModal
        isOpen={showCommProvidersModal}
        onClose={() => setShowCommProvidersModal(false)}
        onRefreshParent={onRefresh}
      />

      {/* MODAL 9: Privileged Administrator Password Reset Modal */}
      <ResetAdminPasswordModal
        isOpen={showResetAdminModal}
        onClose={() => {
          setShowResetAdminModal(false);
          setResetAdminModalTarget(null);
          setResetAdminPharmacyId(null);
        }}
        targetUser={resetAdminModalTarget}
        targetPharmacyId={resetAdminPharmacyId}
        pharmacies={pharmacies}
        onSuccess={() => {
          onRefresh();
        }}
      />

      {/* MODAL 10: Review & Approve Pharmacy Self Sign-Up Application */}
      <PharmacyReviewApprovalModal
        isOpen={!!reviewApprovalTarget}
        onClose={() => setReviewApprovalTarget(null)}
        pharmacy={reviewApprovalTarget}
        onApproved={(updatedPharm) => {
          if (onPharmacyUpdated) onPharmacyUpdated(updatedPharm);
          setSelectedPharmacy(updatedPharm);
          onRefresh();
        }}
      />
    </div>
  );
};
