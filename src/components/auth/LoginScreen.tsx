import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  Key,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Database,
  Clock,
  Building2,
  Sparkles,
} from 'lucide-react';
import { UserSession } from '../../types';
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
  const [isProduction, setIsProduction] = useState<boolean>(true);
  const [environmentLabel, setEnvironmentLabel] = useState<string>('PRODUCTION');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSelfSignUpOpen, setIsSelfSignUpOpen] = useState(false);

  useEffect(() => {
    checkEnvironment();
  }, []);

  const checkEnvironment = async () => {
    try {
      const envData = await api.getEnvironment();
      setIsProduction(envData.is_production);
      setEnvironmentLabel(envData.environment.toUpperCase());
    } catch (err) {
      console.warn('Could not check environment, default to production', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLoginError(null);

    try {
      const response = await api.login({
        email: emailInput,
        password: passwordInput,
      });
      onLogin(response.user);
    } catch (err: any) {
      setLoginError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-5 bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-700/50">
        {/* Left 2 Cols: Brand & Healthcare Security Overview */}
        <div className="md:col-span-2 bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 text-white p-6 sm:p-8 flex flex-col justify-between border-b md:border-b-0 md:border-r border-slate-800">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center font-bold text-white text-lg shadow-md">
                A
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">AfyaConnect</h1>
                <p className="text-[11px] text-slate-400">by Klinik Telehealth Kenya</p>
              </div>
            </div>

            <div className="pt-2">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded border ${
                    isProduction
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {isProduction ? 'Production Environment' : 'Demonstration Sandbox'}
                </span>
                <span className="text-[10px] text-slate-400 font-mono">v2.4</span>
              </div>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                Operating system for chronic pharmaceutical care, multi-tenant pharmacy infrastructure, and clinical CDSS safety.
              </p>
            </div>

            {/* Regulatory Compliance Badges */}
            <div className="space-y-2 pt-4 border-t border-slate-800/80 text-[11px] text-slate-300">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Kenya ODPC Sensitive Health Data Protection</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>PPB Good Pharmacy Practice Standards</span>
              </div>
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Strict Multi-Tenant Database Data Isolation</span>
              </div>
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Production Data Purged of All Test Records</span>
              </div>
              <div className="flex items-center gap-2 text-amber-300">
                <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Automated 1-Min Inactivity Session Logoff Active</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-800/80 text-[10px] text-slate-500">
            © 2026 Klinik Telehealth Ltd · All Rights Reserved
          </div>
        </div>

        {/* Right 3 Cols: Login Form ONLY */}
        <div className="md:col-span-3 p-6 sm:p-8 space-y-4 bg-white flex flex-col justify-center">
          {/* Inactivity Logged Out Alert */}
          {inactivityLoggedOut && (
            <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-xl text-xs text-amber-950 flex items-start gap-3 shadow-xs animate-in fade-in slide-in-from-top-2">
              <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-4 h-4 text-amber-700 animate-pulse" />
              </div>
              <div className="space-y-0.5">
                <div className="font-bold text-amber-950 flex items-center gap-1.5">
                  <span>Session Logged Off (1 Minute Inactivity)</span>
                  <span className="text-[9px] uppercase font-mono px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 font-bold">
                    Security Enforced
                  </span>
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Your session was automatically logged off after 1 minute of inactivity in compliance with Kenya ODPC and Pharmacy and Poisons Board healthcare data security protocols. Please input your credentials to resume access.
                </p>
              </div>
            </div>
          )}

          {logoutNotice && !inactivityLoggedOut && (
            <div className="p-3 bg-slate-100 border border-slate-300 rounded-xl text-xs text-slate-800 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{logoutNotice}</span>
            </div>
          )}

          {/* Mandatory Landing Protocol Notice */}
          <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-center gap-2 text-[11px] text-emerald-900">
            <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="leading-snug">
              <strong>Mandatory Authentication:</strong> All users visiting AfyaConnect must authenticate credentials first before accessing pharmacy tools or records.
            </span>
          </div>

          {/* Landing Navigation Tabs: Sign In vs Self Sign-Up */}
          <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              className="flex-1 py-1.5 px-3 bg-white text-slate-900 font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-default"
            >
              <Lock className="w-3.5 h-3.5 text-slate-700" />
              <span>Sign In to Facility</span>
            </button>
            <button
              type="button"
              onClick={() => setIsSelfSignUpOpen(true)}
              className="flex-1 py-1.5 px-3 text-emerald-800 hover:text-emerald-950 font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-50/70"
            >
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Register Pharmacy (Self Sign-Up)</span>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Sign in to your Account</h2>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold uppercase ${
                  isProduction
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}
              >
                {environmentLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your provisioned staff or administrator credentials
            </p>
          </div>

          {loginError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {/* Login Form: ONLY Email/Staff Username and Password */}
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1 text-xs">
                Email / Staff Username
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Enter your email or staff username"
                  className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-xs focus:ring-1 focus:ring-slate-900 focus:outline-none placeholder:text-slate-400"
                  required
                  autoComplete="username"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1 text-xs">
                Password
              </label>
              <div className="relative">
                <Key className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-9 pr-9 py-2.5 border border-slate-300 rounded-lg text-slate-900 text-xs focus:ring-1 focus:ring-slate-900 focus:outline-none placeholder:text-slate-400"
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold rounded-lg transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer text-xs mt-3"
            >
              <span>{isSubmitting ? 'Authenticating...' : 'Sign in to AfyaConnect'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Self Sign-Up Callout for New Pharmacies */}
          <div className="pt-1">
            <div className="relative my-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200"></div>
              </div>
              <div className="relative flex justify-center text-[10px] uppercase font-bold">
                <span className="bg-white px-2.5 text-slate-400">New Pharmacy Facility?</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSelfSignUpOpen(true)}
              className="w-full py-2.5 px-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 hover:from-emerald-100 hover:to-teal-100 border border-emerald-300 rounded-xl text-emerald-950 font-bold transition-all flex items-center justify-between shadow-xs cursor-pointer group"
            >
              <div className="flex items-center gap-2.5 text-left">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-950 flex items-center gap-1.5">
                    <span>Self Sign-Up for New Pharmacy</span>
                    <span className="text-[9px] bg-emerald-200 text-emerald-900 font-extrabold px-1.5 py-0.2 rounded-full uppercase">
                      Instant Active
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-normal">
                    Upload regulatory KYC &amp; complete payment for active profile
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-emerald-700 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>
          </div>

          {/* Clean security compliance footnote */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-center text-[10px] text-slate-400">
            <span>🔒 256-bit TLS Encrypted · Kenya ODPC &amp; PPB Health Security Compliant</span>
          </div>
        </div>
      </div>

      {/* Pharmacy Self Sign-Up Wizard Modal */}
      <PharmacySelfSignUpModal
        isOpen={isSelfSignUpOpen}
        onClose={() => setIsSelfSignUpOpen(false)}
        onSuccess={(user) => {
          setIsSelfSignUpOpen(false);
          onLogin(user);
        }}
      />
    </div>
  );
};
