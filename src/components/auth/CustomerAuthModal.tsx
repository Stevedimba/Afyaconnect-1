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
import {
  useCreateForm,
  emitAppToast,
  checkProfileDuplicatesInSupabase,
  sanitizeFriendlyErrorMessage,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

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
  const [emailResetSent, setEmailResetSent] = useState(false);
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [detectedFacilityAccount, setDetectedFacilityAccount] = useState<{ identifier: string; message: string } | null>(null);
  const [detectedExistingPatient, setDetectedExistingPatient] = useState<string | null>(null);
  const [testModeAllowed, setTestModeAllowed] = useState<boolean>(() => isTestModeAllowed());

  const authForm = useCreateForm<
    'fullName' | 'phone' | 'email' | 'password' | 'confirmPassword' | 'otpCode' | 'guardianName' | 'guardianPhone' | 'consents'
  >();
  const loading = authForm.isSubmitting;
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
      setShowPrivacyModal(false);
      authForm.resetFormState();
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
    const clean = msg ? sanitizeFriendlyErrorMessage(msg) : null;
    setErrorMessage(clean);
    if (clean) {
      setSuccessNotice(null);
    }
  };

  const showSuccess = (msg: string | null) => {
    setSuccessNotice(msg);
    if (msg) {
      setErrorMessage(null);
      authForm.clearAllErrors();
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

  const sendOtpInternal = async (purpose: 'registration' | 'login' | 'recovery') => {
    const identifier = getIdentifier();
    const optPhone = getOptionalPhoneNormalized();
    const optEmail = email.trim().toLowerCase();

    const rules: any[] = [
      method === 'phone'
        ? { field: 'phone', value: phone === '+254 7' ? '' : phone, required: true, type: 'phone' }
        : { field: 'email', value: email, required: true, type: 'email' },
    ];
    if (purpose === 'registration') {
      if (method === 'email' && optPhone) {
        rules.push({ field: 'phone', value: optPhone, type: 'phone' });
      }
      if (method === 'phone' && optEmail) {
        rules.push({ field: 'email', value: optEmail, type: 'email' });
      }
    }
    if (!authForm.validateFields(rules)) return;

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
          message: sanitizeFriendlyErrorMessage(err.message) || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Please sign in through the Facility / Pharmacy Portal.',
        });
        showError(null);
      } else if (err.account_type === 'patient') {
        setDetectedExistingPatient(
          sanitizeFriendlyErrorMessage(err.message) || 'An account with these credentials already exists. Please sign in to your existing customer account.'
        );
        showError(null);
      } else {
        const msg = sanitizeFriendlyErrorMessage(err?.message);
        showError(msg);
        emitAppToast(msg, 'error');
      }
    }
  };

  const handleSendOtp = async (purpose: 'registration' | 'login' | 'recovery') => {
    await authForm.runSubmit(async () => {
      await sendOtpInternal(purpose);
    });
  };

  const handleLoginWithPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const isValid = authForm.validateFields([
      method === 'phone'
        ? { field: 'phone', value: phone === '+254 7' ? '' : phone, required: true, type: 'phone' }
        : { field: 'email', value: email, required: true, type: 'email' },
      { field: 'password', value: password, required: true },
    ]);
    if (!isValid) return;

    const identifier = getIdentifier();
    showError(null);
    setDetectedFacilityAccount(null);

    await authForm.runSubmit(
      async () => {
        await hydrateSupabaseFromServerConfig();
        if (!supabase) {
          throw new Error('Authentication service is currently unavailable. Please try again shortly.');
        }

        const useEmail = method === 'email' || identifier.includes('@');
        const { data: authData, error: authError } = await supabase.auth.signInWithPassword(
          useEmail
            ? { email: identifier.trim().toLowerCase(), password }
            : { phone: identifier.trim(), password }
        );

        if (authError) {
          if (/invalid login credentials/i.test(authError.message || '')) {
            throw new Error('Invalid email/phone or password. Please check your details and try again.');
          }
          throw new Error(sanitizeFriendlyErrorMessage(authError.message));
        }

        if (!authData?.session || !authData?.user) {
          throw new Error('Sign in could not be completed. Please try again.');
        }

        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', authData.user.id)
          .single();

        if (profileError) {
          await supabase.auth.signOut().catch(() => {});
          throw new Error(sanitizeFriendlyErrorMessage(profileError.message));
        }

        const profileType = String(profileRow?.profile_type || '').trim().toLowerCase();
        if (profileType !== 'patient') {
          await supabase.auth.signOut().catch(() => {});
          throw new Error('This account is not a Patient account');
        }

        const resolvedFullName =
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
          name: resolvedFullName,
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
      },
      {
        onError: (mapped) => {
          showError(mapped.message);
        },
      }
    );
  };

  const handleLoginWithOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();
    if (!otpSent) {
      await handleSendOtp('login');
      return;
    }

    const isValid = authForm.validateFields([
      {
        field: 'otpCode',
        value: otpCode,
        required: true,
        custom: (v) =>
          String(v || '').trim().length < 6
            ? testModeAllowed
              ? 'Please enter the 6-digit verification code (e.g. 123456)'
              : 'Please enter the 6-digit verification code sent to you'
            : null,
      },
    ]);
    if (!isValid) return;

    showError(null);
    setDetectedFacilityAccount(null);
    await authForm.runSubmit(
      async () => {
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
              message: sanitizeFriendlyErrorMessage(err.message) || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Please sign in through the Facility / Pharmacy Portal.',
            });
            showError(null);
            return;
          }
          throw err;
        }
      },
      {
        onError: (mapped) => {
          showError(mapped.message);
        },
      }
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();
    const optPhone = getOptionalPhoneNormalized();
    const optEmail = email.trim().toLowerCase();

    if (!otpSent) {
      const regRules: any[] = [
        { field: 'fullName', value: fullName, required: true },
        method === 'email'
          ? { field: 'email', value: email, required: true, type: 'email' }
          : { field: 'phone', value: phone === '+254 7' ? '' : phone, required: true, type: 'phone' },
      ];
      if (method === 'email' && optPhone) {
        regRules.push({ field: 'phone', value: optPhone, type: 'phone' });
      }
      if (method === 'phone') {
        regRules.push({
          field: 'email',
          value: email,
          required: !testModeAllowed,
          type: 'email',
        });
      }
      regRules.push(
        { field: 'password', value: password, required: true, type: 'password', minLength: 6 },
        {
          field: 'confirmPassword',
          value: confirmPassword,
          required: true,
          custom: (val: string) => (val !== password ? 'Passwords do not match' : null),
        },
        {
          field: 'consents',
          value: termsAccepted && accountPrivacyAccepted && healthProcessingAccepted ? 'yes' : '',
          required: true,
          requiredMessage:
            'Please accept the Terms of Service, Account & Platform Privacy Notice, and Healthcare Data Processing Notice to continue.',
        }
      );
      if (isMinorApplicant && !escalateClinicalLegalReview) {
        regRules.push(
          { field: 'guardianName', value: guardianName, required: true },
          { field: 'guardianPhone', value: guardianPhone, required: true, type: 'phone' }
        );
      }
      if (!authForm.validateFields(regRules)) return;
    }

    showError(null);
    setDetectedFacilityAccount(null);
    setDetectedExistingPatient(null);

    await authForm.runSubmit(
      async () => {
        const sbStatus = await hydrateSupabaseFromServerConfig();
        setTestModeAllowed(sbStatus.testModeAllowed);
        const supabaseConnected = sbStatus.configured;

        if (!otpSent && !supabaseConnected) {
          await sendOtpInternal('registration');
          return;
        }

        if (!supabaseConnected && (!otpCode || otpCode.length < 6)) {
          authForm.failField('otpCode', 'Please enter the 6-digit verification code (e.g. 123456)');
          return;
        }

        const resolvedName = fullName.trim();
        const regPhone = method === 'phone' ? identifier : optPhone;
        const regEmail =
          method === 'email'
            ? identifier
            : email.trim().includes('@')
              ? email.trim().toLowerCase()
              : `${regPhone.replace(/[^0-9]/g, '')}@patient.afyaconnect.co.ke`;

        // Pre-submit duplicate check against Supabase profiles before creating auth user
        const dup = await checkProfileDuplicatesInSupabase({
          phone: regPhone || undefined,
          email: regEmail || undefined,
          roleFilter: 'any',
        });
        if (dup.duplicateField) {
          authForm.failField(dup.duplicateField, dup.message || FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
          setDetectedExistingPatient(dup.message || null);
          return;
        }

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
            if (/already registered|already exists/i.test(authError.message || '')) {
              authForm.failField('email', FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
              return;
            }
            throw new Error(sanitizeFriendlyErrorMessage(authError.message));
          }
          if (
            !authData?.user?.id ||
            (Array.isArray(authData.user.identities) && authData.user.identities.length === 0)
          ) {
            authForm.failField('email', FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
            return;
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
        try {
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
          emitAppToast(`Patient ${resolvedName} created successfully`, 'success');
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
                sanitizeFriendlyErrorMessage(err.message) ||
                'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Please sign in through the Facility / Pharmacy Portal.',
            });
            showError(null);
            return;
          }
          if (err.account_type === 'patient' || err.status === 409) {
            setOtpSent(false);
            setOtpCode('');
            setSuccessNotice(null);
            setDetectedExistingPatient(
              sanitizeFriendlyErrorMessage(err.message) || 'An account with these credentials already exists. Please sign in to your existing customer account.'
            );
            showError(null);
            return;
          }
          throw err;
        }
      },
      {
        onError: (mapped) => {
          if (mapped.field === 'phone' || mapped.field === 'email') {
            authForm.setFieldError(mapped.field as any, mapped.message);
            authForm.focusField(mapped.field);
          } else {
            showError(mapped.message);
          }
        },
      }
    );
  };

  const handleRecoverPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const identifier = getIdentifier();

    if (method === 'email') {
      const valid = authForm.validateFields([
        { field: 'email', value: email, required: true, type: 'email' },
      ]);
      if (!valid) return;

      showError(null);
      await authForm.runSubmit(
        async () => {
          const cleanEmail = email.trim().toLowerCase();
          const sbStatus = await hydrateSupabaseFromServerConfig();
          if (sbStatus.configured && supabase) {
            const { error: sbErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
              redirectTo: `${window.location.origin}/reset-password`,
            });
            if (sbErr && /rate limit|too many/i.test(sbErr.message || '')) {
              throw new Error(sanitizeFriendlyErrorMessage(sbErr.message));
            }
            setEmailResetSent(true);
            showSuccess(
              'If an account with that email exists, password recovery instructions have been sent. Please check your inbox and spam folder.'
            );
            emitAppToast('Password reset instructions sent if the account exists', 'success');
            return;
          }
          await handleSendOtp('recovery');
        },
        {
          onError: (mapped) => {
            showError(mapped.message);
          },
        }
      );
      return;
    }

    if (!otpSent) {
      await handleSendOtp('recovery');
      return;
    }

    const isValid = authForm.validateFields([
      {
        field: 'otpCode',
        value: otpCode,
        required: true,
        custom: (v) => (String(v || '').trim().length < 6 ? 'Please enter the 6-digit verification code' : null),
      },
      { field: 'password', value: password, required: true, type: 'password', minLength: 6 },
      {
        field: 'confirmPassword',
        value: confirmPassword,
        required: true,
        custom: (v) => (v !== password ? 'Passwords do not match' : null),
      },
    ]);
    if (!isValid) return;

    showError(null);
    await authForm.runSubmit(
      async () => {
        try {
          const bot_defense = await botDefense.consumeAndRefreshPayload();
          const response = await api.recoverCustomerPassword(identifier, otpCode, password, bot_defense);
          emitAppToast('Password reset successfully', 'success');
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
              message: sanitizeFriendlyErrorMessage(err.message) || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Please sign in through the Facility / Pharmacy Portal.',
            });
            showError(null);
            return;
          }
          throw err;
        }
      },
      {
        onError: (mapped) => {
          showError(mapped.message);
        },
      }
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl border border-slate-200 w-full my-0 sm:my-8 max-h-[94dvh] flex flex-col animate-in fade-in zoom-in-95 duration-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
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
            <form ref={authForm.formRef} noValidate onSubmit={handleLoginWithPassword} className="space-y-4">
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
                      name="phone"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        authForm.clearFieldError('phone');
                      }}
                      placeholder="+254 712 345 678"
                      className={getInputErrorClass(
                        authForm.fieldErrors.phone,
                        'w-full pl-10 pr-3.5 py-2.5 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                      autoComplete="tel"
                    />
                  ) : (
                    <input
                      type="email"
                      name="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        authForm.clearFieldError('email');
                      }}
                      placeholder="you@domain.co.ke"
                      className={getInputErrorClass(
                        authForm.fieldErrors.email,
                        'w-full pl-10 pr-3.5 py-2.5 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none',
                        'border-slate-300 bg-white'
                      )}
                      autoComplete="email"
                    />
                  )}
                </div>
                <FormFieldError message={method === 'phone' ? authForm.fieldErrors.phone : authForm.fieldErrors.email} />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot-password');
                      setErrorMessage(null);
                      authForm.resetFormState();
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
                    name="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      authForm.clearFieldError('password');
                    }}
                    placeholder="Enter customer password"
                    className={getInputErrorClass(
                      authForm.fieldErrors.password,
                      'w-full pl-10 pr-10 py-2.5 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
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
                <FormFieldError message={authForm.fieldErrors.password} />
              </div>

              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />

              <div className="[&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={authForm.isSubmitting}
                  isSlow={authForm.isSlow}
                  disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                  label="Sign In as Customer"
                  loadingLabel="Signing In..."
                  icon={<ArrowRight className="w-4 h-4" />}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow-xs"
                />
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login-otp');
                    setErrorMessage(null);
                    authForm.resetFormState();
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
            <form ref={authForm.formRef} noValidate onSubmit={handleLoginWithOtp} className="space-y-4">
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
                      name="phone"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        authForm.clearFieldError('phone');
                      }}
                      placeholder="+254 712 345 678"
                      disabled={otpSent}
                      className={getInputErrorClass(
                        authForm.fieldErrors.phone,
                        'w-full pl-10 pr-3.5 py-2.5 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-50',
                        'border-slate-300 bg-white'
                      )}
                    />
                  ) : (
                    <input
                      type="email"
                      name="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        authForm.clearFieldError('email');
                      }}
                      placeholder="you@domain.co.ke"
                      disabled={otpSent}
                      className={getInputErrorClass(
                        authForm.fieldErrors.email,
                        'w-full pl-10 pr-3.5 py-2.5 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none disabled:bg-slate-50',
                        'border-slate-300 bg-white'
                      )}
                    />
                  )}
                </div>
                <FormFieldError message={method === 'phone' ? authForm.fieldErrors.phone : authForm.fieldErrors.email} />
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

              <div className="[&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={authForm.isSubmitting}
                  isSlow={authForm.isSlow}
                  disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                  label={otpSent ? 'Verify & Sign In' : 'Send Verification Code'}
                  loadingLabel="Verifying..."
                  icon={<ArrowRight className="w-4 h-4" />}
                  className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow-xs"
                />
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login-password');
                    authForm.resetFormState();
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                >
                  ← Back to Password Login
                </button>
              </div>
            </form>
          )}

          {/* MODE: REGISTER NEW CUSTOMER ACCOUNT */}
          {mode === 'register' && (
            <form ref={authForm.formRef} noValidate onSubmit={handleRegister} className="space-y-3.5">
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
                        name="fullName"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          authForm.clearFieldError('fullName');
                        }}
                        placeholder="e.g. Wanjiku Mwangi"
                        className={getInputErrorClass(
                          authForm.fieldErrors.fullName,
                          'w-full pl-10 pr-3.5 py-2 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:outline-none',
                          'border-slate-300 bg-white'
                        )}
                      />
                    </div>
                    <FormFieldError message={authForm.fieldErrors.fullName} />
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
                            name="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              authForm.clearFieldError('email');
                            }}
                            placeholder="wanjiku@domain.co.ke"
                            className={getInputErrorClass(
                              authForm.fieldErrors.email,
                              'w-full min-h-[44px] px-3 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none',
                              'border-slate-300 bg-white'
                            )}
                          />
                          <FormFieldError message={authForm.fieldErrors.email} />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Mobile Phone (+254) (Optional)
                          </label>
                          <input
                            type="tel"
                            name="phone"
                            value={phone.trim() === '+254 7' ? '' : phone}
                            onChange={(e) => {
                              setPhone(e.target.value);
                              authForm.clearFieldError('phone');
                            }}
                            placeholder="+254 712 345 678"
                            className={getInputErrorClass(
                              authForm.fieldErrors.phone,
                              'w-full min-h-[44px] px-3 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none font-mono',
                              'border-slate-300 bg-white'
                            )}
                          />
                          <FormFieldError message={authForm.fieldErrors.phone} />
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
                            name="phone"
                            value={phone}
                            onChange={(e) => {
                              setPhone(e.target.value);
                              authForm.clearFieldError('phone');
                            }}
                            placeholder="+254 712 345 678"
                            className={getInputErrorClass(
                              authForm.fieldErrors.phone,
                              'w-full min-h-[44px] px-3 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none font-mono',
                              'border-slate-300 bg-white'
                            )}
                          />
                          <FormFieldError message={authForm.fieldErrors.phone} />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Email Address {!testModeAllowed ? <span className="text-rose-500">*</span> : '(Optional)'}
                          </label>
                          <input
                            type="email"
                            name="email"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              authForm.clearFieldError('email');
                            }}
                            placeholder="wanjiku@domain.co.ke"
                            className={getInputErrorClass(
                              authForm.fieldErrors.email,
                              'w-full min-h-[44px] px-3 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none',
                              'border-slate-300 bg-white'
                            )}
                          />
                          <FormFieldError message={authForm.fieldErrors.email} />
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
                          name="password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            authForm.clearFieldError('password');
                          }}
                          placeholder="••••••••"
                          className={getInputErrorClass(
                            authForm.fieldErrors.password,
                            'w-full min-h-[44px] pl-3 pr-10 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none',
                            'border-slate-300 bg-white'
                          )}
                          autoComplete="new-password"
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
                      <FormFieldError message={authForm.fieldErrors.password} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          name="confirmPassword"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            authForm.clearFieldError('confirmPassword');
                          }}
                          placeholder="••••••••"
                          className={getInputErrorClass(
                            authForm.fieldErrors.confirmPassword,
                            'w-full min-h-[44px] pl-3 pr-10 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none',
                            'border-slate-300 bg-white'
                          )}
                          autoComplete="new-password"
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
                      <FormFieldError message={authForm.fieldErrors.confirmPassword} />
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

                  <FormFieldError message={authForm.fieldErrors.consents} />

                  <div className="pt-2 space-y-3">
                    <HoneypotFields controller={botDefense} />
                    <BotDefenseGuard controller={botDefense} />
                    <div className="[&>div]:items-stretch">
                      <FormSubmitButton
                        isSubmitting={authForm.isSubmitting}
                        isSlow={authForm.isSlow}
                        disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                        label={!testModeAllowed ? 'Create Patient Account' : method === 'email' ? 'Verify Email & Continue' : 'Verify Mobile & Continue'}
                        loadingLabel={!testModeAllowed ? 'Creating Account...' : 'Checking & Sending OTP...'}
                        icon={<ArrowRight className="w-4 h-4" />}
                        className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow-xs"
                      />
                    </div>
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

                  <div className="[&>div]:items-stretch">
                    <FormSubmitButton
                      isSubmitting={authForm.isSubmitting}
                      isSlow={authForm.isSlow}
                      disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                      label="Verify & Launch Customer Dashboard"
                      loadingLabel="Creating Account..."
                      icon={<ArrowRight className="w-4 h-4" />}
                      className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow-xs"
                    />
                  </div>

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
            <form ref={authForm.formRef} noValidate onSubmit={handleRecoverPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {method === 'phone' ? 'Registered Phone Number' : 'Registered Email Address'}
                </label>
                <input
                  type={method === 'phone' ? 'tel' : 'email'}
                  name={method === 'phone' ? 'phone' : 'email'}
                  value={method === 'phone' ? phone : email}
                  onChange={(e) => {
                    if (method === 'phone') {
                      setPhone(e.target.value);
                      authForm.clearFieldError('phone');
                    } else {
                      setEmail(e.target.value);
                      authForm.clearFieldError('email');
                    }
                  }}
                  placeholder={method === 'phone' ? '+254 712 345 678' : 'you@domain.co.ke'}
                  disabled={otpSent}
                  className={getInputErrorClass(
                    method === 'phone' ? authForm.fieldErrors.phone : authForm.fieldErrors.email,
                    'w-full px-3 py-2.5 border rounded-lg text-slate-900 text-sm focus:border-emerald-600 focus:outline-none disabled:bg-slate-50',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={method === 'phone' ? authForm.fieldErrors.phone : authForm.fieldErrors.email} />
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
                      name="otpCode"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => {
                        setOtpCode(e.target.value.replace(/\D/g, ''));
                        authForm.clearFieldError('otpCode');
                        showError(null);
                      }}
                      placeholder={testModeAllowed ? '123456' : '••••••'}
                      className={getInputErrorClass(
                        authForm.fieldErrors.otpCode,
                        'w-full text-center tracking-[0.5em] font-mono text-xl py-2.5 border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:outline-none',
                        'border-emerald-400 bg-white'
                      )}
                    />
                    <FormFieldError message={authForm.fieldErrors.otpCode} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          name="password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            authForm.clearFieldError('password');
                          }}
                          placeholder="••••••••"
                          className={getInputErrorClass(
                            authForm.fieldErrors.password,
                            'w-full min-h-[44px] pl-3 pr-10 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none',
                            'border-slate-300 bg-white'
                          )}
                          autoComplete="new-password"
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
                      <FormFieldError message={authForm.fieldErrors.password} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                      <div className="relative">
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          name="confirmPassword"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            authForm.clearFieldError('confirmPassword');
                          }}
                          placeholder="••••••••"
                          className={getInputErrorClass(
                            authForm.fieldErrors.confirmPassword,
                            'w-full min-h-[44px] pl-3 pr-10 py-2 border rounded-lg text-slate-900 text-xs focus:border-emerald-600 focus:outline-none',
                            'border-slate-300 bg-white'
                          )}
                          autoComplete="new-password"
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
                      <FormFieldError message={authForm.fieldErrors.confirmPassword} />
                    </div>
                  </div>
                </>
              )}

              <HoneypotFields controller={botDefense} />
              <BotDefenseGuard controller={botDefense} />

              {!emailResetSent && (
                <div className="[&>div]:items-stretch">
                  <FormSubmitButton
                    isSubmitting={authForm.isSubmitting}
                    isSlow={authForm.isSlow}
                    disabled={botDefense.status === 'locked' && botDefense.lockCountdown > 0}
                    label={
                      method === 'email'
                        ? 'Send Password Reset Link'
                        : otpSent
                        ? 'Update Password & Sign In'
                        : 'Send Reset Code'
                    }
                    loadingLabel="Processing..."
                    icon={<ArrowRight className="w-4 h-4" />}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow-xs"
                  />
                </div>
              )}

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login-password');
                    setEmailResetSent(false);
                    authForm.resetFormState();
                  }}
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
