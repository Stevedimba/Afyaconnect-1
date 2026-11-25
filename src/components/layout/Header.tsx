import React, { useState } from 'react';
import {
  ShieldCheck,
  Building2,
  User,
  ChevronDown,
  LogOut,
  Sparkles,
  Lock,
  PhoneCall,
  Activity,
  HeartPulse,
  Github,
  Menu,
  X,
  ChevronRight,
  TrendingUp,
  Layers,
  Receipt,
  CreditCard,
} from 'lucide-react';
import { Role, UserSession, PharmacyTenant, SubscriptionTier } from '../../types';
import { PackageComparisonModal } from '../subscription/PackageComparisonModal';

interface HeaderProps {
  currentRole: Role;
  onRoleChange: (newRole: Role, userId: string, pharmacyId: string) => void;
  activePharmacy: PharmacyTenant | null;
  allPharmacies: PharmacyTenant[];
  onPharmacyChange: (pharmacyId: string) => void;
  impersonatedTenant?: PharmacyTenant | null;
  onExitImpersonation?: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onOpenSecurityModal: () => void;
  onOpenGitHubModal?: () => void;
  onOpenLogoModal?: () => void;
  onOpenRbacModal?: () => void;
  onOpenUserProfileModal?: () => void;
  onLogout?: () => void;
}

export interface NavSubItem {
  id: string;
  label: string;
  shortLabel?: string;
  badge?: string;
}

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  children?: NavSubItem[];
}

const roleDisplay: Record<string, { title: string; subtitle: string }> = {
  superadmin: { title: 'Platform SuperAdmin', subtitle: 'Platform Governance & Entitlements' },
  admin: { title: 'Pharmacy Administrator', subtitle: 'Operations & Facility Management' },
  pharmacist: { title: 'Lead Clinical Pharmacist', subtitle: 'Clinical Dispensing & Refills' },
  pharmTech: { title: 'Pharmacy Technician', subtitle: 'Dispensing & Medication Handling' },
  assistant: { title: 'Pharmacy Assistant', subtitle: 'Operational Handover & Delivery' },
  patient: { title: 'Patient Portal', subtitle: 'Personal Health Records' },
};

export const Header: React.FC<HeaderProps> = ({
  currentRole,
  onRoleChange,
  activePharmacy,
  allPharmacies,
  onPharmacyChange,
  impersonatedTenant,
  onExitImpersonation,
  activeTab,
  onTabChange,
  onOpenSecurityModal,
  onOpenGitHubModal,
  onOpenLogoModal,
  onOpenRbacModal,
  onOpenUserProfileModal,
  onLogout,
}) => {
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [pharmacyDropdownOpen, setPharmacyDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [expandedMobilePillars, setExpandedMobilePillars] = useState<Record<string, boolean>>({
    patients: true,
    pharmacy: false,
    care: false,
    communications: false,
  });

  // Compute navigation links based on role
  let navItems: NavItem[] = [];

  if (currentRole === 'superadmin') {
    navItems = [
      { id: 'subscriptions', label: 'Subscription & Packages', shortLabel: 'Packages' },
      { id: 'tenants', label: 'Tenants & 360', shortLabel: 'Tenants' },
      { id: 'communications', label: 'Carriers & Bouquets', shortLabel: 'Carriers' },
      { id: 'onboarding', label: 'Onboarding (1–13)', shortLabel: 'Onboard' },
      { id: 'security', label: 'Security Operations', shortLabel: 'Security' },
      { id: 'access_review', label: 'Access Review', shortLabel: 'Access' },
      { id: 'governance', label: 'Data Governance', shortLabel: 'Gov' },
      { id: 'integrations', label: 'Integrations', shortLabel: 'Integrations' },
      { id: 'metrics', label: 'Performance Metrics', shortLabel: 'Metrics' },
    ];
  } else if (currentRole === 'admin') {
    // User requested restructure:
    // Core pillars: Patients, Pharmacy, Care, Communications, Subscription & Packages, Usage Metering
    navItems = [
      { id: 'dashboard', label: 'Overview', shortLabel: 'Overview' },
      { id: 'subscription', label: 'Subscription & Packages', shortLabel: 'Packages' },
      { id: 'usage', label: 'Usage Metering', shortLabel: 'Usage' },
      {
        id: 'patients',
        label: 'Patients',
        shortLabel: 'Patients',
        children: [
          { id: 'patients:directory', label: 'Patient Directory' },
          { id: 'patients:chronic', label: 'Chronic Care' },
          { id: 'patients:followups', label: 'Follow-ups' },
          { id: 'patients:referrals', label: 'Referrals' },
        ],
      },
      {
        id: 'pharmacy',
        label: 'Pharmacy',
        shortLabel: 'Pharmacy',
        children: [
          { id: 'pharmacy:inventory', label: 'Inventory' },
          { id: 'pharmacy:dispensing', label: 'Dispensing' },
          { id: 'pharmacy:prescriptions', label: 'Prescriptions' },
          { id: 'pharmacy:suppliers', label: 'Suppliers' },
          { id: 'pharmacy:orders', label: 'Purchase Orders' },
          { id: 'pharmacy:expiry', label: 'Expiry & Stock Alerts' },
        ],
      },
      {
        id: 'care',
        label: 'Care',
        shortLabel: 'Care',
        children: [
          { id: 'care:refills', label: 'Refill Queue' },
          { id: 'care:interventions', label: 'Intervention Queue' },
          { id: 'care:plans', label: 'Care Plans' },
          { id: 'care:wellness', label: 'Wellness' },
        ],
      },
      {
        id: 'communications',
        label: 'Communications',
        shortLabel: 'Comms',
        children: [
          { id: 'communications:sms', label: 'SMS' },
          { id: 'communications:whatsapp', label: 'WhatsApp' },
          { id: 'communications:calls', label: 'Calls' },
          { id: 'communications:templates', label: 'Templates' },
          { id: 'communications:history', label: 'Communication History' },
        ],
      },
      { id: 'delivery', label: 'Deliveries', shortLabel: 'Deliveries' },
      { id: 'sponsors', label: 'Coverage & Care Circle', shortLabel: 'Care Circle' },
      { id: 'reports', label: 'Reports', shortLabel: 'Reports' },
      { id: 'staff', label: 'Staff & Access', shortLabel: 'Staff' },
      { id: 'security', label: 'Security', shortLabel: 'Security' },
    ];
  } else if (currentRole === 'pharmacist' || currentRole === 'pharmTech') {
    navItems = [
      { id: 'dashboard', label: 'Dashboard', shortLabel: 'Dashboard' },
      { id: 'patients', label: 'Patient 360', shortLabel: 'Patients' },
      { id: 'prescriptions', label: 'Prescriptions', shortLabel: 'Prescriptions' },
      { id: 'renewals', label: 'Renewal Alerts', shortLabel: 'Renewals' },
      { id: 'inventory', label: 'Dispensary', shortLabel: 'Dispensary' },
      { id: 'communications', label: 'Communications', shortLabel: 'Comms' },
    ];
  } else if (currentRole === 'assistant') {
    // Assistant workspace is an integrated operational dashboard; no top navbar tabs needed
    navItems = [];
  } else if (currentRole === 'patient') {
    // Patient portal has an integrated workspace with in-portal navigation; no duplicate navbar tabs
    navItems = [];
  }

  const roleLabels: Record<Role, { title: string; subtitle: string }> = {
    superadmin: { title: 'Dr. Sarah Nduta', subtitle: 'Klinik SuperAdmin' },
    admin: { title: 'David Ochieng', subtitle: 'Pharmacy Administrator' },
    centre_owner: { title: 'Facility Owner', subtitle: 'Centre Ownership & Governance' },
    centre_admin: { title: 'Centre Administrator', subtitle: 'Facility Management' },
    clinical_director: { title: 'Clinical Director', subtitle: 'Clinical Oversight' },
    clinical_counselling_manager: { title: 'Clinical Counselling Manager', subtitle: 'Intake & Safeguarding Governance' },
    receptionist: { title: 'Receptionist', subtitle: 'Front Desk & Scheduling' },
    intake_officer: { title: 'Intake Officer', subtitle: 'Registration & Triage Vitals' },
    intake_counsellor: { title: 'Intake Counsellor', subtitle: 'Client Intake & Consent Administration' },
    professional: { title: 'Clinical Practitioner', subtitle: 'Verified Healthcare Professional' },
    clinical_support_assistant: { title: 'Clinical Support Assistant', subtitle: 'Vitals & Lab Logistics' },
    centre_finance_officer: { title: 'Centre Finance Officer', subtitle: 'Billing & Treasury' },
    customer_care_officer: { title: 'Customer Care Officer', subtitle: 'Patient Support & Scheduling' },
    corporate_account_manager: { title: 'Corporate Account Manager', subtitle: 'Corporate Schemes & Wellness' },
    reports_compliance_officer: { title: 'Reports & Compliance Officer', subtitle: 'ODPC Compliance & Audits' },
    pharmacist: { title: 'Pharm. Faith Mwangi', subtitle: 'Clinical Pharmacist' },
    pharmTech: { title: 'PharmTech Sarah Otieno', subtitle: 'Pharmacy Technician' },
    assistant: { title: 'Kevin Mutua', subtitle: 'Pharmacy Assistant' },
    patient: { title: 'Juma Kimani', subtitle: 'Chronic Care Patient' },
    courier: { title: 'Peter Mwangi', subtitle: 'Courier Rider (CR-1048)' },
    finance_officer: { title: 'Finance Officer', subtitle: 'Platform Treasury & Settlements' },
    corporate_admin: { title: 'Corporate Portal Admin', subtitle: 'Corporate Benefits & Billing' },
    klinik_internal_staff: { title: 'Klinik Internal Staff', subtitle: 'Department Operations Portal' },
    klinik_group_ceo: { title: 'CEO – Klinik Group', subtitle: 'Group Executive Command' },
  };

  const handleSelectRole = (user: UserSession) => {
    onRoleChange(user.role, user.id, user.pharmacy_id);
    setRoleDropdownOpen(false);
    setMobileMenuOpen(false);
  };

  const handleNavClick = (tabId: string) => {
    onTabChange(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-2">
          {/* Zone 1: Single text element wordmark & Pharmacy Brand Logo */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile Hamburger Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Toggle Navigation Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            {activePharmacy?.logo_url && (
              <div
                className="w-8 h-8 rounded-lg border flex items-center justify-center overflow-hidden bg-slate-50 shrink-0 shadow-xs cursor-pointer"
                style={{ borderColor: activePharmacy.brand_color || '#059669' }}
                onClick={onOpenLogoModal}
                title={`${activePharmacy.name} - Click to update facility logo`}
              >
                <img
                  src={activePharmacy.logo_url}
                  alt={activePharmacy.name}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <button
              onClick={() => handleNavClick(navItems[0]?.id || 'dashboard')}
              className="flex items-center gap-1.5 sm:gap-2 text-left shrink-0 cursor-pointer"
            >
              <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                AfyaCare
              </span>
            </button>

            {/* Facility Context: AfyaCare Heights Chemist */}
            <div className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-900 border border-emerald-200 shrink-0 text-xs">
              <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="font-semibold truncate max-w-[120px] sm:max-w-[180px]">
                {activePharmacy?.name || 'AfyaCare Heights Chemist'}
              </span>
            </div>

            {/* Subscription Tier Badge & Upgrade Launcher */}
            {activePharmacy && (
              <button
                onClick={() => setShowPackageModal(true)}
                className={`hidden lg:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase transition-all border cursor-pointer ${
                  activePharmacy.subscription_plan === 'basic'
                    ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 shadow-2xs'
                    : activePharmacy.subscription_plan === 'premium'
                    ? 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100 shadow-2xs'
                    : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100 shadow-2xs'
                }`}
                title="View Package Entitlements & Compare Basic / Standard / Premium"
              >
                <span>{activePharmacy.subscription_plan || 'standard'}</span>
                {activePharmacy.subscription_plan === 'basic' ? (
                  <span className="text-[9px] text-amber-700 font-sans font-semibold flex items-center gap-0.5 ml-0.5">
                    <Sparkles className="w-2.5 h-2.5 text-amber-600" />
                    Upgrade
                  </span>
                ) : (
                  <span className="text-[9px] text-slate-500 font-sans font-normal ml-0.5">
                    Plan
                  </span>
                )}
              </button>
            )}

            {/* Role Badge: Assistant (always visible when assistant; responsive when other roles have nav tabs) */}
            <span className={`${currentRole === 'assistant' ? 'inline-flex' : 'hidden 2xl:inline-flex'} items-center gap-1 text-[11px] sm:text-xs font-semibold px-2 py-1 rounded-md bg-slate-100 text-slate-800 border border-slate-200 shrink-0`}>
              <User className="w-3 h-3 text-slate-600" />
              <span className="capitalize">{currentRole === 'assistant' ? 'Assistant' : currentRole}</span>
            </span>

            {/* Secure session Indicator with 1-min Inactivity Lock */}
            <div
              title="Zero-Trust Healthcare Session: 1-minute automatic inactivity logoff active in compliance with Kenya ODPC & PPB health data protection standards"
              className={`${currentRole === 'assistant' ? 'inline-flex' : 'hidden xl:inline-flex'} items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold px-2 sm:px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs shrink-0`}
            >
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse shrink-0" />
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="whitespace-nowrap">1m Inactivity Lock</span>
            </div>

            {/* Tenant switcher when SuperAdmin */}
            {currentRole === 'superadmin' && allPharmacies.length > 0 && (
              <div className="relative hidden sm:block ml-1">
                <button
                  onClick={() => setPharmacyDropdownOpen(!pharmacyDropdownOpen)}
                  className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="max-w-[110px] md:max-w-[130px] truncate">
                    {impersonatedTenant ? impersonatedTenant.name : 'Switch Tenant'}
                  </span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>

                {pharmacyDropdownOpen && (
                  <div className="absolute left-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-50">
                    <div className="px-3 py-1.5 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                      Enter Tenant Support Mode
                    </div>
                    {allPharmacies.map((pharmacy) => (
                      <button
                        key={pharmacy.id}
                        onClick={() => {
                          onPharmacyChange(pharmacy.id);
                          setPharmacyDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs flex flex-col hover:bg-slate-50 cursor-pointer ${
                          impersonatedTenant?.id === pharmacy.id ? 'bg-amber-50 text-amber-900 font-semibold' : 'text-slate-700'
                        }`}
                      >
                        <span className="font-medium truncate">{pharmacy.name}</span>
                        <span className="text-[10px] text-slate-400">
                          {pharmacy.pharmacy_code} · {pharmacy.county}
                        </span>
                      </button>
                    ))}
                    {impersonatedTenant && onExitImpersonation && (
                      <div className="pt-1 mt-1 border-t border-slate-100">
                        <button
                          onClick={() => {
                            onExitImpersonation();
                            setPharmacyDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 font-medium cursor-pointer"
                        >
                          ✕ Exit Support Mode to Platform
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Zone 2: Desktop Navigation Links (Clean, non-overlapping contained pills) */}
          {navItems.length > 0 && (() => {
            const maxVisible = currentRole === 'admin' || currentRole === 'superadmin' ? 6 : 4;
            const primaryItems = navItems.slice(0, maxVisible);
            const secondaryItems = navItems.slice(maxVisible);
            const isSecondaryActive = secondaryItems.some(
              (item) =>
                activeTab === item.id ||
                (item.children && item.children.some((c) => c.id === activeTab || activeTab.startsWith(c.id)))
            );
            const isMoreDropdownOpen = openDropdownId === '__more_nav__';

            return (
              <nav className="hidden xl:flex items-center justify-center flex-1 min-w-0 gap-1.5 px-3 py-1">
                {/* Primary navigation items */}
                {primaryItems.map((item) => {
                  const hasChildren = item.children && item.children.length > 0;
                  const isChildActive = hasChildren && item.children!.some((c) => c.id === activeTab || activeTab.startsWith(c.id));
                  const isDirectActive = activeTab === item.id;
                  const isParentActive = isDirectActive || isChildActive;
                  const isDropdownOpen = openDropdownId === item.id;

                  if (hasChildren) {
                    return (
                      <div
                        key={item.id}
                        className="relative shrink-0"
                        onMouseEnter={() => setOpenDropdownId(item.id)}
                        onMouseLeave={() => setOpenDropdownId(null)}
                      >
                        <button
                          onClick={() => {
                            setOpenDropdownId(isDropdownOpen ? null : item.id);
                            if (!isDropdownOpen && item.children && item.children[0]) {
                              onTabChange(item.children[0].id);
                            }
                          }}
                          className={`text-xs font-semibold transition-all whitespace-nowrap py-1.5 px-3 rounded-lg flex items-center gap-1 cursor-pointer shrink-0 ${
                            isParentActive
                              ? 'bg-slate-900 text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <span className="truncate">{item.label}</span>
                          <ChevronDown
                            className={`w-3 h-3 transition-transform duration-150 shrink-0 ${
                              isDropdownOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {/* Floating Dropdown Menu */}
                        {isDropdownOpen && (
                          <div className="absolute left-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-100">
                            <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
                              {item.label} Modules
                            </div>
                            {item.children!.map((child) => {
                              const isSubActive = activeTab === child.id;
                              return (
                                <button
                                  key={child.id}
                                  onClick={() => {
                                    onTabChange(child.id);
                                    setOpenDropdownId(null);
                                  }}
                                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                                    isSubActive
                                      ? 'bg-slate-100 text-slate-900 font-bold'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        isSubActive ? 'bg-slate-900' : 'bg-slate-300'
                                      }`}
                                    />
                                    <span>{child.label}</span>
                                  </div>
                                  {isSubActive && (
                                    <span className="text-[10px] font-bold text-slate-900 font-mono">
                                      ●
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onTabChange(item.id);
                        setOpenDropdownId(null);
                      }}
                      className={`text-xs font-semibold transition-all whitespace-nowrap py-1.5 px-3 rounded-lg cursor-pointer shrink-0 ${
                        activeTab === item.id
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}

                {/* Unified "More" dropdown for all secondary items */}
                {secondaryItems.length > 0 && (
                  <div
                    className="relative shrink-0"
                    onMouseEnter={() => setOpenDropdownId('__more_nav__')}
                    onMouseLeave={() => setOpenDropdownId(null)}
                  >
                    <button
                      onClick={() => setOpenDropdownId(isMoreDropdownOpen ? null : '__more_nav__')}
                      className={`text-xs font-semibold transition-all whitespace-nowrap py-1.5 px-3 rounded-lg flex items-center gap-1 cursor-pointer shrink-0 ${
                        isSecondaryActive
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span>More</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform duration-150 shrink-0 ${
                          isMoreDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isMoreDropdownOpen && (
                      <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-100">
                        <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">
                          Additional Modules
                        </div>
                        {secondaryItems.map((secItem) => {
                          const isActive = activeTab === secItem.id || (secItem.children && secItem.children.some((c) => c.id === activeTab));
                          return (
                            <button
                              key={secItem.id}
                              onClick={() => {
                                if (secItem.children && secItem.children[0]) {
                                  onTabChange(secItem.children[0].id);
                                } else {
                                  onTabChange(secItem.id);
                                }
                                setOpenDropdownId(null);
                              }}
                              className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                                isActive ? 'bg-slate-100 text-slate-900 font-bold' : 'text-slate-700'
                              }`}
                            >
                              <span>{secItem.label}</span>
                              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </nav>
            );
          })()}

          {/* Zone 3: Actions & Persona switcher */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* GitHub Repo Connector — Restricted to Platform SuperAdmin Only */}
            {currentRole === 'superadmin' && onOpenGitHubModal && (
              <button
                onClick={onOpenGitHubModal}
                title="Connect & Push to Stevedimba GitHub Repository (Platform Admin Clearance Only)"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer"
              >
                <Github className="w-3.5 h-3.5 text-slate-900" />
                <span className="hidden lg:inline font-mono">Stevedimba</span>
              </button>
            )}

            {/* Security Suite Quick Launch — SuperAdmin Only */}
            {currentRole === 'superadmin' && (
              <button
                onClick={onOpenSecurityModal}
                title="Run IDOR & Multi-tenant boundary checks"
                className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="hidden lg:inline">Security</span>
              </button>
            )}

            {/* RBAC Matrix Quick Launch — SuperAdmin Only */}
            {currentRole === 'superadmin' && onOpenRbacModal && (
              <button
                onClick={onOpenRbacModal}
                title="View Role-Based Access Control (RBAC) Permissions Matrix"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-slate-700" />
                <span className="hidden lg:inline font-medium">RBAC</span>
              </button>
            )}

            {/* Persona Switcher Dropdown */}
            <div className="relative">
              <button
                onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                className="flex items-center gap-1.5 sm:gap-2 p-1 sm:p-1.5 text-left rounded-lg hover:bg-slate-50 transition-colors border border-slate-200 cursor-pointer"
                title="Switch active user persona"
              >
                <div className="w-7 h-7 rounded-full bg-slate-800 text-white flex items-center justify-center text-xs font-medium uppercase shrink-0">
                  {currentRole[0]}
                </div>
                <div className="hidden xl:flex flex-col text-left text-xs leading-tight">
                  <span className="font-semibold text-slate-900 truncate max-w-[120px]">
                    {roleLabels[currentRole].title}
                  </span>
                  <span className="text-[10px] text-slate-500 truncate max-w-[120px]">
                    {roleLabels[currentRole].subtitle}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {roleDropdownOpen && (
                <div className="absolute right-0 mt-1 w-72 sm:w-80 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50">
                  {onOpenUserProfileModal && (
                    <div className="p-2 border-b border-slate-100 space-y-1">
                      <button
                        onClick={() => {
                          setRoleDropdownOpen(false);
                          onOpenUserProfileModal();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-slate-800 hover:bg-slate-50 rounded-md font-medium cursor-pointer"
                      >
                        <User className="w-3.5 h-3.5 text-slate-600" />
                        <span>My Profile & Change Password</span>
                      </button>
                      {currentRole === 'superadmin' && onOpenRbacModal && (
                        <button
                          onClick={() => {
                            setRoleDropdownOpen(false);
                            onOpenRbacModal();
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-slate-800 hover:bg-slate-50 rounded-md cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5 text-slate-600" />
                          <span>Inspect Full RBAC Matrix</span>
                        </button>
                      )}
                      {currentRole === 'superadmin' ? (
                        <button
                          onClick={() => {
                            setRoleDropdownOpen(false);
                            onTabChange('subscriptions');
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-emerald-950 bg-emerald-50 hover:bg-emerald-100 rounded-md font-bold cursor-pointer border border-emerald-200"
                        >
                          <Layers className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Subscription &amp; Package Governance</span>
                        </button>
                      ) : currentRole === 'admin' ? (
                        <button
                          onClick={() => {
                            setRoleDropdownOpen(false);
                            onTabChange('subscription');
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-emerald-950 bg-emerald-50 hover:bg-emerald-100 rounded-md font-bold cursor-pointer border border-emerald-200"
                        >
                          <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Pharmacy Subscription &amp; Quotas</span>
                        </button>
                      ) : null}
                    </div>
                  )}
                  <div className="px-3 py-2 text-xs border-b border-slate-100 bg-slate-50/70">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Active Account
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {roleDisplay[currentRole]?.title || 'Authenticated User'}
                    </div>
                    <div className="text-[11px] text-slate-500 capitalize">
                      {roleDisplay[currentRole]?.subtitle || currentRole} · {activePharmacy?.name || 'Platform'}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-emerald-700 font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                      <span>Production Isolation Active</span>
                    </div>
                  </div>
                  {onLogout && (
                    <div className="p-2 border-t border-slate-100 mt-1">
                      <button
                        onClick={() => {
                          setRoleDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-rose-700 hover:bg-rose-50 rounded-md font-semibold cursor-pointer transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Log Out of Account</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Direct Log Out Button for All Users */}
            {onLogout && (
              <button
                onClick={onLogout}
                title="Log Out of AfyaCare session"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:text-rose-900 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Log Out</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Horizontal Scrollable Tab Strip for Tablet & Mobile (Prevents tab collision & overlapping with header badges & actions) */}
      {navItems.length > 0 && (
        <div className="xl:hidden border-t border-slate-200 bg-slate-50/95 overflow-x-auto scroll-smooth px-3 sm:px-6 py-2 flex items-center gap-1.5 no-scrollbar touch-pan-x">
          {navItems.map((item) => {
            const hasChildren = item.children && item.children.length > 0;
            const isActive = activeTab === item.id || (hasChildren && item.children!.some((c) => c.id === activeTab || activeTab.startsWith(c.id)));
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (hasChildren && item.children && item.children[0]) {
                    handleNavClick(item.children[0].id);
                  } else {
                    handleNavClick(item.id);
                  }
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-2xs font-semibold'
                    : 'bg-white text-slate-700 hover:text-slate-900 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Mobile Drawer / Full Menu Sheet */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 top-16 z-50 bg-slate-900/60 backdrop-blur-xs flex flex-col justify-start">
          <div className="bg-white border-b border-slate-200 p-4 space-y-4 max-h-[calc(100vh-4rem)] overflow-y-auto animate-in slide-in-from-top-2 duration-150">
            {/* Active Facility & Persona Info */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {currentRole[0].toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {roleLabels[currentRole].title}
                  </div>
                  <div className="text-[11px] text-slate-500 capitalize">
                    {currentRole} · {activePharmacy?.name || 'AfyaCare Network'}
                  </div>
                </div>
              </div>
              {onOpenUserProfileModal && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenUserProfileModal();
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium bg-white text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Profile
                </button>
              )}
            </div>

            {/* Tenant switcher when SuperAdmin */}
            {currentRole === 'superadmin' && allPharmacies.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider px-1">
                  Active Tenant Facility
                </div>
                <select
                  value={activePharmacy?.id || ''}
                  onChange={(e) => {
                    onPharmacyChange(e.target.value);
                  }}
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-800"
                >
                  {allPharmacies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.county})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Navigation Tabs List with Hierarchical Pillars Tree */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">
                Navigation Pillars &amp; Workspaces
              </div>
              {navItems.map((item) => {
                const hasChildren = item.children && item.children.length > 0;
                const isChildActive = hasChildren && item.children!.some((c) => c.id === activeTab || activeTab.startsWith(c.id));
                const isDirectActive = activeTab === item.id;
                const isPillarOpen = expandedMobilePillars[item.id] ?? isChildActive;

                if (hasChildren) {
                  return (
                    <div key={item.id} className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50/50">
                      <button
                        onClick={() => {
                          setExpandedMobilePillars((prev) => ({
                            ...prev,
                            [item.id]: !isPillarOpen,
                          }));
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                          isChildActive
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>{item.label}</span>
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-150 ${
                            isPillarOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isPillarOpen && (
                        <div className="p-1 space-y-0.5 bg-white border-t border-slate-200 font-mono text-[11px]">
                          {item.children!.map((child, idx) => {
                            const isLast = idx === item.children!.length - 1;
                            const isSubActive = activeTab === child.id;
                            const prefix = isLast ? '└── ' : '├── ';
                            return (
                              <button
                                key={child.id}
                                onClick={() => handleNavClick(child.id)}
                                className={`w-full text-left px-3 py-1.5 rounded-md flex items-center justify-between transition-colors cursor-pointer ${
                                  isSubActive
                                    ? 'bg-slate-100 text-slate-950 font-bold'
                                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                }`}
                              >
                                <span className="flex items-center gap-1.5">
                                  <span className="text-slate-400 select-none">{prefix}</span>
                                  <span className="font-sans font-medium text-xs">{child.label}</span>
                                </span>
                                {isSubActive && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isDirectActive
                        ? 'bg-slate-900 text-white font-semibold shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                  </button>
                );
              })}
            </div>

            {/* Quick Action Buttons on Mobile */}
            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
              {currentRole === 'superadmin' && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenSecurityModal();
                  }}
                  className="flex items-center justify-center gap-1.5 p-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg font-medium cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Security Suite</span>
                </button>
              )}
              {currentRole === 'superadmin' && onOpenRbacModal && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenRbacModal();
                  }}
                  className="flex items-center justify-center gap-1.5 p-2 bg-slate-100 text-slate-800 border border-slate-200 rounded-lg font-medium cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-slate-700" />
                  <span>RBAC Matrix</span>
                </button>
              )}
              {onOpenLogoModal && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenLogoModal();
                  }}
                  className="flex items-center justify-center gap-1.5 p-2 bg-slate-100 text-slate-800 border border-slate-200 rounded-lg font-medium cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-slate-700" />
                  <span>Update Logo</span>
                </button>
              )}
              {currentRole === 'superadmin' && onOpenGitHubModal && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenGitHubModal();
                  }}
                  className="flex items-center justify-center gap-1.5 p-2 bg-slate-100 text-slate-800 border border-slate-200 rounded-lg font-medium cursor-pointer"
                >
                  <Github className="w-4 h-4 text-slate-900" />
                  <span>GitHub Repo</span>
                </button>
              )}
            </div>

            {/* Mobile Log Out Button for All Users */}
            {onLogout && (
              <div className="pt-2 border-t border-slate-100">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center justify-center gap-2 p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold text-xs cursor-pointer transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log Out of Account</span>
                </button>
              </div>
            )}
          </div>
          {/* Backdrop close area */}
          <div
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Package Comparison & Commercial Plan Selector Modal */}
      {showPackageModal && activePharmacy && (
        <PackageComparisonModal
          isOpen={true}
          onClose={() => setShowPackageModal(false)}
          currentPlan={(activePharmacy.subscription_plan as SubscriptionTier) || 'standard'}
          pharmacyId={activePharmacy.id}
          onPlanChanged={(newPlan) => {
            activePharmacy.subscription_plan = newPlan;
            setShowPackageModal(false);
          }}
        />
      )}
    </header>
  );
};
