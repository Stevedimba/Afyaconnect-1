import {
  SellerAllocationRecord,
  SellerTaxInvoiceRecord,
} from '../../types/index.ts';
import { storageManager } from '../storage.ts';
import { getVatClassificationLabel } from './cryptoTaxUtils.ts';
import {
  ensureMarketplaceCollections,
  getProviderTaxProfile,
} from './ETIMSIntegrationService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export class ProviderInvoiceService {
  static createDraftInvoice(params: {
    allocation: SellerAllocationRecord;
    receipt_id: string;
    receipt_number: string;
    service_description: string;
  }): SellerTaxInvoiceRecord {
    const db = ensureMarketplaceCollections();
    const existing = db.sellerTaxInvoices!.find(
      (i) =>
        i.issuer_type === 'provider' &&
        i.booking_id === params.allocation.booking_id &&
        i.seller_id === params.allocation.facility_id
    );
    if (existing) return existing;

    const fac = db.pharmacies.find((p) => p.id === params.allocation.facility_id);
    const providerProfile = getProviderTaxProfile(params.allocation.facility_id);
    const providerSeller = params.allocation.sellers.find((s) => s.seller_type === 'provider')!;

    const legalName =
      providerProfile?.legal_business_name || fac?.name || params.allocation.facility_name;
    const kraPin = providerProfile?.kra_pin || '';
    const licenceLabel = providerProfile?.professional_licence_number
      ? `${providerProfile.licensing_body || 'Licence'}: ${providerProfile.professional_licence_number}`
      : fac?.registration_number
        ? `${fac.licensing_body || 'Reg'}: ${fac.registration_number}`
        : 'Licensed Healthcare Provider';

    const vatCode = providerSeller.vat_code;
    const vatRate = providerSeller.vat_rate_pct;
    const vatLabel = getVatClassificationLabel(vatCode, vatRate);
    const ts = nowIso();

    const invoice: SellerTaxInvoiceRecord = {
      id: `PINV-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      issuer_type: 'provider',
      seller_id: params.allocation.facility_id,
      seller_legal_name: legalName,
      seller_trading_name: providerProfile?.trading_name || fac?.name || legalName,
      seller_kra_pin: kraPin,
      seller_vat_number: providerProfile?.vat_registered ? providerProfile.vat_registration_number : undefined,
      seller_licence_label: licenceLabel,
      seller_address: providerProfile?.business_address || fac?.address || 'Kenya',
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
          description:
            vatCode === 'EX'
              ? `${params.service_description} - Exempt Medical Service`
              : `${params.service_description} - Medical Service`,
          quantity: 1,
          unit_price_kes: params.allocation.provider_gross_kes,
          subtotal_ex_vat_kes: params.allocation.provider_net_ex_vat_kes,
          vat_rate_pct: vatRate,
          vat_amount_kes: params.allocation.provider_vat_kes,
          total_kes: params.allocation.provider_gross_kes,
          vat_classification: vatCode,
        },
      ],
      subtotal_ex_vat_kes: params.allocation.provider_net_ex_vat_kes,
      vat_amount_kes: params.allocation.provider_vat_kes,
      total_kes: params.allocation.provider_gross_kes,
      vat_classification: vatCode,
      vat_classification_label: vatLabel,
      mpesa_reference: params.allocation.mpesa_transaction_code,
      seller_note:
        'Payment received through AfyaConnect as collection agent. The healthcare provider identified above is the seller of the medical service.',
      status:
        providerProfile?.etims_participation_status === 'manual_upload_only'
          ? 'PENDING_MANUAL_UPLOAD'
          : 'PENDING_ETIMS_ISSUANCE',
      retry_count: 0,
      is_immutable: false,
      version: 1,
      credit_note_ids: [],
      audit_history: [
        {
          action: 'PROVIDER_TAX_INVOICE_CREATED',
          actor_id: 'system',
          actor_name: 'Multi-Seller Billing Engine',
          actor_role: 'system',
          details: `Created provider medical service tax invoice draft under ${legalName} (KRA PIN: ${kraPin || 'Pending'}). Awaiting authentic eTIMS issuance.`,
          timestamp: ts,
        },
      ],
      created_at: ts,
      updated_at: ts,
    };

    db.sellerTaxInvoices!.unshift(invoice);
    params.allocation.provider_tax_invoice_id = invoice.id;
    storageManager.saveImmediate();
    return invoice;
  }

  static assertMutableOrReject(invoiceId: string) {
    const db = ensureMarketplaceCollections();
    const inv = db.sellerTaxInvoices!.find((i) => i.id === invoiceId);
    if (!inv) throw new Error('Tax invoice not found.');
    if (inv.is_immutable || inv.status === 'ISSUED') {
      throw new Error(
        'IMMUTABLE_TAX_INVOICE: Issued eTIMS tax invoices cannot be silently edited or deleted. Issue a formal Tax Credit Note instead.'
      );
    }
    return inv;
  }
}
