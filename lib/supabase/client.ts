import { createBrowserClient } from '@supabase/ssr';

/**
 * Supabase Browser Client initialized for AfyaConnect
 * Reads URL and publishable/anon keys strictly from environment variables.
 */
export function createClient() {
  const supabaseUrl =
    (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_SUPABASE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.VITE_SUPABASE_URL) ||
    '';

  const supabasePublishableKey =
    (typeof process !== 'undefined' &&
      (process.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY)) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.VITE_SUPABASE_PUBLISHABLE_KEY) ||
    (typeof import.meta !== 'undefined' && (import.meta.env as any)?.VITE_SUPABASE_ANON_KEY) ||
    '';

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('Supabase browser environment variables are not configured.');
  }

  return createBrowserClient(supabaseUrl, supabasePublishableKey);
}

export default createClient;
