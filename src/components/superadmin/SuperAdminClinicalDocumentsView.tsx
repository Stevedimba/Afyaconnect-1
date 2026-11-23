import React, { useEffect, useState } from 'react';
import {
  FileText,
  Filter,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Building2,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';

export const SuperAdminClinicalDocumentsView: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'tracking' | 'audit_logs'>('tracking');

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [practitionerId, setPractitionerId] = useState('all');
  const [facilityId, setFacilityId] = useState('all');
  const [documentType, setDocumentType] = useState('all');
  const [status, setStatus] = useState('all');
  const [destinationType, setDestinationType] = useState('all');

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getSuperAdminClinicalContinuityOverview({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        practitioner_id: practitionerId !== 'all' ? practitionerId : undefined,
        facility_id: facilityId !== 'all' ? facilityId : undefined,
        document_type: documentType !== 'all' ? documentType : undefined,
        status: status !== 'all' ? status : undefined,
        destination_type: destinationType !== 'all' ? destinationType : undefined,
      });
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Unable to load Clinical Document & Referral Management analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [dateFrom, dateTo, practitionerId, facilityId, documentType, status, destinationType]);

  const kpis = data?.kpis || {};
  const records = data?.records || [];
  const auditLogs = data?.audit_logs || [];
  const filterOptions = data?.filter_options || { practitioners: [], facilities: [] };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4" /> Kenya DPA 2019 Privacy Masking Enforced
          </div>
          <h2 className="mt-1 text-xl font-bold text-slate-900">Clinical Document & Referral Management</h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Platform-wide post-consultation prescription, laboratory, imaging & referral workflow analytics. Clinical diagnoses, medications, and raw result contents remain hidden.
          </p>
        </div>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-800">{error}</div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Documents Issued</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{kpis.total_documents_issued ?? 0}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Rx: {kpis.by_type?.medication_prescription ?? 0} · Lab: {kpis.by_type?.laboratory_request ?? 0} · Ref: {kpis.by_type?.specialist_referral ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Partner vs Offline Path</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {kpis.partner_submissions_count ?? 0} / {kpis.offline_uploads_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Partner submissions vs external uploads</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Results Review Queue</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{kpis.results_pending_review ?? 0}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Pending · Completed: {kpis.reviews_completed ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Fulfilment & Review TAT</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-800">{kpis.fulfilment_completion_rate_pct ?? 0}%</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Outstanding: {kpis.outstanding_referrals ?? 0} · Avg review: {kpis.avg_hours_to_practitioner_review ?? 0}h
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-4 lg:grid-cols-7">
        <div>
          <label className="block font-semibold text-slate-600">From Date</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600">To Date</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600">Practitioner</label>
          <select value={practitionerId} onChange={(e) => setPractitionerId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
            <option value="all">All Practitioners</option>
            {filterOptions.practitioners.map((p: any) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600">Facility</label>
          <select value={facilityId} onChange={(e) => setFacilityId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
            <option value="all">All Facilities</option>
            {filterOptions.facilities.map((f: any) => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600">Category</label>
          <select value={documentType} onChange={(e) => setDocumentType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
            <option value="all">All Categories</option>
            <option value="medication_prescription">Prescriptions</option>
            <option value="laboratory_request">Lab Requests</option>
            <option value="imaging_request">Imaging Requests</option>
            <option value="specialist_referral">Specialist Referrals</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
            <option value="all">All Statuses</option>
            <option value="Issued">Issued</option>
            <option value="Submitted to Partner Facility">Submitted to Partner</option>
            <option value="Acknowledged by Facility">Acknowledged</option>
            <option value="In Progress">In Progress</option>
            <option value="Fulfilled">Fulfilled</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600">Path</label>
          <select value={destinationType} onChange={(e) => setDestinationType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5">
            <option value="all">Partner & Offline</option>
            <option value="partner">Partner Facility Only</option>
            <option value="offline">Offline / External Only</option>
            <option value="unassigned">Direct Copy Only</option>
          </select>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setSubTab('tracking')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
            subTab === 'tracking' ? 'bg-emerald-700 text-white' : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          Workflow Tracking ({records.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit_logs')}
          className={`rounded-lg px-4 py-2 text-xs font-semibold ${
            subTab === 'audit_logs' ? 'bg-emerald-700 text-white' : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          Clinical Access Audit Logs ({auditLogs.length})
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-14 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-700" /> Loading clinical workflow oversight...
        </div>
      ) : subTab === 'tracking' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Document Ref</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Masked Patient</th>
                <th className="px-4 py-3">Practitioner / Facility</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Document Status</th>
                <th className="px-4 py-3">Results Status</th>
                <th className="px-4 py-3">Issued</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No clinical document workflows match the selected filters.
                  </td>
                </tr>
              ) : (
                records.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {r.document_reference} <span className="text-slate-400">v{r.version}</span>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-700">{r.document_type.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{r.patient_masked}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {r.practitioner_name} · <span className="text-slate-500">{r.issuing_facility_name}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {r.destination_type}
                      {r.partner_facilities?.length > 0 && (
                        <div className="text-[11px] text-slate-500">
                          {r.partner_facilities.map((pf: any) => `${pf.facility_name} (${pf.tracking_id})`).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-800">{r.status}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {r.results_status}
                      {r.escalation_flagged && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 font-bold text-red-700">
                          <AlertTriangle className="h-3 w-3" /> Escalated
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-500">{new Date(r.issued_at).toLocaleDateString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {auditLogs.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">No access audit logs recorded yet.</p>
          ) : (
            auditLogs.map((log: any) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div className="min-w-0">
                  <span className={`font-semibold ${log.outcome === 'denied' ? 'text-red-700' : 'text-emerald-800'}`}>
                    {log.action} ({log.outcome.toUpperCase()})
                  </span>
                  <span className="ml-2 text-slate-700">{log.details}</span>
                </div>
                <span className="shrink-0 tabular-nums text-slate-500">
                  {log.actor_name} ({log.actor_role}) · {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
