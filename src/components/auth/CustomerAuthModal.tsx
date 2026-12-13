import React, { useState } from 'react';
import {
  X,
  Mail,
  Phone,
  Lock,
  User,
  ShieldCheck,
  ArrowRight,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  MapPin,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { api, setSession } from '../../services/api';
import {
  supabase,
  isTestModeAllowed,
  hydrateSupabaseFromServerConfig,
  splitFullName,
} from '../../services/supabaseClient';
import { UserSession } from '../../types';
import { PrivacyPolicyModal, TermsOfServiceModal } from '../common/LegalModals';
import { BotDefenseGuard, HoneypotFields, useBotDefense } from './BotDefenseGuard';

interface CustomerAuthModalProps {
  isOpen: boolean;
  initialMode?: 'login-password' | 'login-otp' | 'register' | 'forgot-password';
  onClose: () => void;
  onSuccess: (user: UserSession) => void;
  onSwitchToFacility?: () => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  initialMode = 'login-password',
  onClose,
  onSuccess,
  onSwitchToFacility,
}) => {
  const [mode, setMode] = useState<'login-password' | 'login-otp' | 'register' | 'forgot-password'>(initialMode);
  const [method, setMethod] = useState<'phone' | 'email'>(initialMode === 'login-password' ? 'email' : 'phone');

  // Input states
  const [phone, setPhone] = useState('+254 7');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('1990-01-01');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [county, setCounty] = useState('Nairobi');
  const [town, setTown] = useState('Westlands');
  const [nationalId, setNationalId] = useState('');

  // OTP flow state
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCountdown, setOtpCountdown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Consent & legal modal state (separated Account vs Healthcare notices + strictly unticked optional consents)
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [accountPrivacyAccepted, setAccountPrivacyAccepted] = useState(false);
  const [healthProcessingAccepted, setHealthProcessingAccepted] = useState(false);
  const [marketingChannels, setMarketingChannels] = useState<{ sms: boolean; email: boolean; whatsapp: boolean }>({
    sms: false,
    email: false,
    whatsapp: false,
  });
  const [researchConsent, setResearchConsent] = useState(false);
  const [researchScope, setResearchScope] = useState<'anonymous_aggregate' | 'pseudonymised'>('anonymous_aggregate');

  // Minor (< 18) Guardian Consent State
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('Parent');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianIdLast4, setGuardianIdLast4] = useState('');
  const [escalateClinicalLegalReview, setEscalateClinicalLegalReview] = useState(false);

  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Status & errors
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [detectedFacilityAccount, setDetectedFacilityAccount] = useState<{ identifier: string; message: string } | null>(null);
  const [detectedExistingPatient, setDetectedExistingPatient] = useState<string | null>(null);
  const [testModeAllowed, setTestModeAllowed] = useState<boolean>(() => isTestModeAllowed());

  const botDefense = useBotDefense(false);

  const computedAgeYears = React.useMemo(() => {
    if (!dob) return null;
    const d = new Date(dob);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const m = now.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
    return age;
  }, [dob]);
  const isMinorApplicant = computedAgeYears !== null && computedAgeYears < 18;

  // Sync mode when initialMode changes upon opening
  React.useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      if (initialMode === 'login-password') {
        setMethod('email');
      }
      setErrorMessage(null);
      setSuccessNotice(null);
      setDetectedFacilityAccount(null);
      setDetectedExistingPatient(null);
      setOtpSent(false);
      setOtpCode('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setTermsAccepted(false);
      setAccountPrivacyAccepted(false);
      setHealthProcessingAccepted(false);
      setMarketingChannels({ sms: false, email: false, whatsapp: false });
      setResearchConsent(false);
      setResearchScope('anonymous_aggregate');
      setGuardianName('');
      setGuardianRelationship('Parent');
      setGuardianPhone('');
      setGuardianIdLast4('');
      setEscalateClinicalLegalReview(false);
      void botDefense.refreshChallenge();
      void hydrateSupabaseFromServerConfig().then((status) => {
        setTestModeAllowed(status.testModeAllowed);
      });
    }
  }, [isOpen, initialMode]);

  // Countdown timer for OTP resend
  React.useEffect(() => {
    if (otpCountdown > 0) {
      const timer = setTimeout(() => setOtpCountdown(otpCountdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [otpCountdown]);

  if (!isOpen) return null;

  const showError = (msg: string | null) => {
    setErrorMessage(msg);
    if (msg) {
      setSuccessNotice(null);
    }
  };

  const showSuccess = (msg: string | null) => {
    setSuccessNotice(msg);
    if (msg) {
      setErrorMessage(null);
      setDetectedFacilityAccount(null);
      setDetectedExistingPatient(null);
    }
  };

  const getIdentifier = () => {
    return method === 'phone' ? phone.trim().replace(/\s+/g, '') : email.trim().toLowerCase();
  };

  const getOptionalPhoneNormalized = () => {
    const compact = phone.trim().replace(/\s+/g, '');
    if (!compact || compact === '+' || compact === '+254' || compact === '+2547' || compact === '254' || compact === '2547') {
      return '';
    }
    return compact;
  };

  const handleSendOtp = async (purpose: 'registration' | 'login' | 'recovery') => {
    const identifier = getIdentifier();
    if (method === 'phone') {
      if (!identifier || identifier.replace(/\D/g, '').length < 9) {
        showError('Please enter a valid Kenyan phone number (e.g. +254712345678)');
        return;
      }
    } else {
      if (!identifier || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        showError('Please enter a valid email address');
        return;
      }
    }

    const optPhone = getOptionalPhoneNormalized();
    const optEmail = email.trim().toLowerCase();
    if (purpose === 'registration') {
      if (method === 'email' && optPhone && optPhone.replace(/\D/g, '').length < 9) {
        showError('Please enter a complete Kenyan mobile phone number (e.g. +254712345678) or leave the optional phone field blank.');
        return;
      }
      if (method === 'phone' && optEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(optEmail)) {
        showError('Please enter a valid email address or leave the optional email field blank.');
        return;
      }
    }

    setLoading(true);
    showError(null);
    setDetectedFacilityAccount(null);
    setDetectedExistingPatient(null);
    try {
      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const res = await api.sendCustomerOtp(
        identifier,
        method,
        purpose,
        {
          ...(purpose === 'registration'
            ? {
                email: method === 'email' ? identifier : optEmail || undefined,
                phone: method === 'phone' ? identifier : optPhone || undefined,
              }
            : {}),
          bot_defense,
        }
      );
      setOtpSent(true);
      setOtpCountdown(60);
      if (res.devOtp) {
        showSuccess(`Verification code: ${res.devOtp} (Sent to ${identifier})`);
      } else {
        showSuccess(
          `Verification code dispatched to ${identifier}. Valid for 10 minutes.${testModeAllowed ? ' (Test OTP: 123456)' : ''}`
        );
      }
    } catch (err: any) {
      botDefense.handleAuthError(err);
      setOtpSent(false);
      setOtpCode('');
      setSuccessNotice(null);
      if (err.recommended_portal === 'facility' || err.account_type === 'staff' || err.account_type === 'facility') {
        setDetectedFacilityAccount({
          identifier,
          message: err.message || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
        });
        showError(null);
      } else if (err.account_type === 'patient') {
        setDetectedExistingPatient(
          err.message || 'An account with these credentials already exists. Please sign in to your existing customer account.'
        );
        showError(null);
      } else {
        showError(err.message || 'Failed to dispatch verification code');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoginWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();
    if (!identifier || !password) {
      showError('Please enter your email or phone number and password');
      return;
    }

    setLoading(true);
    showError(null);
    setDetectedFacilityAccount(null);
    try {
      await hydrateSupabaseFromServerConfig();
      if (!supabase) {
        throw new Error('Supabase Auth is not configured. Please check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
      }

      // 1. Call Supabase Auth signInWithPassword FIRST — nothing else before it
      const useEmail = method === 'email' || identifier.includes('@');
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword(
        useEmail
          ? { email: identifier.trim().toLowerCase(), password }
          : { phone: identifier.trim(), password }
      );

      if (authError) {
        showError(authError.message);
        return;
      }

      if (!authData?.session || !authData?.user) {
        showError('Authentication failed: no active session returned.');
        return;
      }

      // 2. AFTER successful auth, fetch public.profiles WHERE id = auth.uid()
      const { data: profileRow, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authData.user.id)
        .single();

      if (profileError) {
        await supabase.auth.signOut().catch(() => {});
        showError(profileError.message);
        return;
      }

      const profileType = String(profileRow?.profile_type || '').trim().toLowerCase();
      if (profileType !== 'patient') {
        await supabase.auth.signOut().catch(() => {});
        showError('This account is not a Patient account');
        return;
      }

      const fullName =
        [profileRow?.first_name, profileRow?.last_name].filter(Boolean).join(' ').trim() ||
        String(profileRow?.full_name || '').trim() ||
        String(authData.user.user_metadata?.full_name || '').trim() ||
        [authData.user.user_metadata?.first_name, authData.user.user_metadata?.last_name]
          .filter(Boolean)
          .join(' ')
          .trim() ||
        (authData.user.email ? authData.user.email.split('@')[0] : 'AfyaConnect Patient');

      const userSession: UserSession = {
        id: authData.user.id,
        pharmacy_id: profileRow?.facility_id || 'all',
        name: fullName,
        email: profileRow?.email || authData.user.email || (useEmail ? identifier.trim().toLowerCase() : ''),
        role: 'patient',
        phone: profileRow?.phone || authData.user.phone || authData.user.user_metadata?.phone || '',
        status: 'active',
        mfa_enabled: false,
        last_login: new Date().toISOString(),
        associated_patient_id: authData.user.id,
        created_at: profileRow?.created_at || authData.user.created_at || new Date().toISOString(),
      };

      setSession(userSession, true, authData.session.access_token, authData.session.access_token);
      await api
        .ensureCustomerPatientRecord(
          {
            id: userSession.id,
            email: userSession.email,
            phone: userSession.phone,
            full_name: userSession.name,
            facility_id: userSession.pharmacy_id !== 'all' ? userSession.pharmacy_id : undefined,
          },
          authData.session.access_token
        )
        .catch(() => {});
      onSuccess(userSession);
    } catch (err: any) {
      showError(err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginWithOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();
    if (!otpSent) {
      await handleSendOtp('login');
      return;
    }

    if (!otpCode || otpCode.length < 6) {
      showError(
        testModeAllowed
          ? 'Please enter the 6-digit verification code (e.g. 123456)'
          : 'Please enter the 6-digit verification code sent to you'
      );
      return;
    }

    setLoading(true);
    showError(null);
    setDetectedFacilityAccount(null);
    try {
      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const response = await api.loginCustomerWithOtp(identifier, otpCode, bot_defense);
      onSuccess(response.user);
    } catch (err: any) {
      botDefense.handleAuthError(err);
      if (err.recommended_portal === 'facility' || err.account_type === 'staff' || err.account_type === 'facility') {
        setOtpSent(false);
        setOtpCode('');
        setSuccessNotice(null);
        setDetectedFacilityAccount({
          identifier,
          message: err.message || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
        });
        showError(null);
      } else {
        showError(err.message || 'Invalid or expired verification code');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();
    const sbStatus = await hydrateSupabaseFromServerConfig();
    setTestModeAllowed(sbStatus.testModeAllowed);
    const supabaseConnected = sbStatus.configured;

    if (!otpSent || supabaseConnected) {
      if (method === 'email') {
        if (!identifier || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
          showError('Please enter a valid personal email address');
          return;
        }
      } else {
        if (!identifier || identifier.replace(/\D/g, '').length < 9) {
          showError('Please enter a valid Kenyan mobile phone number (e.g. +254712345678)');
          return;
        }
        if (supabaseConnected) {
          const cleanEmail = email.trim().toLowerCase();
          if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            showError('A valid email address is required to create your Supabase patient account.');
            return;
          }
        }
      }

      const resolvedName =
        fullName.trim() ||
        (identifier.includes('@')
          ? identifier.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
          : 'AfyaConnect Customer');
      if (!fullName.trim()) {
        setFullName(resolvedName);
      }
      if (!password || password.length < 6) {
        showError('Please choose a secure password (minimum 6 characters)');
        return;
      }
      if (password !== confirmPassword) {
        showError('Passwords do not match');
        return;
      }
      if (!termsAccepted || !accountPrivacyAccepted || !healthProcessingAccepted) {
        showError(
          'Please accept the Terms of Service, Account & Platform Privacy Notice, and Healthcare Data Processing Notice to continue.'
        );
        return;
      }
      if (isMinorApplicant && !escalateClinicalLegalReview && (!guardianName.trim() || !guardianPhone.trim())) {
        showError(
          'For patients under 18, please enter Parent/Legal Guardian details or tick Escalate for Clinical & Legal Review.'
        );
        return;
      }
      if (!supabaseConnected) {
        await handleSendOtp('registration');
        return;
      }
    }

    if (!supabaseConnected && (!otpCode || otpCode.length < 6)) {
      showError('Please enter the 6-digit verification code (e.g. 123456)');
      return;
    }

    setLoading(true);
    showError(null);
    setDetectedFacilityAccount(null);
    setDetectedExistingPatient(null);
    try {
      const resolvedName =
        fullName.trim() ||
        (identifier.includes('@')
          ? identifier.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
          : 'AfyaConnect Customer');
      const optPhone = getOptionalPhoneNormalized();
      const regPhone = method === 'phone' ? identifier : optPhone;
      const regEmail =
        method === 'email'
          ? identifier
          : email.trim().includes('@')
            ? email.trim().toLowerCase()
            : `${regPhone.replace(/[^0-9]/g, '')}@patient.afyaconnect.co.ke`;

      const { first_name, last_name } = splitFullName(resolvedName);
      let supabaseUserId: string | undefined;
      let supabaseAccessToken: string | undefined;

      if (supabaseConnected && supabase) {
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: regEmail,
          password,
          options: {
            data: {
              profile_type: 'patient',
              role: 'patient',
              first_name,
              last_name,
              phone: regPhone || '',
              full_name: resolvedName,
            },
          },
        });
        if (authError) {
          throw new Error(authError.message);
        }
        if (
          !authData?.user?.id ||
          (Array.isArray(authData.user.identities) && authData.user.identities.length === 0)
        ) {
          throw new Error(
            'Account could not be created in Supabase Authentication (this email may already be registered).'
          );
        }
        supabaseUserId = authData.user.id;
        supabaseAccessToken = authData.session?.access_token;

        if (supabaseAccessToken) {
          const { data: profileRow, error: profileErr } = await supabase
            .from('profiles')
            .select('id, profile_type, role')
            .eq('id', supabaseUserId)
            .maybeSingle();
          if (profileErr && !/permission denied/i.test(profileErr.message || '')) {
            console.warn('[CustomerAuth] Client profile verification check:', profileErr.message);
          } else if (profileRow) {
            console.info('[CustomerAuth] Verified public.profiles row created by handle_new_user:', profileRow.id);
          }
        }
      }

      const anyMarketing = marketingChannels.sms || marketingChannels.email || marketingChannels.whatsapp;
      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const response = await api.registerCustomer({
        name: resolvedName,
        fullName: resolvedName,
        first_name,
        last_name,
        identifier,
        ...(supabaseConnected ? {} : { otpCode }),
        password: password || 'Afya#2026',
        ...(regPhone ? { phone: regPhone } : {}),
        email: regEmail,
        county: county || 'Nairobi County',
        town_estate: town || 'Nairobi Central',
        town: town || 'Nairobi Central',
        dob: dob || '1990-01-01',
        gender: gender || 'male',
        nationalId: nationalId.trim() || undefined,
        terms_accepted: termsAccepted,
        privacy_accepted: accountPrivacyAccepted && healthProcessingAccepted,
        account_privacy_accepted: accountPrivacyAccepted,
        health_processing_accepted: healthProcessingAccepted,
        marketing_consent: anyMarketing,
        marketing_channels: marketingChannels,
        research_consent: researchConsent,
        research_scope: researchConsent ? researchScope : 'none',
        ...(isMinorApplicant
          ? {
              guardian_name: guardianName.trim() || undefined,
              guardian_relationship: guardianRelationship.trim() || 'Parent',
              guardian_phone: guardianPhone.trim() || undefined,
              guardian_id_number_last4: guardianIdLast4.trim() || undefined,
              escalate_clinical_legal_review: escalateClinicalLegalReview,
            }
          : {}),
        consent_version: '1.1',
        consent_timestamp: new Date().toISOString(),
        ...(supabaseUserId ? { supabase_user_id: supabaseUserId } : {}),
        ...(supabaseAccessToken ? { supabase_access_token: supabaseAccessToken } : {}),
        bot_defense,
      });
      onSuccess(response.user);
    } catch (err: any) {
      botDefense.handleAuthError(err);
      if (err.recommended_portal === 'facility' || err.account_type === 'staff' || err.account_type === 'facility') {
        setOtpSent(false);
        setOtpCode('');
        setSuccessNotice(null);
        setDetectedFacilityAccount({
          identifier,
          message:
            err.message ||
            'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
        });
        showError(null);
      } else if (err.account_type === 'patient' || err.status === 409) {
        setOtpSent(false);
        setOtpCode('');
        setSuccessNotice(null);
        setDetectedExistingPatient(
          err.message || 'An account with these credentials already exists. Please sign in to your existing customer account.'
        );
        showError(null);
      } else {
        showError(err.message || 'Registration failed. Please verify your details and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();

    if (!otpSent) {
      await handleSendOtp('recovery');
      return;
    }

    if (!otpCode || otpCode.length < 6) {
      showError('Please enter the 6-digit verification code');
      return;
    }

    if (!password || password.length < 6) {
      showError('Please provide a new password (min 6 characters)');
      return;
    }

    if (password !== confirmPassword) {
      showError('Passwords do not match');
      return;
    }

    setLoading(true);
    showError(null);
    try {
      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const response = await api.recoverCustomerPassword(identifier, otpCode, password, bot_defense);
      if (response.user) {
        onSuccess(response.user);
      } else {
        showSuccess('Password reset successfully. You can now log in.');
        setMode('login-password');
      }
    } catch (err: any) {
      botDefense.handleAuthError(err);
      if (err.recommended_portal === 'facility' || err.account_type === 'staff' || err.account_type === 'facility') {
        setOtpSent(false);
        setOtpCode('');
        setSuccessNotice(null);
        setDetectedFacilityAccount({
          identifier,
          message: err.message || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
        });
        showError(null);
      } else {
        showError(err.message || 'Password reset failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-0 sm:my-8 max-h-[94dvh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Top Header */}
        <div className="bg-gradient-to-r from-[#00A3FF] via-sky-600 to-teal-600 p-4 sm:p-6 text-white relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-2.5">
            <div className="bg-white rounded-lg p-1 shadow-sm shrink-0">
              <img
                src="/assets/aistudio/Klinik-Telehealth-LOGO_61b54137.webp"
                alt="Klinik Telehealth"
                loading="lazy"
                decoding="async"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5 text-white/90 text-xs font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-200" />
              <span>Patient &amp; Customer Portal</span>
            </div>
          </div>

          <h2 className="text-xl font-bold tracking-tight">
            {mode === 'register' && 'Create Your Personal Health Account'}
            {mode === 'login-password' && 'Welcome Back to AfyaConnect'}
            {mode === 'login-otp' && 'Fast Sign In with One-Time Code'}
            {mode === 'forgot-password' && 'Reset Customer Password'}
          </h2>
          <p className="text-xs text-sky-100 mt-1">
            Access prescriptions, medicine orders, doctors, vitals tracking, and verified local pharmacies.
          </p>

          {/* Mode Switcher Tabs */}
          <div className="mt-4 flex gap-1.5 p-1 bg-black/20 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('login-password');
                setMethod('email');
                showError(null);
                showSuccess(null);
                setDetectedFacilityAccount(null);
                setDetectedExistingPatient(null);
                setOtpSent(false);
                setOtpCode('');
                setShowPassword(false);
                setShowConfirmPassword(false);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors cursor-pointer text-center ${
                mode === 'login-password' || mode === 'login-otp'
                  ? 'bg-white text-slate-900 font-bold shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                showError(null);
                showSuccess(null);
                setDetectedFacilityAccount(null);
                setDetectedExistingPatient(null);
                setOtpSent(false);
                setOtpCode('');
                setShowPassword(false);
                setShowConfirmPassword(false);
              }}
              className={`flex-1 py-1.5 rounded-lg transition-colors cursor-pointer text-center ${
                mode === 'register'
                  ? 'bg-white text-slate-900 font-bold shadow-xs'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Register Free
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {/* Channel selector (Phone vs Email) */}
          <div className="flex items-center gap-2 pb-1 border-b border-slate-100 text-xs">
            <span className="text-slate-500 font-medium">{mode === 'register' ? 'Register using:' : 'Sign in using:'}</span>
            <button
              type="button"
              onClick={() => {
                setMethod('phone');
                if (!phone.trim()) setPhone('+254 7');
                showError(null);
                showSuccess(null);
                setDetectedFacilityAccount(null);
                setDetectedExistingPatient(null);
                setOtpSent(false);
                setOtpCode('');
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                method === 'phone'
                  ? 'bg-emerald-100 text-emerald-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                Phone (+254)
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMethod('email');
                showError(null);
                showSuccess(null);
                setDetectedFacilityAccount(null);
                setDetectedExistingPatient(null);
                setOtpSent(false);
                setOtpCode('');
              }}
              className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                method === 'email'
                  ? 'bg-emerald-100 text-emerald-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                Email Address
              </span>
            </button>
          </div>

          {/* Cross-Portal Block: Facility Staff Account Detected */}
          {detectedFacilityAccount && (
            <div className="p-4 bg-rose-50 border-2 border-red-300 rounded-xl space-y-2.5 text-xs text-slate-800 animate-in fade-in duration-200 shadow-sm">
              <div className="flex items-center gap-2 font-bold text-red-950">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Pharmacy Staff Credential Notice</span>
              </div>
              <div className="p-3 bg-white rounded-lg border border-red-200 text-red-900 text-xs font-medium leading-relaxed">
                {detectedFacilityAccount.message}
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onSwitchToFacility) {
                    onSwitchToFacility();
                  }
                }}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
              >
                <span>Switch to Option A: Facility / Pharmacy Login →</span>
              </button>
            </div>
          )}

          {/* Duplicate Customer Account Notice */}
          {detectedExistingPatient && (
            <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2.5 text-xs text-slate-800 animate-in fade-in duration-200 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-amber-950">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Account Already Registered</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDetectedExistingPatient(null)}
                  className="text-amber-500 hover:text-amber-800 p-0.5 rounded cursor-pointer"
                  title="Dismiss message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-amber-900 leading-relaxed">{detectedExistingPatient}</p>
              <button
                type="button"
                onClick={() => {
                  setMode('login-password');
                  setDetectedExistingPatient(null);
                  setOtpSent(false);
                  setOtpCode('');
                  showError(null);
                }}
                className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Switch to Sign In with Your Existing Account</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Feedback & Alerts */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start justify-between gap-2.5 animate-in fade-in duration-150">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                className="text-rose-400 hover:text-rose-700 p-0.5 rounded cursor-pointer"
                title="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {successNotice && !errorMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start justify-between gap-2.5 animate-in fade-in duration-150">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessNotice(null)}
                className="text-emerald-500 hover:text-emerald-800 p-0.5 rounded cursor-pointer"
                title="Dismiss notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* MODE: LOGIN WITH PASSWORD */}
          {mode === 'login-password' && (
            <form onSubmit={handleLoginWithPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {method === 'phone' ? 'Mobile Phone Number (+254)' : 'Email Address'}
                </label>
                <div className="relative">
                  {method === 'phone' ? (
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  ) : (
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  )}
                  {method === 'phone' ? (
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 712 345 678"
                      className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                      required
                      autoComplete="tel"
                    />
                  ) : (
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.co.ke"
                      className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                      required
                      autoComplete="email"
                    />
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot-password');
                      setErrorMessage(null);
                      setOtpSent(false);
                    }}
                    className="text-xs text-emerald-700 hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter customer password"
                    className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />

              <button
                type="submit"
                disabled={loading || (botDefense.status === 'locked' && botDefense.lockCountdown > 0)}
                className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer text-sm shadow-xs"
              >
                <span>{loading ? 'Signing In...' : 'Sign In as Customer'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login-otp');
                    setErrorMessage(null);
                    setOtpSent(false);
                  }}
                  className="text-xs text-slate-600 hover:text-emerald-700 font-medium hover:underline cursor-pointer"
                >
                  Or sign in with One-Time Code (OTP) without password →
                </button>
              </div>
            </form>
          )}

          {/* MODE: LOGIN WITH OTP */}
          {mode === 'login-otp' && (
            <form onSubmit={handleLoginWithOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {method === 'phone' ? 'Mobile Phone Number' : 'Email Address'}
                </label>
                <div className="relative">
                  {method === 'phone' ? (
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  ) : (
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  )}
                  {method === 'phone' ? (
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 712 345 678"
                      disabled={otpSent}
                      className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-50"
                      required
                    />
                  ) : (
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.co.ke"
                      disabled={otpSent}
                      className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-50"
                      required
                    />
                  )}
                </div>
              </div>

              {otpSent && (
                <div className="space-y-3">
                  {/* Test OTP Helper (shown ONLY when Supabase credentials are missing/placeholders) */}
                  {testModeAllowed && (
                    <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                        <span>
                          Test OTP: <strong className="font-mono bg-amber-200/80 px-1.5 py-0.5 rounded font-bold text-amber-950">123456</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpCode('123456');
                          showError(null);
                        }}
                        className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg text-[11px] cursor-pointer shadow-xs transition-colors"
                      >
                        Fill 123456
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Enter 6-Digit OTP</label>
                      <button
                        type="button"
                        disabled={otpCountdown > 0 || loading}
                        onClick={() => {
                          showError(null);
                          handleSendOtp('login');
                        }}
                        className="text-xs text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {otpCountdown > 0 ? `Resend code in ${otpCountdown}s` : 'Resend Code'}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, ''));
                        showError(null);
                      }}
                      placeholder={testModeAllowed ? '123456' : '••••••'}
                      className="w-full text-center tracking-[0.5em] font-mono text-xl py-2.5 border border-emerald-400 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      autoFocus
                      required
                    />
                  </div>
                </div>
              )}

              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />

              <button
                type="submit"
                disabled={loading || (botDefense.status === 'locked' && botDefense.lockCountdown > 0)}
                className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer text-sm shadow-xs"
              >
                <span>{loading ? 'Verifying...' : otpSent ? 'Verify & Sign In' : 'Send Verification Code'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setMode('login-password')}
                  className="text-xs text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                >
                  ← Back to Password Login
                </button>
              </div>
            </form>
          )}

          {/* MODE: REGISTER NEW CUSTOMER ACCOUNT */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              {!otpSent ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Legal Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Wanjiku Mwangi"
                        className="w-full pl-10 pr-3.5 py-2 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {method === 'email' ? (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Email Address <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="wanjiku@domain.co.ke"
                            className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mobile Phone (+254) (Optional)
                          </label>
                          <input
                            type="tel"
                            value={phone.trim() === '+254 7' ? '' : phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+254 712 345 678"
                            className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none font-mono"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mobile Phone (+254) <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+254 712 345 678"
                            className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none font-mono"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Email Address {!testModeAllowed ? <span className="text-rose-500">*</span> : '(Optional)'}
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="wanjiku@domain.co.ke"
                            required={!testModeAllowed}
                            className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                      <input
                        type="date"
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as any)}
                        className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none bg-white"
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Prefer not to say</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">County</label>
                      <input
                        type="text"
                        value={county}
                        onChange={(e) => setCounty(e.target.value)}
                        placeholder="Nairobi, Mombasa..."
                        className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Town / Estate</label>
                      <input
                        type="text"
                        value={town}
                        onChange={(e) => setTown(e.target.value)}
                        placeholder="Westlands, Kilimani..."
                        className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 6 chars)</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          title={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer rounded-md"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer rounded-md"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Minor (< 18) Guardian Consent Capture (Kenya DPA s.33) */}
                  {isMinorApplicant && (
                    <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl space-y-2.5 text-xs">
                      <div className="font-bold text-amber-950 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>Minor Applicant Detected ({computedAgeYears} yrs) — Guardian Authorisation Required (Kenya DPA s.33)</span>
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        Under the Kenya Data Protection Act, 2019, processing health data of a child (&lt; 18) requires verifiable Parent or Legal Guardian consent. Minor records are strictly excluded from corporate reporting.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Guardian Full Name</label>
                          <input
                            type="text"
                            value={guardianName}
                            onChange={(e) => setGuardianName(e.target.value)}
                            placeholder="Parent / Legal Guardian name"
                            className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Relationship</label>
                          <select
                            value={guardianRelationship}
                            onChange={(e) => setGuardianRelationship(e.target.value)}
                            className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                          >
                            <option value="Parent">Parent</option>
                            <option value="Legal Guardian">Legal Guardian</option>
                            <option value="Court-Appointed Guardian">Court-Appointed Guardian</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Guardian Phone (+254)</label>
                          <input
                            type="tel"
                            value={guardianPhone}
                            onChange={(e) => setGuardianPhone(e.target.value)}
                            placeholder="+254712345678"
                            className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">Guardian ID Last 4 Digits</label>
                          <input
                            type="text"
                            maxLength={4}
                            value={guardianIdLast4}
                            onChange={(e) => setGuardianIdLast4(e.target.value.replace(/\D/g, ''))}
                            placeholder="e.g. 4821"
                            className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono"
                          />
                        </div>
                      </div>
                      <label className="flex items-start gap-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={escalateClinicalLegalReview}
                          onChange={(e) => setEscalateClinicalLegalReview(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-700 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-amber-950">
                          Escalate for Clinical &amp; Legal Safeguarding Review (required where guardian cannot immediately verify or for sensitive counselling care).
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Unbundled Registration Notices & Granular Consents (Kenya DPA 2019) */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      1. Required Service Terms &amp; Privacy Notices
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => {
                          setTermsAccepted(e.target.checked);
                          if (e.target.checked && accountPrivacyAccepted && healthProcessingAccepted) showError(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-[11px] text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Required — Terms of Service:</span> I accept the{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal(true)}
                          className="text-cyan-700 hover:text-cyan-800 underline font-semibold cursor-pointer"
                        >
                          Terms of Service
                        </button>{' '}
                        (
                        <a
                          href="/terms-of-service"
                          onClick={(e) => {
                            e.preventDefault();
                            window.history.pushState({}, '', '/terms-of-service');
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }}
                          className="text-cyan-700 hover:underline font-medium"
                        >
                          Open Page
                        </a>
                        ) governing platform bookings, independent healthcare providers, and payments.
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1.5 border-t border-slate-200/80">
                      <input
                        type="checkbox"
                        checked={accountPrivacyAccepted}
                        onChange={(e) => {
                          setAccountPrivacyAccepted(e.target.checked);
                          if (termsAccepted && e.target.checked && healthProcessingAccepted) showError(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-[11px] text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Required — Account &amp; Platform Privacy Notice:</span> I acknowledge how <strong>Klinik Telehealth Limited</strong> (Controller) processes my account, authentication, fraud-prevention, and billing records under the{' '}
                        <a
                          href="/patient-privacy-notice"
                          onClick={(e) => {
                            e.preventDefault();
                            window.history.pushState({}, '', '/patient-privacy-notice');
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }}
                          className="text-cyan-700 hover:underline font-semibold"
                        >
                          Patient Privacy Notice
                        </a>{' '}
                        &amp;{' '}
                        <button
                          type="button"
                          onClick={() => setShowPrivacyModal(true)}
                          className="text-cyan-700 hover:underline font-semibold cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1.5 border-t border-slate-200/80">
                      <input
                        type="checkbox"
                        checked={healthProcessingAccepted}
                        onChange={(e) => {
                          setHealthProcessingAccepted(e.target.checked);
                          if (termsAccepted && accountPrivacyAccepted && e.target.checked) showError(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-[11px] text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Required — Healthcare Data Processing Notice (Kenya DPA s.44):</span> I authorise licensed pharmacies and healthcare practitioners I select (Controllers for clinical care) and Klinik Telehealth Limited (Processor for clinical hosting) to process my prescriptions, consultations, and health history strictly for medical care under the{' '}
                        <a
                          href="/patient-consent-policy"
                          onClick={(e) => {
                            e.preventDefault();
                            window.history.pushState({}, '', '/patient-consent-policy');
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }}
                          className="text-cyan-700 hover:underline font-semibold"
                        >
                          Patient Consent Policy
                        </a>
                        .
                      </span>
                    </label>

                    {/* 2. Optional Unbundled Marketing Channels (Unticked by default) */}
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        2. Optional Marketing &amp; Promotions (Unticked by Default)
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Choose which channels you wish to receive optional promotions on (appointment &amp; dispensing alerts remain active regardless):
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { key: 'sms', label: 'SMS Offers' },
                            { key: 'email', label: 'Email Updates' },
                            { key: 'whatsapp', label: 'WhatsApp Offers' },
                          ] as const
                        ).map((ch) => (
                          <label
                            key={ch.key}
                            className="flex items-center gap-2 p-2 bg-white border border-slate-200 rounded-lg cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={marketingChannels[ch.key]}
                              onChange={(e) =>
                                setMarketingChannels((prev) => ({ ...prev, [ch.key]: e.target.checked }))
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 cursor-pointer"
                            />
                            <span className="text-[11px] font-medium text-slate-800">{ch.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* 3. Optional Research & Product Improvement (Unticked by default) */}
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        3. Optional Research &amp; Service Analytics (Unticked by Default)
                      </div>
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={researchConsent}
                          onChange={(e) => setResearchConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        />
                        <span className="text-[11px] text-slate-600 leading-relaxed">
                          <span className="font-semibold text-slate-800">Optional:</span> Include my de-identified records in healthcare quality improvement &amp; analytics. <strong>Identifiable clinical data is never used for unconsented external AI model training.</strong>
                        </span>
                      </label>
                      {researchConsent && (
                        <div className="pl-6 flex flex-wrap gap-3 text-[11px] text-slate-700">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="reg_research_scope"
                              checked={researchScope === 'anonymous_aggregate'}
                              onChange={() => setResearchScope('anonymous_aggregate')}
                            />
                            <span>Anonymous Aggregate Only</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name="reg_research_scope"
                              checked={researchScope === 'pseudonymised'}
                              onChange={() => setResearchScope('pseudonymised')}
                            />
                            <span>Pseudonymised Public Health Research</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 space-y-3">
                    <HoneypotFields controller={botDefense} />
                    <BotDefenseGuard controller={botDefense} />
                    <button
                      type="submit"
                      disabled={loading || (botDefense.status === 'locked' && botDefense.lockCountdown > 0)}
                      className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer text-sm shadow-xs"
                    >
                      <span>
                        {!testModeAllowed
                          ? loading
                            ? 'Creating Account...'
                            : 'Create Patient Account'
                          : loading
                            ? 'Checking & Sending OTP...'
                            : method === 'email'
                              ? 'Verify Email & Continue'
                              : 'Verify Mobile & Continue'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="text-center p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                    <p className="text-xs text-emerald-800">
                      We have dispatched a 6-digit verification code to <strong>{getIdentifier()}</strong>.
                    </p>
                    <p className="text-[11px] text-emerald-600 mt-1">
                      Enter the code below to finalize your patient account creation.
                    </p>
                  </div>

                  {/* Test OTP Helper Banner (Test Mode only) */}
                  {testModeAllowed && (
                    <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                        <span>
                          Test Mode: Use Code <strong className="font-mono bg-amber-200/80 px-1.5 py-0.5 rounded font-bold text-amber-950">123456</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpCode('123456');
                          showError(null);
                        }}
                        className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg text-[11px] cursor-pointer shadow-xs transition-colors"
                      >
                        Fill 123456
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">6-Digit Verification Code</label>
                      <button
                        type="button"
                        disabled={otpCountdown > 0 || loading}
                        onClick={() => {
                          showError(null);
                          handleSendOtp('registration');
                        }}
                        className="text-xs text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {otpCountdown > 0 ? `Resend in ${otpCountdown}s` : 'Resend Code'}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, ''));
                        showError(null);
                      }}
                      placeholder={testModeAllowed ? '123456' : '••••••'}
                      className="w-full text-center tracking-[0.5em] font-mono text-xl py-2.5 border border-emerald-400 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      autoFocus
                      required
                    />
                  </div>

                  <HoneypotFields controller={botDefense} />
                  <BotDefenseGuard controller={botDefense} />

                  <button
                    type="submit"
                    disabled={loading || (botDefense.status === 'locked' && botDefense.lockCountdown > 0)}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer text-sm shadow-xs"
                  >
                    <span>{loading ? 'Creating Account...' : 'Verify & Launch Customer Dashboard'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        showError(null);
                        showSuccess(null);
                      }}
                      className="text-xs text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                    >
                      ← Edit details
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {/* MODE: FORGOT PASSWORD RECOVERY */}
          {mode === 'forgot-password' && (
            <form onSubmit={handleRecoverPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {method === 'phone' ? 'Registered Phone Number' : 'Registered Email Address'}
                </label>
                <input
                  type={method === 'phone' ? 'tel' : 'email'}
                  value={method === 'phone' ? phone : email}
                  onChange={(e) => (method === 'phone' ? setPhone(e.target.value) : setEmail(e.target.value))}
                  placeholder={method === 'phone' ? '+254 712 345 678' : 'you@domain.co.ke'}
                  disabled={otpSent}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:outline-none disabled:bg-slate-50"
                  required
                />
              </div>

              {otpSent && (
                <>
                  {/* Test OTP Helper Banner (Test Mode only) */}
                  {testModeAllowed && (
                    <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
                        <span>
                          Test OTP: <strong className="font-mono bg-amber-200/80 px-1.5 py-0.5 rounded font-bold text-amber-950">123456</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpCode('123456');
                          showError(null);
                        }}
                        className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold rounded-lg text-[11px] cursor-pointer shadow-xs transition-colors"
                      >
                        Fill 123456
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Enter 6-Digit Code</label>
                      <button
                        type="button"
                        disabled={otpCountdown > 0 || loading}
                        onClick={() => {
                          showError(null);
                          handleSendOtp('recovery');
                        }}
                        className="text-xs text-emerald-700 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {otpCountdown > 0 ? `Resend in ${otpCountdown}s` : 'Resend Code'}
                      </button>
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, ''));
                        showError(null);
                      }}
                      placeholder={testModeAllowed ? '123456' : '••••••'}
                      className="w-full text-center tracking-[0.5em] font-mono text-xl py-2.5 border border-emerald-400 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          title={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer rounded-md"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full min-h-[44px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none"
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          title={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer rounded-md"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />

              <button
                type="submit"
                disabled={loading || (botDefense.status === 'locked' && botDefense.lockCountdown > 0)}
                className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer text-sm shadow-xs"
              >
                <span>{loading ? 'Processing...' : otpSent ? 'Update Password & Sign In' : 'Send Reset Code'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setMode('login-password')}
                  className="text-xs text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* Privacy & Regulatory Trust Notice */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Built with Kenya healthcare privacy and regulatory requirements in mind.</span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setShowPrivacyModal(true)}
                className="text-cyan-700 hover:underline font-medium cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                className="text-cyan-700 hover:underline font-medium cursor-pointer"
              >
                Terms of Service
              </button>
            </div>
          </div>
        </div>
      </div>

      <PrivacyPolicyModal isOpen={showPrivacyModal} onClose={() => setShowPrivacyModal(false)} />
      <TermsOfServiceModal isOpen={showTermsModal} onClose={() => setShowTermsModal(false)} />
    </div>
  );
};
