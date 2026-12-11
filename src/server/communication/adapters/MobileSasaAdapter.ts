import { CommunicationChannel, ProviderCapabilities, ProviderId } from '../../../types';
import { ProviderExecutionResult } from '../types';
import { BaseAdapter } from './BaseAdapter';

export class MobileSasaAdapter extends BaseAdapter {
  id: ProviderId = 'MOBILE_SASA';
  name = 'Mobile Sasa';

  capabilities: ProviderCapabilities = {
    sms: true,
    whatsapp: true,
    voice: false, // Mobile Sasa focuses on SMS/WhatsApp/USSD
    otp: true,
    two_way_sms: true,
    shortcode: true,
    ussd: true,
    bulk_messaging: true,
    personalized_bulk: true,
    templates: true,
    delivery_reports: true,
    read_receipts: true,
    campaigns: true,
    scheduling: true,
  };

  supportedChannels: CommunicationChannel[] = ['sms', 'whatsapp', 'otp', 'two_way'];

  private getApiKey(): string {
    return (
      process.env.MOBILE_SASA_API_KEY ||
      process.env.MOBILESASA_API_KEY ||
      process.env.MOBILESASA_TOKEN ||
      ''
    ).trim();
  }

  private senderIdDefault: string;
  private endpoint: string;

  constructor() {
    super();
    this.senderIdDefault = (
      process.env.MOBILE_SASA_SENDER_ID ||
      process.env.MOBILESASA_SENDER_ID ||
      'AFYACONNECT'
    ).trim();
    this.endpoint = (
      process.env.MOBILE_SASA_ENDPOINT || 'https://api.mobilesasa.com/v1'
    ).trim();
  }

  async sendSMS(
    recipient: string,
    message: string,
    senderId?: string,
    _options?: Record<string, any>
  ): Promise<ProviderExecutionResult> {
    const safeRecipient = this.normalizePhone(recipient);
    if (this.isPermanentInvalidNumber(safeRecipient)) {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: `TRK-MS-${Date.now()}`,
        status: 'FAILED',
        channel: 'sms',
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'INVALID_DESTINATION_MSISDN',
        error_message: `Recipient phone number ${recipient} is invalid per Kenya numbering plan.`,
      };
    }

    const token = this.getApiKey();
    if (!token) {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: `TRK-MS-${Date.now()}`,
        status: 'FAILED',
        channel: 'sms',
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'NOT_CONFIGURED',
        error_message: 'MobileSasa credentials (MOBILESASA_TOKEN / MOBILESASA_API_KEY) are not configured.',
      };
    }

    const safeMessage = this.sanitizeMessageContent(message);
    const trackingId = `TRK-${Date.now()}`;
    const phone254 = safeRecipient.replace(/^\+/, '');

    try {
      const res = await fetch(`${this.endpoint}/send/message`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          senderID: senderId || this.senderIdDefault,
          message: safeMessage,
          phone: phone254,
        }),
      });
      const data: any = await res.json().catch(() => ({}));
      const failed = !res.ok || data?.status === false;
      if (failed) {
        return {
          success: false,
          provider_id: this.id,
          provider_name: this.name,
          provider_message_id: '',
          tracking_id: trackingId,
          status: 'FAILED',
          channel: 'sms',
          recipient: safeRecipient,
          sender: senderId || this.senderIdDefault,
          timestamp: new Date().toISOString(),
          cost: 0,
          currency: 'KES',
          error_code: data?.responseCode || `HTTP_${res.status}`,
          error_message: data?.message || `MobileSasa returned HTTP ${res.status}`,
        };
      }
      return {
        success: true,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: data?.messageId || data?.id || trackingId,
        tracking_id: trackingId,
        status: 'SENT',
        channel: 'sms',
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0.8,
        currency: 'KES',
        details: `MobileSasa SMS dispatched via ${senderId || this.senderIdDefault}.`,
      };
    } catch (err: any) {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: trackingId,
        status: 'FAILED',
        channel: 'sms',
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'MOBILESASA_REQUEST_FAILED',
        error_message: err?.message || 'MobileSasa API request failed',
      };
    }
  }

  async sendWhatsApp(
    recipient: string,
    templateName: string,
    _parameters: Record<string, string>,
    _options?: Record<string, any>
  ): Promise<ProviderExecutionResult> {
    const safeRecipient = this.normalizePhone(recipient);
    const token = (process.env.WHATSAPP_TOKEN || '').trim();
    const phoneId = (process.env.WHATSAPP_PHONE_ID || '').trim();
    if (!token || !phoneId) {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: `TRK-WA-${Date.now()}`,
        status: 'FAILED',
        channel: 'whatsapp',
        recipient: safeRecipient,
        sender: '',
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'NOT_CONFIGURED',
        error_message: `WhatsApp Cloud credentials not configured for template ${templateName}.`,
      };
    }
    return {
      success: false,
      provider_id: this.id,
      provider_name: this.name,
      provider_message_id: '',
      tracking_id: `TRK-WA-${Date.now()}`,
      status: 'FAILED',
      channel: 'whatsapp',
      recipient: safeRecipient,
      sender: phoneId,
      timestamp: new Date().toISOString(),
      cost: 0,
      currency: 'KES',
      error_code: 'USE_NOTIFICATION_ROUTER',
      error_message: 'Dispatch WhatsApp templates through the central NotificationRouter.',
    };
  }

  async sendVoice(): Promise<ProviderExecutionResult> {
    throw new Error('Mobile Sasa does not support Voice/IVR calling.');
  }

  async sendOTP(
    recipient: string,
    code: string,
    senderId?: string
  ): Promise<ProviderExecutionResult> {
    return this.sendSMS(
      recipient,
      `AfyaConnect: Your verification code is ${code}. Valid for 15 mins. Do not share this code.`,
      senderId
    );
  }

  async getBalance(): Promise<{ amount: number; currency: string; last_checked: string }> {
    const token = this.getApiKey();
    if (!token) {
      return { amount: 0, currency: 'KES', last_checked: new Date().toISOString() };
    }
    try {
      const res = await fetch(`${this.endpoint}/get-balance`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      const data: any = await res.json().catch(() => ({}));
      const amt = Number(data?.balance ?? data?.units ?? 0);
      return {
        amount: Number.isFinite(amt) ? amt : 0,
        currency: 'KES',
        last_checked: new Date().toISOString(),
      };
    } catch {
      return { amount: 0, currency: 'KES', last_checked: new Date().toISOString() };
    }
  }

  async testConnection(
    channel: CommunicationChannel,
    testRecipient: string,
    senderId?: string
  ): Promise<ProviderExecutionResult> {
    const safeRecipient = this.normalizePhone(testRecipient);
    const trackingId = `TRK-TEST-${Date.now()}`;

    if (channel === 'voice') {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: trackingId,
        status: 'FAILED',
        channel: 'voice',
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'UNSUPPORTED_CHANNEL',
        error_message: 'Mobile Sasa does not offer Voice/DID service.',
      };
    }

    const token = this.getApiKey();
    if (!token) {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: trackingId,
        status: 'FAILED',
        channel,
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'NOT_CONFIGURED',
        error_message: 'MobileSasa credentials not configured.',
      };
    }

    try {
      const res = await fetch(`${this.endpoint}/get-balance`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || data?.status === false) {
        return {
          success: false,
          provider_id: this.id,
          provider_name: this.name,
          provider_message_id: '',
          tracking_id: trackingId,
          status: 'FAILED',
          channel,
          recipient: safeRecipient,
          sender: senderId || this.senderIdDefault,
          timestamp: new Date().toISOString(),
          cost: 0,
          currency: 'KES',
          error_code: `HTTP_${res.status}`,
          error_message: data?.message || 'MobileSasa credential check failed.',
        };
      }
      return {
        success: true,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: trackingId,
        tracking_id: trackingId,
        status: 'SENT',
        channel,
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        details: `MobileSasa API verified for ${senderId || this.senderIdDefault}.`,
      };
    } catch (err: any) {
      return {
        success: false,
        provider_id: this.id,
        provider_name: this.name,
        provider_message_id: '',
        tracking_id: trackingId,
        status: 'FAILED',
        channel,
        recipient: safeRecipient,
        sender: senderId || this.senderIdDefault,
        timestamp: new Date().toISOString(),
        cost: 0,
        currency: 'KES',
        error_code: 'CONNECTION_ERROR',
        error_message: err?.message || 'Unable to connect to MobileSasa API',
      };
    }
  }
}
