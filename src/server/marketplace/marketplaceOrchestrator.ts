import {
  ConsolidatedBookingReceipt,
  SellerAllocationRecord,
  SellerTaxInvoiceRecord,
} from '../../types/index.ts';
import { storageManager } from '../storage.ts';
import { BookingReceiptService } from './BookingReceiptService.ts';
import {
  ETIMSIntegrationService,
  ensureMarketplaceCollections,
} from './ETIMSIntegrationService.ts';
import { FinancialLedgerService } from './FinancialLedgerService.ts';
import { KlinikInvoiceService } from './KlinikInvoiceService.ts';
import { ProviderInvoiceService } from './ProviderInvoiceService.ts';
import { ProviderSettlementService } from './ProviderSettlementService.ts';
import { SellerAllocationService } from './SellerAllocationService.ts';
import { SplitQuoteResult } from './SplitBillingService.ts';

export interface ProcessVerifiedPaymentInput {
  source_payment_id: string;
  booking_id: string;
  booking_reference: string;
  source_type: 'consultation_appointment' | 'customer_order';
  facility_id: string;
  facility_name: string;
  facility_type: string;
  service_category: string;
  service_description: string;
  appointment_datetime_label: string;
  patient_id: string;
  patient_name: string;
  patient_phone?: string;
  patient_email?: string;
  payment_method: string;
  mpesa_transaction_code: string;
  medical_service_amount_kes: number;
  gateway_fee_kes?: number;
  receipt_number_override?: string;
  split_override?: Partial<SplitQuoteResult>;
  auto_submit_etims?: boolean;
}

export interface ProcessVerifiedPaymentOutput {
  duplicate: boolean;
  allocation: SellerAllocationRecord;
  receipt: ConsolidatedBookingReceipt;
  provider_invoice: SellerTaxInvoiceRecord;
  klinik_invoice: SellerTaxInvoiceRecord;
}

/**
 * Orchestrates the complete Multi-Seller Invoicing, Split Billing, Double-Entry Ledger,
 * Wallet Allocation, and eTIMS Dispatch pipeline on verified payment confirmation.
 */
export async function processVerifiedMarketplacePayment(
  input: ProcessVerifiedPaymentInput
): Promise<ProcessVerifiedPaymentOutput> {
  const db = ensureMarketplaceCollections();

  // 1. Multi-Seller Allocation (enforces duplicate M-Pesa code check & booking idempotency)
  const { allocation, duplicateBooking } = SellerAllocationService.createAllocation({
    source_payment_id: input.source_payment_id,
    booking_id: input.booking_id,
    booking_reference: input.booking_reference,
    source_type: input.source_type,
    facility_id: input.facility_id,
    facility_name: input.facility_name,
    facility_type: input.facility_type,
    service_category: input.service_category,
    patient_id: input.patient_id,
    patient_name: input.patient_name,
    patient_phone: input.patient_phone,
    patient_email: input.patient_email,
    payment_method: input.payment_method,
    mpesa_transaction_code: input.mpesa_transaction_code,
    medical_service_amount_kes: input.medical_service_amount_kes,
    gateway_fee_kes: input.gateway_fee_kes,
    split_override: input.split_override,
  });

  // 2. Create Draft Tax Invoices (Provider + Klinik) — NEVER fabricates eTIMS numbers or QR
  const provInv = ProviderInvoiceService.createDraftInvoice({
    allocation,
    receipt_id: allocation.receipt_id || '',
    receipt_number: allocation.receipt_number || input.receipt_number_override || '',
    service_description: input.service_description,
  });
  const klinikInv = KlinikInvoiceService.createDraftInvoice({
    allocation,
    receipt_id: allocation.receipt_id || '',
    receipt_number: allocation.receipt_number || input.receipt_number_override || '',
  });

  // 3. Create Layer 1 Consolidated Patient Booking Receipt linked to both invoices
  const receipt = BookingReceiptService.createOrGetReceipt({
    allocation,
    service_description: input.service_description,
    appointment_datetime_label: input.appointment_datetime_label,
    provider_tax_invoice_id: provInv.id,
    klinik_tax_invoice_id: klinikInv.id,
    receipt_number_override: input.receipt_number_override,
  });

  provInv.receipt_id = receipt.id;
  provInv.receipt_number = receipt.receipt_number;
  klinikInv.receipt_id = receipt.id;
  klinikInv.receipt_number = receipt.receipt_number;

  // 4. Double-Entry Financial Subledger Journal
  FinancialLedgerService.postBookingPaymentJournal(allocation);

  // 5. Provider Settlement Wallet Allocation (strictly provider_payable_kes only!)
  ProviderSettlementService.allocateFromSplit({
    allocation,
    narration: `${input.service_description} (${receipt.receipt_number})`,
  });

  // 6. Link IDs onto ConsultationAppointment if applicable
  if (input.source_type === 'consultation_appointment') {
    const appt = (db.consultationAppointments || []).find((a) => a.id === input.booking_id);
    if (appt) {
      appt.medical_service_fee_kes = allocation.provider_gross_kes;
      appt.platform_fee_kes = allocation.platform_fee_gross_kes;
      appt.total_payable_kes = allocation.total_collected_kes;
      appt.booking_receipt_id = receipt.id;
      appt.booking_receipt_number = receipt.receipt_number;
      appt.provider_tax_invoice_id = provInv.id;
      appt.klinik_tax_invoice_id = klinikInv.id;
      appt.seller_allocation_id = allocation.id;
    }
  }

  // 7. Dispatch to KRA eTIMS if auto_submit_etims !== false (fails gracefully to Pending eTIMS Issuance)
  if (!duplicateBooking && input.auto_submit_etims !== false) {
    await Promise.all([
      ETIMSIntegrationService.submitInvoiceToEtims(provInv.id).catch(() => null),
      ETIMSIntegrationService.submitInvoiceToEtims(klinikInv.id).catch(() => null),
    ]);
  }

  storageManager.saveImmediate();
  return {
    duplicate: duplicateBooking,
    allocation,
    receipt,
    provider_invoice: provInv,
    klinik_invoice: klinikInv,
  };
}
