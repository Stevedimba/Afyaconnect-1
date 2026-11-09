import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase Browser Client initialized for AfyaConnect
 * Compatible with Supabase Next.js / Vite Library blocks
 */
export function createClient() {
  const supabaseUrl =
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.VITE_SUPABASE_URL) ||
    'https://xoylofgflkdffluabkqu.supabase.co';

  const supabasePublishableKey =
    (typeof process !== 'undefined' && (process.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY)) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.VITE_SUPABASE_PUBLISHABLE_KEY) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.VITE_SUPABASE_ANON_KEY) ||
    'sb_publishable_IXOUdLLZpxeBEBlwkavqpA_QVXL31kv';

  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}

export default createClient;
