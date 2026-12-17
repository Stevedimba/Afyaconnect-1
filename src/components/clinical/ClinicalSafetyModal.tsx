import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, CheckCircle2, X, Lock } from 'lucide-react';
import { UserSession } from '../../types';

export interface ClinicalAlertItem {
  id: string;
  type: 'allergy' | 'interaction' | 'duplicate_therapy' | 'contraindication' | 'refill_timing' | 'high_risk';
  severity: 'critical' | 'high' | 'moderate' | 'info';
  title: string;
  description: string;
  drug_involved: string;
  recommendation: string;
}

interface ClinicalSafetyModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: ClinicalAlertItem[];
  patientName: string;
  currentUser: UserSession;
  onConfirmOverride: (reason: string, decision: 'override_with_monitoring' | 'alternative_selected' | 'cancelled') => void;
}

export const ClinicalSafetyModal: React.FC<ClinicalSafetyModalProps> = ({
  isOpen,
  onClose,
  alerts,
  patientName,
  currentUser,
  onConfirmOverride,
}) => {
  const [decision, setDecision] = useState<'override_with_monitoring' | 'alternative_selected' | 'cancelled'>('override_with_monitoring');
  const [justificationReason, setJustificationReason] = useState('');
  const [acknowledgedRisks, setAcknowledgedRisks] = useState(false);

  if (!isOpen) return null;

  const isOverrideAllowed = justificationReason.trim().length >= 15 && acknowledgedRisks;

  const handleSubmit = () => {
    if (!isOverrideAllowed && decision !== 'cancelled') return;
    onConfirmOverride(justificationReason, decision);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/70 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full border border-rose-300 my-8 max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="bg-rose-50 border-b border-rose-200 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-rose-100 border border-rose-300 text-rose-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-rose-950">Clinical Medication Safety Alert (CDSS)</h3>
                <span className="text-[10px] font-mono uppercase bg-rose-200 text-rose-900 px-2 py-0.5 rounded font-bold">
                  Kenya PPB 2026 Mandate
                </span>
              </div>
              <p className="text-xs text-rose-800 mt-0.5">
                Target Patient: <span className="font-semibold">{patientName}</span> · Mandatory pharmacist clinical review
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-rose-500 hover:text-rose-800 p-1 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          <div className="text-xs text-slate-700 bg-amber-50 border border-amber-200 p-3 rounded-lg flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Non-Dismissible Clinical Safety Rule:</strong> In accordance with Kenya Good Pharmacy Practice (September 2026) and PPB patient safety standards, clinical alerts cannot be silently bypassed. Any override requires explicit clinical rationale and pharmacist sign-off sealed in the permanent audit trail.
            </div>
          </div>

          {/* List of Detected Alerts */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              Detected Alerts ({alerts.length})
            </div>
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-3.5 rounded-lg border text-xs space-y-1.5 ${
                  alert.severity === 'critical'
                    ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                    : 'bg-amber-50/70 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        alert.severity === 'critical' ? 'bg-rose-600' : 'bg-amber-600'
                      }`}
                    />
                    {alert.title}
                  </span>
                  <span className="text-[10px] font-mono uppercase font-semibold px-2 py-0.5 rounded bg-white/80 border border-slate-200">
                    {alert.type.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-700">{alert.description}</p>
                <div className="text-[11px] font-medium text-emerald-800 bg-emerald-50/80 p-2 rounded border border-emerald-200/80">
                  <strong>Clinical Guidance:</strong> {alert.recommendation}
                </div>
              </div>
            ))}
          </div>

          {/* Decision Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Pharmacist Clinical Decision:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label
                className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  decision === 'override_with_monitoring'
                    ? 'border-rose-600 bg-rose-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="decision"
                  value="override_with_monitoring"
                  checked={decision === 'override_with_monitoring'}
                  onChange={() => setDecision('override_with_monitoring')}
                  className="mt-0.5 text-rose-600"
                />
                <div>
                  <span className="font-medium text-slate-900 block">Override with Monitoring</span>
                  <span className="text-[10px] text-slate-500">Therapeutic benefit exceeds risk; schedule close follow-up</span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  decision === 'alternative_selected'
                    ? 'border-emerald-600 bg-emerald-50/50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="decision"
                  value="alternative_selected"
                  checked={decision === 'alternative_selected'}
                  onChange={() => setDecision('alternative_selected')}
                  className="mt-0.5 text-emerald-600"
                />
                <div>
                  <span className="font-medium text-slate-900 block">Switch to Safe Alternative</span>
                  <span className="text-[10px] text-slate-500">Select non-interacting agent</span>
                </div>
              </label>

              <label
                className={`flex items-start gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  decision === 'cancelled'
                    ? 'border-slate-600 bg-slate-100'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="decision"
                  value="cancelled"
                  checked={decision === 'cancelled'}
                  onChange={() => setDecision('cancelled')}
                  className="mt-0.5 text-slate-600"
                />
                <div>
                  <span className="font-medium text-slate-900 block">Cancel Prescription</span>
                  <span className="text-[10px] text-slate-500">Refuse dispensing due to safety contraindication</span>
                </div>
              </label>
            </div>
          </div>

          {/* Mandatory Rationale */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800">
              Mandatory Clinical Rationale & Monitoring Plan (Minimum 15 characters):
            </label>
            <textarea
              rows={3}
              value={justificationReason}
              onChange={(e) => setJustificationReason(e.target.value)}
              placeholder="e.g., Patient monitored for adverse effects. Dose adjusted. Verified no prior anaphylaxis. Will conduct 7-day vitals audit..."
              className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-1 focus:ring-rose-500 focus:border-rose-500"
            />
          </div>

          {/* Pharmacist Attestation */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <input
              type="checkbox"
              id="ack-checkbox"
              checked={acknowledgedRisks}
              onChange={(e) => setAcknowledgedRisks(e.target.checked)}
              className="rounded text-rose-600 cursor-pointer"
            />
            <label htmlFor="ack-checkbox" className="text-xs text-slate-700 cursor-pointer">
              I, <strong className="text-slate-900">{currentUser.name}</strong>, take professional pharmaceutical responsibility for this clinical decision and confirm review of patient lab parameters.
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3.5 flex items-center justify-between">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Audit record logged with timestamp & credentials</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              onClick={handleSubmit}
              disabled={!isOverrideAllowed && decision !== 'cancelled'}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Sign & Confirm Clinical Decision</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
