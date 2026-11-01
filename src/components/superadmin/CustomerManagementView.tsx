import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  UserX,
  Phone,
  Mail,
  MapPin,
  Clock,
  HeartPulse,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { CustomerProfile, UserSession } from '../../types';
import { api } from '../../services/api';

export const CustomerManagementView: React.FC = () => {
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const data = await api.getSuperadminCustomers();
      setCustomers(data);
    } catch (err) {
      console.error('Failed to load customers for superadmin:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async (customer: CustomerProfile) => {
    const currentStatus = customer.account_status || 'active';
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      await api.updateCustomerStatus(customer.user_id, newStatus);
      setCustomers((prev) =>
        prev.map((c) => (c.user_id === customer.user_id ? { ...c, account_status: newStatus } : c))
      );
      setActionFeedback(`Account for ${customer.full_name || customer.name} is now ${newStatus.toUpperCase()}`);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err) {
      console.error('Failed to update customer status:', err);
    }
  };

  const activeCount = customers.filter((c) => (c.account_status || 'active') === 'active').length;
  const suspendedCount = customers.filter((c) => c.account_status === 'suspended').length;

  const filtered = customers.filter((c) => {
    const q = searchQuery.toLowerCase();
    const displayName = (c.full_name || c.name || '').toLowerCase();
    const cid = (c.customer_id || c.id || '').toLowerCase();
    return (
      displayName.includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      cid.includes(q) ||
      (c.county && c.county.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-600" />
            Patient &amp; Customer Account Administration
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Governance, ODPC data protection posture, metrics, and access controls for all registered AfyaConnect customers.
          </p>
        </div>

        <button
          onClick={loadCustomers}
          disabled={loading}
          className="py-2 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Records</span>
        </button>
      </div>

      {actionFeedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Customer Accounts</span>
          <div className="text-2xl font-extrabold text-slate-900">{customers.length}</div>
          <p className="text-[11px] text-slate-400">Self-registered via phone/email</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Active Verified Accounts</span>
          <div className="text-2xl font-extrabold text-emerald-600">{activeCount}</div>
          <p className="text-[11px] text-emerald-700 font-semibold">In Good Standing</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Suspended Accounts</span>
          <div className="text-2xl font-extrabold text-rose-600">{suspendedCount}</div>
          <p className="text-[11px] text-slate-400">Compliance &amp; security review</p>
        </div>
      </div>

      {/* Search Bar & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="relative w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, ID, phone, county..."
              className="w-full pl-10 pr-3.5 py-1.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-600"
            />
          </div>
          <span className="text-xs text-slate-400">{filtered.length} customers listed</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Phone (+254)</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">County / Town</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No customer accounts found matching criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const status = c.account_status || 'active';
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.customer_id || c.id}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{c.full_name || c.name}</td>
                      <td className="py-3 px-4 font-mono">{c.phone}</td>
                      <td className="py-3 px-4 text-slate-500">{c.email || '—'}</td>
                      <td className="py-3 px-4">{c.county || 'Nairobi'}, {c.town || c.town_estate || 'Westlands'}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleToggleStatus(c)}
                          className={`py-1 px-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                            status === 'active'
                              ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {status === 'active' ? 'Suspend Account' : 'Reactivate Account'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
