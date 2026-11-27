import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, BotDefensePayload, IssuedAuthChallenge } from '../../services/api';

const encoder = new TextEncoder();

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Computes a SHA-256 Proof-of-Work nonce using native WebCrypto such that
 * SHA-256(`${challengeId}:${salt}:${nonce}`) starts with `difficulty` zeros.
 */
export async function solvePowSha256(
  challengeId: string,
  salt: string,
  difficulty: number
): Promise<string> {
  const targetPrefix = '0'.repeat(Math.max(1, difficulty));
  const subtle = typeof window !== 'undefined' ? window.crypto?.subtle : undefined;

  if (!subtle) {
    throw new Error('Browser WebCrypto SHA-256 verification is required.');
  }

  let nonce = 0;
  while (nonce < 2_500_000) {
    const input = encoder.encode(`${challengeId}:${salt}:${nonce}`);
    const digest = await subtle.digest('SHA-256', input);
    const hex = bufferToHex(digest);
    if (hex.startsWith(targetPrefix)) {
      return String(nonce);
    }
    nonce++;
    if (nonce % 800 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  throw new Error('Proof-of-Work verification timed out. Please refresh.');
}

export type BotDefenseUiStatus = 'loading' | 'verifying' | 'ready' | 'locked' | 'error';

export interface BotDefenseController {
  challenge: IssuedAuthChallenge | null;
  status: BotDefenseUiStatus;
  lockCountdown: number;
  interactiveAnswer: string;
  setInteractiveAnswer: (val: string) => void;
  hpWebsite: string;
  setHpWebsite: (val: string) => void;
  hpFax: string;
  setHpFax: (val: string) => void;
  errorDetail: string | null;
  refreshChallenge: () => Promise<IssuedAuthChallenge | null>;
  consumeAndRefreshPayload: (overrideInteractiveAnswer?: string) => Promise<BotDefensePayload>;
  handleAuthError: (err: any) => void;
  recordUserInteraction: () => void;
}

export function useBotDefense(autoInit = true): BotDefenseController {
  const [challenge, setChallenge] = useState<IssuedAuthChallenge | null>(null);
  const [status, setStatus] = useState<BotDefenseUiStatus>('loading');
  const [lockCountdown, setLockCountdown] = useState<number>(0);
  const [interactiveAnswer, setInteractiveAnswer] = useState<string>('');
  const [hpWebsite, setHpWebsite] = useState<string>('');
  const [hpFax, setHpFax] = useState<string>('');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const challengeRef = useRef<IssuedAuthChallenge | null>(null);
  const powNonceRef = useRef<string | null>(null);
  const powPromiseRef = useRef<Promise<string | null> | null>(null);
  const refreshInFlightRef = useRef<Promise<IssuedAuthChallenge | null> | null>(null);
  const mountedRef = useRef<boolean>(true);

  const telemetryRef = useRef({
    mountedAt: Date.now(),
    pointerMoves: 0,
    keyPresses: 0,
    focusEvents: 0,
    touchEvents: 0,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Passive real-interaction telemetry listeners
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let lastPointerSample = 0;

    const onPointerMove = (e: PointerEvent | MouseEvent) => {
      if (!e.isTrusted) return;
      const now = Date.now();
      if (now - lastPointerSample >= 120) {
        telemetryRef.current.pointerMoves += 1;
        lastPointerSample = now;
      }
    };
    const onPointerDown = (e: Event) => {
      if ((e as PointerEvent).isTrusted) telemetryRef.current.pointerMoves += 1;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isTrusted) telemetryRef.current.keyPresses += 1;
    };
    const onFocusIn = (e: FocusEvent) => {
      if (e.isTrusted) telemetryRef.current.focusEvents += 1;
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.isTrusted) telemetryRef.current.touchEvents += 1;
    };
    const onInput = (e: Event) => {
      if (e.isTrusted) telemetryRef.current.keyPresses += 1;
    };
    const onClick = (e: MouseEvent) => {
      if (e.isTrusted) telemetryRef.current.pointerMoves += 1;
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
    document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    document.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
    document.addEventListener('focusin', onFocusIn, { passive: true, capture: true });
    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    document.addEventListener('input', onInput, { passive: true, capture: true });
    document.addEventListener('click', onClick, { passive: true, capture: true });

    return () => {
      document.removeEventListener('pointermove', onPointerMove, { capture: true } as EventListenerOptions);
      document.removeEventListener('pointerdown', onPointerDown, { capture: true } as EventListenerOptions);
      document.removeEventListener('keydown', onKeyDown, { capture: true } as EventListenerOptions);
      document.removeEventListener('focusin', onFocusIn, { capture: true } as EventListenerOptions);
      document.removeEventListener('touchstart', onTouchStart, { capture: true } as EventListenerOptions);
      document.removeEventListener('input', onInput, { capture: true } as EventListenerOptions);
      document.removeEventListener('click', onClick, { capture: true } as EventListenerOptions);
    };
  }, []);

  // Lockout countdown ticker
  useEffect(() => {
    if (lockCountdown <= 0) return;
    const timer = setTimeout(() => {
      setLockCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [lockCountdown]);

  const recordUserInteraction = useCallback(() => {
    telemetryRef.current.focusEvents += 1;
  }, []);

  const refreshChallenge = useCallback(async (): Promise<IssuedAuthChallenge | null> => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const runner = (async (): Promise<IssuedAuthChallenge | null> => {
      if (mountedRef.current) {
        setStatus((prev) => (prev === 'locked' ? 'locked' : 'verifying'));
        setErrorDetail(null);
      }
      powNonceRef.current = null;
      try {
        const ch = await api.getBotDefenseChallenge();
        challengeRef.current = ch;
        if (mountedRef.current) {
          setChallenge(ch);
          setInteractiveAnswer('');
          if (ch.ip_locked_seconds > 0) {
            setLockCountdown(ch.ip_locked_seconds);
            setStatus('locked');
          }
        }

        const solveTask = solvePowSha256(ch.challenge_id, ch.salt, ch.difficulty)
          .then((nonce) => {
            if (challengeRef.current?.challenge_id === ch.challenge_id) {
              powNonceRef.current = nonce;
              if (mountedRef.current && ch.ip_locked_seconds <= 0) {
                setStatus('ready');
              }
            }
            return nonce;
          })
          .catch((err: any) => {
            if (mountedRef.current) {
              setStatus('error');
              setErrorDetail(err?.message || 'Security check could not complete.');
            }
            return null;
          });

        powPromiseRef.current = solveTask;
        await solveTask;
        return ch;
      } catch (err: any) {
        if (mountedRef.current) {
          if (err?.retry_after_seconds > 0) {
            setLockCountdown(Number(err.retry_after_seconds));
            setStatus('locked');
            setErrorDetail(err.message || 'Temporary DDoS protection active.');
          } else {
            setStatus('error');
            setErrorDetail(err?.message || 'Unable to contact security shield.');
          }
        }
        return null;
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = runner;
    return runner;
  }, []);

  useEffect(() => {
    if (autoInit) {
      refreshChallenge();
    }
  }, [autoInit, refreshChallenge]);

  // Automatically unlock and issue a fresh challenge once cooldown hits 0
  useEffect(() => {
    if (status === 'locked' && lockCountdown === 0) {
      setStatus('verifying');
      void refreshChallenge();
    }
  }, [status, lockCountdown, refreshChallenge]);

  const consumeAndRefreshPayload = useCallback(
    async (overrideInteractiveAnswer?: string): Promise<BotDefensePayload> => {
      let ch = challengeRef.current;
      if (!ch || Date.now() >= ch.expires_at - 3000) {
        ch = await refreshChallenge();
      }
      if (!ch) {
        throw new Error(errorDetail || 'Security shield is temporarily unavailable. Please wait and retry.');
      }

      let nonce = powNonceRef.current;
      if (!nonce && powPromiseRef.current) {
        nonce = await powPromiseRef.current;
      }
      if (!nonce) {
        nonce = await solvePowSha256(ch.challenge_id, ch.salt, ch.difficulty);
      }

      // Guarantee human minimum dwell (server rejects <600ms automated form submits)
      const elapsed = Date.now() - ch.issued_at;
      if (elapsed < 680) {
        await new Promise<void>((resolve) => setTimeout(resolve, 680 - elapsed));
      }

      const t = telemetryRef.current;
      const webdriverDetected =
        typeof navigator !== 'undefined' && Boolean((navigator as any).webdriver);

      const resolvedInteractive =
        overrideInteractiveAnswer !== undefined ? overrideInteractiveAnswer : interactiveAnswer;

      const payload: BotDefensePayload = {
        challenge_id: ch.challenge_id,
        salt: ch.salt,
        difficulty: ch.difficulty,
        issued_at: ch.issued_at,
        expires_at: ch.expires_at,
        signature: ch.signature,
        pow_nonce: nonce,
        ...(ch.require_interactive ? { interactive_answer: resolvedInteractive.trim() } : {}),
        ...(hpWebsite ? { hp_website: hpWebsite } : {}),
        ...(hpFax ? { hp_fax: hpFax } : {}),
        human_signals: {
          dwell_ms: Math.max(680, Date.now() - t.mountedAt),
          pointer_moves: t.pointerMoves,
          key_presses: t.keyPresses,
          focus_events: t.focusEvents,
          touch_events: t.touchEvents,
          webdriver_detected: webdriverDetected,
        },
      };

      // Immediately invalidate consumed single-use challenge locally & prepare next fresh challenge
      challengeRef.current = null;
      powNonceRef.current = null;
      powPromiseRef.current = null;
      void refreshChallenge();

      return payload;
    },
    [errorDetail, hpFax, hpWebsite, interactiveAnswer, refreshChallenge]
  );

  const handleAuthError = useCallback(
    (err: any) => {
      if (err?.retry_after_seconds && Number(err.retry_after_seconds) > 0) {
        setLockCountdown(Number(err.retry_after_seconds));
        setStatus('locked');
        setErrorDetail(err.message || 'Temporary protection lockout active.');
      }
      void refreshChallenge();
    },
    [refreshChallenge]
  );

  return {
    challenge,
    status,
    lockCountdown,
    interactiveAnswer,
    setInteractiveAnswer,
    hpWebsite,
    setHpWebsite,
    hpFax,
    setHpFax,
    errorDetail,
    refreshChallenge,
    consumeAndRefreshPayload,
    handleAuthError,
    recordUserInteraction,
  };
}

export const HoneypotFields: React.FC<{ controller: BotDefenseController }> = ({ controller }) => (
  <div
    aria-hidden="true"
    className="pointer-events-none opacity-0 h-0 w-0 overflow-hidden absolute -left-[9999px]"
  >
    <input
      id="afya-hp-trap-a"
      type="text"
      name="afya_trap_field_a"
      value={controller.hpWebsite}
      onChange={(e) => controller.setHpWebsite(e.target.value)}
      tabIndex={-1}
      autoComplete="new-password"
      data-lpignore="true"
      data-1p-ignore="true"
      data-bwignore="true"
      data-form-type="other"
    />
    <input
      id="afya-hp-trap-b"
      type="text"
      name="afya_trap_field_b"
      value={controller.hpFax}
      onChange={(e) => controller.setHpFax(e.target.value)}
      tabIndex={-1}
      autoComplete="new-password"
      data-lpignore="true"
      data-1p-ignore="true"
      data-bwignore="true"
      data-form-type="other"
    />
  </div>
);

interface BotDefenseGuardProps {
  controller: BotDefenseController;
  dark?: boolean;
  className?: string;
}

export const BotDefenseGuard: React.FC<BotDefenseGuardProps> = ({
  controller,
  dark = false,
  className = '',
}) => {
  const { challenge, status, lockCountdown, interactiveAnswer, setInteractiveAnswer, refreshChallenge } =
    controller;

  const isLocked = status === 'locked' && lockCountdown > 0;
  const isInteractive = Boolean(challenge?.require_interactive && challenge?.interactive_prompt);

  const containerCls = dark
    ? isLocked
      ? 'bg-rose-950/60 border-rose-500/40 text-rose-100'
      : 'bg-slate-900/80 border-slate-700/80 text-slate-200'
    : isLocked
    ? 'bg-rose-50 border-rose-200 text-rose-900'
    : 'bg-slate-50 border-slate-200 text-slate-700';

  return (
    <div className={`rounded-xl border px-3 py-2.5 text-xs space-y-2 ${containerCls} ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isLocked ? (
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
          ) : status === 'error' ? (
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          ) : status === 'ready' ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <RefreshCw className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
          )}

          <div className="min-w-0">
            <div className="font-semibold leading-tight truncate">
              {isLocked
                ? `Security Shield Active · Retry in ${
                    lockCountdown >= 60
                      ? `${Math.floor(lockCountdown / 60)}m ${lockCountdown % 60}s`
                      : `${lockCountdown}s`
                  }`
                : status === 'ready'
                ? 'Anti-Bot & DDoS Shield Verified'
                : status === 'error'
                ? 'Security Verification Retry Needed'
                : 'Verifying Browser Integrity...'}
            </div>
            <div className={`text-[11px] leading-tight truncate ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
              {isLocked
                ? 'Temporary cooldown active (60s first, 30 mins on repeat)'
                : challenge?.threat_mode === 'under_attack'
                ? 'Under-Attack Shield Mode Active'
                : challenge?.threat_mode === 'strict'
                ? 'Strict Human Verification Mode'
                : 'Automated login & DDoS protection active'}
            </div>
          </div>
        </div>

        {(status === 'error' || status === 'ready') && !isLocked && (
          <button
            type="button"
            onClick={() => void refreshChallenge()}
            className={`px-2 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
              dark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
            title="Refresh security verification"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        )}
      </div>

      {isInteractive && !isLocked && (
        <div className={`pt-2 border-t ${dark ? 'border-slate-700/80' : 'border-slate-200'} space-y-1.5`}>
          <label
            htmlFor="bot-defense-interactive-input"
            className={`block text-[11px] font-semibold ${dark ? 'text-amber-300' : 'text-slate-800'}`}
          >
            {challenge?.interactive_prompt}
          </label>
          <input
            id="bot-defense-interactive-input"
            type="text"
            inputMode="numeric"
            required
            value={interactiveAnswer}
            onChange={(e) => setInteractiveAnswer(e.target.value)}
            placeholder="Enter answer"
            className={`w-full min-h-[44px] px-3 py-2 rounded-lg border text-sm font-mono focus:outline-none focus:ring-2 ${
              dark
                ? 'bg-slate-950 border-slate-700 text-white focus:ring-cyan-500'
                : 'bg-white border-slate-300 text-slate-900 focus:ring-emerald-500'
            }`}
          />
        </div>
      )}
    </div>
  );
};
