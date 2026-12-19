import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { LoginScreen } from './components/auth/LoginScreen';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Role, PharmacyTenant, PatientRecord, UserSession, LegalDocumentSlug } from './types';
import { api, getSession, setSession, getCurrentFacility } from './services/api';
import { supabase } from './services/supabaseClient';
import { isCentreStaffRole } from './data/defaultCentreRbac';
import { formatAuthoritativeRoleBadge, isCentreTabAllowedForRole } from './utils/identityDisplay';
import { CentreRbacProvider } from './context/CentreRbacContext';
import { SkeletonPage } from './components/common/SkeletonLoader';
import { GlobalFormToastHost } from './components/common/FormError';
import { emitAppToast, sanitizeFriendlyErrorMessage } from './hooks/useCreateForm';

const AppShell = lazy(() =>
  import('./components/layout/AppShell').then((m) => ({ default: m.AppShell }))
);
const IdorSecurityTester = lazy(() =>
  import('./components/security/IdorSecurityTester').then((m) => ({ default: m.IdorSecurityTester }))
);
const GitHubConnectorModal = lazy(() =>
  import('./components/github/GitHubConnectorModal').then((m) => ({ default: m.GitHubConnectorModal }))
);
const SuperAdminDashboard = lazy(() =>
  import('./components/superadmin/SuperAdminDashboard').then((m) => ({ default: m.SuperAdminDashboard }))
);
const ClinicalPharmacistWorkspace = lazy(() =>
  import('./components/pharmacist/ClinicalPharmacistWorkspace').then((m) => ({ default: m.ClinicalPharmacistWorkspace }))
);
const AssistantWorkspace = lazy(() =>
  import('./components/assistant/AssistantWorkspace').then((m) => ({ default: m.AssistantWorkspace }))
);
const PatientPortal = lazy(() =>
  import('./components/patient/PatientPortal').then((m) => ({ default: m.PatientPortal }))
);
const AdminOperations = lazy(() =>
  import('./components/admin/AdminOperations').then((m) => ({ default: m.AdminOperations }))
);
const InventoryManagement = lazy(() =>
  import('./components/inventory/InventoryManagement').then((m) => ({ default: m.InventoryManagement }))
);
const StockIntelligenceWorkspace = lazy(() =>
  import('./components/inventory/StockIntelligenceWorkspace').then((m) => ({ default: m.StockIntelligenceWorkspace }))
);
const PharmacyPosView = lazy(() =>
  import('./components/pos/PharmacyPosView').then((m) => ({ default: m.PharmacyPosView }))
);
const CommunicationCenter = lazy(() =>
  import('./components/communications/CommunicationCenter').then((m) => ({ default: m.CommunicationCenter }))
);
const TelephonyHub = lazy(() =>
  import('./components/telephony/TelephonyHub').then((m) => ({ default: m.TelephonyHub }))
);
const PharmacyLogoUploadModal = lazy(() =>
  import('./components/pharmacy/PharmacyLogoUploadModal').then((m) => ({ default: m.PharmacyLogoUploadModal }))
);
const RoleAccessMatrixModal = lazy(() =>
  import('./components/security/RoleAccessMatrixModal').then((m) => ({ default: m.RoleAccessMatrixModal }))
);
const UserProfileModal = lazy(() =>
  import('./components/users/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const FirstLoginPasswordModal = lazy(() =>
  import('./components/auth/FirstLoginPasswordModal').then((m) => ({ default: m.FirstLoginPasswordModal }))
);
const InactivityWarningModal = lazy(() =>
  import('./components/auth/InactivityWarningModal').then((m) => ({ default: m.InactivityWarningModal }))
);
const CustomerPortalDashboard = lazy(() =>
  import('./components/customer/CustomerPortalDashboard').then((m) => ({ default: m.CustomerPortalDashboard }))
);
const CourierPortal = lazy(() =>
  import('./components/courier/CourierPortal').then((m) => ({ default: m.CourierPortal }))
);
const ProfessionalCentreDashboard = lazy(() =>
  import('./components/centre/ProfessionalCentreDashboard').then((m) => ({ default: m.ProfessionalCentreDashboard }))
);
const CorporateManagementView = lazy(() =>
  import('./components/corporate/CorporateManagementView').then((m) => ({ default: m.CorporateManagementView }))
);
const SuperAdminFinanceHub = lazy(() =>
  import('./components/finance/SuperAdminFinanceHub').then((m) => ({ default: m.SuperAdminFinanceHub }))
);
const FacilityFinanceDashboard = lazy(() =>
  import('./components/finance/FacilityFinanceDashboard').then((m) => ({ default: m.FacilityFinanceDashboard }))
);
const CorporateClientPortalView = lazy(() =>
  import('./components/finance/CorporateClientPortalView').then((m) => ({ default: m.CorporateClientPortalView }))
);
const PublicLegalPage = lazy(() =>
  import('./components/legal/PublicLegalPage').then((m) => ({ default: m.PublicLegalPage }))
);
const UnsubscribePage = lazy(() =>
  import('./components/legal/UnsubscribePage').then((m) => ({ default: m.UnsubscribePage }))
);
const KlinikInternalPortal = lazy(() =>
  import('./components/klinik/KlinikInternalPortal').then((m) => ({ default: m.KlinikInternalPortal }))
);
const GroupCeoPortal = lazy(() =>
  import('./components/ceo/GroupCeoPortal').then((m) => ({ default: m.GroupCeoPortal }))
);
const UserNotificationCentre = lazy(() =>
  import('./components/notifications/UserNotificationCentre').then((m) => ({
    default: m.UserNotificationCentre,
  }))
);
const ResetPasswordPage = lazy(() =>
  import('./components/auth/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  }))
);
const ActivatePractitionerPage = lazy(() =>
  import('./components/auth/ActivatePractitionerPage').then((m) => ({
    default: m.ActivatePractitionerPage,
  }))
);
const PublicPrescriptionVerifyPage = lazy(() =>
  import('./components/clinical/PublicPrescriptionVerifyPage').then((m) => ({
    default: m.PublicPrescriptionVerifyPage,
  }))
);

export default function App() {
  const initialSession = getSession();
  const [environment, setEnvironment] = useState<'production' | 'demonstration'>('production');
  const [currentRole, setCurrentRole] = useState<Role>(initialSession.role);
  const [activeTab, setActiveTab] = useState<string>(
    initialSession.role === 'superadmin'
      ? 'tenants'
      : initialSession.role === 'finance_officer'
      ? 'finance:dashboard'
      : initialSession.role === 'corporate_admin'
      ? 'corporate_portal'
      : initialSession.role === 'klinik_internal_staff'
      ? 'klinik:home'
      : initialSession.role === 'klinik_group_ceo'
      ? 'ceo:overview'
      : 'dashboard'
  );
  const [pharmacies, setPharmacies] = useState<PharmacyTenant[]>([]);
  const [activePharmacy, setActivePharmacy] = useState<PharmacyTenant | null>(null);
  const [impersonatedTenant, setImpersonatedTenant] = useState<PharmacyTenant | null>(null);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState<boolean>(false);
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState<boolean>(false);
  const [showLogoModal, setShowLogoModal] = useState<boolean>(false);
  const [isRbacModalOpen, setIsRbacModalOpen] = useState<boolean>(false);
  const [isUserProfileModalOpen, setIsUserProfileModalOpen] = useState<boolean>(false);
  const [isFirstLoginModalOpen, setIsFirstLoginModalOpen] = useState<boolean>(false);
  // Mandatory Login: Anyone accessing https://afyaconnect.ai.studio/ must land on the login page 1st
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(true);
  const [inactivityLoggedOut, setInactivityLoggedOut] = useState<boolean>(false);
  const [inactivityWarningSeconds, setInactivityWarningSeconds] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const [loading, setLoading] = useState<boolean>(true);
  const [notification, setNotification] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserSession>(initialSession);
  const resolvePublicLegalSlugFromPath = (p: string): LegalDocumentSlug | null => {
    const validSlugs: LegalDocumentSlug[] = [
      'privacy-policy',
      'terms-of-service',
      'return-refund-policy',
      'facility-partner-terms',
      'facility-privacy-policy',
      'patient-privacy-notice',
      'patient-consent-policy',
      'provider-dpa',
      'sub-processor-register',
      'data-retention-policy',
      'data-breach-policy',
    ];
    const clean = p.replace(/^\//, '').trim() as LegalDocumentSlug;
    return validSlugs.includes(clean) ? clean : null;
  };

  const [publicLegalSlug, setPublicLegalSlug] = useState<LegalDocumentSlug | null>(() => {
    const p = typeof window !== 'undefined' ? window.location.pathname : '';
    return resolvePublicLegalSlugFromPath(p);
  });
  const resolveUnsubscribeTokenFromPath = (p: string): string | null => {
    const m = /^\/unsubscribe\/([^/]+)$/.exec(p.trim());
    return m ? decodeURIComponent(m[1]) : null;
  };
  const [unsubscribeToken, setUnsubscribeToken] = useState<string | null>(() => {
    const p = typeof window !== 'undefined' ? window.location.pathname : '';
    return resolveUnsubscribeTokenFromPath(p);
  });
  const resolveVerifyRouteFromPath = (p: string): { active: boolean; code: string | null } => {
    const trimmed = p.trim().replace(/\/+$/, '');
    if (trimmed === '/verify') return { active: true, code: null };
    const m = /^\/verify\/([^/]+)$/.exec(trimmed);
    return m ? { active: true, code: decodeURIComponent(m[1]) } : { active: false, code: null };
  };
  const [verifyRoute, setVerifyRoute] = useState<{ active: boolean; code: string | null }>(() => {
    const p = typeof window !== 'undefined' ? window.location.pathname : '';
    return resolveVerifyRouteFromPath(p);
  });
  const resolvePractitionerActivationToken = (): string | null => {
    if (typeof window === 'undefined') return null;
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/activate-practitioner' || path === '/activate-account' || path === '/activate') {
      const searchParams = new URLSearchParams(window.location.search);
      return searchParams.get('token') || searchParams.get('activation_token') || null;
    }
    return null;
  };
  const [practitionerActivationToken, setPractitionerActivationToken] = useState<string | null>(() => resolvePractitionerActivationToken());
  const resolveRecoveryRoute = (): boolean => {
    if (typeof window === 'undefined') return false;
    const path = window.location.pathname.replace(/\/+$/, '');
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    return (
      path === '/reset-password' ||
      path === '/auth/recovery' ||
      /type=recovery/i.test(search) ||
      /type=recovery/i.test(hash)
    );
  };
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState<boolean>(() => resolveRecoveryRoute());
  const [pendingReconsentPolicies, setPendingReconsentPolicies] = useState<
    Array<{ slug: LegalDocumentSlug; policy_type: string; title: string; required_version: string; change_summary: string }>
  >([]);
  const [reconsentChecked, setReconsentChecked] = useState(false);

  useEffect(() => {
    const syncPath = () => {
      setPublicLegalSlug(resolvePublicLegalSlugFromPath(window.location.pathname));
      setUnsubscribeToken(resolveUnsubscribeTokenFromPath(window.location.pathname));
      setPractitionerActivationToken(resolvePractitionerActivationToken());
      if (resolveRecoveryRoute()) {
        setPasswordRecoveryMode(true);
      }
    };
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const navigatePublicLegal = (slug: LegalDocumentSlug | null) => {
    if (slug) {
      window.history.pushState({}, '', `/${slug}`);
      setPublicLegalSlug(slug);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.history.pushState({}, '', '/');
      setPublicLegalSlug(null);
    }
  };

  // 1-minute inactivity timeout configuration (60,000 ms)
  const INACTIVITY_TIMEOUT_MS = 60 * 1000;
  const WARNING_THRESHOLD_MS = 45 * 1000; // Warning shown when 15 seconds remaining

  // Activity listeners to reset inactivity timer when user is logged in
  useEffect(() => {
    if (isLoggedOut) {
      setInactivityWarningSeconds(null);
      return;
    }

    lastActivityRef.current = Date.now();

    const handleUserActivity = () => {
      lastActivityRef.current = Date.now();
      setInactivityWarningSeconds((prev) => (prev !== null ? null : null));
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click', 'wheel'];
    events.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    const intervalId = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        // Automatically log off when page is inactive for 1 minute
        handleAutoLogout();
      } else if (elapsed >= WARNING_THRESHOLD_MS) {
        const remaining = Math.max(1, Math.ceil((INACTIVITY_TIMEOUT_MS - elapsed) / 1000));
        setInactivityWarningSeconds(remaining);
      } else {
        setInactivityWarningSeconds(null);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      clearInterval(intervalId);
    };
  }, [isLoggedOut]);

  const handleAutoLogout = () => {
    void supabase?.auth.signOut().catch(() => {});
    api.clearSession();
    setIsLoggedOut(true);
    setActivePharmacy(null);
    setPharmacies([]);
    setPatients([]);
    setImpersonatedTenant(null);
    setInactivityLoggedOut(true);
    setInactivityWarningSeconds(null);
    setIsUserProfileModalOpen(false);
    setIsSecurityModalOpen(false);
    setIsGitHubModalOpen(false);
    setIsRbacModalOpen(false);
    setIsFirstLoginModalOpen(false);
    setNotification('🔒 Automatically logged out due to 1 minute of inactivity.');
    setTimeout(() => setNotification(null), 5000);
  };

  const handleLogout = () => {
    void supabase?.auth.signOut().catch(() => {});
    api.clearSession();
    setIsLoggedOut(true);
    setActivePharmacy(null);
    setPharmacies([]);
    setPatients([]);
    setImpersonatedTenant(null);
    setInactivityLoggedOut(false);
    setInactivityWarningSeconds(null);
    setIsUserProfileModalOpen(false);
    setNotification('You have successfully logged out of AfyaCare.');
    setTimeout(() => setNotification(null), 3500);
  };

  const handleLogin = async (user: UserSession) => {
    // Clear any previous session's tenant selection BEFORE mounting the next user's workspace
    setActivePharmacy(null);
    setPharmacies([]);
    setPatients([]);
    setImpersonatedTenant(null);

    setSession(user);
    setCurrentUser(user);
    setCurrentRole(user.role);
    setInactivityLoggedOut(false);
    setInactivityWarningSeconds(null);
    lastActivityRef.current = Date.now();

    // Prompt new users to update password on 1st login (all profiles)
    if (user.must_change_password || !user.last_login) {
      setIsFirstLoginModalOpen(true);
    }

    // Transition to workspace immediately with skeleton while fetching scoped data in parallel (non-blocking)
    setImpersonatedTenant(null);
    setDbError(null);
    setLoading(true);

    // Set default tab for role immediately
    if (user.role === 'superadmin') {
      setActiveTab('tenants');
    } else if (user.role === 'finance_officer') {
      setActiveTab('finance:dashboard');
    } else if (user.role === 'corporate_admin') {
      setActiveTab('corporate_portal');
    } else if (user.role === 'klinik_internal_staff') {
      setActiveTab('klinik:home');
    } else if (user.role === 'klinik_group_ceo') {
      setActiveTab('ceo:overview');
    } else if (user.role === 'admin' || isCentreStaffRole(user.role)) {
      setActiveTab('dashboard');
    } else if (user.role === 'pharmacist' || user.role === 'pharmTech') {
      setActiveTab('dashboard');
    } else if (user.role === 'assistant') {
      setActiveTab('deliveries');
    } else if (user.role === 'patient') {
      setActiveTab('home');
    } else if (user.role === 'courier') {
      setActiveTab('courier:home');
    }

    setIsLoggedOut(false);
    setNotification(`Signed in as ${user.name} (${formatAuthoritativeRoleBadge(user)})`);
    setTimeout(() => setNotification(null), 3500);

    // Ensure session stays synced with authoritative /api/auth/me on initial login if needed
    if (!user.role_display || !user.application_role) {
      api
        .getAuthMe(user.pharmacy_id)
        .then((meRes) => {
          if (meRes?.user) {
            setCurrentUser(meRes.user);
            setCurrentRole(meRes.user.role);
          }
        })
        .catch(() => {});
    }

    const shouldFetchPatients =
      user.role !== 'superadmin' &&
      user.role !== 'patient' &&
      user.role !== 'klinik_internal_staff' &&
      user.role !== 'klinik_group_ceo';

    // Non-blocking parallel background hydration
    void Promise.all([
      api.getPharmacies().then(async (phList) => {
        setPharmacies(phList);
        if (user.role !== 'superadmin' && user.role !== 'patient' && user.role !== 'courier') {
          try {
            const currentFac = await getCurrentFacility(user.pharmacy_id);
            setActivePharmacy(currentFac);
            if (currentFac.id && currentFac.id !== user.pharmacy_id) {
              setCurrentUser((prev) => ({ ...prev, pharmacy_id: currentFac.id }));
            }
            return;
          } catch {
            // Fallback to explicit id match only
          }
          const match = phList.find((p) => p.id === user.pharmacy_id) || null;
          setActivePharmacy(match);
        } else {
          setActivePharmacy(phList[0] || null);
        }
      }).catch((err) => {
        console.error('[AfyaConnect Diagnostic] Error fetching facilities (public.facilities / /api/pharmacies) on login:', err);
        setPharmacies([]);
        setActivePharmacy((prev) => prev);
      }),
      shouldFetchPatients
        ? api.getPatients().then((ptList) => {
            setPatients(ptList);
          }).catch((err) => {
            console.error('[AfyaConnect Diagnostic] Error fetching patients (/api/patients) on login; defaulting to empty state:', err);
            setPatients([]);
          })
        : Promise.resolve(),
    ]).finally(() => {
      setLoading(false);
    });

    // Check if any updated policies require customer re-consent (non-blocking)
    if (user.role === 'patient') {
      api
        .getReconsentStatus()
        .then((res) => {
          if (res?.requires_reconsent && res.pending_policies?.length > 0) {
            setPendingReconsentPolicies(res.pending_policies);
            setReconsentChecked(false);
          } else {
            setPendingReconsentPolicies([]);
          }
        })
        .catch(() => {});
    }
  };

  const [dbError, setDbError] = useState<string | null>(null);

  const handlePharmacyUpdated = (updatedPharmacy: PharmacyTenant) => {
    setActivePharmacy(updatedPharmacy);
    if (impersonatedTenant?.id === updatedPharmacy.id) {
      setImpersonatedTenant(updatedPharmacy);
    }
    setPharmacies((prev) => {
      const exists = prev.some((p) => p.id === updatedPharmacy.id);
      if (exists) {
        return prev.map((p) => (p.id === updatedPharmacy.id ? updatedPharmacy : p));
      } else {
        return [...prev, updatedPharmacy];
      }
    });
    setNotification(`Updated pharmacy details for ${updatedPharmacy.name}`);
    setTimeout(() => setNotification(null), 3500);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    setLoading(true);
    setDbError(null);
    try {
      const envData = await api.getEnvironment().catch(() => null);
      if (envData) {
        setEnvironment(envData.environment);
      }

      if (!isLoggedOut) {
        let s = getSession();
        if (s.id && (s.role as string) !== 'guest') {
          try {
            const meRes = await api.getAuthMe(s.pharmacy_id);
            if (meRes?.user) {
              s = meRes.user;
              setCurrentUser(s);
              setCurrentRole(s.role);
            }
          } catch (meErr: any) {
            if (meErr?.status === 403 || meErr?.status === 401) {
              handleLogout();
              return;
            }
          }
        }
        const phList = await api.getPharmacies().catch((err) => {
          console.error('[AfyaConnect Diagnostic] Error fetching facilities (public.facilities / /api/pharmacies) on loadInitialData:', err);
          return [] as PharmacyTenant[];
        });
        setPharmacies(phList);
        if (s.id && s.role !== 'superadmin' && s.role !== 'patient' && s.role !== 'courier' && (s.role as string) !== 'guest') {
          try {
            const currentFac = await getCurrentFacility(s.pharmacy_id);
            setActivePharmacy(currentFac);
            if (currentFac.id && currentFac.id !== s.pharmacy_id) {
              setCurrentUser((prev) => ({ ...prev, pharmacy_id: currentFac.id }));
            }
          } catch {
            const match = phList.find((p) => p.id === s.pharmacy_id) || null;
            setActivePharmacy(match);
          }
        } else if (phList.length > 0) {
          const match = phList.find((p) => p.id === s.pharmacy_id) || phList[0];
          setActivePharmacy(match);
        } else {
          setActivePharmacy(null);
        }

        if (
          s.role !== 'superadmin' &&
          s.role !== 'patient' &&
          s.role !== 'klinik_internal_staff' &&
          s.role !== 'klinik_group_ceo'
        ) {
          const ptList = await api.getPatients().catch((err) => {
            console.error('[AfyaConnect Diagnostic] Error fetching patients (/api/patients) on loadInitialData; defaulting to empty state:', err);
            return [] as PatientRecord[];
          });
          setPatients(ptList);
        }
      }
    } catch (e: any) {
      console.error('[AfyaConnect Diagnostic] Unexpected error in loadInitialData:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (newRole: Role, userId: string, pharmacyId: string) => {
    try {
      let targetUser: UserSession | undefined;
      const allUsers = await api.getUsers();
      if (userId) {
        targetUser = allUsers.find((u: UserSession) => u.id === userId);
      }
      if (!targetUser) {
        targetUser = allUsers.find((u: UserSession) => u.role === newRole && (!pharmacyId || u.pharmacy_id === pharmacyId));
      }
      if (!targetUser) {
        // Fallback to active user with role updated
        targetUser = { ...currentUser, role: newRole };
      }

      setSession(targetUser);
      setCurrentUser(targetUser);
      setCurrentRole(newRole);

      // Prompt new users on 1st login across all profiles
      if (targetUser.must_change_password || !targetUser.last_login) {
        setIsFirstLoginModalOpen(true);
      }

    // Reset impersonation when changing roles
    if (newRole !== 'superadmin') {
      setImpersonatedTenant(null);
    }

    // Set sensible default tab for each role
    if (newRole === 'superadmin') {
      setActiveTab('tenants');
    } else if (newRole === 'finance_officer') {
      setActiveTab('finance:dashboard');
    } else if (newRole === 'corporate_admin') {
      setActiveTab('corporate_portal');
    } else if (newRole === 'klinik_internal_staff') {
      setActiveTab('klinik:home');
    } else if (newRole === 'klinik_group_ceo') {
      setActiveTab('ceo:overview');
    } else if (newRole === 'admin' || isCentreStaffRole(newRole)) {
      setActiveTab('dashboard');
    } else if (newRole === 'pharmacist' || newRole === 'pharmTech') {
      setActiveTab('dashboard');
    } else if (newRole === 'assistant') {
      setActiveTab('deliveries');
    } else if (newRole === 'patient') {
      setActiveTab('my-health');
    }

    // Refresh patients with new session credentials
    try {
      if (newRole !== 'patient' && newRole !== 'klinik_internal_staff' && newRole !== 'klinik_group_ceo') {
        const ptList = await api.getPatients();
        setPatients(ptList);
      }
    } catch (e) {
      console.warn('Patient fetch scoped by role:', e);
    }

    setNotification(`Switched persona to ${targetUser.name} (${targetUser.role.toUpperCase()})`);
    setTimeout(() => setNotification(null), 3000);
    } catch (err: any) {
      console.error('Role change error:', err);
    }
  };

  const handlePharmacyChange = async (pharmacyId: string) => {
    const match = pharmacies.find((p) => p.id === pharmacyId);
    if (match) {
      setActivePharmacy(match);
      if (currentRole === 'superadmin') {
        setImpersonatedTenant(match);
      }
      // Update session pharmacy if applicable
      const s = getSession();
      setSession({ ...s, pharmacy_id: pharmacyId });
      try {
        const ptList = await api.getPatients();
        setPatients(ptList);
      } catch (e) {
        console.error(e);
      }
    }
  };

  const refreshData = async () => {
    try {
      const [phList, ptList] = await Promise.all([
        api.getPharmacies(),
        currentRole !== 'patient' ? api.getPatients() : Promise.resolve([]),
      ]);
      setPharmacies(phList);
      if (currentRole !== 'patient') {
        setPatients(ptList);
      }
    } catch (e) {
      console.error('Refresh error:', e);
    }
  };

  const renderMainContent = () => {
  if (practitionerActivationToken) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <ActivatePractitionerPage
          token={practitionerActivationToken}
          onComplete={() => {
            window.history.pushState({}, '', '/');
            setPractitionerActivationToken(null);
            setIsLoggedOut(true);
          }}
        />
      </Suspense>
    );
  }

  if (unsubscribeToken) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <UnsubscribePage
          token={unsubscribeToken}
          onReturnHome={() => {
            window.history.pushState({}, '', '/');
            setUnsubscribeToken(null);
          }}
        />
      </Suspense>
    );
  }

  if (passwordRecoveryMode) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <ResetPasswordPage
          onComplete={() => {
            window.history.pushState({}, '', '/');
            setPasswordRecoveryMode(false);
            setIsLoggedOut(true);
          }}
        />
      </Suspense>
    );
  }

  if (publicLegalSlug) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <PublicLegalPage
          slug={publicLegalSlug}
          onNavigateSlug={(slug) => navigatePublicLegal(slug)}
          onBack={() => navigatePublicLegal(null)}
        />
      </Suspense>
    );
  }

  if (verifyRoute.active) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <PublicPrescriptionVerifyPage
          initialCode={verifyRoute.code}
          onReturnHome={() => {
            window.history.pushState({}, '', '/');
            setVerifyRoute({ active: false, code: null });
          }}
        />
      </Suspense>
    );
  }

  if (isLoggedOut) {
    return (
      <>
        <LoginScreen
          onLogin={handleLogin}
          inactivityLoggedOut={inactivityLoggedOut}
          logoutNotice={notification}
        />
        {notification && (
          <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-800 animate-in fade-in slide-in-from-bottom-2 text-center sm:text-left flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{notification}</span>
          </div>
        )}
      </>
    );
  }

  // CUSTOMER / PATIENT PORTAL ENVIRONMENT (SHARED PRODUCTION URL)
  if (currentUser.role === 'patient') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <CustomerPortalDashboard
          currentUser={currentUser}
          allPharmacies={pharmacies}
          onLogout={handleLogout}
          initialTab={['dashboard', 'tenants', 'my-health'].includes(activeTab) ? 'home' : activeTab}
        />
        {notification && (
          <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-800 animate-in fade-in slide-in-from-bottom-2 text-center sm:text-left flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{notification}</span>
          </div>
        )}
        {inactivityWarningSeconds !== null && (
          <InactivityWarningModal
            isOpen={true}
            remainingSeconds={inactivityWarningSeconds}
            onStayLoggedIn={() => {
              lastActivityRef.current = Date.now();
              setInactivityWarningSeconds(null);
            }}
            onLogout={handleLogout}
          />
        )}
        {pendingReconsentPolicies.length > 0 && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-4 text-xs shadow-2xl">
              <h3 className="text-base font-bold text-slate-900">
                Updated Legal Policy Notice — Re-Consent Required
              </h3>
              <p className="text-slate-600 leading-relaxed">
                AfyaConnect has published material updates to the following platform policies. Please review and confirm acceptance to continue using your customer portal:
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {pendingReconsentPolicies.map((pol) => (
                  <div key={pol.policy_type} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{pol.title} (v{pol.required_version})</span>
                      <button
                        type="button"
                        onClick={() => navigatePublicLegal(pol.slug)}
                        className="text-[#00A3FF] font-semibold hover:underline cursor-pointer"
                      >
                        Read Policy →
                      </button>
                    </div>
                    <p className="text-slate-600 text-[11px]">{pol.change_summary}</p>
                  </div>
                ))}
              </div>
              <label className="flex items-start gap-2.5 p-3 bg-emerald-50 border border-emerald-200 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={reconsentChecked}
                  onChange={(e) => setReconsentChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600"
                />
                <span className="text-slate-800 leading-relaxed">
                  I have reviewed and accept the updated AfyaConnect policy version(s) listed above.
                </span>
              </label>
              <button
                type="button"
                disabled={!reconsentChecked}
                onClick={async () => {
                  try {
                    await api.recordConsents({
                      source: 'reconsent',
                      consents: pendingReconsentPolicies.map((p) => ({
                        policy_type: p.policy_type as any,
                        policy_version: p.required_version,
                      })),
                    });
                    setPendingReconsentPolicies([]);
                    emitAppToast('Thank you. Your updated policy consent has been recorded.', 'success');
                  } catch (err: any) {
                    const msg = sanitizeFriendlyErrorMessage(err?.message) || 'Could not record consent. Please try again.';
                    setNotification(msg);
                    emitAppToast(msg, 'error');
                  }
                }}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer"
              >
                Confirm &amp; Continue
              </button>
            </div>
          </div>
        )}
      </Suspense>
    );
  }

  // DEDICATED FLEET COURIER & RIDER PORTAL (MOBILE-FIRST WORKSPACE)
  if (currentUser.role === 'courier') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
        <CourierPortal
          currentUser={currentUser}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onRefresh={refreshData}
          onLogout={handleLogout}
        />
        {notification && (
          <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-800 animate-in fade-in slide-in-from-bottom-2 text-center sm:text-left flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-orange-400" />
            <span>{notification}</span>
          </div>
        )}
        {inactivityWarningSeconds !== null && (
          <InactivityWarningModal
            isOpen={true}
            remainingSeconds={inactivityWarningSeconds}
            onStayLoggedIn={() => {
              lastActivityRef.current = Date.now();
              setInactivityWarningSeconds(null);
            }}
            onLogout={handleLogout}
          />
        )}
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6"><SkeletonPage /></div>}>
      <AppShell
      currentRole={currentRole}
      currentUser={currentUser}
      activePharmacy={activePharmacy}
      allPharmacies={pharmacies}
      environment={environment}
      onRoleChange={handleRoleChange}
      onPharmacyChange={handlePharmacyChange}
      onFacilitySwitched={({ facility, role_code }) => {
        const updatedUser: UserSession = { ...currentUser, pharmacy_id: facility.id, role: role_code };
        setSession(updatedUser);
        setCurrentUser(updatedUser);
        setCurrentRole(role_code);
        setActivePharmacy(facility);
        setActiveTab('dashboard');
        refreshData();
        setNotification(`Switched active facility to ${facility.name} (${formatAuthoritativeRoleBadge(updatedUser)})`);
        setTimeout(() => setNotification(null), 3500);
      }}
      impersonatedTenant={impersonatedTenant}
      onExitImpersonation={() => setImpersonatedTenant(null)}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onOpenSecurityModal={() => {
        if (currentRole === 'superadmin') setIsSecurityModalOpen(true);
      }}
      onOpenLogoModal={() => setShowLogoModal(true)}
      onOpenUserProfileModal={() => setIsUserProfileModalOpen(true)}
      onOpenFirstLoginModal={() => setIsFirstLoginModalOpen(true)}
      onOpenRbacModal={currentRole === 'superadmin' ? () => setIsRbacModalOpen(true) : undefined}
      onOpenGitHubModal={currentRole === 'superadmin' ? () => setIsGitHubModalOpen(true) : undefined}
      onLogout={handleLogout}
      onGlobalSearch={(query) => {
        if (query.trim()) {
          if (currentRole === 'pharmacist' || currentRole === 'pharmTech') {
            setActiveTab('patients');
          } else if (isCentreStaffRole(currentRole) || (currentRole === 'admin' && activePharmacy?.facility_type === 'professional_centre')) {
            setActiveTab('centre:appointments');
          } else if (currentRole === 'admin') {
            setActiveTab('patients:directory');
          } else if (currentRole === 'assistant') {
            setActiveTab('care:lookup');
          } else if (currentRole === 'superadmin') {
            setActiveTab('tenants');
          }
        }
      }}
    >
      {/* Floating Toast Notification */}
      {notification && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-800 animate-in fade-in slide-in-from-bottom-2 text-center sm:text-left">
          {notification}
        </div>
      )}

      {dbError && (
        <div className="mx-4 my-3 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <span className="font-bold">Database Persistence Diagnostic:</span>
            <span>{dbError}</span>
          </div>
          <button
            onClick={() => loadInitialData()}
            className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {loading ? (
        <SkeletonPage />
      ) : (
        <ErrorBoundary fallbackTitle="AfyaConnect Workspace Error" onReset={refreshData}>
          <Suspense fallback={<SkeletonPage />}>
          {/* SUPERADMIN VIEWS */}
          {currentRole === 'superadmin' && (
            (activeTab === 'telephony' || activeTab.startsWith('telephony')) ? (
              <TelephonyHub
                currentUser={currentUser}
                activePharmacy={activePharmacy}
                patients={patients}
                allPharmacies={pharmacies}
                onRefreshParent={refreshData}
              />
            ) : (
              <SuperAdminDashboard
                pharmacies={pharmacies}
                onRefresh={refreshData}
                activeTab={activeTab}
                onPharmacyUpdated={handlePharmacyUpdated}
                onTabChange={setActiveTab}
                onOpenSecurityModal={() => setIsSecurityModalOpen(true)}
                onOpenRbacModal={() => setIsRbacModalOpen(true)}
                onImpersonateTenant={(ph) => {
                  setImpersonatedTenant(ph);
                  setActivePharmacy(ph);
                  setNotification(`Entered tenant support mode for ${ph.name}`);
                  setTimeout(() => setNotification(null), 3500);
                }}
              />
            )
          )}

          {/* USER NOTIFICATION CENTRE (FOR ALL NON-SUPERADMIN / NON-PATIENT WORKSPACES) */}
          {activeTab === 'notifications' &&
            currentRole !== 'superadmin' &&
            currentRole !== 'patient' && (
              <UserNotificationCentre
                currentUser={currentUser}
                currentRole={currentRole}
                activePharmacy={activePharmacy}
                onNavigateTab={setActiveTab}
              />
            )}

          {/* PLATFORM FINANCE OFFICER VIEWS */}
          {activeTab !== 'notifications' && currentRole === 'finance_officer' && (
            <SuperAdminFinanceHub
              activeSubTab={activeTab.startsWith('finance:') ? activeTab : 'finance:dashboard'}
              onSubTabChange={setActiveTab}
              pharmacies={pharmacies}
            />
          )}

          {/* CORPORATE CLIENT PORTAL ADMIN VIEWS */}
          {activeTab !== 'notifications' && currentRole === 'corporate_admin' && <CorporateClientPortalView />}

          {/* KLINIK INTERNAL STAFF & DEPARTMENT PORTAL VIEWS */}
          {activeTab !== 'notifications' && currentRole === 'klinik_internal_staff' && (
            <KlinikInternalPortal activeTab={activeTab} onTabChange={setActiveTab} />
          )}

          {/* CEO – KLINIK GROUP EXECUTIVE COMMAND PORTAL */}
          {activeTab !== 'notifications' && currentRole === 'klinik_group_ceo' && (
            <GroupCeoPortal activeTab={activeTab} onTabChange={setActiveTab} />
          )}

          {/* PROFESSIONAL CENTRE WORKSPACE (ALL 11 CENTRE ROLES OR ADMIN OF CENTRE) */}
          {activeTab !== 'notifications' &&
            (isCentreStaffRole(currentRole) ||
              (currentRole === 'admin' && activePharmacy?.facility_type === 'professional_centre')) && activePharmacy && (
              isCentreTabAllowedForRole({ tabId: activeTab, role: currentRole }) ? (
                <CentreRbacProvider
                  key={`rbac-${currentUser.id}-${activePharmacy.id}`}
                  facilityId={activePharmacy.id}
                  currentRole={currentRole}
                  userId={currentUser.id}
                >
                  <ProfessionalCentreDashboard
                    key={`centre-${currentUser.id}-${activePharmacy.id}`}
                    facility={activePharmacy}
                    currentUser={currentUser}
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    onFacilityUpdated={refreshData}
                  />
                </CentreRbacProvider>
              ) : (
                <div className="bg-white rounded-xl border border-rose-200 p-8 text-center space-y-3 max-w-lg mx-auto my-8">
                  <div className="text-xs font-mono font-bold uppercase tracking-wider text-rose-600">
                    HTTP 403 · Access Denied
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Module Restricted for Your Role ({formatAuthoritativeRoleBadge({
                      role: currentRole,
                      clinicalDiscipline: currentUser.clinical_discipline,
                      practitionerSubtype: currentUser.practitioner_subtype,
                      facilityType: activePharmacy.facility_type,
                    })})
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Least-privilege clinical and operational separation prevents access to this module from your assigned role.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Return to My Dashboard
                  </button>
                </div>
              )
          )}

          {/* PHARMACY ADMINISTRATOR VIEWS */}
          {activeTab !== 'notifications' && currentRole === 'admin' && activePharmacy?.facility_type !== 'professional_centre' && (
            <>
              {(activeTab === 'telephony' || activeTab.startsWith('telephony')) ? (
                <TelephonyHub
                  currentUser={currentUser}
                  activePharmacy={activePharmacy}
                  patients={patients}
                  allPharmacies={pharmacies}
                  onRefreshParent={refreshData}
                />
              ) : activeTab.startsWith('finance') ? (
                <FacilityFinanceDashboard
                  facilityId={activePharmacy?.id || currentUser.pharmacy_id}
                  facilityName={activePharmacy?.name || 'Pharmacy Facility'}
                  activeSubTab={activeTab}
                  onSubTabChange={setActiveTab}
                />
              ) : activeTab.startsWith('corporate') ? (
                <CorporateManagementView
                  facilityId={activePharmacy?.id || currentUser.pharmacy_id}
                  facilityName={activePharmacy?.name || 'Pharmacy Facility'}
                  facilityType="pharmacy"
                  initialSubTab={
                    activeTab === 'corporate:members'
                      ? 'members'
                      : activeTab === 'corporate:billing'
                      ? 'billing'
                      : 'clients'
                  }
                />
              ) : (activeTab === 'pos' || activeTab === 'pharmacy:pos') ? (
                <PharmacyPosView
                  currentUser={currentUser}
                  activePharmacy={activePharmacy}
                  patients={patients}
                  onRefresh={refreshData}
                  onSwitchToInventory={() => setActiveTab('pharmacy:inventory')}
                />
              ) : (activeTab === 'pharmacy:stock_intelligence' || activeTab === 'stock_intelligence') ? (
                <StockIntelligenceWorkspace
                  currentRole="admin"
                  onRefreshParent={refreshData}
                />
              ) : (activeTab === 'inventory' || activeTab === 'pharmacy:inventory' || activeTab === 'pharmacy:expiry') ? (
                <InventoryManagement
                  onRefresh={refreshData}
                  onOpenPos={() => setActiveTab('pharmacy:pos')}
                />
              ) : activeTab.startsWith('communications') ? (
                <CommunicationCenter
                  patients={patients}
                  activePharmacy={activePharmacy}
                  onRefresh={refreshData}
                />
              ) : (
                <AdminOperations
                  patients={patients}
                  onRefresh={refreshData}
                  activeSection={activeTab}
                  activePharmacy={activePharmacy}
                  allPharmacies={pharmacies}
                  onPharmacyUpdated={handlePharmacyUpdated}
                  onTabChange={setActiveTab}
                />
              )}
            </>
          )}

          {/* CLINICAL PHARMACIST & PHARMACY TECHNICIAN (MIRROR) VIEWS */}
          {activeTab !== 'notifications' && (currentRole === 'pharmacist' || currentRole === 'pharmTech') && (
            <>
              {(activeTab === 'telephony' || activeTab.startsWith('telephony')) ? (
                <TelephonyHub
                  currentUser={currentUser}
                  activePharmacy={activePharmacy}
                  patients={patients}
                  allPharmacies={pharmacies}
                  onRefreshParent={refreshData}
                />
              ) : (activeTab === 'pos' || activeTab === 'pharmacy:pos') ? (
                <PharmacyPosView
                  currentUser={currentUser}
                  activePharmacy={activePharmacy}
                  patients={patients}
                  onRefresh={refreshData}
                  onSwitchToInventory={() => setActiveTab('inventory')}
                />
              ) : (activeTab === 'stock_intelligence' || activeTab === 'pharmacy:stock_intelligence') ? (
                <StockIntelligenceWorkspace
                  currentRole={currentRole}
                  onRefreshParent={refreshData}
                />
              ) : activeTab === 'inventory' ? (
                <InventoryManagement
                  onRefresh={refreshData}
                  onOpenPos={() => setActiveTab('pos')}
                />
              ) : activeTab === 'communications' ? (
                <CommunicationCenter
                  patients={patients}
                  activePharmacy={activePharmacy}
                  onRefresh={refreshData}
                />
              ) : (
                <ClinicalPharmacistWorkspace
                  patients={patients}
                  onRefresh={refreshData}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  currentUser={currentUser}
                  activePharmacy={activePharmacy}
                  allPharmacies={pharmacies}
                />
              )}
            </>
          )}

          {/* PHARMACY ASSISTANT VIEWS */}
          {activeTab !== 'notifications' && currentRole === 'assistant' && (
            <AssistantWorkspace
              patients={patients}
              onRefresh={refreshData}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              onViewPharmacistQueue={() => {
                setActiveTab('dashboard');
              }}
              onSwitchRole={(role) => {
                handleRoleChange(role, '', activePharmacy?.id || currentUser.pharmacy_id);
              }}
            />
          )}

          {/* PATIENT "MY HEALTH" PORTAL VIEWS */}
          {currentRole === 'patient' && (
            <PatientPortal
              patientId={currentUser.associated_patient_id || patients[0]?.id || currentUser.id}
              activeSection={activeTab}
              onSectionChange={setActiveTab}
            />
          )}

          {/* FALLBACK VIEW FOR UNMAPPED ROLES */}
          {!['superadmin', 'finance_officer', 'corporate_admin', 'klinik_internal_staff', 'klinik_group_ceo', 'admin', 'pharmacist', 'pharmTech', 'assistant', 'patient'].includes(currentRole) && !isCentreStaffRole(currentRole) && (
            <div className="p-8 max-w-xl mx-auto my-12 bg-white rounded-xl border border-slate-200 text-center space-y-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 mx-auto flex items-center justify-center font-bold">
                !
              </div>
              <h3 className="text-sm font-bold text-slate-900">Workspace Authorization Notice</h3>
              <p className="text-xs text-slate-500">
                Your account is currently assigned role clearance: <strong className="font-mono">{currentRole}</strong>.
                If you require clinical dispensing or operational administrative access, please contact your pharmacy administrator.
              </p>
            </div>
          )}
          </Suspense>
        </ErrorBoundary>
      )}

      {/* IDOR & Security Verification Suite Modal — SuperAdmin Only (lazy loaded on demand) */}
      {currentRole === 'superadmin' && isSecurityModalOpen && (
        <Suspense fallback={null}>
          <IdorSecurityTester
            isOpen={isSecurityModalOpen}
            onClose={() => setIsSecurityModalOpen(false)}
          />
        </Suspense>
      )}

      {/* GitHub Repository Connector Modal — SuperAdmin Only (lazy loaded on demand) */}
      {currentRole === 'superadmin' && isGitHubModalOpen && (
        <Suspense fallback={null}>
          <GitHubConnectorModal
            isOpen={isGitHubModalOpen}
            onClose={() => setIsGitHubModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Global Pharmacy Logo Upload Modal (lazy loaded on demand) */}
      {showLogoModal && (
        <Suspense fallback={null}>
          <PharmacyLogoUploadModal
            isOpen={showLogoModal}
            onClose={() => setShowLogoModal(false)}
            pharmacy={activePharmacy}
            onLogoUpdated={handlePharmacyUpdated}
          />
        </Suspense>
      )}

      {/* Role-Based Access Control (RBAC) Permissions Matrix Modal — SuperAdmin Only (lazy loaded on demand) */}
      {currentRole === 'superadmin' && isRbacModalOpen && (
        <Suspense fallback={null}>
          <RoleAccessMatrixModal
            isOpen={isRbacModalOpen}
            onClose={() => setIsRbacModalOpen(false)}
            currentRole={currentRole}
          />
        </Suspense>
      )}

      {/* User Profile & Password Change Modal (lazy loaded on demand) */}
      {isUserProfileModalOpen && (
        <Suspense fallback={null}>
          <UserProfileModal
            isOpen={isUserProfileModalOpen}
            onClose={() => setIsUserProfileModalOpen(false)}
            currentUser={currentUser}
            currentPharmacy={activePharmacy || undefined}
            onOpenRbacMatrix={currentRole === 'superadmin' ? () => setIsRbacModalOpen(true) : undefined}
            onPharmacyUpdated={(updatedPh) => {
              setActivePharmacy(updatedPh);
              setPharmacies((prev) => prev.map((p) => (p.id === updatedPh.id ? updatedPh : p)));
            }}
            onOpenSubscriptions={() => {
              setIsUserProfileModalOpen(false);
              if (currentUser.role === 'superadmin') {
                setActiveTab('subscriptions');
              } else {
                setActiveTab('subscription');
              }
            }}
            onLogout={handleLogout}
            onTriggerFirstLoginPrompt={() => setIsFirstLoginModalOpen(true)}
          />
        </Suspense>
      )}

      {/* 1st Login Password Setup Prompt Modal (lazy loaded on demand) */}
      {isFirstLoginModalOpen && (
        <Suspense fallback={null}>
          <FirstLoginPasswordModal
            isOpen={isFirstLoginModalOpen}
            currentUser={currentUser}
            onSuccess={(updatedUser) => {
              setCurrentUser(updatedUser);
              setSession(updatedUser);
              setIsFirstLoginModalOpen(false);
              setNotification(`Password secured for ${updatedUser.name} (${formatAuthoritativeRoleBadge(updatedUser)})`);
              setTimeout(() => setNotification(null), 3500);
            }}
          />
        </Suspense>
      )}

      {/* 1-Minute Inactivity Warning Modal (lazy loaded on demand) */}
      {inactivityWarningSeconds !== null && (
        <Suspense fallback={null}>
          <InactivityWarningModal
            isOpen={true}
            remainingSeconds={inactivityWarningSeconds}
            onStayLoggedIn={() => {
              lastActivityRef.current = Date.now();
              setInactivityWarningSeconds(null);
            }}
            onLogout={handleLogout}
          />
        </Suspense>
      )}
    </AppShell>
    </Suspense>
  );
  };

  return (
    <>
      {renderMainContent()}
      <GlobalFormToastHost />
    </>
  );
}
