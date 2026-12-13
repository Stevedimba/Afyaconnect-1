import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { FRIENDLY_FORM_ERRORS, subscribeAppToasts } from '../../hooks/useCreateForm';

export function getInputErrorClass(
  hasError: boolean | string | undefined,
  baseClass = 'w-full px-3 py-2 text-xs border rounded-lg focus:outline-none',
  normalClass = 'border-slate-300 bg-white'
): string {
  return `${baseClass} ${
    hasError
      ? 'border-rose-500 bg-rose-50/40 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
      : normalClass
  }`;
}

export const FormFieldError: React.FC<{ message?: string | null }> = ({ message }) => {
  if (!message) return null;
  return (
    <p role="alert" className="text-[11px] text-rose-600 font-medium mt-1 flex items-start gap-1">
      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <span>{message}</span>
    </p>
  );
};

export const FormBannerError: React.FC<{
  message?: string | null;
  className?: string;
  onDismiss?: () => void;
}> = ({ message, className = '', onDismiss }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2 ${className}`}
    >
      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
      <span className="flex-1">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-rose-500 hover:text-rose-800 shrink-0 cursor-pointer"
          aria-label="Dismiss error"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

interface FormSubmitButtonProps {
  isSubmitting: boolean;
  isSlow?: boolean;
  disabled?: boolean;
  label: string;
  loadingLabel?: string;
  icon?: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'submit' | 'button';
}

export const FormSubmitButton: React.FC<FormSubmitButtonProps> = ({
  isSubmitting,
  isSlow = false,
  disabled = false,
  label,
  loadingLabel = 'Creating...',
  icon,
  className = 'px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs shadow-sm',
  onClick,
  type = 'submit',
}) => {
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type={type}
        onClick={onClick}
        disabled={isSubmitting || disabled}
        className={`inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>{loadingLabel}</span>
          </>
        ) : (
          <>
            {icon}
            <span>{label}</span>
          </>
        )}
      </button>
      {isSubmitting && isSlow && (
        <span className="text-[11px] text-amber-700 font-medium">
          {FRIENDLY_FORM_ERRORS.SLOW_REQUEST}
        </span>
      )}
    </div>
  );
};

export const GlobalFormToastHost: React.FC = () => {
  const [toasts, setToasts] = useState<Array<{ id: number; type: 'success' | 'error'; message: string }>>([]);

  useEffect(() => {
    return subscribeAppToasts((incoming) => {
      setToasts((prev) => {
        const filtered = prev.filter((t) => t.message !== incoming.message);
        return [...filtered.slice(-2), incoming];
      });
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== incoming.id));
      }, 5000);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[120] flex flex-col gap-2 max-w-md w-[calc(100%-2rem)] sm:w-auto pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="alert"
          className={`pointer-events-auto px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold flex items-start gap-2.5 animate-in fade-in slide-in-from-top-2 duration-200 ${
            t.type === 'success'
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-rose-600 border-rose-500 text-white'
          }`}
        >
          {t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{t.message}</span>
          <button
            type="button"
            onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
            className="text-white/80 hover:text-white shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
