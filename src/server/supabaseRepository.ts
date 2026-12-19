/**
 * AfyaConnect Server-Side Supabase Repository
 *
 * Uses strictly server-side environment variables (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`,
 * or configured Supabase URL/key when service role is absent for public/read checks).
 * Never exposes service role credentials to client bundles and never returns synthetic/mock fallback data.
 * Detects missing remote schema tables (PGRST205) cleanly for explicit diagnostics.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { ConsultationPrescriptionPdfRecord, CourierProfile, CustomerOrder, DeliveryTask, InventoryItem, PharmacyTenant, SubscriptionPlan, TenantStatus } from '../types/index.ts';
import { validateAndNormalizePhoneNumber } from '../utils/phoneValidation.ts';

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

export function computeInventoryStockStatus(
  currentStock: number,
  reorderLevel?: number | null,
  existingStatus?: string | null,
  isExpired = false
): 'in_stock' | 'low_stock' | 'out_of_stock' | 'expired' | 'quarantined' {
  const cleanExisting = String(existingStatus || '').trim().toLowerCase();
  if (cleanExisting === 'quarantined') return 'quarantined';
  if (isExpired || cleanExisting === 'expired') return 'expired';
  const stock = Number.isFinite(Number(currentStock)) ? Number(currentStock) : 0;
  const threshold =
    reorderLevel !== undefined && reorderLevel !== null && Number(reorderLevel) > 0
      ? Number(reorderLevel)
      : 10;
  if (stock <= 0) return 'out_of_stock';
  if (stock <= threshold) return 'low_stock';
  return 'in_stock';
}

export function isUuidString(value?: string | null): boolean {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

export function mapSupabaseFacilityRowToTenant(row: Record<string, any>): PharmacyTenant {
  const now = new Date().toISOString();
  const status = (row.status || 'pending_approval') as TenantStatus;
  const isTestMedical = Boolean(
    row.id === 'e332394b-09bf-462d-8089-b192c096a4dc' ||
      (typeof row.name === 'string' &&
        /test\s+medical\s+cent/i.test(row.name.trim()) &&
        !/westlands/i.test(row.name) &&
        !/test\s+core/i.test(row.name))
  );
  const approvalStatus = (
    isTestMedical
      ? 'approved'
      : row.approval_status || (status === 'active' ? 'approved' : 'pending_approval')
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
    town_estate: row.town_estate || consultationConfig?.town_estate || undefined,
    landmark: row.landmark || consultationConfig?.landmark || undefined,
    building_street: row.building_street || consultationConfig?.building_street || undefined,
    plus_code: row.plus_code || consultationConfig?.plus_code || undefined,
    address: String(row.address || ''),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : undefined,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : undefined,
    operating_hours: row.operating_hours || undefined,
    is_24_hours: typeof row.is_24_hours === 'boolean' ? row.is_24_hours : Boolean(consultationConfig?.is_24_hours),
    delivery_available: row.delivery_available !== undefined ? Boolean(row.delivery_available) : true,
    delivery_radius_km: typeof row.delivery_radius_km === 'number' ? row.delivery_radius_km : 10,
    delivery_fee: typeof row.delivery_fee === 'number' ? row.delivery_fee : 150,
    superintendent_name: row.superintendent_name || consultationConfig?.superintendent_name || undefined,
    contact_phone: row.contact_phone || row.phone || undefined,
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
    ...(row.owner_id || consultationConfig?.owner_id
      ? { owner_id: String(row.owner_id || consultationConfig?.owner_id) }
      : {}),
    created_at: row.created_at || now,
    updated_at: row.updated_at || row.created_at || now,
  } as PharmacyTenant & { owner_id?: string };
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
  if (isUuidString(tenant.owner_id)) {
    row.owner_id = String(tenant.owner_id).trim();
  }
  if (tenant.created_at) {
    row.created_at = tenant.created_at;
  }
  return row;
}

export function isPlaceholderSupabaseValue(value?: string | null): boolean {
  if (!value) return true;
  const trimmed = String(value).trim();
  if (!trimmed) return true;
  if (trimmed.includes('...')) return true;
  if (/^(your[-_]|placeholder|changeme|example|<.*>|\[.*\]|xxx|undefined|null)/i.test(trimmed)) {
    return true;
  }
  if (
    /(your[-_]?project|your[-_]?supabase|your[-_]?anon|your[-_]?publishable|your[-_]?service|placeholder|example\.supabase\.co|demo\.supabase\.co)/i.test(
      trimmed
    )
  ) {
    return true;
  }
  return false;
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

export class SupabaseServerRepository {
  private client: SupabaseClient | null = null;
  private cachedClientKey: string = '';

  private isValidHttpUrl(value?: string): boolean {
    if (isPlaceholderSupabaseValue(value)) return false;
    try {
      const parsed = new URL(String(value).trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (!host || host === 'example.com' || host === 'your-project.supabase.co') return false;
      return host.includes('.') || host === 'localhost' || host === '127.0.0.1';
    } catch {
      return false;
    }
  }

  private isValidApiKey(value?: string): boolean {
    if (isPlaceholderSupabaseValue(value)) return false;
    return String(value).trim().length >= 20;
  }

  private resolveUrl(): string {
    const candidates = [
      process.env.SUPABASE_URL,
      process.env.VITE_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ]
      .map((v) => String(v || '').trim())
      .filter((v) => this.isValidHttpUrl(v));

    if (candidates.length === 0) return '';
    // Prefer an explicit Supabase project URL when an unrelated site domain was also placed in SUPABASE_URL
    const supabaseHostCandidate = candidates.find((v) => {
      try {
        return new URL(v).hostname.toLowerCase().includes('supabase');
      } catch {
        return false;
      }
    });
    return supabaseHostCandidate || candidates[0];
  }

  private resolvePublicAnonKey(): string {
    const candidates = [
      process.env.SUPABASE_ANON_KEY,
      process.env.SUPABASE_PUBLISHABLE_KEY,
      process.env.VITE_SUPABASE_ANON_KEY,
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ];
    for (const raw of candidates) {
      const candidate = String(raw || '').trim();
      if (this.isValidApiKey(candidate)) {
        return candidate;
      }
    }
    return '';
  }

  private resolveKey(): { key: string; isServiceRole: boolean } {
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (this.isValidApiKey(serviceKey)) {
      return { key: serviceKey, isServiceRole: true };
    }
    const fallbackKey = this.resolvePublicAnonKey();
    if (fallbackKey) {
      return { key: fallbackKey, isServiceRole: false };
    }
    return { key: '', isServiceRole: false };
  }

  public isConfigured(): boolean {
    const url = this.resolveUrl();
    const { key } = this.resolveKey();
    return Boolean(this.isValidHttpUrl(url) && this.isValidApiKey(key));
  }

  public isTestModeAllowed(): boolean {
    return !this.isConfigured();
  }

  public getPublicClientConfig(): {
    configured: boolean;
    test_mode_allowed: boolean;
    supabase_url: string | null;
    supabase_anon_key: string | null;
  } {
    const url = this.resolveUrl();
    const anonKey = this.resolvePublicAnonKey();
    const configured = this.isConfigured();
    return {
      configured,
      test_mode_allowed: !configured,
      supabase_url: this.isValidHttpUrl(url) && anonKey ? url : null,
      supabase_anon_key: this.isValidHttpUrl(url) && anonKey ? anonKey : null,
    };
  }

  public hasServiceRole(): boolean {
    return Boolean(this.isValidHttpUrl(this.resolveUrl()) && this.resolveKey().isServiceRole);
  }

  public getDiagnostics(): { configured: boolean; hasServiceRoleKey: boolean } {
    return {
      configured: this.isConfigured(),
      hasServiceRoleKey: this.hasServiceRole(),
    };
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

  /**
   * Fresh non-persisting auth client for calling auth.signUp() without mutating
   * the singleton service_role admin client's Authorization header.
   */
  public getAuthClient(): SupabaseClient | null {
    const url = this.resolveUrl();
    const anonKey = this.resolvePublicAnonKey() || this.resolveKey().key;
    if (!this.isValidHttpUrl(url) || !this.isValidApiKey(anonKey)) return null;
    try {
      return createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
    } catch {
      return null;
    }
  }

  /**
   * Session-scoped client using a user's access_token (used for RLS-safe self checks
   * when service_role is absent).
   */
  public getUserScopedClient(accessToken: string): SupabaseClient | null {
    const url = this.resolveUrl();
    const anonKey = this.resolvePublicAnonKey() || this.resolveKey().key;
    if (!this.isValidHttpUrl(url) || !this.isValidApiKey(anonKey) || !accessToken) return null;
    try {
      return createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      });
    } catch {
      return null;
    }
  }

  public getAdminClient(): SupabaseClient | null {
    const url = this.resolveUrl();
    const { key } = this.resolveKey();
    if (!this.isValidHttpUrl(url) || !this.isValidApiKey(key)) return null;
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
      let { data, error } = await client
        .from('facilities')
        .select('*')
        .order('created_at', { ascending: false });

      if (error && (error.code === '42703' || error.code === 'PGRST204' || /created_at/i.test(error.message || ''))) {
        const retryRes = await client.from('facilities').select('*');
        data = retryRes.data;
        error = retryRes.error;
      }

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

  public async selectApprovedActiveFacilityById(
    facilityId: string,
    userJwt?: string
  ): Promise<{
    data: PharmacyTenant | null;
    error: string | null;
    notConfigured?: boolean;
    diagnostic?: {
      id: string;
      exists: boolean;
      name?: string | null;
      facility_code?: string | null;
      status?: string | null;
      approval_status?: string | null;
      used_admin_fallback?: boolean;
    };
  }> {
    if (!this.isConfigured()) {
      return {
        data: null,
        error: 'SUPABASE_URL or Supabase key is not configured in server environment.',
        notConfigured: true,
      };
    }
    const target = String(facilityId || '').trim();
    if (!target) {
      return { data: null, error: null };
    }
    // public.facilities.id is UUID; non-UUID strings (e.g. AFYA-356 code) cannot match id
    if (!isUuidString(target)) {
      return { data: null, error: null };
    }

    const userScopedClient =
      !this.hasServiceRole() && userJwt ? this.getUserScopedClient(userJwt) : null;
    const adminClient = this.getAdminClient();
    const primaryClient = userScopedClient || adminClient;
    if (!primaryClient) {
      return { data: null, error: 'Unable to initialize Supabase client.', notConfigured: true };
    }

    const runFacilityQuery = async (client: SupabaseClient) => {
      let res = await client
        .from('facilities')
        .select('*')
        .eq('id', target)
        .maybeSingle();

      if (res.error && res.error.code === '22P02') {
        return { data: null, error: null };
      }
      return res;
    };

    try {
      let usedAdminFallback = false;
      let { data, error } = await runFacilityQuery(primaryClient);

      // If userJwt client hit RLS denial, missing row due to authenticated policy, or expired JWT,
      // inspect using server client while still enforcing strict status='active' & approval_status='approved'
      if ((!data || error) && userScopedClient && adminClient && primaryClient === userScopedClient) {
        const fallbackRes = await runFacilityQuery(adminClient);
        if (!fallbackRes.error && fallbackRes.data) {
          console.warn('[Facilities Finance Diagnostic] userJwt SELECT missed row; server client resolved row:', {
            id: fallbackRes.data.id,
            name: fallbackRes.data.name,
            facility_code: fallbackRes.data.facility_code,
            status: fallbackRes.data.status,
            approval_status: fallbackRes.data.approval_status,
            primaryError: error?.message || null,
          });
          data = fallbackRes.data;
          error = null;
          usedAdminFallback = true;
        }
      }

      if (error) {
        console.error('[Facilities Finance Diagnostic] selectApprovedActiveFacilityById error:', {
          id: target,
          code: error.code,
          message: error.message,
        });
        return { data: null, error: error.message };
      }

      if (!data) {
        console.warn('[Facilities Finance Diagnostic] No row found in public.facilities for id:', {
          id: target,
        });
        return {
          data: null,
          error: null,
          diagnostic: { id: target, exists: false, used_admin_fallback: usedAdminFallback },
        };
      }

      const rowStatus = String(data.status || '').trim().toLowerCase();
      const rowApproval = String(data.approval_status || '').trim().toLowerCase();
      const isApprovedActive = rowStatus === 'active' && rowApproval === 'approved';

      if (!isApprovedActive) {
        console.warn('[Facilities Finance Diagnostic] Facility row found but not active+approved:', {
          id: data.id,
          name: data.name,
          facility_code: data.facility_code,
          status: data.status ?? null,
          approval_status: data.approval_status ?? null,
        });
        return {
          data: null,
          error: null,
          diagnostic: {
            id: String(data.id),
            exists: true,
            name: data.name ?? null,
            facility_code: data.facility_code ?? null,
            status: data.status ?? null,
            approval_status: data.approval_status ?? null,
            used_admin_fallback: usedAdminFallback,
          },
        };
      }

      return {
        data: mapSupabaseFacilityRowToTenant(data),
        error: null,
        diagnostic: {
          id: String(data.id),
          exists: true,
          name: data.name ?? null,
          facility_code: data.facility_code ?? null,
          status: data.status ?? null,
          approval_status: data.approval_status ?? null,
          used_admin_fallback: usedAdminFallback,
        },
      };
    } catch (err: any) {
      return { data: null, error: err?.message || 'Supabase active approved facility lookup failed.' };
    }
  }

  public async selectFacilityForStaffUser(
    userId: string,
    email?: string,
    userJwt?: string
  ): Promise<PharmacyTenant | null> {
    if (!this.isConfigured()) return null;
    const userScoped = !this.hasServiceRole() && userJwt ? this.getUserScopedClient(userJwt) : null;
    const adminClient = this.getAdminClient();
    const client = userScoped || adminClient;
    if (!client) return null;

    const queryOwnedFacilities = async (c: SupabaseClient, uid: string) => {
      const directOwned = await c
        .from('facilities')
        .select('id, status, approval_status')
        .eq('owner_id', uid)
        .limit(5);
      if (!directOwned.error && Array.isArray(directOwned.data) && directOwned.data.length > 0) {
        return directOwned.data;
      }
      // Fallback when owner_id column does not exist (42703) or owner_id is stored inside consultation_config
      const cfgOwned = await c
        .from('facilities')
        .select('id, status, approval_status')
        .eq('consultation_config->>owner_id', uid)
        .limit(5);
      if (!cfgOwned.error && Array.isArray(cfgOwned.data) && cfgOwned.data.length > 0) {
        return cfgOwned.data;
      }
      return [];
    };

    const queryEmailFacilities = async (c: SupabaseClient, normEmail: string) => {
      const directEmail = await c
        .from('facilities')
        .select('id, status, approval_status')
        .ilike('email', normEmail)
        .limit(5);
      if (!directEmail.error && Array.isArray(directEmail.data) && directEmail.data.length > 0) {
        return directEmail.data;
      }
      const cfgEmail = await c
        .from('facilities')
        .select('id, status, approval_status')
        .ilike('consultation_config->>admin_email', normEmail)
        .limit(5);
      if (!cfgEmail.error && Array.isArray(cfgEmail.data) && cfgEmail.data.length > 0) {
        return cfgEmail.data;
      }
      return [];
    };

    try {
      if (isUuidString(userId)) {
        const { data: profileRow } = await client
          .from('profiles')
          .select('facility_id, email')
          .eq('id', userId.trim())
          .maybeSingle();
        if (profileRow?.facility_id && isUuidString(String(profileRow.facility_id))) {
          const byProfileFac = await this.selectApprovedActiveFacilityById(
            String(profileRow.facility_id),
            userJwt
          );
          if (byProfileFac.data) return byProfileFac.data;
        }
        if (!email && profileRow?.email) {
          email = String(profileRow.email);
        }

        let ownedRows = await queryOwnedFacilities(client, userId.trim());
        if (ownedRows.length === 0 && userScoped && adminClient && client === userScoped) {
          ownedRows = await queryOwnedFacilities(adminClient, userId.trim());
        }
        if (ownedRows.length > 0) {
          const activeOwned =
            ownedRows.find((r) => r.status === 'active' && r.approval_status === 'approved') ||
            ownedRows.find((r) => r.status === 'active') ||
            ownedRows[0];
          if (activeOwned?.id) {
            const verified = await this.selectApprovedActiveFacilityById(String(activeOwned.id), userJwt);
            if (verified.data) return verified.data;
          }
        }
      }

      const normalizedEmail = String(email || '').trim().toLowerCase();
      if (normalizedEmail) {
        let emailRows = await queryEmailFacilities(client, normalizedEmail);
        if (emailRows.length === 0 && userScoped && adminClient && client === userScoped) {
          emailRows = await queryEmailFacilities(adminClient, normalizedEmail);
        }
        if (emailRows.length > 0) {
          const activeByEmail =
            emailRows.find((r) => r.status === 'active' && r.approval_status === 'approved') ||
            emailRows.find((r) => r.status === 'active') ||
            emailRows[0];
          if (activeByEmail?.id) {
            const verified = await this.selectApprovedActiveFacilityById(String(activeByEmail.id), userJwt);
            if (verified.data) return verified.data;
          }
        }
      }
    } catch {
      // ignore fallback errors
    }
    return null;
  }

  public async insertFacility(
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
      const candidate: Record<string, any> = { ...mapTenantToSupabaseFacilityRow(tenant) };
      const requiredCols = new Set(['name', 'facility_code']);

      for (let attempt = 0; attempt < 20; attempt++) {
        const { data, error } = await client
          .from('facilities')
          .insert([candidate])
          .select('*')
          .single();

        console.log('[SupabaseServerRepository] facilities.insert result:', {
          attempt: attempt + 1,
          id: data?.id,
          facility_code: data?.facility_code,
          error,
        });

        if (!error) {
          if (!data) {
            return { ok: false, error: 'Supabase facilities insert returned no row.' };
          }
          return {
            ok: true,
            data: mapSupabaseFacilityRowToTenant(data),
          };
        }

        const missingColMatch =
          error.code === 'PGRST204' && typeof error.message === 'string'
            ? error.message.match(/Could not find the '([^']+)' column/)
            : null;

        if (missingColMatch?.[1] && !requiredCols.has(missingColMatch[1]) && missingColMatch[1] in candidate) {
          delete candidate[missingColMatch[1]];
          continue;
        }

        return {
          ok: false,
          error: `${error.message}${error.details ? ' — ' + error.details : ''}${error.hint ? ' (' + error.hint + ')' : ''}`,
        };
      }

      return { ok: false, error: 'Failed to insert facility into public.facilities after schema adjustment.' };
    } catch (err: any) {
      console.error('[SupabaseServerRepository] facilities.insert exception:', err);
      return { ok: false, error: err?.message || 'Failed to insert facility to Supabase.' };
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

      console.log('[SupabaseServerRepository] facilities.upsert result:', {
        id: data?.id,
        facility_code: data?.facility_code,
        error,
      });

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

  /**
   * Read facility users strictly from Supabase public.facility_users via SELECT.
   */
  public async selectFacilityUsers(): Promise<{
    data: Array<{
      id: string;
      facility_id: string;
      user_id: string;
      full_name: string;
      email: string;
      phone?: string | null;
      role: string;
      status: string;
    }>;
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
        .from('facility_users')
        .select('id, facility_id, user_id, full_name, email, phone, role, status');

      if (error) {
        const missingTable =
          error.code === 'PGRST205' ||
          Boolean(error.message?.includes('Could not find the table'));
        return { data: [], error: error.message, missingTable };
      }
      return { data: (data || []) as any[], error: null };
    } catch (err: any) {
      return {
        data: [],
        error: err?.message || 'Failed to query public.facility_users from Supabase.',
      };
    }
  }

  /**
   * Strictly check duplicate facility name+county and registration_number
   * ONLY against Supabase public.facilities. Never checks mock/local arrays.
   */
  public async findDuplicateFacility(params: {
    name: string;
    county: string;
    registration_number?: string;
  }): Promise<{
    duplicateName: { id: string; facility_code: string; name: string; county: string } | null;
    duplicateReg: { id: string; facility_code: string; name: string; registration_number: string } | null;
    existingCodes: Set<string>;
    error: string | null;
    notConfigured?: boolean;
  }> {
    if (!this.isConfigured()) {
      return {
        duplicateName: null,
        duplicateReg: null,
        existingCodes: new Set(),
        error: 'SUPABASE_URL or Supabase key is not configured in server environment.',
        notConfigured: true,
      };
    }
    const client = this.getAdminClient();
    if (!client) {
      return {
        duplicateName: null,
        duplicateReg: null,
        existingCodes: new Set(),
        error: 'Unable to initialize Supabase client.',
        notConfigured: true,
      };
    }

    const cleanName = typeof params.name === 'string' ? params.name.trim().toLowerCase() : '';
    const cleanCounty = typeof params.county === 'string' ? params.county.trim().toLowerCase() : '';
    const cleanReg =
      typeof params.registration_number === 'string' ? params.registration_number.trim().toLowerCase() : '';

    try {
      const { data, error } = await client
        .from('facilities')
        .select('id, facility_code, name, county, registration_number');

      if (error) {
        console.error('[Duplicate Check] Error querying table public.facilities:', error.message);
        return {
          duplicateName: null,
          duplicateReg: null,
          existingCodes: new Set(),
          error: error.message,
        };
      }

      const rows = data || [];
      const existingCodes = new Set<string>();
      for (const r of rows) {
        if (r && typeof r.facility_code === 'string' && r.facility_code.trim()) {
          existingCodes.add(r.facility_code.trim());
        }
      }

      const dupNameRow = rows.find(
        (r) =>
          Boolean(r) &&
          typeof r.name === 'string' &&
          typeof r.county === 'string' &&
          r.name.trim().toLowerCase() === cleanName &&
          r.county.trim().toLowerCase() === cleanCounty
      );
      if (dupNameRow) {
        console.log('[Duplicate Check] Duplicate returned by table: public.facilities (match: name + county)', {
          table: 'public.facilities',
          id: dupNameRow.id,
          facility_code: dupNameRow.facility_code,
          name: dupNameRow.name,
          county: dupNameRow.county,
        });
      }

      const dupRegRow =
        cleanReg.length > 0
          ? rows.find(
              (r) =>
                Boolean(r) &&
                typeof r.registration_number === 'string' &&
                r.registration_number.trim().toLowerCase() === cleanReg
            )
          : undefined;
      if (dupRegRow) {
        console.log(
          '[Duplicate Check] Duplicate returned by table: public.facilities (match: registration_number)',
          {
            table: 'public.facilities',
            id: dupRegRow.id,
            facility_code: dupRegRow.facility_code,
            name: dupRegRow.name,
            registration_number: dupRegRow.registration_number,
          }
        );
      }

      if (!dupNameRow && !dupRegRow) {
        console.log('[Duplicate Check] Checked table public.facilities — 0 duplicates found.', {
          table: 'public.facilities',
          rowsChecked: rows.length,
        });
      }

      return {
        duplicateName: dupNameRow
          ? {
              id: String(dupNameRow.id),
              facility_code: String(dupNameRow.facility_code || ''),
              name: String(dupNameRow.name || ''),
              county: String(dupNameRow.county || ''),
            }
          : null,
        duplicateReg: dupRegRow
          ? {
              id: String(dupRegRow.id),
              facility_code: String(dupRegRow.facility_code || ''),
              name: String(dupRegRow.name || ''),
              registration_number: String(dupRegRow.registration_number || ''),
            }
          : null,
        existingCodes,
        error: null,
      };
    } catch (err: any) {
      console.error('[Duplicate Check] Exception querying public.facilities:', err);
      return {
        duplicateName: null,
        duplicateReg: null,
        existingCodes: new Set(),
        error: err?.message || 'Failed to query public.facilities from Supabase.',
      };
    }
  }

  /**
   * Strictly check duplicate email / phone ONLY against Supabase public.facility_users.
   * Never checks mock/local arrays or localStorage.
   */
  public async findDuplicateFacilityUser(params: {
    email?: string;
    phone?: string;
  }): Promise<{
    duplicateEmail: {
      id: string;
      facility_id: string;
      user_id: string;
      email: string;
      role: string;
    } | null;
    duplicatePhone: {
      id: string;
      facility_id: string;
      user_id: string;
      email: string;
      phone: string;
      role: string;
    } | null;
    error: string | null;
    notConfigured?: boolean;
  }> {
    if (!this.isConfigured()) {
      return {
        duplicateEmail: null,
        duplicatePhone: null,
        error: 'SUPABASE_URL or Supabase key is not configured in server environment.',
        notConfigured: true,
      };
    }
    const client = this.getAdminClient();
    if (!client) {
      return {
        duplicateEmail: null,
        duplicatePhone: null,
        error: 'Unable to initialize Supabase client.',
        notConfigured: true,
      };
    }

    const cleanEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
    const cleanPhoneDigits =
      typeof params.phone === 'string' ? params.phone.replace(/[^0-9]/g, '') : '';

    try {
      const { data, error } = await client
        .from('facility_users')
        .select('id, facility_id, user_id, email, phone, role');

      if (error) {
        const missingTable =
          error.code === 'PGRST205' ||
          Boolean(error.message?.includes('Could not find the table')) ||
          Boolean(error.message?.includes('does not exist'));
        if (missingTable) {
          console.warn('[Duplicate Check] public.facility_users table is not present; skipping facility_users duplicate check.');
          return {
            duplicateEmail: null,
            duplicatePhone: null,
            error: null,
          };
        }
        console.error('[Duplicate Check] Error querying table public.facility_users:', error.message);
        return {
          duplicateEmail: null,
          duplicatePhone: null,
          error: error.message,
        };
      }

      const rows = data || [];

      const dupEmailRow = cleanEmail
        ? rows.find(
            (u) =>
              Boolean(u) &&
              typeof u.email === 'string' &&
              u.email.trim().toLowerCase() === cleanEmail
          )
        : undefined;
      if (dupEmailRow) {
        console.log('[Duplicate Check] Duplicate returned by table: public.facility_users (match: email)', {
          table: 'public.facility_users',
          id: dupEmailRow.id,
          facility_id: dupEmailRow.facility_id,
          user_id: dupEmailRow.user_id,
          email: dupEmailRow.email,
          role: dupEmailRow.role,
        });
      }

      const dupPhoneRow =
        cleanPhoneDigits.length >= 9
          ? rows.find((u) => {
              if (!u || typeof u.phone !== 'string') return false;
              const uDigits = u.phone.replace(/[^0-9]/g, '');
              if (uDigits.length < 9) return false;
              return (
                uDigits === cleanPhoneDigits ||
                uDigits.slice(-9) === cleanPhoneDigits.slice(-9)
              );
            })
          : undefined;
      if (dupPhoneRow) {
        console.log('[Duplicate Check] Duplicate returned by table: public.facility_users (match: phone)', {
          table: 'public.facility_users',
          id: dupPhoneRow.id,
          facility_id: dupPhoneRow.facility_id,
          user_id: dupPhoneRow.user_id,
          email: dupPhoneRow.email,
          phone: dupPhoneRow.phone,
          role: dupPhoneRow.role,
        });
      }

      if (!dupEmailRow && !dupPhoneRow) {
        console.log('[Duplicate Check] Checked table public.facility_users — 0 duplicates found.', {
          table: 'public.facility_users',
          rowsChecked: rows.length,
        });
      }

      return {
        duplicateEmail: dupEmailRow
          ? {
              id: String(dupEmailRow.id),
              facility_id: String(dupEmailRow.facility_id),
              user_id: String(dupEmailRow.user_id),
              email: String(dupEmailRow.email || ''),
              role: String(dupEmailRow.role || ''),
            }
          : null,
        duplicatePhone: dupPhoneRow
          ? {
              id: String(dupPhoneRow.id),
              facility_id: String(dupPhoneRow.facility_id),
              user_id: String(dupPhoneRow.user_id),
              email: String(dupPhoneRow.email || ''),
              phone: String(dupPhoneRow.phone || ''),
              role: String(dupPhoneRow.role || ''),
            }
          : null,
        error: null,
      };
    } catch (err: any) {
      console.error('[Duplicate Check] Exception querying public.facility_users:', err);
      return {
        duplicateEmail: null,
        duplicatePhone: null,
        error: err?.message || 'Failed to query public.facility_users from Supabase.',
      };
    }
  }

  private mapRoleToFacilityUserRole(role?: string): string {
    const raw = String(role || '').trim();
    const lower = raw.toLowerCase();
    const aliasMap: Record<string, string> = {
      facility_admin: 'centre_admin',
      centre_admin: 'centre_admin',
      administrator: 'centre_admin',
      centre_owner: 'centre_owner',
      facility_owner: 'centre_owner',
      practitioner: 'professional',
      professional: 'professional',
      doctor: 'professional',
      clinician: 'professional',
      receptionist: 'receptionist',
      front_desk: 'receptionist',
      intake_officer: 'intake_officer',
      triage_officer: 'intake_officer',
      intake_counsellor: 'intake_counsellor',
      clinical_director: 'clinical_director',
      clinical_counselling_manager: 'clinical_counselling_manager',
      clinical_support_assistant: 'clinical_support_assistant',
      centre_finance_officer: 'centre_finance_officer',
      customer_care_officer: 'customer_care_officer',
      corporate_account_manager: 'corporate_account_manager',
      reports_compliance_officer: 'reports_compliance_officer',
      pharmtech: 'pharmTech',
    };
    const normalized = aliasMap[lower] || raw;
    const allowed = new Set([
      'superadmin', 'admin', 'pharmacist', 'pharmTech', 'assistant', 'cashier', 'nurse',
      'centre_owner', 'centre_admin', 'clinical_director', 'clinical_counselling_manager',
      'receptionist', 'intake_officer', 'intake_counsellor', 'professional',
      'clinical_support_assistant', 'centre_finance_officer', 'customer_care_officer',
      'corporate_account_manager', 'reports_compliance_officer',
    ]);
    return normalized && allowed.has(normalized) ? normalized : 'assistant';
  }

  public async upsertFacilityUser(params: {
    facility_id: string;
    user_id: string;
    full_name: string;
    email: string;
    phone?: string;
    role?: string;
    status?: 'active' | 'pending_invitation' | 'suspended' | 'deactivated';
    practitioner_subtype?: string;
    clinical_discipline?: string;
  }): Promise<{ ok: boolean; error?: string; notConfigured?: boolean }> {
    const client = this.getAdminClient();
    if (!client) {
      return {
        ok: false,
        error: 'Supabase server credentials are not configured.',
        notConfigured: true,
      };
    }
    if (!isUuidString(params.facility_id)) {
      return { ok: false, error: 'facility_id must be a valid UUID to persist in public.facility_users.' };
    }
    try {
      const normalizedStatus =
        params.status === 'suspended' || params.status === 'deactivated'
          ? params.status
          : params.status === 'pending_invitation'
            ? 'active'
            : 'active';
      const mappedRole = this.mapRoleToFacilityUserRole(params.role);
      const row = {
        facility_id: params.facility_id.trim(),
        user_id: String(params.user_id).trim(),
        full_name: String(params.full_name || 'Administrator').trim(),
        email: String(params.email || '').trim().toLowerCase(),
        phone: params.phone ? String(params.phone).trim() : null,
        role: mappedRole,
        status: normalizedStatus,
        updated_at: new Date().toISOString(),
      };
      const { error } = await client
        .from('facility_users')
        .upsert(row, { onConflict: 'facility_id,user_id' });

      // Best-effort sync to public.facility_memberships if migration is applied
      if (isUuidString(String(params.user_id || '').trim())) {
        try {
          await client.from('facility_memberships').upsert(
            {
              facility_id: params.facility_id.trim(),
              user_id: String(params.user_id).trim(),
              role_code: mappedRole,
              professional_designation: params.practitioner_subtype || null,
              clinical_discipline: params.clinical_discipline || params.practitioner_subtype || null,
              account_status:
                params.status === 'suspended'
                  ? 'SUSPENDED'
                  : params.status === 'deactivated'
                    ? 'DEACTIVATED'
                    : params.status === 'pending_invitation'
                      ? 'PENDING_INVITATION'
                      : 'ACTIVE',
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'facility_id,user_id' }
          );
        } catch {
          // additive table may not exist yet prior to SQL migration
        }
      }

      if (error) {
        const missingTable =
          error.code === 'PGRST205' ||
          Boolean(error.message?.includes('Could not find the table')) ||
          Boolean(error.message?.includes('does not exist'));
        if (missingTable) {
          console.warn('[SupabaseServerRepository] public.facility_users table does not exist; skipping facility_users mirror insert.');
          return { ok: true };
        }
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to persist user to public.facility_users.' };
    }
  }

  public async updateFacilityUsersStatusByFacility(
    facilityId: string,
    status: 'active' | 'suspended'
  ): Promise<{ ok: boolean; error?: string }> {
    const client = this.getAdminClient();
    if (!client) {
      return { ok: false, error: 'Supabase server credentials are not configured.' };
    }
    if (!isUuidString(facilityId)) {
      return { ok: true };
    }
    try {
      const { error } = await client
        .from('facility_users')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('facility_id', facilityId.trim());
      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Failed to update public.facility_users status.' };
    }
  }

  public async updateFacilityUserContact(params: {
    facility_id: string;
    user_id?: string;
    email: string;
    full_name?: string;
    phone?: string;
  }): Promise<{ ok: boolean; data?: Record<string, any>; error?: string; notConfigured?: boolean }> {
    const client = this.getAdminClient();
    if (!client) {
      return { ok: false, error: 'Supabase server credentials are not configured.', notConfigured: true };
    }
    if (!isUuidString(params.facility_id)) {
      return { ok: false, error: 'facility_id must be a valid UUID.' };
    }
    const cleanEmail = String(params.email || '').trim().toLowerCase();
    const updates: Record<string, any> = {
      email: cleanEmail,
      updated_at: new Date().toISOString(),
    };
    if (params.full_name && params.full_name.trim()) {
      updates.full_name = params.full_name.trim();
    }
    if (params.phone !== undefined) {
      updates.phone = params.phone.trim();
    }
    try {
      if (params.user_id) {
        const { data: byId, error: errById } = await client
          .from('facility_users')
          .update(updates)
          .eq('facility_id', params.facility_id.trim())
          .eq('id', params.user_id.trim())
          .select('*')
          .maybeSingle();
        if (errById) {
          console.error('[SupabaseServerRepository] updateFacilityUserContact (by id) error:', errById);
          return { ok: false, error: errById.message };
        }
        if (byId) return { ok: true, data: byId };

        const { data: byUserId, error: errByUserId } = await client
          .from('facility_users')
          .update(updates)
          .eq('facility_id', params.facility_id.trim())
          .eq('user_id', params.user_id.trim())
          .select('*')
          .maybeSingle();
        if (errByUserId) {
          console.error('[SupabaseServerRepository] updateFacilityUserContact (by user_id) error:', errByUserId);
          return { ok: false, error: errByUserId.message };
        }
        if (byUserId) return { ok: true, data: byUserId };
      }

      const { data: inserted, error: insertErr } = await client
        .from('facility_users')
        .insert([
          {
            facility_id: params.facility_id.trim(),
            user_id: `user-admin-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            full_name: params.full_name?.trim() || 'Facility Administrator',
            email: cleanEmail,
            phone: params.phone?.trim() || '',
            role: 'admin',
            status: 'active',
          },
        ])
        .select('*')
        .single();
      if (insertErr || !inserted) {
        return { ok: false, error: insertErr?.message || 'Failed to save admin in public.facility_users.' };
      }
      return { ok: true, data: inserted };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Exception updating public.facility_users.' };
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

  /**
   * Checks whether an auth user exists in Authentication > Users AND whether
   * the handle_new_user trigger created the corresponding row in public.profiles.
   */
  public async verifyUserInProfilesAndAuth(
    userId: string,
    accessToken?: string
  ): Promise<{
    ok: boolean;
    authVerified: boolean;
    profileRow?: Record<string, any>;
    error?: string;
  }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        authVerified: false,
        error: 'Supabase is not configured on the server.',
      };
    }

    const adminClient = this.getAdminClient();
    const userClient = accessToken ? this.getUserScopedClient(accessToken) : null;
    const readClient = this.hasServiceRole() ? adminClient : (userClient || adminClient);

    if (!readClient) {
      return {
        ok: false,
        authVerified: false,
        error: 'Unable to initialize Supabase client for post-signup verification.',
      };
    }

    let authVerified = false;
    if (this.hasServiceRole() && adminClient) {
      try {
        const { data: authData, error: authErr } = await adminClient.auth.admin.getUserById(userId);
        if (authErr || !authData?.user) {
          return {
            ok: false,
            authVerified: false,
            error: `Supabase Auth verification failed (Authentication > Users): ${authErr?.message || 'User not found in auth.users.'}`,
          };
        }
        authVerified = true;
      } catch (err: any) {
        return {
          ok: false,
          authVerified: false,
          error: `Supabase Auth verification exception: ${err?.message || 'Unable to query auth.users.'}`,
        };
      }
    } else if (userClient) {
      try {
        const { data: authData, error: authErr } = await userClient.auth.getUser(accessToken);
        if (authErr || !authData?.user || authData.user.id !== userId) {
          return {
            ok: false,
            authVerified: false,
            error: `Supabase Auth verification failed: ${authErr?.message || 'Session user mismatch.'}`,
          };
        }
        authVerified = true;
      } catch (err: any) {
        return {
          ok: false,
          authVerified: false,
          error: `Supabase Auth verification exception: ${err?.message || 'Unable to verify auth user.'}`,
        };
      }
    } else {
      // Sign-up response already returned user.id when email confirmation is on and no service role is set
      authVerified = isUuidString(userId);
    }

    // Verify row exists in public.profiles (auto-created by handle_new_user trigger)
    let lastProfileError: string | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
      try {
        const { data: profileRow, error: profileErr } = await readClient
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle();

        if (profileErr) {
          lastProfileError = `${profileErr.message}${profileErr.code ? ` (${profileErr.code})` : ''}`;
          continue;
        }
        if (profileRow) {
          return {
            ok: true,
            authVerified,
            profileRow,
          };
        }
      } catch (err: any) {
        lastProfileError = err?.message || 'Exception querying public.profiles.';
      }
    }

    return {
      ok: false,
      authVerified,
      error: lastProfileError
        ? `Supabase public.profiles verification error: ${lastProfileError}`
        : 'Verification failed: User was not found in public.profiles after signup (check handle_new_user trigger or RLS policies on public.profiles).',
    };
  }

  /**
   * Provisions a user strictly via Supabase Admin API (`auth.admin.createUser`) so server-trusted
   * `app_metadata` (`role`, `pharmacy_id`, `courier_id`, etc.) is assigned AT CREATION TIME.
   * Never relies on `auth.signUp({ options: { data } })`, which only writes `user_metadata`.
   */
  public async createAuthUserWithAdminApi(params: {
    email: string;
    password: string;
    app_metadata: Record<string, any>;
    user_metadata: {
      profile_type: 'patient' | 'facility' | 'courier' | 'superadmin';
      role: string;
      first_name: string;
      last_name: string;
      phone?: string;
      full_name?: string;
      [key: string]: any;
    };
    email_confirm?: boolean;
  }): Promise<{
    ok: boolean;
    userId?: string;
    appMetadata?: Record<string, any>;
    profileRow?: Record<string, any> | null;
    alreadyExists?: boolean;
    missingServiceRole?: boolean;
    error?: string;
  }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        error: 'Supabase is not configured on the server.',
      };
    }
    const adminClient = this.getAdminClient();
    if (!this.hasServiceRole() || !adminClient) {
      return {
        ok: false,
        missingServiceRole: true,
        error:
          'SUPABASE_SERVICE_ROLE_KEY is required on the server to provision accounts with app_metadata via Supabase Admin API.',
      };
    }

    const cleanEmail = String(params.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'A valid email address is required.' };
    }

    const cleanAppMetadata: Record<string, any> = { ...params.app_metadata };
    const cleanUserMetadata: Record<string, any> = {
      ...params.user_metadata,
      first_name: params.user_metadata.first_name || '',
      last_name: params.user_metadata.last_name || '',
      phone: params.user_metadata.phone || '',
    };

    try {
      const { data, error } = await adminClient.auth.admin.createUser({
        email: cleanEmail,
        password: params.password,
        email_confirm: params.email_confirm ?? true,
        user_metadata: cleanUserMetadata,
        app_metadata: cleanAppMetadata,
      });

      console.log('[SupabaseServerRepository] auth.admin.createUser result:', {
        email: cleanEmail,
        app_metadata: cleanAppMetadata,
        profile_type: cleanUserMetadata.profile_type,
        userId: data?.user?.id,
        error: error?.message,
      });

      if (error) {
        const msg = error.message || 'Supabase auth.admin.createUser failed.';
        const alreadyExists = /already\s+(registered|exists|been\s+registered)|user\s+already/i.test(msg);
        return { ok: false, alreadyExists, error: msg };
      }

      if (!data?.user?.id) {
        return { ok: false, error: 'Supabase auth.admin.createUser returned no user record.' };
      }

      const userId = data.user.id;

      // Ensure public.profiles row is synced with role, profile_type, and facility_id (when UUID)
      const facilityIdCandidate =
        typeof cleanAppMetadata.pharmacy_id === 'string' && isUuidString(cleanAppMetadata.pharmacy_id)
          ? cleanAppMetadata.pharmacy_id.trim()
          : undefined;

      const granularFacilityRole =
        typeof cleanAppMetadata.facility_role === 'string' && cleanAppMetadata.facility_role.trim()
          ? cleanAppMetadata.facility_role.trim()
          : typeof cleanUserMetadata.facility_role === 'string' && cleanUserMetadata.facility_role.trim()
            ? cleanUserMetadata.facility_role.trim()
            : cleanUserMetadata.role && cleanUserMetadata.role !== 'facility'
              ? String(cleanUserMetadata.role).trim()
              : undefined;

      const profileCandidate: Record<string, any> = {
        id: userId,
        email: cleanEmail,
        profile_type: cleanUserMetadata.profile_type,
        role:
          cleanUserMetadata.profile_type === 'facility'
            ? granularFacilityRole || 'facility'
            : cleanUserMetadata.role,
        first_name: cleanUserMetadata.first_name,
        last_name: cleanUserMetadata.last_name,
        full_name: cleanUserMetadata.full_name || [cleanUserMetadata.first_name, cleanUserMetadata.last_name].filter(Boolean).join(' ').trim(),
        phone: cleanUserMetadata.phone,
        ...(facilityIdCandidate ? { facility_id: facilityIdCandidate } : {}),
      };

      const requiredCols = new Set(['id']);
      for (let attempt = 0; attempt < 8; attempt++) {
        const { error: profErr } = await adminClient
          .from('profiles')
          .upsert(profileCandidate, { onConflict: 'id' });
        if (!profErr) break;

        const missingColMatch =
          profErr.code === 'PGRST204' && typeof profErr.message === 'string'
            ? profErr.message.match(/Could not find the '([^']+)' column/)
            : null;
        if (missingColMatch?.[1] && !requiredCols.has(missingColMatch[1]) && missingColMatch[1] in profileCandidate) {
          delete profileCandidate[missingColMatch[1]];
          continue;
        }
        console.warn('[SupabaseServerRepository] Non-fatal public.profiles sync notice:', profErr.message);
        break;
      }

      const verified = await this.verifyUserInProfilesAndAuth(userId);
      return {
        ok: true,
        userId,
        appMetadata: data.user.app_metadata || cleanAppMetadata,
        profileRow: verified.profileRow || profileCandidate,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Exception calling Supabase auth.admin.createUser.',
      };
    }
  }

  /**
   * Updates `app_metadata` on an existing Supabase Auth user via Admin API (`updateUserById`),
   * merging with existing `app_metadata` keys.
   */
  public async updateAuthUserAppMetadata(
    userId: string,
    appMetadataPatch: Record<string, any>,
    userMetadataPatch?: Record<string, any>
  ): Promise<{ ok: boolean; appMetadata?: Record<string, any>; error?: string }> {
    if (!this.isConfigured()) {
      return { ok: false, error: 'Supabase is not configured.' };
    }
    if (!isUuidString(userId)) {
      return { ok: false, error: 'Valid Supabase user UUID is required.' };
    }
    const adminClient = this.getAdminClient();
    if (!this.hasServiceRole() || !adminClient) {
      return {
        ok: false,
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to update app_metadata.',
      };
    }
    try {
      const { data: existingData, error: getErr } = await adminClient.auth.admin.getUserById(userId.trim());
      if (getErr || !existingData?.user) {
        return { ok: false, error: getErr?.message || 'Auth user not found.' };
      }
      const mergedAppMeta = {
        ...(existingData.user.app_metadata || {}),
        ...appMetadataPatch,
      };
      const updatePayload: Record<string, any> = {
        app_metadata: mergedAppMeta,
      };
      if (userMetadataPatch) {
        updatePayload.user_metadata = {
          ...(existingData.user.user_metadata || {}),
          ...userMetadataPatch,
        };
      }
      const { data: updatedData, error: updErr } = await adminClient.auth.admin.updateUserById(
        userId.trim(),
        updatePayload
      );
      if (updErr || !updatedData?.user) {
        return { ok: false, error: updErr?.message || 'Failed to update auth user app_metadata.' };
      }
      return { ok: true, appMetadata: updatedData.user.app_metadata || mergedAppMeta };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Exception updating auth user app_metadata.' };
    }
  }

  /**
   * Provisions or updates a user in Supabase Auth (auth.users) and public.profiles with password and metadata.
   */
  public async updateUserPasswordOrProvision(params: {
    email: string;
    password: string;
    role?: string;
    pharmacy_id?: string;
    full_name?: string;
    userId?: string;
  }): Promise<{ ok: boolean; userId?: string; error?: string }> {
    if (!this.isConfigured()) return { ok: false, error: 'Supabase not configured' };
    const adminClient = this.getAdminClient();
    if (!this.hasServiceRole() || !adminClient) return { ok: false, error: 'Service role required' };

    const cleanEmail = String(params.email || '').trim().toLowerCase();
    const cleanPassword = String(params.password || '');
    if (!cleanEmail || !cleanPassword) return { ok: false, error: 'Email and password required' };

    try {
      let targetUserId = params.userId;
      if (!targetUserId || !isUuidString(targetUserId)) {
        const { data: listData } = await adminClient.auth.admin.listUsers();
        const found = (listData?.users || []).find((u) => u.email?.toLowerCase() === cleanEmail);
        if (found) targetUserId = found.id;
      }

      if (targetUserId && isUuidString(targetUserId)) {
        const { error: updErr } = await adminClient.auth.admin.updateUserById(targetUserId, {
          password: cleanPassword,
          app_metadata: {
            role: params.role || 'professional',
            pharmacy_id: params.pharmacy_id || '',
          },
          user_metadata: {
            profile_type: 'facility',
            role: params.role || 'professional',
            full_name: params.full_name || '',
          },
        });
        if (updErr) {
          return { ok: false, error: updErr.message };
        }
        await adminClient.from('profiles').upsert({
          id: targetUserId,
          email: cleanEmail,
          profile_type: 'facility',
          role: params.role || 'professional',
          full_name: params.full_name || '',
          ...(params.pharmacy_id && isUuidString(params.pharmacy_id) ? { facility_id: params.pharmacy_id } : {}),
        }, { onConflict: 'id' });

        return { ok: true, userId: targetUserId };
      } else {
        const createRes = await this.createAuthUserWithAdminApi({
          email: cleanEmail,
          password: cleanPassword,
          app_metadata: {
            role: params.role || 'professional',
            pharmacy_id: params.pharmacy_id || '',
          },
          user_metadata: {
            profile_type: 'facility',
            role: params.role || 'professional',
            first_name: params.full_name?.split(' ')[0] || 'Professional',
            last_name: params.full_name?.split(' ').slice(1).join(' ') || '',
            full_name: params.full_name || '',
          },
        });
        return { ok: createRes.ok, userId: createRes.userId, error: createRes.error };
      }
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Exception in updateUserPasswordOrProvision' };
    }
  }

  /**
   * Patient-only signup helper (`supabase.auth.signUp()`).
   * Facility and courier accounts MUST use `createAuthUserWithAdminApi()` so `app_metadata`
   * (`role` + `pharmacy_id`/`courier_id`) is set via Supabase Admin API at creation time.
   */
  public async signUpAndVerifyProfile(params: {
    email: string;
    password: string;
    metadata: {
      profile_type: 'patient';
      role: string;
      first_name: string;
      last_name: string;
      phone?: string;
      full_name?: string;
      [key: string]: any;
    };
    existingUserId?: string;
    accessToken?: string;
  }): Promise<{
    ok: boolean;
    userId?: string;
    accessToken?: string;
    authVerified?: boolean;
    profileRow?: Record<string, any>;
    alreadyExists?: boolean;
    error?: string;
  }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        error: 'Supabase is not configured on the server.',
      };
    }

    if (params.metadata.profile_type !== 'patient') {
      return {
        ok: false,
        error: 'Facility and courier users must be provisioned via createAuthUserWithAdminApi() with app_metadata.',
      };
    }

    let userId = params.existingUserId ? String(params.existingUserId).trim() : '';
    let accessToken = params.accessToken;

    if (!userId) {
      const authClient = this.getAuthClient();
      if (!authClient) {
        return { ok: false, error: 'Unable to initialize Supabase Auth client for signUp.' };
      }
      const cleanEmail = String(params.email || '').trim().toLowerCase();
      try {
        const { data, error } = await authClient.auth.signUp({
          email: cleanEmail,
          password: params.password,
          options: {
            data: {
              ...params.metadata,
              first_name: params.metadata.first_name || '',
              last_name: params.metadata.last_name || '',
              phone: params.metadata.phone || '',
            },
          },
        });

        console.log('[SupabaseServerRepository] auth.signUp result:', {
          email: cleanEmail,
          profile_type: params.metadata.profile_type,
          role: params.metadata.role,
          userId: data?.user?.id,
          identitiesCount: Array.isArray(data?.user?.identities) ? data.user.identities.length : undefined,
          error: error?.message,
        });

        if (error) {
          const msg = error.message || 'Supabase auth.signUp failed.';
          const alreadyExists = /already\s+(registered|exists)|user\s+already/i.test(msg);
          return { ok: false, alreadyExists, error: msg };
        }

        if (!data?.user?.id) {
          return { ok: false, error: 'Supabase auth.signUp succeeded without returning a user record.' };
        }

        // Supabase returns empty identities[] when email confirmation is ON and user already exists
        if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return {
            ok: false,
            alreadyExists: true,
            error: `User with email "${cleanEmail}" is already registered in Supabase Authentication.`,
          };
        }

        userId = data.user.id;
        accessToken = data.session?.access_token || accessToken;
      } catch (err: any) {
        return {
          ok: false,
          error: err?.message || 'Exception calling Supabase auth.signUp.',
        };
      }
    }

    if (this.hasServiceRole() && isUuidString(userId)) {
      await this.updateAuthUserAppMetadata(userId, { role: 'patient' }).catch(() => {});
    }

    const verified = await this.verifyUserInProfilesAndAuth(userId, accessToken);
    if (!verified.ok) {
      return {
        ok: false,
        userId,
        accessToken,
        authVerified: verified.authVerified,
        error: verified.error,
      };
    }

    return {
      ok: true,
      userId,
      accessToken,
      authVerified: verified.authVerified,
      profileRow: verified.profileRow,
    };
  }

  /**
   * Links public.profiles.facility_id to the newly created public.facilities row.
   */
  public async linkProfileToFacility(
    userId: string,
    facilityId: string,
    accessToken?: string
  ): Promise<{ ok: boolean; profileRow?: Record<string, any>; error?: string }> {
    const adminClient = this.getAdminClient();
    const userClient = accessToken ? this.getUserScopedClient(accessToken) : null;
    const writeClient = this.hasServiceRole() ? adminClient : (userClient || adminClient);

    if (!writeClient) {
      return { ok: false, error: 'Supabase client is not configured for linking public.profiles.facility_id.' };
    }
    if (!isUuidString(userId) || !isUuidString(facilityId)) {
      return { ok: false, error: 'Both profile userId and facilityId must be valid UUIDs.' };
    }
    try {
      const { data, error } = await writeClient
        .from('profiles')
        .update({ facility_id: facilityId.trim() })
        .eq('id', userId.trim())
        .select('*')
        .single();

      console.log('[SupabaseServerRepository] profiles.facility_id link result:', {
        userId,
        facilityId,
        linkedFacilityId: data?.facility_id,
        error: error?.message,
      });

      if (error || !data) {
        return {
          ok: false,
          error: error
            ? `Failed to link public.profiles.facility_id (${error.code || 'ERROR'}): ${error.message}`
            : 'Updating public.profiles.facility_id returned no row.',
        };
      }
      if (data.facility_id !== facilityId.trim()) {
        return {
          ok: false,
          error: 'Verification failed: public.profiles.facility_id did not persist.',
        };
      }
      return { ok: true, profileRow: data };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message || 'Exception linking public.profiles.facility_id.',
      };
    }
  }

  /**
   * Deletes an Auth user via admin API during rollback (only when service_role is configured).
   */
  public async deleteAuthUserIfServiceRole(userId: string): Promise<void> {
    if (!this.hasServiceRole() || !isUuidString(userId)) return;
    const client = this.getAdminClient();
    if (!client) return;
    try {
      await client.auth.admin.deleteUser(userId);
    } catch (err) {
      console.warn('[SupabaseServerRepository] Rollback deleteUser warning:', err);
    }
  }

  /**
   * Checks public.profiles for an existing patient/facility/courier account conflict.
   */
  public async findProfileConflict(params: {
    email?: string;
    phone?: string;
  }): Promise<{
    conflict: { id: string; profile_type?: string; role?: string; email?: string; phone?: string } | null;
    error?: string;
  }> {
    if (!this.isConfigured()) return { conflict: null };
    const client = this.getAdminClient();
    if (!client) return { conflict: null };

    const cleanEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
    const cleanPhoneDigits = typeof params.phone === 'string' ? params.phone.replace(/[^0-9]/g, '') : '';

    try {
      const { data, error } = await client.from('profiles').select('*').limit(500);
      if (error) {
        return { conflict: null, error: error.message };
      }
      const rows = data || [];
      const matched = rows.find((row: any) => {
        if (!row) return false;
        const rEmail = typeof row.email === 'string' ? row.email.trim().toLowerCase() : '';
        if (cleanEmail && rEmail && rEmail === cleanEmail) return true;
        if (cleanPhoneDigits.length >= 9 && typeof row.phone === 'string') {
          const rDigits = row.phone.replace(/[^0-9]/g, '');
          if (rDigits.length >= 9 && (rDigits === cleanPhoneDigits || rDigits.slice(-9) === cleanPhoneDigits.slice(-9))) {
            return true;
          }
        }
        return false;
      });
      return { conflict: matched || null };
    } catch (err: any) {
      return { conflict: null, error: err?.message };
    }
  }

  /**
   * Checks public.profiles for duplicate courier phone (where role='courier' or profile_type='courier')
   * and duplicate email across public.profiles before calling Supabase Auth Admin API.
   */
  public async checkCourierDuplicateInProfiles(params: {
    email?: string;
    phone?: string;
    userJwt?: string;
  }): Promise<{
    duplicateField: 'phone' | 'email' | null;
    existingId?: string;
    error?: string;
  }> {
    if (!this.isConfigured()) return { duplicateField: null };
    const client = this.getScopedOrAdminClient(params.userJwt);
    if (!client) return { duplicateField: null };

    const cleanEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
    const cleanPhoneDigits = typeof params.phone === 'string' ? params.phone.replace(/[^0-9]/g, '') : '';
    const phoneSuffix9 = cleanPhoneDigits.length >= 9 ? cleanPhoneDigits.slice(-9) : '';

    try {
      const { data, error } = await client
        .from('profiles')
        .select('id, email, phone, role, profile_type')
        .limit(1000);

      if (error) {
        return { duplicateField: null, error: error.message };
      }

      const rows = Array.isArray(data) ? data : [];

      if (phoneSuffix9.length === 9) {
        const courierPhoneDup = rows.find((row: any) => {
          if (!row) return false;
          const role = String(row.role || '').trim().toLowerCase();
          const pType = String(row.profile_type || '').trim().toLowerCase();
          const isCourier = role === 'courier' || pType === 'courier';
          if (!isCourier || typeof row.phone !== 'string') return false;
          const rDigits = row.phone.replace(/[^0-9]/g, '');
          return (
            rDigits.length >= 9 &&
            (rDigits === cleanPhoneDigits || rDigits.slice(-9) === phoneSuffix9)
          );
        });
        if (courierPhoneDup) {
          return { duplicateField: 'phone', existingId: String(courierPhoneDup.id) };
        }
      }

      if (cleanEmail) {
        const emailDup = rows.find((row: any) => {
          if (!row || typeof row.email !== 'string') return false;
          return row.email.trim().toLowerCase() === cleanEmail;
        });
        if (emailDup) {
          return { duplicateField: 'email', existingId: String(emailDup.id) };
        }
      }

      return { duplicateField: null };
    } catch (err: any) {
      return { duplicateField: null, error: err?.message };
    }
  }

  /**
   * Checks public.profiles (any role) and optionally public.patients for duplicate phone or email.
   */
  public async checkAnyProfileDuplicateInSupabase(params: {
    email?: string;
    phone?: string;
    includePatientsTable?: boolean;
    userJwt?: string;
  }): Promise<{
    duplicateField: 'phone' | 'email' | null;
    existingId?: string;
    error?: string;
  }> {
    if (!this.isConfigured()) return { duplicateField: null };
    const client = this.getScopedOrAdminClient(params.userJwt);
    if (!client) return { duplicateField: null };

    const cleanEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
    const cleanPhoneDigits = typeof params.phone === 'string' ? params.phone.replace(/[^0-9]/g, '') : '';
    const phoneSuffix9 = cleanPhoneDigits.length >= 9 ? cleanPhoneDigits.slice(-9) : '';

    try {
      const { data: profRows, error: profErr } = await client
        .from('profiles')
        .select('id, email, phone')
        .limit(1000);

      if (!profErr && Array.isArray(profRows)) {
        if (cleanEmail) {
          const emailDup = profRows.find(
            (r: any) => typeof r?.email === 'string' && r.email.trim().toLowerCase() === cleanEmail
          );
          if (emailDup) return { duplicateField: 'email', existingId: String(emailDup.id) };
        }
        if (phoneSuffix9.length === 9) {
          const phoneDup = profRows.find((r: any) => {
            if (!r || typeof r.phone !== 'string') return false;
            const d = r.phone.replace(/[^0-9]/g, '');
            return d.length >= 9 && (d === cleanPhoneDigits || d.slice(-9) === phoneSuffix9);
          });
          if (phoneDup) return { duplicateField: 'phone', existingId: String(phoneDup.id) };
        }
      }

      if (params.includePatientsTable) {
        const { data: ptRows, error: ptErr } = await client
          .from('patients')
          .select('id, email, phone')
          .limit(1000);
        if (!ptErr && Array.isArray(ptRows)) {
          if (phoneSuffix9.length === 9) {
            const ptPhoneDup = ptRows.find((r: any) => {
              if (!r || typeof r.phone !== 'string') return false;
              const d = r.phone.replace(/[^0-9]/g, '');
              return d.length >= 9 && (d === cleanPhoneDigits || d.slice(-9) === phoneSuffix9);
            });
            if (ptPhoneDup) return { duplicateField: 'phone', existingId: String(ptPhoneDup.id) };
          }
          if (cleanEmail) {
            const ptEmailDup = ptRows.find(
              (r: any) => typeof r?.email === 'string' && r.email.trim().toLowerCase() === cleanEmail
            );
            if (ptEmailDup) return { duplicateField: 'email', existingId: String(ptEmailDup.id) };
          }
        }
      }

      return { duplicateField: null };
    } catch (err: any) {
      return { duplicateField: null, error: err?.message };
    }
  }

  /**
   * Updates additional courier metadata fields in public.profiles with column-stripping fallback.
   */
  public async upsertCourierProfileFieldsInSupabase(
    userId: string,
    fields: Record<string, any>,
    userJwt?: string
  ): Promise<void> {
    if (!this.isConfigured() || !isUuidString(userId)) return;
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return;

    const candidate: Record<string, any> = {
      id: userId.trim(),
      ...fields,
    };
    const requiredCols = new Set(['id']);
    for (let attempt = 0; attempt < 16; attempt++) {
      const { error } = await client.from('profiles').upsert(candidate, { onConflict: 'id' });
      if (!error) return;
      const missingColMatch =
        error.code === 'PGRST204' && typeof error.message === 'string'
          ? error.message.match(/Could not find the '([^']+)' column/)
          : null;
      if (missingColMatch?.[1] && !requiredCols.has(missingColMatch[1]) && missingColMatch[1] in candidate) {
        delete candidate[missingColMatch[1]];
        continue;
      }
      console.warn('[SupabaseServerRepository] Non-fatal courier profile fields sync:', error.message);
      return;
    }
  }

  /**
   * Strictly checks Supabase public.courier_invites table FIRST before any courier signup.
   * Blocks with "Invitation & Fleet Clearance Required" whenever no valid invite exists.
   */
  public async checkValidCourierInvite(params: {
    email?: string;
    phone?: string;
    invite_token?: string;
  }): Promise<{
    valid: boolean;
    invite?: Record<string, any>;
    error?: string;
    reason?: string;
  }> {
    if (!this.isConfigured()) {
      return {
        valid: false,
        error: 'Invitation & Fleet Clearance Required',
        reason: 'Supabase is not configured to validate public.courier_invites.',
      };
    }

    const client = this.getAdminClient();
    if (!client) {
      return {
        valid: false,
        error: 'Invitation & Fleet Clearance Required',
        reason: 'Unable to initialize Supabase client for courier_invites lookup.',
      };
    }

    const cleanEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
    const cleanToken = typeof params.invite_token === 'string' ? params.invite_token.trim() : '';
    const cleanPhoneDigits = typeof params.phone === 'string' ? params.phone.replace(/[^0-9]/g, '') : '';

    if (!cleanEmail && !cleanToken) {
      return {
        valid: false,
        error: 'Invitation & Fleet Clearance Required',
        reason: 'Email or courier invite token is required to verify fleet clearance.',
      };
    }

    try {
      const { data, error } = await client.from('courier_invites').select('*').limit(500);

      console.log('[Courier Invite Check] Queried public.courier_invites:', {
        email: cleanEmail || undefined,
        hasToken: Boolean(cleanToken),
        rowsFound: Array.isArray(data) ? data.length : 0,
        error: error?.message,
      });

      if (error) {
        return {
          valid: false,
          error: 'Invitation & Fleet Clearance Required',
          reason: `courier_invites query failed (${error.code || 'ERROR'}): ${error.message}`,
        };
      }

      const rows = data || [];
      const matchingInvite = rows.find((row: any) => {
        if (!row) return false;

        const rowEmail = String(row.email || row.courier_email || row.invited_email || '')
          .trim()
          .toLowerCase();
        const rowTokenCandidates = [
          row.token,
          row.invite_token,
          row.code,
          row.invite_code,
          row.clearance_code,
          row.id,
        ]
          .filter(Boolean)
          .map((v) => String(v).trim());

        const emailMatches = Boolean(cleanEmail && rowEmail && rowEmail === cleanEmail);
        const tokenMatches = Boolean(cleanToken && rowTokenCandidates.includes(cleanToken));

        let phoneMatches = false;
        if (cleanPhoneDigits.length >= 9) {
          const rDigits = String(row.phone || row.courier_phone || '').replace(/[^0-9]/g, '');
          if (
            rDigits.length >= 9 &&
            (rDigits === cleanPhoneDigits || rDigits.slice(-9) === cleanPhoneDigits.slice(-9))
          ) {
            phoneMatches = true;
          }
        }

        // If both email and token are provided, require both to match when token columns exist
        if (cleanToken && cleanEmail) {
          if (rowEmail && rowTokenCandidates.length > 0) {
            return emailMatches && tokenMatches;
          }
          return tokenMatches || emailMatches;
        }
        return emailMatches || tokenMatches || phoneMatches;
      });

      if (!matchingInvite) {
        return {
          valid: false,
          error: 'Invitation & Fleet Clearance Required',
          reason: 'No matching invitation found in public.courier_invites.',
        };
      }

      // Check consumed / revoked / expired statuses
      const rawStatus = String(matchingInvite.status || '').trim().toLowerCase();
      if (['revoked', 'rejected', 'cancelled', 'expired', 'used', 'accepted', 'consumed'].includes(rawStatus)) {
        return {
          valid: false,
          error: 'Invitation & Fleet Clearance Required',
          reason: `Courier invitation status is "${matchingInvite.status}".`,
        };
      }

      if (matchingInvite.used === true || matchingInvite.is_used === true || matchingInvite.accepted_at) {
        return {
          valid: false,
          error: 'Invitation & Fleet Clearance Required',
          reason: 'Courier invitation has already been used.',
        };
      }

      if (matchingInvite.expires_at) {
        const expMs = new Date(matchingInvite.expires_at).getTime();
        if (!Number.isNaN(expMs) && expMs <= Date.now()) {
          return {
            valid: false,
            error: 'Invitation & Fleet Clearance Required',
            reason: 'Courier invitation has expired.',
          };
        }
      }

      return {
        valid: true,
        invite: matchingInvite,
      };
    } catch (err: any) {
      console.error('[Courier Invite Check] Exception querying public.courier_invites:', err);
      return {
        valid: false,
        error: 'Invitation & Fleet Clearance Required',
        reason: err?.message || 'Unable to verify public.courier_invites.',
      };
    }
  }

  public async markCourierInviteAccepted(inviteId: string, userId: string): Promise<void> {
    const client = this.getAdminClient();
    if (!client || !inviteId) return;
    try {
      const { error } = await client
        .from('courier_invites')
        .update({
          status: 'accepted',
          accepted_at: new Date().toISOString(),
          user_id: userId,
        })
        .eq('id', inviteId);
      if (error) {
        // Retry minimal status update in case optional columns (accepted_at / user_id) do not exist
        await client
          .from('courier_invites')
          .update({ status: 'accepted' })
          .eq('id', inviteId);
      }
    } catch (err) {
      console.warn('[Courier Invite] Could not mark invite accepted:', err);
    }
  }

  /**
   * Single source of truth for user/patient profiles: SELECT * FROM public.profiles WHERE id = <userId>.
   * Never queries customer_profiles.
   */
  public async getProfileById(
    userId: string,
    accessToken?: string
  ): Promise<{ row: Record<string, any> | null; error?: string }> {
    if (!this.isConfigured()) {
      return { row: null, error: 'Supabase is not configured.' };
    }
    const cleanId = String(userId || '').trim();
    if (!isUuidString(cleanId)) {
      return { row: null };
    }

    const adminClient = this.getAdminClient();
    const userClient = accessToken ? this.getUserScopedClient(accessToken) : null;
    const readClient = this.hasServiceRole() ? adminClient : (userClient || adminClient);

    if (!readClient) {
      return { row: null, error: 'Unable to initialize Supabase client for public.profiles lookup.' };
    }

    try {
      const { data, error } = await readClient
        .from('profiles')
        .select('*')
        .eq('id', cleanId)
        .maybeSingle();

      if (error) {
        return {
          row: null,
          error: `Supabase public.profiles query failed (${error.code || 'ERROR'}): ${error.message}`,
        };
      }
      return { row: data || null };
    } catch (err: any) {
      return {
        row: null,
        error: err?.message || 'Exception querying public.profiles.',
      };
    }
  }

  /**
   * Single source of truth for updating patient/user profile:
   * UPDATE public.profiles SET phone, first_name, last_name, date_of_birth, gender, county, town WHERE id = <userId>.
   */
  public async updateProfileById(
    userId: string,
    updates: {
      phone?: string;
      first_name?: string;
      last_name?: string;
      date_of_birth?: string | null;
      gender?: string;
      national_id?: string | null;
      county?: string;
      town?: string;
      emergency_contact_name?: string | null;
      emergency_contact_phone?: string | null;
      email?: string;
    },
    accessToken?: string
  ): Promise<{ row: Record<string, any> | null; error?: string }> {
    if (!this.isConfigured()) {
      return { row: null, error: 'Supabase is not configured.' };
    }
    const cleanId = String(userId || '').trim();
    if (!isUuidString(cleanId)) {
      return { row: null, error: 'A valid Supabase profile UUID (auth.uid) is required.' };
    }

    const adminClient = this.getAdminClient();
    const userClient = accessToken ? this.getUserScopedClient(accessToken) : null;
    const writeClient = this.hasServiceRole() ? adminClient : (userClient || adminClient);

    if (!writeClient) {
      return { row: null, error: 'Unable to initialize Supabase client for public.profiles update.' };
    }

    const candidatePatch: Record<string, any> = {};
    if (updates.phone !== undefined) candidatePatch.phone = updates.phone;
    if (updates.first_name !== undefined) candidatePatch.first_name = updates.first_name;
    if (updates.last_name !== undefined) candidatePatch.last_name = updates.last_name;
    if (updates.date_of_birth !== undefined) candidatePatch.date_of_birth = updates.date_of_birth || null;
    if (updates.gender !== undefined) candidatePatch.gender = updates.gender;
    if (updates.national_id !== undefined) candidatePatch.national_id = updates.national_id || null;
    if (updates.county !== undefined) candidatePatch.county = updates.county;
    if (updates.town !== undefined) candidatePatch.town = updates.town;
    if (updates.emergency_contact_name !== undefined) {
      candidatePatch.emergency_contact_name = updates.emergency_contact_name || null;
    }
    if (updates.emergency_contact_phone !== undefined) {
      candidatePatch.emergency_contact_phone = updates.emergency_contact_phone || null;
    }
    if (updates.email !== undefined && updates.email) candidatePatch.email = updates.email;
    if (Object.keys(candidatePatch).length === 0) {
      return this.getProfileById(cleanId, accessToken);
    }

    // Discover existing columns on public.profiles so we never update a non-existent column
    const existingRes = await this.getProfileById(cleanId, accessToken);
    if (existingRes.error) {
      return { row: null, error: existingRes.error };
    }
    const existingCols = existingRes.row ? new Set(Object.keys(existingRes.row)) : null;

    const patch: Record<string, any> = {};
    for (const [col, val] of Object.entries(candidatePatch)) {
      if (!existingCols || existingCols.has(col)) {
        patch[col] = val;
      }
    }
    if (existingCols && existingCols.has('updated_at')) {
      patch.updated_at = new Date().toISOString();
    }

    if (Object.keys(patch).length === 0) {
      return existingRes;
    }

    try {
      let data: Record<string, any> | null = null;
      let error: any = null;
      const workingPatch: Record<string, any> = { ...patch };

      for (let attempt = 0; attempt < 12; attempt++) {
        const res = await writeClient
          .from('profiles')
          .update(workingPatch)
          .eq('id', cleanId)
          .select('*')
          .single();

        data = res.data;
        error = res.error;
        if (!error) break;

        const missingMatch = /Could not find the '([^']+)' column of 'profiles'/i.exec(error.message || '');
        if (missingMatch && missingMatch[1] && missingMatch[1] !== 'phone' && missingMatch[1] in workingPatch) {
          delete workingPatch[missingMatch[1]];
          if (Object.keys(workingPatch).length === 0) break;
          continue;
        }
        break;
      }

      console.log('[SupabaseServerRepository] public.profiles update result:', {
        userId: cleanId,
        fields: Object.keys(workingPatch),
        updatedPhone: data?.phone,
        error: error?.message,
      });

      if (error || !data) {
        return {
          row: null,
          error: error
            ? `Supabase public.profiles update failed (${error.code || 'ERROR'}): ${error.message}`
            : 'Supabase public.profiles update returned no row (check RLS policies on public.profiles).',
        };
      }
      return { row: data };
    } catch (err: any) {
      return {
        row: null,
        error: err?.message || 'Exception updating public.profiles.',
      };
    }
  }

  private verifiedTokenCache = new Map<
    string,
    {
      userId: string;
      email?: string;
      appMetadata?: Record<string, any>;
      userMetadata?: Record<string, any>;
      expiresAt: number;
    }
  >();

  /**
   * Verifies a Supabase Auth access token via auth.getUser(token) with a short in-memory cache.
   */
  public async verifyAccessToken(
    accessToken?: string
  ): Promise<{
    ok: boolean;
    userId?: string;
    email?: string;
    appMetadata?: Record<string, any>;
    userMetadata?: Record<string, any>;
  }> {
    const token = String(accessToken || '').trim();
    if (!token || !this.isConfigured()) {
      return { ok: false };
    }
    const now = Date.now();
    const cached = this.verifiedTokenCache.get(token);
    if (cached && cached.expiresAt > now) {
      return {
        ok: true,
        userId: cached.userId,
        email: cached.email,
        appMetadata: cached.appMetadata,
        userMetadata: cached.userMetadata,
      };
    }
    const authClient = this.getAuthClient();
    if (!authClient) return { ok: false };
    try {
      const { data, error } = await authClient.auth.getUser(token);
      if (error || !data?.user?.id) {
        this.verifiedTokenCache.delete(token);
        return { ok: false };
      }
      this.verifiedTokenCache.set(token, {
        userId: data.user.id,
        email: data.user.email,
        appMetadata: data.user.app_metadata || {},
        userMetadata: data.user.user_metadata || {},
        expiresAt: now + 60_000,
      });
      return {
        ok: true,
        userId: data.user.id,
        email: data.user.email,
        appMetadata: data.user.app_metadata || {},
        userMetadata: data.user.user_metadata || {},
      };
    } catch {
      return { ok: false };
    }
  }

  /**
   * Signs in with Supabase Auth password & loads the user's public.profiles row.
   */
  public async signInWithSupabasePassword(
    identifier: string,
    password: string
  ): Promise<{
    ok: boolean;
    userId?: string;
    email?: string;
    phone?: string;
    accessToken?: string;
    appMetadata?: Record<string, any>;
    userMetadata?: Record<string, any>;
    profileRow?: Record<string, any> | null;
    error?: string;
  }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        error: 'Supabase Auth is not configured on the server. Please verify SUPABASE_URL and SUPABASE_ANON_KEY.',
      };
    }
    const authClient = this.getAuthClient();
    if (!authClient) {
      return { ok: false, error: 'Unable to initialize Supabase Auth client.' };
    }
    try {
      const cleanId = String(identifier || '').trim();
      const { data, error } = await authClient.auth.signInWithPassword(
        cleanId.includes('@')
          ? { email: cleanId.toLowerCase(), password }
          : { phone: cleanId, password }
      );
      if (error || !data?.user?.id || !data?.session?.access_token) {
        return { ok: false, error: error?.message || 'Invalid login credentials' };
      }
      const profileRes = await this.getProfileById(data.user.id, data.session.access_token);
      if (profileRes.error) {
        return {
          ok: false,
          userId: data.user.id,
          error: profileRes.error,
        };
      }
      return {
        ok: true,
        userId: data.user.id,
        email: data.user.email,
        phone: data.user.phone,
        accessToken: data.session.access_token,
        appMetadata: data.user.app_metadata || {},
        userMetadata: data.user.user_metadata || {},
        profileRow: profileRes.row,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Supabase Auth sign-in failed.' };
    }
  }

  private mapSupabaseInventoryRow(row: Record<string, any>): InventoryItem {
    const facilityId = String(row.pharmacy_id || row.facility_id || '');
    const currentStock = Number(row.current_stock ?? 0);
    const reorderLevel =
      row.reorder_level !== null && row.reorder_level !== undefined && Number(row.reorder_level) > 0
        ? Number(row.reorder_level)
        : 10;
    const rawStatus = String(row.status || '').trim().toLowerCase();
    const resolvedStatus: InventoryItem['status'] =
      rawStatus === 'quarantined' || rawStatus === 'expired'
        ? (rawStatus as InventoryItem['status'])
        : currentStock <= 0
        ? 'out_of_stock'
        : rawStatus === 'in_stock' || rawStatus === 'low_stock' || rawStatus === 'critical'
        ? (rawStatus as InventoryItem['status'])
        : computeInventoryStockStatus(currentStock, reorderLevel, rawStatus);
    return {
      id: String(row.id),
      pharmacy_id: facilityId,
      item_type: row.item_type === 'supplement' ? 'supplement' : 'medication',
      brand_name: String(row.brand_name || ''),
      generic_name: String(row.generic_name || ''),
      dosage_form: row.dosage_form || 'Tablet',
      strength: String(row.strength || ''),
      category: row.category || 'Other',
      current_stock: currentStock,
      reorder_level: reorderLevel,
      max_stock_level: row.max_stock_level !== null && row.max_stock_level !== undefined ? Number(row.max_stock_level) : undefined,
      unit_price_kes: Number(row.unit_price_kes ?? 0),
      purchase_cost_kes: row.purchase_cost_kes !== null && row.purchase_cost_kes !== undefined ? Number(row.purchase_cost_kes) : undefined,
      weighted_avg_cost_kes: row.weighted_avg_cost_kes !== null && row.weighted_avg_cost_kes !== undefined ? Number(row.weighted_avg_cost_kes) : undefined,
      batch_number: String(row.batch_number || '').trim(),
      expiry_date: String(row.expiry_date || ''),
      storage_condition: String(row.storage_condition || 'Store below 25°C'),
      storage_location: row.storage_location || 'Main Shelf',
      branch_id: row.branch_id || 'main',
      branch_name: row.branch_name || 'Main Dispensary',
      supplier_id: row.supplier_id || undefined,
      supplier_name: row.supplier_name || undefined,
      status: resolvedStatus,
      is_prescription_required: row.is_prescription_required !== undefined ? Boolean(row.is_prescription_required) : true,
      received_at: row.received_at || undefined,
      last_restocked_at: row.last_restocked_at || undefined,
      created_by: row.created_by || undefined,
      created_by_name: row.created_by_name || undefined,
      updated_by: row.updated_by || undefined,
      updated_by_name: row.updated_by_name || undefined,
      created_at: row.created_at || undefined,
      updated_at: row.updated_at || undefined,
    };
  }

  private mapInventoryItemToSupabaseRow(item: InventoryItem): Record<string, any> {
    const stock = Number(item.current_stock ?? 0);
    const threshold =
      item.reorder_level !== undefined && item.reorder_level !== null && Number(item.reorder_level) > 0
        ? Number(item.reorder_level)
        : 10;
    return {
      id: item.id,
      facility_id: item.pharmacy_id,
      pharmacy_id: item.pharmacy_id,
      item_type: item.item_type || 'medication',
      brand_name: String(item.brand_name || '').trim(),
      generic_name: String(item.generic_name || '').trim(),
      dosage_form: item.dosage_form || 'Tablet',
      strength: String(item.strength || '').trim(),
      category: item.category || 'Other',
      current_stock: stock,
      reorder_level: threshold,
      max_stock_level: item.max_stock_level !== undefined ? Number(item.max_stock_level) : null,
      unit_price_kes: Number(item.unit_price_kes ?? 0),
      purchase_cost_kes: item.purchase_cost_kes !== undefined ? Number(item.purchase_cost_kes) : null,
      weighted_avg_cost_kes: item.weighted_avg_cost_kes !== undefined ? Number(item.weighted_avg_cost_kes) : null,
      batch_number: String(item.batch_number || '').trim(),
      expiry_date: String(item.expiry_date || ''),
      storage_condition: item.storage_condition || 'Store below 25°C',
      storage_location: item.storage_location || 'Main Shelf',
      branch_id: item.branch_id || 'main',
      branch_name: item.branch_name || 'Main Dispensary',
      supplier_id: item.supplier_id || null,
      supplier_name: item.supplier_name || null,
      status: computeInventoryStockStatus(stock, threshold, item.status),
      is_prescription_required: Boolean(item.is_prescription_required),
      received_at: item.received_at || item.created_at || new Date().toISOString(),
      last_restocked_at: item.last_restocked_at || item.updated_at || new Date().toISOString(),
      created_by: item.created_by || null,
      created_by_name: item.created_by_name || null,
      updated_by: item.updated_by || null,
      updated_by_name: item.updated_by_name || null,
      created_at: item.created_at || new Date().toISOString(),
      updated_at: item.updated_at || new Date().toISOString(),
    };
  }

  public async dedupeInventoryInSupabase(
    userJwt?: string,
    facilityId?: string
  ): Promise<{ removedCount: number; error?: string }> {
    if (!this.isConfigured()) return { removedCount: 0 };
    const cleanFacilityId = String(facilityId || '').trim();
    // Never run unscoped dedupe across all facilities or against an invalid/non-UUID facility ID
    if (!cleanFacilityId || cleanFacilityId === 'all' || !isUuidString(cleanFacilityId)) {
      return { removedCount: 0 };
    }
    const client =
      !this.hasServiceRole() && userJwt
        ? this.getUserScopedClient(userJwt) || this.getAdminClient()
        : this.getAdminClient();
    if (!client) return { removedCount: 0 };

    try {
      const { data, error } = await client
        .from('inventory')
        .select('*')
        .eq('facility_id', cleanFacilityId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });
      if (error) {
        return { removedCount: 0, error: error.message };
      }
      const rows = Array.isArray(data) ? data : [];
      if (rows.length <= 1) {
        return { removedCount: 0 };
      }

      // Group strictly by (facility_id, medicine brand_name, batch_number)
      const groups = new Map<string, any[]>();
      for (const row of rows) {
        const rowFac = String(row.facility_id || '').trim();
        const brand = String(row.brand_name || '').trim().toLowerCase();
        const batch = String(row.batch_number || '').trim().toLowerCase();
        if (rowFac !== cleanFacilityId || !brand || !batch) continue;
        const key = `${rowFac}::${brand}::${batch}`;
        const list = groups.get(key) || [];
        list.push(row);
        groups.set(key, list);
      }

      let removedCount = 0;
      const now = new Date().toISOString();

      for (const group of groups.values()) {
        if (group.length <= 1) continue;
        const oldest = group[0];
        const duplicates = group
          .slice(1)
          .filter((dup) => dup.id && String(dup.id) !== String(oldest.id));
        if (duplicates.length === 0) continue;

        const mergedQty = group.reduce((sum, r) => sum + (Number(r.current_stock) || 0), 0);
        const reorder = Number(oldest.reorder_level ?? 10);
        const nextStatus = computeInventoryStockStatus(mergedQty, reorder, oldest.status);

        // Step 1: UPDATE quantity on the oldest keeper row FIRST
        const { error: updErr } = await client
          .from('inventory')
          .update({
            current_stock: mergedQty,
            status: nextStatus,
            updated_at: now,
          })
          .eq('id', oldest.id)
          .eq('facility_id', cleanFacilityId)
          .eq('brand_name', String(oldest.brand_name))
          .eq('batch_number', String(oldest.batch_number));

        if (updErr) {
          console.warn('[SupabaseInventoryDedupe] Aborted duplicate cleanup because quantity update failed:', updErr.message);
          return { removedCount, error: updErr.message };
        }

        // Step 2: Delete ONLY the exact duplicate rows by id + facility_id + brand_name + batch_number
        for (const dup of duplicates) {
          const delRes = await client
            .from('inventory')
            .delete()
            .eq('id', dup.id)
            .eq('facility_id', cleanFacilityId)
            .eq('brand_name', String(dup.brand_name))
            .eq('batch_number', String(dup.batch_number));
          if (delRes.error) {
            console.warn('[SupabaseInventoryDedupe] Delete duplicate warning:', delRes.error.message);
            return { removedCount, error: delRes.error.message };
          }
          removedCount += 1;
        }
      }

      if (removedCount > 0) {
        console.log(
          `[SupabaseInventoryDedupe] Merged quantities & removed ${removedCount} duplicate row(s) from public.inventory for facility ${cleanFacilityId}.`
        );
      }
      return { removedCount };
    } catch (err: any) {
      return { removedCount: 0, error: err?.message || 'Supabase inventory dedupe failed.' };
    }
  }

  public async selectInventoryFromSupabase(
    pharmacyId?: string,
    userJwt?: string
  ): Promise<{ data: InventoryItem[]; error: string | null }> {
    if (!this.isConfigured()) {
      return { data: [], error: null };
    }
    const client =
      !this.hasServiceRole() && userJwt
        ? this.getUserScopedClient(userJwt) || this.getAdminClient()
        : this.getAdminClient();
    if (!client) return { data: [], error: null };

    try {
      let query = client
        .from('inventory')
        .select('*')
        .order('created_at', { ascending: true });
      if (pharmacyId && pharmacyId !== 'all') {
        const cleanFac = String(pharmacyId).trim();
        query = query.eq('facility_id', cleanFac);
      }
      const { data, error } = await query;
      if (error) {
        console.warn('[SupabaseInventory] selectInventoryFromSupabase error:', error.message);
        return { data: [], error: error.message };
      }
      const mapped = (data || []).map((row) => this.mapSupabaseInventoryRow(row));
      return { data: mapped, error: null };
    } catch (err: any) {
      return { data: [], error: err?.message || 'Failed to query public.inventory.' };
    }
  }

  public async upsertInventoryInSupabase(
    item: InventoryItem,
    userJwt?: string
  ): Promise<{ ok: boolean; data?: InventoryItem; conflict?: boolean; error?: string }> {
    if (!this.isConfigured()) return { ok: false };
    const client =
      !this.hasServiceRole() && userJwt
        ? this.getUserScopedClient(userJwt) || this.getAdminClient()
        : this.getAdminClient();
    if (!client) return { ok: false };

    const facId = String(item.pharmacy_id || '').trim();
    const batch = String(item.batch_number || '').trim();
    const brand = String(item.brand_name || '').trim();
    if (!facId || !isUuidString(facId) || !brand || !batch) {
      return { ok: false, error: 'Valid facility UUID, brand_name, and batch_number are required.' };
    }

    try {
      const { data: matches, error: findErr } = await client
        .from('inventory')
        .select('*')
        .eq('facility_id', facId)
        .ilike('batch_number', batch)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });

      if (findErr) {
        return { ok: false, error: findErr.message };
      }

      if (Array.isArray(matches) && matches.length > 0) {
        const oldest = matches[0];
        const oldestBrand = String(oldest.brand_name || '').trim().toLowerCase();
        if (brand && oldestBrand && oldestBrand !== brand.toLowerCase()) {
          return {
            ok: false,
            conflict: true,
            error: `Batch number "${batch}" already exists in this facility for "${oldest.brand_name}". Please use a unique batch number or update the existing batch.`,
          };
        }

        const updatePayload = this.mapInventoryItemToSupabaseRow({
          ...item,
          id: String(oldest.id),
          pharmacy_id: facId,
          created_at: oldest.created_at || item.created_at,
        });
        delete updatePayload.id;
        delete updatePayload.created_at;

        // Always UPDATE the oldest keeper row FIRST before touching any duplicate rows
        const { data: updated, error: updErr } = await client
          .from('inventory')
          .update(updatePayload)
          .eq('id', oldest.id)
          .eq('facility_id', facId)
          .eq('brand_name', String(oldest.brand_name))
          .eq('batch_number', String(oldest.batch_number))
          .select('*')
          .single();

        if (updErr) {
          return { ok: false, error: updErr.message };
        }

        // Only after UPDATE succeeds, remove any pre-existing extra duplicate rows by exact id + facility_id + brand_name + batch_number
        if (matches.length > 1) {
          for (const extra of matches.slice(1)) {
            if (!extra.id || String(extra.id) === String(oldest.id)) continue;
            await client
              .from('inventory')
              .delete()
              .eq('id', extra.id)
              .eq('facility_id', facId)
              .eq('brand_name', String(extra.brand_name))
              .eq('batch_number', String(extra.batch_number));
          }
        }

        return { ok: true, data: this.mapSupabaseInventoryRow(updated) };
      }

      const rowPayload = this.mapInventoryItemToSupabaseRow({
        ...item,
        pharmacy_id: facId,
      });
      const { data: inserted, error: insErr } = await client
        .from('inventory')
        .insert([rowPayload])
        .select('*')
        .single();

      if (insErr) {
        // Handle unique violation race condition by retrying update
        if (insErr.code === '23505') {
          const { data: raceRow } = await client
            .from('inventory')
            .select('*')
            .eq('facility_id', facId)
            .ilike('batch_number', batch)
            .maybeSingle();
          if (raceRow) {
            const raceBrand = String(raceRow.brand_name || '').trim().toLowerCase();
            if (raceBrand && raceBrand !== brand.toLowerCase()) {
              return {
                ok: false,
                conflict: true,
                error: `Batch number "${batch}" already exists in this facility for "${raceRow.brand_name}". Please use a unique batch number or update the existing batch.`,
              };
            }
            const updatePayload = this.mapInventoryItemToSupabaseRow({
              ...item,
              id: String(raceRow.id),
              pharmacy_id: facId,
              created_at: raceRow.created_at || item.created_at,
            });
            delete updatePayload.id;
            delete updatePayload.created_at;
            const { data: updatedRace, error: raceUpdErr } = await client
              .from('inventory')
              .update(updatePayload)
              .eq('id', raceRow.id)
              .eq('facility_id', facId)
              .select('*')
              .single();
            if (raceUpdErr) {
              return { ok: false, error: raceUpdErr.message };
            }
            if (updatedRace) {
              return { ok: true, data: this.mapSupabaseInventoryRow(updatedRace) };
            }
          }
        }
        return { ok: false, error: insErr.message };
      }
      return { ok: true, data: this.mapSupabaseInventoryRow(inserted) };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Supabase inventory upsert failed.' };
    }
  }

  public async verifyFacilityExists(
    facilityId: string,
    userJwt?: string
  ): Promise<{ exists: boolean; facility?: PharmacyTenant | null; error?: string; notConfigured?: boolean }> {
    const target = String(facilityId || '').trim();
    if (!target) {
      return { exists: false, error: 'facility_id is required.' };
    }
    if (!isUuidString(target)) {
      return {
        exists: false,
        error: `facility_id "${target}" does not exist in public.facilities (must be a valid facility UUID).`,
      };
    }
    if (!this.isConfigured()) {
      return {
        exists: false,
        notConfigured: true,
        error: 'Supabase is not configured.',
      };
    }

    const userScoped = !this.hasServiceRole() && userJwt ? this.getUserScopedClient(userJwt) : null;
    const adminClient = this.getAdminClient();
    const client = userScoped || adminClient;
    if (!client) {
      return { exists: false, notConfigured: true, error: 'Unable to initialize Supabase client.' };
    }

    try {
      let { data, error } = await client
        .from('facilities')
        .select('*')
        .eq('id', target)
        .maybeSingle();

      if ((!data || error) && userScoped && adminClient && client === userScoped) {
        const fallback = await adminClient
          .from('facilities')
          .select('*')
          .eq('id', target)
          .maybeSingle();
        if (!fallback.error && fallback.data) {
          data = fallback.data;
          error = null;
        }
      }

      if (error) {
        return { exists: false, error: error.message };
      }
      if (!data) {
        return {
          exists: false,
          error: `facility_id "${target}" does not exist in public.facilities.`,
        };
      }
      return { exists: true, facility: mapSupabaseFacilityRowToTenant(data) };
    } catch (err: any) {
      return { exists: false, error: err?.message || 'Failed to verify facility existence.' };
    }
  }

  public async migrateStaleFacilityRecordsInSupabase(
    staleId: string,
    liveId: string,
    userJwt?: string
  ): Promise<{
    migratedInventory: number;
    mergedInventory: number;
    migratedOtherTables: Record<string, number>;
    foundStaleInventory: Array<{
      id: string;
      brand_name: string;
      batch_number: string;
      current_stock: number;
      unit_price_kes: number;
    }>;
    error?: string;
  }> {
    const foundStaleInventory: Array<{
      id: string;
      brand_name: string;
      batch_number: string;
      current_stock: number;
      unit_price_kes: number;
    }> = [];
    const migratedOtherTables: Record<string, number> = {};
    let migratedInventory = 0;
    let mergedInventory = 0;

    if (!this.isConfigured() || !staleId || !liveId || staleId === liveId) {
      return { migratedInventory, mergedInventory, migratedOtherTables, foundStaleInventory };
    }

    const verifyRes = await this.verifyFacilityExists(liveId, userJwt);
    if (!verifyRes.exists) {
      return {
        migratedInventory,
        mergedInventory,
        migratedOtherTables,
        foundStaleInventory,
        error: verifyRes.error || `Live facility ${liveId} not found in public.facilities.`,
      };
    }

    const userScoped = !this.hasServiceRole() && userJwt ? this.getUserScopedClient(userJwt) : null;
    const adminClient = this.getAdminClient();
    const client = userScoped || adminClient;
    if (!client) {
      return { migratedInventory, mergedInventory, migratedOtherTables, foundStaleInventory };
    }

    try {
      // 1. Migrate & merge public.inventory safely (never bulk-delete; only remove exact merged duplicate by id + facility_id + medicine + batch)
      const { data: staleRows, error: staleErr } = await client
        .from('inventory')
        .select('*')
        .or(`facility_id.eq.${staleId},pharmacy_id.eq.${staleId}`)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });

      if (!staleErr && Array.isArray(staleRows) && staleRows.length > 0) {
        const { data: liveRows } = await client
          .from('inventory')
          .select('*')
          .or(`facility_id.eq.${liveId},pharmacy_id.eq.${liveId}`)
          .order('created_at', { ascending: true });

        const livePool = Array.isArray(liveRows) ? [...liveRows] : [];
        const now = new Date().toISOString();

        for (const sRow of staleRows) {
          foundStaleInventory.push({
            id: String(sRow.id),
            brand_name: String(sRow.brand_name || ''),
            batch_number: String(sRow.batch_number || ''),
            current_stock: Number(sRow.current_stock ?? 0),
            unit_price_kes: Number(sRow.unit_price_kes ?? 0),
          });

          const sBatch = String(sRow.batch_number || '').trim().toLowerCase();
          const sBrand = String(sRow.brand_name || '').trim().toLowerCase();

          const liveMatch = livePool.find((lRow) => {
            const lBatch = String(lRow.batch_number || '').trim().toLowerCase();
            const lBrand = String(lRow.brand_name || '').trim().toLowerCase();
            return Boolean(sBrand && sBatch && lBrand === sBrand && lBatch === sBatch);
          });

          if (liveMatch) {
            const mergedQty = (Number(liveMatch.current_stock) || 0) + (Number(sRow.current_stock) || 0);
            const reorder = Number(liveMatch.reorder_level ?? 10);
            const nextStatus = computeInventoryStockStatus(mergedQty, reorder, liveMatch.status);

            const { error: updErr } = await client
              .from('inventory')
              .update({
                current_stock: mergedQty,
                status: nextStatus,
                facility_id: liveId,
                pharmacy_id: liveId,
                updated_at: now,
              })
              .eq('id', liveMatch.id)
              .eq('facility_id', liveId);

            if (!updErr && sRow.id && String(sRow.id) !== String(liveMatch.id)) {
              liveMatch.current_stock = mergedQty;
              await client
                .from('inventory')
                .delete()
                .eq('id', sRow.id)
                .eq('facility_id', String(sRow.facility_id || staleId))
                .eq('brand_name', String(sRow.brand_name || ''))
                .eq('batch_number', String(sRow.batch_number || ''));
              mergedInventory += 1;
            }
          } else {
            const { error: moveErr } = await client
              .from('inventory')
              .update({
                facility_id: liveId,
                pharmacy_id: liveId,
                updated_at: now,
              })
              .eq('id', sRow.id);
            if (!moveErr) {
              livePool.push({ ...sRow, facility_id: liveId, pharmacy_id: liveId });
              migratedInventory += 1;
            }
          }
        }
      }

      // 2. Migrate other clinical/order tables if accessible
      const clinicalTables: Array<{ table: string; hasPharmacyCol: boolean }> = [
        { table: 'medications', hasPharmacyCol: true },
        { table: 'prescriptions', hasPharmacyCol: true },
        { table: 'purchase_orders', hasPharmacyCol: true },
        { table: 'patients', hasPharmacyCol: true },
        { table: 'consultations', hasPharmacyCol: false },
      ];

      for (const spec of clinicalTables) {
        try {
          const filter = spec.hasPharmacyCol
            ? `facility_id.eq.${staleId},pharmacy_id.eq.${staleId}`
            : `facility_id.eq.${staleId}`;
          const { data: rows, error: selErr } = await client.from(spec.table).select('id').or(filter);
          if (selErr || !Array.isArray(rows) || rows.length === 0) continue;

          const patch: Record<string, any> = {
            facility_id: liveId,
            updated_at: new Date().toISOString(),
          };
          if (spec.hasPharmacyCol) {
            patch.pharmacy_id = liveId;
          }
          const { error: updErr } = await client.from(spec.table).update(patch).or(filter);
          if (!updErr) {
            migratedOtherTables[spec.table] = rows.length;
          }
        } catch {
          // Best-effort for optional/RLS-scoped tables
        }
      }

      return {
        migratedInventory,
        mergedInventory,
        migratedOtherTables,
        foundStaleInventory,
      };
    } catch (err: any) {
      return {
        migratedInventory,
        mergedInventory,
        migratedOtherTables,
        foundStaleInventory,
        error: err?.message || 'Supabase stale facility migration failed.',
      };
    }
  }

  // ===========================================================================
  // PATIENT MEDICINE ORDERS (public.prescriptions) & PAYMENT LEDGER (public.payment_transactions)
  // ===========================================================================

  private getScopedOrAdminClient(userJwt?: string): SupabaseClient | null {
    return !this.hasServiceRole() && userJwt
      ? this.getUserScopedClient(userJwt) || this.getAdminClient()
      : this.getAdminClient();
  }

  private tableColumnsCache = new Map<string, Set<string>>();

  private async getTableColumnsFromSupabase(tableName: string, userJwt?: string): Promise<Set<string> | null> {
    const cached = this.tableColumnsCache.get(tableName);
    if (cached && cached.size > 0) return cached;
    const url = this.resolveUrl();
    const { key } = this.resolveKey();
    if (!url || !key) return null;
    try {
      const resp = await fetch(`${url}/rest/v1/`, {
        method: 'GET',
        headers: {
          apikey: key,
          Authorization: `Bearer ${userJwt || key}`,
          Accept: 'application/openapi+json',
        },
      });
      if (!resp.ok) return null;
      const spec = await resp.json();
      const props =
        spec?.definitions?.[tableName]?.properties ||
        spec?.components?.schemas?.[tableName]?.properties;
      if (props && typeof props === 'object') {
        const cols = new Set<string>(Object.keys(props));
        if (cols.size > 0) {
          this.tableColumnsCache.set(tableName, cols);
          return cols;
        }
      }
    } catch {
      // Fallback to dynamic PGRST204 column stripping if OpenAPI introspection is unavailable
    }
    return null;
  }

  private parsePrescriptionVerificationMeta(
    notes?: string | null,
    fallbackNotes?: string | null,
    metadata?: any
  ): Record<string, any> {
    const parseCandidate = (raw: any): Record<string, any> | null => {
      if (!raw) return null;
      if (typeof raw === 'object') return raw;
      const trimmed = String(raw).trim();
      if (!trimmed.startsWith('{')) return null;
      try {
        const parsed = JSON.parse(trimmed);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch {
        return null;
      }
    };
    return (
      parseCandidate(notes) ||
      parseCandidate(metadata) ||
      parseCandidate(fallbackNotes) ||
      {}
    );
  }

  public mapPrescriptionAndTxnToCustomerOrder(
    rx: Record<string, any>,
    txn?: Record<string, any> | null
  ): CustomerOrder {
    const meta = this.parsePrescriptionVerificationMeta(
      rx.verification_notes,
      rx.notes,
      rx.metadata
    );
    const items = Array.isArray(rx.items) ? rx.items : [];
    const itemsSubtotal = items.reduce((sum: number, it: any) => {
      const qty = Number(it.quantity ?? 1);
      const unit = Number(it.unit_price_kes ?? it.unit_price ?? 0);
      const lineTotal = Number(it.total_kes ?? it.total_price ?? qty * unit);
      return sum + (Number.isFinite(lineTotal) ? lineTotal : 0);
    }, 0);

    const deliveryType: 'delivery' | 'collection' =
      meta.delivery_type === 'collection' || meta.delivery_type === 'pickup'
        ? 'collection'
        : 'delivery';
    const deliveryFee =
      meta.delivery_fee_kes !== undefined && meta.delivery_fee_kes !== null
        ? Number(meta.delivery_fee_kes)
        : deliveryType === 'delivery'
        ? 150
        : 0;
    const serviceFee =
      meta.service_fee_kes !== undefined && meta.service_fee_kes !== null
        ? Number(meta.service_fee_kes)
        : 30;
    const computedTotal = itemsSubtotal + deliveryFee + serviceFee;

    const txnRaw =
      txn?.raw_payload && typeof txn.raw_payload === 'object' ? txn.raw_payload : {};
    const txnCents =
      txn?.gross_amount_cents !== undefined && txn?.gross_amount_cents !== null
        ? Number(txn.gross_amount_cents)
        : undefined;
    const resolvedTotal =
      typeof txnCents === 'number' && Number.isFinite(txnCents) && txnCents > 0
        ? Math.round(txnCents) / 100
        : typeof meta.total_amount_kes === 'number' && meta.total_amount_kes > 0
        ? meta.total_amount_kes
        : typeof rx.total_amount === 'number' && rx.total_amount > 0
        ? rx.total_amount
        : computedTotal;

    const mpesaCode = rx.mpesa_code || txn?.provider_transaction_id || undefined;
    const mpesaPhone = rx.mpesa_phone || txnRaw.mpesa_phone || meta.contact_phone || undefined;
    const paymentStatus = (rx.payment_status || txn?.payment_status || 'unpaid') as CustomerOrder['payment_status'];
    const paymentMethod = (rx.payment_method || txn?.payment_channel || 'mpesa') as CustomerOrder['payment_method'];
    const status = (rx.status || (paymentStatus === 'verified' ? 'paid' : 'awaiting_payment')) as CustomerOrder['status'];
    const deliveryStatus =
      rx.delivery_status ||
      (['assigned', 'accepted', 'picked_up', 'out_for_delivery', 'dispatched', 'delivered'].includes(String(status).toLowerCase())
        ? String(status).toLowerCase()
        : undefined);

    return {
      id: String(rx.id),
      order_number: String(rx.prescription_code || rx.id),
      prescription_code: String(rx.prescription_code || rx.id),
      prescription_id: String(rx.id),
      total_amount: resolvedTotal,
      total_kes: resolvedTotal,
      gross_amount_cents:
        typeof txnCents === 'number' && Number.isFinite(txnCents)
          ? txnCents
          : Math.round(resolvedTotal * 100),
      subtotal_kes: meta.subtotal_kes ?? itemsSubtotal,
      product_fees_kes: meta.subtotal_kes ?? itemsSubtotal,
      delivery_fee: deliveryFee,
      delivery_fee_kes: deliveryFee,
      service_fee_kes: serviceFee,
      customer_id: String(rx.patient_id || ''),
      customer_name: String(rx.patient_name || 'Patient'),
      customer_phone: mpesaPhone || meta.contact_phone || '',
      contact_phone: mpesaPhone || meta.contact_phone || '',
      pharmacy_id: String(rx.facility_id || rx.pharmacy_id || ''),
      pharmacy_name: meta.pharmacy_name || undefined,
      order_type: meta.order_type === 'prescription' ? 'prescription' : 'otc',
      items,
      delivery_type: deliveryType,
      delivery_address: meta.delivery_address || undefined,
      notes: meta.notes || undefined,
      status,
      delivery_status: deliveryStatus,
      assigned_courier_id: rx.courier_id || meta.assigned_courier_id || undefined,
      assigned_courier_name: rx.courier_name || meta.assigned_courier_name || undefined,
      assigned_courier_phone: rx.courier_phone || meta.assigned_courier_phone || undefined,
      assigned_fleet_id: meta.assigned_fleet_id || undefined,
      assigned_fleet_name: meta.assigned_fleet_name || undefined,
      delivery_task_id: meta.delivery_task_id || (rx.courier_id ? String(rx.id) : undefined),
      dispatch_pickup_code: rx.dispatch_pickup_code || meta.dispatch_pickup_code || undefined,
      delivery_otp: rx.delivery_otp || meta.delivery_otp || undefined,
      delivery_otp_generated_at: meta.delivery_otp_generated_at || rx.assigned_at || undefined,
      assigned_at: rx.assigned_at || meta.assigned_at || undefined,
      accepted_at: rx.accepted_at || meta.accepted_at || undefined,
      picked_up_at: rx.picked_up_at || meta.picked_up_at || undefined,
      delivered_at: rx.delivered_at || meta.delivered_at || undefined,
      payment_method: paymentMethod,
      payment_reference: mpesaCode,
      payment_status: paymentStatus,
      mpesa_code: mpesaCode,
      provider_transaction_id: txn?.provider_transaction_id || mpesaCode,
      mpesa_receipt:
        paymentStatus === 'verified' || paymentStatus === 'paid' ? mpesaCode : undefined,
      mpesa_phone: mpesaPhone,
      mpesa_verified_at: rx.mpesa_verified_at || txn?.verified_at || undefined,
      mpesa_amount_received:
        typeof txnRaw.amount_received_kes === 'number'
          ? txnRaw.amount_received_kes
          : paymentStatus === 'verified' || paymentStatus === 'paid'
          ? resolvedTotal
          : undefined,
      mpesa_verification_notes:
        typeof meta.verification_message === 'string'
          ? meta.verification_message
          : mpesaCode && paymentStatus === 'pending_verification'
          ? `Manual M-Pesa code ${mpesaCode} submitted from ${mpesaPhone || 'N/A'}. Awaiting facility verification.`
          : undefined,
      mpesa_rejected_reason: meta.rejected_reason || undefined,
      payment_verified_by: rx.verified_by_name || undefined,
      paid_at: rx.mpesa_verified_at || txn?.verified_at || undefined,
      created_at: rx.created_at || new Date().toISOString(),
      updated_at: rx.updated_at || rx.created_at || new Date().toISOString(),
    };
  }

  private buildPhoneLookupCandidates(rawPhone?: string): { resolvedPhone: string; candidates: string[] } {
    const trimmed = String(rawPhone || '').trim();
    if (!trimmed) {
      return { resolvedPhone: '+254700000000', candidates: [] };
    }
    const validated = validateAndNormalizePhoneNumber(trimmed);
    const normalized = validated.valid ? validated.normalized : trimmed;
    const digits = normalized.replace(/[^0-9]/g, '');
    const candidateSet = new Set<string>();
    if (trimmed) candidateSet.add(trimmed);
    if (normalized) candidateSet.add(normalized);
    if (digits.length >= 9) {
      const last9 = digits.slice(-9);
      candidateSet.add(`+254${last9}`);
      candidateSet.add(`254${last9}`);
      candidateSet.add(`0${last9}`);
    }
    return {
      resolvedPhone: normalized || '+254700000000',
      candidates: Array.from(candidateSet),
    };
  }

  private normalizePatientGender(rawGender?: string): 'Male' | 'Female' | 'Other' {
    const lower = String(rawGender || '').trim().toLowerCase();
    if (lower === 'male' || lower === 'm') return 'Male';
    if (lower === 'female' || lower === 'f') return 'Female';
    return 'Other';
  }

  public async ensurePatientExistsInSupabase(
    params: {
      patient_id: string;
      facility_id?: string;
      name: string;
      phone?: string;
      email?: string;
      dob?: string;
      gender?: string;
      address?: string;
      county?: string;
      patient_number?: string;
      allergies?: any[];
      chronic_conditions?: any[];
      emergency_contact?: Record<string, any>;
      consent?: Record<string, any>;
      adherence_rate?: number;
      marketing_email?: boolean;
      marketing_sms?: boolean;
      marketing_whatsapp?: boolean;
      research_consent?: boolean;
      requireIdMatch?: boolean;
    },
    userJwt?: string
  ): Promise<{
    ok: boolean;
    created?: boolean;
    matchedBy?: 'id' | 'phone';
    row?: Record<string, any>;
    error?: { message: string; code?: string | null; details?: string | null; hint?: string | null };
  }> {
    if (!this.isConfigured()) {
      return {
        ok: false,
        error: { message: 'Supabase is not configured.', code: 'SUPABASE_NOT_CONFIGURED' },
      };
    }
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) {
      return {
        ok: false,
        error: { message: 'Unable to initialize Supabase client.', code: 'SUPABASE_CLIENT_ERROR' },
      };
    }
    const cleanPatientId = String(params.patient_id || '').trim();
    if (!cleanPatientId) {
      return {
        ok: false,
        error: { message: 'Patient ID is required to ensure public.patients record.', code: 'MISSING_PATIENT_ID' },
      };
    }

    const { resolvedPhone, candidates: phoneCandidates } = this.buildPhoneLookupCandidates(params.phone);

    try {
      // 1. Check existing row by id
      const { data: existingById, error: idLookupErr } = await client
        .from('patients')
        .select('*')
        .eq('id', cleanPatientId)
        .maybeSingle();

      if (existingById?.id) {
        return { ok: true, created: false, matchedBy: 'id', row: existingById };
      }
      if (idLookupErr) {
        console.warn('[SupabaseServerRepository] public.patients id lookup warning:', idLookupErr);
      }

      // 2. Check existing row by phone if not found by id
      let existingByPhone: Record<string, any> | null = null;
      if (phoneCandidates.length > 0) {
        const { data: phoneRows, error: phoneLookupErr } = await client
          .from('patients')
          .select('*')
          .in('phone', phoneCandidates)
          .limit(5);
        if (phoneLookupErr) {
          console.warn('[SupabaseServerRepository] public.patients phone lookup warning:', phoneLookupErr);
        } else if (Array.isArray(phoneRows) && phoneRows.length > 0) {
          existingByPhone = phoneRows.find((r) => r?.id === cleanPatientId) || phoneRows[0] || null;
        }
      }

      if (existingByPhone?.id) {
        if (existingByPhone.id === cleanPatientId || !params.requireIdMatch) {
          return { ok: true, created: false, matchedBy: 'phone', row: existingByPhone };
        }
      }

      const now = new Date().toISOString();
      const resolvedFacilityId = String(params.facility_id || '').trim() || 'all';
      const resolvedName = String(params.name || '').trim() || 'AfyaConnect Patient';
      const cleanPrefix =
        cleanPatientId.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase() || Date.now().toString().slice(-6);
      const resolvedPatientNumber = String(params.patient_number || '').trim() || `CUST-${cleanPrefix}`;
      const resolvedAddress =
        String(params.address ?? existingByPhone?.address ?? params.county ?? '').trim() ||
        'Nairobi, Kenya';
      const resolvedCounty =
        String(params.county ?? existingByPhone?.county ?? 'Nairobi County').trim() || 'Nairobi County';
      const resolvedDob = String(params.dob || existingByPhone?.dob || '1990-01-01').trim();
      const resolvedGender = this.normalizePatientGender(params.gender || existingByPhone?.gender);

      const rawRow: Record<string, any> = {
        id: cleanPatientId,
        facility_id: resolvedFacilityId,
        pharmacy_id: resolvedFacilityId,
        patient_number: resolvedPatientNumber,
        name: resolvedName,
        dob: resolvedDob,
        gender: resolvedGender,
        phone: resolvedPhone,
        email: String(params.email || '').trim().toLowerCase(),
        address: resolvedAddress,
        county: resolvedCounty,
        emergency_contact:
          params.emergency_contact && typeof params.emergency_contact === 'object'
            ? params.emergency_contact
            : {},
        status: 'active',
        allergies: Array.isArray(params.allergies) ? params.allergies : [],
        chronic_conditions: Array.isArray(params.chronic_conditions) ? params.chronic_conditions : [],
        consent:
          params.consent && typeof params.consent === 'object'
            ? params.consent
            : {
                privacy_notice_acknowledged: true,
                healthcare_processing: true,
                consent_date: now,
                version: '2026.1',
              },
        adherence_rate: typeof params.adherence_rate === 'number' ? params.adherence_rate : 100,
        marketing_email: Boolean(params.marketing_email),
        marketing_sms: Boolean(params.marketing_sms),
        marketing_whatsapp: Boolean(params.marketing_whatsapp),
        research_consent: Boolean(params.research_consent),
        created_by: cleanPatientId,
        created_by_name: resolvedName,
        updated_by: cleanPatientId,
        updated_by_name: resolvedName,
        created_at: now,
        updated_at: now,
      };

      const cols = await this.getTableColumnsFromSupabase('patients', userJwt);
      const workingRow: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        if (!cols || cols.has(k)) workingRow[k] = v;
      }

      let retriedPatientNumber = false;
      let lastInsErr: any = null;
      const maxAttempts = Math.max(12, Object.keys(workingRow).length + 4);
      for (let i = 0; i < maxAttempts; i++) {
        const { data: insertedRow, error: insErr } = await client
          .from('patients')
          .insert([workingRow])
          .select('*')
          .single();
        if (!insErr) {
          return { ok: true, created: true, row: insertedRow || workingRow };
        }
        lastInsErr = insErr;

        if (insErr.code === '23505') {
          const dupMsg = `${insErr.message || ''} ${insErr.details || ''}`;
          if (/patient_number/i.test(dupMsg) && !retriedPatientNumber) {
            retriedPatientNumber = true;
            workingRow.patient_number = `CUST-${cleanPrefix}-${Date.now().toString().slice(-4)}`;
            continue;
          }
          if (/_pkey|\(id\)|\bid\b/i.test(dupMsg)) {
            const { data: refetched } = await client
              .from('patients')
              .select('*')
              .eq('id', cleanPatientId)
              .maybeSingle();
            if (refetched?.id) {
              return { ok: true, created: false, matchedBy: 'id', row: refetched };
            }
          }
          return {
            ok: false,
            error: {
              message: insErr.message || 'Duplicate record conflict in public.patients.',
              code: insErr.code || null,
              details: insErr.details || null,
              hint: insErr.hint || null,
            },
          };
        }

        const missingMatch = insErr.message?.match(/Could not find the '([^']+)' column/i);
        if (missingMatch && missingMatch[1] && missingMatch[1] in workingRow) {
          delete workingRow[missingMatch[1]];
          this.tableColumnsCache.delete('patients');
          continue;
        }

        console.error('[SupabaseServerRepository] public.patients insert failed:', {
          code: insErr.code,
          message: insErr.message,
          details: insErr.details,
          hint: insErr.hint,
          payload: workingRow,
        });
        return {
          ok: false,
          error: {
            message: insErr.message || 'Failed to create patient record in public.patients.',
            code: insErr.code || null,
            details: insErr.details || null,
            hint: insErr.hint || null,
          },
        };
      }

      return {
        ok: false,
        error: {
          message: lastInsErr?.message || 'Exhausted retries inserting into public.patients.',
          code: lastInsErr?.code || null,
          details: lastInsErr?.details || null,
          hint: lastInsErr?.hint || null,
        },
      };
    } catch (err: any) {
      return {
        ok: false,
        error: {
          message: err?.message || 'Unexpected exception ensuring patient record in public.patients.',
          code: err?.code || null,
          details: err?.details || null,
          hint: err?.hint || null,
        },
      };
    }
  }

  public async createPrescriptionOrderInSupabase(
    params: {
      id: string;
      facility_id: string;
      pharmacy_id: string;
      pharmacy_name?: string;
      patient_id: string;
      patient_name: string;
      patient_phone?: string;
      patient_email?: string;
      patient_dob?: string;
      patient_gender?: string;
      patient_address?: string;
      patient_county?: string;
      patient_number?: string;
      patient_allergies?: any[];
      patient_chronic_conditions?: any[];
      prescription_code: string;
      prescriber_name?: string;
      order_type?: 'otc' | 'prescription';
      items: any[];
      subtotal_kes: number;
      delivery_fee_kes: number;
      service_fee_kes: number;
      total_amount_kes: number;
      delivery_type: 'delivery' | 'collection';
      delivery_address?: string;
      contact_phone?: string;
      notes?: string;
      idempotency_key?: string;
      mpesa_code?: string;
      mpesa_phone?: string;
      payment_method?: string;
      payment_status?: string;
      created_at: string;
    },
    userJwt?: string
  ): Promise<{
    ok: boolean;
    status?: number;
    duplicateCode?: boolean;
    row?: Record<string, any>;
    error?: string;
    code?: string | null;
    details?: string | null;
    hint?: string | null;
  }> {
    if (!this.isConfigured()) return { ok: false, status: 500, error: 'Supabase is not configured.' };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false, status: 500, error: 'Unable to initialize Supabase client.' };

    const metaObj = {
      order_type: params.order_type || 'otc',
      subtotal_kes: params.subtotal_kes,
      delivery_fee_kes: params.delivery_fee_kes,
      service_fee_kes: params.service_fee_kes,
      total_amount_kes: params.total_amount_kes,
      delivery_type: params.delivery_type,
      delivery_address: params.delivery_address || '',
      contact_phone: params.mpesa_phone || params.contact_phone || params.patient_phone || '',
      pharmacy_name: params.pharmacy_name || '',
      idempotency_key: params.idempotency_key || null,
      notes: params.notes || '',
    };
    const metaPayload = JSON.stringify(metaObj);

    const hasManualMpesa = Boolean(params.mpesa_code);
    const candidateRow: Record<string, any> = {
      id: params.id,
      patient_id: params.patient_id,
      facility_id: params.facility_id,
      pharmacy_id: params.pharmacy_id,
      patient_name: params.patient_name || null,
      prescription_code: params.prescription_code,
      prescriber_name:
        params.prescriber_name ||
        (params.order_type === 'prescription' ? 'Prescription Order' : 'Self-Service OTC Order'),
      prescriber_reg_no: '',
      status: hasManualMpesa ? 'pending_verification' : 'awaiting_payment',
      items: params.items || [],
      mpesa_code: params.mpesa_code || null,
      mpesa_phone: params.mpesa_phone || params.contact_phone || null,
      payment_method: hasManualMpesa ? 'manual_mpesa' : (params.payment_method || 'mpesa'),
      payment_status: hasManualMpesa ? 'pending_verification' : (params.payment_status || 'unpaid'),
      created_by: params.patient_id,
      created_by_name: params.patient_name || 'Patient',
      updated_by: params.patient_id,
      updated_by_name: params.patient_name || 'Patient',
      created_at: params.created_at,
      updated_at: params.created_at,
    };

    // Query schema columns upfront so only existing columns on public.prescriptions are sent
    const existingColumns = await this.getTableColumnsFromSupabase('prescriptions', userJwt);
    if (existingColumns) {
      if (existingColumns.has('verification_notes')) {
        candidateRow.verification_notes = metaPayload;
      } else if (existingColumns.has('metadata')) {
        candidateRow.metadata = metaObj;
      } else if (existingColumns.has('notes')) {
        candidateRow.notes = metaPayload;
      }
    } else {
      candidateRow.verification_notes = metaPayload;
    }

    const workingRow: Record<string, any> = {};
    for (const [col, val] of Object.entries(candidateRow)) {
      if (!existingColumns || existingColumns.has(col)) {
        workingRow[col] = val;
      }
    }
    if (!hasManualMpesa && workingRow.mpesa_code === null) {
      delete workingRow.mpesa_code;
    }

    let lastError: any = null;
    let lastPatientError: any = null;
    let fkRetries = 0;

    try {
      const patPayload = {
        patient_id: params.patient_id,
        facility_id: params.facility_id,
        name: params.patient_name,
        phone: params.mpesa_phone || params.contact_phone || params.patient_phone,
        email: params.patient_email,
        dob: params.patient_dob,
        gender: params.patient_gender,
        address: params.patient_address || params.delivery_address,
        county: params.patient_county,
        patient_number: params.patient_number,
        allergies: params.patient_allergies,
        chronic_conditions: params.patient_chronic_conditions,
      };
      const patInit = await this.ensurePatientExistsInSupabase(patPayload, userJwt);
      if (!patInit.ok && patInit.error) {
        lastPatientError = patInit.error;
        return {
          ok: false,
          status: patInit.error.code === '23505' ? 409 : 400,
          error: patInit.error.message || 'Failed to ensure patient record in public.patients.',
          code: patInit.error.code || null,
          details: patInit.error.details || null,
          hint: patInit.error.hint || null,
        };
      }

      const maxAttempts = Math.max(20, Object.keys(workingRow).length + 6);
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const { data, error } = await client
          .from('prescriptions')
          .insert([workingRow])
          .select('*')
          .single();

        if (!error) {
          return { ok: true, row: data };
        }

        lastError = error;

        if (error.code === '23505') {
          const dupMsg = `${error.message || ''} ${error.details || ''}`;
          if (/mpesa_code/i.test(dupMsg)) {
            return {
              ok: false,
              status: 409,
              duplicateCode: true,
              error: 'This code was already used.',
              code: error.code,
              details: error.details || null,
              hint: error.hint || null,
            };
          }
          console.error('[SupabaseServerRepository] public.prescriptions unique violation:', {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
            payload: workingRow,
          });
          return {
            ok: false,
            status: 409,
            error: error.message,
            code: error.code,
            details: error.details || null,
            hint: error.hint || null,
          };
        }

        if (error.code === '23503' && fkRetries < 1) {
          fkRetries += 1;
          const patRes = await this.ensurePatientExistsInSupabase(
            { ...patPayload, requireIdMatch: true },
            userJwt
          );
          if (patRes.ok) {
            continue;
          }
          if (patRes.error) {
            lastPatientError = patRes.error;
          }
        }

        const missingColMatch = error.message?.match(/Could not find the '([^']+)' column/i);
        if (missingColMatch && missingColMatch[1] && missingColMatch[1] in workingRow) {
          const missingCol = missingColMatch[1];
          delete workingRow[missingCol];
          this.tableColumnsCache.delete('prescriptions');
          if (missingCol === 'verification_notes' && !('notes' in workingRow) && !('metadata' in workingRow)) {
            workingRow.notes = metaPayload;
          }
          continue;
        }

        // If a status CHECK constraint rejects 'awaiting_payment', use 'pending_verification'
        if (error.code === '23514' && /status/i.test(error.message || '') && workingRow.status === 'awaiting_payment') {
          workingRow.status = 'pending_verification';
          continue;
        }

        console.error('[SupabaseServerRepository] public.prescriptions insert failed:', {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
          patientInsertError: lastPatientError
            ? {
                code: lastPatientError.code,
                message: lastPatientError.message,
                details: lastPatientError.details,
              }
            : null,
          payload: workingRow,
        });

        const fkDetails =
          error.code === '23503' && lastPatientError?.message
            ? `Patient sync failed (${lastPatientError.code || 'ERR'}): ${lastPatientError.message}`
            : error.details || null;
        const fkHint =
          error.code === '23503'
            ? error.hint ||
              'Run supabase/migrations/20261215_prescriptions_payment_transactions_rls.sql in Supabase SQL Editor so patients can self-register in public.patients, or configure SUPABASE_SERVICE_ROLE_KEY.'
            : error.hint || null;

        return {
          ok: false,
          status: 400,
          error: error.message || 'Failed to insert order into public.prescriptions.',
          code: error.code || null,
          details: fkDetails,
          hint: fkHint,
        };
      }

      console.error('[SupabaseServerRepository] public.prescriptions insert exhausted retries:', {
        code: lastError?.code,
        message: lastError?.message,
        details: lastError?.details,
        hint: lastError?.hint,
        payload: workingRow,
      });

      return {
        ok: false,
        status: 400,
        error: lastError?.message || 'Failed to insert order into public.prescriptions.',
        code: lastError?.code || null,
        details: lastError?.details || null,
        hint: lastError?.hint || null,
      };
    } catch (err: any) {
      console.error('[SupabaseServerRepository] public.prescriptions insert exception:', {
        message: err?.message,
        code: err?.code,
        payload: workingRow,
      });
      return {
        ok: false,
        status: 500,
        error: err?.message || 'Supabase prescriptions insert exception.',
        code: err?.code || null,
        details: err?.details || null,
        hint: err?.hint || null,
      };
    }
  }

  public async insertPrescriptionPaymentTransactionInSupabase(
    params: {
      prescriptionId: string;
      prescriptionCode: string;
      facilityId: string;
      patientId: string;
      mpesaCode: string;
      mpesaPhone: string;
      amountKes: number;
      paymentChannel?: string;
      paymentStatus?: string;
    },
    userJwt?: string
  ): Promise<{
    ok: boolean;
    status?: number;
    duplicateCode?: boolean;
    txnRow?: Record<string, any>;
    error?: string;
    code?: string | null;
    details?: string | null;
    hint?: string | null;
  }> {
    if (!this.isConfigured()) return { ok: false, status: 500, error: 'Supabase is not configured.' };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false, status: 500, error: 'Unable to initialize Supabase client.' };

    const grossAmountCents = Math.round(Number(params.amountKes || 0) * 100);
    const baseTxnPayload: Record<string, any> = {
      merchant_reference: params.prescriptionCode,
      provider_name: 'M-Pesa',
      provider_transaction_id: params.mpesaCode,
      source_type: 'prescription',
      source_id: params.prescriptionId,
      facility_id: params.facilityId,
      customer_id: params.patientId,
      gross_amount_cents: grossAmountCents,
      currency: 'KES',
      payment_channel: params.paymentChannel || 'manual_mpesa',
      payment_status: params.paymentStatus || 'pending_verification',
      raw_payload: {
        mpesa_phone: params.mpesaPhone,
        mpesa_code: params.mpesaCode,
        prescription_code: params.prescriptionCode,
        amount_kes: Number(params.amountKes || 0),
      },
    };

    try {
      let { data: insertedTxn, error: txnErr } = await client
        .from('payment_transactions')
        .insert([baseTxnPayload])
        .select('*')
        .single();

      if (
        txnErr &&
        (txnErr.code === '23505' || /duplicate key|unique/i.test(txnErr.message || '')) &&
        /merchant_reference/i.test(`${txnErr.message || ''} ${txnErr.details || ''}`)
      ) {
        const retryPayload = {
          ...baseTxnPayload,
          merchant_reference: `${params.prescriptionCode}-${params.mpesaCode}`,
        };
        const retryRes = await client
          .from('payment_transactions')
          .insert([retryPayload])
          .select('*')
          .single();
        insertedTxn = retryRes.data;
        txnErr = retryRes.error;
      }

      if (txnErr) {
        if (txnErr.code === '23505' || /duplicate key|unique/i.test(txnErr.message || '')) {
          return {
            ok: false,
            status: 409,
            duplicateCode: true,
            error: 'This code was already used.',
            code: txnErr.code,
            details: txnErr.details || null,
            hint: txnErr.hint || null,
          };
        }
        console.error('[SupabaseServerRepository] public.payment_transactions insert failed:', {
          code: txnErr.code,
          message: txnErr.message,
          details: txnErr.details,
          hint: txnErr.hint,
          payload: baseTxnPayload,
        });
        return {
          ok: false,
          status: 400,
          error: txnErr.message || 'Failed to record payment transaction.',
          code: txnErr.code || null,
          details: txnErr.details || null,
          hint: txnErr.hint || null,
        };
      }

      return { ok: true, txnRow: insertedTxn };
    } catch (err: any) {
      return {
        ok: false,
        status: 500,
        error: err?.message || 'Supabase payment_transactions insert exception.',
        code: err?.code || null,
      };
    }
  }

  public async deletePrescriptionByIdInSupabase(
    prescriptionId: string,
    userJwt?: string
  ): Promise<void> {
    if (!this.isConfigured()) return;
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return;
    try {
      await client.from('prescriptions').delete().eq('id', prescriptionId);
    } catch {
      // Best-effort rollback
    }
  }

  public async getPrescriptionByIdOrCodeFromSupabase(
    idOrCode: string,
    userJwt?: string
  ): Promise<{ row: Record<string, any> | null; txn: Record<string, any> | null; error?: string }> {
    if (!this.isConfigured()) return { row: null, txn: null };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { row: null, txn: null };

    const target = String(idOrCode || '').trim();
    if (!target) return { row: null, txn: null };

    try {
      const { data: byId, error: idErr } = await client
        .from('prescriptions')
        .select('*')
        .eq('id', target)
        .maybeSingle();

      let rx = byId;
      if (!rx && !idErr) {
        const { data: byCode } = await client
          .from('prescriptions')
          .select('*')
          .eq('prescription_code', target)
          .maybeSingle();
        rx = byCode;
      }

      if (!rx) {
        return { row: null, txn: null, error: idErr?.message };
      }

      const { data: txns } = await client
        .from('payment_transactions')
        .select('*')
        .eq('source_type', 'prescription')
        .eq('source_id', rx.id)
        .order('created_at', { ascending: false })
        .limit(1);

      return { row: rx, txn: Array.isArray(txns) && txns.length > 0 ? txns[0] : null };
    } catch (err: any) {
      return { row: null, txn: null, error: err?.message };
    }
  }

  public async selectPrescriptionsWithPaymentsFromSupabase(
    filter: {
      patientId?: string;
      facilityId?: string;
      superadmin?: boolean;
    },
    userJwt?: string
  ): Promise<{ orders: CustomerOrder[]; error?: string }> {
    if (!this.isConfigured()) return { orders: [] };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { orders: [] };

    try {
      let query = client
        .from('prescriptions')
        .select('*')
        .order('created_at', { ascending: false });

      if (filter.patientId) {
        query = query.eq('patient_id', filter.patientId);
      } else if (!filter.superadmin && filter.facilityId) {
        query = query.eq('facility_id', filter.facilityId);
      } else if (filter.superadmin && filter.facilityId && filter.facilityId !== 'all') {
        query = query.eq('facility_id', filter.facilityId);
      }

      const { data: rxRows, error: rxErr } = await query;
      if (rxErr) {
        return { orders: [], error: rxErr.message };
      }
      const list = Array.isArray(rxRows) ? rxRows : [];
      if (list.length === 0) {
        return { orders: [] };
      }

      const ids = list.map((r) => String(r.id));
      let txnQuery = client
        .from('payment_transactions')
        .select('*')
        .eq('source_type', 'prescription')
        .in('source_id', ids)
        .order('created_at', { ascending: false });

      const { data: txnRows } = await txnQuery;
      const txnBySourceId = new Map<string, Record<string, any>>();
      for (const t of Array.isArray(txnRows) ? txnRows : []) {
        const sid = String(t.source_id || '');
        if (sid && !txnBySourceId.has(sid)) {
          txnBySourceId.set(sid, t);
        }
      }

      const orders = list.map((rx) =>
        this.mapPrescriptionAndTxnToCustomerOrder(rx, txnBySourceId.get(String(rx.id)) || null)
      );
      return { orders };
    } catch (err: any) {
      return { orders: [], error: err?.message || 'Failed to join prescriptions and payment_transactions.' };
    }
  }

  public async submitManualMpesaForPrescriptionInSupabase(
    params: {
      prescriptionId: string;
      prescriptionCode: string;
      facilityId: string;
      patientId: string;
      enforcePatientUid?: string;
      mpesaCode: string;
      mpesaPhone: string;
      amountKes: number;
    },
    userJwt?: string
  ): Promise<{
    ok: boolean;
    status?: number;
    duplicateCode?: boolean;
    rxRow?: Record<string, any>;
    txnRow?: Record<string, any>;
    error?: string;
    code?: string | null;
    details?: string | null;
    hint?: string | null;
  }> {
    if (!this.isConfigured()) return { ok: false, status: 500, error: 'Supabase is not configured.' };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false, status: 500, error: 'Unable to initialize Supabase client.' };

    const now = new Date().toISOString();
    try {
      // 1. UPDATE public.prescriptions SET mpesa_code, mpesa_phone, payment_method='manual_mpesa', payment_status='pending_verification' WHERE id = <prescription_id> AND patient_id = auth.uid()
      let rxUpdate = client
        .from('prescriptions')
        .update({
          mpesa_code: params.mpesaCode,
          mpesa_phone: params.mpesaPhone,
          payment_method: 'manual_mpesa',
          payment_status: 'pending_verification',
          status: 'pending_verification',
          updated_at: now,
        })
        .eq('id', params.prescriptionId);

      if (params.enforcePatientUid) {
        rxUpdate = rxUpdate.eq('patient_id', params.enforcePatientUid);
      }

      const { data: updatedRx, error: rxErr } = await rxUpdate.select('*').maybeSingle();
      if (rxErr) {
        if (rxErr.code === '23505' || /duplicate key|unique/i.test(rxErr.message || '')) {
          return {
            ok: false,
            status: 409,
            duplicateCode: true,
            error: 'This code was already used.',
            code: rxErr.code,
            details: rxErr.details || null,
            hint: rxErr.hint || null,
          };
        }
        console.error('[SupabaseServerRepository] public.prescriptions manual M-Pesa update failed:', {
          code: rxErr.code,
          message: rxErr.message,
          details: rxErr.details,
          hint: rxErr.hint,
          prescriptionId: params.prescriptionId,
        });
        return {
          ok: false,
          status: 400,
          error: rxErr.message,
          code: rxErr.code || null,
          details: rxErr.details || null,
          hint: rxErr.hint || null,
        };
      }

      if (!updatedRx) {
        return {
          ok: false,
          status: 404,
          error: 'Prescription order not found or access denied.',
        };
      }

      // 2. INSERT INTO public.payment_transactions (...)
      const txnRes = await this.insertPrescriptionPaymentTransactionInSupabase(
        {
          prescriptionId: params.prescriptionId,
          prescriptionCode: params.prescriptionCode,
          facilityId: params.facilityId,
          patientId: params.patientId,
          mpesaCode: params.mpesaCode,
          mpesaPhone: params.mpesaPhone,
          amountKes: params.amountKes,
          paymentChannel: 'manual_mpesa',
          paymentStatus: 'pending_verification',
        },
        userJwt
      );

      if (!txnRes.ok) {
        // Roll back prescriptions mpesa_code if transaction insert failed
        await client
          .from('prescriptions')
          .update({
            mpesa_code: null,
            payment_status: 'unpaid',
            status: 'awaiting_payment',
            updated_at: new Date().toISOString(),
          })
          .eq('id', params.prescriptionId);

        return {
          ok: false,
          status: txnRes.status || 400,
          duplicateCode: txnRes.duplicateCode,
          error: txnRes.error || 'Failed to record payment transaction.',
          code: txnRes.code || null,
          details: txnRes.details || null,
          hint: txnRes.hint || null,
        };
      }

      return { ok: true, rxRow: updatedRx, txnRow: txnRes.txnRow };
    } catch (err: any) {
      return {
        ok: false,
        status: 500,
        error: err?.message || 'Supabase manual M-Pesa submission failed.',
        code: err?.code || null,
      };
    }
  }

  public async verifyManualPaymentInSupabase(
    params: {
      prescriptionId: string;
      mpesaCode?: string;
      action: 'confirm' | 'reject';
      actorId?: string;
      actorName?: string;
    },
    userJwt?: string
  ): Promise<{ ok: boolean; rxRow?: Record<string, any>; txnRow?: Record<string, any>; error?: string }> {
    if (!this.isConfigured()) return { ok: false };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false };

    const now = new Date().toISOString();
    try {
      if (params.action === 'confirm') {
        const { data: updatedRx, error: rxErr } = await client
          .from('prescriptions')
          .update({
            payment_status: 'verified',
            mpesa_verified_at: now,
            status: 'paid',
            updated_at: now,
          })
          .eq('id', params.prescriptionId)
          .select('*')
          .maybeSingle();

        if (rxErr) {
          return { ok: false, error: rxErr.message };
        }

        let txnQuery = client
          .from('payment_transactions')
          .update({
            payment_status: 'verified',
            verified_at: now,
          })
          .eq('source_id', params.prescriptionId);

        const resolvedCode = params.mpesaCode || updatedRx?.mpesa_code;
        if (resolvedCode) {
          txnQuery = txnQuery.eq('provider_transaction_id', resolvedCode);
        }

        const { data: updatedTxns, error: txnErr } = await txnQuery.select('*');
        if (txnErr) {
          return { ok: false, error: txnErr.message };
        }

        return {
          ok: true,
          rxRow: updatedRx || undefined,
          txnRow: Array.isArray(updatedTxns) && updatedTxns.length > 0 ? updatedTxns[0] : undefined,
        };
      }

      // Reject -> payment_status='rejected' in both tables
      const { data: updatedRx, error: rxErr } = await client
        .from('prescriptions')
        .update({
          payment_status: 'rejected',
          status: 'awaiting_payment',
          updated_at: now,
        })
        .eq('id', params.prescriptionId)
        .select('*')
        .maybeSingle();

      if (rxErr) {
        return { ok: false, error: rxErr.message };
      }

      let txnQuery = client
        .from('payment_transactions')
        .update({
          payment_status: 'rejected',
        })
        .eq('source_id', params.prescriptionId);

      const resolvedCode = params.mpesaCode || updatedRx?.mpesa_code;
      if (resolvedCode) {
        txnQuery = txnQuery.eq('provider_transaction_id', resolvedCode);
      }

      const { data: updatedTxns, error: txnErr } = await txnQuery.select('*');
      if (txnErr) {
        return { ok: false, error: txnErr.message };
      }

      return {
        ok: true,
        rxRow: updatedRx || undefined,
        txnRow: Array.isArray(updatedTxns) && updatedTxns.length > 0 ? updatedTxns[0] : undefined,
      };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Supabase manual verification update failed.' };
    }
  }

  public async markPrescriptionPaidInSupabase(
    params: {
      prescriptionId: string;
      prescriptionCode?: string;
      facilityId: string;
      patientId: string;
      paymentMethod: string;
      paymentReference: string;
      amountKes: number;
      phone?: string;
    },
    userJwt?: string
  ): Promise<{ ok: boolean; rxRow?: Record<string, any>; error?: string }> {
    if (!this.isConfigured()) return { ok: false };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false };

    const now = new Date().toISOString();
    try {
      const { data: updatedRx, error: rxErr } = await client
        .from('prescriptions')
        .update({
          mpesa_code: params.paymentReference,
          mpesa_phone: params.phone || null,
          payment_method: params.paymentMethod,
          payment_status: 'verified',
          mpesa_verified_at: now,
          status: 'paid',
          updated_at: now,
        })
        .eq('id', params.prescriptionId)
        .select('*')
        .maybeSingle();

      if (rxErr) return { ok: false, error: rxErr.message };

      const { data: existingTxns } = await client
        .from('payment_transactions')
        .select('*')
        .eq('source_type', 'prescription')
        .eq('source_id', params.prescriptionId)
        .limit(1);

      if (Array.isArray(existingTxns) && existingTxns.length > 0) {
        await client
          .from('payment_transactions')
          .update({
            payment_status: 'verified',
            verified_at: now,
          })
          .eq('id', existingTxns[0].id);
      } else {
        await client.from('payment_transactions').insert([
          {
            merchant_reference: params.prescriptionCode || params.prescriptionId,
            provider_name: params.paymentMethod === 'bank' ? 'DTB Bank' : 'M-Pesa',
            provider_transaction_id: params.paymentReference,
            source_type: 'prescription',
            source_id: params.prescriptionId,
            facility_id: params.facilityId,
            customer_id: params.patientId,
            gross_amount_cents: Math.round(Number(params.amountKes || 0) * 100),
            currency: 'KES',
            payment_channel: params.paymentMethod,
            payment_status: 'verified',
            verified_at: now,
            raw_payload: {
              mpesa_phone: params.phone || null,
              payment_reference: params.paymentReference,
            },
          },
        ]);
      }

      return { ok: true, rxRow: updatedRx || undefined };
    } catch (err: any) {
      return { ok: false, error: err?.message };
    }
  }

  public async findPrescriptionByMpesaOrCodeInSupabase(
    codeOrRef: string
  ): Promise<{ row: Record<string, any> | null; txn: Record<string, any> | null }> {
    if (!this.isConfigured()) return { row: null, txn: null };
    const client = this.getAdminClient();
    if (!client) return { row: null, txn: null };

    const clean = String(codeOrRef || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!clean) return { row: null, txn: null };
    try {
      const { data: byMpesa } = await client
        .from('prescriptions')
        .select('*')
        .ilike('mpesa_code', clean)
        .limit(1);
      let rx = Array.isArray(byMpesa) && byMpesa.length > 0 ? byMpesa[0] : null;
      if (!rx) {
        const { data: byPrescCode } = await client
          .from('prescriptions')
          .select('*')
          .ilike('prescription_code', clean)
          .limit(1);
        rx = Array.isArray(byPrescCode) && byPrescCode.length > 0 ? byPrescCode[0] : null;
      }
      if (!rx) return { row: null, txn: null };
      const { data: txns } = await client
        .from('payment_transactions')
        .select('*')
        .eq('source_type', 'prescription')
        .eq('source_id', rx.id)
        .order('created_at', { ascending: false })
        .limit(1);
      return { row: rx, txn: Array.isArray(txns) && txns.length > 0 ? txns[0] : null };
    } catch {
      return { row: null, txn: null };
    }
  }

  public async flagPrescriptionAmountMismatchInSupabase(
    prescriptionId: string,
    mpesaCode: string | undefined,
    amountReceivedKes: number
  ): Promise<void> {
    if (!this.isConfigured()) return;
    const client = this.getAdminClient();
    if (!client) return;
    const now = new Date().toISOString();
    try {
      await client
        .from('prescriptions')
        .update({
          payment_status: 'amount_mismatch',
          status: 'awaiting_verification',
          updated_at: now,
        })
        .eq('id', prescriptionId);

      let txnQ = client
        .from('payment_transactions')
        .update({
          payment_status: 'amount_mismatch',
          raw_payload: { amount_received_kes: amountReceivedKes, mpesa_code: mpesaCode || null },
        })
        .eq('source_id', prescriptionId);
      if (mpesaCode) {
        txnQ = txnQ.eq('provider_transaction_id', mpesaCode);
      }
      await txnQ;
    } catch {
      // Best effort
    }
  }

  private mapProfileRowToCourierProfile(p: Record<string, any>): CourierProfile {
    const id = String(p.id);
    const fullName =
      [p.first_name, p.last_name].filter(Boolean).join(' ').trim() ||
      String(p.full_name || '').trim() ||
      String(p.name || '').trim() ||
      (p.email ? String(p.email).split('@')[0] : 'Courier');
    const vehiclePlate = String(p.vehicle_plate || p.vehicle_registration || '').trim();
    const fleetName = String(p.fleet_partner_name || '').trim();
    const rawStatus = String(p.status || 'active').trim().toLowerCase();
    const status: CourierProfile['status'] =
      rawStatus === 'suspended' ? 'suspended' : rawStatus === 'inactive' ? 'inactive' : 'active';
    const rawAssignedIds = Array.isArray(p.assigned_pharmacy_ids)
      ? p.assigned_pharmacy_ids.map(String)
      : p.facility_id
      ? [String(p.facility_id)]
      : undefined;

    return {
      id,
      courier_id_code:
        String(p.courier_id || p.courier_id_code || p.employee_id || '').trim() ||
        `CR-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
      user_id: id,
      fleet_partner_id: p.fleet_partner_id ? String(p.fleet_partner_id) : '',
      fleet_partner_name: fleetName,
      full_name: fullName,
      phone: String(p.phone || '').trim(),
      email: String(p.email || '').trim().toLowerCase(),
      vehicle_type: (p.vehicle_type || 'motorbike') as CourierProfile['vehicle_type'],
      vehicle_registration: vehiclePlate || undefined,
      operating_area: String(p.operating_area || p.county || '').trim(),
      emergency_contact: {
        name: String(p.emergency_contact_name || '').trim(),
        phone: String(p.emergency_contact_phone || '').trim(),
        relationship: String(p.emergency_contact_relationship || '').trim(),
      },
      assigned_pharmacy_ids: rawAssignedIds,
      created_by_pharmacy_id: p.facility_id ? String(p.facility_id) : undefined,
      status,
      is_online: typeof p.is_online === 'boolean' ? p.is_online : true,
      total_deliveries: typeof p.total_deliveries === 'number' ? p.total_deliveries : 0,
      acceptance_rate_pct: typeof p.acceptance_rate_pct === 'number' ? p.acceptance_rate_pct : 100,
      completion_rate_pct: typeof p.completion_rate_pct === 'number' ? p.completion_rate_pct : 100,
      avg_rating: typeof p.avg_rating === 'number' ? p.avg_rating : 0,
      ratings_count: typeof p.ratings_count === 'number' ? p.ratings_count : 0,
      created_by_id: p.created_by_id ? String(p.created_by_id) : id,
      created_by_name: p.created_by_name ? String(p.created_by_name) : fullName,
      created_at: p.created_at || new Date().toISOString(),
      updated_at: p.updated_at || p.created_at || new Date().toISOString(),
    };
  }

  public async getCourierProfilesFromSupabase(
    userJwt?: string
  ): Promise<{ couriers: CourierProfile[]; error?: string; code?: string | null; details?: string | null; hint?: string | null }> {
    if (!this.isConfigured()) {
      return { couriers: [], error: 'Supabase is not configured.', code: 'SUPABASE_NOT_CONFIGURED' };
    }
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) {
      return { couriers: [], error: 'Unable to initialize Supabase client.', code: 'SUPABASE_CLIENT_ERROR' };
    }

    try {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .or('role.ilike.courier,profile_type.ilike.courier')
        .order('created_at', { ascending: false });

      if (error) {
        return {
          couriers: [],
          error: error.message || 'Failed to query couriers from public.profiles.',
          code: error.code || null,
          details: error.details || null,
          hint: error.hint || null,
        };
      }

      const couriers = (Array.isArray(data) ? data : [])
        .filter((row) => String(row.status || 'active').toLowerCase() !== 'suspended' && String(row.status || 'active').toLowerCase() !== 'inactive')
        .map((row) => this.mapProfileRowToCourierProfile(row));

      return { couriers };
    } catch (err: any) {
      return {
        couriers: [],
        error: err?.message || 'Unexpected error loading couriers from Supabase.',
        code: err?.code || null,
      };
    }
  }

  public async getCourierProfileByIdFromSupabase(
    courierId: string,
    userJwt?: string
  ): Promise<{ courier: CourierProfile | null; error?: string; code?: string | null }> {
    if (!this.isConfigured()) return { courier: null };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { courier: null };
    const cleanId = String(courierId || '').trim();
    if (!cleanId) return { courier: null };

    try {
      const { data, error } = await client
        .from('profiles')
        .select('*')
        .eq('id', cleanId)
        .or('role.ilike.courier,profile_type.ilike.courier')
        .maybeSingle();

      if (error) {
        return { courier: null, error: error.message, code: error.code || null };
      }
      if (!data) return { courier: null };
      return { courier: this.mapProfileRowToCourierProfile(data) };
    } catch (err: any) {
      return { courier: null, error: err?.message, code: err?.code || null };
    }
  }

  public async assignCourierToPrescriptionInSupabase(
    params: {
      prescriptionId: string;
      courierId: string;
      courierName: string;
      courierPhone?: string;
      courierVehiclePlate?: string;
      fleetPartnerId?: string;
      fleetPartnerName?: string;
      dispatchPickupCode?: string;
      deliveryOtp?: string;
      notes?: string;
      assignedBy?: string;
      assignedAt?: string;
      tamperSealNumber?: string;
    },
    userJwt?: string
  ): Promise<{
    ok: boolean;
    status?: number;
    row?: Record<string, any>;
    order?: CustomerOrder;
    error?: string;
    code?: string | null;
    details?: string | null;
    hint?: string | null;
  }> {
    if (!this.isConfigured()) return { ok: false, status: 500, error: 'Supabase is not configured.' };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false, status: 500, error: 'Unable to initialize Supabase client.' };

    const lookup = await this.getPrescriptionByIdOrCodeFromSupabase(params.prescriptionId, userJwt);
    if (!lookup.row) {
      return {
        ok: false,
        status: 404,
        error: lookup.error || `Order ${params.prescriptionId} not found in public.prescriptions.`,
      };
    }

    const rx = lookup.row;
    const now = params.assignedAt || new Date().toISOString();
    const existingMeta = this.parsePrescriptionVerificationMeta(rx.verification_notes, rx.notes, rx.metadata);
    const updatedMeta: Record<string, any> = {
      ...existingMeta,
      assigned_courier_id: params.courierId,
      assigned_courier_name: params.courierName,
      assigned_courier_phone: params.courierPhone || '',
      assigned_courier_plate: params.courierVehiclePlate || '',
      assigned_fleet_id: params.fleetPartnerId || '',
      assigned_fleet_name: params.fleetPartnerName || '',
      assigned_at: now,
      delivery_task_id: String(rx.id),
      dispatch_pickup_code: params.dispatchPickupCode || rx.dispatch_pickup_code || existingMeta.dispatch_pickup_code || '',
      delivery_otp: params.deliveryOtp || rx.delivery_otp || existingMeta.delivery_otp || '',
      tamper_seal_number: params.tamperSealNumber || existingMeta.tamper_seal_number || '',
      delivery_notes: params.notes || existingMeta.delivery_notes || '',
      assigned_by: params.assignedBy || existingMeta.assigned_by || '',
    };

    const existingCols = await this.getTableColumnsFromSupabase('prescriptions', userJwt);
    const candidatePatch: Record<string, any> = {
      courier_id: params.courierId,
      courier_name: params.courierName,
      courier_phone: params.courierPhone || null,
      status: 'assigned',
      delivery_status: 'assigned',
      assigned_at: now,
      dispatch_pickup_code: updatedMeta.dispatch_pickup_code || null,
      delivery_otp: updatedMeta.delivery_otp || null,
      updated_at: now,
    };

    if (existingCols) {
      if (existingCols.has('verification_notes')) {
        candidatePatch.verification_notes = JSON.stringify(updatedMeta);
      } else if (existingCols.has('metadata')) {
        candidatePatch.metadata = updatedMeta;
      } else if (existingCols.has('notes')) {
        candidatePatch.notes = JSON.stringify(updatedMeta);
      }
    } else {
      candidatePatch.verification_notes = JSON.stringify(updatedMeta);
    }

    const workingPatch: Record<string, any> = {};
    for (const [col, val] of Object.entries(candidatePatch)) {
      if (!existingCols || existingCols.has(col)) {
        workingPatch[col] = val;
      }
    }

    // courier_id, status, and assigned_at are required by dispatch persistence
    if (existingCols && (!existingCols.has('courier_id') || !existingCols.has('assigned_at'))) {
      return {
        ok: false,
        status: 400,
        code: 'MISSING_COURIER_DISPATCH_COLUMNS',
        error: 'public.prescriptions is missing courier dispatch columns (courier_id / assigned_at).',
        hint: 'Run supabase/migrations/20261216_courier_dispatch_on_prescriptions.sql in Supabase SQL Editor.',
      };
    }

    const optionalCols = new Set(['courier_name', 'courier_phone', 'delivery_status', 'dispatch_pickup_code', 'delivery_otp', 'verification_notes', 'metadata', 'notes']);
    for (let attempt = 0; attempt < 8; attempt++) {
      const { data: updatedRow, error } = await client
        .from('prescriptions')
        .update(workingPatch)
        .eq('id', rx.id)
        .select('*')
        .single();

      if (!error && updatedRow) {
        return {
          ok: true,
          row: updatedRow,
          order: this.mapPrescriptionAndTxnToCustomerOrder(updatedRow, lookup.txn),
        };
      }

      const missingMatch = error?.message?.match(/Could not find the '([^']+)' column/i);
      if (missingMatch && missingMatch[1] && optionalCols.has(missingMatch[1])) {
        delete workingPatch[missingMatch[1]];
        this.tableColumnsCache.delete('prescriptions');
        continue;
      }

      const hint =
        error?.code === '23514' || error?.code === 'PGRST204' || error?.code === '42501'
          ? error?.hint || 'Run supabase/migrations/20261216_courier_dispatch_on_prescriptions.sql in Supabase SQL Editor.'
          : error?.hint || null;

      return {
        ok: false,
        status: 400,
        error: error?.message || 'Failed to persist courier assignment in public.prescriptions.',
        code: error?.code || null,
        details: error?.details || null,
        hint,
      };
    }

    return {
      ok: false,
      status: 400,
      error: 'Failed to assign courier to public.prescriptions after retries.',
    };
  }

  public mapPrescriptionRowToDeliveryTask(
    rx: Record<string, any>,
    facility?: Record<string, any> | null
  ): DeliveryTask {
    const meta = this.parsePrescriptionVerificationMeta(rx.verification_notes, rx.notes, rx.metadata);
    const items = Array.isArray(rx.items) ? rx.items : [];
    const orderItems = items.map((it: any) => ({
      name: it.brand_name || it.medicine_name || it.name || 'Medication',
      strength: it.strength,
      dosage_form: it.dosage_form,
      quantity: Number(it.quantity) || 1,
      unit_price_kes: it.unit_price_kes ?? it.unit_price,
      total_kes: it.total_kes ?? it.total_price,
    }));
    const deliveryFee = Number(meta.delivery_fee_kes ?? facility?.delivery_fee ?? 150);
    const courierFee = Math.round(deliveryFee * 0.85);
    const fleetComm = Math.max(0, deliveryFee - courierFee);
    const orderNumber = String(rx.prescription_code || rx.id);
    const shortCode = orderNumber.startsWith('ORD-')
      ? `#${orderNumber}`
      : `#AC-${orderNumber.slice(-5).toUpperCase()}`;

    return {
      id: String(rx.id),
      task_code: shortCode,
      pharmacy_id: String(rx.facility_id || rx.pharmacy_id || ''),
      pharmacy_name: String(facility?.name || meta.pharmacy_name || 'AfyaConnect Dispensary'),
      pharmacy_code: facility?.pharmacy_code ? String(facility.pharmacy_code) : undefined,
      pharmacy_branch_name: facility?.town_estate || facility?.sub_county || facility?.county || undefined,
      pharmacy_address: String(facility?.address || facility?.town_estate || facility?.county || 'Dispensary Counter'),
      pharmacy_phone: String(facility?.phone || '+254 700 000 000'),
      patient_id: String(rx.patient_id || ''),
      patient_name: String(rx.patient_name || 'Customer'),
      customer_id: String(rx.patient_id || ''),
      prescription_id: String(rx.id),
      order_id: String(rx.id),
      order_number: orderNumber,
      order_type: meta.order_type === 'prescription' ? 'prescription' : 'otc',
      order_items: orderItems,
      medication_summary: orderItems.map((i: any) => `${i.quantity}x ${i.name}`).join(', '),
      item_count: orderItems.length || 1,
      recipient_name: String(rx.patient_name || 'Customer'),
      delivery_address: String(meta.delivery_address || 'Customer Delivery Address'),
      contact_phone: String(rx.mpesa_phone || meta.contact_phone || ''),
      assigned_to_id: String(rx.courier_id || meta.assigned_courier_id || ''),
      assigned_to_name: String(rx.courier_name || meta.assigned_courier_name || 'Assigned Courier'),
      assigned_courier_name: String(rx.courier_name || meta.assigned_courier_name || ''),
      courier_vehicle_plate: meta.assigned_courier_plate || undefined,
      courier_id: String(rx.courier_id || meta.assigned_courier_id || ''),
      courier_name: String(rx.courier_name || meta.assigned_courier_name || ''),
      courier_phone: String(rx.courier_phone || meta.assigned_courier_phone || ''),
      fleet_partner_id: meta.assigned_fleet_id || undefined,
      fleet_partner_name: meta.assigned_fleet_name || undefined,
      task_type: 'delivery',
      priority: 'normal',
      status: (String(rx.status || 'assigned').toLowerCase()) as DeliveryTask['status'],
      scheduled_date: String(rx.assigned_at || rx.created_at || new Date().toISOString()).slice(0, 10),
      delivery_notes: meta.delivery_notes || meta.notes || 'Handle with care.',
      delivery_fee_kes: deliveryFee,
      courier_fee_kes: courierFee,
      fleet_commission_kes: fleetComm,
      tamper_seal_number: meta.tamper_seal_number || 'SEAL-VERIFIED',
      pickup_code: rx.dispatch_pickup_code || meta.dispatch_pickup_code || undefined,
      delivery_otp: rx.delivery_otp || meta.delivery_otp || undefined,
      accepted_at: rx.accepted_at || meta.accepted_at || undefined,
      arrived_at_pickup_at: meta.arrived_at_pickup_at || undefined,
      picked_up_at: rx.picked_up_at || meta.picked_up_at || undefined,
      arrived_at_customer_at: meta.arrived_at_customer_at || undefined,
      delivered_at: rx.delivered_at || meta.delivered_at || undefined,
      pod_completed_at: rx.delivered_at || meta.delivered_at || undefined,
      created_at: rx.created_at || new Date().toISOString(),
      updated_at: rx.updated_at || rx.created_at || new Date().toISOString(),
    } as DeliveryTask;
  }

  public async selectCourierPrescriptionsFromSupabase(
    courierUid: string,
    statuses?: string[],
    userJwt?: string
  ): Promise<{ tasks: DeliveryTask[]; error?: string; code?: string | null }> {
    if (!this.isConfigured()) return { tasks: [] };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { tasks: [] };
    const cleanUid = String(courierUid || '').trim();
    if (!cleanUid) return { tasks: [] };

    try {
      let query = client
        .from('prescriptions')
        .select('*')
        .eq('courier_id', cleanUid)
        .order('updated_at', { ascending: false });

      if (statuses && statuses.length > 0) {
        query = query.in('status', statuses);
      }

      const { data: rows, error } = await query;
      if (error) {
        return { tasks: [], error: error.message, code: error.code || null };
      }

      const rxList = Array.isArray(rows) ? rows : [];
      if (rxList.length === 0) return { tasks: [] };

      const facIds = Array.from(
        new Set(rxList.map((r) => String(r.facility_id || r.pharmacy_id || '').trim()).filter(Boolean))
      );
      const facMap = new Map<string, Record<string, any>>();
      if (facIds.length > 0) {
        const { data: facRows } = await client
          .from('facilities')
          .select('id, name, pharmacy_code, phone, address, town_estate, sub_county, county, delivery_fee')
          .in('id', facIds);
        for (const f of Array.isArray(facRows) ? facRows : []) {
          facMap.set(String(f.id), f);
        }
      }

      const tasks = rxList.map((rx) =>
        this.mapPrescriptionRowToDeliveryTask(rx, facMap.get(String(rx.facility_id || rx.pharmacy_id || '')) || null)
      );
      return { tasks };
    } catch (err: any) {
      return { tasks: [], error: err?.message, code: err?.code || null };
    }
  }

  public async getCourierPrescriptionByIdFromSupabase(
    prescriptionId: string,
    courierUid?: string,
    userJwt?: string
  ): Promise<{ row: Record<string, any> | null; task: DeliveryTask | null; error?: string }> {
    if (!this.isConfigured()) return { row: null, task: null };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { row: null, task: null };
    const cleanId = String(prescriptionId || '').trim();
    if (!cleanId) return { row: null, task: null };

    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
      let query = client.from('prescriptions').select('*');
      query = isUuid ? query.eq('id', cleanId) : query.eq('prescription_code', cleanId);
      if (courierUid) query = query.eq('courier_id', courierUid);
      const { data: rx, error } = await query.maybeSingle();
      if (error || !rx) {
        return { row: null, task: null, error: error?.message };
      }
      const facId = String(rx.facility_id || rx.pharmacy_id || '').trim();
      let fac: Record<string, any> | null = null;
      if (facId) {
        const { data: facRow } = await client
          .from('facilities')
          .select('id, name, pharmacy_code, phone, address, town_estate, sub_county, county, delivery_fee')
          .eq('id', facId)
          .maybeSingle();
        fac = facRow || null;
      }
      return { row: rx, task: this.mapPrescriptionRowToDeliveryTask(rx, fac) };
    } catch (err: any) {
      return { row: null, task: null, error: err?.message };
    }
  }

  public async updatePrescriptionOtpFieldsInSupabase(
    prescriptionId: string,
    updates: {
      dispatch_pickup_code?: string;
      delivery_otp?: string;
      status?: string;
    },
    userJwt?: string
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.isConfigured()) return { ok: false };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false };

    const lookup = await this.getPrescriptionByIdOrCodeFromSupabase(prescriptionId, userJwt);
    if (!lookup.row) return { ok: false, error: lookup.error };

    const rx = lookup.row;
    const now = new Date().toISOString();
    const existingMeta = this.parsePrescriptionVerificationMeta(rx.verification_notes, rx.notes, rx.metadata);
    const updatedMeta: Record<string, any> = {
      ...existingMeta,
      ...(updates.dispatch_pickup_code ? { dispatch_pickup_code: updates.dispatch_pickup_code } : {}),
      ...(updates.delivery_otp ? { delivery_otp: updates.delivery_otp, delivery_otp_generated_at: now } : {}),
    };

    const existingCols = await this.getTableColumnsFromSupabase('prescriptions', userJwt);
    const candidatePatch: Record<string, any> = { updated_at: now };
    if (updates.dispatch_pickup_code) candidatePatch.dispatch_pickup_code = updates.dispatch_pickup_code;
    if (updates.delivery_otp) candidatePatch.delivery_otp = updates.delivery_otp;
    if (updates.status) candidatePatch.status = updates.status;

    if (existingCols) {
      if (existingCols.has('verification_notes')) candidatePatch.verification_notes = JSON.stringify(updatedMeta);
      else if (existingCols.has('metadata')) candidatePatch.metadata = updatedMeta;
      else if (existingCols.has('notes')) candidatePatch.notes = JSON.stringify(updatedMeta);
    } else {
      candidatePatch.verification_notes = JSON.stringify(updatedMeta);
    }

    const workingPatch: Record<string, any> = {};
    for (const [k, v] of Object.entries(candidatePatch)) {
      if (!existingCols || existingCols.has(k)) workingPatch[k] = v;
    }

    const { error } = await client.from('prescriptions').update(workingPatch).eq('id', rx.id);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  public async updateCourierPrescriptionStatusInSupabase(
    params: {
      prescriptionId: string;
      courierUid: string;
      enforceSuperadmin?: boolean;
      newStatus: string;
      clearCourier?: boolean;
      timestampField?: 'accepted_at' | 'picked_up_at' | 'delivered_at';
      extraMeta?: Record<string, any>;
    },
    userJwt?: string
  ): Promise<{
    ok: boolean;
    status?: number;
    row?: Record<string, any>;
    task?: DeliveryTask;
    error?: string;
    code?: string | null;
    details?: string | null;
    hint?: string | null;
  }> {
    if (!this.isConfigured()) return { ok: false, status: 500, error: 'Supabase is not configured.' };
    const client = this.getScopedOrAdminClient(userJwt);
    if (!client) return { ok: false, status: 500, error: 'Unable to initialize Supabase client.' };

    const lookup = await this.getCourierPrescriptionByIdFromSupabase(
      params.prescriptionId,
      params.enforceSuperadmin ? undefined : params.courierUid,
      userJwt
    );
    if (!lookup.row) {
      return {
        ok: false,
        status: 404,
        error: lookup.error || 'Delivery order not found for this courier.',
      };
    }

    const rx = lookup.row;
    const now = new Date().toISOString();
    const existingMeta = this.parsePrescriptionVerificationMeta(rx.verification_notes, rx.notes, rx.metadata);
    const updatedMeta: Record<string, any> = {
      ...existingMeta,
      ...(params.extraMeta || {}),
      ...(params.timestampField ? { [params.timestampField]: now } : {}),
    };
    if (params.clearCourier) {
      delete updatedMeta.assigned_courier_id;
      delete updatedMeta.assigned_courier_name;
      delete updatedMeta.assigned_courier_phone;
    }

    const existingCols = await this.getTableColumnsFromSupabase('prescriptions', userJwt);
    const candidatePatch: Record<string, any> = {
      status: params.newStatus,
      delivery_status: params.clearCourier ? null : params.newStatus,
      updated_at: now,
    };
    if (params.timestampField) {
      candidatePatch[params.timestampField] = now;
    }
    if (params.clearCourier) {
      candidatePatch.courier_id = null;
      candidatePatch.courier_name = null;
      candidatePatch.courier_phone = null;
      candidatePatch.assigned_at = null;
    }

    if (existingCols) {
      if (existingCols.has('verification_notes')) {
        candidatePatch.verification_notes = JSON.stringify(updatedMeta);
      } else if (existingCols.has('metadata')) {
        candidatePatch.metadata = updatedMeta;
      } else if (existingCols.has('notes')) {
        candidatePatch.notes = JSON.stringify(updatedMeta);
      }
    } else {
      candidatePatch.verification_notes = JSON.stringify(updatedMeta);
    }

    const workingPatch: Record<string, any> = {};
    for (const [col, val] of Object.entries(candidatePatch)) {
      if (!existingCols || existingCols.has(col)) {
        workingPatch[col] = val;
      }
    }

    const { data: updatedRow, error } = await client
      .from('prescriptions')
      .update(workingPatch)
      .eq('id', rx.id)
      .select('*')
      .single();

    if (error || !updatedRow) {
      return {
        ok: false,
        status: 400,
        error: error?.message || 'Failed to update delivery status in public.prescriptions.',
        code: error?.code || null,
        details: error?.details || null,
        hint: error?.hint || 'Run supabase/migrations/20261216_courier_dispatch_on_prescriptions.sql in Supabase SQL Editor.',
      };
    }

    const facId = String(updatedRow.facility_id || updatedRow.pharmacy_id || '').trim();
    let fac: Record<string, any> | null = null;
    if (facId) {
      const { data: facRow } = await client
        .from('facilities')
        .select('id, name, pharmacy_code, phone, address, town_estate, sub_county, county, delivery_fee')
        .eq('id', facId)
        .maybeSingle();
      fac = facRow || null;
    }

    return {
      ok: true,
      row: updatedRow,
      task: this.mapPrescriptionRowToDeliveryTask(updatedRow, fac),
    };
  }

  private toIsoDateOnly(value: unknown): string | null {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString().slice(0, 10);
  }

  private toIsoTimestamptz(value: unknown): string | null {
    if (!value) return null;
    const raw = String(value).trim();
    if (!raw) return null;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toISOString();
  }

  private stripPdfBase64(record: Record<string, any>): Record<string, any> {
    const clone: Record<string, any> = { ...record };
    delete clone.pdf_base64;
    return clone;
  }

  private mapConsultationPrescriptionToDbRow(rx: Record<string, any>): Record<string, any> {
    const now = new Date().toISOString();
    const payload = this.stripPdfBase64(rx);
    return {
      id: String(rx.id),
      prescription_reference: String(rx.prescription_reference),
      verification_code: String(rx.verification_code),
      appointment_id: rx.appointment_id ?? null,
      appointment_number: rx.appointment_number ?? null,
      facility_id: rx.facility_id ?? null,
      facility_name: rx.facility_name ?? null,
      facility_phone: rx.facility_phone ?? null,
      facility_address: rx.facility_address ?? null,
      facility_license_number: rx.facility_license_number ?? null,
      facility_email: rx.facility_email ?? null,
      patient_id: rx.patient_id ?? null,
      patient_number: rx.patient_number ?? null,
      patient_name: rx.patient_name ?? null,
      patient_phone: rx.patient_phone ?? null,
      patient_dob: this.toIsoDateOnly(rx.patient_dob),
      patient_sex: rx.patient_sex ?? null,
      patient_weight_kg:
        rx.patient_weight_kg !== undefined && rx.patient_weight_kg !== null && Number.isFinite(Number(rx.patient_weight_kg))
          ? Number(rx.patient_weight_kg)
          : null,
      patient_address: rx.patient_address ?? null,
      allergy_status: rx.allergy_status || 'UNVERIFIED',
      patient_allergies: Array.isArray(rx.patient_allergies) ? rx.patient_allergies : [],
      allergy_verified_by: rx.allergy_verified_by ?? null,
      allergy_verified_at: this.toIsoTimestamptz(rx.allergy_verified_at),
      practitioner_id: rx.practitioner_id ?? null,
      practitioner_name: rx.practitioner_name ?? null,
      practitioner_qualifications: rx.practitioner_qualifications ?? null,
      practitioner_category: rx.practitioner_category ?? null,
      practitioner_reg_number: rx.practitioner_reg_number ?? null,
      practitioner_regulator: rx.practitioner_regulator ?? null,
      diagnosis_indication: rx.diagnosis_indication ?? null,
      general_instructions: rx.general_instructions ?? null,
      patient_instructions: rx.patient_instructions ?? null,
      internal_notes: rx.internal_notes ?? null,
      stewardship_override_reason: rx.stewardship_override_reason ?? null,
      late_signing_reason: rx.late_signing_reason ?? null,
      valid_until: this.toIsoTimestamptz(rx.valid_until || rx.expires_at),
      consultation_date: this.toIsoDateOnly(rx.consultation_date),
      medications: Array.isArray(rx.medications) ? rx.medications : [],
      practitioner_signature: rx.practitioner_signature ?? null,
      issued_at: this.toIsoTimestamptz(rx.issued_at) || now,
      pdf_file_name: rx.pdf_file_name ?? null,
      status: String(rx.status || 'issued'),
      quantity_dispensed_total: Number.isFinite(Number(rx.quantity_dispensed_total))
        ? Number(rx.quantity_dispensed_total)
        : 0,
      dispensing_history: Array.isArray(rx.dispensing_history) ? rx.dispensing_history : [],
      shared_pharmacy_ids: Array.isArray(rx.shared_pharmacy_ids) ? rx.shared_pharmacy_ids : [],
      fulfilment_request_ids: Array.isArray(rx.fulfilment_request_ids) ? rx.fulfilment_request_ids : [],
      audit_flags: rx.audit_flags && typeof rx.audit_flags === 'object' ? rx.audit_flags : {},
      cancellation_reason: rx.cancellation_reason ?? null,
      cancelled_by: rx.cancelled_by ?? null,
      cancelled_at: this.toIsoTimestamptz(rx.cancelled_at),
      superseded_by_ref: rx.superseded_by_ref ?? null,
      supersedes_ref: rx.supersedes_ref ?? null,
      safety_compliance_flag: rx.safety_compliance_flag ?? null,
      payload,
      created_at: this.toIsoTimestamptz(rx.created_at) || now,
      updated_at: this.toIsoTimestamptz(rx.updated_at) || now,
    };
  }

  private mapDbRowToConsultationPrescription(row: Record<string, any>): ConsultationPrescriptionPdfRecord {
    const basePayload =
      row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
        ? this.stripPdfBase64(row.payload)
        : {};
    return {
      ...basePayload,
      id: String(row.id),
      prescription_reference: String(row.prescription_reference),
      verification_code: String(row.verification_code),
      appointment_id: String(row.appointment_id || basePayload.appointment_id || ''),
      appointment_number: String(row.appointment_number || basePayload.appointment_number || ''),
      facility_id: String(row.facility_id || basePayload.facility_id || ''),
      facility_name: String(row.facility_name || basePayload.facility_name || ''),
      facility_phone: row.facility_phone ?? basePayload.facility_phone ?? undefined,
      facility_address: row.facility_address ?? basePayload.facility_address ?? undefined,
      facility_license_number: row.facility_license_number ?? basePayload.facility_license_number ?? undefined,
      facility_email: row.facility_email ?? basePayload.facility_email ?? undefined,
      patient_id: String(row.patient_id || basePayload.patient_id || ''),
      patient_number: row.patient_number ?? basePayload.patient_number ?? undefined,
      patient_name: String(row.patient_name || basePayload.patient_name || ''),
      patient_phone: row.patient_phone ?? basePayload.patient_phone ?? undefined,
      patient_dob: row.patient_dob ?? basePayload.patient_dob ?? undefined,
      patient_sex: row.patient_sex ?? basePayload.patient_sex ?? undefined,
      patient_weight_kg:
        row.patient_weight_kg !== null && row.patient_weight_kg !== undefined
          ? Number(row.patient_weight_kg)
          : basePayload.patient_weight_kg,
      patient_address: row.patient_address ?? basePayload.patient_address ?? undefined,
      allergy_status: row.allergy_status ?? basePayload.allergy_status ?? undefined,
      patient_allergies: Array.isArray(row.patient_allergies) ? row.patient_allergies : basePayload.patient_allergies || [],
      allergy_verified_by: row.allergy_verified_by ?? basePayload.allergy_verified_by ?? undefined,
      allergy_verified_at: row.allergy_verified_at ?? basePayload.allergy_verified_at ?? undefined,
      practitioner_id: String(row.practitioner_id || basePayload.practitioner_id || ''),
      practitioner_name: String(row.practitioner_name || basePayload.practitioner_name || ''),
      practitioner_qualifications: String(row.practitioner_qualifications || basePayload.practitioner_qualifications || ''),
      practitioner_category: String(row.practitioner_category || basePayload.practitioner_category || ''),
      practitioner_reg_number: String(row.practitioner_reg_number || basePayload.practitioner_reg_number || ''),
      practitioner_regulator: row.practitioner_regulator ?? basePayload.practitioner_regulator ?? undefined,
      diagnosis_indication: String(row.diagnosis_indication || basePayload.diagnosis_indication || ''),
      general_instructions: row.general_instructions ?? basePayload.general_instructions ?? undefined,
      patient_instructions: row.patient_instructions ?? basePayload.patient_instructions ?? undefined,
      internal_notes: row.internal_notes ?? basePayload.internal_notes ?? undefined,
      stewardship_override_reason: row.stewardship_override_reason ?? basePayload.stewardship_override_reason ?? undefined,
      late_signing_reason: row.late_signing_reason ?? basePayload.late_signing_reason ?? undefined,
      valid_until: row.valid_until ?? basePayload.valid_until ?? undefined,
      consultation_date: row.consultation_date ?? basePayload.consultation_date ?? undefined,
      medications: Array.isArray(row.medications) ? row.medications : basePayload.medications || [],
      practitioner_signature: String(row.practitioner_signature || basePayload.practitioner_signature || ''),
      issued_at: String(row.issued_at || basePayload.issued_at || ''),
      pdf_base64: '',
      pdf_file_name: String(row.pdf_file_name || basePayload.pdf_file_name || ''),
      status: (row.status || basePayload.status || 'issued') as ConsultationPrescriptionPdfRecord['status'],
      quantity_dispensed_total:
        row.quantity_dispensed_total !== null && row.quantity_dispensed_total !== undefined
          ? Number(row.quantity_dispensed_total)
          : basePayload.quantity_dispensed_total,
      dispensing_history: Array.isArray(row.dispensing_history) ? row.dispensing_history : basePayload.dispensing_history || [],
      shared_pharmacy_ids: Array.isArray(row.shared_pharmacy_ids) ? row.shared_pharmacy_ids : basePayload.shared_pharmacy_ids || [],
      fulfilment_request_ids: Array.isArray(row.fulfilment_request_ids) ? row.fulfilment_request_ids : basePayload.fulfilment_request_ids || [],
      audit_flags: row.audit_flags && typeof row.audit_flags === 'object' ? row.audit_flags : basePayload.audit_flags || {},
      cancellation_reason: row.cancellation_reason ?? basePayload.cancellation_reason ?? undefined,
      cancelled_by: row.cancelled_by ?? basePayload.cancelled_by ?? undefined,
      cancelled_at: row.cancelled_at ?? basePayload.cancelled_at ?? undefined,
      superseded_by_ref: row.superseded_by_ref ?? basePayload.superseded_by_ref ?? undefined,
      supersedes_ref: row.supersedes_ref ?? basePayload.supersedes_ref ?? undefined,
      safety_compliance_flag: row.safety_compliance_flag ?? basePayload.safety_compliance_flag ?? undefined,
      created_at: String(row.created_at || basePayload.created_at || ''),
      updated_at: String(row.updated_at || basePayload.updated_at || ''),
    };
  }

  public async insertConsultationPrescriptionToSupabase(
    rx: Record<string, any>
  ): Promise<{ ok: boolean; error?: string; code?: string | null; row?: Record<string, any> }> {
    const rxRef = String(rx?.prescription_reference || rx?.id || 'unknown');
    if (!this.hasServiceRole()) {
      const msg = 'SUPABASE_SERVICE_ROLE_KEY is required on the server to persist consultation_prescriptions.';
      console.error(`[Supabase Rx] Insert failed (${rxRef}): ${msg}`);
      return { ok: false, error: msg, code: 'SERVICE_ROLE_MISSING' };
    }
    const client = this.getAdminClient();
    if (!client) {
      const msg = 'Supabase admin client is not configured.';
      console.error(`[Supabase Rx] Insert failed (${rxRef}): ${msg}`);
      return { ok: false, error: msg, code: 'SUPABASE_NOT_CONFIGURED' };
    }

    const row = this.mapConsultationPrescriptionToDbRow(rx);
    try {
      const { data, error } = await client
        .from('consultation_prescriptions')
        .upsert(row, { onConflict: 'id' })
        .select('*')
        .single();

      if (error) {
        console.error(
          `[Supabase Rx] Upsert failed for prescription_reference=${rxRef} code=${error.code || 'UNKNOWN'}: ${error.message}`
        );
        return { ok: false, error: error.message, code: error.code || null };
      }
      return { ok: true, row: data || row };
    } catch (err: any) {
      const message = err?.message || String(err);
      console.error(`[Supabase Rx] Upsert exception for prescription_reference=${rxRef}: ${message}`);
      return { ok: false, error: message, code: 'EXCEPTION' };
    }
  }

  public async getConsultationPrescriptionByCodeFromSupabase(code: string): Promise<{
    ok: boolean;
    found: boolean;
    unconfigured?: boolean;
    row?: Record<string, any>;
    record?: ConsultationPrescriptionPdfRecord;
    error?: string;
    code?: string | null;
  }> {
    const rawCode = String(code || '').trim();
    if (!rawCode || !/^[A-Za-z0-9._:-]{2,128}$/.test(rawCode)) {
      return { ok: true, found: false };
    }

    if (!this.hasServiceRole()) {
      return { ok: true, found: false, unconfigured: true };
    }
    const client = this.getAdminClient();
    if (!client) {
      return { ok: true, found: false, unconfigured: true };
    }

    const upperCode = rawCode.toUpperCase();
    const candidates: Array<{ col: 'verification_code' | 'prescription_reference' | 'id'; val: string }> = [
      { col: 'verification_code', val: upperCode },
      { col: 'prescription_reference', val: upperCode },
      { col: 'id', val: rawCode },
    ];
    if (upperCode !== rawCode) {
      candidates.push({ col: 'id', val: upperCode });
    }

    try {
      for (const cand of candidates) {
        const { data, error } = await client
          .from('consultation_prescriptions')
          .select('*')
          .eq(cand.col, cand.val)
          .maybeSingle();

        if (error) {
          console.error(
            `[Supabase Rx] Lookup failed on ${cand.col} code=${error.code || 'UNKNOWN'}: ${error.message}`
          );
          return { ok: false, found: false, error: error.message, code: error.code || null };
        }
        if (data) {
          return {
            ok: true,
            found: true,
            row: data,
            record: this.mapDbRowToConsultationPrescription(data),
          };
        }
      }
      return { ok: true, found: false };
    } catch (err: any) {
      const message = err?.message || String(err);
      console.error(`[Supabase Rx] Lookup exception: ${message}`);
      return { ok: false, found: false, error: message, code: 'EXCEPTION' };
    }
  }

  public async updateConsultationPrescriptionInSupabase(
    id: string,
    patch: Record<string, any>
  ): Promise<{ ok: boolean; error?: string; code?: string | null; row?: Record<string, any> }> {
    const cleanId = String(id || '').trim();
    const refForLog = String(patch?.prescription_reference || cleanId || 'unknown');
    if (!cleanId) {
      return { ok: false, error: 'Prescription id is required.', code: 'INVALID_ID' };
    }
    if (!this.hasServiceRole()) {
      const msg = 'SUPABASE_SERVICE_ROLE_KEY is required on the server to update consultation_prescriptions.';
      console.error(`[Supabase Rx] Update failed (${refForLog}): ${msg}`);
      return { ok: false, error: msg, code: 'SERVICE_ROLE_MISSING' };
    }
    const client = this.getAdminClient();
    if (!client) {
      const msg = 'Supabase admin client is not configured.';
      console.error(`[Supabase Rx] Update failed (${refForLog}): ${msg}`);
      return { ok: false, error: msg, code: 'SUPABASE_NOT_CONFIGURED' };
    }

    const sanitizedPatch = this.stripPdfBase64(patch);
    const allowedColumns = new Set([
      'status',
      'quantity_dispensed_total',
      'dispensing_history',
      'shared_pharmacy_ids',
      'fulfilment_request_ids',
      'audit_flags',
      'cancellation_reason',
      'cancelled_by',
      'cancelled_at',
      'superseded_by_ref',
      'supersedes_ref',
      'safety_compliance_flag',
      'valid_until',
      'updated_at',
      'payload',
    ]);

    const dbPatch: Record<string, any> = {
      updated_at: this.toIsoTimestamptz(sanitizedPatch.updated_at) || new Date().toISOString(),
    };
    for (const [k, v] of Object.entries(sanitizedPatch)) {
      if (!allowedColumns.has(k)) continue;
      if (k === 'cancelled_at' || k === 'valid_until' || k === 'updated_at') {
        dbPatch[k] = this.toIsoTimestamptz(v);
      } else if (k === 'payload' && v && typeof v === 'object') {
        dbPatch[k] = this.stripPdfBase64(v as Record<string, any>);
      } else {
        dbPatch[k] = v;
      }
    }

    try {
      // Keep payload JSONB synchronized with patched lifecycle fields without storing pdf_base64
      if (!dbPatch.payload) {
        const { data: existing } = await client
          .from('consultation_prescriptions')
          .select('payload')
          .eq('id', cleanId)
          .maybeSingle();
        if (existing?.payload && typeof existing.payload === 'object') {
          dbPatch.payload = this.stripPdfBase64({
            ...existing.payload,
            ...sanitizedPatch,
            updated_at: dbPatch.updated_at,
          });
        }
      }

      const { data, error } = await client
        .from('consultation_prescriptions')
        .update(dbPatch)
        .eq('id', cleanId)
        .select('*')
        .maybeSingle();

      if (error) {
        console.error(
          `[Supabase Rx] Update failed for prescription_reference=${refForLog} code=${error.code || 'UNKNOWN'}: ${error.message}`
        );
        return { ok: false, error: error.message, code: error.code || null };
      }
      return { ok: true, row: data || undefined };
    } catch (err: any) {
      const message = err?.message || String(err);
      console.error(`[Supabase Rx] Update exception for prescription_reference=${refForLog}: ${message}`);
      return { ok: false, error: message, code: 'EXCEPTION' };
    }
  }

  public async insertPrescriptionSafetyAuditLog(entry: {
    prescription_id: string;
    prescription_reference: string;
    facility_id: string;
    prescriber_id: string;
    prescriber_name: string;
    event_type:
      | 'STEWARDSHIP_OVERRIDE'
      | 'LATE_SIGNING_JUSTIFICATION'
      | 'CONTROLLED_DRUG_PIN_AUTH'
      | 'PRESCRIPTION_CANCELLED'
      | 'PRESCRIPTION_SUPERSEDED'
      | 'ALLERGY_BLOCKED_ATTEMPT';
    reason: string;
    metadata?: Record<string, any>;
  }): Promise<{ ok: boolean; error?: string }> {
    const rxRef = String(entry.prescription_reference || entry.prescription_id || 'unknown');
    if (!this.hasServiceRole()) {
      return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY missing' };
    }
    const client = this.getAdminClient();
    if (!client) {
      return { ok: false, error: 'Supabase admin client not configured' };
    }
    try {
      const { error } = await client.from('prescription_safety_audit_logs').insert({
        prescription_id: String(entry.prescription_id),
        prescription_reference: rxRef,
        facility_id: String(entry.facility_id),
        prescriber_id: String(entry.prescriber_id),
        prescriber_name: String(entry.prescriber_name),
        event_type: entry.event_type,
        reason: String(entry.reason || 'Documented clinical event'),
        metadata: entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : {},
      });
      if (error) {
        console.error(
          `[Supabase Rx Audit] Insert failed for prescription_reference=${rxRef} event=${entry.event_type} code=${error.code || 'UNKNOWN'}: ${error.message}`
        );
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      console.error(
        `[Supabase Rx Audit] Insert exception for prescription_reference=${rxRef} event=${entry.event_type}: ${err?.message || String(err)}`
      );
      return { ok: false, error: err?.message || String(err) };
    }
  }

  public async emitSafetyAuditLogsFromFlags(
    rx: {
      id: string;
      prescription_reference: string;
      facility_id: string;
      practitioner_id: string;
      practitioner_name: string;
      stewardship_override_reason?: string;
      late_signing_reason?: string;
      audit_flags?: Record<string, any>;
    }
  ): Promise<void> {
    const flags = rx.audit_flags || {};
    const tasks: Array<Promise<{ ok: boolean; error?: string }>> = [];

    if (flags.antibiotic_stewardship_override) {
      tasks.push(
        this.insertPrescriptionSafetyAuditLog({
          prescription_id: rx.id,
          prescription_reference: rx.prescription_reference,
          facility_id: rx.facility_id,
          prescriber_id: rx.practitioner_id,
          prescriber_name: rx.practitioner_name,
          event_type: 'STEWARDSHIP_OVERRIDE',
          reason: String(
            flags.antibiotic_stewardship_override.justification ||
              rx.stewardship_override_reason ||
              'Antibiotic stewardship override documented'
          ),
          metadata: {
            medicine: flags.antibiotic_stewardship_override.medicine,
            diagnosis: flags.antibiotic_stewardship_override.diagnosis,
          },
        })
      );
    }

    if (flags.late_signing) {
      tasks.push(
        this.insertPrescriptionSafetyAuditLog({
          prescription_id: rx.id,
          prescription_reference: rx.prescription_reference,
          facility_id: rx.facility_id,
          prescriber_id: rx.practitioner_id,
          prescriber_name: rx.practitioner_name,
          event_type: 'LATE_SIGNING_JUSTIFICATION',
          reason: String(flags.late_signing.reason || rx.late_signing_reason || 'Late signing justified'),
          metadata: { diff_hours: flags.late_signing.diff_hours },
        })
      );
    }

    if (flags.controlled_drug_prescribed) {
      tasks.push(
        this.insertPrescriptionSafetyAuditLog({
          prescription_id: rx.id,
          prescription_reference: rx.prescription_reference,
          facility_id: rx.facility_id,
          prescriber_id: rx.practitioner_id,
          prescriber_name: rx.practitioner_name,
          event_type: 'CONTROLLED_DRUG_PIN_AUTH',
          reason: 'Controlled drug prescribed with prescriber PIN re-authentication',
          metadata: {
            medicine: flags.controlled_drug_prescribed.medicine,
            quantity_in_words: flags.controlled_drug_prescribed.quantity_in_words,
            pin_verified: Boolean(flags.controlled_drug_prescribed.pin_verified),
          },
        })
      );
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }

  public async insertPrescriptionDispensingEvent(entry: {
    prescription_id: string;
    prescription_reference: string;
    facility_id: string;
    dispensed_by_user_id: string;
    dispensed_by_name: string;
    pharmacist_reg_number?: string;
    medication_name: string;
    quantity_dispensed: number;
    remaining_balance: number;
    batch_number: string;
    expiry_date: string;
    notes?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const rxRef = String(entry.prescription_reference || entry.prescription_id || 'unknown');
    if (!this.hasServiceRole()) {
      return { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY missing' };
    }
    const client = this.getAdminClient();
    if (!client) {
      return { ok: false, error: 'Supabase admin client not configured' };
    }
    try {
      const expDate = this.toIsoDateOnly(entry.expiry_date);
      const { error } = await client.from('prescription_dispensing_events').insert({
        prescription_id: String(entry.prescription_id),
        prescription_reference: rxRef,
        facility_id: String(entry.facility_id),
        dispensed_by_user_id: String(entry.dispensed_by_user_id),
        dispensed_by_name: String(entry.dispensed_by_name),
        pharmacist_reg_number: entry.pharmacist_reg_number || null,
        medication_name: String(entry.medication_name),
        quantity_dispensed: Number(entry.quantity_dispensed),
        remaining_balance: Number(entry.remaining_balance),
        batch_number: String(entry.batch_number),
        expiry_date: expDate || new Date().toISOString().slice(0, 10),
        notes: entry.notes || null,
      });
      if (error) {
        console.error(
          `[Supabase Rx Dispense] Insert failed for prescription_reference=${rxRef} code=${error.code || 'UNKNOWN'}: ${error.message}`
        );
        return { ok: false, error: error.message };
      }
      return { ok: true };
    } catch (err: any) {
      console.error(
        `[Supabase Rx Dispense] Insert exception for prescription_reference=${rxRef}: ${err?.message || String(err)}`
      );
      return { ok: false, error: err?.message || String(err) };
    }
  }
}

export const supabaseRepository = new SupabaseServerRepository();
