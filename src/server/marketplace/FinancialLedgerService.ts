import {
  GLAccount,
  GLJournalEntry,
  GLJournalLine,
  SellerAllocationRecord,
  SplitRefundRecord,
} from '../../types/index.ts';
import { fromCents, toCents } from '../financeEngine.ts';
import { storageManager } from '../storage.ts';
import { ensureMarketplaceCollections } from './ETIMSIntegrationService.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export const DEFAULT_GL_ACCOUNTS: GLAccount[] = [
  // ASSETS
  { code: '1010', name: 'M-Pesa Clearing', account_type: 'ASSET', normal_balance: 'DEBIT', description: 'Mobile money customer collections awaiting bank settlement' },
  { code: '1020', name: 'Bank Clearing', account_type: 'ASSET', normal_balance: 'DEBIT', description: 'Bank transfers and settled marketplace funds' },
  { code: '1030', name: 'Payment Gateway Clearing', account_type: 'ASSET', normal_balance: 'DEBIT', description: 'SasaPay / card / payment aggregator clearing balance' },
  // LIABILITIES
  { code: '2010', name: 'Provider Payable', account_type: 'LIABILITY', normal_balance: 'CREDIT', description: 'Funds collected on behalf of independent healthcare providers payable to providers' },
  { code: '2020', name: 'Provider Trust / Collection Liability', account_type: 'LIABILITY', normal_balance: 'CREDIT', description: 'Segregated client trust liability held on behalf of providers during settlement hold' },
  { code: '2030', name: 'Refund Payable', account_type: 'LIABILITY', normal_balance: 'CREDIT', description: 'Approved refunds awaiting customer disbursement' },
  { code: '2040', name: 'Klinik Output VAT Payable', account_type: 'LIABILITY', normal_balance: 'CREDIT', description: 'Output VAT collected on AfyaConnect platform services payable to KRA' },
  { code: '2050', name: 'Payment Dispute Liability', account_type: 'LIABILITY', normal_balance: 'CREDIT', description: 'Funds frozen under active payment or clinical dispute review' },
  // REVENUE
  { code: '4010', name: 'Platform Fee Revenue', account_type: 'REVENUE', normal_balance: 'CREDIT', description: 'AfyaConnect platform service revenue (net of VAT)' },
  { code: '4020', name: 'Booking Facilitation Revenue', account_type: 'REVENUE', normal_balance: 'CREDIT', description: 'Marketplace booking facilitation revenue (net of VAT)' },
  { code: '4030', name: 'Payment Facilitation Revenue', account_type: 'REVENUE', normal_balance: 'CREDIT', description: 'Payment collection facilitation revenue (net of VAT)' },
  { code: '4040', name: 'Other Approved Platform Revenue', account_type: 'REVENUE', normal_balance: 'CREDIT', description: 'Other verified platform revenue streams' },
  // EXPENSES
  { code: '5010', name: 'Payment Gateway Charges', account_type: 'EXPENSE', normal_balance: 'DEBIT', description: 'SasaPay / M-Pesa / Card gateway processing charges' },
  { code: '5020', name: 'SMS and Notification Charges', account_type: 'EXPENSE', normal_balance: 'DEBIT', description: 'Patient & provider SMS/WhatsApp/Email dispatch expenses' },
  { code: '5030', name: 'Refund Processing Costs', account_type: 'EXPENSE', normal_balance: 'DEBIT', description: 'Transaction reversal charges incurred on refunds' },
  { code: '5040', name: 'Operational Expenses', account_type: 'EXPENSE', normal_balance: 'DEBIT', description: 'Marketplace operational and compliance expenses' },
];

export function ensureGLAccounts(): GLAccount[] {
  const db = ensureMarketplaceCollections();
  if (!db.glAccounts || db.glAccounts.length === 0) {
    db.glAccounts = JSON.parse(JSON.stringify(DEFAULT_GL_ACCOUNTS));
    storageManager.scheduleSave();
  }
  return db.glAccounts!;
}

function getAccount(code: string): GLAccount {
  const accounts = ensureGLAccounts();
  const acc = accounts.find((a) => a.code === code);
  if (!acc) throw new Error(`Unknown GL Account code: ${code}`);
  return acc;
}

function resolveClearingAccountCode(paymentMethod: string): string {
  const m = String(paymentMethod || '').toLowerCase();
  if (m.includes('dtb') || m.includes('bank')) return '1020';
  if (m.includes('sasapay') || m.includes('card') || m.includes('gateway')) return '1030';
  return '1010';
}

export class FinancialLedgerService {
  static postBalancedJournal(params: {
    source_type: GLJournalEntry['source_type'];
    source_id: string;
    booking_id?: string;
    booking_reference?: string;
    facility_id?: string;
    mpesa_reference?: string;
    description: string;
    lines: Array<{
      account_code: string;
      debit_kes: number;
      credit_kes: number;
      seller_type?: 'provider' | 'platform';
      seller_id?: string;
      narration?: string;
    }>;
    actor?: { id: string; name: string };
  }): GLJournalEntry {
    const db = ensureMarketplaceCollections();
    ensureGLAccounts();

    // Idempotent guard on source_type + source_id
    const existing = db.glJournalEntries!.find(
      (j) => j.source_type === params.source_type && j.source_id === params.source_id
    );
    if (existing) return existing;

    const cleanLines: GLJournalLine[] = params.lines
      .filter((l) => toCents(l.debit_kes) > 0 || toCents(l.credit_kes) > 0)
      .map((l) => {
        const acc = getAccount(l.account_code);
        return {
          account_code: acc.code,
          account_name: acc.name,
          account_type: acc.account_type,
          debit_kes: fromCents(toCents(l.debit_kes)),
          credit_kes: fromCents(toCents(l.credit_kes)),
          seller_type: l.seller_type,
          seller_id: l.seller_id,
          narration: l.narration,
        };
      });

    const totalDebitCents = cleanLines.reduce((s, l) => s + toCents(l.debit_kes), 0);
    const totalCreditCents = cleanLines.reduce((s, l) => s + toCents(l.credit_kes), 0);

    if (totalDebitCents <= 0 || totalDebitCents !== totalCreditCents) {
      throw new Error(
        `UNBALANCED_JOURNAL_ENTRY: Debits (${fromCents(totalDebitCents)}) do not equal Credits (${fromCents(totalCreditCents)}).`
      );
    }

    const ts = nowIso();
    const entry: GLJournalEntry = {
      id: `GLJ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      journal_number: `JRN-${new Date().getFullYear()}-${String(db.glJournalEntries!.length + 1).padStart(6, '0')}`,
      posting_date: ts.slice(0, 10),
      source_type: params.source_type,
      source_id: params.source_id,
      booking_id: params.booking_id,
      booking_reference: params.booking_reference,
      facility_id: params.facility_id,
      mpesa_reference: params.mpesa_reference,
      description: params.description,
      lines: cleanLines,
      total_debit_kes: fromCents(totalDebitCents),
      total_credit_kes: fromCents(totalCreditCents),
      is_balanced: true,
      created_by_id: params.actor?.id || 'system',
      created_by_name: params.actor?.name || 'Double-Entry Ledger Engine',
      created_at: ts,
    };

    db.glJournalEntries!.unshift(entry);
    storageManager.saveImmediate();
    return entry;
  }

  static postBookingPaymentJournal(allocation: SellerAllocationRecord): GLJournalEntry {
    const clearingCode = resolveClearingAccountCode(allocation.payment_method);
    const lines: Array<{
      account_code: string;
      debit_kes: number;
      credit_kes: number;
      seller_type?: 'provider' | 'platform';
      seller_id?: string;
      narration?: string;
    }> = [
      {
        account_code: clearingCode,
        debit_kes: allocation.total_collected_kes,
        credit_kes: 0,
        narration: `Customer payment collected (${allocation.mpesa_transaction_code})`,
      },
      {
        account_code: '2010', // Provider Payable (Liability, never Klinik Revenue!)
        debit_kes: 0,
        credit_kes: allocation.provider_payable_kes,
        seller_type: 'provider',
        seller_id: allocation.facility_id,
        narration: `Medical service payable to ${allocation.facility_name}`,
      },
    ];

    if (toCents(allocation.platform_fee_ex_vat_kes) > 0) {
      lines.push({
        account_code: '4010',
        debit_kes: 0,
        credit_kes: allocation.platform_fee_ex_vat_kes,
        seller_type: 'platform',
        seller_id: 'klinik',
        narration: 'AfyaConnect platform fee revenue (Ex-VAT)',
      });
    }
    if (toCents(allocation.platform_output_vat_kes) > 0) {
      lines.push({
        account_code: '2040',
        debit_kes: 0,
        credit_kes: allocation.platform_output_vat_kes,
        seller_type: 'platform',
        seller_id: 'klinik',
        narration: 'Klinik output VAT payable on platform fee',
      });
    }

    const journal = this.postBalancedJournal({
      source_type: 'booking_payment',
      source_id: allocation.id,
      booking_id: allocation.booking_id,
      booking_reference: allocation.booking_reference,
      facility_id: allocation.facility_id,
      mpesa_reference: allocation.mpesa_transaction_code,
      description: `Split booking payment for ${allocation.booking_reference} (${allocation.facility_name})`,
      lines,
    });
    allocation.ledger_journal_id = journal.id;
    return journal;
  }

  static postProviderPayoutJournal(params: {
    payout_id: string;
    facility_id: string;
    facility_name: string;
    amount_kes: number;
    payout_reference: string;
    actor: { id: string; name: string };
  }): GLJournalEntry {
    return this.postBalancedJournal({
      source_type: 'provider_payout',
      source_id: params.payout_id,
      facility_id: params.facility_id,
      mpesa_reference: params.payout_reference,
      description: `Provider settlement payout to ${params.facility_name} (${params.payout_reference})`,
      lines: [
        {
          account_code: '2010',
          debit_kes: params.amount_kes,
          credit_kes: 0,
          seller_type: 'provider',
          seller_id: params.facility_id,
          narration: `Release Provider Payable liability for ${params.facility_name}`,
        },
        {
          account_code: '1020',
          debit_kes: 0,
          credit_kes: params.amount_kes,
          narration: `Bank/M-Pesa disbursement (${params.payout_reference})`,
        },
      ],
      actor: params.actor,
    });
  }

  static postSplitRefundJournal(
    refund: SplitRefundRecord,
    actor: { id: string; name: string }
  ): GLJournalEntry {
    const lines: Array<{
      account_code: string;
      debit_kes: number;
      credit_kes: number;
      seller_type?: 'provider' | 'platform';
      seller_id?: string;
      narration?: string;
    }> = [];

    if (toCents(refund.provider_refund_kes) > 0) {
      lines.push({
        account_code: '2010',
        debit_kes: refund.provider_refund_kes,
        credit_kes: 0,
        seller_type: 'provider',
        seller_id: refund.facility_id,
        narration: `Provider payable reversal for ${refund.original_booking_reference}`,
      });
    }
    if (toCents(refund.platform_refund_ex_vat_kes) > 0) {
      lines.push({
        account_code: '4010',
        debit_kes: refund.platform_refund_ex_vat_kes,
        credit_kes: 0,
        seller_type: 'platform',
        seller_id: 'klinik',
        narration: `Klinik platform revenue reversal (${refund.refund_reference})`,
      });
    }
    if (toCents(refund.platform_vat_adjustment_kes) > 0) {
      lines.push({
        account_code: '2040',
        debit_kes: refund.platform_vat_adjustment_kes,
        credit_kes: 0,
        seller_type: 'platform',
        seller_id: 'klinik',
        narration: `Klinik output VAT adjustment (${refund.refund_reference})`,
      });
    }
    lines.push({
      account_code: '1010',
      debit_kes: 0,
      credit_kes: refund.total_refund_kes,
      narration: `Customer refund disbursed (${refund.refund_transaction_reference})`,
    });

    const entry = this.postBalancedJournal({
      source_type: 'split_refund',
      source_id: refund.id,
      booking_id: refund.original_booking_id,
      booking_reference: refund.original_booking_reference,
      facility_id: refund.facility_id,
      mpesa_reference: refund.refund_transaction_reference,
      description: `Split refund ${refund.refund_reference} (${refund.refund_type}) for ${refund.original_booking_reference}`,
      lines,
      actor,
    });
    refund.journal_entry_id = entry.id;
    return entry;
  }

  static getAccountTrialBalances(facilityId?: string) {
    const db = ensureMarketplaceCollections();
    const accounts = ensureGLAccounts();
    const entries = facilityId
      ? db.glJournalEntries!.filter((j) => j.facility_id === facilityId)
      : db.glJournalEntries!;

    const map: Record<string, { account: GLAccount; debit_cents: number; credit_cents: number }> = {};
    for (const acc of accounts) {
      map[acc.code] = { account: acc, debit_cents: 0, credit_cents: 0 };
    }

    for (const j of entries) {
      for (const l of j.lines) {
        if (!map[l.account_code]) continue;
        map[l.account_code].debit_cents += toCents(l.debit_kes);
        map[l.account_code].credit_cents += toCents(l.credit_kes);
      }
    }

    return Object.values(map).map((row) => {
      const netCents =
        row.account.normal_balance === 'CREDIT'
          ? row.credit_cents - row.debit_cents
          : row.debit_cents - row.credit_cents;
      return {
        ...row.account,
        total_debit_kes: fromCents(row.debit_cents),
        total_credit_kes: fromCents(row.credit_cents),
        net_balance_kes: fromCents(netCents),
      };
    });
  }
}
