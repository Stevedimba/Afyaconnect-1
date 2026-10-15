import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Users,
  UserCheck,
  HeartPulse,
  Calendar,
  AlertOctagon,
  AlertTriangle,
  Radio,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../services/api';

interface PlatformHealthKPIsProps {
  onNavigateToTab?: (tabId: string) => void;
  onOpenPatientNotice?: () => void;
  onScrollToActionRequired?: () => void;
}

export const PlatformHealthKPIs: React.FC<PlatformHealthKPIsProps> = ({
  onNavigateToTab,
  onOpenPatientNotice,
  onScrollToActionRequired,
}) => {
  const [kpis, setKpis] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadKPIs();
  }, []);

  const loadKPIs = async () => {
    try {
      setLoading(true);
      const data = await api.getPlatformHealthKPIs();
      setKpis(data);
    } catch (err) {
      console.error('Failed to load KPIs', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !kpis) {
    return (
      <div className="p-4 bg-white rounded-xl border border-slate-200 text-center text-xs text-slate-500">
        Aggregating real-time platform health metrics...
      </div>
    );
  }

  const cards = [
    {
      label: 'Active Pharmacies',
      value: `${kpis.active_pharmacies} / ${kpis.total_pharmacies}`,
      sub: 'Operational Businesses',
      icon: Building2,
      color: 'text-emerald-700',
      tabId: 'tenants',
      hint: 'Click to inspect Facilities & Tenants',
    },
    {
      label: 'Physical Branches',
      value: kpis.total_branches,
      sub: 'Licensed Outlets',
      icon: MapPin,
      color: 'text-blue-700',
      tabId: 'tenants',
      hint: 'Click to inspect Branch outlets',
    },
    {
      label: 'Active Dispensary Staff',
      value: kpis.total_staff,
      sub: 'Pharmacists & Techs',
      icon: Users,
      color: 'text-purple-700',
      tabId: 'access_review',
      hint: 'Click to inspect Staff Access & MFA',
    },
    {
      label: 'Enrolled Clients',
      value: kpis.total_patients,
      sub: 'Total Client Roster',
      icon: UserCheck,
      color: 'text-slate-800',
      tabId: 'onboarding',
      hint: 'Click to view Onboarding & Rosters',
    },
    {
      label: 'Chronic Patients',
      value: kpis.chronic_patients,
      sub: 'Care Cycle Enrolled',
      icon: HeartPulse,
      color: 'text-teal-700',
      action: 'patient_notice',
      hint: 'Click to review Clinical chart policy',
    },
    {
      label: 'Refills Due (7 Days)',
      value: kpis.refills_due_7d,
      sub: 'Scheduled Dispensary',
      icon: Calendar,
      color: 'text-amber-700',
      tabId: 'subscriptions',
      hint: 'Click to view Packages & Metering',
    },
    {
      label: 'Missed Refills',
      value: kpis.missed_refills,
      sub: 'Overdue Follow-Up',
      icon: AlertTriangle,
      color: kpis.missed_refills > 0 ? 'text-rose-700 font-bold' : 'text-slate-800',
      action: 'action_required',
      hint: 'Click to view Action Required items',
    },
    {
      label: 'Open Interventions',
      value: kpis.open_interventions,
      sub: 'Action Required Items',
      icon: AlertOctagon,
      color: kpis.open_interventions > 0 ? 'text-rose-700 font-bold' : 'text-emerald-700',
      action: 'action_required',
      hint: 'Click to view Open Interventions',
    },
    {
      label: 'Comms Delivery Health',
      value: `${kpis.communications_health_score}%`,
      sub: 'RP Digital / SMS / WA',
      icon: Radio,
      color: 'text-emerald-700',
      tabId: 'communications',
      hint: 'Click to test Carrier Bouquets & Gateways',
    },
    {
      label: 'Integration Health Index',
      value: `${kpis.integration_health_score}%`,
      sub: 'Gateways Operational',
      icon: Activity,
      color: 'text-emerald-700',
      tabId: 'integrations',
      hint: 'Click to inspect Integration Health',
    },
  ];

  const handleCardClick = (card: typeof cards[0]) => {
    if (card.action === 'patient_notice') {
      if (onOpenPatientNotice) {
        onOpenPatientNotice();
      }
    } else if (card.action === 'action_required') {
      if (onScrollToActionRequired) {
        onScrollToActionRequired();
      } else if (onNavigateToTab) {
        onNavigateToTab('tenants');
      }
    } else if (card.tabId && onNavigateToTab) {
      onNavigateToTab(card.tabId);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-900 uppercase tracking-wider">
            Platform-Health Key Performance Indicators (Real-Time Aggregate)
          </span>
          <span className="text-[10px] text-slate-400 font-mono hidden sm:inline">
            (Click any metric to drill down)
          </span>
        </div>
        <button
          onClick={loadKPIs}
          className="text-slate-500 hover:text-slate-900 flex items-center gap-1 text-[11px] cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
        {cards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <button
              key={idx}
              onClick={() => handleCardClick(card)}
              title={card.hint}
              className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-500 hover:shadow-xs active:scale-[0.98] transition-all text-left cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-1 text-slate-400 group-hover:text-emerald-600 transition-colors">
                <span className="text-[10px] uppercase font-bold tracking-wider truncate">
                  {card.label}
                </span>
                <Icon className="w-3.5 h-3.5 shrink-0" />
              </div>
              <div className={`text-lg font-bold font-mono mt-1 ${card.color}`}>
                {card.value}
              </div>
              <div className="text-[10px] text-slate-500 truncate mt-0.5 group-hover:text-slate-700">
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
