import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';

export const FRIENDLY_FORM_ERRORS = {
  REQUIRED: 'This field is required',
  INVALID_PHONE: 'Enter a valid Kenyan phone number, e.g. 0712 345 678',
  INVALID_EMAIL: 'Enter a valid email address',
  WEAK_PASSWORD: 'Password must be at least 6 characters',
  DUPLICATE_PHONE:
    'This phone number is already registered. Please use a different number or search for the existing record.',
  DUPLICATE_EMAIL: 'This email is already in use.',
  duplicateIdentifier: (label = 'ID / Licence / Plate') => `This ${label} already exists.`,
  NETWORK: 'Could not save. Check your internet and try again.',
  PERMISSION: "You don't have permission to do this. Contact admin.",
  UNKNOWN: 'Could not save. Please try again. If this keeps happening, contact support.',
  SLOW_REQUEST: 'Taking longer than usual... please wait',
} as const;

const BANNED_TECHNICAL_PATTERN =
  /unexpected token|<!doctype|<html|is not valid json|supabase error|postgres error|duplicate key|violates unique constraint|pgrst\d*|sqlstate|syntaxerror|typeerror|\bat\s+[a-z0-9_.$]+\s*\(|\b500\b|\b502\b|\b503\b|\b504\b|\b404\b/i;

export function isValidKenyanPhone(value: string): boolean {
  const compact = String(value || '').trim().replace(/[\s()-]/g, '');
  return /^(?:07\d{8}|\+2547\d{8}|2547\d{8}|01\d{8}|\+2541\d{8}|2541\d{8})$/.test(compact);
}

export function normalizeKenyanPhoneDigits(value: string): string {
  return String(value || '').replace(/[^0-9]/g, '');
}

export function normalizePhoneSuffix9(value: string): string {
  const digits = normalizeKenyanPhoneDigits(value);
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export function phonesMatchKenyan(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const da = normalizeKenyanPhoneDigits(a);
  const db = normalizeKenyanPhoneDigits(b);
  if (da.length < 9 || db.length < 9) return false;
  return da === db || da.slice(-9) === db.slice(-9);
}

export function isValidEmail(value: string): boolean {
  const clean = String(value || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function isValidPassword(value: string, minLength = 6): boolean {
  return String(value || '').trim().length >= minLength;
}

export function sanitizeFriendlyErrorMessage(
  rawMessage?: string | null,
  status?: number,
  identifierLabel = 'ID / Licence / Plate'
): string {
  const msg = typeof rawMessage === 'string' ? rawMessage.trim() : '';

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return FRIENDLY_FORM_ERRORS.NETWORK;
  }

  if (
    /failed to fetch|networkerror|network request failed|load failed|err_internet_disconnected|the internet connection appears to be offline|timeout|aborted/i.test(
      msg
    )
  ) {
    return FRIENDLY_FORM_ERRORS.NETWORK;
  }

  if (/42501|row-level security|permission denied/i.test(msg) || status === 403) {
    return FRIENDLY_FORM_ERRORS.PERMISSION;
  }

  if (/23505|duplicate key|already exists|already registered|already in use/i.test(msg)) {
    if (/phone|msisdn|mobile/i.test(msg)) {
      return FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE;
    }
    if (/email/i.test(msg)) {
      return FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL;
    }
    if (/plate|licence|license|registration|employee|code|id/i.test(msg)) {
      return FRIENDLY_FORM_ERRORS.duplicateIdentifier(identifierLabel);
    }
  }

  if (!msg) {
    return status && status >= 500 ? FRIENDLY_FORM_ERRORS.NETWORK : FRIENDLY_FORM_ERRORS.UNKNOWN;
  }

  if (msg.startsWith('{') || msg.startsWith('[') || BANNED_TECHNICAL_PATTERN.test(msg)) {
    return status && status >= 500 ? FRIENDLY_FORM_ERRORS.UNKNOWN : FRIENDLY_FORM_ERRORS.UNKNOWN;
  }

  // Strip prefix like "[POST http://... -> 400] " if any legacy caller produced it
  const stripped = msg.replace(/^\[[A-Z]+\s+https?:\/\/[^\]]+\]\s*/i, '').trim();
  if (!stripped || BANNED_TECHNICAL_PATTERN.test(stripped)) {
    return FRIENDLY_FORM_ERRORS.UNKNOWN;
  }

  return stripped;
}

export function mapFriendlyApiError(
  err: any,
  options?: { identifierLabel?: string }
): { message: string; field?: string; code?: string } {
  const identifierLabel = options?.identifierLabel || 'ID / Licence / Plate';
  const rawCode = String(err?.code || err?.responseBody?.code || '');
  const rawField = (err?.field || err?.responseBody?.field || err?.conflict_field) as string | undefined;
  const status = typeof err?.status === 'number' ? err.status : undefined;
  const rawMessage = String(err?.message || err?.error || err?.responseBody?.message || '');

  if (
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  ) {
    return { message: FRIENDLY_FORM_ERRORS.NETWORK, code: 'NETWORK_ERROR' };
  }

  if (
    err?.name === 'TypeError' &&
    /fetch|network/i.test(rawMessage)
  ) {
    return { message: FRIENDLY_FORM_ERRORS.NETWORK, code: 'NETWORK_ERROR' };
  }

  if (err?.name === 'AbortError' || rawCode === 'NETWORK_ERROR') {
    return { message: FRIENDLY_FORM_ERRORS.NETWORK, code: 'NETWORK_ERROR' };
  }

  if (rawCode === '42501' || status === 403 || /42501|permission denied|row-level security/i.test(rawMessage)) {
    return { message: FRIENDLY_FORM_ERRORS.PERMISSION, code: '42501' };
  }

  if (rawField === 'phone' || rawCode === 'DUPLICATE_PHONE') {
    return { message: FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE, field: 'phone', code: 'DUPLICATE_PHONE' };
  }
  if (rawField === 'email' || rawCode === 'DUPLICATE_EMAIL') {
    return { message: FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL, field: 'email', code: 'DUPLICATE_EMAIL' };
  }
  if (rawField && (rawCode === 'DUPLICATE_IDENTIFIER' || rawCode === '23505')) {
    return {
      message: FRIENDLY_FORM_ERRORS.duplicateIdentifier(identifierLabel),
      field: rawField,
      code: '23505',
    };
  }

  if (rawCode === '23505' || /23505|duplicate key|violates unique constraint/i.test(rawMessage)) {
    if (/phone|msisdn|mobile/i.test(rawMessage)) {
      return { message: FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE, field: 'phone', code: '23505' };
    }
    if (/email/i.test(rawMessage)) {
      return { message: FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL, field: 'email', code: '23505' };
    }
    return {
      message: FRIENDLY_FORM_ERRORS.duplicateIdentifier(identifierLabel),
      field: rawField,
      code: '23505',
    };
  }

  const sanitized = sanitizeFriendlyErrorMessage(rawMessage, status, identifierLabel);
  return {
    message: sanitized,
    field: rawField,
    code: rawCode || undefined,
  };
}

export async function checkProfileDuplicatesInSupabase(params: {
  phone?: string;
  email?: string;
  roleFilter?: 'courier' | 'any';
}): Promise<{ duplicateField: 'phone' | 'email' | null; message?: string }> {
  if (!isSupabaseConfigured() || !supabase) {
    return { duplicateField: null };
  }

  const cleanEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
  const rawPhone = typeof params.phone === 'string' ? params.phone.trim() : '';

  if (!cleanEmail && !rawPhone) {
    return { duplicateField: null };
  }

  try {
    let query = supabase
      .from('profiles')
      .select('id, phone, email, role, profile_type')
      .limit(1000);

    if (params.roleFilter === 'courier') {
      query = query.or('role.ilike.courier,profile_type.ilike.courier');
    }

    const { data, error } = await query;
    if (error || !Array.isArray(data)) {
      return { duplicateField: null };
    }

    if (rawPhone) {
      const phoneDup = data.some((row: any) => row && phonesMatchKenyan(row.phone, rawPhone));
      if (phoneDup) {
        return {
          duplicateField: 'phone',
          message: FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE,
        };
      }
    }

    if (cleanEmail) {
      const emailDup = data.some(
        (row: any) => typeof row?.email === 'string' && row.email.trim().toLowerCase() === cleanEmail
      );
      if (emailDup) {
        return {
          duplicateField: 'email',
          message: FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL,
        };
      }
    }

    return { duplicateField: null };
  } catch {
    return { duplicateField: null };
  }
}

export type FieldValidationRule<TField extends string> = {
  field: TField;
  value: any;
  required?: boolean;
  requiredMessage?: string;
  type?: 'phone' | 'email' | 'password';
  minLength?: number;
  custom?: (val: any) => string | null | undefined;
};

type ToastListener = (toast: { type: 'success' | 'error'; message: string; id: number }) => void;
const toastListeners = new Set<ToastListener>();
let toastSeq = 1;

export function emitAppToast(message: string, type: 'success' | 'error' = 'success') {
  const payload = { message, type, id: toastSeq++ };
  toastListeners.forEach((listener) => listener(payload));
}

export function subscribeAppToasts(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

export interface UseCreateFormOptions {
  slowThresholdMs?: number;
  identifierLabel?: string;
}

export function useCreateForm<TField extends string = string>(options?: UseCreateFormOptions) {
  const slowThresholdMs = options?.slowThresholdMs ?? 15000;
  const identifierLabel = options?.identifierLabel ?? 'ID / Licence / Plate';

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSlow, setIsSlow] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<TField | 'form', string>>>({});

  const submitLockRef = useRef(false);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const clearSlowTimer = useCallback(() => {
    if (slowTimerRef.current) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearSlowTimer();
  }, [clearSlowTimer]);

  const clearFieldError = useCallback((field: TField | 'form') => {
    setFieldErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      if (field !== 'form') {
        delete next.form;
      }
      return next;
    });
  }, []);

  const clearAllErrors = useCallback(() => {
    setFieldErrors({});
  }, []);

  const setFieldError = useCallback((field: TField | 'form', message: string) => {
    setFieldErrors((prev) => ({ ...prev, [field]: message }));
  }, []);

  const focusField = useCallback((fieldName: string) => {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      const container = formRef.current || document;
      const target = container.querySelector<HTMLElement>(
        `[name="${fieldName}"], [data-field="${fieldName}"]`
      );
      if (target && typeof target.focus === 'function') {
        target.focus();
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }, []);

  const validateFields = useCallback(
    (rules: FieldValidationRule<TField>[]): boolean => {
      const errors: Partial<Record<TField | 'form', string>> = {};
      let firstInvalidField: TField | null = null;

      for (const rule of rules) {
        const rawStr = typeof rule.value === 'string' ? rule.value.trim() : rule.value;

        if (rule.required && (!rawStr || rawStr === '+254 7' || rawStr === '+254 ')) {
          errors[rule.field] = rule.requiredMessage || FRIENDLY_FORM_ERRORS.REQUIRED;
          if (!firstInvalidField) firstInvalidField = rule.field;
          continue;
        }

        if (typeof rawStr === 'string' && rawStr.length > 0) {
          if (rule.type === 'phone' && !isValidKenyanPhone(rawStr)) {
            errors[rule.field] = FRIENDLY_FORM_ERRORS.INVALID_PHONE;
            if (!firstInvalidField) firstInvalidField = rule.field;
            continue;
          }
          if (rule.type === 'email' && !isValidEmail(rawStr)) {
            errors[rule.field] = FRIENDLY_FORM_ERRORS.INVALID_EMAIL;
            if (!firstInvalidField) firstInvalidField = rule.field;
            continue;
          }
          if (rule.type === 'password' && !isValidPassword(rawStr, rule.minLength ?? 6)) {
            errors[rule.field] = FRIENDLY_FORM_ERRORS.WEAK_PASSWORD;
            if (!firstInvalidField) firstInvalidField = rule.field;
            continue;
          }
        }

        if (rule.custom) {
          const customErr = rule.custom(rule.value);
          if (customErr) {
            errors[rule.field] = customErr;
            if (!firstInvalidField) firstInvalidField = rule.field;
            continue;
          }
        }
      }

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        if (firstInvalidField) {
          focusField(firstInvalidField);
        }
        return false;
      }

      setFieldErrors({});
      return true;
    },
    [focusField]
  );

  const failField = useCallback(
    (field: TField, message: string, showErrorToast = true) => {
      setFieldErrors({ [field]: message } as Partial<Record<TField | 'form', string>>);
      focusField(field);
      if (showErrorToast) {
        emitAppToast(message, 'error');
      }
    },
    [focusField]
  );

  const runSubmit = useCallback(
    async (
      task: () => Promise<any>,
      runOptions?: {
        onError?: (mapped: { message: string; field?: string; code?: string }, rawErr?: any) => void;
        showErrorToast?: boolean;
        fallbackMessage?: string;
      }
    ): Promise<boolean> => {
      if (submitLockRef.current) {
        return false;
      }

      submitLockRef.current = true;
      setIsSubmitting(true);
      setIsSlow(false);
      clearSlowTimer();
      slowTimerRef.current = setTimeout(() => {
        setIsSlow(true);
      }, slowThresholdMs);

      try {
        await task();
        return true;
      } catch (err: any) {
        const mapped = mapFriendlyApiError(err, { identifierLabel });
        if (mapped.message === FRIENDLY_FORM_ERRORS.UNKNOWN && runOptions?.fallbackMessage) {
          mapped.message = runOptions.fallbackMessage;
        }
        if (runOptions?.onError) {
          runOptions.onError(mapped, err);
        } else if (mapped.field) {
          setFieldErrors({ [mapped.field]: mapped.message } as Partial<Record<TField | 'form', string>>);
          focusField(mapped.field);
        } else {
          setFieldErrors({ form: mapped.message } as Partial<Record<TField | 'form', string>>);
        }
        if (runOptions?.showErrorToast !== false) {
          emitAppToast(mapped.message, 'error');
        }
        return false;
      } finally {
        clearSlowTimer();
        submitLockRef.current = false;
        setIsSubmitting(false);
        setIsSlow(false);
      }
    },
    [clearSlowTimer, focusField, identifierLabel, slowThresholdMs]
  );

  const resetFormState = useCallback(() => {
    clearSlowTimer();
    submitLockRef.current = false;
    setIsSubmitting(false);
    setIsSlow(false);
    setFieldErrors({});
  }, [clearSlowTimer]);

  return {
    formRef,
    isSubmitting,
    isSlow,
    fieldErrors,
    setFieldErrors,
    setFieldError,
    clearFieldError,
    clearAllErrors,
    focusField,
    validateFields,
    failField,
    runSubmit,
    resetFormState,
  };
}
