/**
 * AfyaConnect Supabase Client Service
 * Initialises Supabase JS client exclusively from environment configuration
 * across Vite client and Node server contexts. No hardcoded credentials.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ||
  ''
).trim();

const SUPABASE_PUBLISHABLE_KEY = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && (process.env?.SUPABASE_PUBLISHABLE_KEY || process.env?.SUPABASE_ANON_KEY)) ||
  ''
).trim();

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSupabaseConfigured(): boolean {
  return isValidHttpUrl(SUPABASE_URL) && Boolean(SUPABASE_PUBLISHABLE_KEY);
}

function initSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  try {
    return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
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
 * Singleton Supabase Client Instance (null when env vars are missing or invalid)
 */
export const supabase: SupabaseClient | null = initSupabaseClient();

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
  if (!supabase) {
    return {
      connected: false,
      endpoint: SUPABASE_URL || 'NOT_CONFIGURED',
      latency_ms: 0,
      error: SUPABASE_URL && !isValidHttpUrl(SUPABASE_URL)
        ? 'Invalid Supabase URL configuration: must be a valid HTTP or HTTPS URL.'
        : 'Supabase environment variables are not configured.',
    };
  }
  const startTime = Date.now();
  try {
    const { error } = await supabase.auth.getSession();
    const latency_ms = Date.now() - startTime;
    return {
      connected: !error,
      endpoint: SUPABASE_URL,
      latency_ms,
      error: error?.message,
    };
  } catch (err: any) {
    return {
      connected: false,
      endpoint: SUPABASE_URL,
      latency_ms: Date.now() - startTime,
      error: err.message || 'Failed to connect to Supabase cluster',
    };
  }
}
