/**
 * AfyaConnect Supabase Client Service
 * Initialises Supabase JS client exclusively from environment configuration
 * across Vite client and Node server contexts. No hardcoded credentials.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ||
  '';

const SUPABASE_PUBLISHABLE_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && (process.env?.SUPABASE_PUBLISHABLE_KEY || process.env?.SUPABASE_ANON_KEY)) ||
  '';

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}

/**
 * Singleton Supabase Client Instance (null when env vars are not configured)
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/**
 * Helper to obtain the configured Supabase client
 */
export function getSupabaseClient(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Unable to connect to AfyaConnect Supabase services: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY) are not configured.'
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
      error: 'Supabase environment variables are not configured.',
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
