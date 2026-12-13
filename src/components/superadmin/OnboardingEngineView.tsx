import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  FileCheck,
  ShieldCheck,
  Radio,
  Key,
  Award,
  ChevronDown,
  ChevronUp,
  X,
  FileText,
  UserCheck,
  ArrowRight,
} from 'lucide-react';
import { OnboardingStage } from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface OnboardingEngineViewProps {
  onRefreshParent?: () => void;
}

export const OnboardingEngineView: React.FC<OnboardingEngineViewProps> = ({ onRefreshParent }) => {
  const [stages, setStages] = useState<OnboardingStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedStage, setExpandedStage] = useState<number>(3); // Expand stage 3 by default
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    loadStages();
  }, []);

  const loadStages = async () => {
    try {
      setLoading(true);
      const data = await api.getOnboardingStages();
      setStages(data);
    } catch (err) {
      console.error('Failed to load onboarding stages', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleRequirement = async (stageNumber: number, reqId: string, currentSatisfied: boolean) => {
    try {
      setUpdating(true);
      await api.toggleOnboardingRequirement(stageNumber, reqId, !currentSatisfied);
      await loadStages();
      if (onRefreshParent) onRefreshParent();
      emitAppToast('Onboarding requirement updated.', 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleApproveStage = async (stageNumber: number) => {
    try {
      setUpdating(true);
      await api.approveOnboardingStage(stageNumber);
      await loadStages();
      if (onRefreshParent) onRefreshParent();
      emitAppToast(`Onboarding Stage ${stageNumber} approved with digital cryptographic signature.`, 'success');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setUpdating(false);
    }
  };

  const completedCount = stages.filter((s) => s.status === 'completed').length;
  const progressPercent = stages.length > 0 ? Math.round((completedCount / stages.length) * 100) : 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
      {/* Header */}
      <div className="p-5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base font-bold tracking-tight">
                Pharmacy Onboarding & Regulatory Go-Live Engine (13 Stages)
              </h2>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Active Evaluation: <strong className="text-white">Live Facility Onboarding &amp; Regulatory Checklist</strong>
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-xs font-mono text-emerald-400 font-bold">
                {completedCount} / 13 Stages Signed Off
              </div>
              <div className="text-[10px] text-slate-400">
                {progressPercent}% Complete
              </div>
            </div>
            <div className="w-24 bg-slate-800 rounded-full h-2.5 overflow-hidden border border-slate-700">
              <div
                className="bg-emerald-500 h-2.5 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stages Accordion List */}
      <div className="p-5 space-y-3">
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading onboarding engine workflow...</div>
        ) : (
          stages.map((stage) => {
            const isExpanded = expandedStage === stage.stage_number;
            const isCompleted = stage.status === 'completed';
            const isInProgress = stage.status === 'in_progress';
            const missingReqs = stage.requirements.filter((r) => !r.satisfied);

            return (
              <div
                key={stage.stage_number}
                className={`rounded-xl border transition-all ${
                  isCompleted
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : isInProgress
                    ? 'border-amber-300 bg-amber-50/20 shadow-xs'
                    : 'border-slate-200 bg-slate-50/40 opacity-75'
                }`}
              >
                {/* Stage Header */}
                <div
                  onClick={() => setExpandedStage(isExpanded ? 0 : stage.stage_number)}
                  className="p-4 flex items-center justify-between gap-3 cursor-pointer select-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                        isCompleted
                          ? 'bg-emerald-600 text-white'
                          : isInProgress
                          ? 'bg-amber-500 text-white animate-pulse'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {stage.stage_number}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          Stage {stage.stage_number}: {stage.name}
                        </h3>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                            isCompleted
                              ? 'bg-emerald-100 text-emerald-800'
                              : isInProgress
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {stage.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {stage.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {missingReqs.length > 0 && (
                      <span className="hidden sm:inline-flex text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                        {missingReqs.length} requirement pending
                      </span>
                    )}
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* Expanded Requirements Content */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-3 text-xs">
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Stage Requirements & Verification Gates
                      </div>
                      {stage.requirements.map((req) => (
                        <div
                          key={req.id}
                          className="flex items-start justify-between gap-3 p-2.5 rounded-lg border border-slate-200 bg-white"
                        >
                          <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={req.satisfied}
                              onChange={() => handleToggleRequirement(stage.stage_number, req.id, req.satisfied)}
                              disabled={updating}
                              className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <div className="text-xs">
                              <span className={`font-medium ${req.satisfied ? 'text-slate-900' : 'text-amber-900'}`}>
                                {req.label}
                              </span>
                              {req.evidence_ref && (
                                <div className="text-[10px] font-mono text-emerald-700 mt-0.5">
                                  Evidence: {req.evidence_ref}
                                </div>
                              )}
                            </div>
                          </label>

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                              req.satisfied
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {req.satisfied ? 'Satisfied' : 'Pending'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Gatekeeper Signoff Box */}
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400">Gatekeeper Execution Record</div>
                        {stage.gate_keeper_approval?.approved ? (
                          <div className="text-xs text-emerald-800 font-semibold mt-0.5 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Signed off by {stage.gate_keeper_approval.approver_name} on {new Date(stage.gate_keeper_approval.approved_at!).toLocaleDateString()}</span>
                            <span className="font-mono text-[10px] text-slate-500">({stage.gate_keeper_approval.signature_hash})</span>
                          </div>
                        ) : (
                          <div className="text-xs text-amber-700 font-medium mt-0.5">
                            Pending SuperAdmin verification of all requirements.
                          </div>
                        )}
                      </div>

                      {!stage.gate_keeper_approval?.approved && (
                        <button
                          onClick={() => handleApproveStage(stage.stage_number)}
                          disabled={updating || missingReqs.length > 0}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {stage.stage_number === 13 ? 'Sign Production Go-Live Execution' : 'Sign Off Stage'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
