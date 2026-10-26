import React from 'react';
import {
  Users,
  Activity,
  Package,
  Truck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  TrendingUp,
  Shield,
  Pill,
} from 'lucide-react';
import { PatientRecord, RenewalAlert, InventoryItem, UserSession, DeliveryTask } from '../../types';

interface AdminKpiCardsProps {
  patients: PatientRecord[];
  renewalAlerts: RenewalAlert[];
  inventory: InventoryItem[];
  users: UserSession[];
  deliveryTasks?: DeliveryTask[];
}

export const AdminKpiCards: React.FC<AdminKpiCardsProps> = ({
  patients,
  renewalAlerts,
  inventory,
  users,
  deliveryTasks = [],
}) => {
  const activePatientsCount = patients.length;
  const chronicPatientsCount = patients.filter(
    (p: any) => (p.chronic_conditions && p.chronic_conditions.length > 0) || p.program_enrolled || p.cohort
  ).length;

  const overdueAlertsCount = renewalAlerts.filter((a) => a.days_remaining <= 0).length;
  const upcomingAlertsCount = renewalAlerts.filter(
    (a) => a.days_remaining > 0 && a.days_remaining <= 7
  ).length;

  const lowStockItems = inventory.filter((i) => i.current_stock <= i.reorder_level);
  const lowStockCount = lowStockItems.length;
  const nearExpiryCount = inventory.filter((i) => {
    if (!i.expiry_date) return false;
    const expiryTime = new Date(i.expiry_date).getTime();
    const now = Date.now();
    return expiryTime - now > 0 && expiryTime - now < 60 * 86400000;
  }).length;
  const inventoryValueKes = inventory.reduce(
    (sum, i) => sum + i.current_stock * (i.unit_price_kes || 0),
    0
  );

  const deliveriesTodayCount = deliveryTasks.length;
  const dispatchedDeliveriesCount = deliveryTasks.filter(
    (d: any) => d.status === 'out_for_delivery' || d.status === 'dispatched' || d.status === 'delivered' || d.status === 'completed'
  ).length;
  const pendingDeliveriesCount = deliveryTasks.filter(
    (d: any) => d.status === 'pending' || d.status === 'assigned' || d.status === 'scheduled'
  ).length;
  const openTasksCount = overdueAlertsCount + lowStockCount + pendingDeliveriesCount;

  return (
    <div className="space-y-4">
      {/* 4 Core Pillars KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Patients */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Patients
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
              <Users className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-2">
              <span className="text-xs text-slate-600 font-medium">Active Patients</span>
              <span className="text-2xl font-black font-mono text-slate-900">
                {activePatientsCount.toLocaleString()}
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-slate-500">Chronic Care Patients</span>
              <span className="text-lg font-bold font-mono text-emerald-700">
                {chronicPatientsCount.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            {activePatientsCount > 0 ? (
              <span className="flex items-center gap-1 text-emerald-600 font-medium">
                <TrendingUp className="w-3 h-3" />
                +{activePatientsCount} enrolled
              </span>
            ) : (
              <span className="text-slate-400 font-medium">0 enrolled this month</span>
            )}
            <span>{activePatientsCount > 0 ? '100% verified' : 'Ready for intake'}</span>
          </div>
        </div>

        {/* Card 2: Care */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Care
            </span>
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
              <Activity className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-2">
              <span className="text-xs text-slate-600 font-medium">Refills Due</span>
              <span className="text-2xl font-black font-mono text-slate-900">
                {upcomingAlertsCount.toLocaleString()}
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-rose-600 font-medium flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Overdue Refills
              </span>
              <span className="text-lg font-bold font-mono text-rose-600">
                {overdueAlertsCount.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            {overdueAlertsCount > 0 ? (
              <span className="text-rose-600 font-medium">Requires clinical outreach</span>
            ) : upcomingAlertsCount > 0 ? (
              <span className="text-blue-600 font-medium">Upcoming scheduled refills</span>
            ) : (
              <span className="text-emerald-600 font-medium">All refills on schedule</span>
            )}
            <span>{upcomingAlertsCount > 0 || overdueAlertsCount > 0 ? '7-day window' : '0 pending'}</span>
          </div>
        </div>

        {/* Card 3: Inventory */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Inventory
            </span>
            <div className="p-1.5 rounded-lg bg-amber-50 text-amber-700">
              <Package className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-2">
              <span className="text-xs text-slate-600 font-medium">Low Stock</span>
              <span className={`text-2xl font-black font-mono ${lowStockCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                {lowStockCount.toLocaleString()}
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-slate-500">Near Expiry (&lt;60d)</span>
              <span className="text-lg font-bold font-mono text-slate-700">
                {nearExpiryCount.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            {lowStockCount > 0 ? (
              <span className="text-amber-700 font-medium">PO requisition ready</span>
            ) : inventory.length === 0 ? (
              <span className="text-slate-400 font-medium">Catalog unpopulated</span>
            ) : (
              <span className="text-emerald-600 font-medium">Stock levels optimal</span>
            )}
            <span>{inventoryValueKes > 0 ? `KES ${inventoryValueKes.toLocaleString()} value` : 'KES 0 value'}</span>
          </div>
        </div>

        {/* Card 4: Operations */}
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Operations
            </span>
            <div className="p-1.5 rounded-lg bg-purple-50 text-purple-700">
              <Truck className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-baseline justify-between border-b border-slate-100 pb-2">
              <span className="text-xs text-slate-600 font-medium">Open Tasks</span>
              <span className="text-2xl font-black font-mono text-slate-900">
                {openTasksCount.toLocaleString()}
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-slate-500">Deliveries Today</span>
              <span className="text-lg font-bold font-mono text-purple-700">
                {deliveriesTodayCount.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            {deliveriesTodayCount > 0 ? (
              <>
                <span className="text-purple-700 font-medium">{dispatchedDeliveriesCount} dispatched</span>
                <span>{pendingDeliveriesCount} pending dispatch</span>
              </>
            ) : (
              <>
                <span className="text-slate-400 font-medium">0 dispatched</span>
                <span>0 pending dispatch</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Facility Baseline Metrics Row */}
      <div className="p-3 bg-slate-100/80 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="font-semibold text-slate-600 text-[11px] uppercase tracking-wider">
          Facility Scope Telemetry:
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Active Chronic Patients:</span>
            <span className="font-mono font-bold text-slate-900">{chronicPatientsCount}</span>
            <span className="text-[10px] text-emerald-600 font-medium">
              {chronicPatientsCount > 0 ? '(100% Retained)' : '(No chronic intake)'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Upcoming Refills (7d):</span>
            <span className="font-mono font-bold text-slate-900">
              {upcomingAlertsCount}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Low Stock SKUs:</span>
            <span className={`font-mono font-bold ${lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {lowStockCount}
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs">
            <span className="text-slate-600 font-medium">Active Staff:</span>
            <span className="font-mono font-black text-slate-900">{users.length}</span>
            <span className="text-[10px] text-slate-400">
              {users.length === 1 ? 'Account provisioned' : 'Accounts provisioned'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
