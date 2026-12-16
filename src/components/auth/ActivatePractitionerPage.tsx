import React, { useState } from 'react';
import {
  UserCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface ActivatePractitionerPageProps {
  token: string;
  onComplete: () => void;
}

export const ActivatePractitionerPage: React.FC<ActivatePractitionerPageProps> = ({ token, onComplete }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!token) {
      setFormError('Activation token is missing from URL.');
      return;
    }
    if (newPassword.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.activatePractitionerAccount({
        activation_token: token.trim(),
        password: newPassword,
      });
      setSuccessMessage(res.message || 'Practitioner account activated successfully.');
      setCompleted(true);
      emitAppToast('Practitioner account activated successfully', 'success');
    } catch (err: any) {
      setFormError(sanitizeFriendlyErrorMessage(err?.message) || 'Activation link is invalid, expired, or has already been used.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center">
              <UserCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">Activate Practitioner Account</h1>
              <p className="text-[11px] text-slate-300">AfyaConnect | Klinik Telehealth Network</p>
            </div>
          </div>
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        </div>

        <div className="p-6 space-y-4 text-xs">
          {!completed ? (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-sky-900 space-y-1">
                <p className="font-semibold">Secure Practitioner Onboarding</p>
                <p className="text-[11px] text-sky-800 leading-relaxed">
                  Establish your account password below to activate your professional profile and access consultation schedules.
                </p>
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Activation Failed</p>
                    <p className="leading-relaxed">{formError}</p>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="prac-password" className="block font-semibold text-slate-700 mb-1">
                  New Password (min 6 characters) *
                </label>
                <div className="relative">
                  <input
                    id="prac-password"
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Enter secure password"
                    autoComplete="new-password"
                    className="w-full min-h-[42px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="prac-confirm-password" className="block font-semibold text-slate-700 mb-1">
                  Confirm Password *
                </label>
                <div className="relative">
                  <input
                    id="prac-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full min-h-[42px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((p) => !p)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[42px] px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-65 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Activating Account...</span>
                  </>
                ) : (
                  <span>Activate & Set Password</span>
                )}
              </button>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onComplete}
                  className="w-full text-center text-slate-600 hover:text-slate-900 font-medium py-1 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Sign In</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm">Account Activated Successfully</p>
                  <p className="leading-relaxed text-emerald-800">
                    {successMessage || 'Your practitioner profile is now active and verified.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="w-full min-h-[42px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <span>Continue to Sign In</span>
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Operated by Klinik Telehealth Ltd.</span>
            <a href="mailto:support@klinik.co.ke" className="text-sky-700 hover:underline">
              support@klinik.co.ke
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
