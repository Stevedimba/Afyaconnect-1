import React, { useEffect, useState } from 'react';
import { CheckCircle2, MailX, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';

export const UnsubscribePage: React.FC<{
  token: string;
  onReturnHome: () => void;
}> = ({ token, onReturnHome }) => {
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const [emailMasked, setEmailMasked] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.unsubscribeWithToken(token);
        if (!active) return;
        setStatus('done');
        setMessage(res.message || 'You have been unsubscribed from optional marketing emails.');
        setEmailMasked(res.email_masked || '');
      } catch (err: any) {
        if (!active) return;
        setStatus('error');
        setMessage(
          err?.message || 'This unsubscribe link has already been used or has expired.'
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
          {status === 'done' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : status === 'error' ? (
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
          ) : (
            <MailX className="w-5 h-5 text-slate-600 shrink-0" />
          )}
          <span>AfyaConnect Email Preferences</span>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {status === 'loading' ? 'Processing your one-click unsubscribe request...' : message}
        </p>

        {emailMasked && (
          <div className="text-xs text-slate-500 font-mono">
            Account updated: {emailMasked}
          </div>
        )}

        <div className="text-xs text-slate-500 border-t border-slate-100 pt-3">
          Essential security OTPs, password resets, and active order updates remain enabled. Support: support@klinik.co.ke
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onReturnHome}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Return to AfyaConnect
          </button>
        </div>
      </div>
    </div>
  );
};
