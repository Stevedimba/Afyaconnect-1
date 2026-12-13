import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Download,
  RefreshCw,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Plus,
  Building2,
  ChevronDown,
  ChevronUp,
  Edit3,
} from 'lucide-react';
import {
  DPIARecord,
  DataProcessingRoleMatrixRow,
  LegalReconciliationItem,
  OutstandingLegalDecision,
  ProviderDPAAgreement,
  SubProcessorRecord,
} from '../../types';
import { api, getSession } from '../../services/api';
import { sanitizeFriendlyErrorMessage, useCreateForm } from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

function getAuthHeaders(): Record<string, string> {
  const s = getSession();
  return s
    ? {
        Authorization: `Bearer token-${s.id}`,
        'x-user-id': s.id,
        'x-user-role': s.role,
        'x-pharmacy-id': s.pharmacy_id || 'klinik_platform',
      }
    : {};
}

async function downloadComplianceFile(url: string, fallbackName: string) {
  const res = await fetch(url, { headers: getAuthHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Download failed.');
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
}

interface OverviewProps {
  onToast: (type: 'success' | 'error', message: string) => void;
}

export const DataProtectionOverviewTab: React.FC<OverviewProps> = ({ onToast }) => {
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [overview, setOverview] = useState<{
    metrics: any;
    indicators: Array<{ key: string; label: string; state: 'GREEN' | 'AMBER' | 'RED' | 'GREY'; value: string; detail: string }>;
  } | null>(null);
  const [matrixRows, setMatrixRows] = useState<DataProcessingRoleMatrixRow[]>([]);
  const [reconciliation, setReconciliation] = useState<LegalReconciliationItem[]>([]);
  const [dpias, setDpias] = useState<DPIARecord[]>([]);
  const [decisions, setDecisions] = useState<OutstandingLegalDecision[]>([]);

  // Matrix inline editor
  const [editingRow, setEditingRow] = useState<DataProcessingRoleMatrixRow | null>(null);
  // Decision resolution note
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const matrixForm = useCreateForm<
    'controller_entity' | 'processor_entity' | 'lawful_basis_dpa2019' | 'retention_category_code'
  >();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, mat, rec, dp, dec] = await Promise.all([
        api.getComplianceDashboardOverview().catch(() => null),
        api.getResponsibilityMatrix().catch(() => null),
        api.getLegalReconciliationMatrix().catch(() => null),
        api.getComplianceDpias().catch(() => null),
        api.getOutstandingLegalDecisions().catch(() => null),
      ]);
      if (ov) setOverview({ metrics: ov.metrics, indicators: ov.indicators || [] });
      if (mat) setMatrixRows(mat.matrix || []);
      if (rec) setReconciliation(rec.matrix || []);
      if (dp) setDpias(dp.dpias || []);
      if (dec) setDecisions(dec.decisions || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveMatrixRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const ok = matrixForm.validateFields([
      { field: 'controller_entity', value: editingRow.controller_entity, required: true },
      { field: 'processor_entity', value: editingRow.processor_entity, required: true },
      { field: 'lawful_basis_dpa2019', value: editingRow.lawful_basis_dpa2019, required: true },
      { field: 'retention_category_code', value: editingRow.retention_category_code, required: true },
    ]);
    if (!ok) return;

    await matrixForm.runSubmit(async () => {
      await api.updateResponsibilityMatrixRow(editingRow.id, {
        role_classification: editingRow.role_classification,
        controller_entity: editingRow.controller_entity,
        processor_entity: editingRow.processor_entity,
        lawful_basis_dpa2019: editingRow.lawful_basis_dpa2019,
        joint_responsibility_allocation: editingRow.joint_responsibility_allocation,
        retention_category_code: editingRow.retention_category_code,
      });
      onToast('success', `Updated Data Processing Role row ${editingRow.activity_code}.`);
      setEditingRow(null);
      matrixForm.resetFormState();
      await loadAll();
    });
  };

  const handleUpdateDpiaStatus = async (dpia: DPIARecord, status: DPIARecord['status']) => {
    setSavingId(dpia.id);
    try {
      await api.updateComplianceDpia(dpia.id, { status });
      onToast('success', `DPIA ${dpia.dpia_reference} updated to ${status}.`);
      await loadAll();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  const handleResolveDecision = async (dec: OutstandingLegalDecision) => {
    setSavingId(dec.id);
    try {
      await api.updateOutstandingLegalDecision(dec.id, {
        status: dec.status === 'approved_and_resolved' ? 'pending_superadmin_approval' : 'approved_and_resolved',
        resolution_notes:
          decisionNotes[dec.id]?.trim() || dec.resolution_notes || 'Reviewed and resolved by SuperAdmin.',
      });
      onToast('success', `Updated legal decision ${dec.decision_code}.`);
      await loadAll();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  const stateColor = (state: string) => {
    if (state === 'GREEN') return 'text-emerald-700';
    if (state === 'RED') return 'text-rose-700';
    if (state === 'AMBER') return 'text-amber-700';
    return 'text-slate-600';
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Header & Exports */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Kenya Data Protection Act 2019 — Governance Overview &amp; Regulatory Readiness</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Live posture across Provider DPAs, ODPC/DPO governance, Schedule 1 Sub-processors, 24h/48h/72h Breach SLAs, Minor safeguards, and Retention holds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadComplianceFile(
                api.getComplianceDashboardPdfUrl(),
                'AfyaConnect-Compliance-Summary.pdf'
              ).catch((e) => onToast('error', sanitizeFriendlyErrorMessage(e?.message)))
            }
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Executive Summary PDF</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadComplianceFile(
                api.getComplianceDashboardExcelUrl(),
                'AfyaConnect-Compliance-Register.xls'
              ).catch((e) => onToast('error', sanitizeFriendlyErrorMessage(e?.message)))
            }
            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Register Excel (.xls)</span>
          </button>
        </div>
      </div>

      {/* 6 Status Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {(overview?.indicators || []).map((ind) => (
          <div key={ind.key} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-700">{ind.label}</span>
              <span className={`font-mono text-[11px] font-bold uppercase tabular-nums ${stateColor(ind.state)}`}>
                {ind.state}
              </span>
            </div>
            <div className="text-base font-bold text-slate-900 font-mono tabular-nums">{ind.value}</div>
            <p className="text-[11px] text-slate-500 leading-relaxed">{ind.detail}</p>
          </div>
        ))}
      </div>

      {/* Outstanding Legal Decisions Queue */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Outstanding Legal Decisions Queue ({decisions.filter((d) => d.status === 'pending_superadmin_approval').length} Pending)
            </h4>
            <p className="text-xs text-slate-500">
              Items flagged for formal Klinik Telehealth Limited / Kenyan Legal Counsel verification before production attestation.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
          {decisions.map((dec) => (
            <div key={dec.id} className="p-4 bg-white space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-slate-900">{dec.decision_code}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-slate-900">{dec.title}</span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`font-mono text-[11px] font-bold uppercase ${
                        dec.status === 'approved_and_resolved' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {dec.status === 'approved_and_resolved' ? 'Approved & Resolved' : 'Pending Sign-off'}
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">{dec.description}</p>
                  <p className="text-[11px] text-slate-500">
                    <strong className="text-slate-700">Recommended Action:</strong> {dec.recommended_action}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={decisionNotes[dec.id] ?? dec.resolution_notes ?? ''}
                  onChange={(e) => setDecisionNotes({ ...decisionNotes, [dec.id]: e.target.value })}
                  placeholder="Enter SuperAdmin / Legal Counsel resolution notes or reference..."
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                />
                <button
                  type="button"
                  disabled={savingId === dec.id}
                  onClick={() => handleResolveDecision(dec)}
                  className={`px-3.5 py-1.5 rounded-lg font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    dec.status === 'approved_and_resolved'
                      ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {dec.status === 'approved_and_resolved' ? 'Re-open Item' : 'Approve & Resolve'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Configurable Data Processing Responsibility Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Data Processing Responsibility Matrix ({matrixRows.length} Activities)
          </h4>
          <p className="text-xs text-slate-500">
            Activity-level allocation distinguishing Klinik Telehealth Limited (Controller / Processor), Healthcare Provider (Controller), and Joint Controller obligations under DPA 2019.
          </p>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
              <tr>
                <th className="px-3.5 py-2.5">Activity</th>
                <th className="px-3.5 py-2.5">Role Classification</th>
                <th className="px-3.5 py-2.5">Controller / Processor</th>
                <th className="px-3.5 py-2.5">Lawful Basis (DPA 2019)</th>
                <th className="px-3.5 py-2.5">Retention Rule</th>
                <th className="px-3.5 py-2.5 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrixRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-3.5 py-2.5">
                    <div className="font-mono text-[11px] font-bold text-slate-900">{row.activity_code}</div>
                    <div className="font-semibold text-slate-800">{row.activity_name}</div>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-700">
                    {row.role_classification.replace(/_/g, ' ')}
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-slate-600">
                    <div>C: <strong className="text-slate-800">{row.controller_entity}</strong></div>
                    <div>P: {row.processor_entity}</div>
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-slate-600 max-w-xs">{row.lawful_basis_dpa2019}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-700">{row.retention_category_code}</td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setEditingRow(row)}
                      className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editingRow && (
          <form ref={matrixForm.formRef} onSubmit={handleSaveMatrixRow} noValidate className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="font-bold text-slate-900">
              Edit Activity {editingRow.activity_code} — {editingRow.activity_name}
            </div>
            <FormBannerError message={matrixForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Role Classification</label>
                <select
                  value={editingRow.role_classification}
                  onChange={(e) => setEditingRow({ ...editingRow, role_classification: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="klinik_controller">Klinik Telehealth Limited as Data Controller</option>
                  <option value="provider_controller">Healthcare Provider as Data Controller</option>
                  <option value="klinik_processor">Klinik Telehealth Limited as Data Processor</option>
                  <option value="joint_controller">Joint Controller Arrangement</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Controller Entity</label>
                <input
                  type="text"
                  name="controller_entity"
                  value={editingRow.controller_entity}
                  onChange={(e) => {
                    setEditingRow({ ...editingRow, controller_entity: e.target.value });
                    matrixForm.clearFieldError('controller_entity');
                  }}
                  className={getInputErrorClass(
                    matrixForm.fieldErrors.controller_entity,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={matrixForm.fieldErrors.controller_entity} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Processor Entity</label>
                <input
                  type="text"
                  name="processor_entity"
                  value={editingRow.processor_entity}
                  onChange={(e) => {
                    setEditingRow({ ...editingRow, processor_entity: e.target.value });
                    matrixForm.clearFieldError('processor_entity');
                  }}
                  className={getInputErrorClass(
                    matrixForm.fieldErrors.processor_entity,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={matrixForm.fieldErrors.processor_entity} />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Lawful Basis (Kenya DPA 2019)</label>
                <input
                  type="text"
                  name="lawful_basis_dpa2019"
                  value={editingRow.lawful_basis_dpa2019}
                  onChange={(e) => {
                    setEditingRow({ ...editingRow, lawful_basis_dpa2019: e.target.value });
                    matrixForm.clearFieldError('lawful_basis_dpa2019');
                  }}
                  className={getInputErrorClass(
                    matrixForm.fieldErrors.lawful_basis_dpa2019,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={matrixForm.fieldErrors.lawful_basis_dpa2019} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Retention Category Code</label>
                <input
                  type="text"
                  name="retention_category_code"
                  value={editingRow.retention_category_code}
                  onChange={(e) => {
                    setEditingRow({ ...editingRow, retention_category_code: e.target.value });
                    matrixForm.clearFieldError('retention_category_code');
                  }}
                  className={getInputErrorClass(
                    matrixForm.fieldErrors.retention_category_code,
                    'w-full px-3 py-1.5 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={matrixForm.fieldErrors.retention_category_code} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  matrixForm.resetFormState();
                  setEditingRow(null);
                }}
                className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={matrixForm.isSubmitting}
                isSlow={matrixForm.isSlow}
                label="Save Role Mapping"
                loadingLabel="Saving..."
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
              />
            </div>
          </form>
        )}
      </div>

      {/* DPIAs & Legal Reconciliation Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-slate-900">
            Data Protection Impact Assessments ({dpias.length} DPIAs)
          </h4>
          <div className="space-y-2.5">
            {dpias.map((dpia) => (
              <div key={dpia.id} className="p-3.5 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] font-bold text-slate-900">
                      {dpia.dpia_reference} · Risk: {dpia.risk_level.toUpperCase()}
                    </div>
                    <div className="font-semibold text-slate-900">{dpia.processing_activity}</div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-bold uppercase ${
                      dpia.status === 'approved' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {dpia.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Module: {dpia.system_module} · Next Review: <span className="font-mono">{dpia.next_review_date}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingId === dpia.id}
                    onClick={() => handleUpdateDpiaStatus(dpia, 'approved')}
                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Approve DPIA
                  </button>
                  <button
                    type="button"
                    disabled={savingId === dpia.id}
                    onClick={() => handleUpdateDpiaStatus(dpia, 'requires_remediation')}
                    className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Flag Remediation
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h4 className="text-sm font-bold text-slate-900">
            Legal Document Reconciliation Matrix ({reconciliation.length} Documents)
          </h4>
          <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px] sticky top-0">
                <tr>
                  <th className="px-3 py-2">Document</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Action Taken</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reconciliation.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">{item.document_name}</div>
                      <div className="font-mono text-[10px] text-slate-500">/{item.document_slug}</div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      <span
                        className={
                          item.reconciliation_status === 'reconciled'
                            ? 'text-emerald-700 font-bold'
                            : 'text-amber-700 font-bold'
                        }
                      >
                        {item.reconciliation_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-600">{item.required_action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProviderDpasAndSubProcessorsTab: React.FC<OverviewProps> = ({ onToast }) => {
  const [loading, setLoading] = useState(true);
  const [dpas, setDpas] = useState<ProviderDPAAgreement[]>([]);
  const [subProcessors, setSubProcessors] = useState<SubProcessorRecord[]>([]);
  const [subProcVersion, setSubProcVersion] = useState('1.0');
  const [expandedDpaId, setExpandedDpaId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusReason, setStatusReason] = useState<Record<string, string>>({});

  // Add Sub-processor Form
  const [showAddSp, setShowAddSp] = useState(false);
  const [spVendor, setSpVendor] = useState('');
  const [spPurpose, setSpPurpose] = useState('');
  const [spRegion, setSpRegion] = useState('');
  const [spCrossBorder, setSpCrossBorder] = useState(true);
  const [spIdentifiable, setSpIdentifiable] = useState(false);
  const [spSafeguard, setSpSafeguard] = useState('Section 48 DPA 2019 Standard Safeguards & Encryption');
  const [spStatus, setSpStatus] = useState<SubProcessorRecord['dpa_execution_status']>('pending_dpa_execution');
  const spForm = useCreateForm<'spVendor' | 'spPurpose' | 'spRegion'>();

  const loadData = async () => {
    setLoading(true);
    try {
      const [dpaRes, spRes] = await Promise.all([
        api.getComplianceProviderDpas(),
        api.getComplianceSubProcessors(),
      ]);
      setDpas(dpaRes.dpas || []);
      setSubProcessors(spRes.sub_processors || []);
      if (spRes.version) setSubProcVersion(spRes.version);
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSetDpaStatus = async (facilityId: string, status: ProviderDPAAgreement['status']) => {
    setSavingId(facilityId);
    try {
      await api.updateComplianceProviderDpaStatus(facilityId, {
        status,
        reason: statusReason[facilityId]?.trim() || `Updated by SuperAdmin to ${status}`,
      });
      onToast('success', `Facility DPA updated to ${status}. Enforcement gate updated immediately.`);
      await loadData();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleControlState = async (
    facilityId: string,
    controlId: string,
    nextState: 'verified_technical' | 'documented_organizational' | 'unverified_pending'
  ) => {
    setSavingId(`${facilityId}:${controlId}`);
    try {
      await api.updateFacilityDpaSecurityControl(facilityId, {
        control_id: controlId,
        implementation_state: nextState,
        notes: `Reviewed in SuperAdmin DPA Register (${nextState})`,
      });
      onToast('success', `Security control ${controlId} set to ${nextState}.`);
      await loadData();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateSubProcessor = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = spForm.validateFields([
      { field: 'spVendor', value: spVendor, required: true },
      { field: 'spPurpose', value: spPurpose, required: true },
      { field: 'spRegion', value: spRegion, required: true },
    ]);
    if (!ok) return;

    await spForm.runSubmit(async () => {
      const res = await api.createComplianceSubProcessor({
        vendor_name: spVendor.trim(),
        service_purpose: spPurpose.trim(),
        hosting_country_or_region: spRegion.trim(),
        cross_border_transfer: spCrossBorder,
        identifiable_health_data_shared: spIdentifiable,
        transfer_safeguard_s48: spSafeguard.trim(),
        dpa_execution_status: spStatus,
      });
      onToast(
        'success',
        `Added sub-processor "${spVendor.trim()}". Schedule 1 bumped to v${res.propagation?.new_version || 'updated'} and active DPAs notified.`
      );
      setShowAddSp(false);
      setSpVendor('');
      setSpPurpose('');
      setSpRegion('');
      spForm.resetFormState();
      await loadData();
    });
  };

  const handleUpdateSubProcessorStatus = async (
    sp: SubProcessorRecord,
    nextStatus: SubProcessorRecord['dpa_execution_status']
  ) => {
    setSavingId(sp.id);
    try {
      await api.updateComplianceSubProcessor(sp.id, { dpa_execution_status: nextStatus });
      onToast('success', `Sub-processor "${sp.vendor_name}" status updated & active facilities notified.`);
      await loadData();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* 1. Facility Provider DPA Register */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-slate-700 shrink-0" />
              <span>Facility Provider Data Processing Agreements ({dpas.length})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Facilities with unsigned, expired, terminated, or superseded DPAs are automatically blocked (`403 PROVIDER_DPA_REQUIRED`) from adding practitioners, quoting Rx, or withdrawals.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="space-y-3">
          {dpas.map((dpa) => {
            const expanded = expandedDpaId === dpa.facility_id;
            return (
              <div key={dpa.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-slate-900">{dpa.facility_name}</span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-[11px] text-slate-600">{dpa.dpa_reference}</span>
                      <span className="text-slate-300">·</span>
                      <span
                        className={`font-mono text-[11px] font-bold uppercase ${
                          dpa.status === 'active'
                            ? 'text-emerald-700'
                            : dpa.status === 'unsigned' || dpa.status === 'superseded_pending_reacceptance'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {dpa.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Version: v{dpa.dpa_version} · Schedule 1: v{dpa.sub_processor_snapshot_version}
                      {dpa.accepted_by_name ? ` · Signed by ${dpa.accepted_by_name}` : ' · Not yet signed'}
                      {dpa.integrity_hash ? ` · SHA-256: ${dpa.integrity_hash.slice(0, 12)}` : ''}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        downloadComplianceFile(
                          api.getProviderDpaPdfUrl(dpa.facility_id),
                          `${dpa.dpa_reference}.pdf`
                        ).catch((e) => onToast('error', sanitizeFriendlyErrorMessage(e?.message)))
                      }
                      className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Signed DPA PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedDpaId(expanded ? null : dpa.facility_id)}
                      className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>{expanded ? 'Hide Controls' : 'Manage Status & Security'}</span>
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="pt-3 border-t border-slate-200 space-y-4">
                    <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                      <input
                        type="text"
                        value={statusReason[dpa.facility_id] || ''}
                        onChange={(e) =>
                          setStatusReason({ ...statusReason, [dpa.facility_id]: e.target.value })
                        }
                        placeholder="Compliance reason for status change (e.g. Annual DPA renewal due)..."
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={savingId === dpa.facility_id}
                          onClick={() => handleSetDpaStatus(dpa.facility_id, 'active')}
                          className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Set Active
                        </button>
                        <button
                          type="button"
                          disabled={savingId === dpa.facility_id}
                          onClick={() => handleSetDpaStatus(dpa.facility_id, 'expired')}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Mark Expired
                        </button>
                        <button
                          type="button"
                          disabled={savingId === dpa.facility_id}
                          onClick={() => handleSetDpaStatus(dpa.facility_id, 'terminated')}
                          className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Terminate DPA
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
                          <tr>
                            <th className="px-3 py-2">Schedule 2 Control</th>
                            <th className="px-3 py-2">Verification State</th>
                            <th className="px-3 py-2 text-right">Update Classification</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(dpa.security_controls_checklist || []).map((ctrl) => (
                            <tr key={ctrl.control_id}>
                              <td className="px-3 py-2">
                                <div className="font-semibold text-slate-900">{ctrl.control_name}</div>
                                <div className="text-[11px] text-slate-500">{ctrl.notes}</div>
                              </td>
                              <td className="px-3 py-2 font-mono text-[11px] font-bold">
                                <span
                                  className={
                                    ctrl.implementation_state === 'verified_technical'
                                      ? 'text-emerald-700'
                                      : ctrl.implementation_state === 'documented_organizational'
                                      ? 'text-sky-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  {ctrl.implementation_state}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                <select
                                  value={ctrl.implementation_state}
                                  disabled={savingId === `${dpa.facility_id}:${ctrl.control_id}`}
                                  onChange={(e) =>
                                    handleToggleControlState(
                                      dpa.facility_id,
                                      ctrl.control_id,
                                      e.target.value as any
                                    )
                                  }
                                  className="px-2 py-1 border border-slate-300 rounded-lg bg-white text-[11px]"
                                >
                                  <option value="verified_technical">verified_technical</option>
                                  <option value="documented_organizational">documented_organizational</option>
                                  <option value="unverified_pending">unverified_pending</option>
                                </select>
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
          })}
        </div>
      </div>

      {/* 2. Dynamic Schedule 1 Sub-processor Register */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Dynamic Schedule 1 Sub-processor Register (v{subProcVersion})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Truthful register of configured platform vendors, hosting jurisdictions, DPA execution status, and Section 48 cross-border safeguards. Adding or modifying entries notifies all active Provider DPAs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddSp(!showAddSp)}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Sub-processor</span>
          </button>
        </div>

        {showAddSp && (
          <form ref={spForm.formRef} onSubmit={handleCreateSubProcessor} noValidate className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="font-bold text-slate-900">Register New Schedule 1 Sub-processor</div>
            <FormBannerError message={spForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vendor Legal / Service Name *</label>
                <input
                  type="text"
                  name="spVendor"
                  value={spVendor}
                  onChange={(e) => {
                    setSpVendor(e.target.value);
                    spForm.clearFieldError('spVendor');
                  }}
                  placeholder="e.g. Safaricom Daraja Gateway"
                  className={getInputErrorClass(
                    spForm.fieldErrors.spVendor,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={spForm.fieldErrors.spVendor} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Processing Purpose *</label>
                <input
                  type="text"
                  name="spPurpose"
                  value={spPurpose}
                  onChange={(e) => {
                    setSpPurpose(e.target.value);
                    spForm.clearFieldError('spPurpose');
                  }}
                  placeholder="e.g. M-Pesa STK Push Settlement"
                  className={getInputErrorClass(
                    spForm.fieldErrors.spPurpose,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={spForm.fieldErrors.spPurpose} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hosting Country / Region *</label>
                <input
                  type="text"
                  name="spRegion"
                  value={spRegion}
                  onChange={(e) => {
                    setSpRegion(e.target.value);
                    spForm.clearFieldError('spRegion');
                  }}
                  placeholder="e.g. Republic of Kenya / EU"
                  className={getInputErrorClass(
                    spForm.fieldErrors.spRegion,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={spForm.fieldErrors.spRegion} />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Section 48 Transfer Safeguard</label>
                <input
                  type="text"
                  value={spSafeguard}
                  onChange={(e) => setSpSafeguard(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">DPA Execution Status</label>
                <select
                  value={spStatus}
                  onChange={(e) => setSpStatus(e.target.value as any)}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="pending_dpa_execution">Pending DPA Execution</option>
                  <option value="cross_border_safeguard_pending">Cross-Border Safeguard Pending</option>
                  <option value="verified_dpa_executed">Verified DPA Executed</option>
                  <option value="internal_platform_runtime">Internal Platform Runtime</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={spCrossBorder}
                  onChange={(e) => setSpCrossBorder(e.target.checked)}
                />
                <span>Involves Cross-Border Data Transfer (s.48)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={spIdentifiable}
                  onChange={(e) => setSpIdentifiable(e.target.checked)}
                />
                <span>Identifiable Health Data Shared</span>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  spForm.resetFormState();
                  setShowAddSp(false);
                }}
                className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={spForm.isSubmitting}
                isSlow={spForm.isSlow}
                label="Save & Notify Active DPAs"
                loadingLabel="Saving..."
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
              />
            </div>
          </form>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
              <tr>
                <th className="px-3.5 py-2.5">Vendor &amp; Purpose</th>
                <th className="px-3.5 py-2.5">Region &amp; Transfer</th>
                <th className="px-3.5 py-2.5">Section 48 Safeguard</th>
                <th className="px-3.5 py-2.5">DPA Status</th>
                <th className="px-3.5 py-2.5 text-right">Update Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subProcessors.map((sp) => (
                <tr key={sp.id} className="hover:bg-slate-50">
                  <td className="px-3.5 py-2.5">
                    <div className="font-bold text-slate-900">{sp.vendor_name}</div>
                    <div className="text-[11px] text-slate-600">{sp.service_purpose}</div>
                    <div className="text-[10px] text-slate-400">
                      Identifiable Health Data: {sp.identifiable_health_data_shared ? 'Yes' : 'No / Minimised'}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px]">
                    <div className="font-medium text-slate-800">{sp.hosting_country_or_region}</div>
                    <div className="text-slate-500">
                      {sp.cross_border_transfer ? 'Cross-Border (s.48 applies)' : 'Local / In-Runtime'}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-slate-600 max-w-xs">{sp.transfer_safeguard_s48}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] font-bold">
                    <span
                      className={
                        sp.dpa_execution_status === 'verified_dpa_executed'
                          ? 'text-emerald-700'
                          : sp.dpa_execution_status === 'internal_platform_runtime'
                          ? 'text-slate-700'
                          : 'text-amber-700'
                      }
                    >
                      {sp.dpa_execution_status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <select
                      value={sp.dpa_execution_status}
                      disabled={savingId === sp.id}
                      onChange={(e) => handleUpdateSubProcessorStatus(sp, e.target.value as any)}
                      className="px-2 py-1 border border-slate-300 rounded-lg bg-white text-[11px]"
                    >
                      <option value="verified_dpa_executed">verified_dpa_executed</option>
                      <option value="pending_dpa_execution">pending_dpa_execution</option>
                      <option value="cross_border_safeguard_pending">cross_border_safeguard_pending</option>
                      <option value="internal_platform_runtime">internal_platform_runtime</option>
                    </select>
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
