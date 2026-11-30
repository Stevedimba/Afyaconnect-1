import {
  SellerAllocationRecord,
  SettlementTransaction,
  WalletLedgerEntry,
} from '../../types/index.ts';
import {
  appendFinanceAudit,
  ensureFinanceCollections,
  fromCents,
  getCurrentFinanceSettings,
  getOrCreateWallet,
  recalculateWalletDerived,
  toCents,
} from '../financeEngine.ts';
import { storageManager } from '../storage.ts';
import { ensureMarketplaceCollections } from './ETIMSIntegrationService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export class ProviderSettlementService {
  /**
   * Allocates ONLY the provider's payable share (`provider_payable_kes`) to the facility wallet
   * (never platform revenue unless explicitly configured) and records platform fee in platform treasury wallet.
   * Strictly idempotent per (owner_type, owner_id, source_type, source_id).
   */
  static allocateFromSplit(params: {
    allocation: SellerAllocationRecord;
    holding_hours?: number;
    narration?: string;
  }): { duplicate: boolean; settlement?: SettlementTransaction } {
    const db = ensureFinanceCollections();
    const { allocation } = params;

    const existing = db.settlementTransactions!.find(
      (s) =>
        s.owner_type === 'facility' &&
        s.owner_id === allocation.facility_id &&
        s.source_type === allocation.source_type &&
        s.source_id === allocation.booking_id
    );
    if (existing) {
      allocation.settlement_id = existing.id;
      return { duplicate: true, settlement: existing };
    }

    const settings = getCurrentFinanceSettings();
    const holdingHours = params.holding_hours ?? settings.default_holding_hours ?? 24;
    const providerCents = Math.max(0, toCents(allocation.provider_payable_kes));
    const platformCents = Math.max(0, toCents(allocation.platform_fee_gross_kes));
    const totalCents = Math.max(0, toCents(allocation.total_collected_kes));

    const facilityWallet = getOrCreateWallet({
      owner_type: 'facility',
      owner_id: allocation.facility_id,
      owner_name: allocation.facility_name,
    });
    const platformWallet = getOrCreateWallet({
      owner_type: 'platform',
      owner_id: 'klinik_platform',
    });

    const ts = nowIso();
    const releaseAt = new Date(Date.now() + holdingHours * 3600 * 1000).toISOString();
    const txGroup = `MKSPLIT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    if (providerCents > 0) {
      facilityWallet.pending_settlement_kes = fromCents(
        toCents(facilityWallet.pending_settlement_kes) + providerCents
      );
      recalculateWalletDerived(facilityWallet);
      const entry: WalletLedgerEntry = {
        id: `LEDG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        entry_ref: `${txGroup}-CR-PROV`,
        transaction_group_id: txGroup,
        wallet_id: facilityWallet.id,
        owner_type: 'facility',
        owner_id: allocation.facility_id,
        owner_name: facilityWallet.owner_name,
        bucket: 'pending_settlement',
        entry_type: 'credit',
        amount_kes: fromCents(providerCents),
        balance_after_kes: facilityWallet.pending_settlement_kes,
        category: 'customer_payment_allocation',
        source_type: allocation.source_type,
        source_id: allocation.booking_id,
        external_reference: allocation.mpesa_transaction_code,
        narration:
          params.narration ||
          `Provider payable allocation (${holdingHours}h hold) for ${allocation.booking_reference} [Receipt ${allocation.receipt_number || ''}]`,
        created_by_id: 'system',
        created_by_role: 'system',
        metadata: {
          allocation_id: allocation.id,
          total_collected_kes: allocation.total_collected_kes,
          platform_fee_kes: allocation.platform_fee_gross_kes,
          provider_payable_kes: allocation.provider_payable_kes,
        },
        created_at: ts,
      };
      db.walletLedgerEntries!.unshift(entry);
    }

    if (platformCents > 0) {
      platformWallet.available_balance_kes = fromCents(
        toCents(platformWallet.available_balance_kes) + platformCents
      );
      recalculateWalletDerived(platformWallet);
      const pEntry: WalletLedgerEntry = {
        id: `LEDG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        entry_ref: `${txGroup}-CR-PLAT`,
        transaction_group_id: txGroup,
        wallet_id: platformWallet.id,
        owner_type: 'platform',
        owner_id: 'klinik_platform',
        owner_name: platformWallet.owner_name,
        bucket: 'platform_revenue',
        entry_type: 'credit',
        amount_kes: fromCents(platformCents),
        balance_after_kes: platformWallet.available_balance_kes,
        category: 'platform_commission',
        source_type: allocation.source_type,
        source_id: allocation.booking_id,
        external_reference: allocation.mpesa_transaction_code,
        narration: `AfyaConnect platform fee (${allocation.booking_reference}, Ex-VAT KES ${allocation.platform_fee_ex_vat_kes.toFixed(2)} + VAT KES ${allocation.platform_output_vat_kes.toFixed(2)})`,
        created_by_id: 'system',
        created_by_role: 'system',
        metadata: {
          allocation_id: allocation.id,
          platform_fee_ex_vat_kes: allocation.platform_fee_ex_vat_kes,
          platform_output_vat_kes: allocation.platform_output_vat_kes,
        },
        created_at: ts,
      };
      db.walletLedgerEntries!.unshift(pEntry);
    }

    const settlement: SettlementTransaction = {
      id: `SETTLE-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      settlement_ref: `STL-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
      wallet_id: facilityWallet.id,
      owner_type: 'facility',
      owner_id: allocation.facility_id,
      owner_name: facilityWallet.owner_name,
      source_payment_id: allocation.source_payment_id,
      source_type: allocation.source_type,
      source_id: allocation.booking_id,
      gross_amount_kes: fromCents(totalCents),
      platform_fee_kes: fromCents(platformCents),
      rider_share_kes: 0,
      net_wallet_credit_kes: fromCents(providerCents),
      holding_hours: holdingHours,
      hold_started_at: ts,
      release_eligible_at: releaseAt,
      status: 'pending_settlement',
      dispute_hold_kes: 0,
      retry_count: 0,
      created_at: ts,
      updated_at: ts,
    };

    db.settlementTransactions!.unshift(settlement);
    allocation.settlement_id = settlement.id;

    appendFinanceAudit({
      event_type: 'MULTI_SELLER_PAYMENT_ALLOCATED',
      actor_id: 'system',
      actor_name: 'Split Billing Settlement Allocator',
      actor_role: 'system',
      facility_id: allocation.facility_id,
      entity_type: 'settlement_transaction',
      entity_id: settlement.id,
      summary: `Split allocated ${allocation.booking_reference}: Total KES ${allocation.total_collected_kes} -> Provider Payable (hold): KES ${allocation.provider_payable_kes}, Klinik Platform Fee: KES ${allocation.platform_fee_gross_kes}.`,
    });

    storageManager.saveImmediate();
    return { duplicate: false, settlement };
  }

  static adjustProviderWalletForRefund(params: {
    facility_id: string;
    booking_id: string;
    provider_refund_kes: number;
    platform_refund_kes: number;
    refund_reference: string;
    actor: { id: string; name: string; role: string };
  }) {
    const db = ensureFinanceCollections();
    const provRefundCents = Math.max(0, toCents(params.provider_refund_kes));
    const platRefundCents = Math.max(0, toCents(params.platform_refund_kes));
    const ts = nowIso();
    const txGroup = `MKREF-${Date.now()}`;

    if (provRefundCents > 0) {
      const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: params.facility_id });
      const pendingCents = toCents(wallet.pending_settlement_kes);
      const availCents = toCents(wallet.available_balance_kes);
      let remaining = provRefundCents;

      // Deduct from pending settlement first (if still in hold), then available balance
      const fromPending = Math.min(pendingCents, remaining);
      if (fromPending > 0) {
        wallet.pending_settlement_kes = fromCents(pendingCents - fromPending);
        remaining -= fromPending;
      }
      if (remaining > 0) {
        const fromAvail = Math.min(availCents, remaining);
        wallet.available_balance_kes = fromCents(availCents - fromAvail);
        remaining -= fromAvail;
      }
      recalculateWalletDerived(wallet);

      db.walletLedgerEntries!.unshift({
        id: `LEDG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        entry_ref: `${txGroup}-DR-PROV`,
        transaction_group_id: txGroup,
        wallet_id: wallet.id,
        owner_type: 'facility',
        owner_id: params.facility_id,
        owner_name: wallet.owner_name,
        bucket: fromPending >= provRefundCents ? 'pending_settlement' : 'available_balance',
        entry_type: 'debit',
        amount_kes: fromCents(provRefundCents),
        balance_after_kes: wallet.total_balance_kes,
        category: 'refund_debit',
        source_type: 'split_refund',
        source_id: params.booking_id,
        external_reference: params.refund_reference,
        narration: `Provider share refund debit (${params.refund_reference})`,
        created_by_id: params.actor.id,
        created_by_role: params.actor.role,
        created_at: ts,
      });

      const stl = db.settlementTransactions!.find(
        (s) => s.owner_type === 'facility' && s.owner_id === params.facility_id && s.source_id === params.booking_id
      );
      if (stl && stl.status === 'pending_settlement') {
        stl.net_wallet_credit_kes = fromCents(
          Math.max(0, toCents(stl.net_wallet_credit_kes) - provRefundCents)
        );
        if (stl.net_wallet_credit_kes === 0) {
          stl.status = 'cancelled';
        }
        stl.updated_at = ts;
      }
    }

    if (platRefundCents > 0) {
      const platformWallet = getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' });
      platformWallet.available_balance_kes = fromCents(
        Math.max(0, toCents(platformWallet.available_balance_kes) - platRefundCents)
      );
      recalculateWalletDerived(platformWallet);

      db.walletLedgerEntries!.unshift({
        id: `LEDG-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
        entry_ref: `${txGroup}-DR-PLAT`,
        transaction_group_id: txGroup,
        wallet_id: platformWallet.id,
        owner_type: 'platform',
        owner_id: 'klinik_platform',
        owner_name: platformWallet.owner_name,
        bucket: 'platform_revenue',
        entry_type: 'debit',
        amount_kes: fromCents(platRefundCents),
        balance_after_kes: platformWallet.available_balance_kes,
        category: 'refund_debit',
        source_type: 'split_refund',
        source_id: params.booking_id,
        external_reference: params.refund_reference,
        narration: `Platform fee refund reversal (${params.refund_reference})`,
        created_by_id: params.actor.id,
        created_by_role: params.actor.role,
        created_at: ts,
      });
    }
    storageManager.saveImmediate();
  }

  static getProviderWalletMetrics(facilityId: string) {
    const db = ensureMarketplaceCollections();
    const finDb = ensureFinanceCollections();
    const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: facilityId });

    const allocations = db.sellerAllocations!.filter((a) => a.facility_id === facilityId);
    const refunds = db.splitRefunds!.filter((r) => r.facility_id === facilityId);
    const withdrawals = (finDb.withdrawalRequests || []).filter(
      (w) => w.owner_type === 'facility' && w.owner_id === facilityId
    );

    const totalCollectionsCents = allocations.reduce((s, a) => s + toCents(a.provider_gross_kes), 0);
    const refundsCents = refunds.reduce((s, r) => s + toCents(r.provider_refund_kes), 0);
    const paidOutCents = withdrawals
      .filter((w) => w.status === 'paid')
      .reduce((s, w) => s + toCents(w.requested_amount_kes), 0);

    return {
      facility_id: facilityId,
      wallet_code: wallet.wallet_code,
      total_collections_kes: fromCents(totalCollectionsCents),
      payable_balance_kes: fromCents(
        toCents(wallet.pending_settlement_kes) + toCents(wallet.available_balance_kes)
      ),
      on_hold_kes: wallet.pending_settlement_kes,
      available_for_withdrawal_kes: wallet.withdrawable_balance_kes,
      paid_out_kes: fromCents(paidOutCents),
      refunds_reversals_kes: fromCents(refundsCents),
      disputed_amounts_kes: wallet.disputed_amount_kes,
      is_pnd_active: wallet.is_pnd_active,
    };
  }
}
