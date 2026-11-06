import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Building2,
  TrendingUp,
  Download,
  Printer,
  Calendar,
  Filter,
  RefreshCw,
  Search,
  DollarSign,
  AlertCircle,
  ChevronRight,
  ShieldCheck,
  Percent,
} from 'lucide-react';
import { PharmacyTenant, UserSession } from '../../types';
import { api, getSession } from '../../services/api';

interface SuperAdminTicketAnalyticsProps {
  currentUser?: UserSession;
  allPharmacies: PharmacyTenant[];
  onOpenTicketInbox?: () => void;
}

export const SuperAdminTicketAnalytics: React.FC<SuperAdminTicketAnalyticsProps> = ({
  currentUser = getSession(),
  allPharmacies,
  onOpenTicketInbox,
}) => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedPharmacy, setSelectedPharmacy] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'year' | 'all'>('month');

  useEffect(() => {
    loadStats();
  }, [selectedPharmacy, dateRange]);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await api.getPrescriptionTicketStats(selectedPharmacy === 'all' ? undefined : selectedPharmacy);
      setStats(data);
    } catch (err) {
      console.error('Failed to load ticket analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = () => {
    if (!stats?.pharmacy_comparison) return;

    const headers = ['Pharmacy Name', 'County', 'Total Tickets', 'New Awaiting', 'Quotations Sent', 'Completed Orders', 'Acceptance Rate (%)', 'Avg Response (Min)'];
    const rows = stats.pharmacy_comparison.map((p: any) => [
      `"${p.pharmacy_name}"`,
      `"${p.county}"`,
      p.total_tickets,
      p.new_tickets,
      p.quotations_sent,
      p.completed_orders,
      `${p.acceptance_rate}%`,
      p.avg_response_minutes,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r: any) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `AfyaConnect_Prescription_Tickets_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Export Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-600" />
              <span>Super Admin Prescription Ticket Surveillance &amp; SLA Reporting</span>
            </h2>
            <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
              Real-Time Feed
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Track multi-tenant prescription ticket intake, pharmacist responsiveness, customer quotation conversions, and completed fulfillments across Kenya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Pharmacy Filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedPharmacy}
              onChange={(e) => setSelectedPharmacy(e.target.value)}
              className="bg-transparent text-slate-800 text-xs font-semibold focus:outline-none cursor-pointer"
            >
              <option value="all">All Licensed Facilities ({allPharmacies.length})</option>
              {allPharmacies.map((ph) => (
                <option key={ph.id} value={ph.id}>
                  {ph.name} ({ph.county || 'Nairobi'})
                </option>
              ))}
            </select>
          </div>

          {/* Date range filter */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as any)}
              className="bg-transparent text-slate-800 text-xs font-semibold focus:outline-none cursor-pointer"
            >
              <option value="today">Today</option>
              <option value="week">Past 7 Days</option>
              <option value="month">Current Month</option>
              <option value="year">Past 1 Year</option>
              <option value="all">All Time</option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            title="Download CSV Spreadsheet"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            title="Print or Save PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF Print</span>
          </button>

          <button
            type="button"
            onClick={loadStats}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            title="Refresh analytics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI METRIC CARDS GRID (Section 8) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Received</span>
          <div className="text-xl font-mono font-extrabold text-slate-900">
            {stats?.total_tickets ?? '—'}
          </div>
          <span className="text-[9px] text-slate-400">All submissions</span>
        </div>

        <div className="bg-red-50/60 rounded-xl p-3.5 border border-red-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-red-700 uppercase tracking-wider">New &amp; Unread</span>
          <div className="text-xl font-mono font-extrabold text-red-700">
            {stats?.new_unread ?? '—'}
          </div>
          <span className="text-[9px] text-red-600 font-semibold">Immediate attention</span>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Awaiting Reply</span>
          <div className="text-xl font-mono font-extrabold text-amber-700">
            {stats?.awaiting_response ?? '—'}
          </div>
          <span className="text-[9px] text-slate-400">In review / draft</span>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Quotations Sent</span>
          <div className="text-xl font-mono font-extrabold text-sky-700">
            {stats?.quotations_submitted ?? '—'}
          </div>
          <span className="text-[9px] text-slate-400">Customer review</span>
        </div>

        <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Acceptance %</span>
          <div className="text-xl font-mono font-extrabold text-emerald-700">
            {stats ? `${stats.customer_acceptance_rate}%` : '—'}
          </div>
          <span className="text-[9px] text-emerald-600 font-semibold">Conversion rate</span>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Pending Pay</span>
          <div className="text-xl font-mono font-extrabold text-amber-700">
            {stats?.pending_payments ?? '—'}
          </div>
          <span className="text-[9px] text-slate-400">M-Pesa awaiting</span>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Completed</span>
          <div className="text-xl font-mono font-extrabold text-emerald-700">
            {stats?.completed_orders ?? '—'}
          </div>
          <span className="text-[9px] text-slate-400">Delivered / collected</span>
        </div>

        <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs space-y-1">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Avg Response</span>
          <div className="text-xl font-mono font-extrabold text-slate-800">
            {stats ? `${stats.avg_response_time_minutes}m` : '—'}
          </div>
          <span className="text-[9px] text-slate-400">SLA benchmark</span>
        </div>
      </div>

      {/* PHARMACY PERFORMANCE COMPARISON TABLE (Section 8) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Pharmacy Network Performance &amp; SLA Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Compare prescription response speed, acceptance conversions, and delivery fulfillment across licensed premises.
            </p>
          </div>

          {onOpenTicketInbox && (
            <button
              type="button"
              onClick={onOpenTicketInbox}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer flex items-center gap-1"
            >
              <span>View Individual Tickets Inbox</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold text-[10px] uppercase tracking-wider border-b border-slate-200">
                <th className="py-3 px-4">Licensed Pharmacy Facility</th>
                <th className="py-3 px-4">County / Jurisdiction</th>
                <th className="py-3 px-3 text-center">Total Tickets</th>
                <th className="py-3 px-3 text-center">New / Unread</th>
                <th className="py-3 px-3 text-center">Quotations Sent</th>
                <th className="py-3 px-3 text-center">Completed Orders</th>
                <th className="py-3 px-3 text-center">Conversion %</th>
                <th className="py-3 px-4 text-right">Avg Response SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats?.pharmacy_comparison?.map((ph: any) => (
                <tr key={ph.pharmacy_id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">{ph.pharmacy_name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">ID: {ph.pharmacy_id}</div>
                  </td>

                  <td className="py-3 px-4 text-slate-600 font-medium">
                    {ph.county}
                  </td>

                  <td className="py-3 px-3 text-center font-mono font-bold text-slate-800">
                    {ph.total_tickets}
                  </td>

                  <td className="py-3 px-3 text-center font-mono">
                    {ph.new_tickets > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[11px]">
                        {ph.new_tickets}
                      </span>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>

                  <td className="py-3 px-3 text-center font-mono font-semibold text-sky-700">
                    {ph.quotations_sent}
                  </td>

                  <td className="py-3 px-3 text-center font-mono font-bold text-emerald-700">
                    {ph.completed_orders}
                  </td>

                  <td className="py-3 px-3 text-center">
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-xs bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {ph.acceptance_rate}%
                    </span>
                  </td>

                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800">
                    ~{ph.avg_response_minutes} mins
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
