import React, { useState } from 'react';
import {
  Mail,
  Key,
  ShieldCheck,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Building2,
  Lock,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { UserSession, PharmacyTenant } from '../../types';
import { api } from '../../services/api';
import { PharmacySelfSignUpModal } from './PharmacySelfSignUpModal';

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
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSelfSignUpOpen, setIsSelfSignUpOpen] = useState(false);
  const [rejectedPharmacy, setRejectedPharmacy] = useState<PharmacyTenant | null>(null);
  const [rejectionFeedback, setRejectionFeedback] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLoginError(null);
    setRejectedPharmacy(null);
    setRejectionFeedback(null);

    try {
      const response = await api.login({
        email: emailInput,
        password: passwordInput,
      });
      onLogin(response.user);
    } catch (err: any) {
      if (err.approval_status === 'rejected' || err.can_resubmit) {
        setRejectedPharmacy(err.pharmacy || null);
        setRejectionFeedback(err.rejection_reason || err.message);
        setLoginError(null);
      } else {
        setRejectedPharmacy(null);
        setRejectionFeedback(null);
        setLoginError(err.message || 'Authentication failed. Please verify your credentials.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Left Column: Quiet Brand & Platform Overview (5 cols) */}
        <div className="lg:col-span-5 bg-gradient-to-b from-slate-900 to-slate-950 p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white text-lg shadow-sm">
                A
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">AfyaConnect</h1>
                <p className="text-xs text-slate-400">Clinical Pharmacy &amp; Wellness</p>
              </div>
            </div>

            <p className="text-sm text-slate-300 mt-6 leading-relaxed">
              Operating infrastructure for community pharmacies, chronic disease management, and verified SasaPay patient payments.
            </p>

            <div className="mt-8 space-y-4 text-xs text-slate-300">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium text-slate-200">Patient Data Protection</span>
                  <p className="text-slate-400 text-[11px] mt-0.5">Compliant with Kenya ODPC and Pharmacy &amp; Poisons Board regulations.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium text-slate-200">Isolated Multi-Tenant Security</span>
                  <p className="text-slate-400 text-[11px] mt-0.5">Role-based controls keeping tenant records strictly segregated.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Building2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium text-slate-200">Integrated Dispensary &amp; Billing</span>
                  <p className="text-slate-400 text-[11px] mt-0.5">Automated invoice creation and real-time mobile money settlement.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
            <span>© 2026 Klinik Telehealth Ltd</span>
            <span>Healthcare Cloud</span>
          </div>
        </div>

        {/* Right Column: Clean, Uncluttered Sign In Form (7 cols) */}
        <div className="lg:col-span-7 bg-white text-slate-900 p-8 sm:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-6">
            {/* Header */}
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to your facility</h2>
              <p className="text-xs text-slate-500 mt-1">
                Enter your staff credentials to access your pharmacy workspace.
              </p>
            </div>

            {/* Inactivity Logged Out Alert */}
            {inactivityLoggedOut && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-amber-950">Session expired</span>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Your session was logged off due to inactivity to protect sensitive patient data. Please sign in again.
                  </p>
                </div>
              </div>
            )}

            {logoutNotice && !inactivityLoggedOut && (
              <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-700 flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{logoutNotice}</span>
              </div>
            )}

            {/* Application Rejected / Needs Correction Banner */}
            {rejectedPharmacy && (
              <div className="p-4 bg-rose-50 border-2 border-rose-300 rounded-xl space-y-2.5 text-xs animate-in fade-in shadow-xs">
                <div className="flex items-center gap-2 font-bold text-rose-950">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Action Required: Application Needs Correction</span>
                </div>
                <p className="text-slate-700 text-xs leading-relaxed">
                  Your application for <strong>{rejectedPharmacy.name}</strong> was reviewed by AfyaConnect SuperAdmin and requires updates:
                </p>
                <div className="p-2.5 bg-white rounded-lg border border-rose-200 text-rose-950 font-mono text-[11px] leading-relaxed whitespace-pre-wrap shadow-inner">
                  {rejectionFeedback || rejectedPharmacy.rejection_reason}
                </div>
                <button
                  type="button"
                  onClick={() => setIsSelfSignUpOpen(true)}
                  className="w-full py-2.5 px-4 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Correct Documents &amp; Resubmit Application</span>
                </button>
              </div>
            )}

            {loginError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-snug">{loginError}</span>
              </div>
            )}

            {/* Clean Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email or Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="name@pharmacy.co.ke"
                    className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none placeholder:text-slate-400 transition-colors"
                    required
                    autoComplete="username"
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
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-sm focus:border-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none placeholder:text-slate-400 transition-colors"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-medium rounded-lg transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer text-sm"
              >
                <span>{isSubmitting ? 'Authenticating...' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Self Sign-Up for New Pharmacies - Clean, Uncluttered Entry */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">New pharmacy facility?</span>
              <button
                type="button"
                onClick={() => {
                  setRejectedPharmacy(null);
                  setRejectionFeedback(null);
                  setIsSelfSignUpOpen(true);
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer hover:underline"
              >
                <span>Register facility</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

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
    </div>
  );
};
