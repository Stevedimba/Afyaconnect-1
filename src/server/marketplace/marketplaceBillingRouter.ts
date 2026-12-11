import express, { Request, Response } from 'express';
import { UserSession } from '../../types/index.ts';
import { centreRbacEngine, isProfessionalCentreFacility } from '../rbac/CentreRbacEngine.ts';
import { isCentreStaffRole } from '../../data/defaultCentreRbac.ts';
import { storageManager } from '../storage.ts';
import { getCurrentFacility } from '../getCurrentFacility.ts';
import { BookingReceiptService } from './BookingReceiptService.ts';
import {
  ETIMSIntegrationService,
  ensureMarketplaceCollections,
  getOrInitKlinikTaxConfig,
  getProviderTaxProfile,
  reviewProviderTaxProfile,
  updateKlinikTaxConfig,
  upsertProviderTaxProfile,
} from './ETIMSIntegrationService.ts';
import {
  FinancialReconciliationService,
  MarketplaceFilterParams,
} from './FinancialReconciliationService.ts';
import { FinancialLedgerService, ensureGLAccounts } from './FinancialLedgerService.ts';
import { ProviderInvoiceService } from './ProviderInvoiceService.ts';
import { ProviderSettlementService } from './ProviderSettlementService.ts';
import { RefundAndCreditNoteService } from './RefundAndCreditNoteService.ts';
import { SplitBillingService } from './SplitBillingService.ts';
import {
  generateConsolidatedReceiptPdfBuffer,
  generateCreditNotePdfBuffer,
  generateSellerTaxInvoicePdfBuffer,
  redactKlinikTaxConfig,
  redactProviderTaxProfile,
} from './cryptoTaxUtils.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const marketplaceBillingRouter = express.Router();

function resolveActor(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const uid = req.headers['x-user-id'] as string | undefined;
  const auth = req.headers['authorization'] as string | undefined;
  const db = storageManager.getState();
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const u = db.users.find((x) => token.includes(x.id) || (x as any).session_token === token);
    if (u) return u;
  }
  if (uid) {
    const u = db.users.find((x) => x.id === uid);
    if (u) return u;
  }
  return undefined;
}

function isFinanceAdmin(user?: UserSession): boolean {
  return Boolean(user && ['superadmin', 'finance_officer'].includes(user.role));
}

function isSuperAdminOnly(user?: UserSession): boolean {
  return Boolean(user && user.role === 'superadmin');
}

function canAccessFacilityFinance(
  user: UserSession | undefined,
  facilityId: string,
  action: 'READ' | 'CREATE' | 'UPDATE' = 'READ'
): boolean {
  if (!user) return false;
  if (user.status && user.status !== 'active') return false;
  if (isFinanceAdmin(user)) return true;
  if (user.pharmacy_id !== facilityId) return false;

  const db = storageManager.getState();
  const fac = db.pharmacies.find((p) => p.id === facilityId);
  if (isProfessionalCentreFacility(fac) || isCentreStaffRole(user.role)) {
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: action === 'READ' ? 'billing' : 'payments',
      action,
    });
    return auth.allowed;
  }
  return user.role === 'admin' && user.pharmacy_id === facilityId;
}

function parseFiltersFromQuery(q: Request['query']): MarketplaceFilterParams {
  return {
    date_from: typeof q.date_from === 'string' ? q.date_from : undefined,
    date_to: typeof q.date_to === 'string' ? q.date_to : undefined,
    provider_id: typeof q.provider_id === 'string' ? q.provider_id : undefined,
    facility_type: typeof q.facility_type === 'string' ? q.facility_type : undefined,
    service_category: typeof q.service_category === 'string' ? q.service_category : undefined,
    payment_method: typeof q.payment_method === 'string' ? q.payment_method : undefined,
    etims_status: typeof q.etims_status === 'string' ? q.etims_status : undefined,
    vat_category: typeof q.vat_category === 'string' ? q.vat_category : undefined,
    payment_status: typeof q.payment_status === 'string' ? q.payment_status : undefined,
    reconciliation_status: typeof q.reconciliation_status === 'string' ? q.reconciliation_status : undefined,
    search: typeof q.search === 'string' ? q.search : undefined,
  };
}

// =============================================================================
// 1. LIVE CHECKOUT SPLIT QUOTE (PUBLIC / PATIENT / RECEPTION)
// =============================================================================
marketplaceBillingRouter.get('/api/marketplace/split-quote', (req: AuthedReq, res: Response) => {
  const facilityId = String(req.query.facility_id || '').trim();
  const medicalAmount = Number(req.query.medical_service_amount_kes || 0);
  if (!facilityId || !Number.isFinite(medicalAmount) || medicalAmount < 0) {
    return res.status(400).json({ error: 'facility_id and valid medical_service_amount_kes are required.' });
  }
  const db = ensureMarketplaceCollections();
  const fac = db.pharmacies.find((p) => p.id === facilityId);
  const provProfile = getProviderTaxProfile(facilityId);
  const klinikCfg = getOrInitKlinikTaxConfig();

  const quote = SplitBillingService.computeSplitQuote({
    facility_id: facilityId,
    medical_service_amount_kes: medicalAmount,
    service_category: typeof req.query.service_category === 'string' ? req.query.service_category : undefined,
  });

  res.json({
    quote,
    sellers: {
      provider: {
        id: facilityId,
        legal_name: provProfile?.legal_business_name || fac?.name || 'Healthcare Provider',
        trading_name: provProfile?.trading_name || fac?.name || 'Healthcare Provider',
        vat_classification: quote.provider_vat_code,
      },
      platform: {
        id: 'klinik',
        legal_name: klinikCfg.legal_name,
        brand_name: klinikCfg.marketplace_brand,
        vat_classification: quote.platform_vat_code,
      },
    },
  });
});

// =============================================================================
// 2. THREE-LAYER DOCUMENTS (PATIENT / PROVIDER / SUPERADMIN WITH STRICT RBAC)
// =============================================================================
marketplaceBillingRouter.get('/api/marketplace/receipts', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureMarketplaceCollections();
  let list = db.bookingReceipts!.slice();

  if (isFinanceAdmin(user)) {
    // Full visibility
  } else if (user.role === 'patient') {
    list = list.filter((r) => r.patient_id === user.id);
  } else if (user.pharmacy_id) {
    list = list.filter((r) => r.provider_id === user.pharmacy_id);
  } else {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const enriched = list.map((r) => {
    const bundle = BookingReceiptService.getReceiptWithLiveInvoices(r.id);
    return {
      ...r,
      provider_invoice_reference: bundle?.provider_invoice_reference,
      klinik_invoice_reference: bundle?.klinik_invoice_reference,
    };
  });

  res.json({ receipts: enriched });
});

marketplaceBillingRouter.get('/api/marketplace/receipts/:receiptOrBookingId', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const bundle = BookingReceiptService.getReceiptWithLiveInvoices(req.params.receiptOrBookingId);
  if (!bundle) return res.status(404).json({ error: 'Consolidated booking receipt not found.' });

  const { receipt } = bundle;
  const allowed =
    isFinanceAdmin(user) ||
    (user.role === 'patient' && receipt.patient_id === user.id) ||
    (user.pharmacy_id && receipt.provider_id === user.pharmacy_id);

  if (!allowed) {
    return res.status(403).json({ error: 'Forbidden: Cross-tenant receipt access denied.' });
  }

  res.json(bundle);
});

marketplaceBillingRouter.get('/api/marketplace/receipts/:receiptOrBookingId/pdf', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const bundle = BookingReceiptService.getReceiptWithLiveInvoices(req.params.receiptOrBookingId);
  if (!bundle) return res.status(404).json({ error: 'Receipt not found.' });

  const { receipt, provider_invoice, klinik_invoice } = bundle;
  const allowed =
    isFinanceAdmin(user) ||
    (user.role === 'patient' && receipt.patient_id === user.id) ||
    (user.pharmacy_id && receipt.provider_id === user.pharmacy_id);

  if (!allowed) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const pdfBuffer = generateConsolidatedReceiptPdfBuffer(
    receipt,
    provider_invoice || undefined,
    klinik_invoice || undefined
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${receipt.receipt_number}.pdf"`);
  res.send(pdfBuffer);
});

marketplaceBillingRouter.get('/api/marketplace/tax-invoices/:invoiceId', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureMarketplaceCollections();
  const inv = db.sellerTaxInvoices!.find((i) => i.id === req.params.invoiceId);
  if (!inv) return res.status(404).json({ error: 'Tax invoice not found.' });

  const receipt = db.bookingReceipts!.find((r) => r.id === inv.receipt_id);
  const allowed =
    isFinanceAdmin(user) ||
    (user.role === 'patient' && receipt?.patient_id === user.id) ||
    (inv.issuer_type === 'provider' && user.pharmacy_id === inv.seller_id);

  if (!allowed) {
    return res.status(403).json({ error: 'Forbidden: Cross-tenant tax invoice access denied.' });
  }

  res.json({ invoice: inv });
});

marketplaceBillingRouter.get('/api/marketplace/tax-invoices/:invoiceId/pdf', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureMarketplaceCollections();
  const inv = db.sellerTaxInvoices!.find((i) => i.id === req.params.invoiceId);
  if (!inv) return res.status(404).json({ error: 'Tax invoice not found.' });

  const receipt = db.bookingReceipts!.find((r) => r.id === inv.receipt_id);
  const allowed =
    isFinanceAdmin(user) ||
    (user.role === 'patient' && receipt?.patient_id === user.id) ||
    (inv.issuer_type === 'provider' && user.pharmacy_id === inv.seller_id);

  if (!allowed) {
    return res.status(403).json({ error: 'Forbidden: Cross-tenant tax invoice PDF access denied.' });
  }

  const pdfBuffer = generateSellerTaxInvoicePdfBuffer(inv);
  const fname = inv.invoice_number || `${inv.issuer_type}-pending-${inv.booking_reference}`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fname}.pdf"`);
  res.send(pdfBuffer);
});

// Explicit immutability enforcement for issued invoices (Acceptance Test 9)
marketplaceBillingRouter.put('/api/marketplace/tax-invoices/:invoiceId', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  try {
    ProviderInvoiceService.assertMutableOrReject(req.params.invoiceId);
    return res.status(403).json({
      error: 'Direct invoice edits are prohibited. Use verified eTIMS acknowledgement or Credit Notes.',
    });
  } catch (err: any) {
    return res.status(403).json({ error: err.message, code: 'IMMUTABLE_TAX_INVOICE' });
  }
});

marketplaceBillingRouter.delete('/api/marketplace/tax-invoices/:invoiceId', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  try {
    ProviderInvoiceService.assertMutableOrReject(req.params.invoiceId);
    return res.status(403).json({ error: 'Tax invoices cannot be deleted. Issue a formal Tax Credit Note instead.' });
  } catch (err: any) {
    return res.status(403).json({ error: err.message, code: 'IMMUTABLE_TAX_INVOICE' });
  }
});

// =============================================================================
// 3. HEALTHCARE PROVIDER FINANCE, TAX PROFILE & OWN INVOICES (TENANT ISOLATED)
// =============================================================================
marketplaceBillingRouter.get('/api/marketplace/provider/:facilityId/overview', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'READ',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Forbidden: Cross-facility tax & finance access denied.' });
    }
    const facilityId = resolved.facility.id;

    const db = ensureMarketplaceCollections();
    const profile = getProviderTaxProfile(facilityId);
    const walletMetrics = ProviderSettlementService.getProviderWalletMetrics(facilityId);
    const providerInvoices = db.sellerTaxInvoices!.filter(
      (i) => i.issuer_type === 'provider' && i.seller_id === facilityId
    );
    const allocations = db.sellerAllocations!.filter((a) => a.facility_id === facilityId);
    const refunds = db.splitRefunds!.filter((r) => r.facility_id === facilityId);
    const creditNotes = db.taxCreditNotes!.filter(
      (c) => c.seller_type === 'provider' && c.seller_id === facilityId
    );
    const transmissions = db.etimsTransmissions!.filter(
      (t) => t.issuer_type === 'provider' && t.seller_id === facilityId
    );

    res.json({
      facility_id: facilityId,
      tax_profile: profile ? redactProviderTaxProfile(profile) : null,
      wallet_metrics: walletMetrics,
      invoices: providerInvoices,
      allocations,
      refunds,
      credit_notes: creditNotes,
      transmissions,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load provider overview.' });
  }
});

marketplaceBillingRouter.put('/api/marketplace/provider/:facilityId/tax-profile', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'UPDATE',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Forbidden: Cannot update tax profile for another provider.' });
    }
    const facilityId = resolved.facility.id;
    const saved = upsertProviderTaxProfile(
      facilityId,
      req.body || {},
      { id: user!.id, name: user!.name, role: user!.role },
      false
    );
    res.json({ success: true, tax_profile: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.post(
  '/api/marketplace/provider/:facilityId/tax-invoices/:invoiceId/manual-upload',
  async (req: AuthedReq, res: Response) => {
    try {
      const user = resolveActor(req);
      const resolved = await getCurrentFacility({
        req,
        user,
        facilityId: req.params.facilityId,
        action: 'CREATE',
      });
      if (!resolved.authorized || !resolved.facility) {
        return res.status(resolved.statusCode).json({ error: resolved.error || 'Forbidden.' });
      }
      const facilityId = resolved.facility.id;
      const { invoiceId } = req.params;
      const { external_invoice_number, control_unit_number, qr_payload, file_url, file_name } = req.body || {};
      const inv = ETIMSIntegrationService.submitManualProviderInvoiceUpload({
        invoice_id: invoiceId,
        facility_id: facilityId,
        external_invoice_number,
        control_unit_number,
        qr_payload,
        file_url: file_url || 'uploaded://manual-tax-invoice',
        file_name: file_name || 'provider-tax-invoice.pdf',
        actor: { id: user!.id, name: user!.name, role: user!.role },
      });
      res.json({ success: true, invoice: inv });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

marketplaceBillingRouter.post(
  '/api/marketplace/provider/:facilityId/tax-invoices/:invoiceId/retry-etims',
  async (req: AuthedReq, res: Response) => {
    try {
      const user = resolveActor(req);
      const resolved = await getCurrentFacility({
        req,
        user,
        facilityId: req.params.facilityId,
        action: 'UPDATE',
      });
      if (!resolved.authorized || !resolved.facility) {
        return res.status(resolved.statusCode).json({ error: resolved.error || 'Forbidden.' });
      }
      const facilityId = resolved.facility.id;
      const { invoiceId } = req.params;
      const db = ensureMarketplaceCollections();
      const inv = db.sellerTaxInvoices!.find((i) => i.id === invoiceId);
      if (!inv || inv.issuer_type !== 'provider' || inv.seller_id !== facilityId) {
        return res.status(404).json({ error: 'Provider tax invoice not found for this facility.' });
      }
      const result = await ETIMSIntegrationService.submitInvoiceToEtims(invoiceId, {
        id: user!.id,
        name: user!.name,
        role: user!.role,
      });
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

marketplaceBillingRouter.get('/api/marketplace/provider/:facilityId/reports/export', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'READ',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Forbidden.' });
    }
    const facilityId = resolved.facility.id;
    const reportType = (req.query.report_type as any) || 'provider_payables';
    if (!['transaction_split', 'provider_payables', 'provider_etims_status', 'refund_credit_notes'].includes(reportType)) {
      return res.status(403).json({ error: 'Providers may not export platform-wide Klinik tax reports.' });
    }
    const format = (req.query.format as any) === 'excel' ? 'excel' : (req.query.format as any) === 'pdf' ? 'pdf' : 'csv';
    const filters = { ...parseFiltersFromQuery(req.query), provider_id: facilityId };
    const out = FinancialReconciliationService.exportReport({ report_type: reportType, format, filters });
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.send(out.content);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Export failed.' });
  }
});

// =============================================================================
// 4. SUPERADMIN & FINANCE OFFICER MARKETPLACE FINANCE SUITE
// =============================================================================
marketplaceBillingRouter.get('/api/marketplace/superadmin/overview', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: SuperAdmin or Finance Officer clearance required.' });
  }

  const db = ensureMarketplaceCollections();
  ensureGLAccounts();
  const filters = parseFiltersFromQuery(req.query);
  const summary = FinancialReconciliationService.getDashboardSummary(filters);
  const klinikConfig = redactKlinikTaxConfig(getOrInitKlinikTaxConfig());
  const providerProfiles = db.providerTaxProfiles!.map(redactProviderTaxProfile);

  res.json({
    ...summary,
    klinik_tax_config: klinikConfig,
    provider_tax_profiles: providerProfiles,
    tax_invoices: db.sellerTaxInvoices!,
    etims_transmissions: db.etimsTransmissions!.slice(0, 120),
    gl_accounts: db.glAccounts!,
    gl_trial_balances: FinancialLedgerService.getAccountTrialBalances(
      filters.provider_id && filters.provider_id !== 'all' ? filters.provider_id : undefined
    ),
    gl_journal_entries: db.glJournalEntries!.slice(0, 150),
    split_refunds: db.splitRefunds!,
    tax_credit_notes: db.taxCreditNotes!,
    tax_profile_audit_logs: db.taxProfileAuditLogs!.slice(0, 100),
  });
});

marketplaceBillingRouter.put('/api/marketplace/superadmin/klinik-tax-config', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isSuperAdminOnly(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin may modify Klinik Telehealth Ltd tax & eTIMS configuration.' });
  }
  try {
    const updated = updateKlinikTaxConfig(req.body || {}, {
      id: user!.id,
      name: user!.name,
      role: user!.role,
    });
    res.json({ success: true, klinik_tax_config: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.put('/api/marketplace/superadmin/provider-tax-profiles/:facilityId', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  try {
    const saved = upsertProviderTaxProfile(
      req.params.facilityId,
      req.body || {},
      { id: user!.id, name: user!.name, role: user!.role },
      Boolean(req.body?.auto_approve)
    );
    res.json({ success: true, tax_profile: saved });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.post('/api/marketplace/superadmin/provider-tax-profiles/:facilityId/review', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isSuperAdminOnly(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin may approve, reject, or suspend provider tax compliance profiles.' });
  }
  const { decision, etims_integration_status, rejection_reason } = req.body || {};
  if (!['approve', 'reject', 'suspend'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be approve, reject, or suspend.' });
  }
  try {
    const reviewed = reviewProviderTaxProfile({
      facility_id: req.params.facilityId,
      decision,
      etims_integration_status,
      rejection_reason,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.json({ success: true, tax_profile: reviewed });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.post('/api/marketplace/superadmin/etims/retry/:invoiceId', async (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  try {
    const result = await ETIMSIntegrationService.submitInvoiceToEtims(req.params.invoiceId, {
      id: user!.id,
      name: user!.name,
      role: user!.role,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.post('/api/marketplace/superadmin/etims/verify-manual/:invoiceId', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isSuperAdminOnly(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin may verify manually uploaded tax invoices.' });
  }
  const { approve = true, notes } = req.body || {};
  try {
    const inv = ETIMSIntegrationService.verifyManualProviderInvoiceUpload({
      invoice_id: req.params.invoiceId,
      approve: Boolean(approve),
      notes,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.json({ success: true, invoice: inv });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.post('/api/marketplace/superadmin/refunds', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: Finance Officer or SuperAdmin clearance required for split refunds.' });
  }
  const {
    booking_id,
    refund_type,
    provider_refund_kes,
    platform_refund_kes,
    refund_reason,
    refund_transaction_reference,
  } = req.body || {};
  if (!booking_id || !refund_type || !refund_reason) {
    return res.status(400).json({ error: 'booking_id, refund_type, and refund_reason are required.' });
  }
  try {
    const result = RefundAndCreditNoteService.executeSplitRefund({
      booking_id,
      refund_type,
      provider_refund_kes: provider_refund_kes !== undefined ? Number(provider_refund_kes) : undefined,
      platform_refund_kes: platform_refund_kes !== undefined ? Number(platform_refund_kes) : undefined,
      refund_reason,
      refund_transaction_reference,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.status(201).json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.get('/api/marketplace/credit-notes/:creditNoteId/pdf', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureMarketplaceCollections();
  const cn = db.taxCreditNotes!.find((c) => c.id === req.params.creditNoteId);
  if (!cn) return res.status(404).json({ error: 'Credit note not found.' });

  const receipt = db.bookingReceipts!.find((r) => r.booking_id === cn.booking_id);
  const allowed =
    isFinanceAdmin(user) ||
    (user.role === 'patient' && receipt?.patient_id === user.id) ||
    (cn.seller_type === 'provider' && user.pharmacy_id === cn.seller_id);

  if (!allowed) return res.status(403).json({ error: 'Forbidden.' });

  const pdfBuffer = generateCreditNotePdfBuffer(cn);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${cn.credit_note_number}.pdf"`);
  res.send(pdfBuffer);
});

marketplaceBillingRouter.post('/api/marketplace/superadmin/ledger/expense', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const { expense_account_code, clearing_account_code = '1020', amount_kes, description, facility_id, reference } = req.body || {};
  if (!['5010', '5020', '5030', '5040'].includes(expense_account_code) || !Number(amount_kes) || !description) {
    return res.status(400).json({ error: 'Valid expense_account_code (5010..5040), amount_kes, and description required.' });
  }
  try {
    const entry = FinancialLedgerService.postBalancedJournal({
      source_type: expense_account_code === '5010' ? 'gateway_charge' : 'sms_notification_charge',
      source_id: `EXP-${Date.now()}`,
      facility_id,
      mpesa_reference: reference,
      description: String(description).trim(),
      lines: [
        { account_code: expense_account_code, debit_kes: Number(amount_kes), credit_kes: 0, narration: description },
        { account_code: clearing_account_code, debit_kes: 0, credit_kes: Number(amount_kes), narration: `Settled via ${clearing_account_code}` },
      ],
      actor: { id: user!.id, name: user!.name },
    });
    res.status(201).json({ success: true, journal_entry: entry });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

marketplaceBillingRouter.get('/api/marketplace/superadmin/reports/export', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });

  const reportType = (req.query.report_type as any) || 'transaction_split';
  const format = (req.query.format as any) === 'excel' ? 'excel' : (req.query.format as any) === 'pdf' ? 'pdf' : 'csv';
  const filters = parseFiltersFromQuery(req.query);
  const out = FinancialReconciliationService.exportReport({ report_type: reportType, format, filters });
  res.setHeader('Content-Type', out.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
  res.send(out.content);
});

marketplaceBillingRouter.post('/api/marketplace/superadmin/migration/backfill-historical', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isSuperAdminOnly(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin may authorize historical backfill migration.' });
  }
  const result = FinancialReconciliationService.runAuthorizedHistoricalBackfill({
    id: user!.id,
    name: user!.name,
    role: user!.role,
  });
  res.json({ success: true, ...result });
});
