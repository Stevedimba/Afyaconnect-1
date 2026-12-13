import React, { useState, useEffect, Suspense, lazy } from 'react';
import {
  Mail,
  Key,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  AlertCircle,
  Building2,
  Lock,
  AlertTriangle,
  RotateCcw,
  UserCheck,
  HeartPulse,
  Pill,
  Smartphone,
  ChevronRight,
  Stethoscope,
  Sparkles,
  MapPin,
  Truck,
  CheckCircle2,
  FileText,
  BarChart3,
  Package,
  X,
} from 'lucide-react';
import { Role, UserSession, PharmacyTenant } from '../../types';
import { api, clearSession, setSession } from '../../services/api';
import {
  supabase,
  hydrateSupabaseFromServerConfig,
  splitFullName,
} from '../../services/supabaseClient';
import { BotDefenseGuard, HoneypotFields, useBotDefense } from './BotDefenseGuard';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
  isValidEmail,
  isValidKenyanPhone,
  checkProfileDuplicatesInSupabase,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

const PharmacySelfSignUpModal = lazy(() =>
  import('./PharmacySelfSignUpModal').then((m) => ({ default: m.PharmacySelfSignUpModal }))
);
const CustomerAuthModal = lazy(() =>
  import('./CustomerAuthModal').then((m) => ({ default: m.CustomerAuthModal }))
);
const PrivacyPolicyModal = lazy(() =>
  import('../common/LegalModals').then((m) => ({ default: m.PrivacyPolicyModal }))
);
const TermsOfServiceModal = lazy(() =>
  import('../common/LegalModals').then((m) => ({ default: m.TermsOfServiceModal }))
);

interface LoginScreenProps {
  onLogin: (user: UserSession) => void;
  inactivityLoggedOut?: boolean;
  logoutNotice?: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  inactivityLoggedOut = false,
  logoutNotice = null,
}) => {
  // Active door view: 'selector' | 'facility' | 'courier' | 'superadmin'
  const [activePortalDoor, setActivePortalDoor] = useState<'selector' | 'facility' | 'courier' | 'superadmin'>('selector');

  const botDefense = useBotDefense(true);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    void botDefense.refreshChallenge();
    void hydrateSupabaseFromServerConfig();
  }, [activePortalDoor]);

  // Facility / SuperAdmin Login state
  const [emailInput, setEmailInput] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('afyaconnect_remember_facility_email') || '';
    }
    return '';
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberFacility, setRememberFacility] = useState(() => {
    if (typeof window !== 'undefined') {
      return Boolean(localStorage.getItem('afyaconnect_remember_facility_email'));
    }
    return true;
  });
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSelfSignUpOpen, setIsSelfSignUpOpen] = useState(false);
  const [rejectedPharmacy, setRejectedPharmacy] = useState<PharmacyTenant | null>(null);
  const [rejectionFeedback, setRejectionFeedback] = useState<string | null>(null);
  const [detectedPatientAccount, setDetectedPatientAccount] = useState<{ email: string; message: string } | null>(null);
  const [detectedCourierAccount, setDetectedCourierAccount] = useState<{ email: string; message: string } | null>(null);
  const [detectedFacilityRedirect, setDetectedFacilityRedirect] = useState<{ email: string; message: string } | null>(null);

  // Courier Login state
  const [courierInput, setCourierInput] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('afyaconnect_remember_courier_id') || '';
    }
    return '';
  });
  const [courierPassword, setCourierPassword] = useState('');
  const [showCourierPassword, setShowCourierPassword] = useState(false);
  const [rememberCourier, setRememberCourier] = useState(() => {
    if (typeof window !== 'undefined') {
      return Boolean(localStorage.getItem('afyaconnect_remember_courier_id'));
    }
    return true;
  });
  const [courierError, setCourierError] = useState<string | null>(null);
  const [detectedStaffAccount, setDetectedStaffAccount] = useState<{ identifier: string; message: string; recommended_portal?: string } | null>(null);

  // Courier Invite-Only Registration Modal State (checks courier_invites FIRST before signUp)
  const [showCourierInviteModal, setShowCourierInviteModal] = useState(false);
  const [courierInviteEmail, setCourierInviteEmail] = useState('');
  const [courierInviteToken, setCourierInviteToken] = useState('');
  const [courierInviteVerified, setCourierInviteVerified] = useState<{
    id?: string;
    email?: string;
    fleet_name?: string;
    rider_code?: string;
  } | null>(null);
  const [courierInviteFullName, setCourierInviteFullName] = useState('');
  const [courierInvitePhone, setCourierInvitePhone] = useState('+254 7');
  const [courierInviteVehicleType, setCourierInviteVehicleType] = useState('Motorcycle');
  const [courierInviteVehicleReg, setCourierInviteVehicleReg] = useState('');
  const [courierInviteOperatingArea, setCourierInviteOperatingArea] = useState('Nairobi County');
  const [courierInvitePassword, setCourierInvitePassword] = useState('');
  const [courierInviteConfirmPassword, setCourierInviteConfirmPassword] = useState('');
  const [courierInviteError, setCourierInviteError] = useState<string | null>(null);

  // Legal & Privacy Modals
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Facility / Courier Password Reset Modal state
  const [resetModalPortal, setResetModalPortal] = useState<'facility' | 'courier' | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm' | 'done'>('request');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string | null>(null);
  const [resetDevToken, setResetDevToken] = useState<string | null>(null);

  // Klinik Internal Staff Invitation Activation & MFA State
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [inviteDetails, setInviteDetails] = useState<any>(null);
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [showInviteConfirmPassword, setShowInviteConfirmPassword] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [mfaChallenge, setMfaChallenge] = useState<{
    mfa_challenge_id: string;
    mfa_delivery_channel?: string;
    dev_otp?: string;
    staff_summary?: { full_name: string; employee_id: string; department_name: string; job_title: string };
  } | null>(null);
  const [mfaOtpInput, setMfaOtpInput] = useState('');
  const [mfaError, setMfaError] = useState<string | null>(null);

  const facilityForm = useCreateForm<'email' | 'password'>();
  const courierForm = useCreateForm<'courierInput' | 'courierPassword'>();
  const resetReqForm = useCreateForm<'resetEmail'>();
  const resetConfForm = useCreateForm<'resetToken' | 'resetNewPassword' | 'resetConfirmPassword'>();
  const inviteVerifyForm = useCreateForm<'inviteToken'>();
  const inviteAcceptForm = useCreateForm<'invitePassword' | 'inviteConfirmPassword'>();
  const mfaForm = useCreateForm<'mfaOtpInput'>();
  const courierInviteVerifyForm = useCreateForm<'courierInviteEmail' | 'courierInviteToken'>();
  const courierInviteRegForm = useCreateForm<
    'courierInviteFullName' | 'courierInvitePhone' | 'courierInvitePassword' | 'courierInviteConfirmPassword'
  >();

  const openPasswordResetModal = (portal: 'facility' | 'courier') => {
    setResetModalPortal(portal);
    setResetEmail(portal === 'facility' ? emailInput : courierInput);
    setResetToken('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setResetStep('request');
    setResetError(null);
    setResetSuccessMsg(null);
    setResetDevToken(null);
    resetReqForm.resetFormState();
    resetConfForm.resetFormState();
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    const valid = resetReqForm.validateFields([
      { field: 'resetEmail', value: resetEmail, required: true, type: 'email' },
    ]);
    if (!valid) return;

    await resetReqForm.runSubmit(
      async () => {
        const bot_defense = await botDefense.consumeAndRefreshPayload();
        const res = await api.requestFacilityPasswordReset(resetEmail.trim(), bot_defense);
        setResetSuccessMsg(res.message);
        setResetDevToken(res.devToken || null);
        setResetStep('confirm');
        emitAppToast('Verification token sent to your email', 'success');
      },
      {
        showErrorToast: true,
        onError: (mapped) => {
          botDefense.handleAuthError({ message: mapped.message });
          setResetError(mapped.message);
        },
      }
    );
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    const valid = resetConfForm.validateFields([
      { field: 'resetToken', value: resetToken, required: true },
      { field: 'resetNewPassword', value: resetNewPassword, required: true, type: 'password', minLength: 6 },
      {
        field: 'resetConfirmPassword',
        value: resetConfirmPassword,
        required: true,
        custom: (val) => (val !== resetNewPassword ? 'Passwords do not match' : null),
      },
    ]);
    if (!valid) return;

    await resetConfForm.runSubmit(
      async () => {
        const bot_defense = await botDefense.consumeAndRefreshPayload();
        const res = await api.resetFacilityPassword({
          email: resetEmail.trim(),
          reset_token: resetToken.trim(),
          new_password: resetNewPassword,
          bot_defense,
        });
        setResetSuccessMsg(res.message);
        setResetStep('done');
        emitAppToast('Password updated successfully', 'success');
      },
      {
        showErrorToast: true,
        onError: (mapped) => {
          botDefense.handleAuthError({ message: mapped.message });
          setResetError(mapped.message);
        },
      }
    );
  };

  const handleCourierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCourierError(null);
    setDetectedStaffAccount(null);

    const valid = courierForm.validateFields([
      {
        field: 'courierInput',
        value: courierInput,
        required: true,
        custom: (val) => {
          const s = String(val || '').trim();
          if (!s) return null;
          if (s.includes('@')) return isValidEmail(s) ? null : FRIENDLY_FORM_ERRORS.INVALID_EMAIL;
          return isValidKenyanPhone(s) ? null : FRIENDLY_FORM_ERRORS.INVALID_EMAIL;
        },
      },
      { field: 'courierPassword', value: courierPassword, required: true },
    ]);
    if (!valid) return;

    await courierForm.runSubmit(
      async () => {
        await hydrateSupabaseFromServerConfig();
        if (!supabase) {
          throw new Error('Authentication service is currently unavailable. Please try again shortly.');
        }

        const rawId = courierInput.trim();
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword(
          rawId.includes('@')
            ? { email: rawId.toLowerCase(), password: courierPassword }
            : { phone: rawId, password: courierPassword }
        );

        if (authError) {
          setCourierError(sanitizeFriendlyErrorMessage(authError.message));
          return;
        }

        if (!authData?.session || !authData?.user) {
          clearSession();
          setCourierError('Unable to verify your credentials. Please try again.');
          return;
        }

        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .single();

        if (profileError || !profileRow) {
          await supabase.auth.signOut().catch(() => {});
          clearSession();
          setCourierError(
            sanitizeFriendlyErrorMessage(profileError?.message) ||
              'Unable to load courier account profile.'
          );
          return;
        }

        const profileType = String(profileRow.profile_type || '').trim().toLowerCase();
        const rawRole = String(profileRow.role || '').trim().toLowerCase();
        if (profileType !== 'courier' && rawRole !== 'courier') {
          await supabase.auth.signOut().catch(() => {});
          clearSession();
          if (profileType === 'patient' || rawRole === 'patient') {
            setDetectedStaffAccount({
              identifier: rawId,
              message: 'This account is a Patient account, not a Courier account.',
              recommended_portal: 'patient',
            });
          } else {
            setDetectedStaffAccount({
              identifier: rawId,
              message: 'This account is not a Courier account.',
              recommended_portal: 'facility',
            });
          }
          return;
        }

        const fullName =
          [profileRow.first_name, profileRow.last_name].filter(Boolean).join(' ').trim() ||
          String(profileRow.full_name || '').trim() ||
          String(authData.user.user_metadata?.full_name || '').trim() ||
          (authData.user.email ? authData.user.email.split('@')[0] : 'AfyaConnect Courier');

        const userSession: UserSession = {
          id: authData.user.id,
          pharmacy_id: 'all',
          name: fullName,
          email: profileRow.email || authData.user.email || rawId.toLowerCase(),
          role: 'courier',
          phone: profileRow.phone || authData.user.phone || '',
          status: 'active',
          mfa_enabled: false,
          last_login: new Date().toISOString(),
          created_at: profileRow.created_at || authData.user.created_at || new Date().toISOString(),
        };

        setSession(userSession, rememberCourier, undefined, authData.session.access_token);

        if (typeof window !== 'undefined') {
          if (rememberCourier) {
            localStorage.setItem('afyaconnect_remember_courier_id', rawId);
          } else {
            localStorage.removeItem('afyaconnect_remember_courier_id');
          }
        }

        onLogin(userSession);
      },
      {
        showErrorToast: false,
        onError: (mapped) => {
          setCourierError(mapped.message);
        },
      }
    );
  };

  // Customer Auth Modal state
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerModalMode, setCustomerModalMode] = useState<'login-password' | 'login-otp' | 'register' | 'forgot-password'>('login-password');

  const handleFacilitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setRejectedPharmacy(null);
    setRejectionFeedback(null);
    setDetectedPatientAccount(null);
    setDetectedCourierAccount(null);
    setDetectedFacilityRedirect(null);

    const valid = facilityForm.validateFields([
      {
        field: 'email',
        value: emailInput,
        required: true,
        custom: (val) => {
          const s = String(val || '').trim();
          if (!s) return null;
          if (s.includes('@')) return isValidEmail(s) ? null : FRIENDLY_FORM_ERRORS.INVALID_EMAIL;
          return isValidKenyanPhone(s) ? null : FRIENDLY_FORM_ERRORS.INVALID_EMAIL;
        },
      },
      { field: 'password', value: passwordInput, required: true },
    ]);
    if (!valid) return;

    await facilityForm.runSubmit(
      async () => {
        await hydrateSupabaseFromServerConfig();
        if (!supabase) {
          throw new Error('Authentication service is currently unavailable. Please try again shortly.');
        }

        const rawId = emailInput.trim();
        // 1. Call Supabase Auth signInWithPassword FIRST — nothing else before it
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword(
          rawId.includes('@')
            ? { email: rawId.toLowerCase(), password: passwordInput }
            : { phone: rawId, password: passwordInput }
        );

        if (authError) {
          setLoginError(sanitizeFriendlyErrorMessage(authError.message));
          return;
        }

        if (!authData?.session || !authData?.user) {
          setLoginError('Unable to verify your credentials. Please try again.');
          return;
        }

        // 2. AFTER successful auth, fetch public.profiles WHERE id = auth.uid()
        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .single();

        if (profileError || !profileRow) {
          await supabase.auth.signOut().catch(() => {});
          clearSession();
          setLoginError(
            sanitizeFriendlyErrorMessage(profileError?.message) ||
              'Unable to load your account profile. Please contact support.'
          );
          return;
        }

      const profileType = String(profileRow.profile_type || '').trim().toLowerCase();
      const rawRole = String(profileRow.role || '').trim();
      const lowerRole = rawRole.toLowerCase();

      if (profileType === 'patient' || lowerRole === 'patient') {
        await supabase.auth.signOut().catch(() => {});
        clearSession();
        setDetectedPatientAccount({
          email: rawId,
          message: 'This account is a Patient account, not a Facility account.',
        });
        return;
      }

      if (profileType === 'courier' || lowerRole === 'courier') {
        await supabase.auth.signOut().catch(() => {});
        clearSession();
        setDetectedCourierAccount({
          email: rawId,
          message: 'This account is a Courier account, not a Facility account.',
        });
        return;
      }

      const superadminPortalRoles = new Set([
        'superadmin',
        'klinik_internal_staff',
        'klinik_group_ceo',
        'finance_officer',
      ]);

      if (activePortalDoor === 'superadmin') {
        if (profileType !== 'superadmin' && !superadminPortalRoles.has(lowerRole)) {
          await supabase.auth.signOut().catch(() => {});
          clearSession();
          if (profileType === 'facility') {
            setDetectedFacilityRedirect({
              email: rawId,
              message: 'This account is a Facility account. Please sign in through Option A: Pharmacy & Facility Portal.',
            });
          } else {
            setLoginError('This account is not a Klinik Staff / SuperAdmin account');
          }
          return;
        }
      } else {
        const allowedFacilityRoles = new Set([
          'facility',
          'pharmacy_admin',
          'admin',
          'pharmacist',
          'pharmtech',
          'assistant',
          'cashier',
          'centre_owner',
          'centre_admin',
          'clinical_director',
          'practitioner',
          'nurse',
          'lab_tech',
          'radiographer',
          'counsellor',
          'nutritionist',
          'doctor',
          'specialist',
          'records_officer',
          'billing_officer',
          'corporate_admin',
          'superadmin',
        ]);
        if (profileType !== 'facility' && !allowedFacilityRoles.has(lowerRole)) {
          await supabase.auth.signOut().catch(() => {});
          clearSession();
          setLoginError('This account is not a Facility account');
          return;
        }
      }

      const mappedRole: Role =
        lowerRole === 'pharmacy_admin' || lowerRole === 'facility'
          ? 'admin'
          : lowerRole === 'centre_owner'
            ? 'centre_admin'
            : ((rawRole || (profileType === 'superadmin' ? 'superadmin' : 'admin')) as Role);

      let resolvedFacilityId = String(profileRow.facility_id || '').trim();
      if (resolvedFacilityId && profileType === 'facility') {
        const { data: existingFac } = await supabase
          .from('facilities')
          .select('id')
          .eq('id', resolvedFacilityId)
          .maybeSingle();
        if (!existingFac?.id) {
          console.warn('[AfyaConnect Auth] Clearing stale profiles.facility_id not found in public.facilities:', {
            staleFacilityId: resolvedFacilityId,
            userId: authData.user.id,
          });
          resolvedFacilityId = '';
        }
      }
      if (!resolvedFacilityId && (profileType === 'facility' || (activePortalDoor !== 'superadmin' && lowerRole !== 'superadmin' && lowerRole !== 'patient' && lowerRole !== 'courier'))) {
        const ownedRes = await supabase
          .from('facilities')
          .select('id, status, approval_status')
          .eq('owner_id', authData.user.id)
          .limit(5);
        let ownedRows = !ownedRes.error && Array.isArray(ownedRes.data) ? ownedRes.data : [];
        if (ownedRows.length === 0) {
          const cfgOwnedRes = await supabase
            .from('facilities')
            .select('id, status, approval_status')
            .eq('consultation_config->>owner_id', authData.user.id)
            .limit(5);
          if (!cfgOwnedRes.error && Array.isArray(cfgOwnedRes.data)) {
            ownedRows = cfgOwnedRes.data;
          }
        }
        const preferredOwned =
          ownedRows.find((r) => r.status === 'active' && r.approval_status === 'approved') ||
          ownedRows.find((r) => r.status === 'active') ||
          ownedRows[0];
        if (preferredOwned?.id) {
          resolvedFacilityId = String(preferredOwned.id);
        } else {
          const userEmail = String(profileRow.email || authData.user.email || '').trim().toLowerCase();
          if (userEmail) {
            const emailRes = await supabase
              .from('facilities')
              .select('id, status, approval_status')
              .ilike('email', userEmail)
              .limit(5);
            let emailRows = !emailRes.error && Array.isArray(emailRes.data) ? emailRes.data : [];
            if (emailRows.length === 0) {
              const cfgEmailRes = await supabase
                .from('facilities')
                .select('id, status, approval_status')
                .ilike('consultation_config->>admin_email', userEmail)
                .limit(5);
              if (!cfgEmailRes.error && Array.isArray(cfgEmailRes.data)) {
                emailRows = cfgEmailRes.data;
              }
            }
            const preferredEmail =
              emailRows.find((r) => r.status === 'active' && r.approval_status === 'approved') ||
              emailRows.find((r) => r.status === 'active') ||
              emailRows[0];
            if (preferredEmail?.id) {
              resolvedFacilityId = String(preferredEmail.id);
            }
          }
        }
      }

      const fullName =
        [profileRow.first_name, profileRow.last_name].filter(Boolean).join(' ').trim() ||
        String(profileRow.full_name || '').trim() ||
        String(authData.user.user_metadata?.full_name || '').trim() ||
        (authData.user.email ? authData.user.email.split('@')[0] : 'Facility User');

      const userSession: UserSession = {
        id: authData.user.id,
        pharmacy_id: resolvedFacilityId || (mappedRole === 'superadmin' ? 'klinik_platform' : 'all'),
        name: fullName,
        email: profileRow.email || authData.user.email || rawId.toLowerCase(),
        role: mappedRole,
        phone: profileRow.phone || authData.user.phone || '',
        status: 'active',
        mfa_enabled: false,
        last_login: new Date().toISOString(),
        created_at: profileRow.created_at || authData.user.created_at || new Date().toISOString(),
      };

      setSession(userSession, rememberFacility, undefined, authData.session.access_token);

      if (typeof window !== 'undefined') {
        if (rememberFacility) {
          localStorage.setItem('afyaconnect_remember_facility_email', rawId);
        } else {
          localStorage.removeItem('afyaconnect_remember_facility_email');
        }
      }

        onLogin(userSession);
      },
      {
        showErrorToast: false,
        onError: (mapped) => {
          setLoginError(mapped.message);
        },
      }
    );
  };

  const openCustomerAuth = (mode: 'login-password' | 'login-otp' | 'register' | 'forgot-password') => {
    setCustomerModalMode(mode);
    setIsCustomerModalOpen(true);
  };

  // Ensure view scrolls directly to top when switching between portal doors
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activePortalDoor]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between px-4 py-3 sm:px-6 sm:py-4 lg:px-8 lg:py-5">
      {/* Top Bar Brand with Klinik Telehealth Logo */}
      <header className="max-w-7xl w-full mx-auto flex items-center justify-between gap-3 sm:gap-6 pb-3 sm:pb-4 border-b border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-white rounded-xl p-1 sm:p-1.5 shadow-sm border border-slate-700/60 flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/Klinik-Telehealth-LOGO_61b54137.webp"
              alt="Klinik Telehealth"
              decoding="async"
              className="h-8 sm:h-10 w-auto object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight bg-white px-2.5 py-0.5 rounded-lg shadow-sm leading-tight shrink-0">
                <span className="text-black">Afya</span>
                <span className="text-[#00A3FF]">Connect</span>
              </h1>
              <span className="hidden sm:inline text-[11px] font-medium text-cyan-300/90 whitespace-nowrap">
                Powered by Klinik Telehealth
              </span>
            </div>
            <p className="hidden md:block text-xs text-slate-400 mt-0.5 truncate">
              Healthcare made simple, connected and accessible
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
          {activePortalDoor !== 'selector' && (
            <button
              type="button"
              onClick={() => {
                setActivePortalDoor('selector');
                setLoginError(null);
                setDetectedPatientAccount(null);
                setDetectedCourierAccount(null);
                setDetectedFacilityRedirect(null);
                setDetectedStaffAccount(null);
                setCourierError(null);
              }}
              className="flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/80 font-medium transition-colors cursor-pointer text-xs whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="hidden sm:inline">Back to Portal Selection</span>
              <span className="sm:hidden">Back</span>
            </button>
          )}

          {activePortalDoor !== 'superadmin' && (
            <button
              type="button"
              onClick={() => {
                setActivePortalDoor('superadmin');
                setLoginError(null);
                setDetectedPatientAccount(null);
                setDetectedCourierAccount(null);
                setDetectedFacilityRedirect(null);
                setDetectedStaffAccount(null);
                setCourierError(null);
              }}
              className="flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 hover:text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
              aria-label="Open Klinik Staff Sign In"
              title="Sign in for all activated Klinik staff, Group CEO, Finance & Platform SuperAdmin"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Klinik Staff Sign In</span>
              <ChevronRight className="w-3.5 h-3.5 text-amber-300 shrink-0 hidden sm:inline" />
            </button>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl w-full mx-auto my-auto py-4 sm:py-5 lg:py-4 flex flex-col items-center justify-center">
        {/* Inactivity Alert / Notice */}
        {inactivityLoggedOut && (
          <div className="w-full mb-6 p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-amber-100">Session Expired</span>
              <p className="text-[11px] text-amber-300/80 mt-0.5">
                Your session was securely logged off due to inactivity to protect sensitive health data. Please select your portal to continue.
              </p>
            </div>
          </div>
        )}

        {logoutNotice && !inactivityLoggedOut && (
          <div className="w-full mb-6 p-3.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-300 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{logoutNotice}</span>
          </div>
        )}

        {/* VIEW 1: DEDICATED FACILITY OR SUPER ADMIN SIGN IN PAGE */}
        {activePortalDoor === 'facility' || activePortalDoor === 'superadmin' ? (
          <div className="w-full max-w-lg mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 shadow-2xl border border-slate-200">
              {/* Card Header */}
              <div className="pb-5 border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  {activePortalDoor === 'superadmin' ? (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-[10px] text-amber-900 font-semibold uppercase tracking-wider">
                      <ShieldCheck className="w-3 h-3 text-amber-600" />
                      <span>Klinik Staff &amp; Platform Governance</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] text-red-700 font-semibold uppercase tracking-wider">
                      <Building2 className="w-3 h-3 text-red-600" />
                      <span>Facility portal</span>
                    </div>
                  )}
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    {activePortalDoor === 'superadmin'
                      ? 'Sign in to Klinik Staff Portal'
                      : 'Sign in to Facility workspace'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activePortalDoor === 'superadmin'
                      ? 'For all activated Klinik internal staff'
                      : 'Enter authorized facility credentials (SuperAdmin, Admin, Pharmacist, Assistant).'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalDoor('selector');
                    setLoginError(null);
                    setDetectedPatientAccount(null);
                    setDetectedFacilityRedirect(null);
                  }}
                  className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Application Rejected Banner */}
              {rejectedPharmacy && (
                <div className="my-4 p-4 bg-rose-50 border-2 border-rose-300 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-rose-950">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Action Required: Facility Needs Correction</span>
                  </div>
                  <p className="text-slate-700 text-xs">
                    Your application for <strong>{rejectedPharmacy.name}</strong> requires updates:
                  </p>
                  <div className="p-2.5 bg-white rounded-lg border border-rose-200 text-rose-950 font-mono text-[11px]">
                    {rejectionFeedback || rejectedPharmacy.rejection_reason}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsSelfSignUpOpen(true)}
                    className="w-full py-2 px-3 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Correct Documents &amp; Resubmit</span>
                  </button>
                </div>
              )}

              {/* Cross-Portal Block: Customer / Patient Account Detected */}
              {detectedPatientAccount && (
                <div className="my-4 p-4 bg-cyan-50 border-2 border-[#00A3FF] rounded-xl space-y-2.5 text-xs text-slate-800 animate-in fade-in duration-200 shadow-sm">
                  <div className="flex items-center gap-2 font-bold text-cyan-950">
                    <HeartPulse className="w-4 h-4 text-[#00A3FF] shrink-0" />
                    <span>Customer / Patient Account Detected</span>
                  </div>
                  <p className="text-slate-700 text-xs leading-relaxed">
                    <strong>{detectedPatientAccount.email}</strong> is registered as a personal patient account. Facility login is restricted exclusively to authorized clinical and dispensary personnel.
                  </p>
                  <div className="p-2.5 bg-white rounded-lg border border-cyan-200 text-cyan-950 text-[11px] font-mono leading-relaxed">
                    {detectedPatientAccount.message}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDetectedPatientAccount(null);
                      openCustomerAuth('login-password');
                    }}
                    className="w-full py-2.5 px-4 bg-gradient-to-r from-[#00A3FF] via-cyan-500 to-teal-500 hover:from-[#0092ee] hover:to-teal-400 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                  >
                    <span>Switch to Option B: Customer / Patient Portal →</span>
                  </button>
                </div>
              )}

              {/* Cross-Portal Block: Fleet Courier Account Detected */}
              {detectedCourierAccount && (
                <div className="my-4 p-4 bg-emerald-50 border-2 border-emerald-300 rounded-xl space-y-2.5 text-xs text-slate-800 animate-in fade-in duration-200 shadow-sm">
                  <div className="flex items-center gap-2 font-bold text-emerald-950">
                    <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Fleet Courier Account Detected</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-emerald-200 text-emerald-950 text-xs font-medium leading-relaxed">
                    {detectedCourierAccount.message}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCourierInput(emailInput);
                      setCourierPassword(passwordInput);
                      setActivePortalDoor('courier');
                      setDetectedCourierAccount(null);
                    }}
                    className="w-full py-2.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                  >
                    <span>Switch to Option C: Fleet Courier Portal →</span>
                  </button>
                </div>
              )}

              {/* Cross-Portal Block: Facility Staff on Super Admin Door */}
              {detectedFacilityRedirect && (
                <div className="my-4 p-4 bg-rose-50 border-2 border-red-300 rounded-xl space-y-2.5 text-xs text-slate-800 animate-in fade-in duration-200 shadow-sm">
                  <div className="flex items-center gap-2 font-bold text-red-950">
                    <Building2 className="w-4 h-4 text-red-600 shrink-0" />
                    <span>Facility Staff Account Detected</span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-red-200 text-red-900 text-xs font-medium leading-relaxed">
                    {detectedFacilityRedirect.message}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePortalDoor('facility');
                      setDetectedFacilityRedirect(null);
                      setLoginError(null);
                    }}
                    className="w-full py-2.5 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                  >
                    <span>Switch to Option A: Facility / Pharmacy Portal →</span>
                  </button>
                </div>
              )}

              {loginError && (
                <div className="my-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              {/* Login Form */}
              <form ref={facilityForm.formRef} noValidate onSubmit={handleFacilitySubmit} className="space-y-4 mt-5">
                <div>
                  <label htmlFor="facility-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {activePortalDoor === 'superadmin'
                      ? 'Official Klinik Email Address'
                      : 'Registered Facility Email Address'}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      id="facility-email"
                      name="email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        facilityForm.clearFieldError('email');
                        setLoginError(null);
                        if (detectedPatientAccount) setDetectedPatientAccount(null);
                        if (detectedFacilityRedirect) setDetectedFacilityRedirect(null);
                      }}
                      placeholder={
                        activePortalDoor === 'superadmin'
                          ? 'staff@klinik.co.ke'
                          : 'admin@pharmacy.co.ke'
                      }
                      className={getInputErrorClass(
                        facilityForm.fieldErrors.email,
                        `w-full min-h-[44px] pl-10 pr-3.5 py-2.5 border rounded-lg text-slate-900 text-sm focus:ring-2 focus:outline-none`,
                        `border-slate-300 ${
                          activePortalDoor === 'superadmin'
                            ? 'focus:border-amber-600 focus:ring-amber-500/20'
                            : 'focus:border-red-600 focus:ring-red-600/20'
                        }`
                      )}
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                  <FormFieldError message={facilityForm.fieldErrors.email} />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="facility-password" className="block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => openPasswordResetModal('facility')}
                      className="text-xs text-red-600 hover:text-red-700 font-semibold hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      id="facility-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        facilityForm.clearFieldError('password');
                        setLoginError(null);
                        if (detectedPatientAccount) setDetectedPatientAccount(null);
                        if (detectedFacilityRedirect) setDetectedFacilityRedirect(null);
                      }}
                      placeholder={
                        activePortalDoor === 'superadmin'
                          ? 'Enter your Klinik staff password'
                          : 'Enter staff password'
                      }
                      className={getInputErrorClass(
                        facilityForm.fieldErrors.password,
                        `w-full min-h-[44px] pl-10 pr-11 py-2.5 border rounded-lg text-slate-900 text-sm focus:ring-2 focus:outline-none`,
                        `border-slate-300 ${
                          activePortalDoor === 'superadmin'
                            ? 'focus:border-amber-600 focus:ring-amber-500/20'
                            : 'focus:border-red-600 focus:ring-red-600/20'
                        }`
                      )}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer p-1.5 rounded-md"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <FormFieldError message={facilityForm.fieldErrors.password} />
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberFacility}
                    onChange={(e) => setRememberFacility(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600">
                    Remember me on this device
                  </span>
                </label>

                <HoneypotFields controller={botDefense} />
                <BotDefenseGuard controller={botDefense} />

                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={facilityForm.isSubmitting}
                    isSlow={facilityForm.isSlow}
                    disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                    label={activePortalDoor === 'superadmin' ? 'Sign In to Klinik Staff Portal' : 'Sign In to Facility Workspace'}
                    loadingLabel="Authenticating..."
                    icon={<ArrowRight className="w-4 h-4" />}
                    className={`w-full min-h-[44px] py-3 px-4 font-semibold rounded-lg shadow-md text-sm ${
                      activePortalDoor === 'superadmin'
                        ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-bold shadow-amber-950/30'
                        : 'bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white shadow-red-950/40'
                    }`}
                  />
                </div>
              </form>

              {/* Bottom Actions */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-3">
                  {activePortalDoor !== 'superadmin' && (
                    <div className="flex items-center gap-1.5">
                      <span>New pharmacy?</span>
                      <button
                        type="button"
                        onClick={() => setIsSelfSignUpOpen(true)}
                        className="text-red-600 hover:text-red-700 font-semibold hover:underline cursor-pointer"
                      >
                        Register facility →
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowInviteModal(true);
                      setInviteDetails(null);
                      setInviteError(null);
                      setInviteSuccess(null);
                    }}
                    className="text-slate-700 hover:text-slate-900 font-semibold hover:underline cursor-pointer"
                  >
                    Activate Klinik Staff Invite
                  </button>
                </div>
                {activePortalDoor === 'superadmin' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePortalDoor('facility');
                      setLoginError(null);
                      setDetectedFacilityRedirect(null);
                    }}
                    className="text-red-700 hover:text-red-800 font-medium hover:underline cursor-pointer"
                  >
                    Switch to Facility Portal →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActivePortalDoor('selector');
                      openCustomerAuth('login-password');
                    }}
                    className="text-cyan-700 hover:text-cyan-800 font-medium hover:underline cursor-pointer"
                  >
                    Switch to Customer Portal →
                  </button>
                )}
              </div>
            </div>

            {/* Quick Back to Portal Selection */}
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setActivePortalDoor('selector');
                  setLoginError(null);
                  setDetectedPatientAccount(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Portal Selection</span>
              </button>
            </div>
          </div>
        ) : activePortalDoor === 'courier' ? (
          /* VIEW 2: DEDICATED COURIER & RIDER SIGN IN PAGE */
          <div className="w-full max-w-lg mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 shadow-2xl border border-slate-200">
              {/* Card Header */}
              <div className="pb-5 border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-700 font-semibold uppercase tracking-wider">
                    <Truck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Courier Fleet Dispatch Door</span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    Sign in to Courier Portal
                  </h2>
                  <p className="text-xs text-slate-500">
                    Dedicated mobile dispatch workspace for verified fleet riders and logistics partners.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalDoor('selector');
                    setCourierError(null);
                    setDetectedStaffAccount(null);
                  }}
                  className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {/* Cross-Portal Block: Facility Staff or Patient Account Detected */}
              {detectedStaffAccount && (
                <div className="my-4 p-4 bg-rose-50 border-2 border-rose-300 rounded-xl space-y-2.5 text-xs text-slate-800 animate-in fade-in duration-200 shadow-sm">
                  <div className="flex items-center gap-2 font-bold text-rose-950">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      {detectedStaffAccount.recommended_portal === 'patient'
                        ? 'Customer / Patient Account Detected'
                        : 'Facility / Platform Staff Account Detected'}
                    </span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-rose-200 text-rose-900 text-xs font-medium leading-relaxed">
                    {detectedStaffAccount.message}
                  </div>
                  {detectedStaffAccount.recommended_portal === 'patient' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDetectedStaffAccount(null);
                        openCustomerAuth('login-password');
                      }}
                      className="w-full py-2.5 px-4 bg-gradient-to-r from-[#00A3FF] via-cyan-500 to-teal-500 hover:from-[#0092ee] hover:to-teal-400 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                    >
                      <span>Switch to Option B: Customer / Patient Portal →</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEmailInput(courierInput);
                        setPasswordInput(courierPassword);
                        setActivePortalDoor('facility');
                        setDetectedStaffAccount(null);
                      }}
                      className="w-full py-2.5 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                    >
                      <span>Switch to Option A: Facility / Pharmacy Login →</span>
                    </button>
                  )}
                </div>
              )}

              {/* Courier Error Alert */}
              {courierError && (
                <div className="my-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-semibold text-rose-950">Courier Sign-In Unsuccessful</span>
                    <p className="text-rose-700 text-[11px] leading-relaxed">{courierError}</p>
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form ref={courierForm.formRef} noValidate onSubmit={handleCourierSubmit} className="space-y-4 pt-4">
                <div>
                  <label htmlFor="courier-identifier" className="block text-xs font-semibold text-slate-700 mb-1">
                    Registered Courier Email Address *
                  </label>
                  <div className="relative">
                    <Truck className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input
                      id="courier-identifier"
                      name="courierInput"
                      type="email"
                      value={courierInput}
                      onChange={(e) => {
                        setCourierInput(e.target.value);
                        courierForm.clearFieldError('courierInput');
                        setCourierError(null);
                      }}
                      placeholder="rider@fleet.co.ke"
                      className={getInputErrorClass(
                        courierForm.fieldErrors.courierInput,
                        'w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 font-medium text-slate-900',
                        'border-slate-300 focus:ring-emerald-500 focus:border-transparent'
                      )}
                      autoComplete="email"
                    />
                  </div>
                  <FormFieldError message={courierForm.fieldErrors.courierInput} />
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Sign in with your Supabase courier email and password.
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="courier-password" className="block text-xs font-semibold text-slate-700">
                      Password *
                    </label>
                    <button
                      type="button"
                      onClick={() => openPasswordResetModal('courier')}
                      className="text-xs text-emerald-700 hover:text-emerald-800 font-semibold hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Key className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input
                      id="courier-password"
                      name="courierPassword"
                      type={showCourierPassword ? 'text' : 'password'}
                      value={courierPassword}
                      onChange={(e) => {
                        setCourierPassword(e.target.value);
                        courierForm.clearFieldError('courierPassword');
                        setCourierError(null);
                      }}
                      placeholder="••••••••••••"
                      className={getInputErrorClass(
                        courierForm.fieldErrors.courierPassword,
                        'w-full min-h-[44px] pl-9 pr-11 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 font-mono text-slate-900',
                        'border-slate-300 focus:ring-emerald-500 focus:border-transparent'
                      )}
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCourierPassword(!showCourierPassword)}
                      aria-label={showCourierPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer p-1.5 rounded-md"
                    >
                      {showCourierPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <FormFieldError message={courierForm.fieldErrors.courierPassword} />
                </div>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberCourier}
                    onChange={(e) => setRememberCourier(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs text-slate-600">
                    Remember my Rider ID on this device
                  </span>
                </label>

                <HoneypotFields controller={botDefense} />
                <BotDefenseGuard controller={botDefense} />

                <div className="w-full [&>div]:items-stretch mt-2">
                  <FormSubmitButton
                    isSubmitting={courierForm.isSubmitting}
                    isSlow={courierForm.isSlow}
                    disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                    label="Sign in to Courier Workspace"
                    loadingLabel="Authenticating Courier..."
                    icon={<ArrowRight className="w-4 h-4" />}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow-xs"
                  />
                </div>
              </form>

              {/* Bottom Actions */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
                <div className="space-y-1.5">
                  <div className="text-[11px] text-slate-600">
                    Invitation-only portal: Courier accounts require an active record in Fleet Invites (<span className="font-mono">courier_invites</span>).
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCourierInviteModal(true);
                      setCourierInviteVerified(null);
                      setCourierInviteError(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Have a Fleet Invite? Activate Courier Account →</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalDoor('selector');
                  }}
                  className="text-emerald-700 hover:text-emerald-800 font-medium hover:underline cursor-pointer shrink-0"
                >
                  ← Other Portals
                </button>
              </div>
            </div>

            {/* Quick Back to Portal Selection */}
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setActivePortalDoor('selector');
                  setCourierError(null);
                  setDetectedStaffAccount(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Portal Selection</span>
              </button>
            </div>
          </div>
        ) : (
          /* VIEW 3: THREE-DOOR ACCESS CARDS SELECTOR */
          <div className="w-full animate-in fade-in duration-200">
            {/* HERO INTRO */}
            <div className="text-center mb-4 sm:mb-5 lg:mb-6 max-w-2xl mx-auto">
              <h2 className="text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold tracking-tight text-white leading-tight [text-wrap:balance]">
                Welcome to AfyaConnect
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                Your Platform for Telehealth, Pharmacy, Therapy &amp; Medicine delivery Services
              </p>
            </div>

            {/* THREE-DOOR ACCESS CARDS
                Mobile (<768px): 1-col stacked — Customer (order-1), Facility (order-2), Courier (order-3)
                Tablet (768px–1023px): 2-col balanced — Customer & Facility side-by-side in row 1, Courier full-width horizontal in row 2
                Desktop (>=1024px): 3-col — Facility (lg:order-1), Customer (lg:order-2), Courier (lg:order-3)
            */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-stretch">
              {/* OPTION A: Pharmacy & Facility Portal */}
              <section
                aria-label="Pharmacy and Facility Portal"
                className="order-2 lg:order-1 h-full bg-gradient-to-b from-slate-900 via-slate-900 to-rose-950/30 border border-rose-900/40 hover:border-red-500/80 rounded-2xl p-5 xl:p-6 flex flex-col justify-between transition-all duration-200 shadow-lg hover:shadow-red-950/30 relative group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/25 text-red-500 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-300/90 text-right">
                      <span>Option A</span>
                      <span aria-hidden="true" className="text-red-500/60">·</span>
                      <span>Facility Portal</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-rose-300/80 mb-0.5">
                      Authorised Facility &amp; Clinical Staff
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-red-400 transition-colors leading-snug">
                      Pharmacy &amp; Facility Portal
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      For pharmacies, healthcare centres, doctors, clinical pharmacists, nutritionists, counsellors and facility admins.
                    </p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-300 pt-2.5 border-t border-slate-800/80">
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <span>Facility-specific auth &amp; multi-tenant operations</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Package className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <span>Inventory, POS, services &amp; stock management</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Stethoscope className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <span>Rx dispensing &amp; physical/virtual consultations</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <FileText className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <span>Corporate client whitelisting &amp; billing</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <BarChart3 className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                      <span>Facility analytics &amp; compliance reports</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-800 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setActivePortalDoor('facility')}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-semibold rounded-xl transition-all shadow-md shadow-red-950/40 flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                  >
                    <span>Continue to Facility Portal</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>

                  <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                    <span className="truncate">New pharmacy or centre?</span>
                    <button
                      type="button"
                      onClick={() => setIsSelfSignUpOpen(true)}
                      className="text-red-400 hover:text-red-300 font-semibold hover:underline cursor-pointer py-1 px-1.5 rounded whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
                    >
                      Register Facility →
                    </button>
                  </div>
                </div>
              </section>

              {/* OPTION B: Customer & Patient Portal (Order 1 on mobile & tablet, Order 2 on desktop) */}
              <section
                aria-label="Customer and Patient Portal"
                className="order-1 lg:order-2 h-full bg-gradient-to-b from-slate-900 via-slate-900 to-cyan-950/35 border border-cyan-800/40 hover:border-[#00A3FF]/90 rounded-2xl p-5 xl:p-6 flex flex-col justify-between transition-all duration-200 shadow-lg hover:shadow-cyan-950/35 relative group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-[#00A3FF] flex items-center justify-center shrink-0">
                      <HeartPulse className="w-5 h-5" />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-cyan-300/90 text-right">
                      <span>Option B</span>
                      <span aria-hidden="true" className="text-cyan-500/60">·</span>
                      <span>Patient Portal</span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-cyan-300/80 mb-0.5">
                      Personal Health Account
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-[#00A3FF] transition-colors leading-snug">
                      Customer &amp; Patient Portal
                    </h3>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                      Access medicines, upload prescriptions, consult verified healthcare professionals and track your care in one account.
                    </p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-300 pt-2.5 border-t border-slate-800/80">
                    <li className="flex items-start gap-2">
                      <Smartphone className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>Secure personal &amp; corporate-covered account</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Pill className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>Prescription uploads &amp; OTC medicine orders</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>Nearby participating pharmacies &amp; clinics</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Stethoscope className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>Physical, video, phone &amp; chat consultations</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Truck className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>Live order &amp; delivery tracking</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-800 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => openCustomerAuth('login-password')}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-gradient-to-r from-[#00A3FF] via-cyan-500 to-teal-500 hover:from-[#0092ee] hover:to-teal-400 text-white font-bold rounded-xl transition-all shadow-md shadow-cyan-950/50 flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                  >
                    <span>Continue as Customer</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openCustomerAuth('register')}
                    className="w-full min-h-[38px] py-1.5 px-3 border border-[#00A3FF]/40 hover:bg-cyan-950/40 text-cyan-300 hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Create Free Account →</span>
                  </button>
                </div>
              </section>

              {/* OPTION C: Fleet Courier & Rider Portal (Spans 2 columns cleanly on tablet md, 1 column on desktop lg) */}
              <section
                aria-label="Fleet Courier and Rider Portal"
                className="order-3 md:col-span-2 lg:col-span-1 lg:order-3 h-full bg-gradient-to-b from-slate-900 via-slate-900 to-emerald-950/35 border border-emerald-800/40 hover:border-emerald-500/90 rounded-2xl p-5 xl:p-6 flex flex-col justify-between transition-all duration-200 shadow-lg hover:shadow-emerald-950/35 relative group"
              >
                <div className="space-y-3 md:grid md:grid-cols-12 md:gap-5 md:space-y-0 lg:flex lg:flex-col lg:space-y-3">
                  <div className="md:col-span-5 lg:col-span-12 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
                        <Truck className="w-5 h-5" />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300/90 text-right">
                        <span>Option C</span>
                        <span aria-hidden="true" className="text-emerald-500/60">·</span>
                        <span>Courier Portal</span>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-medium text-emerald-300/80 mb-0.5">
                        Invitation &amp; Fleet Clearance Required
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-emerald-400 transition-colors leading-snug">
                        Fleet Courier &amp; Rider Portal
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                        Dedicated delivery workspace for authorised pharmacy delivery partners, fleet operators and approved riders.
                      </p>
                    </div>
                  </div>

                  <ul className="space-y-1.5 text-xs text-slate-300 pt-2.5 border-t border-slate-800/80 md:col-span-7 md:border-t-0 md:border-l md:pl-5 md:pt-0 lg:border-l-0 lg:pl-0 lg:pt-2.5 lg:border-t">
                    <li className="flex items-start gap-2">
                      <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Assigned pharmacy delivery orders</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Accept or reject dispatch assignments</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Delivery directions &amp; live status updates</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>OTP handover verification &amp; delivery fee tracking</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>Strict patient privacy (no clinical record access)</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-800 space-y-2.5 md:flex md:items-center md:justify-between md:gap-4 md:space-y-0 lg:block lg:space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setActivePortalDoor('courier')}
                    className="w-full md:w-auto md:flex-1 lg:w-full min-h-[44px] py-2.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl transition-all shadow-md shadow-emerald-950/50 flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                  >
                    <span>Continue as Courier Rider</span>
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  </button>

                  <div className="text-center md:text-right lg:text-center pt-1 md:pt-0 lg:pt-1 text-[11px] text-slate-400 shrink-0">
                    <span>Approved fleet partners &amp; verified riders only</span>
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-7xl w-full mx-auto pt-3 sm:pt-4 border-t border-slate-800/80 flex flex-col md:flex-row items-center justify-between text-[11px] text-slate-400 gap-2.5">
        <div className="text-center md:text-left whitespace-nowrap">
          © 2026 Klinik Telehealth Ltd · AfyaConnect Platform
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5 text-slate-300 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Built with Kenya healthcare privacy &amp; regulatory compliance in mind.</span>
          </span>
          <span className="hidden sm:inline text-slate-600">·</span>
          <div className="flex items-center gap-2.5 flex-wrap justify-center">
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/privacy-policy');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-cyan-400 hover:text-cyan-300 hover:underline font-medium cursor-pointer whitespace-nowrap"
            >
              Privacy Policy
            </a>
            <span className="text-slate-600">·</span>
            <a
              href="/terms-of-service"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/terms-of-service');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-cyan-400 hover:text-cyan-300 hover:underline font-medium cursor-pointer whitespace-nowrap"
            >
              Terms of Service
            </a>
            <span className="text-slate-600">·</span>
            <a
              href="/return-refund-policy"
              onClick={(e) => {
                e.preventDefault();
                window.history.pushState({}, '', '/return-refund-policy');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
              className="text-cyan-400 hover:text-cyan-300 hover:underline font-medium cursor-pointer whitespace-nowrap"
            >
              Return &amp; Refund Policy
            </a>
          </div>
        </div>
      </footer>

      {/* Facility / Courier Password Reset Modal */}
      {resetModalPortal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Password Reset"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
        >
          <div className="bg-white text-slate-900 rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full max-h-[92dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className={`p-5 text-white flex items-center justify-between ${resetModalPortal === 'facility' ? 'bg-gradient-to-r from-red-600 to-rose-700' : 'bg-gradient-to-r from-emerald-600 to-teal-700'}`}>
              <div className="flex items-center gap-2.5">
                <Key className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-sm">
                    {resetModalPortal === 'facility' ? 'Reset Facility Staff Password' : 'Reset Fleet Courier Password'}
                  </h3>
                  <p className="text-[11px] text-white/85">
                    Secure token-verified credential recovery
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalPortal(null)}
                aria-label="Close password reset dialog"
                className="p-1 rounded-full hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {resetError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{resetError}</span>
                </div>
              )}

              {resetSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p>{resetSuccessMsg}</p>
                    {resetDevToken && (
                      <p className="font-mono text-[11px] bg-white px-2 py-1 rounded border border-emerald-200">
                        Verification Token: <strong>{resetDevToken}</strong>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {resetStep === 'request' && (
                <form ref={resetReqForm.formRef} noValidate onSubmit={handleRequestPasswordReset} className="space-y-4">
                  <div>
                    <label htmlFor="reset-email-input" className="block font-semibold text-slate-700 mb-1.5">
                      Registered Email Address *
                    </label>
                    <input
                      id="reset-email-input"
                      name="resetEmail"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        resetReqForm.clearFieldError('resetEmail');
                        setResetError(null);
                      }}
                      placeholder={resetModalPortal === 'facility' ? 'pharmacist@pharmacy.co.ke' : 'rider@fleet.co.ke'}
                      className={getInputErrorClass(
                        resetReqForm.fieldErrors.resetEmail,
                        'w-full min-h-[44px] px-3.5 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2',
                        'border-slate-300 focus:ring-slate-400'
                      )}
                    />
                    <FormFieldError message={resetReqForm.fieldErrors.resetEmail} />
                  </div>
                  <HoneypotFields controller={botDefense} />
                  <BotDefenseGuard controller={botDefense} />
                  <div className="w-full [&>div]:items-stretch">
                    <FormSubmitButton
                      isSubmitting={resetReqForm.isSubmitting}
                      isSlow={resetReqForm.isSlow}
                      disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                      label="Request Reset Token"
                      loadingLabel="Sending Reset Token..."
                      className={`w-full min-h-[44px] py-2.5 px-4 text-white font-semibold rounded-lg text-sm ${resetModalPortal === 'facility' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
                    />
                  </div>
                </form>
              )}

              {resetStep === 'confirm' && (
                <form ref={resetConfForm.formRef} noValidate onSubmit={handleConfirmPasswordReset} className="space-y-3.5">
                  <div>
                    <label htmlFor="reset-token-input" className="block font-semibold text-slate-700 mb-1">
                      Reset Verification Token *
                    </label>
                    <input
                      id="reset-token-input"
                      name="resetToken"
                      type="text"
                      value={resetToken}
                      onChange={(e) => {
                        setResetToken(e.target.value);
                        resetConfForm.clearFieldError('resetToken');
                        setResetError(null);
                      }}
                      placeholder="RST-..."
                      className={getInputErrorClass(
                        resetConfForm.fieldErrors.resetToken,
                        'w-full min-h-[42px] px-3 py-2 border rounded-lg font-mono text-xs focus:outline-none focus:ring-2',
                        'border-slate-300 focus:ring-slate-400'
                      )}
                    />
                    <FormFieldError message={resetConfForm.fieldErrors.resetToken} />
                  </div>
                  <div>
                    <label htmlFor="reset-new-password" className="block font-semibold text-slate-700 mb-1">
                      New Password (min 6 characters) *
                    </label>
                    <div className="relative">
                      <input
                        id="reset-new-password"
                        name="resetNewPassword"
                        type={showResetPassword ? 'text' : 'password'}
                        value={resetNewPassword}
                        onChange={(e) => {
                          setResetNewPassword(e.target.value);
                          resetConfForm.clearFieldError('resetNewPassword');
                          setResetError(null);
                        }}
                        placeholder="••••••••"
                        className={getInputErrorClass(
                          resetConfForm.fieldErrors.resetNewPassword,
                          'w-full min-h-[42px] pl-3 pr-10 py-2 border rounded-lg text-xs focus:outline-none focus:ring-2',
                          'border-slate-300 focus:ring-slate-400'
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetPassword((prev) => !prev)}
                        aria-label={showResetPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <FormFieldError message={resetConfForm.fieldErrors.resetNewPassword} />
                  </div>
                  <div>
                    <label htmlFor="reset-confirm-password" className="block font-semibold text-slate-700 mb-1">
                      Confirm New Password *
                    </label>
                    <div className="relative">
                      <input
                        id="reset-confirm-password"
                        name="resetConfirmPassword"
                        type={showResetConfirmPassword ? 'text' : 'password'}
                        value={resetConfirmPassword}
                        onChange={(e) => {
                          setResetConfirmPassword(e.target.value);
                          resetConfForm.clearFieldError('resetConfirmPassword');
                          setResetError(null);
                        }}
                        placeholder="••••••••"
                        className={getInputErrorClass(
                          resetConfForm.fieldErrors.resetConfirmPassword,
                          'w-full min-h-[42px] pl-3 pr-10 py-2 border rounded-lg text-xs focus:outline-none focus:ring-2',
                          'border-slate-300 focus:ring-slate-400'
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => setShowResetConfirmPassword((prev) => !prev)}
                        aria-label={showResetConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showResetConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <FormFieldError message={resetConfForm.fieldErrors.resetConfirmPassword} />
                  </div>
                  <div className="w-full [&>div]:items-stretch">
                    <FormSubmitButton
                      isSubmitting={resetConfForm.isSubmitting}
                      isSlow={resetConfForm.isSlow}
                      label="Confirm Password Reset"
                      loadingLabel="Updating Password..."
                      className={`w-full min-h-[44px] py-2.5 px-4 text-white font-semibold rounded-lg text-sm ${resetModalPortal === 'facility' ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
                    />
                  </div>
                </form>
              )}

              {resetStep === 'done' && (
                <button
                  type="button"
                  onClick={() => setResetModalPortal(null)}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-sm cursor-pointer"
                >
                  Return to Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pharmacy Self Sign-Up Wizard Modal (lazy loaded on demand) */}
      {isSelfSignUpOpen && (
        <Suspense fallback={null}>
          <PharmacySelfSignUpModal
            isOpen={isSelfSignUpOpen}
            initialPharmacy={rejectedPharmacy}
            initialStep={rejectedPharmacy ? 7 : 1}
            onClose={() => {
              setIsSelfSignUpOpen(false);
              setRejectedPharmacy(null);
              setRejectionFeedback(null);
            }}
            onSuccess={(user) => {
              setIsSelfSignUpOpen(false);
              onLogin(user);
            }}
          />
        </Suspense>
      )}

      {/* Customer / Patient Auth Modal (lazy loaded on demand) */}
      {isCustomerModalOpen && (
        <Suspense fallback={null}>
          <CustomerAuthModal
            isOpen={isCustomerModalOpen}
            initialMode={customerModalMode}
            onClose={() => setIsCustomerModalOpen(false)}
            onSwitchToFacility={() => {
              setIsCustomerModalOpen(false);
              setActivePortalDoor('facility');
            }}
            onSuccess={(user) => {
              setIsCustomerModalOpen(false);
              onLogin(user);
            }}
          />
        </Suspense>
      )}

      {/* Privacy Policy & Terms of Service Modals (lazy loaded on demand) */}
      {showPrivacyModal && (
        <Suspense fallback={null}>
          <PrivacyPolicyModal isOpen={showPrivacyModal} onClose={() => setShowPrivacyModal(false)} />
        </Suspense>
      )}
      {showTermsModal && (
        <Suspense fallback={null}>
          <TermsOfServiceModal isOpen={showTermsModal} onClose={() => setShowTermsModal(false)} />
        </Suspense>
      )}

      {/* Klinik Internal Staff Invitation / Recovery Activation Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-slate-900 rounded-t-2xl sm:rounded-xl border border-slate-200 max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Activate Klinik Staff Account</h3>
                <p className="text-xs text-slate-500">Enter your invitation or recovery token to establish a strong password.</p>
              </div>
              <button type="button" onClick={() => setShowInviteModal(false)} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {inviteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">{inviteError}</div>
            )}
            {inviteSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">{inviteSuccess}</div>
            )}

            {!inviteDetails ? (
              <form
                ref={inviteVerifyForm.formRef}
                noValidate
                onSubmit={async (e) => {
                  e.preventDefault();
                  setInviteError(null);
                  const valid = inviteVerifyForm.validateFields([
                    { field: 'inviteToken', value: inviteToken, required: true },
                  ]);
                  if (!valid) return;
                  await inviteVerifyForm.runSubmit(
                    async () => {
                      const res = await api.verifyKlinikInvitation(inviteToken.trim());
                      setInviteDetails(res);
                    },
                    {
                      onError: (mapped) => setInviteError(mapped.message),
                    }
                  );
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invitation / Recovery Token *</label>
                  <input
                    name="inviteToken"
                    type="text"
                    value={inviteToken}
                    onChange={(e) => {
                      setInviteToken(e.target.value);
                      inviteVerifyForm.clearFieldError('inviteToken');
                      setInviteError(null);
                    }}
                    placeholder="KINV-... or KREC-..."
                    className={getInputErrorClass(
                      inviteVerifyForm.fieldErrors.inviteToken,
                      'w-full min-h-[44px] px-3 py-2 border rounded-lg font-mono text-sm focus:outline-none'
                    )}
                  />
                  <FormFieldError message={inviteVerifyForm.fieldErrors.inviteToken} />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={inviteVerifyForm.isSubmitting}
                    isSlow={inviteVerifyForm.isSlow}
                    label="Verify Invitation Token"
                    loadingLabel="Verifying Token..."
                    className="w-full min-h-[44px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs"
                  />
                </div>
              </form>
            ) : (
              <form
                ref={inviteAcceptForm.formRef}
                noValidate
                onSubmit={async (e) => {
                  e.preventDefault();
                  setInviteError(null);
                  const valid = inviteAcceptForm.validateFields([
                    { field: 'invitePassword', value: invitePassword, required: true, type: 'password', minLength: 8 },
                    {
                      field: 'inviteConfirmPassword',
                      value: inviteConfirmPassword,
                      required: true,
                      custom: (val) => (val !== invitePassword ? 'Passwords do not match' : null),
                    },
                  ]);
                  if (!valid) return;

                  await inviteAcceptForm.runSubmit(
                    async () => {
                      const bot_defense = await botDefense.consumeAndRefreshPayload();
                      const res = await api.acceptKlinikInvitation({
                        invitation_token: inviteToken.trim(),
                        official_email: inviteDetails.official_email,
                        new_password: invitePassword,
                        bot_defense,
                      });
                      setInviteSuccess(res.message);
                      setEmailInput(inviteDetails.official_email);
                      emitAppToast('Klinik staff account activated successfully', 'success');
                      setTimeout(() => {
                        setShowInviteModal(false);
                      }, 1200);
                    },
                    {
                      onError: (mapped) => {
                        botDefense.handleAuthError({ message: mapped.message });
                        setInviteError(mapped.message);
                      },
                    }
                  );
                }}
                className="space-y-3 text-xs"
              >
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="font-semibold text-slate-900">{inviteDetails.full_name} ({inviteDetails.employee_id})</div>
                  <div className="text-slate-600">{inviteDetails.department_name} · {inviteDetails.job_title}</div>
                  <div className="font-mono text-[11px] text-slate-500">{inviteDetails.official_email}</div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Strong Password (min 8 chars, upper, lower, digit, symbol) *</label>
                  <div className="relative">
                    <input
                      name="invitePassword"
                      type={showInvitePassword ? 'text' : 'password'}
                      value={invitePassword}
                      onChange={(e) => {
                        setInvitePassword(e.target.value);
                        inviteAcceptForm.clearFieldError('invitePassword');
                        setInviteError(null);
                      }}
                      className={getInputErrorClass(
                        inviteAcceptForm.fieldErrors.invitePassword,
                        'w-full min-h-[44px] pl-3 pr-10 py-2 border rounded-lg text-sm focus:outline-none'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowInvitePassword((prev) => !prev)}
                      aria-label={showInvitePassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showInvitePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <FormFieldError message={inviteAcceptForm.fieldErrors.invitePassword} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Confirm Strong Password *</label>
                  <div className="relative">
                    <input
                      name="inviteConfirmPassword"
                      type={showInviteConfirmPassword ? 'text' : 'password'}
                      value={inviteConfirmPassword}
                      onChange={(e) => {
                        setInviteConfirmPassword(e.target.value);
                        inviteAcceptForm.clearFieldError('inviteConfirmPassword');
                        setInviteError(null);
                      }}
                      className={getInputErrorClass(
                        inviteAcceptForm.fieldErrors.inviteConfirmPassword,
                        'w-full min-h-[44px] pl-3 pr-10 py-2 border rounded-lg text-sm focus:outline-none'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowInviteConfirmPassword((prev) => !prev)}
                      aria-label={showInviteConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showInviteConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <FormFieldError message={inviteAcceptForm.fieldErrors.inviteConfirmPassword} />
                </div>
                <HoneypotFields controller={botDefense} />
                <BotDefenseGuard controller={botDefense} />
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={inviteAcceptForm.isSubmitting}
                    isSlow={inviteAcceptForm.isSlow}
                    disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                    label="Activate & Set Password"
                    loadingLabel="Activating Account..."
                    className="w-full min-h-[44px] py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs"
                  />
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Klinik Internal Staff 2FA / MFA Challenge Modal */}
      {mfaChallenge && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-slate-900 rounded-t-2xl sm:rounded-xl border border-slate-200 max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Klinik Internal MFA Verification</h3>
                <p className="text-xs text-slate-500">{mfaChallenge.mfa_delivery_channel}</p>
              </div>
              <button type="button" onClick={() => setMfaChallenge(null)} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {mfaChallenge.staff_summary && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <div className="font-semibold text-slate-900">{mfaChallenge.staff_summary.full_name} ({mfaChallenge.staff_summary.employee_id})</div>
                <div className="text-slate-600">{mfaChallenge.staff_summary.department_name} · {mfaChallenge.staff_summary.job_title}</div>
              </div>
            )}
            {mfaChallenge.dev_otp && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                Verification OTP: <strong className="font-mono">{mfaChallenge.dev_otp}</strong>
              </div>
            )}
            {mfaError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">{mfaError}</div>
            )}
            <form
              ref={mfaForm.formRef}
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                setMfaError(null);
                const valid = mfaForm.validateFields([
                  { field: 'mfaOtpInput', value: mfaOtpInput, required: true },
                ]);
                if (!valid) return;

                await mfaForm.runSubmit(
                  async () => {
                    const bot_defense = await botDefense.consumeAndRefreshPayload();
                    const verified = await api.verifyKlinikMfa({
                      mfa_challenge_id: mfaChallenge.mfa_challenge_id,
                      otp_code: mfaOtpInput,
                      rememberMe: rememberFacility,
                      bot_defense,
                    });
                    setMfaChallenge(null);
                    onLogin(verified.user);
                  },
                  {
                    onError: (mapped) => {
                      botDefense.handleAuthError({ message: mapped.message });
                      setMfaError(mapped.message);
                    },
                  }
                );
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">6-Digit Authenticator OTP *</label>
                <input
                  name="mfaOtpInput"
                  type="text"
                  value={mfaOtpInput}
                  onChange={(e) => {
                    setMfaOtpInput(e.target.value);
                    mfaForm.clearFieldError('mfaOtpInput');
                    setMfaError(null);
                  }}
                  placeholder="Enter 6-digit OTP"
                  className={getInputErrorClass(
                    mfaForm.fieldErrors.mfaOtpInput,
                    'w-full min-h-[44px] px-3 py-2 border rounded-lg font-mono tracking-widest text-center text-base focus:outline-none'
                  )}
                />
                <FormFieldError message={mfaForm.fieldErrors.mfaOtpInput} />
              </div>
              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={mfaForm.isSubmitting}
                  isSlow={mfaForm.isSlow}
                  disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                  label="Verify & Sign In"
                  loadingLabel="Verifying..."
                  className="w-full min-h-[44px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Courier Invite-Only Registration Modal (checks public.courier_invites BEFORE calling signUp) */}
      {showCourierInviteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white text-slate-900 rounded-t-2xl sm:rounded-xl border border-slate-200 max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Courier Fleet Invite Activation</h3>
                <p className="text-xs text-slate-500">
                  Fleet clearance in <span className="font-mono">courier_invites</span> is verified before registration.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCourierInviteModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {courierInviteError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{courierInviteError}</span>
              </div>
            )}

            {!courierInviteVerified ? (
              <form
                ref={courierInviteVerifyForm.formRef}
                noValidate
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCourierInviteError(null);
                  const valid = courierInviteVerifyForm.validateFields([
                    { field: 'courierInviteEmail', value: courierInviteEmail, required: true, type: 'email' },
                  ]);
                  if (!valid) return;

                  await courierInviteVerifyForm.runSubmit(
                    async () => {
                      const cleanEmail = courierInviteEmail.trim().toLowerCase();
                      const check = await api.verifyCourierInvite({
                        email: cleanEmail,
                        invite_token: courierInviteToken.trim() || undefined,
                      });
                      if (!check.valid) {
                        setCourierInviteError('Invitation & Fleet Clearance Required');
                        return;
                      }
                      setCourierInviteVerified(check.invite || { email: cleanEmail });
                    },
                    {
                      onError: (mapped) => setCourierInviteError(mapped.message),
                    }
                  );
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invited Courier Email *</label>
                  <input
                    name="courierInviteEmail"
                    type="email"
                    value={courierInviteEmail}
                    onChange={(e) => {
                      setCourierInviteEmail(e.target.value);
                      courierInviteVerifyForm.clearFieldError('courierInviteEmail');
                      setCourierInviteError(null);
                    }}
                    placeholder="rider@fleet.co.ke"
                    className={getInputErrorClass(
                      courierInviteVerifyForm.fieldErrors.courierInviteEmail,
                      'w-full min-h-[44px] px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={courierInviteVerifyForm.fieldErrors.courierInviteEmail} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Invite Token / Clearance Code (if provided)</label>
                  <input
                    name="courierInviteToken"
                    type="text"
                    value={courierInviteToken}
                    onChange={(e) => {
                      setCourierInviteToken(e.target.value);
                      courierInviteVerifyForm.clearFieldError('courierInviteToken');
                    }}
                    placeholder="e.g. FLEET-INV-XXXX"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={courierInviteVerifyForm.isSubmitting}
                    isSlow={courierInviteVerifyForm.isSlow}
                    label="Verify Fleet Clearance"
                    loadingLabel="Checking fleet invite..."
                    className="w-full min-h-[44px] py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs"
                  />
                </div>
              </form>
            ) : (
              <form
                ref={courierInviteRegForm.formRef}
                noValidate
                onSubmit={async (e) => {
                  e.preventDefault();
                  setCourierInviteError(null);
                  const cleanEmail = courierInviteEmail.trim().toLowerCase();
                  const valid = courierInviteRegForm.validateFields([
                    { field: 'courierInviteFullName', value: courierInviteFullName, required: true },
                    { field: 'courierInvitePhone', value: courierInvitePhone, required: true, type: 'phone' },
                    { field: 'courierInvitePassword', value: courierInvitePassword, required: true, type: 'password', minLength: 6 },
                    {
                      field: 'courierInviteConfirmPassword',
                      value: courierInviteConfirmPassword,
                      required: true,
                      custom: (val) => (val !== courierInvitePassword ? 'Passwords do not match' : null),
                    },
                  ]);
                  if (!valid) return;

                  await courierInviteRegForm.runSubmit(
                    async () => {
                      const dup = await checkProfileDuplicatesInSupabase({
                        phone: courierInvitePhone.trim(),
                        email: cleanEmail,
                        roleFilter: 'courier',
                      });
                      if (dup.duplicateField === 'phone') {
                        courierInviteRegForm.failField(
                          'courierInvitePhone',
                          'This phone number is already registered to another courier. Please use a different number or search for the existing courier.'
                        );
                        return;
                      }
                      if (dup.duplicateField === 'email') {
                        setCourierInviteError(FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
                        emitAppToast(FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL, 'error');
                        return;
                      }

                      const inviteCheck = await api.verifyCourierInvite({
                        email: cleanEmail,
                        phone: courierInvitePhone.trim(),
                        invite_token: courierInviteToken.trim() || undefined,
                      });
                      if (!inviteCheck.valid) {
                        setCourierInviteError('Invitation & Fleet Clearance Required');
                        setCourierInviteVerified(null);
                        return;
                      }

                      const { first_name, last_name } = splitFullName(courierInviteFullName.trim());

                      // Server creates Auth user via Supabase Admin API with app_metadata (`role: 'courier'`, `courier_id`, etc.)
                      const result = await api.registerCourierWithInvite({
                        full_name: courierInviteFullName.trim(),
                        first_name,
                        last_name,
                        email: cleanEmail,
                        phone: courierInvitePhone.trim(),
                        password: courierInvitePassword,
                        invite_token: courierInviteToken.trim() || undefined,
                        vehicle_type: courierInviteVehicleType,
                        vehicle_registration: courierInviteVehicleReg.trim() || undefined,
                        operating_area: courierInviteOperatingArea.trim() || undefined,
                      });

                      let supabaseAccessToken = (result as any).supabase_access_token as string | undefined;
                      const sbStatus = await hydrateSupabaseFromServerConfig();
                      if (sbStatus.configured && supabase) {
                        const { data: signInData } = await supabase.auth.signInWithPassword({
                          email: cleanEmail,
                          password: courierInvitePassword,
                        });
                        if (signInData?.session?.access_token) {
                          supabaseAccessToken = signInData.session.access_token;
                        }
                      }

                      setSession(result.user, true, result.token, supabaseAccessToken);
                      setShowCourierInviteModal(false);
                      emitAppToast(`Courier ${courierInviteFullName.trim()} activated successfully`, 'success');
                      onLogin(result.user);
                    },
                    {
                      onError: (mapped) => {
                        if (mapped.field === 'phone') {
                          courierInviteRegForm.setFieldError('courierInvitePhone', mapped.message);
                          courierInviteRegForm.focusField('courierInvitePhone');
                        } else {
                          setCourierInviteError(mapped.message);
                        }
                      },
                    }
                  );
                }}
                className="space-y-3 text-xs"
              >
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900">
                  Invite verified for <strong>{courierInviteVerified.email || courierInviteEmail}</strong>
                  {courierInviteVerified.fleet_name ? ` (${courierInviteVerified.fleet_name})` : ''}.
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Legal Name *</label>
                  <input
                    name="courierInviteFullName"
                    type="text"
                    value={courierInviteFullName}
                    onChange={(e) => {
                      setCourierInviteFullName(e.target.value);
                      courierInviteRegForm.clearFieldError('courierInviteFullName');
                      setCourierInviteError(null);
                    }}
                    placeholder="e.g. Brian Otieno"
                    className={getInputErrorClass(
                      courierInviteRegForm.fieldErrors.courierInviteFullName,
                      'w-full min-h-[44px] px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={courierInviteRegForm.fieldErrors.courierInviteFullName} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile Phone (+254) *</label>
                  <input
                    name="courierInvitePhone"
                    type="tel"
                    value={courierInvitePhone}
                    onChange={(e) => {
                      setCourierInvitePhone(e.target.value);
                      courierInviteRegForm.clearFieldError('courierInvitePhone');
                      setCourierInviteError(null);
                    }}
                    placeholder="+254 712 345 678"
                    className={getInputErrorClass(
                      courierInviteRegForm.fieldErrors.courierInvitePhone,
                      'w-full min-h-[44px] px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={courierInviteRegForm.fieldErrors.courierInvitePhone} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Vehicle Type</label>
                    <select
                      value={courierInviteVehicleType}
                      onChange={(e) => setCourierInviteVehicleType(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Motorcycle">Motorcycle</option>
                      <option value="Bicycle">Bicycle</option>
                      <option value="Van">Van</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Plate Number</label>
                    <input
                      type="text"
                      value={courierInviteVehicleReg}
                      onChange={(e) => setCourierInviteVehicleReg(e.target.value)}
                      placeholder="KMFX 123A"
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Operating Zone / County</label>
                  <input
                    type="text"
                    value={courierInviteOperatingArea}
                    onChange={(e) => setCourierInviteOperatingArea(e.target.value)}
                    placeholder="Nairobi County"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Set Password *</label>
                  <input
                    name="courierInvitePassword"
                    type="password"
                    value={courierInvitePassword}
                    onChange={(e) => {
                      setCourierInvitePassword(e.target.value);
                      courierInviteRegForm.clearFieldError('courierInvitePassword');
                      setCourierInviteError(null);
                    }}
                    placeholder="Minimum 6 characters"
                    className={getInputErrorClass(
                      courierInviteRegForm.fieldErrors.courierInvitePassword,
                      'w-full min-h-[44px] px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={courierInviteRegForm.fieldErrors.courierInvitePassword} />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Confirm Password *</label>
                  <input
                    name="courierInviteConfirmPassword"
                    type="password"
                    value={courierInviteConfirmPassword}
                    onChange={(e) => {
                      setCourierInviteConfirmPassword(e.target.value);
                      courierInviteRegForm.clearFieldError('courierInviteConfirmPassword');
                      setCourierInviteError(null);
                    }}
                    placeholder="Re-enter password"
                    className={getInputErrorClass(
                      courierInviteRegForm.fieldErrors.courierInviteConfirmPassword,
                      'w-full min-h-[44px] px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={courierInviteRegForm.fieldErrors.courierInviteConfirmPassword} />
                </div>
                <div className="w-full [&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={courierInviteRegForm.isSubmitting}
                    isSlow={courierInviteRegForm.isSlow}
                    label="Complete Courier Registration"
                    loadingLabel="Activating Courier Account..."
                    className="w-full min-h-[44px] py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs"
                  />
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
