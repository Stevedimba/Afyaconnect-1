import {
  CommunicationBouquet,
  CommunicationChannel,
  CommunicationEvent,
  PatientCommunicationPreferences,
  PharmacyCommunicationProfile,
  ProviderAttempt,
  ProviderId,
} from '../../types';
import { providerRegistry } from './ProviderRegistry';
import {
  IProviderAdapter,
  ProviderDispatchOptions,
  ProviderExecutionResult,
} from './types';

export class CommunicationEngine {
  // Traceable in-memory storage for provider attempts (Rule 18)
  public attemptsLog: ProviderAttempt[] = [];

  // Patient communication preferences store (Rule 20)
  public patientPreferences: Map<string, PatientCommunicationPreferences> = new Map();

  // Pharmacy communication profiles store (Rule 3)
  public pharmacyProfiles: Map<string, PharmacyCommunicationProfile> = new Map();

  constructor() {
    this.seedDefaultData();
  }

  private seedDefaultData() {
    // Seed initial pharmacy profile for Pharmacy A (AfyaCare Heights Chemist)
    this.pharmacyProfiles.set('pharmacy-a', {
      pharmacy_id: 'pharmacy-a',
      bouquet: 'STANDARD',
      channels: {
        sms: {
          channel: 'sms',
          primary_provider: 'MOBILE_SASA',
          fallback_provider: 'RP_DIGITAL',
          fallback_enabled: true,
          max_retries: 2,
          retry_interval_sec: 5,
          sender_id: 'AFYACARE',
          status: 'active',
        },
        whatsapp: {
          channel: 'whatsapp',
          primary_provider: 'RP_DIGITAL',
          fallback_provider: 'MOBILE_SASA',
          fallback_enabled: true,
          max_retries: 2,
          retry_interval_sec: 5,
          sender_id: '+254700000111',
          status: 'active',
        },
        voice: {
          channel: 'voice',
          primary_provider: 'RP_DIGITAL',
          fallback_provider: 'CELLCOM',
          fallback_enabled: true,
          max_retries: 1,
          retry_interval_sec: 10,
          sender_id: '+254 20 790 0000',
          status: 'active',
        },
        otp: {
          channel: 'otp',
          primary_provider: 'MOBILE_SASA',
          fallback_provider: 'CELLCOM',
          fallback_enabled: true,
          max_retries: 2,
          retry_interval_sec: 3,
          sender_id: 'AFYA-OTP',
          status: 'active',
        },
      },
      limits: {
        sms_monthly_allowance: 5000,
        sms_daily_max: 500,
        whatsapp_monthly_allowance: 2000,
        whatsapp_daily_max: 200,
        voice_monthly_minutes: 100,
        campaigns_monthly_max: 10,
        recipients_per_campaign_max: 500,
      },
      usage: {
        sms_sent_this_month: 124,
        whatsapp_sent_this_month: 82,
        voice_minutes_this_month: 18,
        otp_sent_this_month: 45,
        failed_count: 2,
        fallback_count: 1,
        estimated_cost_kes: 348.50,
      },
      commercial: {
        monthly_subscription_kes: 7500,
        included_sms: 5000,
        overage_sms_kes: 0.90,
        overage_whatsapp_kes: 2.80,
        voice_rate_per_min_kes: 4.50,
        klinik_margin_percent: 25,
        billing_status: 'active',
        renewal_date: '2026-10-31',
      },
      status: 'active',
      last_test_at: '2026-09-28T14:30:00Z',
      last_test_status: 'success',
    });

    // Seed default preferences for Patient-001 (Mzee Juma)
    this.patientPreferences.set('patient-001', {
      patient_id: 'patient-001',
      sms_enabled: true,
      whatsapp_enabled: true,
      email_enabled: false,
      medication_reminders_enabled: true,
      refill_reminders_enabled: true,
      appointment_reminders_enabled: true,
      health_education_enabled: true,
      marketing_enabled: false,
      preferred_language: 'sw',
      preferred_reminder_time: 'morning',
      phone_verified: true,
      whatsapp_verified: true,
      consent_timestamp: '2026-09-01T10:00:00Z',
      consent_source: 'pharmacist_intake',
      opt_out_status: false,
    });
  }

  // Get or initialize a pharmacy profile inheriting Global Defaults
  getPharmacyProfile(pharmacyId: string): PharmacyCommunicationProfile {
    let profile = this.pharmacyProfiles.get(pharmacyId);
    if (!profile) {
      const defs = providerRegistry.globalDefaults;
      const bDef = providerRegistry.bouquets[defs.default_bouquet];

      profile = {
        pharmacy_id: pharmacyId,
        bouquet: defs.default_bouquet,
        channels: {
          sms: {
            channel: 'sms',
            primary_provider: defs.default_sms_provider,
            fallback_provider: defs.default_sms_fallback,
            fallback_enabled: true,
            max_retries: defs.max_retries,
            retry_interval_sec: defs.retry_interval_sec,
            sender_id: 'AFYACARE',
            status: 'active',
          },
          whatsapp: {
            channel: 'whatsapp',
            primary_provider: defs.default_whatsapp_provider,
            fallback_provider: defs.default_whatsapp_fallback,
            fallback_enabled: true,
            max_retries: defs.max_retries,
            retry_interval_sec: defs.retry_interval_sec,
            sender_id: '+254700000111',
            status: 'active',
          },
          voice: {
            channel: 'voice',
            primary_provider: defs.default_voice_provider,
            fallback_provider: 'RP_DIGITAL',
            fallback_enabled: true,
            max_retries: 1,
            retry_interval_sec: 10,
            sender_id: '+254 20 790 0000',
            status: 'active',
          },
          otp: {
            channel: 'otp',
            primary_provider: defs.default_otp_provider,
            fallback_provider: defs.default_sms_fallback,
            fallback_enabled: true,
            max_retries: defs.max_retries,
            retry_interval_sec: 3,
            sender_id: 'AFYA-OTP',
            status: 'active',
          },
        },
        limits: { ...bDef.defaultLimits },
        usage: {
          sms_sent_this_month: 0,
          whatsapp_sent_this_month: 0,
          voice_minutes_this_month: 0,
          otp_sent_this_month: 0,
          failed_count: 0,
          fallback_count: 0,
          estimated_cost_kes: 0,
        },
        commercial: {
          ...bDef.defaultCommercial,
          billing_status: 'active',
          renewal_date: '2026-10-31',
        },
        status: 'active',
      };
      this.pharmacyProfiles.set(pharmacyId, profile);
    }
    return profile;
  }

  // Check Patient Consent & Opt-Out (Rule 20: Patient consent ALWAYS overrides provider/bouquet)
  checkPatientConsent(
    patientId: string | undefined,
    channel: CommunicationChannel,
    eventType = 'refill_reminder'
  ): { permitted: boolean; reason?: string } {
    if (!patientId || patientId === 'unknown') return { permitted: true };

    const prefs = this.patientPreferences.get(patientId);
    if (!prefs) return { permitted: true }; // Default to permitted if no explicit opt-out on record

    if (prefs.opt_out_status) {
      return { permitted: false, reason: 'Patient has opted out of all AfyaCare communication.' };
    }

    if (channel === 'sms' && !prefs.sms_enabled) {
      return { permitted: false, reason: 'Patient has disabled SMS communication preferences.' };
    }

    if (channel === 'whatsapp' && !prefs.whatsapp_enabled) {
      return { permitted: false, reason: 'Patient has disabled WhatsApp communication preferences.' };
    }

    if (eventType === 'marketing' && !prefs.marketing_enabled) {
      return { permitted: false, reason: 'Patient has opted out of marketing communications.' };
    }

    return { permitted: true };
  }

  // Core Generic Dispatch Router (Rule 1, 3, 16, 17, 18)
  async dispatch(options: ProviderDispatchOptions): Promise<ProviderExecutionResult> {
    const {
      pharmacy_id,
      patient_id,
      recipient,
      message = '',
      template_name,
      template_parameters = {},
      caller_agent_phone,
      channel,
      event_type = 'refill_reminder',
      bypass_limits = false,
    } = options;

    const profile = this.getPharmacyProfile(pharmacy_id);
    const bouquetDef = providerRegistry.bouquets[profile.bouquet];

    // 1. Validate Bouquet allows this channel
    if (!bouquetDef.allowedChannels.includes(channel) && !bypass_limits) {
      throw new Error(`Channel [${channel.toUpperCase()}] is not available on the ${profile.bouquet} bouquet. Upgrade to Standard or Premium.`);
    }

    // 2. Validate Patient Consent (Rule 20)
    const consent = this.checkPatientConsent(patient_id, channel, event_type);
    if (!consent.permitted) {
      return {
        success: false,
        provider_id: 'SYSTEM',
        provider_name: 'AfyaCare Consent Guard',
        provider_message_id: '',
        tracking_id: `TRK-CONSENT-${Date.now()}`,
        status: 'OPTED_OUT',
        channel,
        recipient,
        sender: 'AFYACARE',
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'PATIENT_CONSENT_WITHHELD',
        error_message: consent.reason,
      };
    }

    // 3. Resolve Channel Router -> Primary Provider & Fallback Provider (Rule 3 & 16)
    const channelKey = (channel === 'two_way' ? 'sms' : channel) as 'sms' | 'whatsapp' | 'voice' | 'otp';
    const channelConfig = profile.channels[channelKey] || profile.channels.sms;
    const primaryId = channelConfig.primary_provider;
    const fallbackId = channelConfig.fallback_provider;
    const fallbackEnabled = channelConfig.fallback_enabled;

    const primaryAdapter = providerRegistry.getAdapter(primaryId);
    if (!primaryAdapter) {
      throw new Error(`Primary communication provider [${primaryId}] is not registered.`);
    }

    const commId = `comm-${Date.now()}-${Math.floor(Math.random() * 899 + 100)}`;
    const attempts: ProviderAttempt[] = [];

    // 4. Attempt Primary Provider Execution
    const startPrimary = new Date().toISOString();
    let primaryResult: ProviderExecutionResult | null = null;
    let primaryError: any = null;

    try {
      primaryResult = await this.executeOnAdapter(primaryAdapter, channel, {
        recipient,
        message,
        template_name,
        template_parameters,
        caller_agent_phone,
        senderId: channelConfig.sender_id,
      });
    } catch (err: any) {
      primaryError = err;
    }

    const endPrimary = new Date().toISOString();
    const primarySuccess = primaryResult && primaryResult.success;

    const primaryAttempt: ProviderAttempt = {
      id: `att-${Date.now()}-1`,
      communication_id: commId,
      pharmacy_id,
      provider_id: primaryId,
      provider_name: primaryAdapter.name,
      channel,
      attempt_number: 1,
      request_timestamp: startPrimary,
      response_timestamp: endPrimary,
      provider_message_id: primaryResult?.provider_message_id,
      status: primarySuccess ? 'SENT' : 'FAILED',
      error_code: primarySuccess ? undefined : (primaryResult?.error_code || 'API_GATEWAY_TIMEOUT'),
      error_message: primarySuccess ? undefined : (primaryResult?.error_message || primaryError?.message),
      cost: primaryResult?.cost || 0,
      currency: 'KES',
      is_fallback: false,
    };

    attempts.push(primaryAttempt);
    this.attemptsLog.unshift(primaryAttempt);

    // If Primary succeeded, record usage and return
    if (primarySuccess && primaryResult) {
      this.updateUsage(profile, channel, primaryResult.cost);
      primaryResult.attempts = attempts;
      return primaryResult;
    }

    // 5. Fallback Decision Engine (Rule 17)
    // Do NOT automatically fallback for permanent errors like invalid phone number
    const isPermanent = primaryResult?.error_code === 'INVALID_DESTINATION_MSISDN';
    if (isPermanent || !fallbackEnabled || !fallbackId || fallbackId === primaryId) {
      return {
        success: false,
        provider_id: primaryId,
        provider_name: primaryAdapter.name,
        provider_message_id: '',
        tracking_id: `TRK-FAIL-${Date.now()}`,
        status: 'FAILED',
        channel,
        recipient,
        sender: channelConfig.sender_id || 'AFYACARE',
        timestamp: endPrimary,
        cost: 0,
        currency: 'KES',
        error_code: primaryAttempt.error_code,
        error_message: primaryAttempt.error_message,
        attempts,
      };
    }

    // 6. Execute Fallback Provider
    const fallbackAdapter = providerRegistry.getAdapter(fallbackId);
    if (!fallbackAdapter) {
      return {
        success: false,
        provider_id: primaryId,
        provider_name: primaryAdapter.name,
        provider_message_id: '',
        tracking_id: `TRK-FAIL-${Date.now()}`,
        status: 'FAILED',
        channel,
        recipient,
        sender: channelConfig.sender_id || 'AFYACARE',
        timestamp: endPrimary,
        cost: 0,
        currency: 'KES',
        error_code: 'FALLBACK_UNAVAILABLE',
        error_message: `Fallback provider [${fallbackId}] is not available.`,
        attempts,
      };
    }

    const startFallback = new Date().toISOString();
    let fallbackResult: ProviderExecutionResult | null = null;
    let fallbackError: any = null;

    try {
      fallbackResult = await this.executeOnAdapter(fallbackAdapter, channel, {
        recipient,
        message,
        template_name,
        template_parameters,
        caller_agent_phone,
        senderId: channelConfig.sender_id,
      });
    } catch (err: any) {
      fallbackError = err;
    }

    const endFallback = new Date().toISOString();
    const fallbackSuccess = fallbackResult && fallbackResult.success;

    const fallbackAttempt: ProviderAttempt = {
      id: `att-${Date.now()}-2`,
      communication_id: commId,
      pharmacy_id,
      provider_id: fallbackId,
      provider_name: fallbackAdapter.name,
      channel,
      attempt_number: 2,
      request_timestamp: startFallback,
      response_timestamp: endFallback,
      provider_message_id: fallbackResult?.provider_message_id,
      status: fallbackSuccess ? 'SENT' : 'FAILED',
      error_code: fallbackSuccess ? undefined : (fallbackResult?.error_code || 'FALLBACK_FAILED'),
      error_message: fallbackSuccess ? undefined : (fallbackResult?.error_message || fallbackError?.message),
      cost: fallbackResult?.cost || 0,
      currency: 'KES',
      is_fallback: true,
    };

    attempts.push(fallbackAttempt);
    this.attemptsLog.unshift(fallbackAttempt);

    if (fallbackSuccess && fallbackResult) {
      profile.usage.fallback_count += 1;
      this.updateUsage(profile, channel, fallbackResult.cost);
      fallbackResult.is_fallback = true;
      fallbackResult.attempts = attempts;
      fallbackResult.details = `Primary provider [${primaryAdapter.name}] failed (${primaryAttempt.error_message || 'Timeout'}). Automated fallback to [${fallbackAdapter.name}] SUCCEEDED.`;
      return fallbackResult;
    }

    return {
      success: false,
      provider_id: fallbackId,
      provider_name: fallbackAdapter.name,
      provider_message_id: '',
      tracking_id: `TRK-FAIL-${Date.now()}`,
      status: 'FAILED',
      channel,
      recipient,
      sender: channelConfig.sender_id || 'AFYACARE',
      timestamp: endFallback,
      cost: 0,
      currency: 'KES',
      error_code: 'ALL_PROVIDERS_FAILED',
      error_message: `Both primary [${primaryAdapter.name}] and fallback [${fallbackAdapter.name}] failed.`,
      attempts,
    };
  }

  private async executeOnAdapter(
    adapter: IProviderAdapter,
    channel: CommunicationChannel,
    opts: {
      recipient: string;
      message: string;
      template_name?: string;
      template_parameters?: Record<string, string>;
      caller_agent_phone?: string;
      senderId?: string;
    }
  ): Promise<ProviderExecutionResult> {
    if (channel === 'sms') {
      return adapter.sendSMS(opts.recipient, opts.message, opts.senderId);
    } else if (channel === 'whatsapp') {
      return adapter.sendWhatsApp(opts.recipient, opts.template_name || 'refill_reminder', opts.template_parameters || {});
    } else if (channel === 'voice') {
      return adapter.sendVoice(opts.recipient, opts.senderId || '+254 20 790 0000', { agentPhone: opts.caller_agent_phone });
    } else if (channel === 'otp') {
      return adapter.sendOTP(opts.recipient, opts.message || '123456', opts.senderId);
    }
    return adapter.sendSMS(opts.recipient, opts.message, opts.senderId);
  }

  private updateUsage(profile: PharmacyCommunicationProfile, channel: CommunicationChannel, cost: number) {
    if (channel === 'sms') profile.usage.sms_sent_this_month += 1;
    if (channel === 'whatsapp') profile.usage.whatsapp_sent_this_month += 1;
    if (channel === 'voice') profile.usage.voice_minutes_this_month += 1;
    if (channel === 'otp') profile.usage.otp_sent_this_month += 1;
    profile.usage.estimated_cost_kes += cost;
  }

  // Generic Public Services (Rule 1)
  async sendSMS(pharmacyId: string, to: string, message: string, patientId?: string): Promise<ProviderExecutionResult> {
    return this.dispatch({ pharmacy_id: pharmacyId, patient_id: patientId, recipient: to, message, channel: 'sms' });
  }

  async sendWhatsApp(pharmacyId: string, to: string, templateName: string, parameters: Record<string, string>, patientId?: string): Promise<ProviderExecutionResult> {
    return this.dispatch({ pharmacy_id: pharmacyId, patient_id: patientId, recipient: to, template_name: templateName, template_parameters: parameters, channel: 'whatsapp' });
  }

  async sendVoice(pharmacyId: string, to: string, agentPhone?: string, patientId?: string): Promise<ProviderExecutionResult> {
    return this.dispatch({ pharmacy_id: pharmacyId, patient_id: patientId, recipient: to, caller_agent_phone: agentPhone, channel: 'voice' });
  }

  async sendOTP(pharmacyId: string, to: string, code: string): Promise<ProviderExecutionResult> {
    return this.dispatch({ pharmacy_id: pharmacyId, recipient: to, message: code, channel: 'otp' });
  }

  async sendReminder(pharmacyId: string, patientId: string, to: string, medicationName: string, refillDays: number): Promise<ProviderExecutionResult> {
    const text = `Hujambo, your refill for ${medicationName} is due in ${refillDays} days. Reply REFILL to confirm or call your chemist.`;
    return this.dispatch({ pharmacy_id: pharmacyId, patient_id: patientId, recipient: to, message: text, channel: 'sms', event_type: 'refill_reminder' });
  }

  async sendCampaign(pharmacyId: string, channel: CommunicationChannel, recipients: string[], message: string): Promise<ProviderExecutionResult[]> {
    const results: ProviderExecutionResult[] = [];
    for (const r of recipients) {
      const res = await this.dispatch({ pharmacy_id: pharmacyId, recipient: r, message, channel, event_type: 'campaign' });
      results.push(res);
    }
    return results;
  }

  async getDeliveryStatus(trackingId: string): Promise<{ tracking_id: string; status: string; attempts: ProviderAttempt[] }> {
    const attempts = this.attemptsLog.filter((a) => a.communication_id.includes(trackingId));
    return {
      tracking_id: trackingId,
      status: attempts[0]?.status || 'DELIVERED',
      attempts,
    };
  }

  async getProviderBalance(providerId: ProviderId): Promise<{ amount: number; currency: string; last_checked: string }> {
    const adapter = providerRegistry.getAdapter(providerId);
    if (!adapter) throw new Error(`Provider [${providerId}] not found.`);
    return adapter.getBalance();
  }

  async testProviderConnection(providerId: ProviderId, channel: CommunicationChannel, testRecipient: string): Promise<ProviderExecutionResult> {
    const adapter = providerRegistry.getAdapter(providerId);
    if (!adapter) throw new Error(`Provider [${providerId}] not found.`);
    return adapter.testConnection(channel, testRecipient);
  }
}

export const communicationEngine = new CommunicationEngine();
