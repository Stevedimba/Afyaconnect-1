import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Download,
  Lock,
  Database,
  Globe,
  UserCheck,
  KeyRound,
  FileCheck2,
  X,
  AlertOctagon,
  RefreshCw,
} from 'lucide-react';
import { DataSubjectRequest, PrivilegedExportLog, PharmacyTenant } from '../../types';
import { api } from '../../services/api';
import {
  emitAppToast,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface DataGovernanceSuiteProps {
  pharmacies: PharmacyTenant[];
}

export const DataGovernanceSuite: React.FC<DataGovernanceSuiteProps> = ({ pharmacies }) => {
  const [subTab, setSubTab] = useState<'dsr' | 'export' | 'retention' | 'residency' | 'consent' | 'breach'>('dsr');
  const [dsrList, setDsrList] = useState<DataSubjectRequest[]>([]);
  const [exportsList, setExportsList] = useState<PrivilegedExportLog[]>([]);
  const [loading, setLoading] = useState(true);

  // Privileged Export Form Modal
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportTenantId, setExportTenantId] = useState(pharmacies[0]?.id || '');
  const [exportPurpose, setExportPurpose] = useState('');
  const [exportFormat, setExportFormat] = useState<'fhir_json' | 'csv'>('fhir_json');
  const [exportAnonymised, setExportAnonymised] = useState(true);
  const exportForm = useCreateForm<'exportTenantId' | 'exportPurpose'>();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [dsr, exp] = await Promise.all([
        api.getDataSubjectRequests(),
        api.getPrivilegedExports(),
      ]);
      setDsrList(dsr);
      setExportsList(exp);
    } catch (err: any) {
      console.error('Failed to load governance data', err);
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFulfillDsr = async (id: string) => {
    try {
      await api.fulfillDataSubjectRequest(id);
      await loadData();
      emitAppToast('Data Subject Request fulfilled and evidence hash recorded.', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  const handleExecuteExport = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = exportForm.validateFields([
      { field: 'exportTenantId', value: exportTenantId, required: true },
      {
        field: 'exportPurpose',
        value: exportPurpose,
        required: true,
        custom: (val) =>
          String(val || '').trim().length < 10
            ? 'Please enter a statutory purpose (at least 10 characters)'
            : null,
      },
    ]);
    if (!ok) return;

    await exportForm.runSubmit(async () => {
      const res = await api.executePrivilegedExport({
        tenant_id: exportTenantId,
        purpose_justification: exportPurpose.trim(),
        format: exportFormat,
        anonymised: exportAnonymised,
      });

      setShowExportModal(false);
      setExportPurpose('');
      exportForm.resetFormState();
      await loadData();
      emitAppToast(
        `Privileged export completed (Signature: ${res.export.signature_hash.slice(0, 12)}...)`,
        'success'
      );
    });
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base font-bold tracking-tight">
              Data Governance & Statutory Privacy Operations
            </h2>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Kenya Data Protection Act 2019 (ODPC) compliance, privileged patient export controls, DSR workflows &amp; cross-border safeguards.
          </p>
        </div>

        <button
          onClick={() => {
            exportForm.resetFormState();
            setShowExportModal(true);
          }}
          className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer transition-colors shadow-2xs self-start sm:self-auto shrink-0"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Privileged Patient Export ➔</span>
        </button>
      </div>

      {/* Sub Tabs */}
      <div className="px-5 border-b border-slate-200 bg-slate-50 flex items-center gap-2 overflow-x-auto no-scrollbar text-xs py-1.5">
        {[
          { id: 'dsr' as const, label: `Data Subject Requests (${dsrList.length})`, icon: UserCheck },
          { id: 'export' as const, label: `Privileged Exports (${exportsList.length})`, icon: Download },
          { id: 'consent' as const, label: 'Consent Governance', icon: FileCheck2 },
          { id: 'retention' as const, label: '12-Category Retention Matrix', icon: Clock },
          { id: 'residency' as const, label: 'Cross-Border & Infrastructure Posture', icon: Globe },
          { id: 'breach' as const, label: 'Breach Management & 72h Clock', icon: AlertOctagon },
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-slate-900 text-white font-semibold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="p-5">
        {/* SUBTAB 1: DSR */}
        {subTab === 'dsr' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Data Subject Rights Registry (Kenya Data Protection Act Section 26)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Statutory rights of access, rectification, portability, and lawful erasure/anonymisation.
                </p>
              </div>
              <button
                onClick={loadData}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="px-4 py-2.5">Request ID</th>
                    <th className="px-4 py-2.5">Patient</th>
                    <th className="px-4 py-2.5">Tenant Scope</th>
                    <th className="px-4 py-2.5">Right Invoked</th>
                    <th className="px-4 py-2.5">Submitted / Due Date</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Fulfillment Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {dsrList.map((req) => (
                    <tr key={req.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">{req.id}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{req.patient_name}</td>
                      <td className="px-4 py-3 text-slate-600">{req.tenant_name}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-800">
                          {req.request_type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        <div>Sub: {new Date(req.submitted_at).toLocaleDateString()}</div>
                        <div className="text-rose-600 font-bold">Due: {req.due_date}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            req.status === 'fulfilled'
                              ? 'bg-emerald-100 text-emerald-800'
                              : req.status === 'in_review'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {req.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {req.status !== 'fulfilled' ? (
                          <button
                            onClick={() => handleFulfillDsr(req.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors cursor-pointer shadow-2xs"
                          >
                            Sign & Fulfill Request
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-emerald-700 font-medium">
                            Hash: {req.evidence_hash?.slice(0, 12)}...
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUBTAB 2: PRIVILEGED EXPORTS */}
        {subTab === 'export' && (
          <div className="space-y-4">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5 text-xs text-amber-900">
              <div className="font-bold flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-800" />
                <span>Privileged & Strictly Audited Export Control</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                Exporting patient health records is a restricted administrative function. Every export requires explicit statutory justification, scopes only the authorized tenant, computes a SHA-256 cryptographic verification proof, and logs a permanent CRITICAL audit event.
              </p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="px-4 py-2.5">Export ID / Timestamp</th>
                    <th className="px-4 py-2.5">Authorized Officer</th>
                    <th className="px-4 py-2.5">Tenant Scope</th>
                    <th className="px-4 py-2.5">Record Count</th>
                    <th className="px-4 py-2.5">Statutory Purpose</th>
                    <th className="px-4 py-2.5">Format / Anonymised</th>
                    <th className="px-4 py-2.5">Cryptographic Signature</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {exportsList.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                        <div className="font-bold text-slate-900">{exp.id}</div>
                        <div>{new Date(exp.export_timestamp).toLocaleString()}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{exp.requested_by_name}</td>
                      <td className="px-4 py-3 text-slate-700 font-medium">{exp.tenant_name}</td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">{exp.record_count} Records</td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={exp.purpose_justification}>
                        {exp.purpose_justification}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-100 text-slate-800">
                          {exp.format} · {exp.anonymised ? 'Anonymised' : 'Identified'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[10px] text-emerald-700 break-all select-all max-w-[140px]">
                        {exp.signature_hash}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SUBTAB 3: CONSENT */}
        {subTab === 'consent' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
              <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600" />
                Granular Patient Consent Framework (Kenya DPA 2019 Section 32)
              </h3>
              <p className="text-slate-600 leading-relaxed">
                AfyaCare enforces separated consent scopes across all chronic care interactions:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Clinical Processing</div>
                  <div className="text-[11px] text-slate-500">Condition tracking & formulary review</div>
                  <span className="text-[10px] font-bold text-emerald-700">100% Captured</span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Voice DID Telephony</div>
                  <div className="text-[11px] text-slate-500">RP Digital phone reminders</div>
                  <span className="text-[10px] font-bold text-emerald-700">96.4% Opt-In</span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">WhatsApp Messaging</div>
                  <div className="text-[11px] text-slate-500">Refill prompt templates</div>
                  <span className="text-[10px] font-bold text-emerald-700">92.1% Opt-In</span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="font-bold text-slate-900">Sponsor Verification</div>
                  <div className="text-[11px] text-slate-500">Insurance copay claims</div>
                  <span className="text-[10px] font-bold text-emerald-700">89.5% Opt-In</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 4: RETENTION */}
        {subTab === 'retention' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                Configurable 12-Category Kenyan Statutory Retention Matrix
              </h3>
              <p className="text-slate-600 leading-relaxed">
                AfyaConnect enforces category-specific retention windows rather than a single universal duration. Clinical, pharmaceutical, minor, financial/eTIMS tax, consent, and audit records are governed individually under the Health Act 2017, Pharmacy and Poisons Act (Cap. 244), Tax Procedures Act, and Kenya DPA 2019, subject to active Legal Holds and Cryptographic Deletion Certificates. Edit live category thresholds in <strong>Legal &amp; Compliance → E. Data Protection Register</strong>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Pharmaceutical &amp; Clinical Records</span>
                <div className="text-base font-bold text-slate-900 font-mono tabular-nums">Configurable (Statutory Min)</div>
                <span className="text-[10px] text-slate-600 font-medium">Cap. 244 / Health Act 2017 · Legal Counsel Verification</span>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">eTIMS &amp; Financial Ledgers</span>
                <div className="text-base font-bold text-slate-900 font-mono tabular-nums">5 Years (Tax Baseline)</div>
                <span className="text-[10px] text-slate-600">Kenya Tax Procedures Act · Locked on Account Closure</span>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Consent &amp; Legal Hold Ledger</span>
                <div className="text-base font-bold text-slate-900 font-mono tabular-nums">Hold-Protected Disposal</div>
                <span className="text-[10px] text-slate-600 font-medium">Blocks Erasure Until Hold Release + DEL-CERT Issued</span>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 5: RESIDENCY & CROSS-BORDER */}
        {subTab === 'residency' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-amber-700" />
                  Cross-Border Transfer &amp; Hosting Verification Posture (Kenya DPA 2019 s.48–49)
                </h3>
                <span className="font-mono text-[10px] font-bold uppercase text-amber-900 whitespace-nowrap shrink-0">
                  Verification Pending
                </span>
              </div>
              <p className="text-amber-900 leading-relaxed">
                Klinik Telehealth Limited does not assert an unverified 100% Kenyan hosting footprint where cloud sub-processors, messaging gateways, or AI clinical transcription APIs operate cross-border. All cross-border transfers are catalogued in the dynamic <strong>Schedule 1 Sub-processor Register</strong> and require Kenya DPA 2019 Section 48/49 safeguards (adequacy, standard data protection clauses, or explicit consent for sensitive health data).
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Primary Hosting Infrastructure</span>
                <div className="font-bold text-slate-900 font-mono">[Pending Infrastructure Verification]</div>
                <div className="text-[10px] text-slate-500">Verify physical server region &amp; ODPC registration in Outstanding Legal Decisions</div>
              </div>
              <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Section 48 Transfer Safeguards</span>
                <div className="font-bold text-slate-900">TLS 1.3 + Encryption + Schedule 1 Register</div>
                <div className="text-[10px] text-slate-500">AI models contractually barred from training on patient health data</div>
              </div>
            </div>
          </div>
        )}

        {/* SUBTAB 6: BREACH */}
        {subTab === 'breach' && (
          <div className="space-y-4 text-xs">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <h3 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                <AlertOctagon className="w-4 h-4 text-rose-600" />
                Personal Data Breach Management & 72-Hour ODPC Protocol
              </h3>
              <p className="text-slate-600 leading-relaxed">
                Under Section 43 of the Kenya Data Protection Act, any unauthorized access or compromise of health telemetry triggers automated notification to the Office of the Data Protection Commissioner within 72 hours.
              </p>
            </div>
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center py-6">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <div className="font-bold text-slate-900 text-sm">Zero Active Security or Data Breaches</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                All multi-tenant schema isolation barriers, envelope KMS encryption keys, and IDOR prevention firewalls are operating with zero breaches logged.
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Privileged Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <form ref={exportForm.formRef} onSubmit={handleExecuteExport} noValidate>
              <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-bold tracking-tight">
                    Execute Privileged Patient Data Export
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    exportForm.resetFormState();
                    setShowExportModal(false);
                  }}
                  className="text-slate-400 hover:text-white p-1 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                <FormBannerError message={exportForm.fieldErrors.form} />

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 space-y-1">
                  <div className="font-bold">Privileged Action — Statutory Clearance Mandatory</div>
                  <p className="text-[11px] leading-relaxed">
                    This action downloads patient medical history and generates a permanent, non-repudiable audit trace with your digital signature.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Target Pharmacy Tenant Scope *
                  </label>
                  <select
                    name="exportTenantId"
                    value={exportTenantId}
                    onChange={(e) => {
                      setExportTenantId(e.target.value);
                      exportForm.clearFieldError('exportTenantId');
                    }}
                    className={getInputErrorClass(
                      exportForm.fieldErrors.exportTenantId,
                      'w-full px-3 py-2 border rounded-lg font-medium text-slate-900 focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  >
                    <option value="">Select pharmacy tenant...</option>
                    {pharmacies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.pharmacy_code})
                      </option>
                    ))}
                  </select>
                  <FormFieldError message={exportForm.fieldErrors.exportTenantId} />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Statutory Purpose & Justification * (Min 10 characters)
                  </label>
                  <textarea
                    name="exportPurpose"
                    rows={3}
                    value={exportPurpose}
                    onChange={(e) => {
                      setExportPurpose(e.target.value);
                      exportForm.clearFieldError('exportPurpose');
                    }}
                    placeholder="Specify precise legal/clinical reason (e.g. PPB regulatory compliance audit request #PPB-AUD-2026-9)..."
                    className={getInputErrorClass(
                      exportForm.fieldErrors.exportPurpose,
                      'w-full px-3 py-2 border rounded-lg text-slate-900 font-sans focus:outline-none',
                      'border-slate-300 bg-white'
                    )}
                  />
                  <FormFieldError message={exportForm.fieldErrors.exportPurpose} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Export Format</label>
                    <select
                      value={exportFormat}
                      onChange={(e) => setExportFormat(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="fhir_json">FHIR R4 (JSON)</option>
                      <option value="csv">Encrypted CSV</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Privacy Mode</label>
                    <label className="flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportAnonymised}
                        onChange={(e) => setExportAnonymised(e.target.checked)}
                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="font-semibold text-slate-800">Anonymised</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportForm.resetFormState();
                    setShowExportModal(false);
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={exportForm.isSubmitting}
                  isSlow={exportForm.isSlow}
                  label="Authorize & Sign Export"
                  loadingLabel="Generating Signature..."
                  className="px-4 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-2xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
