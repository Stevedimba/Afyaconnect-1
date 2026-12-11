/**
 * AfyaConnect Supabase Client Service
 * Initialises Supabase JS client exclusively from environment configuration
 * across Vite client and Node server contexts. No hardcoded credentials.
 * Rejects placeholder values so Test Mode 123456 is strictly limited to
 * environments where real Supabase credentials are missing or placeholders.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

export function isPlaceholderSupabaseValue(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = String(value).trim();
  if (!trimmed) return true;
  if (trimmed.includes('...')) return true;
  if (/^(your[-_]|placeholder|changeme|example|<.*>|\[.*\]|xxx|undefined|null)/i.test(trimmed)) {
    return true;
  }
  if (
    /(your[-_]?project|your[-_]?supabase|your[-_]?anon|your[-_]?publishable|placeholder|example\.supabase\.co|demo\.supabase\.co)/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
}

function isValidHttpUrl(value: string): boolean {
  if (isPlaceholderSupabaseValue(value)) return false;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'example.com' || host === 'your-project.supabase.co') return false;
    return host.includes('.') || host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

function isValidApiKey(value: string): boolean {
  if (isPlaceholderSupabaseValue(value)) return false;
  return value.trim().length >= 20;
}

const STATIC_URL_CANDIDATES = [
  typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_URL : undefined,
  typeof import.meta !== 'undefined' ? (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_URL : undefined,
  typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_URL : undefined,
  typeof process !== 'undefined' ? process.env?.SUPABASE_URL : undefined,
]
  .map((v) => String(v || '').trim())
  .filter((v) => isValidHttpUrl(v));

const STATIC_SUPABASE_URL =
  STATIC_URL_CANDIDATES.find((v) => {
    try {
      return new URL(v).hostname.toLowerCase().includes('supabase');
    } catch {
      return false;
    }
  }) ||
  STATIC_URL_CANDIDATES[0] ||
  '';

const STATIC_SUPABASE_KEY =
  [
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY : undefined,
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_ANON_KEY : undefined,
    typeof import.meta !== 'undefined' ? (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY : undefined,
    typeof import.meta !== 'undefined' ? (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_ANON_KEY : undefined,
    typeof process !== 'undefined' ? process.env?.VITE_SUPABASE_PUBLISHABLE_KEY : undefined,
    typeof process !== 'undefined' ? process.env?.SUPABASE_PUBLISHABLE_KEY : undefined,
    typeof process !== 'undefined' ? process.env?.SUPABASE_ANON_KEY : undefined,
  ]
    .map((v) => String(v || '').trim())
    .find((v) => isValidApiKey(v)) || '';

let runtimeUrl = STATIC_SUPABASE_URL;
let runtimeKey = STATIC_SUPABASE_KEY;
let serverReportedConfigured: boolean | null = null;
let hydrationPromise: Promise<{ configured: boolean; testModeAllowed: boolean }> | null = null;

export function getSupabaseUrl(): string {
  return runtimeUrl;
}

export function isSupabaseConfigured(): boolean {
  if (isValidHttpUrl(runtimeUrl) && isValidApiKey(runtimeKey)) {
    return true;
  }
  if (serverReportedConfigured === true) {
    return true;
  }
  return false;
}

export function isTestModeAllowed(): boolean {
  return !isSupabaseConfigured();
}

export function splitFullName(fullName: string): { first_name: string; last_name: string } {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { first_name: '', last_name: '' };
  if (parts.length === 1) return { first_name: parts[0], last_name: '' };
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(' '),
  };
}

function initSupabaseClient(url: string, key: string): SupabaseClient | null {
  if (!isValidHttpUrl(url) || !isValidApiKey(key)) {
    return null;
  }
  try {
    return createClient(url.trim(), key.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  } catch (err) {
    console.warn('[AfyaConnect Supabase] Failed to initialize client:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Singleton Supabase Client Instance (null when env vars are missing, placeholders, or invalid).
 * Re-initialized if runtime public config is hydrated from /api/auth/supabase-status.
 */
export let supabase: SupabaseClient | null = initSupabaseClient(runtimeUrl, runtimeKey);

/**
 * Hydrates public Supabase URL / Anon Key from backend /api/auth/supabase-status when
 * only server-side SUPABASE_URL / SUPABASE_ANON_KEY (without VITE_ prefix) are configured.
 * Never exposes service_role credentials.
 */
export async function hydrateSupabaseFromServerConfig(): Promise<{
  configured: boolean;
  testModeAllowed: boolean;
}> {
  if (isValidHttpUrl(runtimeUrl) && isValidApiKey(runtimeKey) && supabase) {
    return { configured: true, testModeAllowed: false };
  }
  if (typeof window === 'undefined') {
    return { configured: isSupabaseConfigured(), testModeAllowed: isTestModeAllowed() };
  }
  if (hydrationPromise) {
    return hydrationPromise;
  }

  hydrationPromise = (async () => {
    try {
      const res = await fetch('/api/auth/supabase-status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        return { configured: isSupabaseConfigured(), testModeAllowed: isTestModeAllowed() };
      }
      const data = await res.json().catch(() => null);
      if (data && typeof data.configured === 'boolean') {
        serverReportedConfigured = data.configured;
        if (data.supabase_url && data.supabase_anon_key && isValidHttpUrl(data.supabase_url) && isValidApiKey(data.supabase_anon_key)) {
          runtimeUrl = String(data.supabase_url).trim();
          runtimeKey = String(data.supabase_anon_key).trim();
          supabase = initSupabaseClient(runtimeUrl, runtimeKey);
        }
      }
    } catch {
      // Ignore network hiccups during background status probe
    } finally {
      hydrationPromise = null;
    }
    return { configured: isSupabaseConfigured(), testModeAllowed: isTestModeAllowed() };
  })();

  return hydrationPromise;
}

/**
 * Helper to obtain the configured Supabase client
 */
export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Unable to connect to AfyaConnect Supabase services: VITE_SUPABASE_URL (must be a valid HTTP/HTTPS URL) and VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY) are not validly configured.'
    );
  }
  return supabase;
}

/**
 * Supabase Connection Status Diagnostic
 */
export async function testSupabaseConnection(): Promise<{
  connected: boolean;
  endpoint: string;
  latency_ms: number;
  error?: string;
}> {
  await hydrateSupabaseFromServerConfig();
  if (!supabase) {
    return {
      connected: false,
      endpoint: runtimeUrl || 'NOT_CONFIGURED',
      latency_ms: 0,
      error: runtimeUrl && !isValidHttpUrl(runtimeUrl)
        ? 'Invalid or placeholder Supabase URL configuration: must be a real HTTP or HTTPS URL.'
        : 'Supabase environment variables are missing or placeholders.',
    };
  }
  const startTime = Date.now();
  try {
    const { error } = await supabase.auth.getSession();
    const latency_ms = Date.now() - startTime;
    return {
      connected: !error,
      endpoint: runtimeUrl,
      latency_ms,
      error: error?.message,
    };
  } catch (err: any) {
    return {
      connected: false,
      endpoint: runtimeUrl,
      latency_ms: Date.now() - startTime,
      error: err.message || 'Failed to connect to Supabase cluster',
    };
  }
}
