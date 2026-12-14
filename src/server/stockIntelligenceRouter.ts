import express, { Request, Response } from 'express';
import {
  CapitalRecoveryItem,
  ExpiryBatchItem,
  ExpiryBucket,
  HealthScoreDimensionWeights,
  InventoryItem,
  MonthlyHealthScoreSnapshot,
  PersistedPurchaseOrder,
  PharmacyStockIntelligenceConfig,
  PurchasingRecommendationItem,
  PurchasingRecommendationStatus,
  Role,
  StockAgeingClass,
  StockAgeingItem,
  StockIntelligenceOverview,
  StockMovementLedgerEntry,
  StockNotificationThresholds,
  StocktakeLineItem,
  StocktakeSession,
  UserSession,
} from '../types/index.ts';
import { storageManager } from './storage.ts';
import { supabaseRepository, computeInventoryStockStatus } from './supabaseRepository.ts';
import { dispatchNotification, syncNotificationLifecycle } from './notifications/notificationEngine.ts';
import { isCentreStaffRole } from '../data/defaultCentreRbac.ts';

interface AuthedRequest extends Request {
  user?: UserSession;
}

export const stockIntelligenceRouter = express.Router();

const NAIROBI_TZ = 'Africa/Nairobi';

export const DEFAULT_STOCK_THRESHOLDS: StockNotificationThresholds = {
  slow_moving_alert_days: 31,
  non_moving_alert_days: 90,
  new_stock_grace_days: 30,
  expiry_warning_days: 90,
  high_non_moving_capital_kes: 250000,
  high_non_moving_pct: 25,
  stockout_cover_days: 7,
  stocktake_reminder_days: 30,
};

export const DEFAULT_HEALTH_SCORE_WEIGHTS: HealthScoreDimensionWeights = {
  inventory_movement: 25,
  expiry_management: 20,
  stock_availability: 15,
  replenishment_discipline: 15,
  inventory_reconciliation: 10,
  capital_utilisation: 15,
};

export function getNairobiTodayStr(refDate: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: NAIROBI_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(refDate);
}

export function getNairobiMonthKey(refDate: Date = new Date()): string {
  return getNairobiTodayStr(refDate).slice(0, 7);
}

export function toNairobiDateStr(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return getNairobiTodayStr(d);
}

export function diffDaysCalendar(laterYYYYMMDD: string, earlierYYYYMMDD: string): number {
  const [y1, m1, d1] = laterYYYYMMDD.split('-').map(Number);
  const [y2, m2, d2] = earlierYYYYMMDD.split('-').map(Number);
  const utc1 = Date.UTC(y1, (m1 || 1) - 1, d1 || 1);
  const utc2 = Date.UTC(y2, (m2 || 1) - 1, d2 || 1);
  return Math.floor((utc1 - utc2) / 86400000);
}

export function ensureStockIntelligenceCollections() {
  const db = storageManager.getState();
  if (!db.stockMovementLedger) db.stockMovementLedger = [];
  if (!db.stocktakes) db.stocktakes = [];
  if (!db.stockPurchaseOrders) db.stockPurchaseOrders = [];
  if (!db.stockIntelligenceConfigs) db.stockIntelligenceConfigs = [];
  if (!db.monthlyHealthSnapshots) db.monthlyHealthSnapshots = [];
  return db;
}

export function getOrCreatePharmacyStockConfig(pharmacyId: string): PharmacyStockIntelligenceConfig {
  const db = ensureStockIntelligenceCollections();
  let existing = db.stockIntelligenceConfigs!.find((c) => c.pharmacy_id === pharmacyId);
  if (!existing) {
    existing = {
      pharmacy_id: pharmacyId,
      feature_enabled: true,
      thresholds: { ...DEFAULT_STOCK_THRESHOLDS },
      score_weights: { ...DEFAULT_HEALTH_SCORE_WEIGHTS },
      updated_at: new Date().toISOString(),
    };
    db.stockIntelligenceConfigs!.push(existing);
  }
  return existing;
}

export function resolveEffectiveUnitCost(item: InventoryItem): {
  unitCost: number | null;
  method: 'weighted_average' | 'batch_specific' | 'missing';
  dataIncomplete: boolean;
  reason?: string;
} {
  if (
    item.costing_method === 'batch_specific' &&
    typeof item.purchase_cost_kes === 'number' &&
    Number.isFinite(item.purchase_cost_kes) &&
    item.purchase_cost_kes >= 0
  ) {
    return { unitCost: item.purchase_cost_kes, method: 'batch_specific', dataIncomplete: false };
  }
  if (
    typeof item.weighted_avg_cost_kes === 'number' &&
    Number.isFinite(item.weighted_avg_cost_kes) &&
    item.weighted_avg_cost_kes >= 0
  ) {
    return { unitCost: item.weighted_avg_cost_kes, method: 'weighted_average', dataIncomplete: false };
  }
  if (
    typeof item.purchase_cost_kes === 'number' &&
    Number.isFinite(item.purchase_cost_kes) &&
    item.purchase_cost_kes >= 0
  ) {
    return { unitCost: item.purchase_cost_kes, method: 'batch_specific', dataIncomplete: false };
  }
  return {
    unitCost: null,
    method: 'missing',
    dataIncomplete: true,
    reason: 'DATA INCOMPLETE: Purchase cost per unit not recorded',
  };
}

export function isBatchExpiredNairobi(item: Pick<InventoryItem, 'expiry_date' | 'status'>, todayStr = getNairobiTodayStr()): boolean {
  if (item.status === 'expired') return true;
  const expStr = toNairobiDateStr(item.expiry_date);
  if (!expStr) return false;
  return diffDaysCalendar(expStr, todayStr) < 0;
}

export function appendStockMovementLedger(entry: Omit<StockMovementLedgerEntry, 'id' | 'timestamp'> & { timestamp?: string }) {
  const db = ensureStockIntelligenceCollections();
  const record: StockMovementLedgerEntry = {
    id: `smov-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    timestamp: entry.timestamp || new Date().toISOString(),
    ...entry,
  };
  db.stockMovementLedger!.unshift(record);
  if (db.stockMovementLedger!.length > 10000) {
    db.stockMovementLedger = db.stockMovementLedger!.slice(0, 10000);
  }
  return record;
}

function appendPharmacyAudit(
  pharmacyId: string,
  user: UserSession,
  event: any,
  severity: 'info' | 'warning' | 'high' | 'critical',
  details: string,
  ip = '127.0.0.1'
) {
  const db = storageManager.getState();
  const fac = db.pharmacies.find((p) => p.id === pharmacyId);
  db.auditLogs.unshift({
    id: `audit-si-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: pharmacyId,
    pharmacy_name: fac?.name || pharmacyId,
    user_id: user.id,
    user_name: user.name,
    user_role: user.role,
    event,
    severity,
    details,
    timestamp: new Date().toISOString(),
    ip_address: ip,
  });
}

function resolveAuthenticatedUser(req: AuthedRequest): UserSession | undefined {
  if (req.user) return req.user;
  const db = storageManager.getState();
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const match = db.users.find((u) => token.includes(u.id) || (u as any).session_token === token);
    if (match) return match;
  }
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) return db.users.find((u) => u.id === uid);
  return undefined;
}

function assertPharmacyTenantAccess(
  req: AuthedRequest,
  res: Response,
  allowedRoles: Role[]
): { user: UserSession; pharmacyId: string } | null {
  const user = resolveAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'UNAUTHORIZED: Valid authenticated session required.' });
    return null;
  }

  // Strictly block SuperAdmin from accessing individual pharmacy commercial/inventory/financial data
  if (user.role === 'superadmin') {
    res.status(403).json({
      error:
        'TENANT_COMMERCIAL_ISOLATION: Platform SuperAdmin cannot access individual pharmacy inventory valuations, sales figures, or stock capital data.',
      code: 'SUPERADMIN_PHARMACY_FINANCIAL_BLOCKED',
    });
    return null;
  }

  if (
    user.role === 'patient' ||
    user.role === 'courier' ||
    user.role === 'klinik_internal_staff' ||
    user.role === 'klinik_group_ceo' ||
    user.role === 'corporate_admin' ||
    isCentreStaffRole(user.role)
  ) {
    res.status(403).json({
      error: 'FORBIDDEN: Your role does not have permission to access Pharmacy Stock Intelligence.',
      code: 'ROLE_FORBIDDEN',
    });
    return null;
  }

  if (!allowedRoles.includes(user.role)) {
    res.status(403).json({
      error: `FORBIDDEN: Role "${user.role}" is not authorized for this Stock Intelligence action.`,
      code: 'ROLE_FORBIDDEN',
    });
    return null;
  }

  const requestedPharmacyId =
    (req.query.pharmacy_id as string) ||
    (req.body?.pharmacy_id as string) ||
    user.pharmacy_id;

  if (!user.pharmacy_id) {
    res.status(403).json({ error: 'TENANT_CONTEXT_MISSING: User account is not linked to a pharmacy.' });
    return null;
  }

  if (requestedPharmacyId && requestedPharmacyId !== user.pharmacy_id) {
    appendPharmacyAudit(
      user.pharmacy_id,
      user,
      'IDOR_ATTEMPT_BLOCKED',
      'critical',
      `Blocked cross-tenant Stock Intelligence access attempt targeting ${requestedPharmacyId}`,
      req.ip || '127.0.0.1'
    );
    res.status(403).json({
      error: 'CROSS_TENANT_ACCESS_DENIED: You cannot inspect or modify another pharmacy tenant.',
      code: 'CROSS_TENANT_DENIED',
    });
    return null;
  }

  const db = storageManager.getState();
  const fac = db.pharmacies.find((p) => p.id === user.pharmacy_id);
  if (fac && fac.facility_type === 'professional_centre') {
    res.status(403).json({
      error: 'FACILITY_TYPE_ISOLATION_DENIED: Stock Intelligence is restricted to Pharmacy tenants.',
      code: 'FACILITY_TYPE_ISOLATION_DENIED',
    });
    return null;
  }

  const config = getOrCreatePharmacyStockConfig(user.pharmacy_id);
  if (!config.feature_enabled) {
    res.status(403).json({
      error: 'MODULE_DISABLED: Stock Intelligence has been disabled for this pharmacy by platform governance.',
      code: 'STOCK_INTELLIGENCE_DISABLED',
    });
    return null;
  }

  return { user, pharmacyId: user.pharmacy_id };
}

async function assertFacilityExistsForStockWrite(
  req: AuthedRequest,
  res: Response,
  facilityId: string
): Promise<boolean> {
  if (supabaseRepository.isConfigured()) {
    const authHeader = req.headers['authorization'] as string | undefined;
    const userJwt =
      (req.headers['x-supabase-token'] as string | undefined) ||
      (authHeader && authHeader.startsWith('Bearer ') && authHeader.length > 40
        ? authHeader.slice(7).trim()
        : undefined);
    const check = await supabaseRepository.verifyFacilityExists(facilityId, userJwt);
    if (!check.exists) {
      res.status(400).json({
        error:
          check.error ||
          `Cannot save record: facility_id "${facilityId}" does not exist in public.facilities.`,
      });
      return false;
    }
    return true;
  }

  const db = storageManager.getState();
  if (!db.pharmacies.some((p) => p.id === facilityId)) {
    res.status(400).json({
      error: `Cannot save record: facility_id "${facilityId}" does not exist in facilities registry.`,
    });
    return false;
  }
  return true;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function previousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, (m || 1) - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function computeStockIntelligenceOverview(
  pharmacyId: string,
  filters: {
    branch_id?: string;
    date_from?: string;
    date_to?: string;
    category?: string;
    supplier?: string;
    search?: string;
  } = {}
): StockIntelligenceOverview {
  const db = ensureStockIntelligenceCollections();
  const config = getOrCreatePharmacyStockConfig(pharmacyId);
  const pharmacy = db.pharmacies.find((p) => p.id === pharmacyId);
  const todayStr = getNairobiTodayStr();

  const defaultFromDate = new Date(Date.now() - 29 * 86400000);
  const dateFrom = toNairobiDateStr(filters.date_from) || getNairobiTodayStr(defaultFromDate);
  const dateTo = toNairobiDateStr(filters.date_to) || todayStr;
  const periodDays = Math.max(1, diffDaysCalendar(dateTo, dateFrom) + 1);

  const branchFilter = (filters.branch_id || 'all').trim();
  const categoryFilter = (filters.category || 'all').trim();
  const supplierFilter = (filters.supplier || 'all').trim();
  const searchFilter = (filters.search || '').trim().toLowerCase();

  const pharmacyInventory = db.inventory.filter((i) => i.pharmacy_id === pharmacyId);

  // Build available branches, categories, suppliers from all pharmacy inventory + configured branches
  const branchMap = new Map<string, string>();
  branchMap.set('main', pharmacy?.name ? `${pharmacy.name} (Main)` : 'Main Dispensary');
  if (Array.isArray(pharmacy?.branches)) {
    for (const br of pharmacy!.branches) {
      branchMap.set(br.id, br.name || br.id);
    }
  }
  for (const item of pharmacyInventory) {
    if (item.branch_id) {
      branchMap.set(item.branch_id, item.branch_name || item.branch_id);
    }
  }
  const branches = Array.from(branchMap.entries()).map(([id, name]) => ({ id, name }));
  const categories = Array.from(new Set(pharmacyInventory.map((i) => i.category).filter(Boolean))).sort();
  const suppliers = Array.from(
    new Set(pharmacyInventory.map((i) => i.supplier_name || 'Unassigned Supplier').filter(Boolean))
  ).sort();

  // Compute approved/completed return quantities keyed by order/receipt + inventory/item name
  const approvedReturns = (db.returnRequests || []).filter(
    (r) =>
      r.pharmacy_id === pharmacyId &&
      ['approved', 'refund_completed', 'completed'].includes((r.status || '').toLowerCase())
  );
  const returnedBySaleId = new Map<string, number>();
  for (const ret of approvedReturns) {
    if (ret.order_id) {
      returnedBySaleId.set(
        ret.order_id,
        (returnedBySaleId.get(ret.order_id) || 0) +
          (ret.affected_items?.reduce((s, x) => s + (x.quantity || 0), 0) || 1)
      );
    }
  }

  // Last sale date + period sales velocity from valid POS sales and valid dispensing records
  const lastSaleByInvId = new Map<string, string>();
  const unitsSoldInPeriodByInvId = new Map<string, number>();

  const recordMovementDate = (invId: string, dateIso: string, qty: number) => {
    const saleDay = toNairobiDateStr(dateIso);
    if (!saleDay) return;
    // Do not treat future timestamps beyond today+1 as valid past sales, and keep chronological latest
    const existingLast = lastSaleByInvId.get(invId);
    if (!existingLast || saleDay > existingLast) {
      lastSaleByInvId.set(invId, saleDay);
    }
    if (saleDay >= dateFrom && saleDay <= dateTo) {
      unitsSoldInPeriodByInvId.set(invId, (unitsSoldInPeriodByInvId.get(invId) || 0) + qty);
    }
  };

  for (const sale of db.posSales) {
    if (sale.pharmacy_id !== pharmacyId) continue;
    if (sale.payment_status === 'failed' || sale.is_reversed || sale.is_cancelled) continue;
    const totalSoldInReceipt = (sale.items || []).reduce((s, x) => s + (Number(x.quantity) || 0), 0);
    const totalReturned = (sale.returned_quantity_total || 0) + (returnedBySaleId.get(sale.id) || returnedBySaleId.get(sale.receipt_number) || 0);
    if (totalSoldInReceipt > 0 && totalReturned >= totalSoldInReceipt) {
      // Fully returned sale is excluded
      continue;
    }
    const netRatio = totalSoldInReceipt > 0 && totalReturned > 0 ? Math.max(0, (totalSoldInReceipt - totalReturned) / totalSoldInReceipt) : 1;
    for (const line of sale.items || []) {
      const qty = (Number(line.quantity) || 0) * netRatio;
      if (qty <= 0) continue;
      recordMovementDate(line.inventory_id, sale.created_at, qty);
    }
  }

  for (const disp of db.dispensingRecords) {
    if (disp.pharmacy_id !== pharmacyId || disp.is_reversed) continue;
    const qty = Number(disp.quantity_dispensed) || 0;
    if (qty <= 0) continue;
    recordMovementDate(disp.medication_id, disp.dispensing_date, qty);
  }

  // Incoming PO units from persisted POs
  const incomingPoByInvId = new Map<string, number>();
  for (const po of db.stockPurchaseOrders || []) {
    if (po.pharmacy_id !== pharmacyId) continue;
    if (!['approved', 'ordered', 'partially_received'].includes(po.status)) continue;
    for (const poItem of po.items || []) {
      if (!poItem.inventory_id) continue;
      const pendingQty = Math.max(0, (poItem.quantity || 0) - (poItem.received_quantity || 0));
      if (pendingQty > 0) {
        incomingPoByInvId.set(poItem.inventory_id, (incomingPoByInvId.get(poItem.inventory_id) || 0) + pendingQty);
      }
    }
  }

  // Filter inventory items according to branch/category/supplier/search
  const filteredInventory = pharmacyInventory.filter((item) => {
    const itemBranch = item.branch_id || 'main';
    if (branchFilter !== 'all' && itemBranch !== branchFilter) return false;
    if (categoryFilter !== 'all' && (item.category || 'Other') !== categoryFilter) return false;
    const itemSupplier = item.supplier_name || 'Unassigned Supplier';
    if (supplierFilter !== 'all' && itemSupplier !== supplierFilter) return false;
    if (searchFilter) {
      const hay = `${item.brand_name} ${item.generic_name} ${item.batch_number} ${item.category} ${itemSupplier}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  // Classify every filtered inventory item
  let zeroStockExcludedCount = 0;
  let totalInventoryValueKes = 0;
  let dataIncompleteCount = 0;
  let dataIncompleteUnits = 0;

  let fastMovingValueKes = 0;
  let fastMovingCount = 0;
  let slowMovingValueKes = 0;
  let slowMovingCount = 0;
  let nonMovingValueKes = 0;
  let nonMovingCount = 0;
  let newStockValueKes = 0;
  let newStockCount = 0;
  let noSalesHistoryValueKes = 0;
  let noSalesHistoryCount = 0;

  let expiredStockValueKes = 0;
  let expiredStockCount = 0;
  let expiring30ValueKes = 0;
  let expiring30Count = 0;
  let expiring60ValueKes = 0;
  let expiring60Count = 0;
  let expiring90ValueKes = 0;
  let expiring90Count = 0;

  const tempItems: StockAgeingItem[] = [];

  for (const item of filteredInventory) {
    const stock = Number(item.current_stock) || 0;
    const branchId = item.branch_id || 'main';
    const branchName = item.branch_name || branchMap.get(branchId) || 'Main Dispensary';
    const supplierName = item.supplier_name || 'Unassigned Supplier';
    const leadTime = Number(item.supplier_lead_time_days) || 7;
    const maxLevel = Number(item.max_stock_level) || Math.max((Number(item.reorder_level) || 20) * 4, 100);

    const { unitCost, method, dataIncomplete, reason } = resolveEffectiveUnitCost(item);
    const totalValueAtCost = unitCost !== null && stock > 0 ? round2(stock * unitCost) : null;

    // Expiry bucket
    const expDateStr = toNairobiDateStr(item.expiry_date);
    const daysToExpiry = expDateStr ? diffDaysCalendar(expDateStr, todayStr) : null;
    let expiryBucket: ExpiryBucket = 'missing_expiry';
    if (item.status === 'expired' || (daysToExpiry !== null && daysToExpiry < 0)) {
      expiryBucket = 'already_expired';
    } else if (daysToExpiry !== null && daysToExpiry <= 30) {
      expiryBucket = 'expiring_30';
    } else if (daysToExpiry !== null && daysToExpiry <= 60) {
      expiryBucket = 'expiring_60';
    } else if (daysToExpiry !== null && daysToExpiry <= 90) {
      expiryBucket = 'expiring_90';
    } else if (daysToExpiry !== null) {
      expiryBucket = 'beyond_90';
    }

    const lastSaleDate = lastSaleByInvId.get(item.id) || null;
    const daysSinceLastSale = lastSaleDate ? Math.max(0, diffDaysCalendar(todayStr, lastSaleDate)) : null;

    const receivedDateStr = toNairobiDateStr(item.received_at || item.last_restocked_at);
    const daysInStock = receivedDateStr ? Math.max(0, diffDaysCalendar(todayStr, receivedDateStr)) : 999;

    const unitsSoldInPeriod = round2(unitsSoldInPeriodByInvId.get(item.id) || 0);
    const avgDailyUnitsSold = round2(unitsSoldInPeriod / periodDays);
    const estimatedDaysOfCover = avgDailyUnitsSold > 0 ? round1(stock / avgDailyUnitsSold) : null;

    let ageingClass: StockAgeingClass;
    if (stock <= 0) {
      ageingClass = 'ZERO_STOCK';
      zeroStockExcludedCount += 1;
      continue; // Exclude zero available stock from stock valuation & active items
    }

    if (daysSinceLastSale !== null) {
      if (daysSinceLastSale <= 30) {
        ageingClass = 'FAST_MOVING';
      } else if (daysSinceLastSale <= 90) {
        ageingClass = 'SLOW_MOVING';
      } else {
        ageingClass = 'NON_MOVING';
      }
    } else {
      // No recorded sale date: check whether recently received within grace period
      if (receivedDateStr && !item.is_opening_balance && daysInStock <= config.thresholds.new_stock_grace_days) {
        ageingClass = 'NEW_STOCK';
      } else {
        ageingClass = 'NO_SALES_HISTORY';
      }
    }

    if (dataIncomplete) {
      dataIncompleteCount += 1;
      dataIncompleteUnits += stock;
    }

    const val = totalValueAtCost ?? 0;
    totalInventoryValueKes += val;

    if (ageingClass === 'FAST_MOVING') {
      fastMovingValueKes += val;
      fastMovingCount += 1;
    } else if (ageingClass === 'SLOW_MOVING') {
      slowMovingValueKes += val;
      slowMovingCount += 1;
    } else if (ageingClass === 'NON_MOVING') {
      nonMovingValueKes += val;
      nonMovingCount += 1;
    } else if (ageingClass === 'NEW_STOCK') {
      newStockValueKes += val;
      newStockCount += 1;
    } else if (ageingClass === 'NO_SALES_HISTORY') {
      noSalesHistoryValueKes += val;
      noSalesHistoryCount += 1;
    }

    if (expiryBucket === 'already_expired') {
      expiredStockValueKes += val;
      expiredStockCount += 1;
    } else if (expiryBucket === 'expiring_30') {
      expiring30ValueKes += val;
      expiring30Count += 1;
    } else if (expiryBucket === 'expiring_60') {
      expiring60ValueKes += val;
      expiring60Count += 1;
    } else if (expiryBucket === 'expiring_90') {
      expiring90ValueKes += val;
      expiring90Count += 1;
    }

    tempItems.push({
      inventory_id: item.id,
      brand_name: item.brand_name,
      generic_name: item.generic_name,
      strength: item.strength,
      dosage_form: item.dosage_form,
      category: item.category || 'Other',
      branch_id: branchId,
      branch_name: branchName,
      storage_location: item.storage_location || 'Main Shelf',
      supplier_name: supplierName,
      supplier_lead_time_days: leadTime,
      batch_number: item.batch_number,
      expiry_date: item.expiry_date,
      days_to_expiry: daysToExpiry,
      expiry_bucket: expiryBucket,
      current_stock: stock,
      reorder_level: Number(item.reorder_level) || 10,
      max_stock_level: maxLevel,
      purchase_cost_kes: typeof item.purchase_cost_kes === 'number' ? item.purchase_cost_kes : null,
      weighted_avg_cost_kes: typeof item.weighted_avg_cost_kes === 'number' ? item.weighted_avg_cost_kes : null,
      effective_unit_cost_kes: unitCost,
      unit_selling_price_kes: Number(item.unit_price_kes) || 0,
      total_value_at_cost_kes: totalValueAtCost,
      pct_of_total_inventory_value: 0, // filled below
      data_incomplete: dataIncomplete,
      data_incomplete_reason: reason,
      costing_method: method,
      last_sale_date: lastSaleDate,
      days_since_last_sale: daysSinceLastSale,
      days_in_stock: daysInStock,
      units_sold_in_period: unitsSoldInPeriod,
      avg_daily_units_sold: avgDailyUnitsSold,
      estimated_days_of_cover: estimatedDaysOfCover,
      ageing_class: ageingClass,
      is_essential_or_emergency: Boolean(item.is_essential_or_emergency),
      purchasing_restricted: Boolean(item.purchasing_restricted),
      purchasing_restriction_reason: item.purchasing_restriction_reason,
      received_at: item.received_at,
      is_opening_balance: item.is_opening_balance,
      capital_action_note: item.capital_action_note,
    });
  }

  totalInventoryValueKes = round2(totalInventoryValueKes);
  fastMovingValueKes = round2(fastMovingValueKes);
  slowMovingValueKes = round2(slowMovingValueKes);
  nonMovingValueKes = round2(nonMovingValueKes);
  newStockValueKes = round2(newStockValueKes);
  noSalesHistoryValueKes = round2(noSalesHistoryValueKes);
  expiredStockValueKes = round2(expiredStockValueKes);
  expiring30ValueKes = round2(expiring30ValueKes);
  expiring60ValueKes = round2(expiring60ValueKes);
  expiring90ValueKes = round2(expiring90ValueKes);

  for (const item of tempItems) {
    if (totalInventoryValueKes > 0 && item.total_value_at_cost_kes !== null) {
      item.pct_of_total_inventory_value = round2((item.total_value_at_cost_kes / totalInventoryValueKes) * 100);
    }
  }

  const pctOf = (v: number) => (totalInventoryValueKes > 0 ? round2((v / totalInventoryValueKes) * 100) : 0);

  // Build FEFO Expiry Batches
  const batchGroups = new Map<string, StockAgeingItem[]>();
  for (const item of tempItems) {
    const key = `${item.branch_id}::${item.brand_name.toLowerCase()}::${item.generic_name.toLowerCase()}::${item.strength.toLowerCase()}`;
    const arr = batchGroups.get(key) || [];
    arr.push(item);
    batchGroups.set(key, arr);
  }

  const expiryBatches: ExpiryBatchItem[] = [];
  for (const group of batchGroups.values()) {
    const activeNonExpired = group
      .filter((g) => g.expiry_bucket !== 'already_expired')
      .sort((a, b) => (a.days_to_expiry ?? 99999) - (b.days_to_expiry ?? 99999));

    const rankMap = new Map<string, number>();
    activeNonExpired.forEach((g, idx) => rankMap.set(g.inventory_id, idx + 1));

    for (const item of group) {
      const rank = rankMap.get(item.inventory_id) || 0;
      expiryBatches.push({
        inventory_id: item.inventory_id,
        brand_name: item.brand_name,
        generic_name: item.generic_name,
        strength: item.strength,
        category: item.category,
        branch_id: item.branch_id,
        branch_name: item.branch_name,
        supplier_name: item.supplier_name,
        batch_number: item.batch_number,
        expiry_date: item.expiry_date,
        days_to_expiry: item.days_to_expiry,
        expiry_bucket: item.expiry_bucket,
        current_stock: item.current_stock,
        effective_unit_cost_kes: item.effective_unit_cost_kes,
        cost_exposure_kes: item.total_value_at_cost_kes,
        data_incomplete: item.data_incomplete,
        fefo_rank: rank,
        fefo_recommended: rank === 1 && item.expiry_bucket !== 'already_expired',
        is_blocked_from_sale: item.expiry_bucket === 'already_expired',
        ageing_class: item.ageing_class,
      });
    }
  }
  expiryBatches.sort((a, b) => (a.days_to_expiry ?? 99999) - (b.days_to_expiry ?? 99999));

  // Build Smart Purchasing Recommendations (includes zero-stock items too if matching filters, so stockouts trigger REORDER_NOW!)
  const purchasingRecommendations: PurchasingRecommendationItem[] = [];
  let productsRequiringReplenishmentCount = 0;
  let potentialStockoutAlertsCount = 0;

  for (const rawItem of filteredInventory) {
    const stock = Number(rawItem.current_stock) || 0;
    const reorderLevel = Number(rawItem.reorder_level) || 10;
    const maxLevel = Number(rawItem.max_stock_level) || Math.max(reorderLevel * 4, 100);
    const branchId = rawItem.branch_id || 'main';
    const branchName = rawItem.branch_name || branchMap.get(branchId) || 'Main Dispensary';
    const supplierName = rawItem.supplier_name || 'Unassigned Supplier';
    const leadTime = Number(rawItem.supplier_lead_time_days) || 7;
    const incomingUnits = incomingPoByInvId.get(rawItem.id) || 0;
    const { unitCost } = resolveEffectiveUnitCost(rawItem);

    const activeMatch = tempItems.find((t) => t.inventory_id === rawItem.id);
    const lastSaleDate = lastSaleByInvId.get(rawItem.id) || null;
    const daysSinceLastSale = lastSaleDate ? Math.max(0, diffDaysCalendar(todayStr, lastSaleDate)) : null;
    const unitsSold = round2(unitsSoldInPeriodByInvId.get(rawItem.id) || 0);
    const avgDaily = round2(unitsSold / periodDays);
    const daysOfCover = avgDaily > 0 ? round1(stock / avgDaily) : null;
    const expDateStr = toNairobiDateStr(rawItem.expiry_date);
    const daysToExp = expDateStr ? diffDaysCalendar(expDateStr, todayStr) : null;
    const nearExpiryUnits = daysToExp !== null && daysToExp <= 60 ? stock : 0;

    let ageingClass: StockAgeingClass = activeMatch?.ageing_class || 'ZERO_STOCK';
    if (!activeMatch && stock > 0 && daysSinceLastSale !== null) {
      ageingClass = daysSinceLastSale <= 30 ? 'FAST_MOVING' : daysSinceLastSale <= 90 ? 'SLOW_MOVING' : 'NON_MOVING';
    }

    const effectiveAvailable = stock + incomingUnits;
    let status: PurchasingRecommendationStatus;
    let reason: string;
    let suggestedQty = 0;

    if (rawItem.purchasing_restricted) {
      status = 'PAUSE_FURTHER_PURCHASING';
      reason = rawItem.purchasing_restriction_reason || 'Purchasing restricted by administrator due to idle stock exposure.';
    } else if (ageingClass === 'NON_MOVING' && !rawItem.is_essential_or_emergency) {
      status = 'REVIEW_NON_MOVING_STOCK';
      reason = `No recorded sale for ${daysSinceLastSale ?? '>90'} days. Clear or transfer existing ${stock} units before purchasing more.`;
    } else if (nearExpiryUnits > 0 && stock > reorderLevel) {
      status = 'REDUCE_PURCHASE_QUANTITY';
      reason = `Batch ${rawItem.batch_number} expires in ${daysToExp} days. Prioritize FEFO clearance before adding new inventory.`;
      suggestedQty = Math.max(0, Math.round(reorderLevel * 0.5));
    } else if (
      stock === 0 ||
      effectiveAvailable <= reorderLevel ||
      (daysOfCover !== null && daysOfCover <= Math.max(leadTime, config.thresholds.stockout_cover_days))
    ) {
      status = 'REORDER_NOW';
      const targetQty = Math.max(maxLevel, Math.ceil(avgDaily * (leadTime + 30)));
      suggestedQty = Math.max(1, targetQty - effectiveAvailable);
      reason =
        stock === 0
          ? `Out of stock (0 units). Immediate supplier order recommended (${leadTime}-day lead time).`
          : daysOfCover !== null
          ? `Only ${daysOfCover} days of cover remaining vs ${leadTime}-day supplier lead time.`
          : `Available stock (${stock} units) is at or below reorder level (${reorderLevel}).`;
      productsRequiringReplenishmentCount += 1;
      if (stock <= reorderLevel || (daysOfCover !== null && daysOfCover <= config.thresholds.stockout_cover_days)) {
        potentialStockoutAlertsCount += 1;
      }
    } else if (
      effectiveAvailable <= Math.ceil(reorderLevel * 1.4) ||
      (daysOfCover !== null && daysOfCover <= leadTime + 14)
    ) {
      status = 'REORDER_SOON';
      const targetQty = Math.max(maxLevel, Math.ceil(avgDaily * (leadTime + 30)));
      suggestedQty = Math.max(1, targetQty - effectiveAvailable);
      reason =
        daysOfCover !== null
          ? `Estimated ${daysOfCover} days of stock cover remaining; plan order within next week.`
          : `Approaching reorder threshold (${stock} units vs ${reorderLevel} trigger).`;
      productsRequiringReplenishmentCount += 1;
    } else if (stock > maxLevel && avgDaily > 0) {
      status = 'REDUCE_PURCHASE_QUANTITY';
      reason = `Stock (${stock} units) exceeds maximum target (${maxLevel} units). Reduce next order size.`;
    } else {
      status = 'ADEQUATELY_STOCKED';
      reason = `Healthy cover (${stock} units on hand${incomingUnits > 0 ? `, +${incomingUnits} incoming` : ''}).`;
    }

    purchasingRecommendations.push({
      inventory_id: rawItem.id,
      brand_name: rawItem.brand_name,
      generic_name: rawItem.generic_name,
      strength: rawItem.strength,
      category: rawItem.category || 'Other',
      branch_id: branchId,
      branch_name: branchName,
      supplier_name: supplierName,
      supplier_lead_time_days: leadTime,
      current_stock: stock,
      incoming_po_units: incomingUnits,
      reorder_level: reorderLevel,
      max_stock_level: maxLevel,
      avg_daily_units_sold: avgDaily,
      days_of_cover: daysOfCover,
      effective_unit_cost_kes: unitCost,
      suggested_order_qty: suggestedQty,
      estimated_po_cost_kes: unitCost !== null && suggestedQty > 0 ? round2(suggestedQty * unitCost) : null,
      status,
      reason,
      ageing_class: ageingClass,
      near_expiry_units: nearExpiryUnits,
      purchasing_restricted: Boolean(rawItem.purchasing_restricted),
      is_essential_or_emergency: Boolean(rawItem.is_essential_or_emergency),
    });
  }

  const orderRank: Record<PurchasingRecommendationStatus, number> = {
    REORDER_NOW: 1,
    REORDER_SOON: 2,
    REVIEW_NON_MOVING_STOCK: 3,
    REDUCE_PURCHASE_QUANTITY: 4,
    PAUSE_FURTHER_PURCHASING: 5,
    ADEQUATELY_STOCKED: 6,
  };
  purchasingRecommendations.sort((a, b) => orderRank[a.status] - orderRank[b.status]);

  // Build Capital Recovery Items (>90 days Non-Moving)
  const capitalRecoveryItems: CapitalRecoveryItem[] = tempItems
    .filter((item) => item.ageing_class === 'NON_MOVING')
    .map((item) => {
      const suggestions: string[] = [];
      if (item.days_to_expiry !== null && item.days_to_expiry > 30) {
        suggestions.push('Request supplier return or stock exchange / credit note');
      }
      if (branches.length > 1) {
        suggestions.push('Transfer stock to higher-demand branch');
      } else {
        suggestions.push('Coordinate inter-branch redistribution if multi-branch enabled');
      }
      suggestions.push('Restrict or pause further purchasing until stock clears');
      suggestions.push('Review purchasing quantities and order frequency');
      if (item.days_to_expiry !== null && item.days_to_expiry > 0) {
        suggestions.push('Run lawful OTC/wellness clearance or prescriber-informed substitution where applicable');
      }

      return {
        inventory_id: item.inventory_id,
        brand_name: item.brand_name,
        generic_name: item.generic_name,
        strength: item.strength,
        category: item.category,
        branch_id: item.branch_id,
        branch_name: item.branch_name,
        batch_number: item.batch_number,
        expiry_date: item.expiry_date,
        days_to_expiry: item.days_to_expiry,
        supplier_name: item.supplier_name,
        current_stock: item.current_stock,
        effective_unit_cost_kes: item.effective_unit_cost_kes,
        capital_tied_up_kes: item.total_value_at_cost_kes,
        data_incomplete: item.data_incomplete,
        days_since_last_sale: item.days_since_last_sale,
        last_sale_date: item.last_sale_date,
        purchasing_restricted: item.purchasing_restricted,
        suggested_interventions: suggestions,
        capital_action_note: item.capital_action_note,
      };
    })
    .sort((a, b) => (b.capital_tied_up_kes || 0) - (a.capital_tied_up_kes || 0));

  const approachingExpiryValueKes = round2(expiring30ValueKes + expiring60ValueKes + expiring90ValueKes);
  const approachingExpiryCount = expiring30Count + expiring60Count + expiring90Count;

  // Stocktake status
  const approvedStocktakes = (db.stocktakes || [])
    .filter((s) => s.pharmacy_id === pharmacyId && s.status === 'approved')
    .sort((a, b) => new Date(b.reviewed_at || b.initiated_at).getTime() - new Date(a.reviewed_at || a.initiated_at).getTime());
  const lastApprovedStocktake = approvedStocktakes[0] || null;
  const pendingStocktakesCount = (db.stocktakes || []).filter(
    (s) => s.pharmacy_id === pharmacyId && s.status === 'pending_approval'
  ).length;

  // Monthly Pharmacy Financial Health Score (/100) — Essential medicines exempted from slow/non-moving penalty!
  const essentialItems = tempItems.filter((i) => i.is_essential_or_emergency);
  const nonEssentialItems = tempItems.filter((i) => !i.is_essential_or_emergency);
  const nonEssentialTotalVal = nonEssentialItems.reduce((s, i) => s + (i.total_value_at_cost_kes || 0), 0);
  const nonEssentialFastVal = nonEssentialItems
    .filter((i) => i.ageing_class === 'FAST_MOVING' || i.ageing_class === 'NEW_STOCK')
    .reduce((s, i) => s + (i.total_value_at_cost_kes || 0), 0);
  const nonEssentialNonMovingVal = nonEssentialItems
    .filter((i) => i.ageing_class === 'NON_MOVING')
    .reduce((s, i) => s + (i.total_value_at_cost_kes || 0), 0);

  const weights = config.score_weights;
  const weightSum =
    weights.inventory_movement +
      weights.expiry_management +
      weights.stock_availability +
      weights.replenishment_discipline +
      weights.inventory_reconciliation +
      weights.capital_utilisation || 100;

  // 1. Inventory movement (0-100)
  const movementScore =
    nonEssentialTotalVal > 0
      ? Math.min(100, Math.round((nonEssentialFastVal / nonEssentialTotalVal) * 100 + 15))
      : tempItems.length > 0
      ? 90
      : 50;

  // 2. Expiry management (0-100)
  const expiryRiskVal = expiredStockValueKes + expiring30ValueKes * 0.7 + expiring60ValueKes * 0.35;
  const expiryRiskRatio = totalInventoryValueKes > 0 ? expiryRiskVal / totalInventoryValueKes : 0;
  const expiryScore = tempItems.length === 0 ? 50 : Math.max(0, Math.round(100 - expiryRiskRatio * 250));

  // 3. Stock availability (0-100)
  const totalTrackedSkus = Math.max(1, filteredInventory.length);
  const outOfStockCount = filteredInventory.filter((i) => (Number(i.current_stock) || 0) <= 0).length;
  const availabilityScore =
    filteredInventory.length === 0
      ? 50
      : Math.max(0, Math.round(100 - ((outOfStockCount * 2 + potentialStockoutAlertsCount) / (totalTrackedSkus * 2)) * 100));

  // 4. Replenishment discipline (0-100)
  const overstockedNonMoving = purchasingRecommendations.filter(
    (p) => p.status === 'PAUSE_FURTHER_PURCHASING' || p.status === 'REVIEW_NON_MOVING_STOCK' || p.status === 'REDUCE_PURCHASE_QUANTITY'
  ).length;
  const replenishmentScore =
    filteredInventory.length === 0
      ? 50
      : Math.max(0, Math.round(100 - (overstockedNonMoving / totalTrackedSkus) * 120));

  // 5. Inventory reconciliation (0-100)
  let reconciliationScore = 40;
  if (lastApprovedStocktake) {
    const daysSinceStocktake = diffDaysCalendar(
      todayStr,
      toNairobiDateStr(lastApprovedStocktake.reviewed_at || lastApprovedStocktake.initiated_at) || todayStr
    );
    const variancePenalty =
      totalInventoryValueKes > 0
        ? Math.min(35, Math.round((Math.abs(lastApprovedStocktake.net_variance_kes) / totalInventoryValueKes) * 200))
        : 0;
    const recencyPenalty = daysSinceStocktake > config.thresholds.stocktake_reminder_days ? 25 : 0;
    reconciliationScore = Math.max(20, 100 - variancePenalty - recencyPenalty);
  }

  // 6. Capital utilisation (0-100)
  const nonMovingExposureRatio = nonEssentialTotalVal > 0 ? nonEssentialNonMovingVal / nonEssentialTotalVal : 0;
  const capitalScore =
    tempItems.length === 0 ? 50 : Math.max(0, Math.round(100 - nonMovingExposureRatio * 150));

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (movementScore * weights.inventory_movement +
          expiryScore * weights.expiry_management +
          availabilityScore * weights.stock_availability +
          replenishmentScore * weights.replenishment_discipline +
          reconciliationScore * weights.inventory_reconciliation +
          capitalScore * weights.capital_utilisation) /
          weightSum
      )
    )
  );

  const areasNeedingImprovement: string[] = [];
  const correctiveActions: string[] = [];

  if (nonMovingValueKes > 0) {
    areasNeedingImprovement.push(
      `KES ${nonMovingValueKes.toLocaleString()} is tied up in non-moving stock (>90 days without a sale).`
    );
    correctiveActions.push('Open Capital Recovery Centre to pause reorders and initiate supplier returns or transfers.');
  }
  if (expiredStockCount > 0 || expiring30Count > 0) {
    areasNeedingImprovement.push(
      `${expiredStockCount} expired batch(es) and ${expiring30Count} batch(es) expiring within 30 days need immediate attention.`
    );
    correctiveActions.push('Enforce FEFO batch dispensing and remove expired batches from active shelves.');
  }
  if (potentialStockoutAlertsCount > 0) {
    areasNeedingImprovement.push(`${potentialStockoutAlertsCount} medicine(s) face potential stockout risk.`);
    correctiveActions.push('Review REORDER NOW items in Smart Purchasing and approve replenishment POs.');
  }
  if (!lastApprovedStocktake) {
    areasNeedingImprovement.push('No completed physical stocktake on record.');
    correctiveActions.push('Initiate and approve a physical stocktake to verify book vs shelf quantities.');
  }
  if (dataIncompleteCount > 0) {
    areasNeedingImprovement.push(`${dataIncompleteCount} active SKU(s) are missing purchase cost data (DATA INCOMPLETE).`);
    correctiveActions.push('Record purchase cost per unit on flagged items so working capital valuation is 100% accurate.');
  }
  if (areasNeedingImprovement.length === 0) {
    correctiveActions.push('Maintain weekly FEFO checks and monthly cycle counts to sustain working capital velocity.');
  }

  const monthKey = getNairobiMonthKey();
  const currentSnapshot: MonthlyHealthScoreSnapshot = {
    id: `mhs-${pharmacyId}-${monthKey}`,
    pharmacy_id: pharmacyId,
    month_key: monthKey,
    overall_score: overallScore,
    dimensions: {
      inventory_movement: {
        score: movementScore,
        weight: weights.inventory_movement,
        detail: `${pctOf(fastMovingValueKes)}% fast-moving (${essentialItems.length} essential medicines exempted from velocity penalty)`,
      },
      expiry_management: {
        score: expiryScore,
        weight: weights.expiry_management,
        detail: `${expiredStockCount} expired · ${approachingExpiryCount} approaching expiry (<=90d)`,
      },
      stock_availability: {
        score: availabilityScore,
        weight: weights.stock_availability,
        detail: `${outOfStockCount} out-of-stock · ${potentialStockoutAlertsCount} low-cover alerts`,
      },
      replenishment_discipline: {
        score: replenishmentScore,
        weight: weights.replenishment_discipline,
        detail: `${overstockedNonMoving} overstocked or purchasing-paused SKUs`,
      },
      inventory_reconciliation: {
        score: reconciliationScore,
        weight: weights.inventory_reconciliation,
        detail: lastApprovedStocktake
          ? `Last approved stocktake: ${lastApprovedStocktake.reference_number}`
          : 'No approved stocktake yet',
      },
      capital_utilisation: {
        score: capitalScore,
        weight: weights.capital_utilisation,
        detail: `KES ${nonMovingValueKes.toLocaleString()} non-moving exposure`,
      },
    },
    essential_medicines_exempted_count: essentialItems.length,
    areas_needing_improvement: areasNeedingImprovement,
    corrective_actions: correctiveActions,
    computed_at: new Date().toISOString(),
  };

  // Persist current month snapshot for unfiltered overview
  const isUnfilteredOverview = branchFilter === 'all' && categoryFilter === 'all' && supplierFilter === 'all' && !searchFilter;
  if (isUnfilteredOverview) {
    const existingIdx = db.monthlyHealthSnapshots!.findIndex(
      (s) => s.pharmacy_id === pharmacyId && s.month_key === monthKey
    );
    if (existingIdx >= 0) {
      db.monthlyHealthSnapshots![existingIdx] = currentSnapshot;
    } else {
      db.monthlyHealthSnapshots!.push(currentSnapshot);
    }
  }

  const prevKey = previousMonthKey(monthKey);
  const prevSnapshot =
    db.monthlyHealthSnapshots!.find((s) => s.pharmacy_id === pharmacyId && s.month_key === prevKey) || null;
  const deltaPoints = prevSnapshot ? overallScore - prevSnapshot.overall_score : null;
  const trend: 'improving' | 'stable' | 'declining' | 'baseline' =
    deltaPoints === null
      ? 'baseline'
      : deltaPoints >= 2
      ? 'improving'
      : deltaPoints <= -2
      ? 'declining'
      : 'stable';

  const overview: StockIntelligenceOverview = {
    pharmacy_id: pharmacyId,
    pharmacy_name: pharmacy?.name || pharmacyId,
    timezone: NAIROBI_TZ,
    generated_at: new Date().toISOString(),
    filters: {
      branch_id: branchFilter,
      date_from: dateFrom,
      date_to: dateTo,
      category: categoryFilter,
      supplier: supplierFilter,
      search: filters.search || '',
    },
    branches,
    categories,
    suppliers,
    summary: {
      total_inventory_value_kes: totalInventoryValueKes,
      active_sku_count: tempItems.length,
      zero_stock_excluded_count: zeroStockExcludedCount,
      data_incomplete_count: dataIncompleteCount,
      data_incomplete_units: dataIncompleteUnits,
      fast_moving_value_kes: fastMovingValueKes,
      fast_moving_pct: pctOf(fastMovingValueKes),
      fast_moving_count: fastMovingCount,
      slow_moving_value_kes: slowMovingValueKes,
      slow_moving_pct: pctOf(slowMovingValueKes),
      slow_moving_count: slowMovingCount,
      non_moving_value_kes: nonMovingValueKes,
      non_moving_pct: pctOf(nonMovingValueKes),
      non_moving_count: nonMovingCount,
      new_stock_value_kes: newStockValueKes,
      new_stock_pct: pctOf(newStockValueKes),
      new_stock_count: newStockCount,
      no_sales_history_value_kes: noSalesHistoryValueKes,
      no_sales_history_pct: pctOf(noSalesHistoryValueKes),
      no_sales_history_count: noSalesHistoryCount,
      expired_stock_value_kes: expiredStockValueKes,
      expired_stock_count: expiredStockCount,
      approaching_expiry_value_kes: approachingExpiryValueKes,
      approaching_expiry_count: approachingExpiryCount,
      expiring_30_value_kes: expiring30ValueKes,
      expiring_30_count: expiring30Count,
      expiring_60_value_kes: expiring60ValueKes,
      expiring_60_count: expiring60Count,
      expiring_90_value_kes: expiring90ValueKes,
      expiring_90_count: expiring90Count,
      capital_tied_non_moving_kes: nonMovingValueKes,
      products_requiring_replenishment_count: productsRequiringReplenishmentCount,
      potential_stockout_alerts_count: potentialStockoutAlertsCount,
      capital_recovery_opportunity_kes: nonMovingValueKes,
      capital_recovery_scenarios: {
        pct_25_target_kes: round2(nonMovingValueKes * 0.25),
        pct_50_target_kes: round2(nonMovingValueKes * 0.5),
        pct_75_target_kes: round2(nonMovingValueKes * 0.75),
        pct_100_target_kes: nonMovingValueKes,
      },
    },
    last_completed_stocktake: lastApprovedStocktake
      ? {
          id: lastApprovedStocktake.id,
          reference_number: lastApprovedStocktake.reference_number,
          approved_at: lastApprovedStocktake.reviewed_at || lastApprovedStocktake.initiated_at,
          reviewed_by_name: lastApprovedStocktake.reviewed_by_name || 'Pharmacy Admin',
          net_variance_kes: lastApprovedStocktake.net_variance_kes,
          status: lastApprovedStocktake.status,
        }
      : null,
    pending_stocktakes_count: pendingStocktakesCount,
    items: tempItems,
    expiry_batches: expiryBatches,
    purchasing_recommendations: purchasingRecommendations,
    capital_recovery_items: capitalRecoveryItems,
    health_score: {
      current: currentSnapshot,
      previous: prevSnapshot,
      delta_points: deltaPoints,
      trend,
    },
    config,
  };

  if (isUnfilteredOverview) {
    dispatchStockIntelligenceAlerts(overview);
  }

  return overview;
}

function dispatchStockIntelligenceAlerts(overview: StockIntelligenceOverview) {
  const { summary, config, pharmacy_id } = overview;
  const monthTag = getNairobiMonthKey();

  // 1. Slow-moving alert
  if (summary.slow_moving_count > 0) {
    dispatchNotification({
      event_key: `si-slow-${pharmacy_id}-${monthTag}`,
      pharmacy_id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'pharmacist', 'pharmTech'],
      category: 'info',
      priority_level: 'NORMAL',
      module_category: 'Pharmacy',
      notification_type: 'stock_intelligence_alert',
      workflow_type: 'stock_intelligence',
      title: `Slow-Moving Stock Alert (${summary.slow_moving_count} products)`,
      message: `KES ${summary.slow_moving_value_kes.toLocaleString()} (${summary.slow_moving_pct}%) sits in slow-moving stock with no sale in ${config.thresholds.slow_moving_alert_days}–90 days.`,
      action_label: 'Review Slow-Moving Stock',
      target_tab: 'pharmacy:stock_intelligence',
      required_action: 'Inspect slow-moving inventory and adjust reorder cadence.',
    });
  }

  // 2. Non-moving stock alert
  if (summary.non_moving_count > 0) {
    dispatchNotification({
      event_key: `si-nonmoving-${pharmacy_id}-${monthTag}`,
      pharmacy_id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'pharmacist', 'pharmTech'],
      category: 'action_required',
      priority_level: 'HIGH',
      module_category: 'Pharmacy',
      notification_type: 'stock_intelligence_alert',
      workflow_type: 'stock_intelligence',
      title: `Non-Moving Capital Alert (${summary.non_moving_count} products)`,
      message: `KES ${summary.non_moving_value_kes.toLocaleString()} has had no sale for over ${config.thresholds.non_moving_alert_days} days.`,
      action_label: 'Open Capital Recovery',
      target_tab: 'pharmacy:stock_intelligence',
      required_action: 'Review supplier returns, branch transfers, or purchase restrictions.',
    });
  }

  // 3. Near-expiry or expired stock
  if (summary.expired_stock_count > 0 || summary.approaching_expiry_count > 0) {
    dispatchNotification({
      event_key: `si-expiry-${pharmacy_id}-${monthTag}`,
      pharmacy_id,
      recipient_role: 'pharmacist',
      recipient_roles: ['admin', 'pharmacist', 'pharmTech'],
      category: summary.expired_stock_count > 0 || summary.expiring_30_count > 0 ? 'urgent' : 'action_required',
      priority_level: summary.expired_stock_count > 0 ? 'CRITICAL' : 'HIGH',
      module_category: 'Pharmacy',
      notification_type: 'stock_intelligence_alert',
      workflow_type: 'stock_intelligence',
      title:
        summary.expired_stock_count > 0
          ? `Expired Stock Quarantined (${summary.expired_stock_count} batches · KES ${summary.expired_stock_value_kes.toLocaleString()})`
          : `Near-Expiry FEFO Alert (${summary.approaching_expiry_count} batches)`,
      message: `${summary.expired_stock_count} expired batch(es) blocked at POS/Dispensing and ${summary.approaching_expiry_count} batch(es) expiring within ${config.thresholds.expiry_warning_days} days (KES ${summary.approaching_expiry_value_kes.toLocaleString()}).`,
      action_label: 'Review FEFO & Expiry',
      target_tab: 'pharmacy:stock_intelligence',
      required_action: 'Remove expired items from shelves and dispense shortest-expiry batches first.',
    });
  }

  // 4. Low-stock / potential stockout
  if (summary.potential_stockout_alerts_count > 0) {
    dispatchNotification({
      event_key: `si-stockout-${pharmacy_id}-${monthTag}`,
      pharmacy_id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'pharmacist', 'pharmTech'],
      category: 'action_required',
      priority_level: 'HIGH',
      module_category: 'Pharmacy',
      notification_type: 'stock_intelligence_alert',
      workflow_type: 'stock_intelligence',
      title: `Potential Stockout Risk (${summary.potential_stockout_alerts_count} products)`,
      message: `${summary.potential_stockout_alerts_count} medicine(s) have <= ${config.thresholds.stockout_cover_days} days cover or are below reorder level.`,
      action_label: 'View Purchasing Recommendations',
      target_tab: 'pharmacy:stock_intelligence',
      required_action: 'Review smart purchasing recommendations and raise supplier POs.',
    });
  }

  // 5. High non-moving capital exposure threshold breach
  if (
    summary.non_moving_value_kes >= config.thresholds.high_non_moving_capital_kes ||
    summary.non_moving_pct >= config.thresholds.high_non_moving_pct
  ) {
    dispatchNotification({
      event_key: `si-highcap-${pharmacy_id}-${monthTag}`,
      pharmacy_id,
      recipient_role: 'admin',
      recipient_roles: ['admin'],
      category: 'urgent',
      priority_level: 'CRITICAL',
      module_category: 'Pharmacy',
      notification_type: 'stock_intelligence_alert',
      workflow_type: 'stock_intelligence',
      title: 'High Capital Tied Up in Non-Moving Stock',
      message: `Non-moving stock holds KES ${summary.non_moving_value_kes.toLocaleString()} (${summary.non_moving_pct}% of inventory cost), exceeding your threshold.`,
      action_label: 'Open Capital Recovery Centre',
      target_tab: 'pharmacy:stock_intelligence',
      required_action: 'Pause further reorders on idle lines and activate capital recovery.',
    });
  }

  // 6. Stocktake overdue reminder
  const todayStr = getNairobiTodayStr();
  const lastDate = overview.last_completed_stocktake
    ? toNairobiDateStr(overview.last_completed_stocktake.approved_at)
    : null;
  const daysSince = lastDate ? diffDaysCalendar(todayStr, lastDate) : 999;
  if (daysSince >= config.thresholds.stocktake_reminder_days) {
    dispatchNotification({
      event_key: `si-stocktake-due-${pharmacy_id}-${monthTag}`,
      pharmacy_id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'pharmacist'],
      category: 'info',
      notification_type: 'stock_intelligence_alert',
      workflow_type: 'stock_intelligence',
      title: 'Physical Stocktake Recommended',
      message: lastDate
        ? `Last approved physical stocktake was ${daysSince} days ago (${lastDate}). Schedule a reconciliation count.`
        : 'No physical stocktake has been approved yet. Initiate an opening stocktake to reconcile shelf vs system balances.',
      action_label: 'Start Stocktake',
      target_tab: 'pharmacy:stock_intelligence',
      required_action: 'Initiate a physical stocktake and review variances.',
    });
  }
}

// ==========================================
// ROUTES
// ==========================================

// 1. GET /api/stock-intelligence/overview (Admin, Pharmacist, PharmTech ONLY)
stockIntelligenceRouter.get('/api/stock-intelligence/overview', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;

  const overview = computeStockIntelligenceOverview(ctx.pharmacyId, {
    branch_id: req.query.branch_id as string,
    date_from: req.query.date_from as string,
    date_to: req.query.date_to as string,
    category: req.query.category as string,
    supplier: req.query.supplier as string,
    search: req.query.search as string,
  });

  storageManager.scheduleSave();
  res.json(overview);
});

// 2. GET /api/stock-intelligence/availability (Allowed for Assistant, Pharmacist, PharmTech, Admin — NO purchase costs or financial valuations)
stockIntelligenceRouter.get('/api/stock-intelligence/availability', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech', 'assistant']);
  if (!ctx) return;

  const db = storageManager.getState();
  const todayStr = getNairobiTodayStr();
  const q = ((req.query.search as string) || '').trim().toLowerCase();

  const items = db.inventory
    .filter((i) => i.pharmacy_id === ctx.pharmacyId)
    .filter((i) => {
      if (!q) return true;
      return (
        i.brand_name.toLowerCase().includes(q) ||
        i.generic_name.toLowerCase().includes(q) ||
        i.batch_number.toLowerCase().includes(q)
      );
    })
    .map((i) => ({
      inventory_id: i.id,
      brand_name: i.brand_name,
      generic_name: i.generic_name,
      strength: i.strength,
      dosage_form: i.dosage_form,
      category: i.category,
      branch_name: i.branch_name || 'Main Dispensary',
      storage_location: i.storage_location || 'Main Shelf',
      batch_number: i.batch_number,
      expiry_date: i.expiry_date,
      is_expired: isBatchExpiredNairobi(i, todayStr),
      current_stock: i.current_stock,
      status: i.status,
    }));

  res.json({ items });
});

// 3. GET / PUT Stock Intelligence Config (Thresholds & Health Score Weights — Admin ONLY for PUT)
stockIntelligenceRouter.get('/api/stock-intelligence/config', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;
  const config = getOrCreatePharmacyStockConfig(ctx.pharmacyId);
  res.json({ config });
});

stockIntelligenceRouter.put('/api/stock-intelligence/config', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin']);
  if (!ctx) return;

  const config = getOrCreatePharmacyStockConfig(ctx.pharmacyId);
  const { thresholds, score_weights } = req.body || {};

  if (thresholds && typeof thresholds === 'object') {
    const numericKeys: Array<keyof StockNotificationThresholds> = [
      'slow_moving_alert_days',
      'non_moving_alert_days',
      'new_stock_grace_days',
      'expiry_warning_days',
      'high_non_moving_capital_kes',
      'high_non_moving_pct',
      'stockout_cover_days',
      'stocktake_reminder_days',
    ];
    for (const k of numericKeys) {
      if (thresholds[k] !== undefined) {
        const num = Number(thresholds[k]);
        if (!Number.isFinite(num) || num < 0) {
          return res.status(400).json({ error: `Invalid threshold value for ${k}.` });
        }
        config.thresholds[k] = num;
      }
    }
  }

  if (score_weights && typeof score_weights === 'object') {
    const nextWeights: HealthScoreDimensionWeights = {
      inventory_movement: Number(score_weights.inventory_movement ?? config.score_weights.inventory_movement),
      expiry_management: Number(score_weights.expiry_management ?? config.score_weights.expiry_management),
      stock_availability: Number(score_weights.stock_availability ?? config.score_weights.stock_availability),
      replenishment_discipline: Number(score_weights.replenishment_discipline ?? config.score_weights.replenishment_discipline),
      inventory_reconciliation: Number(score_weights.inventory_reconciliation ?? config.score_weights.inventory_reconciliation),
      capital_utilisation: Number(score_weights.capital_utilisation ?? config.score_weights.capital_utilisation),
    };
    const total = Object.values(nextWeights).reduce((s, v) => s + v, 0);
    if (total !== 100 || Object.values(nextWeights).some((v) => !Number.isFinite(v) || v < 0)) {
      return res.status(400).json({
        error: `Health score dimension weights must be non-negative numbers totaling exactly 100 (received ${total}).`,
      });
    }
    config.score_weights = nextWeights;
  }

  config.updated_by_name = ctx.user.name;
  config.updated_at = new Date().toISOString();
  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'SETTINGS_UPDATED',
    'info',
    `Updated Stock Intelligence notification thresholds and health score weights.`
  );
  storageManager.scheduleSave();

  res.json({ config });
});

// 4. Physical Stocktake & Reconciliation Workflow
function sanitizeStocktakeForRole(session: StocktakeSession, role: Role): StocktakeSession {
  if (role !== 'assistant') return session;
  return {
    ...session,
    total_shortage_kes: 0,
    total_surplus_kes: 0,
    net_variance_kes: 0,
    items: session.items.map((item) => ({
      ...item,
      unit_cost_kes: null,
      variance_value_kes: null,
    })),
  };
}

stockIntelligenceRouter.get('/api/stock-intelligence/stocktakes', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech', 'assistant']);
  if (!ctx) return;

  const db = ensureStockIntelligenceCollections();
  const list = db
    .stocktakes!.filter((s) => s.pharmacy_id === ctx.pharmacyId)
    .sort((a, b) => new Date(b.initiated_at).getTime() - new Date(a.initiated_at).getTime())
    .map((s) => sanitizeStocktakeForRole(s, ctx.user.role));

  res.json({ stocktakes: list });
});

stockIntelligenceRouter.post('/api/stock-intelligence/stocktakes', async (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech', 'assistant']);
  if (!ctx) return;
  if (!(await assertFacilityExistsForStockWrite(req, res, ctx.pharmacyId))) return;

  const db = ensureStockIntelligenceCollections();
  const pharmacy = db.pharmacies.find((p) => p.id === ctx.pharmacyId);
  const {
    branch_id = 'all',
    storage_location = 'All Locations',
    category = 'all',
    inventory_ids,
    scope_description,
  } = req.body || {};

  let matchedItems = db.inventory.filter((i) => i.pharmacy_id === ctx.pharmacyId);
  if (branch_id && branch_id !== 'all') {
    matchedItems = matchedItems.filter((i) => (i.branch_id || 'main') === branch_id);
  }
  if (storage_location && storage_location !== 'All Locations') {
    matchedItems = matchedItems.filter((i) => (i.storage_location || 'Main Shelf') === storage_location);
  }
  if (category && category !== 'all') {
    matchedItems = matchedItems.filter((i) => (i.category || 'Other') === category);
  }
  if (Array.isArray(inventory_ids) && inventory_ids.length > 0) {
    const idSet = new Set(inventory_ids.map(String));
    matchedItems = matchedItems.filter((i) => idSet.has(i.id));
  }

  if (matchedItems.length === 0) {
    return res.status(400).json({ error: 'No inventory items matched the selected stocktake branch or location.' });
  }

  const branchName =
    branch_id === 'all'
      ? 'All Branches'
      : pharmacy?.branches?.find((b) => b.id === branch_id)?.name || matchedItems[0]?.branch_name || 'Main Dispensary';

  const now = new Date().toISOString();
  const lineItems: StocktakeLineItem[] = matchedItems.map((item) => {
    const { unitCost, dataIncomplete } = resolveEffectiveUnitCost(item);
    return {
      inventory_id: item.id,
      brand_name: item.brand_name,
      generic_name: item.generic_name,
      strength: item.strength,
      batch_number: item.batch_number,
      expiry_date: item.expiry_date,
      category: item.category || 'Other',
      storage_location: item.storage_location || 'Main Shelf',
      system_quantity: Number(item.current_stock) || 0,
      physical_quantity: null,
      variance_units: 0,
      unit_cost_kes: unitCost,
      variance_value_kes: null,
      data_incomplete: dataIncomplete,
    };
  });

  const totalSystemUnits = lineItems.reduce((s, x) => s + x.system_quantity, 0);
  const ref = `STK-${getNairobiTodayStr().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

  const session: StocktakeSession = {
    id: `stk-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    reference_number: ref,
    pharmacy_id: ctx.pharmacyId,
    branch_id,
    branch_name: branchName,
    storage_location,
    scope_description: scope_description || `${branchName} · ${storage_location} (${lineItems.length} SKUs)`,
    status: 'counting',
    items: lineItems,
    initiated_by_id: ctx.user.id,
    initiated_by_name: ctx.user.name,
    initiated_by_role: ctx.user.role,
    initiated_at: now,
    total_system_units: totalSystemUnits,
    total_physical_units: 0,
    total_shortage_units: 0,
    total_surplus_units: 0,
    total_shortage_kes: 0,
    total_surplus_kes: 0,
    net_variance_kes: 0,
    audit_trail: [
      {
        action: 'INITIATED',
        actor_id: ctx.user.id,
        actor_name: ctx.user.name,
        actor_role: ctx.user.role,
        timestamp: now,
        details: `Initiated physical stocktake ${ref} across ${lineItems.length} SKU(s).`,
      },
    ],
  };

  db.stocktakes!.unshift(session);
  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'STOCKTAKE_INITIATED',
    'info',
    `Initiated physical stocktake ${ref} (${lineItems.length} SKUs).`
  );
  storageManager.scheduleSave();

  res.status(201).json({ stocktake: sanitizeStocktakeForRole(session, ctx.user.role) });
});

function recomputeStocktakeTotals(session: StocktakeSession) {
  let totalPhysical = 0;
  let shortageUnits = 0;
  let surplusUnits = 0;
  let shortageKes = 0;
  let surplusKes = 0;

  for (const line of session.items) {
    if (line.physical_quantity === null || line.physical_quantity === undefined) {
      line.variance_units = 0;
      line.variance_value_kes = null;
      continue;
    }
    totalPhysical += line.physical_quantity;
    const diff = line.physical_quantity - line.system_quantity;
    line.variance_units = diff;
    if (line.unit_cost_kes !== null) {
      line.variance_value_kes = round2(diff * line.unit_cost_kes);
    } else {
      line.variance_value_kes = null;
    }

    if (diff < 0) {
      shortageUnits += Math.abs(diff);
      shortageKes += Math.abs(line.variance_value_kes || 0);
    } else if (diff > 0) {
      surplusUnits += diff;
      surplusKes += line.variance_value_kes || 0;
    }
  }

  session.total_physical_units = totalPhysical;
  session.total_shortage_units = shortageUnits;
  session.total_surplus_units = surplusUnits;
  session.total_shortage_kes = round2(shortageKes);
  session.total_surplus_kes = round2(surplusKes);
  session.net_variance_kes = round2(surplusKes - shortageKes);
}

stockIntelligenceRouter.put('/api/stock-intelligence/stocktakes/:id/counts', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech', 'assistant']);
  if (!ctx) return;

  const db = ensureStockIntelligenceCollections();
  const session = db.stocktakes!.find((s) => s.id === req.params.id && s.pharmacy_id === ctx.pharmacyId);
  if (!session) return res.status(404).json({ error: 'Stocktake session not found.' });

  if (session.status === 'approved' || session.status === 'rejected') {
    return res.status(409).json({ error: `Stocktake ${session.reference_number} is finalized (${session.status}) and cannot be edited.` });
  }

  const { counts } = req.body || {};
  if (!Array.isArray(counts)) {
    return res.status(400).json({ error: 'counts array is required.' });
  }

  const now = new Date().toISOString();
  for (const entry of counts) {
    const line = session.items.find((i) => i.inventory_id === entry.inventory_id);
    if (!line) continue;
    if (entry.physical_quantity !== undefined && entry.physical_quantity !== null && entry.physical_quantity !== '') {
      const qty = Number(entry.physical_quantity);
      if (!Number.isFinite(qty) || qty < 0) {
        return res.status(400).json({ error: `Invalid physical count for ${line.brand_name}. Must be >= 0.` });
      }
      line.physical_quantity = Math.floor(qty);
      line.counted_by_id = ctx.user.id;
      line.counted_by_name = ctx.user.name;
      line.counted_at = now;
    }
    if (entry.variance_reason !== undefined) {
      line.variance_reason = String(entry.variance_reason).trim();
    }
  }

  session.status = 'counting';
  recomputeStocktakeTotals(session);
  session.audit_trail.push({
    action: 'COUNTS_UPDATED',
    actor_id: ctx.user.id,
    actor_name: ctx.user.name,
    actor_role: ctx.user.role,
    timestamp: now,
    details: `Saved physical counts for ${counts.length} item(s).`,
  });

  storageManager.scheduleSave();
  res.json({ stocktake: sanitizeStocktakeForRole(session, ctx.user.role) });
});

stockIntelligenceRouter.post('/api/stock-intelligence/stocktakes/:id/submit', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech', 'assistant']);
  if (!ctx) return;

  const db = ensureStockIntelligenceCollections();
  const session = db.stocktakes!.find((s) => s.id === req.params.id && s.pharmacy_id === ctx.pharmacyId);
  if (!session) return res.status(404).json({ error: 'Stocktake session not found.' });

  if (session.status === 'approved' || session.status === 'rejected') {
    return res.status(409).json({ error: `Stocktake is already ${session.status}.` });
  }

  const uncounted = session.items.filter((i) => i.physical_quantity === null || i.physical_quantity === undefined);
  if (uncounted.length > 0) {
    return res.status(400).json({
      error: `${uncounted.length} item(s) still require physical counts before submitting for Pharmacy Admin approval.`,
    });
  }

  recomputeStocktakeTotals(session);
  const now = new Date().toISOString();
  session.status = 'pending_approval';
  session.submitted_by_id = ctx.user.id;
  session.submitted_by_name = ctx.user.name;
  session.submitted_at = now;
  session.audit_trail.push({
    action: 'SUBMITTED_FOR_APPROVAL',
    actor_id: ctx.user.id,
    actor_name: ctx.user.name,
    actor_role: ctx.user.role,
    timestamp: now,
    details: `Submitted ${session.reference_number} for Pharmacy Admin approval (Shortage: ${session.total_shortage_units}u, Surplus: ${session.total_surplus_units}u).`,
  });

  dispatchNotification({
    event_key: `si-stocktake-approval-${session.id}`,
    pharmacy_id: ctx.pharmacyId,
    recipient_role: 'admin',
    recipient_roles: ['admin'],
    category: 'action_required',
    notification_type: 'stock_intelligence_alert',
    workflow_type: 'stock_intelligence',
    reference_id: session.id,
    reference_number: session.reference_number,
    title: `Stocktake Pending Approval: ${session.reference_number}`,
    message: `${ctx.user.name} submitted physical stocktake (${session.items.length} SKUs · Net variance KES ${session.net_variance_kes.toLocaleString()}). Approve to reconcile inventory.`,
    action_label: 'Review & Approve Stocktake',
    target_tab: 'pharmacy:stock_intelligence',
    required_action: 'Verify variances and approve or reject stocktake reconciliation.',
    actor: { id: ctx.user.id, name: ctx.user.name, role: ctx.user.role },
  });

  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'STOCKTAKE_SUBMITTED',
    'info',
    `Submitted stocktake ${session.reference_number} for Pharmacy Admin approval.`
  );
  storageManager.scheduleSave();

  res.json({ stocktake: sanitizeStocktakeForRole(session, ctx.user.role) });
});

stockIntelligenceRouter.post('/api/stock-intelligence/stocktakes/:id/approve', (req: AuthedRequest, res: Response) => {
  // ONLY Pharmacy Administrator can approve stock adjustments
  const ctx = assertPharmacyTenantAccess(req, res, ['admin']);
  if (!ctx) return;

  const db = ensureStockIntelligenceCollections();
  const session = db.stocktakes!.find((s) => s.id === req.params.id && s.pharmacy_id === ctx.pharmacyId);
  if (!session) return res.status(404).json({ error: 'Stocktake session not found.' });

  if (session.status !== 'pending_approval') {
    return res.status(409).json({ error: `Stocktake must be in pending_approval status before approval (current: ${session.status}).` });
  }

  recomputeStocktakeTotals(session);
  const now = new Date().toISOString();
  const { review_notes = 'Verified physical counts and approved inventory reconciliation.' } = req.body || {};

  // Apply approved variances to live inventory balances and record ledger entries
  for (const line of session.items) {
    const inv = db.inventory.find((i) => i.id === line.inventory_id && i.pharmacy_id === ctx.pharmacyId);
    if (!inv || line.physical_quantity === null) continue;

    const delta = line.physical_quantity - inv.current_stock;
    inv.current_stock = line.physical_quantity;
    inv.last_counted_at = now;
    inv.status = computeInventoryStockStatus(inv.current_stock, inv.reorder_level, inv.status, isBatchExpiredNairobi(inv));

    if (delta !== 0) {
      appendStockMovementLedger({
        pharmacy_id: ctx.pharmacyId,
        branch_id: inv.branch_id || 'main',
        branch_name: inv.branch_name || 'Main Dispensary',
        inventory_id: inv.id,
        brand_name: inv.brand_name,
        batch_number: inv.batch_number,
        movement_type: 'stocktake_adjustment',
        quantity_delta: delta,
        unit_cost_kes: line.unit_cost_kes ?? undefined,
        total_cost_kes: line.unit_cost_kes !== null ? round2(delta * line.unit_cost_kes) : undefined,
        reference_id: session.id,
        reference_code: session.reference_number,
        actor_id: ctx.user.id,
        actor_name: ctx.user.name,
        actor_role: ctx.user.role,
        notes: line.variance_reason || `Approved stocktake variance (${delta > 0 ? `+${delta}` : delta} units)`,
        timestamp: now,
      });
    }
  }

  session.status = 'approved';
  session.reviewed_by_id = ctx.user.id;
  session.reviewed_by_name = ctx.user.name;
  session.reviewed_at = now;
  session.review_notes = review_notes;
  session.audit_trail.push({
    action: 'APPROVED',
    actor_id: ctx.user.id,
    actor_name: ctx.user.name,
    actor_role: ctx.user.role,
    timestamp: now,
    details: `Approved by ${ctx.user.name}. Net variance KES ${session.net_variance_kes.toLocaleString()}. Inventory balances updated.`,
  });

  syncNotificationLifecycle({
    event_key: `si-stocktake-approval-${session.id}`,
    lifecycle_status: 'COMPLETED',
    actor: { id: ctx.user.id, name: ctx.user.name, role: ctx.user.role },
    details: `Stocktake ${session.reference_number} approved.`,
  });

  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'STOCKTAKE_APPROVED',
    'warning',
    `Approved physical stocktake ${session.reference_number}. Net variance KES ${session.net_variance_kes.toLocaleString()}.`
  );
  storageManager.scheduleSave();

  res.json({ stocktake: session });
});

stockIntelligenceRouter.post('/api/stock-intelligence/stocktakes/:id/reject', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin']);
  if (!ctx) return;

  const db = ensureStockIntelligenceCollections();
  const session = db.stocktakes!.find((s) => s.id === req.params.id && s.pharmacy_id === ctx.pharmacyId);
  if (!session) return res.status(404).json({ error: 'Stocktake session not found.' });

  if (session.status !== 'pending_approval') {
    return res.status(409).json({ error: 'Only pending_approval stocktakes can be rejected.' });
  }

  const now = new Date().toISOString();
  const { review_notes = 'Recount requested by Pharmacy Administrator.' } = req.body || {};
  session.status = 'rejected';
  session.reviewed_by_id = ctx.user.id;
  session.reviewed_by_name = ctx.user.name;
  session.reviewed_at = now;
  session.review_notes = review_notes;
  session.audit_trail.push({
    action: 'REJECTED',
    actor_id: ctx.user.id,
    actor_name: ctx.user.name,
    actor_role: ctx.user.role,
    timestamp: now,
    details: `Rejected: ${review_notes}. Inventory quantities unchanged.`,
  });

  syncNotificationLifecycle({
    event_key: `si-stocktake-approval-${session.id}`,
    lifecycle_status: 'REJECTED',
    actor: { id: ctx.user.id, name: ctx.user.name, role: ctx.user.role },
    details: `Stocktake ${session.reference_number} rejected.`,
  });

  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'STOCKTAKE_REJECTED',
    'info',
    `Rejected physical stocktake ${session.reference_number}: ${review_notes}`
  );
  storageManager.scheduleSave();

  res.json({ stocktake: session });
});

// 5. Persisted Purchase Orders (Created ONLY upon explicit staff approval — never auto-generated)
stockIntelligenceRouter.get('/api/stock-intelligence/purchase-orders', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;
  const db = ensureStockIntelligenceCollections();
  const orders = (db.stockPurchaseOrders || [])
    .filter((po) => po.pharmacy_id === ctx.pharmacyId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  res.json({ purchase_orders: orders });
});

stockIntelligenceRouter.post('/api/stock-intelligence/purchase-orders', async (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;
  if (!(await assertFacilityExistsForStockWrite(req, res, ctx.pharmacyId))) return;

  const db = ensureStockIntelligenceCollections();
  const { supplier_name, supplier_lead_time_days = 7, branch_id = 'main', branch_name = 'Main Dispensary', urgency = 'routine', items = [], notes, recommendation_source } = req.body || {};

  if (!supplier_name || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'supplier_name and at least one order item are required.' });
  }

  const normalizedItems = items.map((line: any) => {
    const qty = Math.max(1, Math.floor(Number(line.quantity) || 1));
    const unitCost = Math.max(0, Number(line.unit_cost_kes) || 0);
    return {
      inventory_id: line.inventory_id,
      brand_name: String(line.brand_name || 'Medicine'),
      generic_name: line.generic_name,
      batch_number: line.batch_number,
      expiry_date: line.expiry_date,
      quantity: qty,
      unit_cost_kes: unitCost,
      total_cost_kes: round2(qty * unitCost),
      received_quantity: 0,
    };
  });

  const now = new Date().toISOString();
  const totalCost = round2(normalizedItems.reduce((s: number, x: any) => s + x.total_cost_kes, 0));
  const po: PersistedPurchaseOrder = {
    id: `po-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    po_number: `PO-${getNairobiTodayStr().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: ctx.pharmacyId,
    branch_id,
    branch_name,
    supplier_name,
    supplier_lead_time_days: Number(supplier_lead_time_days) || 7,
    status: ctx.user.role === 'admin' ? 'approved' : 'draft',
    urgency,
    items: normalizedItems,
    total_cost_kes: totalCost,
    recommendation_source,
    notes,
    created_by_id: ctx.user.id,
    created_by_name: ctx.user.name,
    approved_by_id: ctx.user.role === 'admin' ? ctx.user.id : undefined,
    approved_by_name: ctx.user.role === 'admin' ? ctx.user.name : undefined,
    created_at: now,
    updated_at: now,
  };

  db.stockPurchaseOrders!.unshift(po);
  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'PURCHASE_ORDER_CREATED',
    'info',
    `Created Purchase Order ${po.po_number} for ${supplier_name} (KES ${totalCost.toLocaleString()}, ${normalizedItems.length} item(s)).`
  );
  storageManager.scheduleSave();

  res.status(201).json({ purchase_order: po });
});

stockIntelligenceRouter.patch('/api/stock-intelligence/purchase-orders/:id', async (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;
  if (req.body?.action === 'receive' && !(await assertFacilityExistsForStockWrite(req, res, ctx.pharmacyId))) {
    return;
  }

  const db = ensureStockIntelligenceCollections();
  const po = db.stockPurchaseOrders!.find((p) => p.id === req.params.id && p.pharmacy_id === ctx.pharmacyId);
  if (!po) return res.status(404).json({ error: 'Purchase order not found.' });

  const { action } = req.body || {};
  const now = new Date().toISOString();

  if (action === 'approve') {
    if (ctx.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only Pharmacy Administrator can approve purchase orders.' });
    }
    po.status = 'approved';
    po.approved_by_id = ctx.user.id;
    po.approved_by_name = ctx.user.name;
    po.updated_at = now;
  } else if (action === 'mark_ordered') {
    po.status = 'ordered';
    po.updated_at = now;
  } else if (action === 'cancel') {
    po.status = 'cancelled';
    po.updated_at = now;
  } else if (action === 'receive') {
    if (po.status === 'received' || po.status === 'cancelled') {
      return res.status(409).json({ error: `Purchase order is already ${po.status}.` });
    }
    for (const line of po.items) {
      const remaining = Math.max(0, line.quantity - (line.received_quantity || 0));
      if (remaining <= 0) continue;
      line.received_quantity = line.quantity;

      if (line.inventory_id) {
        const inv = db.inventory.find((i) => i.id === line.inventory_id && i.pharmacy_id === ctx.pharmacyId);
        if (inv) {
          const prevStock = Number(inv.current_stock) || 0;
          const prevCost = resolveEffectiveUnitCost(inv).unitCost;
          if (line.unit_cost_kes > 0) {
            if (prevCost !== null && prevStock > 0) {
              inv.weighted_avg_cost_kes = round2((prevStock * prevCost + remaining * line.unit_cost_kes) / (prevStock + remaining));
            } else {
              inv.weighted_avg_cost_kes = line.unit_cost_kes;
            }
            inv.purchase_cost_kes = line.unit_cost_kes;
            inv.costing_method = inv.costing_method || 'weighted_average';
          }
          inv.current_stock = prevStock + remaining;
          inv.last_restocked_at = now;
          if (!inv.received_at) inv.received_at = now;
          inv.is_opening_balance = false;
          inv.supplier_name = po.supplier_name;
          inv.supplier_lead_time_days = po.supplier_lead_time_days;
          inv.status = computeInventoryStockStatus(inv.current_stock, inv.reorder_level, inv.status, isBatchExpiredNairobi(inv));
          appendStockMovementLedger({
            pharmacy_id: ctx.pharmacyId,
            branch_id: inv.branch_id || 'main',
            branch_name: inv.branch_name || 'Main Dispensary',
            inventory_id: inv.id,
            brand_name: inv.brand_name,
            batch_number: inv.batch_number,
            movement_type: 'purchase_receive',
            quantity_delta: remaining,
            unit_cost_kes: line.unit_cost_kes || undefined,
            total_cost_kes: line.unit_cost_kes ? round2(remaining * line.unit_cost_kes) : undefined,
            reference_id: po.id,
            reference_code: po.po_number,
            actor_id: ctx.user.id,
            actor_name: ctx.user.name,
            actor_role: ctx.user.role,
            notes: `Received via ${po.po_number} from ${po.supplier_name}`,
            timestamp: now,
          });
        }
      }
    }
    po.status = 'received';
    po.received_by_id = ctx.user.id;
    po.received_by_name = ctx.user.name;
    po.received_at = now;
    po.updated_at = now;
    appendPharmacyAudit(
      ctx.pharmacyId,
      ctx.user,
      'PURCHASE_ORDER_RECEIVED',
      'info',
      `Received stock against ${po.po_number} from ${po.supplier_name}. Weighted average costs updated.`
    );
  } else {
    return res.status(400).json({ error: 'Unsupported purchase order action.' });
  }

  storageManager.scheduleSave();
  res.json({ purchase_order: po });
});

// 6. POST /api/stock-intelligence/items/:id/capital-action (Cost completion, essential medicine exemption, purchasing restriction, lawful intervention note)
stockIntelligenceRouter.post('/api/stock-intelligence/items/:id/capital-action', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;

  const db = storageManager.getState();
  const inv = db.inventory.find((i) => i.id === req.params.id && i.pharmacy_id === ctx.pharmacyId);
  if (!inv) return res.status(404).json({ error: 'Inventory item not found.' });

  const {
    purchase_cost_kes,
    supplier_name,
    supplier_lead_time_days,
    branch_id,
    branch_name,
    storage_location,
    max_stock_level,
    is_essential_or_emergency,
    purchasing_restricted,
    purchasing_restriction_reason,
    capital_action_note,
  } = req.body || {};

  if (purchase_cost_kes !== undefined) {
    if (ctx.user.role !== 'admin' && ctx.user.role !== 'pharmacist') {
      return res.status(403).json({ error: 'Unauthorized to alter purchase cost figures.' });
    }
    const cost = Number(purchase_cost_kes);
    if (!Number.isFinite(cost) || cost < 0) {
      return res.status(400).json({ error: 'purchase_cost_kes must be a valid non-negative number.' });
    }
    inv.purchase_cost_kes = cost;
    inv.weighted_avg_cost_kes = cost;
    inv.costing_method = inv.costing_method || 'weighted_average';
  }
  if (supplier_name !== undefined) inv.supplier_name = String(supplier_name).trim();
  if (supplier_lead_time_days !== undefined) inv.supplier_lead_time_days = Math.max(1, Number(supplier_lead_time_days) || 7);
  if (branch_id !== undefined) inv.branch_id = String(branch_id).trim();
  if (branch_name !== undefined) inv.branch_name = String(branch_name).trim();
  if (storage_location !== undefined) inv.storage_location = String(storage_location).trim();
  if (max_stock_level !== undefined) inv.max_stock_level = Math.max(1, Number(max_stock_level) || 50);
  if (is_essential_or_emergency !== undefined) inv.is_essential_or_emergency = Boolean(is_essential_or_emergency);
  if (purchasing_restricted !== undefined) {
    inv.purchasing_restricted = Boolean(purchasing_restricted);
    if (purchasing_restriction_reason !== undefined) {
      inv.purchasing_restriction_reason = String(purchasing_restriction_reason).trim();
    }
  }
  if (capital_action_note !== undefined) inv.capital_action_note = String(capital_action_note).trim();

  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'STOCK_CAPITAL_ACTION',
    'info',
    `Updated Stock Intelligence metadata for ${inv.brand_name} (Batch ${inv.batch_number}).`
  );
  storageManager.scheduleSave();

  res.json({ item: inv });
});

// 7. GET /api/stock-intelligence/reports/export (All 10 Reports in CSV, Excel .xls, or JSON)
const VALID_REPORT_TYPES = new Set([
  'valuation',
  'ageing',
  'fast_moving',
  'slow_moving',
  'non_moving',
  'expiry',
  'reconciliation',
  'capital_recovery',
  'purchasing',
  'financial_health',
]);

function escapeCsvCell(val: any): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeXml(val: any): string {
  const s = val === null || val === undefined ? '' : String(val);
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

stockIntelligenceRouter.get('/api/stock-intelligence/reports/export', (req: AuthedRequest, res: Response) => {
  const ctx = assertPharmacyTenantAccess(req, res, ['admin', 'pharmacist', 'pharmTech']);
  if (!ctx) return;

  const reportType = String(req.query.report_type || 'valuation');
  if (!VALID_REPORT_TYPES.has(reportType)) {
    return res.status(400).json({ error: `Invalid report_type "${reportType}".` });
  }
  const format = String(req.query.format || 'json').toLowerCase();

  const overview = computeStockIntelligenceOverview(ctx.pharmacyId, {
    branch_id: req.query.branch_id as string,
    date_from: req.query.date_from as string,
    date_to: req.query.date_to as string,
    category: req.query.category as string,
    supplier: req.query.supplier as string,
    search: req.query.search as string,
  });

  const db = ensureStockIntelligenceCollections();
  let title = '';
  let headers: string[] = [];
  let rows: Array<Array<string | number>> = [];

  if (reportType === 'valuation') {
    title = 'Stock Valuation Report (Purchase Cost)';
    headers = ['Brand Name', 'Generic Name', 'Category', 'Branch', 'Supplier', 'Batch', 'Expiry', 'Qty Available', 'Purchase Cost (KES)', 'Total Value at Cost (KES)', '% of Total', 'Status'];
    rows = overview.items.map((i) => [
      i.brand_name,
      i.generic_name,
      i.category,
      i.branch_name,
      i.supplier_name,
      i.batch_number,
      i.expiry_date,
      i.current_stock,
      i.effective_unit_cost_kes ?? 'DATA INCOMPLETE',
      i.total_value_at_cost_kes ?? 'DATA INCOMPLETE',
      `${i.pct_of_total_inventory_value}%`,
      i.data_incomplete ? 'DATA INCOMPLETE' : i.ageing_class,
    ]);
  } else if (
    reportType === 'ageing' ||
    reportType === 'fast_moving' ||
    reportType === 'slow_moving' ||
    reportType === 'non_moving'
  ) {
    const classMap: Record<string, StockAgeingClass | null> = {
      ageing: null,
      fast_moving: 'FAST_MOVING',
      slow_moving: 'SLOW_MOVING',
      non_moving: 'NON_MOVING',
    };
    const targetClass = classMap[reportType];
    title =
      reportType === 'fast_moving'
        ? 'Fast-Moving Stock Report (<= 30 Days)'
        : reportType === 'slow_moving'
        ? 'Slow-Moving Stock Report (31-90 Days)'
        : reportType === 'non_moving'
        ? 'Non-Moving Stock Report (> 90 Days)'
        : 'Inventory Ageing Report';
    const filtered = targetClass ? overview.items.filter((i) => i.ageing_class === targetClass) : overview.items;
    headers = ['Brand Name', 'Category', 'Branch', 'Supplier', 'Batch', 'Ageing Class', 'Qty Available', 'Unit Cost (KES)', 'Total Value (KES)', '% Total Value', 'Last Sale Date', 'Days Since Last Sale'];
    rows = filtered.map((i) => [
      i.brand_name,
      i.category,
      i.branch_name,
      i.supplier_name,
      i.batch_number,
      i.ageing_class,
      i.current_stock,
      i.effective_unit_cost_kes ?? 'DATA INCOMPLETE',
      i.total_value_at_cost_kes ?? 'DATA INCOMPLETE',
      `${i.pct_of_total_inventory_value}%`,
      i.last_sale_date || 'No Recorded Sale',
      i.days_since_last_sale ?? 'N/A',
    ]);
  } else if (reportType === 'expiry') {
    title = 'Expiry Exposure & FEFO Batch Report';
    headers = ['Brand Name', 'Branch', 'Supplier', 'Batch Number', 'Expiry Date', 'Days to Expiry', 'Expiry Bucket', 'FEFO Rank', 'Qty Available', 'Cost Exposure (KES)', 'POS/Dispense Status'];
    rows = overview.expiry_batches.map((b) => [
      b.brand_name,
      b.branch_name,
      b.supplier_name,
      b.batch_number,
      b.expiry_date,
      b.days_to_expiry ?? 'N/A',
      b.expiry_bucket,
      b.fefo_rank > 0 ? `#${b.fefo_rank}${b.fefo_recommended ? ' (Use First)' : ''}` : 'Blocked',
      b.current_stock,
      b.cost_exposure_kes ?? 'DATA INCOMPLETE',
      b.is_blocked_from_sale ? 'BLOCKED (EXPIRED)' : 'ACTIVE',
    ]);
  } else if (reportType === 'reconciliation') {
    title = 'Physical Stocktake & Reconciliation Report';
    const stocktakes = (db.stocktakes || []).filter((s) => s.pharmacy_id === ctx.pharmacyId);
    headers = ['Reference', 'Branch', 'Location', 'Status', 'Initiated By', 'Approved By', 'System Units', 'Physical Units', 'Shortage (KES)', 'Surplus (KES)', 'Net Variance (KES)'];
    rows = stocktakes.map((s) => [
      s.reference_number,
      s.branch_name,
      s.storage_location,
      s.status,
      s.initiated_by_name,
      s.reviewed_by_name || 'Pending',
      s.total_system_units,
      s.total_physical_units,
      s.total_shortage_kes,
      s.total_surplus_kes,
      s.net_variance_kes,
    ]);
  } else if (reportType === 'capital_recovery') {
    title = 'Capital Recovery Opportunity Report (> 90 Days Non-Moving)';
    headers = ['Brand Name', 'Branch', 'Supplier', 'Batch', 'Expiry Date', 'Qty Available', 'Unit Cost (KES)', 'Tied Capital (KES)', 'Days Idle', 'Purchasing Restricted', 'Recommended Interventions'];
    rows = overview.capital_recovery_items.map((c) => [
      c.brand_name,
      c.branch_name,
      c.supplier_name,
      c.batch_number,
      c.expiry_date,
      c.current_stock,
      c.effective_unit_cost_kes ?? 'DATA INCOMPLETE',
      c.capital_tied_up_kes ?? 'DATA INCOMPLETE',
      c.days_since_last_sale ?? 'N/A',
      c.purchasing_restricted ? 'YES' : 'NO',
      c.suggested_interventions.join(' | '),
    ]);
  } else if (reportType === 'purchasing') {
    title = 'Smart Purchasing Recommendations Report';
    headers = ['Brand Name', 'Branch', 'Supplier', 'Lead Time (Days)', 'On Hand', 'Incoming PO', 'Avg Daily Sales', 'Days Cover', 'Recommendation', 'Suggested Qty', 'Est. PO Cost (KES)', 'Reason'];
    rows = overview.purchasing_recommendations.map((p) => [
      p.brand_name,
      p.branch_name,
      p.supplier_name,
      p.supplier_lead_time_days,
      p.current_stock,
      p.incoming_po_units,
      p.avg_daily_units_sold,
      p.days_of_cover ?? 'N/A',
      p.status,
      p.suggested_order_qty,
      p.estimated_po_cost_kes ?? 'DATA INCOMPLETE',
      p.reason,
    ]);
  } else if (reportType === 'financial_health') {
    title = 'Monthly Pharmacy Financial Health Report';
    const hs = overview.health_score.current;
    headers = ['Dimension', 'Score (/100)', 'Weight (%)', 'Weighted Contribution', 'Details'];
    rows = [
      ['Overall Financial Health Score', hs.overall_score, 100, hs.overall_score, `Previous Month: ${overview.health_score.previous?.overall_score ?? 'Baseline'} (${overview.health_score.trend})`],
      ['Inventory Movement', hs.dimensions.inventory_movement.score, hs.dimensions.inventory_movement.weight, round1((hs.dimensions.inventory_movement.score * hs.dimensions.inventory_movement.weight) / 100), hs.dimensions.inventory_movement.detail],
      ['Expiry Management', hs.dimensions.expiry_management.score, hs.dimensions.expiry_management.weight, round1((hs.dimensions.expiry_management.score * hs.dimensions.expiry_management.weight) / 100), hs.dimensions.expiry_management.detail],
      ['Stock Availability', hs.dimensions.stock_availability.score, hs.dimensions.stock_availability.weight, round1((hs.dimensions.stock_availability.score * hs.dimensions.stock_availability.weight) / 100), hs.dimensions.stock_availability.detail],
      ['Replenishment Discipline', hs.dimensions.replenishment_discipline.score, hs.dimensions.replenishment_discipline.weight, round1((hs.dimensions.replenishment_discipline.score * hs.dimensions.replenishment_discipline.weight) / 100), hs.dimensions.replenishment_discipline.detail],
      ['Inventory Reconciliation', hs.dimensions.inventory_reconciliation.score, hs.dimensions.inventory_reconciliation.weight, round1((hs.dimensions.inventory_reconciliation.score * hs.dimensions.inventory_reconciliation.weight) / 100), hs.dimensions.inventory_reconciliation.detail],
      ['Capital Utilisation', hs.dimensions.capital_utilisation.score, hs.dimensions.capital_utilisation.weight, round1((hs.dimensions.capital_utilisation.score * hs.dimensions.capital_utilisation.weight) / 100), hs.dimensions.capital_utilisation.detail],
    ];
  }

  appendPharmacyAudit(
    ctx.pharmacyId,
    ctx.user,
    'DATA_EXPORT',
    'info',
    `Exported Stock Intelligence report "${reportType}" in ${format.toUpperCase()} format (${rows.length} rows).`
  );

  if (format === 'csv') {
    const csvLines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="afyaconnect_${reportType}_${getNairobiTodayStr()}.csv"`);
    return res.send(csvLines.join('\r\n'));
  }

  if (format === 'xls' || format === 'excel') {
    const htmlTable = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeXml(title)}</title></head><body><h2>${escapeXml(overview.pharmacy_name)} — ${escapeXml(title)}</h2><p>Generated: ${escapeXml(overview.generated_at)} (Africa/Nairobi) · Total Inventory Cost: KES ${overview.summary.total_inventory_value_kes.toLocaleString()}</p><table border="1" cellspacing="0" cellpadding="4"><thead><tr>${headers.map((h) => `<th>${escapeXml(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${escapeXml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="afyaconnect_${reportType}_${getNairobiTodayStr()}.xls"`);
    return res.send(htmlTable);
  }

  res.json({
    report_type: reportType,
    title,
    pharmacy_name: overview.pharmacy_name,
    generated_at: overview.generated_at,
    summary: overview.summary,
    headers,
    rows,
  });
});

// 8. SUPERADMIN GOVERNANCE & ANONYMIZED ADOPTION ONLY (Zero financial, batch, or clinical pharmacy figures!)
stockIntelligenceRouter.get('/api/stock-intelligence/superadmin/governance', (req: AuthedRequest, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Only Platform SuperAdmin can access Stock Intelligence platform governance.' });
  }

  const db = ensureStockIntelligenceCollections();
  const pharmacyTenants = db.pharmacies.filter((p) => p.facility_type !== 'professional_centre');

  const facilities = pharmacyTenants.map((ph) => {
    const cfg = getOrCreatePharmacyStockConfig(ph.id);
    const hasStocktakes = (db.stocktakes || []).some((s) => s.pharmacy_id === ph.id);
    const hasPurchaseOrders = (db.stockPurchaseOrders || []).some((p) => p.pharmacy_id === ph.id);
    const hasSnapshots = (db.monthlyHealthSnapshots || []).some((m) => m.pharmacy_id === ph.id);
    return {
      pharmacy_id: ph.id,
      pharmacy_name: ph.name,
      county: ph.county,
      subscription_tier: ph.subscription_plan || 'standard',
      feature_enabled: cfg.feature_enabled,
      adoption_active: hasStocktakes || hasPurchaseOrders || hasSnapshots,
      stocktakes_used: hasStocktakes,
      purchasing_workflow_used: hasPurchaseOrders,
    };
  });

  res.json({
    privacy_notice:
      'Governance view exposes feature activation and anonymized adoption flags only. Individual pharmacy valuations, supplier costs, batches, and commercial sales remain strictly tenant-isolated.',
    summary: {
      total_pharmacy_tenants: facilities.length,
      feature_enabled_count: facilities.filter((f) => f.feature_enabled).length,
      anonymized_active_adoption_count: facilities.filter((f) => f.adoption_active).length,
      total_stocktakes_initiated_platform: (db.stocktakes || []).length,
      total_approved_stocktakes_platform: (db.stocktakes || []).filter((s) => s.status === 'approved').length,
      total_health_snapshots_generated: (db.monthlyHealthSnapshots || []).length,
    },
    facilities,
  });
});

stockIntelligenceRouter.patch('/api/stock-intelligence/superadmin/governance/:pharmacyId', (req: AuthedRequest, res: Response) => {
  const user = resolveAuthenticatedUser(req);
  if (!user || user.role !== 'superadmin') {
    return res.status(403).json({ error: 'Only Platform SuperAdmin can toggle module availability.' });
  }

  const db = ensureStockIntelligenceCollections();
  const target = db.pharmacies.find((p) => p.id === req.params.pharmacyId);
  if (!target) return res.status(404).json({ error: 'Pharmacy tenant not found.' });

  const cfg = getOrCreatePharmacyStockConfig(target.id);
  cfg.feature_enabled = Boolean(req.body?.feature_enabled);
  cfg.updated_by_name = user.name;
  cfg.updated_at = new Date().toISOString();

  appendPharmacyAudit(
    target.id,
    user,
    'SETTINGS_UPDATED',
    'info',
    `Platform SuperAdmin ${cfg.feature_enabled ? 'enabled' : 'disabled'} Stock Intelligence availability for ${target.name}.`
  );
  storageManager.scheduleSave();

  res.json({
    pharmacy_id: target.id,
    feature_enabled: cfg.feature_enabled,
  });
});
