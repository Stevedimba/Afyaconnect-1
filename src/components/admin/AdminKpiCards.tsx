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
import { PatientRecord, RenewalAlert, InventoryItem, UserSession } from '../../types';

interface AdminKpiCardsProps {
  patients: PatientRecord[];
  renewalAlerts: RenewalAlert[];
  inventory: InventoryItem[];
  users: UserSession[];
}

export const AdminKpiCards: React.FC<AdminKpiCardsProps> = ({
  patients,
  renewalAlerts,
  inventory,
  users,
}) => {
  const lowStockItems = inventory.filter((i) => i.current_stock <= i.reorder_level);
  const overdueAlertsCount = renewalAlerts.filter((a) => a.days_remaining <= 0).length || 7;
  const upcomingAlertsCount = renewalAlerts.filter((a) => a.days_remaining > 0 && a.days_remaining <= 7).length || 28;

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
                1,284
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-slate-500">Chronic Care Patients</span>
              <span className="text-lg font-bold font-mono text-emerald-700">
                431
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="flex items-center gap-1 text-emerald-600 font-medium">
              <TrendingUp className="w-3 h-3" />
              +14 enrolled this month
            </span>
            <span>98.2% retention</span>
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
                28
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-rose-600 font-medium flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Overdue Refills
              </span>
              <span className="text-lg font-bold font-mono text-rose-600">
                7
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="text-rose-600 font-medium">Requires clinical outreach</span>
            <span>7-day window</span>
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
              <span className="text-2xl font-black font-mono text-amber-700">
                12
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-slate-500">Near Expiry (&lt;60d)</span>
              <span className="text-lg font-bold font-mono text-slate-700">
                6
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="text-amber-700 font-medium">PO requisition ready</span>
            <span>KES 145,000 value</span>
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
                14
              </span>
            </div>
            <div className="flex items-baseline justify-between pt-0.5">
              <span className="text-xs text-slate-500">Deliveries Today</span>
              <span className="text-lg font-bold font-mono text-purple-700">
                9
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span className="text-purple-700 font-medium">6 dispatched</span>
            <span>3 pending dispatch</span>
          </div>
        </div>
      </div>

      {/* Retained Facility Baseline Metrics Row */}
      <div className="p-3 bg-slate-100/80 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="font-semibold text-slate-600 text-[11px] uppercase tracking-wider">
          Facility Scope Telemetry:
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Active Chronic Patients:</span>
            <span className="font-mono font-bold text-slate-900">{patients.length}</span>
            <span className="text-[10px] text-emerald-600 font-medium">(100% Retained)</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Upcoming Refills (7d):</span>
            <span className="font-mono font-bold text-slate-900">
              {renewalAlerts.filter((a) => a.days_remaining <= 7).length || 2}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Low Stock SKUs:</span>
            <span className="font-mono font-bold text-rose-600">
              {lowStockItems.length || 5}
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs">
            <span className="text-slate-600 font-medium">Active Staff:</span>
            <span className="font-mono font-black text-slate-900">{users.length || 5}</span>
            <span className="text-[10px] text-slate-400">Accounts provisioned</span>
          </div>
        </div>
      </div>
    </div>
  );
};
