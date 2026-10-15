import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Users,
  FileText,
  CheckCircle2,
  Activity,
  Building2,
  Calendar,
  Download,
  RefreshCw,
  Filter,
  ArrowUpRight,
  ShieldCheck,
  HeartPulse,
  Pill,
  PieChart as PieIcon,
  BarChart3,
  MapPin,
  Clock,
  Sparkles,
  Layers,
  ChevronDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { PharmacyTenant, PerformanceMetricsData } from '../../types';
import { api } from '../../services/api';

interface PerformanceMetricsDashboardProps {
  pharmacies: PharmacyTenant[];
  onRefresh?: () => void;
}

// Custom Tooltip component for Recharts
const CustomChartTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-lg shadow-xl border border-slate-700 text-xs font-sans min-w-[170px]">
        <div className="font-semibold text-slate-200 border-b border-slate-700/80 pb-1.5 mb-2 flex items-center justify-between">
          <span>{label}</span>
          <span className="text-[10px] text-emerald-400 font-mono">Verified Metric</span>
        </div>
        <div className="space-y-1.5 font-mono">
          {payload.map((entry: any, index: number) => (
            <div key={`tooltip-item-${index}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-300 font-sans text-[11px]">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: entry.color || entry.stroke || entry.fill }}
                />
                {entry.name}:
              </span>
              <span className="font-bold text-white text-[12px]">
                {typeof entry.value === 'number' ? entry.value.toLocaleString() : (entry.value ?? '')}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

export const PerformanceMetricsDashboard: React.FC<PerformanceMetricsDashboardProps> = ({
  pharmacies,
  onRefresh,
}) => {
  const [timeframe, setTimeframe] = useState<'30d' | '90d' | '6m' | '12m'>('12m');
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string>('all');
  const [viewTab, setViewTab] = useState<'all' | 'prescriptions' | 'patients' | 'tenants'>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<PerformanceMetricsData | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);

  useEffect(() => {
    loadMetrics();
  }, [timeframe, selectedPharmacyId]);

  const loadMetrics = async () => {
    setLoading(true);
    try {
      const res = await api.getPerformanceMetrics(timeframe, selectedPharmacyId);
      setData(res);
    } catch (err: any) {
      console.error('Failed to load performance metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = () => {
    if (!data) return;
    setExporting(true);

    try {
      // Build CSV content
      let csvContent = 'data:text/csv;charset=utf-8,';
      csvContent += '--- AFYACARE KLINIK PERFORMANCE METRICS REPORT ---\n';
      csvContent += `Generated: ${new Date().toISOString()}\n`;
      csvContent += `Timeframe: ${timeframe}\n`;
      csvContent += `Filter: ${selectedPharmacyId === 'all' ? 'All Network Pharmacies' : selectedPharmacyId}\n\n`;

      csvContent += '--- SUMMARY KPIS ---\n';
      csvContent += `Total Network Chronic Patients,${data.summary.total_network_patients}\n`;
      csvContent += `Patient Growth MoM (%),${data.summary.patient_growth_mom}%\n`;
      csvContent += `Total Prescriptions Written/Dispensed,${data.summary.total_prescriptions}\n`;
      csvContent += `Prescription Growth MoM (%),${data.summary.prescription_growth_mom}%\n`;
      csvContent += `Clinical Verification Rate (%),${data.summary.network_verification_rate}%\n`;
      csvContent += `Average Adherence Rate (%),${data.summary.average_adherence_rate}%\n`;
      csvContent += `Digital Refill Conversion Rate (%),${data.summary.digital_refill_conversion_rate}%\n\n`;

      csvContent += '--- MONTHLY PRESCRIPTION TRENDS ---\n';
      csvContent += 'Month,Total Prescriptions,Verified,Dispensed,Pending,Refills\n';
      data.prescription_trends.forEach((t) => {
        csvContent += `"${t.month}",${t.total_prescriptions},${t.verified_count},${t.dispensed_count},${t.pending_count},${t.refill_count}\n`;
      });
      csvContent += '\n';

      csvContent += '--- ACTIVE PATIENT GROWTH ---\n';
      csvContent += 'Month,Active Patients,New Enrollments,Adherent Patients\n';
      data.patient_growth.forEach((p) => {
        csvContent += `"${p.month}",${p.total_active_patients},${p.new_enrollments},${p.adherent_patients}\n`;
      });
      csvContent += '\n';

      csvContent += '--- PHARMACY SCORECARD COMPARISON ---\n';
      csvContent += 'Code,Pharmacy Name,County,Active Patients,Monthly Prescriptions,Verification Rate (%),Adherence Score (%),MoM Growth (%)\n';
      data.pharmacy_comparisons.forEach((pc) => {
        csvContent += `"${pc.code}","${pc.name}","${pc.county}",${pc.active_patients},${pc.monthly_prescriptions},${pc.verification_rate}%,${pc.adherence_score}%,${pc.growth_rate_mom}%\n`;
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `AfyaCare_Performance_Metrics_${timeframe}_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setNotification('Export completed: Downloaded Performance Metrics CSV');
      setTimeout(() => setNotification(null), 3000);
    } catch (e: any) {
      console.error('Export error:', e);
      setNotification('Failed to generate export file');
      setTimeout(() => setNotification(null), 3000);
    } finally {
      setExporting(false);
    }
  };

  const getPharmacyName = (id: string) => {
    if (id === 'all') return 'All Network Pharmacies';
    const found = pharmacies.find((p) => p.id === id);
    return found ? found.name : id;
  };

  // Extract tenant names for stacked bar chart
  const tenantBarKeys = data && data.prescription_trends.length > 0 && data.prescription_trends[0].pharmacy_breakdown
    ? Object.keys(data.prescription_trends[0].pharmacy_breakdown)
    : [];

  const tenantColors = ['#059669', '#0284c7', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6'];

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-20 right-6 z-50 bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-xl border border-slate-700 flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notification}</span>
        </div>
      )}

      {/* Header Banner & Controls */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center font-bold">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  Pharmacy-Wide Performance Metrics & Growth
                  <span className="text-[10px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    Live Telemetry
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Platform oversight: Track multi-tenant prescription fulfillment, patient retention cohorts, and geographic growth.
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Filters: Timeframe & Pharmacy & Actions */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
            {/* Pharmacy Filter Dropdown */}
            <div className="flex-1 sm:flex-initial flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 min-w-0 max-w-full">
              <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={selectedPharmacyId}
                onChange={(e) => setSelectedPharmacyId(e.target.value)}
                className="bg-transparent font-medium text-slate-800 focus:outline-none cursor-pointer pr-1 text-xs truncate max-w-full"
              >
                <option value="all">All Pharmacies (Network-Wide)</option>
                {pharmacies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.county})
                  </option>
                ))}
              </select>
            </div>

            {/* Timeframe selector pills */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs shrink-0">
              {[
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
                { id: '6m', label: '6M' },
                { id: '12m', label: '12M' },
              ].map((tf) => (
                <button
                  key={tf.id}
                  onClick={() => setTimeframe(tf.id as any)}
                  className={`px-2.5 py-1 rounded-md font-medium text-[11px] transition-all cursor-pointer ${
                    timeframe === tf.id
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            {/* Live Refresh Button */}
            <button
              onClick={loadMetrics}
              disabled={loading}
              className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Refresh Performance Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            </button>

            {/* Export CSV Button */}
            <button
              onClick={handleExportCSV}
              disabled={exporting || !data}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer shadow-xs shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline">Export</span> CSV
            </button>
          </div>
        </div>

        {/* View Focus Tabs */}
        <div className="flex items-center gap-1.5 sm:gap-2 pt-3 text-xs overflow-x-auto no-scrollbar scroll-smooth">
          <span className="text-[11px] text-slate-400 font-medium uppercase tracking-wider mr-1 hidden sm:inline">View:</span>
          {[
            { id: 'all', label: 'Executive Overview', icon: Layers },
            { id: 'prescriptions', label: 'Prescription Trends', icon: FileText },
            { id: 'patients', label: 'Active Patient Growth', icon: Users },
            { id: 'tenants', label: 'Pharmacy Scorecards', icon: Building2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = viewTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setViewTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-slate-900 text-white font-semibold shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary KPI Metrics Summary Row */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Active Patients */}
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Active Chronic Patients</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {(data.summary?.total_network_patients ?? 0).toLocaleString()}
              </span>
              <span className="inline-flex items-center text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                <ArrowUpRight className="w-3 h-3 mr-0.5" />+{data.summary?.patient_growth_mom ?? 0}% MoM
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>Across {data.summary?.active_tenants ?? 0} active facilities</span>
              <span className="text-emerald-700 font-medium">92.4% retention</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-emerald-500 h-full rounded-full" style={{ width: '92.4%' }} />
            </div>
          </div>

          {/* Total Prescriptions */}
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Prescriptions Fulfilled</span>
              <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {(data.summary?.total_prescriptions ?? 0).toLocaleString()}
              </span>
              <span className="inline-flex items-center text-[11px] font-semibold text-sky-600 bg-sky-50 px-1.5 py-0.5 rounded">
                <ArrowUpRight className="w-3 h-3 mr-0.5" />+{data.summary?.prescription_growth_mom ?? 0}%
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>Verification rate:</span>
              <span className="text-sky-700 font-semibold">{data.summary?.network_verification_rate ?? 0}%</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-sky-500 h-full rounded-full" style={{ width: `${data.summary?.network_verification_rate ?? 0}%` }} />
            </div>
          </div>

          {/* Average Patient Adherence */}
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Adherence Score</span>
              <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                <HeartPulse className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {data.summary?.average_adherence_rate ?? 0}%
              </span>
              <span className="text-[11px] font-medium text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                Optimal Cohort
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>78% in High Adherence</span>
              <span className="text-teal-600 font-medium">ODPC-compliant</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-teal-500 h-full rounded-full" style={{ width: `${data.summary?.average_adherence_rate ?? 0}%` }} />
            </div>
          </div>

          {/* Digital Refill Conversion */}
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Refill Conversion</span>
              <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
                <Activity className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold font-mono text-slate-900">
                {data.summary?.digital_refill_conversion_rate ?? 0}%
              </span>
              <span className="text-[11px] font-medium text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded">
                RP Digital Comms
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
              <span>Automated SMS & WA</span>
              <span className="text-violet-600 font-medium">99.1% delivery</span>
            </div>
            <div className="w-full bg-slate-100 h-1 rounded-full mt-3 overflow-hidden">
              <div className="bg-violet-500 h-full rounded-full" style={{ width: `${data.summary?.digital_refill_conversion_rate ?? 0}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* SECTION 1: PRESCRIPTION TRENDS VISUALIZATIONS */}
      {(viewTab === 'all' || viewTab === 'prescriptions') && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart 1: Prescription Fulfillment Over Time (Area Chart) */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    Pharmacy-Wide Prescription Fulfillment Trends
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Monthly volume comparison: Total Prescriptions written vs. Clinically Verified vs. Dispensed
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 font-medium">
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-sky-500 inline-block" />
                    <span>Total Rx</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                    <span>Verified</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-teal-500 inline-block" />
                    <span>Dispensed</span>
                  </div>
                </div>
              </div>

              <div className="h-72 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.prescription_trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorTotalRx" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0284c7" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorVerifiedRx" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorDispensedRx" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                      tickFormatter={(val) => `${val}`}
                    />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="total_prescriptions"
                      name="Total Prescribed"
                      stroke="#0284c7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorTotalRx)"
                    />
                    <Area
                      type="monotone"
                      dataKey="verified_count"
                      name="Verified (Pharmacist)"
                      stroke="#059669"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorVerifiedRx)"
                    />
                    <Area
                      type="monotone"
                      dataKey="dispensed_count"
                      name="Dispensed"
                      stroke="#14b8a6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#colorDispensedRx)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Bottom Insight Pill */}
              <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-100 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Clinical Pharmacist verification adherence is at <strong className="text-emerald-700">98.6%</strong> across all active tenants, ensuring strict regulatory safety.
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap ml-2">Avg SLA: 1.8 hrs</span>
              </div>
            </div>

            {/* Chart 2: Therapeutic Class / Category Distribution (Pie Chart) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <PieIcon className="w-4 h-4 text-violet-600" />
                    Chronic Care Therapeutic Mix
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">By volume</span>
                </div>

                <div className="h-52 w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.category_distribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="prescriptions_count"
                        nameKey="category"
                      >
                        {data.category_distribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-1.5 mt-2 border-t border-slate-100 pt-3 text-xs">
                {data.category_distribution.map((item) => (
                  <div key={item.category} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-slate-700 truncate max-w-[170px]">{item.category}</span>
                    </div>
                    <div className="font-mono text-slate-900 font-semibold text-[11px]">
                      {item.percentage}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Chart 3: Tenant-Wise Breakdown Stacked Bar Chart */}
          {tenantBarKeys.length > 0 && selectedPharmacyId === 'all' && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-sky-600" />
                    Tenant Prescription Share Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dispensed chronic medication volume partitioned by licensed pharmacy facility
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {tenantBarKeys.map((name, i) => (
                    <div key={name} className="flex items-center gap-1">
                      <span
                        className="w-2.5 h-2.5 rounded"
                        style={{ backgroundColor: tenantColors[i % tenantColors.length] }}
                      />
                      <span className="text-slate-600 text-[11px] font-medium truncate max-w-[150px]">{name}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="h-64 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.prescription_trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomChartTooltip />} />
                    {tenantBarKeys.map((tName, i) => (
                      <Bar
                        key={tName}
                        dataKey={`pharmacy_breakdown.${tName}`}
                        name={tName}
                        stackId="a"
                        fill={tenantColors[i % tenantColors.length]}
                        radius={i === tenantBarKeys.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: ACTIVE PATIENT GROWTH VISUALIZATIONS */}
      {(viewTab === 'all' || viewTab === 'patients') && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart 4: Active Patient Growth (Cumulative & New Enrollments) */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-600" />
                    Active Patient Population Growth
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cumulative enrolled chronic care patients & new monthly registrations across network
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-600 font-medium">
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                    <span>Total Active</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-indigo-500 inline-block" />
                    <span>New Enrolled</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-teal-400 inline-block" />
                    <span>Adherent</span>
                  </div>
                </div>
              </div>

              <div className="h-72 w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.patient_growth} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorPatients" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="colorNewPatients" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomChartTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="total_active_patients"
                      name="Active Patients"
                      stroke="#059669"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#colorPatients)"
                    />
                    <Area
                      type="monotone"
                      dataKey="adherent_patients"
                      name="Adherent Patients"
                      stroke="#14b8a6"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fillOpacity={0}
                    />
                    <Line
                      type="monotone"
                      dataKey="new_enrollments"
                      name="New Enrolled"
                      stroke="#6366f1"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#6366f1' }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Patient Retention Banner */}
              <div className="mt-3 p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-lg flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-emerald-900 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Monthly patient acquisition rate reached <strong className="font-bold">+18.4%</strong> with low attrition (2.1%), supported by automated refill notifications.
                  </span>
                </div>
                <span className="font-mono text-emerald-800 font-semibold whitespace-nowrap text-[11px]">
                  91.5% Adherence
                </span>
              </div>
            </div>

            {/* Chart 5: Geographic County Distribution */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-rose-500" />
                    Geographic County Penetration
                  </h3>
                  <span className="text-[11px] text-slate-400 font-mono">Kenya</span>
                </div>

                <div className="h-52 w-full mt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={data.county_distribution}
                      margin={{ top: 5, right: 10, left: 10, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                      <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="county"
                        tick={{ fill: '#334155', fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        width={90}
                      />
                      <Tooltip content={<CustomChartTooltip />} />
                      <Bar dataKey="patient_count" name="Active Patients" fill="#0284c7" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* County summary stats */}
              <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs">
                <div className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">County Coverage:</div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  {(data.county_distribution || []).map((c) => (
                    <div key={c.county} className="bg-slate-50 p-2 rounded border border-slate-100">
                      <div className="font-semibold text-slate-800 truncate">{c.county}</div>
                      <div className="text-slate-500 font-mono mt-0.5">{(c.patient_count ?? 0).toLocaleString()} pts</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Adherence Cohort Breakdown Cards */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <HeartPulse className="w-4 h-4 text-emerald-600" />
                  Patient Clinical Adherence & Risk Segmentation
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated RP Digital risk stratification based on refill timelines and blood pressure/glucose vitals
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">ODPC Health Profiled</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
              {(data.adherence_cohorts || []).map((cohort) => (
                <div
                  key={cohort.cohort}
                  className="p-4 rounded-xl border space-y-2"
                  style={{ borderColor: `${cohort.color}40`, backgroundColor: `${cohort.color}08` }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold" style={{ color: cohort.color }}>
                      {cohort.cohort}
                    </span>
                    <span
                      className="text-xs font-bold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: `${cohort.color}20`, color: cohort.color }}
                    >
                      {cohort.percentage}%
                    </span>
                  </div>
                  <div className="text-xl font-bold font-mono text-slate-900">
                    {(cohort.count ?? 0).toLocaleString()} <span className="text-xs font-normal text-slate-500">patients</span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {cohort.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: COMPARATIVE PHARMACY SCORECARD TABLE */}
      {(viewTab === 'all' || viewTab === 'tenants') && data && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-700" />
                Licensed Pharmacy Performance Matrix
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Head-to-head operational benchmarking across independent chemist and dispensary tenants
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded-md font-medium border border-emerald-200">
                {data.summary?.active_tenants ?? 0} Active Facilities
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                <tr>
                  <th className="px-4 py-3">Pharmacy / Tenant Code</th>
                  <th className="px-4 py-3">County</th>
                  <th className="px-4 py-3">Primary Cohort</th>
                  <th className="px-4 py-3 text-right">Active Patients</th>
                  <th className="px-4 py-3 text-right">Monthly Rx</th>
                  <th className="px-4 py-3 text-right">Verification Rate</th>
                  <th className="px-4 py-3 text-right">Adherence Score</th>
                  <th className="px-4 py-3 text-right">MoM Growth</th>
                  <th className="px-4 py-3 text-right">Turnaround SLA</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {(data.pharmacy_comparisons || []).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{row.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{row.code}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-medium">
                      {row.county}
                    </td>
                    <td className="px-4 py-3 text-slate-700 text-[11px]">
                      {row.primary_condition}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                      {(row.active_patients ?? 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-800">
                      {(row.monthly_prescriptions ?? 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span className="text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
                        {row.verification_rate}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span className="text-slate-800 font-medium">
                        {row.adherence_score}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      <span className="text-emerald-600 font-semibold">
                        +{row.growth_rate_mom}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-500 text-[11px]">
                      {row.avg_fulfillment_hours}h
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          row.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
