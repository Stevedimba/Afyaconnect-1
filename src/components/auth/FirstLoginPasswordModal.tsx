import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Key,
  Sparkles,
  ArrowRight,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { UserSession } from '../../types';
import { api, setSession } from '../../services/api';
import { useCreateForm, emitAppToast } from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

interface FirstLoginPasswordModalProps {
  isOpen: boolean;
  currentUser: UserSession;
  onSuccess: (updatedUser: UserSession) => void;
  onClose?: () => void;
}

export const FirstLoginPasswordModal: React.FC<FirstLoginPasswordModalProps> = ({
  isOpen,
  currentUser,
  onSuccess,
  onClose,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const passwordForm = useCreateForm<'new_password' | 'confirm_password'>();

  if (!isOpen || !currentUser) return null;

  const userRole = currentUser.role || 'pharmacist';
  const userName = currentUser.name || 'Staff Member';
  const userEmail = currentUser.email || '';

  // Password Strength Calculation
  const calculateStrength = (pass: string) => {
    let score = 0;
    if (pass.length >= 6) score += 25;
    if (pass.length >= 8) score += 25;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 25;
    if (/[0-9]/.test(pass) || /[^A-Za-z0-9]/.test(pass)) score += 25;
    return score;
  };

  const strength = calculateStrength(newPassword);

  const getStrengthLabel = (score: number) => {
    if (score < 50) return { label: 'Weak', color: 'text-rose-600', bar: 'bg-rose-500' };
    if (score < 75) return { label: 'Moderate', color: 'text-amber-600', bar: 'bg-amber-500' };
    return { label: 'Strong', color: 'text-emerald-600', bar: 'bg-emerald-500' };
  };

  const strengthInfo = getStrengthLabel(strength);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);

    const isValid = passwordForm.validateFields([
      {
        field: 'new_password',
        value: newPassword,
        required: true,
        type: 'password',
        minLength: 6,
        custom: () =>
          (userRole === 'klinik_group_ceo' || userRole === 'klinik_internal_staff') && strength < 100
            ? 'Executive & HQ internal staff passwords must be at least 8 characters with uppercase, lowercase, and numeric/symbol characters.'
            : null,
      },
      {
        field: 'confirm_password',
        value: confirmPassword,
        required: true,
        custom: (val) => (val !== newPassword ? 'Passwords do not match. Please verify both fields.' : null),
      },
    ]);
    if (!isValid) return;

    await passwordForm.runSubmit(async () => {
      const res = await api.changePassword(newPassword.trim());
      const updatedUser: UserSession = {
        ...currentUser,
        must_change_password: false,
        temp_password: newPassword.trim(),
        last_login: new Date().toISOString(),
      };
      setSession(updatedUser);
      const msg = res.message || 'Password successfully updated! Your account is now secured.';
      setSuccessMessage(msg);
      emitAppToast(msg, 'success');

      setTimeout(() => {
        onSuccess(updatedUser);
      }, 1200);
    });
  };

  const getRoleBadgeStyle = (role: string) => {
    switch (role) {
      case 'superadmin':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'admin':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'pharmacist':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'pharmTech':
        return 'bg-teal-100 text-teal-800 border-teal-200';
      case 'assistant':
        return 'bg-cyan-100 text-cyan-800 border-cyan-200';
      case 'patient':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'klinik_internal_staff':
        return 'bg-cyan-100 text-cyan-800 border-cyan-200';
      case 'klinik_group_ceo':
        return 'bg-slate-900 text-white border-slate-900';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const getRoleDescription = (role: string) => {
    switch (role) {
      case 'superadmin':
        return 'SuperAdmin Authority · Full Multi-Tenant Access & Infrastructure';
      case 'admin':
        return 'Pharmacy Administrator · Staff Management & Regulatory Operations';
      case 'pharmacist':
        return 'Clinical Pharmacist · Prescription Reviews, Dispensing & CDSS Alerts';
      case 'pharmTech':
        return 'Pharmacy Technician · Stock Batches & Counter Dispensing';
      case 'assistant':
        return 'Pharmacy Assistant · Patient Care Navigation & Refill Delivery';
      case 'patient':
        return 'Patient Health Portal · Chronic Regimens & Care Circle Access';
      case 'klinik_internal_staff':
        return 'Klinik Internal Staff · Department Operations & Governance Portal';
      case 'klinik_group_ceo':
        return 'CEO – Klinik Group · Apex Executive Governance & Management Portal';
      default:
        return 'Authorized Staff Profile';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/80 backdrop-blur-xs animate-in fade-in duration-150 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl w-full sm:max-w-lg border border-slate-200 my-auto animate-in zoom-in-95 duration-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">Security Requirement</h2>
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                  1st Login
                </span>
              </div>
              <p className="text-xs text-slate-400">Set your personal confidential password</p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors cursor-pointer"
              title="Close modal"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 text-xs text-slate-700 space-y-4">
          {/* Regulatory & Onboarding Context */}
          <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-3">
            <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <div className="text-[11px] text-amber-900 space-y-1">
              <div className="font-bold">Welcome to AfyaCare!</div>
              <p>
                Per Ministry of Health and Pharmacy &amp; Poisons Board Kenya data protection policies, all newly provisioned accounts must update their temporary password on their first login before accessing patient and pharmacy operations.
              </p>
            </div>
          </div>

          {/* User Persona Chip */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Active Profile</div>
                <div className="font-bold text-slate-900 truncate mt-0.5">{userName}</div>
                <div className="text-[11px] text-slate-500 font-mono truncate">{userEmail}</div>
              </div>
              <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border shrink-0 ${getRoleBadgeStyle(userRole)}`}>
                {userRole}
              </span>
            </div>
            <div className="text-[10px] text-slate-600 bg-white/80 px-2 py-1 rounded border border-slate-200/80 font-medium">
              {getRoleDescription(userRole)}
            </div>
          </div>

          {/* Form */}
          <form ref={passwordForm.formRef} noValidate onSubmit={handleSubmit} className="space-y-4">
            <FormBannerError message={passwordForm.fieldErrors.form} />

            {successMessage && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span className="font-medium">{successMessage}</span>
              </div>
            )}

            {/* New Password */}
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                New Personal Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="new_password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    passwordForm.clearFieldError('new_password');
                  }}
                  placeholder="Enter new password (min. 6 characters)"
                  className={getInputErrorClass(
                    passwordForm.fieldErrors.new_password,
                    'w-full px-3.5 py-2.5 pr-11 border rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none text-base sm:text-xs min-h-[44px]',
                    'border-slate-300 bg-white'
                  )}
                  autoFocus
                  disabled={passwordForm.isSubmitting || Boolean(successMessage)}
                />
                <FormFieldError message={passwordForm.fieldErrors.new_password} />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-2 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Password Strength Meter */}
              {newPassword && (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                    <span>Password Strength:</span>
                    <span className={`font-bold ${strengthInfo.color}`}>{strengthInfo.label}</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${strengthInfo.bar}`}
                      style={{ width: `${strength}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-slate-400 pt-0.5">
                    <span className={newPassword.length >= 6 ? 'text-emerald-600 font-semibold' : ''}>
                      ✓ Min. 6 chars
                    </span>
                    <span className={/[A-Z]/.test(newPassword) ? 'text-emerald-600 font-semibold' : ''}>
                      ✓ Capital letter
                    </span>
                    <span className={/[0-9!@#$%^&*]/.test(newPassword) ? 'text-emerald-600 font-semibold' : ''}>
                      ✓ Number/symbol
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Confirm New Password */}
            <div>
              <label className="block text-slate-700 font-semibold mb-1">
                Confirm New Password <span className="text-rose-500">*</span>
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                name="confirm_password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  passwordForm.clearFieldError('confirm_password');
                }}
                placeholder="Repeat new password"
                className={getInputErrorClass(
                  passwordForm.fieldErrors.confirm_password,
                  'w-full px-3.5 py-2.5 border rounded-xl focus:ring-2 focus:ring-slate-900 focus:outline-none text-base sm:text-xs min-h-[44px]',
                  'border-slate-300 bg-white'
                )}
                disabled={passwordForm.isSubmitting || Boolean(successMessage)}
              />
              <FormFieldError message={passwordForm.fieldErrors.confirm_password} />
              {!passwordForm.fieldErrors.confirm_password && confirmPassword && newPassword !== confirmPassword && (
                <p className="text-[10px] text-rose-500 mt-1">Passwords do not match yet</p>
              )}
            </div>

            {/* Submit Button & Actions */}
            <div className="pt-2 flex flex-col sm:flex-row items-center gap-2">
              <div className="w-full sm:flex-1 [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={passwordForm.isSubmitting}
                  isSlow={passwordForm.isSlow}
                  disabled={Boolean(successMessage)}
                  label="Set New Password & Enter"
                  loadingLabel="Securing Account..."
                  icon={<Lock className="w-4 h-4" />}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl min-h-[44px] shadow-xs"
                />
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={passwordForm.isSubmitting || Boolean(successMessage)}
                  className="w-full sm:w-auto px-4 py-2.5 text-slate-600 hover:text-slate-900 text-xs font-semibold rounded-xl hover:bg-slate-100 transition-colors cursor-pointer min-h-[44px]"
                >
                  Remind Me Later
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-[10px] text-slate-400 text-center">
          Encrypted credential exchange · Meets Kenya Ministry of Health &amp; PPB cyber standards
        </div>
      </div>
    </div>
  );
};
