import React, { useState, useEffect } from 'react';
import {
  Users,
  DollarSign,
  Pill,
  AlertTriangle,
  Clock,
  FileText,
  Truck,
  CheckSquare,
  Plus,
  ShoppingCart,
  ShoppingBag,
  UserPlus,
  BarChart3,
  Calendar,
  Building2,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Bell,
  SlidersHorizontal,
} from 'lucide-react';
import {
  PharmacyTenant,
  PatientRecord,
  InventoryItem,
  UserSession,
  RenewalAlert,
  DeliveryTask,
  PharmacyQuotaStatus,
  PosSale,
  Prescription,
} from '../../types';
import { api, getSession } from '../../services/api';
import { StockIntelligenceDashboardCard } from '../inventory/StockIntelligenceDashboardCard';

interface ActionOrientedAdminDashboardProps {
  pharmacy: PharmacyTenant | null;
  patients: PatientRecord[];
  inventory: InventoryItem[];
  users: UserSession[];
  renewalAlerts: RenewalAlert[];
  deliveryTasks: DeliveryTask[];
  quotaStatus?: PharmacyQuotaStatus | null;
  onNavigate: (tabId: string) => void;
  onOpenAddPatient: () => void;
  onOpenAddStaff: () => void;
  onOpenAddBranch: () => void;
  onOpenAddMedicine: () => void;
  onOpenSetupWizard: () => void;
  onOpenHelpModal: () => void;
  onRefresh: () => void;
}

export const ActionOrientedAdminDashboard: React.FC<ActionOrientedAdminDashboardProps> = ({
  pharmacy,
  patients = [],
  inventory = [],
  users = [],
  renewalAlerts = [],
  deliveryTasks = [],
  quotaStatus,
  onNavigate,
  onOpenAddPatient,
  onOpenAddStaff,
  onOpenAddBranch,
  onOpenAddMedicine,
  onOpenSetupWizard,
  onOpenHelpModal,
  onRefresh,
}) => {
  const activeUser = getSession();
  const firstName = activeUser?.name?.split(' ')[0] || 'Administrator';

  // Real-time POS sales today calculation
  const [salesTodayKes, setSalesTodayKes] = useState<number>(0);
  const [todayTxnCount, setTodayTxnCount] = useState<number>(0);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const loadDashboardPulse = async () => {
    const phId = pharmacy?.id || activeUser?.pharmacy_id || '';
    if (!phId) {
      setLoadingMetrics(false);
      return;
    }
    setLoadingMetrics(true);
    setDashboardError(null);
    try {
      const [salesRes, rxRes] = await Promise.all([
        api.getPosSales({ pharmacy_id: phId }).catch((err) => {
          console.error('[Facility Dashboard Pulse Diagnostic] GET /api/pos/sales failed; defaulting to empty state:', err);
          return [] as PosSale[];
        }),
        api.getPrescriptions().catch((err) => {
          console.error('[Facility Dashboard Pulse Diagnostic] GET /api/prescriptions failed; defaulting to empty state:', err);
          return [] as Prescription[];
        }),
      ]);

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayStartTime = todayStart.getTime();

      const todaySales = (salesRes as PosSale[]).filter((s) => {
        const t = new Date(s.created_at).getTime();
        return t >= todayStartTime && s.payment_status !== 'failed';
      });

      const totalToday = todaySales.reduce((acc, s) => acc + (s.total_kes || 0), 0);
      setSalesTodayKes(totalToday);
      setTodayTxnCount(todaySales.length);

      const phRx = (rxRes as Prescription[]).filter((p) => p.pharmacy_id === phId);
      setPrescriptions(phRx);
    } catch (err) {
      console.error('[Facility Dashboard Pulse Diagnostic] Unexpected error loading pulse metrics:', err);
    } finally {
      setLoadingMetrics(false);
    }
  };

  useEffect(() => {
    loadDashboardPulse();
  }, [pharmacy?.id, activeUser?.pharmacy_id]);

  // Derived real figures (strict zero-mock rules)
  const now = Date.now();
  const dayMs = 86400000;

  // 1. Low stock items
  const lowStockItems = inventory.filter((i) => i.current_stock <= (i.reorder_level || 10));
  // 2. Expiring items (within 90 days)
  const expiringItems = inventory.filter((i) => {
    if (!i.expiry_date) return false;
    const expTime = new Date(i.expiry_date).getTime();
    return expTime > now && expTime <= (now + 90 * dayMs);
  });
  // 3. Pending prescriptions
  const pendingRx = prescriptions.filter(
    (p) => p.status === 'created' || p.status === 'pending_verification'
  );
  // 4. Refills due or overdue
  const dueRefills = renewalAlerts.filter(
    (r) => r.status === 'due_today' || r.status === 'overdue' || r.days_remaining <= 0
  );
  // 5. Deliveries pending
  const pendingDeliveries = deliveryTasks.filter(
    (d) => d.status === 'pending' || d.status === 'assigned' || d.status === 'scheduled'
  );
  // 6. Outstanding open staff tasks
  const openTasksTotal = lowStockItems.length + expiringItems.length + pendingRx.length + dueRefills.length + pendingDeliveries.length;

  const inStockMedicinesCount = inventory.filter((i) => i.current_stock > 0).length;

  // Current formatted date
  const formattedToday = new Date().toLocaleDateString('en-KE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-5 sm:space-y-6 max-w-7xl mx-auto">
      {/* 1. CLEAN DASHBOARD HEADER (Section 2) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-semibold text-emerald-800 uppercase tracking-wider">
              <span>{pharmacy?.name || 'AfyaCare Partner Pharmacy'}</span>
              <span>·</span>
              <span className="text-slate-500">{formattedToday}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
              Welcome back, {firstName}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Here is your pharmacy's operational pulse and prioritized daily actions.
            </p>
          </div>

          {/* Right Header Controls: Operating Status, Branch Selector, Setup Wizard & Help */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Operating status badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              <span>Open · License Valid</span>
            </div>

            {/* Branch Selector (if multi-branch) */}
            {pharmacy?.branches && pharmacy.branches.length > 0 && (
              <div className="flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-semibold text-slate-700">HQ Dispensary</span>
              </div>
            )}

            {/* Setup Wizard shortcut */}
            <button
              onClick={onOpenSetupWizard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
              title="Launch Guided Setup Wizard"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              <span>Setup Wizard</span>
            </button>

            {/* Help Guide shortcut */}
            <button
              onClick={onOpenHelpModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
              title="Open AfyaCare Quick Guide & Instructions"
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-600" />
              <span>Help &amp; Guide</span>
            </button>
          </div>
        </div>

        {/* 2. QUICK ACTIONS BAR (Section 2 - Quick Actions) */}
        <div className="mt-5 sm:mt-6 pt-4 sm:pt-5 border-t border-slate-100">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5">
            Quick Actions
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <button
              onClick={onOpenAddPatient}
              className="flex items-center justify-center gap-2 p-3 min-h-[44px] rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-950 font-semibold text-xs transition shadow-2xs group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <Plus className="w-4 h-4" />
              </div>
              <span>Add Patient</span>
            </button>

            <button
              onClick={() => onNavigate('pharmacy:pos')}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 border border-emerald-900 text-white font-semibold text-xs transition shadow-sm group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-white/20 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <span>New Sale (POS)</span>
            </button>

            <button
              onClick={onOpenAddMedicine}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-950 font-semibold text-xs transition shadow-2xs group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Pill className="w-4 h-4" />
              </div>
              <span>Add Medicine</span>
            </button>

            <button
              onClick={() => onNavigate('pharmacy:inventory')}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-950 font-semibold text-xs transition shadow-2xs group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center group-hover:scale-105 transition-transform">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <span>Receive Stock</span>
            </button>

            <button
              onClick={onOpenAddStaff}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-950 font-semibold text-xs transition shadow-2xs group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-violet-100 text-violet-800 flex items-center justify-center group-hover:scale-105 transition-transform">
                <UserPlus className="w-4 h-4" />
              </div>
              <span>Add Staff</span>
            </button>

            <button
              onClick={() => onNavigate('reports')}
              className="flex items-center justify-center gap-2 p-3 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-800 hover:text-emerald-950 font-semibold text-xs transition shadow-2xs group cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center group-hover:scale-105 transition-transform">
                <BarChart3 className="w-4 h-4" />
              </div>
              <span>View Reports</span>
            </button>
          </div>
        </div>
      </div>

      {/* Connection Error Banner */}
      {dashboardError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{dashboardError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              loadDashboardPulse();
              onRefresh();
            }}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer self-start sm:self-auto"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2B. STOCK INTELLIGENCE & CAPITAL OPTIMISATION DASHBOARD CARD */}
      <StockIntelligenceDashboardCard
        onOpenWorkspace={() => onNavigate('pharmacy:stock_intelligence')}
      />

      {/* 3. TODAY'S PRIORITIES (Section 2 - Actionable alerts linking directly) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              <span>Today's Priorities &amp; Attention Queue</span>
            </h2>
            <p className="text-xs text-slate-500">
              Immediate operational, stock, clinical, and delivery tasks requiring staff action
            </p>
          </div>
          <button
            onClick={onRefresh}
            className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {/* Priority 1: Medicines running low */}
          <div
            onClick={() => onNavigate('pharmacy:inventory')}
            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              lowStockItems.length > 0
                ? 'bg-amber-50/60 border-amber-200 hover:border-amber-400'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Medicines Running Low</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    lowStockItems.length > 0 ? 'bg-amber-100 text-amber-900' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {lowStockItems.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {lowStockItems.length > 0
                  ? `${lowStockItems.length} items at or below reorder threshold. Replenishment advised.`
                  : 'All stocked medicines are currently above reorder levels.'}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-amber-200/50 flex items-center justify-between text-xs font-medium text-amber-900">
              <span>Inspect Low Stock</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Priority 2: Medicines approaching expiry */}
          <div
            onClick={() => onNavigate('pharmacy:expiry')}
            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              expiringItems.length > 0
                ? 'bg-orange-50/60 border-orange-200 hover:border-orange-400'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Medicines Approaching Expiry</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    expiringItems.length > 0 ? 'bg-orange-100 text-orange-900' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {expiringItems.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {expiringItems.length > 0
                  ? `${expiringItems.length} batches within 90 days. Prioritize FEFO dispensing.`
                  : 'Zero batches within 90-day expiry quarantine threshold.'}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-orange-200/50 flex items-center justify-between text-xs font-medium text-orange-900">
              <span>Review FEFO Batches</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Priority 3: Prescriptions awaiting attention */}
          <div
            onClick={() => onNavigate('prescriptions')}
            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              pendingRx.length > 0
                ? 'bg-blue-50/60 border-blue-200 hover:border-blue-400'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Prescriptions Awaiting Attention</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    pendingRx.length > 0 ? 'bg-blue-100 text-blue-900' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {pendingRx.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {pendingRx.length > 0
                  ? `${pendingRx.length} prescriptions pending clinical sign-off & dispensing.`
                  : 'All received prescriptions have been clinically verified.'}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-blue-200/50 flex items-center justify-between text-xs font-medium text-blue-900">
              <span>Verify Prescriptions</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Priority 4: Refills due */}
          <div
            onClick={() => onNavigate('patients:followups')}
            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              dueRefills.length > 0
                ? 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-400'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Chronic Refills Due</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    dueRefills.length > 0 ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {dueRefills.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {dueRefills.length > 0
                  ? `${dueRefills.length} chronic patients due or overdue for maintenance medication.`
                  : 'All registered chronic patients are up to date with renewals.'}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-emerald-200/50 flex items-center justify-between text-xs font-medium text-emerald-900">
              <span>Process Patient Refills</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Priority 5: Deliveries pending */}
          <div
            onClick={() => onNavigate('delivery')}
            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              pendingDeliveries.length > 0
                ? 'bg-violet-50/60 border-violet-200 hover:border-violet-400'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Deliveries Pending Dispatch</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    pendingDeliveries.length > 0 ? 'bg-violet-100 text-violet-900' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {pendingDeliveries.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {pendingDeliveries.length > 0
                  ? `${pendingDeliveries.length} parcels awaiting courier pickup or doorstep dispatch.`
                  : 'All assigned doorstep orders have been dispatched or completed.'}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-violet-200/50 flex items-center justify-between text-xs font-medium text-violet-900">
              <span>Open Delivery Dispatch</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Priority 6: Outstanding staff tasks */}
          <div
            onClick={() => onNavigate('tasks')}
            className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between ${
              openTasksTotal > 0
                ? 'bg-slate-100/70 border-slate-300 hover:border-slate-400'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Outstanding Operational Tasks</span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    openTasksTotal > 0 ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {openTasksTotal}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {openTasksTotal > 0
                  ? `${openTasksTotal} active checklist items across stock, dispensing & patient care.`
                  : 'Dispensary checklist is complete with zero pending tasks.'}
              </p>
            </div>
            <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-medium text-slate-900">
              <span>View Daily Tasks</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </div>
        </div>
      </div>

      {/* 4. PHARMACY PERFORMANCE SUMMARY (8 Simple Cards - Section 2) */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Pharmacy Performance Summary
          </h2>
          <span className="text-xs text-slate-500">Live operational figures · Click card to open module</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* 1. Registered Patients */}
          <div
            onClick={() => onNavigate('patients:directory')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Registered Patients</span>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{patients.length}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {patients.length > 0 ? `${patients.length} active patient files` : 'No patients registered yet.'}
            </p>
          </div>

          {/* 2. Sales Today */}
          <div
            onClick={() => onNavigate('reports')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sales Today</span>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              KES {salesTodayKes.toLocaleString()}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {todayTxnCount > 0 ? `${todayTxnCount} receipts completed today` : 'No sales recorded yet today'}
            </p>
          </div>

          {/* 3. Medicines in Stock */}
          <div
            onClick={() => onNavigate('pharmacy:inventory')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Medicines in Stock</span>
              <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
                <Pill className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{inStockMedicinesCount}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {inStockMedicinesCount > 0 ? `${inStockMedicinesCount} items available in stock` : 'No medications have been added yet.'}
            </p>
          </div>

          {/* 4. Low-Stock Medicines */}
          <div
            onClick={() => onNavigate('pharmacy:inventory')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Low-Stock Medicines</span>
              <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{lowStockItems.length}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {lowStockItems.length > 0 ? 'Requires stock purchase order' : 'All items sufficiently stocked'}
            </p>
          </div>

          {/* 5. Expiring Medicines */}
          <div
            onClick={() => onNavigate('pharmacy:expiry')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Expiring Medicines</span>
              <div className="p-2 rounded-lg bg-orange-50 text-orange-700">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{expiringItems.length}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {expiringItems.length > 0 ? 'Batches expiring within 90 days' : 'Zero near-expiry batches'}
            </p>
          </div>

          {/* 6. Pending Prescriptions */}
          <div
            onClick={() => onNavigate('prescriptions')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Prescriptions</span>
              <div className="p-2 rounded-lg bg-violet-50 text-violet-700">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{pendingRx.length}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {pendingRx.length > 0 ? 'Awaiting pharmacist sign-off' : 'No prescriptions found.'}
            </p>
          </div>

          {/* 7. Outstanding Deliveries */}
          <div
            onClick={() => onNavigate('delivery')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Outstanding Deliveries</span>
              <div className="p-2 rounded-lg bg-teal-50 text-teal-700">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{pendingDeliveries.length}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {pendingDeliveries.length > 0 ? 'Deliveries in dispatch queue' : 'All packages delivered'}
            </p>
          </div>

          {/* 8. Open Tasks */}
          <div
            onClick={() => onNavigate('tasks')}
            className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-300 hover:shadow-xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Open Tasks</span>
              <div className="p-2 rounded-lg bg-slate-100 text-slate-800">
                <CheckSquare className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{openTasksTotal}</div>
            <p className="mt-1 text-[11px] text-slate-500">
              {openTasksTotal > 0 ? 'Actionable items for staff' : 'All tasks cleared'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
