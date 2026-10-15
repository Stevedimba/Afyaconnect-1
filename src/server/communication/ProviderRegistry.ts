import {
  CommunicationBouquet,
  CommunicationChannel,
  CommunicationGlobalDefaults,
  CommunicationProviderInfo,
  ProviderId,
  ProviderBouquetConfig,
} from '../../types';
import { CellcomAdapter } from './adapters/CellcomAdapter';
import { MobileSasaAdapter } from './adapters/MobileSasaAdapter';
import { RPDigitalAdapter } from './adapters/RPDigitalAdapter';
import {
  BouquetCapabilityDefinition,
  CompatibilityCheckResult,
  IProviderAdapter,
} from './types';

export class ProviderRegistry {
  private adapters: Map<ProviderId, IProviderAdapter> = new Map();
  private providerStatuses: Map<ProviderId, CommunicationProviderInfo['status']> = new Map();

  // Three AfyaCare Service Bouquets (Rule 4, 5, 6, 7, 8)
  public readonly bouquets: Record<CommunicationBouquet, BouquetCapabilityDefinition> = {
    BASIC: {
      bouquet: 'BASIC',
      name: 'AfyaCare Basic',
      description: 'Essential transactional communication for small pharmacies and dispensary clinics.',
      allowedChannels: ['sms', 'otp'],
      features: {
        sms: true,
        whatsapp: false,
        voice: false,
        otp: true,
        bulk_messaging: false,
        personalized_bulk: false,
        scheduling: false,
        campaigns: false,
        provider_fallback: false,
        multi_provider_routing: false,
        two_way_sms: false,
        shortcode: false,
        ussd: false,
        advanced_analytics: false,
        advanced_audit: false,
        enterprise_controls: false,
      },
      defaultLimits: {
        sms_monthly_allowance: 1000,
        sms_daily_max: 100,
        whatsapp_monthly_allowance: 0,
        whatsapp_daily_max: 0,
        voice_monthly_minutes: 0,
        campaigns_monthly_max: 0,
        recipients_per_campaign_max: 0,
      },
      defaultCommercial: {
        monthly_subscription_kes: 2500,
        included_sms: 1000,
        overage_sms_kes: 1.00,
        overage_whatsapp_kes: 0,
        voice_rate_per_min_kes: 0,
        klinik_margin_percent: 25,
      },
    },
    STANDARD: {
      bouquet: 'STANDARD',
      name: 'AfyaCare Standard',
      description: 'Multi-channel patient engagement with WhatsApp, bulk messaging, scheduling & fallback.',
      allowedChannels: ['sms', 'whatsapp', 'otp'],
      features: {
        sms: true,
        whatsapp: true,
        voice: false,
        otp: true,
        bulk_messaging: true,
        personalized_bulk: true,
        scheduling: true,
        campaigns: true,
        provider_fallback: true,
        multi_provider_routing: false,
        two_way_sms: true,
        shortcode: false,
        ussd: false,
        advanced_analytics: false,
        advanced_audit: false,
        enterprise_controls: false,
      },
      defaultLimits: {
        sms_monthly_allowance: 5000,
        sms_daily_max: 500,
        whatsapp_monthly_allowance: 2000,
        whatsapp_daily_max: 200,
        voice_monthly_minutes: 0,
        campaigns_monthly_max: 10,
        recipients_per_campaign_max: 500,
      },
      defaultCommercial: {
        monthly_subscription_kes: 7500,
        included_sms: 5000,
        overage_sms_kes: 0.90,
        overage_whatsapp_kes: 2.80,
        voice_rate_per_min_kes: 0,
        klinik_margin_percent: 25,
      },
    },
    PREMIUM: {
      bouquet: 'PREMIUM',
      name: 'AfyaCare Premium Enterprise',
      description: 'Enterprise communications with multi-provider routing, automated fallback, Voice/IVR & advanced analytics.',
      allowedChannels: ['sms', 'whatsapp', 'voice', 'otp', 'two_way'],
      features: {
        sms: true,
        whatsapp: true,
        voice: true,
        otp: true,
        bulk_messaging: true,
        personalized_bulk: true,
        scheduling: true,
        campaigns: true,
        provider_fallback: true,
        multi_provider_routing: true,
        two_way_sms: true,
        shortcode: true,
        ussd: true,
        advanced_analytics: true,
        advanced_audit: true,
        enterprise_controls: true,
      },
      defaultLimits: {
        sms_monthly_allowance: 25000,
        sms_daily_max: 3000,
        whatsapp_monthly_allowance: 10000,
        whatsapp_daily_max: 1500,
        voice_monthly_minutes: 500,
        campaigns_monthly_max: 50,
        recipients_per_campaign_max: 5000,
      },
      defaultCommercial: {
        monthly_subscription_kes: 22000,
        included_sms: 25000,
        overage_sms_kes: 0.85,
        overage_whatsapp_kes: 2.60,
        voice_rate_per_min_kes: 4.50,
        klinik_margin_percent: 30,
      },
    },
  };

  // Global defaults configuration (Rule 13)
  public globalDefaults: CommunicationGlobalDefaults = {
    default_bouquet: 'STANDARD',
    default_sms_provider: 'MOBILE_SASA',
    default_whatsapp_provider: 'RP_DIGITAL',
    default_voice_provider: 'CELLCOM',
    default_otp_provider: 'MOBILE_SASA',
    default_sms_fallback: 'RP_DIGITAL',
    default_whatsapp_fallback: 'MOBILE_SASA',
    max_retries: 2,
    retry_interval_sec: 5,
    low_balance_alert_kes: 2000,
  };

  // Provider-specific Communication Bouquets (Requirement: Each provider supports BASIC, STANDARD, PREMIUM with independent pricing and limits)
  public providerBouquets: Map<string, ProviderBouquetConfig> = new Map();

  constructor() {
    this.registerAdapter(new MobileSasaAdapter());
    this.registerAdapter(new RPDigitalAdapter());
    this.registerAdapter(new CellcomAdapter());
    this.seedProviderBouquets();
  }

  private seedProviderBouquets(): void {
    const list: ProviderBouquetConfig[] = [
      // RP DIGITAL BOUQUETS
      {
        id: 'RP_DIGITAL_BASIC',
        provider_id: 'RP_DIGITAL',
        provider_name: 'RP Digital',
        bouquet_tier: 'BASIC',
        name: 'RP Digital Basic Bouquet',
        description: 'Essential SMS for transactional receipts & dispensing verification',
        sms_quantity: 1000,
        whatsapp_quantity: 0,
        voice_minutes: 0,
        monthly_price_kes: 1800,
        overage_sms_kes: 1.00,
        overage_whatsapp_kes: 0,
        overage_voice_min_kes: 0,
        unit_cost_sms_kes: 0.85,
        unit_cost_whatsapp_kes: 0,
        unit_cost_voice_min_kes: 0,
        validity_days: 30,
        is_active: true,
        features: ['Transactional SMS', 'Carrier Direct Interconnect', 'Real-time DLR Receipts'],
      },
      {
        id: 'RP_DIGITAL_STANDARD',
        provider_id: 'RP_DIGITAL',
        provider_name: 'RP Digital',
        bouquet_tier: 'STANDARD',
        name: 'RP Digital Standard Bouquet',
        description: 'Multi-channel SMS & WhatsApp Cloud patient reminders with delivery failover',
        sms_quantity: 3500,
        whatsapp_quantity: 1500,
        voice_minutes: 0,
        monthly_price_kes: 4500,
        overage_sms_kes: 0.85,
        overage_whatsapp_kes: 2.60,
        overage_voice_min_kes: 0,
        unit_cost_sms_kes: 0.80,
        unit_cost_whatsapp_kes: 2.40,
        unit_cost_voice_min_kes: 0,
        validity_days: 30,
        is_active: true,
        features: ['Multi-channel SMS + WhatsApp', 'Automated Refill Reminders', 'Delivery Webhooks', 'Automated Failover'],
      },
      {
        id: 'RP_DIGITAL_PREMIUM',
        provider_id: 'RP_DIGITAL',
        provider_name: 'RP Digital',
        bouquet_tier: 'PREMIUM',
        name: 'RP Digital Premium Bouquet',
        description: 'Enterprise omni-channel suite with virtual voice DID calling & high throughput',
        sms_quantity: 8000,
        whatsapp_quantity: 4000,
        voice_minutes: 250,
        monthly_price_kes: 8900,
        overage_sms_kes: 0.75,
        overage_whatsapp_kes: 2.30,
        overage_voice_min_kes: 3.50,
        unit_cost_sms_kes: 0.70,
        unit_cost_whatsapp_kes: 2.20,
        unit_cost_voice_min_kes: 3.20,
        validity_days: 30,
        is_active: true,
        features: ['SMS + WhatsApp + Voice Calls', 'Virtual Kenya DID Number', 'Dedicated Carrier Route', '24/7 SLA'],
      },

      // MOBILE SASA BOUQUETS
      {
        id: 'MOBILE_SASA_BASIC',
        provider_id: 'MOBILE_SASA',
        provider_name: 'Mobile Sasa',
        bouquet_tier: 'BASIC',
        name: 'Mobile Sasa Basic Bouquet',
        description: 'Cost-effective SMS bundle for independent dispensaries on direct carrier links',
        sms_quantity: 1000,
        whatsapp_quantity: 0,
        voice_minutes: 0,
        monthly_price_kes: 1400,
        overage_sms_kes: 0.95,
        overage_whatsapp_kes: 0,
        overage_voice_min_kes: 0,
        unit_cost_sms_kes: 0.80,
        unit_cost_whatsapp_kes: 0,
        unit_cost_voice_min_kes: 0,
        validity_days: 30,
        is_active: true,
        features: ['Low-latency Safaricom/Airtel SMS', 'Alphanumeric Sender ID', 'Real-time DLR'],
      },
      {
        id: 'MOBILE_SASA_STANDARD',
        provider_id: 'MOBILE_SASA',
        provider_name: 'Mobile Sasa',
        bouquet_tier: 'STANDARD',
        name: 'Mobile Sasa Standard Bouquet',
        description: 'Optimized SMS & WhatsApp package for community pharmacy chains',
        sms_quantity: 4000,
        whatsapp_quantity: 1200,
        voice_minutes: 0,
        monthly_price_kes: 4200,
        overage_sms_kes: 0.80,
        overage_whatsapp_kes: 2.50,
        overage_voice_min_kes: 0,
        unit_cost_sms_kes: 0.75,
        unit_cost_whatsapp_kes: 2.30,
        unit_cost_voice_min_kes: 0,
        validity_days: 30,
        is_active: true,
        features: ['SMS + WhatsApp Cloud API', 'Refill Campaign Scheduler', 'Dynamic Contact Tags'],
      },
      {
        id: 'MOBILE_SASA_PREMIUM',
        provider_id: 'MOBILE_SASA',
        provider_name: 'Mobile Sasa',
        bouquet_tier: 'PREMIUM',
        name: 'Mobile Sasa Premium Bouquet',
        description: 'High-throughput enterprise bulk messaging & WhatsApp business suite',
        sms_quantity: 10000,
        whatsapp_quantity: 4500,
        voice_minutes: 0,
        monthly_price_kes: 7800,
        overage_sms_kes: 0.70,
        overage_whatsapp_kes: 2.20,
        overage_voice_min_kes: 0,
        unit_cost_sms_kes: 0.65,
        unit_cost_whatsapp_kes: 2.00,
        unit_cost_voice_min_kes: 0,
        validity_days: 30,
        is_active: true,
        features: ['10,000 SMS monthly pool', '4,500 WhatsApp Cloud convos', 'Enterprise Tier TPS', 'Dedicated Shortcode routing'],
      },

      // CELLCOM BOUQUETS
      {
        id: 'CELLCOM_BASIC',
        provider_id: 'CELLCOM',
        provider_name: 'Cellcom Africa',
        bouquet_tier: 'BASIC',
        name: 'Cellcom Basic Bouquet',
        description: 'Direct telco interconnect for transactional SMS at high deliverability',
        sms_quantity: 1200,
        whatsapp_quantity: 0,
        voice_minutes: 0,
        monthly_price_kes: 1600,
        overage_sms_kes: 0.90,
        overage_whatsapp_kes: 0,
        overage_voice_min_kes: 0,
        unit_cost_sms_kes: 0.75,
        unit_cost_whatsapp_kes: 0,
        unit_cost_voice_min_kes: 0,
        validity_days: 30,
        is_active: true,
        features: ['Direct SS7 Gateway', '99.9% SMS Delivery Rate', 'DLR callback webhook'],
      },
      {
        id: 'CELLCOM_STANDARD',
        provider_id: 'CELLCOM',
        provider_name: 'Cellcom Africa',
        bouquet_tier: 'STANDARD',
        name: 'Cellcom Standard Bouquet',
        description: 'High-speed SMS routing with Voice consultation support',
        sms_quantity: 4500,
        whatsapp_quantity: 0,
        voice_minutes: 60,
        monthly_price_kes: 4800,
        overage_sms_kes: 0.80,
        overage_whatsapp_kes: 0,
        overage_voice_min_kes: 3.20,
        unit_cost_sms_kes: 0.70,
        unit_cost_whatsapp_kes: 0,
        unit_cost_voice_min_kes: 3.00,
        validity_days: 30,
        is_active: true,
        features: ['4,500 SMS + 60 Voice Minutes', 'Doctor/Pharmacist Click-to-Call', 'Call Recording Ref', 'Provider Failover'],
      },
      {
        id: 'CELLCOM_PREMIUM',
        provider_id: 'CELLCOM',
        provider_name: 'Cellcom Africa',
        bouquet_tier: 'PREMIUM',
        name: 'Cellcom Premium Bouquet',
        description: 'Carrier-grade SS7 SMS + IVR Voice Telephony for large hospital clinics',
        sms_quantity: 12000,
        whatsapp_quantity: 0,
        voice_minutes: 350,
        monthly_price_kes: 9200,
        overage_sms_kes: 0.68,
        overage_whatsapp_kes: 0,
        overage_voice_min_kes: 3.00,
        unit_cost_sms_kes: 0.62,
        unit_cost_whatsapp_kes: 0,
        unit_cost_voice_min_kes: 2.80,
        validity_days: 30,
        is_active: true,
        features: ['12,000 SMS + 350 Voice Minutes', 'Kenya Geographic & Toll-Free DIDs', 'IVR Flow Automation', 'Multi-tenant SIP trunking'],
      },
    ];

    list.forEach((b) => this.providerBouquets.set(b.id, b));
  }

  getProviderBouquets(providerId?: string): ProviderBouquetConfig[] {
    const all = Array.from(this.providerBouquets.values());
    if (providerId) {
      return all.filter((b) => b.provider_id === providerId);
    }
    return all;
  }

  getProviderBouquet(id: string): ProviderBouquetConfig | undefined {
    return this.providerBouquets.get(id);
  }

  updateProviderBouquet(id: string, updates: Partial<ProviderBouquetConfig>): ProviderBouquetConfig {
    const existing = this.providerBouquets.get(id);
    if (!existing) {
      throw new Error(`Provider bouquet [${id}] not found`);
    }
    const updated = { ...existing, ...updates };
    this.providerBouquets.set(id, updated);
    return updated;
  }

  createProviderBouquet(bouquet: ProviderBouquetConfig): ProviderBouquetConfig {
    this.providerBouquets.set(bouquet.id, bouquet);
    return bouquet;
  }

  registerAdapter(adapter: IProviderAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  getAdapter(id: ProviderId): IProviderAdapter | undefined {
    return this.adapters.get(id);
  }

  getAllAdapters(): IProviderAdapter[] {
    return Array.from(this.adapters.values());
  }

  setProviderStatus(id: ProviderId, status: CommunicationProviderInfo['status']): void {
    this.providerStatuses.set(id, status);
  }

  getProviderStatus(id: ProviderId): CommunicationProviderInfo['status'] {
    return this.providerStatuses.get(id) || 'CONNECTED';
  }

  // Get complete metadata and live health for SuperAdmin provider cards (Rule 14 & 33)
  async getProvidersInfo(): Promise<CommunicationProviderInfo[]> {
    const list: CommunicationProviderInfo[] = [];

    for (const adapter of this.adapters.values()) {
      const balance = await adapter.getBalance().catch(() => ({
        amount: 0,
        currency: 'KES',
        last_checked: new Date().toISOString(),
      }));

      const isMobileSasa = adapter.id === 'MOBILE_SASA';
      const isRPDigital = adapter.id === 'RP_DIGITAL';
      const currentStatus = this.providerStatuses.get(adapter.id) || 'CONNECTED';

      list.push({
        id: adapter.id,
        name: adapter.name,
        code: adapter.id.toLowerCase(),
        description: isMobileSasa
          ? 'Kenya Telecom Carrier Direct SMS, WhatsApp Cloud & Shortcode Engine'
          : isRPDigital
          ? 'Cloud Telephony, WebRTC Voice DIDs & Multi-Channel Messaging'
          : 'High-Throughput SS7 SMS Gateway & Interactive Voice IVR Platform',
        status: currentStatus,
        capabilities: adapter.capabilities,
        supported_channels: adapter.supportedChannels,
        balance: {
          ...balance,
          low_balance_threshold: 3000,
        },
        metrics: {
          sent_count: isMobileSasa ? 14820 : isRPDigital ? 9340 : 6120,
          delivered_count: isMobileSasa ? 14612 : isRPDigital ? 9210 : 6050,
          failed_count: isMobileSasa ? 208 : isRPDigital ? 130 : 70,
          delivery_rate: isMobileSasa ? 98.6 : isRPDigital ? 98.6 : 98.8,
          avg_latency_ms: isMobileSasa ? 48 : isRPDigital ? 32 : 29,
          last_successful_request: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
          last_failed_request: undefined,
        },
        credentials_status: 'CONFIGURED_SERVER_SIDE',
        sender_ids: isMobileSasa ? ['AFYACARE', 'KLINIK_RX', '22144'] : isRPDigital ? ['AFYACARE', '+254207900000'] : ['AFYACARE', 'AFYA-OTP'],
        cost_per_unit: {
          sms: isMobileSasa ? 0.80 : isRPDigital ? 0.85 : 0.75,
          whatsapp: isMobileSasa ? 2.40 : isRPDigital ? 2.50 : 0,
          voice_per_min: isRPDigital ? 3.50 : 3.20,
          otp: isMobileSasa ? 0.80 : isRPDigital ? 0.85 : 0.75,
        },
      });
    }

    return list;
  }

  // Compatibility Engine (Rule 8, 9, 44): Check Bouquet + Provider + Channel validity
  checkCompatibility(
    bouquet: CommunicationBouquet,
    channels: {
      sms_provider?: ProviderId;
      whatsapp_provider?: ProviderId;
      voice_provider?: ProviderId;
      otp_provider?: ProviderId;
    }
  ): CompatibilityCheckResult {
    const bouquetDef = this.bouquets[bouquet];
    const missingCapabilities: string[] = [];

    // Check SMS provider
    if (channels.sms_provider) {
      const adapter = this.adapters.get(channels.sms_provider);
      if (!adapter || !adapter.capabilities.sms) {
        missingCapabilities.push(`Provider [${channels.sms_provider}] does not support SMS.`);
      }
    }

    // Check WhatsApp provider if required by Bouquet
    if (bouquetDef.features.whatsapp) {
      if (!channels.whatsapp_provider) {
        missingCapabilities.push('WhatsApp provider must be selected for Standard or Premium bouquets.');
      } else {
        const adapter = this.adapters.get(channels.whatsapp_provider);
        if (!adapter || !adapter.capabilities.whatsapp) {
          missingCapabilities.push(`Selected WhatsApp provider [${channels.whatsapp_provider}] does not support WhatsApp Cloud messaging.`);
        }
      }
    }

    // Check Voice provider if required by Bouquet
    if (bouquet === 'PREMIUM' && channels.voice_provider) {
      const adapter = this.adapters.get(channels.voice_provider);
      if (!adapter || !adapter.capabilities.voice) {
        missingCapabilities.push(`Selected Voice provider [${channels.voice_provider}] does not support Voice/DID calling.`);
      }
    }

    if (missingCapabilities.length === 0) {
      return {
        compatible: true,
        status: 'FULL_COMPATIBILITY',
        message: 'All selected channels and providers are fully validated against this bouquet capability matrix.',
        missingCapabilities: [],
      };
    }

    // If only voice is missing for premium, allow with limited capabilities
    const onlyVoiceMissing = missingCapabilities.every((m) => m.toLowerCase().includes('voice'));
    if (onlyVoiceMissing && bouquet === 'PREMIUM') {
      return {
        compatible: true,
        status: 'LIMITED_CAPABILITIES',
        message: 'Premium available with limited capabilities (Voice channel requires a voice-capable provider like RP Digital or Cellcom).',
        missingCapabilities,
        recommendedAction: 'Select RP Digital or Cellcom for Voice, or acknowledge Voice will remain inactive.',
      };
    }

    return {
      compatible: false,
      status: 'INCOMPATIBLE',
      message: 'Selected provider configuration does not satisfy bouquet requirements.',
      missingCapabilities,
      recommendedAction: 'Adjust provider selection to match required channels.',
    };
  }
}

export const providerRegistry = new ProviderRegistry();
