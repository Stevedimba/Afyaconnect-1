import {
  SellerAllocationRecord,
  SellerTaxInvoiceRecord,
} from '../../types/index.ts';
import { storageManager } from '../storage.ts';
import { getVatClassificationLabel } from './cryptoTaxUtils.ts';
import {
  ensureMarketplaceCollections,
  getOrInitKlinikTaxConfig,
} from './ETIMSIntegrationService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export class KlinikInvoiceService {
  static createDraftInvoice(params: {
    allocation: SellerAllocationRecord;
    receipt_id: string;
    receipt_number: string;
  }): SellerTaxInvoiceRecord {
    const db = ensureMarketplaceCollections();
    const existing = db.sellerTaxInvoices!.find(
      (i) => i.issuer_type === 'platform' && i.booking_id === params.allocation.booking_id
    );
    if (existing) return existing;

    const klinikCfg = getOrInitKlinikTaxConfig();
    const platformSeller = params.allocation.sellers.find((s) => s.seller_type === 'platform')!;
    const vatCode = platformSeller.vat_code;
    const vatRate = platformSeller.vat_rate_pct;
    const vatLabel = getVatClassificationLabel(vatCode, vatRate);
    const ts = nowIso();

    const isPlatformFeeUncollected =
      params.allocation.reconciliation_status === 'UNDERPAID' ||
      (params.allocation.shortfall_kes || 0) > 0.01 ||
      params.allocation.platform_fee_gross_kes <= 0;

    const invoice: SellerTaxInvoiceRecord = {
      id: `KINV-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      issuer_type: 'platform',
      seller_id: 'klinik',
      seller_legal_name: klinikCfg.legal_name.toUpperCase(),
      seller_trading_name: klinikCfg.marketplace_brand,
      seller_kra_pin: klinikCfg.kra_pin,
      seller_vat_number: klinikCfg.vat_registration_number,
      seller_address: klinikCfg.business_address,
      // NEVER fabricate invoice_number, control_unit_number, or QR payload:
      invoice_number: undefined,
      etims_control_unit_number: undefined,
      etims_qr_payload: undefined,
      booking_id: params.allocation.booking_id,
      booking_reference: params.allocation.booking_reference,
      receipt_id: params.receipt_id,
      receipt_number: params.receipt_number,
      allocation_id: params.allocation.id,
      bill_to_name: params.allocation.patient_name,
      bill_to_phone: params.allocation.patient_phone,
      bill_to_email: params.allocation.patient_email,
      issue_date: ts.slice(0, 10),
      line_items: [
        {
          description: 'AfyaConnect Platform Fee (Booking, Payment & Matching Service)',
          quantity: 1,
          unit_price_kes: params.allocation.platform_fee_gross_kes,
          subtotal_ex_vat_kes: params.allocation.platform_fee_ex_vat_kes,
          vat_rate_pct: vatRate,
          vat_amount_kes: params.allocation.platform_output_vat_kes,
          total_kes: params.allocation.platform_fee_gross_kes,
          vat_classification: vatCode,
        },
      ],
      subtotal_ex_vat_kes: params.allocation.platform_fee_ex_vat_kes,
      vat_amount_kes: params.allocation.platform_output_vat_kes,
      total_kes: params.allocation.platform_fee_gross_kes,
      vat_classification: vatCode,
      vat_classification_label: vatLabel,
      mpesa_reference: params.allocation.mpesa_transaction_code,
      seller_note:
        'This invoice covers AfyaConnect platform services only. Medical services are invoiced separately by the independent healthcare provider. Provider medical service amounts are excluded from Klinik Ltd taxable turnover.',
      status: 'PENDING_ETIMS_ISSUANCE',
      failure_reason: isPlatformFeeUncollected
        ? `Held: Klinik platform fee not yet collected (Shortfall KES ${Number(params.allocation.shortfall_kes || 0).toFixed(2)}). Do not issue eTIMS invoice until platform fee is collected.`
        : undefined,
      retry_count: 0,
      is_immutable: false,
      version: 1,
      credit_note_ids: [],
      audit_history: [
        {
          action: isPlatformFeeUncollected ? 'KLINIK_TAX_INVOICE_HELD_UNDERPAID' : 'KLINIK_TAX_INVOICE_CREATED',
          actor_id: 'system',
          actor_name: 'Multi-Seller Billing Engine',
          actor_role: 'system',
          details: isPlatformFeeUncollected
            ? `Held Klinik platform fee invoice (${params.allocation.booking_reference}): Collected KES ${Number(params.allocation.amount_paid_kes ?? params.allocation.total_collected_kes).toFixed(2)} of KES ${Number(params.allocation.amount_requested_kes ?? params.allocation.total_collected_kes).toFixed(2)} (Shortfall KES ${Number(params.allocation.shortfall_kes || 0).toFixed(2)}).`
            : `Created Klinik platform fee tax invoice draft (Ex-VAT: KES ${params.allocation.platform_fee_ex_vat_kes}, VAT: KES ${params.allocation.platform_output_vat_kes}, Total: KES ${params.allocation.platform_fee_gross_kes}). Awaiting authentic eTIMS issuance.`,
          timestamp: ts,
        },
      ],
      created_at: ts,
      updated_at: ts,
    };

    db.sellerTaxInvoices!.unshift(invoice);
    params.allocation.klinik_tax_invoice_id = invoice.id;
    storageManager.saveImmediate();
    return invoice;
  }
}
