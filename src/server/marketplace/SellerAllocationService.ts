import { SellerAllocationRecord } from '../../types/index.ts';
import { storageManager } from '../storage.ts';
import { computeVatFromGross, normalizeMpesaReference } from './cryptoTaxUtils.ts';
import {
  ensureMarketplaceCollections,
  getOrInitKlinikTaxConfig,
  getProviderTaxProfile,
} from './ETIMSIntegrationService.ts';
import { SplitBillingService, SplitQuoteResult } from './SplitBillingService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export class SellerAllocationService {
  /**
   * Enforces duplicate M-Pesa / gateway reference protection across seller allocations
   * and returns existing allocation when booking_id is reprocessed idempotently.
   */
  static checkDuplicateMpesaForNewBooking(bookingId: string, mpesaCode: string): {
    duplicate: boolean;
    existingAllocation?: SellerAllocationRecord;
  } {
    const db = ensureMarketplaceCollections();
    const norm = normalizeMpesaReference(mpesaCode);
    if (!norm) return { duplicate: false };

    const conflict = db.sellerAllocations!.find(
      (a) =>
        a.normalized_mpesa_code === norm &&
        a.booking_id !== bookingId &&
        a.payment_status !== 'failed'
    );
    return {
      duplicate: Boolean(conflict),
      existingAllocation: conflict,
    };
  }

  static createAllocation(params: {
    source_payment_id: string;
    booking_id: string;
    booking_reference: string;
    source_type: 'consultation_appointment' | 'customer_order';
    facility_id: string;
    facility_name: string;
    facility_type: string;
    service_category: string;
    patient_id: string;
    patient_name: string;
    patient_phone?: string;
    patient_email?: string;
    payment_method: string;
    mpesa_transaction_code: string;
    medical_service_amount_kes: number;
    actual_amount_paid_kes?: number;
    amount_requested_kes?: number;
    shortfall_kes?: number;
    is_underpaid?: boolean;
    gateway_fee_kes?: number;
    split_override?: Partial<SplitQuoteResult>;
  }): { allocation: SellerAllocationRecord; duplicateBooking: boolean; split: SplitQuoteResult } {
    const db = ensureMarketplaceCollections();
    const normMpesa = normalizeMpesaReference(params.mpesa_transaction_code);

    // 1. Booking-level idempotency check
    const existingForBooking = db.sellerAllocations!.find(
      (a) => a.booking_id === params.booking_id && a.source_type === params.source_type
    );
    if (existingForBooking) {
      const split: SplitQuoteResult = {
        facility_id: existingForBooking.facility_id,
        fee_collection_model: existingForBooking.fee_collection_model,
        fee_pricing_mode: 'percentage',
        platform_fee_pct: 0,
        platform_fee_fixed_kes: 0,
        medical_service_gross_kes: existingForBooking.provider_gross_kes,
        medical_service_ex_vat_kes: existingForBooking.provider_net_ex_vat_kes,
        provider_vat_kes: existingForBooking.provider_vat_kes,
        provider_vat_code: existingForBooking.sellers.find((s) => s.seller_type === 'provider')?.vat_code || 'EX',
        provider_vat_rate_pct: existingForBooking.sellers.find((s) => s.seller_type === 'provider')?.vat_rate_pct || 0,
        provider_vat_registered: (existingForBooking.provider_vat_kes || 0) > 0,
        provider_payable_kes: existingForBooking.provider_payable_kes,
        platform_fee_gross_kes: existingForBooking.platform_fee_gross_kes,
        platform_fee_ex_vat_kes: existingForBooking.platform_fee_ex_vat_kes,
        platform_output_vat_kes: existingForBooking.platform_output_vat_kes,
        platform_vat_code: existingForBooking.sellers.find((s) => s.seller_type === 'platform')?.vat_code || 'B_16',
        platform_vat_rate_pct: existingForBooking.sellers.find((s) => s.seller_type === 'platform')?.vat_rate_pct || 16,
        platform_vat_registered: true,
        platform_vat_inclusive: true,
        total_patient_payable_kes: existingForBooking.total_collected_kes,
      };
      return { allocation: existingForBooking, duplicateBooking: true, split };
    }

    // 2. Duplicate M-Pesa code gate across different bookings
    const dupCheck = this.checkDuplicateMpesaForNewBooking(params.booking_id, params.mpesa_transaction_code);
    if (dupCheck.duplicate) {
      throw new Error(
        `DUPLICATE_PAYMENT_REFERENCE: Payment reference "${params.mpesa_transaction_code}" has already been applied to booking ${dupCheck.existingAllocation?.booking_reference}.`
      );
    }

    // 3. Dynamic Split Calculation
    const baseSplit = SplitBillingService.computeSplitQuote({
      facility_id: params.facility_id,
      medical_service_amount_kes: params.medical_service_amount_kes,
      service_category: params.service_category,
    });
    const targetSplit: SplitQuoteResult = params.split_override
      ? { ...baseSplit, ...params.split_override }
      : baseSplit;

    const amountRequestedKes = Number(
      (params.amount_requested_kes ?? targetSplit.total_patient_payable_kes).toFixed(2)
    );
    const actualPaidKes =
      params.actual_amount_paid_kes !== undefined && Number.isFinite(Number(params.actual_amount_paid_kes))
        ? Number(Math.max(0, Number(params.actual_amount_paid_kes)).toFixed(2))
        : targetSplit.total_patient_payable_kes;

    const shortfallKes =
      params.shortfall_kes !== undefined
        ? Number(Math.max(0, Number(params.shortfall_kes)).toFixed(2))
        : Number(Math.max(0, amountRequestedKes - actualPaidKes).toFixed(2));
    const isUnderpaid = Boolean(params.is_underpaid || shortfallKes > 0.01);

    // Cap allocation strictly from actual amountPaid collected (provider_payable + platform_fee <= amountPaid)
    let split: SplitQuoteResult = { ...targetSplit };
    if (actualPaidKes < targetSplit.total_patient_payable_kes - 0.001) {
      const targetProv = Math.max(0, targetSplit.provider_payable_kes);
      const cappedProv = Number(Math.min(targetProv, actualPaidKes).toFixed(2));
      const cappedPlat = Number(Math.max(0, actualPaidKes - cappedProv).toFixed(2));

      const provVatRes = computeVatFromGross(
        cappedProv,
        targetSplit.provider_vat_code,
        targetSplit.provider_vat_rate_pct,
        targetSplit.provider_vat_registered
      );
      const platVatRes = computeVatFromGross(
        cappedPlat,
        targetSplit.platform_vat_code,
        targetSplit.platform_vat_rate_pct,
        targetSplit.platform_vat_registered
      );

      split = {
        ...targetSplit,
        medical_service_gross_kes: provVatRes.gross_kes,
        medical_service_ex_vat_kes: provVatRes.net_ex_vat_kes,
        provider_vat_kes: provVatRes.vat_kes,
        provider_payable_kes: cappedProv,
        platform_fee_gross_kes: platVatRes.gross_kes,
        platform_fee_ex_vat_kes: platVatRes.net_ex_vat_kes,
        platform_output_vat_kes: platVatRes.vat_kes,
        total_patient_payable_kes: actualPaidKes,
      };
    }

    const providerProfile = getProviderTaxProfile(params.facility_id);
    const klinikCfg = getOrInitKlinikTaxConfig();
    const ts = nowIso();
    const seq = String(db.sellerAllocations!.length + 1).padStart(6, '0');

    const allocation: SellerAllocationRecord = {
      id: `ALLOC-REC-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      allocation_number: `SAL-${new Date().getFullYear()}-${seq}`,
      source_payment_id: params.source_payment_id,
      booking_id: params.booking_id,
      booking_reference: params.booking_reference,
      source_type: params.source_type,
      facility_id: params.facility_id,
      facility_name: params.facility_name,
      facility_type: params.facility_type,
      service_category: params.service_category,
      patient_id: params.patient_id,
      patient_name: params.patient_name,
      patient_phone: params.patient_phone,
      patient_email: params.patient_email,
      payment_method: params.payment_method,
      mpesa_transaction_code: params.mpesa_transaction_code,
      normalized_mpesa_code: normMpesa,
      payment_status: isUnderpaid ? 'underpaid' : 'succeeded',
      fee_collection_model: split.fee_collection_model,
      total_collected_kes: actualPaidKes,
      amount_requested_kes: amountRequestedKes,
      amount_paid_kes: actualPaidKes,
      shortfall_kes: shortfallKes,
      reconciliation_status: isUnderpaid ? 'UNDERPAID' : 'MATCHED',
      provider_gross_kes: split.medical_service_gross_kes,
      provider_net_ex_vat_kes: split.medical_service_ex_vat_kes,
      provider_vat_kes: split.provider_vat_kes,
      provider_payable_kes: split.provider_payable_kes,
      platform_fee_gross_kes: split.platform_fee_gross_kes,
      platform_fee_ex_vat_kes: split.platform_fee_ex_vat_kes,
      platform_output_vat_kes: split.platform_output_vat_kes,
      gateway_fee_kes: Number(params.gateway_fee_kes || 0),
      sellers: [
        {
          seller_type: 'provider',
          seller_id: params.facility_id,
          seller_name: providerProfile?.legal_business_name || params.facility_name,
          seller_pin: providerProfile?.kra_pin || 'PENDING_PIN',
          gross_amount_kes: split.medical_service_gross_kes,
          net_amount_ex_vat_kes: split.medical_service_ex_vat_kes,
          vat_amount_kes: split.provider_vat_kes,
          vat_rate_pct: split.provider_vat_rate_pct,
          vat_code: split.provider_vat_code,
          etims_provider_status: providerProfile?.etims_integration_status || 'Not Configured',
          accounting_category: 'provider_payable',
        },
        {
          seller_type: 'platform',
          seller_id: 'klinik',
          seller_name: klinikCfg.legal_name,
          seller_pin: klinikCfg.kra_pin,
          gross_amount_kes: split.platform_fee_gross_kes,
          net_amount_ex_vat_kes: split.platform_fee_ex_vat_kes,
          vat_amount_kes: split.platform_output_vat_kes,
          vat_rate_pct: split.platform_vat_rate_pct,
          vat_code: split.platform_vat_code,
          etims_provider_status: klinikCfg.etims_integration_status,
          accounting_category: 'platform_revenue',
        },
      ],
      created_at: ts,
      updated_at: ts,
    };

    db.sellerAllocations!.unshift(allocation);
    storageManager.saveImmediate();
    return { allocation, duplicateBooking: false, split };
  }
}
