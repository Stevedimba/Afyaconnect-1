import React, { useState } from 'react';
import {
  AlertTriangle,
  X,
  Zap,
  ArrowRight,
  CheckCircle2,
  TrendingUp,
  Users,
  Building,
  HeartPulse,
  MessageSquare,
  Phone,
  Sparkles,
  ShieldAlert,
  ChevronRight,
  Clock,
  Layers,
} from 'lucide-react';
import { PharmacyQuotaStatus, SubscriptionTier } from '../../types';
import { api } from '../../services/api';

interface QuotaExceededNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotaStatus: PharmacyQuotaStatus | null;
  pharmacyId?: string;
  onPlanUpgraded?: (newPlan: SubscriptionTier) => void;
  onOpenComparison?: () => void;
  triggeredAction?: string; // e.g. "Add New Staff Member", "Register Patient", etc.
}

export const QuotaExceededNotificationModal: React.FC<QuotaExceededNotificationModalProps> = ({
  isOpen,
  onClose,
  quotaStatus,
  pharmacyId,
  onPlanUpgraded,
  onOpenComparison,
  triggeredAction,
}) => {
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [upgradeSuccess, setUpgradeSuccess] = useState(false);

  if (!isOpen || !quotaStatus) return null;

  const currentPlan = quotaStatus.current_plan;
  const currentPkg = quotaStatus.current_package;
  const recommended = quotaStatus.recommended_upgrade;
  const targetPlan = recommended.target_plan;
  const targetPkg = recommended.target_package;

  const exceeded = quotaStatus.exceeded_metrics || [];
  const warnings = quotaStatus.warning_metrics || [];

  const getMetricIcon = (metric: string) => {
    switch (metric) {
      case 'staff_users':
        return <Users className="w-4 h-4" />;
      case 'patient_records':
        return <HeartPulse className="w-4 h-4" />;
      case 'branches':
        return <Building className="w-4 h-4" />;
      case 'sms':
        return <MessageSquare className="w-4 h-4" />;
      case 'whatsapp':
        return <MessageSquare className="w-4 h-4 text-emerald-500" />;
      case 'voice':
        return <Phone className="w-4 h-4" />;
      default:
        return <AlertTriangle className="w-4 h-4" />;
    }
  };

  const handleInstantUpgrade = async () => {
    try {
      setUpgrading(true);
      setUpgradeError(null);
      const effectivePharmacyId = pharmacyId || quotaStatus.pharmacy_id;

      await api.changePharmacyPlan(
        effectivePharmacyId,
        targetPlan,
        `Self-service administrative quota upgrade from ${currentPlan.toUpperCase()} to ${targetPlan.toUpperCase()}`
      );

      setUpgradeSuccess(true);
      if (onPlanUpgraded) {
        onPlanUpgraded(targetPlan);
      }
      setTimeout(() => {
        setUpgradeSuccess(false);
        onClose();
      }, 1800);
    } catch (err: any) {
      setUpgradeError(err.message || 'Upgrade request failed. Please check network connectivity.');
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl border border-rose-200 shadow-2xl max-w-xl w-full overflow-hidden text-slate-800 my-8">
        
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-rose-950 via-slate-900 to-rose-900 text-white p-5 sm:p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/40">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              Quota Cap Exceeded
            </span>
            <span className="text-xs text-slate-300">
              Facility: <strong className="text-white">{quotaStatus.pharmacy_name}</strong>
            </span>
          </div>

          <h2 className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-2">
            <span>Operational Package Capacity Limit Reached</span>
          </h2>

          <p className="text-xs text-rose-100/80 mt-1 leading-relaxed">
            {triggeredAction ? (
              <span>
                Your attempt to <strong className="text-white underline decoration-rose-400">{triggeredAction}</strong> was halted because your facility has reached its subscription ceiling.
              </span>
            ) : (
              <span>
                Your facility has exceeded the provisioned operational quotas for your current plan (<strong className="text-white uppercase font-mono">{currentPlan}</strong>).
              </span>
            )}
          </p>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 text-xs">
          
          {/* Exceeded & Warning Metrics Display */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Quota Usage Breakdown
              </span>
              <span className="text-[11px] text-slate-500 font-mono">
                Current Tier: <strong className="text-slate-800 uppercase font-bold">{currentPlan}</strong> (KES {currentPkg?.monthly_price_kes?.toLocaleString() || 1500}/mo)
              </span>
            </div>

            <div className="space-y-2">
              {exceeded.map((item, idx) => (
                <div
                  key={`exc-${idx}`}
                  className="p-3 rounded-xl border border-rose-200 bg-rose-50/70 text-slate-900 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-xs text-rose-950">
                      <span className="p-1 rounded-md bg-rose-200/80 text-rose-800">
                        {getMetricIcon(item.metric)}
                      </span>
                      <span>{item.label}</span>
                    </div>
                    <div className="text-right">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-600 text-white uppercase tracking-wider">
                        100% Capped ({item.current} / {item.limit})
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-rose-200 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-rose-600 h-full rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(item.pct, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] text-rose-800 font-medium">
                    <span>Active Usage: <strong>{item.current}</strong></span>
                    <span>Max Tier Cap: <strong>{item.limit}</strong></span>
                    <span className="font-bold text-rose-700">Overage: +{Math.max(0, item.current - item.limit)}</span>
                  </div>
                </div>
              ))}

              {warnings.map((item, idx) => (
                <div
                  key={`warn-${idx}`}
                  className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/70 text-slate-900 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-semibold text-xs text-amber-950">
                      <span className="p-1 rounded bg-amber-200 text-amber-800">
                        {getMetricIcon(item.metric)}
                      </span>
                      <span>{item.label}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500 text-white">
                      {Math.round(item.pct)}% Used ({item.current}/{item.limit})
                    </span>
                  </div>
                  <div className="w-full bg-amber-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-600 h-full rounded-full"
                      style={{ width: `${Math.min(item.pct, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Upgrade Advisory Card */}
          <div className="p-4 rounded-xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-teal-50 space-y-3 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-emerald-800 font-black text-xs uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{recommended.advice_title}</span>
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed font-normal">
                  {recommended.advice_message}
                </p>
              </div>

              <div className="shrink-0 text-right bg-emerald-100/80 px-2.5 py-1.5 rounded-lg border border-emerald-300">
                <div className="text-[10px] uppercase font-bold text-emerald-800">New Monthly Fee</div>
                <div className="text-sm font-black text-emerald-950 font-mono">
                  KES {targetPkg?.monthly_price_kes?.toLocaleString() || (targetPlan === 'standard' ? '3,500' : '7,500')}
                </div>
                <div className="text-[9px] text-emerald-700 font-medium">Billed monthly</div>
              </div>
            </div>

            {/* Highlights of Next Tier */}
            <div className="space-y-1.5 pt-1 border-t border-emerald-200/60">
              <span className="font-bold text-slate-900 text-[11px] block">
                Immediate capacity advantages on {targetPlan.toUpperCase()}:
              </span>
              <div className="grid grid-cols-1 gap-1 text-[11px] text-slate-700">
                {recommended.highlights.map((highlight, hIdx) => (
                  <div key={hIdx} className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{highlight}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {upgradeError && (
            <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{upgradeError}</span>
            </div>
          )}

          {upgradeSuccess && (
            <div className="p-3 bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-xl text-xs flex items-center gap-2 font-bold animate-pulse">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>Plan successfully upgraded to AfyaCare {targetPlan.toUpperCase()}! Quotas refreshed.</span>
            </div>
          )}

          {/* Action Triggers */}
          <div className="space-y-2 pt-1">
            <button
              onClick={handleInstantUpgrade}
              disabled={upgrading || upgradeSuccess}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 min-h-[46px]"
            >
              <Zap className="w-4 h-4 fill-white" />
              <span>
                {upgrading
                  ? 'Provisioning Higher Quotas...'
                  : `Upgrade to AfyaCare ${targetPlan.toUpperCase()} Immediately (KES ${(targetPkg?.monthly_price_kes || (targetPlan === 'standard' ? 3500 : 7500)).toLocaleString()}/mo)`}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="grid grid-cols-2 gap-2">
              {onOpenComparison && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenComparison();
                  }}
                  className="py-2.5 px-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs min-h-[42px]"
                >
                  <Layers className="w-3.5 h-3.5 text-slate-500" />
                  <span>Compare All Plans</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium rounded-xl text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer min-h-[42px]"
              >
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                <span>Remind Me Later</span>
              </button>
            </div>
          </div>

          <div className="text-[10px] text-center text-slate-400">
            Administrative action · Instant quota expansion without data loss · PBB compliant
          </div>
        </div>
      </div>
    </div>
  );
};
