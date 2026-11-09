/**
 * AfyaConnect Supabase Client Service
 * Initialises Supabase JS client for multi-tenant authentication, realtime events,
 * and secure document storage across Vite client and Node server contexts.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Resolves Supabase credentials from Vite (import.meta.env), Next/generic env, or verified project defaults
const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ||
  'https://xoylofgflkdffluabkqu.supabase.co';

const SUPABASE_PUBLISHABLE_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
  (typeof process !== 'undefined' && (process.env?.SUPABASE_PUBLISHABLE_KEY || process.env?.SUPABASE_ANON_KEY)) ||
  'sb_publishable_IXOUdLLZpxeBEBlwkavqpA_QVXL31kv';

/**
 * Singleton Supabase Client Instance
 */
export const supabase: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

/**
 * Helper to obtain the configured Supabase client
 */
export function getSupabaseClient(): SupabaseClient {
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
  const startTime = Date.now();
  try {
    // Ping public auth session endpoint or health check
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
