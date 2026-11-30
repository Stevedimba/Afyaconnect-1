import {
  SellerTaxInvoiceRecord,
  SplitRefundRecord,
  SplitRefundType,
  TaxCreditNoteRecord,
} from '../../types/index.ts';
import { fromCents, toCents } from '../financeEngine.ts';
import { storageManager } from '../storage.ts';
import { computeVatFromGross } from './cryptoTaxUtils.ts';
import { ensureMarketplaceCollections } from './ETIMSIntegrationService.ts';
import { FinancialLedgerService } from './FinancialLedgerService.ts';
import { ProviderSettlementService } from './ProviderSettlementService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export class RefundAndCreditNoteService {
  static executeSplitRefund(params: {
    booking_id: string;
    refund_type: SplitRefundType;
    provider_refund_kes?: number;
    platform_refund_kes?: number;
    refund_reason: string;
    refund_transaction_reference?: string;
    actor: { id: string; name: string; role: string };
  }): {
    refund: SplitRefundRecord;
    provider_credit_note?: TaxCreditNoteRecord;
    klinik_credit_note?: TaxCreditNoteRecord;
  } {
    const db = ensureMarketplaceCollections();
    const allocation = db.sellerAllocations!.find(
      (a) => a.booking_id === params.booking_id || a.id === params.booking_id
    );
    if (!allocation) {
      throw new Error('Seller allocation not found for this booking.');
    }
    const receipt = db.bookingReceipts!.find((r) => r.booking_id === allocation.booking_id);
    if (!receipt) {
      throw new Error('Consolidated booking receipt not found.');
    }

    const priorRefunds = db.splitRefunds!.filter(
      (r) => r.original_booking_id === allocation.booking_id
    );
    const prevProvCents = priorRefunds.reduce((s, r) => s + toCents(r.provider_refund_kes), 0);
    const prevPlatCents = priorRefunds.reduce((s, r) => s + toCents(r.platform_refund_gross_kes), 0);

    const maxProvRemainingCents = Math.max(0, toCents(allocation.provider_payable_kes) - prevProvCents);
    const maxPlatRemainingCents = Math.max(0, toCents(allocation.platform_fee_gross_kes) - prevPlatCents);

    let provRefundCents = 0;
    let platRefundCents = 0;

    if (params.refund_type === 'full_refund' || params.refund_type === 'payment_reversal') {
      provRefundCents = maxProvRemainingCents;
      platRefundCents = maxPlatRemainingCents;
    } else if (params.refund_type === 'partial_provider_refund') {
      provRefundCents =
        params.provider_refund_kes !== undefined
          ? toCents(params.provider_refund_kes)
          : maxProvRemainingCents;
      platRefundCents = 0;
    } else if (params.refund_type === 'platform_fee_refund') {
      provRefundCents = 0;
      platRefundCents =
        params.platform_refund_kes !== undefined
          ? toCents(params.platform_refund_kes)
          : maxPlatRemainingCents;
    } else {
      // combined_refund or disputed_payment
      provRefundCents = Math.max(0, toCents(params.provider_refund_kes ?? 0));
      platRefundCents = Math.max(0, toCents(params.platform_refund_kes ?? 0));
    }

    if (provRefundCents > maxProvRemainingCents) {
      throw new Error(
        `Provider refund KES ${fromCents(provRefundCents)} exceeds remaining refundable provider balance KES ${fromCents(maxProvRemainingCents)}.`
      );
    }
    if (platRefundCents > maxPlatRemainingCents) {
      throw new Error(
        `Platform fee refund KES ${fromCents(platRefundCents)} exceeds remaining refundable platform fee KES ${fromCents(maxPlatRemainingCents)}.`
      );
    }
    if (provRefundCents + platRefundCents <= 0) {
      throw new Error('Total refund amount must be greater than zero.');
    }

    const providerInv = db.sellerTaxInvoices!.find(
      (i) => i.id === allocation.provider_tax_invoice_id
    );
    const klinikInv = db.sellerTaxInvoices!.find(
      (i) => i.id === allocation.klinik_tax_invoice_id
    );

    // Compute VAT breakdown proportionally using seller's original VAT classification
    const provLine = allocation.sellers.find((s) => s.seller_type === 'provider');
    const platLine = allocation.sellers.find((s) => s.seller_type === 'platform');

    const provVatCalc = computeVatFromGross(
      fromCents(provRefundCents),
      provLine?.vat_code || 'EX',
      provLine?.vat_rate_pct || 0,
      (provLine?.vat_rate_pct || 0) > 0
    );
    const platVatCalc = computeVatFromGross(
      fromCents(platRefundCents),
      platLine?.vat_code || 'B_16',
      platLine?.vat_rate_pct ?? 16,
      (platLine?.vat_rate_pct ?? 16) > 0
    );

    const ts = nowIso();
    const refundId = `SREF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const refundRef = `RFN-${new Date().getFullYear()}-${String(db.splitRefunds!.length + 1).padStart(5, '0')}`;
    const refundTxRef = params.refund_transaction_reference?.trim() || `REV-${Date.now()}`;

    const refundedSeller: SplitRefundRecord['refunded_seller'] =
      provRefundCents > 0 && platRefundCents > 0
        ? 'both'
        : provRefundCents > 0
          ? 'provider'
          : 'platform';

    const refundRecord: SplitRefundRecord = {
      id: refundId,
      refund_reference: refundRef,
      refund_type: params.refund_type,
      original_booking_id: allocation.booking_id,
      original_booking_reference: allocation.booking_reference,
      original_receipt_id: receipt.id,
      original_receipt_number: receipt.receipt_number,
      original_provider_invoice_id: providerInv?.id,
      original_provider_invoice_number: providerInv?.invoice_number,
      original_klinik_invoice_id: klinikInv?.id,
      original_klinik_invoice_number: klinikInv?.invoice_number,
      allocation_id: allocation.id,
      facility_id: allocation.facility_id,
      facility_name: allocation.facility_name,
      patient_id: allocation.patient_id,
      patient_name: allocation.patient_name,
      refunded_seller: refundedSeller,
      provider_refund_kes: fromCents(provRefundCents),
      platform_refund_gross_kes: fromCents(platRefundCents),
      platform_refund_ex_vat_kes: platVatCalc.net_ex_vat_kes,
      platform_vat_adjustment_kes: platVatCalc.vat_kes,
      total_refund_kes: fromCents(provRefundCents + platRefundCents),
      refund_reason: params.refund_reason.trim(),
      approval_officer_id: params.actor.id,
      approval_officer_name: params.actor.name,
      refund_transaction_reference: refundTxRef,
      status: 'COMPLETED',
      created_at: ts,
    };

    let providerCreditNote: TaxCreditNoteRecord | undefined;
    let klinikCreditNote: TaxCreditNoteRecord | undefined;

    const createCreditNote = (
      inv: SellerTaxInvoiceRecord | undefined,
      sellerType: 'provider' | 'platform',
      amountExVat: number,
      vatAdj: number,
      totalCred: number
    ): TaxCreditNoteRecord | undefined => {
      if (!inv || totalCred <= 0) return undefined;
      const cnNum = `CN-${sellerType === 'provider' ? 'PRV' : 'KLN'}-${new Date().getFullYear()}-${String(db.taxCreditNotes!.length + 1).padStart(5, '0')}`;
      const cn: TaxCreditNoteRecord = {
        id: `TCN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        credit_note_number: cnNum,
        seller_type: sellerType,
        seller_id: inv.seller_id,
        seller_legal_name: inv.seller_legal_name,
        seller_kra_pin: inv.seller_kra_pin,
        original_invoice_id: inv.id,
        original_invoice_number: inv.invoice_number,
        split_refund_id: refundId,
        booking_id: allocation.booking_id,
        booking_reference: allocation.booking_reference,
        receipt_number: receipt.receipt_number,
        amount_ex_vat_kes: amountExVat,
        vat_adjustment_kes: vatAdj,
        total_credit_kes: totalCred,
        reason: params.refund_reason.trim(),
        status: inv.status === 'ISSUED' ? 'PENDING_ETIMS_CREDIT_NOTE' : 'MANUAL_ADJUSTMENT_REQUIRED',
        approved_by_id: params.actor.id,
        approved_by_name: params.actor.name,
        created_at: ts,
        updated_at: ts,
      };
      db.taxCreditNotes!.unshift(cn);
      inv.credit_note_ids.push(cn.id);
      const isFullCred = toCents(totalCred) >= toCents(inv.total_kes);
      inv.status = isFullCred ? 'CREDIT_NOTE_ISSUED' : 'PARTIALLY_CREDITED';
      inv.audit_history.push({
        action: 'CREDIT_NOTE_LINKED',
        actor_id: params.actor.id,
        actor_name: params.actor.name,
        actor_role: params.actor.role,
        details: `Issued Credit Note ${cnNum} for KES ${totalCred.toFixed(2)} (Original invoice remains immutable). Reason: ${params.refund_reason}`,
        timestamp: ts,
      });
      inv.updated_at = ts;
      return cn;
    };

    if (provRefundCents > 0) {
      providerCreditNote = createCreditNote(
        providerInv,
        'provider',
        provVatCalc.net_ex_vat_kes,
        provVatCalc.vat_kes,
        fromCents(provRefundCents)
      );
      if (providerCreditNote) {
        refundRecord.provider_credit_note_id = providerCreditNote.id;
        refundRecord.provider_credit_note_number = providerCreditNote.credit_note_number;
      }
    }

    if (platRefundCents > 0) {
      klinikCreditNote = createCreditNote(
        klinikInv,
        'platform',
        platVatCalc.net_ex_vat_kes,
        platVatCalc.vat_kes,
        fromCents(platRefundCents)
      );
      if (klinikCreditNote) {
        refundRecord.klinik_credit_note_id = klinikCreditNote.id;
        refundRecord.klinik_credit_note_number = klinikCreditNote.credit_note_number;
      }
    }

    db.splitRefunds!.unshift(refundRecord);

    // Update allocation & receipt statuses cleanly
    const newProvRefunded = prevProvCents + provRefundCents;
    const newPlatRefunded = prevPlatCents + platRefundCents;
    const fullyRefunded =
      newProvRefunded >= toCents(allocation.provider_payable_kes) &&
      newPlatRefunded >= toCents(allocation.platform_fee_gross_kes);

    allocation.payment_status = fullyRefunded ? 'refunded' : 'partially_refunded';
    allocation.updated_at = ts;
    receipt.payment_status = fullyRefunded ? 'Refunded' : 'Partially Refunded';

    // Adjust Provider & Platform Wallets + Post Balanced Double-Entry Reversal Journal
    ProviderSettlementService.adjustProviderWalletForRefund({
      facility_id: allocation.facility_id,
      booking_id: allocation.booking_id,
      provider_refund_kes: refundRecord.provider_refund_kes,
      platform_refund_kes: refundRecord.platform_refund_gross_kes,
      refund_reference: refundRef,
      actor: params.actor,
    });

    FinancialLedgerService.postSplitRefundJournal(refundRecord, {
      id: params.actor.id,
      name: params.actor.name,
    });

    storageManager.saveImmediate();
    return {
      refund: refundRecord,
      provider_credit_note: providerCreditNote,
      klinik_credit_note: klinikCreditNote,
    };
  }
}
