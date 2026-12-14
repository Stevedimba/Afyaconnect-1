import crypto from 'node:crypto';
import type { NotificationChannelType, NotificationProfileType } from './types';
import { normalizeKenyanPhone254 } from './templates';

const RUNTIME_FALLBACK_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured =
    process.env.NOTIFICATION_SIGNING_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.JWT_SECRET ||
    '';
  return configured.trim() || RUNTIME_FALLBACK_SIGNING_SECRET;
}

export function hashSha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

// ================= 1. COURIER PRIVACY & PHI PROTECTION =================

const COURIER_PRE_ACCEPTANCE_ALLOWED_KEYS = new Set([
  'order_id',
  'pharmacy_name',
  'pharmacy_area',
  'dropoff_area',
  'fee',
  'distance',
  'expiry_minutes',
  'first_name',
  'action_url',
  'short_link',
  'portal_url',
]);

const COURIER_POST_ACCEPTANCE_ALLOWED_KEYS: Record<string, Set<string>> = {
  delivery_accepted: new Set([
    'first_name',
    'order_id',
    'pharmacy_name',
    'pharmacy_address',
    'dropoff_area',
    'otp',
    'action_url',
    'portal_url',
  ]),
  courier_delivery_accepted: new Set([
    'first_name',
    'order_id',
    'pharmacy_name',
    'pharmacy_address',
    'dropoff_area',
    'otp',
    'action_url',
    'portal_url',
  ]),
  delivery_completed: new Set(['first_name', 'order_id', 'fee', 'action_url', 'portal_url']),
  payout_ready: new Set(['first_name', 'payout_ref', 'amount_kes', 'action_url', 'portal_url']),
  courier_payout_ready: new Set(['first_name', 'payout_ref', 'amount_kes', 'action_url', 'portal_url']),
  rider_invited: new Set(['first_name', 'fleet_name', 'rider_code', 'invite_url', 'portal_url']),
  rider_clearance_approved: new Set(['first_name', 'rider_code', 'portal_url']),
  courier_clearance_approved: new Set(['first_name', 'rider_code', 'portal_url']),
  rider_clearance_rejected: new Set(['first_name', 'rider_code', 'review_note', 'portal_url']),
};

const FORBIDDEN_PHI_KEYS = new Set([
  'diagnosis',
  'diagnoses',
  'prescription',
  'prescriptions',
  'prescription_items',
  'medications',
  'medication_name',
  'drug_name',
  'drugs',
  'clinical_notes',
  'medical_history',
  'symptoms',
  'rx_items',
  'dosage',
  'patient_full_name',
  'patient_name',
  'patient_phone',
  'patient_email',
  'patient_id_number',
  'patient_national_id',
  'full_street_address',
]);

const CLINICAL_PHI_TERM_PATTERN =
  /\b(hiv|aids|antiretroviral|arv|tuberculosis|diabetes|insulin|hypertension|psychiatric|schizophrenia|depression|chemotherapy|diagnosis|prescription\s+items|dosage:\s*\d+)\b/i;

export interface CourierPrivacyCheckResult {
  allowed: boolean;
  reason?: string;
  violatedKeys?: string[];
}

export function validateCourierPayload(
  eventKey: string,
  payload: Record<string, unknown>
): CourierPrivacyCheckResult {
  const keys = Object.keys(payload || {});
  const forbiddenFound = keys.filter((k) => FORBIDDEN_PHI_KEYS.has(k.toLowerCase()));
  if (forbiddenFound.length > 0) {
    return {
      allowed: false,
      reason: `Courier privacy violation: prohibited clinical or full-identity field(s): ${forbiddenFound.join(', ')}`,
      violatedKeys: forbiddenFound,
    };
  }

  for (const [key, val] of Object.entries(payload || {})) {
    if (typeof val === 'string' && CLINICAL_PHI_TERM_PATTERN.test(val)) {
      return {
        allowed: false,
        reason: `Courier privacy violation: restricted clinical terminology detected in "${key}".`,
        violatedKeys: [key],
      };
    }
  }

  const isPreAcceptance =
    eventKey === 'delivery_assigned' || eventKey === 'courier_delivery_assigned';

  const allowedSet = isPreAcceptance
    ? COURIER_PRE_ACCEPTANCE_ALLOWED_KEYS
    : COURIER_POST_ACCEPTANCE_ALLOWED_KEYS[eventKey];

  if (allowedSet) {
    const disallowed = keys.filter((k) => !allowedSet.has(k));
    if (disallowed.length > 0) {
      return {
        allowed: false,
        reason: `Courier allowlist violation for "${eventKey}": disallowed field(s): ${disallowed.join(', ')}`,
        violatedKeys: disallowed,
      };
    }
  }

  return { allowed: true };
}

export function validateNonClinicalEmailPayload(
  eventKey: string,
  payload: Record<string, unknown>
): { allowed: boolean; reason?: string } {
  if (eventKey !== 'prescription_uploaded' && eventKey !== 'prescription_approved') {
    return { allowed: true };
  }
  for (const [k, val] of Object.entries(payload || {})) {
    if (FORBIDDEN_PHI_KEYS.has(k.toLowerCase())) {
      return {
        allowed: false,
        reason: `Privacy guard blocked clinical/Rx field "${k}" from "${eventKey}" email payload.`,
      };
    }
    if (typeof val === 'string' && CLINICAL_PHI_TERM_PATTERN.test(val)) {
      return {
        allowed: false,
        reason: `Privacy guard blocked clinical content in "${k}" from "${eventKey}" email payload.`,
      };
    }
  }
  return { allowed: true };
}

export function normalizeKenyanPhone(rawPhone: unknown): {
  ok: boolean;
  e164?: string;
  reason?: string;
} {
  const digits = normalizeKenyanPhone254(typeof rawPhone === 'string' ? rawPhone : String(rawPhone || ''));
  if (/^254[17]\d{8}$/.test(digits)) {
    return { ok: true, e164: digits };
  }
  return { ok: false, reason: 'Invalid Kenyan mobile number (expected 2547XXXXXXXX or 2541XXXXXXXX).' };
}

export function maskRecipient(channel: NotificationChannelType, recipient: string): string {
  const raw = String(recipient || '').trim();
  if (!raw) return '***';
  if (channel === 'email' || raw.includes('@')) {
    const [local, domain] = raw.split('@');
    if (!domain) return '***';
    const prefix = local.slice(0, 2);
    return `${prefix}***@${domain}`;
  }
  const normalized = normalizeKenyanPhone254(raw) || raw;
  if (normalized.length <= 5) return `***${normalized.slice(-2)}`;
  return `${normalized.slice(0, 5)}****${normalized.slice(-3)}`;
}

export function redactSensitiveMetadata(payload: Record<string, unknown>): Record<string, unknown> {
  const redacted: Record<string, unknown> = {};
  const secretKeys = new Set([
    'otp',
    'pod_otp',
    'token',
    'password',
    'temp_password',
    'reset_url',
    'verify_url',
    'invite_url',
    'unsubscribe_url',
  ]);
  for (const [k, v] of Object.entries(payload || {})) {
    if (secretKeys.has(k.toLowerCase()) || FORBIDDEN_PHI_KEYS.has(k.toLowerCase())) {
      redacted[k] = '[REDACTED]';
    } else if (typeof v === 'string' && v.length > 140) {
      redacted[k] = `${v.slice(0, 48)}…`;
    } else {
      redacted[k] = v;
    }
  }
  return redacted;
}

// ================= 2. CRYPTOGRAPHIC OTP ENGINE =================

export interface OtpRecord {
  id: string;
  recipient_key: string;
  profile_type: NotificationProfileType;
  purpose: string;
  channel: NotificationChannelType;
  salt: string;
  otp_hash: string;
  attempts: number;
  max_attempts: number;
  used_at: string | null;
  expires_at: number;
  created_at: string;
}

const otpStore = new Map<string, OtpRecord>();
const otpDispatchChannelLock = new Map<string, { channel: NotificationChannelType; expiresAt: number }>();

export function generateNumericOtp(digits = 6): string {
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits);
  return String(crypto.randomInt(min, max));
}

function hashOtpWithSalt(otp: string, salt: string): string {
  return crypto.scryptSync(otp, salt, 32).toString('hex');
}

export function resolveOtpExpiryMinutes(purpose: string): number {
  switch (purpose) {
    case 'klinik_staff_signin_otp':
    case 'klinik_staff_otp':
      return 5;
    case 'password_reset':
    case 'password_reset_otp':
      return 30;
    case 'patient_verify_otp':
    case 'patient_verification_otp':
    default:
      return 15;
  }
}

export function issueOtpRecord(params: {
  recipient: string;
  profileType: NotificationProfileType;
  purpose: string;
  channel?: NotificationChannelType;
  correlationKey?: string;
  expiryMinutes?: number;
  maxAttempts?: number;
}): { otp: string; record: OtpRecord } {
  const channel: NotificationChannelType = params.channel || 'sms';
  const normalizedPhone = normalizeKenyanPhone254(params.recipient);
  const normalizedRecipient =
    channel === 'email'
      ? params.recipient.trim().toLowerCase()
      : normalizedPhone || params.recipient.trim();

  const lockSubject =
    params.correlationKey?.trim().toLowerCase() ||
    (normalizedPhone && /^\d{9,15}$/.test(normalizedPhone)
      ? normalizedPhone
      : params.recipient.trim().toLowerCase());

  const lockKey = `${lockSubject}|${params.profileType}|${params.purpose}`;
  const now = Date.now();
  const existingLock = otpDispatchChannelLock.get(lockKey);
  if (existingLock && existingLock.expiresAt > now && existingLock.channel !== channel) {
    throw new Error(
      `OTP single-channel enforcement: "${params.purpose}" was already issued via "${existingLock.channel}" and cannot be dispatched simultaneously on "${channel}".`
    );
  }

  // Invalidate previous active OTPs for same recipient/purpose
  for (const [id, rec] of otpStore.entries()) {
    if (
      rec.recipient_key === normalizedRecipient &&
      rec.profile_type === params.profileType &&
      rec.purpose === params.purpose &&
      !rec.used_at
    ) {
      rec.used_at = new Date().toISOString();
      otpStore.set(id, rec);
    }
  }

  const otp = generateNumericOtp(6);
  const salt = crypto.randomBytes(16).toString('hex');
  const otp_hash = hashOtpWithSalt(otp, salt);
  const expiryMins = params.expiryMinutes ?? resolveOtpExpiryMinutes(params.purpose);
  const expiresAt = now + expiryMins * 60_000;

  const record: OtpRecord = {
    id: crypto.randomUUID(),
    recipient_key: normalizedRecipient,
    profile_type: params.profileType,
    purpose: params.purpose,
    channel,
    salt,
    otp_hash,
    attempts: 0,
    max_attempts: params.maxAttempts ?? 5,
    used_at: null,
    expires_at: expiresAt,
    created_at: new Date().toISOString(),
  };

  otpStore.set(record.id, record);
  otpDispatchChannelLock.set(lockKey, { channel, expiresAt });

  return { otp, record };
}

export function verifyOtpRecord(params: {
  recipient: string;
  profileType: NotificationProfileType;
  purpose: string;
  otp: string;
}): { valid: boolean; reason?: string; code?: string } {
  const cleanOtp = String(params.otp || '').trim();
  const candidates = [
    params.recipient.trim().toLowerCase(),
    normalizeKenyanPhone254(params.recipient),
    params.recipient.trim(),
  ].filter(Boolean);

  const activeRecords = Array.from(otpStore.values())
    .filter(
      (r) =>
        candidates.includes(r.recipient_key) &&
        r.profile_type === params.profileType &&
        r.purpose === params.purpose
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const record = activeRecords[0];
  if (!record) {
    return { valid: false, code: 'OTP_NOT_FOUND', reason: 'No active verification code found.' };
  }
  if (record.used_at) {
    return { valid: false, code: 'OTP_ALREADY_USED', reason: 'Verification code has already been used.' };
  }
  if (Date.now() > record.expires_at) {
    return { valid: false, code: 'OTP_EXPIRED', reason: 'Verification code has expired. Request a new code.' };
  }
  if (record.attempts >= record.max_attempts) {
    return {
      valid: false,
      code: 'OTP_MAX_ATTEMPTS',
      reason: 'Maximum verification attempts exceeded. Request a new code.',
    };
  }

  record.attempts += 1;
  const candidateHash = hashOtpWithSalt(cleanOtp, record.salt);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(record.otp_hash, 'hex');
  const matches = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matches) {
    otpStore.set(record.id, record);
    return {
      valid: false,
      code: 'OTP_INVALID',
      reason: `Invalid verification code (${Math.max(0, record.max_attempts - record.attempts)} attempts remaining).`,
    };
  }

  record.used_at = new Date().toISOString();
  otpStore.set(record.id, record);
  return { valid: true };
}

// ================= 3. SIGNED SINGLE-USE LINK ENGINE =================

export type VerificationTokenPurpose =
  | 'patient_verify'
  | 'facility_verify'
  | 'staff_invite'
  | 'courier_invite'
  | 'password_reset'
  | 'unsubscribe';

const TOKEN_EXPIRY_MINUTES: Record<VerificationTokenPurpose, number> = {
  patient_verify: 15,
  facility_verify: 24 * 60,
  staff_invite: 48 * 60,
  courier_invite: 48 * 60,
  password_reset: 30,
  unsubscribe: 30 * 24 * 60,
};

export interface VerificationTokenRecord {
  id: string;
  token_hash: string;
  user_id?: string;
  facility_id?: string | null;
  recipient: string;
  profile_type: NotificationProfileType;
  purpose: VerificationTokenPurpose;
  metadata?: Record<string, unknown>;
  expires_at: number;
  used_at: string | null;
  created_at: string;
}

const verificationTokenStore = new Map<string, VerificationTokenRecord>();

export function issueSignedToken(params: {
  userId?: string;
  facilityId?: string | null;
  recipient: string;
  profileType: NotificationProfileType;
  purpose: VerificationTokenPurpose;
  metadata?: Record<string, unknown>;
  nowMs?: number;
}): { token: string; record: VerificationTokenRecord } {
  const now = params.nowMs ?? Date.now();
  const expiryMins = TOKEN_EXPIRY_MINUTES[params.purpose];
  const expiresAt = now + expiryMins * 60_000;
  const nonce = crypto.randomBytes(18).toString('hex');
  const payloadObj = {
    jti: nonce,
    p: params.purpose,
    u: params.userId || '',
    r: params.recipient.trim().toLowerCase(),
    exp: expiresAt,
  };
  const encoded = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  const token = `${encoded}.${sig}`;
  const token_hash = hashSha256(token);

  const record: VerificationTokenRecord = {
    id: nonce,
    token_hash,
    user_id: params.userId,
    facility_id: params.facilityId ?? null,
    recipient: params.recipient.trim().toLowerCase(),
    profile_type: params.profileType,
    purpose: params.purpose,
    metadata: params.metadata,
    expires_at: expiresAt,
    used_at: null,
    created_at: new Date(now).toISOString(),
  };

  verificationTokenStore.set(token_hash, record);
  return { token, record };
}

export function verifySignedToken(
  token: string,
  expectedPurpose?: VerificationTokenPurpose,
  options?: { nowMs?: number; peekOnly?: boolean }
): {
  valid: boolean;
  record?: VerificationTokenRecord;
  code?: string;
  reason?: string;
} {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 2) {
    return { valid: false, code: 'TOKEN_MALFORMED', reason: 'Invalid verification link format.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigA = Buffer.from(providedSig);
  const sigB = Buffer.from(expectedSig);
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return { valid: false, code: 'TOKEN_SIGNATURE_INVALID', reason: 'Verification link signature failed.' };
  }

  let parsed: { jti: string; p: VerificationTokenPurpose; exp: number; u?: string; r?: string };
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, code: 'TOKEN_DECODE_FAILED', reason: 'Corrupted verification link payload.' };
  }

  if (expectedPurpose && parsed.p !== expectedPurpose) {
    return { valid: false, code: 'TOKEN_PURPOSE_MISMATCH', reason: 'Verification link purpose mismatch.' };
  }

  const tokenHash = hashSha256(raw);
  const record = verificationTokenStore.get(tokenHash);
  if (!record) {
    return { valid: false, code: 'TOKEN_NOT_FOUND', reason: 'Verification link not recognized or expired.' };
  }
  if (record.used_at) {
    return { valid: false, code: 'TOKEN_ALREADY_USED', reason: 'This verification link has already been used.' };
  }

  const now = options?.nowMs ?? Date.now();
  if (now > record.expires_at) {
    return { valid: false, code: 'TOKEN_EXPIRED', reason: 'This verification link has expired.' };
  }

  if (!options?.peekOnly) {
    record.used_at = new Date(now).toISOString();
    verificationTokenStore.set(tokenHash, record);
  }
  return { valid: true, record };
}

// ================= 4. ATOMIC RATE LIMITER & COOLDOWN SHIELD =================

interface RateLimitBucket {
  key: string;
  timestamps: number[];
  cooldownUntil: number | null;
}

const rateLimitStore = new Map<string, RateLimitBucket>();

export interface RateLimitCheckResult {
  allowed: boolean;
  remainingInWindow: number;
  retryAfterSeconds: number;
  message?: string;
}

function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(1, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildRateLimitKey(
  recipient: string,
  profileType: NotificationProfileType,
  eventKey: string
): string {
  const norm = recipient.includes('@')
    ? recipient.trim().toLowerCase()
    : normalizeKenyanPhone254(recipient) || recipient.trim().toLowerCase();
  return `${norm}|${profileType}|${eventKey}`;
}

/**
 * Atomic rate-limiter enforcing:
 * - 1st send: immediate
 * - 2nd send: requires >= 60 seconds wait since 1st send
 * - Max 3 sends within 30 minutes -> triggers 30-minute Security Shield cooldown
 */
export function checkAndConsumeRateLimit(params: {
  recipient: string;
  profileType: NotificationProfileType;
  eventKey: string;
  nowMs?: number;
}): RateLimitCheckResult {
  const now = params.nowMs ?? Date.now();
  const key = buildRateLimitKey(params.recipient, params.profileType, params.eventKey);
  const thirtyMinutesMs = 30 * 60_000;
  const resendGapMs = 60_000;

  let bucket = rateLimitStore.get(key);
  if (!bucket) {
    bucket = { key, timestamps: [], cooldownUntil: null };
  }

  if (bucket.cooldownUntil && now < bucket.cooldownUntil) {
    const retryAfterSeconds = Math.ceil((bucket.cooldownUntil - now) / 1000);
    return {
      allowed: false,
      remainingInWindow: 0,
      retryAfterSeconds,
      message: `Security Shield Active - Retry in ${formatMmSs(retryAfterSeconds)}`,
    };
  }

  if (bucket.cooldownUntil && now >= bucket.cooldownUntil) {
    bucket.cooldownUntil = null;
    bucket.timestamps = [];
  }

  bucket.timestamps = bucket.timestamps.filter((t) => now - t < thirtyMinutesMs);

  // Enforce 60s gap between 1st send and 2nd resend
  if (bucket.timestamps.length >= 1) {
    const lastSentAt = bucket.timestamps[bucket.timestamps.length - 1];
    const elapsed = now - lastSentAt;
    if (elapsed < resendGapMs) {
      const retryAfterSeconds = Math.ceil((resendGapMs - elapsed) / 1000);
      return {
        allowed: false,
        remainingInWindow: Math.max(0, 3 - bucket.timestamps.length),
        retryAfterSeconds,
        message: `Security Shield Active - Retry in ${formatMmSs(retryAfterSeconds)}`,
      };
    }
  }

  // Max 3 sends per 30 minutes
  if (bucket.timestamps.length >= 3) {
    bucket.cooldownUntil = now + thirtyMinutesMs;
    rateLimitStore.set(key, bucket);
    const retryAfterSeconds = Math.ceil(thirtyMinutesMs / 1000);
    return {
      allowed: false,
      remainingInWindow: 0,
      retryAfterSeconds,
      message: `Security Shield Active - Retry in ${formatMmSs(retryAfterSeconds)}`,
    };
  }

  bucket.timestamps.push(now);
  rateLimitStore.set(key, bucket);

  return {
    allowed: true,
    remainingInWindow: Math.max(0, 3 - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetSecurityStoresForTests(): void {
  otpStore.clear();
  otpDispatchChannelLock.clear();
  verificationTokenStore.clear();
  rateLimitStore.clear();
}

export function getRateLimitSnapshot(
  recipient: string,
  profileType: NotificationProfileType,
  eventKey: string
): RateLimitBucket | undefined {
  return rateLimitStore.get(buildRateLimitKey(recipient, profileType, eventKey));
}
