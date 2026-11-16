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
  const [publicFacilities, setPublicFacilities] = useState<any[]>([]);
  const [discoverFilter, setDiscoverFilter] = useState<'all' | 'pharmacy' | 'professional_centre'>('all');
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [selectedCentreId, setSelectedCentreId] = useState<string | undefined>(undefined);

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

  const loadCustomerProfile = async () => {
    try {
      const [res, notifs] = await Promise.all([
        api.getCustomerProfile(currentUser.id).catch(() => null),
        api.getCustomerNotifications(currentUser.id).catch(() => []),
      ]);

      if (res && res.profile) {
        setCustomer(res.profile);
        if (res.profile.preferred_pharmacy_id) {
          const matched = allPharmacies.find((p) => p.id === res.profile.preferred_pharmacy_id);
          if (matched) setSelectedPharmacy(matched);
        }
      }
      const unread = notifs.filter((n: any) => !(n.is_read ?? n.read ?? false)).length;
      setUnreadNotificationsCount(unread);
    } catch (err) {
      console.error('Failed to load customer profile:', err);
    }
  };

  const navItems = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'discover', label: 'Discover', icon: <Search className="w-4 h-4" /> },
    { id: 'pharmacies', label: 'Pharmacies', icon: <MapPin className="w-4 h-4" /> },
    { id: 'consultations', label: 'Professionals', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'order-medicine', label: 'Order Medicine', icon: <Pill className="w-4 h-4" /> },
    { id: 'prescriptions', label: 'My Prescriptions', icon: <Upload className="w-4 h-4" /> },
    { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-4 h-4" /> },
    { id: 'my-consultations', label: 'My Consultations', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'orders', label: 'My Orders', icon: <Package className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'records', label: 'Health Records', icon: <FileText className="w-4 h-4" /> },
    { id: 'vitals', label: 'Vitals', icon: <Activity className="w-4 h-4" /> },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: <Bell className="w-4 h-4" />,
      badge: unreadNotificationsCount > 0 ? String(unreadNotificationsCount) : undefined,
    },
    { id: 'profile', label: 'My Profile', icon: <User className="w-4 h-4" /> },
    { id: 'help', label: 'Help', icon: <HelpCircle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Header Bar */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div
              onClick={() => navigateCustomer('home')}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white text-base shadow-xs">
                A
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 tracking-tight text-base">AFYACONNECT CUSTOMER PORTAL</span>
                </div>
                <p className="text-[11px] text-slate-500 hidden sm:block">Discover · Book · Consult · Pay · Follow Up</p>
              </div>
            </div>
          </div>

          {/* Quick Actions & Profile menu */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigateCustomer('prescriptions', { rxMode: 'upload' })}
              className="hidden sm:flex items-center gap-1.5 py-1.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-600" />
              <span>Upload Rx</span>
            </button>

            {/* Notifications Bell */}
            <button
              onClick={() => navigateCustomer('notifications')}
              className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 relative cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-emerald-600 text-white font-bold text-[10px] flex items-center justify-center">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Patient Profile Pill & Logout */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <button
                onClick={() => navigateCustomer('profile')}
                className="flex items-center gap-2 p-1 rounded-lg hover:bg-slate-100 text-left cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs">
                  {(customer?.full_name || currentUser.name || 'P')[0]}
                </div>
                <div className="hidden md:block">
                  <div className="text-xs font-bold text-slate-900 leading-tight">
                    {customer?.full_name || currentUser.name}
                  </div>
                  <div className="text-[10px] font-mono text-emerald-700">
                    {customer?.customer_id || 'AFYA-PT-001'}
                  </div>
                </div>
              </button>

              <button
                onClick={onLogout}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Sign Out of Customer Portal"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop 13-Tab Navigation Bar */}
        <div className="hidden lg:block bg-slate-900 border-t border-slate-800 overflow-x-auto scrollbar-none">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 py-1 text-xs">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() =>
                    item.id === 'prescriptions'
                      ? navigateCustomer('prescriptions', { rxMode: 'history' })
                      : navigateCustomer(item.id)
                  }
                  className={`py-2 px-3 rounded-lg font-medium whitespace-nowrap transition-colors flex items-center gap-2 cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white font-bold shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="px-1.5 py-0.2 rounded-full font-bold text-[10px] bg-emerald-400 text-slate-950">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 text-white w-72 h-full p-5 space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-bold text-sm">Customer Navigation</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.id === 'prescriptions') {
                      navigateCustomer('prescriptions', { rxMode: 'history' });
                    } else {
                      navigateCustomer(item.id);
                    }
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-between text-left transition-colors cursor-pointer ${
                    activeTab === item.id ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="px-1.5 py-0.2 rounded-full font-bold text-[10px] bg-emerald-400 text-slate-950">
                      {item.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-800">
              <button
                onClick={onLogout}
                className="w-full py-2.5 px-3 rounded-xl text-xs font-bold text-rose-400 hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out of Patient Portal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Page Body */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1">
        {activeTab === 'home' && (
          <CustomerHomeView
            customer={customer}
            currentUser={currentUser}
            onNavigate={navigateCustomer}
            onSelectPharmacy={setSelectedPharmacy}
          />
        )}

        {activeTab === 'discover' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Discover Verified Pharmacies &amp; Professional Centres
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Browse approved AfyaConnect healthcare facilities for dispensing, delivery, and specialist physical or virtual consultations.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
                {(['all', 'pharmacy', 'professional_centre'] as const).map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setDiscoverFilter(ft)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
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
                          <div className="text-xs text-slate-500 tabular-nums">
                            {fac.verified_professionals_count || 0} verified practitioners · {fac.services_count || 0} clinical services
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
  );
};
