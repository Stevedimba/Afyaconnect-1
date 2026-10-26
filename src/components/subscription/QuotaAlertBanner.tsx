import React from 'react';
import { AlertTriangle, ArrowRight, ShieldAlert, Sparkles, Zap } from 'lucide-react';
import { PharmacyQuotaStatus } from '../../types';

interface QuotaAlertBannerProps {
  quotaStatus: PharmacyQuotaStatus | null;
  onOpenModal: () => void;
  onOpenComparison?: () => void;
}

export const QuotaAlertBanner: React.FC<QuotaAlertBannerProps> = ({
  quotaStatus,
  onOpenModal,
  onOpenComparison,
}) => {
  if (!quotaStatus || (!quotaStatus.has_exceeded_quota && !quotaStatus.has_warning)) {
    return null;
  }

  const isExceeded = quotaStatus.has_exceeded_quota;
  const exceededList = quotaStatus.exceeded_metrics || [];
  const currentPlan = quotaStatus.current_plan;
  const targetPlan = quotaStatus.recommended_upgrade?.target_plan || 'standard';

  const summaryText = isExceeded
    ? `${exceededList.map((m) => `${m.label} (${m.current}/${m.limit})`).join(', ')} reached ceiling.`
    : `${quotaStatus.warning_metrics?.length || 0} quotas approaching package limit (>80%).`;

  return (
    <div
      className={`w-full mb-4 px-4 py-3 rounded-xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs transition-all ${
        isExceeded
          ? 'bg-rose-50 border-rose-300 text-rose-950'
          : 'bg-amber-50 border-amber-300 text-amber-950'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`p-2 rounded-lg shrink-0 ${
            isExceeded ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
          }`}
        >
          {isExceeded ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-black text-xs uppercase tracking-wider">
              {isExceeded ? 'Package Quota Cap Exceeded' : 'Approaching Quota Limit'}
            </span>
            <span className="px-2 py-0.2 rounded text-[10px] font-mono font-bold uppercase bg-white/70 border border-current">
              {currentPlan}
            </span>
          </div>
          <p className="text-xs text-slate-700 mt-0.5">
            <strong className="text-slate-900">{summaryText}</strong> Upgrade to{' '}
            <strong className="text-emerald-700 uppercase font-bold">{targetPlan}</strong> to lift limits and unlock advanced features.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
        <button
          onClick={onOpenModal}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors ${
            isExceeded
              ? 'bg-rose-600 hover:bg-rose-700 text-white'
              : 'bg-amber-600 hover:bg-amber-700 text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Review Quotas & Upgrade</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
