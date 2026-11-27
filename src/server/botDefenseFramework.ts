import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';

// ==============================================================================
// AFYACONNECT ANTI-BOT, ANTI-BRUTE-FORCE & DDOS AUTHENTICATION SHIELD
// ==============================================================================

export type BotDefenseMode = 'standard' | 'strict' | 'under_attack';

export interface BotDefensePayload {
  challenge_id: string;
  salt: string;
  difficulty: number;
  issued_at: number;
  expires_at: number;
  signature: string;
  pow_nonce: string | number;
  interactive_answer?: string;
  hp_website?: string;
  hp_fax?: string;
  human_signals?: {
    dwell_ms?: number;
    pointer_moves?: number;
    key_presses?: number;
    focus_events?: number;
    touch_events?: number;
    webdriver_detected?: boolean;
  };
}

export interface IssuedAuthChallenge {
  challenge_id: string;
  salt: string;
  difficulty: number;
  issued_at: number;
  expires_at: number;
  require_interactive: boolean;
  interactive_prompt: string | null;
  signature: string;
  threat_mode: BotDefenseMode;
  ip_locked_seconds: number;
}

export interface BotDefenseEvent {
  id: string;
  timestamp: string;
  ip: string;
  path: string;
  identifier?: string;
  reason_code: string;
  details: string;
  user_agent: string;
  severity: 'info' | 'medium' | 'high' | 'critical';
}

interface LockoutRecord {
  failures: number;
  lockedUntil: number;
  lastFailureAt: number;
  reason?: string;
}

interface BanRecord {
  ip: string;
  bannedUntil: number;
  reason: string;
  hits: number;
  createdAt: string;
}

interface BurstWindow {
  timestamps: number[];
}

interface ActiveChallengeMeta {
  challenge_id: string;
  ip: string;
  issued_at: number;
  expires_at: number;
  difficulty: number;
  require_interactive: boolean;
  expected_answer: string | null;
  consumed: boolean;
}

// Ephemeral in-memory HMAC secret (reads env var if provided; never hardcoded)
const EPHEMERAL_HMAC_SECRET =
  process.env.BOT_DEFENSE_HMAC_SECRET || crypto.randomBytes(32).toString('hex');

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MIN_HUMAN_DWELL_MS = 600; // Block sub-600ms automated form submits

const AUTOMATED_BOT_UA_PATTERNS: RegExp[] = [
  /\bcurl\b/i,
  /\bwget\b/i,
  /\bpython-requests\b/i,
  /\bpython-urllib\b/i,
  /\bhttpx\b/i,
  /\baiohttp\b/i,
  /\bscrapy\b/i,
  /\bhttpie\b/i,
  /\bgo-http-client\b/i,
  /\bapache-httpclient\b/i,
  /\bjava\/\d/i,
  /\bnode-fetch\b/i,
  /\bundici\b/i,
  /\baxios\/\d/i,
  /\bpostmanruntime\b/i,
  /\binsomnia\b/i,
  /\bheadlesschrome\b/i,
  /\bplaywright\b/i,
  /\bpuppeteer\b/i,
  /\bphantomjs\b/i,
  /\bselenium\b/i,
  /\bwebdriver\b/i,
  /\bnikto\b/i,
  /\bsqlmap\b/i,
  /\bmasscan\b/i,
  /\bnmap\b/i,
  /\bzgrab\b/i,
];

let auditLoggerHook: ((event: BotDefenseEvent) => void) | null = null;

export function setBotDefenseAuditLogger(fn: (event: BotDefenseEvent) => void): void {
  auditLoggerHook = fn;
}

export function extractClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  if (Array.isArray(fwd) && fwd.length > 0) {
    return fwd[0].split(',')[0].trim();
  }
  return (req.ip || req.socket?.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
}

class BotDefenseEngine {
  private mode: BotDefenseMode = 'standard';
  private activeChallenges = new Map<string, ActiveChallengeMeta>();
  private lockouts = new Map<string, LockoutRecord>();
  private ipBans = new Map<string, BanRecord>();
  private apiBurstWindows = new Map<string, BurstWindow>();
  private authBurstWindows = new Map<string, BurstWindow>();
  private violationStrikes = new Map<string, { count: number; lastAt: number }>();
  private globalAuthTimestamps: number[] = [];
  private recentEvents: BotDefenseEvent[] = [];

  private stats = {
    total_challenges_issued: 0,
    total_challenges_verified: 0,
    total_blocked_bots: 0,
    total_blocked_ddos: 0,
    total_lockouts_enforced: 0,
    honeypot_catches: 0,
  };

  constructor() {
    const cleanupTimer = setInterval(() => this.cleanupExpired(), 2 * 60 * 1000);
    if (typeof cleanupTimer.unref === 'function') {
      cleanupTimer.unref();
    }
  }

  private cleanupExpired(): void {
    const now = Date.now();
    for (const [id, ch] of this.activeChallenges.entries()) {
      if (now > ch.expires_at + 60_000) {
        this.activeChallenges.delete(id);
      }
    }
    for (const [ip, ban] of this.ipBans.entries()) {
      if (now > ban.bannedUntil) {
        this.ipBans.delete(ip);
      }
    }
    for (const [key, rec] of this.lockouts.entries()) {
      if (now > rec.lockedUntil && now - rec.lastFailureAt > 60 * 60 * 1000) {
        this.lockouts.delete(key);
      }
    }
    for (const [ip, win] of this.apiBurstWindows.entries()) {
      win.timestamps = win.timestamps.filter((t) => now - t < 15_000);
      if (win.timestamps.length === 0) this.apiBurstWindows.delete(ip);
    }
    for (const [ip, win] of this.authBurstWindows.entries()) {
      win.timestamps = win.timestamps.filter((t) => now - t < 60_000);
      if (win.timestamps.length === 0) this.authBurstWindows.delete(ip);
    }
    for (const [key, strike] of this.violationStrikes.entries()) {
      if (now - strike.lastAt > 30 * 60 * 1000) {
        this.violationStrikes.delete(key);
      }
    }
    this.globalAuthTimestamps = this.globalAuthTimestamps.filter((t) => now - t < 60_000);
  }

  /**
   * Progressive violation cooldown policy:
   * - 1st violation: 60 seconds
   * - 2nd+ violation (within 30 minutes): 1800 seconds (30 minutes)
   */
  private getProgressiveCooldownSeconds(key: string): number {
    const now = Date.now();
    const prev = this.violationStrikes.get(key);
    const reset = !prev || now - prev.lastAt > 30 * 60 * 1000;
    const count = reset ? 1 : prev.count + 1;
    this.violationStrikes.set(key, { count, lastAt: now });
    return count === 1 ? 60 : 1800;
  }

  private recordEvent(ev: Omit<BotDefenseEvent, 'id' | 'timestamp'>): void {
    const full: BotDefenseEvent = {
      id: `bdef-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      timestamp: new Date().toISOString(),
      ...ev,
    };
    this.recentEvents.unshift(full);
    if (this.recentEvents.length > 200) {
      this.recentEvents = this.recentEvents.slice(0, 200);
    }
    if (auditLoggerHook) {
      try {
        auditLoggerHook(full);
      } catch {
        // non-blocking
      }
    }
  }

  private signChallenge(parts: {
    challenge_id: string;
    salt: string;
    difficulty: number;
    issued_at: number;
    expires_at: number;
    ip: string;
    answer_hash: string;
  }): string {
    const raw = [
      parts.challenge_id,
      parts.salt,
      parts.difficulty,
      parts.issued_at,
      parts.expires_at,
      parts.ip,
      parts.answer_hash,
    ].join('|');
    return crypto.createHmac('sha256', EPHEMERAL_HMAC_SECRET).update(raw).digest('hex');
  }

  public getMode(): BotDefenseMode {
    return this.mode;
  }

  public setMode(mode: BotDefenseMode): void {
    this.mode = mode;
  }

  public isIpBanned(ip: string): { banned: boolean; retryAfterSeconds: number; reason?: string } {
    const ban = this.ipBans.get(ip);
    if (!ban) return { banned: false, retryAfterSeconds: 0 };
    const now = Date.now();
    if (now >= ban.bannedUntil) {
      this.ipBans.delete(ip);
      return { banned: false, retryAfterSeconds: 0 };
    }
    return {
      banned: true,
      retryAfterSeconds: Math.max(1, Math.ceil((ban.bannedUntil - now) / 1000)),
      reason: ban.reason,
    };
  }

  public banIp(ip: string, durationSeconds: number, reason: string): void {
    const now = Date.now();
    const existing = this.ipBans.get(ip);
    const bannedUntil = Math.max(existing?.bannedUntil || 0, now + durationSeconds * 1000);
    this.ipBans.set(ip, {
      ip,
      bannedUntil,
      reason,
      hits: (existing?.hits || 0) + 1,
      createdAt: existing?.createdAt || new Date().toISOString(),
    });
  }

  public checkLockout(ip: string, identifier?: string): {
    locked: boolean;
    retryAfterSeconds: number;
    failures: number;
  } {
    const now = Date.now();
    const ipKey = `ip:${ip}`;
    const idKey = identifier ? `id:${identifier.trim().toLowerCase()}` : null;
    const keys = idKey ? [ipKey, idKey] : [ipKey];

    let maxRetry = 0;
    let maxFailures = 0;
    for (const k of keys) {
      const rec = this.lockouts.get(k);
      if (rec) {
        maxFailures = Math.max(maxFailures, rec.failures);
        if (rec.lockedUntil > now) {
          maxRetry = Math.max(maxRetry, Math.ceil((rec.lockedUntil - now) / 1000));
        }
      }
    }

    return {
      locked: maxRetry > 0,
      retryAfterSeconds: maxRetry,
      failures: maxFailures,
    };
  }

  public recordAuthFailure(ip: string, identifier?: string, reason = 'INVALID_CREDENTIALS'): {
    locked: boolean;
    retryAfterSeconds: number;
    failures: number;
  } {
    const now = Date.now();
    const keys = [`ip:${ip}`];
    if (identifier && identifier.trim()) {
      keys.push(`id:${identifier.trim().toLowerCase()}`);
    }

    let maxRetry = 0;
    let maxFailures = 0;

    for (const key of keys) {
      const isIpKey = key.startsWith('ip:');
      const prev = this.lockouts.get(key) || { failures: 0, lockedUntil: 0, lastFailureAt: 0 };
      const resetStreak = now - prev.lastFailureAt > 30 * 60 * 1000;
      const failures = resetStreak ? 1 : prev.failures + 1;
      const threshold = isIpKey ? 10 : 5;
      let lockDurationSec = 0;
      if (failures >= threshold) {
        lockDurationSec = this.getProgressiveCooldownSeconds(`auth:${key}`);
      }

      const lockedUntil = lockDurationSec > 0 ? now + lockDurationSec * 1000 : prev.lockedUntil;
      this.lockouts.set(key, {
        failures,
        lockedUntil,
        lastFailureAt: now,
        reason,
      });

      if (lockDurationSec > 0) {
        this.stats.total_lockouts_enforced++;
        maxRetry = Math.max(maxRetry, lockDurationSec);
      }
      maxFailures = Math.max(maxFailures, failures);
    }

    if (maxRetry > 0) {
      this.recordEvent({
        ip,
        path: '/api/auth/login',
        identifier,
        reason_code: 'PROGRESSIVE_LOCKOUT',
        details: `Progressive lockout (${maxRetry}s) triggered after ${maxFailures} failed auth attempts (${reason}).`,
        user_agent: 'auth-tracker',
        severity: maxRetry >= 300 ? 'critical' : 'high',
      });
    }

    return { locked: maxRetry > 0, retryAfterSeconds: maxRetry, failures: maxFailures };
  }

  public recordAuthSuccess(ip: string, identifier?: string): void {
    this.lockouts.delete(`ip:${ip}`);
    this.violationStrikes.delete(`auth:ip:${ip}`);
    if (identifier && identifier.trim()) {
      const norm = identifier.trim().toLowerCase();
      this.lockouts.delete(`id:${norm}`);
      this.violationStrikes.delete(`auth:id:${norm}`);
    }
  }

  public checkDdosBurst(req: Request): {
    allowed: boolean;
    statusCode?: number;
    code?: string;
    message?: string;
    retryAfterSeconds?: number;
  } {
    const ip = extractClientIp(req);
    const now = Date.now();
    const banStatus = this.isIpBanned(ip);
    if (banStatus.banned) {
      this.stats.total_blocked_ddos++;
      return {
        allowed: false,
        statusCode: 429,
        code: 'DDOS_IP_SHIELD_ACTIVE',
        message: `Access temporarily restricted by AfyaConnect DDoS Shield (${banStatus.reason || 'traffic anomaly'}). Retry after ${banStatus.retryAfterSeconds}s.`,
        retryAfterSeconds: banStatus.retryAfterSeconds,
      };
    }

    // Track general API burst (5-second sliding window)
    const apiWin = this.apiBurstWindows.get(ip) || { timestamps: [] };
    apiWin.timestamps = apiWin.timestamps.filter((t) => now - t < 5_000);
    apiWin.timestamps.push(now);
    this.apiBurstWindows.set(ip, apiWin);

    const maxApiBurst5s = Number(process.env.DDOS_BURST_5S_MAX) || 80;
    if (apiWin.timestamps.length > maxApiBurst5s) {
      const cooldownSec = this.getProgressiveCooldownSeconds(`ddos:${ip}`);
      this.banIp(ip, cooldownSec, 'High-velocity API flood (>80 req / 5s)');
      this.stats.total_blocked_ddos++;
      this.recordEvent({
        ip,
        path: req.path,
        reason_code: 'DDOS_API_BURST',
        details: `Blocked ${apiWin.timestamps.length} requests within 5 seconds on ${req.path} (cooldown ${cooldownSec}s).`,
        user_agent: String(req.headers['user-agent'] || 'unknown'),
        severity: 'critical',
      });
      return {
        allowed: false,
        statusCode: 429,
        code: 'DDOS_BURST_BLOCKED',
        message: `Automated request flood detected. Temporary DDoS shield activated for ${cooldownSec} seconds.`,
        retryAfterSeconds: cooldownSec,
      };
    }

    // Track auth-specific burst (30-second sliding window)
    const isAuthMutation =
      req.method === 'POST' &&
      (req.path.startsWith('/api/auth/') ||
        req.path.startsWith('/api/customer/auth/') ||
        req.path.startsWith('/api/facility/auth/') ||
        req.path === '/api/pharmacies/self-signup' ||
        req.path === '/api/facilities/register' ||
        req.path === '/api/klinik/invitations/accept');

    if (isAuthMutation) {
      const authWin = this.authBurstWindows.get(ip) || { timestamps: [] };
      authWin.timestamps = authWin.timestamps.filter((t) => now - t < 30_000);
      authWin.timestamps.push(now);
      this.authBurstWindows.set(ip, authWin);

      this.globalAuthTimestamps = this.globalAuthTimestamps.filter((t) => now - t < 60_000);
      this.globalAuthTimestamps.push(now);

      const maxAuthBurst30s = Number(process.env.AUTH_BURST_30S_MAX) || 18;
      if (authWin.timestamps.length > maxAuthBurst30s) {
        const cooldownSec = this.getProgressiveCooldownSeconds(`ddos:${ip}`);
        this.banIp(ip, cooldownSec, 'Automated authentication flood (>18 attempts / 30s)');
        this.stats.total_blocked_ddos++;
        this.recordEvent({
          ip,
          path: req.path,
          reason_code: 'AUTH_FLOOD_BLOCKED',
          details: `Blocked rapid authentication flood (${authWin.timestamps.length} attempts in 30s; cooldown ${cooldownSec}s).`,
          user_agent: String(req.headers['user-agent'] || 'unknown'),
          severity: 'critical',
        });
        return {
          allowed: false,
          statusCode: 429,
          code: 'AUTH_FLOOD_BLOCKED',
          message: `Too many authentication attempts from this network. Temporary shield active for ${cooldownSec} seconds.`,
          retryAfterSeconds: cooldownSec,
        };
      }
    }

    return { allowed: true };
  }

  public isAutomatedUserAgent(userAgent: string): { isBot: boolean; matchedSignature?: string } {
    if (!userAgent || userAgent.trim().length < 8) {
      return { isBot: true, matchedSignature: 'EMPTY_OR_MISSING_UA' };
    }
    for (const pat of AUTOMATED_BOT_UA_PATTERNS) {
      if (pat.test(userAgent)) {
        return { isBot: true, matchedSignature: pat.source };
      }
    }
    return { isBot: false };
  }

  public issueChallenge(req: Request): IssuedAuthChallenge {
    const ip = extractClientIp(req);
    const now = Date.now();
    const lockInfo = this.checkLockout(ip);
    const banInfo = this.isIpBanned(ip);

    this.globalAuthTimestamps = this.globalAuthTimestamps.filter((t) => now - t < 60_000);
    const underGlobalSurge = this.globalAuthTimestamps.length > 90;

    const requireInteractive =
      this.mode === 'under_attack' ||
      this.mode === 'strict' ||
      underGlobalSurge ||
      lockInfo.failures >= 2;

    const difficulty =
      this.mode === 'under_attack' || underGlobalSurge
        ? 4
        : this.mode === 'strict' || lockInfo.failures >= 2
        ? 4
        : 3;

    let interactivePrompt: string | null = null;
    let expectedAnswer: string | null = null;
    if (requireInteractive) {
      const a = 2 + Math.floor(Math.random() * 9);
      const b = 1 + Math.floor(Math.random() * 9);
      interactivePrompt = `Human check: What is ${a} + ${b}?`;
      expectedAnswer = String(a + b);
    }

    const challenge_id = `ch-${crypto.randomBytes(12).toString('hex')}`;
    const salt = crypto.randomBytes(12).toString('hex');
    const issued_at = now;
    const expires_at = now + CHALLENGE_TTL_MS;
    const answer_hash = expectedAnswer
      ? crypto.createHash('sha256').update(expectedAnswer).digest('hex')
      : 'none';

    const signature = this.signChallenge({
      challenge_id,
      salt,
      difficulty,
      issued_at,
      expires_at,
      ip,
      answer_hash,
    });

    this.activeChallenges.set(challenge_id, {
      challenge_id,
      ip,
      issued_at,
      expires_at,
      difficulty,
      require_interactive: requireInteractive,
      expected_answer: expectedAnswer,
      consumed: false,
    });

    this.stats.total_challenges_issued++;

    return {
      challenge_id,
      salt,
      difficulty,
      issued_at,
      expires_at,
      require_interactive: requireInteractive,
      interactive_prompt: interactivePrompt,
      signature,
      threat_mode: underGlobalSurge && this.mode === 'standard' ? 'strict' : this.mode,
      ip_locked_seconds: Math.max(lockInfo.retryAfterSeconds, banInfo.retryAfterSeconds),
    };
  }

  public verifyAuthSubmission(
    req: Request,
    identifier?: string
  ): {
    allowed: boolean;
    statusCode?: number;
    code?: string;
    message?: string;
    retryAfterSeconds?: number;
  } {
    const ip = extractClientIp(req);
    const ua = String(req.headers['user-agent'] || '');

    // 1. Check IP Ban
    const ban = this.isIpBanned(ip);
    if (ban.banned) {
      this.stats.total_blocked_ddos++;
      return {
        allowed: false,
        statusCode: 429,
        code: 'DDOS_IP_SHIELD_ACTIVE',
        message: `Access temporarily blocked (${ban.reason || 'shield active'}). Try again in ${ban.retryAfterSeconds}s.`,
        retryAfterSeconds: ban.retryAfterSeconds,
      };
    }

    // 2. Check Bot User-Agent / Automation Signatures
    const uaCheck = this.isAutomatedUserAgent(ua);
    if (uaCheck.isBot) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'BOT_UA_BLOCKED',
        details: `Blocked automated client signature (${uaCheck.matchedSignature}) attempting ${req.path}.`,
        user_agent: ua || 'none',
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'BOT_AUTOMATION_BLOCKED',
        message:
          'Automated login blocked. AfyaConnect requires interactive browser verification to protect healthcare accounts against bots and DDoS attacks.',
      };
    }

    // 3. Check Progressive Account / IP Lockout
    const lock = this.checkLockout(ip, identifier);
    if (lock.locked) {
      return {
        allowed: false,
        statusCode: 429,
        code: 'ACCOUNT_TEMPORARILY_LOCKED',
        message: `Too many failed authentication attempts. Account access paused for ${lock.retryAfterSeconds} seconds.`,
        retryAfterSeconds: lock.retryAfterSeconds,
      };
    }

    // 4. Inspect Bot Defense Payload
    const payload = (req.body?.bot_defense || null) as BotDefensePayload | null;
    if (!payload || typeof payload !== 'object' || !payload.challenge_id || !payload.signature) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'MISSING_BOT_CHALLENGE',
        details: `Blocked unverified login POST without signed human challenge on ${req.path}.`,
        user_agent: ua,
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'HUMAN_VERIFICATION_REQUIRED',
        message:
          'Security verification required. Please refresh the login shield check and submit from an active browser session.',
      };
    }

    // 5. Honeypot Trap Check
    const hp1 = String(req.body?.afya_trap_field_a || payload.hp_website || '').trim();
    const hp2 = String(req.body?.afya_trap_field_b || payload.hp_fax || '').trim();
    if (hp1.length > 0 || hp2.length > 0) {
      const cooldownSec = this.getProgressiveCooldownSeconds(`bot:${ip}`);
      this.stats.honeypot_catches++;
      this.stats.total_blocked_bots++;
      this.banIp(ip, cooldownSec, 'Honeypot form field triggered by automated bot');
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'HONEYPOT_TRIGGERED',
        details: `Automated bot filled hidden honeypot field on ${req.path}; IP paused for ${cooldownSec}s.`,
        user_agent: ua,
        severity: 'critical',
      });
      return {
        allowed: false,
        statusCode: 429,
        code: 'HONEYPOT_TRIGGERED',
        message: `Automated form submission blocked. Please retry after ${cooldownSec} seconds.`,
        retryAfterSeconds: cooldownSec,
      };
    }

    // 6. Retrieve & Validate Single-Use Challenge
    const stored = this.activeChallenges.get(payload.challenge_id);
    if (!stored) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'INVALID_CHALLENGE_ID',
        details: `Rejected forged or unknown challenge token (${payload.challenge_id}).`,
        user_agent: ua,
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'INVALID_SECURITY_CHALLENGE',
        message: 'Security verification token expired or invalid. Refreshing challenge — please retry.',
      };
    }

    if (stored.consumed) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'CHALLENGE_REPLAY_BLOCKED',
        details: `Blocked replay attempt using previously consumed challenge token (${payload.challenge_id}).`,
        user_agent: ua,
        severity: 'critical',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'CHALLENGE_REPLAY_BLOCKED',
        message: 'Security token already used. Please use a fresh verification challenge.',
      };
    }

    const now = Date.now();
    if (now > stored.expires_at) {
      this.activeChallenges.delete(payload.challenge_id);
      return {
        allowed: false,
        statusCode: 403,
        code: 'CHALLENGE_EXPIRED',
        message: 'Security challenge expired. Please wait a moment for the shield to refresh and try again.',
      };
    }

    // Verify HMAC signature (prevents client-side tampering with difficulty/salt/expiry)
    const answer_hash = stored.expected_answer
      ? crypto.createHash('sha256').update(stored.expected_answer).digest('hex')
      : 'none';
    const expectedSig = this.signChallenge({
      challenge_id: stored.challenge_id,
      salt: String(payload.salt || ''),
      difficulty: stored.difficulty,
      issued_at: stored.issued_at,
      expires_at: stored.expires_at,
      ip: stored.ip,
      answer_hash,
    });
    if (
      payload.signature.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(payload.signature), Buffer.from(expectedSig))
    ) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'CHALLENGE_SIGNATURE_MISMATCH',
        details: `Rejected tampered security challenge signature on ${req.path}.`,
        user_agent: ua,
        severity: 'critical',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'INVALID_CHALLENGE_SIGNATURE',
        message: 'Security verification signature mismatch detected.',
      };
    }

    // Mark single-use challenge as consumed immediately before behavioral/PoW checks
    stored.consumed = true;

    // 7. Dwell Timing & Behavioral Automation Check
    const elapsedMs = now - stored.issued_at;
    if (elapsedMs < MIN_HUMAN_DWELL_MS) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'BOT_TIMING_VIOLATION',
        details: `Submission occurred in ${elapsedMs}ms (< ${MIN_HUMAN_DWELL_MS}ms minimum human dwell).`,
        user_agent: ua,
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'BOT_TIMING_VIOLATION',
        message: 'Submission occurred too rapidly for human interaction. Please verify and try again.',
      };
    }

    const signals = payload.human_signals || {};
    if (signals.webdriver_detected === true) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'WEBDRIVER_AUTOMATION_DETECTED',
        details: `Blocked browser session reporting navigator.webdriver automation flag on ${req.path}.`,
        user_agent: ua,
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'BOT_WEBDRIVER_BLOCKED',
        message: 'Automated browser control detected. Please sign in using a standard browser.',
      };
    }

    const totalInteractionCount =
      (Number(signals.pointer_moves) || 0) +
      (Number(signals.key_presses) || 0) +
      (Number(signals.focus_events) || 0) +
      (Number(signals.touch_events) || 0);
    if (totalInteractionCount <= 0) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'ZERO_HUMAN_TELEMETRY',
        details: `Blocked login POST with zero keyboard, pointer, touch, or focus activity.`,
        user_agent: ua,
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'BOT_BEHAVIOR_DETECTED',
        message: 'No human interaction detected on form. Please interact with the login fields normally.',
      };
    }

    // 8. Verify Cryptographic SHA-256 Proof-of-Work
    const powNonce = String(payload.pow_nonce ?? '');
    if (!powNonce) {
      this.stats.total_blocked_bots++;
      return {
        allowed: false,
        statusCode: 403,
        code: 'MISSING_POW_SOLUTION',
        message: 'Browser proof-of-work verification incomplete. Please wait a moment and retry.',
      };
    }
    const digest = crypto
      .createHash('sha256')
      .update(`${stored.challenge_id}:${payload.salt}:${powNonce}`)
      .digest('hex');
    const requiredPrefix = '0'.repeat(stored.difficulty);
    if (!digest.startsWith(requiredPrefix)) {
      this.stats.total_blocked_bots++;
      this.recordEvent({
        ip,
        path: req.path,
        identifier,
        reason_code: 'INVALID_POW_DIGEST',
        details: `Proof-of-Work digest failed difficulty=${stored.difficulty} verification on ${req.path}.`,
        user_agent: ua,
        severity: 'high',
      });
      return {
        allowed: false,
        statusCode: 403,
        code: 'INVALID_POW_SOLUTION',
        message: 'Security proof-of-work verification failed. Please retry.',
      };
    }

    // 9. Verify Interactive Human Check when risk-elevated
    if (stored.require_interactive && stored.expected_answer) {
      const providedAns = String(payload.interactive_answer || '').trim();
      if (providedAns !== stored.expected_answer) {
        this.stats.total_blocked_bots++;
        return {
          allowed: false,
          statusCode: 403,
          code: 'HUMAN_CHECK_FAILED',
          message: 'Interactive human verification answer is incorrect. Please solve the security question.',
        };
      }
    }

    this.stats.total_challenges_verified++;
    return { allowed: true };
  }

  public getStatusSnapshot() {
    const now = Date.now();
    const activeBans = Array.from(this.ipBans.values())
      .filter((b) => b.bannedUntil > now)
      .map((b) => ({
        ip: b.ip,
        reason: b.reason,
        hits: b.hits,
        created_at: b.createdAt,
        expires_in_seconds: Math.ceil((b.bannedUntil - now) / 1000),
      }));

    const activeLocks = Array.from(this.lockouts.entries())
      .filter(([, rec]) => rec.lockedUntil > now)
      .map(([target, rec]) => ({
        target,
        failures: rec.failures,
        reason: rec.reason || 'FAILED_AUTH',
        expires_in_seconds: Math.ceil((rec.lockedUntil - now) / 1000),
      }));

    const authRequestsLastMin = this.globalAuthTimestamps.filter((t) => now - t < 60_000).length;

    return {
      mode: this.mode,
      threat_level:
        activeBans.length > 0 || authRequestsLastMin > 60
          ? 'ELEVATED'
          : this.mode === 'under_attack'
          ? 'HIGH'
          : 'NORMAL',
      auth_requests_last_60s: authRequestsLastMin,
      stats: { ...this.stats },
      active_ip_bans: activeBans,
      active_lockouts: activeLocks,
      recent_events: this.recentEvents.slice(0, 50),
    };
  }

  public unblockTarget(target: string): { cleared_bans: number; cleared_lockouts: number } {
    const clean = target.trim();
    let clearedBans = 0;
    let clearedLockouts = 0;
    if (this.ipBans.delete(clean)) clearedBans++;
    if (this.lockouts.delete(clean)) clearedLockouts++;
    if (this.lockouts.delete(`ip:${clean}`)) clearedLockouts++;
    if (this.lockouts.delete(`id:${clean.toLowerCase()}`)) clearedLockouts++;
    this.violationStrikes.delete(`ddos:${clean}`);
    this.violationStrikes.delete(`bot:${clean}`);
    this.violationStrikes.delete(`auth:ip:${clean}`);
    this.violationStrikes.delete(`auth:id:${clean.toLowerCase()}`);
    return { cleared_bans: clearedBans, cleared_lockouts: clearedLockouts };
  }
}

export const botDefenseEngine = new BotDefenseEngine();

// Global DDoS Circuit-Breaker Middleware
export function ddosShieldMiddleware(req: Request, res: Response, next: NextFunction) {
  if (!req.path.startsWith('/api/')) {
    return next();
  }
  const result = botDefenseEngine.checkDdosBurst(req);
  if (!result.allowed) {
    if (result.retryAfterSeconds) {
      res.setHeader('Retry-After', result.retryAfterSeconds);
    }
    return res.status(result.statusCode || 429).json({
      error: result.message,
      code: result.code,
      retry_after_seconds: result.retryAfterSeconds,
    });
  }
  next();
}

// Auth Route Bot-Blocking Middleware (Enforces signed PoW + human interaction + honeypot + lockout)
export function botAuthDefenseMiddleware(req: Request, res: Response, next: NextFunction) {
  const rawIdentifier = (
    req.body?.email ||
    req.body?.username ||
    req.body?.identifier ||
    req.body?.admin_email ||
    req.body?.official_email ||
    ''
  )
    .toString()
    .trim();

  const check = botDefenseEngine.verifyAuthSubmission(req, rawIdentifier || undefined);
  if (!check.allowed) {
    if (check.retryAfterSeconds) {
      res.setHeader('Retry-After', check.retryAfterSeconds);
    }
    return res.status(check.statusCode || 403).json({
      error: check.message,
      code: check.code,
      retry_after_seconds: check.retryAfterSeconds,
    });
  }

  next();
}
