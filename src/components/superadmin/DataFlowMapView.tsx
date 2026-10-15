import React, { useState, useEffect } from 'react';
import {
  Share2,
  Lock,
  ArrowRight,
  ShieldCheck,
  FileText,
  Globe,
  Database,
  CheckCircle2,
  AlertTriangle,
  Radio,
  RefreshCw,
  Search,
} from 'lucide-react';
import { DataFlowMapItem } from '../../types';
import { api } from '../../services/api';

export const DataFlowMapView: React.FC = () => {
  const [items, setItems] = useState<DataFlowMapItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    loadFlowMap();
  }, []);

  const loadFlowMap = async () => {
    try {
      setLoading(true);
      const data = await api.getDataFlowMap();
      setItems(data);
    } catch (err) {
      console.error('Failed to load data flow map', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = items.filter((item) =>
    item.data_category.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.source_system.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.destination_system.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.purpose.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Share2 className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold tracking-tight">
              Patient Health Data Flow Map & Statutory Cross-Border Registry
            </h2>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            End-to-end data trajectory mapping between AfyaCare, RP Digital Telephony, Meta WABA, Safaricom Daraja, PPB & DHA KDOD under Kenya DPA 2019.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase font-semibold">
            Cross-Border: 0% (Strictly Sovereign Kenya)
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="px-5 pt-2">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search flow map by data category, source, destination..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-900"
          />
        </div>
      </div>

      {/* Flow Cards */}
      <div className="p-5 space-y-3">
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Mapping health telemetry data flows...</div>
        ) : filteredItems.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">No data flows found matching search query.</div>
        ) : (
          filteredItems.map((flow) => (
            <div
              key={flow.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-white hover:border-slate-300 transition-all space-y-3"
            >
              {/* Trajectory Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2 flex-wrap font-mono text-xs">
                  <span className="font-bold text-slate-900 bg-white px-2.5 py-1 rounded border border-slate-200 shadow-2xs">
                    {flow.source_system}
                  </span>
                  <span className="text-emerald-600 font-bold">➔</span>
                  <span className="font-bold text-emerald-900 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 shadow-2xs">
                    {flow.destination_system}
                  </span>
                  <span className="text-[10px] uppercase font-bold text-slate-400 font-sans">
                    ({flow.direction})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      flow.integration_status === 'active'
                        ? 'bg-emerald-100 text-emerald-800'
                        : flow.integration_status === 'sandboxed'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {flow.integration_status}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                    Sovereign Kenya
                  </span>
                </div>
              </div>

              {/* Data Category & Purpose */}
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {flow.data_category}
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  <strong>Clinical & Operational Purpose:</strong> {flow.purpose}
                </p>
              </div>

              {/* Legal Basis & Encryption Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">ODPC Legal Basis</span>
                  <span className="font-medium text-slate-800">{flow.legal_basis_odpc}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Consent Requirement</span>
                  <span className="font-medium text-purple-700 font-mono capitalize">{flow.consent_requirement.replace('_', ' ')}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">In Transit</span>
                  <span className="font-mono text-emerald-700 font-semibold">{flow.encryption_in_transit}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">At Rest</span>
                  <span className="font-mono text-emerald-700 font-semibold">{flow.encryption_at_rest}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
