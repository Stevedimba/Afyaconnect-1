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
import { api } from '../../services/api';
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
  const [method, setMethod] = useState<'phone' | 'email'>('phone');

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

  // Consent & legal modal state (unbundled essential vs optional marketing consent)
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Status & errors
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [detectedFacilityAccount, setDetectedFacilityAccount] = useState<{ identifier: string; message: string } | null>(null);
  const [detectedExistingPatient, setDetectedExistingPatient] = useState<string | null>(null);

  const botDefense = useBotDefense(false);

  // Sync mode when initialMode changes upon opening
  React.useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMessage(null);
      setSuccessNotice(null);
      setDetectedFacilityAccount(null);
      setDetectedExistingPatient(null);
      setOtpSent(false);
      setOtpCode('');
      setShowPassword(false);
      setShowConfirmPassword(false);
      setTermsAccepted(false);
      setPrivacyAccepted(false);
      setMarketingConsent(false);
      void botDefense.refreshChallenge();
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
      showSuccess(`Verification code dispatched to ${identifier}. Valid for 10 minutes. (Test OTP: 123456)`);
      if (res.devOtp) {
        showSuccess(`Verification code: ${res.devOtp} (Sent to ${identifier})`);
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
      showError('Please enter your phone number or email and password');
      return;
    }

    setLoading(true);
    showError(null);
    setDetectedFacilityAccount(null);
    try {
      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const response = await api.customerPasswordLogin(identifier, password, bot_defense);
      if (response.user.role !== 'patient') {
        setDetectedFacilityAccount({
          identifier,
          message: 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
        });
        return;
      }
      onSuccess(response.user);
    } catch (err: any) {
      botDefense.handleAuthError(err);
      if (err.recommended_portal === 'facility' || err.account_type === 'staff' || err.account_type === 'facility') {
        setDetectedFacilityAccount({
          identifier,
          message: err.message || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
        });
        showError(null);
      } else {
        showError(err.message || 'Invalid credentials. You can use OTP Login or create a free account.');
      }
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
      showError('Please enter the 6-digit verification code (e.g. 123456)');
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

    if (!otpSent) {
      if (method === 'email') {
        if (!identifier || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
          showError('Please enter a valid personal email address');
          return;
        }
      } else if (!identifier || identifier.replace(/\D/g, '').length < 9) {
        showError('Please enter a valid Kenyan mobile phone number (e.g. +254712345678)');
        return;
      }

      const resolvedName = fullName.trim() || (identifier.includes('@') ? identifier.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'AfyaConnect Customer');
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
      if (!termsAccepted || !privacyAccepted) {
        showError('Please accept both the Terms of Service and Privacy Policy (health data acknowledgement) to continue.');
        return;
      }
      await handleSendOtp('registration');
      return;
    }

    if (!otpCode || otpCode.length < 6) {
      showError('Please enter the 6-digit verification code (e.g. 123456)');
      return;
    }

    setLoading(true);
    showError(null);
    setDetectedFacilityAccount(null);
    setDetectedExistingPatient(null);
    try {
      const resolvedName = fullName.trim() || (identifier.includes('@') ? identifier.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'AfyaConnect Customer');
      const optPhone = getOptionalPhoneNormalized();
      const regPhone = method === 'phone' ? identifier : optPhone;
      const regEmail = method === 'email'
        ? identifier
        : (email.trim().includes('@') ? email.trim().toLowerCase() : `${regPhone.replace(/[^0-9]/g, '')}@patient.afyaconnect.co.ke`);

      const bot_defense = await botDefense.consumeAndRefreshPayload();
      const response = await api.registerCustomer({
        name: resolvedName,
        fullName: resolvedName,
        identifier,
        otpCode,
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
        privacy_accepted: privacyAccepted,
        marketing_consent: marketingConsent,
        consent_version: '1.0',
        consent_timestamp: new Date().toISOString(),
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
          message: err.message || 'Access Restricted: This account belongs to an authorized Pharmacy / Facility Staff account. Facility credentials cannot be used on the Customer Portal. Please sign in through the Facility / Pharmacy Portal.',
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
        showError(err.message || 'Registration failed. Please check your verification code.');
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
                src="/assets/aistudio/Klinik-Telehealth-LOGO_61b54137.png"
                alt="Klinik Telehealth"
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
                  {/* Test OTP Helper */}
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
                      placeholder="123456"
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
                            Email Address (Optional)
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="wanjiku@domain.co.ke"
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

                  {/* Unbundled Registration Consents */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5 text-xs">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => {
                          setTermsAccepted(e.target.checked);
                          if (e.target.checked && privacyAccepted) showError(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-[11px] text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Required:</span> I have read and agree to the AfyaConnect{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal(true)}
                          className="text-cyan-700 hover:text-cyan-800 underline font-semibold cursor-pointer"
                        >
                          Terms of Service
                        </button>{' '}
                        (<a
                          href="/terms-of-service"
                          onClick={(e) => {
                            e.preventDefault();
                            window.history.pushState({}, '', '/terms-of-service');
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }}
                          className="text-cyan-700 hover:underline font-medium"
                        >
                          Open Full Page
                        </a>).
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1.5 border-t border-slate-200/80">
                      <input
                        type="checkbox"
                        checked={privacyAccepted}
                        onChange={(e) => {
                          setPrivacyAccepted(e.target.checked);
                          if (termsAccepted && e.target.checked) showError(null);
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-[11px] text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Required:</span> I acknowledge that I have read the{' '}
                        <button
                          type="button"
                          onClick={() => setShowPrivacyModal(true)}
                          className="text-cyan-700 hover:text-cyan-800 underline font-semibold cursor-pointer"
                        >
                          Privacy Policy
                        </button>{' '}
                        (<a
                          href="/privacy-policy"
                          onClick={(e) => {
                            e.preventDefault();
                            window.history.pushState({}, '', '/privacy-policy');
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }}
                          className="text-cyan-700 hover:underline font-medium"
                        >
                          Open Full Page
                        </a>) and understand how my personal and sensitive health/prescription data will be processed solely by AfyaConnect and my selected licensed pharmacy for dispensing and delivery under the Kenya Data Protection Act, 2019.
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1.5 border-t border-slate-200/80">
                      <input
                        type="checkbox"
                        checked={marketingConsent}
                        onChange={(e) => setMarketingConsent(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                      />
                      <span className="text-[11px] text-slate-600 leading-relaxed">
                        <span className="font-semibold text-slate-800">Optional:</span> I agree to receive promotional SMS, email and WhatsApp communications. (You may withdraw this consent at any time in My Profile.)
                      </span>
                    </label>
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
                        {loading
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

                  {/* Test OTP Helper Banner */}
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
                      placeholder="123456"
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
                  {/* Test OTP Helper Banner */}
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
                      placeholder="123456"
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
