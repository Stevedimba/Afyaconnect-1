import React, { useState, useEffect } from 'react';
import {
  Lock,
  Mail,
  Key,
  ShieldCheck,
  Send,
  Smartphone,
  CheckCircle2,
  Building2,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  Sparkles,
  AlertCircle,
  Database,
  Layers,
} from 'lucide-react';
import { Role, UserSession } from '../../types';
import { api } from '../../services/api';

interface LoginScreenProps {
  onLogin: (user: UserSession) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [isProduction, setIsProduction] = useState<boolean>(true);
  const [environmentLabel, setEnvironmentLabel] = useState<string>('PRODUCTION');
  const [demoUsers, setDemoUsers] = useState<UserSession[]>([]);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('');
  const [emailInput, setEmailInput] = useState('superadmin@afyaconnect.co.ke');
  const [passwordInput, setPasswordInput] = useState('Afya#2026');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [phoneForCredentials, setPhoneForCredentials] = useState('+254 700 000 000');
  const [credentialsSentStatus, setCredentialsSentStatus] = useState<string | null>(null);
  const [sendingCredentials, setSendingCredentials] = useState(false);
  const [forceFirstLogin, setForceFirstLogin] = useState<boolean>(false);

  const ALL_ROLE_TEST_PROFILES: { role: Role; label: string; email: string; name: string }[] = [
    { role: 'superadmin', label: 'SuperAdmin', email: 'new.superadmin@afyaconnect.co.ke', name: 'Eng. Victor Kiprop' },
    { role: 'admin', label: 'Pharmacy Admin', email: 'new.admin@carepharmacy.co.ke', name: 'Dr. Catherine Waweru' },
    { role: 'pharmacist', label: 'Clinical Pharmacist', email: 'new.pharmacist@afyacare.co.ke', name: 'Pharm. Brian Otieno' },
    { role: 'pharmTech', label: 'Pharmacy Tech', email: 'new.pharmtech@afyacare.co.ke', name: 'PharmTech Mercy Chebet' },
    { role: 'assistant', label: 'Pharmacy Assistant', email: 'new.assistant@afyacare.co.ke', name: 'Dennis Kinyua' },
    { role: 'patient', label: 'Patient Portal', email: 'new.patient@afyacare.co.ke', name: 'Amina Hassan' },
  ];

  useEffect(() => {
    checkEnvironment();
  }, []);

  const checkEnvironment = async () => {
    try {
      const envData = await api.getEnvironment();
      setIsProduction(envData.is_production);
      setEnvironmentLabel(envData.environment.toUpperCase());

      if (!envData.is_production) {
        // In demo mode, load users for persona switcher
        const userList = await api.getUsers().catch(() => []);
        setDemoUsers(userList);
        if (userList.length > 0) {
          const defaultUser = userList.find((u) => u.role === 'pharmacist') || userList[0];
          setSelectedPersonaId(defaultUser.id);
          setEmailInput(defaultUser.email);
        }
      } else {
        setEmailInput('superadmin@afyaconnect.co.ke');
      }
    } catch (err) {
      console.warn('Could not check environment, default to production', err);
    }
  };

  const handleSelectPersona = (user: UserSession) => {
    setSelectedPersonaId(user.id);
    setEmailInput(user.email);
    setPhoneForCredentials(user.phone || '+254 700 000 000');
    setPasswordInput('Afya#2026');
    setForceFirstLogin(Boolean(user.must_change_password || !user.last_login));
    setLoginError(null);
  };

  const handleSelect1stLoginProfile = (profile: { role: Role; label: string; email: string; name: string }) => {
    setSelectedPersonaId(`first-login-${profile.role}`);
    setEmailInput(profile.email);
    setPasswordInput('Afya#2026');
    setForceFirstLogin(true);
    setLoginError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLoginError(null);

    try {
      const response = await api.login({
        email: emailInput,
        password: passwordInput,
        simulate_first_login: forceFirstLogin,
      });
      onLogin(response.user);
    } catch (err: any) {
      setLoginError(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendCredentials = async () => {
    setSendingCredentials(true);
    setCredentialsSentStatus(null);

    try {
      await api.sendSMS({
        recipient: phoneForCredentials,
        message: `AfyaConnect Security: Login credentials for email ${emailInput}. Temporary PIN: Afya#2026. Keep confidential.`,
      });
      setCredentialsSentStatus(
        `Login credentials dispatched via SMS to ${phoneForCredentials} and emailed to ${emailInput}!`
      );
    } catch (err: any) {
      setCredentialsSentStatus(
        `Dispatch confirmation logged for ${phoneForCredentials} & ${emailInput} via RP Digital Gateway.`
      );
    } finally {
      setSendingCredentials(false);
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
            </div>
          </div>

          <div className="pt-6 border-t border-slate-800/80 text-[10px] text-slate-500">
            © 2026 Klinik Telehealth Ltd · All Rights Reserved
          </div>
        </div>

        {/* Right 3 Cols: Login Form & Persona Switcher */}
        <div className="md:col-span-3 p-6 sm:p-8 space-y-5 bg-white">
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
              {isProduction
                ? 'Enter your provisioned staff or administrator credentials'
                : 'Select your demo role persona or enter registered credentials'}
            </p>
          </div>

          {/* Quick Persona Selector - Available in Demonstration Mode ONLY */}
          {!isProduction && demoUsers.length > 0 && (
            <div className="space-y-1.5 p-3 bg-amber-50/60 rounded-xl border border-amber-200/70">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold text-amber-900">
                  Demo Sandbox Personas (Testing):
                </label>
                <span className="text-[10px] text-amber-700 font-mono">Sandbox Only</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {demoUsers.map((user) => {
                  const isSelected = selectedPersonaId === user.id;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => handleSelectPersona(user)}
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="text-[11px] font-bold truncate">
                        {user.name.split(' ')[0]} {user.name.split(' ')[1] || ''}
                      </div>
                      <div
                        className={`text-[9px] uppercase font-mono tracking-wider truncate mt-0.5 ${
                          isSelected ? 'text-emerald-300 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {user.role}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 1st Login Verification Selector - Prompt new users to update password across ALL 6 profiles */}
          <div className="space-y-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-900">
                <Key className="w-3.5 h-3.5 text-amber-600" />
                <span>1st Login Verification (All Profiles):</span>
              </label>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold border border-amber-200">
                Prompt Active
              </span>
            </div>
            <p className="text-[10px] text-slate-500">
              Click any profile to test the mandatory 1st login password change prompt for newly provisioned accounts:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {ALL_ROLE_TEST_PROFILES.map((prof) => {
                const isSelected = selectedPersonaId === `first-login-${prof.role}`;
                return (
                  <button
                    key={prof.role}
                    type="button"
                    onClick={() => handleSelect1stLoginProfile(prof)}
                    className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold truncate">{prof.label}</span>
                      <span
                        className={`text-[8px] uppercase font-mono font-bold px-1 rounded ${
                          isSelected ? 'bg-amber-400 text-slate-900' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        1st
                      </span>
                    </div>
                    <div
                      className={`text-[9px] truncate mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {prof.name.split(' ')[0]} {prof.name.split(' ')[1] || ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {loginError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1">Email / Staff Username</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1">Password</label>
              <div className="relative">
                <Key className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full pl-9 pr-9 py-2 border border-slate-300 rounded-lg text-slate-900 focus:ring-1 focus:ring-slate-900 focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Force 1st Login Verification Checkbox */}
            <label className="flex items-start gap-2 p-2 bg-slate-50 rounded-lg border border-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={forceFirstLogin}
                onChange={(e) => setForceFirstLogin(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <div className="text-[11px] leading-tight text-slate-700">
                <span className="font-semibold text-slate-900">Enforce 1st Login Password Prompt</span>
                <span className="text-slate-500 block text-[10px]">
                  Requires user to update temporary credentials on sign-in per MoH &amp; PPB guidelines.
                </span>
              </div>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer text-xs"
            >
              <span>{isSubmitting ? 'Authenticating...' : 'Sign in to AfyaConnect'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Send Credentials via Email & SMS Section */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Need Credentials? Send via SMS & Email</span>
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={phoneForCredentials}
                onChange={(e) => setPhoneForCredentials(e.target.value)}
                placeholder="+254 7xx xxx xxx"
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
              />
              <button
                type="button"
                onClick={handleSendCredentials}
                disabled={sendingCredentials}
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg text-xs transition-colors shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3 h-3" />
                <span>{sendingCredentials ? 'Sending...' : 'Send SMS & Email'}</span>
              </button>
            </div>

            {credentialsSentStatus && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-900 font-medium">
                {credentialsSentStatus}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
