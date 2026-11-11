import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { UserSession, PharmacyTenant } from '../../types';
import { api, clearSession } from '../../services/api';
import { PharmacySelfSignUpModal } from './PharmacySelfSignUpModal';
import { CustomerAuthModal } from './CustomerAuthModal';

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
  // Active door view: 'selector' | 'facility' | 'courier'
  const [activePortalDoor, setActivePortalDoor] = useState<'selector' | 'facility' | 'courier'>('selector');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activePortalDoor]);

  // Facility Login state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSelfSignUpOpen, setIsSelfSignUpOpen] = useState(false);
  const [rejectedPharmacy, setRejectedPharmacy] = useState<PharmacyTenant | null>(null);
  const [rejectionFeedback, setRejectionFeedback] = useState<string | null>(null);
  const [detectedPatientAccount, setDetectedPatientAccount] = useState<{ email: string; message: string } | null>(null);
  const [detectedCourierAccount, setDetectedCourierAccount] = useState<{ email: string; message: string } | null>(null);

  // Courier Login state
  const [courierInput, setCourierInput] = useState('');
  const [courierPassword, setCourierPassword] = useState('');
  const [showCourierPassword, setShowCourierPassword] = useState(false);
  const [isCourierSubmitting, setIsCourierSubmitting] = useState(false);
  const [courierError, setCourierError] = useState<string | null>(null);
  const [detectedStaffAccount, setDetectedStaffAccount] = useState<{ identifier: string; message: string; recommended_portal?: string } | null>(null);

  const handleCourierSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCourierSubmitting(true);
    setCourierError(null);
    setDetectedStaffAccount(null);

    try {
      const response = await api.login({
        email: courierInput,
        password: courierPassword,
        portal_type: 'courier',
      });

      // Strict role check: Non-courier accounts cannot enter Courier Portal
      if (response.user.role !== 'courier') {
        clearSession();
        setDetectedStaffAccount({
          identifier: courierInput,
          message: 'Access Restricted: SuperAdmin credentials cannot be used to sign in to the Courier Portal. SuperAdmin operations are managed via Option A: Facility / Pharmacy Portal.',
          recommended_portal: 'facility',
        });
        return;
      }

      onLogin(response.user);
    } catch (err: any) {
      if (err.recommended_portal === 'facility' || ['superadmin', 'admin', 'pharmacist', 'assistant', 'cashier'].includes(err.account_type)) {
        setDetectedStaffAccount({
          identifier: courierInput,
          message: err.message || 'Access Restricted: SuperAdmin and Pharmacy Facility staff accounts cannot sign in to the Courier Portal. Please sign in via Option A (Facility / Admin Login).',
          recommended_portal: 'facility',
        });
        setCourierError(null);
      } else if (err.recommended_portal === 'patient' || err.account_type === 'patient') {
        setDetectedStaffAccount({
          identifier: courierInput,
          message: err.message || 'Access Restricted: Patient accounts cannot sign in to the Courier Portal. Please sign in via Option B: Customer / Patient Portal.',
          recommended_portal: 'patient',
        });
        setCourierError(null);
      } else {
        setDetectedStaffAccount(null);
        setCourierError(err.message || 'Authentication failed. Please verify your courier credentials or contact your fleet manager.');
      }
    } finally {
      setIsCourierSubmitting(false);
    }
  };

  // Customer Auth Modal state
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerModalMode, setCustomerModalMode] = useState<'login-password' | 'login-otp' | 'register' | 'forgot-password'>('login-password');

  const handleFacilitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLoginError(null);
    setRejectedPharmacy(null);
    setRejectionFeedback(null);
    setDetectedPatientAccount(null);
    setDetectedCourierAccount(null);

    try {
      const response = await api.login({
        email: emailInput,
        password: passwordInput,
        portal_type: 'facility',
      });

      onLogin(response.user);
    } catch (err: any) {
      if (err.recommended_portal === 'patient' || err.account_type === 'patient') {
        setDetectedPatientAccount({
          email: emailInput,
          message: err.message || 'This credential belongs to a Customer / Patient account. Patient credentials cannot access the Facility / Pharmacy Portal.',
        });
        setDetectedCourierAccount(null);
        setLoginError(null);
        setRejectedPharmacy(null);
      } else if (err.recommended_portal === 'courier' || err.account_type === 'courier') {
        setDetectedCourierAccount({
          email: emailInput,
          message: err.message || 'Access Restricted: Fleet Courier accounts cannot access the Pharmacy Facility Portal. Please sign in through Option C: Fleet Courier Portal.',
        });
        setDetectedPatientAccount(null);
        setLoginError(null);
        setRejectedPharmacy(null);
      } else if (err.approval_status === 'rejected' || err.can_resubmit) {
        setRejectedPharmacy(err.pharmacy || null);
        setRejectionFeedback(err.rejection_reason || err.message);
        setLoginError(null);
        setDetectedPatientAccount(null);
        setDetectedCourierAccount(null);
      } else {
        setRejectedPharmacy(null);
        setRejectionFeedback(null);
        setDetectedPatientAccount(null);
        setDetectedCourierAccount(null);
        setLoginError(err.message || 'Authentication failed. Please verify your credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6 lg:p-8">
      {/* Top Bar Brand with Klinik Telehealth Logo */}
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between pb-6 border-b border-slate-800/80">
        <div className="flex items-center gap-3.5">
          <div className="bg-white rounded-xl p-1.5 shadow-md border border-slate-700/60 flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/Klinik-Telehealth-LOGO_61b54137.png"
              alt="Klinik Telehealth"
              className="h-10 sm:h-11 w-auto object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white">AfyaConnect</h1>
              <span className="text-[10px] font-semibold bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 px-2.5 py-0.5 rounded-full">
                Powered by Klinik Telehealth
              </span>
            </div>
            <p className="text-xs text-slate-400">Integrated Clinical Pharmacy &amp; Patient Telehealth Portal</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {activePortalDoor !== 'selector' && (
            <button
              type="button"
              onClick={() => {
                setActivePortalDoor('selector');
                setLoginError(null);
                setDetectedPatientAccount(null);
                setDetectedCourierAccount(null);
                setDetectedStaffAccount(null);
                setCourierError(null);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/80 font-medium transition-colors cursor-pointer text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
              <span>← Back to Portal Selection</span>
            </button>
          )}

          <div className="hidden sm:flex items-center gap-1.5 text-slate-400 text-xs pl-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Kenya ODPC &amp; PPB Compliant</span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-5xl w-full mx-auto my-auto py-6 sm:py-8 flex flex-col items-center justify-center">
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

        {/* VIEW 1: DEDICATED FACILITY SIGN IN PAGE (Opens in view with no scrolling required) */}
        {activePortalDoor === 'facility' ? (
          <div className="w-full max-w-lg mx-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="bg-white text-slate-900 rounded-2xl p-6 sm:p-8 shadow-2xl border border-slate-200">
              {/* Card Header */}
              <div className="pb-5 border-b border-slate-100 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] text-red-700 font-semibold uppercase tracking-wider">
                    <Building2 className="w-3 h-3 text-red-600" />
                    <span>Pharmacy Premise Portal</span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">
                    Sign in to Pharmacy Facility
                  </h2>
                  <p className="text-xs text-slate-500">
                    Enter authorized facility credentials (SuperAdmin, Admin, Pharmacist, Assistant).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalDoor('selector');
                    setLoginError(null);
                    setDetectedPatientAccount(null);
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

              {loginError && (
                <div className="my-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleFacilitySubmit} className="space-y-4 mt-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email or Staff Username
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (detectedPatientAccount) setDetectedPatientAccount(null);
                      }}
                      placeholder="pharmacist@pharmacy.co.ke"
                      className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-red-600 focus:ring-1 focus:ring-red-600 focus:outline-none"
                      required
                      autoComplete="username"
                      autoFocus
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        if (detectedPatientAccount) setDetectedPatientAccount(null);
                      }}
                      placeholder="Enter staff password"
                      className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-red-600 focus:ring-1 focus:ring-red-600 focus:outline-none"
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 disabled:opacity-60 text-white font-semibold rounded-lg transition-all shadow-md shadow-red-950/40 flex items-center justify-center gap-2 cursor-pointer text-sm"
                >
                  <span>{isSubmitting ? 'Authenticating Staff...' : 'Sign In to Facility Workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Bottom Actions */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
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
                    <span className="font-semibold text-rose-950">Courier Authentication Error</span>
                    <p className="text-rose-700 text-[11px] leading-relaxed">{courierError}</p>
                  </div>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleCourierSubmit} className="space-y-4 pt-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Courier ID, Phone (+254) or Email *
                  </label>
                  <div className="relative">
                    <Truck className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      value={courierInput}
                      onChange={(e) => setCourierInput(e.target.value)}
                      placeholder="e.g. CR-1048 or rider@bodamed.co.ke or 0712345678"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-medium"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Use your assigned Courier ID or registered phone number.
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Password *
                    </label>
                    <span className="text-[10px] text-slate-500">
                      Initial password provided by Fleet Admin
                    </span>
                  </div>
                  <div className="relative">
                    <Key className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type={showCourierPassword ? 'text' : 'password'}
                      required
                      value={courierPassword}
                      onChange={(e) => setCourierPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full pl-9 pr-9 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCourierPassword(!showCourierPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showCourierPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Quick Test Credential Auto-fill Button */}
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs flex items-center justify-between">
                  <div className="text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">Test Rider Demo:</span> Peter Mwangi (CR-1048)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCourierInput('rider@bodamed.co.ke');
                      setCourierPassword('Afya#2026');
                    }}
                    className="px-2 py-1 text-[10px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 rounded cursor-pointer transition-colors"
                  >
                    Quick Fill
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isCourierSubmitting}
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-lg text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs mt-2"
                >
                  <span>{isCourierSubmitting ? 'Authenticating Courier...' : 'Sign in to Courier Workspace'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Bottom Actions */}
              <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
                <div className="text-[11px] text-slate-500">
                  New rider? Registration is managed via your Fleet Dispatcher.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalDoor('selector');
                  }}
                  className="text-emerald-700 hover:text-emerald-800 font-medium hover:underline cursor-pointer"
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
            <div className="text-center mb-8">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Welcome to AfyaConnect
              </h2>
              <p className="text-sm text-slate-400 max-w-2xl mx-auto mt-2">
                One unified healthcare cloud. Select your portal door below to access dispensary operations, patient telemedicine, or dedicated fleet delivery dispatch.
              </p>
            </div>

            {/* THREE-DOOR ACCESS CARDS */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* OPTION A: Facility / Pharmacy Portal */}
              <div className="bg-gradient-to-b from-slate-900 via-slate-900 to-rose-950/30 border border-rose-900/40 hover:border-red-500/80 rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 shadow-xl hover:shadow-2xl hover:shadow-red-950/30 relative group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-red-500/10 border border-red-500/25 text-red-500 flex items-center justify-center shadow-inner">
                      <Building2 className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-semibold tracking-wide uppercase px-2.5 py-1 bg-red-950/80 text-red-300 rounded-full border border-red-800/70">
                      Option A · Pharmacy Premise
                    </span>
                  </div>

                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 text-[10px] text-red-300 font-medium mb-2">
                      <span>Facility Credentials Required</span>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-red-400 transition-colors">
                      Facility / Pharmacy Login
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      For pharmacy owners, administrators, clinical pharmacists, dispensary technicians, and facility assistants.
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                    <li className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-red-400 shrink-0" />
                      <span>Email &amp; password authentication</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-red-400 shrink-0" />
                      <span>Isolated multi-tenant POS &amp; stock</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-red-400 shrink-0" />
                      <span>SuperAdmin, Admin &amp; Pharmacist access</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-800 space-y-3">
                  <button
                    type="button"
                    onClick={() => setActivePortalDoor('facility')}
                    className="w-full py-3 px-4 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:to-rose-500 text-white font-semibold rounded-xl transition-all shadow-lg shadow-red-950/50 flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    <span>Continue as Pharmacy</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <span>New facility?</span>
                    <button
                      type="button"
                      onClick={() => setIsSelfSignUpOpen(true)}
                      className="text-red-400 hover:text-red-300 font-semibold hover:underline cursor-pointer"
                    >
                      Register facility →
                    </button>
                  </div>
                </div>
              </div>

              {/* OPTION B: Customer / Patient Portal */}
              <div className="bg-gradient-to-b from-slate-900 via-slate-900 to-cyan-950/35 border border-cyan-800/40 hover:border-[#00A3FF]/90 rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 shadow-xl hover:shadow-2xl hover:shadow-cyan-950/40 relative group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-[#00A3FF] flex items-center justify-center shadow-inner">
                      <HeartPulse className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-semibold tracking-wide uppercase px-2.5 py-1 bg-cyan-950/80 text-cyan-300 rounded-full border border-cyan-800/70">
                      Option B · Patient Portal
                    </span>
                  </div>

                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-[10px] text-cyan-300 font-medium mb-2">
                      <span>Unique Personal Credentials</span>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-[#00A3FF] transition-colors">
                      Customer / Patient Portal
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      For individual customers seeking prescription medicines, doctor consultations, and health services.
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                    <li className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>Login with Kenyan Phone (+254) or Email</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Pill className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>Prescription uploads &amp; medicine orders</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Stethoscope className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span>Live tracking &amp; secure delivery OTP</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-800 space-y-3">
                  <button
                    type="button"
                    onClick={() => openCustomerAuth('login-password')}
                    className="w-full py-3 px-4 bg-gradient-to-r from-[#00A3FF] via-cyan-500 to-teal-500 hover:from-[#0092ee] hover:to-teal-400 text-white font-bold rounded-xl transition-all shadow-lg shadow-cyan-950/60 flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    <span>Continue as Customer</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => openCustomerAuth('register')}
                      className="w-full py-2 px-3 border border-[#00A3FF]/40 hover:bg-cyan-950/40 text-cyan-300 hover:text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Create Free Account →</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* OPTION C: Fleet Courier & Rider Portal */}
              <div className="bg-gradient-to-b from-slate-900 via-slate-900 to-emerald-950/35 border border-emerald-800/40 hover:border-emerald-500/90 rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-300 shadow-xl hover:shadow-2xl hover:shadow-emerald-950/40 relative group">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shadow-inner">
                      <Truck className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-semibold tracking-wide uppercase px-2.5 py-1 bg-emerald-950/80 text-emerald-300 rounded-full border border-emerald-800/70">
                      Option C · Fleet Courier Portal
                    </span>
                  </div>

                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] text-emerald-300 font-medium mb-2">
                      <span>Rider ID &amp; Fleet Clearance</span>
                    </div>
                    <h3 className="text-lg font-bold text-white group-hover:text-emerald-400 transition-colors">
                      Fleet Courier &amp; Rider Portal
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      For contracted fleet logistics riders, boda-boda dispatch, and delivery partners fulfilling pharmacy orders.
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800/80">
                    <li className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Mobile-first dashboard with audio alert chimes</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>2-Stage verification: Handover code &amp; Customer OTP</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Strict patient privacy (no clinical record access)</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-6 mt-6 border-t border-slate-800 space-y-3">
                  <button
                    type="button"
                    onClick={() => setActivePortalDoor('courier')}
                    className="w-full py-3 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-emerald-950/60 flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    <span>Continue as Courier Rider</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="text-center pt-1 text-xs text-slate-400">
                    <span>Partnered with BodaMed &amp; Certified Fleets</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-6xl w-full mx-auto pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
        <div>© 2026 Klinik Telehealth Ltd • AfyaConnect Platform</div>
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Kenya Data Protection (ODPC) Certified
          </span>
          <span className="text-slate-600">•</span>
          <span>Pharmacy &amp; Poisons Board (PPB) Compliant</span>
        </div>
      </footer>

      {/* Pharmacy Self Sign-Up Wizard Modal */}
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

      {/* Customer / Patient Auth Modal */}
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
    </div>
  );
};
