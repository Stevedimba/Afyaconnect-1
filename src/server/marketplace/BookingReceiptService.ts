import {
  ConsolidatedBookingReceipt,
  SellerAllocationRecord,
} from '../../types/index.ts';
import { storageManager } from '../storage.ts';
import {
  ensureMarketplaceCollections,
  getProviderTaxProfile,
} from './ETIMSIntegrationService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export const AFYACONNECT_MARKETPLACE_TERMS_NOTICE =
  'AfyaConnect is a healthcare marketplace operated by Klinik Telehealth. Klinik does not directly provide medical services. Medical services are provided by independent licensed third-party providers. Your contract for medical care is directly with the healthcare provider identified on this receipt. Klinik facilitates bookings, platform access, payment collection and remittance on behalf of the provider, subject to the applicable agreements.';

export class BookingReceiptService {
  static createOrGetReceipt(params: {
    allocation: SellerAllocationRecord;
    service_description: string;
    appointment_datetime_label: string;
    provider_tax_invoice_id: string;
    klinik_tax_invoice_id: string;
    receipt_number_override?: string;
  }): ConsolidatedBookingReceipt {
    const db = ensureMarketplaceCollections();
    const existing = db.bookingReceipts!.find(
      (r) => r.booking_id === params.allocation.booking_id && r.source_type === params.allocation.source_type
    );
    if (existing) return existing;

    const providerProfile = getProviderTaxProfile(params.allocation.facility_id);
    const providerDisplayName =
      providerProfile?.trading_name || params.allocation.facility_name;
    const providerLegalName =
      providerProfile?.legal_business_name || params.allocation.facility_name;

    const year = new Date().getFullYear();
    const seq = String(db.bookingReceipts!.length + 1).padStart(6, '0');
    const receiptNumber = params.receipt_number_override || `AFC-${year}-${seq}`;
    const ts = nowIso();

    const isUnderpaid =
      params.allocation.payment_status === 'underpaid' ||
      params.allocation.reconciliation_status === 'UNDERPAID' ||
      (params.allocation.shortfall_kes || 0) > 0.01;
    const actualPaidKes = Number(
      (params.allocation.amount_paid_kes ?? params.allocation.total_collected_kes ?? 0).toFixed(2)
    );
    const amountRequestedKes = Number(
      (params.allocation.amount_requested_kes ?? actualPaidKes).toFixed(2)
    );
    const shortfallKes = Number(
      (params.allocation.shortfall_kes ?? Math.max(0, amountRequestedKes - actualPaidKes)).toFixed(2)
    );

    const receipt: ConsolidatedBookingReceipt = {
      id: `BKR-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      receipt_number: receiptNumber,
      is_tax_invoice: false,
      issued_at: ts,
      booking_id: params.allocation.booking_id,
      booking_reference: params.allocation.booking_reference,
      source_type: params.allocation.source_type,
      allocation_id: params.allocation.id,
      patient_id: params.allocation.patient_id,
      patient_name: params.allocation.patient_name,
      patient_phone: params.allocation.patient_phone || 'On file',
      patient_email: params.allocation.patient_email,
      provider_id: params.allocation.facility_id,
      provider_display_name: providerDisplayName,
      provider_legal_name: providerLegalName,
      service_description: params.service_description,
      appointment_datetime_label: params.appointment_datetime_label,
      line_items: [
        {
          description: `${params.service_description} - Medical Service`,
          seller_name: providerLegalName,
          seller_type: 'provider',
          amount_kes: params.allocation.provider_gross_kes,
        },
        {
          description: 'AfyaConnect Platform Fee - Booking, Payment & Matching Service',
          seller_name: 'Klinik Ltd',
          seller_type: 'platform',
          amount_kes: params.allocation.platform_fee_gross_kes,
        },
      ],
      total_paid_kes: actualPaidKes,
      amount_requested_kes: amountRequestedKes,
      amount_paid_kes: actualPaidKes,
      shortfall_kes: shortfallKes,
      reconciliation_status: isUnderpaid ? 'UNDERPAID' : 'MATCHED',
      medical_service_amount_kes: params.allocation.provider_gross_kes,
      platform_fee_kes: params.allocation.platform_fee_gross_kes,
      provider_payable_kes: params.allocation.provider_payable_kes,
      klinik_platform_revenue_kes: params.allocation.platform_fee_gross_kes,
      klinik_vat_inclusive: true,
      payment_method: params.allocation.payment_method,
      mpesa_transaction_code: params.allocation.mpesa_transaction_code,
      payment_status: isUnderpaid ? 'Underpaid' : 'Successful',
      terms_notice: AFYACONNECT_MARKETPLACE_TERMS_NOTICE,
      provider_tax_invoice_id: params.provider_tax_invoice_id,
      klinik_tax_invoice_id: params.klinik_tax_invoice_id,
      email_sent_to: params.allocation.patient_email,
      email_sent_at: params.allocation.patient_email ? ts : undefined,
      created_at: ts,
    };

    db.bookingReceipts!.unshift(receipt);
    params.allocation.receipt_id = receipt.id;
    params.allocation.receipt_number = receipt.receipt_number;

    // Customer dashboard notification for consolidated receipt visibility
    if (params.allocation.patient_id) {
      if (!db.customerNotifications) db.customerNotifications = [];
      db.customerNotifications.unshift({
        id: `notif-bkr-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`,
        customer_id: params.allocation.patient_id,
        category: 'payment',
        title: isUnderpaid
          ? `Partial Payment Receipt (${receipt.receipt_number} — Shortfall KES ${shortfallKes.toFixed(2)})`
          : `Booking Receipt Ready (${receipt.receipt_number})`,
        message: isUnderpaid
          ? `Received KES ${actualPaidKes.toLocaleString('en-KE', { minimumFractionDigits: 2 })} out of KES ${amountRequestedKes.toLocaleString('en-KE', { minimumFractionDigits: 2 })} requested for ${params.allocation.booking_reference}. Shortfall: KES ${shortfallKes.toFixed(2)}.`
          : `Your consolidated AfyaConnect booking receipt ${receipt.receipt_number} for KES ${receipt.total_paid_kes.toLocaleString('en-KE', { minimumFractionDigits: 2 })} is available in Payment History & Consultations.`,
        timestamp: ts,
        read: false,
        reference_id: params.allocation.booking_id,
      });
    }

    storageManager.saveImmediate();
    return receipt;
  }

  static getReceiptWithLiveInvoices(receiptIdOrBookingId: string) {
    const db = ensureMarketplaceCollections();
    const receipt = db.bookingReceipts!.find(
      (r) => r.id === receiptIdOrBookingId || r.booking_id === receiptIdOrBookingId || r.receipt_number === receiptIdOrBookingId
    );
    if (!receipt) return null;

    const providerInvoice = db.sellerTaxInvoices!.find((i) => i.id === receipt.provider_tax_invoice_id);
    const klinikInvoice = db.sellerTaxInvoices!.find((i) => i.id === receipt.klinik_tax_invoice_id);
    return {
      receipt,
      provider_invoice: providerInvoice || null,
      klinik_invoice: klinikInvoice || null,
      provider_invoice_reference:
        providerInvoice?.status === 'ISSUED' && providerInvoice.invoice_number
          ? {
              status: 'ISSUED',
              invoice_number: providerInvoice.invoice_number,
              control_unit_number: providerInvoice.etims_control_unit_number,
              can_download: true,
              label: providerInvoice.invoice_number,
            }
          : {
              status: providerInvoice?.status || 'PENDING_ETIMS_ISSUANCE',
              invoice_number: null,
              control_unit_number: null,
              can_download: false,
              label: 'Pending eTIMS Issuance',
            },
      klinik_invoice_reference:
        klinikInvoice?.status === 'ISSUED' && klinikInvoice.invoice_number
          ? {
              status: 'ISSUED',
              invoice_number: klinikInvoice.invoice_number,
              control_unit_number: klinikInvoice.etims_control_unit_number,
              can_download: true,
              label: klinikInvoice.invoice_number,
            }
          : {
              status: klinikInvoice?.status || 'PENDING_ETIMS_ISSUANCE',
              invoice_number: null,
              control_unit_number: null,
              can_download: false,
              label: 'Pending eTIMS Issuance',
            },
    };
  }
}
