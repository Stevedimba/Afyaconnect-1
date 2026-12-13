import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  Clock,
  Download,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Unlock,
  UserCheck,
} from 'lucide-react';
import {
  DataBreachIncident,
  DataRetentionPolicyRule,
  DeletionCertificationRecord,
  LegalHoldRecord,
  MinorGuardianConsentRecord,
  PharmacyTenant,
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

async function downloadCompliancePdf(url: string, fallbackName: string) {
  const res = await fetch(url, { headers: getAuthHeaders() });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'PDF download failed.');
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

interface TabProps {
  onToast: (type: 'success' | 'error', message: string) => void;
}

export const MinorSafeguardingReviewPanel: React.FC<TabProps> = ({ onToast }) => {
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<MinorGuardianConsentRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadMinors = async () => {
    setLoading(true);
    try {
      const res = await api.getComplianceMinorConsents();
      setRecords(res.minor_consents || []);
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMinors();
  }, []);

  const handleReview = async (
    id: string,
    decision: 'approved_after_review' | 'declined' | 'withdrawn'
  ) => {
    setSavingId(id);
    try {
      await api.reviewMinorGuardianConsent(id, {
        consent_status: decision,
        review_notes: notes[id]?.trim() || `Adjudicated as ${decision} by DPO/Compliance`,
      });
      onToast('success', `Minor safeguarding consent updated to ${decision}.`);
      await loadMinors();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Minor (&lt; 18) Safeguarding &amp; Guardian Review Queue ({records.length})</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Kenya DPA 2019 Section 33 guardian consent verification. All minor records are automatically excluded from corporate client reporting.
          </p>
        </div>
        <button
          type="button"
          onClick={loadMinors}
          disabled={loading}
          className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {records.length === 0 ? (
        <div className="p-6 text-center text-slate-400 border border-slate-200 rounded-xl">
          No minor/guardian consent records captured yet.
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div key={rec.id} className="p-4 border border-slate-200 rounded-xl space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-slate-900">{rec.minor_reference_code}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-slate-900">
                      {rec.minor_name} (Age {rec.minor_age_years})
                    </span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`font-mono text-[11px] font-bold uppercase ${
                        rec.consent_status === 'approved_after_review' ||
                        rec.consent_status === 'granted_by_guardian'
                          ? 'text-emerald-700'
                          : rec.consent_status === 'pending_clinical_legal_review'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {rec.consent_status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    Guardian: <strong>{rec.guardian_name}</strong> ({rec.guardian_relationship}) ·{' '}
                    <span className="font-mono">{rec.guardian_phone}</span> · Context: {rec.service_context} · Corporate Reporting:{' '}
                    <strong className="text-emerald-700">Excluded</strong>
                  </div>
                  {rec.clinical_legal_review_reason && (
                    <div className="text-[11px] text-amber-800 mt-1">
                      Escalation Reason: {rec.clinical_legal_review_reason}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={notes[rec.id] ?? rec.review_notes ?? ''}
                  onChange={(e) => setNotes({ ...notes, [rec.id]: e.target.value })}
                  placeholder="Clinical / Legal safeguarding review notes..."
                  className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                />
                <div className="flex flex-wrap gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={savingId === rec.id}
                    onClick={() => handleReview(rec.id, 'approved_after_review')}
                    className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Approve After Review
                  </button>
                  <button
                    type="button"
                    disabled={savingId === rec.id}
                    onClick={() => handleReview(rec.id, 'declined')}
                    className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Decline
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const RetentionHoldsAndCertificatesPanel: React.FC<TabProps> = ({ onToast }) => {
  const [loading, setLoading] = useState(true);
  const [rules, setRules] = useState<DataRetentionPolicyRule[]>([]);
  const [holds, setHolds] = useState<LegalHoldRecord[]>([]);
  const [certs, setCerts] = useState<DeletionCertificationRecord[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Edit retention rule
  const [editingRule, setEditingRule] = useState<DataRetentionPolicyRule | null>(null);

  // Place legal hold
  const [holdCategory, setHoldCategory] = useState('CAT-02-CLINICAL-EHR');
  const [holdRecordType, setHoldRecordType] = useState('clinical_note');
  const [holdRecordId, setHoldRecordId] = useState('');
  const [holdSubjectId, setHoldSubjectId] = useState('');
  const [holdReason, setHoldReason] = useState('');
  const [holdCaseRef, setHoldCaseRef] = useState('');

  // Execute record disposal
  const [delCategory, setDelCategory] = useState('CAT-02-CLINICAL-EHR');
  const [delRecordType, setDelRecordType] = useState('clinical_note');
  const [delRecordId, setDelRecordId] = useState('');
  const [delSubjectId, setDelSubjectId] = useState('');
  const [delNotes, setDelNotes] = useState('');
  const [holdConflictBanner, setHoldConflictBanner] = useState<string | null>(null);

  const ruleForm = useCreateForm<'retention_period_value' | 'backup_expiry_days' | 'statutory_basis'>();
  const holdForm = useCreateForm<'holdRecordId' | 'holdReason'>();
  const disposalForm = useCreateForm<'delRecordId'>();

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rRes, hRes, cRes] = await Promise.all([
        api.getRetentionRules(),
        api.getLegalHolds(),
        api.getDeletionCertificates(),
      ]);
      setRules(rRes.rules || []);
      setHolds(hRes.holds || []);
      setCerts(cRes.certificates || []);
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    const ok = ruleForm.validateFields([
      {
        field: 'retention_period_value',
        value: editingRule.retention_period_value,
        required: true,
        custom: (v) => (Number(v) < 1 ? 'Must be at least 1' : null),
      },
      {
        field: 'backup_expiry_days',
        value: editingRule.backup_expiry_days,
        required: true,
        custom: (v) => (Number(v) < 1 ? 'Must be at least 1 day' : null),
      },
      { field: 'statutory_basis', value: editingRule.statutory_basis, required: true },
    ]);
    if (!ok) return;

    await ruleForm.runSubmit(async () => {
      await api.updateRetentionRule(editingRule.id, {
        retention_period_value: Number(editingRule.retention_period_value),
        retention_period_unit: editingRule.retention_period_unit,
        statutory_basis: editingRule.statutory_basis,
        legal_verification_status: editingRule.legal_verification_status,
        deletion_action: editingRule.deletion_action,
        backup_expiry_days: Number(editingRule.backup_expiry_days),
      });
      onToast('success', `Updated retention rule ${editingRule.category_code}.`);
      setEditingRule(null);
      ruleForm.resetFormState();
      await loadAll();
    });
  };

  const handlePlaceHold = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = holdForm.validateFields([
      { field: 'holdRecordId', value: holdRecordId, required: true },
      { field: 'holdReason', value: holdReason, required: true },
    ]);
    if (!ok) return;

    await holdForm.runSubmit(async () => {
      await api.placeLegalHold({
        category_code: holdCategory,
        target_record_type: holdRecordType,
        target_record_id: holdRecordId.trim(),
        patient_or_facility_id: holdSubjectId.trim() || undefined,
        reason: holdReason.trim(),
        authority_or_case_ref: holdCaseRef.trim() || undefined,
      });
      onToast('success', `Legal Hold placed on ${holdRecordId.trim()}. Deletion is now blocked.`);
      setHoldRecordId('');
      setHoldSubjectId('');
      setHoldReason('');
      setHoldCaseRef('');
      holdForm.resetFormState();
      await loadAll();
    });
  };

  const handleReleaseHold = async (holdId: string) => {
    setSavingId(holdId);
    try {
      await api.releaseLegalHold(holdId, 'Released by SuperAdmin Compliance Officer');
      onToast('success', 'Legal Hold released.');
      setHoldConflictBanner(null);
      await loadAll();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  const handleExecuteDisposal = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = disposalForm.validateFields([
      { field: 'delRecordId', value: delRecordId, required: true },
    ]);
    if (!ok) return;

    setHoldConflictBanner(null);
    await disposalForm.runSubmit(
      async () => {
        const res = await api.executeRecordDeletion({
          category_code: delCategory,
          target_record_type: delRecordType,
          target_record_id: delRecordId.trim(),
          subject_id: delSubjectId.trim() || undefined,
          notes: delNotes.trim() || 'Scheduled retention disposal executed',
        });
        onToast('success', `Disposal certified: ${res.certificate?.certificate_number}`);
        setDelRecordId('');
        setDelSubjectId('');
        setDelNotes('');
        disposalForm.resetFormState();
        await loadAll();
      },
      {
        onError: (mapped) => {
          setHoldConflictBanner(mapped.message);
          disposalForm.setFieldError('form', mapped.message);
        },
      }
    );
  };

  return (
    <div className="space-y-5 text-xs">
      {/* 1. 12-Category Configurable Retention Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600 shrink-0" />
              <span>Configurable 12-Category Kenyan Statutory Retention Matrix ({rules.length} Categories)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Each data class maintains an independent retention duration, Kenyan statutory basis, legal counsel verification state, and post-expiry backup purge window.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-[11px]">
              <tr>
                <th className="px-3.5 py-2.5">Category</th>
                <th className="px-3.5 py-2.5">Controller Owner</th>
                <th className="px-3.5 py-2.5">Retention Window</th>
                <th className="px-3.5 py-2.5">Verification Status</th>
                <th className="px-3.5 py-2.5">Action / Backup Window</th>
                <th className="px-3.5 py-2.5 text-right">Configure</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-3.5 py-2.5">
                    <div className="font-mono text-[11px] font-bold text-slate-900">{r.category_code}</div>
                    <div className="font-semibold text-slate-800">{r.category_name}</div>
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-slate-600">{r.controller_owner}</td>
                  <td className="px-3.5 py-2.5 font-mono font-bold tabular-nums text-slate-900">
                    {r.retention_period_value} {r.retention_period_unit}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px]">
                    <span
                      className={
                        r.legal_verification_status === 'verified_statutory'
                          ? 'text-emerald-700 font-bold'
                          : 'text-amber-700 font-bold'
                      }
                    >
                      {r.legal_verification_status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] text-slate-600 font-mono tabular-nums">
                    <div>{r.deletion_action.replace(/_/g, ' ')}</div>
                    <div className="text-slate-400">Backup purge: {r.backup_expiry_days}d</div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setEditingRule(r)}
                      className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Edit Rule
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editingRule && (
          <form ref={ruleForm.formRef} onSubmit={handleSaveRule} noValidate className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="font-bold text-slate-900">
              Configure Retention Rule — {editingRule.category_code} ({editingRule.category_name})
            </div>
            <FormBannerError message={ruleForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Period Value</label>
                <input
                  type="number"
                  name="retention_period_value"
                  min={1}
                  value={editingRule.retention_period_value}
                  onChange={(e) => {
                    setEditingRule({ ...editingRule, retention_period_value: Number(e.target.value) });
                    ruleForm.clearFieldError('retention_period_value');
                  }}
                  className={getInputErrorClass(
                    ruleForm.fieldErrors.retention_period_value,
                    'w-full px-3 py-1.5 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={ruleForm.fieldErrors.retention_period_value} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit</label>
                <select
                  value={editingRule.retention_period_unit}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, retention_period_unit: e.target.value as any })
                  }
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="days">Days</option>
                  <option value="months">Months</option>
                  <option value="years">Years</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Legal Status</label>
                <select
                  value={editingRule.legal_verification_status}
                  onChange={(e) =>
                    setEditingRule({ ...editingRule, legal_verification_status: e.target.value as any })
                  }
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="verified_statutory">verified_statutory</option>
                  <option value="configurable_policy_pending_signoff">configurable_policy_pending_signoff</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Disposal Action</label>
                <select
                  value={editingRule.deletion_action}
                  onChange={(e) => setEditingRule({ ...editingRule, deletion_action: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="secure_erase">secure_erase</option>
                  <option value="anonymise">anonymise</option>
                  <option value="archive_locked_for_statutory_retention">archive_locked_for_statutory_retention</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Backup Expiry (Days)</label>
                <input
                  type="number"
                  name="backup_expiry_days"
                  min={1}
                  value={editingRule.backup_expiry_days}
                  onChange={(e) => {
                    setEditingRule({ ...editingRule, backup_expiry_days: Number(e.target.value) });
                    ruleForm.clearFieldError('backup_expiry_days');
                  }}
                  className={getInputErrorClass(
                    ruleForm.fieldErrors.backup_expiry_days,
                    'w-full px-3 py-1.5 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={ruleForm.fieldErrors.backup_expiry_days} />
              </div>
              <div className="sm:col-span-3 lg:col-span-5">
                <label className="block font-semibold text-slate-700 mb-1">Kenyan Statutory Basis</label>
                <input
                  type="text"
                  name="statutory_basis"
                  value={editingRule.statutory_basis}
                  onChange={(e) => {
                    setEditingRule({ ...editingRule, statutory_basis: e.target.value });
                    ruleForm.clearFieldError('statutory_basis');
                  }}
                  className={getInputErrorClass(
                    ruleForm.fieldErrors.statutory_basis,
                    'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={ruleForm.fieldErrors.statutory_basis} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  ruleForm.resetFormState();
                  setEditingRule(null);
                }}
                className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <FormSubmitButton
                isSubmitting={ruleForm.isSubmitting}
                isSlow={ruleForm.isSlow}
                label="Save Retention Rule"
                loadingLabel="Saving..."
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold"
              />
            </div>
          </form>
        )}
      </div>

      {/* 2. Legal Holds & Certified Record Disposal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Legal Holds */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Legal Holds Register ({holds.filter((h) => h.status === 'active').length} Active)</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Active Legal Holds immediately block deletion or anonymisation (`409 Conflict`) for litigation, ODPC investigations, or PPB quality holds.
            </p>
          </div>

          <form ref={holdForm.formRef} onSubmit={handlePlaceHold} noValidate className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="font-semibold text-slate-900">Place New Legal Hold</div>
            <FormBannerError message={holdForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={holdCategory}
                onChange={(e) => setHoldCategory(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                {rules.map((r) => (
                  <option key={r.id} value={r.category_code}>
                    {r.category_code}
                  </option>
                ))}
              </select>
              <div>
                <input
                  type="text"
                  name="holdRecordId"
                  value={holdRecordId}
                  onChange={(e) => {
                    setHoldRecordId(e.target.value);
                    holdForm.clearFieldError('holdRecordId');
                  }}
                  placeholder="Target Record ID * (e.g. note-123)"
                  className={getInputErrorClass(
                    holdForm.fieldErrors.holdRecordId,
                    'w-full px-2.5 py-1.5 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={holdForm.fieldErrors.holdRecordId} />
              </div>
              <input
                type="text"
                value={holdRecordType}
                onChange={(e) => setHoldRecordType(e.target.value)}
                placeholder="Record Type (e.g. clinical_note)"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
              <input
                type="text"
                value={holdSubjectId}
                onChange={(e) => setHoldSubjectId(e.target.value)}
                placeholder="Patient / Facility ID (optional)"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
              />
              <div className="sm:col-span-2">
                <input
                  type="text"
                  name="holdReason"
                  value={holdReason}
                  onChange={(e) => {
                    setHoldReason(e.target.value);
                    holdForm.clearFieldError('holdReason');
                  }}
                  placeholder="Statutory / Investigation Reason *"
                  className={getInputErrorClass(
                    holdForm.fieldErrors.holdReason,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={holdForm.fieldErrors.holdReason} />
              </div>
              <input
                type="text"
                value={holdCaseRef}
                onChange={(e) => setHoldCaseRef(e.target.value)}
                placeholder="Court / ODPC / PPB Case Reference (optional)"
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
              />
            </div>
            <FormSubmitButton
              isSubmitting={holdForm.isSubmitting}
              isSlow={holdForm.isSlow}
              label="Place Legal Hold"
              loadingLabel="Placing Hold..."
              className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold whitespace-nowrap"
            />
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {holds.length === 0 ? (
              <div className="text-center text-slate-400 py-4 border border-slate-200 rounded-lg">
                No legal holds placed.
              </div>
            ) : (
              holds.map((h) => (
                <div key={h.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-900">
                      {h.hold_reference} · {h.target_record_id}{' '}
                      <span className={h.status === 'active' ? 'text-rose-700' : 'text-emerald-700'}>
                        ({h.status.toUpperCase()})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">{h.reason}</div>
                  </div>
                  {h.status === 'active' && (
                    <button
                      type="button"
                      disabled={savingId === h.id}
                      onClick={() => handleReleaseHold(h.id)}
                      className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>Release</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Certified Disposal & Deletion Certificates */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              Record Disposal &amp; Deletion Certificates ({certs.length})
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Executes retention-compliant erasure or anonymisation and generates a tamper-evident SHA-256 certificate (`DEL-CERT-...`).
            </p>
          </div>

          {holdConflictBanner && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 text-[11px]">
              <strong>Blocked by Active Legal Hold:</strong> {holdConflictBanner}
            </div>
          )}

          <form ref={disposalForm.formRef} onSubmit={handleExecuteDisposal} noValidate className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="font-semibold text-slate-900">Execute Certified Disposal</div>
            <FormBannerError message={disposalForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={delCategory}
                onChange={(e) => setDelCategory(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                {rules.map((r) => (
                  <option key={r.id} value={r.category_code}>
                    {r.category_code}
                  </option>
                ))}
              </select>
              <div>
                <input
                  type="text"
                  name="delRecordId"
                  value={delRecordId}
                  onChange={(e) => {
                    setDelRecordId(e.target.value);
                    disposalForm.clearFieldError('delRecordId');
                  }}
                  placeholder="Target Record ID * (e.g. note-123)"
                  className={getInputErrorClass(
                    disposalForm.fieldErrors.delRecordId,
                    'w-full px-2.5 py-1.5 border rounded-lg font-mono focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={disposalForm.fieldErrors.delRecordId} />
              </div>
              <input
                type="text"
                value={delRecordType}
                onChange={(e) => setDelRecordType(e.target.value)}
                placeholder="Record Type"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
              <input
                type="text"
                value={delSubjectId}
                onChange={(e) => setDelSubjectId(e.target.value)}
                placeholder="Subject ID (optional)"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
              />
              <input
                type="text"
                value={delNotes}
                onChange={(e) => setDelNotes(e.target.value)}
                placeholder="Disposal verification notes"
                className="sm:col-span-2 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <FormSubmitButton
              isSubmitting={disposalForm.isSubmitting}
              isSlow={disposalForm.isSlow}
              label="Execute Disposal & Issue Certificate"
              loadingLabel="Processing..."
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold whitespace-nowrap"
            />
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {certs.length === 0 ? (
              <div className="text-center text-slate-400 py-4 border border-slate-200 rounded-lg">
                No deletion certificates issued yet.
              </div>
            ) : (
              certs.map((c) => (
                <div key={c.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{c.certificate_number}</div>
                    <div className="text-[11px] text-slate-600">
                      {c.action_taken.replace(/_/g, ' ')} · {c.target_record_type} ({c.target_record_id})
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Hash: {c.integrity_hash.slice(0, 16)} · Backup Purge Due: {c.backup_purge_due_at.slice(0, 10)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCompliancePdf(
                        api.getDeletionCertificatePdfUrl(c.id),
                        `${c.certificate_number}.pdf`
                      ).catch((e) => onToast('error', sanitizeFriendlyErrorMessage(e?.message)))
                    }
                    className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3 h-3" />
                    <span>PDF</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface BreachProps extends TabProps {
  pharmacies: PharmacyTenant[];
}

export const DataBreachRegisterTab: React.FC<BreachProps> = ({ pharmacies, onToast }) => {
  const [loading, setLoading] = useState(true);
  const [breaches, setBreaches] = useState<DataBreachIncident[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Report new breach
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<DataBreachIncident['breach_category']>('unauthorised_access');
  const [severity, setSeverity] = useState<DataBreachIncident['severity']>('high');
  const [controller, setController] = useState<DataBreachIncident['affected_controller']>('joint');
  const [facilityId, setFacilityId] = useState('');
  const [sensitiveHealth, setSensitiveHealth] = useState(true);
  const [minorData, setMinorData] = useState(false);

  // Per-incident inputs
  const [containmentNote, setContainmentNote] = useState<Record<string, string>>({});
  const [odpcRefInput, setOdpcRefInput] = useState<Record<string, string>>({});
  const breachForm = useCreateForm<'title' | 'description'>();

  const loadBreaches = async () => {
    setLoading(true);
    try {
      const res = await api.getDataBreaches();
      setBreaches(res.breaches || []);
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBreaches();
  }, []);

  const handleReportBreach = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = breachForm.validateFields([
      { field: 'title', value: title, required: true },
      { field: 'description', value: description, required: true },
    ]);
    if (!ok) return;

    await breachForm.runSubmit(async () => {
      const res = await api.reportDataBreach({
        title: title.trim(),
        description: description.trim(),
        breach_category: category,
        severity,
        affected_controller: controller,
        affected_facility_ids: facilityId ? [facilityId] : [],
        includes_sensitive_health_data: sensitiveHealth,
        includes_minor_data: minorData,
      });
      onToast('success', `Incident ${res.breach.incident_reference} logged with 24h / 48h / 72h statutory clocks.`);
      setShowForm(false);
      setTitle('');
      setDescription('');
      breachForm.resetFormState();
      await loadBreaches();
    });
  };

  const handleLogContainment = async (inc: DataBreachIncident) => {
    setSavingId(`${inc.id}:containment`);
    try {
      await api.updateDataBreachContainment(inc.id, {
        action: containmentNote[inc.id]?.trim() || 'Containment & root-cause triage completed.',
        next_status: 'contained',
        complete_internal_assessment: true,
      });
      onToast('success', `Containment & 24h internal assessment recorded for ${inc.incident_reference}.`);
      setContainmentNote({ ...containmentNote, [inc.id]: '' });
      await loadBreaches();
    } catch (err: any) {
      onToast('error', sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Personal Data Breach Register &amp; 24h / 48h / 72h ODPC s.43 SLA Workflow ({breaches.length})</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforces 24h Internal Triage, 48h Processor-to-Healthcare Provider Controller Notification, and 72h ODPC Section 43 Statutory Reporting.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadBreaches}
            disabled={loading}
            className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            className="px-3.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Report Data Breach</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form ref={breachForm.formRef} onSubmit={handleReportBreach} noValidate className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <span>Log Personal Data Breach Incident (Starts 24h / 48h / 72h SLAs)</span>
          </div>
          <FormBannerError message={breachForm.fieldErrors.form} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Incident Title *</label>
              <input
                type="text"
                name="title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  breachForm.clearFieldError('title');
                }}
                placeholder="e.g. Misdirected consultation summary attachment"
                className={getInputErrorClass(
                  breachForm.fieldErrors.title,
                  'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              />
              <FormFieldError message={breachForm.fieldErrors.title} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="unauthorised_access">Unauthorised Access</option>
                <option value="misdirected_clinical_record">Misdirected Clinical Record</option>
                <option value="data_exfiltration">Data Exfiltration</option>
                <option value="sub_processor_incident">Sub-processor Incident</option>
                <option value="device_loss">Device Loss</option>
                <option value="ransomware_or_integrity">Ransomware / Integrity</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Affected Controller</label>
              <select
                value={controller}
                onChange={(e) => setController(e.target.value as any)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="klinik_telehealth_limited">Klinik Telehealth Limited</option>
                <option value="healthcare_provider">Healthcare Provider</option>
                <option value="joint">Both / Joint</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Affected Facility (Optional)</label>
              <select
                value={facilityId}
                onChange={(e) => setFacilityId(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Platform-wide / None specific</option>
                {pharmacies.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Description &amp; Scope *</label>
              <textarea
                name="description"
                rows={2}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  breachForm.clearFieldError('description');
                }}
                className={getInputErrorClass(
                  breachForm.fieldErrors.description,
                  'w-full px-3 py-1.5 border rounded-lg focus:outline-none',
                  'border-slate-300 bg-white'
                )}
              />
              <FormFieldError message={breachForm.fieldErrors.description} />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={sensitiveHealth}
                onChange={(e) => setSensitiveHealth(e.target.checked)}
              />
              <span>Includes Sensitive Health Data (DPA s.44)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={minorData}
                onChange={(e) => setMinorData(e.target.checked)}
              />
              <span>Includes Minor (&lt; 18) Data</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                breachForm.resetFormState();
                setShowForm(false);
              }}
              className="px-3 py-1.5 border border-slate-300 bg-white rounded-lg font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <FormSubmitButton
              isSubmitting={breachForm.isSubmitting}
              isSlow={breachForm.isSlow}
              label="Submit Breach & Start SLAs"
              loadingLabel="Logging Breach..."
              className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold"
            />
          </div>
        </form>
      )}

      {breaches.length === 0 ? (
        <div className="p-8 text-center text-slate-500 border border-slate-200 rounded-xl">
          No personal data breach incidents logged. Automated 24h / 48h / 72h ODPC s.43 clocks are standing by.
        </div>
      ) : (
        <div className="space-y-4">
          {breaches.map((inc) => (
            <div key={inc.id} className="p-4 border border-slate-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-slate-900">{inc.incident_reference}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-slate-900">{inc.title}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-[11px] font-bold uppercase text-rose-700">
                      {inc.severity} · {inc.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-1">{inc.description}</p>
                </div>
              </div>

              {/* 3 SLA Timelines */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] font-mono tabular-nums">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 font-sans font-semibold">24h Internal Assessment SLA</div>
                  <div className="text-slate-900 font-bold mt-0.5">{inc.internal_assessment_due_at.slice(0, 16).replace('T', ' ')}</div>
                  <div className={inc.internal_assessment_completed_at ? 'text-emerald-700' : 'text-amber-700'}>
                    {inc.internal_assessment_completed_at ? `Done ${inc.internal_assessment_completed_at.slice(0, 16)}` : 'Pending triage'}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 font-sans font-semibold">48h Provider Notice SLA</div>
                  <div className="text-slate-900 font-bold mt-0.5">{inc.provider_notification_due_at.slice(0, 16).replace('T', ' ')}</div>
                  <div className={inc.provider_notified_at ? 'text-emerald-700' : 'text-amber-700'}>
                    {inc.provider_notified_at ? `Notified ${inc.provider_notified_at.slice(0, 16)}` : 'Pending provider notice'}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-slate-500 font-sans font-semibold">72h ODPC Section 43 SLA</div>
                  <div className="text-slate-900 font-bold mt-0.5">{inc.odpc_notification_due_at.slice(0, 16).replace('T', ' ')}</div>
                  <div className={inc.odpc_notified_at ? 'text-emerald-700' : 'text-rose-700'}>
                    {inc.odpc_notified_at
                      ? `Filed (${inc.odpc_reference_number})`
                      : 'Pending ODPC s.43 filing'}
                  </div>
                </div>
              </div>

              {/* Containment & Notification Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={containmentNote[inc.id] || ''}
                    onChange={(e) => setContainmentNote({ ...containmentNote, [inc.id]: e.target.value })}
                    placeholder="Enter containment / remediation action..."
                    className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={savingId === `${inc.id}:containment`}
                    onClick={() => handleLogContainment(inc)}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Log Containment (24h)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-end">
                  <button
                    type="button"
                    disabled={savingId === `${inc.id}:prov`}
                    onClick={async () => {
                      setSavingId(`${inc.id}:prov`);
                      try {
                        await api.notifyBreachProvider(inc.id, '48h Processor-to-Controller breach notice dispatched');
                        onToast('success', `48h Provider notice dispatched for ${inc.incident_reference}.`);
                        await loadBreaches();
                      } catch (err: any) {
                        onToast('error', sanitizeFriendlyErrorMessage(err?.message));
                      } finally {
                        setSavingId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Notify Provider (48h)
                  </button>

                  <input
                    type="text"
                    value={odpcRefInput[inc.id] || ''}
                    onChange={(e) => setOdpcRefInput({ ...odpcRefInput, [inc.id]: e.target.value })}
                    placeholder="ODPC Ref #"
                    className="w-28 px-2 py-1.5 border border-slate-300 rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    disabled={savingId === `${inc.id}:odpc`}
                    onClick={async () => {
                      setSavingId(`${inc.id}:odpc`);
                      try {
                        await api.notifyBreachOdpc(inc.id, odpcRefInput[inc.id]?.trim() || undefined);
                        onToast('success', `72h ODPC s.43 filing recorded for ${inc.incident_reference}.`);
                        await loadBreaches();
                      } catch (err: any) {
                        onToast('error', sanitizeFriendlyErrorMessage(err?.message));
                      } finally {
                        setSavingId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Notify ODPC (72h)
                  </button>

                  <button
                    type="button"
                    disabled={savingId === `${inc.id}:pat`}
                    onClick={async () => {
                      setSavingId(`${inc.id}:pat`);
                      try {
                        await api.notifyBreachPatients(inc.id, 'SMS + In-App Security Notice');
                        onToast('success', `Patient advisory recorded for ${inc.incident_reference}.`);
                        await loadBreaches();
                      } catch (err: any) {
                        onToast('error', sanitizeFriendlyErrorMessage(err?.message));
                      } finally {
                        setSavingId(null);
                      }
                    }}
                    className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Notify Patients
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
