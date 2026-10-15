import { CommunicationChannel, CommunicationStatus, ProviderCapabilities, ProviderId } from '../../../types';
import { IProviderAdapter, ProviderExecutionResult } from '../types';

export abstract class BaseAdapter implements IProviderAdapter {
  abstract id: ProviderId;
  abstract name: string;
  abstract capabilities: ProviderCapabilities;
  abstract supportedChannels: CommunicationChannel[];

  // Data Minimization (Rule 40): Strip sensitive medical terms before outbound SMS/WhatsApp
  sanitizeMessageContent(rawMessage: string): string {
    const sensitiveTerms = [
      /hypertension/gi,
      /diabetes/gi,
      /hiv(\/aids)?/gi,
      /asthma/gi,
      /kidney disease/gi,
      /cancer/gi,
      /depression/gi,
      /schizophrenia/gi,
      /epilepsy/gi,
      /tuberculosis/gi,
    ];

    let sanitized = rawMessage;
    sensitiveTerms.forEach((term) => {
      sanitized = sanitized.replace(term, 'chronic care');
    });
    return sanitized;
  }

  // Format Kenya phone numbers to standard E.164 (+2547XXXXXXXX)
  normalizePhone(phone: string): string {
    let clean = phone.replace(/[^0-9+]/g, '');
    if (clean.startsWith('0')) {
      clean = '+254' + clean.slice(1);
    } else if (clean.startsWith('254')) {
      clean = '+' + clean;
    } else if (!clean.startsWith('+')) {
      clean = '+254' + clean;
    }
    return clean;
  }

  // Check if a phone number is permanently invalid (does not trigger fallback)
  isPermanentInvalidNumber(phone: string): boolean {
    const normalized = this.normalizePhone(phone);
    return normalized.length < 10 || !/^\+254(7|1)\d{8}$/.test(normalized);
  }

  abstract sendSMS(
    recipient: string,
    message: string,
    senderId?: string,
    options?: Record<string, any>
  ): Promise<ProviderExecutionResult>;

  abstract sendWhatsApp(
    recipient: string,
    templateName: string,
    parameters: Record<string, string>,
    options?: Record<string, any>
  ): Promise<ProviderExecutionResult>;

  abstract sendVoice(
    recipient: string,
    callerId: string,
    options?: { agentPhone?: string; ttsMessage?: string; ivrMenuId?: string }
  ): Promise<ProviderExecutionResult>;

  abstract sendOTP(
    recipient: string,
    code: string,
    senderId?: string
  ): Promise<ProviderExecutionResult>;

  abstract getBalance(): Promise<{ amount: number; currency: string; last_checked: string }>;

  abstract testConnection(
    channel: CommunicationChannel,
    testRecipient: string,
    senderId?: string
  ): Promise<ProviderExecutionResult>;
}
