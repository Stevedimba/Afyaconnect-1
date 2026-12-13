import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Users,
  Building2,
  Truck,
  Stethoscope,
  RefreshCw,
  Search,
  Download,
  CheckCircle2,
  AlertTriangle,
  Clock,
  SlidersHorizontal,
  MessageSquare,
  Gift,
  FileSpreadsheet,
  ShieldCheck,
  Zap,
  Plus,
  Send,
  RotateCw,
  FileText,
} from 'lucide-react';
import {
  AuditLog,
  CommercialKpiMetric,
  CommercialKpiSnapshot,
  GrowthCommunicationLog,
  GrowthCommunicationTemplate,
  GrowthHealthWeightConfig,
  GrowthOwnerTeam,
  GrowthParticipantType,
  JourneyDefinition,
  JourneyMilestoneDefinition,
  OnboardingTask,
  ParticipantFeedback,
  ParticipantHealthScore,
  ReferralRecord,
  UnifiedParticipantCrmRecord,
} from '../../types';
import { api } from '../../services/api';
import { Participant360Drawer } from './Participant360Drawer';
import {
  emitAppToast,
  isValidEmail,
  isValidKenyanPhone,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import { FormBannerError, FormFieldError, FormSubmitButton, getInputErrorClass } from '../common/FormError';

export type GrowthSubView =
  | 'executive'
  | 'customer'
  | 'pharmacy'
  | 'courier'
  | 'hcp'
  | 'automation'
  | 'templates'
  | 'tasks'
  | 'health'
  | 'feedback'
  | 'referrals'
  | 'reports'
  | 'config'
  | 'audit';

interface GrowthSuccessCentreProps {
  activeSubView: GrowthSubView;
  onNavigateSubView: (subView: GrowthSubView) => void;
}

const OWNER_TEAMS: GrowthOwnerTeam[] = [
  'SuperAdmin',
  'Business Development',
  'Customer Success',
  'Pharmacy Operations',
  'Logistics Operations',
  'Clinical Governance',
  'Finance',
];

const NAV_ITEMS: Array<{ id: GrowthSubView; label: string }> = [
  { id: 'executive', label: 'Executive Commercial' },
  { id: 'customer', label: 'Customer Journey' },
  { id: 'pharmacy', label: 'Pharmacy Journey' },
  { id: 'courier', label: 'Courier Journey' },
  { id: 'hcp', label: 'HCP Journey' },
  { id: 'automation', label: 'Journey Automation' },
  { id: 'templates', label: 'Comms & Templates' },
  { id: 'tasks', label: 'Task Manager' },
  { id: 'health', label: 'Health Monitoring' },
  { id: 'feedback', label: 'Feedback & Complaints' },
  { id: 'referrals', label: 'Referrals' },
  { id: 'reports', label: 'Commercial Reports' },
  { id: 'config', label: 'Journey Config' },
  { id: 'audit', label: 'Audit Logs' },
];

export const GrowthSuccessCentre: React.FC<GrowthSuccessCentreProps> = ({
  activeSubView,
  onNavigateSubView,
}) => {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Overview & KPIs
  const [windowDays, setWindowDays] = useState<7 | 30 | 60 | 90>(30);
  const [kpiSnapshot, setKpiSnapshot] = useState<CommercialKpiSnapshot | null>(null);
  const [summaryCounts, setSummaryCounts] = useState<Record<string, number>>({});
  const [healthBreakdown, setHealthBreakdown] = useState<Record<string, number>>({});

  // Participants CRM
  const [participants, setParticipants] = useState<UnifiedParticipantCrmRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [bandFilter, setBandFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [drawerTarget, setDrawerTarget] = useState<{ type: GrowthParticipantType; id: string } | null>(null);

  // Operational collections
  const [definitions, setDefinitions] = useState<JourneyDefinition[]>([]);
  const [milestones, setMilestones] = useState<JourneyMilestoneDefinition[]>([]);
  const [weights, setWeights] = useState<GrowthHealthWeightConfig[]>([]);
  const [tasks, setTasks] = useState<OnboardingTask[]>([]);
  const [templates, setTemplates] = useState<GrowthCommunicationTemplate[]>([]);
  const [commLogs, setCommLogs] = useState<GrowthCommunicationLog[]>([]);
  const [healthScores, setHealthScores] = useState<ParticipantHealthScore[]>([]);
  const [feedbackList, setFeedbackList] = useState<ParticipantFeedback[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [reportsCatalog, setReportsCatalog] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Interactive form states
  const [reportFilterCounty, setReportFilterCounty] = useState('');
  const [reportFilterType, setReportFilterType] = useState('');
  const [reportPreview, setReportPreview] = useState<{ title: string; filename: string; csv: string; row_count: number } | null>(null);

  // Automation manual event trigger form
  const [evtParticipantType, setEvtParticipantType] = useState<GrowthParticipantType>('customer');
  const [evtParticipantId, setEvtParticipantId] = useState('');
  const [evtType, setEvtType] = useState('customer.day7_checkin');

  // Task creation form
  const [newTaskParticipant, setNewTaskParticipant] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskTeam, setNewTaskTeam] = useState<GrowthOwnerTeam>('Customer Success');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  // Feedback form
  const [fbTarget, setFbTarget] = useState('');
  const [fbType, setFbType] = useState<ParticipantFeedback['feedback_type']>('csat');
  const [fbRating, setFbRating] = useState(5);
  const [fbNps, setFbNps] = useState(9);
  const [fbCategory, setFbCategory] = useState('delivery_experience');
  const [fbComment, setFbComment] = useState('');

  // Referral form
  const [refSource, setRefSource] = useState('');
  const [refTargetType, setRefTargetType] = useState<GrowthParticipantType>('customer');
  const [refName, setRefName] = useState('');
  const [refContact, setRefContact] = useState('');
  const [refRewardKes, setRefRewardKes] = useState(250);

  // Template edit modal/inline state
  const [editingTemplate, setEditingTemplate] = useState<GrowthCommunicationTemplate | null>(null);
  const [configTypeFilter, setConfigTypeFilter] = useState<GrowthParticipantType>('customer');

  const taskForm = useCreateForm<'newTaskParticipant' | 'newTaskTitle'>();
  const feedbackForm = useCreateForm<'fbTarget' | 'fbComment'>();
  const referralForm = useCreateForm<'refSource' | 'refName' | 'refContact'>();

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [overviewRes, partRes] = await Promise.all([
        api.getGrowthOverview(windowDays),
        api.getGrowthParticipants(),
      ]);

      setKpiSnapshot(overviewRes.kpi_snapshot);
      setSummaryCounts(overviewRes.summary_counts);
      setHealthBreakdown(overviewRes.health_breakdown);
      setParticipants(partRes.participants);

      if (activeSubView === 'automation' || activeSubView === 'config') {
        const [defRes, wRes] = await Promise.all([
          api.getGrowthJourneyDefinitions(),
          api.getGrowthHealthWeights(),
        ]);
        setDefinitions(defRes.definitions);
        setMilestones(defRes.milestones);
        setWeights(wRes.weights);
      } else if (activeSubView === 'templates') {
        const [tplRes, logRes] = await Promise.all([
          api.getGrowthTemplates(),
          api.getGrowthCommunications(),
        ]);
        setTemplates(tplRes.templates);
        setCommLogs(logRes.logs);
      } else if (activeSubView === 'tasks') {
        const tRes = await api.getGrowthTasks();
        setTasks(tRes.tasks);
      } else if (activeSubView === 'health') {
        const hRes = await api.getGrowthHealthScores();
        setHealthScores(hRes.health_scores);
      } else if (activeSubView === 'feedback') {
        const fRes = await api.getGrowthFeedback();
        setFeedbackList(fRes.feedback);
      } else if (activeSubView === 'referrals') {
        const rRes = await api.getGrowthReferrals();
        setReferrals(rRes.referrals);
      } else if (activeSubView === 'reports') {
        const cRes = await api.getGrowthReportsCatalog();
        setReportsCatalog(cRes.reports);
      } else if (activeSubView === 'audit') {
        const aRes = await api.getGrowthAuditLogs();
        setAuditLogs(aRes.logs);
      }
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSubView, windowDays]);

  const handleSyncNow = async () => {
    try {
      setSyncing(true);
      setError(null);
      const res = await api.syncGrowthCentre();
      const msg = `Synchronized ${res.synced_count} live participant CRM records, milestones, tasks & health scores.`;
      setNotice(msg);
      emitAppToast(msg, 'success');
      await loadData();
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    } finally {
      setSyncing(false);
    }
  };

  const triggerCsvDownload = (filename: string, csv: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportReport = async (reportKey: string, previewOnly = false) => {
    try {
      const res = await api.exportGrowthReport(reportKey, {
        county: reportFilterCounty || undefined,
        participant_type: reportFilterType || undefined,
      });
      if (previewOnly) {
        setReportPreview({
          title: res.report_title,
          filename: res.filename,
          csv: res.csv,
          row_count: res.row_count,
        });
      } else {
        triggerCsvDownload(res.filename, res.csv);
        const msg = `Downloaded ${res.filename} (${res.row_count} rows).`;
        setNotice(msg);
        emitAppToast(msg, 'success');
      }
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const participantTypeForSubView: GrowthParticipantType | null =
    activeSubView === 'customer'
      ? 'customer'
      : activeSubView === 'pharmacy'
      ? 'pharmacy'
      : activeSubView === 'courier'
      ? 'courier'
      : activeSubView === 'hcp'
      ? 'healthcare_professional'
      : null;

  const filteredParticipants = participants.filter((p) => {
    if (participantTypeForSubView && p.participant_type !== participantTypeForSubView) return false;
    if (statusFilter && p.journey?.journey_status !== statusFilter) return false;
    if (bandFilter && p.health?.band !== bandFilter) return false;
    if (teamFilter && p.journey?.assigned_owner_team !== teamFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (
        !p.display_name.toLowerCase().includes(q) &&
        !p.participant_id.toLowerCase().includes(q) &&
        !p.county.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const bandStyle = (band?: string) => {
    switch (band) {
      case 'Healthy':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Watch':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'At Risk':
        return 'bg-orange-50 text-orange-800 border-orange-200';
      case 'Critical':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-700" />
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              AfyaConnect Growth &amp; Success Centre
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Unified 90-Day Acquisition, Verification, Activation, Retention &amp; Partner Success CRM across Customers, Pharmacies, Couriers &amp; Clinicians.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Zero Clinical Records Exposed</span>
          </div>
          <button
            onClick={handleSyncNow}
            disabled={syncing}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Live Records'}</span>
          </button>
        </div>
      </div>

      {/* Horizontal Module Navigation Strip */}
      <div className="border-b border-slate-200 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs py-0.5">
          {NAV_ITEMS.map((item) => {
            const active = activeSubView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigateSubView(item.id)}
                className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="font-semibold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loading && participants.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          Loading AfyaConnect Growth &amp; Success Centre telemetry...
        </div>
      ) : null}

      {/* ================================================================ */}
      {/* 1. EXECUTIVE COMMERCIAL DASHBOARD                                */}
      {/* ================================================================ */}
      {activeSubView === 'executive' && (
        <div className="space-y-6">
          {/* Top Window Selector & Cohort Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Showing verified production database KPIs for the past{' '}
              <strong className="text-slate-900">{windowDays} days</strong>. Absent denominators display{' '}
              <span className="font-mono text-slate-800">Not Available</span>.
            </div>
            <div className="inline-flex border border-slate-200 rounded-lg bg-white p-0.5 text-xs">
              {([7, 30, 60, 90] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => setWindowDays(w)}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer font-mono tabular-nums ${
                    windowDays === w ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {w}d
                </button>
              ))}
            </div>
          </div>

          {/* 4 Journey Summary Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Customers / Patients',
                count: summaryCounts.customers_count ?? 0,
                icon: Users,
                view: 'customer' as GrowthSubView,
              },
              {
                label: 'Pharmacy Merchants',
                count: summaryCounts.pharmacies_count ?? 0,
                icon: Building2,
                view: 'pharmacy' as GrowthSubView,
              },
              {
                label: 'Courier Partners',
                count: summaryCounts.couriers_count ?? 0,
                icon: Truck,
                view: 'courier' as GrowthSubView,
              },
              {
                label: 'Healthcare Professionals',
                count: summaryCounts.hcp_count ?? 0,
                icon: Stethoscope,
                view: 'hcp' as GrowthSubView,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.label}
                  onClick={() => onNavigateSubView(card.view)}
                  className="bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-slate-400 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between text-slate-500 text-xs">
                    <span>{card.label}</span>
                    <Icon className="w-4 h-4 text-slate-600" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
                    {card.count}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">Open 90-day journey CRM →</div>
                </button>
              );
            })}
          </div>

          {/* Operational Alert Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">True Activated Accounts</div>
              <div className="text-xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
                {summaryCounts.activated_total ?? 0} / {summaryCounts.total_participants ?? 0}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Watch / At Risk / Critical</div>
              <div className="text-xl font-bold text-amber-700 font-mono tabular-nums mt-1">
                {summaryCounts.at_risk_total ?? 0}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Open / Overdue Tasks</div>
              <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                {summaryCounts.open_tasks_count ?? 0}{' '}
                <span className="text-xs text-rose-700">({summaryCounts.overdue_tasks_count ?? 0} overdue)</span>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] text-slate-500">Open Service Complaints</div>
              <div className="text-xl font-bold text-rose-700 font-mono tabular-nums mt-1">
                {summaryCounts.open_complaints_count ?? 0}
              </div>
            </div>
          </div>

          {/* Health Band Distribution */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <span className="font-bold text-slate-800">Account Health Distribution:</span>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span className="text-emerald-800 font-semibold">Healthy (80-100): {healthBreakdown.Healthy ?? 0}</span>
              <span className="text-amber-800 font-semibold">Watch (60-79): {healthBreakdown.Watch ?? 0}</span>
              <span className="text-orange-800 font-semibold">At Risk (40-59): {healthBreakdown['At Risk'] ?? 0}</span>
              <span className="text-rose-800 font-semibold">Critical (0-39): {healthBreakdown.Critical ?? 0}</span>
            </div>
          </div>

          {/* 5 KPI Domain Tables with Numerator / Denominator / Source Transparency */}
          {(['customers', 'pharmacies', 'couriers', 'healthcare_professionals', 'financial'] as const).map((domain) => {
            const domainMetrics: CommercialKpiMetric[] = (kpiSnapshot?.metrics || []).filter((m) => m.domain === domain);
            const domainLabel =
              domain === 'customers'
                ? 'Customer & Patient Growth KPIs'
                : domain === 'pharmacies'
                ? 'Pharmacy Merchant Commercial KPIs'
                : domain === 'couriers'
                ? 'Courier & Fleet Logistics KPIs'
                : domain === 'healthcare_professionals'
                ? 'Healthcare Professional Utilization KPIs'
                : 'Financial & Revenue KPIs';
            return (
              <div key={domain} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">{domainLabel}</h3>
                  <span className="text-[11px] font-mono text-slate-500">Window: {windowDays}d</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Metric</th>
                        <th className="px-4 py-2.5 text-right">Value</th>
                        <th className="px-4 py-2.5 text-right">Num / Denom</th>
                        <th className="px-4 py-2.5">Definition &amp; Source Tables</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {domainMetrics.map((m) => (
                        <tr key={m.kpi_key} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{m.label}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                            {m.value_display}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                            {m.numerator ?? '—'} / {m.denominator ?? '—'}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            <div>{m.formula_definition}</div>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                              Sources: {m.source_tables.join(', ')}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================ */}
      {/* 2-5. PARTICIPANT JOURNEY CRM TABLES (CUSTOMER/PHARMACY/COURIER/HCP) */}
      {/* ================================================================ */}
      {participantTypeForSubView && (
        <div className="space-y-4">
          {/* Filter Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, ID, or county..."
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
            >
              <option value="">All Journey Statuses</option>
              <option value="not_started">Not Started</option>
              <option value="in_progress">In Progress</option>
              <option value="activated">Activated</option>
              <option value="at_risk">At Risk</option>
              <option value="completed">Completed (90d)</option>
              <option value="paused">Paused</option>
            </select>
            <select
              value={bandFilter}
              onChange={(e) => setBandFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
            >
              <option value="">All Health Bands</option>
              <option value="Healthy">Healthy (80-100)</option>
              <option value="Watch">Watch (60-79)</option>
              <option value="At Risk">At Risk (40-59)</option>
              <option value="Critical">Critical (0-39)</option>
            </select>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
            >
              <option value="">All Owner Teams</option>
              {OWNER_TEAMS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">
                {participantTypeForSubView.replace('_', ' ').toUpperCase()} 90-Day Journey Directory (
                <span className="font-mono tabular-nums">{filteredParticipants.length}</span>)
              </span>
              <span className="text-slate-500">Click any row to open 360 Commercial CRM &amp; Milestone Controls</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Participant</th>
                    <th className="px-4 py-2.5">County / Area</th>
                    <th className="px-4 py-2.5">Day / Stage</th>
                    <th className="px-4 py-2.5">Activated</th>
                    <th className="px-4 py-2.5 text-right">Health Score</th>
                    <th className="px-4 py-2.5 text-right">Completed / Total</th>
                    <th className="px-4 py-2.5">Owner Team</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredParticipants.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        No {participantTypeForSubView.replace('_', ' ')} records match current filters. Live accounts appear automatically upon registration.
                      </td>
                    </tr>
                  ) : (
                    filteredParticipants.map((p) => (
                      <tr
                        key={p.participant_id}
                        onClick={() => setDrawerTarget({ type: p.participant_type, id: p.participant_id })}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{p.display_name}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {p.participant_id} · {p.verification_status}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.county}</td>
                        <td className="px-4 py-3">
                          <div className="font-mono tabular-nums font-semibold text-slate-800">
                            Day {p.journey?.current_day ?? 0} ·{' '}
                            {p.journey?.completed_milestones_count ?? 0}/{p.journey?.total_milestones_count ?? 0}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                            {p.journey?.current_stage_key}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                              p.journey?.is_activated
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {p.journey?.is_activated ? 'Activated' : p.journey?.journey_status || 'Pending'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className={`text-[11px] font-mono font-bold tabular-nums px-2 py-0.5 rounded border ${bandStyle(p.health?.band)}`}>
                            {p.health?.score ?? '—'} · {p.health?.band}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                          {p.metrics.completed_count} / {p.metrics.orders_or_tasks_count}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {p.journey?.assigned_owner_team}
                          {p.owner?.owner_user_name && (
                            <span className="block text-[10px] text-slate-400">{p.owner.owner_user_name}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrawerTarget({ type: p.participant_type, id: p.participant_id });
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer"
                          >
                            360 View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 6. JOURNEY AUTOMATION                                            */}
      {/* ================================================================ */}
      {activeSubView === 'automation' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Zap className="w-4 h-4 text-emerald-700" />
              <span>Idempotent Lifecycle Event Trigger</span>
            </div>
            <p className="text-xs text-slate-500">
              Events are automatically emitted by Customer Registration, Order Payment, Pharmacy Approval, Courier POD, and Consultation Completion. Use this bench to fire an explicit idempotent event or test milestone transitions.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <select
                value={evtParticipantType}
                onChange={(e) => setEvtParticipantType(e.target.value as GrowthParticipantType)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg"
              >
                <option value="customer">Customer</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="courier">Courier</option>
                <option value="healthcare_professional">Healthcare Professional</option>
              </select>
              <select
                value={evtParticipantId}
                onChange={(e) => setEvtParticipantId(e.target.value)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg"
              >
                <option value="">Select participant...</option>
                {participants
                  .filter((p) => p.participant_type === evtParticipantType)
                  .map((p) => (
                    <option key={p.participant_id} value={p.participant_id}>
                      {p.display_name} ({p.participant_id})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                value={evtType}
                onChange={(e) => setEvtType(e.target.value)}
                placeholder="e.g. customer.day7_checkin"
                className="px-2.5 py-2 border border-slate-300 rounded-lg font-mono"
              />
              <button
                onClick={async () => {
                  if (!evtParticipantId || !evtType.trim()) return;
                  try {
                    const res = await api.triggerGrowthEvent({
                      event_key: `manual-${evtParticipantType}-${evtParticipantId}-${evtType}-${Date.now()}`,
                      participant_type: evtParticipantType,
                      participant_id: evtParticipantId,
                      event_type: evtType.trim(),
                    });
                    setNotice(
                      res.duplicate
                        ? 'Duplicate event ignored cleanly (idempotent).'
                        : `Event ${res.event.event_type} processed.`
                    );
                    await loadData();
                  } catch (err: any) {
                    setError(err.message);
                  }
                }}
                className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Trigger Lifecycle Event
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {definitions.map((def) => {
              const count = milestones.filter((m) => m.participant_type === def.participant_type).length;
              return (
                <div key={def.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-sm">{def.name}</span>
                    <span className="font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded">
                      {count} stages · {def.window_days}d
                    </span>
                  </div>
                  <p className="text-slate-600">{def.description}</p>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
                    <strong>Activation Gate ({def.activation_milestone_key}):</strong> {def.activation_definition}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 7. COMMUNICATION TEMPLATES & DISPATCH LOGS                       */}
      {/* ================================================================ */}
      {activeSubView === 'templates' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Multi-Channel Communication Templates ({templates.length})
              </h3>
              <span className="text-[11px] text-slate-500">All copy sanitized of clinical diagnoses &amp; Rx details</span>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {templates.map((t) => (
                <div key={t.id} className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{t.title}</span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">
                        {t.template_key} · {t.participant_type} · {t.channel.toUpperCase()} · {t.message_category}
                      </span>
                    </div>
                    <button
                      onClick={() => setEditingTemplate(editingTemplate?.id === t.id ? null : { ...t })}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      {editingTemplate?.id === t.id ? 'Close' : 'Edit Template'}
                    </button>
                  </div>
                  <p className="text-slate-600">{t.body_template}</p>

                  {editingTemplate?.id === t.id && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 mt-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={editingTemplate.channel}
                          onChange={(e) => setEditingTemplate({ ...editingTemplate, channel: e.target.value as any })}
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="in_app">In-App</option>
                          <option value="sms">SMS</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="email">Email</option>
                          <option value="telephone_task">Telephone Task</option>
                        </select>
                        <select
                          value={editingTemplate.message_category}
                          onChange={(e) => setEditingTemplate({ ...editingTemplate, message_category: e.target.value as any })}
                          className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="onboarding">Onboarding</option>
                          <option value="transactional">Transactional</option>
                          <option value="retention">Retention</option>
                          <option value="marketing">Marketing</option>
                        </select>
                        <label className="flex items-center gap-2 px-2">
                          <input
                            type="checkbox"
                            checked={editingTemplate.is_active}
                            onChange={(e) => setEditingTemplate({ ...editingTemplate, is_active: e.target.checked })}
                          />
                          <span>Active</span>
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={editingTemplate.body_template}
                        onChange={(e) => setEditingTemplate({ ...editingTemplate, body_template: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      />
                      <div className="flex justify-end">
                        <button
                          onClick={async () => {
                            await api.updateGrowthTemplate(editingTemplate.id, editingTemplate);
                            setEditingTemplate(null);
                            setNotice(`Updated template ${editingTemplate.template_key}.`);
                            await loadData();
                          }}
                          className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded cursor-pointer"
                        >
                          Save Template
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Communication Delivery & Suppression Log */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Dispatch &amp; Suppression Log (Africa/Nairobi) ({commLogs.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Participant</th>
                    <th className="px-4 py-2.5">Channel / Category</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Dispatched (EAT)</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No communications dispatched yet. Trigger a milestone or send a message from any Participant 360 drawer.
                      </td>
                    </tr>
                  ) : (
                    commLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {l.participant_name}
                          <div className="text-[11px] text-slate-500 font-normal truncate max-w-xs">{l.rendered_body}</div>
                        </td>
                        <td className="px-4 py-2.5 uppercase font-mono">
                          {l.channel} · {l.message_category}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              l.delivery_status.startsWith('suppressed')
                                ? 'bg-amber-100 text-amber-900'
                                : l.delivery_status === 'failed'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {l.delivery_status}
                          </span>
                          {l.suppression_reason && (
                            <div className="text-[11px] text-amber-800 mt-0.5">{l.suppression_reason}</div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">{l.dispatched_at_nairobi}</td>
                        <td className="px-4 py-2.5 text-right">
                          {l.delivery_status === 'failed' && (
                            <button
                              onClick={async () => {
                                await api.retryGrowthCommunication(l.id);
                                await loadData();
                              }}
                              className="px-2 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded cursor-pointer inline-flex items-center gap-1"
                            >
                              <RotateCw className="w-3 h-3" />
                              <span>Retry</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 8. ONBOARDING TASK MANAGER                                       */}
      {/* ================================================================ */}
      {activeSubView === 'tasks' && (
        <div className="space-y-4">
          <form
            ref={taskForm.formRef}
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = taskForm.validateFields([
                { field: 'newTaskParticipant', value: newTaskParticipant, required: true },
                { field: 'newTaskTitle', value: newTaskTitle, required: true },
              ]);
              if (!ok) return;
              await taskForm.runSubmit(async () => {
                const [pType, pId] = newTaskParticipant.split('::');
                await api.createGrowthTask({
                  participant_type: pType as GrowthParticipantType,
                  participant_id: pId,
                  title: newTaskTitle.trim(),
                  assigned_team: newTaskTeam,
                  priority: newTaskPriority,
                });
                setNewTaskTitle('');
                taskForm.resetFormState();
                const msg = 'Onboarding follow-up task created.';
                setNotice(msg);
                emitAppToast(msg, 'success');
                await loadData();
              });
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs"
          >
            <FormBannerError message={taskForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-start">
              <div>
                <select
                  name="newTaskParticipant"
                  value={newTaskParticipant}
                  onChange={(e) => {
                    taskForm.clearFieldError('newTaskParticipant');
                    setNewTaskParticipant(e.target.value);
                  }}
                  className={getInputErrorClass(
                    taskForm.fieldErrors.newTaskParticipant,
                    'w-full px-2.5 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  <option value="">Select participant...</option>
                  {participants.map((p) => (
                    <option key={`${p.participant_type}::${p.participant_id}`} value={`${p.participant_type}::${p.participant_id}`}>
                      [{p.participant_type}] {p.display_name}
                    </option>
                  ))}
                </select>
                <FormFieldError message={taskForm.fieldErrors.newTaskParticipant} />
              </div>
              <div className="sm:col-span-2">
                <input
                  name="newTaskTitle"
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => {
                    taskForm.clearFieldError('newTaskTitle');
                    setNewTaskTitle(e.target.value);
                  }}
                  placeholder="Task description..."
                  className={getInputErrorClass(
                    taskForm.fieldErrors.newTaskTitle,
                    'w-full px-2.5 py-2 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={taskForm.fieldErrors.newTaskTitle} />
              </div>
              <select
                value={newTaskTeam}
                onChange={(e) => setNewTaskTeam(e.target.value as GrowthOwnerTeam)}
                className="px-2.5 py-2 border border-slate-300 rounded-lg"
              >
                {OWNER_TEAMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={taskForm.isSubmitting}
                  isSlow={taskForm.isSlow}
                  label="Create Task"
                  loadingLabel="Creating..."
                  icon={<Plus className="w-3.5 h-3.5" />}
                  className="w-full px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                />
              </div>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">Team Follow-Up Queues ({tasks.length})</span>
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="px-2.5 py-1 border border-slate-300 rounded"
              >
                <option value="">All Teams</option>
                {OWNER_TEAMS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {tasks.filter((t) => !teamFilter || t.assigned_team === teamFilter).length === 0 ? (
                <div className="p-8 text-center text-slate-500">No onboarding tasks in this queue.</div>
              ) : (
                tasks
                  .filter((t) => !teamFilter || t.assigned_team === teamFilter)
                  .map((t) => (
                    <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-600">{t.task_code}</span>
                          <span className="font-bold text-slate-900">{t.title}</span>
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 bg-slate-100 rounded">{t.priority}</span>
                        </div>
                        <p className="text-slate-600 mt-0.5">{t.description}</p>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {t.participant_name} ({t.participant_type}) · Queue: <strong>{t.assigned_team}</strong> · Due:{' '}
                          <span className="font-mono tabular-nums">{new Date(t.due_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {t.status}
                        </span>
                        {t.status !== 'completed' && (
                          <button
                            onClick={async () => {
                              try {
                                await api.updateGrowthTask(t.id, { status: 'completed', resolution_notes: 'Completed via Task Manager' });
                                emitAppToast('Task marked as completed.', 'success');
                                await loadData();
                              } catch (err: any) {
                                emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded hover:bg-emerald-700 cursor-pointer"
                          >
                            Mark Completed
                          </button>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 9. ACCOUNT HEALTH MONITORING                                     */}
      {/* ================================================================ */}
      {activeSubView === 'health' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900">Account Health Monitoring &amp; Retention Queue ({healthScores.length})</span>
            <span className="text-slate-500">Missing data dimensions are treated neutrally (never penalized as 0)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Participant</th>
                  <th className="px-4 py-2.5 text-right">Score</th>
                  <th className="px-4 py-2.5">Band</th>
                  <th className="px-4 py-2.5">Risk Flags</th>
                  <th className="px-4 py-2.5">Recommended Action</th>
                  <th className="px-4 py-2.5">Owner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {healthScores.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No participant health scores computed yet.
                    </td>
                  </tr>
                ) : (
                  healthScores.map((h) => (
                    <tr
                      key={h.id}
                      onClick={() => setDrawerTarget({ type: h.participant_type, id: h.participant_id })}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {h.participant_name}
                        <span className="block text-[11px] font-mono text-slate-400">{h.participant_type}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums">{h.score} / 100</td>
                      <td className="px-4 py-2.5">
                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${bandStyle(h.band)}`}>
                          {h.band}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{h.risk_flags.join('; ') || 'None'}</td>
                      <td className="px-4 py-2.5 text-slate-700">{h.recommended_actions[0]}</td>
                      <td className="px-4 py-2.5 text-slate-700">{h.assigned_owner_team}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 10. CUSTOMER FEEDBACK & COMPLAINTS                               */}
      {/* ================================================================ */}
      {activeSubView === 'feedback' && (
        <div className="space-y-4">
          <form
            ref={feedbackForm.formRef}
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = feedbackForm.validateFields([
                { field: 'fbTarget', value: fbTarget, required: true },
                { field: 'fbComment', value: fbComment, required: true },
              ]);
              if (!ok) return;

              await feedbackForm.runSubmit(async () => {
                const [pType, pId] = fbTarget.split('::');
                await api.submitGrowthFeedback({
                  participant_type: pType as GrowthParticipantType,
                  participant_id: pId,
                  feedback_type: fbType,
                  rating_1_to_5: fbType === 'nps' ? undefined : fbRating,
                  nps_score_0_to_10: fbType === 'nps' ? fbNps : undefined,
                  category: fbCategory,
                  comment: fbComment.trim(),
                });
                setFbComment('');
                feedbackForm.resetFormState();
                const msg = 'Feedback / complaint logged and health score recalculated.';
                setNotice(msg);
                emitAppToast(msg, 'success');
                await loadData();
              });
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs"
          >
            <div className="font-bold text-slate-900">Log Participant Feedback, NPS or Service Complaint</div>
            <FormBannerError message={feedbackForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-start">
              <div>
                <select
                  name="fbTarget"
                  value={fbTarget}
                  onChange={(e) => {
                    feedbackForm.clearFieldError('fbTarget');
                    setFbTarget(e.target.value);
                  }}
                  className={getInputErrorClass(
                    feedbackForm.fieldErrors.fbTarget,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  <option value="">Select participant...</option>
                  {participants.map((p) => (
                    <option key={`${p.participant_type}::${p.participant_id}`} value={`${p.participant_type}::${p.participant_id}`}>
                      [{p.participant_type}] {p.display_name}
                    </option>
                  ))}
                </select>
                <FormFieldError message={feedbackForm.fieldErrors.fbTarget} />
              </div>
              <select value={fbType} onChange={(e) => setFbType(e.target.value as any)} className="px-2.5 py-1.5 border border-slate-300 rounded-lg">
                <option value="csat">CSAT (1-5)</option>
                <option value="nps">NPS (0-10)</option>
                <option value="complaint">Service Complaint (Auto-Suppresses Promos)</option>
                <option value="partner_review">Partner Review</option>
              </select>
              {fbType === 'nps' ? (
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={fbNps}
                  onChange={(e) => setFbNps(Number(e.target.value))}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              ) : (
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={fbRating}
                  onChange={(e) => setFbRating(Number(e.target.value))}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              )}
              <input
                type="text"
                value={fbCategory}
                onChange={(e) => setFbCategory(e.target.value)}
                placeholder="Category (e.g. delivery_delay)"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex gap-2 items-start">
              <div className="flex-1">
                <input
                  name="fbComment"
                  type="text"
                  value={fbComment}
                  onChange={(e) => {
                    feedbackForm.clearFieldError('fbComment');
                    setFbComment(e.target.value);
                  }}
                  placeholder="Non-clinical service feedback or complaint summary..."
                  className={getInputErrorClass(
                    feedbackForm.fieldErrors.fbComment,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={feedbackForm.fieldErrors.fbComment} />
              </div>
              <FormSubmitButton
                isSubmitting={feedbackForm.isSubmitting}
                isSlow={feedbackForm.isSlow}
                label="Save Feedback"
                loadingLabel="Saving..."
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
              />
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
            {feedbackList.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No feedback or complaints recorded yet.</div>
            ) : (
              feedbackList.map((f) => (
                <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">
                      {f.feedback_code} · {f.participant_name} ({f.participant_type}) ·{' '}
                      <span className="uppercase">{f.feedback_type}</span>
                    </div>
                    <p className="text-slate-700 mt-0.5">{f.comment}</p>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Category: {f.category}
                      {f.suppress_promos && ' · Promotional Messages Suppressed'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-slate-100 rounded">{f.status}</span>
                    {f.status !== 'resolved' && (
                      <button
                        onClick={async () => {
                          await api.updateGrowthFeedback(f.id, { status: 'resolved', resolution_notes: 'Resolved by SuperAdmin' });
                          await loadData();
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                      >
                        Resolve &amp; Lift Suppression
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 11. REFERRAL MANAGEMENT                                          */}
      {/* ================================================================ */}
      {activeSubView === 'referrals' && (
        <div className="space-y-4">
          <form
            ref={referralForm.formRef}
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = referralForm.validateFields([
                { field: 'refSource', value: refSource, required: true },
                { field: 'refName', value: refName, required: true },
                {
                  field: 'refContact',
                  value: refContact,
                  required: true,
                  custom: (val) => {
                    const trimmed = String(val || '').trim();
                    if (!trimmed) return null;
                    if (trimmed.includes('@')) {
                      return isValidEmail(trimmed) ? null : 'Enter a valid email address';
                    }
                    return isValidKenyanPhone(trimmed)
                      ? null
                      : 'Enter a valid Kenyan phone number, e.g. 0712 345 678';
                  },
                },
              ]);
              if (!ok) return;

              await referralForm.runSubmit(async () => {
                const [rType, rId] = refSource.split('::');
                await api.createGrowthReferral({
                  referrer_type: rType as GrowthParticipantType,
                  referrer_id: rId,
                  referred_type: refTargetType,
                  referred_name: refName.trim(),
                  referred_contact: refContact.trim(),
                  reward_amount_kes: refRewardKes,
                });
                const createdName = refName.trim();
                setRefName('');
                setRefContact('');
                referralForm.resetFormState();
                const msg = `Referral invitation recorded for ${createdName}.`;
                setNotice(msg);
                emitAppToast(msg, 'success');
                await loadData();
              });
            }}
            className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs"
          >
            <FormBannerError message={referralForm.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-start">
              <div className="sm:col-span-2">
                <select
                  name="refSource"
                  value={refSource}
                  onChange={(e) => {
                    referralForm.clearFieldError('refSource');
                    setRefSource(e.target.value);
                  }}
                  className={getInputErrorClass(
                    referralForm.fieldErrors.refSource,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                >
                  <option value="">Select Referrer...</option>
                  {participants.map((p) => (
                    <option key={`${p.participant_type}::${p.participant_id}`} value={`${p.participant_type}::${p.participant_id}`}>
                      [{p.participant_type}] {p.display_name}
                    </option>
                  ))}
                </select>
                <FormFieldError message={referralForm.fieldErrors.refSource} />
              </div>
              <select value={refTargetType} onChange={(e) => setRefTargetType(e.target.value as any)} className="px-2.5 py-1.5 border border-slate-300 rounded-lg">
                <option value="customer">Customer</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="courier">Courier</option>
                <option value="healthcare_professional">Clinician</option>
              </select>
              <div>
                <input
                  name="refName"
                  type="text"
                  value={refName}
                  onChange={(e) => {
                    referralForm.clearFieldError('refName');
                    setRefName(e.target.value);
                  }}
                  placeholder="Referred Name"
                  className={getInputErrorClass(
                    referralForm.fieldErrors.refName,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={referralForm.fieldErrors.refName} />
              </div>
              <div>
                <input
                  name="refContact"
                  type="text"
                  value={refContact}
                  onChange={(e) => {
                    referralForm.clearFieldError('refContact');
                    setRefContact(e.target.value);
                  }}
                  placeholder="0712 345 678"
                  className={getInputErrorClass(
                    referralForm.fieldErrors.refContact,
                    'w-full px-2.5 py-1.5 border rounded-lg focus:outline-none',
                    'border-slate-300 bg-white'
                  )}
                />
                <FormFieldError message={referralForm.fieldErrors.refContact} />
              </div>
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={referralForm.isSubmitting}
                  isSlow={referralForm.isSlow}
                  label="Add Referral"
                  loadingLabel="Creating..."
                  className="w-full px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg"
                />
              </div>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Referrer</th>
                  <th className="px-4 py-2.5">Referred</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Reward (KES)</th>
                  <th className="px-4 py-2.5 text-right">Advance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {referrals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No referral records logged yet.
                    </td>
                  </tr>
                ) : (
                  referrals.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 font-mono font-bold text-slate-900">{r.referral_code}</td>
                      <td className="px-4 py-2.5">{r.referrer_name}</td>
                      <td className="px-4 py-2.5">
                        {r.referred_name} ({r.referred_type})
                      </td>
                      <td className="px-4 py-2.5 uppercase font-semibold">{r.status}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{r.reward_amount_kes ?? 0}</td>
                      <td className="px-4 py-2.5 text-right">
                        {r.status !== 'rewarded' && (
                          <button
                            onClick={async () => {
                              const next =
                                r.status === 'invited'
                                  ? 'registered'
                                  : r.status === 'registered'
                                  ? 'activated'
                                  : 'rewarded';
                              await api.updateGrowthReferral(r.id, { status: next });
                              await loadData();
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 text-white rounded cursor-pointer"
                          >
                            Advance Stage
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 12. COMMERCIAL REPORTS (15 EXPORTABLE CSV REPORTS)               */}
      {/* ================================================================ */}
      {activeSubView === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-800">Report Filters:</span>
            <input
              type="text"
              value={reportFilterCounty}
              onChange={(e) => setReportFilterCounty(e.target.value)}
              placeholder="Filter by County (e.g. Nairobi)"
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
            />
            <select
              value={reportFilterType}
              onChange={(e) => setReportFilterType(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
            >
              <option value="">All Participant Types</option>
              <option value="customer">Customer</option>
              <option value="pharmacy">Pharmacy</option>
              <option value="courier">Courier</option>
              <option value="healthcare_professional">Healthcare Professional</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {reportsCatalog.map((r) => (
              <div key={r.report_key} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{r.title}</span>
                  </div>
                  <p className="text-slate-600 mt-1.5">{r.description}</p>
                  <p className="text-[11px] text-emerald-800 mt-1.5">{r.privacy_guarantee}</p>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => handleExportReport(r.report_key, true)}
                    className="flex-1 py-1.5 px-2.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => handleExportReport(r.report_key, false)}
                    className="flex-1 py-1.5 px-2.5 bg-slate-900 text-white rounded-lg font-semibold hover:bg-slate-800 cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {reportPreview && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  {reportPreview.title} ({reportPreview.row_count} rows)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => triggerCsvDownload(reportPreview.filename, reportPreview.csv)}
                    className="px-3 py-1 bg-slate-900 text-white font-semibold rounded cursor-pointer"
                  >
                    Download CSV
                  </button>
                  <button onClick={() => setReportPreview(null)} className="underline cursor-pointer">
                    Close
                  </button>
                </div>
              </div>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg overflow-x-auto max-h-64 font-mono text-[11px]">
                {reportPreview.csv}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* 13. JOURNEY & HEALTH WEIGHT CONFIGURATION                        */}
      {/* ================================================================ */}
      {activeSubView === 'config' && (
        <div className="space-y-6">
          {/* Health Score Weight Matrix */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
              <SlidersHorizontal className="w-4 h-4 text-slate-700" />
              <span>Configurable Account Health Score Weights (Must Sum to 100%)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {weights.map((w) => (
                <div key={w.participant_type} className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <div className="font-bold text-slate-900 uppercase">{w.participant_type.replace('_', ' ')}</div>
                  <div className="grid grid-cols-5 gap-2 text-[11px]">
                    {(
                      [
                        ['core_activity_pct', 'Activity'],
                        ['engagement_pct', 'Engage'],
                        ['quality_pct', 'Quality'],
                        ['responsiveness_pct', 'SLA'],
                        ['retention_pct', 'Retain'],
                      ] as const
                    ).map(([field, label]) => (
                      <div key={field}>
                        <label className="block text-slate-500 mb-0.5">{label}%</label>
                        <input
                          type="number"
                          value={w[field]}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setWeights((prev) =>
                              prev.map((item) =>
                                item.participant_type === w.participant_type ? { ...item, [field]: val } : item
                              )
                            );
                          }}
                          className="w-full px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end pt-1">
                    <button
                      onClick={async () => {
                        try {
                          await api.updateGrowthHealthWeights(w.participant_type, {
                            core_activity_pct: w.core_activity_pct,
                            engagement_pct: w.engagement_pct,
                            quality_pct: w.quality_pct,
                            responsiveness_pct: w.responsiveness_pct,
                            retention_pct: w.retention_pct,
                          });
                          const msg = `Saved health score weights for ${w.participant_type}.`;
                          setNotice(msg);
                          emitAppToast(msg, 'success');
                          await loadData();
                        } catch (err: any) {
                          const msg = sanitizeFriendlyErrorMessage(err?.message);
                          setError(msg);
                          emitAppToast(msg, 'error');
                        }
                      }}
                      className="px-3 py-1 bg-slate-900 text-white font-semibold rounded cursor-pointer"
                    >
                      Save Weights
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Milestone Schedule Editor */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-slate-900">90-Day Milestone Definitions</span>
              <select
                value={configTypeFilter}
                onChange={(e) => setConfigTypeFilter(e.target.value as GrowthParticipantType)}
                className="px-2.5 py-1 border border-slate-300 rounded"
              >
                <option value="customer">Customer (16 stages)</option>
                <option value="pharmacy">Pharmacy (21 stages)</option>
                <option value="courier">Courier (15 stages)</option>
                <option value="healthcare_professional">Healthcare Professional (13 stages)</option>
              </select>
            </div>
            <div className="divide-y divide-slate-100">
              {milestones
                .filter((m) => m.participant_type === configTypeFilter)
                .map((m) => (
                  <div key={m.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-slate-400 mr-2">#{m.stage_order}</span>
                      <span className="font-bold text-slate-900">{m.title}</span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">
                        ({m.stage_key}) · Trigger: {m.trigger_event_type}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-slate-500">Target Day:</label>
                      <input
                        type="number"
                        defaultValue={m.target_day}
                        onBlur={async (e) => {
                          const nextDay = Number(e.target.value);
                          if (nextDay !== m.target_day) {
                            await api.updateGrowthMilestone(m.id, { target_day: nextDay });
                            setNotice(`Updated ${m.stage_key} target day to Day ${nextDay}.`);
                          }
                        }}
                        className="w-16 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                      />
                      <select
                        value={m.owner_team}
                        onChange={async (e) => {
                          await api.updateGrowthMilestone(m.id, { owner_team: e.target.value as GrowthOwnerTeam });
                          setNotice(`Updated ${m.stage_key} owner team.`);
                          await loadData();
                        }}
                        className="px-2 py-1 border border-slate-300 rounded"
                      >
                        {OWNER_TEAMS.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* 14. AUDIT LOGS                                                   */}
      {/* ================================================================ */}
      {activeSubView === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-slate-600" />
              <span>Growth &amp; Success Centre Immutable Audit Trail ({auditLogs.length})</span>
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No Growth Centre audit actions logged yet.</div>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{log.event}</div>
                    <div className="text-slate-600 mt-0.5">{log.details}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                    <div>{log.user_name}</div>
                    <div>{new Date(log.timestamp).toLocaleString()}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Participant 360 Commercial CRM Drawer */}
      {drawerTarget && (
        <Participant360Drawer
          participantType={drawerTarget.type}
          participantId={drawerTarget.id}
          onClose={() => setDrawerTarget(null)}
          onUpdated={() => loadData()}
        />
      )}
    </div>
  );
};
