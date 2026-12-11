import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Download,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  TrendingUp,
  PackageCheck,
} from 'lucide-react';
import { StockIntelligenceOverview } from '../../types';
import { api } from '../../services/api';

export interface StockIntelligenceDrilldownTarget {
  tab: 'ageing' | 'expiry' | 'stocktake' | 'purchasing' | 'capital_recovery' | 'financial_health' | 'reports';
  ageingFilter?: 'ALL' | 'FAST_MOVING' | 'SLOW_MOVING' | 'NON_MOVING' | 'NEW_STOCK' | 'NO_SALES_HISTORY' | 'DATA_INCOMPLETE';
  expiryFilter?: 'all' | 'already_expired' | 'approaching';
  purchasingFilter?: 'ALL' | 'REORDER' | 'STOCKOUT';
  branch_id?: string;
  date_from?: string;
  date_to?: string;
}

export const STOCK_INTELLIGENCE_DRILLDOWN_KEY = 'afyaconnect_si_drilldown';

interface StockIntelligenceDashboardCardProps {
  onOpenWorkspace: (target?: StockIntelligenceDrilldownTarget) => void;
}

function getNairobiDaysAgoStr(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export const StockIntelligenceDashboardCard: React.FC<StockIntelligenceDashboardCardProps> = ({
  onOpenWorkspace,
}) => {
  const [branchId, setBranchId] = useState<string>('all');
  const [rangePreset, setRangePreset] = useState<'30d' | '90d' | 'custom'>('90d');
  const [dateFrom, setDateFrom] = useState<string>(() => getNairobiDaysAgoStr(90));
  const [dateTo, setDateTo] = useState<string>(() => getNairobiDaysAgoStr(0));
  const [overview, setOverview] = useState<StockIntelligenceOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = async (
    bId = branchId,
    from = dateFrom,
    to = dateTo
  ) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStockIntelligenceOverview({
        branch_id: bId,
        date_from: from,
        date_to: to,
      });
      setOverview(data);
    } catch (err: any) {
      console.error('[Stock Intelligence Diagnostic] GET /api/stock-intelligence/overview failed; displaying empty state:', err);
      setOverview(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview(branchId, dateFrom, dateTo);
  }, [branchId, dateFrom, dateTo]);

  const handlePresetChange = (preset: '30d' | '90d' | 'custom') => {
    setRangePreset(preset);
    if (preset === '30d') {
      setDateFrom(getNairobiDaysAgoStr(30));
      setDateTo(getNairobiDaysAgoStr(0));
    } else if (preset === '90d') {
      setDateFrom(getNairobiDaysAgoStr(90));
      setDateTo(getNairobiDaysAgoStr(0));
    }
  };

  const drillTo = (target: StockIntelligenceDrilldownTarget) => {
    const fullTarget: StockIntelligenceDrilldownTarget = {
      ...target,
      branch_id: branchId,
      date_from: dateFrom,
      date_to: dateTo,
    };
    try {
      sessionStorage.setItem(STOCK_INTELLIGENCE_DRILLDOWN_KEY, JSON.stringify(fullTarget));
    } catch {
      // ignore storage quota errors
    }
    onOpenWorkspace(fullTarget);
  };

  const s = overview?.summary;
  const hs = overview?.health_score?.current;
  const lastSt = overview?.last_completed_stocktake;

  const formatKes = (val: number | undefined | null) =>
    `KES ${(val ?? 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;

  return (
    <section className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
            Stock Intelligence &amp; Capital Optimisation
          </div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 mt-0.5">
            Is my pharmacy making money efficiently, or is my money sitting idle on the shelves?
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Know your stock. Protect your capital. Grow your pharmacy. All valuations use purchase cost only (KES). Click any metric to inspect products.
          </p>
        </div>

        {/* Filters & Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full xl:w-auto">
          {/* Branch filter */}
          <div className="flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs flex-1 sm:flex-initial min-w-[140px]">
            <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              aria-label="Branch filter"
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

          {/* Date range preset */}
          <div className="flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs flex-1 sm:flex-initial min-w-[130px]">
            <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              aria-label="Date range"
              value={rangePreset}
              onChange={(e) => handlePresetChange(e.target.value as '30d' | '90d' | 'custom')}
              className="w-full bg-transparent text-slate-800 font-medium focus:outline-none cursor-pointer"
            >
              <option value="30d">Last 30 Days</option>
              <option value="90d">Last 90 Days</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {rangePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs w-full sm:w-auto">
              <input
                type="date"
                aria-label="Date from"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="flex-1 sm:flex-initial px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-xs bg-white"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                aria-label="Date to"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="flex-1 sm:flex-initial px-2 py-1.5 border border-slate-300 rounded-lg font-mono text-xs bg-white"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => fetchOverview()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => drillTo({ tab: 'ageing', ageingFilter: 'ALL' })}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer flex-1 sm:flex-initial whitespace-nowrap"
          >
            <span>Open Stock Intelligence</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error ? (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => fetchOverview()}
            className="px-3 py-1 rounded bg-rose-700 text-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : loading && !overview ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-lg bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : (
        <>
          {/* 10 Required Clickable Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* 1. Total Inventory Value at Cost */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'ageing', ageingFilter: 'ALL' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Total Inventory Value
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatKes(s?.total_inventory_value_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {s?.active_sku_count ?? 0} stocked SKUs at purchase cost
              </div>
            </button>

            {/* 2. Fast-Moving Stock */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'ageing', ageingFilter: 'FAST_MOVING' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  Fast-Moving Stock
                </span>
                <span className="text-xs font-bold font-mono tabular-nums text-emerald-700">
                  {s?.fast_moving_pct ?? 0}%
                </span>
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-emerald-900">
                {formatKes(s?.fast_moving_value_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Sold in last 30 days · {s?.fast_moving_count ?? 0} items
              </div>
            </button>

            {/* 3. Slow-Moving Stock */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'ageing', ageingFilter: 'SLOW_MOVING' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50/30 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  Slow-Moving Stock
                </span>
                <span className="text-xs font-bold font-mono tabular-nums text-amber-700">
                  {s?.slow_moving_pct ?? 0}%
                </span>
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatKes(s?.slow_moving_value_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                31–90 days idle · {s?.slow_moving_count ?? 0} items
              </div>
            </button>

            {/* 4. Non-Moving Stock */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'ageing', ageingFilter: 'NON_MOVING' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-rose-400 hover:bg-rose-50/30 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  Non-Moving Stock
                </span>
                <span className="text-xs font-bold font-mono tabular-nums text-rose-700">
                  {s?.non_moving_pct ?? 0}%
                </span>
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-rose-800">
                {formatKes(s?.non_moving_value_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                No sale &gt;90 days · {s?.non_moving_count ?? 0} items
              </div>
            </button>

            {/* 5. Expired Stock Value */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'expiry', expiryFilter: 'already_expired' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-rose-400 hover:bg-rose-50/30 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Expired Stock Value
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-rose-700">
                {formatKes(s?.expired_stock_value_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {s?.expired_stock_count ?? 0} expired batches (blocked from sale)
              </div>
            </button>

            {/* 6. Stock Approaching Expiry */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'expiry', expiryFilter: 'approaching' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-amber-400 hover:bg-amber-50/30 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Approaching Expiry
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-amber-800">
                {formatKes(s?.approaching_expiry_value_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {s?.approaching_expiry_count ?? 0} batches within 90 days (FEFO)
              </div>
            </button>

            {/* 7. Capital Tied Up in Non-Moving */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'capital_recovery' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-rose-400 hover:bg-rose-50/30 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Capital Tied in Idle Stock
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatKes(s?.capital_tied_non_moving_kes)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Cash locked in &gt;90d shelf stock
              </div>
            </button>

            {/* 8. Products Requiring Replenishment */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'purchasing', purchasingFilter: 'REORDER' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Needs Replenishment
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-slate-900">
                {s?.products_requiring_replenishment_count ?? 0} products
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Reorder Now / Soon recommendations
              </div>
            </button>

            {/* 9. Potential Stockout Alerts */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'purchasing', purchasingFilter: 'STOCKOUT' })}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-rose-400 hover:bg-rose-50/30 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                Potential Stockout Alerts
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-rose-700">
                {s?.potential_stockout_alerts_count ?? 0} alerts
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Stock cover at or below lead-time threshold
              </div>
            </button>

            {/* 10. Capital Recovery Opportunities */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'capital_recovery' })}
              className="text-left p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/50 hover:border-emerald-400 transition-colors cursor-pointer"
            >
              <div className="text-[11px] font-semibold text-emerald-900 uppercase tracking-wider">
                Capital Recovery Target
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono tabular-nums text-emerald-900">
                {formatKes(s?.capital_recovery_opportunity_kes)}
              </div>
              <div className="mt-1 text-[11px] text-emerald-800">
                50% target: {formatKes(s?.capital_recovery_scenarios?.pct_50_target_kes)}
              </div>
            </button>
          </div>

          {/* Governance, Score, Stocktake & Incomplete Data Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            {/* Financial Health Score */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'financial_health' })}
              className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:border-emerald-400 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">Monthly Financial Health Score</div>
                  <div className="text-[11px] text-slate-500">
                    {overview?.health_score?.delta_points !== null && overview?.health_score?.delta_points !== undefined
                      ? `${overview.health_score.delta_points >= 0 ? '+' : ''}${overview.health_score.delta_points} pts vs last month`
                      : 'Current monthly baseline'}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {hs?.overall_score ?? 0}
                  <span className="text-xs font-normal text-slate-500">/100</span>
                </div>
              </div>
            </button>

            {/* Last Completed Stocktake */}
            <button
              type="button"
              onClick={() => drillTo({ tab: 'stocktake' })}
              className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:border-slate-400 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-slate-200 text-slate-800 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">Physical Stocktake &amp; Audit</div>
                  <div className="text-[11px] text-slate-500">
                    {lastSt
                      ? `${lastSt.reference_number} · Approved ${new Date(lastSt.approved_at).toLocaleDateString('en-KE')}`
                      : 'No approved physical stocktake recorded yet'}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs font-semibold text-slate-800">
                {lastSt ? (
                  <span>Var: {formatKes(lastSt.net_variance_kes)}</span>
                ) : (
                  <span className="text-amber-700 font-sans">Start Count</span>
                )}
              </div>
            </button>

            {/* Data Incomplete or Reports */}
            {s && s.data_incomplete_count > 0 ? (
              <button
                type="button"
                onClick={() => drillTo({ tab: 'ageing', ageingFilter: 'DATA_INCOMPLETE' })}
                className="flex items-center justify-between p-3.5 rounded-lg border border-amber-300 bg-amber-50/60 hover:border-amber-500 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-amber-950">DATA INCOMPLETE: Purchase Costs Missing</div>
                    <div className="text-[11px] text-amber-800">
                      {s.data_incomplete_count} stocked items ({s.data_incomplete_units} units) excluded from retail fallback
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-amber-900 shrink-0">Fix Costs →</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => drillTo({ tab: 'reports' })}
                className="flex items-center justify-between p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:border-emerald-400 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900">10 Management Reports Ready</div>
                    <div className="text-[11px] text-slate-500">
                      Download PDF, Excel (.xls), or CSV valuation &amp; ageing sheets
                    </div>
                  </div>
                </div>
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
};
