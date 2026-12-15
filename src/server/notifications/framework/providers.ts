import crypto from 'node:crypto';
import type {
  ProviderConnectionStatus,
  ProviderHealthSnapshot,
  RenderedEmailResult,
  RenderedSmsResult,
  RenderedWhatsAppResult,
} from './types';
import { getNotificationConfig, normalizeKenyanPhone254 } from './templates';
export {
  classifySmtpError,
  dispatchViaTruehostSmtp,
  getCentralEmailIdentity,
  getTruehostSmtpConfig,
  isValidEmailAddress,
  resetSmtpTransportCache,
  setSmtpTransportFactoryForTests,
  stripHeaderInjection,
  verifyTruehostSmtpConnection,
} from './emailSmtpService';

export interface ProviderDispatchResponse {
  ok: boolean;
  provider: 'truehost_smtp' | 'resend' | 'mobilesasa' | 'whatsapp';
  status: 'SENT' | 'DELIVERED' | 'FAILED' | 'NOT_CONFIGURED';
  deliveryStatus?: 'ACCEPTED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'NOT_CONFIGURED';
  deliveryOutcome: 'CONFIRMED_SENT' | 'CONFIRMED_FAILED' | 'TIMEOUT_UNKNOWN';
  permanentFailure?: boolean;
  providerMessageId?: string;
  costKes?: number;
  errorCode?: string;
  errorMessage?: string;
  rawStatus?: number;
}

const HEALTH_TIMEOUT_MS = 8000;

function getResendApiKey(): string {
  return (process.env.RESEND_API_KEY || '').trim();
}

function getMobileSasaToken(): string {
  return (
    process.env.MOBILESASA_API_KEY ||
    process.env.MOBILESASA_TOKEN ||
    process.env.MOBILE_SASA_API_KEY ||
    ''
  ).trim();
}

function getWhatsAppCreds(): { token: string; phoneId: string } {
  return {
    token: (process.env.WHATSAPP_TOKEN || process.env.WHATSAPP_CLOUD_TOKEN || '').trim(),
    phoneId: (process.env.WHATSAPP_PHONE_ID || '').trim(),
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = HEALTH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchViaResend(
  recipientEmail: string,
  rendered: RenderedEmailResult,
  tags?: Array<{ name: string; value: string }>
): Promise<ProviderDispatchResponse> {
  const apiKey = getResendApiKey();
  if (!apiKey) {
    return {
      ok: false,
      provider: 'resend',
      status: 'NOT_CONFIGURED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      errorCode: 'RESEND_NOT_CONFIGURED',
      errorMessage: 'RESEND_API_KEY is missing in server environment.',
    };
  }

  try {
    const res = await fetchWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: rendered.from,
        to: [recipientEmail.trim()],
        reply_to: rendered.replyTo,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tags,
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        provider: 'resend',
        status: 'FAILED',
        deliveryOutcome: 'CONFIRMED_FAILED',
        rawStatus: res.status,
        errorCode: data?.name || `HTTP_${res.status}`,
        errorMessage: data?.message || `Resend returned HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      provider: 'resend',
      status: 'SENT',
      deliveryOutcome: 'CONFIRMED_SENT',
      providerMessageId: data?.id || undefined,
      rawStatus: res.status,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError' || /timeout|aborted/i.test(String(err?.message || ''));
    return {
      ok: false,
      provider: 'resend',
      status: 'FAILED',
      deliveryOutcome: isAbort ? 'TIMEOUT_UNKNOWN' : 'CONFIRMED_FAILED',
      errorCode: isAbort ? 'PROVIDER_TIMEOUT_UNKNOWN' : 'RESEND_NETWORK_ERROR',
      errorMessage: err?.message || 'Resend dispatch failed',
    };
  }
}

export async function dispatchViaMobileSasa(
  recipientPhone: string,
  rendered: RenderedSmsResult
): Promise<ProviderDispatchResponse> {
  const token = getMobileSasaToken();
  const cfg = getNotificationConfig();
  if (!token) {
    return {
      ok: false,
      provider: 'mobilesasa',
      status: 'NOT_CONFIGURED',
      deliveryStatus: 'NOT_CONFIGURED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      costKes: 0,
      errorCode: 'MOBILESASA_NOT_CONFIGURED',
      errorMessage: 'MOBILESASA_API_KEY / MOBILESASA_TOKEN is missing in server environment.',
    };
  }

  const normalizedPhone = normalizeKenyanPhone254(recipientPhone);
  if (!normalizedPhone || !/^\d{9,15}$/.test(normalizedPhone)) {
    return {
      ok: false,
      provider: 'mobilesasa',
      status: 'FAILED',
      deliveryStatus: 'FAILED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      costKes: 0,
      errorCode: 'INVALID_RECIPIENT_MSISDN',
      errorMessage: 'Recipient phone number is invalid for MobileSasa dispatch.',
    };
  }

  try {
    const endpoint = (process.env.MOBILESASA_SEND_URL || 'https://api.mobilesasa.com/v1/send/message').trim();
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        senderID: rendered.senderId || cfg.mobileSasaSenderId,
        message: rendered.body,
        phone: normalizedPhone,
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    const apiFailed = !res.ok || (data && typeof data === 'object' && data.status === false);
    if (apiFailed) {
      return {
        ok: false,
        provider: 'mobilesasa',
        status: 'FAILED',
        deliveryStatus: 'FAILED',
        deliveryOutcome: 'CONFIRMED_FAILED',
        costKes: 0,
        rawStatus: res.status,
        errorCode: data?.responseCode || `HTTP_${res.status}`,
        errorMessage: data?.message || data?.error || `MobileSasa returned HTTP ${res.status}`,
      };
    }

    const unitCostEnv = Number(process.env.MOBILESASA_SMS_UNIT_COST_KES);
    const defaultUnitCost = Number.isFinite(unitCostEnv) && unitCostEnv >= 0 ? unitCostEnv : 0.8;
    const providerCost = Number(data?.cost ?? data?.amount ?? data?.charge);
    const resolvedCost = Number.isFinite(providerCost) && providerCost > 0 ? providerCost : defaultUnitCost;

    return {
      ok: true,
      provider: 'mobilesasa',
      status: 'SENT',
      deliveryStatus: 'ACCEPTED',
      deliveryOutcome: 'CONFIRMED_SENT',
      providerMessageId: data?.messageId || data?.message_id || data?.id || undefined,
      costKes: resolvedCost,
      rawStatus: res.status,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError' || /timeout|aborted/i.test(String(err?.message || ''));
    return {
      ok: false,
      provider: 'mobilesasa',
      status: 'FAILED',
      deliveryStatus: 'FAILED',
      deliveryOutcome: isAbort ? 'TIMEOUT_UNKNOWN' : 'CONFIRMED_FAILED',
      costKes: 0,
      errorCode: isAbort ? 'PROVIDER_TIMEOUT_UNKNOWN' : 'MOBILESASA_NETWORK_ERROR',
      errorMessage: err?.message || 'MobileSasa request failed',
    };
  }
}

export async function dispatchViaWhatsAppCloud(
  recipientPhone: string,
  rendered: RenderedWhatsAppResult
): Promise<ProviderDispatchResponse> {
  const { token, phoneId } = getWhatsAppCreds();
  if (!token || !phoneId) {
    return {
      ok: false,
      provider: 'whatsapp',
      status: 'NOT_CONFIGURED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      errorCode: 'WHATSAPP_NOT_CONFIGURED',
      errorMessage: 'WHATSAPP_TOKEN or WHATSAPP_PHONE_ID is missing in server environment.',
    };
  }

  const normalizedPhone = normalizeKenyanPhone254(recipientPhone);
  if (!normalizedPhone || !/^\d{9,15}$/.test(normalizedPhone)) {
    return {
      ok: false,
      provider: 'whatsapp',
      status: 'FAILED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      errorCode: 'INVALID_WHATSAPP_RECIPIENT',
      errorMessage: 'Recipient phone number is invalid for WhatsApp Cloud API.',
    };
  }

  try {
    const graphUrl = `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneId)}/messages`;
    const res = await fetchWithTimeout(graphUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: normalizedPhone,
        type: 'template',
        template: {
          name: rendered.templateName,
          language: { code: rendered.languageCode },
          components: rendered.components,
        },
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        provider: 'whatsapp',
        status: 'FAILED',
        deliveryOutcome: 'CONFIRMED_FAILED',
        rawStatus: res.status,
        errorCode: String(data?.error?.code || `HTTP_${res.status}`),
        errorMessage: data?.error?.message || `WhatsApp Cloud API returned HTTP ${res.status}`,
      };
    }

    const msgId = Array.isArray(data?.messages) ? data.messages[0]?.id : undefined;
    return {
      ok: true,
      provider: 'whatsapp',
      status: 'SENT',
      deliveryOutcome: 'CONFIRMED_SENT',
      providerMessageId: msgId,
      rawStatus: res.status,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError' || /timeout|aborted/i.test(String(err?.message || ''));
    return {
      ok: false,
      provider: 'whatsapp',
      status: 'FAILED',
      deliveryOutcome: isAbort ? 'TIMEOUT_UNKNOWN' : 'CONFIRMED_FAILED',
      errorCode: isAbort ? 'PROVIDER_TIMEOUT_UNKNOWN' : 'WHATSAPP_NETWORK_ERROR',
      errorMessage: err?.message || 'WhatsApp request failed',
    };
  }
}

// ================= GENUINE PROVIDER HEALTH CHECKS =================

export async function checkResendHealth(activeVerify = false): Promise<ProviderHealthSnapshot> {
  const apiKey = getResendApiKey();
  const cfg = getNotificationConfig();
  const now = new Date().toISOString();

  if (!apiKey) {
    return {
      provider: 'resend',
      label: 'Resend Transactional Email',
      channel: 'email',
      status: 'NOT_CONFIGURED',
      configured: false,
      last_checked_at: now,
      last_success_at: null,
      last_error: 'RESEND_API_KEY not set in server environment.',
      details: {
        from_address: cfg.mailFromAddress,
        reply_to: cfg.mailReplyTo,
        domain: cfg.mailFromAddress.split('@')[1] || 'klinik.co.ke',
      },
    };
  }

  if (!activeVerify) {
    return {
      provider: 'resend',
      label: 'Resend Transactional Email',
      channel: 'email',
      status: 'PENDING_VERIFICATION',
      configured: true,
      last_checked_at: now,
      last_success_at: null,
      last_error: null,
      details: {
        from_address: cfg.mailFromAddress,
        reply_to: cfg.mailReplyTo,
        note: 'API key present; run live check to verify domain DNS status.',
      },
    };
  }

  try {
    const res = await fetchWithTimeout('https://api.resend.com/domains', {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        provider: 'resend',
        label: 'Resend Transactional Email',
        channel: 'email',
        status: 'FAILED',
        configured: true,
        last_checked_at: now,
        last_success_at: null,
        last_error: data?.message || `Resend domain check HTTP ${res.status}`,
        details: { from_address: cfg.mailFromAddress },
      };
    }

    const senderDomain = cfg.mailFromAddress.split('@')[1]?.toLowerCase() || 'klinik.co.ke';
    const domains: any[] = Array.isArray(data?.data) ? data.data : [];
    const matched = domains.find((d) => String(d?.name || '').toLowerCase() === senderDomain);
    const domainVerified = matched && String(matched.status || '').toLowerCase() === 'verified';

    const status: ProviderConnectionStatus = domainVerified
      ? 'CONNECTED'
      : 'PENDING_VERIFICATION';

    return {
      provider: 'resend',
      label: 'Resend Transactional Email',
      channel: 'email',
      status,
      configured: true,
      last_checked_at: now,
      last_success_at: status === 'CONNECTED' ? now : null,
      last_error: domainVerified
        ? null
        : matched
        ? `Domain ${senderDomain} status in Resend is "${matched.status}". Complete SPF/DKIM DNS verification.`
        : `Domain ${senderDomain} is not yet added or verified in Resend.`,
      details: {
        from_address: cfg.mailFromAddress,
        reply_to: cfg.mailReplyTo,
        domain: senderDomain,
        domain_status: matched?.status || 'not_registered',
      },
    };
  } catch (err: any) {
    return {
      provider: 'resend',
      label: 'Resend Transactional Email',
      channel: 'email',
      status: 'FAILED',
      configured: true,
      last_checked_at: now,
      last_success_at: null,
      last_error: err?.message || 'Unable to reach api.resend.com',
      details: { from_address: cfg.mailFromAddress },
    };
  }
}

export async function checkMobileSasaHealth(activeVerify = false): Promise<ProviderHealthSnapshot> {
  const token = getMobileSasaToken();
  const cfg = getNotificationConfig();
  const now = new Date().toISOString();

  if (!token) {
    return {
      provider: 'mobilesasa',
      label: 'MobileSasa SMS Gateway (Primary SMS)',
      channel: 'sms',
      status: 'NOT_CONFIGURED',
      configured: false,
      last_checked_at: now,
      last_success_at: null,
      last_error: 'MOBILESASA_API_KEY / MOBILESASA_TOKEN not set in server environment.',
      details: { sender_id: cfg.mobileSasaSenderId },
    };
  }

  if (!activeVerify) {
    return {
      provider: 'mobilesasa',
      label: 'MobileSasa SMS Gateway (Primary SMS)',
      channel: 'sms',
      status: 'PENDING_VERIFICATION',
      configured: true,
      last_checked_at: now,
      last_success_at: null,
      last_error: null,
      details: { sender_id: cfg.mobileSasaSenderId },
    };
  }

  try {
    const balanceUrl = (
      process.env.MOBILESASA_BALANCE_URL || 'https://api.mobilesasa.com/v1/get-balance'
    ).trim();
    const res = await fetchWithTimeout(balanceUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || data?.status === false) {
      return {
        provider: 'mobilesasa',
        label: 'MobileSasa SMS Gateway (Primary SMS)',
        channel: 'sms',
        status: 'FAILED',
        configured: true,
        last_checked_at: now,
        last_success_at: null,
        last_error: data?.message || `MobileSasa API HTTP ${res.status}`,
        details: { sender_id: cfg.mobileSasaSenderId },
      };
    }

    return {
      provider: 'mobilesasa',
      label: 'MobileSasa SMS Gateway (Primary SMS)',
      channel: 'sms',
      status: 'CONNECTED',
      configured: true,
      last_checked_at: now,
      last_success_at: now,
      last_error: null,
      details: {
        sender_id: cfg.mobileSasaSenderId,
        balance: data?.balance ?? data?.units ?? null,
      },
    };
  } catch (err: any) {
    return {
      provider: 'mobilesasa',
      label: 'MobileSasa SMS Gateway (Primary SMS)',
      channel: 'sms',
      status: 'FAILED',
      configured: true,
      last_checked_at: now,
      last_success_at: null,
      last_error: err?.message || 'Unable to reach MobileSasa API',
      details: { sender_id: cfg.mobileSasaSenderId },
    };
  }
}

export async function checkWhatsAppHealth(activeVerify = false): Promise<ProviderHealthSnapshot> {
  const { token, phoneId } = getWhatsAppCreds();
  const now = new Date().toISOString();

  if (!token || !phoneId) {
    return {
      provider: 'whatsapp',
      label: 'WhatsApp Business Cloud API',
      channel: 'whatsapp',
      status: 'NOT_CONFIGURED',
      configured: false,
      last_checked_at: now,
      last_success_at: null,
      last_error: 'WHATSAPP_TOKEN or WHATSAPP_PHONE_ID not set in server environment.',
      details: { phone_id_present: Boolean(phoneId) },
    };
  }

  if (!activeVerify) {
    return {
      provider: 'whatsapp',
      label: 'WhatsApp Business Cloud API',
      channel: 'whatsapp',
      status: 'PENDING_VERIFICATION',
      configured: true,
      last_checked_at: now,
      last_success_at: null,
      last_error: null,
      details: { phone_id: phoneId },
    };
  }

  try {
    const res = await fetchWithTimeout(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneId)}?fields=id,verified_name,quality_rating`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        provider: 'whatsapp',
        label: 'WhatsApp Business Cloud API',
        channel: 'whatsapp',
        status: 'FAILED',
        configured: true,
        last_checked_at: now,
        last_success_at: null,
        last_error: data?.error?.message || `Meta Graph API HTTP ${res.status}`,
        details: { phone_id: phoneId },
      };
    }

    return {
      provider: 'whatsapp',
      label: 'WhatsApp Business Cloud API',
      channel: 'whatsapp',
      status: 'CONNECTED',
      configured: true,
      last_checked_at: now,
      last_success_at: now,
      last_error: null,
      details: {
        phone_id: data?.id || phoneId,
        verified_name: data?.verified_name || null,
        quality_rating: data?.quality_rating || null,
      },
    };
  } catch (err: any) {
    return {
      provider: 'whatsapp',
      label: 'WhatsApp Business Cloud API',
      channel: 'whatsapp',
      status: 'FAILED',
      configured: true,
      last_checked_at: now,
      last_success_at: null,
      last_error: err?.message || 'Unable to reach Meta Graph API',
      details: { phone_id: phoneId },
    };
  }
}

// ================= WEBHOOK SIGNATURE VERIFIERS =================

/**
 * Verifies Resend Svix webhook signature (svix-id, svix-timestamp, svix-signature).
 */
export function verifyResendWebhookSignature(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  secretOverride?: string
): { valid: boolean; reason?: string } {
  const secret = (secretOverride ?? process.env.RESEND_WEBHOOK_SECRET ?? '').trim();
  if (!secret) {
    return { valid: false, reason: 'RESEND_WEBHOOK_SECRET not configured.' };
  }

  const svixId = String(headers['svix-id'] || '');
  const svixTimestamp = String(headers['svix-timestamp'] || '');
  const svixSig = String(headers['svix-signature'] || '');
  if (!svixId || !svixTimestamp || !svixSig) {
    return { valid: false, reason: 'Missing Svix webhook signature headers.' };
  }

  const keyStr = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const keyBytes = Buffer.from(keyStr, 'base64');
  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expectedB64 = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent)
    .digest('base64');

  const signatures = svixSig.split(' ').map((part) => {
    const [, sig] = part.split(',');
    return sig || part;
  });

  const expectedBuf = Buffer.from(expectedB64);
  const matched = signatures.some((candidate) => {
    const candBuf = Buffer.from(candidate);
    return candBuf.length === expectedBuf.length && crypto.timingSafeEqual(candBuf, expectedBuf);
  });

  return matched
    ? { valid: true }
    : { valid: false, reason: 'Resend Svix HMAC signature mismatch.' };
}

/**
 * Verifies Meta WhatsApp Cloud webhook `X-Hub-Signature-256` (`sha256=<hex>`).
 */
export function verifyWhatsAppWebhookSignature(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  appSecretOverride?: string
): { valid: boolean; reason?: string } {
  const secret = (appSecretOverride ?? process.env.WHATSAPP_APP_SECRET ?? '').trim();
  if (!secret) {
    return { valid: false, reason: 'WHATSAPP_APP_SECRET not configured.' };
  }

  const sigHeader = String(headers['x-hub-signature-256'] || '');
  if (!sigHeader.startsWith('sha256=')) {
    return { valid: false, reason: 'Missing or malformed x-hub-signature-256 header.' };
  }

  const providedHex = sigHeader.slice(7);
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  const a = Buffer.from(providedHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'WhatsApp webhook HMAC signature mismatch.' };
  }
  return { valid: true };
}

/**
 * Verifies MobileSasa DLR callback HMAC signature (`x-mobilesasa-signature`) or token secret.
 */
export function verifyMobileSasaWebhookSignature(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  secretOverride?: string
): { valid: boolean; reason?: string } {
  const secret = (secretOverride ?? process.env.MOBILESASA_WEBHOOK_SECRET ?? '').trim();
  if (!secret) {
    return { valid: false, reason: 'MOBILESASA_WEBHOOK_SECRET not configured.' };
  }

  const hmacSig = String(headers['x-mobilesasa-signature'] || headers['x-signature'] || '').trim();
  if (hmacSig) {
    const clean = hmacSig.replace(/^sha256=/i, '');
    const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(clean, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true };
    }
    return { valid: false, reason: 'MobileSasa HMAC signature mismatch.' };
  }

  const headerToken = String(headers['x-webhook-token'] || '').trim();
  if (headerToken) {
    const a = Buffer.from(headerToken);
    const b = Buffer.from(secret);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'Missing or invalid MobileSasa webhook verification header.' };
}
