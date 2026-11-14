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
} from 'lucide-react';
import { PharmacyTenant, AuditLog, PharmacyBranch, SupportModeSession, UserSession } from '../../types';
import { api } from '../../services/api';
import { PharmacyLogoUploadModal } from '../pharmacy/PharmacyLogoUploadModal';
import { CreateUserModal } from '../users/CreateUserModal';
import { PerformanceMetricsDashboard } from './PerformanceMetricsDashboard';
import { DigitalHealthCertificationCentre } from '../regulatory/DigitalHealthCertificationCentre';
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
import { CommunicationProviderSettingsModal } from './CommunicationProviderSettingsModal';
import { SubscriptionPackageManagement } from './SubscriptionPackageManagement';
import { RoleReportsView } from '../reports/RoleReportsView';
import { ResetAdminPasswordModal } from './ResetAdminPasswordModal';
import { PharmacyReviewApprovalModal } from './PharmacyReviewApprovalModal';
import { CustomerManagementView } from './CustomerManagementView';
import { SuperAdminTicketAnalytics } from './SuperAdminTicketAnalytics';
import { FleetManagementView } from './FleetManagementView';
import { PlatformHardeningConsole } from './PlatformHardeningConsole';
import { LegalComplianceDashboard } from './LegalComplianceDashboard';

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
  const [showCommProvidersModal, setShowCommProvidersModal] = useState(false);
  const [logoModalPharmacy, setLogoModalPharmacy] = useState<PharmacyTenant | null>(null);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showResetAdminModal, setShowResetAdminModal] = useState(false);
  const [resetAdminModalTarget, setResetAdminModalTarget] = useState<UserSession | null>(null);
  const [resetAdminPharmacyId, setResetAdminPharmacyId] = useState<string | null>(null);
  const [reviewApprovalTarget, setReviewApprovalTarget] = useState<PharmacyTenant | null>(null);
  const [internalTab, setInternalTab] = useState<string>(activeTab || 'tenants');

  const pendingApprovals = pharmacies.filter(
    (p) => p.status === 'pending_approval' || (p as any).approval_status === 'pending_approval'
  );

  // Synchronously compute effectiveTab so switching tabs from AppShell or subnav is immediate
  const effectiveTab = React.useMemo(() => {
    const raw = activeTab || internalTab || 'tenants';
    if (raw === 'security_suite' || raw === 'security') return 'security';
    if (raw === 'dashboard') return 'tenants';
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
  const [testRecipient, setTestRecipient] = useState('+254 712 345 678');
  const [testOutput, setTestOutput] = useState<any>(null);
  const [testing, setTesting] = useState(false);

  // Synchronize internalTab with activeTab prop
  useEffect(() => {
    if (activeTab) {
      if (activeTab === 'security_suite' || activeTab === 'security') {
        setInternalTab('security');
      } else if (activeTab === 'dashboard') {
        setInternalTab('tenants');
      } else {
        setInternalTab(activeTab);
      }
    }
  }, [activeTab]);

  // Ensure selectedPharmacy is populated as soon as pharmacies array arrives
  useEffect(() => {
    if (!selectedPharmacy && pharmacies.length > 0) {
      setSelectedPharmacy(pharmacies[0]);
    }
  }, [pharmacies, selectedPharmacy]);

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
      setTenant360Target(selectedPharmacy || pharmacies[0]);
    } else if (level === 'branch') {
      setBranchDetailsTarget(selectedPharmacy || pharmacies[0]);
      setBranchDetailsActiveBranch((selectedPharmacy || pharmacies[0]).branches?.[0] || null);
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
            onClick={() => setSupportModeTarget(selectedPharmacy || pharmacies[0])}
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
            { id: 'growth:executive', label: 'Growth & Success Centre', icon: TrendingUp, badge: '90-Day CRM' },
            { id: 'tickets:analytics', label: 'Prescription Tickets & SLAs', icon: FileText, badge: 'Workflow' },
            { id: 'onboarding', label: 'Onboarding Engine', icon: PlusCircle, badge: '13 Stages' },
            { id: 'subscriptions', label: 'Packages & Billing', icon: Layers, badge: 'KES 1.5k–7.5k' },
            { id: 'metrics', label: 'Performance Metrics', icon: BarChart3, badge: 'Recharts' },
            { id: 'reports', label: 'Platform Reports & Audits', icon: FileText, badge: 'Official' },
            { id: 'communications', label: 'Carrier Bouquets', icon: Radio, badge: 'RP Digital' },
            { id: 'integrations', label: 'Integrations', icon: Activity },
            { id: 'data_flow', label: 'Data Flow Map', icon: Share2 },
            { id: 'security', label: 'Security Operations', icon: ShieldCheck, badge: 'Zero-Trust' },
            { id: 'infrastructure', label: 'Platform & Cyber Hardening', icon: ShieldCheck, badge: 'Hardened' },
            { id: 'access_review', label: 'Access Review', icon: Users, badge: 'MFA' },
            { id: 'governance', label: 'Data Governance', icon: Lock, badge: 'DSR' },
            { id: 'legal_compliance', label: 'Legal & Compliance', icon: ShieldCheck, badge: 'ODPC/PPB' },
            { id: 'certification', label: 'Health Certification', icon: FileCheck2, badge: 'PPB' },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = effectiveTab === tab.id || (tab.id === 'tenants' && effectiveTab === 'dashboard');
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isCurrent
                    ? 'bg-slate-900 text-white font-semibold shadow-xs'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                      isCurrent
                        ? 'bg-emerald-500 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main View Router based on effectiveTab */}
      {effectiveTab === 'growth' || effectiveTab.startsWith('growth:') ? (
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
        <SubscriptionPackageManagement
          pharmacies={pharmacies}
          onRefreshParent={onRefresh}
          initialSubTab="packages"
        />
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
                  Active Tenant Scope: <strong className="text-slate-800">{selectedPharmacy?.name}</strong> ({selectedPharmacy?.communications.did_number})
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
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-600" />
                <h2 className="text-sm font-semibold text-slate-900">Tenant Pharmacies Directory</h2>
              </div>
              <span className="text-xs text-slate-500 font-mono">
                {pharmacies.length} Independent Facilities ({pharmacies.reduce((sum, p) => sum + (p.branches?.length || 1), 0)} Branches)
              </span>
            </div>

            {/* Pending Self Sign-Up Approvals Alert Banner */}
            {pendingApprovals.length > 0 && (
              <div className="p-3.5 bg-gradient-to-r from-amber-500/10 via-amber-500/20 to-orange-500/10 border-b border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span>{pendingApprovals.length} Pharmacy Account{pendingApprovals.length > 1 ? 's' : ''} Awaiting SuperAdmin Approval</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold uppercase">
                        Action Required
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] mt-0.5">
                      New clients have self-registered and submitted KYC documents &amp; payment confirmation for approval.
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
                    <th className="px-4 py-3">Pharmacy / Code</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Branches</th>
                    <th className="px-4 py-3">Voice DID</th>
                    <th className="px-4 py-3">SMS Sender</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {pharmacies.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                        <Building2 className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                        <p className="font-semibold text-slate-700 text-sm">No pharmacies registered yet</p>
                        <p className="text-slate-400 text-xs mt-1 mb-4">
                          Onboard your first pharmacy tenant to initialize multi-tenant operations.
                        </p>
                        <button
                          onClick={() => setShowOnboardingWizard(true)}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Onboard First Pharmacy</span>
                        </button>
                      </td>
                    </tr>
                  ) : (
                    pharmacies.map((pharmacy) => {
                    const isSelected = selectedPharmacy?.id === pharmacy.id;
                    const branchCount = pharmacy.branches?.length || 1;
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
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Building2 className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{pharmacy.name}</div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                {pharmacy.pharmacy_code} · {pharmacy.county}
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
                            title="Inspect physical premise licences for this branch"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>{branchCount} {branchCount === 1 ? 'outlet' : 'outlets'}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {pharmacy.communications.did_number}
                          <span className="block text-[10px] text-slate-400 capitalize font-sans">
                            {pharmacy.communications.voice_mode}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">
                          {pharmacy.communications.sms_sender}
                          <span className="block text-[10px] text-slate-400 capitalize font-sans">
                            {pharmacy.communications.sms_mode}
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
                    {selectedPharmacy.communications.did_number} ({selectedPharmacy.communications.voice_mode})
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-500">SMS Alphanumeric:</span>
                  <span className="font-mono font-medium text-slate-800">
                    {selectedPharmacy.communications.sms_sender} ({selectedPharmacy.communications.sms_mode})
                  </span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-50">
                  <span className="text-slate-500">WhatsApp WABA:</span>
                  <span className="font-mono font-medium text-slate-800">
                    {selectedPharmacy.communications.whatsapp_number}
                  </span>
                </div>
              </div>

              {/* Usage Telemetry */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">Usage Telemetry (Month)</div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div>SMS Sent: <span className="font-semibold text-slate-900">{selectedPharmacy.communications.usage.sms_count}</span></div>
                  <div>WhatsApp: <span className="font-semibold text-slate-900">{selectedPharmacy.communications.usage.whatsapp_count}</span></div>
                  <div>Calls: <span className="font-semibold text-slate-900">{selectedPharmacy.communications.usage.calls_count}</span></div>
                  <div>Voice Mins: <span className="font-semibold text-slate-900">{selectedPharmacy.communications.usage.voice_minutes}m</span></div>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 p-6 space-y-4">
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
          onRefresh();
          alert(`Pharmacy "${newPharm.name}" (${newPharm.pharmacy_code}) activated successfully with ${newPharm.communications.bouquet || 'STANDARD'} communication bouquet.`);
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
