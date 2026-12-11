import express, { Request, Response } from 'express';
import { UserSession } from '../types';
import { storageManager } from './storage.ts';
import {
  activateFacilityPnd,
  appendFinanceAudit,
  attemptAutomaticDebtRecovery,
  confirmWithdrawalPayout,
  createPaymentDestination,
  createWithdrawalBatch,
  ensureFinanceCollections,
  evaluateFacilityPndState,
  fromCents,
  generateBatchCsv,
  generateFacilityPlatformInvoice,
  getActivePndRestrictions,
  getCurrentFinanceSettings,
  getFacilityPndErrorPayload,
  getGlobalWalletConsolidatedSummary,
  getOrCreateWallet,
  getOrInitFacilityBillingProfile,
  getOrInitFacilityCreditAccount,
  liftFacilityPnd,
  openFinancialDispute,
  recalculateFacilityCreditAccount,
  resolveFinancialDispute,
  reviewWithdrawalRequest,
  runFinancialReconciliation,
  runSettlementReleaseProcessor,
  submitFacilityInvoicePayment,
  submitWithdrawalRequest,
  syncAllEntityWallets,
  toCents,
  updateFacilityBillingProfile,
  updateFinanceSettings,
  verifyFacilityInvoicePayment,
} from './financeEngine.ts';
import { centreRbacEngine, isProfessionalCentreFacility } from './rbac/CentreRbacEngine.ts';
import { isCentreStaffRole } from '../data/defaultCentreRbac.ts';
import { FinancialLedgerService } from './marketplace/FinancialLedgerService.ts';
import { assertFacilityHasActiveDPA } from './compliance/ProviderDPAService.ts';
import { calculateAgeYears } from './compliance/PatientPrivacyService.ts';
import { getCurrentFacility } from './getCurrentFacility.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const financeRouter = express.Router();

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

function isFacilityAdmin(
  user: UserSession | undefined,
  facilityId: string,
  action: 'READ' | 'CREATE' | 'UPDATE' = 'READ'
): boolean {
  if (!user) return false;
  if (user.status && user.status !== 'active') return false;
  if (isFinanceAdmin(user)) return true;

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

  if (user.role === 'admin' && user.pharmacy_id === facilityId) return true;
  return false;
}

function resolveRiderId(user: UserSession): string {
  const db = storageManager.getState();
  const courier = (db.courierProfiles || []).find(
    (c) =>
      c.user_id === user.id ||
      c.id === user.employee_id ||
      c.courier_id_code === user.employee_id ||
      (user.email && c.email?.toLowerCase() === user.email.toLowerCase()) ||
      (user.phone && c.phone && c.phone.replace(/\D/g, '').slice(-9) === user.phone.replace(/\D/g, '').slice(-9))
  );
  return courier ? courier.id : user.employee_id || user.id;
}

// =============================================================================
// 1. SUPERADMIN & FINANCE OFFICER ENDPOINTS
// =============================================================================

financeRouter.get('/api/finance/superadmin/overview', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: SuperAdmin or Finance Officer clearance required.' });
  }
  const db = ensureFinanceCollections();
  syncAllEntityWallets();

  const globalSummary = getGlobalWalletConsolidatedSummary();
  const pendingWithdrawals = db.withdrawalRequests!.filter((w) => w.status === 'pending_approval');
  const approvedWithdrawals = db.withdrawalRequests!.filter((w) => w.status === 'approved_queued_for_batch');
  const pendingVerifications = db.facilityInvoicePaymentSubmissions!.filter(
    (s) => s.status === 'submitted_pending_verification'
  );
  const openDisputes = db.financeDisputes!.filter((d) => ['open', 'under_review'].includes(d.status));
  const pndFacilities = db.financeWallets!.filter((w) => w.owner_type === 'facility' && w.is_pnd_active);
  const openReconAlerts = db.financialReconciliationItems!.filter((r) => r.status === 'Unmatched');

  res.json({
    ...globalSummary,
    counters: {
      pending_withdrawals_count: pendingWithdrawals.length,
      pending_withdrawals_kes: fromCents(pendingWithdrawals.reduce((s, w) => s + toCents(w.requested_amount_kes), 0)),
      approved_batch_queue_count: approvedWithdrawals.length,
      pending_payment_verifications_count: pendingVerifications.length,
      open_disputes_count: openDisputes.length,
      open_disputes_kes: fromCents(openDisputes.reduce((s, d) => s + toCents(d.disputed_amount_kes), 0)),
      pnd_restricted_facilities_count: pndFacilities.length,
      unmatched_reconciliation_count: openReconAlerts.length,
      pending_settlements_count: db.settlementTransactions!.filter((s) => s.status === 'pending_settlement').length,
    },
    recent_audit_logs: db.financeAuditLogs!.slice(0, 20),
    recent_settlement_jobs: db.settlementJobLogs!.slice(0, 10),
    settings: getCurrentFinanceSettings(),
  });
});

financeRouter.get('/api/finance/wallets', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: SuperAdmin or Finance Officer clearance required.' });
  }
  const db = ensureFinanceCollections();
  syncAllEntityWallets();

  const { owner_type, search } = req.query;
  let wallets = db.financeWallets!.slice();
  if (owner_type && owner_type !== 'all') {
    wallets = wallets.filter((w) => w.owner_type === owner_type);
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    wallets = wallets.filter(
      (w) =>
        w.owner_name.toLowerCase().includes(q) ||
        w.wallet_code.toLowerCase().includes(q) ||
        w.owner_id.toLowerCase().includes(q)
    );
  }

  const enriched = wallets.map((w) => {
    const credit =
      w.owner_type === 'facility'
        ? recalculateFacilityCreditAccount(w.owner_id)
        : undefined;
    const billing =
      w.owner_type === 'facility'
        ? getOrInitFacilityBillingProfile(w.owner_id)
        : undefined;
    return { ...w, credit_account: credit, billing_profile: billing };
  });

  res.json({ wallets: enriched });
});

financeRouter.get('/api/finance/wallets/facility/:facilityId/profile', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'READ',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Facility not found.' });
    }

    const db = ensureFinanceCollections();
    const fac = resolved.facility;
    const facilityId = fac.id;

    const wallet = getOrCreateWallet({
      owner_type: 'facility',
      owner_id: facilityId,
      owner_name: fac.name,
      facility_type: fac.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    });
    const billingProfile = getOrInitFacilityBillingProfile(facilityId);
    const creditAccount = recalculateFacilityCreditAccount(facilityId);
    const pndState = evaluateFacilityPndState(facilityId);
    const feeHistory = db.platformFeeRuleHistory!.filter((h) => h.facility_id === facilityId);
    const debtLedger = db.facilityDebtLedger!.filter((d) => d.facility_id === facilityId);
    const settlements = db.settlementTransactions!.filter(
      (s) => s.owner_type === 'facility' && s.owner_id === facilityId
    );
    const ledgerEntries = db.walletLedgerEntries!.filter((l) => l.wallet_id === wallet.id);
    const corporateFeeRecords = db.corporateServiceFeeRecords!.filter((c) => c.facility_id === facilityId);
    const invoices = db.facilityPlatformInvoices!.filter((i) => i.facility_id === facilityId);
    const paymentSubmissions = db.facilityInvoicePaymentSubmissions!.filter((s) => s.facility_id === facilityId);
    const restrictions = db.facilityAccountRestrictions!.filter((r) => r.facility_id === facilityId);
    const withdrawals = db.withdrawalRequests!.filter(
      (w) => w.owner_type === 'facility' && w.owner_id === facilityId
    );
    const destinations = db.financePaymentDestinations!.filter(
      (d) => d.owner_type === 'facility' && d.owner_id === facilityId
    );
    const disputes = db.financeDisputes!.filter((d) => d.facility_id === facilityId);
    const corporateClients = (db.corporateClients || []).filter((c) => c.facility_id === facilityId);

    res.json({
      facility: {
        id: fac.id,
        name: fac.name,
        facility_type: fac.facility_type || 'pharmacy',
        pharmacy_code: fac.pharmacy_code,
        county: fac.county,
        status: fac.status,
      },
      wallet,
      billing_profile: billingProfile,
      fee_rule_history: feeHistory,
      credit_account: creditAccount,
      pnd_state: {
        ...pndState,
        banner: pndState.is_pnd_active
          ? 'POST NO DEBIT – FINANCIAL ACCOUNT RESTRICTED'
          : restrictions.some((r) => !r.is_active)
          ? 'ACCOUNT RESTORED – FINANCIAL RESTRICTIONS LIFTED'
          : 'ACTIVE – IN GOOD STANDING',
        pnd_details: pndState.is_pnd_active ? getFacilityPndErrorPayload(facilityId) : null,
      },
      debt_ledger: debtLedger,
      settlements,
      ledger_entries: ledgerEntries,
      corporate_fee_records: corporateFeeRecords,
      corporate_clients: corporateClients,
      invoices,
      payment_submissions: paymentSubmissions,
      restrictions,
      withdrawals,
      destinations,
      disputes,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load facility wallet profile.' });
  }
});

// Explicitly block any attempt to manually overwrite a wallet balance
financeRouter.all('/api/finance/wallets/:walletId/balance', (_req: Request, res: Response) => {
  return res.status(403).json({
    error: 'Immutable Double-Entry Ledger Policy: Wallet balances cannot be manually edited. Use verified transactions, settlements, invoice allocations, or reversal entries.',
  });
});

financeRouter.put('/api/finance/facilities/:facilityId/billing-profile', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    if (!isFinanceAdmin(user)) {
      return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Finance Officer may configure facility fees & credit limits.' });
    }
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'UPDATE',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Facility not found.' });
    }
    const facilityId = resolved.facility.id;
    ensureFinanceCollections();

    const { change_reason = 'SuperAdmin updated contractual fee & credit rules', ...updates } = req.body || {};
    const updated = updateFacilityBillingProfile(
      facilityId,
      updates,
      { id: user!.id, name: user!.name, role: user!.role },
      change_reason
    );

    res.json({
      success: true,
      billing_profile: updated,
      credit_account: recalculateFacilityCreditAccount(facilityId),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to update facility billing profile.' });
  }
});

financeRouter.post('/api/finance/facilities/:facilityId/pnd/activate', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Finance Officer may activate PND.' });
  }
  const { trigger_reason = 'manual_superadmin_hold', reason_details, invoice_ref } = req.body || {};
  if (!reason_details || !String(reason_details).trim()) {
    return res.status(400).json({ error: 'reason_details is mandatory to activate Post No Debit (PND).' });
  }

  const restriction = activateFacilityPnd({
    facility_id: req.params.facilityId,
    trigger_reason,
    reason_details: String(reason_details).trim(),
    invoice_ref,
    actor: { id: user!.id, name: user!.name, role: user!.role },
  });
  res.status(201).json({ success: true, restriction });
});

financeRouter.post('/api/finance/facilities/:facilityId/pnd/lift', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Finance Officer may lift PND.' });
  }
  const { restriction_id, lift_reason = 'Cleared by Finance review', force = false } = req.body || {};
  try {
    const result = liftFacilityPnd({
      facility_id: req.params.facilityId,
      restriction_id,
      lift_reason,
      force: Boolean(force),
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

financeRouter.post('/api/finance/facilities/:facilityId/invoices', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Finance Officer may issue facility invoices.' });
  }
  try {
    const {
      invoice_type = 'combined_platform_dues',
      billing_period_start,
      billing_period_end,
      custom_items,
      due_date,
    } = req.body || {};
    const inv = generateFacilityPlatformInvoice({
      facility_id: req.params.facilityId,
      invoice_type,
      billing_period_start,
      billing_period_end,
      custom_items,
      due_date,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.status(201).json({ success: true, invoice: inv });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

financeRouter.get('/api/finance/facility-invoices', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const db = ensureFinanceCollections();
  res.json({
    invoices: db.facilityPlatformInvoices,
    submissions: db.facilityInvoicePaymentSubmissions,
    debt_ledger: db.facilityDebtLedger,
    credit_accounts: db.facilityCreditAccounts,
    restrictions: db.facilityAccountRestrictions,
  });
});

financeRouter.post('/api/finance/facility-invoices/submissions/:submissionId/verify', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Finance Officer can verify & allocate invoice payments.' });
  }
  const { action = 'verify_and_allocate', verified_amount_kes, notes } = req.body || {};
  try {
    const result = verifyFacilityInvoicePayment({
      submission_id: req.params.submissionId,
      action,
      verified_amount_kes: verified_amount_kes !== undefined ? Number(verified_amount_kes) : undefined,
      notes,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Trigger Debt Recovery manually (SuperAdmin)
financeRouter.post('/api/finance/facilities/:facilityId/recover-debt', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const result = attemptAutomaticDebtRecovery(req.params.facilityId, {
    id: user!.id,
    name: user!.name,
    role: user!.role,
  });
  res.json({ success: true, ...result });
});

// Settlements (24h hold monitor & manual processor trigger)
financeRouter.get('/api/finance/settlements', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  const { status, owner_type } = req.query;
  let list = db.settlementTransactions!.slice();
  if (status && status !== 'all') list = list.filter((s) => s.status === status);
  if (owner_type && owner_type !== 'all') list = list.filter((s) => s.owner_type === owner_type);
  res.json({ settlements: list, job_logs: db.settlementJobLogs });
});

financeRouter.post('/api/finance/settlements/run', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const { simulate_after_timestamp } = req.body || {};
  const job = runSettlementReleaseProcessor('manual', simulate_after_timestamp);
  res.json({ success: true, job });
});

// Disputes & Refunds (Facility/Rider NEVER allowed to resolve their own disputed funds!)
financeRouter.get('/api/finance/disputes', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = ensureFinanceCollections();
  if (isFinanceAdmin(user)) {
    return res.json({ disputes: db.financeDisputes, refunds: db.refundTransactions || [] });
  }
  if (['admin', 'centre_owner', 'centre_admin', 'centre_finance_officer'].includes(user.role)) {
    return res.json({
      disputes: db.financeDisputes!.filter((d) => d.facility_id === user.pharmacy_id),
      refunds: (db.refundTransactions || []).filter((r) => r.pharmacy_id === user.pharmacy_id),
    });
  }
  return res.status(403).json({ error: 'Forbidden.' });
});

financeRouter.post('/api/finance/disputes', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (!['superadmin', 'finance_officer', 'admin', 'centre_owner', 'centre_admin', 'centre_finance_officer', 'patient'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const {
    facility_id,
    settlement_id,
    order_or_appointment_id,
    customer_id,
    customer_name,
    disputed_amount_kes,
    reason,
    evidence_urls,
  } = req.body || {};
  if (!facility_id || !order_or_appointment_id || !disputed_amount_kes || !reason) {
    return res.status(400).json({ error: 'facility_id, order_or_appointment_id, disputed_amount_kes, and reason are required.' });
  }
  try {
    const dispute = openFinancialDispute({
      facility_id,
      settlement_id,
      order_or_appointment_id,
      customer_id: customer_id || (user.role === 'patient' ? user.id : undefined),
      customer_name: customer_name || (user.role === 'patient' ? user.name : undefined),
      disputed_amount_kes: Number(disputed_amount_kes),
      reason,
      evidence_urls,
      actor: { id: user.id, name: user.name, role: user.role },
    });
    res.status(201).json({ success: true, dispute });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

financeRouter.post('/api/finance/disputes/:disputeId/resolve', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({
      error: 'Forbidden: Only SuperAdmin or Finance Officer can resolve disputes or release disputed funds.',
    });
  }
  const { resolution, resolution_notes = 'Resolved by Finance Review' } = req.body || {};
  if (!['refund_customer', 'release_to_facility'].includes(resolution)) {
    return res.status(400).json({ error: 'resolution must be refund_customer or release_to_facility.' });
  }
  try {
    const dispute = resolveFinancialDispute({
      dispute_id: req.params.disputeId,
      resolution,
      resolution_notes,
      actor: { id: user.id, name: user.name, role: user.role },
    });
    res.json({ success: true, dispute });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Withdrawals, Destinations & Payment Batches
financeRouter.get('/api/finance/withdrawals', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  res.json({
    withdrawals: db.withdrawalRequests,
    batches: db.withdrawalBatches,
    destinations: db.financePaymentDestinations,
  });
});

financeRouter.post('/api/finance/payment-destinations/:destId/verify', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  const dest = db.financePaymentDestinations!.find((d) => d.id === req.params.destId);
  if (!dest) return res.status(404).json({ error: 'Destination not found.' });
  const { status = 'verified' } = req.body || {};
  dest.verification_status = status === 'rejected' ? 'rejected' : 'verified';
  dest.verified_by_id = user!.id;
  dest.verified_at = new Date().toISOString();
  dest.updated_at = dest.verified_at;
  storageManager.saveImmediate();
  res.json({ success: true, destination: dest });
});

financeRouter.post('/api/finance/withdrawals/:withdrawalId/review', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) {
    return res.status(403).json({ error: 'Forbidden: Only SuperAdmin or Finance Officer may approve/reject withdrawals.' });
  }
  const { action, rejection_reason } = req.body || {};
  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'action must be approve or reject.' });
  }
  try {
    const wr = reviewWithdrawalRequest({
      withdrawal_id: req.params.withdrawalId,
      action,
      rejection_reason,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.json({ success: true, withdrawal: wr });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

financeRouter.post('/api/finance/withdrawals/batches', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  try {
    const { withdrawal_ids } = req.body || {};
    const batch = createWithdrawalBatch({
      withdrawal_ids,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.status(201).json({
      success: true,
      batch,
      csv: generateBatchCsv(batch),
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

financeRouter.get('/api/finance/withdrawals/batches/:batchId/csv', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  const batch = db.withdrawalBatches!.find((b) => b.id === req.params.batchId);
  if (!batch) return res.status(404).json({ error: 'Batch not found.' });
  const csv = generateBatchCsv(batch);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${batch.batch_number}.csv"`);
  res.send(csv);
});

financeRouter.post('/api/finance/withdrawals/:withdrawalId/confirm-payout', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const { payout_reference } = req.body || {};
  try {
    const wr = confirmWithdrawalPayout({
      withdrawal_id: req.params.withdrawalId,
      payout_reference,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    if (wr.owner_type === 'facility') {
      try {
        FinancialLedgerService.postProviderPayoutJournal({
          payout_id: wr.id,
          facility_id: wr.owner_id,
          facility_name: wr.owner_name,
          amount_kes: wr.net_payout_kes,
          payout_reference: wr.payout_reference || payout_reference,
          actor: { id: user!.id, name: user!.name },
        });
      } catch (glErr) {
        console.error('[GL Payout Journal Warning]', glErr);
      }
    }
    res.json({ success: true, withdrawal: wr });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Reconciliation Engine
financeRouter.get('/api/finance/reconciliation', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  res.json({ items: db.financialReconciliationItems });
});

financeRouter.post('/api/finance/reconciliation/run', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const report = runFinancialReconciliation({ id: user!.id, name: user!.name, role: user!.role });
  res.json({ success: true, ...report });
});

financeRouter.post('/api/finance/reconciliation/:id/resolve', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  const item = db.financialReconciliationItems!.find((r) => r.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Reconciliation item not found.' });
  item.status = 'Resolved';
  item.resolution_notes = req.body?.resolution_notes || 'Resolved by Finance Officer';
  item.resolved_by_id = user!.id;
  item.resolved_at = new Date().toISOString();
  appendFinanceAudit({
    event_type: 'RECONCILIATION_ITEM_RESOLVED',
    actor_id: user!.id,
    actor_name: user!.name,
    actor_role: user!.role,
    facility_id: item.facility_id,
    entity_type: 'financial_reconciliation',
    entity_id: item.id,
    summary: `Resolved reconciliation discrepancy ${item.reconciliation_ref}: ${item.resolution_notes}`,
  });
  storageManager.saveImmediate();
  res.json({ success: true, item });
});

// Audit Logs, Finance Settings & Reports
financeRouter.get('/api/finance/audit-logs', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  const { facility_id } = req.query;
  const logs =
    facility_id && facility_id !== 'all'
      ? db.financeAuditLogs!.filter((l) => l.facility_id === facility_id)
      : db.financeAuditLogs;
  res.json({ audit_logs: logs });
});

financeRouter.get('/api/finance/settings', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  res.json({ current: getCurrentFinanceSettings(), history: db.financeSettingsHistory });
});

financeRouter.put('/api/finance/settings', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const { change_reason = 'SuperAdmin updated finance policy', ...updates } = req.body || {};
  const next = updateFinanceSettings(updates, { id: user!.id, name: user!.name, role: user!.role }, change_reason);
  res.json({ success: true, settings: next });
});

financeRouter.get('/api/finance/reports', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!isFinanceAdmin(user)) return res.status(403).json({ error: 'Forbidden.' });
  const db = ensureFinanceCollections();
  syncAllEntityWallets();

  const commissionsKes = fromCents(
    db.walletLedgerEntries!
      .filter((e) => e.owner_type === 'platform' && e.category === 'platform_commission' && e.entry_type === 'credit')
      .reduce((s, e) => s + toCents(e.amount_kes), 0)
  );
  const corporateFeesBilledKes = fromCents(
    db.corporateServiceFeeRecords!.reduce((s, r) => s + toCents(r.platform_fee_kes), 0)
  );
  const corporateFeesCollectedKes = fromCents(
    db.corporateServiceFeeRecords!.reduce((s, r) => s + toCents(r.fee_collected_from_wallet_kes), 0)
  );
  const subscriptionInvoicedKes = fromCents(
    db.facilityPlatformInvoices!
      .filter((i) => i.invoice_type === 'subscription' || i.invoice_type === 'combined_platform_dues')
      .reduce((s, i) => s + toCents(i.total_amount_kes), 0)
  );
  const paidWithdrawalsKes = fromCents(
    db.withdrawalRequests!
      .filter((w) => w.status === 'paid')
      .reduce((s, w) => s + toCents(w.net_payout_kes), 0)
  );

  res.json({
    platform_revenue_streams: {
      transaction_commissions_kes: commissionsKes,
      corporate_service_fees_billed_kes: corporateFeesBilledKes,
      corporate_service_fees_collected_kes: corporateFeesCollectedKes,
      subscription_dues_invoiced_kes: subscriptionInvoicedKes,
      total_platform_wallet_balance_kes:
        getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' }).available_balance_kes,
    },
    payouts_summary: {
      total_paid_withdrawals_kes: paidWithdrawalsKes,
      total_pending_withdrawals_kes: fromCents(
        db.withdrawalRequests!
          .filter((w) => ['pending_approval', 'approved_queued_for_batch', 'batch_exported'].includes(w.status))
          .reduce((s, w) => s + toCents(w.requested_amount_kes), 0)
      ),
    },
    by_facility: db.facilityCreditAccounts!.map((c) => {
      const w = getOrCreateWallet({ owner_type: 'facility', owner_id: c.facility_id });
      return {
        facility_id: c.facility_id,
        facility_name: c.facility_name,
        total_balance_kes: w.total_balance_kes,
        pending_settlement_kes: w.pending_settlement_kes,
        available_balance_kes: w.available_balance_kes,
        disputed_amount_kes: w.disputed_amount_kes,
        reserved_withdrawal_kes: w.reserved_withdrawal_kes,
        current_debt_kes: c.current_debt_kes,
        credit_limit_kes: c.approved_credit_limit_kes,
        is_pnd_active: w.is_pnd_active,
      };
    }),
  });
});

// =============================================================================
// 2. FACILITY ADMIN / CENTRE ADMIN ENDPOINTS (STRICT TENANT SCOPED)
// =============================================================================

financeRouter.get('/api/finance/facility/:facilityId/summary', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'READ',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Facility not found.' });
    }

    const db = ensureFinanceCollections();
    const fac = resolved.facility;
    const facilityId = fac.id;

    const wallet = getOrCreateWallet({
      owner_type: 'facility',
      owner_id: facilityId,
      owner_name: fac.name,
      facility_type: fac.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    });
    const billingProfile = getOrInitFacilityBillingProfile(facilityId);
    const creditAccount = recalculateFacilityCreditAccount(facilityId);
    const pndState = evaluateFacilityPndState(facilityId);
    const restrictions = db.facilityAccountRestrictions!.filter((r) => r.facility_id === facilityId);

    res.json({
      facility: { id: fac.id, name: fac.name, facility_type: fac.facility_type || 'pharmacy' },
      wallet,
      billing_profile: billingProfile,
      credit_account: creditAccount,
      pnd_state: {
        ...pndState,
        banner: pndState.is_pnd_active
          ? 'POST NO DEBIT – FINANCIAL ACCOUNT RESTRICTED'
          : restrictions.some((r) => !r.is_active)
          ? 'ACCOUNT RESTORED – FINANCIAL RESTRICTIONS LIFTED'
          : 'ACTIVE – IN GOOD STANDING',
        pnd_details: pndState.is_pnd_active ? getFacilityPndErrorPayload(facilityId) : null,
      },
      platform_payment_config: db.platformPaymentConfig,
      settlements: db.settlementTransactions!.filter((s) => s.owner_type === 'facility' && s.owner_id === facilityId),
      ledger_entries: db.walletLedgerEntries!.filter((l) => l.wallet_id === wallet.id),
      corporate_fee_records: db.corporateServiceFeeRecords!.filter((c) => c.facility_id === facilityId),
      debt_ledger: db.facilityDebtLedger!.filter((d) => d.facility_id === facilityId),
      invoices: db.facilityPlatformInvoices!.filter((i) => i.facility_id === facilityId),
      payment_submissions: db.facilityInvoicePaymentSubmissions!.filter((s) => s.facility_id === facilityId),
      withdrawals: db.withdrawalRequests!.filter((w) => w.owner_type === 'facility' && w.owner_id === facilityId),
      destinations: db.financePaymentDestinations!.filter((d) => d.owner_type === 'facility' && d.owner_id === facilityId),
      disputes: db.financeDisputes!.filter((d) => d.facility_id === facilityId),
      restrictions,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load facility finance summary.' });
  }
});

financeRouter.post('/api/finance/facility/:facilityId/invoices/:invoiceId/submit-payment', async (req: AuthedReq, res: Response) => {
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
    const { submitted_amount_kes, payment_channel = 'mpesa_paybill', external_payment_ref, evidence_url, evidence_filename } =
      req.body || {};
    const submission = submitFacilityInvoicePayment({
      invoice_id: invoiceId,
      facility_id: facilityId,
      submitted_amount_kes: Number(submitted_amount_kes),
      payment_channel,
      external_payment_ref,
      evidence_url,
      evidence_filename,
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.status(201).json({
      success: true,
      submission,
      message: 'Payment submission recorded and queued for SuperAdmin treasury verification.',
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

financeRouter.post('/api/finance/facility/:facilityId/destinations', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'CREATE',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Facility not found.' });
    }
    const fac = resolved.facility;
    const facilityId = fac.id;

    const { channel_type, account_name, account_number, bank_or_provider_name, branch_or_paybill, is_default } =
      req.body || {};
    if (!channel_type || !account_name || !account_number || !bank_or_provider_name) {
      return res.status(400).json({ error: 'channel_type, account_name, account_number, and bank_or_provider_name are required.' });
    }
    const dest = createPaymentDestination({
      owner_type: 'facility',
      owner_id: facilityId,
      owner_name: fac.name,
      channel_type,
      account_name,
      account_number,
      bank_or_provider_name,
      branch_or_paybill,
      is_default,
      auto_verify: isFinanceAdmin(user), // SuperAdmin can add pre-verified; facility submissions start pending unless Finance verifies
    });
    res.status(201).json({ success: true, destination: dest });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create payment destination.' });
  }
});

financeRouter.post('/api/finance/facility/:facilityId/withdrawals', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'CREATE',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Forbidden: Cross-facility withdrawal denied.' });
    }
    const facilityId = resolved.facility.id;
    const dpaGate = assertFacilityHasActiveDPA(facilityId);
    if (!dpaGate.allowed) {
      return res.status(403).json({
        error: dpaGate.error,
        code: 'PROVIDER_DPA_REQUIRED',
        dpa_status: dpaGate.dpa_status || dpaGate.dpa?.status,
      });
    }
    const { destination_id, requested_amount_kes } = req.body || {};
    const wr = submitWithdrawalRequest({
      owner_type: 'facility',
      owner_id: facilityId,
      destination_id,
      requested_amount_kes: Number(requested_amount_kes),
      actor: { id: user!.id, name: user!.name, role: user!.role },
    });
    res.status(201).json({ success: true, withdrawal: wr });
  } catch (err: any) {
    if (err.status === 403) {
      return res.status(403).json({ error: err.message, pnd: err.pnd });
    }
    res.status(400).json({ error: err.message });
  }
});

financeRouter.get('/api/finance/facility/:facilityId/statement', async (req: AuthedReq, res: Response) => {
  try {
    const user = resolveActor(req);
    const resolved = await getCurrentFacility({
      req,
      user,
      facilityId: req.params.facilityId,
      action: 'READ',
    });
    if (!resolved.authorized || !resolved.facility) {
      return res.status(resolved.statusCode).json({ error: resolved.error || 'Facility not found.' });
    }
    const fac = resolved.facility;
    const facilityId = fac.id;
    const db = ensureFinanceCollections();
    const wallet = getOrCreateWallet({
      owner_type: 'facility',
      owner_id: facilityId,
      owner_name: fac.name,
      facility_type: fac.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    });
    const entries = db.walletLedgerEntries!.filter((l) => l.wallet_id === wallet.id);

    if (req.query.format === 'csv') {
      const header = 'DateUTC,EntryRef,Bucket,Type,AmountKES,BalanceAfterKES,Category,Source,Narration';
      const rows = entries.map((e) =>
        [
          e.created_at,
          e.entry_ref,
          e.bucket,
          e.entry_type,
          e.amount_kes.toFixed(2),
          e.balance_after_kes.toFixed(2),
          e.category,
          `${e.source_type}:${e.source_id}`,
          `"${e.narration.replace(/"/g, '""')}"`,
        ].join(',')
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="statement-${wallet.wallet_code}.csv"`);
      return res.send([header, ...rows].join('\n'));
    }

    res.json({ wallet, entries, generated_at: new Date().toISOString() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to load facility statement.' });
  }
});

// =============================================================================
// 3. COURIER / RIDER WALLET ENDPOINTS (STRICTLY INDIVIDUAL RIDER WALLET)
// =============================================================================

financeRouter.get('/api/finance/rider/wallet', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user || !['courier', 'superadmin', 'finance_officer'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden: Courier rider portal access required.' });
  }
  const db = ensureFinanceCollections();
  const riderId =
    isFinanceAdmin(user) && typeof req.query.courier_id === 'string'
      ? req.query.courier_id
      : resolveRiderId(user);
  const courier = (db.courierProfiles || []).find((c) => c.id === riderId);
  const wallet = getOrCreateWallet({
    owner_type: 'rider',
    owner_id: riderId,
    owner_name: courier?.full_name || user.name,
    facility_type: 'rider',
  });

  const settlements = db.settlementTransactions!.filter(
    (s) => s.owner_type === 'rider' && s.owner_id === riderId
  );
  const entries = db.walletLedgerEntries!.filter((l) => l.wallet_id === wallet.id);
  const destinations = db.financePaymentDestinations!.filter(
    (d) => d.owner_type === 'rider' && d.owner_id === riderId
  );
  const withdrawals = db.withdrawalRequests!.filter(
    (w) => w.owner_type === 'rider' && w.owner_id === riderId
  );

  res.json({
    wallet,
    rider: courier || { id: riderId, full_name: user.name },
    settlements,
    ledger_entries: entries,
    destinations,
    withdrawals,
  });
});

financeRouter.post('/api/finance/rider/destinations', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user || !['courier', 'superadmin', 'finance_officer'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const riderId = resolveRiderId(user);
  const { channel_type = 'mpesa_phone', account_name, account_number, bank_or_provider_name = 'M-Pesa Mobile', is_default } =
    req.body || {};
  if (!account_name || !account_number) {
    return res.status(400).json({ error: 'account_name and account_number are required.' });
  }
  const dest = createPaymentDestination({
    owner_type: 'rider',
    owner_id: riderId,
    owner_name: user.name,
    channel_type,
    account_name,
    account_number,
    bank_or_provider_name,
    is_default,
    auto_verify: isFinanceAdmin(user),
  });
  res.status(201).json({ success: true, destination: dest });
});

financeRouter.post('/api/finance/rider/withdrawals', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user || user.role !== 'courier') {
    return res.status(403).json({ error: 'Forbidden: Only authenticated riders may withdraw their own earnings.' });
  }
  const riderId = resolveRiderId(user);
  const { destination_id, requested_amount_kes } = req.body || {};
  try {
    const wr = submitWithdrawalRequest({
      owner_type: 'rider',
      owner_id: riderId,
      destination_id,
      requested_amount_kes: Number(requested_amount_kes),
      actor: { id: user.id, name: user.name, role: user.role },
    });
    res.status(201).json({ success: true, withdrawal: wr });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// =============================================================================
// 4. CORPORATE CLIENT PORTAL FINANCE VIEW
// =============================================================================
financeRouter.get('/api/finance/corporate-portal/overview', (req: AuthedReq, res: Response) => {
  const user = resolveActor(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (!['superadmin', 'finance_officer', 'admin', 'centre_owner', 'centre_admin', 'centre_finance_officer', 'corporate_account_manager', 'corporate_admin'].includes(user.role)) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const db = ensureFinanceCollections();
  const requestedClientId = req.query.corporate_client_id as string | undefined;

  let accessibleClients = db.corporateClients || [];
  if (user.role === 'corporate_admin') {
    accessibleClients = accessibleClients.filter(
      (c) => c.corporate_email.toLowerCase() === (user.email || '').toLowerCase() || c.id === (user as any).corporate_client_id
    );
  } else if (!isFinanceAdmin(user)) {
    accessibleClients = accessibleClients.filter((c) => c.facility_id === user.pharmacy_id);
  }

  const selectedClient = requestedClientId
    ? accessibleClients.find((c) => c.id === requestedClientId)
    : accessibleClients[0];

  if (!selectedClient) {
    return res.json({
      clients: accessibleClients,
      selected_client: null,
      members: [],
      transactions: [],
      invoices: [],
      payments: [],
      services_used_breakdown: [],
      summary: {
        credit_limit_kes: 0,
        outstanding_amount_kes: 0,
        total_billed_kes: 0,
        total_collected_kes: 0,
        active_members_count: 0,
        services_used_count: 0,
      },
    });
  }

  const rawMembers = (db.corporateMembers || []).filter((m) => m.corporate_client_id === selectedClient.id);
  const fullDb = storageManager.getState();
  const minorMemberIds = new Set<string>(
    (fullDb.minorGuardianConsents || []).map((mc) => mc.minor_customer_id || '').filter(Boolean)
  );
  (fullDb.customerProfiles || []).forEach((p) => {
    const age = calculateAgeYears(p.dob);
    if (age !== null && age < 18) minorMemberIds.add(p.id);
  });
  (fullDb.customerDependants || []).forEach((d) => {
    const age = calculateAgeYears(d.dob);
    if (age !== null && age < 18) minorMemberIds.add(d.id);
  });

  // Strict privacy isolation: never expose identifiable minor or clinical notes/diagnoses to corporate employers
  const members = rawMembers.filter((m) => !minorMemberIds.has(m.id) && !minorMemberIds.has((m as any).customer_id || ''));
  const rawTransactions = (db.corporateTransactions || []).filter(
    (t) => t.corporate_client_id === selectedClient.id
  );
  const transactions = rawTransactions
    .filter((t) => !minorMemberIds.has(t.corporate_member_id || '') && !minorMemberIds.has((t as any).patient_id || '') && !minorMemberIds.has((t as any).customer_id || ''))
    .map((t) => {
      const { clinical_notes, diagnosis, prescription_details, ...safeTx } = t as any;
      return safeTx;
    });
  const invoices = (db.corporateInvoices || []).filter(
    (i) => i.corporate_client_id === selectedClient.id
  );
  const payments = (db.corporatePayments || []).filter(
    (p) => p.corporate_client_id === selectedClient.id
  );

  // Service category utilization breakdown
  const byCategory: Record<string, { category: string; count: number; gross_kes: number; covered_kes: number }> = {};
  for (const t of transactions) {
    if (!byCategory[t.service_category]) {
      byCategory[t.service_category] = { category: t.service_category, count: 0, gross_kes: 0, covered_kes: 0 };
    }
    byCategory[t.service_category].count += 1;
    byCategory[t.service_category].gross_kes = fromCents(toCents(byCategory[t.service_category].gross_kes) + toCents(t.gross_amount_kes));
    byCategory[t.service_category].covered_kes = fromCents(toCents(byCategory[t.service_category].covered_kes) + toCents(t.corporate_covered_kes));
  }

  res.json({
    clients: accessibleClients,
    selected_client: selectedClient,
    members,
    transactions,
    invoices,
    payments,
    services_used_breakdown: Object.values(byCategory),
    privacy_isolation_applied: true,
    summary: {
      credit_limit_kes: selectedClient.credit_limit_kes,
      outstanding_amount_kes: selectedClient.current_balance_kes,
      total_billed_kes: selectedClient.total_billed_kes,
      total_collected_kes: selectedClient.total_collected_kes,
      active_members_count: members.filter((m) => m.status === 'active').length,
      services_used_count: transactions.length,
    },
  });
});
