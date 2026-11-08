/**
 * AfyaConnect Performance & Healthcare Data Caching Framework
 *
 * Implements in-memory client-side caching with explicit compliance with
 * healthcare data protection regulations (Kenya ODPC / PPB).
 *
 * CRITICAL RULE:
 * NEVER cache patient medical records, clinical notes, prescription attachments,
 * consultation records, or delivery OTPs.
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttlMs: number;
}

// Whitelist of strictly non-sensitive public reference domains
export type CacheableDomain =
  | 'public_pharmacies'
  | 'medicine_catalogs'
  | 'subscription_packages'
  | 'system_config';

// Prohibited domains for audit & safety checks
const PROHIBITED_DOMAINS = [
  'patients',
  'prescriptions',
  'vitals',
  'clinical_notes',
  'delivery_otps',
  'payment_tokens',
  'user_passwords',
];

class HealthCacheManager {
  private cache = new Map<string, CacheEntry<any>>();

  /**
   * Retrieves an item from the cache if not expired.
   */
  public get<T>(key: string, domain: CacheableDomain): T | null {
    this.assertPermittedDomain(domain);

    const entry = this.cache.get(`${domain}:${key}`);
    if (!entry) return null;

    const isExpired = Date.now() - entry.timestamp > entry.ttlMs;
    if (isExpired) {
      this.cache.delete(`${domain}:${key}`);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Stores non-sensitive public reference data in memory.
   * Default TTL: 60 seconds (1 minute).
   */
  public set<T>(key: string, data: T, domain: CacheableDomain, ttlMs: number = 60 * 1000): void {
    this.assertPermittedDomain(domain);

    this.cache.set(`${domain}:${key}`, {
      data,
      timestamp: Date.now(),
      ttlMs,
    });
  }

  /**
   * Invalidates all cached entries for a given domain or specific key.
   */
  public invalidate(domain?: CacheableDomain, key?: string): void {
    if (!domain) {
      this.cache.clear();
      return;
    }

    if (key) {
      this.cache.delete(`${domain}:${key}`);
    } else {
      for (const cacheKey of this.cache.keys()) {
        if (cacheKey.startsWith(`${domain}:`)) {
          this.cache.delete(cacheKey);
        }
      }
    }
  }

  /**
   * Runtime guard enforcing healthcare data protection policy.
   */
  private assertPermittedDomain(domain: string): void {
    if (PROHIBITED_DOMAINS.includes(domain.toLowerCase())) {
      throw new Error(
        `[SECURITY POLICY VIOLATION] Domain "${domain}" contains Protected Health Information (PHI) and cannot be cached in browser storage.`
      );
    }
  }

  /**
   * Debugging / Telemetry helper for cache hit rates.
   */
  public getStats(): { totalEntries: number; cachedKeys: string[] } {
    return {
      totalEntries: this.cache.size,
      cachedKeys: Array.from(this.cache.keys()),
    };
  }
}

export const healthCache = new HealthCacheManager();
