import crypto from 'crypto';
import {
  SasaPayConfig,
  SasaPayChannelCode,
  PaymentTransaction,
  PharmacyInvoice,
  CallbackProcessingRecord,
  ReconciliationException,
  ReconciliationSummary,
  PaymentTransactionStatus,
} from '../../types';

export interface SasaPayTokenResponse {
  access_token: string;
  expires_in: number;
  token_type: string;
  scope?: string;
}

export interface SasaPayPaymentRequest {
  merchantCode: string;
  networkCode: SasaPayChannelCode;
  phoneNumber: string;
  amount: number;
  currency: string;
  accountReference: string;
  transactionDesc: string;
  callBackURL: string;
}

export interface SasaPayPaymentResponse {
  status: boolean;
  response_code: string;
  response_description: string;
  detail?: string;
  CheckoutRequestID: string;
  MerchantTransactionReference: string;
}

export interface SasaPayCallbackPayload {
  ResultCode: number | string;
  ResultDesc: string;
  CheckoutRequestID: string;
  CheckoutID?: string;
  MerchantTransactionReference: string;
  TransactionAmount: number | string;
  BillRefNumber?: string;
  AccountReference?: string;
  AccountNumber?: string;
  SasaPayAccount?: string;
  ThirdPartyTransID?: string;
  SasaPayTransactionCode?: string;
  MpesaReceiptNumber?: string;
  TransactionCode?: string;
  TransactionDate?: string;
  CustomerMobile?: string;
  PhoneNumber?: string;
  MSISDN?: string;
  MerchantCode?: string;
  BusinessShortCode?: string;
  OrderReference?: string;
}

export interface SasaPayStatusResponse {
  status: boolean;
  response_code: string;
  response_description: string;
  data?: {
    TransactionStatus?: 'Success' | 'Failed' | 'Pending' | 'Cancelled' | 'Unknown';
    ResultCode?: number;
    ResultDesc?: string;
    CheckoutRequestID?: string;
    MerchantTransactionReference?: string;
    Amount?: number;
    TransactionCode?: string;
  };
}

export class SasaPayService {
  private config: SasaPayConfig;
  private cachedToken: string | null = null;
  private tokenExpiresAt: number = 0;
  private isLiveCredentialsConfigured: boolean = false;

  constructor() {
    const env = (process.env.SASAPAY_ENVIRONMENT || 'SANDBOX').toUpperCase() as 'SANDBOX' | 'PRODUCTION';
    const clientId = process.env.SASAPAY_CLIENT_ID || 'sasa_client_afya_sandbox';
    const clientSecret = process.env.SASAPAY_CLIENT_SECRET || 'sasa_secret_afya_sandbox_key_99812';
    const merchantCode = process.env.SASAPAY_MERCHANT_CODE || '500467';
    const channel = (
      process.env.SASAPAY_NETWORK_CODE ||
      process.env.SASAPAY_COLLECTION_CHANNEL ||
      '63902'
    ) as SasaPayChannelCode;
    const callbackUrl = process.env.SASAPAY_CALLBACK_URL || 'https://afyaconnect.co.ke/api/payments/sasapay/callback';
    const rawBaseUrl =
      process.env.SASAPAY_BASE_URL ||
      process.env.SASAPAY_API_BASE_URL ||
      (env === 'PRODUCTION' ? 'https://api.sasapay.app' : 'https://sandbox.sasapay.app');
    const prefixedBaseUrl = /^https?:\/\//i.test(rawBaseUrl.trim())
      ? rawBaseUrl.trim()
      : `https://${rawBaseUrl.trim()}`;
    const baseUrl = prefixedBaseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');

    this.isLiveCredentialsConfigured = Boolean(
      process.env.SASAPAY_CLIENT_ID && process.env.SASAPAY_CLIENT_SECRET
    );

    this.config = {
      id: 'sasapay-global-config',
      pharmacy_tenant_id: 'platform',
      provider_name: 'SASAPAY',
      environment: env,
      client_id: clientId,
      client_secret: clientSecret,
      merchant_code: merchantCode,
      collection_channel: channel,
      callback_url: callbackUrl,
      api_base_url: baseUrl,
      enabled: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  }

  public getConfig(): SasaPayConfig {
    return {
      ...this.config,
      client_secret: this.config.client_secret ? '••••••••••••••••' : undefined,
    };
  }

  public getRawConfig(): SasaPayConfig {
    return { ...this.config };
  }

  public updateConfig(updates: Partial<SasaPayConfig>): SasaPayConfig {
    this.config = {
      ...this.config,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    if (updates.client_id || updates.client_secret) {
      this.cachedToken = null;
      this.tokenExpiresAt = 0;
    }
    return this.getConfig();
  }

  /**
   * Phone number normalization to 254XXXXXXXXX (Kenya format)
   */
  public normalizePhoneNumber(phone: string): string {
    let clean = phone.replace(/[^0-9]/g, '');
    if (clean.startsWith('0')) {
      clean = '254' + clean.slice(1);
    } else if (clean.startsWith('7') || clean.startsWith('1')) {
      clean = '254' + clean;
    } else if (clean.startsWith('+254')) {
      clean = clean.replace('+', '');
    }
    return clean;
  }

  /**
   * OAuth 2.0 Client Credentials Grant (SasaPay v1)
   * GET /api/v1/auth/token/?grant_type=client_credentials
   * Header: Basic base64(CLIENT_ID:CLIENT_SECRET)
   */
  public async getAccessToken(forceRefresh = false): Promise<string> {
    const now = Date.now();
    if (!forceRefresh && this.cachedToken && this.tokenExpiresAt > now + 60 * 1000) {
      return this.cachedToken;
    }

    const clientId = (process.env.SASAPAY_CLIENT_ID || this.config.client_id || '').trim();
    const clientSecret = (process.env.SASAPAY_CLIENT_SECRET || this.config.client_secret || '').trim();
    const rawBaseUrl = (this.config.api_base_url || 'https://sandbox.sasapay.app').trim();
    const baseUrl = rawBaseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
    const authString = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const endpoint = `${baseUrl}/api/v1/auth/token/?grant_type=client_credentials`;

    console.log(`[SasaPay] Requesting Auth Token URL: ${endpoint} (Merchant: ${this.config.merchant_code})`);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Basic ${authString}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const responseText = await response.text();
      let json: any = {};
      try {
        json = JSON.parse(responseText);
      } catch {
        json = { raw: responseText };
      }

      if (response.ok && (json.access_token || json.token)) {
        const token = json.access_token || json.token;
        this.cachedToken = token;
        this.tokenExpiresAt = now + (json.expires_in || 3600) * 1000;
        return token;
      }

      console.error(`[SasaPay] Auth Token Failed. URL: ${endpoint}, Status: ${response.status}, Response:`, responseText);
      throw new Error(
        `SasaPay authentication failed (HTTP ${response.status}): ${responseText} [URL: ${endpoint}, Merchant: ${this.config.merchant_code}]`
      );
    } catch (err: any) {
      console.error(`[SasaPay] Auth Exception. URL: ${endpoint}, Error:`, err?.message);
      throw err;
    }
  }

  /**
   * Request C2B Payment (STK Push for Mobile Money / SasaPay)
   * POST /api/v1/payments/request-payment/
   */
  public async requestPayment(payload: {
    merchantCode?: string;
    networkCode: SasaPayChannelCode;
    phoneNumber: string;
    amount: number;
    currency?: string;
    accountReference: string;
    transactionDesc: string;
    callBackURL?: string;
  }): Promise<SasaPayPaymentResponse> {
    const merchantCode = (payload.merchantCode || this.config.merchant_code || '').trim();
    const currency = payload.currency || 'KES';
    const callBackURL = payload.callBackURL || this.config.callback_url;
    const normalizedPhone = this.normalizePhoneNumber(payload.phoneNumber);

    if (payload.amount <= 0) {
      throw new Error('Transaction amount must be greater than zero.');
    }
    if (!normalizedPhone || normalizedPhone.length < 10) {
      throw new Error('Invalid mobile phone number format. Expected Kenya format (e.g. 2547XXXXXXXX).');
    }

    const rawBaseUrl = (this.config.api_base_url || 'https://sandbox.sasapay.app').trim();
    const baseUrl = rawBaseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
    const endpoint = `${baseUrl}/api/v1/payments/request-payment/`;

    const requestBody = {
      MerchantCode: merchantCode,
      NetworkCode: payload.networkCode,
      PhoneNumber: normalizedPhone,
      Amount: Number(payload.amount).toFixed(2),
      Currency: currency,
      AccountReference: payload.accountReference,
      TransactionDesc: payload.transactionDesc,
      CallBackURL: callBackURL,
    };

    let attempt = 0;
    while (attempt < 2) {
      attempt++;
      try {
        const token = await this.getAccessToken(attempt > 1);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        console.log(`[SasaPay] STK Push request (Attempt ${attempt}) to ${endpoint} with MerchantCode: ${merchantCode}`);

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        const responseText = await res.text();
        let json: any = {};
        try {
          json = JSON.parse(responseText);
        } catch {
          json = { raw: responseText };
        }

        if (res.status === 401 && attempt === 1) {
          console.warn(`[SasaPay] STK Push returned 401 Unauthorized. Clearing cached token and retrying with fresh token...`);
          this.cachedToken = null;
          this.tokenExpiresAt = 0;
          continue;
        }

        if (res.ok && json?.status !== false) {
          return json;
        }

        console.error(`[SasaPay] STK Push Error (HTTP ${res.status}). URL: ${endpoint}, MerchantCode: ${merchantCode}, BASE_URL: ${baseUrl}, Response:`, responseText);
        throw new Error(
          json?.detail ||
            json?.message ||
            json?.response_description ||
            `SasaPay STK Push failed (HTTP ${res.status}): ${responseText} [BASE_URL: ${baseUrl}, Merchant: ${merchantCode}]`
        );
      } catch (err: any) {
        if (attempt >= 2) {
          throw err;
        }
      }
    }

    throw new Error(`SasaPay STK Push failed after retry [BASE_URL: ${baseUrl}, Merchant: ${merchantCode}]`);
  }

  /**
   * Validate Callback HMAC-SHA512 Signature
   * Documentation specification:
   * Header: X-SasaPay-Signature
   * String to hash: sasapay_transaction_code-merchant_code-account_number-payment_reference-amount
   * Key: Merchant API Client ID (or configured signing key)
   */
  public verifyCallbackSignature(
    signatureHeader: string | undefined,
    fields: {
      sasapayTransactionCode: string;
      merchantCode: string;
      accountNumber: string;
      paymentReference: string;
      amount: string | number;
    },
    customKey?: string
  ): { valid: boolean; reason?: string } {
    if (!signatureHeader) {
      return { valid: false, reason: 'Missing X-SasaPay-Signature header' };
    }

    const signingKey = customKey || this.config.client_id;
    const message = `${fields.sasapayTransactionCode}-${fields.merchantCode}-${fields.accountNumber}-${fields.paymentReference}-${fields.amount}`;

    const expectedSignature = crypto
      .createHmac('sha512', signingKey)
      .update(message)
      .digest('hex');

    // Constant-time comparison
    const sigBuffer = Buffer.from(signatureHeader.trim(), 'hex');
    const expectedBuffer = Buffer.from(expectedSignature, 'hex');

    if (sigBuffer.length !== expectedBuffer.length) {
      return { valid: false, reason: 'Signature length mismatch' };
    }

    const isMatch = crypto.timingSafeEqual(sigBuffer, expectedBuffer);
    if (!isMatch) {
      return { valid: false, reason: 'HMAC-SHA512 signature mismatch' };
    }

    return { valid: true };
  }

  /**
   * Helper to generate a valid SasaPay HMAC-SHA512 signature
   * (Useful for webhook test simulations and automated testing)
   */
  public generateCallbackSignature(
    fields: {
      sasapayTransactionCode: string;
      merchantCode: string;
      accountNumber: string;
      paymentReference: string;
      amount: string | number;
    },
    customKey?: string
  ): string {
    const signingKey = customKey || this.config.client_id;
    const message = `${fields.sasapayTransactionCode}-${fields.merchantCode}-${fields.accountNumber}-${fields.paymentReference}-${fields.amount}`;
    return crypto.createHmac('sha512', signingKey).update(message).digest('hex');
  }

  /**
   * Transaction Status Check (WAAS API v2)
   * POST /api/v2/waas/transactions/status/
   */
  public async checkTransactionStatus(params: {
    merchantCode?: string;
    checkoutRequestId?: string;
    merchantTransactionReference?: string;
  }): Promise<SasaPayStatusResponse> {
    const merchantCode = params.merchantCode || this.config.merchant_code;
    const token = await this.getAccessToken();
    const rawBaseUrl = (this.config.api_base_url || 'https://sandbox.sasapay.app').trim();
    const baseUrl = rawBaseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
    const endpoint = `${baseUrl}/api/v2/waas/transactions/status/`;

    const body = {
      MerchantCode: merchantCode,
      CheckoutRequestID: params.checkoutRequestId,
      MerchantTransactionReference: params.merchantTransactionReference,
    };

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        return await res.json();
      }
      console.warn(`[SasaPay] Status check returned HTTP ${res.status} for CheckoutRequestID=${params.checkoutRequestId}`);
    } catch (e: any) {
      console.warn('[SasaPay] Status check exception:', e?.message || e);
    }

    // Never return fake Success when gateway status check fails or times out
    return {
      status: false,
      response_code: 'PENDING',
      response_description: 'Transaction status unavailable or still pending confirmation from gateway.',
      data: {
        TransactionStatus: 'Pending',
        CheckoutRequestID: params.checkoutRequestId,
        MerchantTransactionReference: params.merchantTransactionReference,
      },
    };
  }

  /**
   * Run Comprehensive Payment Reconciliation
   */
  public runReconciliation(
    transactions: PaymentTransaction[],
    invoices: PharmacyInvoice[],
    pharmacyTenantId?: string
  ): {
    summary: ReconciliationSummary;
    exceptions: ReconciliationException[];
  } {
    const scopedTxns = pharmacyTenantId && pharmacyTenantId !== 'klinik_platform'
      ? transactions.filter((t) => t.pharmacy_tenant_id === pharmacyTenantId)
      : transactions;

    const scopedInvoices = pharmacyTenantId && pharmacyTenantId !== 'klinik_platform'
      ? invoices.filter((i) => i.pharmacy_id === pharmacyTenantId)
      : invoices;

    const exceptions: ReconciliationException[] = [];
    const now = Date.now();
    const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

    let totalInvoiced = 0;
    scopedInvoices.forEach((inv) => {
      totalInvoiced += inv.total_kes;
    });

    let totalCollected = 0;
    let pendingAmount = 0;
    let successCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    const channelBreakdown: Record<string, { count: number; total_kes: number }> = {
      '63902': { count: 0, total_kes: 0 }, // M-Pesa
      '63903': { count: 0, total_kes: 0 }, // Airtel Money
      '0': { count: 0, total_kes: 0 },     // SasaPay Wallet
      '63907': { count: 0, total_kes: 0 }, // T-Kash
    };

    scopedTxns.forEach((txn) => {
      const channel = txn.payment_channel || '63902';
      if (!channelBreakdown[channel]) {
        channelBreakdown[channel] = { count: 0, total_kes: 0 };
      }

      if (txn.payment_status === 'SUCCEEDED') {
        totalCollected += txn.amount;
        successCount++;
        channelBreakdown[channel].count++;
        channelBreakdown[channel].total_kes += txn.amount;

        // Check if invoice exists
        const matchingInvoice = scopedInvoices.find((i) => i.id === txn.invoice_id);
        if (!matchingInvoice) {
          exceptions.push({
            id: `exc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            pharmacy_tenant_id: txn.pharmacy_tenant_id,
            transaction_id: txn.id,
            merchant_reference: txn.merchant_transaction_reference,
            sasapay_transaction_code: txn.provider_transaction_code,
            exception_type: 'UNMATCHED_PAYMENT',
            severity: 'HIGH',
            amount_received: txn.amount,
            details: `Successful SasaPay payment ${txn.merchant_transaction_reference} (KES ${txn.amount}) has no matching invoice record in tenant ${txn.pharmacy_tenant_id}.`,
            status: 'OPEN',
            created_at: new Date().toISOString(),
          });
        } else if (matchingInvoice.amount_paid_kes !== txn.amount && matchingInvoice.status !== 'PARTIALLY_PAID' && matchingInvoice.status !== 'PAID') {
          exceptions.push({
            id: `exc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            pharmacy_tenant_id: txn.pharmacy_tenant_id,
            transaction_id: txn.id,
            invoice_id: matchingInvoice.id,
            merchant_reference: txn.merchant_transaction_reference,
            exception_type: 'AMOUNT_MISMATCH',
            severity: 'MEDIUM',
            amount_expected: matchingInvoice.total_kes,
            amount_received: txn.amount,
            details: `Invoice ${matchingInvoice.invoice_number} expected KES ${matchingInvoice.total_kes}, but payment record was KES ${txn.amount}.`,
            status: 'OPEN',
            created_at: new Date().toISOString(),
          });
        }
      } else if (txn.payment_status === 'PENDING' || txn.payment_status === 'PROCESSING') {
        pendingAmount += txn.amount;
        pendingCount++;
        const createdAtTime = new Date(txn.created_at).getTime();
        if (now - createdAtTime > FIFTEEN_MINUTES_MS) {
          exceptions.push({
            id: `exc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            pharmacy_tenant_id: txn.pharmacy_tenant_id,
            transaction_id: txn.id,
            merchant_reference: txn.merchant_transaction_reference,
            exception_type: 'PENDING_TIMEOUT',
            severity: 'LOW',
            amount_expected: txn.amount,
            details: `Transaction ${txn.merchant_transaction_reference} has been pending for over 15 minutes without definitive callback or status verification.`,
            status: 'OPEN',
            created_at: new Date().toISOString(),
          });
        }
      } else if (txn.payment_status === 'FAILED') {
        failedCount++;
      }
    });

    // Check invoices marked PAID without any verified payment
    scopedInvoices.forEach((inv) => {
      if (inv.status === 'PAID') {
        const hasVerifiedTxn = scopedTxns.some(
          (t) => t.invoice_id === inv.id && t.payment_status === 'SUCCEEDED'
        );
        if (!hasVerifiedTxn) {
          exceptions.push({
            id: `exc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
            pharmacy_tenant_id: inv.pharmacy_id,
            invoice_id: inv.id,
            exception_type: 'UNVERIFIED_INVOICE_PAID',
            severity: 'HIGH',
            amount_expected: inv.total_kes,
            details: `Invoice ${inv.invoice_number} is marked PAID, but no matching verified SUCCEEDED transaction exists.`,
            status: 'OPEN',
            created_at: new Date().toISOString(),
          });
        }
      }
    });

    return {
      summary: {
        total_invoiced_kes: totalInvoiced,
        total_collected_kes: totalCollected,
        pending_amount_kes: pendingAmount,
        successful_transactions_count: successCount,
        pending_transactions_count: pendingCount,
        failed_transactions_count: failedCount,
        exceptions_count: exceptions.length,
        channel_breakdown: channelBreakdown,
        last_reconciled_at: new Date().toISOString(),
      },
      exceptions,
    };
  }
}

export const sasaPayService = new SasaPayService();
