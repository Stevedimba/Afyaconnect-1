import { Request, Response, NextFunction } from 'express';
import { Role, UserSession } from '../types/index.ts';
import {
  extractClientIp,
  ddosShieldMiddleware,
  botAuthDefenseMiddleware,
} from './botDefenseFramework.ts';

export { ddosShieldMiddleware, botAuthDefenseMiddleware };

// ==============================================================================
// 1. IN-MEMORY SLIDING WINDOW RATE LIMITER
// ==============================================================================

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

class InMemoryRateLimiter {
  private clients = new Map<string, RateLimitRecord>();

  public checkLimit(
    clientId: string,
    maxRequests: number,
    windowMs: number
  ): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
    const now = Date.now();
    const client = this.clients.get(clientId);

    if (!client || now > client.resetTime) {
      this.clients.set(clientId, { count: 1, resetTime: now + windowMs });
      return { allowed: true, remaining: maxRequests - 1, retryAfterSeconds: 0 };
    }

    if (client.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((client.resetTime - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    client.count++;
    return { allowed: true, remaining: maxRequests - client.count, retryAfterSeconds: 0 };
  }

  public cleanUp(): void {
    const now = Date.now();
    for (const [key, record] of this.clients.entries()) {
      if (now > record.resetTime) {
        this.clients.delete(key);
      }
    }
  }
}

const rateLimiter = new InMemoryRateLimiter();
// Clean up expired rate records every 5 minutes
setInterval(() => rateLimiter.cleanUp(), 5 * 60 * 1000);

export function apiRateLimiterMiddleware(req: Request, res: Response, next: NextFunction) {
  // Never rate-limit Vite ESM modules, static assets, or frontend entry HTML
  if (!req.path.startsWith('/api/')) {
    return next();
  }

  // Exempt challenge issuance from strict login quota while keeping general burst protection
  const isChallengeRoute = req.path === '/api/security/auth-challenge';
  const ip = extractClientIp(req);
  const isAuthRoute =
    !isChallengeRoute &&
    (req.path.includes('/api/auth/') ||
      req.path.includes('/api/customer/auth/') ||
      req.path.includes('/api/facility/auth/') ||
      req.path.includes('/login'));

  const maxRequests = isAuthRoute
    ? Number(process.env.RATE_LIMIT_AUTH_MAX_PER_MINUTE) || 20
    : Number(process.env.RATE_LIMIT_MAX_PER_MINUTE) || 350;
  const windowMs = 60 * 1000;

  const result = rateLimiter.checkLimit(`${ip}:${isAuthRoute ? 'auth' : 'api'}`, maxRequests, windowMs);

  res.setHeader('X-RateLimit-Limit', maxRequests);
  res.setHeader('X-RateLimit-Remaining', result.remaining);

  if (!result.allowed) {
    res.setHeader('Retry-After', result.retryAfterSeconds);
    return res.status(429).json({
      error: `Rate limit exceeded. Please retry after ${result.retryAfterSeconds} seconds.`,
      code: 'TOO_MANY_REQUESTS',
      retry_after_seconds: result.retryAfterSeconds,
    });
  }

  next();
}

// ==============================================================================
// 2. CYBERSECURITY HEADERS & HEALTHCARE NO-STORE CACHE CONTROL
// ==============================================================================

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  // Standard OWASP Recommended Security Headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');

  // Health data privacy control: strict NO-STORE on sensitive PHI routes
  const sensitivePaths = [
    '/api/patients',
    '/api/prescriptions',
    '/api/clinical',
    '/api/clinical-continuity',
    '/api/vitals',
    '/api/customer',
    '/api/courier',
    '/api/tickets',
    '/api/audit-logs',
    '/api/telephony',
  ];

  const isSensitive = sensitivePaths.some((p) => req.path.startsWith(p));
  if (isSensitive) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  } else if (req.path === '/api/pharmacies' || req.path === '/api/subscription/packages') {
    res.setHeader('Cache-Control', 'public, max-age=60');
  }

  next();
}

// ==============================================================================
// 3. FILE UPLOAD SECURITY VALIDATOR
// ==============================================================================

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB

export function validateFileUploadPayload(file: {
  filename?: string;
  fileName?: string;
  mimetype?: string;
  mimeType?: string;
  size_bytes?: number;
  sizeBytes?: number;
  data_base64?: string;
}): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'File payload is missing' };
  }

  const name = file.filename || file.fileName;
  const mime = file.mimetype || file.mimeType;
  const size = file.size_bytes ?? file.sizeBytes;

  if (name) {
    // Prevent path traversal
    if (name.includes('..') || name.includes('/') || name.includes('\\')) {
      return { valid: false, error: 'Invalid filename: directory traversal characters detected.' };
    }

    const ext = (name.substring(name.lastIndexOf('.')) || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return {
        valid: false,
        error: `Disallowed file extension "${ext}". Only PDF, JPG, and PNG documents are permitted.`,
      };
    }
  }

  if (mime && !ALLOWED_MIME_TYPES.includes(mime.toLowerCase())) {
    return {
      valid: false,
      error: `Disallowed MIME type "${mime}". Only PDF and medical image formats are accepted.`,
    };
  }

  if (size !== undefined && size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed 15MB healthcare document limit.`,
    };
  }

  if (file.data_base64) {
    // Approximate base64 size: 4/3 of binary
    const approxBytes = Math.floor((file.data_base64.length * 3) / 4);
    if (approxBytes > MAX_FILE_SIZE_BYTES) {
      return {
        valid: false,
        error: `File payload exceeds the 15MB healthcare document limit.`,
      };
    }
  }

  return { valid: true };
}

// ==============================================================================
// 4. ZERO-TRUST PERMISSION & TENANT ISOLATION ENFORCER
// ==============================================================================

export interface AccessControlRule {
  allowedRoles: Role[];
  requireTenantMatch?: boolean;
  clinicalAccess?: boolean;
}

export function enforceZeroTrustAccess(
  user: UserSession | undefined,
  targetPharmacyId: string | undefined,
  rule: AccessControlRule
): { authorized: boolean; statusCode: number; error: string } {
  if (!user || !user.id || !user.role) {
    return {
      authorized: false,
      statusCode: 401,
      error: 'UNAUTHORIZED: Valid authenticated healthcare user session is required.',
    };
  }

  // SuperAdmin has platform oversight across all facilities
  if (user.role === 'superadmin') {
    return { authorized: true, statusCode: 200, error: '' };
  }

  // Role check
  if (!rule.allowedRoles.includes(user.role)) {
    return {
      authorized: false,
      statusCode: 403,
      error: `FORBIDDEN: User role "${user.role}" does not have privilege for this operation.`,
    };
  }

  // Clinical access check (Assistants and Couriers cannot read clinical records)
  if (rule.clinicalAccess && (user.role === 'assistant' || user.role === 'courier')) {
    return {
      authorized: false,
      statusCode: 403,
      error: 'FORBIDDEN: Clinical diagnosis and prescription medical details are restricted to licensed pharmacists.',
    };
  }

  // Multi-tenant boundary check
  if (rule.requireTenantMatch && targetPharmacyId) {
    if (user.pharmacy_id !== targetPharmacyId && user.pharmacy_id !== 'all') {
      return {
        authorized: false,
        statusCode: 403,
        error: `CROSS_TENANT_VIOLATION: User from facility "${user.pharmacy_id}" cannot access records of facility "${targetPharmacyId}".`,
      };
    }
  }

  return { authorized: true, statusCode: 200, error: '' };
}
