/**
 * AfyaConnect Server-Side Supabase Repository
 *
 * Uses strictly server-side environment variables (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`,
 * or configured Supabase URL/key when service role is absent for public/read checks).
 * Never exposes service role credentials to client bundles and never returns synthetic/mock fallback data.
 * Detects missing remote schema tables (PGRST205) cleanly for explicit diagnostics.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { PharmacyTenant, SubscriptionPlan, TenantStatus } from '../types/index.ts';

export type CoreClinicalTable =
  | 'facilities'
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
  'facilities',
  'pharmacies',
  'patients',
  'medications',
  'inventory',
  'prescriptions',
  'purchase_orders',
  'consultations',
];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuidString(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function mapSupabaseFacilityRowToTenant(row: Record<string, any>): PharmacyTenant {
  const now = new Date().toISOString();
  const status = (row.status || 'pending_approval') as TenantStatus;
  const approvalStatus = (
    row.approval_status ||
    (status === 'active' ? 'approved' : 'pending_approval')
  ) as 'pending_approval' | 'approved' | 'rejected';

  const facilityType =
    row.facility_type === 'professional_centre' ||
    String(row.facility_code || '').toUpperCase().startsWith('AFPC-')
      ? 'professional_centre'
      : 'pharmacy';

  const consultationConfig =
    row.consultation_config && typeof row.consultation_config === 'object'
      ? row.consultation_config
      : undefined;

  const storedComms =
    consultationConfig && typeof (consultationConfig as any).communications === 'object'
      ? (consultationConfig as any).communications
      : undefined;

  return {
    id: String(row.id),
    pharmacy_code: String(row.facility_code || row.pharmacy_code || ''),
    facility_type: facilityType,
    practice_mode: row.practice_mode || undefined,
    licensing_body: row.licensing_body || undefined,
    name: String(row.name || 'Unnamed Facility'),
    registration_number: String(row.registration_number || ''),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    county: String(row.county || 'Nairobi County'),
    sub_county: row.sub_county || undefined,
    address: String(row.address || ''),
    latitude: typeof row.latitude === 'number' ? row.latitude : undefined,
    longitude: typeof row.longitude === 'number' ? row.longitude : undefined,
    operating_hours: row.operating_hours || undefined,
    status,
    approval_status: approvalStatus,
    subscription_plan: (row.subscription_plan || 'standard') as SubscriptionPlan,
    communication_profile_type: 'PHARMACY_STANDARD',
    communications: storedComms || {
      voice_enabled: false,
      did_number: String(row.phone || ''),
      did_provider: 'RP Digital Phone',
      voice_mode: 'shared',
      sms_enabled: true,
      sms_mode: 'shared',
      sms_sender: 'AFYACONNECT',
      whatsapp_enabled: false,
      whatsapp_number: '',
      whatsapp_mode: 'shared',
      status: status === 'active' ? 'active' : 'disabled',
      usage: {
        sms_count: 0,
        whatsapp_count: 0,
        voice_minutes: 0,
        calls_count: 0,
        failed_count: 0,
      },
    },
    branches: Array.isArray(row.branches) ? row.branches : [],
    consultation_config: consultationConfig,
    created_at: row.created_at || now,
    updated_at: row.updated_at || row.created_at || now,
  };
}

export function mapTenantToSupabaseFacilityRow(
  tenant: Partial<PharmacyTenant> & Record<string, any>
): Record<string, any> {
  const row: Record<string, any> = {
    facility_code: tenant.pharmacy_code || tenant.facility_code,
    facility_type: tenant.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    practice_mode:
      tenant.facility_type === 'professional_centre'
        ? tenant.practice_mode || 'multi_professional'
        : null,
    name: tenant.name,
    registration_number: tenant.registration_number || null,
    licensing_body: tenant.licensing_body || null,
    phone: tenant.phone || '',
    email: tenant.email || '',
    county: tenant.county || 'Nairobi County',
    sub_county: tenant.sub_county || null,
    address: tenant.address || '',
    latitude: typeof tenant.latitude === 'number' ? tenant.latitude : null,
    longitude: typeof tenant.longitude === 'number' ? tenant.longitude : null,
    operating_hours: tenant.operating_hours || 'Mon-Sat 08:00-18:00',
    status: tenant.status || 'pending_approval',
    approval_status:
      tenant.approval_status ||
      (tenant.status === 'active' ? 'approved' : 'pending_approval'),
    subscription_plan: tenant.subscription_plan || 'standard',
    consultation_config: tenant.consultation_config || {},
    updated_at: tenant.updated_at || new Date().toISOString(),
  };

  if (isUuidString(tenant.id)) {
    row.id = String(tenant.id).trim();
  }
  if (tenant.created_at) {
    row.created_at = tenant.created_at;
  }
  return row;
}

export class SupabaseServerRepository {
  private client: SupabaseClient | null = null;
  private cachedClientKey: string = '';

  private isValidHttpUrl(value?: string): boolean {
    if (!value) return false;
    try {
      const parsed = new URL(value.trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

 private getEnv(name: string): string {
    try {
      const v = (globalThis as any)?.process?.env?.[name];
      if (v) return String(v);
    } catch {}
    try {
      const m = (import.meta as any)?.env?.[name];
      if (m) return String(m);
    } catch {}
    return '';
  }

  private resolveUrl(): string {
    return (
      this.getEnv('SUPABASE_URL') ||
      this.getEnv('VITE_SUPABASE_URL') ||
      this.getEnv('NEXT_PUBLIC_SUPABASE_URL') ||
      ''
    ).trim();
  }

  private resolveKey(): { key: string; isServiceRole: boolean } {
    const serviceKey = this.getEnv('SUPABASE_SERVICE_ROLE_KEY').trim();
    if (serviceKey && !serviceKey.includes('...')) {
      return { key: serviceKey, isServiceRole: true };
    }
    const fallbackKey = (
      this.getEnv('SUPABASE_ANON_KEY') ||
      this.getEnv('SUPABASE_PUBLISHABLE_KEY') ||
      this.getEnv('VITE_SUPABASE_ANON_KEY') ||
      this.getEnv('VITE_SUPABASE_PUBLISHABLE_KEY') ||
      this.getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') ||
      this.getEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') ||
      ''
    ).trim();
    return { key: fallbackKey, isServiceRole: false };
  }
  public isConfigured(): boolean {
    const url = this.resolveUrl();
    const { key } = this.resolveKey();
    return Boolean(this.isValidHttpUrl(url) && key);
  }

  public hasServiceRole(): boolean {
    return Boolean(this.isValidHttpUrl(this.resolveUrl()) && this.resolveKey().isServiceRole);
  }

  public getConfiguredHost(): string {
    const url = this.resolveUrl();
    if (!url) return 'not_configured';
    try {
      return new URL(url).hostname;
    } catch {
      return 'invalid_url';
    }
  }

  public getAdminClient(): SupabaseClient | null {
    const url = this.resolveUrl();
    const { key } = this.resolveKey();
    if (!this.isValidHttpUrl(url) || !key) return null;
    const composite = `${url}::${key}`;
    if (!this.client || this.cachedClientKey !== composite) {
      try {
        this.client = createClient(url, key, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        });
        this.cachedClientKey = composite;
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
        error: 'SUPABASE_URL or Supabase API key is not configured in server runtime environment.',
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

  /**
   * Read facilities exclusively from Supabase public.facilities via SELECT.
   * Never returns hardcoded, mock, or local JSON fallback data.
   */
  public async selectFacilities(): Promise<{
    data: PharmacyTenant[];
    error: string | null;
    notConfigured?: boolean;
    missingTable?: boolean;
  }> {
    if (!this.isConfigured()) {
      return {
        data: [],
        error: 'SUPABASE_URL or Supabase key is not configured in server environment.',
        notConfigured: true,
      };
    }
    const client = this.getAdminClient();
    if (!client) {
      return {
        data: [],
        error: 'Unable to initialize Supabase client.',
        notConfigured: true,
      };
    }
    try {
      const { data, error } = await client
        .from('facilities')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        const missingTable =
          error.code === 'PGRST205' ||
          Boolean(error.message?.includes('Could not find the table'));
        return { data: [], error: error.message, missingTable };
      }

      const mapped = (data || []).map((row) => mapSupabaseFacilityRowToTenant(row));
      return { data: mapped, error: null };
    } catch (err: any) {
      return {
        data: [],
        error: err?.message || 'Failed to query public.facilities from Supabase.',
      };
    }
  }

  public async selectFacilityById(idOrCode: string): Promise<{
    data: PharmacyTenant | null;
    error: string | null;
    notConfigured?: boolean;
  }> {
    if (!this.isConfigured()) {
      return {
        data: null,
        error: 'SUPABASE_URL or Supabase key is not configured in server environment.',
        notConfigured: true,
      };
    }
    const client = this.getAdminClient();
    if (!client) {
      return { data: null, error: 'Unable to initialize Supabase client.', notConfigured: true };
    }
    const target = String(idOrCode || '').trim();
    if (!target) return { data: null, error: null };

    try {
      const query = isUuidString(target)
        ? client.from('facilities').select('*').eq('id', target).maybeSingle()
        : client.from('facilities').select('*').eq('facility_code', target).maybeSingle();

      const { data, error } = await query;
      if (error) {
        return { data: null, error: error.message };
      }
      return {
        data: data ? mapSupabaseFacilityRowToTenant(data) : null,
        error: null,
      };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Supabase facility lookup failed.' };
    }
  }

  public async upsertFacility(
    tenant: Partial<PharmacyTenant> & Record<string, any>
  ): Promise<{ ok: boolean; data?: PharmacyTenant; error?: string; notConfigured?: boolean }> {
    const client = this.getAdminClient();
    if (!client) {
      return {
        ok: false,
        error: 'Supabase server credentials are not configured.',
        notConfigured: true,
      };
    }
    try {
      const row = mapTenantToSupabaseFacilityRow(tenant);
      const { data, error } = await client
        .from('facilities')
        .upsert(row, { onConflict: 'facility_code' })
        .select('*')
        .single();

      if (error) {
        return { ok: false, error: error.message };
      }
      return {
        ok: true,
        data: data ? mapSupabaseFacilityRowToTenant(data) : undefined,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to persist facility to Supabase.' };
    }
  }

  public async updateFacilityFields(
    idOrCode: string,
    facilityCode: string | undefined,
    updates: Record<string, any>
  ): Promise<{ ok: boolean; error?: string }> {
    const client = this.getAdminClient();
    if (!client) {
      return { ok: false, error: 'Supabase server credentials are not configured.' };
    }
    try {
      const payload = {
        ...updates,
        updated_at: new Date().toISOString(),
      };
      let query = client.from('facilities').update(payload);
      if (isUuidString(idOrCode)) {
        query = query.eq('id', idOrCode.trim());
      } else if (facilityCode) {
        query = query.eq('facility_code', facilityCode.trim());
      } else {
        query = query.eq('facility_code', String(idOrCode).trim());
      }
      const { error } = await query;
      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to update facility in Supabase.' };
    }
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
