import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type SMTPPool from 'nodemailer/lib/smtp-pool';
import type { ProviderHealthSnapshot, RenderedEmailResult } from './types';

export interface TruehostSmtpConfig {
  emailProvider: 'truehost_smtp' | 'resend';
  host: string;
  port: number;
  username: string;
  password: string;
  encryption: 'SSL/TLS' | 'STARTTLS';
  secure: boolean;
  requireTls: boolean;
  rejectUnauthorized: boolean;
  fromEmail: string;
  fromName: string;
  replyTo: string;
  configured: boolean;
  missingFields: string[];
  configWarnings: string[];
}

export interface SmtpDispatchOutcome {
  ok: boolean;
  provider: 'truehost_smtp';
  status: 'SENT' | 'FAILED' | 'NOT_CONFIGURED';
  deliveryOutcome: 'CONFIRMED_SENT' | 'CONFIRMED_FAILED' | 'TIMEOUT_UNKNOWN';
  permanentFailure?: boolean;
  providerMessageId?: string;
  accepted?: string[];
  rejected?: string[];
  envelope?: { from: string; to: string[] };
  errorCode?: string;
  errorMessage?: string;
}

export interface SmtpVerificationDetail {
  status: 'CONNECTED' | 'NOT_CONFIGURED' | 'FAILED' | 'PENDING_VERIFICATION';
  smtp_connection: 'Connected' | 'Not Configured' | 'Failed' | 'Unverified';
  smtp_authentication: 'Authenticated' | 'Not Configured' | 'Failed' | 'Unverified';
  sender_identity: string;
  reply_to: string;
  host: string;
  port: number;
  encryption: 'SSL/TLS' | 'STARTTLS';
  last_checked_at: string;
  last_error: string | null;
  warnings: string[];
}

const EMAIL_ADDRESS_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Never allow CRLF header injection
export function stripHeaderInjection(value: unknown): string {
  return String(value ?? '')
    .replace(/[\r\n\0]+/g, ' ')
    .trim();
}

export function isValidEmailAddress(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  if (/[\r\n\0]/.test(email)) return false;
  const clean = email.trim();
  if (!clean || clean.length > 254) return false;
  return EMAIL_ADDRESS_REGEX.test(clean);
}

/**
 * Resolves central platform email identity.
 * Always enforces AfyaConnect | Klinik Telehealth <info@klinik.co.ke> and Reply-To support@klinik.co.ke
 * and NEVER allows facility, practitioner, or patient overrides.
 */
export function getCentralEmailIdentity(): {
  fromEmail: string;
  fromName: string;
  replyTo: string;
  fromHeader: string;
} {
  const fromEmail =
    stripHeaderInjection(
      process.env.SMTP_FROM_EMAIL ||
        process.env.FROM_EMAIL ||
        process.env.MAIL_FROM_ADDRESS ||
        'info@klinik.co.ke'
    ) || 'info@klinik.co.ke';
  const fromName =
    stripHeaderInjection(
      process.env.SMTP_FROM_NAME ||
        process.env.FROM_NAME ||
        process.env.MAIL_FROM_NAME ||
        'AfyaConnect | Klinik Telehealth'
    ) || 'AfyaConnect | Klinik Telehealth';
  const replyTo =
    stripHeaderInjection(
      process.env.SMTP_REPLY_TO ||
        process.env.REPLY_TO ||
        process.env.MAIL_REPLY_TO ||
        'support@klinik.co.ke'
    ) || 'support@klinik.co.ke';

  return {
    fromEmail,
    fromName,
    replyTo,
    fromHeader: `${fromName} <${fromEmail}>`,
  };
}

export function getTruehostSmtpConfig(): TruehostSmtpConfig {
  const rawProvider = (process.env.EMAIL_PROVIDER || 'truehost_smtp').trim().toLowerCase();
  const emailProvider: 'truehost_smtp' | 'resend' = rawProvider === 'resend' ? 'resend' : 'truehost_smtp';
  const host = stripHeaderInjection(process.env.SMTP_HOST || '');
  const portRaw = stripHeaderInjection(process.env.SMTP_PORT || '');
  const username = stripHeaderInjection(process.env.SMTP_USERNAME || '');
  const password = String(process.env.SMTP_PASSWORD || '');
  const rawEnc = stripHeaderInjection(process.env.SMTP_ENCRYPTION || '').toUpperCase();

  const missingFields: string[] = [];
  if (!host) missingFields.push('SMTP_HOST');
  if (!portRaw) missingFields.push('SMTP_PORT');
  if (!username) missingFields.push('SMTP_USERNAME');
  if (!password.trim()) missingFields.push('SMTP_PASSWORD');

  const parsedPort = Number(portRaw);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 587;
  if (portRaw && (!Number.isInteger(parsedPort) || parsedPort <= 0 || parsedPort > 65535)) {
    missingFields.push('SMTP_PORT (invalid port number)');
  }

  let encryption: 'SSL/TLS' | 'STARTTLS' = 'STARTTLS';
  if (rawEnc === 'SSL' || rawEnc === 'SSL/TLS' || rawEnc === 'SMTPS' || rawEnc === 'TLS') {
    encryption = port === 587 && rawEnc === 'TLS' ? 'STARTTLS' : 'SSL/TLS';
  } else if (rawEnc === 'STARTTLS') {
    encryption = 'STARTTLS';
  } else if (port === 465) {
    encryption = 'SSL/TLS';
  }

  const secure = encryption === 'SSL/TLS' || port === 465;
  const requireTls = !secure; // Force STARTTLS upgrade when not implicit TLS (except explicit test override)
  const allowInsecureLocalTls =
    process.env.SMTP_ALLOW_LOCAL_TEST_TLS === 'true' &&
    (host === '127.0.0.1' || host === 'localhost');

  const configWarnings: string[] = [];
  if (port === 465 && rawEnc === 'STARTTLS') {
    configWarnings.push('Port 465 expects SSL/TLS encryption, not STARTTLS.');
  }
  if (port === 587 && (rawEnc === 'SSL' || rawEnc === 'SSL/TLS' || rawEnc === 'SMTPS')) {
    configWarnings.push('Port 587 expects STARTTLS encryption, not SSL/TLS.');
  }

  const identity = getCentralEmailIdentity();
  if (username && identity.fromEmail && username.toLowerCase() === identity.fromEmail.toLowerCase()) {
    configWarnings.push(
      'WARNING: SMTP_USERNAME (steve@klinik.co.ke) is set to the alias address (info@klinik.co.ke). Truehost requires authenticating with the real mailbox username (steve@klinik.co.ke) while using info@klinik.co.ke as sender From.'
    );
  }

  const configured = missingFields.length === 0;

  return {
    emailProvider,
    host,
    port,
    username,
    password,
    encryption,
    secure,
    requireTls: allowInsecureLocalTls ? false : requireTls,
    rejectUnauthorized: !allowInsecureLocalTls,
    fromEmail: identity.fromEmail,
    fromName: identity.fromName,
    replyTo: identity.replyTo,
    configured,
    missingFields,
    configWarnings,
  };
}

export function getEmailConfigHealth(): {
  smtpConfigured: boolean;
  resendConfigured: boolean;
  emailTransportReady: boolean;
  senderName: string;
  senderEmail: string;
  replyToEmail: string;
  smtpHost: string;
  smtpPort: number;
} {
  const cfg = getTruehostSmtpConfig();
  const resendConfigured = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 5);
  return {
    smtpConfigured: cfg.configured,
    resendConfigured,
    emailTransportReady: cfg.configured || resendConfigured,
    senderName: cfg.fromName,
    senderEmail: cfg.fromEmail,
    replyToEmail: cfg.replyTo,
    smtpHost: cfg.host || '',
    smtpPort: cfg.port,
  };
}

let cachedTransportKey: string | null = null;
let cachedTransporter: Transporter<SMTPPool.SentMessageInfo> | null = null;
let testTransportFactory: ((cfg: TruehostSmtpConfig) => Transporter<SMTPPool.SentMessageInfo>) | null = null;

export function setSmtpTransportFactoryForTests(
  factory: ((cfg: TruehostSmtpConfig) => Transporter<SMTPPool.SentMessageInfo>) | null
): void {
  testTransportFactory = factory;
  cachedTransportKey = null;
  cachedTransporter = null;
}

export function resetSmtpTransportCache(): void {
  if (cachedTransporter && typeof cachedTransporter.close === 'function') {
    try {
      cachedTransporter.close();
    } catch {
      // ignore close errors
    }
  }
  cachedTransportKey = null;
  cachedTransporter = null;
}

function getOrCreateTransporter(cfg: TruehostSmtpConfig): Transporter<SMTPPool.SentMessageInfo> {
  if (testTransportFactory) {
    return testTransportFactory(cfg);
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.encryption}:${cfg.username}:${cfg.password.length}:${cfg.rejectUnauthorized}`;
  if (cachedTransporter && cachedTransportKey === key) {
    return cachedTransporter;
  }

  resetSmtpTransportCache();

  const transportOptions: SMTPPool.Options = {
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    requireTLS: cfg.requireTls,
    auth: {
      user: cfg.username,
      pass: cfg.password,
    },
    tls: {
      rejectUnauthorized: cfg.rejectUnauthorized,
      minVersion: 'TLSv1.2',
    },
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  };

  cachedTransporter = nodemailer.createTransport(transportOptions);
  cachedTransportKey = key;
  return cachedTransporter;
}

export function classifySmtpError(err: any): {
  errorCode: string;
  errorMessage: string;
  permanentFailure: boolean;
  timeoutUnknown: boolean;
} {
  const rawMessage = String(err?.message || 'SMTP dispatch failed');
  // Ensure no credential leakage in error messages
  const safeMessage = rawMessage
    .replace(/(auth|pass|password|secret)=[^\s&]+/gi, '$1=[REDACTED]')
    .slice(0, 400);
  const code = String(err?.code || '').toUpperCase();
  const responseCode = Number(err?.responseCode || 0);

  if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
    return {
      errorCode: 'SMTP_AUTH_FAILED',
      errorMessage: 'SMTP authentication rejected by Truehost mail server. Verify SMTP_USERNAME and SMTP_PASSWORD.',
      permanentFailure: false,
      timeoutUnknown: false,
    };
  }

  // 4xx SMTP responses (421, 450, 451, 452) are always transient even if Nodemailer wraps them as EENVELOPE
  if (responseCode >= 400 && responseCode < 500) {
    return {
      errorCode: `SMTP_${responseCode}`,
      errorMessage: safeMessage,
      permanentFailure: false,
      timeoutUnknown: responseCode === 421,
    };
  }

  // 5xx permanent SMTP rejections (invalid recipient, policy reject, mailbox unavailable)
  if (
    (responseCode >= 550 && responseCode <= 559) ||
    (code === 'EENVELOPE' && (responseCode === 0 || responseCode >= 500)) ||
    /550|551|552|553|554|user unknown|no such user|mailbox unavailable|invalid address/i.test(safeMessage)
  ) {
    return {
      errorCode: responseCode ? `SMTP_${responseCode}` : code || 'SMTP_PERMANENT_REJECT',
      errorMessage: safeMessage,
      permanentFailure: true,
      timeoutUnknown: false,
    };
  }

  const timeoutUnknown =
    code === 'ETIMEDOUT' ||
    code === 'ESOCKETTIMEDOUT' ||
    /timeout|timed out/i.test(safeMessage);

  return {
    errorCode: code || (responseCode ? `SMTP_${responseCode}` : 'SMTP_TRANSIENT_ERROR'),
    errorMessage: safeMessage,
    permanentFailure: false,
    timeoutUnknown,
  };
}

export async function dispatchViaTruehostSmtp(
  recipientEmail: string,
  rendered: RenderedEmailResult,
  meta?: { eventKey?: string; facilityId?: string | null; idempotencyKey?: string | null }
): Promise<SmtpDispatchOutcome> {
  const cleanRecipient = stripHeaderInjection(recipientEmail);
  if (!isValidEmailAddress(cleanRecipient)) {
    return {
      ok: false,
      provider: 'truehost_smtp',
      status: 'FAILED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      permanentFailure: true,
      errorCode: 'INVALID_RECIPIENT_EMAIL',
      errorMessage: 'Recipient email address is invalid or contains prohibited characters.',
    };
  }

  const cfg = getTruehostSmtpConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      provider: 'truehost_smtp',
      status: 'NOT_CONFIGURED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      permanentFailure: false,
      errorCode: 'SMTP_NOT_CONFIGURED',
      errorMessage: `Truehost SMTP is not configured (missing: ${cfg.missingFields.join(', ')}).`,
    };
  }

  const subject = stripHeaderInjection(rendered.subject);
  if (!subject) {
    return {
      ok: false,
      provider: 'truehost_smtp',
      status: 'FAILED',
      deliveryOutcome: 'CONFIRMED_FAILED',
      permanentFailure: true,
      errorCode: 'EMPTY_EMAIL_SUBJECT',
      errorMessage: 'Email subject cannot be empty.',
    };
  }

  const transporter = getOrCreateTransporter(cfg);

  try {
    const headers: Record<string, string> = {
      'Reply-To': cfg.replyTo,
      'X-Auto-Response-Suppress': 'All',
      'X-Entity-Ref-ID': stripHeaderInjection(meta?.idempotencyKey || `${meta?.eventKey || 'email'}-${Date.now()}`),
    };
    if (meta?.eventKey) {
      headers['X-AfyaConnect-Event'] = stripHeaderInjection(meta.eventKey);
    }

    // Enforce central sender identity regardless of payload/template overrides
    const info = await transporter.sendMail({
      from: {
        name: cfg.fromName,
        address: cfg.fromEmail,
      },
      // Set sender if SMTP auth username differs from info@klinik.co.ke for RFC alignment
      ...(cfg.username.toLowerCase() !== cfg.fromEmail.toLowerCase() && isValidEmailAddress(cfg.username)
        ? { sender: cfg.username }
        : {}),
      to: cleanRecipient,
      replyTo: cfg.replyTo,
      subject,
      html: rendered.html,
      text: rendered.text,
      headers,
      envelope: {
        from: isValidEmailAddress(cfg.username) ? cfg.username : cfg.fromEmail,
        to: cleanRecipient,
      },
    });

    const rejectedList = Array.isArray((info as any)?.rejected)
      ? (info as any).rejected.map((r: unknown) => String(r))
      : [];
    const acceptedList = Array.isArray((info as any)?.accepted)
      ? (info as any).accepted.map((a: unknown) => String(a))
      : [cleanRecipient];

    if (rejectedList.length > 0 && acceptedList.length === 0) {
      return {
        ok: false,
        provider: 'truehost_smtp',
        status: 'FAILED',
        deliveryOutcome: 'CONFIRMED_FAILED',
        permanentFailure: true,
        accepted: acceptedList,
        rejected: rejectedList,
        errorCode: 'SMTP_RECIPIENT_REJECTED',
        errorMessage: `SMTP server rejected recipient(s): ${rejectedList.join(', ')}`,
      };
    }

    return {
      ok: true,
      provider: 'truehost_smtp',
      status: 'SENT',
      deliveryOutcome: 'CONFIRMED_SENT',
      providerMessageId: info?.messageId || undefined,
      accepted: acceptedList,
      rejected: rejectedList,
      envelope: {
        from: cfg.fromEmail,
        to: acceptedList,
      },
    };
  } catch (err: any) {
    const classified = classifySmtpError(err);
    return {
      ok: false,
      provider: 'truehost_smtp',
      status: 'FAILED',
      deliveryOutcome: classified.timeoutUnknown ? 'TIMEOUT_UNKNOWN' : 'CONFIRMED_FAILED',
      permanentFailure: classified.permanentFailure,
      errorCode: classified.errorCode,
      errorMessage: classified.errorMessage,
    };
  }
}

export async function verifyTruehostSmtpConnection(activeVerify = false): Promise<{
  snapshot: ProviderHealthSnapshot;
  verification: SmtpVerificationDetail;
}> {
  const cfg = getTruehostSmtpConfig();
  const now = new Date().toISOString();
  const identityHeader = `${cfg.fromName} <${cfg.fromEmail}>`;

  if (!cfg.configured) {
    const missingMsg = `Not Configured — missing ${cfg.missingFields.join(', ')}.`;
    return {
      snapshot: {
        provider: 'truehost_smtp',
        label: 'Truehost SMTP (Primary Email)',
        channel: 'email',
        status: 'NOT_CONFIGURED',
        configured: false,
        last_checked_at: now,
        last_success_at: null,
        last_error: missingMsg,
        details: {
          from_address: cfg.fromEmail,
          from_name: cfg.fromName,
          reply_to: cfg.replyTo,
          host: cfg.host || 'NOT_CONFIGURED',
          port: cfg.port,
          encryption: cfg.encryption,
          missing_fields: cfg.missingFields,
        },
      },
      verification: {
        status: 'NOT_CONFIGURED',
        smtp_connection: 'Not Configured',
        smtp_authentication: 'Not Configured',
        sender_identity: identityHeader,
        reply_to: cfg.replyTo,
        host: cfg.host || 'NOT_CONFIGURED',
        port: cfg.port,
        encryption: cfg.encryption,
        last_checked_at: now,
        last_error: missingMsg,
        warnings: cfg.configWarnings,
      },
    };
  }

  if (!activeVerify) {
    return {
      snapshot: {
        provider: 'truehost_smtp',
        label: 'Truehost SMTP (Primary Email)',
        channel: 'email',
        status: 'PENDING_VERIFICATION',
        configured: true,
        last_checked_at: now,
        last_success_at: null,
        last_error: null,
        details: {
          from_address: cfg.fromEmail,
          from_name: cfg.fromName,
          reply_to: cfg.replyTo,
          host: cfg.host,
          port: cfg.port,
          encryption: cfg.encryption,
          note: 'SMTP environment variables present; run Live Verify to execute SMTP handshake & auth check.',
        },
      },
      verification: {
        status: 'PENDING_VERIFICATION',
        smtp_connection: 'Unverified',
        smtp_authentication: 'Unverified',
        sender_identity: identityHeader,
        reply_to: cfg.replyTo,
        host: cfg.host,
        port: cfg.port,
        encryption: cfg.encryption,
        last_checked_at: now,
        last_error: null,
        warnings: cfg.configWarnings,
      },
    };
  }

  const transporter = getOrCreateTransporter(cfg);
  try {
    await transporter.verify();
    return {
      snapshot: {
        provider: 'truehost_smtp',
        label: 'Truehost SMTP (Primary Email)',
        channel: 'email',
        status: 'CONNECTED',
        configured: true,
        last_checked_at: now,
        last_success_at: now,
        last_error: null,
        details: {
          from_address: cfg.fromEmail,
          from_name: cfg.fromName,
          reply_to: cfg.replyTo,
          host: cfg.host,
          port: cfg.port,
          encryption: cfg.encryption,
          auth_verified: true,
        },
      },
      verification: {
        status: 'CONNECTED',
        smtp_connection: 'Connected',
        smtp_authentication: 'Authenticated',
        sender_identity: identityHeader,
        reply_to: cfg.replyTo,
        host: cfg.host,
        port: cfg.port,
        encryption: cfg.encryption,
        last_checked_at: now,
        last_error: null,
        warnings: cfg.configWarnings,
      },
    };
  } catch (err: any) {
    const classified = classifySmtpError(err);
    const isAuthErr = classified.errorCode === 'SMTP_AUTH_FAILED';
    return {
      snapshot: {
        provider: 'truehost_smtp',
        label: 'Truehost SMTP (Primary Email)',
        channel: 'email',
        status: 'FAILED',
        configured: true,
        last_checked_at: now,
        last_success_at: null,
        last_error: classified.errorMessage,
        details: {
          from_address: cfg.fromEmail,
          from_name: cfg.fromName,
          reply_to: cfg.replyTo,
          host: cfg.host,
          port: cfg.port,
          encryption: cfg.encryption,
          error_code: classified.errorCode,
        },
      },
      verification: {
        status: 'FAILED',
        smtp_connection: isAuthErr ? 'Connected' : 'Failed',
        smtp_authentication: isAuthErr ? 'Failed' : 'Unverified',
        sender_identity: identityHeader,
        reply_to: cfg.replyTo,
        host: cfg.host,
        port: cfg.port,
        encryption: cfg.encryption,
        last_checked_at: now,
        last_error: classified.errorMessage,
        warnings: cfg.configWarnings,
      },
    };
  }
}
