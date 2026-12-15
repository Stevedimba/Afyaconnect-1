import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { supabase, hydrateSupabaseFromServerConfig } from '../../services/supabaseClient';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface ResetPasswordPageProps {
  onComplete: () => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ onComplete }) => {
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let subscription: { unsubscribe: () => void } | null = null;

    const verifyRecoverySession = async () => {
      try {
        const status = await hydrateSupabaseFromServerConfig();
        if (!status.configured || !supabase) {
          if (!cancelled) {
            setSessionError(
              'Password recovery service is not configured yet. Please contact AfyaConnect support at support@klinik.co.ke.'
            );
            setCheckingSession(false);
          }
          return;
        }

        // Check if PKCE code is present in query string
        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get('code');
        if (code) {
          const { error: exchangeErr } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeErr && !cancelled) {
            setSessionError(
              sanitizeFriendlyErrorMessage(exchangeErr.message) ||
                'This recovery link has expired or already been used. Please request a new password reset.'
            );
            setCheckingSession(false);
            return;
          }
        }

        // Check URL error params (e.g. expired link from Supabase redirect)
        const hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
        const urlErrorDesc =
          searchParams.get('error_description') || hashParams.get('error_description');
        if (urlErrorDesc) {
          if (!cancelled) {
            setSessionError(
              sanitizeFriendlyErrorMessage(urlErrorDesc) ||
                'This password reset link is invalid or has expired. Please request a new reset email.'
            );
            setCheckingSession(false);
          }
          return;
        }

        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session) {
          if (!cancelled) {
            setSessionReady(true);
            setCheckingSession(false);
          }
        } else {
          const { data: listener } = supabase.auth.onAuthStateChange((event, authSession) => {
            if (cancelled) return;
            if ((event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') && authSession) {
              setSessionReady(true);
              setSessionError(null);
              setCheckingSession(false);
            }
          });
          subscription = listener.subscription;

          // Give Supabase a brief window to parse URL hash tokens if present
          setTimeout(async () => {
            if (cancelled) return;
            const { data: recheck } = await supabase!.auth.getSession();
            if (recheck?.session) {
              setSessionReady(true);
              setSessionError(null);
            } else {
              setSessionError(
                'Your password reset session is missing or has expired. Please request a fresh recovery link from the sign-in screen.'
              );
            }
            setCheckingSession(false);
          }, 1200);
        }
      } catch (err: any) {
        if (!cancelled) {
          setSessionError(
            sanitizeFriendlyErrorMessage(err?.message) ||
              'Unable to verify your password recovery session. Please request a new reset link.'
          );
          setCheckingSession(false);
        }
      }
    };

    void verifyRecoverySession();

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (newPassword.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setFormError('Password must include at least one uppercase letter, one lowercase letter, and one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }
    if (!supabase) {
      setFormError('Authentication service is unavailable.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setFormError(sanitizeFriendlyErrorMessage(error.message));
        setSubmitting(false);
        return;
      }

      // Trigger transactional password-changed security notification email via Truehost SMTP (non-blocking)
      if (accessToken) {
        void fetch('/api/auth/password-changed-notify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({}),
        }).catch(() => {});
      }

      await supabase.auth.signOut().catch(() => {});
      setCompleted(true);
      emitAppToast('Password updated successfully. Please sign in.', 'success');
    } catch (err: any) {
      setFormError(sanitizeFriendlyErrorMessage(err?.message) || 'Failed to update password.');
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
              <KeyRound className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">Set New Password</h1>
              <p className="text-[11px] text-slate-300">AfyaConnect | Klinik Account Recovery</p>
            </div>
          </div>
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        </div>

        <div className="p-6 space-y-4 text-xs">
          {checkingSession && (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
              <p>Verifying secure recovery session...</p>
            </div>
          )}

          {!checkingSession && sessionError && !completed && (
            <div className="space-y-4">
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Recovery Link Expired or Invalid</p>
                  <p className="leading-relaxed">{sessionError}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="w-full min-h-[42px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Sign In</span>
              </button>
            </div>
          )}

          {!checkingSession && sessionReady && !completed && (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <p className="text-slate-600 leading-relaxed">
                Create a strong new password for your AfyaConnect account. Use at least 8 characters including uppercase, lowercase, and a number.
              </p>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="recovery-new-password" className="block font-semibold text-slate-700 mb-1">
                  New Password *
                </label>
                <div className="relative">
                  <input
                    id="recovery-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    className="w-full min-h-[42px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="recovery-confirm-password" className="block font-semibold text-slate-700 mb-1">
                  Confirm New Password *
                </label>
                <div className="relative">
                  <input
                    id="recovery-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="w-full min-h-[42px] pl-3 pr-10 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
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
                className="w-full min-h-[42px] px-4 py-2.5 bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Updating Password...</span>
                  </>
                ) : (
                  <span>Update Password</span>
                )}
              </button>
            </form>
          )}

          {completed && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">Password Updated Successfully</p>
                  <p className="leading-relaxed">
                    Your password has been changed and a security confirmation email has been sent to your registered address.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onComplete}
                className="w-full min-h-[42px] px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg text-sm cursor-pointer"
              >
                Continue to Sign In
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
