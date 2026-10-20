/**
 * Kenya and International Phone Number Validation & Normalization Utility
 *
 * Enforces E.164 format (+2547XXXXXXXX or +2541XXXXXXXX for Kenya mobile).
 * Standardizes inputs such as 07XXXXXXXX, 01XXXXXXXX, 2547XXXXXXXX, and +2547XXXXXXXX.
 * Also supports valid international E.164 numbers (+<country_code><national_number>).
 */

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export function validateAndNormalizePhoneNumber(phoneInput: string | null | undefined): PhoneValidationResult {
  if (!phoneInput || typeof phoneInput !== 'string') {
    return {
      valid: false,
      normalized: '',
      error: 'Phone number is required. Please provide a mobile phone number.',
    };
  }

  const trimmed = phoneInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Phone number cannot be empty or whitespace only.',
    };
  }

  // Strip spaces, dashes, parentheses, dots
  let cleaned = trimmed.replace(/[\s\-\(\)\.]/g, '');

  // Reject if invalid characters remain (only digits and optional leading +)
  if (!/^\+?[0-9]+$/.test(cleaned)) {
    return {
      valid: false,
      normalized: '',
      error: 'Phone number contains invalid characters. Only digits and a leading + are allowed.',
    };
  }

  // Normalization logic
  let normalized = cleaned;

  if (normalized.startsWith('0')) {
    // 07XXXXXXXX or 01XXXXXXXX -> +2547XXXXXXXX / +2541XXXXXXXX
    normalized = '+254' + normalized.slice(1);
  } else if (normalized.startsWith('254')) {
    normalized = '+' + normalized;
  } else if (!normalized.startsWith('+')) {
    // If entered without + (e.g. 712345678 or 112345678)
    if (/^(7|1)\d{8}$/.test(normalized)) {
      normalized = '+254' + normalized;
    } else {
      normalized = '+' + normalized;
    }
  }

  // Specific Kenyan mobile check: +254 7XXXXXXXX or +254 1XXXXXXXX (9 digits after country code)
  const isKenyanMobile = /^\+254(7|1)\d{8}$/.test(normalized);

  // Standard E.164: + followed by 8 to 15 digits total
  const isGeneralE164 = /^\+[1-9]\d{7,14}$/.test(normalized);

  if (normalized.startsWith('+254')) {
    if (!isKenyanMobile) {
      return {
        valid: false,
        normalized: '',
        error: 'Invalid Kenyan mobile number. Expected format: 07XXXXXXXX, 01XXXXXXXX, or +2547XXXXXXXX (10 digits).',
      };
    }
  } else if (!isGeneralE164) {
    return {
      valid: false,
      normalized: '',
      error: 'Invalid phone number format. Please provide a valid mobile number in E.164 format (e.g., +2547XXXXXXXX).',
    };
  }

  return {
    valid: true,
    normalized,
  };
}
