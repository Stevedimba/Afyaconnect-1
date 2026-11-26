import {
  CorporateServiceFeeRecord,
  FacilityAccountRestriction,
  FacilityBillingProfile,
  FacilityCreditAccount,
  FacilityDebtLedgerEntry,
  FacilityFeeStructure,
  FacilityInvoicePaymentSubmission,
  FacilityPlatformInvoice,
  FinanceAuditLog,
  FinanceDispute,
  FinancePaymentDestination,
  FinanceSettingsVersion,
  FinanceWallet,
  FinancialReconciliationItem,
  LedgerEntryCategory,
  PlatformFeeRuleHistory,
  ReconciliationDiscrepancyType,
  SettlementJobLog,
  SettlementTransaction,
  UserSession,
  WalletBucket,
  WalletHold,
  WalletLedgerEntry,
  WalletOwnerType,
  WithdrawalBatch,
  WithdrawalRequest,
} from '../types';
import { storageManager, DatabaseState } from './storage.ts';
import { dispatchNotification, syncNotificationLifecycle } from './notifications/notificationEngine.ts';

// =============================================================================
// INTEGER MINOR-UNIT (CENTS) HELPERS — ZERO FLOATING POINT DRIFT
// =============================================================================
export function toCents(amountKes: number): number {
  const n = Number(amountKes || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function fromCents(cents: number): number {
  return Number((Math.round(cents) / 100).toFixed(2));
}

export function addKes(a: number, b: number): number {
  return fromCents(toCents(a) + toCents(b));
}

export function subKes(a: number, b: number): number {
  return fromCents(toCents(a) - toCents(b));
}

export function pctOfKes(amountKes: number, pct: number): number {
  const cents = toCents(amountKes);
  const feeCents = Math.round((cents * Number(pct || 0)) / 100);
  return fromCents(feeCents);
}

function nowIso(): string {
  return new Date().toISOString();
}

function genRef(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
}

// =============================================================================
// COLLECTION INITIALIZATION (CLEAN PRODUCTION COMPLIANCE: ZERO FAKE BALANCES)
// =============================================================================
export function ensureFinanceCollections(): DatabaseState {
  const db = storageManager.getState();
  if (!db.financeWallets) db.financeWallets = [];
  if (!db.walletLedgerEntries) db.walletLedgerEntries = [];
  if (!db.walletHolds) db.walletHolds = [];
  if (!db.settlementTransactions) db.settlementTransactions = [];
  if (!db.financeDisputes) db.financeDisputes = [];
  if (!db.financePaymentDestinations) db.financePaymentDestinations = [];
  if (!db.withdrawalRequests) db.withdrawalRequests = [];
  if (!db.withdrawalBatches) db.withdrawalBatches = [];
  if (!db.facilityBillingProfiles) db.facilityBillingProfiles = [];
  if (!db.platformFeeRuleHistory) db.platformFeeRuleHistory = [];
  if (!db.facilityCreditAccounts) db.facilityCreditAccounts = [];
  if (!db.facilityDebtLedger) db.facilityDebtLedger = [];
  if (!db.corporateServiceFeeRecords) db.corporateServiceFeeRecords = [];
  if (!db.facilityPlatformInvoices) db.facilityPlatformInvoices = [];
  if (!db.facilityInvoicePaymentSubmissions) db.facilityInvoicePaymentSubmissions = [];
  if (!db.facilityAccountRestrictions) db.facilityAccountRestrictions = [];
  if (!db.financialReconciliationItems) db.financialReconciliationItems = [];
  if (!db.financeAuditLogs) db.financeAuditLogs = [];
  if (!db.settlementJobLogs) db.settlementJobLogs = [];
  if (!db.financeSettingsHistory) db.financeSettingsHistory = [];
  if (!db.inAppNotifications) db.inAppNotifications = [];
  return db;
}

export function getCurrentFinanceSettings(): FinanceSettingsVersion {
  const db = ensureFinanceCollections();
  const current = db.financeSettingsHistory!.find((s) => s.is_current) || db.financeSettingsHistory![0];
  if (current) return current;

  const initial: FinanceSettingsVersion = {
    id: 'fin-set-v1',
    version_no: 1,
    default_holding_hours: 24,
    default_customer_commission_pct: 5,
    default_consultation_commission_pct: 10,
    default_corporate_commission_pct: 5,
    default_credit_limit_kes: 50000,
    default_grace_period_days: 7,
    min_withdrawal_kes: 500,
    auto_pnd_enabled: true,
    auto_debt_recovery_enabled: true,
    updated_by_id: 'system',
    updated_by_name: 'AfyaConnect Finance Policy',
    change_reason: 'Initial baseline settings',
    is_current: true,
    created_at: nowIso(),
  };
  db.financeSettingsHistory!.push(initial);
  storageManager.scheduleSave();
  return initial;
}

export function updateFinanceSettings(
  updates: Partial<Omit<FinanceSettingsVersion, 'id' | 'version_no' | 'is_current' | 'created_at'>>,
  actor: { id: string; name: string; role: string },
  changeReason: string
): FinanceSettingsVersion {
  const db = ensureFinanceCollections();
  const current = getCurrentFinanceSettings();
  db.financeSettingsHistory!.forEach((s) => {
    s.is_current = false;
  });

  const nextVersion: FinanceSettingsVersion = {
    id: genRef('FIN-SET'),
    version_no: current.version_no + 1,
    default_holding_hours: updates.default_holding_hours ?? current.default_holding_hours,
    default_customer_commission_pct: updates.default_customer_commission_pct ?? current.default_customer_commission_pct,
    default_consultation_commission_pct:
      updates.default_consultation_commission_pct ?? current.default_consultation_commission_pct,
    default_corporate_commission_pct:
      updates.default_corporate_commission_pct ?? current.default_corporate_commission_pct,
    default_credit_limit_kes: updates.default_credit_limit_kes ?? current.default_credit_limit_kes,
    default_grace_period_days: updates.default_grace_period_days ?? current.default_grace_period_days,
    min_withdrawal_kes: updates.min_withdrawal_kes ?? current.min_withdrawal_kes,
    auto_pnd_enabled: updates.auto_pnd_enabled ?? current.auto_pnd_enabled,
    auto_debt_recovery_enabled: updates.auto_debt_recovery_enabled ?? current.auto_debt_recovery_enabled,
    updated_by_id: actor.id,
    updated_by_name: actor.name,
    change_reason: changeReason || 'Policy configuration update',
    is_current: true,
    created_at: nowIso(),
  };

  db.financeSettingsHistory!.unshift(nextVersion);
  appendFinanceAudit({
    event_type: 'FINANCE_SETTINGS_UPDATED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    entity_type: 'finance_settings',
    entity_id: nextVersion.id,
    summary: `Finance settings updated to v${nextVersion.version_no}: ${nextVersion.change_reason}`,
    before_state: current,
    after_state: nextVersion,
  });
  storageManager.saveImmediate();
  return nextVersion;
}

// =============================================================================
// IMMUTABLE AUDIT LOG & NOTIFICATIONS
// =============================================================================
export function appendFinanceAudit(params: {
  event_type: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  facility_id?: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  before_state?: Record<string, any>;
  after_state?: Record<string, any>;
  ip_address?: string;
}): FinanceAuditLog {
  const db = ensureFinanceCollections();
  const entry: FinanceAuditLog = {
    id: genRef('FAUDIT'),
    event_type: params.event_type,
    actor_id: params.actor_id,
    actor_name: params.actor_name,
    actor_role: params.actor_role,
    facility_id: params.facility_id,
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    summary: params.summary,
    before_state: params.before_state,
    after_state: params.after_state,
    ip_address: params.ip_address || '127.0.0.1',
    created_at: nowIso(),
  };
  db.financeAuditLogs!.unshift(entry);
  return entry;
}

function pushFinanceNotification(params: {
  recipient_role: 'superadmin' | 'admin' | 'courier' | 'patient';
  pharmacy_id?: string;
  courier_id?: string;
  category: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  reference_id?: string;
  target_tab?: string;
}) {
  const db = ensureFinanceCollections();
  const ts = nowIso();
  if (params.recipient_role === 'courier' && params.courier_id) {
    if (!db.courierNotifications) db.courierNotifications = [];
    db.courierNotifications.unshift({
      id: genRef('CNOTIF'),
      courier_id: params.courier_id,
      type: 'earnings',
      title: params.title,
      message: params.message,
      is_read: false,
      created_at: ts,
      delivery_task_id: params.reference_id,
    });
    return;
  }

  dispatchNotification({
    recipient_role: params.recipient_role === 'superadmin' ? 'superadmin' : 'admin',
    recipient_roles:
      params.recipient_role === 'superadmin'
        ? ['superadmin', 'finance_officer']
        : ['admin', 'centre_admin', 'centre_owner', 'centre_finance_officer'],
    pharmacy_id: params.pharmacy_id,
    category: params.category === 'critical' ? 'urgent' : params.category === 'warning' ? 'action_required' : 'info',
    notification_type: 'system_info',
    workflow_type: 'governance_info',
    title: params.title,
    message: params.message,
    target_tab: params.target_tab || 'finance',
    reference_id: params.reference_id,
    primary_owner_role: params.recipient_role === 'superadmin' ? 'Finance / Super Admin' : 'Facility Admin',
    escalation_role: 'Super Admin',
  });
}

// =============================================================================
// WALLET REGISTRY & DERIVED BALANCES
// =============================================================================
export function recalculateWalletDerived(wallet: FinanceWallet): FinanceWallet {
  const pendingCents = Math.max(0, toCents(wallet.pending_settlement_kes));
  const availCents = Math.max(0, toCents(wallet.available_balance_kes));
  const dispCents = Math.max(0, toCents(wallet.disputed_amount_kes));
  const resCents = Math.min(availCents, Math.max(0, toCents(wallet.reserved_withdrawal_kes)));

  wallet.pending_settlement_kes = fromCents(pendingCents);
  wallet.available_balance_kes = fromCents(availCents);
  wallet.disputed_amount_kes = fromCents(dispCents);
  wallet.reserved_withdrawal_kes = fromCents(resCents);
  wallet.total_balance_kes = fromCents(pendingCents + availCents + dispCents);
  wallet.withdrawable_balance_kes = fromCents(Math.max(0, availCents - resCents));
  wallet.status = wallet.is_pnd_active ? 'restricted_pnd' : wallet.status === 'suspended' ? 'suspended' : 'active';
  wallet.updated_at = nowIso();
  return wallet;
}

export function getOrCreateWallet(params: {
  owner_type: WalletOwnerType;
  owner_id: string;
  owner_name?: string;
  facility_type?: 'pharmacy' | 'professional_centre' | 'platform' | 'rider';
}): FinanceWallet {
  const db = ensureFinanceCollections();
  let wallet = db.financeWallets!.find(
    (w) => w.owner_type === params.owner_type && w.owner_id === params.owner_id
  );
  if (wallet) {
    if (params.owner_name && wallet.owner_name !== params.owner_name) {
      wallet.owner_name = params.owner_name;
    }
    return recalculateWalletDerived(wallet);
  }

  let resolvedName = params.owner_name;
  let resolvedFacType = params.facility_type;
  if (params.owner_type === 'platform') {
    resolvedName = 'AfyaConnect Platform Treasury (Klinik Telehealth)';
    resolvedFacType = 'platform';
  } else if (params.owner_type === 'facility') {
    const fac = db.pharmacies.find((p) => p.id === params.owner_id);
    resolvedName = resolvedName || fac?.name || `Facility ${params.owner_id}`;
    resolvedFacType = resolvedFacType || (fac?.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy');
  } else if (params.owner_type === 'rider') {
    const courier = (db.courierProfiles || []).find(
      (c) => c.id === params.owner_id || c.courier_id_code === params.owner_id
    );
    const user = db.users.find((u) => u.id === params.owner_id);
    resolvedName = resolvedName || courier?.full_name || user?.name || `Rider ${params.owner_id}`;
    resolvedFacType = 'rider';
  }

  const ts = nowIso();
  wallet = {
    id: `WAL-${params.owner_type.toUpperCase()}-${params.owner_id}`,
    wallet_code: `WLT-${params.owner_type.slice(0, 3).toUpperCase()}-${params.owner_id.slice(-6).toUpperCase()}`,
    owner_type: params.owner_type,
    owner_id: params.owner_id,
    owner_name: resolvedName || params.owner_id,
    facility_type: resolvedFacType,
    currency: 'KES',
    pending_settlement_kes: 0,
    available_balance_kes: 0,
    disputed_amount_kes: 0,
    reserved_withdrawal_kes: 0,
    total_balance_kes: 0,
    withdrawable_balance_kes: 0,
    is_pnd_active: false,
    status: 'active',
    created_at: ts,
    updated_at: ts,
  };
  db.financeWallets!.push(wallet);
  return wallet;
}

export function syncAllEntityWallets() {
  const db = ensureFinanceCollections();
  getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' });
  for (const fac of db.pharmacies) {
    getOrCreateWallet({
      owner_type: 'facility',
      owner_id: fac.id,
      owner_name: fac.name,
      facility_type: fac.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    });
    getOrInitFacilityBillingProfile(fac.id);
    getOrInitFacilityCreditAccount(fac.id);
  }
  for (const rider of db.courierProfiles || []) {
    getOrCreateWallet({
      owner_type: 'rider',
      owner_id: rider.id,
      owner_name: rider.full_name,
      facility_type: 'rider',
    });
  }
}

// =============================================================================
// DOUBLE-ENTRY LEDGER POSTING HELPER
// =============================================================================
function postLedgerEntry(params: {
  transaction_group_id: string;
  wallet: FinanceWallet;
  bucket: WalletBucket;
  entry_type: 'credit' | 'debit';
  amount_kes: number;
  category: LedgerEntryCategory;
  source_type: string;
  source_id: string;
  external_reference?: string;
  narration: string;
  actor_id?: string;
  actor_role?: string;
  metadata?: Record<string, any>;
}): WalletLedgerEntry | null {
  const amountCents = toCents(params.amount_kes);
  if (amountCents <= 0) return null;

  const db = ensureFinanceCollections();
  const w = params.wallet;

  // Apply bucket mutation in integer minor units
  if (params.bucket === 'pending_settlement') {
    const cur = toCents(w.pending_settlement_kes);
    const next = params.entry_type === 'credit' ? cur + amountCents : Math.max(0, cur - amountCents);
    w.pending_settlement_kes = fromCents(next);
  } else if (params.bucket === 'available_balance' || params.bucket === 'platform_revenue') {
    const cur = toCents(w.available_balance_kes);
    const next = params.entry_type === 'credit' ? cur + amountCents : Math.max(0, cur - amountCents);
    w.available_balance_kes = fromCents(next);
  } else if (params.bucket === 'disputed_amount') {
    const cur = toCents(w.disputed_amount_kes);
    const next = params.entry_type === 'credit' ? cur + amountCents : Math.max(0, cur - amountCents);
    w.disputed_amount_kes = fromCents(next);
  } else if (params.bucket === 'reserved_withdrawal') {
    const cur = toCents(w.reserved_withdrawal_kes);
    const next = params.entry_type === 'credit' ? cur + amountCents : Math.max(0, cur - amountCents);
    w.reserved_withdrawal_kes = fromCents(next);
  }

  recalculateWalletDerived(w);

  const bucketSnapshot =
    params.bucket === 'pending_settlement'
      ? w.pending_settlement_kes
      : params.bucket === 'disputed_amount'
      ? w.disputed_amount_kes
      : params.bucket === 'reserved_withdrawal'
      ? w.reserved_withdrawal_kes
      : w.available_balance_kes;

  const entry: WalletLedgerEntry = {
    id: genRef('LEDG'),
    entry_ref: `${params.transaction_group_id}-${params.entry_type === 'credit' ? 'CR' : 'DR'}-${db.walletLedgerEntries!.length + 1}`,
    transaction_group_id: params.transaction_group_id,
    wallet_id: w.id,
    owner_type: w.owner_type,
    owner_id: w.owner_id,
    owner_name: w.owner_name,
    bucket: params.bucket,
    entry_type: params.entry_type,
    amount_kes: fromCents(amountCents),
    balance_after_kes: bucketSnapshot,
    category: params.category,
    source_type: params.source_type,
    source_id: params.source_id,
    external_reference: params.external_reference,
    narration: params.narration,
    created_by_id: params.actor_id || 'system',
    created_by_role: params.actor_role || 'system',
    metadata: params.metadata,
    created_at: nowIso(),
  };

  db.walletLedgerEntries!.unshift(entry);
  return entry;
}

// =============================================================================
// PER-FACILITY INDEPENDENT BILLING & CREDIT ACCOUNTS
// =============================================================================
export function getOrInitFacilityBillingProfile(facilityId: string): FacilityBillingProfile {
  const db = ensureFinanceCollections();
  const existing = db.facilityBillingProfiles!.find((p) => p.facility_id === facilityId);
  if (existing) return existing;

  const settings = getCurrentFinanceSettings();
  const fac = db.pharmacies.find((p) => p.id === facilityId);
  const ts = nowIso();
  const profile: FacilityBillingProfile = {
    id: `FBP-${facilityId}`,
    facility_id: facilityId,
    facility_name: fac?.name || facilityId,
    facility_type: fac?.facility_type === 'professional_centre' ? 'professional_centre' : 'pharmacy',
    corporate_billing_enabled: true,
    corporate_agreement_ref: `AGR-${facilityId.slice(-6).toUpperCase()}`,
    fee_structure: 'percentage',
    corporate_commission_pct: settings.default_corporate_commission_pct,
    corporate_fixed_fee_kes: 0,
    monthly_subscription_fee_kes: 0,
    customer_order_commission_pct: settings.default_customer_commission_pct,
    consultation_commission_pct: settings.default_consultation_commission_pct,
    billing_frequency: 'monthly',
    invoice_due_days: 14,
    credit_limit_kes: settings.default_credit_limit_kes,
    grace_period_days: settings.default_grace_period_days,
    overdraft_allowed: false,
    pnd_trigger_threshold_kes: 0,
    auto_pnd_on_breach: settings.auto_pnd_enabled,
    auto_lift_pnd_on_clearance: true,
    partial_debt_recovery_pct: 100,
    version_no: 1,
    effective_from: ts,
    updated_by_id: 'system',
    updated_by_name: 'AfyaConnect Finance Policy',
    created_at: ts,
    updated_at: ts,
  };
  db.facilityBillingProfiles!.push(profile);
  return profile;
}

export function updateFacilityBillingProfile(
  facilityId: string,
  updates: Partial<FacilityBillingProfile>,
  actor: { id: string; name: string; role: string },
  changeReason = 'Updated contractual fee & credit rules'
): FacilityBillingProfile {
  const db = ensureFinanceCollections();
  const profile = getOrInitFacilityBillingProfile(facilityId);
  const before = { ...profile };
  const ts = nowIso();

  if (updates.corporate_billing_enabled !== undefined) {
    profile.corporate_billing_enabled = Boolean(updates.corporate_billing_enabled);
  }
  if (updates.corporate_agreement_ref !== undefined) {
    profile.corporate_agreement_ref = updates.corporate_agreement_ref;
  }
  if (updates.fee_structure !== undefined) {
    profile.fee_structure = updates.fee_structure as FacilityFeeStructure;
  }
  if (updates.corporate_commission_pct !== undefined) {
    profile.corporate_commission_pct = Math.max(0, Math.min(100, Number(updates.corporate_commission_pct)));
  }
  if (updates.corporate_fixed_fee_kes !== undefined) {
    profile.corporate_fixed_fee_kes = Math.max(0, fromCents(toCents(Number(updates.corporate_fixed_fee_kes))));
  }
  if (updates.monthly_subscription_fee_kes !== undefined) {
    profile.monthly_subscription_fee_kes = Math.max(
      0,
      fromCents(toCents(Number(updates.monthly_subscription_fee_kes)))
    );
  }
  if (updates.customer_order_commission_pct !== undefined) {
    profile.customer_order_commission_pct = Math.max(0, Math.min(100, Number(updates.customer_order_commission_pct)));
  }
  if (updates.consultation_commission_pct !== undefined) {
    profile.consultation_commission_pct = Math.max(0, Math.min(100, Number(updates.consultation_commission_pct)));
  }
  if (updates.billing_frequency !== undefined) {
    profile.billing_frequency = updates.billing_frequency;
  }
  if (updates.invoice_due_days !== undefined) {
    profile.invoice_due_days = Math.max(1, Number(updates.invoice_due_days));
  }
  if (updates.credit_limit_kes !== undefined) {
    profile.credit_limit_kes = Math.max(0, fromCents(toCents(Number(updates.credit_limit_kes))));
  }
  if (updates.grace_period_days !== undefined) {
    profile.grace_period_days = Math.max(0, Number(updates.grace_period_days));
  }
  if (updates.overdraft_allowed !== undefined) {
    profile.overdraft_allowed = Boolean(updates.overdraft_allowed);
  }
  if (updates.pnd_trigger_threshold_kes !== undefined) {
    profile.pnd_trigger_threshold_kes = Math.max(0, fromCents(toCents(Number(updates.pnd_trigger_threshold_kes))));
  }
  if (updates.auto_pnd_on_breach !== undefined) {
    profile.auto_pnd_on_breach = Boolean(updates.auto_pnd_on_breach);
  }
  if (updates.auto_lift_pnd_on_clearance !== undefined) {
    profile.auto_lift_pnd_on_clearance = Boolean(updates.auto_lift_pnd_on_clearance);
  }
  if (updates.partial_debt_recovery_pct !== undefined) {
    profile.partial_debt_recovery_pct = Math.max(1, Math.min(100, Number(updates.partial_debt_recovery_pct)));
  }

  profile.version_no += 1;
  profile.effective_from = ts;
  profile.updated_by_id = actor.id;
  profile.updated_by_name = actor.name;
  profile.updated_at = ts;

  const history: PlatformFeeRuleHistory = {
    id: genRef('FEERULE'),
    facility_id: facilityId,
    version_no: profile.version_no,
    fee_structure: profile.fee_structure,
    corporate_commission_pct: profile.corporate_commission_pct,
    corporate_fixed_fee_kes: profile.corporate_fixed_fee_kes,
    monthly_subscription_fee_kes: profile.monthly_subscription_fee_kes,
    customer_order_commission_pct: profile.customer_order_commission_pct,
    consultation_commission_pct: profile.consultation_commission_pct,
    credit_limit_kes: profile.credit_limit_kes,
    grace_period_days: profile.grace_period_days,
    change_reason: changeReason,
    changed_by_id: actor.id,
    changed_by_name: actor.name,
    effective_from: ts,
    created_at: ts,
  };
  db.platformFeeRuleHistory!.unshift(history);

  // Sync credit account limits without changing existing historical fee records
  const creditAcc = getOrInitFacilityCreditAccount(facilityId);
  creditAcc.approved_credit_limit_kes = profile.credit_limit_kes;
  creditAcc.grace_period_days = profile.grace_period_days;
  creditAcc.overdraft_allowed = profile.overdraft_allowed;
  recalculateFacilityCreditAccount(facilityId);

  appendFinanceAudit({
    event_type: 'FACILITY_BILLING_PROFILE_UPDATED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    facility_id: facilityId,
    entity_type: 'facility_billing_profile',
    entity_id: profile.id,
    summary: `Updated billing/credit rule v${profile.version_no} for ${profile.facility_name}. Corporate fee: ${profile.fee_structure} (${profile.corporate_commission_pct}% + KES ${profile.corporate_fixed_fee_kes}), Credit limit: KES ${profile.credit_limit_kes.toLocaleString()}`,
    before_state: before,
    after_state: profile,
  });

  storageManager.saveImmediate();
  return profile;
}

export function getOrInitFacilityCreditAccount(facilityId: string): FacilityCreditAccount {
  const db = ensureFinanceCollections();
  const existing = db.facilityCreditAccounts!.find((c) => c.facility_id === facilityId);
  if (existing) return existing;

  const profile = getOrInitFacilityBillingProfile(facilityId);
  const acc: FacilityCreditAccount = {
    id: `FCRED-${facilityId}`,
    facility_id: facilityId,
    facility_name: profile.facility_name,
    approved_credit_limit_kes: profile.credit_limit_kes,
    current_debt_kes: 0,
    overdue_debt_kes: 0,
    available_credit_kes: profile.credit_limit_kes,
    grace_period_days: profile.grace_period_days,
    overdraft_allowed: profile.overdraft_allowed,
    credit_status: 'in_good_standing',
    updated_at: nowIso(),
  };
  db.facilityCreditAccounts!.push(acc);
  return acc;
}

export function recalculateFacilityCreditAccount(facilityId: string): FacilityCreditAccount {
  const db = ensureFinanceCollections();
  const acc = getOrInitFacilityCreditAccount(facilityId);
  const profile = getOrInitFacilityBillingProfile(facilityId);
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: facilityId });

  acc.approved_credit_limit_kes = profile.credit_limit_kes;
  acc.grace_period_days = profile.grace_period_days;
  acc.overdraft_allowed = profile.overdraft_allowed;
  acc.current_debt_kes = Math.max(0, fromCents(toCents(acc.current_debt_kes)));

  // Overdue calculation: unpaid facility invoices past grace_expires_date OR oldest unpaid debt beyond grace_period_days
  const today = nowIso().slice(0, 10);
  const overdueInvoices = db.facilityPlatformInvoices!.filter(
    (inv) =>
      inv.facility_id === facilityId &&
      inv.balance_due_kes > 0 &&
      inv.status !== 'cancelled' &&
      inv.grace_expires_date < today
  );
  const overdueInvSum = overdueInvoices.reduce((s, inv) => addKes(s, inv.balance_due_kes), 0);

  let oldestUnpaidAt = acc.oldest_unpaid_debt_at;
  if (acc.current_debt_kes <= 0) {
    acc.oldest_unpaid_debt_at = undefined;
    oldestUnpaidAt = undefined;
  }

  let debtPastGrace = 0;
  if (acc.current_debt_kes > 0 && oldestUnpaidAt) {
    const graceCutoff = new Date(oldestUnpaidAt).getTime() + profile.grace_period_days * 86400000;
    if (Date.now() > graceCutoff) {
      debtPastGrace = acc.current_debt_kes;
    }
  }

  acc.overdue_debt_kes = Math.min(
    Math.max(overdueInvSum, debtPastGrace),
    Math.max(acc.current_debt_kes, overdueInvSum)
  );
  acc.available_credit_kes = Math.max(0, subKes(acc.approved_credit_limit_kes, acc.current_debt_kes));

  if (wallet.is_pnd_active && acc.overdue_debt_kes > 0) {
    acc.credit_status = 'overdue_pnd';
  } else if (acc.current_debt_kes > acc.approved_credit_limit_kes && !acc.overdraft_allowed) {
    acc.credit_status = 'limit_exceeded';
  } else if (acc.approved_credit_limit_kes > 0 && acc.current_debt_kes >= acc.approved_credit_limit_kes * 0.8) {
    acc.credit_status = 'near_limit';
  } else {
    acc.credit_status = 'in_good_standing';
  }

  acc.updated_at = nowIso();
  return acc;
}

// =============================================================================
// POST NO DEBIT (PND) ENGINE
// =============================================================================
export function getActivePndRestrictions(facilityId: string): FacilityAccountRestriction[] {
  const db = ensureFinanceCollections();
  return db.facilityAccountRestrictions!.filter((r) => r.facility_id === facilityId && r.is_active);
}

export function activateFacilityPnd(params: {
  facility_id: string;
  trigger_reason: FacilityAccountRestriction['trigger_reason'];
  reason_details: string;
  invoice_ref?: string;
  actor: { id: string; name: string; role: string };
}): FacilityAccountRestriction {
  const db = ensureFinanceCollections();
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: params.facility_id });
  const creditAcc = recalculateFacilityCreditAccount(params.facility_id);

  // Deduplicate identical active trigger unless manual
  const existingSame = db.facilityAccountRestrictions!.find(
    (r) =>
      r.facility_id === params.facility_id &&
      r.is_active &&
      r.trigger_reason === params.trigger_reason &&
      r.invoice_ref === params.invoice_ref
  );
  if (existingSame) return existingSame;

  const ts = nowIso();
  const restriction: FacilityAccountRestriction = {
    id: genRef('PND'),
    restriction_ref: `PND-${params.facility_id.slice(-4).toUpperCase()}-${Date.now().toString().slice(-5)}`,
    facility_id: params.facility_id,
    facility_name: wallet.owner_name,
    restriction_type: 'post_no_debit',
    trigger_reason: params.trigger_reason,
    reason_details: params.reason_details,
    debt_at_trigger_kes: creditAcc.current_debt_kes,
    invoice_ref: params.invoice_ref,
    is_active: true,
    activated_by_id: params.actor.id,
    activated_by_name: params.actor.name,
    activated_at: ts,
    created_at: ts,
  };

  db.facilityAccountRestrictions!.unshift(restriction);
  wallet.is_pnd_active = true;
  recalculateWalletDerived(wallet);
  recalculateFacilityCreditAccount(params.facility_id);

  appendFinanceAudit({
    event_type: 'PND_ACTIVATED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: params.facility_id,
    entity_type: 'facility_account_restriction',
    entity_id: restriction.id,
    summary: `Post No Debit (PND) activated for ${wallet.owner_name} (${params.trigger_reason}): ${params.reason_details}`,
    after_state: restriction,
  });

  pushFinanceNotification({
    recipient_role: 'admin',
    pharmacy_id: params.facility_id,
    category: 'critical',
    title: 'POST NO DEBIT – FINANCIAL ACCOUNT RESTRICTED',
    message: `Financial debits and withdrawals are restricted for ${wallet.owner_name}. Reason: ${params.reason_details}. Outstanding debt: KES ${creditAcc.current_debt_kes.toLocaleString()}.`,
    reference_id: restriction.id,
  });
  pushFinanceNotification({
    recipient_role: 'superadmin',
    pharmacy_id: params.facility_id,
    category: 'warning',
    title: `PND Activated: ${wallet.owner_name}`,
    message: `${params.reason_details} (Debt: KES ${creditAcc.current_debt_kes.toLocaleString()})`,
    reference_id: restriction.id,
  });

  storageManager.saveImmediate();
  return restriction;
}

export function liftFacilityPnd(params: {
  facility_id: string;
  restriction_id?: string;
  lift_reason: string;
  actor: { id: string; name: string; role: string };
  force?: boolean;
}): { lifted: FacilityAccountRestriction[]; remaining_active: FacilityAccountRestriction[] } {
  const db = ensureFinanceCollections();
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: params.facility_id });
  const creditAcc = recalculateFacilityCreditAccount(params.facility_id);

  const activeList = getActivePndRestrictions(params.facility_id);
  const targets = params.restriction_id
    ? activeList.filter((r) => r.id === params.restriction_id)
    : activeList;

  if (!params.force && creditAcc.overdue_debt_kes > 0) {
    throw new Error(
      `Cannot lift PND while overdue facility debt of KES ${creditAcc.overdue_debt_kes.toLocaleString()} remains unpaid.`
    );
  }

  const ts = nowIso();
  for (const r of targets) {
    r.is_active = false;
    r.lifted_by_id = params.actor.id;
    r.lifted_by_name = params.actor.name;
    r.lift_reason = params.lift_reason;
    r.lifted_at = ts;
  }

  const remaining = getActivePndRestrictions(params.facility_id);
  wallet.is_pnd_active = remaining.length > 0;
  recalculateWalletDerived(wallet);
  recalculateFacilityCreditAccount(params.facility_id);

  if (targets.length > 0 && remaining.length === 0) {
    appendFinanceAudit({
      event_type: 'PND_LIFTED',
      actor_id: params.actor.id,
      actor_name: params.actor.name,
      actor_role: params.actor.role,
      facility_id: params.facility_id,
      entity_type: 'facility_account_restriction',
      entity_id: targets[0].id,
      summary: `ACCOUNT RESTORED – Financial restrictions lifted for ${wallet.owner_name}: ${params.lift_reason}`,
    });

    pushFinanceNotification({
      recipient_role: 'admin',
      pharmacy_id: params.facility_id,
      category: 'info',
      title: 'ACCOUNT RESTORED – FINANCIAL RESTRICTIONS LIFTED',
      message: `All Post No Debit financial restrictions on ${wallet.owner_name} have been cleared (${params.lift_reason}). Withdrawals and normal financial debits are restored.`,
      reference_id: targets[0].id,
    });
  }

  storageManager.saveImmediate();
  return { lifted: targets, remaining_active: remaining };
}

export function evaluateFacilityPndState(
  facilityId: string,
  actor: { id: string; name: string; role: string } = { id: 'system', name: 'AfyaConnect Risk Engine', role: 'system' }
): { is_pnd_active: boolean; active_restrictions: FacilityAccountRestriction[] } {
  const db = ensureFinanceCollections();
  const profile = getOrInitFacilityBillingProfile(facilityId);
  const creditAcc = recalculateFacilityCreditAccount(facilityId);
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: facilityId });

  const today = nowIso().slice(0, 10);
  const overdueInvoices = db.facilityPlatformInvoices!.filter(
    (inv) =>
      inv.facility_id === facilityId &&
      inv.balance_due_kes > 0 &&
      inv.status !== 'cancelled' &&
      inv.grace_expires_date < today
  );

  for (const inv of overdueInvoices) {
    if (inv.status !== 'overdue') inv.status = 'overdue';
  }

  // Trigger checks (NEVER auto-PND solely for debt inside approved credit limit and grace period)
  if (profile.auto_pnd_on_breach) {
    if (creditAcc.current_debt_kes > profile.credit_limit_kes && !profile.overdraft_allowed) {
      activateFacilityPnd({
        facility_id: facilityId,
        trigger_reason: 'credit_limit_exceeded',
        reason_details: `Facility debt (KES ${creditAcc.current_debt_kes.toLocaleString()}) exceeded approved credit limit (KES ${profile.credit_limit_kes.toLocaleString()}).`,
        actor,
      });
    }
    if (overdueInvoices.length > 0) {
      const firstInv = overdueInvoices[0];
      activateFacilityPnd({
        facility_id: facilityId,
        trigger_reason: 'overdue_invoice_past_grace',
        reason_details: `Platform invoice ${firstInv.invoice_number} (KES ${firstInv.balance_due_kes.toLocaleString()} due) is past due date and ${profile.grace_period_days}-day grace period.`,
        invoice_ref: firstInv.invoice_number,
        actor,
      });
    } else if (creditAcc.overdue_debt_kes > 0 && creditAcc.oldest_unpaid_debt_at) {
      activateFacilityPnd({
        facility_id: facilityId,
        trigger_reason: 'debt_recovery_breach',
        reason_details: `Outstanding platform fee debt of KES ${creditAcc.overdue_debt_kes.toLocaleString()} remained unpaid past ${profile.grace_period_days}-day grace period.`,
        actor,
      });
    }
  }

  // Auto-lift ONLY if overdue_debt == 0 AND current_debt == 0 (or within limit & 0 overdue) AND no manual restrictions exist
  const active = getActivePndRestrictions(facilityId);
  const hasManualHold = active.some(
    (r) => r.trigger_reason === 'manual_superadmin_hold' || r.trigger_reason === 'fraud_dispute_review'
  );
  const canAutoLift =
    profile.auto_lift_pnd_on_clearance &&
    active.length > 0 &&
    !hasManualHold &&
    creditAcc.current_debt_kes === 0 &&
    creditAcc.overdue_debt_kes === 0 &&
    overdueInvoices.length === 0;

  if (canAutoLift) {
    liftFacilityPnd({
      facility_id: facilityId,
      lift_reason: 'All facility debt & overdue invoices verified cleared.',
      actor,
    });
  }

  const finalActive = getActivePndRestrictions(facilityId);
  wallet.is_pnd_active = finalActive.length > 0;
  recalculateWalletDerived(wallet);
  return { is_pnd_active: wallet.is_pnd_active, active_restrictions: finalActive };
}

export function getFacilityPndErrorPayload(facilityId: string) {
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: facilityId });
  const creditAcc = recalculateFacilityCreditAccount(facilityId);
  const activeRestrictions = getActivePndRestrictions(facilityId);
  const overdueInvs = ensureFinanceCollections().facilityPlatformInvoices!.filter(
    (i) => i.facility_id === facilityId && i.balance_due_kes > 0 && i.status !== 'cancelled'
  );
  const primary = activeRestrictions[0];
  return {
    code: 'POST_NO_DEBIT_ACTIVE',
    banner: 'POST NO DEBIT – FINANCIAL ACCOUNT RESTRICTED',
    facility_id: facilityId,
    facility_name: wallet.owner_name,
    reason: primary?.reason_details || 'Financial debit restriction active.',
    trigger_reason: primary?.trigger_reason,
    invoice_ref: primary?.invoice_ref || overdueInvs[0]?.invoice_number,
    activated_at: primary?.activated_at,
    outstanding_debt_kes: creditAcc.current_debt_kes,
    overdue_debt_kes: creditAcc.overdue_debt_kes,
    amount_required_to_clear_kes: Math.max(creditAcc.overdue_debt_kes, creditAcc.current_debt_kes),
  };
}

// =============================================================================
// CUSTOMER PAYMENT ALLOCATION TO WALLETS (24-HOUR SETTLEMENT HOLDING)
// =============================================================================
export function allocateVerifiedPaymentToWallet(params: {
  source_payment_id: string;
  source_type: SettlementTransaction['source_type'];
  source_id: string;
  facility_id: string;
  gross_amount_kes: number;
  delivery_fee_kes?: number;
  external_reference?: string;
  narration?: string;
  holding_hours?: number;
  commission_pct_override?: number;
}): { duplicate: boolean; settlement?: SettlementTransaction; platform_fee_kes: number; facility_net_kes: number } {
  const db = ensureFinanceCollections();
  const grossCents = toCents(params.gross_amount_kes);
  if (grossCents <= 0) {
    return { duplicate: false, platform_fee_kes: 0, facility_net_kes: 0 };
  }

  // Strict Idempotency Gate
  const existing = db.settlementTransactions!.find(
    (s) =>
      s.owner_type === 'facility' &&
      s.owner_id === params.facility_id &&
      s.source_type === params.source_type &&
      s.source_id === params.source_id
  );
  if (existing) {
    return {
      duplicate: true,
      settlement: existing,
      platform_fee_kes: existing.platform_fee_kes,
      facility_net_kes: existing.net_wallet_credit_kes,
    };
  }

  const profile = getOrInitFacilityBillingProfile(params.facility_id);
  const settings = getCurrentFinanceSettings();
  const holdingHours = params.holding_hours ?? settings.default_holding_hours ?? 24;

  const commissionPct =
    typeof params.commission_pct_override === 'number'
      ? Math.max(0, params.commission_pct_override)
      : params.source_type === 'consultation_appointment'
        ? profile.consultation_commission_pct
        : profile.customer_order_commission_pct;

  const deliveryFeeCents = Math.min(grossCents, Math.max(0, toCents(params.delivery_fee_kes || 0)));
  const productGrossCents = Math.max(0, grossCents - deliveryFeeCents);
  const platformFeeCents = Math.round((productGrossCents * commissionPct) / 100);
  const facilityNetCents = Math.max(0, productGrossCents - platformFeeCents);

  const facilityWallet = getOrCreateWallet({ owner_type: 'facility', owner_id: params.facility_id });
  const platformWallet = getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' });

  const ts = nowIso();
  const releaseAt = new Date(Date.now() + holdingHours * 3600 * 1000).toISOString();
  const txGroup = genRef('ALLOC');

  // Credit Facility Pending Settlement (incoming credits ALWAYS allowed even under PND!)
  if (facilityNetCents > 0) {
    postLedgerEntry({
      transaction_group_id: txGroup,
      wallet: facilityWallet,
      bucket: 'pending_settlement',
      entry_type: 'credit',
      amount_kes: fromCents(facilityNetCents),
      category: 'customer_payment_allocation',
      source_type: params.source_type,
      source_id: params.source_id,
      external_reference: params.external_reference,
      narration:
        params.narration ||
        `Verified customer payment net allocation (${holdingHours}h settlement hold) for ${params.source_type} ${params.source_id}`,
      metadata: {
        gross_kes: fromCents(grossCents),
        platform_fee_kes: fromCents(platformFeeCents),
        delivery_fee_kes: fromCents(deliveryFeeCents),
        commission_pct: commissionPct,
      },
    });
  }

  // Credit Platform Commission to Platform Treasury Wallet
  if (platformFeeCents > 0) {
    postLedgerEntry({
      transaction_group_id: txGroup,
      wallet: platformWallet,
      bucket: 'platform_revenue',
      entry_type: 'credit',
      amount_kes: fromCents(platformFeeCents),
      category: 'platform_commission',
      source_type: params.source_type,
      source_id: params.source_id,
      external_reference: params.external_reference,
      narration: `AfyaConnect ${commissionPct}% platform commission from ${facilityWallet.owner_name} (${params.source_id})`,
    });
  }

  const settlement: SettlementTransaction = {
    id: genRef('SETTLE'),
    settlement_ref: `STL-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
    wallet_id: facilityWallet.id,
    owner_type: 'facility',
    owner_id: params.facility_id,
    owner_name: facilityWallet.owner_name,
    source_payment_id: params.source_payment_id,
    source_type: params.source_type,
    source_id: params.source_id,
    gross_amount_kes: fromCents(grossCents),
    platform_fee_kes: fromCents(platformFeeCents),
    rider_share_kes: fromCents(deliveryFeeCents),
    net_wallet_credit_kes: fromCents(facilityNetCents),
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

  appendFinanceAudit({
    event_type: 'PAYMENT_ALLOCATED_TO_PENDING_SETTLEMENT',
    actor_id: 'system',
    actor_name: 'Payment Gateway Allocator',
    actor_role: 'system',
    facility_id: params.facility_id,
    entity_type: 'settlement_transaction',
    entity_id: settlement.id,
    summary: `Allocated KES ${fromCents(grossCents)} -> Facility Pending: KES ${fromCents(facilityNetCents)}, Platform Fee: KES ${fromCents(platformFeeCents)}, Delivery Reserved: KES ${fromCents(deliveryFeeCents)}.`,
  });

  storageManager.saveImmediate();
  return {
    duplicate: false,
    settlement,
    platform_fee_kes: fromCents(platformFeeCents),
    facility_net_kes: fromCents(facilityNetCents),
  };
}

// =============================================================================
// RIDER DELIVERY EARNINGS ALLOCATION ON VERIFIED POD COMPLETION
// =============================================================================
export function creditRiderEarningsOnVerifiedDelivery(params: {
  courier_id: string;
  courier_name: string;
  delivery_task_id: string;
  order_code: string;
  customer_delivery_fee_kes: number;
  courier_payable_fee_kes: number;
  fleet_commission_kes: number;
  holding_hours?: number;
}): { duplicate: boolean; settlement?: SettlementTransaction; wallet: FinanceWallet } {
  const db = ensureFinanceCollections();
  const riderWallet = getOrCreateWallet({
    owner_type: 'rider',
    owner_id: params.courier_id,
    owner_name: params.courier_name,
    facility_type: 'rider',
  });

  const existing = db.settlementTransactions!.find(
    (s) =>
      s.owner_type === 'rider' &&
      s.owner_id === params.courier_id &&
      s.source_type === 'delivery_task' &&
      s.source_id === params.delivery_task_id
  );
  if (existing) {
    return { duplicate: true, settlement: existing, wallet: riderWallet };
  }

  const settings = getCurrentFinanceSettings();
  const holdingHours = params.holding_hours ?? settings.default_holding_hours ?? 24;
  const netCents = Math.max(0, toCents(params.courier_payable_fee_kes));
  const ts = nowIso();
  const releaseAt = new Date(Date.now() + holdingHours * 3600 * 1000).toISOString();
  const txGroup = genRef('RID-ALLOC');

  if (netCents > 0) {
    postLedgerEntry({
      transaction_group_id: txGroup,
      wallet: riderWallet,
      bucket: 'pending_settlement',
      entry_type: 'credit',
      amount_kes: fromCents(netCents),
      category: 'rider_delivery_earning',
      source_type: 'delivery_task',
      source_id: params.delivery_task_id,
      external_reference: params.order_code,
      narration: `Verified POD delivery earning for ${params.order_code} (${holdingHours}h holding period)`,
    });
  }

  const settlement: SettlementTransaction = {
    id: genRef('STL-RID'),
    settlement_ref: `RSTL-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
    wallet_id: riderWallet.id,
    owner_type: 'rider',
    owner_id: params.courier_id,
    owner_name: riderWallet.owner_name,
    source_payment_id: params.delivery_task_id,
    source_type: 'delivery_task',
    source_id: params.delivery_task_id,
    gross_amount_kes: params.customer_delivery_fee_kes,
    platform_fee_kes: params.fleet_commission_kes,
    rider_share_kes: fromCents(netCents),
    net_wallet_credit_kes: fromCents(netCents),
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

  pushFinanceNotification({
    recipient_role: 'courier',
    courier_id: params.courier_id,
    category: 'info',
    title: `Wallet Credited (Pending 24h Settlement): KES ${fromCents(netCents)}`,
    message: `Delivery ${params.order_code} verified. KES ${fromCents(netCents)} added to Pending Earnings and releases automatically to Available Balance after ${holdingHours} hours.`,
    reference_id: settlement.id,
  });

  storageManager.saveImmediate();
  return { duplicate: false, settlement, wallet: riderWallet };
}

// =============================================================================
// AUTOMATIC DEBT RECOVERY FROM ELIGIBLE AVAILABLE WALLET BALANCE
// =============================================================================
export function attemptAutomaticDebtRecovery(
  facilityId: string,
  actor: { id: string; name: string; role: string } = { id: 'system', name: 'Auto Debt Recovery Engine', role: 'system' }
): { recovered_kes: number; remaining_debt_kes: number } {
  const settings = getCurrentFinanceSettings();
  if (!settings.auto_debt_recovery_enabled) {
    const acc = recalculateFacilityCreditAccount(facilityId);
    return { recovered_kes: 0, remaining_debt_kes: acc.current_debt_kes };
  }

  const db = ensureFinanceCollections();
  const creditAcc = recalculateFacilityCreditAccount(facilityId);
  const debtCents = toCents(creditAcc.current_debt_kes);
  if (debtCents <= 0) {
    return { recovered_kes: 0, remaining_debt_kes: 0 };
  }

  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: facilityId });
  const platformWallet = getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' });
  const profile = getOrInitFacilityBillingProfile(facilityId);

  // Only recover from UNRESERVED Available Balance (never pending, disputed, or withdrawal-reserved)
  const withdrawableCents = toCents(wallet.withdrawable_balance_kes);
  if (withdrawableCents <= 0) {
    return { recovered_kes: 0, remaining_debt_kes: creditAcc.current_debt_kes };
  }

  const maxRecoverableCents = Math.round((withdrawableCents * profile.partial_debt_recovery_pct) / 100);
  const recoverCents = Math.min(debtCents, maxRecoverableCents);
  if (recoverCents <= 0) {
    return { recovered_kes: 0, remaining_debt_kes: creditAcc.current_debt_kes };
  }

  const recoverKes = fromCents(recoverCents);
  const nextDebtKes = fromCents(debtCents - recoverCents);
  const txGroup = genRef('DEBT-REC');

  postLedgerEntry({
    transaction_group_id: txGroup,
    wallet,
    bucket: 'available_balance',
    entry_type: 'debit',
    amount_kes: recoverKes,
    category: 'debt_recovery',
    source_type: 'facility_debt_recovery',
    source_id: creditAcc.id,
    narration: `Automatic recovery of outstanding AfyaConnect debt from available wallet balance (Debt: KES ${creditAcc.current_debt_kes} -> KES ${nextDebtKes})`,
    actor_id: actor.id,
    actor_role: actor.role,
  });
  postLedgerEntry({
    transaction_group_id: txGroup,
    wallet: platformWallet,
    bucket: 'platform_revenue',
    entry_type: 'credit',
    amount_kes: recoverKes,
    category: 'debt_recovery',
    source_type: 'facility_debt_recovery',
    source_id: creditAcc.id,
    narration: `Automatic debt recovery received from ${wallet.owner_name}`,
    actor_id: actor.id,
    actor_role: actor.role,
  });

  creditAcc.current_debt_kes = nextDebtKes;

  // Also apply recovered funds to oldest unpaid invoices chronologically
  let remainingToApplyCents = recoverCents;
  const openInvoices = db.facilityPlatformInvoices!
    .filter((i) => i.facility_id === facilityId && i.balance_due_kes > 0 && i.status !== 'cancelled')
    .sort((a, b) => new Date(a.issued_at).getTime() - new Date(b.issued_at).getTime());

  for (const inv of openInvoices) {
    if (remainingToApplyCents <= 0) break;
    const dueCents = toCents(inv.balance_due_kes);
    const applyCents = Math.min(dueCents, remainingToApplyCents);
    inv.amount_paid_kes = fromCents(toCents(inv.amount_paid_kes) + applyCents);
    inv.balance_due_kes = fromCents(Math.max(0, toCents(inv.total_amount_kes) - toCents(inv.amount_paid_kes)));
    inv.status = inv.balance_due_kes <= 0 ? 'paid' : 'partially_paid';
    if (inv.balance_due_kes <= 0) inv.paid_at = nowIso();
    inv.updated_at = nowIso();
    remainingToApplyCents -= applyCents;
  }

  const debtEntry: FacilityDebtLedgerEntry = {
    id: genRef('DEBT'),
    debt_ref: `DREC-${Date.now().toString().slice(-6)}`,
    facility_id: facilityId,
    facility_name: wallet.owner_name,
    entry_type: 'debt_recovered_from_wallet',
    amount_kes: recoverKes,
    balance_after_kes: nextDebtKes,
    source_type: 'auto_wallet_recovery',
    source_id: txGroup,
    notes: `Auto-recovered KES ${recoverKes.toLocaleString()} from newly available balance.`,
    created_by_id: actor.id,
    created_at: nowIso(),
  };
  db.facilityDebtLedger!.unshift(debtEntry);

  recalculateFacilityCreditAccount(facilityId);
  evaluateFacilityPndState(facilityId, actor);

  appendFinanceAudit({
    event_type: 'AUTOMATIC_DEBT_RECOVERED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    facility_id: facilityId,
    entity_type: 'facility_credit_account',
    entity_id: creditAcc.id,
    summary: `Auto-recovered KES ${recoverKes.toLocaleString()} debt from ${wallet.owner_name}. Remaining debt: KES ${nextDebtKes.toLocaleString()}.`,
  });

  storageManager.saveImmediate();
  return { recovered_kes: recoverKes, remaining_debt_kes: nextDebtKes };
}

// =============================================================================
// 24-HOUR SETTLEMENT RELEASE PROCESSOR (IDEMPOTENT + RETRYABLE)
// =============================================================================
export function runSettlementReleaseProcessor(
  triggerMode: SettlementJobLog['trigger_mode'] = 'scheduled',
  asOfTimestamp?: string
): SettlementJobLog {
  const db = ensureFinanceCollections();
  const startedAt = nowIso();
  const cutoffMs = asOfTimestamp ? new Date(asOfTimestamp).getTime() : Date.now();

  let checkedCount = 0;
  let releasedCount = 0;
  let recoveredDebtCount = 0;
  let releasedCentsTotal = 0;
  let recoveredCentsTotal = 0;
  let failedCount = 0;
  const errors: string[] = [];
  const touchedFacilities = new Set<string>();

  const candidates = db.settlementTransactions!.filter(
    (s) => s.status === 'pending_settlement' && new Date(s.release_eligible_at).getTime() <= cutoffMs
  );

  for (const s of candidates) {
    checkedCount += 1;
    try {
      const wallet = getOrCreateWallet({
        owner_type: s.owner_type,
        owner_id: s.owner_id,
        owner_name: s.owner_name,
      });

      const netCents = toCents(s.net_wallet_credit_kes);
      const disputeHeldCents = Math.min(netCents, toCents(s.dispute_hold_kes || 0));
      const releasableCents = Math.max(0, netCents - disputeHeldCents);
      const txGroup = genRef('REL24H');

      if (releasableCents > 0) {
        const availToMoveCents = Math.min(releasableCents, toCents(wallet.pending_settlement_kes));
        if (availToMoveCents > 0) {
          const releaseKes = fromCents(availToMoveCents);
          postLedgerEntry({
            transaction_group_id: txGroup,
            wallet,
            bucket: 'pending_settlement',
            entry_type: 'debit',
            amount_kes: releaseKes,
            category: 'settlement_release',
            source_type: 'settlement_transaction',
            source_id: s.id,
            narration: `24h holding window matured: releasing ${s.settlement_ref} from pending_settlement`,
          });
          postLedgerEntry({
            transaction_group_id: txGroup,
            wallet,
            bucket: 'available_balance',
            entry_type: 'credit',
            amount_kes: releaseKes,
            category: 'settlement_release',
            source_type: 'settlement_transaction',
            source_id: s.id,
            narration: `24h holding window matured: ${s.settlement_ref} available in wallet`,
          });
          releasedCentsTotal += availToMoveCents;
        }
      }

      s.status = disputeHeldCents > 0 && releasableCents === 0 ? 'disputed_hold' : 'released';
      s.released_at = nowIso();
      s.updated_at = nowIso();
      releasedCount += 1;

      if (s.owner_type === 'facility') {
        touchedFacilities.add(s.owner_id);
      }
    } catch (err: any) {
      failedCount += 1;
      s.retry_count = (s.retry_count || 0) + 1;
      s.last_error = err?.message || 'Unknown settlement release error';
      errors.push(`${s.settlement_ref}: ${s.last_error}`);
    }
  }

  for (const facId of touchedFacilities) {
    const rec = attemptAutomaticDebtRecovery(facId);
    if (rec.recovered_kes > 0) {
      recoveredDebtCount += 1;
      recoveredCentsTotal += toCents(rec.recovered_kes);
    }
  }

  const jobLog: SettlementJobLog = {
    id: genRef('SJOB'),
    run_ref: `JOB-${Date.now().toString().slice(-6)}`,
    trigger_mode: triggerMode,
    checked_count: checkedCount,
    released_count: releasedCount,
    recovered_debt_count: recoveredDebtCount,
    released_amount_kes: fromCents(releasedCentsTotal),
    recovered_debt_kes: fromCents(recoveredCentsTotal),
    failed_count: failedCount,
    status: failedCount > 0 ? 'completed_with_errors' : 'completed',
    error_summary: errors.length > 0 ? errors.join('; ') : undefined,
    started_at: startedAt,
    completed_at: nowIso(),
  };

  db.settlementJobLogs!.unshift(jobLog);
  if (db.settlementJobLogs!.length > 200) {
    db.settlementJobLogs = db.settlementJobLogs!.slice(0, 200);
  }
  storageManager.saveImmediate();
  return jobLog;
}

// =============================================================================
// CORPORATE SERVICE FEE ENGINE (DEDUCTION FROM AVAILABLE + DEBT + CREDIT CAP)
// =============================================================================
export function checkCorporateCreditExposureAllowed(
  facilityId: string,
  expectedFeeKes = 0
): { allowed: boolean; reason?: string; code?: string } {
  const profile = getOrInitFacilityBillingProfile(facilityId);
  if (!profile.corporate_billing_enabled) {
    return { allowed: false, code: 'CORPORATE_BILLING_DISABLED', reason: 'Corporate billing is disabled for this facility.' };
  }

  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: facilityId });
  const creditAcc = recalculateFacilityCreditAccount(facilityId);
  const feeCents = Math.max(0, toCents(expectedFeeKes));
  const withdrawableCents = toCents(wallet.withdrawable_balance_kes);

  // If facility wallet covers the expected fee cleanly, exposure does NOT increase unsecured debt
  if (withdrawableCents >= feeCents) {
    return { allowed: true };
  }

  // If PND is active due to credit/overdue breach, reject new unsecured credit exposure beyond available funds
  if (wallet.is_pnd_active && !profile.overdraft_allowed) {
    return {
      allowed: false,
      code: 'POST_NO_DEBIT_CREDIT_FROZEN',
      reason: 'Facility is under Post No Debit (PND); new unsecured corporate fee credit is blocked until overdue balance is cleared.',
    };
  }

  const projectedShortfallCents = feeCents - withdrawableCents;
  const projectedDebtCents = toCents(creditAcc.current_debt_kes) + projectedShortfallCents;
  if (projectedDebtCents > toCents(profile.credit_limit_kes) && !profile.overdraft_allowed) {
    return {
      allowed: false,
      code: 'FACILITY_CREDIT_LIMIT_EXCEEDED',
      reason: `Projected platform fee debt (KES ${fromCents(projectedDebtCents).toLocaleString()}) exceeds approved facility credit limit (KES ${profile.credit_limit_kes.toLocaleString()}) and overdraft is not permitted.`,
    };
  }

  return { allowed: true };
}

export function calculateFacilityCorporateFee(profile: FacilityBillingProfile, grossAmountKes: number): number {
  const grossCents = Math.max(0, toCents(grossAmountKes));
  const fixedCents = Math.max(0, toCents(profile.corporate_fixed_fee_kes));
  const pctCents = Math.round((grossCents * Math.max(0, profile.corporate_commission_pct)) / 100);

  if (profile.fee_structure === 'fixed') return fromCents(fixedCents);
  if (profile.fee_structure === 'monthly_subscription') return 0; // billed on monthly invoice cycle
  if (profile.fee_structure === 'combined') return fromCents(pctCents + fixedCents);
  return fromCents(pctCents); // percentage
}

export function processCompletedCorporateServiceFee(params: {
  facility_id: string;
  corporate_client_id: string;
  corporate_client_name: string;
  corporate_member_id: string;
  member_name: string;
  service_type: string;
  service_reference_id: string;
  gross_amount_kes: number;
  corporate_covered_kes: number;
  customer_copay_kes: number;
  actor?: { id: string; name: string; role: string };
}): {
  duplicate: boolean;
  record: CorporateServiceFeeRecord;
  collected_kes: number;
  debt_created_kes: number;
  pnd_triggered: boolean;
} {
  const db = ensureFinanceCollections();

  // Idempotency by service_reference_id
  const existing = db.corporateServiceFeeRecords!.find(
    (r) => r.facility_id === params.facility_id && r.service_reference_id === params.service_reference_id
  );
  if (existing) {
    return {
      duplicate: true,
      record: existing,
      collected_kes: existing.fee_collected_from_wallet_kes,
      debt_created_kes: existing.fee_recorded_as_debt_kes,
      pnd_triggered: false,
    };
  }

  const profile = getOrInitFacilityBillingProfile(params.facility_id);
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: params.facility_id });
  const platformWallet = getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' });
  const creditAcc = recalculateFacilityCreditAccount(params.facility_id);
  const actor = params.actor || { id: 'system', name: 'Corporate Fee Engine', role: 'system' };

  const feeKes = calculateFacilityCorporateFee(profile, params.corporate_covered_kes || params.gross_amount_kes);
  const feeCents = toCents(feeKes);
  const withdrawableCents = toCents(wallet.withdrawable_balance_kes);

  // Deduct ONLY from Available Balance (never pending_settlement, disputed_amount, or reserved_withdrawal)
  const collectedCents = Math.min(feeCents, Math.max(0, withdrawableCents));
  const debtShortfallCents = Math.max(0, feeCents - collectedCents);

  const collectedKes = fromCents(collectedCents);
  const debtCreatedKes = fromCents(debtShortfallCents);
  const txGroup = genRef('CORP-FEE');
  const ts = nowIso();

  if (collectedCents > 0) {
    postLedgerEntry({
      transaction_group_id: txGroup,
      wallet,
      bucket: 'available_balance',
      entry_type: 'debit',
      amount_kes: collectedKes,
      category: 'corporate_service_fee',
      source_type: 'corporate_service_transaction',
      source_id: params.service_reference_id,
      narration: `AfyaConnect corporate fee (${profile.fee_structure}) deducted from available wallet for ${params.corporate_client_name}`,
      actor_id: actor.id,
      actor_role: actor.role,
    });
    postLedgerEntry({
      transaction_group_id: txGroup,
      wallet: platformWallet,
      bucket: 'platform_revenue',
      entry_type: 'credit',
      amount_kes: collectedKes,
      category: 'corporate_service_fee',
      source_type: 'corporate_service_transaction',
      source_id: params.service_reference_id,
      narration: `AfyaConnect corporate fee collected from ${wallet.owner_name} (${params.service_reference_id})`,
      actor_id: actor.id,
      actor_role: actor.role,
    });
  }

  let pndTriggered = false;
  if (debtShortfallCents > 0) {
    const newDebtCents = toCents(creditAcc.current_debt_kes) + debtShortfallCents;
    const newDebtKes = fromCents(newDebtCents);
    creditAcc.current_debt_kes = newDebtKes;
    if (!creditAcc.oldest_unpaid_debt_at) {
      creditAcc.oldest_unpaid_debt_at = ts;
    }

    const dueAt = new Date(Date.now() + profile.grace_period_days * 86400000).toISOString();
    const debtEntry: FacilityDebtLedgerEntry = {
      id: genRef('DEBT'),
      debt_ref: `DBT-${Date.now().toString().slice(-6)}`,
      facility_id: params.facility_id,
      facility_name: wallet.owner_name,
      entry_type: 'debt_incurred',
      amount_kes: debtCreatedKes,
      balance_after_kes: newDebtKes,
      source_type: 'corporate_service_fee',
      source_id: params.service_reference_id,
      due_at: dueAt,
      notes: `Uncollected portion of KES ${feeKes.toLocaleString()} AfyaConnect fee (Collected KES ${collectedKes.toLocaleString()} from available balance; KES ${debtCreatedKes.toLocaleString()} posted to debt ledger).`,
      created_by_id: actor.id,
      created_at: ts,
    };
    db.facilityDebtLedger!.unshift(debtEntry);

    recalculateFacilityCreditAccount(params.facility_id);

    if (newDebtCents > toCents(profile.credit_limit_kes) && !profile.overdraft_allowed && profile.auto_pnd_on_breach) {
      activateFacilityPnd({
        facility_id: params.facility_id,
        trigger_reason: 'credit_limit_exceeded',
        reason_details: `Facility debt (KES ${newDebtKes.toLocaleString()}) exceeded approved credit limit (KES ${profile.credit_limit_kes.toLocaleString()}).`,
        actor,
      });
      pndTriggered = true;
    }
  }

  const record: CorporateServiceFeeRecord = {
    id: genRef('CFEE'),
    tx_ref: txGroup,
    facility_id: params.facility_id,
    facility_name: wallet.owner_name,
    corporate_client_id: params.corporate_client_id,
    corporate_client_name: params.corporate_client_name,
    corporate_member_id: params.corporate_member_id,
    member_name: params.member_name,
    service_type: params.service_type,
    service_reference_id: params.service_reference_id,
    gross_amount_kes: params.gross_amount_kes,
    corporate_covered_kes: params.corporate_covered_kes,
    customer_copay_kes: params.customer_copay_kes,
    fee_structure_applied: profile.fee_structure,
    fee_rate_snapshot: {
      version_no: profile.version_no,
      corporate_commission_pct: profile.corporate_commission_pct,
      corporate_fixed_fee_kes: profile.corporate_fixed_fee_kes,
      monthly_subscription_fee_kes: profile.monthly_subscription_fee_kes,
    },
    platform_fee_kes: feeKes,
    fee_collected_from_wallet_kes: collectedKes,
    fee_recorded_as_debt_kes: debtCreatedKes,
    status: debtShortfallCents > 0 ? 'invoiced' : 'settled',
    completed_at: ts,
    created_at: ts,
  };
  db.corporateServiceFeeRecords!.unshift(record);

  appendFinanceAudit({
    event_type: 'CORPORATE_SERVICE_FEE_PROCESSED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    facility_id: params.facility_id,
    entity_type: 'corporate_service_fee_record',
    entity_id: record.id,
    summary: `Corporate fee KES ${feeKes} for ${params.service_reference_id}: Collected KES ${collectedKes} from available balance, Debt recorded KES ${debtCreatedKes}.`,
  });

  storageManager.saveImmediate();
  return { duplicate: false, record, collected_kes: collectedKes, debt_created_kes: debtCreatedKes, pnd_triggered: pndTriggered };
}

// =============================================================================
// FACILITY PLATFORM INVOICES & SUPERADMIN PAYMENT VERIFICATION
// =============================================================================
export function generateFacilityPlatformInvoice(params: {
  facility_id: string;
  invoice_type: FacilityPlatformInvoice['invoice_type'];
  billing_period_start?: string;
  billing_period_end?: string;
  custom_items?: Array<{ description: string; quantity: number; unit_amount_kes: number; source_tx_id?: string }>;
  due_date?: string;
  actor: { id: string; name: string; role: string };
}): FacilityPlatformInvoice {
  const db = ensureFinanceCollections();
  const profile = getOrInitFacilityBillingProfile(params.facility_id);
  const creditAcc = recalculateFacilityCreditAccount(params.facility_id);

  const items: FacilityPlatformInvoice['items'] = [];
  if (params.custom_items && params.custom_items.length > 0) {
    for (const ci of params.custom_items) {
      const unitCents = Math.max(0, toCents(ci.unit_amount_kes));
      const qty = Math.max(1, Math.round(ci.quantity || 1));
      items.push({
        id: genRef('FII'),
        description: ci.description,
        quantity: qty,
        unit_amount_kes: fromCents(unitCents),
        total_amount_kes: fromCents(unitCents * qty),
        source_tx_id: ci.source_tx_id,
      });
    }
  } else {
    // Pull unbilled corporate fee debt or monthly subscription fee
    if (
      (params.invoice_type === 'corporate_commission' || params.invoice_type === 'combined_platform_dues') &&
      creditAcc.current_debt_kes > 0
    ) {
      items.push({
        id: genRef('FII'),
        description: `Uncollected AfyaConnect Corporate Service Fees / Outstanding Platform Debt`,
        quantity: 1,
        unit_amount_kes: creditAcc.current_debt_kes,
        total_amount_kes: creditAcc.current_debt_kes,
      });
    }
    if (
      (params.invoice_type === 'subscription' || params.invoice_type === 'combined_platform_dues') &&
      profile.monthly_subscription_fee_kes > 0
    ) {
      items.push({
        id: genRef('FII'),
        description: `Monthly Platform Subscription Fee (${profile.facility_name})`,
        quantity: 1,
        unit_amount_kes: profile.monthly_subscription_fee_kes,
        total_amount_kes: profile.monthly_subscription_fee_kes,
      });
    }
  }

  if (items.length === 0) {
    throw new Error('No billable outstanding fees, debt, or subscription charges found for this facility.');
  }

  const subtotalCents = items.reduce((s, it) => s + toCents(it.total_amount_kes), 0);
  const ts = nowIso();
  const dueDate =
    params.due_date || new Date(Date.now() + profile.invoice_due_days * 86400000).toISOString().slice(0, 10);
  const graceDate = new Date(
    new Date(dueDate).getTime() + profile.grace_period_days * 86400000
  )
    .toISOString()
    .slice(0, 10);

  const inv: FacilityPlatformInvoice = {
    id: genRef('FINV'),
    invoice_number: `AFY-INV-${1000 + db.facilityPlatformInvoices!.length + 1}`,
    facility_id: params.facility_id,
    facility_name: profile.facility_name,
    invoice_type: params.invoice_type,
    billing_period_start: params.billing_period_start || ts.slice(0, 10),
    billing_period_end: params.billing_period_end || ts.slice(0, 10),
    items,
    subtotal_kes: fromCents(subtotalCents),
    tax_kes: 0,
    total_amount_kes: fromCents(subtotalCents),
    amount_paid_kes: 0,
    balance_due_kes: fromCents(subtotalCents),
    due_date: dueDate,
    grace_expires_date: graceDate,
    status: 'issued',
    issued_by_id: params.actor.id,
    issued_by_name: params.actor.name,
    issued_at: ts,
    created_at: ts,
    updated_at: ts,
  };

  db.facilityPlatformInvoices!.unshift(inv);

  // If subscription invoice added new fee obligation not already in debt ledger, record debt
  if (params.invoice_type === 'subscription' && profile.monthly_subscription_fee_kes > 0) {
    const newDebtCents = toCents(creditAcc.current_debt_kes) + toCents(profile.monthly_subscription_fee_kes);
    creditAcc.current_debt_kes = fromCents(newDebtCents);
    if (!creditAcc.oldest_unpaid_debt_at) creditAcc.oldest_unpaid_debt_at = ts;
    db.facilityDebtLedger!.unshift({
      id: genRef('DEBT'),
      debt_ref: `SUB-${Date.now().toString().slice(-6)}`,
      facility_id: params.facility_id,
      facility_name: profile.facility_name,
      entry_type: 'debt_incurred',
      amount_kes: profile.monthly_subscription_fee_kes,
      balance_after_kes: creditAcc.current_debt_kes,
      source_type: 'facility_subscription_invoice',
      source_id: inv.id,
      due_at: dueDate,
      notes: `Issued monthly subscription invoice ${inv.invoice_number}`,
      created_by_id: params.actor.id,
      created_at: ts,
    });
    recalculateFacilityCreditAccount(params.facility_id);
  }

  pushFinanceNotification({
    recipient_role: 'admin',
    pharmacy_id: params.facility_id,
    category: 'info',
    title: `New AfyaConnect Platform Invoice: ${inv.invoice_number}`,
    message: `Invoice ${inv.invoice_number} issued for KES ${inv.total_amount_kes.toLocaleString()} (Due ${inv.due_date}).`,
    reference_id: inv.id,
  });

  appendFinanceAudit({
    event_type: 'FACILITY_INVOICE_ISSUED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: params.facility_id,
    entity_type: 'facility_platform_invoice',
    entity_id: inv.id,
    summary: `Issued invoice ${inv.invoice_number} for KES ${inv.total_amount_kes.toLocaleString()} (${inv.invoice_type}).`,
  });

  storageManager.saveImmediate();
  return inv;
}

export function submitFacilityInvoicePayment(params: {
  invoice_id: string;
  facility_id: string;
  submitted_amount_kes: number;
  payment_channel: FacilityInvoicePaymentSubmission['payment_channel'];
  external_payment_ref: string;
  evidence_url?: string;
  evidence_filename?: string;
  actor: { id: string; name: string; role: string };
}): FacilityInvoicePaymentSubmission {
  const db = ensureFinanceCollections();
  const inv = db.facilityPlatformInvoices!.find((i) => i.id === params.invoice_id);
  if (!inv) throw new Error('Facility invoice not found.');
  if (inv.facility_id !== params.facility_id) throw new Error('Cross-facility invoice payment submission denied.');
  if (inv.status === 'paid' || inv.balance_due_kes <= 0) {
    throw new Error('This invoice is already fully paid.');
  }

  const amountCents = toCents(params.submitted_amount_kes);
  if (amountCents <= 0) throw new Error('Submitted payment amount must be greater than zero.');
  if (!params.external_payment_ref || !params.external_payment_ref.trim()) {
    throw new Error('Bank / M-Pesa transaction reference is required.');
  }

  const cleanRef = params.external_payment_ref.trim();
  const duplicatePendingOrVerified = db.facilityInvoicePaymentSubmissions!.find(
    (s) =>
      s.external_payment_ref.toLowerCase() === cleanRef.toLowerCase() &&
      s.status !== 'rejected'
  );
  if (duplicatePendingOrVerified) {
    throw new Error(`Payment reference "${cleanRef}" has already been submitted (${duplicatePendingOrVerified.submission_ref}).`);
  }

  const ts = nowIso();
  const submission: FacilityInvoicePaymentSubmission = {
    id: genRef('INVPAY'),
    submission_ref: `SUB-${Date.now().toString().slice(-6)}`,
    invoice_id: inv.id,
    invoice_number: inv.invoice_number,
    facility_id: inv.facility_id,
    facility_name: inv.facility_name,
    submitted_amount_kes: fromCents(amountCents),
    payment_channel: params.payment_channel,
    payment_provider:
      params.payment_channel === 'mpesa_paybill' || params.payment_channel === 'sasapay' ? 'SasaPay' : undefined,
    paybill_number:
      params.payment_channel === 'mpesa_paybill' || params.payment_channel === 'sasapay' ? '756756' : undefined,
    paybill_account:
      params.payment_channel === 'mpesa_paybill' || params.payment_channel === 'sasapay' ? '500467' : undefined,
    external_payment_ref: cleanRef,
    evidence_url: params.evidence_url,
    evidence_filename: params.evidence_filename,
    status: 'submitted_pending_verification',
    submitted_by_id: params.actor.id,
    submitted_by_name: params.actor.name,
    created_at: ts,
    updated_at: ts,
  };

  // NOTE: Mark invoice as under_review — NEVER mark paid / clear debt / lift PND on submission!
  inv.status = 'under_review';
  inv.updated_at = ts;
  db.facilityInvoicePaymentSubmissions!.unshift(submission);

  pushFinanceNotification({
    recipient_role: 'superadmin',
    pharmacy_id: inv.facility_id,
    category: 'info',
    title: `Invoice Payment Verification Required: ${inv.invoice_number}`,
    message: `${inv.facility_name} submitted KES ${submission.submitted_amount_kes.toLocaleString()} (Ref: ${cleanRef}). Verify before allocation.`,
    reference_id: submission.id,
  });

  appendFinanceAudit({
    event_type: 'INVOICE_PAYMENT_SUBMITTED_FOR_VERIFICATION',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: inv.facility_id,
    entity_type: 'facility_invoice_payment',
    entity_id: submission.id,
    summary: `Facility submitted KES ${submission.submitted_amount_kes.toLocaleString()} for ${inv.invoice_number} (Ref: ${cleanRef}). Pending SuperAdmin verification.`,
  });

  storageManager.saveImmediate();
  return submission;
}

export function verifyFacilityInvoicePayment(params: {
  submission_id: string;
  action: 'verify_and_allocate' | 'reject' | 'request_evidence';
  verified_amount_kes?: number;
  notes?: string;
  actor: { id: string; name: string; role: string };
}): {
  submission: FacilityInvoicePaymentSubmission;
  invoice: FacilityPlatformInvoice;
  credit_account: FacilityCreditAccount;
  pnd_state: { is_pnd_active: boolean; active_restrictions: FacilityAccountRestriction[] };
} {
  const db = ensureFinanceCollections();
  const sub = db.facilityInvoicePaymentSubmissions!.find((s) => s.id === params.submission_id);
  if (!sub) throw new Error('Payment submission not found.');
  if (sub.status === 'verified_and_allocated') {
    throw new Error('Duplicate allocation prevented: This payment submission has already been verified and allocated.');
  }

  const inv = db.facilityPlatformInvoices!.find((i) => i.id === sub.invoice_id);
  if (!inv) throw new Error('Parent invoice not found.');

  const ts = nowIso();

  if (params.action === 'reject' || params.action === 'request_evidence') {
    sub.status = params.action === 'reject' ? 'rejected' : 'evidence_requested';
    sub.verified_by_id = params.actor.id;
    sub.verified_by_name = params.actor.name;
    sub.verification_notes = params.notes || (params.action === 'reject' ? 'Payment reference not matched in bank/M-Pesa settlement' : 'Additional proof required');
    sub.updated_at = ts;

    const today = ts.slice(0, 10);
    inv.status = inv.grace_expires_date < today && inv.balance_due_kes > 0 ? 'overdue' : inv.amount_paid_kes > 0 ? 'partially_paid' : 'issued';
    inv.updated_at = ts;

    pushFinanceNotification({
      recipient_role: 'admin',
      pharmacy_id: inv.facility_id,
      category: 'warning',
      title: `Invoice Payment ${params.action === 'reject' ? 'Rejected' : 'Needs Evidence'}: ${inv.invoice_number}`,
      message: sub.verification_notes,
      reference_id: sub.id,
    });

    appendFinanceAudit({
      event_type: params.action === 'reject' ? 'INVOICE_PAYMENT_REJECTED' : 'INVOICE_PAYMENT_EVIDENCE_REQUESTED',
      actor_id: params.actor.id,
      actor_name: params.actor.name,
      actor_role: params.actor.role,
      facility_id: inv.facility_id,
      entity_type: 'facility_invoice_payment',
      entity_id: sub.id,
      summary: `${params.action} for ${inv.invoice_number}: ${sub.verification_notes}`,
    });

    const pndState = evaluateFacilityPndState(inv.facility_id, params.actor);
    storageManager.saveImmediate();
    return {
      submission: sub,
      invoice: inv,
      credit_account: recalculateFacilityCreditAccount(inv.facility_id),
      pnd_state: pndState,
    };
  }

  // verify_and_allocate
  const verifiedCents = Math.min(
    toCents(inv.balance_due_kes),
    Math.max(0, toCents(params.verified_amount_kes ?? sub.submitted_amount_kes))
  );
  if (verifiedCents <= 0) {
    throw new Error('Verified allocation amount must be strictly positive.');
  }

  const verifiedKes = fromCents(verifiedCents);
  sub.status = 'verified_and_allocated';
  sub.verified_amount_kes = verifiedKes;
  sub.verified_by_id = params.actor.id;
  sub.verified_by_name = params.actor.name;
  sub.verification_notes = params.notes || `Independently verified against ${sub.payment_channel} ref ${sub.external_payment_ref}`;
  sub.allocated_at = ts;
  sub.updated_at = ts;

  inv.amount_paid_kes = addKes(inv.amount_paid_kes, verifiedKes);
  inv.balance_due_kes = Math.max(0, subKes(inv.total_amount_kes, inv.amount_paid_kes));
  inv.status = inv.balance_due_kes <= 0 ? 'paid' : 'partially_paid';
  if (inv.balance_due_kes <= 0) inv.paid_at = ts;
  inv.updated_at = ts;

  const creditAcc = getOrInitFacilityCreditAccount(inv.facility_id);
  const previousDebtCents = toCents(creditAcc.current_debt_kes);
  const debtReductionCents = Math.min(previousDebtCents, verifiedCents);
  creditAcc.current_debt_kes = fromCents(Math.max(0, previousDebtCents - debtReductionCents));

  const platformWallet = getOrCreateWallet({ owner_type: 'platform', owner_id: 'klinik_platform' });
  const txGroup = genRef('INV-ALLOC');
  postLedgerEntry({
    transaction_group_id: txGroup,
    wallet: platformWallet,
    bucket: 'platform_revenue',
    entry_type: 'credit',
    amount_kes: verifiedKes,
    category: 'invoice_payment_allocation',
    source_type: 'facility_invoice_payment',
    source_id: sub.id,
    external_reference: sub.external_payment_ref,
    narration: `Verified facility invoice payment ${inv.invoice_number} from ${inv.facility_name} (Ref: ${sub.external_payment_ref})`,
    actor_id: params.actor.id,
    actor_role: params.actor.role,
  });

  if (debtReductionCents > 0) {
    db.facilityDebtLedger!.unshift({
      id: genRef('DEBT'),
      debt_ref: `ICLR-${Date.now().toString().slice(-6)}`,
      facility_id: inv.facility_id,
      facility_name: inv.facility_name,
      entry_type: 'debt_cleared_via_invoice',
      amount_kes: fromCents(debtReductionCents),
      balance_after_kes: creditAcc.current_debt_kes,
      source_type: 'facility_invoice_payment',
      source_id: sub.id,
      notes: `Cleared KES ${fromCents(debtReductionCents).toLocaleString()} debt via verified invoice payment ${sub.external_payment_ref} on ${inv.invoice_number}.`,
      created_by_id: params.actor.id,
      created_at: ts,
    });
  }

  recalculateFacilityCreditAccount(inv.facility_id);
  const pndState = evaluateFacilityPndState(inv.facility_id, params.actor);

  appendFinanceAudit({
    event_type: 'INVOICE_PAYMENT_VERIFIED_AND_ALLOCATED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: inv.facility_id,
    entity_type: 'facility_invoice_payment',
    entity_id: sub.id,
    summary: `Verified & allocated KES ${verifiedKes.toLocaleString()} to ${inv.invoice_number}. Remaining debt: KES ${creditAcc.current_debt_kes.toLocaleString()}. PND active: ${pndState.is_pnd_active}`,
  });

  storageManager.saveImmediate();
  return {
    submission: sub,
    invoice: inv,
    credit_account: creditAcc,
    pnd_state: pndState,
  };
}

// =============================================================================
// WITHDRAWALS, PAYMENT DESTINATIONS & BATCH CSV/PDF PAYOUT ENGINE
// =============================================================================
export function createPaymentDestination(params: {
  owner_type: 'facility' | 'rider';
  owner_id: string;
  owner_name: string;
  channel_type: FinancePaymentDestination['channel_type'];
  account_name: string;
  account_number: string;
  bank_or_provider_name: string;
  branch_or_paybill?: string;
  is_default?: boolean;
  auto_verify?: boolean;
}): FinancePaymentDestination {
  const db = ensureFinanceCollections();
  const ts = nowIso();
  if (params.is_default) {
    db.financePaymentDestinations!
      .filter((d) => d.owner_type === params.owner_type && d.owner_id === params.owner_id)
      .forEach((d) => {
        d.is_default = false;
      });
  }
  const dest: FinancePaymentDestination = {
    id: genRef('PDEST'),
    owner_type: params.owner_type,
    owner_id: params.owner_id,
    owner_name: params.owner_name,
    channel_type: params.channel_type,
    account_name: params.account_name,
    account_number: params.account_number,
    bank_or_provider_name: params.bank_or_provider_name,
    branch_or_paybill: params.branch_or_paybill,
    verification_status: params.auto_verify ? 'verified' : 'pending',
    verified_at: params.auto_verify ? ts : undefined,
    is_default: Boolean(params.is_default || db.financePaymentDestinations!.filter((d) => d.owner_id === params.owner_id).length === 0),
    created_at: ts,
    updated_at: ts,
  };
  db.financePaymentDestinations!.unshift(dest);
  storageManager.saveImmediate();
  return dest;
}

export function submitWithdrawalRequest(params: {
  owner_type: 'facility' | 'rider';
  owner_id: string;
  destination_id: string;
  requested_amount_kes: number;
  actor: { id: string; name: string; role: string };
}): WithdrawalRequest {
  const db = ensureFinanceCollections();
  const wallet = getOrCreateWallet({ owner_type: params.owner_type, owner_id: params.owner_id });
  const settings = getCurrentFinanceSettings();

  if (params.owner_type === 'facility') {
    evaluateFacilityPndState(params.owner_id);
    if (wallet.is_pnd_active) {
      const pnd = getFacilityPndErrorPayload(params.owner_id);
      const err: any = new Error(
        `${pnd.banner}: ${pnd.reason} Outstanding debt: KES ${pnd.outstanding_debt_kes.toLocaleString()}.`
      );
      err.status = 403;
      err.pnd = pnd;
      throw err;
    }
  }

  const dest = db.financePaymentDestinations!.find(
    (d) => d.id === params.destination_id && d.owner_type === params.owner_type && d.owner_id === params.owner_id
  );
  if (!dest) throw new Error('Approved payment destination not found for this wallet.');
  if (dest.verification_status !== 'verified') {
    throw new Error('Payment destination must be verified by Finance before submitting withdrawal requests.');
  }

  const reqCents = toCents(params.requested_amount_kes);
  if (reqCents < toCents(settings.min_withdrawal_kes)) {
    throw new Error(`Minimum withdrawal amount is KES ${settings.min_withdrawal_kes.toLocaleString()}.`);
  }

  // Strictly enforce withdrawable balance (Available - Reserved)
  const withdrawableCents = toCents(wallet.withdrawable_balance_kes);
  if (reqCents > withdrawableCents) {
    throw new Error(
      `Insufficient withdrawable balance. Available: KES ${wallet.available_balance_kes.toLocaleString()}, Already Reserved: KES ${wallet.reserved_withdrawal_kes.toLocaleString()}, Withdrawable: KES ${wallet.withdrawable_balance_kes.toLocaleString()}.`
    );
  }

  const reqKes = fromCents(reqCents);
  const ts = nowIso();
  const wrId = genRef('WDR');
  const wrRef = `WDR-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;

  // Immediately reserve funds so concurrent requests cannot double-spend
  const txGroup = genRef('WDR-RES');
  postLedgerEntry({
    transaction_group_id: txGroup,
    wallet,
    bucket: 'reserved_withdrawal',
    entry_type: 'credit',
    amount_kes: reqKes,
    category: 'withdrawal_reservation',
    source_type: 'withdrawal_request',
    source_id: wrId,
    narration: `Reserved KES ${reqKes.toLocaleString()} for withdrawal request ${wrRef}`,
    actor_id: params.actor.id,
    actor_role: params.actor.role,
  });

  const hold: WalletHold = {
    id: genRef('HOLD'),
    hold_ref: `HLD-${wrRef}`,
    wallet_id: wallet.id,
    owner_id: wallet.owner_id,
    hold_type: 'withdrawal_reservation',
    amount_kes: reqKes,
    remaining_amount_kes: reqKes,
    source_bucket: 'available_balance',
    reference_type: 'withdrawal_request',
    reference_id: wrId,
    reason: `Withdrawal reservation for ${wrRef}`,
    status: 'active',
    created_by_id: params.actor.id,
    created_at: ts,
    updated_at: ts,
  };
  db.walletHolds!.unshift(hold);

  const wr: WithdrawalRequest = {
    id: wrId,
    withdrawal_ref: wrRef,
    wallet_id: wallet.id,
    owner_type: params.owner_type,
    owner_id: params.owner_id,
    owner_name: wallet.owner_name,
    destination_id: dest.id,
    destination_summary: `${dest.bank_or_provider_name} (${dest.channel_type.replace(/_/g, ' ')}) · ${dest.account_number}`,
    requested_amount_kes: reqKes,
    fee_kes: 0,
    net_payout_kes: reqKes,
    hold_id: hold.id,
    status: 'pending_approval',
    requested_by_id: params.actor.id,
    requested_by_name: params.actor.name,
    requested_at: ts,
    created_at: ts,
    updated_at: ts,
  };
  db.withdrawalRequests!.unshift(wr);

  appendFinanceAudit({
    event_type: 'WITHDRAWAL_REQUESTED_AND_RESERVED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: params.owner_type === 'facility' ? params.owner_id : undefined,
    entity_type: 'withdrawal_request',
    entity_id: wr.id,
    summary: `${wallet.owner_name} requested withdrawal ${wr.withdrawal_ref} for KES ${reqKes.toLocaleString()}. Funds reserved immediately.`,
  });

  dispatchNotification({
    event_key: `withdrawal_req:${wr.id}`,
    recipient_role: 'superadmin',
    recipient_roles: ['superadmin', 'finance_officer'],
    category: 'action_required',
    priority: 'pending_review',
    notification_type: 'withdrawal_request',
    workflow_type: 'withdrawal_approval',
    title: `New Withdrawal Request: ${wr.withdrawal_ref}`,
    message: `${wallet.owner_name} (${params.owner_type}) requested a payout of KES ${reqKes.toLocaleString()} to ${wr.destination_summary}.`,
    reference_id: wr.id,
    reference_number: wr.withdrawal_ref,
    entity_name: wallet.owner_name,
    primary_owner_role: 'Finance / Super Admin',
    escalation_role: 'Super Admin',
    required_action: 'Verify settlement balance, review request & process payout',
    action_label: 'Review Withdrawal Requests →',
    target_tab: 'finance:withdrawals',
    actor: params.actor,
  });

  storageManager.saveImmediate();
  return wr;
}

export function reviewWithdrawalRequest(params: {
  withdrawal_id: string;
  action: 'approve' | 'reject';
  rejection_reason?: string;
  actor: { id: string; name: string; role: string };
}): WithdrawalRequest {
  const db = ensureFinanceCollections();
  const wr = db.withdrawalRequests!.find((w) => w.id === params.withdrawal_id);
  if (!wr) throw new Error('Withdrawal request not found.');
  if (wr.status !== 'pending_approval') {
    throw new Error(`Withdrawal request is already ${wr.status}.`);
  }

  // Maker-Checker Rule: requester cannot approve their own withdrawal!
  if (params.action === 'approve' && wr.requested_by_id === params.actor.id) {
    throw new Error('Self-approval prohibited: A different authorized SuperAdmin or Finance Officer must approve this withdrawal.');
  }

  const wallet = getOrCreateWallet({ owner_type: wr.owner_type, owner_id: wr.owner_id });
  const ts = nowIso();

  if (params.action === 'reject') {
    // Release reserved funds cleanly
    const hold = db.walletHolds!.find((h) => h.id === wr.hold_id);
    if (hold && hold.status === 'active') {
      hold.status = 'released';
      hold.remaining_amount_kes = 0;
      hold.released_by_id = params.actor.id;
      hold.released_at = ts;
      hold.updated_at = ts;
    }

    postLedgerEntry({
      transaction_group_id: genRef('WDR-REJ'),
      wallet,
      bucket: 'reserved_withdrawal',
      entry_type: 'debit',
      amount_kes: wr.requested_amount_kes,
      category: 'withdrawal_release',
      source_type: 'withdrawal_request',
      source_id: wr.id,
      narration: `Released withdrawal reservation for rejected request ${wr.withdrawal_ref}`,
      actor_id: params.actor.id,
      actor_role: params.actor.role,
    });

    wr.status = 'rejected';
    wr.rejection_reason = params.rejection_reason || 'Rejected by Finance compliance review';
    wr.approved_by_id = params.actor.id;
    wr.approved_by_name = params.actor.name;
    wr.updated_at = ts;

    appendFinanceAudit({
      event_type: 'WITHDRAWAL_REJECTED',
      actor_id: params.actor.id,
      actor_name: params.actor.name,
      actor_role: params.actor.role,
      facility_id: wr.owner_type === 'facility' ? wr.owner_id : undefined,
      entity_type: 'withdrawal_request',
      entity_id: wr.id,
      summary: `Withdrawal ${wr.withdrawal_ref} rejected (${wr.rejection_reason}); reservation released.`,
    });

    syncNotificationLifecycle({
      event_key: `withdrawal_req:${wr.id}`,
      reference_id: wr.id,
      notification_types: ['withdrawal_request'],
      lifecycle_status: 'REJECTED',
      actor: params.actor,
      details: `Withdrawal rejected: ${wr.rejection_reason}`,
    });

    if (wr.owner_type === 'facility') {
      dispatchNotification({
        recipient_role: 'admin',
        recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'centre_finance_officer'],
        pharmacy_id: wr.owner_id,
        category: 'urgent',
        notification_type: 'system_info',
        workflow_type: 'governance_info',
        title: `Withdrawal Rejected: ${wr.withdrawal_ref}`,
        message: `Your withdrawal request of KES ${wr.requested_amount_kes.toLocaleString()} was rejected (${wr.rejection_reason}). Reserved funds have been released.`,
        reference_id: wr.id,
        reference_number: wr.withdrawal_ref,
        entity_name: wallet.owner_name,
        target_tab: 'finance:withdrawals',
        actor: params.actor,
      });
    }

    storageManager.saveImmediate();
    return wr;
  }

  // Approve: Re-verify PND status before queueing for payout batch
  if (wr.owner_type === 'facility') {
    evaluateFacilityPndState(wr.owner_id);
    if (wallet.is_pnd_active) {
      throw new Error('Cannot approve facility withdrawal while Post No Debit (PND) restriction is active.');
    }
  }

  wr.status = 'approved_queued_for_batch';
  wr.approved_by_id = params.actor.id;
  wr.approved_by_name = params.actor.name;
  wr.approved_at = ts;
  wr.updated_at = ts;

  appendFinanceAudit({
    event_type: 'WITHDRAWAL_APPROVED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: wr.owner_type === 'facility' ? wr.owner_id : undefined,
    entity_type: 'withdrawal_request',
    entity_id: wr.id,
    summary: `Approved withdrawal ${wr.withdrawal_ref} for KES ${wr.requested_amount_kes.toLocaleString()}; queued for payment batch.`,
  });

  syncNotificationLifecycle({
    event_key: `withdrawal_req:${wr.id}`,
    reference_id: wr.id,
    notification_types: ['withdrawal_request'],
    lifecycle_status: 'COMPLETED',
    actor: params.actor,
    details: `Withdrawal ${wr.withdrawal_ref} approved and queued for payout batch.`,
  });

  if (wr.owner_type === 'facility') {
    dispatchNotification({
      recipient_role: 'admin',
      recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'centre_finance_officer'],
      pharmacy_id: wr.owner_id,
      category: 'info',
      notification_type: 'system_info',
      workflow_type: 'governance_info',
      title: `Withdrawal Approved: ${wr.withdrawal_ref}`,
      message: `Withdrawal request of KES ${wr.requested_amount_kes.toLocaleString()} was approved and queued for payout batching.`,
      reference_id: wr.id,
      reference_number: wr.withdrawal_ref,
      entity_name: wallet.owner_name,
      target_tab: 'finance:withdrawals',
      actor: params.actor,
    });
  }

  storageManager.saveImmediate();
  return wr;
}

export function createWithdrawalBatch(params: {
  withdrawal_ids?: string[];
  actor: { id: string; name: string; role: string };
}): WithdrawalBatch {
  const db = ensureFinanceCollections();
  const approvedQueue = db.withdrawalRequests!.filter(
    (w) =>
      w.status === 'approved_queued_for_batch' &&
      (!params.withdrawal_ids || params.withdrawal_ids.length === 0 || params.withdrawal_ids.includes(w.id))
  );
  if (approvedQueue.length === 0) {
    throw new Error('No approved withdrawal requests queued for batching.');
  }

  const ts = nowIso();
  const batchId = genRef('BATCH');
  const batchNumber = `PAY-BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${db.withdrawalBatches!.length + 1}`;
  let totalCents = 0;

  const items: WithdrawalBatch['items'] = approvedQueue.map((w) => {
    const dest = db.financePaymentDestinations!.find((d) => d.id === w.destination_id);
    totalCents += toCents(w.net_payout_kes);
    w.batch_id = batchId;
    w.status = 'batch_exported';
    w.updated_at = ts;

    return {
      id: genRef('BITEM'),
      batch_id: batchId,
      withdrawal_id: w.id,
      withdrawal_ref: w.withdrawal_ref,
      owner_type: w.owner_type,
      owner_name: w.owner_name,
      channel_type: dest?.channel_type || 'mpesa_paybill',
      account_number: dest?.account_number || 'N/A',
      bank_or_provider_name: dest?.bank_or_provider_name || 'M-Pesa / Bank',
      amount_kes: w.net_payout_kes,
      status: 'queued',
    };
  });

  const batch: WithdrawalBatch = {
    id: batchId,
    batch_number: batchNumber,
    total_requests: items.length,
    total_amount_kes: fromCents(totalCents),
    status: 'exported',
    items,
    generated_by_id: params.actor.id,
    generated_by_name: params.actor.name,
    generated_at: ts,
  };
  db.withdrawalBatches!.unshift(batch);

  appendFinanceAudit({
    event_type: 'PAYMENT_BATCH_GENERATED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    entity_type: 'withdrawal_batch',
    entity_id: batch.id,
    summary: `Generated payout batch ${batch.batch_number} with ${items.length} request(s) totaling KES ${batch.total_amount_kes.toLocaleString()}.`,
  });

  storageManager.saveImmediate();
  return batch;
}

export function generateBatchCsv(batch: WithdrawalBatch): string {
  const header = [
    'BatchNumber',
    'WithdrawalRef',
    'OwnerType',
    'PayeeName',
    'PaymentChannel',
    'BankOrProvider',
    'AccountOrPaybillNumber',
    'AmountKES',
    'Currency',
    'Status',
    'PayoutReference',
  ].join(',');
  const rows = batch.items.map((it) =>
    [
      batch.batch_number,
      it.withdrawal_ref,
      it.owner_type,
      `"${it.owner_name.replace(/"/g, '""')}"`,
      it.channel_type,
      `"${it.bank_or_provider_name.replace(/"/g, '""')}"`,
      `"${it.account_number}"`,
      it.amount_kes.toFixed(2),
      'KES',
      it.status,
      it.payout_reference || '',
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function confirmWithdrawalPayout(params: {
  withdrawal_id: string;
  payout_reference: string;
  actor: { id: string; name: string; role: string };
}): WithdrawalRequest {
  const db = ensureFinanceCollections();
  const wr = db.withdrawalRequests!.find((w) => w.id === params.withdrawal_id);
  if (!wr) throw new Error('Withdrawal request not found.');
  if (wr.status === 'paid') {
    throw new Error(`Idempotency guard: Withdrawal ${wr.withdrawal_ref} is already marked PAID (${wr.payout_reference}).`);
  }
  if (!['approved_queued_for_batch', 'batch_exported'].includes(wr.status)) {
    throw new Error(`Withdrawal must be approved before confirming payout (current status: ${wr.status}).`);
  }
  if (!params.payout_reference || !params.payout_reference.trim()) {
    throw new Error('Verified bank / M-Pesa payout reference is required.');
  }

  const wallet = getOrCreateWallet({ owner_type: wr.owner_type, owner_id: wr.owner_id });
  if (wr.owner_type === 'facility' && wallet.is_pnd_active) {
    throw new Error('Cannot release withdrawal payout while facility PND is active.');
  }

  const ts = nowIso();
  const txGroup = genRef('WDR-PAY');
  const cleanRef = params.payout_reference.trim();

  // Single authoritative debit of Available Balance + release of Reserved Withdrawal
  postLedgerEntry({
    transaction_group_id: txGroup,
    wallet,
    bucket: 'reserved_withdrawal',
    entry_type: 'debit',
    amount_kes: wr.requested_amount_kes,
    category: 'withdrawal_payout',
    source_type: 'withdrawal_request',
    source_id: wr.id,
    external_reference: cleanRef,
    narration: `Released reservation for confirmed withdrawal payout ${wr.withdrawal_ref}`,
    actor_id: params.actor.id,
    actor_role: params.actor.role,
  });
  postLedgerEntry({
    transaction_group_id: txGroup,
    wallet,
    bucket: 'available_balance',
    entry_type: 'debit',
    amount_kes: wr.requested_amount_kes,
    category: 'withdrawal_payout',
    source_type: 'withdrawal_request',
    source_id: wr.id,
    external_reference: cleanRef,
    narration: `Confirmed payout of KES ${wr.net_payout_kes.toLocaleString()} for ${wr.withdrawal_ref} (Ref: ${cleanRef})`,
    actor_id: params.actor.id,
    actor_role: params.actor.role,
  });

  const hold = db.walletHolds!.find((h) => h.id === wr.hold_id);
  if (hold) {
    hold.status = 'applied_to_payout';
    hold.remaining_amount_kes = 0;
    hold.released_by_id = params.actor.id;
    hold.released_at = ts;
    hold.updated_at = ts;
  }

  wr.status = 'paid';
  wr.payout_reference = cleanRef;
  wr.paid_at = ts;
  wr.updated_at = ts;

  // Update batch item if present
  if (wr.batch_id) {
    const batch = db.withdrawalBatches!.find((b) => b.id === wr.batch_id);
    if (batch) {
      const bi = batch.items.find((i) => i.withdrawal_id === wr.id);
      if (bi) {
        bi.status = 'paid';
        bi.payout_reference = cleanRef;
      }
      const allPaid = batch.items.every((i) => i.status === 'paid');
      batch.status = allPaid ? 'completed' : 'partially_paid';
      if (allPaid) {
        batch.completed_by_id = params.actor.id;
        batch.completed_at = ts;
      }
    }
  }

  pushFinanceNotification({
    recipient_role: wr.owner_type === 'rider' ? 'courier' : 'admin',
    pharmacy_id: wr.owner_type === 'facility' ? wr.owner_id : undefined,
    courier_id: wr.owner_type === 'rider' ? wr.owner_id : undefined,
    category: 'info',
    title: `Withdrawal Payout Completed: ${wr.withdrawal_ref}`,
    message: `KES ${wr.net_payout_kes.toLocaleString()} has been paid to ${wr.destination_summary}. Reference: ${cleanRef}.`,
    reference_id: wr.id,
  });

  appendFinanceAudit({
    event_type: 'WITHDRAWAL_PAYOUT_CONFIRMED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: wr.owner_type === 'facility' ? wr.owner_id : undefined,
    entity_type: 'withdrawal_request',
    entity_id: wr.id,
    summary: `Confirmed payout KES ${wr.net_payout_kes.toLocaleString()} for ${wr.withdrawal_ref} (Ref: ${cleanRef}).`,
  });

  storageManager.saveImmediate();
  return wr;
}

// =============================================================================
// DISPUTES & REFUNDS (24H HOLD + POST-24H LATE DISPUTE CONTROLLED HOLD)
// =============================================================================
export function openFinancialDispute(params: {
  facility_id: string;
  settlement_id?: string;
  order_or_appointment_id: string;
  customer_id?: string;
  customer_name?: string;
  disputed_amount_kes: number;
  reason: string;
  evidence_urls?: string[];
  actor: { id: string; name: string; role: string };
}): FinanceDispute {
  const db = ensureFinanceCollections();
  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: params.facility_id });
  const disputedCents = toCents(params.disputed_amount_kes);
  if (disputedCents <= 0) throw new Error('Disputed amount must be strictly positive.');

  const settlement = params.settlement_id
    ? db.settlementTransactions!.find((s) => s.id === params.settlement_id)
    : db.settlementTransactions!.find(
        (s) => s.owner_type === 'facility' && s.owner_id === params.facility_id && s.source_id === params.order_or_appointment_id
      );

  const ts = nowIso();
  const dispId = genRef('DISP');
  const dispCode = `DSP-${Date.now().toString().slice(-6)}`;
  const txGroup = genRef('DISP-HLD');

  let originalBucket: FinanceDispute['original_bucket'] = 'pending_settlement';
  let holdAppliedCents = 0;
  let recoveryLiabilityCents = 0;

  if (settlement && settlement.status === 'pending_settlement') {
    // Still inside 24h pending window: hold ONLY disputed portion
    const maxHoldCents = Math.min(disputedCents, toCents(wallet.pending_settlement_kes));
    holdAppliedCents = maxHoldCents;
    settlement.dispute_hold_kes = addKes(settlement.dispute_hold_kes || 0, fromCents(holdAppliedCents));
    if (toCents(settlement.dispute_hold_kes) >= toCents(settlement.net_wallet_credit_kes)) {
      settlement.status = 'disputed_hold';
    }
    settlement.updated_at = ts;

    if (holdAppliedCents > 0) {
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'pending_settlement',
        entry_type: 'debit',
        amount_kes: fromCents(holdAppliedCents),
        category: 'dispute_hold',
        source_type: 'financial_dispute',
        source_id: dispId,
        narration: `Dispute ${dispCode}: held KES ${fromCents(holdAppliedCents)} from pending_settlement (${params.reason})`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'disputed_amount',
        entry_type: 'credit',
        amount_kes: fromCents(holdAppliedCents),
        category: 'dispute_hold',
        source_type: 'financial_dispute',
        source_id: dispId,
        narration: `Dispute ${dispCode}: locked KES ${fromCents(holdAppliedCents)} in disputed_amount`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
    }
  } else {
    // Late dispute raised AFTER 24h settlement release -> controlled hold on available_balance or recovery liability if already withdrawn
    originalBucket = 'available_balance';
    const withdrawableCents = toCents(wallet.withdrawable_balance_kes);
    holdAppliedCents = Math.min(disputedCents, Math.max(0, withdrawableCents));
    recoveryLiabilityCents = Math.max(0, disputedCents - holdAppliedCents);

    if (holdAppliedCents > 0) {
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'available_balance',
        entry_type: 'debit',
        amount_kes: fromCents(holdAppliedCents),
        category: 'dispute_hold',
        source_type: 'financial_dispute',
        source_id: dispId,
        narration: `Late dispute ${dispCode}: controlled hold of KES ${fromCents(holdAppliedCents)} from available_balance`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'disputed_amount',
        entry_type: 'credit',
        amount_kes: fromCents(holdAppliedCents),
        category: 'dispute_hold',
        source_type: 'financial_dispute',
        source_id: dispId,
        narration: `Late dispute ${dispCode}: KES ${fromCents(holdAppliedCents)} placed in disputed_amount`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
    }

    if (recoveryLiabilityCents > 0) {
      originalBucket = 'post_withdrawal_liability';
      const creditAcc = getOrInitFacilityCreditAccount(params.facility_id);
      creditAcc.current_debt_kes = addKes(creditAcc.current_debt_kes, fromCents(recoveryLiabilityCents));
      if (!creditAcc.oldest_unpaid_debt_at) creditAcc.oldest_unpaid_debt_at = ts;
      db.facilityDebtLedger!.unshift({
        id: genRef('DEBT'),
        debt_ref: `DLIAB-${Date.now().toString().slice(-6)}`,
        facility_id: params.facility_id,
        facility_name: wallet.owner_name,
        entry_type: 'debt_incurred',
        amount_kes: fromCents(recoveryLiabilityCents),
        balance_after_kes: creditAcc.current_debt_kes,
        source_type: 'late_dispute_recovery_liability',
        source_id: dispId,
        notes: `Post-withdrawal dispute liability for ${dispCode} (${params.order_or_appointment_id})`,
        created_by_id: params.actor.id,
        created_at: ts,
      });
      recalculateFacilityCreditAccount(params.facility_id);
    }
  }

  const dispute: FinanceDispute = {
    id: dispId,
    dispute_code: dispCode,
    settlement_id: settlement?.id,
    wallet_id: wallet.id,
    facility_id: params.facility_id,
    facility_name: wallet.owner_name,
    customer_id: params.customer_id,
    customer_name: params.customer_name,
    order_or_appointment_id: params.order_or_appointment_id,
    disputed_amount_kes: fromCents(disputedCents),
    original_bucket: originalBucket,
    recovery_liability_kes: fromCents(recoveryLiabilityCents),
    reason: params.reason,
    evidence_urls: params.evidence_urls || [],
    status: 'open',
    opened_by_id: params.actor.id,
    opened_by_role: params.actor.role,
    created_at: ts,
    updated_at: ts,
  };
  db.financeDisputes!.unshift(dispute);

  appendFinanceAudit({
    event_type: 'FINANCIAL_DISPUTE_OPENED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: params.facility_id,
    entity_type: 'financial_dispute',
    entity_id: dispute.id,
    summary: `Opened dispute ${dispCode} on ${params.order_or_appointment_id} for KES ${dispute.disputed_amount_kes.toLocaleString()} (Held: KES ${fromCents(holdAppliedCents)}, Liability: KES ${fromCents(recoveryLiabilityCents)}).`,
  });

  storageManager.saveImmediate();
  return dispute;
}

export function resolveFinancialDispute(params: {
  dispute_id: string;
  resolution: 'refund_customer' | 'release_to_facility';
  resolution_notes: string;
  actor: { id: string; name: string; role: string };
}): FinanceDispute {
  // Strict Governance: Only SuperAdmin / Finance Officer can release disputed funds!
  if (!['superadmin', 'finance_officer'].includes(params.actor.role)) {
    throw new Error('Forbidden: Only Klinik SuperAdmin or Finance Officer can resolve or release disputed funds.');
  }

  const db = ensureFinanceCollections();
  const dispute = db.financeDisputes!.find((d) => d.id === params.dispute_id);
  if (!dispute) throw new Error('Dispute record not found.');
  if (dispute.status.startsWith('resolved') || dispute.status === 'closed') {
    throw new Error('This dispute has already been resolved.');
  }

  const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: dispute.facility_id });
  const heldAmountKes = Math.min(
    dispute.disputed_amount_kes,
    wallet.disputed_amount_kes
  );
  const ts = nowIso();
  const txGroup = genRef('DISP-RES');

  if (params.resolution === 'refund_customer') {
    if (heldAmountKes > 0) {
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'disputed_amount',
        entry_type: 'debit',
        amount_kes: heldAmountKes,
        category: 'refund_debit',
        source_type: 'financial_dispute',
        source_id: dispute.id,
        narration: `Dispute ${dispute.dispute_code} resolved in favor of customer refund`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
    }
    dispute.status = 'resolved_refund_customer';
  } else {
    // Release disputed amount back to facility available_balance
    if (heldAmountKes > 0) {
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'disputed_amount',
        entry_type: 'debit',
        amount_kes: heldAmountKes,
        category: 'dispute_release',
        source_type: 'financial_dispute',
        source_id: dispute.id,
        narration: `Dispute ${dispute.dispute_code} released back to facility wallet`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
      postLedgerEntry({
        transaction_group_id: txGroup,
        wallet,
        bucket: 'available_balance',
        entry_type: 'credit',
        amount_kes: heldAmountKes,
        category: 'dispute_release',
        source_type: 'financial_dispute',
        source_id: dispute.id,
        narration: `Dispute ${dispute.dispute_code} funds released to available_balance`,
        actor_id: params.actor.id,
        actor_role: params.actor.role,
      });
    }
    if (dispute.recovery_liability_kes > 0) {
      const creditAcc = getOrInitFacilityCreditAccount(dispute.facility_id);
      creditAcc.current_debt_kes = Math.max(0, subKes(creditAcc.current_debt_kes, dispute.recovery_liability_kes));
      recalculateFacilityCreditAccount(dispute.facility_id);
    }
    dispute.status = 'resolved_release_facility';
  }

  dispute.resolved_by_id = params.actor.id;
  dispute.resolved_by_role = params.actor.role;
  dispute.resolution_notes = params.resolution_notes;
  dispute.resolved_at = ts;
  dispute.updated_at = ts;

  if (params.resolution === 'release_to_facility') {
    attemptAutomaticDebtRecovery(dispute.facility_id, params.actor);
  }

  appendFinanceAudit({
    event_type: 'FINANCIAL_DISPUTE_RESOLVED',
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    facility_id: dispute.facility_id,
    entity_type: 'financial_dispute',
    entity_id: dispute.id,
    summary: `Dispute ${dispute.dispute_code} resolved (${params.resolution}): ${params.resolution_notes}`,
  });

  storageManager.saveImmediate();
  return dispute;
}

// =============================================================================
// GLOBAL CONSOLIDATED READ-ONLY SUMMARY
// =============================================================================
export function getGlobalWalletConsolidatedSummary() {
  const db = ensureFinanceCollections();
  syncAllEntityWallets();

  const wallets = db.financeWallets!;
  const sumBucket = (list: FinanceWallet[], key: keyof FinanceWallet) =>
    fromCents(list.reduce((s, w) => s + toCents(Number(w[key] || 0)), 0));

  const platformWallets = wallets.filter((w) => w.owner_type === 'platform');
  const facilityWallets = wallets.filter((w) => w.owner_type === 'facility');
  const riderWallets = wallets.filter((w) => w.owner_type === 'rider');

  const creditAccounts = db.facilityCreditAccounts!;
  const totalDebtKes = fromCents(creditAccounts.reduce((s, c) => s + toCents(c.current_debt_kes), 0));
  const totalOverdueDebtKes = fromCents(creditAccounts.reduce((s, c) => s + toCents(c.overdue_debt_kes), 0));
  const activePndCount = facilityWallets.filter((w) => w.is_pnd_active).length;

  const corporateReceivablesKes = fromCents(
    (db.corporateClients || []).reduce((s, c) => s + toCents(c.current_balance_kes), 0)
  );
  const pendingRefundsKes = fromCents(
    (db.refundTransactions || [])
      .filter((r) => !['COMPLETED', 'FAILED', 'REJECTED'].includes(r.status))
      .reduce((s, r) => s + toCents(r.refund_amount_kes), 0)
  );

  return {
    read_only_notice:
      'Consolidated Read-Only View: Totals aggregate individual platform, facility, and rider ledger accounts. Platform revenue and client/rider payable balances are strictly segregated.',
    consolidated: {
      total_pending_settlement_kes: sumBucket(wallets, 'pending_settlement_kes'),
      total_available_balance_kes: sumBucket(wallets, 'available_balance_kes'),
      total_disputed_amount_kes: sumBucket(wallets, 'disputed_amount_kes'),
      total_reserved_withdrawal_kes: sumBucket(wallets, 'reserved_withdrawal_kes'),
      total_wallet_holdings_kes: sumBucket(wallets, 'total_balance_kes'),
    },
    breakdown: {
      platform_revenue: {
        wallet_count: platformWallets.length,
        available_kes: sumBucket(platformWallets, 'available_balance_kes'),
        total_kes: sumBucket(platformWallets, 'total_balance_kes'),
      },
      facilities: {
        wallet_count: facilityWallets.length,
        pending_settlement_kes: sumBucket(facilityWallets, 'pending_settlement_kes'),
        available_balance_kes: sumBucket(facilityWallets, 'available_balance_kes'),
        disputed_amount_kes: sumBucket(facilityWallets, 'disputed_amount_kes'),
        reserved_withdrawal_kes: sumBucket(facilityWallets, 'reserved_withdrawal_kes'),
        total_balance_kes: sumBucket(facilityWallets, 'total_balance_kes'),
        active_pnd_count: activePndCount,
      },
      riders: {
        wallet_count: riderWallets.length,
        pending_settlement_kes: sumBucket(riderWallets, 'pending_settlement_kes'),
        available_balance_kes: sumBucket(riderWallets, 'available_balance_kes'),
        disputed_amount_kes: sumBucket(riderWallets, 'disputed_amount_kes'),
        reserved_withdrawal_kes: sumBucket(riderWallets, 'reserved_withdrawal_kes'),
        total_balance_kes: sumBucket(riderWallets, 'total_balance_kes'),
      },
    },
    obligations: {
      total_facility_debt_kes: totalDebtKes,
      overdue_facility_debt_kes: totalOverdueDebtKes,
      corporate_receivables_kes: corporateReceivablesKes,
      pending_refunds_kes: pendingRefundsKes,
    },
  };
}

// =============================================================================
// FINANCIAL RECONCILIATION ENGINE (ALL 12 DISCREPANCY CHECKS)
// =============================================================================
export function runFinancialReconciliation(
  actor: { id: string; name: string; role: string } = { id: 'system', name: 'Reconciliation Engine', role: 'system' }
): {
  run_id: string;
  checked_at: string;
  summary: Record<string, number>;
  items: FinancialReconciliationItem[];
} {
  const db = ensureFinanceCollections();
  syncAllEntityWallets();

  const runId = genRef('RECON-RUN');
  const ts = nowIso();
  const items: FinancialReconciliationItem[] = [];

  const pushItem = (
    discrepancy_type: ReconciliationDiscrepancyType,
    severity: FinancialReconciliationItem['severity'],
    entity_type: string,
    entity_id: string,
    expected_kes: number,
    actual_kes: number,
    status: FinancialReconciliationItem['status'],
    details: string,
    facility_id?: string
  ) => {
    const fac = facility_id ? db.pharmacies.find((p) => p.id === facility_id) : undefined;
    items.push({
      id: genRef('RECON'),
      reconciliation_ref: `RCN-${items.length + 1}-${Date.now().toString().slice(-4)}`,
      run_id: runId,
      discrepancy_type,
      severity,
      facility_id,
      facility_name: fac?.name,
      entity_type,
      entity_id,
      expected_kes,
      actual_kes,
      variance_kes: subKes(expected_kes, actual_kes),
      status,
      details,
      created_at: ts,
    });
  };

  // 1. Succeeded customer orders & consultations vs settlement transactions
  for (const ord of (db.customerOrders || []).filter((o) => o.payment_status === 'paid' && String(o.payment_method) !== 'corporate')) {
    const stl = db.settlementTransactions!.find(
      (s) => s.source_type === 'customer_order' && s.source_id === ord.id
    );
    const total = Number(ord.total_amount ?? (ord as any).total_kes ?? 0);
    if (!stl) {
      pushItem(
        'payment_confirmed_not_credited',
        'critical',
        'customer_order',
        ord.id,
        total,
        0,
        'Unmatched',
        `Customer order ${ord.order_number || ord.id} is marked paid (KES ${total}) without a wallet settlement entry.`,
        ord.pharmacy_id
      );
    } else {
      pushItem(
        'matched',
        'info',
        'customer_order',
        ord.id,
        total,
        stl.gross_amount_kes,
        'Matched',
        `Customer order ${ord.order_number || ord.id} matched to settlement ${stl.settlement_ref}.`,
        ord.pharmacy_id
      );
    }
  }

  // 2. Delivered orders without rider earning settlement
  for (const task of (db.deliveryTasks || []).filter((t) => t.status === 'delivered')) {
    const earning = (db.courierEarnings || []).find((e) => e.delivery_task_id === task.id);
    const stl = db.settlementTransactions!.find((s) => s.source_type === 'delivery_task' && s.source_id === task.id);
    if (!earning || !stl) {
      pushItem(
        'order_delivered_no_settlement',
        'high',
        'delivery_task',
        task.id,
        task.courier_fee_kes || 150,
        stl ? stl.net_wallet_credit_kes : 0,
        'Unmatched',
        `Delivery task ${task.task_code || task.id} is delivered without synchronized courier wallet settlement.`,
        task.pharmacy_id
      );
    }
  }

  // 3. Pending settlements overdue past holding window
  const nowMs = Date.now();
  for (const s of db.settlementTransactions!.filter((x) => x.status === 'pending_settlement')) {
    if (new Date(s.release_eligible_at).getTime() + 60000 < nowMs) {
      pushItem(
        'pending_settlement_past_holding',
        'high',
        'settlement_transaction',
        s.id,
        s.net_wallet_credit_kes,
        0,
        'Unmatched',
        `Settlement ${s.settlement_ref} passed release time (${s.release_eligible_at}) and has not moved to available_balance.`,
        s.owner_type === 'facility' ? s.owner_id : undefined
      );
    }
  }

  // 4. Corporate transactions vs corporate fee records
  for (const ct of db.corporateTransactions || []) {
    const feeRec = db.corporateServiceFeeRecords!.find((f) => f.service_reference_id === ct.reference_id || f.service_reference_id === ct.id);
    if (!feeRec) {
      pushItem(
        'corporate_fee_uncollected',
        'high',
        'corporate_transaction',
        ct.id,
        ct.corporate_covered_kes,
        0,
        'Unmatched',
        `Corporate transaction ${ct.id} lacks an AfyaConnect platform fee calculation/collection record.`,
        ct.facility_id
      );
    }
  }

  // 5. Verified invoice payments vs invoice paid status
  for (const inv of db.facilityPlatformInvoices!) {
    const verifiedSum = db.facilityInvoicePaymentSubmissions!
      .filter((s) => s.invoice_id === inv.id && s.status === 'verified_and_allocated')
      .reduce((sum, s) => addKes(sum, s.verified_amount_kes || 0), 0);
    if (inv.status === 'paid' && toCents(verifiedSum) === 0 && toCents(inv.amount_paid_kes) === 0) {
      pushItem(
        'invoice_paid_not_cleared',
        'critical',
        'facility_platform_invoice',
        inv.id,
        inv.total_amount_kes,
        verifiedSum,
        'Unmatched',
        `Invoice ${inv.invoice_number} shows PAID with zero verified payment allocations.`,
        inv.facility_id
      );
    }
  }

  // 6 & 7. PND state vs Debt state anomalies
  for (const fac of db.pharmacies) {
    const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: fac.id });
    const cred = recalculateFacilityCreditAccount(fac.id);
    const activePnds = getActivePndRestrictions(fac.id);
    const hasManual = activePnds.some((r) => r.trigger_reason === 'manual_superadmin_hold' || r.trigger_reason === 'fraud_dispute_review');

    if (wallet.is_pnd_active && cred.current_debt_kes === 0 && cred.overdue_debt_kes === 0 && !hasManual) {
      pushItem(
        'pnd_active_debt_zero',
        'medium',
        'facility_wallet',
        wallet.id,
        0,
        cred.current_debt_kes,
        'Under Investigation',
        `Facility ${fac.name} has automated PND active despite 0 outstanding debt and no manual hold.`,
        fac.id
      );
    }
    if (cred.overdue_debt_kes > 0 && !wallet.is_pnd_active) {
      pushItem(
        'debt_overdue_no_pnd',
        'high',
        'facility_credit_account',
        cred.id,
        cred.overdue_debt_kes,
        0,
        'Unmatched',
        `Facility ${fac.name} has KES ${cred.overdue_debt_kes.toLocaleString()} overdue past grace period without active PND.`,
        fac.id
      );
    }
  }

  // 8. Duplicate payment callbacks check
  for (const cb of (db.callbackProcessingRecords || []).filter((c) => c.processing_status === 'DUPLICATE_IGNORED')) {
    pushItem(
      'duplicate_payment_callback',
      'low',
      'callback_processing_record',
      cb.id,
      0,
      0,
      'Duplicate',
      `Duplicate callback safely blocked for merchant ref ${cb.merchant_transaction_reference || 'N/A'}.`
    );
  }

  // 9. Withdrawal payouts vs ledger debits
  for (const wr of db.withdrawalRequests!.filter((w) => w.status === 'paid')) {
    const dr = db.walletLedgerEntries!.find(
      (l) => l.source_type === 'withdrawal_request' && l.source_id === wr.id && l.bucket === 'available_balance' && l.entry_type === 'debit'
    );
    if (!dr || toCents(dr.amount_kes) !== toCents(wr.requested_amount_kes)) {
      pushItem(
        'withdrawal_payout_mismatch',
        'critical',
        'withdrawal_request',
        wr.id,
        wr.requested_amount_kes,
        dr ? dr.amount_kes : 0,
        'Unmatched',
        `Paid withdrawal ${wr.withdrawal_ref} does not match a single available_balance debit entry.`,
        wr.owner_type === 'facility' ? wr.owner_id : undefined
      );
    }
  }

  // 10. Wallet Total Derivation Formula Integrity Check
  for (const w of db.financeWallets!) {
    const derivedTotal = fromCents(
      toCents(w.pending_settlement_kes) + toCents(w.available_balance_kes) + toCents(w.disputed_amount_kes)
    );
    if (toCents(derivedTotal) !== toCents(w.total_balance_kes) || toCents(w.reserved_withdrawal_kes) > toCents(w.available_balance_kes)) {
      pushItem(
        'ledger_balance_mismatch',
        'critical',
        'wallet',
        w.id,
        derivedTotal,
        w.total_balance_kes,
        'Unmatched',
        `Wallet ${w.wallet_code} total or reservation invariant failed verification.`,
        w.owner_type === 'facility' ? w.owner_id : undefined
      );
    }
  }

  // 11. Open dispute amount vs facility disputed bucket sanity
  for (const disp of db.financeDisputes!.filter((d) => d.status === 'open')) {
    const wallet = getOrCreateWallet({ owner_type: 'facility', owner_id: disp.facility_id });
    if (toCents(disp.disputed_amount_kes) > toCents(wallet.disputed_amount_kes) + toCents(disp.recovery_liability_kes)) {
      pushItem(
        'dispute_mismatch',
        'high',
        'financial_dispute',
        disp.id,
        disp.disputed_amount_kes,
        addKes(wallet.disputed_amount_kes, disp.recovery_liability_kes),
        'Under Investigation',
        `Open dispute ${disp.dispute_code} amount exceeds locked disputed funds + recovery liability.`,
        disp.facility_id
      );
    }
  }

  db.financialReconciliationItems = [...items, ...(db.financialReconciliationItems || [])].slice(0, 500);
  appendFinanceAudit({
    event_type: 'FINANCIAL_RECONCILIATION_EXECUTED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    entity_type: 'financial_reconciliation',
    entity_id: runId,
    summary: `Reconciliation run ${runId} evaluated ${items.length} check(s). Unmatched/Critical: ${items.filter((i) => i.status === 'Unmatched').length}.`,
  });
  storageManager.saveImmediate();

  return {
    run_id: runId,
    checked_at: ts,
    summary: {
      total_checked: items.length,
      matched: items.filter((i) => i.status === 'Matched').length,
      unmatched: items.filter((i) => i.status === 'Unmatched').length,
      duplicates: items.filter((i) => i.status === 'Duplicate').length,
      under_investigation: items.filter((i) => i.status === 'Under Investigation').length,
    },
    items,
  };
}
