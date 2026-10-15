import {
  ProviderId,
  CommunicationChannel,
  CommunicationBouquet,
  CommunicationStatus,
  ProviderCapabilities,
  ChannelProviderConfig,
  PharmacyCommunicationProfile,
  ProviderAttempt,
  PatientCommunicationPreferences,
} from '../../types';

export interface ProviderDispatchOptions {
  pharmacy_id: string;
  patient_id?: string;
  sponsor_id?: string;
  recipient: string;
  message?: string;
  template_id?: string;
  template_name?: string;
  template_parameters?: Record<string, string>;
  caller_agent_phone?: string;
  channel: CommunicationChannel;
  event_type?: string;
  metadata?: Record<string, any>;
  bypass_limits?: boolean;
}

export interface ProviderExecutionResult {
  success: boolean;
  provider_id: ProviderId;
  provider_name: string;
  provider_message_id: string;
  tracking_id: string;
  status: CommunicationStatus;
  channel: CommunicationChannel;
  recipient: string;
  sender: string;
  timestamp: string;
  cost: number;
  currency: string;
  details?: string;
  error_code?: string;
  error_message?: string;
  call_duration_seconds?: number;
  recording_ref?: string;
  is_fallback?: boolean;
  attempts?: ProviderAttempt[];
}

export interface IProviderAdapter {
  id: ProviderId;
  name: string;
  capabilities: ProviderCapabilities;
  supportedChannels: CommunicationChannel[];

  sendSMS(
    recipient: string,
    message: string,
    senderId?: string,
    options?: Record<string, any>
  ): Promise<ProviderExecutionResult>;

  sendWhatsApp(
    recipient: string,
    templateName: string,
    parameters: Record<string, string>,
    options?: Record<string, any>
  ): Promise<ProviderExecutionResult>;

  sendVoice(
    recipient: string,
    callerId: string,
    options?: { agentPhone?: string; ttsMessage?: string; ivrMenuId?: string }
  ): Promise<ProviderExecutionResult>;

  sendOTP(
    recipient: string,
    code: string,
    senderId?: string
  ): Promise<ProviderExecutionResult>;

  getBalance(): Promise<{ amount: number; currency: string; last_checked: string }>;

  testConnection(
    channel: CommunicationChannel,
    testRecipient: string,
    senderId?: string
  ): Promise<ProviderExecutionResult>;
}

export interface BouquetCapabilityDefinition {
  bouquet: CommunicationBouquet;
  name: string;
  description: string;
  allowedChannels: CommunicationChannel[];
  features: {
    sms: boolean;
    whatsapp: boolean;
    voice: boolean;
    otp: boolean;
    bulk_messaging: boolean;
    personalized_bulk: boolean;
    scheduling: boolean;
    campaigns: boolean;
    provider_fallback: boolean;
    multi_provider_routing: boolean;
    two_way_sms: boolean;
    shortcode: boolean;
    ussd: boolean;
    advanced_analytics: boolean;
    advanced_audit: boolean;
    enterprise_controls: boolean;
  };
  defaultLimits: {
    sms_monthly_allowance: number;
    sms_daily_max: number;
    whatsapp_monthly_allowance: number;
    whatsapp_daily_max: number;
    voice_monthly_minutes: number;
    campaigns_monthly_max: number;
    recipients_per_campaign_max: number;
  };
  defaultCommercial: {
    monthly_subscription_kes: number;
    included_sms: number;
    overage_sms_kes: number;
    overage_whatsapp_kes: number;
    voice_rate_per_min_kes: number;
    klinik_margin_percent: number;
  };
}

export interface CompatibilityCheckResult {
  compatible: boolean;
  status: 'FULL_COMPATIBILITY' | 'LIMITED_CAPABILITIES' | 'INCOMPATIBLE';
  message: string;
  missingCapabilities: string[];
  recommendedAction?: string;
}
