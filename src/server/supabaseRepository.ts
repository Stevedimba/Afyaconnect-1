/**
 * AfyaConnect Server-Side Supabase Repository
 *
 * Uses strictly server-side environment variables (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`).
 * Never exposes service role credentials to client bundles and never returns synthetic/mock fallback data.
 * Detects missing remote schema tables (PGRST205) cleanly for explicit diagnostics.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type CoreClinicalTable =
  | 'pharmacies'
  | 'patients'
  | 'medications'
  | 'inventory'
  | 'prescriptions'
  | 'purchase_orders'
  | 'consultations';

export interface SupabaseSchemaProbe {
  configured: boolean;
  url_host: string;
  reachable: boolean;
  ready_tables: CoreClinicalTable[];
  missing_tables: CoreClinicalTable[];
  error?: string;
}

const CORE_TABLES: CoreClinicalTable[] = [
  'pharmacies',
  'patients',
  'medications',
  'inventory',
  'prescriptions',
  'purchase_orders',
  'consultations',
];

export class SupabaseServerRepository {
  private client: SupabaseClient | null = null;

  private isValidHttpUrl(value?: string): boolean {
    if (!value) return false;
    try {
      const parsed = new URL(value.trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  public isConfigured(): boolean {
    const url = process.env.SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    return Boolean(this.isValidHttpUrl(url) && serviceKey && !serviceKey.includes('...'));
  }

  public getConfiguredHost(): string {
    const url = process.env.SUPABASE_URL?.trim();
    if (!url) return 'not_configured';
    try {
      return new URL(url).hostname;
    } catch {
      return 'invalid_url';
    }
  }

  public getAdminClient(): SupabaseClient | null {
    if (!this.isConfigured()) return null;
    if (!this.client) {
      try {
        this.client = createClient(
          (process.env.SUPABASE_URL as string).trim(),
          (process.env.SUPABASE_SERVICE_ROLE_KEY as string).trim(),
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
            },
          }
        );
      } catch {
        return null;
      }
    }
    return this.client;
  }

  public async probeCoreTables(): Promise<SupabaseSchemaProbe> {
    const configured = this.isConfigured();
    const url_host = this.getConfiguredHost();

    if (!configured) {
      return {
        configured: false,
        url_host,
        reachable: false,
        ready_tables: [],
        missing_tables: [...CORE_TABLES],
        error: 'SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not configured in server runtime environment.',
      };
    }

    const client = this.getAdminClient();
    if (!client) {
      return {
        configured: false,
        url_host,
        reachable: false,
        ready_tables: [],
        missing_tables: [...CORE_TABLES],
        error: 'Unable to initialize Supabase service client.',
      };
    }

    const ready_tables: CoreClinicalTable[] = [];
    const missing_tables: CoreClinicalTable[] = [];
    let lastError: string | undefined;

    for (const table of CORE_TABLES) {
      try {
        const { error } = await client.from(table).select('id').limit(1);
        if (!error) {
          ready_tables.push(table);
        } else if (error.code === 'PGRST205' || error.message?.includes('Could not find the table')) {
          missing_tables.push(table);
          lastError = `Missing table public.${table} (${error.code || 'PGRST205'})`;
        } else {
          missing_tables.push(table);
          lastError = error.message;
        }
      } catch (err: any) {
        return {
          configured: true,
          url_host,
          reachable: false,
          ready_tables,
          missing_tables: CORE_TABLES.filter((t) => !ready_tables.includes(t)),
          error: err?.message || 'Unable to reach Supabase cluster.',
        };
      }
    }

    return {
      configured: true,
      url_host,
      reachable: true,
      ready_tables,
      missing_tables,
      error: missing_tables.length > 0 ? lastError : undefined,
    };
  }

  public async selectByFacility<T = Record<string, any>>(
    table: CoreClinicalTable,
    facilityId?: string
  ): Promise<{ data: T[]; error: string | null; missingTable?: boolean }> {
    const client = this.getAdminClient();
    if (!client) {
      return { data: [], error: 'Supabase server credentials are not configured.' };
    }
    try {
      let query = client.from(table).select('*');
      if (facilityId) {
        query = query.eq('facility_id', facilityId);
      }
      const { data, error } = await query;
      if (error) {
        const missingTable = error.code === 'PGRST205' || Boolean(error.message?.includes('Could not find the table'));
        return { data: [], error: error.message, missingTable };
      }
      return { data: (data || []) as T[], error: null };
    } catch (err: any) {
      return { data: [], error: err?.message || 'Supabase query failed.' };
    }
  }

  public async upsertRecord(
    table: CoreClinicalTable,
    record: Record<string, any>
  ): Promise<{ ok: boolean; error?: string; missingTable?: boolean }> {
    const client = this.getAdminClient();
    if (!client) {
      return { ok: false, error: 'Supabase server credentials are not configured.' };
    }
    try {
      const { error } = await client.from(table).upsert(record, { onConflict: 'id' });
      if (error) {
        const missingTable = error.code === 'PGRST205' || Boolean(error.message?.includes('Could not find the table'));
        return { ok: false, error: error.message, missingTable };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Supabase upsert failed.' };
    }
  }
}

export const supabaseRepository = new SupabaseServerRepository();
