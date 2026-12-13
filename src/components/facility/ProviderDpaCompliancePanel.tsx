import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Download,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Lock,
} from 'lucide-react';
import {
  ProviderDPAAgreement,
  SubProcessorRecord,
  UserSession,
} from '../../types';
import { api, getSession } from '../../services/api';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface ProviderDpaCompliancePanelProps {
  facilityId: string;
  facilityName?: string;
  currentUser?: UserSession;
  onUpdated?: () => void;
}

export const ProviderDpaCompliancePanel: React.FC<ProviderDpaCompliancePanelProps> = ({
  facilityId,
  facilityName,
  currentUser: propUser,
  onUpdated,
}) => {
  const currentUser = propUser || getSession();
  const dpaHook = useCreateForm<'legal_name' | 'rep_name' | 'rep_designation' | 'signature' | 'clauses_ack'>();
  const [loading, setLoading] = useState(true);
  const [dpa, setDpa] = useState<ProviderDPAAgreement | null>(null);
  const [clauses, setClauses] = useState<Array<{ number: string; title: string; content: string }>>([]);
  const [subProcessors, setSubProcessors] = useState<SubProcessorRecord[]>([]);
  const [showClauses, setShowClauses] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Acceptance form
  const [legalName, setLegalName] = useState(facilityName || '');
  const [kraPin, setKraPin] = useState('');
  const [odpcReg, setOdpcReg] = useState('');
  const [repName, setRepName] = useState(currentUser?.name || '');
  const [repDesignation, setRepDesignation] = useState('Authorised Facility Officer / Director');
  const [signature, setSignature] = useState('');
  const [clausesAck, setClausesAck] = useState(false);

  const loadDpa = async () => {
    if (!facilityId) return;
    setLoading(true);
    try {
      const res = await api.getFacilityDpa(facilityId);
      setDpa(res.dpa);
      setClauses(res.clauses || []);
      setSubProcessors(res.sub_processors || []);
      if (res.dpa?.provider_legal_name) setLegalName(res.dpa.provider_legal_name);
      if (res.dpa?.provider_kra_pin) setKraPin(res.dpa.provider_kra_pin);
      if (res.dpa?.provider_odpc_registration) setOdpcReg(res.dpa.provider_odpc_registration);
    } catch (err: any) {
      setFeedback({ type: 'error', message: sanitizeFriendlyErrorMessage(err?.message) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDpa();
  }, [facilityId]);

  const handleDownloadDpaPdf = async () => {
    try {
      const res = await fetch(api.getProviderDpaPdfUrl(facilityId), {
        headers: {
          'x-user-id': currentUser?.id || '',
          'x-user-role': currentUser?.role || '',
          'x-pharmacy-id': currentUser?.pharmacy_id || facilityId,
        },
      });
      if (!res.ok) throw new Error('Unable to generate Provider DPA PDF.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AfyaConnect-Provider-DPA-${dpa?.dpa_reference || facilityId}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setFeedback({ type: 'error', message: msg });
      emitAppToast(msg, 'error');
    }
  };

  const handleSignDpa = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = dpaHook.validateFields([
      { field: 'legal_name', value: legalName, required: true },
      { field: 'rep_name', value: repName, required: true },
      { field: 'rep_designation', value: repDesignation, required: true },
      { field: 'signature', value: signature, required: true },
      {
        field: 'clauses_ack',
        value: clausesAck ? 'yes' : '',
        required: true,
        requiredMessage: 'Please confirm acceptance of the Provider DPA clauses.',
      },
    ]);
    if (!ok) return;

    setFeedback(null);
    await dpaHook.runSubmit(async () => {
      const res = await api.acceptFacilityDpa(facilityId, {
        provider_legal_name: legalName.trim() || facilityName,
        provider_kra_pin: kraPin.trim() || undefined,
        provider_odpc_registration: odpcReg.trim() || undefined,
        accepted_by_name: repName.trim(),
        accepted_by_designation: repDesignation.trim(),
        electronic_signature: signature.trim(),
        clauses_acknowledged: clausesAck,
      });
      setDpa(res.dpa);
      dpaHook.resetFormState();
      setFeedback({ type: 'success', message: 'Provider Data Processing Agreement signed and activated.' });
      emitAppToast('Provider Data Processing Agreement signed and activated.', 'success');
      if (onUpdated) onUpdated();
    });
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
        Loading Provider Data Processing Agreement (DPA)...
      </div>
    );
  }

  const isActive = dpa?.status === 'active';
  const requiresExecution = !isActive;

  return (
    <div className="space-y-5 text-xs">
      {/* Status Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <ShieldCheck className={`w-5 h-5 ${isActive ? 'text-emerald-600' : 'text-amber-600'}`} />
              <h3 className="text-base font-bold text-slate-900">
                Provider Data Processing Agreement (Kenya DPA 2019)
              </h3>
            </div>
            <p className="text-slate-500 mt-1">
              Healthcare Provider: <strong>{dpa?.provider_legal_name || facilityName}</strong> (Clinical Data Controller) ·{' '}
              <strong>Klinik Telehealth Limited</strong> (Platform Data Processor for clinical records)
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={loadDpa}
              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadDpaPdf}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download DPA PDF</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg border flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {requiresExecution && (
          <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg text-amber-950 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Operational Gate Active ({dpa?.status?.toUpperCase() || 'UNSIGNED'}):</strong>{' '}
              Practitioner additions, clinical service listings, prescription quotes, and financial withdrawals require an active signed Provider DPA. Complete electronic execution below to restore full operations.
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">Agreement Status</div>
            <div className={`font-mono font-bold mt-0.5 uppercase ${isActive ? 'text-emerald-700' : 'text-rose-700'}`}>
              {dpa?.status || 'unsigned'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">Reference &amp; Version</div>
            <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
              {dpa?.dpa_reference || 'PENDING'} · v{dpa?.dpa_version || '1.0'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">Schedule 1 Version</div>
            <div className="font-mono font-bold text-slate-900 mt-0.5 tabular-nums">
              v{dpa?.sub_processor_snapshot_version || '1.0'}
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="text-[11px] text-slate-500 uppercase font-semibold">Signed Integrity Hash</div>
            <div className="font-mono text-[11px] text-slate-700 truncate mt-0.5" title={dpa?.integrity_hash}>
              {dpa?.integrity_hash ? `${dpa.integrity_hash.slice(0, 18)}...` : 'Not executed yet'}
            </div>
          </div>
        </div>

        {dpa?.accepted_at && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 flex flex-wrap items-center justify-between gap-2">
            <div>
              Executed electronically by <strong>{dpa.accepted_by_name}</strong> ({dpa.accepted_by_designation}) · Signature:{' '}
              <span className="font-mono">{dpa.electronic_signature}</span>
            </div>
            <span className="font-mono text-[11px] tabular-nums">
              {new Date(dpa.accepted_at).toLocaleString()}
            </span>
          </div>
        )}
      </div>

      {/* Electronic Signing Form (shown if not active or superseded pending reacceptance) */}
      {requiresExecution && (
        <form ref={dpaHook.formRef} onSubmit={handleSignDpa} noValidate className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h4 className="font-bold text-slate-900 text-sm pb-2 border-b border-slate-100">
            Execute Provider Data Processing Agreement
          </h4>
          <FormBannerError message={dpaHook.fieldErrors.form} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Provider Legal Business Name *</label>
              <input
                type="text"
                name="legal_name"
                value={legalName}
                onChange={(e) => {
                  dpaHook.clearFieldError('legal_name');
                  setLegalName(e.target.value);
                }}
                className={getInputErrorClass(dpaHook.fieldErrors.legal_name, 'w-full px-3 py-2 border rounded-lg')}
              />
              <FormFieldError message={dpaHook.fieldErrors.legal_name} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">KRA PIN</label>
              <input
                type="text"
                value={kraPin}
                onChange={(e) => setKraPin(e.target.value)}
                placeholder="P05..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Provider ODPC Registration No.</label>
              <input
                type="text"
                value={odpcReg}
                onChange={(e) => setOdpcReg(e.target.value)}
                placeholder="ODPC/DC/... (if issued)"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Authorised Representative Name *</label>
              <input
                type="text"
                name="rep_name"
                value={repName}
                onChange={(e) => {
                  dpaHook.clearFieldError('rep_name');
                  setRepName(e.target.value);
                }}
                className={getInputErrorClass(dpaHook.fieldErrors.rep_name, 'w-full px-3 py-2 border rounded-lg')}
              />
              <FormFieldError message={dpaHook.fieldErrors.rep_name} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Designation *</label>
              <input
                type="text"
                name="rep_designation"
                value={repDesignation}
                onChange={(e) => {
                  dpaHook.clearFieldError('rep_designation');
                  setRepDesignation(e.target.value);
                }}
                className={getInputErrorClass(dpaHook.fieldErrors.rep_designation, 'w-full px-3 py-2 border rounded-lg')}
              />
              <FormFieldError message={dpaHook.fieldErrors.rep_designation} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Electronic Signature (Full Legal Name) *</label>
              <input
                type="text"
                name="signature"
                value={signature}
                onChange={(e) => {
                  dpaHook.clearFieldError('signature');
                  setSignature(e.target.value);
                }}
                placeholder="Type full name to sign"
                className={getInputErrorClass(dpaHook.fieldErrors.signature, 'w-full px-3 py-2 border rounded-lg font-mono')}
              />
              <FormFieldError message={dpaHook.fieldErrors.signature} />
            </div>
          </div>

          <div>
            <label
              className={`flex items-start gap-2.5 p-3 border rounded-lg cursor-pointer ${
                dpaHook.fieldErrors.clauses_ack ? 'bg-rose-50 border-rose-400' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <input
                type="checkbox"
                name="clauses_ack"
                checked={clausesAck}
                onChange={(e) => {
                  dpaHook.clearFieldError('clauses_ack');
                  setClausesAck(e.target.checked);
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              <span className="leading-relaxed text-slate-700">
                I confirm that I am duly authorised by the Healthcare Provider to execute the 22-Clause <strong>AfyaConnect Provider Data Processing Agreement (v1.0)</strong> and acknowledge Schedule 1 Authorised Sub-processors on behalf of the Provider.
              </span>
            </label>
            <FormFieldError message={dpaHook.fieldErrors.clauses_ack} />
          </div>

          <div className="flex justify-end">
            <FormSubmitButton
              isSubmitting={dpaHook.isSubmitting}
              isSlow={dpaHook.isSlow}
              label="Sign & Activate Provider DPA"
              loadingLabel="Saving..."
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer"
            />
          </div>
        </form>
      )}

      {/* Expandable 22-Clause Provider DPA Reader */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowClauses((v) => !v)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
        >
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <FileText className="w-4 h-4 text-slate-600" />
            <span>Full 22-Clause Provider Data Processing Agreement ({clauses.length} Clauses)</span>
          </div>
          {showClauses ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
        </button>

        {showClauses && (
          <div className="px-5 pb-5 border-t border-slate-100 divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {clauses.map((cl) => (
              <div key={cl.number} className="py-3 space-y-1">
                <div className="font-bold text-slate-900">
                  Clause {cl.number}: {cl.title}
                </div>
                <p className="text-slate-600 leading-relaxed whitespace-pre-line">{cl.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Security Controls Verification Register */}
      {dpa?.security_controls_checklist && dpa.security_controls_checklist.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h4 className="font-bold text-slate-900 text-sm">Schedule 2 — Technical &amp; Organisational Security Controls</h4>
            <p className="text-slate-500 text-[11px] mt-0.5">
              Truthfully distinguishes verified platform technical controls from documented organisational procedures and unverified items.
            </p>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-3 py-2">Control</th>
                  <th className="px-3 py-2">Domain</th>
                  <th className="px-3 py-2">Verification Status</th>
                  <th className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dpa.security_controls_checklist.map((sc) => (
                  <tr key={sc.control_id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{sc.control_name}</td>
                    <td className="px-3 py-2 text-slate-600 capitalize">{sc.category.replace(/_/g, ' ')}</td>
                    <td className="px-3 py-2 font-mono text-[11px] font-bold uppercase">
                      <span
                        className={
                          sc.implementation_state === 'verified_technical'
                            ? 'text-emerald-700'
                            : sc.implementation_state === 'documented_organizational'
                            ? 'text-sky-700'
                            : 'text-amber-700'
                        }
                      >
                        {sc.implementation_state.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-slate-600">{sc.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live Schedule 1 Sub-Processor Register */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h4 className="font-bold text-slate-900 text-sm">
            Schedule 1 — Authorised Sub-Processor Register ({subProcessors.length})
          </h4>
          <p className="text-slate-500 text-[11px] mt-0.5">
            Active third-party integrations and sub-processors verified in the AfyaConnect codebase, with cross-border transfer mechanisms under Kenya DPA s.48.
          </p>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
              <tr>
                <th className="px-3 py-2">Vendor / System</th>
                <th className="px-3 py-2">Service Purpose</th>
                <th className="px-3 py-2">Country / Hosting</th>
                <th className="px-3 py-2">DPA / Transfer Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subProcessors.map((sp) => (
                <tr key={sp.id}>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-900">{sp.vendor_name}</div>
                    <div className="text-[11px] text-slate-500 capitalize">{sp.processing_role.replace(/_/g, ' ')}</div>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{sp.service_purpose}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-600">{sp.hosting_country_or_region}</td>
                  <td className="px-3 py-2 text-[11px]">
                    <div className="font-semibold text-slate-800 capitalize">{sp.dpa_execution_status.replace(/_/g, ' ')}</div>
                    <div className="text-slate-500">{sp.transfer_safeguard_s48}</div>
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
