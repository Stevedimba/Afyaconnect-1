/**
 * Backend-only Mobile Sasa SMS dispatch service.
 * Reads credentials strictly from server-side environment variables:
 *   - MOBILESASA_TOKEN
 *   - MOBILESASA_SENDER_ID
 */

const MOBILESASA_SEND_URL = 'https://api.mobilesasa.com/v1/send/message';

/**
 * Normalize Kenyan phone numbers (e.g. 07..., +2547..., 01...) to 254... format safely.
 * Only calls string methods when input is a valid string.
 * @param {unknown} rawPhone
 * @returns {string}
 */
export function normalizeKenyanPhone(rawPhone) {
  if (typeof rawPhone !== 'string') return '';
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';

  const cleaned = trimmed.replace(/[\s()-]+/g, '');
  if (!cleaned) return '';

  if (cleaned.startsWith('+254')) {
    return cleaned.slice(1);
  }
  if (cleaned.startsWith('254')) {
    return cleaned;
  }
  if (cleaned.startsWith('07') || cleaned.startsWith('01')) {
    return `254${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('0') && cleaned.length >= 10) {
    return `254${cleaned.slice(1)}`;
  }
  if (/^[17]\d{8}$/.test(cleaned)) {
    return `254${cleaned}`;
  }
  return cleaned.replace(/^\+/, '');
}

/**
 * Dispatch an SMS via Mobile Sasa API (`POST https://api.mobilesasa.com/v1/send/message`).
 * Backend-only and non-throwing: logs missing env vars or invalid inputs and returns cleanly.
 *
 * @param {string} phone
 * @param {string} message
 * @returns {Promise<{
 *   ok: boolean;
 *   skipped?: boolean;
 *   missingEnv?: string;
 *   status?: number;
 *   phone: string;
 *   senderID: string;
 *   response?: any;
 *   error?: string;
 * }>}
 */
export async function sendSasaSMS(phone, message) {
  if (typeof window !== 'undefined') {
    throw new Error('sendSasaSMS is backend-only and must never execute in the browser.');
  }

  try {
    const rawToken = typeof process !== 'undefined' ? process.env?.MOBILESASA_TOKEN : undefined;
    const rawSenderId = typeof process !== 'undefined' ? process.env?.MOBILESASA_SENDER_ID : undefined;
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';
    const senderID = typeof rawSenderId === 'string' ? rawSenderId.trim() : '';

    if (typeof phone !== 'string' || !phone.trim()) {
      const errMsg = 'Missing or non-string phone number; skipping SMS dispatch.';
      console.warn('[SasaSMS]', errMsg);
      return { ok: false, skipped: true, phone: '', senderID, error: errMsg };
    }

    const normalizedPhone = normalizeKenyanPhone(phone);
    if (!normalizedPhone || !/^\d{9,15}$/.test(normalizedPhone)) {
      const errMsg = `Invalid phone number format: "${phone}"`;
      console.warn('[SasaSMS]', errMsg);
      return { ok: false, skipped: true, phone: normalizedPhone, senderID, error: errMsg };
    }

    if (!token) {
      const errMsg = 'Missing environment variable: MOBILESASA_TOKEN is undefined or empty.';
      console.warn('[SasaSMS]', errMsg);
      return {
        ok: false,
        skipped: true,
        missingEnv: 'MOBILESASA_TOKEN',
        phone: normalizedPhone,
        senderID,
        error: errMsg,
      };
    }

    if (!senderID) {
      const errMsg = 'Missing environment variable: MOBILESASA_SENDER_ID is undefined or empty.';
      console.warn('[SasaSMS]', errMsg);
      return {
        ok: false,
        skipped: true,
        missingEnv: 'MOBILESASA_SENDER_ID',
        phone: normalizedPhone,
        senderID: '',
        error: errMsg,
      };
    }

    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    if (!cleanMessage) {
      const errMsg = 'SMS message content is required.';
      console.warn('[SasaSMS]', errMsg);
      return { ok: false, skipped: true, phone: normalizedPhone, senderID, error: errMsg };
    }

    const payload = {
      senderID,
      message: cleanMessage,
      phone: normalizedPhone,
    };

    const res = await fetch(MOBILESASA_SEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const rawBody = await res.text();
    let parsedBody;
    try {
      parsedBody = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsedBody = { raw: rawBody };
    }

    console.log(
      '[SasaSMS] Mobile Sasa full response:',
      JSON.stringify({
        httpStatus: res.status,
        ok: res.ok,
        phone: normalizedPhone,
        senderID,
        response: parsedBody,
      })
    );

    const apiSuccess =
      res.ok &&
      !(parsedBody && typeof parsedBody === 'object' && parsedBody.status === false);

    return {
      ok: apiSuccess,
      status: res.status,
      phone: normalizedPhone,
      senderID,
      response: parsedBody,
      ...(apiSuccess
        ? {}
        : {
            error:
              (parsedBody && typeof parsedBody === 'object' && (parsedBody.message || parsedBody.error)) ||
              `Mobile Sasa returned HTTP ${res.status}`,
          }),
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error('[SasaSMS] Request failed safely without crashing:', {
      error: errorMessage,
    });
    return {
      ok: false,
      phone: typeof phone === 'string' ? normalizeKenyanPhone(phone) : '',
      senderID: typeof process !== 'undefined' && typeof process.env?.MOBILESASA_SENDER_ID === 'string'
        ? process.env.MOBILESASA_SENDER_ID.trim()
        : '',
      error: errorMessage,
    };
  }
}
