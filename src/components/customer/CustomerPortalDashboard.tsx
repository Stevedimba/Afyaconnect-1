import React, { useState, useEffect } from 'react';
import {
  HeartPulse,
  Home,
  MapPin,
  Pill,
  Upload,
  Stethoscope,
  FileText,
  Activity,
  Calendar,
  Package,
  CreditCard,
  Bell,
  User,
  HelpCircle,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Search,
  Building2,
} from 'lucide-react';
import {
  CustomerProfile,
  PharmacyTenant,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { supabase, hydrateSupabaseFromServerConfig } from '../../services/supabaseClient';
import { CustomerHomeView } from './CustomerHomeView';
import { CustomerPharmacyDiscoveryView } from './CustomerPharmacyDiscoveryView';
import { CustomerOtcOrderingView } from './CustomerOtcOrderingView';
import { CustomerPrescriptionUploadView } from './CustomerPrescriptionUploadView';
import { CustomerConsultationView } from './CustomerConsultationView';
import { CustomerHealthRecordsView } from './CustomerHealthRecordsView';
import { CustomerVitalsView } from './CustomerVitalsView';
import { CustomerAppointmentsView } from './CustomerAppointmentsView';
import { CustomerOrdersView } from './CustomerOrdersView';
import { CustomerPaymentsView } from './CustomerPaymentsView';
import { CustomerNotificationsView } from './CustomerNotificationsView';
import { CustomerProfileView } from './CustomerProfileView';
import { CustomerHelpView } from './CustomerHelpView';
import { CustomerClinicalDocumentsView } from './CustomerClinicalDocumentsView';

export interface CustomerNavOptions {
  rxMode?: 'upload' | 'history';
  ticketId?: string;
  orderId?: string;
}

interface CustomerPortalDashboardProps {
  currentUser: UserSession;
  allPharmacies: PharmacyTenant[];
  onLogout: () => void;
  initialTab?: string;
}

export const CustomerPortalDashboard: React.FC<CustomerPortalDashboardProps> = ({
  currentUser,
  allPharmacies,
  onLogout,
  initialTab = 'home',
}) => {
  const readInitialNavFromUrl = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlTab = params.get('tab');
      const urlView = params.get('view') as 'upload' | 'history' | null;
      const urlTicket = params.get('ticketId') || undefined;
      const urlOrder = params.get('orderId') || undefined;
      return {
        tab: urlTab || sessionStorage.getItem('afya_cust_tab') || initialTab,
        rxMode: (urlView || (urlTicket ? 'history' : (sessionStorage.getItem('afya_cust_rx_mode') as any)) || 'upload') as 'upload' | 'history',
        ticketId: urlTicket || sessionStorage.getItem('afya_cust_ticket_id') || undefined,
        orderId: urlOrder || sessionStorage.getItem('afya_cust_order_id') || undefined,
      };
    } catch {
      return { tab: initialTab, rxMode: 'upload' as const, ticketId: undefined, orderId: undefined };
    }
  };

  const initialNav = readInitialNavFromUrl();
  const [activeTab, setActiveTab] = useState<string>(initialNav.tab);
  const [rxMode, setRxMode] = useState<'upload' | 'history'>(initialNav.rxMode);
  const [targetTicketId, setTargetTicketId] = useState<string | undefined>(initialNav.ticketId);
  const [targetOrderId, setTargetOrderId] = useState<string | undefined>(initialNav.orderId);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [selectedPharmacy, setSelectedPharmacy] = useState<PharmacyTenant | null>(
    allPharmacies[0] || null
  );
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('afya_cust_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [hoveredTooltip, setHoveredTooltip] = useState<{ label: string; badge?: string; top: number } | null>(null);
  const [publicFacilities, setPublicFacilities] = useState<any[]>([]);
  const [discoverFilter, setDiscoverFilter] = useState<'all' | 'pharmacy' | 'professional_centre'>('all');
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [selectedCentreId, setSelectedCentreId] = useState<string | undefined>(undefined);

  const toggleSidebarCollapsed = () => {
    setHoveredTooltip(null);
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('afya_cust_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  const navigateCustomer = (tabId: string, options?: CustomerNavOptions) => {
    setActiveTab(tabId);
    sessionStorage.setItem('afya_cust_tab', tabId);

    let nextRxMode = rxMode;
    let nextTicketId = targetTicketId;
    let nextOrderId = targetOrderId;

    if (tabId === 'prescriptions') {
      nextRxMode = options?.rxMode || (options?.ticketId ? 'history' : 'upload');
      nextTicketId = options?.ticketId;
      setRxMode(nextRxMode);
      setTargetTicketId(nextTicketId);
      sessionStorage.setItem('afya_cust_rx_mode', nextRxMode);
      if (nextTicketId) {
        sessionStorage.setItem('afya_cust_ticket_id', nextTicketId);
      } else {
        sessionStorage.removeItem('afya_cust_ticket_id');
      }
    } else if (tabId === 'orders') {
      nextOrderId = options?.orderId;
      setTargetOrderId(nextOrderId);
      if (nextOrderId) {
        sessionStorage.setItem('afya_cust_order_id', nextOrderId);
      } else {
        sessionStorage.removeItem('afya_cust_order_id');
      }
    }

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tabId);
      if (tabId === 'prescriptions') {
        url.searchParams.set('view', nextRxMode);
        if (nextTicketId) url.searchParams.set('ticketId', nextTicketId);
        else url.searchParams.delete('ticketId');
        url.searchParams.delete('orderId');
      } else if (tabId === 'orders') {
        if (nextOrderId) url.searchParams.set('orderId', nextOrderId);
        else url.searchParams.delete('orderId');
        url.searchParams.delete('view');
        url.searchParams.delete('ticketId');
      } else {
        url.searchParams.delete('view');
        url.searchParams.delete('ticketId');
        url.searchParams.delete('orderId');
      }
      window.history.pushState({ tabId, options }, '', url.toString());
    } catch {
      // ignore URL update error
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const restored = readInitialNavFromUrl();
      setActiveTab(restored.tab);
      setRxMode(restored.rxMode);
      setTargetTicketId(restored.ticketId);
      setTargetOrderId(restored.orderId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    loadCustomerProfile();
    api.getPublicFacilities().then((res) => setPublicFacilities(res.facilities || [])).catch(() => {});
  }, [currentUser.id]);

  useEffect(() => {
    if (allPharmacies.length === 0) return;
    setSelectedPharmacy((prev) => {
      if (prev) return prev;
      return (
        (customer?.preferred_pharmacy_id && allPharmacies.find((p) => p.id === customer.preferred_pharmacy_id)) ||
        allPharmacies.find(
          (p) =>
            (p.facility_type || 'pharmacy') !== 'professional_centre' &&
            String(p.status || '').toLowerCase() === 'active'
        ) ||
        allPharmacies[0] ||
        null
      );
    });
  }, [allPharmacies, customer?.preferred_pharmacy_id]);

  const loadCustomerProfile = async () => {
    try {
      const sbStatus = await hydrateSupabaseFromServerConfig();
      let directProfileRow: Record<string, any> | null = null;
      if (sbStatus.configured && supabase) {
        const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        let targetId = sessionData?.session?.user?.id;
        if (!targetId) {
          const { data: authData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
          targetId = authData?.user?.id || currentUser.id;
        }
        if (targetId && /^[0-9a-f-]{36}$/i.test(targetId)) {
          const { data: row } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', targetId)
            .maybeSingle();
          if (row) directProfileRow = row;
        }
      }

      const [res, notifs] = await Promise.all([
        directProfileRow || sbStatus.configured
          ? Promise.resolve(null)
          : api.getCustomerProfile(currentUser.id).catch(() => null),
        api.getCustomerNotifications(currentUser.id).catch(() => []),
      ]);

      const effectiveRow = directProfileRow || (res as any)?.supabase_profile;
      const baseProfile = res?.profile || null;
      if (effectiveRow) {
        const fullName =
          [effectiveRow.first_name, effectiveRow.last_name].filter(Boolean).join(' ').trim() ||
          effectiveRow.full_name ||
          baseProfile?.full_name ||
          currentUser.name;
        const rawDob = effectiveRow.date_of_birth || effectiveRow.dob || baseProfile?.dob || '1990-01-01';
        const mapped: CustomerProfile = {
          ...(baseProfile || ({} as CustomerProfile)),
          id: String(effectiveRow.id),
          user_id: String(effectiveRow.id),
          name: fullName,
          full_name: fullName,
          phone: effectiveRow.phone ?? baseProfile?.phone ?? currentUser.phone ?? '',
          email: effectiveRow.email ?? baseProfile?.email ?? currentUser.email ?? '',
          dob: typeof rawDob === 'string' && rawDob.length >= 10 ? rawDob.slice(0, 10) : '1990-01-01',
          gender: (effectiveRow.gender || baseProfile?.gender || 'male') as CustomerProfile['gender'],
          national_id: effectiveRow.national_id ?? baseProfile?.national_id,
          county: effectiveRow.county ?? baseProfile?.county ?? '',
          town: effectiveRow.town ?? baseProfile?.town ?? baseProfile?.town_estate ?? '',
          town_estate: effectiveRow.town ?? baseProfile?.town_estate ?? '',
          emergency_contact_name: effectiveRow.emergency_contact_name ?? baseProfile?.emergency_contact_name ?? '',
          emergency_contact_phone: effectiveRow.emergency_contact_phone ?? baseProfile?.emergency_contact_phone ?? '',
          emergency_contact: {
            name: effectiveRow.emergency_contact_name ?? baseProfile?.emergency_contact?.name ?? '',
            phone: effectiveRow.emergency_contact_phone ?? baseProfile?.emergency_contact?.phone ?? '',
            relationship: baseProfile?.emergency_contact?.relationship ?? '',
          },
          allergies: baseProfile?.allergies || [],
          existing_conditions: baseProfile?.existing_conditions || [],
          chronic_conditions: baseProfile?.chronic_conditions || [],
          current_medications: baseProfile?.current_medications || [],
          medical_history: baseProfile?.medical_history || '',
          created_at: effectiveRow.created_at || baseProfile?.created_at || new Date().toISOString(),
          updated_at: effectiveRow.updated_at || baseProfile?.updated_at || new Date().toISOString(),
        };
        setCustomer(mapped);
        if (mapped.preferred_pharmacy_id) {
          const matched = allPharmacies.find((p) => p.id === mapped.preferred_pharmacy_id);
          if (matched) setSelectedPharmacy(matched);
        }
      } else if (baseProfile) {
        setCustomer(baseProfile);
        if (baseProfile.preferred_pharmacy_id) {
          const matched = allPharmacies.find((p) => p.id === baseProfile.preferred_pharmacy_id);
          if (matched) setSelectedPharmacy(matched);
        }
      }
      const unread = notifs.filter((n: any) => !(n.is_read ?? n.read ?? false)).length;
      setUnreadNotificationsCount(unread);
    } catch (err) {
      console.error('Failed to load customer profile:', err);
    }
  };

  const navSections: Array<{
    title: string;
    items: Array<{ id: string; label: string; icon: React.ReactNode; badge?: string }>;
  }> = [
    {
      title: 'MAIN',
      items: [
        { id: 'home', label: 'Home', icon: <Home className="w-4 h-4 shrink-0" /> },
        { id: 'discover', label: 'Discover', icon: <Search className="w-4 h-4 shrink-0" /> },
        { id: 'pharmacies', label: 'Pharmacies', icon: <MapPin className="w-4 h-4 shrink-0" /> },
        { id: 'consultations', label: 'Professionals', icon: <Stethoscope className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      title: 'HEALTHCARE SERVICES',
      items: [
        { id: 'order-medicine', label: 'Order Medicine', icon: <Pill className="w-4 h-4 shrink-0" /> },
        { id: 'clinical_documents', label: 'My Clinical Documents', icon: <FileText className="w-4 h-4 shrink-0" /> },
        { id: 'prescriptions', label: 'My Prescriptions', icon: <Upload className="w-4 h-4 shrink-0" /> },
        { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-4 h-4 shrink-0" /> },
        { id: 'my-consultations', label: 'My Consultations', icon: <Stethoscope className="w-4 h-4 shrink-0" /> },
        { id: 'orders', label: 'My Orders', icon: <Package className="w-4 h-4 shrink-0" /> },
        { id: 'records', label: 'Health Records', icon: <FileText className="w-4 h-4 shrink-0" /> },
        { id: 'vitals', label: 'Vitals', icon: <Activity className="w-4 h-4 shrink-0" /> },
      ],
    },
    {
      title: 'ACCOUNT',
      items: [
        { id: 'payments', label: 'Payments & Wallet', icon: <CreditCard className="w-4 h-4 shrink-0" /> },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: <Bell className="w-4 h-4 shrink-0" />,
          badge: unreadNotificationsCount > 0 ? String(unreadNotificationsCount) : undefined,
        },
        { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4 shrink-0" /> },
        { id: 'help', label: 'Help & Support', icon: <HelpCircle className="w-4 h-4 shrink-0" /> },
      ],
    },
  ];

  const handleNavSelect = (itemId: string) => {
    if (itemId === 'prescriptions') {
      navigateCustomer('prescriptions', { rxMode: 'history' });
    } else {
      navigateCustomer(itemId);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col overflow-x-clip">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 h-14 sm:h-16 shrink-0">
        <div className="w-full px-3 sm:px-6 h-full flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              aria-label="Toggle navigation drawer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div
              onClick={() => navigateCustomer('home')}
              className="flex items-center gap-2.5 cursor-pointer min-w-0"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white text-base shrink-0">
                A
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 tracking-tight text-sm sm:text-base truncate">
                    AFYACONNECT CUSTOMER PORTAL
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                  Discover · Book · Consult · Pay · Follow Up
                </p>
              </div>
            </div>
          </div>

          {/* Quick Actions & Profile menu */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigateCustomer('prescriptions', { rxMode: 'upload' })}
              className="flex items-center gap-1.5 min-h-[38px] sm:min-h-0 py-2 px-2.5 sm:px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Upload Prescription</span>
              <span className="sm:hidden">Upload Rx</span>
            </button>

            {/* Notifications Bell */}
            <button
              type="button"
              onClick={() => navigateCustomer('notifications')}
              className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:p-2 flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 relative cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white font-bold text-[10px] tabular-nums flex items-center justify-center">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Patient Profile & Logout */}
            <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => navigateCustomer('profile')}
                className="flex items-center gap-2 p-1 rounded-lg hover:bg-slate-100 text-left cursor-pointer min-h-[40px] sm:min-h-0"
              >
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs shrink-0">
                  {(customer?.full_name || currentUser.name || 'P')[0]}
                </div>
                <div className="hidden lg:block">
                  <div className="text-xs font-bold text-slate-900 leading-tight whitespace-nowrap">
                    {customer?.full_name || currentUser.name}
                  </div>
                  <div className="text-[10px] font-mono text-emerald-700 whitespace-nowrap">
                    {customer?.customer_id || 'Patient Account'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 sm:p-2 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Sign Out of Customer Portal"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Navigation Drawer (< md) */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 bg-slate-900 text-white w-72 max-w-[85vw] h-full flex flex-col border-r border-slate-800">
            <div className="flex items-center justify-between px-4 h-16 border-b border-slate-800 shrink-0">
              <div>
                <span className="font-bold text-sm text-white block">AfyaConnect</span>
                <span className="text-[10px] text-slate-400 font-mono">
                  {customer?.customer_id || 'Customer Portal'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-5">
              {navSections.map((section) => (
                <div key={section.title} className="space-y-1">
                  <div className="px-3 text-[10px] font-bold tracking-wider uppercase text-slate-500">
                    {section.title}
                  </div>
                  {section.items.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          handleNavSelect(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full py-2.5 px-3 rounded-lg text-xs font-medium flex items-center justify-between text-left transition-colors cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge && (
                          <span className="px-1.5 py-0.5 rounded-md font-bold text-[10px] tabular-nums bg-emerald-400 text-slate-950">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="p-3 border-t border-slate-800 shrink-0">
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2.5 px-3 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop & Tablet Sidebar + Dynamic Content Workspace */}
      <div className="flex flex-1 min-w-0">
        {/* Fixed Left Vertical Sidebar (Tablet & Desktop: md+) */}
        <aside
          className={`hidden md:flex flex-col shrink-0 bg-slate-900 text-slate-200 border-r border-slate-800 sticky top-14 sm:top-16 h-[calc(100vh-3.5rem)] sm:h-[calc(100vh-4rem)] transition-all duration-200 z-30 ${
            sidebarCollapsed ? 'w-[72px]' : 'w-64'
          }`}
        >
          {/* Collapse / Expand Control */}
          <div
            className={`flex items-center border-b border-slate-800 px-3 py-2.5 shrink-0 ${
              sidebarCollapsed ? 'justify-center' : 'justify-between'
            }`}
          >
            {!sidebarCollapsed && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                Patient Navigation
              </span>
            )}
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          {/* Grouped Vertical Navigation */}
          <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2.5 space-y-5">
            {navSections.map((section) => (
              <div key={section.title} className="space-y-1">
                {!sidebarCollapsed ? (
                  <div className="px-2.5 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-500 whitespace-nowrap">
                    {section.title}
                  </div>
                ) : (
                  <div className="border-t border-slate-800 my-1.5 mx-2" />
                )}

                {section.items.map((item) => {
                  const isActive = activeTab === item.id;
                  return (
                    <div key={item.id} className="relative">
                      <button
                        type="button"
                        title={sidebarCollapsed ? item.label : undefined}
                        aria-label={item.label}
                        onClick={() => handleNavSelect(item.id)}
                        onMouseEnter={(e) => {
                          if (!sidebarCollapsed) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          setHoveredTooltip({
                            label: item.label,
                            badge: item.badge,
                            top: rect.top + rect.height / 2,
                          });
                        }}
                        onMouseLeave={() => setHoveredTooltip(null)}
                        onFocus={(e) => {
                          if (!sidebarCollapsed) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          setHoveredTooltip({
                            label: item.label,
                            badge: item.badge,
                            top: rect.top + rect.height / 2,
                          });
                        }}
                        onBlur={() => setHoveredTooltip(null)}
                        className={`w-full py-2 px-2.5 rounded-lg text-xs font-medium flex items-center transition-colors cursor-pointer whitespace-nowrap ${
                          sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
                        } ${
                          isActive
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        <span className={`flex items-center min-w-0 ${sidebarCollapsed ? '' : 'gap-2.5'}`}>
                          {item.icon}
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!sidebarCollapsed && item.badge && (
                          <span className="px-1.5 py-0.5 rounded-md font-bold text-[10px] tabular-nums bg-emerald-400 text-slate-950 shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Fixed Tooltip Portal for Collapsed Sidebar (never clipped by overflow-y-auto) */}
          {sidebarCollapsed && hoveredTooltip && (
            <div
              role="tooltip"
              style={{ top: `${hoveredTooltip.top}px` }}
              className="pointer-events-none fixed left-[78px] -translate-y-1/2 z-50 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs font-medium whitespace-nowrap shadow-lg"
            >
              {hoveredTooltip.label}
              {hoveredTooltip.badge ? ` (${hoveredTooltip.badge})` : ''}
            </div>
          )}

          {/* Bottom Account Summary & Sign Out */}
          <div className="border-t border-slate-800 p-2.5 shrink-0">
            <button
              type="button"
              onClick={onLogout}
              title={sidebarCollapsed ? 'Sign Out' : undefined}
              className={`w-full py-2 px-2.5 rounded-lg text-xs font-semibold text-rose-400 hover:bg-rose-950/40 flex items-center transition-colors cursor-pointer whitespace-nowrap ${
                sidebarCollapsed ? 'justify-center' : 'gap-2.5'
              }`}
            >
              <LogOut className="w-4 h-4 shrink-0" />
              {!sidebarCollapsed && <span>Sign Out</span>}
            </button>
          </div>
        </aside>

        {/* Right Content + Footer Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Main Page Body */}
          <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 flex-1 min-w-0">
        {activeTab === 'home' && (
          <CustomerHomeView
            customer={customer}
            currentUser={currentUser}
            onNavigate={navigateCustomer}
            onSelectPharmacy={setSelectedPharmacy}
          />
        )}

        {activeTab === 'discover' && (
          <div className="space-y-5 sm:space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  Discover Verified Pharmacies &amp; Professional Centres
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Browse approved AfyaConnect healthcare facilities for dispensing, delivery, and specialist physical or virtual consultations.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar max-w-full shrink-0">
                {(['all', 'pharmacy', 'professional_centre'] as const).map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setDiscoverFilter(ft)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                      discoverFilter === ft ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    {ft === 'all' ? 'All Facilities' : ft === 'pharmacy' ? 'Pharmacies' : 'Professional Centres'}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={discoverSearch}
                  onChange={(e) => setDiscoverSearch(e.target.value)}
                  placeholder="Search by facility name, county, or address..."
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {publicFacilities
                .filter((f) => {
                  const ft = f.facility_type || 'pharmacy';
                  if (discoverFilter !== 'all' && ft !== discoverFilter) return false;
                  if (discoverSearch.trim()) {
                    const q = discoverSearch.toLowerCase();
                    return (
                      f.name.toLowerCase().includes(q) ||
                      (f.county || '').toLowerCase().includes(q) ||
                      (f.address || '').toLowerCase().includes(q)
                    );
                  }
                  return true;
                })
                .map((fac) => {
                  const isCentre = fac.facility_type === 'professional_centre';
                  return (
                    <div
                      key={fac.id}
                      className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            {isCentre
                              ? `Professional Centre (${fac.practice_mode === 'individual' ? 'Individual' : 'Multi-Professional'})`
                              : 'Pharmacy Facility'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{fac.county || 'Nairobi'}</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">{fac.name}</h3>
                        <p className="text-xs text-slate-600">{fac.address}</p>
                        {isCentre ? (
                          <div className="space-y-1.5">
                            <div className="text-xs text-slate-500 tabular-nums">
                              {fac.verified_professionals_count || 0} verified practitioners · {fac.services_count || 0} clinical services
                            </div>
                            {fac.clinical_director_name && (
                              <div className="text-[11px] text-slate-600">
                                Clinical Director: <span className="font-semibold text-slate-800">{fac.clinical_director_name}</span>
                              </div>
                            )}
                            {Array.isArray(fac.specialties_summary) && fac.specialties_summary.length > 0 && (
                              <div className="text-[11px] text-emerald-800 font-medium">
                                Disciplines: {fac.specialties_summary.join(' · ')}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500 tabular-nums">
                            {fac.delivery_available ? `Delivery KES ${fac.delivery_fee || 150}` : 'In-store Pickup'} · {fac.is_24_hours ? '24 Hours' : 'Day Hours'}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2 pt-2 border-t border-slate-100">
                        {isCentre ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCentreId(fac.id);
                              setActiveTab('consultations');
                            }}
                            className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            View Professionals &amp; Book
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPharmacy(fac);
                                navigateCustomer('order-medicine');
                              }}
                              className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Order OTC
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPharmacy(fac);
                                navigateCustomer('prescriptions', { rxMode: 'upload' });
                              }}
                              className="flex-1 py-2 px-3 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
                            >
                              Upload Rx
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {activeTab === 'pharmacies' && (
          <CustomerPharmacyDiscoveryView
            customer={customer}
            onSelectPharmacy={setSelectedPharmacy}
            onNavigate={(tab) =>
              tab === 'prescriptions'
                ? navigateCustomer('prescriptions', { rxMode: 'upload' })
                : navigateCustomer(tab)
            }
          />
        )}

        {activeTab === 'order-medicine' && (
          <CustomerOtcOrderingView
            customer={customer}
            currentUser={currentUser}
            selectedPharmacy={selectedPharmacy}
            allPharmacies={allPharmacies}
            onSelectPharmacy={setSelectedPharmacy}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'clinical_documents' && (
          <CustomerClinicalDocumentsView
            customerId={currentUser.id}
            customerName={customer?.full_name || currentUser.name}
            onBookFollowUpConsultation={() => navigateCustomer('consultations')}
          />
        )}

        {activeTab === 'prescriptions' && (
          <CustomerPrescriptionUploadView
            customer={customer}
            currentUser={currentUser}
            allPharmacies={allPharmacies}
            selectedPharmacy={selectedPharmacy}
            initialMode={rxMode}
            targetTicketId={targetTicketId}
            onNavigate={navigateCustomer}
          />
        )}

        {(activeTab === 'consultations' || activeTab === 'my-consultations') && (
          <CustomerConsultationView
            customer={customer}
            currentUser={currentUser}
            onNavigate={(tab) => {
              if (tab !== 'consultations') setSelectedCentreId(undefined);
              navigateCustomer(tab);
            }}
            initialView={activeTab === 'my-consultations' ? 'sessions' : 'directory'}
            initialFacilityId={activeTab === 'consultations' ? selectedCentreId : undefined}
          />
        )}

        {activeTab === 'records' && (
          <CustomerHealthRecordsView
            customer={customer}
            currentUser={currentUser}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'vitals' && (
          <CustomerVitalsView
            customer={customer}
            currentUser={currentUser}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'appointments' && (
          <CustomerAppointmentsView
            currentUser={currentUser}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'orders' && (
          <CustomerOrdersView
            currentUser={currentUser}
            allPharmacies={allPharmacies}
            targetOrderId={targetOrderId}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'payments' && (
          <CustomerPaymentsView
            currentUser={currentUser}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'notifications' && (
          <CustomerNotificationsView
            currentUser={currentUser}
            onNavigate={navigateCustomer}
          />
        )}

        {activeTab === 'profile' && (
          <CustomerProfileView
            customer={customer}
            currentUser={currentUser}
            allPharmacies={allPharmacies}
            onProfileUpdated={setCustomer}
          />
        )}

        {activeTab === 'help' && (
          <CustomerHelpView />
        )}
      </main>

      {/* Customer Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Built with Kenya healthcare privacy and regulatory requirements in mind.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/privacy-policy');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-cyan-700 hover:underline font-medium"
            >
              Privacy Policy
            </a>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/terms-of-service');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-cyan-700 hover:underline font-medium"
            >
              Terms of Service
            </a>
            <a
              href="/return-refund-policy"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/return-refund-policy');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-cyan-700 hover:underline font-medium"
            >
              Return &amp; Refund Policy
            </a>
          </div>
        </div>
      </footer>
        </div>
      </div>
    </div>
  );
};
