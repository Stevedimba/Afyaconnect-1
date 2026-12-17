import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Lock,
  PackageCheck,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  CapitalRecoveryItem,
  ExpiryBatchItem,
  HealthScoreDimensionWeights,
  PersistedPurchaseOrder,
  PurchasingRecommendationItem,
  Role,
  StockAgeingItem,
  StockIntelligenceOverview,
  StockNotificationThresholds,
  StocktakeSession,
} from '../../types';
import { api, getSession } from '../../services/api';
import {
  STOCK_INTELLIGENCE_DRILLDOWN_KEY,
  StockIntelligenceDrilldownTarget,
} from './StockIntelligenceDashboardCard';

type WorkspaceTab =
  | 'ageing'
  | 'expiry'
  | 'stocktake'
  | 'purchasing'
  | 'capital_recovery'
  | 'financial_health'
  | 'reports'
  | 'availability';

interface StockIntelligenceWorkspaceProps {
  currentRole?: Role;
  onRefreshParent?: () => void;
  initialDrilldown?: StockIntelligenceDrilldownTarget | null;
}

const REPORT_CATALOG: Array<{
  id: string;
  title: string;
  description: string;
}> = [
  { id: 'valuation', title: '1. Stock Valuation Report', description: 'All stocked batches valued strictly at purchase or weighted-average cost (KES).' },
  { id: 'ageing', title: '2. Inventory Ageing Report', description: 'Complete breakdown across Fast, Slow, Non-Moving, New Stock, and No Sales History.' },
  { id: 'fast_moving', title: '3. Fast-Moving Stock Report', description: 'Products with recorded sales within the last 30 days.' },
  { id: 'slow_moving', title: '4. Slow-Moving Stock Report', description: 'Products with no sale in 31–90 days requiring gentle attention.' },
  { id: 'non_moving', title: '5. Non-Moving Stock Report', description: 'Idle shelf stock with no sale for over 90 days.' },
  { id: 'expiry', title: '6. Expiry Exposure & FEFO Report', description: 'Expired (blocked) and approaching-expiry batches with FEFO dispensing sequence.' },
  { id: 'reconciliation', title: '7. Stock Reconciliation Report', description: 'Physical stocktake sessions, shortages, surpluses, and net KES variances.' },
  { id: 'capital_recovery', title: '8. Capital Recovery Opportunity Report', description: 'Tied capital in >90-day stock with suggested lawful pharmacy interventions.' },
  { id: 'purchasing', title: '9. Purchasing Recommendations Report', description: 'Lead-time, velocity, and expiry-aware replenishment guidance.' },
  { id: 'financial_health', title: '10. Monthly Financial Health Report', description: '6-dimension score (/100), weights, and essential-medicine exemption audit.' },
];

const formatKes = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'DATA INCOMPLETE';
  return `KES ${value.toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
};

export const StockIntelligenceWorkspace: React.FC<StockIntelligenceWorkspaceProps> = ({
  currentRole: propRole,
  onRefreshParent,
  initialDrilldown,
}) => {
  const sessionUser = getSession();
  const role: Role = propRole || sessionUser?.role || 'pharmacist';
  const isAssistant = role === 'assistant';
  const isAdmin = role === 'admin';

  // Parse any stored drilldown from Dashboard Card click
  const resolvedInitial = useMemo<StockIntelligenceDrilldownTarget | null>(() => {
    if (initialDrilldown) return initialDrilldown;
    try {
      const raw = sessionStorage.getItem(STOCK_INTELLIGENCE_DRILLDOWN_KEY);
      if (raw) {
        sessionStorage.removeItem(STOCK_INTELLIGENCE_DRILLDOWN_KEY);
        return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    return null;
  }, [initialDrilldown]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
    if (isAssistant) return 'stocktake';
    return resolvedInitial?.tab || 'ageing';
  });

  // Filters
  const [branchId, setBranchId] = useState<string>(resolvedInitial?.branch_id || 'all');
  const [dateFrom, setDateFrom] = useState<string>(resolvedInitial?.date_from || '');
  const [dateTo, setDateTo] = useState<string>(resolvedInitial?.date_to || '');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [ageingFilter, setAgeingFilter] = useState<string>(resolvedInitial?.ageingFilter || 'ALL');
  const [expiryFilter, setExpiryFilter] = useState<string>(resolvedInitial?.expiryFilter || 'all');
  const [purchasingFilter, setPurchasingFilter] = useState<string>(resolvedInitial?.purchasingFilter || 'ALL');

  // Core data
  const [overview, setOverview] = useState<StockIntelligenceOverview | null>(null);
  const [stocktakes, setStocktakes] = useState<StocktakeSession[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PersistedPurchaseOrder[]>([]);
  const [availabilityItems, setAvailabilityItems] = useState<any[]>([]);
  const [availabilitySearch, setAvailabilitySearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Item Cost & Capital Action Modal
  const [editingItem, setEditingItem] = useState<StockAgeingItem | null>(null);
  const [itemEditForm, setItemEditForm] = useState({
    purchase_cost_kes: '',
    supplier_name: '',
    supplier_lead_time_days: '7',
    max_stock_level: '200',
    storage_location: '',
    is_essential_or_emergency: false,
    purchasing_restricted: false,
    purchasing_restriction_reason: '',
    capital_action_note: '',
  });
  const [savingItemEdit, setSavingItemEdit] = useState<boolean>(false);

  // Stocktake Workspace State
  const [newStocktakeForm, setNewStocktakeForm] = useState({
    branch_id: 'all',
    storage_location: 'All Locations',
    category: 'all',
    scope_description: '',
  });
  const [selectedStocktakeId, setSelectedStocktakeId] = useState<string>('');
  const [countDrafts, setCountDrafts] = useState<Record<string, { physical: string; reason: string }>>({});
  const [adminReviewNotes, setAdminReviewNotes] = useState<string>('');
  const [stocktakeBusy, setStocktakeBusy] = useState<boolean>(false);

  // Capital Recovery Calculator
  const [recoveryTargetPct, setRecoveryTargetPct] = useState<25 | 50 | 75 | 100>(50);
  const [recoveryNotes, setRecoveryNotes] = useState<Record<string, string>>({});

  // Config / Weights Form (Admin)
  const [weightsDraft, setWeightsDraft] = useState<HealthScoreDimensionWeights>({
    inventory_movement: 25,
    expiry_management: 20,
    stock_availability: 15,
    replenishment_discipline: 15,
    inventory_reconciliation: 10,
    capital_utilisation: 15,
  });
  const [thresholdsDraft, setThresholdsDraft] = useState<StockNotificationThresholds>({
    slow_moving_alert_days: 31,
    non_moving_alert_days: 90,
    new_stock_grace_days: 30,
    expiry_warning_days: 90,
    high_non_moving_capital_kes: 250000,
    high_non_moving_pct: 25,
    stockout_cover_days: 7,
    stocktake_reminder_days: 30,
  });
  const [savingConfig, setSavingConfig] = useState<boolean>(false);

  // Printable A4 Report Preview Modal
  const [printReportData, setPrintReportData] = useState<{
    title: string;
    pharmacy_name: string;
    generated_at: string;
    summary: any;
    headers: string[];
    rows: Array<Array<string | number>>;
  } | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 5000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      if (isAssistant) {
        const [stRes, availRes] = await Promise.all([
          api.getStocktakes(),
          api.getStockAvailability(availabilitySearch),
        ]);
        setStocktakes(stRes.stocktakes || []);
        setAvailabilityItems(availRes.items || []);
        if (!selectedStocktakeId && stRes.stocktakes?.length) {
          setSelectedStocktakeId(stRes.stocktakes[0].id);
        }
      } else {
        const [ov, stRes, poRes] = await Promise.all([
          api.getStockIntelligenceOverview({
            branch_id: branchId,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            category: categoryFilter,
            supplier: supplierFilter,
            search: searchQuery || undefined,
          }),
          api.getStocktakes(),
          api.getStockPurchaseOrders(),
        ]);
        setOverview(ov);
        setStocktakes(stRes.stocktakes || []);
        setPurchaseOrders(poRes.purchase_orders || []);
        if (ov.config) {
          setWeightsDraft(ov.config.score_weights);
          setThresholdsDraft(ov.config.thresholds);
        }
        if (!selectedStocktakeId && stRes.stocktakes?.length) {
          setSelectedStocktakeId(stRes.stocktakes[0].id);
        }
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to load Stock Intelligence data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAssistant, branchId, dateFrom, dateTo, categoryFilter, supplierFilter]);

  // Sync draft physical counts when selecting a stocktake session
  const activeStocktake = useMemo(
    () => stocktakes.find((s) => s.id === selectedStocktakeId) || stocktakes[0] || null,
    [stocktakes, selectedStocktakeId]
  );

  useEffect(() => {
    if (!activeStocktake) return;
    const nextDrafts: Record<string, { physical: string; reason: string }> = {};
    for (const line of activeStocktake.items) {
      nextDrafts[line.inventory_id] = {
        physical: line.physical_quantity !== null && line.physical_quantity !== undefined ? String(line.physical_quantity) : '',
        reason: line.variance_reason || '',
      };
    }
    setCountDrafts(nextDrafts);
  }, [activeStocktake?.id, activeStocktake?.status]);

  // Filtered views
  const filteredAgeingItems = useMemo(() => {
    const base = overview?.items || [];
    const q = searchQuery.trim().toLowerCase();
    return base.filter((i) => {
      if (q) {
        const hay = `${i.brand_name} ${i.generic_name} ${i.batch_number} ${i.supplier_name} ${i.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (ageingFilter === 'DATA_INCOMPLETE') return i.data_incomplete;
      if (ageingFilter !== 'ALL') return i.ageing_class === ageingFilter;
      return true;
    });
  }, [overview?.items, searchQuery, ageingFilter]);

  const filteredExpiryBatches = useMemo<ExpiryBatchItem[]>(() => {
    const base = overview?.expiry_batches || [];
    return base.filter((b) => {
      if (expiryFilter === 'all') return true;
      if (expiryFilter === 'approaching') {
        return b.expiry_bucket === 'expiring_30' || b.expiry_bucket === 'expiring_60' || b.expiry_bucket === 'expiring_90';
      }
      return b.expiry_bucket === expiryFilter;
    });
  }, [overview?.expiry_batches, expiryFilter]);

  const filteredPurchasing = useMemo<PurchasingRecommendationItem[]>(() => {
    const base = overview?.purchasing_recommendations || [];
    return base.filter((p) => {
      if (purchasingFilter === 'ALL') return true;
      if (purchasingFilter === 'REORDER') return p.status === 'REORDER_NOW' || p.status === 'REORDER_SOON';
      if (purchasingFilter === 'STOCKOUT') {
        return p.days_of_cover !== null && p.days_of_cover <= p.supplier_lead_time_days;
      }
      return p.status === purchasingFilter;
    });
  }, [overview?.purchasing_recommendations, purchasingFilter]);

  // Handlers
  const openEditItem = (item: StockAgeingItem) => {
    setEditingItem(item);
    setItemEditForm({
      purchase_cost_kes:
        item.effective_unit_cost_kes !== null && item.effective_unit_cost_kes !== undefined
          ? String(item.effective_unit_cost_kes)
          : '',
      supplier_name: item.supplier_name || '',
      supplier_lead_time_days: String(item.supplier_lead_time_days || 7),
      max_stock_level: String(item.max_stock_level || 200),
      storage_location: item.storage_location || 'Main Shelf',
      is_essential_or_emergency: Boolean(item.is_essential_or_emergency),
      purchasing_restricted: Boolean(item.purchasing_restricted),
      purchasing_restriction_reason: item.purchasing_restriction_reason || '',
      capital_action_note: item.capital_action_note || '',
    });
  };

  const handleSaveItemMetadata = async () => {
    if (!editingItem) return;
    setSavingItemEdit(true);
    try {
      const payload: any = {
        supplier_name: itemEditForm.supplier_name.trim() || undefined,
        supplier_lead_time_days: Math.max(1, Number(itemEditForm.supplier_lead_time_days) || 7),
        max_stock_level: Math.max(1, Number(itemEditForm.max_stock_level) || 50),
        storage_location: itemEditForm.storage_location.trim() || undefined,
        is_essential_or_emergency: itemEditForm.is_essential_or_emergency,
        purchasing_restricted: itemEditForm.purchasing_restricted,
        purchasing_restriction_reason: itemEditForm.purchasing_restriction_reason.trim() || undefined,
        capital_action_note: itemEditForm.capital_action_note.trim() || undefined,
      };
      if (itemEditForm.purchase_cost_kes !== '') {
        payload.purchase_cost_kes = Number(itemEditForm.purchase_cost_kes);
      }
      await api.updateStockCapitalItem(editingItem.inventory_id, payload);
      setEditingItem(null);
      showNotice('success', `Updated purchase cost & capital controls for ${editingItem.brand_name}.`);
      await loadData();
      onRefreshParent?.();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to save item updates.');
    } finally {
      setSavingItemEdit(false);
    }
  };

  const handleInitiateStocktake = async () => {
    setStocktakeBusy(true);
    try {
      const res = await api.initiateStocktake({
        branch_id: newStocktakeForm.branch_id === 'all' ? undefined : newStocktakeForm.branch_id,
        storage_location: newStocktakeForm.storage_location,
        category: newStocktakeForm.category === 'all' ? undefined : newStocktakeForm.category,
        scope_description: newStocktakeForm.scope_description.trim() || undefined,
      });
      setSelectedStocktakeId(res.stocktake.id);
      showNotice('success', `Initiated physical stocktake ${res.stocktake.reference_number}.`);
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to initiate stocktake.');
    } finally {
      setStocktakeBusy(false);
    }
  };

  const handleSaveCounts = async () => {
    if (!activeStocktake) return;
    setStocktakeBusy(true);
    try {
      const counts = activeStocktake.items.map((line) => {
        const draft = countDrafts[line.inventory_id];
        const parsed = draft?.physical === '' || draft?.physical === undefined ? null : Number(draft.physical);
        return {
          inventory_id: line.inventory_id,
          physical_quantity: parsed !== null && Number.isFinite(parsed) ? parsed : null,
          variance_reason: draft?.reason || '',
        };
      });
      await api.saveStocktakeCounts(activeStocktake.id, counts);
      showNotice('success', `Saved physical counts for ${activeStocktake.reference_number}.`);
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to save physical counts.');
    } finally {
      setStocktakeBusy(false);
    }
  };

  const handleSubmitStocktake = async () => {
    if (!activeStocktake) return;
    setStocktakeBusy(true);
    try {
      // Save latest drafts first before submitting
      const counts = activeStocktake.items.map((line) => {
        const draft = countDrafts[line.inventory_id];
        const parsed = draft?.physical === '' || draft?.physical === undefined ? null : Number(draft.physical);
        return {
          inventory_id: line.inventory_id,
          physical_quantity: parsed !== null && Number.isFinite(parsed) ? parsed : null,
          variance_reason: draft?.reason || '',
        };
      });
      await api.saveStocktakeCounts(activeStocktake.id, counts);
      await api.submitStocktake(activeStocktake.id);
      showNotice('success', `Stocktake ${activeStocktake.reference_number} submitted for Pharmacy Admin approval.`);
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to submit stocktake.');
    } finally {
      setStocktakeBusy(false);
    }
  };

  const handleApproveStocktake = async () => {
    if (!activeStocktake) return;
    setStocktakeBusy(true);
    try {
      await api.approveStocktake(
        activeStocktake.id,
        adminReviewNotes.trim() || 'Physical reconciliation verified and approved.'
      );
      setAdminReviewNotes('');
      showNotice('success', `Approved stocktake ${activeStocktake.reference_number}. Inventory balances reconciled.`);
      await loadData();
      onRefreshParent?.();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to approve stocktake.');
    } finally {
      setStocktakeBusy(false);
    }
  };

  const handleRejectStocktake = async () => {
    if (!activeStocktake) return;
    setStocktakeBusy(true);
    try {
      await api.rejectStocktake(
        activeStocktake.id,
        adminReviewNotes.trim() || 'Recount requested by Pharmacy Administrator.'
      );
      setAdminReviewNotes('');
      showNotice('success', `Rejected ${activeStocktake.reference_number}. Inventory quantities unchanged.`);
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to reject stocktake.');
    } finally {
      setStocktakeBusy(false);
    }
  };

  const handleCreatePoFromRec = async (rec: PurchasingRecommendationItem) => {
    if (rec.purchasing_restricted) {
      showNotice('error', `${rec.brand_name} currently has purchasing paused due to idle stock.`);
      return;
    }
    const qty = Math.max(1, rec.suggested_order_qty || rec.reorder_level || 10);
    const unitCost = rec.effective_unit_cost_kes ?? 0;
    try {
      const res = await api.createStockPurchaseOrder({
        supplier_name: rec.supplier_name || 'Verified Medical Supplier',
        supplier_lead_time_days: rec.supplier_lead_time_days || 7,
        branch_id: rec.branch_id,
        branch_name: rec.branch_name,
        urgency: rec.status === 'REORDER_NOW' ? 'urgent' : 'soon',
        items: [
          {
            inventory_id: rec.inventory_id,
            brand_name: rec.brand_name,
            generic_name: rec.generic_name,
            quantity: qty,
            unit_cost_kes: unitCost,
          },
        ],
        recommendation_source: rec.status,
        notes: rec.reason,
      });
      showNotice('success', `Created Purchase Order ${res.purchase_order.po_number} (${qty} units).`);
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to create purchase order.');
    }
  };

  const handlePoAction = async (poId: string, action: 'approve' | 'mark_ordered' | 'receive' | 'cancel') => {
    try {
      const res = await api.updateStockPurchaseOrder(poId, action);
      showNotice('success', `Purchase Order ${res.purchase_order.po_number} updated (${res.purchase_order.status}).`);
      await loadData();
      onRefreshParent?.();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to update purchase order.');
    }
  };

  const handleToggleCapitalPause = async (item: CapitalRecoveryItem) => {
    try {
      await api.updateStockCapitalItem(item.inventory_id, {
        purchasing_restricted: !item.purchasing_restricted,
        purchasing_restriction_reason: !item.purchasing_restricted
          ? 'Paused from Capital Recovery Centre due to >90 days idle shelf stock'
          : 'Reordering restriction lifted',
        capital_action_note: recoveryNotes[item.inventory_id] ?? item.capital_action_note,
      });
      showNotice(
        'success',
        `${!item.purchasing_restricted ? 'Paused reordering' : 'Restored reordering'} for ${item.brand_name}.`
      );
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to update capital action.');
    }
  };

  const handleSaveRecoveryNote = async (item: CapitalRecoveryItem) => {
    const note = (recoveryNotes[item.inventory_id] ?? item.capital_action_note ?? '').trim();
    try {
      await api.updateStockCapitalItem(item.inventory_id, {
        capital_action_note: note,
      });
      showNotice('success', `Saved intervention plan note for ${item.brand_name}.`);
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to save note.');
    }
  };

  const handleSaveConfig = async () => {
    const weightSum =
      Number(weightsDraft.inventory_movement) +
      Number(weightsDraft.expiry_management) +
      Number(weightsDraft.stock_availability) +
      Number(weightsDraft.replenishment_discipline) +
      Number(weightsDraft.inventory_reconciliation) +
      Number(weightsDraft.capital_utilisation);
    if (Math.round(weightSum) !== 100) {
      showNotice('error', `Health Score weights must total exactly 100% (currently ${weightSum}%).`);
      return;
    }
    setSavingConfig(true);
    try {
      await api.updateStockIntelligenceConfig({
        score_weights: weightsDraft,
        thresholds: thresholdsDraft,
      });
      showNotice('success', 'Saved Financial Health weights and alert thresholds.');
      await loadData();
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to save configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDownloadExport = async (reportId: string, format: 'csv' | 'xls' | 'pdf') => {
    setExportingId(`${reportId}:${format}`);
    try {
      if (format === 'pdf') {
        const json = await api.exportStockIntelligenceReport({
          report_type: reportId,
          format: 'json',
          branch_id: branchId,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          category: categoryFilter,
          supplier: supplierFilter,
          search: searchQuery || undefined,
        });
        setPrintReportData(json);
      } else {
        const content = await api.exportStockIntelligenceReport({
          report_type: reportId,
          format,
          branch_id: branchId,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
          category: categoryFilter,
          supplier: supplierFilter,
          search: searchQuery || undefined,
        });
        const mime =
          format === 'csv'
            ? 'text/csv;charset=utf-8;'
            : 'application/vnd.ms-excel;charset=utf-8;';
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `afyaconnect_${reportId}_${new Date().toISOString().slice(0, 10)}.${format}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showNotice('success', `Downloaded ${reportId.replace(/_/g, ' ')} (${format.toUpperCase()}).`);
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Export failed.');
    } finally {
      setExportingId(null);
    }
  };

  const s = overview?.summary;
  const nonMovingCapital = s?.capital_tied_non_moving_kes ?? 0;
  const targetedRecoveryKes = Math.round((nonMovingCapital * recoveryTargetPct) / 100);
  const weightSum =
    Number(weightsDraft.inventory_movement) +
    Number(weightsDraft.expiry_management) +
    Number(weightsDraft.stock_availability) +
    Number(weightsDraft.replenishment_discipline) +
    Number(weightsDraft.inventory_reconciliation) +
    Number(weightsDraft.capital_utilisation);

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
            AfyaConnect Pharmacy Business Intelligence
          </div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 mt-0.5">
            {isAssistant
              ? 'Physical Stocktake & Stock Availability'
              : 'Stock Intelligence & Capital Optimisation'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAssistant
              ? 'Conduct assigned shelf stocktakes and verify batch availability. Financial valuations are restricted to Pharmacy Admin and Pharmacists.'
              : 'Know your stock. Protect your capital. Grow your pharmacy. All stock valuations use purchase cost in KES.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {!isAssistant && (
            <>
              <div className="flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs flex-1 sm:flex-initial min-w-[140px]">
                <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <select
                  aria-label="Filter by branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full bg-transparent text-slate-800 font-medium focus:outline-none cursor-pointer"
                >
                  <option value="all">All Branches</option>
                  {(overview?.branches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs w-full sm:w-auto">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <input
                  type="date"
                  aria-label="From date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="flex-1 sm:flex-initial px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-xs bg-white"
                />
                <span className="text-slate-400">–</span>
                <input
                  type="date"
                  aria-label="To date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="flex-1 sm:flex-initial px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-xs bg-white"
                />
              </div>
            </>
          )}
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1.5 border-b border-slate-200">
        {isAssistant ? (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('stocktake')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'stocktake' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Physical Stocktake Counts
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('availability')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'availability' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              Stock Availability Lookup
            </button>
          </>
        ) : (
          [
            { id: 'ageing', label: 'Valuation & Ageing' },
            { id: 'expiry', label: `Expiry & FEFO (${s ? s.expired_stock_count + s.approaching_expiry_count : 0})` },
            { id: 'stocktake', label: `Physical Stocktake (${overview?.pending_stocktakes_count ?? 0} pending)` },
            { id: 'purchasing', label: `Smart Purchasing (${s?.products_requiring_replenishment_count ?? 0})` },
            { id: 'capital_recovery', label: 'Capital Recovery Centre' },
            { id: 'financial_health', label: `Financial Health (${overview?.health_score?.current?.overall_score ?? 0}/100)` },
            { id: 'reports', label: 'Reports & Exports (10)' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as WorkspaceTab)}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === t.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))
        )}
      </div>

      {/* ============================================================ */}
      {/* TAB 1: VALUATION & AGEING ENGINE                             */}
      {/* ============================================================ */}
      {!isAssistant && activeTab === 'ageing' && (
        <div className="space-y-4">
          {/* Summary Totals */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { key: 'ALL', label: 'Total Stock at Cost', val: formatKes(s?.total_inventory_value_kes), sub: `${s?.active_sku_count ?? 0} SKUs (${s?.zero_stock_excluded_count ?? 0} zero excluded)` },
              { key: 'FAST_MOVING', label: `Fast-Moving (${s?.fast_moving_pct ?? 0}%)`, val: formatKes(s?.fast_moving_value_kes), sub: `${s?.fast_moving_count ?? 0} items <=30d` },
              { key: 'SLOW_MOVING', label: `Slow-Moving (${s?.slow_moving_pct ?? 0}%)`, val: formatKes(s?.slow_moving_value_kes), sub: `${s?.slow_moving_count ?? 0} items 31–90d` },
              { key: 'NON_MOVING', label: `Non-Moving (${s?.non_moving_pct ?? 0}%)`, val: formatKes(s?.non_moving_value_kes), sub: `${s?.non_moving_count ?? 0} items >90d` },
              { key: 'NEW_STOCK', label: `New Stock (${s?.new_stock_pct ?? 0}%)`, val: formatKes(s?.new_stock_value_kes), sub: `${s?.new_stock_count ?? 0} items in grace window` },
              { key: 'NO_SALES_HISTORY', label: `No Sales History (${s?.no_sales_history_pct ?? 0}%)`, val: formatKes(s?.no_sales_history_value_kes), sub: `${s?.no_sales_history_count ?? 0} for investigation` },
            ].map((card) => (
              <button
                key={card.key}
                type="button"
                onClick={() => setAgeingFilter(card.key)}
                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  ageingFilter === card.key
                    ? 'border-emerald-600 bg-emerald-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-slate-600">{card.label}</div>
                <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">{card.val}</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{card.sub}</div>
              </button>
            ))}
          </div>

          {/* Filter Strip */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search medicine, generic, batch, or supplier..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white cursor-pointer"
            >
              <option value="all">All Categories</option>
              {(overview?.categories || []).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white cursor-pointer"
            >
              <option value="all">All Suppliers</option>
              {(overview?.suppliers || []).map((sup) => (
                <option key={sup} value={sup}>{sup}</option>
              ))}
            </select>

            <select
              value={ageingFilter}
              onChange={(e) => setAgeingFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white cursor-pointer"
            >
              <option value="ALL">All Classifications</option>
              <option value="FAST_MOVING">Fast-Moving (&lt;=30d)</option>
              <option value="SLOW_MOVING">Slow-Moving (31–90d)</option>
              <option value="NON_MOVING">Non-Moving (&gt;90d)</option>
              <option value="NEW_STOCK">New Stock (Grace Window)</option>
              <option value="NO_SALES_HISTORY">No Sales History</option>
              <option value="DATA_INCOMPLETE">DATA INCOMPLETE (Missing Cost)</option>
            </select>
          </div>

          {/* Product Valuation & Ageing Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Product &amp; Category</th>
                    <th className="px-4 py-3">Branch · Batch · Supplier</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Unit Cost</th>
                    <th className="px-4 py-3 text-right">Value at Cost</th>
                    <th className="px-4 py-3 text-right">% Share</th>
                    <th className="px-4 py-3">Last Sale &amp; Ageing</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAgeingItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                        No inventory batches match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredAgeingItems.map((item) => (
                      <tr key={item.inventory_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{item.brand_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.generic_name} · {item.category}
                          </div>
                          {item.is_essential_or_emergency && (
                            <div className="text-[10px] font-semibold text-teal-800 mt-0.5">
                              Essential / Emergency Medicine (Exempt from velocity penalty)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{item.branch_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {item.batch_number} · Exp {item.expiry_date || 'N/A'}
                          </div>
                          <div className="text-[11px] text-slate-500">{item.supplier_name}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {item.current_stock}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {item.data_incomplete ? (
                            <span className="text-amber-700 font-sans font-semibold">DATA INCOMPLETE</span>
                          ) : (
                            <span>{formatKes(item.effective_unit_cost_kes)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {item.data_incomplete ? (
                            <span className="text-amber-700 font-sans">DATA INCOMPLETE</span>
                          ) : (
                            <span>{formatKes(item.total_value_at_cost_kes)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {item.pct_of_total_inventory_value}%
                        </td>
                        <td className="px-4 py-3">
                          <div
                            className={`text-[11px] font-bold ${
                              item.ageing_class === 'FAST_MOVING'
                                ? 'text-emerald-800'
                                : item.ageing_class === 'SLOW_MOVING'
                                ? 'text-amber-700'
                                : item.ageing_class === 'NON_MOVING'
                                ? 'text-rose-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {item.ageing_class.replace(/_/g, ' ')}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.last_sale_date
                              ? `${item.last_sale_date} (${item.days_since_last_sale}d ago)`
                              : `No sale (${item.days_in_stock}d in stock)`}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditItem(item)}
                            className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            {item.data_incomplete ? 'Set Cost' : 'Edit'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: EXPIRY MANAGEMENT & FEFO                              */}
      {/* ============================================================ */}
      {!isAssistant && activeTab === 'expiry' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 flex items-start gap-3 text-xs text-rose-900">
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">Non-Overridable Expiry Protection Active:</span> Any batch past its expiry date in{' '}
              <span className="font-mono">Africa/Nairobi</span> time is automatically blocked from POS counter checkout and clinical prescription dispensing. Non-expired batches are ranked in FEFO (First Expired, First Out) dispensing order.
            </div>
          </div>

          {/* Expiry Bucket Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { id: 'already_expired', label: 'Already Expired (Blocked)', val: formatKes(s?.expired_stock_value_kes), count: s?.expired_stock_count ?? 0, tone: 'text-rose-700' },
              { id: 'expiring_30', label: 'Expiring <= 30 Days', val: formatKes(s?.expiring_30_value_kes), count: s?.expiring_30_count ?? 0, tone: 'text-rose-700' },
              { id: 'expiring_60', label: 'Expiring 31–60 Days', val: formatKes(s?.expiring_60_value_kes), count: s?.expiring_60_count ?? 0, tone: 'text-amber-800' },
              { id: 'expiring_90', label: 'Expiring 61–90 Days', val: formatKes(s?.expiring_90_value_kes), count: s?.expiring_90_count ?? 0, tone: 'text-amber-700' },
              { id: 'all', label: 'All Batches (FEFO)', val: formatKes(s?.approaching_expiry_value_kes), count: overview?.expiry_batches.length ?? 0, tone: 'text-slate-900' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setExpiryFilter(b.id)}
                className={`text-left p-3.5 rounded-xl border cursor-pointer ${
                  expiryFilter === b.id ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-semibold text-slate-600">{b.label}</div>
                <div className={`mt-1 text-base font-bold font-mono tabular-nums ${b.tone}`}>{b.val}</div>
                <div className="text-[11px] text-slate-500">{b.count} batches</div>
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-3">FEFO Order</th>
                    <th className="px-4 py-3">Product &amp; Batch</th>
                    <th className="px-4 py-3">Branch &amp; Supplier</th>
                    <th className="px-4 py-3">Expiry Date</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Cost Exposure</th>
                    <th className="px-4 py-3">Dispensing Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExpiryBatches.map((b) => (
                    <tr key={b.inventory_id} className={b.is_blocked_from_sale ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}>
                      <td className="px-4 py-3 font-mono font-semibold">
                        {b.is_blocked_from_sale ? (
                          <span className="text-rose-700">BLOCKED</span>
                        ) : b.fefo_recommended ? (
                          <span className="text-emerald-800">#1 · Use First</span>
                        ) : (
                          <span className="text-slate-600">#{b.fefo_rank}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{b.brand_name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{b.batch_number}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800">{b.branch_name}</div>
                        <div className="text-[11px] text-slate-500">{b.supplier_name}</div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums">
                        <div>{b.expiry_date}</div>
                        <div className={`text-[11px] font-sans ${b.is_blocked_from_sale ? 'text-rose-700 font-semibold' : 'text-slate-500'}`}>
                          {b.days_to_expiry === null
                            ? 'No expiry date'
                            : b.days_to_expiry < 0
                            ? `Expired ${Math.abs(b.days_to_expiry)} days ago`
                            : `${b.days_to_expiry} days left`}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{b.current_stock}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                        {b.data_incomplete ? 'DATA INCOMPLETE' : formatKes(b.cost_exposure_kes)}
                      </td>
                      <td className="px-4 py-3">
                        {b.is_blocked_from_sale ? (
                          <span className="text-rose-700 font-bold">Hard Blocked (POS &amp; Rx)</span>
                        ) : (
                          <span className="text-emerald-800 font-medium">{b.expiry_bucket.replace(/_/g, ' ')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: PHYSICAL STOCKTAKE & RECONCILIATION                   */}
      {/* ============================================================ */}
      {activeTab === 'stocktake' && (
        <div className="space-y-4">
          {!isAssistant && overview?.last_completed_stocktake && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-900">
                    Last Approved Stocktake: {overview.last_completed_stocktake.reference_number}
                  </span>
                  <span className="text-slate-600 ml-2">
                    Approved by {overview.last_completed_stocktake.reviewed_by_name} on{' '}
                    {new Date(overview.last_completed_stocktake.approved_at).toLocaleDateString('en-KE')}
                  </span>
                </div>
              </div>
              <div className="font-mono font-bold text-slate-900">
                Net Variance: {formatKes(overview.last_completed_stocktake.net_variance_kes)}
              </div>
            </div>
          )}

          {/* Initiate New Stocktake */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="text-xs font-bold text-slate-900">Initiate New Physical Stocktake</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Branch</label>
                <select
                  value={newStocktakeForm.branch_id}
                  onChange={(e) => setNewStocktakeForm({ ...newStocktakeForm, branch_id: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Branches</option>
                  {(overview?.branches || []).map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Storage Location</label>
                <input
                  type="text"
                  value={newStocktakeForm.storage_location}
                  onChange={(e) => setNewStocktakeForm({ ...newStocktakeForm, storage_location: e.target.value })}
                  placeholder="All Locations / Main Shelf / Cold Chain"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-medium mb-1">Scope Notes</label>
                <input
                  type="text"
                  value={newStocktakeForm.scope_description}
                  onChange={(e) => setNewStocktakeForm({ ...newStocktakeForm, scope_description: e.target.value })}
                  placeholder="e.g. Monthly Cycle Count"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={stocktakeBusy}
                  onClick={handleInitiateStocktake}
                  className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Start Stocktake Session
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            {/* Session List */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-900 px-1">Stocktake Sessions ({stocktakes.length})</div>
              {stocktakes.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 text-center">No stocktake sessions initiated yet.</div>
              ) : (
                <div className="space-y-1.5 max-h-[520px] overflow-y-auto">
                  {stocktakes.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setSelectedStocktakeId(st.id)}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs cursor-pointer ${
                        activeStocktake?.id === st.id
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold text-slate-900">
                        <span className="font-mono">{st.reference_number}</span>
                        <span
                          className={`text-[10px] uppercase ${
                            st.status === 'approved'
                              ? 'text-emerald-700'
                              : st.status === 'pending_approval'
                              ? 'text-amber-700'
                              : st.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {st.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {st.branch_name} · {st.items.length} batches
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {new Date(st.initiated_at).toLocaleString('en-KE')}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Selected Stocktake Detail */}
            <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
              {!activeStocktake ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Select or initiate a physical stocktake session to enter shelf counts.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                    <div>
                      <div className="text-sm font-bold text-slate-900 font-mono">
                        {activeStocktake.reference_number} · {activeStocktake.status.replace(/_/g, ' ').toUpperCase()}
                      </div>
                      <div className="text-xs text-slate-500">
                        {activeStocktake.scope_description} · Initiated by {activeStocktake.initiated_by_name}
                      </div>
                    </div>
                    {!isAssistant && (
                      <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                        <div>
                          <span className="text-slate-500 font-sans">Shortage: </span>
                          <span className="font-bold text-rose-700">
                            {activeStocktake.total_shortage_units}u ({formatKes(activeStocktake.total_shortage_kes)})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-sans">Surplus: </span>
                          <span className="font-bold text-emerald-700">
                            {activeStocktake.total_surplus_units}u ({formatKes(activeStocktake.total_surplus_kes)})
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 font-sans">Net: </span>
                          <span className="font-bold text-slate-900">{formatKes(activeStocktake.net_variance_kes)}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Line Items Table */}
                  <div className="overflow-x-auto max-h-[380px] overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase">
                        <tr>
                          <th className="px-3 py-2.5">Medicine &amp; Batch</th>
                          <th className="px-3 py-2.5 text-right">System Qty</th>
                          <th className="px-3 py-2.5 text-right">Physical Count</th>
                          <th className="px-3 py-2.5 text-right">Variance</th>
                          {!isAssistant && <th className="px-3 py-2.5 text-right">Variance KES</th>}
                          <th className="px-3 py-2.5">Variance Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeStocktake.items.map((line) => {
                          const draft = countDrafts[line.inventory_id] || { physical: '', reason: '' };
                          const editable = activeStocktake.status === 'counting';
                          const livePhysical =
                            draft.physical === '' ? null : Number(draft.physical);
                          const liveVar =
                            livePhysical !== null && Number.isFinite(livePhysical)
                              ? livePhysical - line.system_quantity
                              : line.variance_units;
                          return (
                            <tr key={line.inventory_id}>
                              <td className="px-3 py-2.5">
                                <div className="font-semibold text-slate-900">{line.brand_name}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {line.batch_number} · {line.storage_location}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                {line.system_quantity}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {editable ? (
                                  <input
                                    type="number"
                                    min="0"
                                    value={draft.physical}
                                    onChange={(e) =>
                                      setCountDrafts({
                                        ...countDrafts,
                                        [line.inventory_id]: { ...draft, physical: e.target.value },
                                      })
                                    }
                                    placeholder="Count"
                                    className="w-20 px-2 py-1 border border-slate-300 rounded font-mono text-right"
                                  />
                                ) : (
                                  <span className="font-mono tabular-nums font-semibold">
                                    {line.physical_quantity ?? '—'}
                                  </span>
                                )}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-right font-mono tabular-nums font-bold ${
                                  liveVar < 0 ? 'text-rose-700' : liveVar > 0 ? 'text-emerald-700' : 'text-slate-600'
                                }`}
                              >
                                {liveVar > 0 ? `+${liveVar}` : liveVar}
                              </td>
                              {!isAssistant && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {line.data_incomplete
                                    ? 'DATA INCOMPLETE'
                                    : line.unit_cost_kes !== null
                                    ? formatKes(liveVar * line.unit_cost_kes)
                                    : '—'}
                                </td>
                              )}
                              <td className="px-3 py-2.5">
                                {editable ? (
                                  <input
                                    type="text"
                                    value={draft.reason}
                                    onChange={(e) =>
                                      setCountDrafts({
                                        ...countDrafts,
                                        [line.inventory_id]: { ...draft, reason: e.target.value },
                                      })
                                    }
                                    placeholder="e.g. Damaged / miscount"
                                    className="w-full min-w-[140px] px-2 py-1 border border-slate-300 rounded text-xs"
                                  />
                                ) : (
                                  <span className="text-slate-600">{line.variance_reason || '—'}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Workflow Actions */}
                  {activeStocktake.status === 'counting' && (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={stocktakeBusy}
                        onClick={handleSaveCounts}
                        className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Save Physical Counts
                      </button>
                      <button
                        type="button"
                        disabled={stocktakeBusy}
                        onClick={handleSubmitStocktake}
                        className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Submit for Pharmacy Admin Approval
                      </button>
                    </div>
                  )}

                  {activeStocktake.status === 'pending_approval' && (
                    <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3 text-xs">
                      <div className="font-semibold text-amber-950">
                        Pending Pharmacy Administrator Approval (Inventory balances remain unchanged until approved)
                      </div>
                      {isAdmin ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={adminReviewNotes}
                            onChange={(e) => setAdminReviewNotes(e.target.value)}
                            placeholder="Approval or recount notes..."
                            className="flex-1 px-3 py-1.5 border border-amber-300 rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            disabled={stocktakeBusy}
                            onClick={handleRejectStocktake}
                            className="px-3.5 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 font-semibold cursor-pointer"
                          >
                            Reject &amp; Request Recount
                          </button>
                          <button
                            type="button"
                            disabled={stocktakeBusy}
                            onClick={handleApproveStocktake}
                            className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                          >
                            Approve &amp; Adjust Stock
                          </button>
                        </div>
                      ) : (
                        <div className="text-amber-800">
                          Only the Pharmacy Administrator can approve or reject inventory variance adjustments.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Audit Trail */}
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-600 uppercase">Reconciliation Audit Trail</div>
                    {activeStocktake.audit_trail.map((ev, idx) => (
                      <div key={idx} className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
                        <span>
                          <strong className="text-slate-800">{ev.action}</strong> by {ev.actor_name} ({ev.actor_role}) — {ev.details}
                        </span>
                        <span className="font-mono text-slate-400 shrink-0">
                          {new Date(ev.timestamp).toLocaleString('en-KE')}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ASSISTANT STOCK AVAILABILITY LOOKUP (ZERO FINANCIAL FIGURES) */}
      {/* ============================================================ */}
      {isAssistant && activeTab === 'availability' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Dispensary Stock Availability Lookup</h3>
              <p className="text-xs text-slate-500">
                Verify physical unit availability, storage shelf location, and batch expiry without exposing cost or margin data.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={availabilitySearch}
                onChange={(e) => setAvailabilitySearch(e.target.value)}
                placeholder="Search medicine or batch..."
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={loadData}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white cursor-pointer"
              >
                Search
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Branch &amp; Shelf Location</th>
                  <th className="px-4 py-2.5">Batch &amp; Expiry</th>
                  <th className="px-4 py-2.5 text-right">Units Available</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {availabilityItems.map((it) => (
                  <tr key={it.inventory_id}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-900">{it.brand_name}</div>
                      <div className="text-[11px] text-slate-500">{it.generic_name} · {it.strength}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {it.branch_name} · {it.storage_location}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">
                      {it.batch_number} · Exp {it.expiry_date}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">{it.current_stock}</td>
                    <td className="px-4 py-2.5 uppercase text-[11px] font-semibold">
                      {it.is_expired ? <span className="text-rose-700">EXPIRED · BLOCKED</span> : it.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: SMART PURCHASING RECOMMENDATIONS & PERSISTED POs      */}
      {/* ============================================================ */}
      {!isAssistant && activeTab === 'purchasing' && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Purchase Orders are <strong className="text-slate-900">never auto-generated</strong>. Review lead-time cover and expiry exposure below, then explicitly create a PO draft.
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: 'ALL', label: 'All Items' },
                { id: 'REORDER', label: 'Reorder Now / Soon' },
                { id: 'STOCKOUT', label: 'Stockout Alerts' },
                { id: 'REDUCE_PURCHASE_QUANTITY', label: 'Reduce Qty' },
                { id: 'PAUSE_FURTHER_PURCHASING', label: 'Pause Purchasing' },
                { id: 'REVIEW_NON_MOVING_STOCK', label: 'Review Idle Stock' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPurchasingFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    purchasingFilter === f.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Product &amp; Supplier</th>
                    <th className="px-4 py-3 text-right">On Hand + Incoming</th>
                    <th className="px-4 py-3 text-right">Daily Velocity / Cover</th>
                    <th className="px-4 py-3">Recommendation &amp; Reason</th>
                    <th className="px-4 py-3 text-right">Suggested Qty</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPurchasing.map((p) => (
                    <tr key={p.inventory_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{p.brand_name}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.supplier_name} · Lead time {p.supplier_lead_time_days}d · {p.branch_name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{p.current_stock} on hand</div>
                        <div className="text-[11px] text-slate-500">+{p.incoming_po_units} incoming PO</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div>{p.avg_daily_units_sold}/day</div>
                        <div className="text-[11px] text-slate-500">
                          {p.days_of_cover !== null ? `${p.days_of_cover}d cover` : 'No velocity'}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-sm">
                        <div
                          className={`font-bold text-[11px] ${
                            p.status === 'REORDER_NOW'
                              ? 'text-rose-700'
                              : p.status === 'REORDER_SOON'
                              ? 'text-amber-700'
                              : p.status === 'PAUSE_FURTHER_PURCHASING' || p.status === 'REVIEW_NON_MOVING_STOCK'
                              ? 'text-rose-800'
                              : 'text-emerald-800'
                          }`}
                        >
                          {p.status.replace(/_/g, ' ')}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{p.reason}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">{p.suggested_order_qty}</div>
                        <div className="text-[11px] text-slate-500">
                          {p.estimated_po_cost_kes !== null ? formatKes(p.estimated_po_cost_kes) : '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={p.purchasing_restricted || p.suggested_order_qty <= 0}
                          onClick={() => handleCreatePoFromRec(p)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {p.purchasing_restricted ? 'Paused' : 'Create PO Draft'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Persisted Purchase Orders */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="text-sm font-bold text-slate-900">Purchase Orders ({purchaseOrders.length})</div>
            {purchaseOrders.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No persisted Stock Intelligence purchase orders yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                    <tr>
                      <th className="px-3 py-2">PO Number</th>
                      <th className="px-3 py-2">Supplier &amp; Items</th>
                      <th className="px-3 py-2 text-right">Total Cost</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchaseOrders.map((po) => (
                      <tr key={po.id}>
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">{po.po_number}</td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-800">{po.supplier_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {po.items.map((it) => `${it.brand_name} (${it.quantity})`).join(', ')}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold">{formatKes(po.total_cost_kes)}</td>
                        <td className="px-3 py-2.5 uppercase text-[11px] font-semibold">{po.status}</td>
                        <td className="px-3 py-2.5 text-right space-x-1.5">
                          {po.status === 'draft' && isAdmin && (
                            <button
                              type="button"
                              onClick={() => handlePoAction(po.id, 'approve')}
                              className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {po.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => handlePoAction(po.id, 'mark_ordered')}
                              className="px-2.5 py-1 rounded bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Ordered
                            </button>
                          )}
                          {(po.status === 'approved' || po.status === 'ordered') && (
                            <button
                              type="button"
                              onClick={() => handlePoAction(po.id, 'receive')}
                              className="px-2.5 py-1 rounded bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Receive GRN
                            </button>
                          )}
                          {(po.status === 'draft' || po.status === 'approved') && (
                            <button
                              type="button"
                              onClick={() => handlePoAction(po.id, 'cancel')}
                              className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 5: CAPITAL RECOVERY CENTRE                               */}
      {/* ============================================================ */}
      {!isAssistant && activeTab === 'capital_recovery' && (
        <div className="space-y-4">
          {/* Interactive Recovery Calculator */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Working Capital Recovery Calculator</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Evaluate targeted stock value for &gt;90-day non-moving items. Targeted value represents inventory cost addressed by lawful actions—actual cash recovery depends on supplier credit, transfer, or clinical substitution and is not guaranteed.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {([25, 50, 75, 100] as const).map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setRecoveryTargetPct(pct)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                      recoveryTargetPct === pct
                        ? 'bg-emerald-800 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {pct}% Target
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-600 uppercase">Total Capital Tied (&gt;90d Non-Moving)</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-800">
                  {formatKes(nonMovingCapital)}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-[11px] font-semibold text-emerald-900 uppercase">
                  Targeted Stock Value ({recoveryTargetPct}% Intervention)
                </div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-900">
                  {formatKes(targetedRecoveryKes)}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-600 uppercase">Non-Moving Batches</div>
                <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
                  {overview?.capital_recovery_items.length ?? 0} batches
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Product · Batch · Expiry</th>
                    <th className="px-4 py-3">Supplier &amp; Idle Days</th>
                    <th className="px-4 py-3 text-right">Qty &amp; Tied Cost</th>
                    <th className="px-4 py-3">Lawful Suggested Interventions</th>
                    <th className="px-4 py-3">Action Note &amp; Reorder Lock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.capital_recovery_items || []).length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        Zero &gt;90-day non-moving inventory batches found for the current filters.
                      </td>
                    </tr>
                  ) : (
                    (overview?.capital_recovery_items || []).map((c) => (
                      <tr key={c.inventory_id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{c.brand_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {c.batch_number} · Exp {c.expiry_date} ({c.days_to_expiry ?? 'N/A'}d)
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-slate-800">{c.supplier_name}</div>
                          <div className="text-[11px] text-rose-700 font-semibold">
                            {c.days_since_last_sale ?? '—'} days since last sale
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          <div>{c.current_stock} units</div>
                          <div className="font-bold text-slate-900">
                            {c.data_incomplete ? 'DATA INCOMPLETE' : formatKes(c.capital_tied_up_kes)}
                          </div>
                        </td>
                        <td className="px-4 py-3 max-w-xs">
                          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600">
                            {c.suggested_interventions.slice(0, 3).map((act, idx) => (
                              <li key={idx}>{act}</li>
                            ))}
                          </ul>
                        </td>
                        <td className="px-4 py-3 space-y-2 min-w-[220px]">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={recoveryNotes[c.inventory_id] ?? c.capital_action_note ?? ''}
                              onChange={(e) =>
                                setRecoveryNotes({ ...recoveryNotes, [c.inventory_id]: e.target.value })
                              }
                              placeholder="Log supplier return / transfer note..."
                              className="flex-1 px-2 py-1 border border-slate-300 rounded text-[11px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRecoveryNote(c)}
                              className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleCapitalPause(c)}
                            className={`w-full py-1 px-2 rounded text-[11px] font-semibold cursor-pointer ${
                              c.purchasing_restricted
                                ? 'bg-rose-100 text-rose-800 border border-rose-300'
                                : 'bg-slate-900 text-white hover:bg-slate-800'
                            }`}
                          >
                            {c.purchasing_restricted ? 'Reordering Paused (Click to Resume)' : 'Pause Further Reordering'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 6: MONTHLY FINANCIAL HEALTH SCORE (/100)                 */}
      {/* ============================================================ */}
      {!isAssistant && activeTab === 'financial_health' && overview?.health_score?.current && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                Monthly Pharmacy Financial Health ({overview.health_score.current.month_key})
              </div>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="text-3xl font-bold font-mono tabular-nums text-slate-900">
                  {overview.health_score.current.overall_score}
                  <span className="text-base font-normal text-slate-500"> / 100</span>
                </span>
                <span className="text-xs font-medium text-slate-600">
                  {overview.health_score.previous
                    ? `Previous month: ${overview.health_score.previous.overall_score}/100 (${overview.health_score.delta_points! >= 0 ? '+' : ''}${overview.health_score.delta_points} pts · ${overview.health_score.trend})`
                    : 'Baseline month recorded'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {overview.health_score.current.essential_medicines_exempted_count} essential/emergency medicine batches exempted from low-velocity penalties.
              </p>
            </div>
          </div>

          {/* 6 Dimension Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {Object.entries(overview.health_score.current.dimensions).map(([key, dim]) => (
              <div key={key} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 capitalize">
                    {key.replace(/_/g, ' ')}
                  </span>
                  <span className="text-xs font-mono font-bold text-emerald-800">
                    {dim.score}/100 ({dim.weight}% wt)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      dim.score >= 80 ? 'bg-emerald-600' : dim.score >= 55 ? 'bg-amber-500' : 'bg-rose-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(2, dim.score))}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-600">{dim.detail}</div>
              </div>
            ))}
          </div>

          {/* Areas Needing Improvement & Corrective Actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="text-xs font-bold text-slate-900">Areas Needing Improvement</div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                {overview.health_score.current.areas_needing_improvement.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="text-xs font-bold text-slate-900">Recommended Corrective Actions</div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                {overview.health_score.current.corrective_actions.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Admin Configurable Weights & Alert Thresholds */}
          {isAdmin && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Pharmacy Admin Scoring Weights &amp; Alert Thresholds
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dimension weights must total exactly 100% (Current total: <strong className={weightSum === 100 ? 'text-emerald-700' : 'text-rose-700'}>{weightSum}%</strong>).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingConfig || weightSum !== 100}
                  onClick={handleSaveConfig}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingConfig ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                {(
                  [
                    ['inventory_movement', 'Movement (%)'],
                    ['expiry_management', 'Expiry (%)'],
                    ['stock_availability', 'Availability (%)'],
                    ['replenishment_discipline', 'Replenish (%)'],
                    ['inventory_reconciliation', 'Stocktake (%)'],
                    ['capital_utilisation', 'Capital (%)'],
                  ] as const
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-slate-600 font-medium mb-1">{label}</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={weightsDraft[field]}
                      onChange={(e) =>
                        setWeightsDraft({ ...weightsDraft, [field]: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">New Stock Grace (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={thresholdsDraft.new_stock_grace_days}
                    onChange={(e) =>
                      setThresholdsDraft({ ...thresholdsDraft, new_stock_grace_days: Number(e.target.value) || 30 })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">High Idle Capital Alert (KES)</label>
                  <input
                    type="number"
                    min="0"
                    value={thresholdsDraft.high_non_moving_capital_kes}
                    onChange={(e) =>
                      setThresholdsDraft({
                        ...thresholdsDraft,
                        high_non_moving_capital_kes: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">High Idle % Alert</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={thresholdsDraft.high_non_moving_pct}
                    onChange={(e) =>
                      setThresholdsDraft({ ...thresholdsDraft, high_non_moving_pct: Number(e.target.value) || 25 })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Stocktake Reminder (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={thresholdsDraft.stocktake_reminder_days}
                    onChange={(e) =>
                      setThresholdsDraft({
                        ...thresholdsDraft,
                        stocktake_reminder_days: Number(e.target.value) || 30,
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 7: 10 DOWNLOADABLE REPORTS & EXPORTS                     */}
      {/* ============================================================ */}
      {!isAssistant && activeTab === 'reports' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {REPORT_CATALOG.map((rep) => (
            <div
              key={rep.id}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900">{rep.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{rep.description}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={exportingId !== null}
                  onClick={() => handleDownloadExport(rep.id, 'pdf')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF Report</span>
                </button>
                <button
                  type="button"
                  disabled={exportingId !== null}
                  onClick={() => handleDownloadExport(rep.id, 'xls')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Excel (.xls)</span>
                </button>
                <button
                  type="button"
                  disabled={exportingId !== null}
                  onClick={() => handleDownloadExport(rep.id, 'csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>CSV</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: EDIT PURCHASE COST, SUPPLIER & ESSENTIAL EXEMPTION    */}
      {/* ============================================================ */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 w-full max-h-[92dvh] p-4 sm:p-5 space-y-4 shadow-2xl text-xs rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{editingItem.brand_name}</h3>
                <p className="text-[11px] text-slate-500">
                  Batch {editingItem.batch_number} · Stock {editingItem.current_stock} units
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Purchase Cost per Unit (KES)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={itemEditForm.purchase_cost_kes}
                  onChange={(e) => setItemEditForm({ ...itemEditForm, purchase_cost_kes: e.target.value })}
                  placeholder="Enter supplier purchase cost in KES"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supplier Name</label>
                  <input
                    type="text"
                    value={itemEditForm.supplier_name}
                    onChange={(e) => setItemEditForm({ ...itemEditForm, supplier_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={itemEditForm.supplier_lead_time_days}
                    onChange={(e) => setItemEditForm({ ...itemEditForm, supplier_lead_time_days: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Stock Level</label>
                  <input
                    type="number"
                    min="1"
                    value={itemEditForm.max_stock_level}
                    onChange={(e) => setItemEditForm({ ...itemEditForm, max_stock_level: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Storage Location</label>
                  <input
                    type="text"
                    value={itemEditForm.storage_location}
                    onChange={(e) => setItemEditForm({ ...itemEditForm, storage_location: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemEditForm.is_essential_or_emergency}
                  onChange={(e) =>
                    setItemEditForm({ ...itemEditForm, is_essential_or_emergency: e.target.checked })
                  }
                />
                <span className="font-medium text-slate-800">
                  Essential / emergency standby medicine (exempt from slow-stock penalties)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemEditForm.purchasing_restricted}
                  onChange={(e) =>
                    setItemEditForm({ ...itemEditForm, purchasing_restricted: e.target.checked })
                  }
                />
                <span className="font-medium text-slate-800">
                  Pause further purchasing for this item
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-3.5 py-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingItemEdit}
                onClick={handleSaveItemMetadata}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingItemEdit ? 'Saving...' : 'Save Updates'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: A4 PRINTABLE PDF REPORT SHEET                         */}
      {/* ============================================================ */}
      {printReportData && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/70 print:static print:bg-white print:p-0 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 w-full max-h-[92dvh] flex flex-col shadow-2xl print:max-w-none print:max-h-none print:border-0 print:shadow-none rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-4xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 print:hidden">
              <span className="text-xs font-bold text-slate-900">A4 Printable PDF Report Preview</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintReportData(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="flex items-start justify-between border-b border-slate-300 pb-3">
                <div>
                  <div className="text-base font-bold text-slate-900">{printReportData.pharmacy_name}</div>
                  <div className="text-sm font-semibold text-slate-800 mt-0.5">{printReportData.title}</div>
                </div>
                <div className="text-right font-mono text-[11px] text-slate-600">
                  <div>Generated: {new Date(printReportData.generated_at).toLocaleString('en-KE')}</div>
                  <div>Timezone: Africa/Nairobi</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    Total Valuation: {formatKes(printReportData.summary?.total_inventory_value_kes)}
                  </div>
                </div>
              </div>

              <table className="w-full text-left text-[11px] border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    {printReportData.headers.map((h, idx) => (
                      <th key={idx} className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-800">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {printReportData.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-slate-300 px-2 py-1.5 text-slate-700">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                <span>AfyaConnect Stock Intelligence &amp; Capital Optimisation (Purchase Cost Basis Only)</span>
                <span>{printReportData.rows.length} record(s)</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
