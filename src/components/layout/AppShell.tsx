import React, { useState, useEffect, useRef } from 'react';
import {
  Building2,
  Bell,
  Search,
  HelpCircle,
  LogOut,
  ChevronDown,
  Menu,
  X,
  LayoutDashboard,
  Users,
  HeartPulse,
  Pill,
  MessageSquare,
  Truck,
  BarChart3,
  Settings,
  ShieldCheck,
  CreditCard,
  PhoneCall,
  Calendar,
  CheckCircle2,
  FileText,
  Activity,
  UserCheck,
  Layers,
  Sparkles,
  ExternalLink,
  Lock,
  Share2,
  FileCheck,
  ShoppingCart,
  Radio,
  SlidersHorizontal,
  ShoppingBag,
  CheckSquare,
  Image as ImageIcon,
  AlertTriangle,
  Clock,
  PackageCheck,
  Store,
  TrendingUp,
  Zap,
  Gift,
  FileSpreadsheet,
  Stethoscope,
  Wallet,
  Landmark,
  Scale,
  Send,
  Target,
  Volume2,
  VolumeX,
  CheckCheck,
  Check,
  ArrowRight,
} from 'lucide-react';
import {
  Role,
  UserSession,
  PharmacyTenant,
  SubscriptionTier,
  CentrePermissionCategory,
  PermissionAction,
  ResolvedCentreRbacContext,
  FacilityCategoryType,
  ResolvedKlinikInternalContext,
  InAppNotification,
} from '../../types';
import {
  isCentreStaffRole,
  DEFAULT_CENTRE_ROLE_DEFINITIONS,
} from '../../data/defaultCentreRbac';
import {
  formatAuthoritativeRoleBadge,
  toCanonicalApplicationRole,
  isCentreTabAllowedForRole,
} from '../../utils/identityDisplay';
import { NotificationDrawer } from './NotificationDrawer';
import { RoleNotificationBanner } from './RoleNotificationBanner';
import { HelpGuideModal } from './HelpGuideModal';
import { PackageComparisonModal } from '../subscription/PackageComparisonModal';
import { api } from '../../services/api';
import { sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';
import { useNotificationStream } from '../../hooks/useNotificationStream';

interface AppShellProps {
  currentRole: Role;
  currentUser: UserSession;
  activePharmacy: PharmacyTenant | null;
  allPharmacies: PharmacyTenant[];
  onRoleChange: (newRole: Role, userId: string, pharmacyId: string) => void;
  onPharmacyChange: (pharmacyId: string) => void;
  onFacilitySwitched?: (res: { facility: PharmacyTenant; role_code: Role }) => void;
  impersonatedTenant?: PharmacyTenant | null;
  onExitImpersonation?: () => void;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onOpenSecurityModal: () => void;
  onOpenLogoModal: () => void;
  onOpenUserProfileModal?: () => void;
  onOpenRbacModal?: () => void;
  onOpenGitHubModal?: () => void;
  onOpenFirstLoginModal?: () => void;
  onLogout: () => void;
  onGlobalSearch?: (query: string) => void;
  environment?: 'production' | 'demonstration';
  children: React.ReactNode;
}

interface NavSection {
  title: string;
  items: {
    id: string;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }[];
}

export const AppShell: React.FC<AppShellProps> = ({
  currentRole,
  currentUser,
  activePharmacy,
  allPharmacies,
  onRoleChange,
  onPharmacyChange,
  onFacilitySwitched,
  impersonatedTenant,
  onExitImpersonation,
  activeTab,
  onTabChange,
  onOpenSecurityModal,
  onOpenLogoModal,
  onOpenUserProfileModal,
  onOpenRbacModal,
  onOpenGitHubModal,
  onOpenFirstLoginModal,
  onLogout,
  onGlobalSearch,
  environment = 'production',
  children,
}) => {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [pharmacyDropdownOpen, setPharmacyDropdownOpen] = useState(false);
  const [myFacilityDropdownOpen, setMyFacilityDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [bellDropdownOpen, setBellDropdownOpen] = useState(false);
  const bellDropdownRef = useRef<HTMLDivElement | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [centreRbacCtx, setCentreRbacCtx] = useState<ResolvedCentreRbacContext | null>(null);
  const [klinikInternalCtx, setKlinikInternalCtx] = useState<ResolvedKlinikInternalContext | null>(null);
  const [myFacilities, setMyFacilities] = useState<
    Array<{
      facility_id: string;
      facility_name: string;
      pharmacy_code: string;
      facility_type: FacilityCategoryType;
      role_code: Role;
      status: string;
    }>
  >([]);
  const [facilitySwitchError, setFacilitySwitchError] = useState<string | null>(null);
  const [showCongratulationsBanner, setShowCongratulationsBanner] = useState<boolean>(() => {
    try {
      const phId = activePharmacy?.id || currentUser?.pharmacy_id;
      if (!phId) return false;
      if (activePharmacy?.congratulations_dismissed) return false;
      const dismissed = localStorage.getItem(`afya_dismiss_congrats_${phId}`);
      return dismissed !== 'true';
    } catch {
      return true;
    }
  });

  // Sync banner dismissal state if activePharmacy or its dismissal flag changes
  useEffect(() => {
    try {
      const phId = activePharmacy?.id || currentUser?.pharmacy_id;
      if (!phId) return;
      if (activePharmacy?.congratulations_dismissed) {
        setShowCongratulationsBanner(false);
        return;
      }
      const dismissed = localStorage.getItem(`afya_dismiss_congrats_${phId}`);
      if (dismissed === 'true') {
        setShowCongratulationsBanner(false);
      } else {
        setShowCongratulationsBanner(true);
      }
    } catch {
      // ignore localStorage errors
    }
  }, [activePharmacy?.id, activePharmacy?.congratulations_dismissed, currentUser?.pharmacy_id]);

  const handleDismissCongratulations = async () => {
    setShowCongratulationsBanner(false);
    const phId = activePharmacy?.id || currentUser?.pharmacy_id;
    if (phId) {
      try {
        localStorage.setItem(`afya_dismiss_congrats_${phId}`, 'true');
      } catch {
        // ignore
      }
      if (activePharmacy) {
        activePharmacy.congratulations_dismissed = true;
      }
      try {
        await api.dismissCongratulationsBanner(phId);
      } catch {
        // non-blocking persistence
      }
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadTicketsCount, setUnreadTicketsCount] = useState<number>(0);
  const [paidTicketsCount, setPaidTicketsCount] = useState<number>(0);
  const [pickupTicketsCount, setPickupTicketsCount] = useState<number>(0);
  const [totalTicketsCount, setTotalTicketsCount] = useState<number>(0);
  const [accessDeniedBanner, setAccessDeniedBanner] = useState<string | null>(null);

  const {
    notifications: streamNotifications,
    popupAlerts,
    unreadCount: unreadNotifCount,
    soundEnabled,
    toggleSound,
    acknowledge: acknowledgeStreamNotification,
    dismiss: dismissStreamNotification,
    markAllRead: markAllStreamNotificationsRead,
  } = useNotificationStream({
    enabled: Boolean(currentUser?.id && currentRole !== 'patient'),
    userId: currentUser?.id,
    pharmacyId: activePharmacy?.id || currentUser?.pharmacy_id,
    role: currentRole,
  });

  useEffect(() => {
    if (!bellDropdownOpen) return;
    const handleClickOutside = (evt: MouseEvent) => {
      if (bellDropdownRef.current && !bellDropdownRef.current.contains(evt.target as Node)) {
        setBellDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [bellDropdownOpen]);

  const isCentreWorkspace =
    isCentreStaffRole(currentRole) ||
    (currentRole === 'admin' && activePharmacy?.facility_type === 'professional_centre');

  const authoritativeRoleBadge =
    currentUser?.role_display ||
    formatAuthoritativeRoleBadge({
      role: centreRbacCtx?.role_code || currentRole,
      clinicalDiscipline: currentUser?.clinical_discipline,
      practitionerSubtype: centreRbacCtx?.practitioner_subtype || currentUser?.practitioner_subtype,
      facilityType: activePharmacy?.facility_type,
    });

  useEffect(() => {
    if (
      currentRole === 'superadmin' ||
      currentRole === 'patient' ||
      currentRole === 'courier' ||
      currentRole === 'klinik_internal_staff' ||
      currentRole === 'klinik_group_ceo'
    ) {
      setMyFacilities([]);
      return;
    }
    api
      .getMyFacilities()
      .then((res) => setMyFacilities(res.facilities || []))
      .catch(() => {});
  }, [currentUser.id, currentRole, activePharmacy?.id]);

  useEffect(() => {
    if (currentRole !== 'klinik_internal_staff') {
      setKlinikInternalCtx(null);
      return;
    }
    api
      .getKlinikMyContext()
      .then((res) => setKlinikInternalCtx(res.context || null))
      .catch(() => setKlinikInternalCtx(null));
  }, [currentRole, currentUser.id]);

  useEffect(() => {
    const facId = activePharmacy?.id || currentUser.pharmacy_id;
    if (!isCentreWorkspace || !facId) {
      setCentreRbacCtx(null);
      return;
    }
    api
      .getCentreMyPermissions(facId)
      .then((res) => setCentreRbacCtx(res.context))
      .catch(() => setCentreRbacCtx(null));
  }, [isCentreWorkspace, activePharmacy?.id, currentUser.id, currentRole]);

  const canCentre = (category: CentrePermissionCategory, action: PermissionAction = 'READ'): boolean => {
    if (centreRbacCtx) {
      const entry = centreRbacCtx.permissions.find((p) => p.category === category);
      return Boolean(entry && entry.actions.includes(action));
    }
    const mappedRole = currentRole === 'admin' ? 'centre_admin' : currentRole;
    const def = DEFAULT_CENTRE_ROLE_DEFINITIONS.find((d) => d.role_code === mappedRole);
    const entry = def?.default_permissions.find((p) => p.category === category);
    return Boolean(entry && entry.actions.includes(action));
  };

  // Poll prescription ticket counters strictly for Pharmacy operational roles (NEVER SuperAdmin)
  React.useEffect(() => {
    const isPharmacyTicketRole =
      !isCentreWorkspace && ['admin', 'pharmacist', 'pharmTech'].includes(currentRole);
    if (!isPharmacyTicketRole) {
      setUnreadTicketsCount(0);
      setPaidTicketsCount(0);
      setPickupTicketsCount(0);
      setTotalTicketsCount(0);
      return;
    }
    const fetchUnread = async () => {
      try {
        const phId = activePharmacy?.id || currentUser.pharmacy_id;
        if (!phId) return;
        const res = await api.getPrescriptionTickets(phId);
        if (res && res.tickets) {
          const newCount = res.tickets.filter(
            (t: any) =>
              !t.opened_by_pharmacy ||
              t.status === 'NEW – AWAITING PHARMACY RESPONSE' ||
              t.status === 'NEW' ||
              t.status === 'VIEWED'
          ).length;
          const paidCount = res.tickets.filter((t: any) => t.status === 'PAID').length;
          const pickupCount = res.tickets.filter((t: any) => t.status === 'READY FOR COLLECTION').length;
          setUnreadTicketsCount(newCount);
          setPaidTicketsCount(paidCount);
          setPickupTicketsCount(pickupCount);
          setTotalTicketsCount(res.tickets.length);
        } else if (res && res.unread_new_count !== undefined) {
          setUnreadTicketsCount(res.unread_new_count);
        }
      } catch {
        // silent fallback
      }
    };
    fetchUnread();
    const interval = setInterval(fetchUnread, 10000);
    window.addEventListener('afya-notifications-updated', fetchUnread);
    return () => {
      clearInterval(interval);
      window.removeEventListener('afya-notifications-updated', fetchUnread);
    };
  }, [currentRole, activePharmacy?.id, currentUser.pharmacy_id, isCentreWorkspace]);

  const handleNotificationAction = async (notif: InAppNotification) => {
    setBellDropdownOpen(false);
    try {
      await acknowledgeStreamNotification(notif.id);
    } catch {
      // ignore
    }
    const rawTarget = notif.target_tab || 'dashboard';
    const target = rawTarget === 'pharmacies' ? 'tenants' : rawTarget;
    if (
      notif.reference_id &&
      (target.startsWith('prescriptions:tickets') || target === 'prescription_tickets' || target === 'tickets')
    ) {
      try {
        sessionStorage.setItem('afya_selected_ticket_id', notif.reference_id);
        window.dispatchEvent(new Event('afya-selected-ticket-changed'));
      } catch {
        // ignore
      }
    }
    const taskPayload = {
      id: notif.id,
      target_tab: target,
      notification_type: notif.notification_type,
      workflow_type: notif.workflow_type,
      reference_id: notif.reference_id,
      reference_number: notif.reference_number,
      entity_name: notif.entity_name,
      title: notif.title,
      message: notif.message,
      ts: Date.now(),
    };
    try {
      sessionStorage.setItem('afya_pending_notification_action', JSON.stringify(taskPayload));
      window.dispatchEvent(new CustomEvent('afya-open-notification-task', { detail: taskPayload }));
    } catch {
      // ignore
    }
    onTabChange(target);
  };

  // Deep-link notification RBAC guard (?notifId=...)
  React.useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const notifId = params.get('notifId');
      if (!notifId) return;
      api
        .getInAppNotificationById(notifId)
        .then((res) => {
          setAccessDeniedBanner(null);
          handleNotificationAction(res.notification);
        })
        .catch((err: any) => {
          if (err?.status === 403) {
            setAccessDeniedBanner(
              'Access Denied (403): You are not authorized to access this notification or its target record.'
            );
          } else {
            setAccessDeniedBanner(sanitizeFriendlyErrorMessage(err?.message) || 'Unable to open notification target.');
          }
        });
    } catch {
      // ignore URL parsing errors
    }
  }, [currentUser.id, currentRole]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onGlobalSearch) {
      onGlobalSearch(searchQuery);
    }
  };

  // Determine search placeholder based on role
  const searchPlaceholder =
    currentRole === 'pharmacist' || currentRole === 'pharmTech'
      ? 'Search patient, medication or prescription...'
      : isCentreWorkspace
      ? 'Search practitioner, patient intake, appointment or account...'
      : currentRole === 'admin'
      ? 'Search patient, staff, task or delivery...'
      : currentRole === 'assistant'
      ? 'Search patient or delivery task...'
      : currentRole === 'superadmin' || currentRole === 'finance_officer'
      ? 'Search pharmacy, facility, wallet or invoice...'
      : currentRole === 'corporate_admin'
      ? 'Search corporate employee, invoice or service...'
      : 'Search medicines or care plan...';

  // Role-Specific Navigation Groups (Requirements 4 & 12)
  const getNavSections = (): NavSection[] => {
    if (currentRole === 'pharmacist' || currentRole === 'pharmTech') {
      return [
        {
          title: 'HOME',
          items: [
            { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          ],
        },
        {
          title: 'EXTERNAL CLIENT TICKETS',
          items: [
            { id: 'prescriptions:tickets', label: 'All Client Tickets', icon: <FileText className="w-4 h-4" />, badge: totalTicketsCount > 0 ? `${totalTicketsCount}` : undefined },
            { id: 'prescriptions:tickets:new', label: 'New / Awaiting Review', icon: <Clock className="w-4 h-4" />, badge: unreadTicketsCount > 0 ? `${unreadTicketsCount} NEW` : undefined },
            { id: 'prescriptions:tickets:paid', label: 'Paid – Ready to Pack', icon: <PackageCheck className="w-4 h-4" />, badge: paidTicketsCount > 0 ? `${paidTicketsCount} PAID` : undefined },
            { id: 'prescriptions:tickets:pickup', label: 'Ready for Self-Pickup', icon: <Store className="w-4 h-4" />, badge: pickupTicketsCount > 0 ? `${pickupTicketsCount}` : undefined },
            { id: 'prescriptions:tickets:completed', label: 'Completed Dispatches', icon: <CheckCircle2 className="w-4 h-4" /> },
          ],
        },
        {
          title: 'PATIENT CARE',
          items: [
            { id: 'patients', label: 'Patients', icon: <Users className="w-4 h-4" /> },
            { id: 'care:plans', label: 'Care Plans', icon: <HeartPulse className="w-4 h-4" /> },
            { id: 'renewals', label: 'Refills & Renewals', icon: <Calendar className="w-4 h-4" /> },
          ],
        },
        {
          title: 'PHARMACY',
          items: [
            { id: 'pos', label: 'Point of Sale (POS)', icon: <ShoppingCart className="w-4 h-4" /> },
            { id: 'prescriptions', label: 'Dispensing Queue', icon: <FileText className="w-4 h-4" /> },
            { id: 'pharmacy:dispensing', label: 'Dispensing', icon: <Pill className="w-4 h-4" /> },
            { id: 'inventory', label: 'Dispensary Stock & Pricing', icon: <Layers className="w-4 h-4" /> },
            { id: 'stock_intelligence', label: 'Stock Intelligence', icon: <TrendingUp className="w-4 h-4" /> },
            { id: 'delivery', label: 'Deliveries & Logistics', icon: <Truck className="w-4 h-4" /> },
            { id: 'compliance_returns', label: 'Compliance & Returns', icon: <ShieldCheck className="w-4 h-4" /> },
          ],
        },
        {
          title: 'COMMUNICATION',
          items: [
            { id: 'notifications', label: 'Notification Centre', icon: <Bell className="w-4 h-4" />, badge: unreadNotifCount > 0 ? `${unreadNotifCount}` : undefined },
            { id: 'telephony', label: 'Telephony & Call Centre', icon: <PhoneCall className="w-4 h-4" /> },
            { id: 'communications', label: 'Messages & Calls', icon: <MessageSquare className="w-4 h-4" /> },
          ],
        },
        {
          title: 'INSIGHTS',
          items: [
            { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (isCentreWorkspace) {
      const resolvedCentreRole = centreRbacCtx?.role_code || currentRole;
      const canonicalCentreRole = toCanonicalApplicationRole(resolvedCentreRole, 'PROFESSIONAL_CENTRE');
      const isCentreOwnerOrAdmin = ['centre_owner', 'centre_admin', 'admin'].includes(resolvedCentreRole);
      const isIntakeStaff = ['intake_counsellor', 'intake_officer'].includes(resolvedCentreRole);
      const isClinicalLead = ['clinical_counselling_manager', 'clinical_director'].includes(resolvedCentreRole);
      const isPractitionerStaff = resolvedCentreRole === 'professional';
      const isFinanceOrReports = ['centre_finance_officer', 'reports_officer', 'reports_compliance_officer'].includes(resolvedCentreRole);
      const isReceptionist = resolvedCentreRole === 'receptionist';
      const isCorpMgr = resolvedCentreRole === 'corporate_account_manager';

      const staffGovItems = (
        !isReceptionist && !isIntakeStaff && !isPractitionerStaff
          ? [
              canCentre('staff_management', 'READ')
                ? { id: 'centre:staff_rbac', label: 'Staff & RBAC', icon: <UserCheck className="w-4 h-4" /> }
                : null,
              canCentre('departments', 'READ')
                ? { id: 'centre:departments', label: 'Departments', icon: <Building2 className="w-4 h-4" /> }
                : null,
            ]
          : []
      ).filter(Boolean) as NavSection['items'];

      // Clinical Workspace & Results Inbox ONLY for clinical roles or explicit clinical_consultations grant
      const hasClinicalWorkspaceAccess =
        !isReceptionist &&
        !isIntakeStaff &&
        (isPractitionerStaff ||
          isClinicalLead ||
          canCentre('clinical_consultations', 'READ') ||
          canCentre('counselling_therapy', 'READ'));

      const practiceItems = [
        (isCentreOwnerOrAdmin || isClinicalLead || isPractitionerStaff) &&
        (canCentre('practitioner_management', 'READ') || canCentre('facility_management', 'READ'))
          ? {
              id: 'centre:professionals',
              label: isPractitionerStaff ? 'My Practitioner Profile' : 'Practitioners & Team',
              icon: <Stethoscope className="w-4 h-4" />,
            }
          : null,
        (isCentreOwnerOrAdmin || isClinicalLead) &&
        (canCentre('facility_management', 'READ') || canCentre('practitioner_management', 'READ'))
          ? { id: 'centre:services', label: 'Consultation Services', icon: <Layers className="w-4 h-4" /> }
          : null,
        (isCentreOwnerOrAdmin || isClinicalLead || isPractitionerStaff) &&
        (canCentre('practitioner_management', 'READ') || canCentre('appointments', 'READ'))
          ? {
              id: 'centre:availability',
              label: isPractitionerStaff ? 'My Schedule & Rooms' : 'Schedules & Rooms',
              icon: <Clock className="w-4 h-4" />,
            }
          : null,
        isReceptionist || isCentreOwnerOrAdmin
          ? canCentre('patient_registration', 'READ') || canCentre('appointments', 'READ')
            ? { id: 'centre:reception', label: 'Appointments & Check-In Desk', icon: <UserCheck className="w-4 h-4" /> }
            : null
          : null,
        (isIntakeStaff || isClinicalLead || isPractitionerStaff) && canCentre('clinical_triage', 'READ')
          ? { id: 'centre:triage', label: 'Intake & Triage Queue', icon: <Activity className="w-4 h-4" /> }
          : null,
        canCentre('patient_registration', 'READ') || canCentre('patient_records', 'READ')
          ? {
              id: 'centre:patients',
              label: isIntakeStaff
                ? 'Patient Directory & Consents'
                : isReceptionist
                ? 'Patient Directory & Registration'
                : 'Patient Directory',
              icon: <Users className="w-4 h-4" />,
            }
          : null,
        canCentre('appointments', 'READ')
          ? { id: 'centre:appointments', label: 'Appointments & Queue', icon: <Calendar className="w-4 h-4" /> }
          : null,
        hasClinicalWorkspaceAccess
          ? { id: 'centre:clinical', label: 'Clinical Workspace', icon: <HeartPulse className="w-4 h-4" /> }
          : null,
        hasClinicalWorkspaceAccess
          ? { id: 'clinical_results_inbox', label: 'Clinical Results Inbox', icon: <FileCheck className="w-4 h-4" /> }
          : null,
        isPractitionerStaff || isClinicalLead || isCentreOwnerOrAdmin
          ? { id: 'referrals_receiving', label: 'Referrals & Partner Desk', icon: <Building2 className="w-4 h-4" /> }
          : null,
      ]
        .filter(Boolean)
        .filter((item) =>
          isCentreTabAllowedForRole({
            tabId: item!.id,
            role: resolvedCentreRole,
            grantedCategories: centreRbacCtx?.permissions,
          })
        ) as NavSection['items'];

      const corporateItems = (!isReceptionist && !isIntakeStaff && !isPractitionerStaff
        ? [
            canCentre('corporate_clients', 'READ')
              ? { id: 'corporate:clients', label: 'Corporate Clients', icon: <Building2 className="w-4 h-4" /> }
              : null,
            canCentre('employee_enrolment', 'READ')
              ? { id: 'corporate:members', label: 'Corporate Members', icon: <UserCheck className="w-4 h-4" /> }
              : null,
            canCentre('corporate_wellness', 'READ') || canCentre('billing', 'READ') || canCentre('corporate_clients', 'READ')
              ? { id: 'corporate:billing', label: 'Wellness & Contracts', icon: <CreditCard className="w-4 h-4" /> }
              : null,
          ]
        : []
      ).filter(Boolean) as NavSection['items'];

      const financeItems =
        !isIntakeStaff && !isPractitionerStaff && (canCentre('billing', 'READ') || canCentre('payments', 'READ'))
          ? isReceptionist
            ? [
                { id: 'centre:payments', label: 'Billing & Receipt Verification', icon: <CreditCard className="w-4 h-4" /> },
              ]
            : [
                { id: 'finance:wallet', label: 'Facility Wallet & Ledger', icon: <Wallet className="w-4 h-4" /> },
                { id: 'finance:invoices', label: 'Platform Invoices & Proof', icon: <FileText className="w-4 h-4" /> },
                { id: 'finance:withdrawals', label: 'Withdrawals & Accounts', icon: <Landmark className="w-4 h-4" /> },
                { id: 'finance:statements', label: 'Statements & Credit', icon: <Scale className="w-4 h-4" /> },
              ]
          : [];

      const complianceItems = [
        !isReceptionist && !isIntakeStaff && !isPractitionerStaff && canCentre('reports', 'READ')
          ? { id: 'reports', label: 'Reports & Analytics', icon: <BarChart3 className="w-4 h-4" /> }
          : null,
        !isReceptionist && !isIntakeStaff && !isPractitionerStaff && canCentre('audit_logs', 'READ')
          ? { id: 'centre:audit_logs', label: 'Audit Logs', icon: <ShieldCheck className="w-4 h-4" /> }
          : null,
        !isReceptionist &&
        !isIntakeStaff &&
        !isPractitionerStaff &&
        (canCentre('settings', 'READ') || canCentre('facility_management', 'READ') || canCentre('audit_logs', 'READ'))
          ? { id: 'centre:compliance_dpa', label: 'Data Protection & DPA', icon: <Lock className="w-4 h-4" /> }
          : null,
        { id: 'notifications', label: 'Notification Centre', icon: <Bell className="w-4 h-4" />, badge: unreadNotifCount > 0 ? `${unreadNotifCount}` : undefined },
        !isReceptionist &&
        !isIntakeStaff &&
        !isPractitionerStaff &&
        (canCentre('settings', 'READ') || canCentre('facility_management', 'READ'))
          ? { id: 'settings', label: 'Organisation Governance', icon: <Settings className="w-4 h-4" /> }
          : null,
        !isReceptionist &&
        !isIntakeStaff &&
        !isPractitionerStaff &&
        (canCentre('settings', 'READ') || canCentre('facility_management', 'READ'))
          ? { id: 'settings:notifications', label: 'Notifications & SMS', icon: <Bell className="w-4 h-4" /> }
          : null,
        !isReceptionist &&
        !isIntakeStaff &&
        !isPractitionerStaff &&
        (canCentre('settings', 'READ') || canCentre('billing', 'READ')) &&
        ['centre_owner', 'centre_admin', 'centre_finance_officer', 'admin'].includes(resolvedCentreRole)
          ? { id: 'settings:subscription', label: 'Subscription & Billing', icon: <CreditCard className="w-4 h-4" /> }
          : null,
        { id: 'help', label: 'Help & Support', icon: <HelpCircle className="w-4 h-4" /> },
      ].filter(Boolean) as NavSection['items'];

      const activeFac = activePharmacy as any;
      const facilityServiceCategories = activeFac?.service_categories || activeFac?.service_entitlements || [];
      const hasCounsellingEntitlement =
        activeFac?.facility_category === 'counselling_therapy' ||
        facilityServiceCategories.includes('counselling') ||
        facilityServiceCategories.includes('counselling_therapy') ||
        facilityServiceCategories.includes('psychology') ||
        (/counsell|psycholog|therapy|mental health/i.test(activeFac?.name || ''));

      const counsellingItems = hasCounsellingEntitlement ? [
        { id: 'counselling:overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
        isCentreOwnerOrAdmin || isFinanceOrReports || isClinicalLead || isCorpMgr || isIntakeStaff
          ? { id: 'counselling:rate_card', label: 'Rate Card Management', icon: <FileSpreadsheet className="w-4 h-4" /> }
          : null,
        isCentreOwnerOrAdmin || isReceptionist || isIntakeStaff || isClinicalLead || isPractitionerStaff
          ? { id: 'counselling:bookings', label: 'Client Bookings', icon: <Calendar className="w-4 h-4" /> }
          : null,
        isCentreOwnerOrAdmin || isReceptionist || isIntakeStaff || isClinicalLead
          ? { id: 'counselling:reception', label: 'Counselling Reception & Queue', icon: <UserCheck className="w-4 h-4" /> }
          : null,
        isCentreOwnerOrAdmin || isReceptionist || isClinicalLead || isPractitionerStaff || isIntakeStaff
          ? { id: 'counselling:roster', label: 'Counsellor Duty Roster', icon: <Clock className="w-4 h-4" /> }
          : null,
        isIntakeStaff || isClinicalLead || isPractitionerStaff
          ? { id: 'counselling:intake', label: 'Intake Management', icon: <FileText className="w-4 h-4" /> }
          : null,
        isClinicalLead || isPractitionerStaff
          ? { id: 'counselling:clinical_notes', label: 'Counselling Clinical Notes', icon: <HeartPulse className="w-4 h-4" /> }
          : null,
        isIntakeStaff || isClinicalLead || isPractitionerStaff || isCentreOwnerOrAdmin
          ? { id: 'counselling:records', label: 'Client Records', icon: <Users className="w-4 h-4" /> }
          : null,
        isIntakeStaff || isClinicalLead || isPractitionerStaff || isCentreOwnerOrAdmin
          ? { id: 'counselling:consents', label: 'Consent Management', icon: <ShieldCheck className="w-4 h-4" /> }
          : null,
        isClinicalLead || isCentreOwnerOrAdmin
          ? { id: 'counselling:allocation', label: 'Counsellor Allocation', icon: <UserCheck className="w-4 h-4" /> }
          : null,
        isCentreOwnerOrAdmin || isFinanceOrReports || isClinicalLead || isCorpMgr
          ? { id: 'counselling:reports', label: 'Reports & Analytics', icon: <BarChart3 className="w-4 h-4" /> }
          : null,
        isClinicalLead || isPractitionerStaff || isIntakeStaff || isCentreOwnerOrAdmin
          ? { id: 'counselling:crisis', label: 'Emergency SOS & Crisis', icon: <AlertTriangle className="w-4 h-4 text-rose-600" /> }
          : null,
        isCentreOwnerOrAdmin
          ? { id: 'counselling:settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> }
          : null,
      ].filter(Boolean) as NavSection['items'] : [];

      const homeLabel =
        canonicalCentreRole === 'PRACTITIONER'
          ? 'Practitioner Overview'
          : canonicalCentreRole === 'RECEPTIONIST'
          ? 'Reception Dashboard'
          : canonicalCentreRole === 'INTAKE_OFFICER' || canonicalCentreRole === 'INTAKE_COUNSELLOR'
          ? 'Intake & Triage Dashboard'
          : 'Organisation Overview';

      const sections: NavSection[] = [
        {
          title: 'HOME',
          items: [{ id: 'dashboard', label: homeLabel, icon: <LayoutDashboard className="w-4 h-4" /> }],
        },
      ];
      if (staffGovItems.length > 0) {
        sections.push({ title: 'STAFF & GOVERNANCE', items: staffGovItems });
      }
      if (practiceItems.length > 0) {
        sections.push({
          title: isReceptionist
            ? 'RECEPTION DESK'
            : isIntakeStaff
            ? 'INTAKE & TRIAGE'
            : isPractitionerStaff
            ? 'CLINICAL PRACTICE'
            : 'PRACTICE & CARE',
          items: practiceItems,
        });
      }
      if (counsellingItems.length > 0) {
        sections.push({ title: 'COUNSELLING MANAGEMENT', items: counsellingItems });
      }
      if (corporateItems.length > 0) {
        sections.push({ title: 'CORPORATE WELLNESS', items: corporateItems });
      }
      if (financeItems.length > 0) {
        sections.push({ title: isReceptionist ? 'RECEIPTS & PAYMENTS' : 'FINANCE & PAYMENTS', items: financeItems });
      }
      sections.push({ title: isPractitionerStaff || isReceptionist || isIntakeStaff ? 'ACCOUNT & ALERTS' : 'COMPLIANCE & SETTINGS', items: complianceItems });
      return sections;
    }

    if (currentRole === 'admin') {
      return [
        {
          title: 'HOME',
          items: [
            { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
          ],
        },
        {
          title: 'EXTERNAL CLIENT TICKETS',
          items: [
            { id: 'prescription_tickets', label: 'All Client Tickets', icon: <FileText className="w-4 h-4" />, badge: totalTicketsCount > 0 ? `${totalTicketsCount}` : undefined },
            { id: 'prescriptions:tickets:new', label: 'New / Awaiting Review', icon: <Clock className="w-4 h-4" />, badge: unreadTicketsCount > 0 ? `${unreadTicketsCount} NEW` : undefined },
            { id: 'prescriptions:tickets:paid', label: 'Paid – Ready to Pack', icon: <PackageCheck className="w-4 h-4" />, badge: paidTicketsCount > 0 ? `${paidTicketsCount} PAID` : undefined },
            { id: 'prescriptions:tickets:pickup', label: 'Ready for Self-Pickup', icon: <Store className="w-4 h-4" />, badge: pickupTicketsCount > 0 ? `${pickupTicketsCount}` : undefined },
            { id: 'prescriptions:tickets:completed', label: 'Completed Dispatches', icon: <CheckCircle2 className="w-4 h-4" /> },
          ],
        },
        {
          title: 'PATIENTS & CARE',
          items: [
            { id: 'patients:directory', label: 'Patients', icon: <Users className="w-4 h-4" /> },
            { id: 'patients:chronic', label: 'Chronic Care', icon: <HeartPulse className="w-4 h-4" /> },
            { id: 'prescriptions', label: 'Prescriptions', icon: <FileText className="w-4 h-4" /> },
            { id: 'patients:followups', label: 'Refills & Follow-ups', icon: <Calendar className="w-4 h-4" /> },
          ],
        },
        {
          title: 'PHARMACY MANAGEMENT',
          items: [
            { id: 'pharmacy:inventory', label: 'Medicines & Stock', icon: <Pill className="w-4 h-4" /> },
            { id: 'pharmacy:stock_intelligence', label: 'Stock Intelligence', icon: <TrendingUp className="w-4 h-4" /> },
            { id: 'pharmacy:stock_adjustments', label: 'Stock Adjustments', icon: <SlidersHorizontal className="w-4 h-4" /> },
            { id: 'pharmacy:suppliers', label: 'Suppliers & Purchasing', icon: <ShoppingBag className="w-4 h-4" /> },
            { id: 'pharmacy:pos', label: 'Point of Sale', icon: <ShoppingCart className="w-4 h-4" /> },
            { id: 'pharmacy:expiry', label: 'Expiry & Low Stock', icon: <AlertTriangle className="w-4 h-4" /> },
          ],
        },
        {
          title: 'DAILY OPERATIONS',
          items: [
            { id: 'delivery', label: 'Deliveries', icon: <Truck className="w-4 h-4" /> },
            { id: 'fleets', label: 'Fleet & Courier Portal', icon: <Truck className="w-4 h-4" /> },
            { id: 'staff', label: 'Staff Management', icon: <UserCheck className="w-4 h-4" /> },
            { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-4 h-4" /> },
            { id: 'notifications', label: 'Notification Centre', icon: <Bell className="w-4 h-4" />, badge: unreadNotifCount > 0 ? `${unreadNotifCount}` : undefined },
            { id: 'communications', label: 'Messages & Notifications', icon: <MessageSquare className="w-4 h-4" /> },
            { id: 'telephony', label: 'Calls & Phone Settings', icon: <PhoneCall className="w-4 h-4" /> },
          ],
        },
        {
          title: 'CORPORATE BILLING',
          items: [
            { id: 'corporate:clients', label: 'Corporate Clients', icon: <Building2 className="w-4 h-4" /> },
            { id: 'corporate:members', label: 'Corporate Members', icon: <UserCheck className="w-4 h-4" /> },
            { id: 'corporate:billing', label: 'Corporate Billing & Analytics', icon: <CreditCard className="w-4 h-4" /> },
          ],
        },
        {
          title: 'FINANCE & WALLET',
          items: [
            { id: 'finance:wallet', label: 'Pharmacy Wallet & Ledger', icon: <Wallet className="w-4 h-4" /> },
            { id: 'finance:invoices', label: 'Platform Invoices & Proof', icon: <FileText className="w-4 h-4" /> },
            { id: 'finance:withdrawals', label: 'Withdrawals & Accounts', icon: <Landmark className="w-4 h-4" /> },
            { id: 'finance:statements', label: 'Statements & Credit', icon: <Scale className="w-4 h-4" /> },
          ],
        },
        {
          title: 'BUSINESS MANAGEMENT',
          items: [
            { id: 'reports', label: 'Reports & Analytics', icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'branches', label: 'Branch Management', icon: <Building2 className="w-4 h-4" /> },
            { id: 'subscription', label: 'Subscription & Billing', icon: <CreditCard className="w-4 h-4" /> },
            { id: 'compliance_returns', label: 'Compliance & Returns', icon: <ShieldCheck className="w-4 h-4" /> },
          ],
        },
        {
          title: 'SETTINGS',
          items: [
            { id: 'settings', label: 'Pharmacy Profile', icon: <Settings className="w-4 h-4" /> },
            { id: 'settings:notifications', label: 'Notifications & SMS', icon: <Bell className="w-4 h-4" /> },
            { id: 'settings:delivery_pricing', label: 'Delivery Pricing Engine', icon: <Truck className="w-4 h-4" /> },
            { id: 'settings:access', label: 'Staff Access & Permissions', icon: <ShieldCheck className="w-4 h-4" /> },
            { id: 'settings:branding', label: 'Logo & Branding', icon: <ImageIcon className="w-4 h-4" /> },
            { id: 'help', label: 'Help & Support', icon: <HelpCircle className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (currentRole === 'assistant') {
      return [
        {
          title: 'TODAY\'S WORK',
          items: [
            { id: 'deliveries', label: 'Today\'s Work', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'work:deliveries', label: 'Deliveries', icon: <Truck className="w-4 h-4" /> },
            { id: 'work:reminders', label: 'Reminder Calls', icon: <PhoneCall className="w-4 h-4" /> },
            { id: 'work:vitals', label: 'Record Vitals', icon: <Activity className="w-4 h-4" /> },
            { id: 'work:stocktake', label: 'Stocktake & Availability', icon: <PackageCheck className="w-4 h-4" /> },
          ],
        },
        {
          title: 'PATIENT CARE',
          items: [
            { id: 'care:lookup', label: 'Patient Lookup', icon: <Users className="w-4 h-4" /> },
            { id: 'care:refills', label: 'Refills Handover', icon: <Pill className="w-4 h-4" /> },
          ],
        },
        {
          title: 'ACTIVITY & REPORTS',
          items: [
            { id: 'notifications', label: 'Notification Centre', icon: <Bell className="w-4 h-4" />, badge: unreadNotifCount > 0 ? `${unreadNotifCount}` : undefined },
            { id: 'reporting:activity', label: 'My Activity', icon: <Activity className="w-4 h-4" /> },
            { id: 'reports', label: 'Shift & SLA Reports', icon: <BarChart3 className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (currentRole === 'superadmin') {
      return [
        {
          title: 'PLATFORM',
          items: [
            { id: 'tenants', label: 'Facilities & Tenants', icon: <Building2 className="w-4 h-4" /> },
            { id: 'klinik_staff', label: 'Klinik Staff & Departments', icon: <Users className="w-4 h-4" /> },
            { id: 'professionals_review', label: 'Practitioner Verification', icon: <Stethoscope className="w-4 h-4" /> },
            { id: 'facility_governance', label: 'Categories & Services', icon: <Layers className="w-4 h-4" /> },
            { id: 'corporate_consultations', label: 'Corporate & Consultations', icon: <CreditCard className="w-4 h-4" /> },
            { id: 'clinical_documents_governance', label: 'Clinical Docs & Referrals', icon: <FileCheck className="w-4 h-4" /> },
            { id: 'fleets', label: 'Fleet Logistics & Couriers', icon: <Truck className="w-4 h-4" /> },
            { id: 'tickets:analytics', label: 'Prescription Tickets & SLAs', icon: <FileText className="w-4 h-4" /> },
            { id: 'onboarding', label: 'Onboarding Engine', icon: <Users className="w-4 h-4" /> },
            { id: 'customers', label: 'Customer Accounts', icon: <HeartPulse className="w-4 h-4" /> },
          ],
        },
        {
          title: 'COMMERCIAL',
          items: [
            { id: 'subscriptions', label: 'Packages & Billing', icon: <CreditCard className="w-4 h-4" /> },
            { id: 'metrics', label: 'Performance Metrics', icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'reports', label: 'Platform Reports & Audits', icon: <FileText className="w-4 h-4" /> },
          ],
        },
        {
          title: 'GATEWAYS',
          items: [
            { id: 'notifications_centre', label: 'Notification Centre', icon: <Bell className="w-4 h-4" />, badge: unreadNotifCount > 0 ? `${unreadNotifCount}` : undefined },
            { id: 'telephony', label: 'RP Digital Telephony', icon: <PhoneCall className="w-4 h-4" /> },
            { id: 'communications', label: 'Carrier Bouquets', icon: <Radio className="w-4 h-4" /> },
            { id: 'integrations', label: 'Integrations', icon: <Layers className="w-4 h-4" /> },
            { id: 'data_flow', label: 'Data Flow Map', icon: <Share2 className="w-4 h-4" /> },
          ],
        },
        {
          title: 'GROWTH & SUCCESS CENTRE',
          items: [
            { id: 'growth:executive', label: 'Executive Commercial Dashboard', icon: <TrendingUp className="w-4 h-4" /> },
            { id: 'growth:customer', label: 'Customer Journey', icon: <Users className="w-4 h-4" /> },
            { id: 'growth:pharmacy', label: 'Pharmacy Merchant Journey', icon: <Building2 className="w-4 h-4" /> },
            { id: 'growth:courier', label: 'Courier/Vendor Journey', icon: <Truck className="w-4 h-4" /> },
            { id: 'growth:hcp', label: 'Healthcare Professional Journey', icon: <Stethoscope className="w-4 h-4" /> },
            { id: 'growth:automation', label: 'Journey Automation', icon: <Zap className="w-4 h-4" /> },
            { id: 'growth:templates', label: 'Communication Templates', icon: <MessageSquare className="w-4 h-4" /> },
            { id: 'growth:tasks', label: 'Onboarding Task Manager', icon: <CheckSquare className="w-4 h-4" /> },
            { id: 'growth:health', label: 'Account Health Monitoring', icon: <Activity className="w-4 h-4" /> },
            { id: 'growth:feedback', label: 'Customer Feedback & Complaints', icon: <AlertTriangle className="w-4 h-4" /> },
            { id: 'growth:referrals', label: 'Referral Management', icon: <Gift className="w-4 h-4" /> },
            { id: 'growth:reports', label: 'Commercial Reports', icon: <FileSpreadsheet className="w-4 h-4" /> },
            { id: 'growth:config', label: 'Journey Configuration', icon: <SlidersHorizontal className="w-4 h-4" /> },
            { id: 'growth:audit', label: 'Audit Logs', icon: <FileText className="w-4 h-4" /> },
          ],
        },
        {
          title: 'FINANCE & WALLETS',
          items: [
            { id: 'finance:dashboard', label: 'Finance Dashboard', icon: <Wallet className="w-4 h-4" /> },
            { id: 'finance:global_wallet', label: 'Global Wallet (Read-Only)', icon: <Landmark className="w-4 h-4" /> },
            { id: 'finance:company_wallets', label: 'Company Wallets', icon: <Building2 className="w-4 h-4" /> },
            { id: 'finance:rider_wallets', label: 'Rider Wallets', icon: <Truck className="w-4 h-4" /> },
            { id: 'finance:corporate_billing', label: 'Corporate Billing Rules', icon: <FileSpreadsheet className="w-4 h-4" /> },
            { id: 'finance:credit_management', label: 'Facility Credit Limits', icon: <CreditCard className="w-4 h-4" /> },
            { id: 'finance:debt', label: 'Outstanding Debt', icon: <AlertTriangle className="w-4 h-4" /> },
            { id: 'finance:pnd', label: 'PND Accounts', icon: <Lock className="w-4 h-4" /> },
            { id: 'finance:settlements', label: 'Pending Settlements (24h)', icon: <Clock className="w-4 h-4" /> },
            { id: 'finance:disputes', label: 'Disputed Funds', icon: <ShieldCheck className="w-4 h-4" /> },
            { id: 'finance:withdrawals', label: 'Withdrawal Requests', icon: <CheckSquare className="w-4 h-4" /> },
            { id: 'finance:batches', label: 'Payment Batches', icon: <Layers className="w-4 h-4" /> },
            { id: 'finance:refunds', label: 'Refunds & Adjustments', icon: <SlidersHorizontal className="w-4 h-4" /> },
            { id: 'finance:invoices', label: 'Facility Invoices & Proof', icon: <FileText className="w-4 h-4" /> },
            { id: 'finance:reconciliation', label: 'Reconciliation', icon: <Scale className="w-4 h-4" /> },
            { id: 'finance:reports', label: 'Financial Reports', icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'finance:audit', label: 'Finance Audit Logs', icon: <FileCheck className="w-4 h-4" /> },
            { id: 'finance:settings', label: 'Finance Settings', icon: <Settings className="w-4 h-4" /> },
            { id: 'finance:corporate_portal', label: 'Corporate Portal Inspector', icon: <Users className="w-4 h-4" /> },
          ],
        },
        {
          title: 'GOVERNANCE',
          items: [
            { id: 'identity_health', label: 'Identity & Email Health', icon: <UserCheck className="w-4 h-4" /> },
            { id: 'identity_audit_report', label: 'Identity Audit Report', icon: <FileText className="w-4 h-4" /> },
            { id: 'centre_rbac', label: 'Centre RBAC & Privacy', icon: <ShieldCheck className="w-4 h-4" /> },
            { id: 'infrastructure', label: 'Platform & Cyber Hardening', icon: <Activity className="w-4 h-4" /> },
            { id: 'security', label: 'Security Operations', icon: <ShieldCheck className="w-4 h-4" /> },
            { id: 'access_review', label: 'Access Review', icon: <UserCheck className="w-4 h-4" /> },
            { id: 'governance', label: 'Data Governance', icon: <FileText className="w-4 h-4" /> },
            { id: 'stock_intelligence_gov', label: 'Stock Intelligence Governance', icon: <TrendingUp className="w-4 h-4" /> },
            { id: 'legal_compliance', label: 'Legal & Compliance', icon: <ShieldCheck className="w-4 h-4" /> },
            { id: 'certification', label: 'Health Certification', icon: <FileCheck className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (currentRole === 'finance_officer') {
      return [
        {
          title: 'TREASURY & WALLETS',
          items: [
            { id: 'finance:dashboard', label: 'Finance Dashboard', icon: <Wallet className="w-4 h-4" /> },
            { id: 'finance:global_wallet', label: 'Global Wallet (Read-Only)', icon: <Landmark className="w-4 h-4" /> },
            { id: 'finance:company_wallets', label: 'Company Wallets', icon: <Building2 className="w-4 h-4" /> },
            { id: 'finance:rider_wallets', label: 'Rider Wallets', icon: <Truck className="w-4 h-4" /> },
          ],
        },
        {
          title: 'CREDIT, DEBT & INVOICES',
          items: [
            { id: 'finance:corporate_billing', label: 'Corporate Billing Rules', icon: <FileSpreadsheet className="w-4 h-4" /> },
            { id: 'finance:credit_management', label: 'Facility Credit Limits', icon: <CreditCard className="w-4 h-4" /> },
            { id: 'finance:debt', label: 'Outstanding Debt', icon: <AlertTriangle className="w-4 h-4" /> },
            { id: 'finance:pnd', label: 'PND Accounts', icon: <Lock className="w-4 h-4" /> },
            { id: 'finance:invoices', label: 'Facility Invoices & Proof', icon: <FileText className="w-4 h-4" /> },
          ],
        },
        {
          title: 'SETTLEMENTS & PAYOUTS',
          items: [
            { id: 'finance:settlements', label: 'Pending Settlements (24h)', icon: <Clock className="w-4 h-4" /> },
            { id: 'finance:withdrawals', label: 'Withdrawal Requests', icon: <CheckSquare className="w-4 h-4" /> },
            { id: 'finance:batches', label: 'Payment Batches', icon: <Layers className="w-4 h-4" /> },
            { id: 'finance:reconciliation', label: 'Reconciliation', icon: <Scale className="w-4 h-4" /> },
            { id: 'finance:reports', label: 'Financial Reports', icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'finance:audit', label: 'Finance Audit Logs', icon: <FileCheck className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (currentRole === 'corporate_admin') {
      return [
        {
          title: 'CORPORATE PORTAL',
          items: [
            { id: 'corporate_portal', label: 'Corporate Finance Portal', icon: <Building2 className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (currentRole === 'klinik_internal_staff') {
      const canMod = (mod: string) =>
        !klinikInternalCtx ||
        klinikInternalCtx.effective_permissions.some((p) => p.module === mod);
      const isDeptHead = klinikInternalCtx?.staff.permission_level === 'department_head';
      return [
        {
          title: klinikInternalCtx?.department.name.toUpperCase() || 'KLINIK INTERNAL PORTAL',
          items: [
            { id: 'klinik:home', label: 'Home & KPIs', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'klinik:workspace', label: 'Department Workspace', icon: <Building2 className="w-4 h-4" /> },
            ...(canMod('dept_handovers')
              ? [{ id: 'klinik:handovers', label: 'Cross-Dept Handovers', icon: <Share2 className="w-4 h-4" /> }]
              : []),
            ...(canMod('dept_tasks')
              ? [{ id: 'klinik:tasks', label: 'Department Tasks', icon: <CheckSquare className="w-4 h-4" /> }]
              : []),
            ...(canMod('dept_escalations')
              ? [{ id: 'klinik:escalations', label: 'Escalations', icon: <AlertTriangle className="w-4 h-4" /> }]
              : []),
          ],
        },
        {
          title: 'GOVERNANCE & REPORTING',
          items: [
            ...(isDeptHead
              ? [
                  { id: 'klinik:ceo_reporting', label: 'CEO Reporting & Directives', icon: <Send className="w-4 h-4" /> },
                  { id: 'klinik:team', label: 'My Team & Roster', icon: <Users className="w-4 h-4" /> },
                ]
              : []),
            ...(canMod('dept_reports')
              ? [{ id: 'klinik:reports', label: 'Department Reports', icon: <BarChart3 className="w-4 h-4" /> }]
              : []),
            { id: 'klinik:activity', label: 'Activity Log', icon: <FileText className="w-4 h-4" /> },
          ],
        },
      ];
    }

    if (currentRole === 'klinik_group_ceo') {
      return [
        {
          title: 'GROUP EXECUTIVE',
          items: [
            { id: 'ceo:overview', label: 'Group Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
            { id: 'ceo:business_units', label: 'Business Units', icon: <Layers className="w-4 h-4" /> },
            { id: 'ceo:departments', label: 'Department Performance', icon: <Building2 className="w-4 h-4" /> },
            { id: 'ceo:financials', label: 'Financial Oversight', icon: <Landmark className="w-4 h-4" /> },
            { id: 'ceo:risk', label: 'Enterprise Risk', icon: <AlertTriangle className="w-4 h-4" /> },
          ],
        },
        {
          title: 'EXECUTIVE MANAGEMENT',
          items: [
            { id: 'ceo:management', label: 'Objectives & KPIs', icon: <Target className="w-4 h-4" /> },
            { id: 'ceo:reports', label: 'Department Reports', icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'ceo:tasks', label: 'Executive Tasks & CAPA', icon: <CheckSquare className="w-4 h-4" /> },
            { id: 'ceo:decisions', label: 'Decisions & Board', icon: <Scale className="w-4 h-4" /> },
            { id: 'ceo:audit', label: 'Executive Audit Log', icon: <FileText className="w-4 h-4" /> },
          ],
        },
      ];
    }

    // Patient
    return [
      {
        title: 'MY CARE',
        items: [
          { id: 'my-health', label: 'Home', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'care-plan', label: 'My Care Plan', icon: <HeartPulse className="w-4 h-4" /> },
          { id: 'prescriptions', label: 'My Medicines', icon: <Pill className="w-4 h-4" /> },
          { id: 'refills', label: 'Refill Requests', icon: <Calendar className="w-4 h-4" /> },
          { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
          { id: 'reports', label: 'Health Reports', icon: <BarChart3 className="w-4 h-4" /> },
        ],
      },
    ];
  };

  const checkIsActive = (itemId: string, currentTab: string): boolean => {
    if (itemId === currentTab) return true;
    if (itemId.startsWith('prescriptions:tickets:') && currentTab === itemId) return true;
    if ((itemId === 'prescription_tickets' || itemId === 'prescriptions:tickets' || itemId === 'tickets:analytics') &&
        (currentTab === 'prescription_tickets' || currentTab === 'prescriptions:tickets' || currentTab === 'tickets:analytics' || currentTab === 'tickets')) return true;
    if (itemId === 'settings:delivery_pricing' && (currentTab === 'settings:delivery_pricing' || currentTab === 'delivery_pricing')) return true;
    if ((itemId === 'pharmacy:pos' || itemId === 'pos') && (currentTab === 'pos' || currentTab === 'pharmacy:pos')) return true;
    if (itemId === 'patients' && currentTab.startsWith('patients')) return true;
    if (itemId === 'patients:directory' && (currentTab === 'patients' || currentTab === 'patients:directory')) return true;
    if (itemId === 'patients:chronic' && currentTab === 'patients:chronic') return true;
    if (itemId === 'patients:followups' && currentTab === 'patients:followups') return true;
    if (itemId === 'pharmacy:inventory' && (currentTab === 'inventory' || currentTab === 'pharmacy:inventory')) return true;
    if (itemId === 'inventory' && (currentTab === 'inventory' || currentTab === 'pharmacy:inventory')) return true;
    if (itemId === 'pharmacy:dispensing' && currentTab === 'pharmacy:dispensing') return true;
    if (itemId === 'pharmacy:expiry' && currentTab === 'pharmacy:expiry') return true;
    if (itemId === 'delivery' && currentTab === 'delivery') return true;
    if (itemId === 'deliveries' && (currentTab === 'deliveries' || currentTab === 'work:dashboard')) return true;
    if (itemId === 'work:deliveries' && currentTab === 'work:deliveries') return true;
    if (itemId === 'work:reminders' && currentTab === 'work:reminders') return true;
    if (itemId === 'work:vitals' && currentTab === 'work:vitals') return true;
    if (itemId === 'care:lookup' && currentTab === 'care:lookup') return true;
    if (itemId === 'care:refills' && currentTab === 'care:refills') return true;
    if (itemId === 'reporting:activity' && currentTab === 'reporting:activity') return true;
    if (itemId === 'communications' && currentTab.startsWith('communications')) return true;
    if (itemId === 'care:plans' && (currentTab === 'care:plans' || currentTab === 'care_plans')) return true;
    if (itemId === 'care-plan' && (currentTab === 'care-plan' || currentTab === 'my-vitals')) return true;
    if (itemId === 'prescriptions' && (currentTab === 'prescriptions' || currentTab === 'my-medications')) return true;
    if (itemId === 'refills' && (currentTab === 'refills' || currentTab === 'my-refills')) return true;
    if (itemId === 'reports' && currentTab === 'reports') return true;
    if (itemId === 'tenants' && (currentTab === 'tenants' || currentTab === 'dashboard')) return true;
    if ((itemId === 'subscriptions' || itemId === 'subscription') && (currentTab === 'subscriptions' || currentTab === 'subscription')) return true;
    if (itemId === 'security' && (currentTab === 'security' || currentTab === 'security_suite')) return true;
    if (itemId === 'infrastructure' && (currentTab === 'infrastructure' || currentTab === 'platform_hardening')) return true;
    if (itemId === 'communications' && (currentTab === 'communications' || currentTab.startsWith('communications'))) return true;
    if (itemId === 'onboarding' && currentTab === 'onboarding') return true;
    if (itemId === 'metrics' && currentTab === 'metrics') return true;
    if (itemId === 'integrations' && currentTab === 'integrations') return true;
    if (itemId === 'data_flow' && currentTab === 'data_flow') return true;
    if (itemId === 'access_review' && currentTab === 'access_review') return true;
    if (itemId === 'governance' && currentTab === 'governance') return true;
    if (itemId === 'legal_compliance' && currentTab === 'legal_compliance') return true;
    if (itemId === 'compliance_returns' && currentTab === 'compliance_returns') return true;
    if (itemId === 'certification' && currentTab === 'certification') return true;
    if (itemId === 'telephony' && (currentTab === 'telephony' || currentTab.startsWith('telephony:'))) return true;
    if (itemId === 'professionals_review' && currentTab === 'professionals_review') return true;
    if (itemId === 'facility_governance' && currentTab === 'facility_governance') return true;
    if (itemId === 'centre_rbac' && currentTab === 'centre_rbac') return true;
    if (itemId === 'klinik_staff' && currentTab === 'klinik_staff') return true;
    if (itemId.startsWith('klinik:') && currentTab === itemId) return true;
    if (itemId === 'corporate_consultations' && currentTab === 'corporate_consultations') return true;
    if (itemId === 'clinical_documents_governance' && currentTab === 'clinical_documents_governance') return true;
    if (itemId === 'clinical_results_inbox' && currentTab === 'clinical_results_inbox') return true;
    if (itemId === 'referrals_receiving' && currentTab === 'referrals_receiving') return true;
    if (itemId.startsWith('corporate:') && currentTab === itemId) return true;
    if (itemId.startsWith('centre:') && currentTab === itemId) return true;
    if (itemId.startsWith('counselling:') && currentTab === itemId) return true;
    if (itemId.startsWith('finance:') && currentTab === itemId) return true;
    if (itemId === 'corporate_portal' && currentTab === 'corporate_portal') return true;
    if (itemId === 'notifications' && currentTab === 'notifications') return true;
    if (itemId === 'notifications_centre' && currentTab === 'notifications_centre') return true;
    if (itemId === 'settings:notifications' && currentTab === 'settings:notifications') return true;
    return false;
  };

  const navSections = getNavSections();

  const handleNavClick = (tabId: string) => {
    if (tabId === 'help') {
      setHelpOpen(true);
      setMobileSidebarOpen(false);
      return;
    }
    if (
      isCentreWorkspace &&
      !isCentreTabAllowedForRole({
        tabId,
        role: centreRbacCtx?.role_code || currentRole,
        grantedCategories: centreRbacCtx?.permissions,
      })
    ) {
      setAccessDeniedBanner(
        `Access Denied (403): Module "${tabId}" is not authorized for ${authoritativeRoleBadge}.`
      );
      setMobileSidebarOpen(false);
      return;
    }
    setAccessDeniedBanner(null);
    onTabChange(tabId);
    setMobileSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans antialiased text-slate-900">
      {/* Support Mode Top Bar if impersonating a tenant */}
      {impersonatedTenant && (
        <div className="bg-amber-600 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
            <span className="font-bold tracking-wide uppercase text-[10px] bg-amber-800 px-2 py-0.5 rounded">
              Tenant Support Mode Active
            </span>
            <span>
              Operating inside <strong className="underline">{impersonatedTenant.name}</strong> ({impersonatedTenant.pharmacy_code}) with SuperAdmin clearance.
            </span>
          </div>
          {onExitImpersonation && (
            <button
              onClick={onExitImpersonation}
              className="px-2.5 py-1 text-xs font-bold text-amber-950 bg-white hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
            >
              ✕ Exit Support Mode
            </button>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 1. TOP BAR (Clean, Spacious, Healthcare Focused) */}
      {/* ============================================================ */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="w-full px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-3">
            {/* Left: Mobile Toggle + AfyaCare Brand + Facility Context */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {/* Mobile Hamburger Toggle */}
              <button
                onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
                className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center -ml-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                aria-label="Toggle Navigation"
              >
                {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              {/* Klinik Telehealth / AfyaCare Brand Logo */}
              <button
                onClick={() =>
                  handleNavClick(
                    currentRole === 'superadmin'
                      ? 'tenants'
                      : currentRole === 'finance_officer'
                      ? 'finance:dashboard'
                      : currentRole === 'corporate_admin'
                      ? 'corporate_portal'
                      : currentRole === 'klinik_internal_staff'
                      ? 'klinik:home'
                      : currentRole === 'klinik_group_ceo'
                      ? 'ceo:overview'
                      : 'dashboard'
                  )
                }
                className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
              >
                <div className="h-9 px-1.5 py-0.5 rounded-lg bg-white border border-slate-200 flex items-center justify-center shadow-2xs">
                  <img
                    src="/assets/aistudio/Klinik-Telehealth-LOGO_61b54137.webp"
                    alt="Klinik Telehealth"
                    decoding="async"
                    className="h-7 w-auto object-contain"
                  />
                </div>
                <div className="hidden sm:block">
                  <span className="text-base font-bold tracking-tight text-slate-900 block leading-tight">
                    Afya<span className="text-[#00A3FF]">Connect</span>
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 block leading-tight">
                    Klinik Telehealth Network
                  </span>
                </div>
              </button>

              <span className="text-slate-200 hidden md:inline">|</span>

              {/* Facility Context Indicator (Clean & Informative) */}
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <div className="truncate">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-800 block truncate">
                      {impersonatedTenant
                        ? impersonatedTenant.name
                        : activePharmacy?.name ||
                          (currentRole === 'superadmin'
                            ? 'AfyaConnect Platform HQ'
                            : currentRole === 'klinik_group_ceo'
                            ? 'Klinik Group Executive HQ'
                            : currentRole === 'klinik_internal_staff'
                            ? 'Klinik Internal HQ'
                            : 'No Facility Assigned')}
                    </span>
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                        environment === 'demonstration'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}
                    >
                      {environment === 'demonstration' ? 'DEMO' : 'PROD'}
                    </span>
                  </div>
                  {currentRole === 'superadmin' || currentRole === 'klinik_group_ceo' ? (
                    <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
                      TLS 1.3 • <span className="text-emerald-700 font-semibold">1m Inactivity Lock Active</span>
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                      Operating Status: <span className="text-emerald-700 font-semibold">Open · All Systems Normal</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Multi-Facility Switcher for assigned staff belonging to >= 2 facilities */}
              {currentRole !== 'superadmin' && currentRole !== 'klinik_group_ceo' && myFacilities.length > 1 && (
                <div className="relative hidden md:block">
                  <button
                    type="button"
                    onClick={() => setMyFacilityDropdownOpen(!myFacilityDropdownOpen)}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                    title="Switch between your assigned facilities"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span className="max-w-[140px] truncate">
                      {activePharmacy?.name || 'Switch Facility'}
                    </span>
                    <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                  </button>
                  {myFacilityDropdownOpen && (
                    <div className="absolute left-0 mt-1 w-72 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50 text-xs">
                      <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                        Assigned Facilities ({myFacilities.length})
                      </div>
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-50">
                        {myFacilities.map((f) => (
                          <button
                            key={f.facility_id}
                            type="button"
                            onClick={async () => {
                              setFacilitySwitchError(null);
                              try {
                                const res = await api.switchFacility(f.facility_id);
                                setMyFacilityDropdownOpen(false);
                                if (onFacilitySwitched) {
                                  onFacilitySwitched({ facility: res.facility, role_code: res.role_code });
                                } else {
                                  onPharmacyChange(res.facility.id);
                                }
                              } catch (err: any) {
                                setFacilitySwitchError(sanitizeFriendlyErrorMessage(err?.message) || 'Unable to switch facility.');
                              }
                            }}
                            className={`w-full text-left px-3 py-2 flex flex-col hover:bg-slate-50 cursor-pointer ${
                              activePharmacy?.id === f.facility_id ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'text-slate-700'
                            }`}
                          >
                            <span className="font-semibold truncate">{f.facility_name}</span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              {f.pharmacy_code} · {f.facility_type} · Role: {f.role_code}
                            </span>
                          </button>
                        ))}
                      </div>
                      {facilitySwitchError && (
                        <div className="px-3 py-1.5 text-[11px] text-rose-700 bg-rose-50 border-t border-rose-200">
                          {facilitySwitchError}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Tenant switcher when SuperAdmin */}
              {currentRole === 'superadmin' && allPharmacies.length > 0 && (
                <div className="relative hidden md:block">
                  <button
                    onClick={() => setPharmacyDropdownOpen(!pharmacyDropdownOpen)}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer"
                    title="Switch tenant context or inspect other pharmacy"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span className="max-w-[110px] lg:max-w-[140px] truncate">
                      {impersonatedTenant ? impersonatedTenant.name : 'Switch Facility'}
                    </span>
                    <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                  </button>

                  {pharmacyDropdownOpen && (
                    <div className="absolute left-0 mt-1 w-64 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                      <div className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                        Enter Tenant Support Mode
                      </div>
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-50">
                        {allPharmacies.map((pharmacy) => (
                          <button
                            key={pharmacy.id}
                            onClick={() => {
                              onPharmacyChange(pharmacy.id);
                              setPharmacyDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs flex flex-col hover:bg-slate-50 transition-colors cursor-pointer ${
                              impersonatedTenant?.id === pharmacy.id
                                ? 'bg-amber-50 text-amber-900 font-semibold'
                                : 'text-slate-700'
                            }`}
                          >
                            <span className="font-medium truncate">{pharmacy.name}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {pharmacy.pharmacy_code} · {pharmacy.county}
                            </span>
                          </button>
                        ))}
                      </div>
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

            {/* Middle: Role-Scoped Global Search Bar (Requirement 16) */}
            <div className="hidden md:flex flex-1 max-w-md mx-2">
              <form onSubmit={handleSearchSubmit} noValidate className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder={searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-slate-800"
                />
              </form>
            </div>

            {/* Right: Actions, Notifications, Help, Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Packages & Billing Quick Launch for SuperAdmin */}
              {currentRole === 'superadmin' && (
                <button
                  onClick={() => handleNavClick('subscriptions')}
                  className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors border border-emerald-200 cursor-pointer shadow-2xs"
                  title="Configure Software Packages, Tiers, Pricing & Quotas"
                >
                  <CreditCard className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Packages &amp; Billing</span>
                </button>
              )}

              {/* Security Suite Quick Launch for SuperAdmin */}
              {currentRole === 'superadmin' && (
                <button
                  onClick={() => handleNavClick('security')}
                  title="Navigate to Security Operations & Zero-Trust Telemetry"
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="hidden lg:inline">Security</span>
                </button>
              )}

              {/* RBAC Matrix Quick Launch for SuperAdmin */}
              {currentRole === 'superadmin' && (
                <button
                  onClick={() => handleNavClick('access_review')}
                  title="Navigate to Access Review & Role-Based Permissions Matrix"
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  <span className="hidden lg:inline">RBAC</span>
                </button>
              )}

              {/* GitHub Repo Connector for SuperAdmin */}
              {currentRole === 'superadmin' && onOpenGitHubModal && (
                <button
                  onClick={onOpenGitHubModal}
                  title="Connect & Push to Stevedimba GitHub Repository"
                  className="hidden md:flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-200 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  <span className="hidden xl:inline font-mono">GitHub</span>
                </button>
              )}

              {/* Subscription Pill (Clean & Non-Intrusive - Requirement 22) for non-superadmin */}
              {currentRole !== 'superadmin' &&
                currentRole !== 'patient' &&
                currentRole !== 'klinik_group_ceo' &&
                currentRole !== 'klinik_internal_staff' &&
                activePharmacy &&
                !isCentreWorkspace && (
                <button
                  onClick={() => setShowPackageModal(true)}
                  className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="View Subscription & Feature Entitlements"
                >
                  <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                  <span className="capitalize">{activePharmacy.subscription_plan || 'Standard'} Plan</span>
                </button>
              )}

              {/* Global Notifications Trigger + Interactive Bell Dropdown */}
              <div className="relative" ref={bellDropdownRef}>
                <button
                  type="button"
                  onClick={() => setBellDropdownOpen((prev) => !prev)}
                  className="relative min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:p-2 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Notifications & Alerts"
                  aria-label="Open notifications menu"
                  aria-expanded={bellDropdownOpen}
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center ring-2 ring-white">
                      {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                    </span>
                  )}
                </button>

                {bellDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden text-xs">
                    <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900">Notifications</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {unreadNotifCount} unread alert{unreadNotifCount === 1 ? '' : 's'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleSound()}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
                          title={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
                          aria-label={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
                        >
                          {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-700" /> : <VolumeX className="w-3.5 h-3.5" />}
                        </button>
                        {unreadNotifCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllStreamNotificationsRead()}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <CheckCheck className="w-3 h-3" />
                            <span>Mark All Read</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {streamNotifications.length === 0 ? (
                        <div className="py-8 px-4 text-center text-slate-500">
                          No operational notifications right now.
                        </div>
                      ) : (
                        streamNotifications.slice(0, 8).map((item) => {
                          const isCritical =
                            item.priority_level === 'CRITICAL' ||
                            item.lifecycle_status === 'OVERDUE' ||
                            item.priority === 'urgent';
                          const isHigh =
                            !isCritical &&
                            (item.priority_level === 'HIGH' ||
                              item.lifecycle_status === 'ACTION_REQUIRED' ||
                              item.priority === 'pending_review');
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleNotificationAction(item)}
                              className={`px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 transition-colors ${
                                item.read ? 'bg-white' : 'bg-sky-50/30'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      isCritical
                                        ? 'bg-rose-600'
                                        : isHigh
                                        ? 'bg-amber-600'
                                        : 'bg-sky-600'
                                    }`}
                                  />
                                  <span className="font-semibold text-slate-900 truncate">
                                    {item.title}
                                  </span>
                                </div>
                                <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                                  {item.timestamp
                                    ? new Date(item.timestamp).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })
                                    : ''}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 pl-3.5">
                                {item.message}
                              </p>
                              <div className="mt-1.5 pl-3.5 flex items-center justify-between text-[10px]">
                                <span className="font-mono text-slate-500">
                                  {item.reference_number || item.module_category || 'Alert'}
                                </span>
                                {!item.read ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      acknowledgeStreamNotification(item.id);
                                    }}
                                    className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-950 font-semibold cursor-pointer"
                                  >
                                    <Check className="w-3 h-3 text-emerald-600" />
                                    <span>Mark Read</span>
                                  </button>
                                ) : (
                                  <span className="text-slate-400">Read</span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="px-3.5 py-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBellDropdownOpen(false);
                          setNotificationsOpen(true);
                        }}
                        className="text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Quick Drawer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBellDropdownOpen(false);
                          handleNavClick(
                            currentRole === 'superadmin' ? 'notifications_centre' : 'notifications'
                          );
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-900 hover:text-emerald-700 cursor-pointer"
                      >
                        <span>View All Notifications</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Help & First-Time User Guide (Requirement 28) */}
              <button
                onClick={() => setHelpOpen(true)}
                className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:p-2 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title="Help & Quick Guide"
                aria-label="Open help and guide"
              >
                <HelpCircle className="w-4 h-4" />
              </button>

              {/* User Profile Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer text-left min-h-[40px] sm:min-h-0"
                  aria-expanded={userDropdownOpen}
                >
                  <div className="w-7 h-7 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center">
                    {currentUser?.name?.[0] || 'U'}
                  </div>
                  <div className="hidden lg:block">
                    <span className="text-xs font-semibold text-slate-800 block leading-tight truncate max-w-[140px]">
                      {currentUser?.name || 'User'}
                    </span>
                    <span className="text-[10px] text-emerald-700 block leading-tight font-semibold truncate max-w-[170px]" title={authoritativeRoleBadge}>
                      {authoritativeRoleBadge}
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
                </button>

                {/* Profile Dropdown Menu */}
                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in zoom-in-95 duration-100 text-xs">
                    <div className="px-3.5 py-2 border-b border-slate-100">
                      <div className="font-bold text-slate-900">{currentUser?.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono truncate">{currentUser?.email}</div>
                      <div className="mt-1.5">
                        <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold uppercase">
                          {authoritativeRoleBadge}
                        </span>
                      </div>
                    </div>

                    {/* Active Account Summary */}
                    <div className="p-2 border-b border-slate-100">
                      <div className="px-2 py-1 space-y-1 text-xs">
                        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Production Isolation Active
                        </div>
                        <p className="text-[11px] text-slate-500 leading-tight">
                          Account: <strong className="text-slate-800">{currentUser?.name}</strong> ·{' '}
                          <span className="font-semibold text-slate-700">{authoritativeRoleBadge}</span>
                        </p>
                      </div>
                    </div>

                    {/* Profile & Security Links */}
                    <div className="p-1 border-b border-slate-100">
                      {currentUser?.must_change_password && onOpenFirstLoginModal && (
                        <button
                          onClick={() => {
                            onOpenFirstLoginModal();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-md transition-colors cursor-pointer flex items-center gap-2 font-bold border border-amber-200 mb-1"
                        >
                          <Lock className="w-3.5 h-3.5 text-amber-700" />
                          <span>1st Login: Set Password</span>
                        </button>
                      )}

                      {onOpenUserProfileModal && (
                        <button
                          onClick={() => {
                            onOpenUserProfileModal();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-md transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                          <span>My Account Profile</span>
                        </button>
                      )}

                      {currentRole === 'superadmin' && onOpenRbacModal && (
                        <button
                          onClick={() => {
                            onOpenRbacModal();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-md transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <Lock className="w-3.5 h-3.5 text-slate-500" />
                          <span>Access Control (RBAC Matrix)</span>
                        </button>
                      )}

                      {currentRole === 'superadmin' && (
                        <button
                          onClick={() => {
                            onOpenSecurityModal();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-md transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />
                          <span>Security &amp; Audit Logs</span>
                        </button>
                      )}

                      {currentRole === 'admin' && (
                        <button
                          onClick={() => {
                            onOpenLogoModal();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-md transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <Building2 className="w-3.5 h-3.5 text-slate-500" />
                          <span>Pharmacy Logo &amp; Theme</span>
                        </button>
                      )}

                      {currentRole === 'superadmin' && onOpenGitHubModal && (
                        <button
                          onClick={() => {
                            onOpenGitHubModal();
                            setUserDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 rounded-md transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                          <span>GitHub Connector</span>
                        </button>
                      )}
                    </div>

                    {/* Logout */}
                    <div className="p-1">
                      <button
                        onClick={() => {
                          setUserDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer flex items-center gap-2 font-medium"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign out of AfyaCare</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ============================================================ */}
      {/* 2. BODY LAYOUT: LEFT SIDEBAR + MAIN CONTENT AREA */}
      {/* ============================================================ */}
      <div className="flex-1 flex w-full">
        {/* DESKTOP SIDEBAR (Requirement 4) */}
        <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-slate-200 shrink-0">
          <div className="p-4 flex-1 overflow-y-auto space-y-6">
            {navSections.map((section, idx) => (
              <div key={idx} className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono px-3 block">
                  {section.title}
                </span>
                <div className="space-y-0.5">
                  {section.items.map((item) => {
                    const isActive = checkIsActive(item.id, activeTab);

                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left ${
                          isActive
                            ? 'bg-slate-900 text-white shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className={isActive ? 'text-white' : 'text-slate-500'}>
                            {item.icon}
                          </span>
                          <span>{item.label}</span>
                        </div>
                        {item.badge && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Sidebar Footer: Clean Status Indicator */}
          <div className="p-3 border-t border-slate-100 bg-slate-50/70 text-xs text-slate-500 flex items-center justify-between">
            <span className="text-[11px] font-mono flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>RP Digital Gateway</span>
            </span>
            <span className="text-[10px] font-bold text-slate-400">99.9% Up</span>
          </div>
        </aside>

        {/* MOBILE SIDEBAR DRAWER */}
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col justify-between p-4 z-10 overflow-y-auto">
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-bold text-sm flex items-center justify-center">
                      A
                    </div>
                    <span className="font-bold text-sm text-slate-900">AfyaCare Navigation</span>
                  </div>
                  <button
                    onClick={() => setMobileSidebarOpen(false)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                    aria-label="Close navigation menu"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Mobile & Tablet Search Input (replaces header search on <md viewports) */}
                <form
                  onSubmit={(e) => {
                    handleSearchSubmit(e);
                    setMobileSidebarOpen(false);
                  }}
                  noValidate
                  className="relative md:hidden"
                >
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder={searchPlaceholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-800"
                  />
                </form>

                {/* Mobile Drawer Active Profile Card */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {currentUser?.name?.[0] || 'U'}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-slate-900 truncate">
                          {currentUser?.name}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono truncate">
                          {currentUser?.email}
                        </div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200 shrink-0 max-w-[140px] truncate" title={authoritativeRoleBadge}>
                      {authoritativeRoleBadge}
                    </span>
                  </div>

                  <div className="text-[10px] text-slate-500 font-medium truncate pt-1 border-t border-slate-200/60">
                    Facility: {impersonatedTenant ? impersonatedTenant.name : activePharmacy?.name || 'Central Chemist'}
                  </div>

                  {onOpenUserProfileModal && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSidebarOpen(false);
                        onOpenUserProfileModal();
                      }}
                      className="w-full min-h-[40px] py-2 px-2.5 text-xs font-semibold bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                    >
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>View Profile &amp; Clearance</span>
                    </button>
                  )}
                </div>

                {navSections.map((section, idx) => (
                  <div key={idx} className="space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono px-2 block">
                      {section.title}
                    </span>
                    <div className="space-y-1">
                      {section.items.map((item) => {
                        const isActive = checkIsActive(item.id, activeTab);
                        return (
                          <button
                            key={item.id}
                            onClick={() => handleNavClick(item.id)}
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left min-h-[44px] ${
                              isActive
                                ? 'bg-slate-900 text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              {item.icon}
                              <span>{item.label}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100">
                <button
                  onClick={onLogout}
                  className="w-full py-2.5 text-xs text-rose-600 font-semibold flex items-center justify-center gap-2 rounded-lg hover:bg-rose-50"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MAIN WORKSPACE AREA */}
        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 overflow-x-clip">
          {accessDeniedBanner && (
            <div className="mb-5 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-rose-900">
              <div className="flex items-center gap-2.5 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{accessDeniedBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setAccessDeniedBanner(null)}
                className="p-1 text-rose-600 hover:text-rose-900 rounded cursor-pointer"
                aria-label="Dismiss access denied alert"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <RoleNotificationBanner
            currentRole={currentRole}
            isCentreWorkspace={isCentreWorkspace}
            popupAlerts={popupAlerts}
            unreadTicketsCount={unreadTicketsCount}
            paidTicketsCount={paidTicketsCount}
            onAcknowledge={acknowledgeStreamNotification}
            onDismiss={dismissStreamNotification}
            onAction={handleNotificationAction}
            onNavigateTab={(tab) => handleNavClick(tab)}
          />
          {currentUser?.must_change_password && onOpenFirstLoginModal && (
            <div className="mb-5 p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 shadow-xs animate-in fade-in duration-200">
              <div className="flex items-start sm:items-center gap-2.5">
                <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-bold shrink-0 text-[10px] uppercase font-mono border border-amber-300">
                  1st Login
                </span>
                <span className="leading-snug">
                  <strong>Security Requirement:</strong> Welcome <strong>{currentUser.name}</strong> ({authoritativeRoleBadge})! A temporary password is currently in effect. Please update your personal confidential password before continuing clinical or pharmacy operations.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenFirstLoginModal}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg transition-colors cursor-pointer shrink-0 text-[11px] flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span>Update Password Now</span>
              </button>
            </div>
          )}
          {/* SuperAdmin Approval Congratulations Notification for Pharmacy Admin (User Requirement) */}
          {activePharmacy &&
            ((activePharmacy as any).approval_status === 'approved' || (activePharmacy as any).approved_at) &&
            !activePharmacy.congratulations_dismissed &&
            currentRole === 'admin' &&
            showCongratulationsBanner && (
              <div className="mb-5 p-4 bg-gradient-to-r from-emerald-500/10 via-emerald-500/15 to-teal-500/10 border-2 border-emerald-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-950 shadow-xs animate-in fade-in duration-300">
                <div className="flex items-start sm:items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 ring-4 ring-emerald-50">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-emerald-950">
                        🎉 Congratulations! {activePharmacy.name} is Officially Approved &amp; Live!
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-bold uppercase">
                        Facility Active
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5 leading-snug">
                      Your pharmacy registration and payment confirmation details have been reviewed and approved by AfyaConnect SuperAdmin. Your pharmacy administrator account is fully active and ready to dispense.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDismissCongratulations}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-colors cursor-pointer shrink-0 text-xs shadow-xs"
                >
                  Acknowledge &amp; Dismiss
                </button>
              </div>
            )}
          {children}
        </main>
      </div>

      {/* Global Modals Mounted from Shell */}
      <NotificationDrawer
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        role={currentRole}
        onNavigate={handleNavClick}
      />

      <HelpGuideModal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        role={currentRole}
        onNavigateTab={handleNavClick}
      />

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
    </div>
  );
};
