import {
  ConsolidatedBookingReceipt,
  SellerAllocationRecord,
  SellerTaxInvoiceRecord,
} from '../../types/index.ts';
import {
  ensureFinanceCollections,
  fromCents,
  toCents,
} from '../financeEngine.ts';
import { storageManager } from '../storage.ts';
import {
  ensureMarketplaceCollections,
  getOrInitKlinikTaxConfig,
  getProviderTaxProfile,
} from './ETIMSIntegrationService.ts';
import { generateFinancialReportPdfBuffer } from './cryptoTaxUtils.ts';
import { BookingReceiptService } from './BookingReceiptService.ts';
import { ProviderInvoiceService } from './ProviderInvoiceService.ts';
import { KlinikInvoiceService } from './KlinikInvoiceService.ts';
import { SellerAllocationService } from './SellerAllocationService.ts';

export interface MarketplaceFilterParams {
  date_from?: string;
  date_to?: string;
  provider_id?: string;
  facility_type?: string;
  service_category?: string;
  payment_method?: string;
  etims_status?: string;
  vat_category?: string;
  payment_status?: string;
  reconciliation_status?: string;
  search?: string;
}

export interface EightPointTraceRow {
  booking_id: string;
  booking_reference: string;
  created_at: string;
  patient_id: string;
  patient_name: string;
  facility_id: string;
  facility_name: string;
  facility_type: string;
  service_category: string;
  payment_method: string;
  mpesa_reference: string;
  total_collected_kes: number;
  amount_requested_kes: number;
  amount_paid_kes: number;
  shortfall_kes: number;
  payment_status: string;
  provider_payable_kes: number;
  platform_fee_gross_kes: number;
  platform_fee_ex_vat_kes: number;
  platform_output_vat_kes: number;
  receipt_number?: string;
  provider_invoice_status?: string;
  provider_invoice_number?: string;
  klinik_invoice_status?: string;
  klinik_invoice_number?: string;
  journal_balanced: boolean;
  settlement_status?: string;
  payout_status: string;
  reconciliation_status: 'Matched' | 'Needs Review' | 'Unreconciled';
  discrepancies: string[];
  points: {
    has_patient: boolean;
    has_booking: boolean;
    has_payment: boolean;
    has_allocation: boolean;
    has_receipt: boolean;
    has_provider_invoice: boolean;
    has_klinik_invoice: boolean;
    has_balanced_ledger: boolean;
    has_settlement_or_payout: boolean;
  };
}

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(headers: string[], rows: Array<Array<string | number>>): string {
  return [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n');
}

function toSpreadsheetMl(sheetName: string, headers: string[], rows: Array<Array<string | number>>): string {
  const xmlEsc = (v: unknown) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerCells = headers
    .map((h) => `<Cell><Data ss:Type="String">${xmlEsc(h)}</Data></Cell>`)
    .join('');
  const bodyRows = rows
    .map(
      (r) =>
        `<Row>${r
          .map((c) => {
            const isNum = typeof c === 'number' && Number.isFinite(c);
            return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${xmlEsc(c)}</Data></Cell>`;
          })
          .join('')}</Row>`
    )
    .join('');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${xmlEsc(sheetName.slice(0, 31))}">
  <Table>
   <Row>${headerCells}</Row>
   ${bodyRows}
  </Table>
 </Worksheet>
</Workbook>`;
}

export class FinancialReconciliationService {
  static buildEightPointTrace(filters: MarketplaceFilterParams = {}): EightPointTraceRow[] {
    const db = ensureMarketplaceCollections();
    const finDb = ensureFinanceCollections();

    const rows: EightPointTraceRow[] = [];
    for (const alloc of db.sellerAllocations!) {
      const receipt = db.bookingReceipts!.find((r) => r.id === alloc.receipt_id || r.booking_id === alloc.booking_id);
      const provInv = db.sellerTaxInvoices!.find(
        (i) => i.id === alloc.provider_tax_invoice_id || (i.booking_id === alloc.booking_id && i.issuer_type === 'provider')
      );
      const klinikInv = db.sellerTaxInvoices!.find(
        (i) => i.id === alloc.klinik_tax_invoice_id || (i.booking_id === alloc.booking_id && i.issuer_type === 'platform')
      );
      const journal = db.glJournalEntries!.find(
        (j) => j.id === alloc.ledger_journal_id || (j.source_id === alloc.id && j.source_type === 'booking_payment')
      );
      const stl = (finDb.settlementTransactions || []).find(
        (s) => s.id === alloc.settlement_id || (s.source_id === alloc.booking_id && s.owner_type === 'facility')
      );

      const sumCheckCents = toCents(alloc.provider_payable_kes) + toCents(alloc.platform_fee_gross_kes);
      const totalCents = toCents(alloc.total_collected_kes);
      const splitMatches = sumCheckCents === totalCents;

      const amountRequestedKes = Number(
        (alloc.amount_requested_kes ?? alloc.total_collected_kes ?? 0).toFixed(2)
      );
      const amountPaidKes = Number(
        (alloc.amount_paid_kes ?? alloc.total_collected_kes ?? 0).toFixed(2)
      );
      const shortfallKes = Number(
        (alloc.shortfall_kes ?? Math.max(0, amountRequestedKes - amountPaidKes)).toFixed(2)
      );
      const isUnderpaid = alloc.payment_status === 'underpaid' || alloc.reconciliation_status === 'UNDERPAID' || shortfallKes > 0.01;

      const discrepancies: string[] = [];
      if (isUnderpaid) {
        discrepancies.push(
          `UNDERPAID: Collected KES ${amountPaidKes.toFixed(2)} of KES ${amountRequestedKes.toFixed(2)} requested (Shortfall KES ${shortfallKes.toFixed(2)})`
        );
      }
      if (!splitMatches) discrepancies.push('Split allocation sum does not match total collected');
      if (!receipt) discrepancies.push('Missing Consolidated Booking Receipt');
      if (!provInv) discrepancies.push('Missing Provider Tax Invoice record');
      if (!klinikInv) discrepancies.push('Missing Klinik Tax Invoice record');
      if (!journal || !journal.is_balanced) discrepancies.push('Missing or unbalanced GL Journal Entry');
      if (!stl && !alloc.is_historical_migration) discrepancies.push('Missing Provider Settlement entry');
      if (provInv?.status === 'FAILED') discrepancies.push('Provider eTIMS transmission failed');
      if (klinikInv?.status === 'FAILED') discrepancies.push('Klinik eTIMS transmission failed');

      const isIssuedValid = (st?: string) =>
        st === 'ISSUED' || st === 'PARTIALLY_CREDITED' || st === 'CREDIT_NOTE_ISSUED';
      let reconStatus: EightPointTraceRow['reconciliation_status'] = 'Matched';
      if (isUnderpaid || !receipt || !provInv || !klinikInv || !journal || !journal.is_balanced || !splitMatches) {
        reconStatus = 'Unreconciled';
      } else if (discrepancies.length > 0 || !isIssuedValid(provInv.status) || !isIssuedValid(klinikInv.status)) {
        reconStatus = 'Needs Review';
      }

      const row: EightPointTraceRow = {
        booking_id: alloc.booking_id,
        booking_reference: alloc.booking_reference,
        created_at: alloc.created_at,
        patient_id: alloc.patient_id,
        patient_name: alloc.patient_name,
        facility_id: alloc.facility_id,
        facility_name: alloc.facility_name,
        facility_type: alloc.facility_type,
        service_category: alloc.service_category,
        payment_method: alloc.payment_method,
        mpesa_reference: alloc.mpesa_transaction_code,
        total_collected_kes: amountPaidKes,
        amount_requested_kes: amountRequestedKes,
        amount_paid_kes: amountPaidKes,
        shortfall_kes: shortfallKes,
        payment_status: alloc.payment_status,
        provider_payable_kes: alloc.provider_payable_kes,
        platform_fee_gross_kes: alloc.platform_fee_gross_kes,
        platform_fee_ex_vat_kes: alloc.platform_fee_ex_vat_kes,
        platform_output_vat_kes: alloc.platform_output_vat_kes,
        receipt_number: receipt?.receipt_number,
        provider_invoice_status: provInv?.status,
        provider_invoice_number: provInv?.invoice_number,
        klinik_invoice_status: klinikInv?.status,
        klinik_invoice_number: klinikInv?.invoice_number,
        journal_balanced: Boolean(journal?.is_balanced),
        settlement_status: stl?.status,
        payout_status: stl?.status === 'released' ? 'Releasable / Payable' : stl?.status || 'Historical',
        reconciliation_status: reconStatus,
        discrepancies,
        points: {
          has_patient: Boolean(alloc.patient_id),
          has_booking: Boolean(alloc.booking_id),
          has_payment: Boolean(alloc.mpesa_transaction_code),
          has_allocation: true,
          has_receipt: Boolean(receipt),
          has_provider_invoice: Boolean(provInv),
          has_klinik_invoice: Boolean(klinikInv),
          has_balanced_ledger: Boolean(journal?.is_balanced),
          has_settlement_or_payout: Boolean(stl || alloc.is_historical_migration),
        },
      };

      // Filtering
      if (filters.date_from && row.created_at.slice(0, 10) < filters.date_from) continue;
      if (filters.date_to && row.created_at.slice(0, 10) > filters.date_to) continue;
      if (filters.provider_id && filters.provider_id !== 'all' && row.facility_id !== filters.provider_id) continue;
      if (filters.facility_type && filters.facility_type !== 'all' && row.facility_type !== filters.facility_type) continue;
      if (filters.service_category && filters.service_category !== 'all' && row.service_category !== filters.service_category) continue;
      if (filters.payment_method && filters.payment_method !== 'all' && row.payment_method !== filters.payment_method) continue;
      if (filters.etims_status && filters.etims_status !== 'all') {
        if (provInv?.status !== filters.etims_status && klinikInv?.status !== filters.etims_status) continue;
      }
      if (filters.vat_category && filters.vat_category !== 'all') {
        if (provInv?.vat_classification !== filters.vat_category && klinikInv?.vat_classification !== filters.vat_category) continue;
      }
      if (filters.payment_status && filters.payment_status !== 'all' && alloc.payment_status !== filters.payment_status) continue;
      if (filters.reconciliation_status && filters.reconciliation_status !== 'all' && row.reconciliation_status !== filters.reconciliation_status) continue;
      if (filters.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        const hay = `${row.booking_reference} ${row.patient_name} ${row.facility_name} ${row.mpesa_reference} ${row.receipt_number || ''} ${row.provider_invoice_number || ''} ${row.klinik_invoice_number || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      rows.push(row);
    }

    return rows;
  }

  static getDashboardSummary(filters: MarketplaceFilterParams = {}) {
    const db = ensureMarketplaceCollections();
    const finDb = ensureFinanceCollections();
    const trace = this.buildEightPointTrace(filters);

    const totalCollectedCents = trace.reduce((s, r) => s + toCents(r.total_collected_kes), 0);
    const provPayableCents = trace.reduce((s, r) => s + toCents(r.provider_payable_kes), 0);
    const klinikGrossCents = trace.reduce((s, r) => s + toCents(r.platform_fee_gross_kes), 0);
    const klinikExVatCents = trace.reduce((s, r) => s + toCents(r.platform_fee_ex_vat_kes), 0);
    const klinikVatCents = trace.reduce((s, r) => s + toCents(r.platform_output_vat_kes), 0);

    const filteredFacilityIds = new Set(trace.map((r) => r.facility_id));
    const refunds = db.splitRefunds!.filter((rf) =>
      filters.provider_id && filters.provider_id !== 'all'
        ? rf.facility_id === filters.provider_id
        : trace.length === db.sellerAllocations!.length || filteredFacilityIds.has(rf.facility_id)
    );
    const refundsCents = refunds.reduce((s, r) => s + toCents(r.total_refund_kes), 0);

    const paidPayoutsCents = (finDb.withdrawalRequests || [])
      .filter((w) => w.owner_type === 'facility' && w.status === 'paid')
      .filter((w) => !filters.provider_id || filters.provider_id === 'all' || w.owner_id === filters.provider_id)
      .reduce((s, w) => s + toCents(w.requested_amount_kes), 0);

    const invoices = db.sellerTaxInvoices!.filter(
      (i) => !filters.provider_id || filters.provider_id === 'all' || i.seller_id === filters.provider_id
    );
    const pendingEtimsCount = invoices.filter((i) =>
      ['PENDING_ETIMS_ISSUANCE', 'PENDING_MANUAL_UPLOAD', 'MANUAL_UPLOADED_PENDING_VERIFICATION', 'FAILED'].includes(
        i.status
      )
    ).length;

    return {
      kpis: {
        total_collections_kes: fromCents(totalCollectedCents),
        total_provider_collections_kes: fromCents(provPayableCents),
        klinik_gross_platform_fees_kes: fromCents(klinikGrossCents),
        klinik_platform_revenue_ex_vat_kes: fromCents(klinikExVatCents),
        klinik_output_vat_payable_kes: fromCents(klinikVatCents),
        provider_payables_outstanding_kes: fromCents(Math.max(0, provPayableCents - paidPayoutsCents)),
        provider_payouts_completed_kes: fromCents(paidPayoutsCents),
        refunds_and_credit_notes_kes: fromCents(refundsCents),
        pending_etims_invoices_count: pendingEtimsCount,
        reconciliation_exceptions_count:
          trace.filter((r) => r.reconciliation_status === 'Unreconciled').length +
          (db.reconciliationExceptions || []).filter((e) => e.status === 'OPEN').length,
        total_shortfall_kes: fromCents(trace.reduce((s, r) => s + toCents(r.shortfall_kes || 0), 0)),
        total_transactions_count: trace.length,
      },
      reconciliation_exceptions: db.reconciliationExceptions || [],
      trace,
    };
  }

  static exportReport(params: {
    report_type:
      | 'transaction_split'
      | 'klinik_revenue_vat'
      | 'provider_payables'
      | 'provider_etims_status'
      | 'refund_credit_notes';
    format: 'csv' | 'excel' | 'pdf';
    filters?: MarketplaceFilterParams;
  }): { content: string | Buffer; contentType: string; filename: string } {
    const db = ensureMarketplaceCollections();
    const { kpis, trace } = this.getDashboardSummary(params.filters || {});
    let title = 'AfyaConnect Financial Report';
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (params.report_type === 'transaction_split') {
      title = 'Report A: Marketplace Transaction Split Report';
      headers = [
        'Booking Ref',
        'Date',
        'Patient',
        'Provider',
        'M-Pesa Ref',
        'Total Paid KES',
        'Provider Payable KES',
        'Platform Fee KES',
        'Receipt No',
        'Recon Status',
      ];
      rows = trace.map((r) => [
        r.booking_reference,
        r.created_at.slice(0, 10),
        r.patient_name,
        r.facility_name,
        r.mpesa_reference,
        r.total_collected_kes,
        r.provider_payable_kes,
        r.platform_fee_gross_kes,
        r.receipt_number || 'Pending',
        r.reconciliation_status,
      ]);
    } else if (params.report_type === 'klinik_revenue_vat') {
      title = 'Report B: Klinik Revenue & Platform Output VAT Report';
      headers = [
        'Booking Ref',
        'Date',
        'Klinik Invoice No',
        'eTIMS Status',
        'Fee Gross KES',
        'Revenue Ex-VAT KES',
        'Output VAT KES',
        'M-Pesa Ref',
      ];
      rows = trace.map((r) => [
        r.booking_reference,
        r.created_at.slice(0, 10),
        r.klinik_invoice_number || 'Pending eTIMS Issuance',
        r.klinik_invoice_status || 'PENDING_ETIMS_ISSUANCE',
        r.platform_fee_gross_kes,
        r.platform_fee_ex_vat_kes,
        r.platform_output_vat_kes,
        r.mpesa_reference,
      ]);
    } else if (params.report_type === 'provider_payables') {
      title = 'Report C: Provider Payables & Settlement Report';
      headers = [
        'Provider',
        'Facility Type',
        'Booking Ref',
        'Payable KES',
        'Settlement Status',
        'Payout Status',
        'Receipt No',
      ];
      rows = trace.map((r) => [
        r.facility_name,
        r.facility_type,
        r.booking_reference,
        r.provider_payable_kes,
        r.settlement_status || 'N/A',
        r.payout_status,
        r.receipt_number || 'N/A',
      ]);
    } else if (params.report_type === 'provider_etims_status') {
      title = 'Report D: Provider Tax Invoices Issued & Pending Report';
      headers = [
        'Provider Legal Name',
        'KRA PIN',
        'VAT Class',
        'Booking Ref',
        'Invoice Number',
        'Control Unit',
        'Status',
        'Total KES',
      ];
      rows = db.sellerTaxInvoices!
        .filter((i) => i.issuer_type === 'provider')
        .filter((i) => !params.filters?.provider_id || params.filters.provider_id === 'all' || i.seller_id === params.filters.provider_id)
        .map((i) => [
          i.seller_legal_name,
          i.seller_kra_pin || 'Pending',
          i.vat_classification,
          i.booking_reference,
          i.invoice_number || 'Pending eTIMS Issuance',
          i.etims_control_unit_number || 'Pending',
          i.status,
          i.total_kes,
        ]);
    } else {
      title = 'Report E: Refund & Tax Credit Note Audit Report';
      headers = [
        'Refund Ref',
        'Type',
        'Booking Ref',
        'Seller Refunded',
        'Provider Refund KES',
        'Platform Refund KES',
        'Provider CN',
        'Klinik CN',
        'Officer',
      ];
      rows = db.splitRefunds!
        .filter((rf) => !params.filters?.provider_id || params.filters.provider_id === 'all' || rf.facility_id === params.filters.provider_id)
        .map((rf) => [
          rf.refund_reference,
          rf.refund_type,
          rf.original_booking_reference,
          rf.refunded_seller,
          rf.provider_refund_kes,
          rf.platform_refund_gross_kes,
          rf.provider_credit_note_number || '-',
          rf.klinik_credit_note_number || '-',
          rf.approval_officer_name,
        ]);
    }

    const slug = params.report_type;
    if (params.format === 'csv') {
      return {
        content: toCsv(headers, rows),
        contentType: 'text/csv; charset=utf-8',
        filename: `afyaconnect-${slug}-${new Date().toISOString().slice(0, 10)}.csv`,
      };
    }
    if (params.format === 'excel') {
      return {
        content: toSpreadsheetMl(title, headers, rows),
        contentType: 'application/vnd.ms-excel; charset=utf-8',
        filename: `afyaconnect-${slug}-${new Date().toISOString().slice(0, 10)}.xls`,
      };
    }

    const pdfBuf = generateFinancialReportPdfBuffer(
      title,
      `Transactions: ${kpis.total_transactions_count} | Total Collected: KES ${kpis.total_collections_kes.toFixed(2)}`,
      [
        { label: 'Total Collected', value: `KES ${kpis.total_collections_kes.toFixed(2)}` },
        { label: 'Provider Payables', value: `KES ${kpis.total_provider_collections_kes.toFixed(2)}` },
        { label: 'Klinik Ex-VAT Rev', value: `KES ${kpis.klinik_platform_revenue_ex_vat_kes.toFixed(2)}` },
        { label: 'Klinik Output VAT', value: `KES ${kpis.klinik_output_vat_payable_kes.toFixed(2)}` },
        { label: 'Refunds / CNs', value: `KES ${kpis.refunds_and_credit_notes_kes.toFixed(2)}` },
        { label: 'Pending eTIMS', value: String(kpis.pending_etims_invoices_count) },
      ],
      headers,
      rows.map((r) => r.map(String))
    );
    return {
      content: pdfBuf,
      contentType: 'application/pdf',
      filename: `afyaconnect-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`,
    };
  }

  /**
   * Authorised historical backfill script: creates non-mutating split/receipt references
   * for legacy verified consultations WITHOUT modifying existing historical balances or fabricating eTIMS invoices.
   */
  static runAuthorizedHistoricalBackfill(actor: { id: string; name: string; role: string }) {
    const db = ensureMarketplaceCollections();
    const migrated: string[] = [];

    for (const appt of db.consultationAppointments || []) {
      if (!['paid', 'verified'].includes(appt.payment_status)) continue;
      if (db.sellerAllocations!.some((a) => a.booking_id === appt.id)) continue;

      const grossKes = Number(appt.fee_kes || appt.gross_fee_kes || 0);
      if (grossKes <= 0) continue;

      const medKes = Number(appt.medical_service_fee_kes || grossKes);
      const platKes = Number(appt.platform_fee_kes || 0);
      const fac = db.pharmacies.find((p) => p.id === appt.facility_id);

      const { allocation } = SellerAllocationService.createAllocation({
        source_payment_id: appt.payment_submission_id || appt.id,
        booking_id: appt.id,
        booking_reference: appt.appointment_number,
        source_type: 'consultation_appointment',
        facility_id: appt.facility_id,
        facility_name: appt.facility_name,
        facility_type: fac?.facility_type || 'professional_centre',
        service_category: appt.professional_category || 'Consultation',
        patient_id: appt.customer_id,
        patient_name: appt.customer_name,
        patient_phone: appt.customer_phone,
        patient_email: appt.customer_email,
        payment_method: appt.payment_method || 'M-Pesa',
        mpesa_transaction_code: appt.payment_reference || `LEGACY-${appt.appointment_number}`,
        medical_service_amount_kes: medKes,
        split_override: {
          medical_service_gross_kes: medKes,
          medical_service_ex_vat_kes: medKes,
          provider_vat_kes: 0,
          provider_payable_kes: medKes,
          platform_fee_gross_kes: platKes,
          platform_fee_ex_vat_kes: platKes,
          platform_output_vat_kes: 0,
          total_patient_payable_kes: grossKes,
        },
      });
      allocation.is_historical_migration = true;

      const provInv = ProviderInvoiceService.createDraftInvoice({
        allocation,
        receipt_id: '',
        receipt_number: appt.payment_receipt_number || `AFC-HIST-${appt.appointment_number}`,
        service_description: appt.service_name || 'Medical Consultation',
      });
      const klinikInv = KlinikInvoiceService.createDraftInvoice({
        allocation,
        receipt_id: '',
        receipt_number: appt.payment_receipt_number || `AFC-HIST-${appt.appointment_number}`,
      });
      const receipt = BookingReceiptService.createOrGetReceipt({
        allocation,
        service_description: appt.service_name || 'Medical Consultation',
        appointment_datetime_label: `${appt.scheduled_date} ${appt.scheduled_time}`,
        provider_tax_invoice_id: provInv.id,
        klinik_tax_invoice_id: klinikInv.id,
        receipt_number_override: appt.payment_receipt_number,
      });
      provInv.receipt_id = receipt.id;
      provInv.receipt_number = receipt.receipt_number;
      klinikInv.receipt_id = receipt.id;
      klinikInv.receipt_number = receipt.receipt_number;

      appt.booking_receipt_id = receipt.id;
      appt.booking_receipt_number = receipt.receipt_number;
      appt.provider_tax_invoice_id = provInv.id;
      appt.klinik_tax_invoice_id = klinikInv.id;
      appt.seller_allocation_id = allocation.id;
      migrated.push(appt.appointment_number);
    }

    storageManager.saveImmediate();
    return {
      migrated_count: migrated.length,
      migrated_booking_references: migrated,
      note: `Historical backfill completed by ${actor.name}. Existing historical accounting balances remain strictly untouched and zero eTIMS invoices were fabricated.`,
    };
  }
}
