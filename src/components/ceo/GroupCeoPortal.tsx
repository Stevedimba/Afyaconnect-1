import React, { useEffect, useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  CeoAuditLog,
  CeoDepartmentBudget,
  CeoDepartmentKpiTarget,
  CeoDepartmentReport,
  CeoEnterpriseRiskCategory,
  CeoEnterpriseRiskItem,
  CeoExecutiveDecision,
  CeoExecutiveTask,
  CeoReportType,
  CeoStrategicObjective,
  KlinikDepartmentCode,
  KlinikInternalStaffProfile,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface GroupCeoPortalProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const REPORT_TYPE_LABELS: Record<CeoReportType, string> = {
  weekly_progress: 'Weekly Progress Report',
  monthly_kpi: 'Monthly KPI Report',
  monthly_budget: 'Monthly Budget & Expenditure',
  quarterly_strategy: 'Quarterly Strategy & Operations',
  incident_risk_escalation: 'Incident & Risk Escalation',
};

const RISK_CATEGORY_OPTIONS: Array<{ value: CeoEnterpriseRiskCategory; label: string }> = [
  { value: 'clinical_governance', label: 'Clinical Governance Risks' },
  { value: 'financial', label: 'Financial Risks' },
  { value: 'regulatory_compliance', label: 'Regulatory & Compliance Risks' },
  { value: 'data_protection', label: 'Data Protection Risks' },
  { value: 'cybersecurity', label: 'Cybersecurity Risks' },
  { value: 'operational', label: 'Operational Risks' },
  { value: 'reputational', label: 'Reputational Risks' },
];

export const GroupCeoPortal: React.FC<GroupCeoPortalProps> = ({ activeTab, onTabChange }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom'>('monthly');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [dashboard, setDashboard] = useState<any>(null);
  const [crisisSummary, setCrisisSummary] = useState<{ governance_summary: any; privacy_notice: string } | null>(null);
  const [staffDirectory, setStaffDirectory] = useState<KlinikInternalStaffProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<CeoAuditLog[]>([]);

  // Drilldowns & filters
  const [selectedDeptDrilldown, setSelectedDeptDrilldown] = useState<string | null>(null);
  const [reportDeptFilter, setReportDeptFilter] = useState<string>('all');
  const [reportTypeFilter, setReportTypeFilter] = useState<string>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<string>('all');
  const [reviewingReport, setReviewingReport] = useState<CeoDepartmentReport | null>(null);
  const [reviewForm, setReviewForm] = useState({
    status: 'approved' as 'approved' | 'revision_requested' | 'corrective_action_ordered' | 'escalated_to_board',
    ceo_review_notes: '',
    create_capa_task: false,
    capa_deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  // Executive creation forms aligned strictly to GroupCeoEngine schemas
  const [buForm, setBuForm] = useState({
    code: '',
    name: '',
    unit_head_name: '',
    supporting_departments: ['business_development'] as KlinikDepartmentCode[],
    description: '',
  });
  const [objForm, setObjForm] = useState({
    title: '',
    description: '',
    department_code: 'business_development' as KlinikDepartmentCode,
    business_unit_code: 'afyaconnect',
    target_metric: 'SLA Completion Rate',
    target_value: '100',
    unit: '%',
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });
  const [kpiForm, setKpiForm] = useState({
    department_code: 'pharmacy_operations' as KlinikDepartmentCode,
    kpi_label: '',
    unit: '%',
    target_value: '95',
    actual_value: '0',
    period: new Date().toISOString().slice(0, 7),
  });
  const [budgetForm, setBudgetForm] = useState({
    department_code: 'pharmacy_operations' as KlinikDepartmentCode,
    period: new Date().toISOString().slice(0, 7),
    allocated_budget_kes: '',
    actual_expenditure_kes: '0',
    notes: '',
  });
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    department_code: 'business_development' as string,
    task_type: 'executive_action' as CeoExecutiveTask['task_type'],
    priority: 'high' as CeoExecutiveTask['priority'],
    deadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });
  const [decisionForm, setDecisionForm] = useState({
    title: '',
    category: 'operational_plan_approval' as CeoExecutiveDecision['category'],
    department_code: '' as string,
    financial_impact_kes: '',
    summary: '',
    rationale: '',
  });
  const [riskForm, setRiskForm] = useState({
    category: 'operational' as CeoEnterpriseRiskCategory,
    department_code: '' as string,
    title: '',
    description: '',
    severity: 'high' as CeoEnterpriseRiskItem['severity'],
    likelihood: 'medium' as CeoEnterpriseRiskItem['likelihood'],
    owner_name: '',
    mitigation_plan: '',
  });

  const buHook = useCreateForm<'code' | 'name' | 'unit_head_name' | 'description'>({
    identifierLabel: 'Business Unit Code',
  });
  const objHook = useCreateForm<'title' | 'description' | 'target_value' | 'deadline' | 'target_metric' | 'unit'>();
  const kpiHook = useCreateForm<'period' | 'kpi_label' | 'target_value' | 'actual_value'>();
  const budgetHook = useCreateForm<'period' | 'allocated_budget_kes' | 'actual_expenditure_kes'>();
  const taskHook = useCreateForm<'title' | 'deadline' | 'description'>();
  const decisionHook = useCreateForm<'title' | 'summary' | 'rationale'>();
  const riskHook = useCreateForm<'title' | 'description' | 'mitigation_plan'>();
  const reviewHook = useCreateForm<'ceo_review_notes'>();

  const showToast = (msg: string) => {
    setToast(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setToast(null), 4000);
  };

  const formatKes = (val?: number | null) =>
    `KES ${Number(val || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

  const loadExecutiveData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, staffRes, auditRes, crisisRes] = await Promise.all([
        api.getCeoDashboard({
          range,
          start_date: range === 'custom' ? customStart : undefined,
          end_date: range === 'custom' ? customEnd : undefined,
        }),
        api.getKlinikStaff().catch(() => ({ staff: [] })),
        api.getCeoAuditLogs().catch(() => ({ logs: [] })),
        api.getCeoCrisisGovernanceSummary().catch(() => null),
      ]);
      setDashboard(dashRes);
      setStaffDirectory(staffRes.staff || []);
      setAuditLogs(auditRes.logs || []);
      setCrisisSummary(crisisRes);
      if (
        dashRes.department_performance?.length > 0 &&
        !dashRes.department_performance.some((d: any) => d.department_code === taskForm.department_code)
      ) {
        setTaskForm((prev) => ({ ...prev, department_code: dashRes.department_performance[0].department_code }));
      }
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExecutiveData();
  }, [range]);

  const departmentsList: any[] = dashboard?.department_performance || [];
  const businessUnits: any[] = dashboard?.business_units || [];
  const objectives: CeoStrategicObjective[] = dashboard?.objectives || [];
  const kpiTargets: CeoDepartmentKpiTarget[] = dashboard?.kpis || [];
  const execTasks: CeoExecutiveTask[] = dashboard?.executive_tasks || [];
  const decisions: CeoExecutiveDecision[] = dashboard?.decisions || [];
  const reports: CeoDepartmentReport[] = dashboard?.reports || [];
  const budgets: CeoDepartmentBudget[] = dashboard?.budgets || [];
  const riskCategories: any[] = dashboard?.enterprise_risk?.categories || [];
  const registeredRisks: CeoEnterpriseRiskItem[] = dashboard?.enterprise_risk?.registered_items || [];
  const unresolvedIssues: any[] = dashboard?.enterprise_risk?.unresolved_interdepartmental_issues || [];

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (reportDeptFilter !== 'all' && r.department_code !== reportDeptFilter) return false;
      if (reportTypeFilter !== 'all' && r.report_type !== reportTypeFilter) return false;
      if (reportStatusFilter !== 'all' && r.status !== reportStatusFilter) return false;
      return true;
    });
  }, [reports, reportDeptFilter, reportTypeFilter, reportStatusFilter]);

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'submitted' || r.status === 'under_review').length,
    [reports]
  );

  const drilldownDept = departmentsList.find((d) => d.department_code === selectedDeptDrilldown);

  const handleCreateBusinessUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = buHook.validateFields([
      { field: 'code', value: buForm.code, required: true },
      { field: 'name', value: buForm.name, required: true },
      { field: 'unit_head_name', value: buForm.unit_head_name, required: true },
      { field: 'description', value: buForm.description, required: true },
    ]);
    if (!ok) return;

    await buHook.runSubmit(async () => {
      await api.createCeoBusinessUnit(buForm);
      setBuForm({
        code: '',
        name: '',
        unit_head_name: '',
        supporting_departments: ['business_development'],
        description: '',
      });
      buHook.resetFormState();
      await loadExecutiveData();
      showToast('Business unit added to Klinik Group portfolio.');
    });
  };

  const handleCreateObjective = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = objHook.validateFields([
      { field: 'title', value: objForm.title, required: true },
      { field: 'description', value: objForm.description, required: true },
      { field: 'target_value', value: objForm.target_value, required: true },
      { field: 'deadline', value: objForm.deadline, required: true },
      { field: 'target_metric', value: objForm.target_metric, required: true },
      { field: 'unit', value: objForm.unit, required: true },
    ]);
    if (!ok) return;

    await objHook.runSubmit(async () => {
      await api.createCeoObjective({
        title: objForm.title,
        description: objForm.description,
        department_code: objForm.department_code,
        business_unit_code: objForm.business_unit_code,
        target_metric: objForm.target_metric,
        target_value: Number(objForm.target_value || 100),
        unit: objForm.unit,
        deadline: objForm.deadline,
      });
      setObjForm((f) => ({ ...f, title: '', description: '' }));
      objHook.resetFormState();
      await loadExecutiveData();
      showToast('Strategic objective assigned to department.');
    });
  };

  const handleUpdateObjectiveStatus = async (
    id: string,
    status: CeoStrategicObjective['status'],
    actual_value?: number
  ) => {
    try {
      await api.updateCeoObjective(id, { status, actual_value });
      await loadExecutiveData();
      showToast('Strategic objective updated.');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleUpsertKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = kpiHook.validateFields([
      { field: 'period', value: kpiForm.period, required: true },
      { field: 'kpi_label', value: kpiForm.kpi_label, required: true },
      { field: 'target_value', value: kpiForm.target_value, required: true },
      { field: 'actual_value', value: kpiForm.actual_value, required: true },
    ]);
    if (!ok) return;

    await kpiHook.runSubmit(async () => {
      const kpiKey = kpiForm.kpi_label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      await api.upsertCeoKpi({
        department_code: kpiForm.department_code,
        kpi_key: kpiKey || `kpi_${Date.now()}`,
        kpi_label: kpiForm.kpi_label,
        unit: kpiForm.unit,
        target_value: Number(kpiForm.target_value),
        actual_value: Number(kpiForm.actual_value),
        period: kpiForm.period,
      });
      setKpiForm((f) => ({ ...f, kpi_label: '' }));
      kpiHook.resetFormState();
      await loadExecutiveData();
      showToast('Department KPI target saved.');
    });
  };

  const handleUpsertBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = budgetHook.validateFields([
      { field: 'period', value: budgetForm.period, required: true },
      { field: 'allocated_budget_kes', value: budgetForm.allocated_budget_kes, required: true },
      { field: 'actual_expenditure_kes', value: budgetForm.actual_expenditure_kes, required: true },
    ]);
    if (!ok) return;

    await budgetHook.runSubmit(async () => {
      await api.upsertCeoBudget({
        department_code: budgetForm.department_code,
        period: budgetForm.period,
        allocated_budget_kes: Number(budgetForm.allocated_budget_kes),
        actual_expenditure_kes: Number(budgetForm.actual_expenditure_kes || 0),
        notes: budgetForm.notes,
      });
      setBudgetForm((f) => ({ ...f, allocated_budget_kes: '', actual_expenditure_kes: '0', notes: '' }));
      budgetHook.resetFormState();
      await loadExecutiveData();
      showToast('Department budget updated.');
    });
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = taskHook.validateFields([
      { field: 'title', value: taskForm.title, required: true },
      { field: 'deadline', value: taskForm.deadline, required: true },
      { field: 'description', value: taskForm.description, required: true },
    ]);
    if (!ok) return;

    await taskHook.runSubmit(async () => {
      await api.createCeoTask({
        title: taskForm.title,
        description: taskForm.description,
        department_code: taskForm.department_code as KlinikDepartmentCode,
        task_type: taskForm.task_type,
        priority: taskForm.priority,
        deadline: taskForm.deadline,
      });
      setTaskForm((f) => ({ ...f, title: '', description: '' }));
      taskHook.resetFormState();
      await loadExecutiveData();
      showToast('Executive directive assigned to Department Head.');
    });
  };

  const handleCreateDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = decisionHook.validateFields([
      { field: 'title', value: decisionForm.title, required: true },
      { field: 'summary', value: decisionForm.summary, required: true },
      { field: 'rationale', value: decisionForm.rationale, required: true },
    ]);
    if (!ok) return;

    await decisionHook.runSubmit(async () => {
      await api.createCeoDecision({
        title: decisionForm.title,
        category: decisionForm.category,
        department_code: (decisionForm.department_code || undefined) as KlinikDepartmentCode | undefined,
        financial_impact_kes: decisionForm.financial_impact_kes
          ? Number(decisionForm.financial_impact_kes)
          : undefined,
        summary: decisionForm.summary || decisionForm.rationale,
        rationale: decisionForm.rationale,
        status: decisionForm.category === 'board_escalation' ? 'escalated_to_board' : 'approved',
      });
      setDecisionForm({
        title: '',
        category: 'operational_plan_approval',
        department_code: '',
        financial_impact_kes: '',
        summary: '',
        rationale: '',
      });
      decisionHook.resetFormState();
      await loadExecutiveData();
      showToast('Executive decision recorded in governance ledger.');
    });
  };

  const handleCreateRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = riskHook.validateFields([
      { field: 'title', value: riskForm.title, required: true },
      { field: 'description', value: riskForm.description, required: true },
      { field: 'mitigation_plan', value: riskForm.mitigation_plan, required: true },
    ]);
    if (!ok) return;

    await riskHook.runSubmit(async () => {
      await api.createCeoRisk({
        category: riskForm.category,
        department_code: (riskForm.department_code || undefined) as KlinikDepartmentCode | undefined,
        title: riskForm.title,
        description: riskForm.description,
        severity: riskForm.severity,
        likelihood: riskForm.likelihood,
        owner_name: riskForm.owner_name || dashboard?.ceo_profile?.full_name || 'Group CEO',
        mitigation_plan: riskForm.mitigation_plan,
      });
      setRiskForm({
        category: 'operational',
        department_code: '',
        title: '',
        description: '',
        severity: 'high',
        likelihood: 'medium',
        owner_name: '',
        mitigation_plan: '',
      });
      riskHook.resetFormState();
      await loadExecutiveData();
      showToast('Enterprise risk logged.');
    });
  };

  const handleUpdateRiskStatus = async (id: string, status: CeoEnterpriseRiskItem['status']) => {
    try {
      await api.updateCeoRisk(id, { status });
      await loadExecutiveData();
      showToast('Risk register status updated.');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleReviewReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingReport) return;
    const ok = reviewHook.validateFields([
      { field: 'ceo_review_notes', value: reviewForm.ceo_review_notes, required: true },
    ]);
    if (!ok) return;

    await reviewHook.runSubmit(async () => {
      await api.reviewCeoReport(reviewingReport.id, {
        status: reviewForm.status,
        ceo_review_notes: reviewForm.ceo_review_notes,
        create_capa_task: reviewForm.create_capa_task,
        capa_deadline: reviewForm.create_capa_task ? reviewForm.capa_deadline : undefined,
      });
      setReviewingReport(null);
      setReviewForm({
        status: 'approved',
        ceo_review_notes: '',
        create_capa_task: false,
        capa_deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      });
      reviewHook.resetFormState();
      await loadExecutiveData();
      showToast('Department report reviewed and feedback dispatched.');
    });
  };

  if (loading && !dashboard) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
        Loading CEO – Klinik Group Executive Command...
      </div>
    );
  }

  const overview = dashboard?.group_overview || {};
  const fin = dashboard?.financial_oversight || {};
  const hierarchy = dashboard?.reporting_hierarchy || {};
  const ceoProfile = dashboard?.ceo_profile;

  return (
    <div className="space-y-5">
      {/* Executive Header & Reporting Period Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
              CEO – Klinik Group · Executive Command
            </h1>
            {ceoProfile && (
              <span className="text-xs font-mono text-slate-500">
                {ceoProfile.employee_id} · Approval Limit {formatKes(ceoProfile.delegated_approval_limit_kes)}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Group-wide governance across {overview.active_business_units_count ?? businessUnits.length} business units and{' '}
            {overview.active_departments_count ?? departmentsList.length} departments · Direct reporting manager for all Department Heads. Strictly isolated from clinical notes &amp; system administration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as any)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 font-medium"
            aria-label="Executive reporting period"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="custom">Custom Range</option>
          </select>
          {range === 'custom' && (
            <>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </>
          )}
          <button
            type="button"
            onClick={loadExecutiveData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Board Print</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* VIEW 1: GROUP OVERVIEW */}
      {activeTab === 'ceo:overview' && (
        <div className="space-y-5">
          {/* Top 8 Executive KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Group Revenue', val: formatKes(overview.total_group_revenue_kes), tone: 'text-slate-900' },
              { label: 'Operating Expenditure', val: formatKes(overview.total_operating_expenditure_kes), tone: 'text-slate-900' },
              {
                label: 'Group Profitability (Net)',
                val: formatKes(overview.group_profitability_kes),
                tone: (overview.group_profitability_kes || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700',
              },
              {
                label: 'Net Cash Flow',
                val: formatKes(overview.cash_flow_kes),
                tone: (overview.cash_flow_kes || 0) >= 0 ? 'text-slate-900' : 'text-rose-700',
              },
              { label: 'Active Business Units', val: String(overview.active_business_units_count ?? 0), tone: 'text-slate-900' },
              { label: 'Total Registered Customers', val: Number(overview.total_customers || 0).toLocaleString(), tone: 'text-slate-900' },
              { label: 'Total Facilities (Active)', val: `${overview.active_facilities ?? 0} / ${overview.total_facilities ?? 0}`, tone: 'text-slate-900' },
              {
                label: 'Period Revenue Growth',
                val: `${(overview.overall_business_growth_pct || 0) >= 0 ? '+' : ''}${overview.overall_business_growth_pct ?? 0}%`,
                tone: (overview.overall_business_growth_pct || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700',
              },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-[11px] font-medium text-slate-500">{kpi.label}</div>
                <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${kpi.tone}`}>{kpi.val}</div>
              </div>
            ))}
          </div>

          {/* Enterprise Clinical Safety & Crisis Governance Aggregate KPIs */}
          {crisisSummary?.governance_summary && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Clinical Safety &amp; Crisis Governance Oversight (Aggregate Only)
                  </h3>
                  <p className="text-[11px] text-slate-500">{crisisSummary.privacy_notice}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Total Risk Assessments', val: String(crisisSummary.governance_summary.total_assessments ?? 0) },
                  { label: 'SOS Incidents', val: String(crisisSummary.governance_summary.sos_incidents_total ?? 0) },
                  { label: 'Avg Ack SLA (min)', val: String(crisisSummary.governance_summary.average_acknowledgement_minutes ?? 0) },
                  { label: 'Outstanding Incidents', val: String(crisisSummary.governance_summary.outstanding_incidents ?? 0) },
                  { label: 'Follow-Up Rate', val: `${crisisSummary.governance_summary.follow_up_completion_rate_pct ?? 0}%` },
                ].map((item) => (
                  <div key={item.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[10px] font-medium text-slate-500 uppercase">{item.label}</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">{item.val}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Attention Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Mandatory Reports Awaiting Review</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">{pendingReportsCount}</div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange('ceo:reports')}
                className="text-xs font-semibold text-cyan-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                Open Inbox →
              </button>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Open Interdepartmental Issues</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">{unresolvedIssues.length}</div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange('ceo:risk')}
                className="text-xs font-semibold text-cyan-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                View Risk Feed →
              </button>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Monthly Recurring Revenue (MRR)</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">{formatKes(fin.mrr_kes)}</div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange('ceo:financials')}
                className="text-xs font-semibold text-cyan-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                Full P&amp;L →
              </button>
            </div>
          </div>

          {/* Organisational Reporting Hierarchy */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Organisational Reporting Hierarchy</h2>
                <p className="text-xs text-slate-500">
                  Klinik Group CEO → All {departmentsList.length} Department Heads → Departmental Staff → Business Units &amp; Operational Teams
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600">
                {overview.total_internal_staff ?? 0} total internal staff
              </span>
            </div>

            <div className="p-3.5 bg-slate-900 text-white rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Apex Executive Management</div>
                <div className="text-sm font-semibold">
                  {hierarchy.ceo?.full_name || 'CEO – Klinik Group'} · {hierarchy.ceo?.title || 'CEO – Klinik Group'}
                </div>
              </div>
              <div className="text-xs font-mono text-slate-300">
                {hierarchy.ceo?.official_email || '—'} · Direct Manager of All Department Heads
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {departmentsList.map((d) => (
                <button
                  key={d.department_code}
                  type="button"
                  onClick={() => {
                    setSelectedDeptDrilldown(d.department_code);
                    onTabChange('ceo:departments');
                  }}
                  className="text-left p-3.5 border border-slate-200 rounded-lg hover:border-slate-400 transition-colors cursor-pointer bg-white"
                >
                  <div className="text-xs font-semibold text-slate-900 truncate">{d.department_name}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                    Head: <span className="font-medium text-slate-800">{d.head_name}</span>
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                    <span>{d.active_staff_count}/{d.assigned_staff_count} staff</span>
                    <span>KPI {d.kpi_achievement_pct}%</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Business Unit Comparison Snapshot */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Business Unit Performance Snapshot</h2>
              <button
                type="button"
                onClick={() => onTabChange('ceo:business_units')}
                className="text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
              >
                Manage Business Units →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Business Unit</th>
                    <th className="px-4 py-2.5">Unit Lead</th>
                    <th className="px-4 py-2.5 text-right">Revenue</th>
                    <th className="px-4 py-2.5 text-right">Expenditure</th>
                    <th className="px-4 py-2.5 text-right">Net Contribution</th>
                    <th className="px-4 py-2.5">Core Metric</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businessUnits.map((bu) => (
                    <tr key={bu.code}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{bu.name}</td>
                      <td className="px-4 py-2.5 text-slate-600">{bu.unit_head_name}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">{formatKes(bu.revenue_kes)}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatKes(bu.expenditure_kes)}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          bu.net_contribution_kes >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {formatKes(bu.net_contribution_kes)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700 font-mono tabular-nums">
                        {bu.operational_metric_label}: {bu.operational_metric_value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: BUSINESS UNIT PERFORMANCE */}
      {activeTab === 'ceo:business_units' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Klinik Group Business Units ({businessUnits.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live revenue, expenditure, customer acquisition, growth, and operational performance across all group platforms.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Business Unit</th>
                    <th className="px-4 py-3">Lead</th>
                    <th className="px-4 py-3 text-right">Revenue</th>
                    <th className="px-4 py-3 text-right">Expenditure</th>
                    <th className="px-4 py-3 text-right">Growth</th>
                    <th className="px-4 py-3 text-right">Acquired</th>
                    <th className="px-4 py-3 text-right">Open Tasks</th>
                    <th className="px-4 py-3">Operational Performance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businessUnits.map((bu) => (
                    <tr key={bu.code}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{bu.name}</div>
                        <div className="text-[11px] text-slate-500">{bu.description}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{bu.unit_head_name}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatKes(bu.revenue_kes)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-600">
                        {formatKes(bu.expenditure_kes)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">{bu.growth_pct}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                        {bu.customer_acquisition_count}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">{bu.open_tasks_count}</td>
                      <td className="px-4 py-3 text-slate-700 font-mono">
                        {bu.operational_metric_label}: <span className="font-semibold text-slate-900">{bu.operational_metric_value}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form
            ref={buHook.formRef}
            noValidate
            onSubmit={handleCreateBusinessUnit}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs max-w-3xl"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Register New Klinik Group Business Unit</h3>
              <p className="text-xs text-slate-500">Extend portfolio tracking dynamically without modifying platform RBAC.</p>
            </div>
            <FormBannerError message={buHook.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit Code *</label>
                <input
                  type="text"
                  name="code"
                  placeholder="e.g. klinik_diagnostics"
                  value={buForm.code}
                  onChange={(e) => {
                    setBuForm((f) => ({ ...f, code: e.target.value }));
                    buHook.clearFieldError('code');
                  }}
                  className={getInputErrorClass(
                    buHook.fieldErrors.code,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={buHook.fieldErrors.code} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Business Unit Name *</label>
                <input
                  type="text"
                  name="name"
                  placeholder="e.g. Klinik Diagnostics"
                  value={buForm.name}
                  onChange={(e) => {
                    setBuForm((f) => ({ ...f, name: e.target.value }));
                    buHook.clearFieldError('name');
                  }}
                  className={getInputErrorClass(buHook.fieldErrors.name)}
                />
                <FormFieldError message={buHook.fieldErrors.name} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Unit Lead Name *</label>
                <input
                  type="text"
                  name="unit_head_name"
                  placeholder="Executive lead"
                  value={buForm.unit_head_name}
                  onChange={(e) => {
                    setBuForm((f) => ({ ...f, unit_head_name: e.target.value }));
                    buHook.clearFieldError('unit_head_name');
                  }}
                  className={getInputErrorClass(buHook.fieldErrors.unit_head_name)}
                />
                <FormFieldError message={buHook.fieldErrors.unit_head_name} />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Description *</label>
              <input
                type="text"
                name="description"
                placeholder="Commercial scope and revenue streams"
                value={buForm.description}
                onChange={(e) => {
                  setBuForm((f) => ({ ...f, description: e.target.value }));
                  buHook.clearFieldError('description');
                }}
                className={getInputErrorClass(buHook.fieldErrors.description)}
              />
              <FormFieldError message={buHook.fieldErrors.description} />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Supporting Departments</label>
              <div className="flex flex-wrap gap-2">
                {departmentsList.map((d) => {
                  const checked = buForm.supporting_departments.includes(d.department_code);
                  return (
                    <label key={d.department_code} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBuForm((f) => ({
                            ...f,
                            supporting_departments: checked
                              ? f.supporting_departments.filter((c) => c !== d.department_code)
                              : [...f.supporting_departments, d.department_code],
                          }))
                        }
                      />
                      <span>{d.department_name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <FormSubmitButton
              isSubmitting={buHook.isSubmitting}
              isSlow={buHook.isSlow}
              label="Add Business Unit"
              loadingLabel="Adding..."
              icon={<Plus className="w-3.5 h-3.5" />}
              className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
            />
          </form>
        </div>
      )}

      {/* VIEW 3: DEPARTMENT PERFORMANCE */}
      {activeTab === 'ceo:departments' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Department Performance &amp; Accountability ({departmentsList.length} Departments)
                </h2>
                <p className="text-xs text-slate-500">
                  Click any department row to inspect granular departmental KPIs and read-only staff roster.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Department Head</th>
                    <th className="px-4 py-3 text-right">Staff (Active/Total)</th>
                    <th className="px-4 py-3 text-right">KPI Score</th>
                    <th className="px-4 py-3 text-right">Budget Allocated</th>
                    <th className="px-4 py-3 text-right">Budget Utilised</th>
                    <th className="px-4 py-3 text-right">Open Tasks</th>
                    <th className="px-4 py-3 text-right">Pending Reviews</th>
                    <th className="px-4 py-3 text-right">Risk Alerts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departmentsList.map((d) => {
                    const selected = selectedDeptDrilldown === d.department_code;
                    return (
                      <tr
                        key={d.department_code}
                        onClick={() =>
                          setSelectedDeptDrilldown(selected ? null : d.department_code)
                        }
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-slate-100' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{d.department_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{d.department_code}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{d.head_name}</div>
                          {d.head_email && <div className="text-[11px] text-slate-500 font-mono">{d.head_email}</div>}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {d.active_staff_count}/{d.assigned_staff_count}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {d.kpi_achievement_pct}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{formatKes(d.budget_allocated_kes)}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {formatKes(d.budget_utilised_kes)} ({d.budget_utilisation_pct}%)
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{d.outstanding_tasks_count}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{d.pending_executive_decisions}</td>
                        <td
                          className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                            d.risk_alerts_count > 0 ? 'text-rose-700' : 'text-slate-600'
                          }`}
                        >
                          {d.risk_alerts_count}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {drilldownDept && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {drilldownDept.department_name} — Executive Drilldown
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">{drilldownDept.mandate}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDeptDrilldown(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {(drilldownDept.live_kpis || []).map((k: any) => (
                  <div key={k.key} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[11px] text-slate-500">{k.label}</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-0.5">{k.value}</div>
                  </div>
                ))}
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800 mb-2">
                  Assigned Staff Roster (Read-Only Executive View)
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2">Employee ID</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Job Title</th>
                        <th className="px-3 py-2">Level</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {staffDirectory
                        .filter((s) => s.department_code === drilldownDept.department_code)
                        .map((s) => (
                          <tr key={s.id}>
                            <td className="px-3 py-2 font-mono">{s.employee_id}</td>
                            <td className="px-3 py-2 font-medium text-slate-900">{s.full_name}</td>
                            <td className="px-3 py-2 text-slate-600">{s.job_title}</td>
                            <td className="px-3 py-2 text-slate-600">{s.permission_level.replace('_', ' ')}</td>
                            <td className="px-3 py-2 uppercase font-semibold text-[11px]">{s.account_status}</td>
                          </tr>
                        ))}
                      {staffDirectory.filter((s) => s.department_code === drilldownDept.department_code).length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                            No staff accounts currently assigned to this department.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: FINANCIAL OVERSIGHT */}
      {activeTab === 'ceo:financials' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'MRR (Active Subs)', val: formatKes(fin.mrr_kes) },
              { label: 'Collections (Period)', val: formatKes(fin.collections_kes) },
              { label: 'Operating Expenses', val: formatKes(fin.operating_expenses_kes) },
              { label: 'Outstanding Receivables', val: formatKes(fin.outstanding_receivables_kes) },
              { label: 'Pending Payment Queue', val: formatKes(fin.pending_collections_verification_kes) },
              { label: 'Klinik Wallet Liquidity', val: formatKes(fin.wallet_liquidity_kes) },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-[11px] font-medium text-slate-500">{item.label}</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">{item.val}</div>
              </div>
            ))}
          </div>

          {/* P&L Summary & Budget vs Actual */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                Group Profit &amp; Loss Summary ({fin.period_label})
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Gross Revenue</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{formatKes(fin.pnl_summary?.gross_revenue_kes)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Direct Courier &amp; Partner Payouts</span>
                  <span className="font-mono tabular-nums text-slate-700">-{formatKes(fin.pnl_summary?.direct_payouts_kes)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Operating Expenditure &amp; Dept Spend</span>
                  <span className="font-mono tabular-nums text-slate-700">-{formatKes(fin.pnl_summary?.operating_expenses_kes)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold">
                  <span className="text-slate-900">Net EBITDA / Group Profitability</span>
                  <span
                    className={`font-mono tabular-nums ${
                      (fin.pnl_summary?.net_ebitda_kes || 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatKes(fin.pnl_summary?.net_ebitda_kes)} ({fin.pnl_summary?.profit_margin_pct ?? 0}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                Group Budget vs Actual Performance
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Total Departmental Budgets Allocated</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{formatKes(fin.budget_vs_actual?.allocated_kes)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Actual Expenditure Recorded</span>
                  <span className="font-mono tabular-nums text-slate-700">{formatKes(fin.budget_vs_actual?.actual_kes)}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-600">Budget Utilisation</span>
                  <span className="font-mono tabular-nums text-slate-800">{fin.budget_vs_actual?.utilisation_pct ?? 0}%</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold">
                  <span className="text-slate-900">Remaining Variance</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatKes(fin.budget_vs_actual?.variance_kes)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Approve / Update Department Budget */}
          <form
            ref={budgetHook.formRef}
            noValidate
            onSubmit={handleUpsertBudget}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">Approve / Update Departmental Budget</h3>
            <FormBannerError message={budgetHook.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Department</label>
                <select
                  value={budgetForm.department_code}
                  onChange={(e) => setBudgetForm((f) => ({ ...f, department_code: e.target.value as KlinikDepartmentCode }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {departmentsList.map((d) => (
                    <option key={d.department_code} value={d.department_code}>
                      {d.department_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Fiscal Period (YYYY-MM)</label>
                <input
                  type="text"
                  name="period"
                  value={budgetForm.period}
                  onChange={(e) => {
                    setBudgetForm((f) => ({ ...f, period: e.target.value }));
                    budgetHook.clearFieldError('period');
                  }}
                  className={getInputErrorClass(
                    budgetHook.fieldErrors.period,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={budgetHook.fieldErrors.period} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Allocated Budget (KES) *</label>
                <input
                  type="number"
                  name="allocated_budget_kes"
                  min={0}
                  value={budgetForm.allocated_budget_kes}
                  onChange={(e) => {
                    setBudgetForm((f) => ({ ...f, allocated_budget_kes: e.target.value }));
                    budgetHook.clearFieldError('allocated_budget_kes');
                  }}
                  className={getInputErrorClass(
                    budgetHook.fieldErrors.allocated_budget_kes,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={budgetHook.fieldErrors.allocated_budget_kes} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Actual Expenditure (KES) *</label>
                <input
                  type="number"
                  name="actual_expenditure_kes"
                  min={0}
                  value={budgetForm.actual_expenditure_kes}
                  onChange={(e) => {
                    setBudgetForm((f) => ({ ...f, actual_expenditure_kes: e.target.value }));
                    budgetHook.clearFieldError('actual_expenditure_kes');
                  }}
                  className={getInputErrorClass(
                    budgetHook.fieldErrors.actual_expenditure_kes,
                    'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                  )}
                />
                <FormFieldError message={budgetHook.fieldErrors.actual_expenditure_kes} />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <label className="block font-medium text-slate-700 mb-1">CEO Budget Notes</label>
                <input
                  type="text"
                  value={budgetForm.notes}
                  onChange={(e) => setBudgetForm((f) => ({ ...f, notes: e.target.value }))}
                  placeholder="Approval conditions or cost-control instructions"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <FormSubmitButton
                isSubmitting={budgetHook.isSubmitting}
                isSlow={budgetHook.isSlow}
                label="Save Department Budget"
                loadingLabel="Saving..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              />
            </div>
          </form>

          {budgets.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Approved Departmental Budget Ledger
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Department</th>
                      <th className="px-4 py-2.5">Period</th>
                      <th className="px-4 py-2.5 text-right">Allocated</th>
                      <th className="px-4 py-2.5 text-right">Actual</th>
                      <th className="px-4 py-2.5 text-right">Committed</th>
                      <th className="px-4 py-2.5">Approved By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {budgets.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{b.department_name}</td>
                        <td className="px-4 py-2.5 font-mono">{b.period}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatKes(b.allocated_budget_kes)}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatKes(b.actual_expenditure_kes)}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatKes(b.committed_kes)}</td>
                        <td className="px-4 py-2.5 text-slate-600">{b.approved_by_name || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 5: ENTERPRISE RISK MONITORING */}
      {activeTab === 'ceo:risk' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {riskCategories.map((cat) => (
              <div key={cat.category} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{cat.label}</span>
                  <span
                    className={`text-[11px] uppercase font-bold ${
                      cat.highest_severity === 'critical' || cat.highest_severity === 'high'
                        ? 'text-rose-700'
                        : cat.highest_severity === 'medium'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {cat.highest_severity}
                  </span>
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {cat.live_signals_count} live · {cat.registered_risks_count} registered
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{cat.summary}</p>
              </div>
            ))}
          </div>

          {/* Unresolved Interdepartmental Issues */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Unresolved Interdepartmental Issues &amp; Escalations ({unresolvedIssues.length})
              </h3>
            </div>
            {unresolvedIssues.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No unresolved interdepartmental escalations currently open.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {unresolvedIssues.map((issue) => (
                  <div key={issue.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{issue.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {issue.departments} · {new Date(issue.created_at).toLocaleString()}
                      </div>
                    </div>
                    <span className="uppercase font-semibold text-[11px] text-rose-700 whitespace-nowrap">
                      {issue.severity} · {issue.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Register New Risk + Risk Ledger */}
          <form
            ref={riskHook.formRef}
            noValidate
            onSubmit={handleCreateRisk}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">Log Enterprise Risk to Executive Register</h3>
            <FormBannerError message={riskHook.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Risk Category *</label>
                <select
                  value={riskForm.category}
                  onChange={(e) => setRiskForm((f) => ({ ...f, category: e.target.value as CeoEnterpriseRiskCategory }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {RISK_CATEGORY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Department</label>
                <select
                  value={riskForm.department_code}
                  onChange={(e) => setRiskForm((f) => ({ ...f, department_code: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Group-Wide</option>
                  {departmentsList.map((d) => (
                    <option key={d.department_code} value={d.department_code}>{d.department_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Severity &amp; Likelihood *</label>
                <div className="flex gap-2">
                  <select
                    value={riskForm.severity}
                    onChange={(e) => setRiskForm((f) => ({ ...f, severity: e.target.value as any }))}
                    className="flex-1 px-2 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="low">Low Sev</option>
                    <option value="medium">Med Sev</option>
                    <option value="high">High Sev</option>
                    <option value="critical">Critical</option>
                  </select>
                  <select
                    value={riskForm.likelihood}
                    onChange={(e) => setRiskForm((f) => ({ ...f, likelihood: e.target.value as any }))}
                    className="flex-1 px-2 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="low">Low Prob</option>
                    <option value="medium">Med Prob</option>
                    <option value="high">High Prob</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Risk Title *</label>
                <input
                  type="text"
                  name="title"
                  value={riskForm.title}
                  onChange={(e) => {
                    setRiskForm((f) => ({ ...f, title: e.target.value }));
                    riskHook.clearFieldError('title');
                  }}
                  className={getInputErrorClass(riskHook.fieldErrors.title)}
                />
                <FormFieldError message={riskHook.fieldErrors.title} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <input
                  type="text"
                  name="description"
                  placeholder="Detailed risk description & exposure *"
                  value={riskForm.description}
                  onChange={(e) => {
                    setRiskForm((f) => ({ ...f, description: e.target.value }));
                    riskHook.clearFieldError('description');
                  }}
                  className={getInputErrorClass(riskHook.fieldErrors.description)}
                />
                <FormFieldError message={riskHook.fieldErrors.description} />
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Risk Owner Name"
                  value={riskForm.owner_name}
                  onChange={(e) => setRiskForm((f) => ({ ...f, owner_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <input
                  type="text"
                  name="mitigation_plan"
                  placeholder="Mitigation control plan *"
                  value={riskForm.mitigation_plan}
                  onChange={(e) => {
                    setRiskForm((f) => ({ ...f, mitigation_plan: e.target.value }));
                    riskHook.clearFieldError('mitigation_plan');
                  }}
                  className={getInputErrorClass(riskHook.fieldErrors.mitigation_plan)}
                />
                <FormFieldError message={riskHook.fieldErrors.mitigation_plan} />
              </div>
            </div>
            <FormSubmitButton
              isSubmitting={riskHook.isSubmitting}
              isSlow={riskHook.isSlow}
              label="Record Risk Item"
              loadingLabel="Recording..."
              className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg"
            />
          </form>

          {registeredRisks.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Enterprise Risk Register ({registeredRisks.length})
              </div>
              <div className="divide-y divide-slate-100">
                {registeredRisks.map((r) => (
                  <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{r.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{r.description}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Category: {r.category.replace(/_/g, ' ')} · Severity: <strong className="uppercase">{r.severity}</strong> · Owner: {r.owner_name} · Mitigation: {r.mitigation_plan}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={r.status}
                        onChange={(e) => handleUpdateRiskStatus(r.id, e.target.value as any)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      >
                        <option value="open">Open</option>
                        <option value="mitigating">Mitigating</option>
                        <option value="escalated_to_board">Escalated to Board</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 6: OBJECTIVES & KPI TARGETS */}
      {activeTab === 'ceo:management' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form
              ref={objHook.formRef}
              noValidate
              onSubmit={handleCreateObjective}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold text-slate-900">Assign Strategic Objective to Department</h3>
              <FormBannerError message={objHook.fieldErrors.form} />
              <div>
                <input
                  type="text"
                  name="title"
                  placeholder="Strategic objective headline *"
                  value={objForm.title}
                  onChange={(e) => {
                    setObjForm((f) => ({ ...f, title: e.target.value }));
                    objHook.clearFieldError('title');
                  }}
                  className={getInputErrorClass(objHook.fieldErrors.title)}
                />
                <FormFieldError message={objHook.fieldErrors.title} />
              </div>
              <div>
                <textarea
                  rows={2}
                  name="description"
                  placeholder="Deliverables, milestones, and expected commercial or compliance outcome *"
                  value={objForm.description}
                  onChange={(e) => {
                    setObjForm((f) => ({ ...f, description: e.target.value }));
                    objHook.clearFieldError('description');
                  }}
                  className={getInputErrorClass(objHook.fieldErrors.description)}
                />
                <FormFieldError message={objHook.fieldErrors.description} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={objForm.department_code}
                  onChange={(e) => setObjForm((f) => ({ ...f, department_code: e.target.value as KlinikDepartmentCode }))}
                  className="sm:col-span-2 px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {departmentsList.map((d) => (
                    <option key={d.department_code} value={d.department_code}>{d.department_name}</option>
                  ))}
                </select>
                <div>
                  <input
                    type="number"
                    name="target_value"
                    placeholder="Target Value"
                    value={objForm.target_value}
                    onChange={(e) => {
                      setObjForm((f) => ({ ...f, target_value: e.target.value }));
                      objHook.clearFieldError('target_value');
                    }}
                    className={getInputErrorClass(
                      objHook.fieldErrors.target_value,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={objHook.fieldErrors.target_value} />
                </div>
                <div>
                  <input
                    type="date"
                    name="deadline"
                    value={objForm.deadline}
                    onChange={(e) => {
                      setObjForm((f) => ({ ...f, deadline: e.target.value }));
                      objHook.clearFieldError('deadline');
                    }}
                    className={getInputErrorClass(objHook.fieldErrors.deadline)}
                  />
                  <FormFieldError message={objHook.fieldErrors.deadline} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input
                    type="text"
                    name="target_metric"
                    placeholder="Target Metric (e.g. Onboarding Velocity)"
                    value={objForm.target_metric}
                    onChange={(e) => {
                      setObjForm((f) => ({ ...f, target_metric: e.target.value }));
                      objHook.clearFieldError('target_metric');
                    }}
                    className={getInputErrorClass(objHook.fieldErrors.target_metric)}
                  />
                  <FormFieldError message={objHook.fieldErrors.target_metric} />
                </div>
                <div>
                  <input
                    type="text"
                    name="unit"
                    placeholder="Unit (%, Facilities, KES)"
                    value={objForm.unit}
                    onChange={(e) => {
                      setObjForm((f) => ({ ...f, unit: e.target.value }));
                      objHook.clearFieldError('unit');
                    }}
                    className={getInputErrorClass(objHook.fieldErrors.unit)}
                  />
                  <FormFieldError message={objHook.fieldErrors.unit} />
                </div>
              </div>
              <FormSubmitButton
                isSubmitting={objHook.isSubmitting}
                isSlow={objHook.isSlow}
                label="Assign Strategic Objective"
                loadingLabel="Assigning..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg"
              />
            </form>

            <form
              ref={kpiHook.formRef}
              noValidate
              onSubmit={handleUpsertKpi}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-semibold text-slate-900">Set Departmental KPI Target</h3>
              <FormBannerError message={kpiHook.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={kpiForm.department_code}
                  onChange={(e) => setKpiForm((f) => ({ ...f, department_code: e.target.value as KlinikDepartmentCode }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {departmentsList.map((d) => (
                    <option key={d.department_code} value={d.department_code}>{d.department_name}</option>
                  ))}
                </select>
                <div>
                  <input
                    type="text"
                    name="period"
                    placeholder="Period (e.g. 2026-11)"
                    value={kpiForm.period}
                    onChange={(e) => {
                      setKpiForm((f) => ({ ...f, period: e.target.value }));
                      kpiHook.clearFieldError('period');
                    }}
                    className={getInputErrorClass(
                      kpiHook.fieldErrors.period,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={kpiHook.fieldErrors.period} />
                </div>
              </div>
              <div>
                <input
                  type="text"
                  name="kpi_label"
                  placeholder="KPI Label (e.g. On-Time Order Fulfilment SLA)"
                  value={kpiForm.kpi_label}
                  onChange={(e) => {
                    setKpiForm((f) => ({ ...f, kpi_label: e.target.value }));
                    kpiHook.clearFieldError('kpi_label');
                  }}
                  className={getInputErrorClass(kpiHook.fieldErrors.kpi_label)}
                />
                <FormFieldError message={kpiHook.fieldErrors.kpi_label} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Unit (%, KES)"
                  value={kpiForm.unit}
                  onChange={(e) => setKpiForm((f) => ({ ...f, unit: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
                <div>
                  <input
                    type="number"
                    name="target_value"
                    placeholder="Target Value"
                    value={kpiForm.target_value}
                    onChange={(e) => {
                      setKpiForm((f) => ({ ...f, target_value: e.target.value }));
                      kpiHook.clearFieldError('target_value');
                    }}
                    className={getInputErrorClass(
                      kpiHook.fieldErrors.target_value,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={kpiHook.fieldErrors.target_value} />
                </div>
                <div>
                  <input
                    type="number"
                    name="actual_value"
                    placeholder="Actual Value"
                    value={kpiForm.actual_value}
                    onChange={(e) => {
                      setKpiForm((f) => ({ ...f, actual_value: e.target.value }));
                      kpiHook.clearFieldError('actual_value');
                    }}
                    className={getInputErrorClass(
                      kpiHook.fieldErrors.actual_value,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={kpiHook.fieldErrors.actual_value} />
                </div>
              </div>
              <FormSubmitButton
                isSubmitting={kpiHook.isSubmitting}
                isSlow={kpiHook.isSlow}
                label="Save KPI Target"
                loadingLabel="Saving..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg"
              />
            </form>
          </div>

          {/* Strategic Objectives Tracker */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Assigned Strategic Objectives ({objectives.length})
            </div>
            {objectives.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No executive objectives assigned yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {objectives.map((obj) => (
                  <div key={obj.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{obj.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{obj.description}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Dept: {obj.department_name} · Metric: {obj.target_metric} ({obj.actual_value}/{obj.target_value} {obj.unit}) · Deadline: {obj.deadline} · Progress: {obj.progress_pct}%
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={obj.status}
                        onChange={(e) => handleUpdateObjectiveStatus(obj.id, e.target.value as any)}
                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      >
                        <option value="on_track">On Track</option>
                        <option value="at_risk">At Risk</option>
                        <option value="behind">Behind</option>
                        <option value="corrective_action_required">Corrective Action Required</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* KPI Targets Table */}
          {kpiTargets.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Department KPI Targets ({kpiTargets.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Department</th>
                      <th className="px-4 py-2.5">KPI</th>
                      <th className="px-4 py-2.5">Period</th>
                      <th className="px-4 py-2.5 text-right">Target</th>
                      <th className="px-4 py-2.5 text-right">Actual</th>
                      <th className="px-4 py-2.5 text-right">Achievement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kpiTargets.map((k) => (
                      <tr key={k.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{k.department_name}</td>
                        <td className="px-4 py-2.5 text-slate-800">{k.kpi_label}</td>
                        <td className="px-4 py-2.5 font-mono">{k.period}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{k.target_value} {k.unit}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{k.actual_value} {k.unit}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">{k.achievement_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 7: MANDATORY DEPARTMENT HEAD REPORTS */}
      {activeTab === 'ceo:reports' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Consolidated Department Head Mandatory Reports ({filteredReports.length})
              </h2>
              <p className="text-xs text-slate-500">
                Weekly progress, monthly KPIs, budgets, quarterly strategies, and risk escalations submitted directly to CEO – Klinik Group.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={reportDeptFilter}
                onChange={(e) => setReportDeptFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Departments</option>
                {departmentsList.map((d) => (
                  <option key={d.department_code} value={d.department_code}>{d.department_name}</option>
                ))}
              </select>
              <select
                value={reportTypeFilter}
                onChange={(e) => setReportTypeFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Report Types</option>
                {Object.entries(REPORT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <select
                value={reportStatusFilter}
                onChange={(e) => setReportStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="approved">Approved</option>
                <option value="revision_requested">Revision Requested</option>
                <option value="corrective_action_ordered">CAPA Ordered</option>
                <option value="escalated_to_board">Escalated to Board</option>
              </select>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredReports.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No Department Head reports matching the active filters.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredReports.map((rep) => (
                  <div key={rep.id} className="p-5 space-y-2 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-sm text-slate-900">{rep.title}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {rep.department_name} · Head: <span className="font-medium text-slate-800">{rep.submitted_by_name}</span> ·{' '}
                          {REPORT_TYPE_LABELS[rep.report_type]} · Period: <span className="font-mono">{rep.reporting_period}</span> ·{' '}
                          {new Date(rep.submitted_at).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`uppercase font-bold text-[11px] ${
                            rep.status === 'approved'
                              ? 'text-emerald-700'
                              : rep.status === 'corrective_action_ordered' || rep.status === 'escalated_to_board'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {rep.status.replace(/_/g, ' ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewingReport(rep);
                            setReviewForm({
                              status: 'approved',
                              ceo_review_notes: rep.ceo_review_notes || '',
                              create_capa_task: false,
                              capa_deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                            });
                          }}
                          className="px-3 py-1.5 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Review &amp; Act
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{rep.executive_summary}</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] text-slate-600 pt-1">
                      <div><strong>Achievements:</strong> {rep.key_achievements}</div>
                      {rep.budget_allocated_kes != null && (
                        <div className="font-mono tabular-nums">
                          <strong>Budget:</strong> Allocated {formatKes(rep.budget_allocated_kes)} / Utilised {formatKes(rep.budget_utilised_kes)}
                        </div>
                      )}
                      {rep.risks_and_incidents && <div><strong>Risks/Incidents:</strong> {rep.risks_and_incidents}</div>}
                      {rep.interdepartmental_issues && <div><strong>Interdepartmental Issues:</strong> {rep.interdepartmental_issues}</div>}
                      {rep.requested_ceo_decisions && <div><strong>Requested CEO Decisions:</strong> {rep.requested_ceo_decisions}</div>}
                      {rep.ceo_review_notes && <div className="text-slate-900"><strong>CEO Feedback:</strong> {rep.ceo_review_notes}</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 8: EXECUTIVE TASKS & CAPA */}
      {activeTab === 'ceo:tasks' && (
        <div className="space-y-5">
          <form
            ref={taskHook.formRef}
            noValidate
            onSubmit={handleCreateTask}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
          >
            <h3 className="text-sm font-semibold text-slate-900">Issue Executive Directive / CAPA to Department Head</h3>
            <FormBannerError message={taskHook.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Directive Title *</label>
                <input
                  type="text"
                  name="title"
                  value={taskForm.title}
                  onChange={(e) => {
                    setTaskForm((f) => ({ ...f, title: e.target.value }));
                    taskHook.clearFieldError('title');
                  }}
                  className={getInputErrorClass(taskHook.fieldErrors.title)}
                />
                <FormFieldError message={taskHook.fieldErrors.title} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Department *</label>
                <select
                  value={taskForm.department_code}
                  onChange={(e) => setTaskForm((f) => ({ ...f, department_code: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {departmentsList.map((d) => (
                    <option key={d.department_code} value={d.department_code}>{d.department_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Priority &amp; Deadline *</label>
                <div className="flex gap-2">
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm((f) => ({ ...f, priority: e.target.value as any }))}
                    className="px-2 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                  <div className="flex-1">
                    <input
                      type="date"
                      name="deadline"
                      value={taskForm.deadline}
                      onChange={(e) => {
                        setTaskForm((f) => ({ ...f, deadline: e.target.value }));
                        taskHook.clearFieldError('deadline');
                      }}
                      className={getInputErrorClass(
                        taskHook.fieldErrors.deadline,
                        'w-full px-2 py-2 border rounded-lg focus:outline-none'
                      )}
                    />
                    <FormFieldError message={taskHook.fieldErrors.deadline} />
                  </div>
                </div>
              </div>
            </div>
            <div>
              <textarea
                rows={2}
                name="description"
                placeholder="Required action, SLA, and reporting expectations"
                value={taskForm.description}
                onChange={(e) => {
                  setTaskForm((f) => ({ ...f, description: e.target.value }));
                  taskHook.clearFieldError('description');
                }}
                className={getInputErrorClass(taskHook.fieldErrors.description)}
              />
              <FormFieldError message={taskHook.fieldErrors.description} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <select
                value={taskForm.task_type}
                onChange={(e) => setTaskForm((f) => ({ ...f, task_type: e.target.value as any }))}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="executive_action">Executive Action</option>
                <option value="corrective_action_plan">Corrective &amp; Preventive Action (CAPA)</option>
                <option value="interdepartmental_resolution">Interdepartmental Resolution</option>
                <option value="strategy_execution">Strategy Execution</option>
              </select>
              <FormSubmitButton
                isSubmitting={taskHook.isSubmitting}
                isSlow={taskHook.isSlow}
                label="Assign Executive Task"
                loadingLabel="Assigning..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg"
              />
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Executive Action Tasks &amp; CAPAs ({execTasks.length})
            </div>
            {execTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No executive tasks assigned yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {execTasks.map((t) => (
                  <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {t.task_type === 'corrective_action_plan' ? '[CAPA] ' : ''}
                        {t.title}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{t.description}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Dept: {t.department_name} · Priority: <strong className="uppercase">{t.priority}</strong> · Deadline: {t.deadline} · Progress: {t.progress_pct}%
                      </div>
                      {t.department_update_notes && (
                        <div className="text-[11px] text-slate-700 mt-1">Head Update: {t.department_update_notes}</div>
                      )}
                    </div>
                    <span className="uppercase font-bold text-[11px] text-slate-800 whitespace-nowrap">
                      {t.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 9: EXECUTIVE DECISIONS & BOARD ESCALATIONS */}
      {activeTab === 'ceo:decisions' && (
        <div className="space-y-5">
          <form
            ref={decisionHook.formRef}
            noValidate
            onSubmit={handleCreateDecision}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Record Executive Decision / Board Escalation</h3>
              <span className="font-mono text-[11px] text-slate-500">
                CEO Delegated Limit: {formatKes(ceoProfile?.delegated_approval_limit_kes)}
              </span>
            </div>
            <FormBannerError message={decisionHook.fieldErrors.form} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Decision Title *</label>
                <input
                  type="text"
                  name="title"
                  value={decisionForm.title}
                  onChange={(e) => {
                    setDecisionForm((f) => ({ ...f, title: e.target.value }));
                    decisionHook.clearFieldError('title');
                  }}
                  className={getInputErrorClass(decisionHook.fieldErrors.title)}
                />
                <FormFieldError message={decisionHook.fieldErrors.title} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Category *</label>
                <select
                  value={decisionForm.category}
                  onChange={(e) => setDecisionForm((f) => ({ ...f, category: e.target.value as any }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="operational_plan_approval">Operational Plan Approval</option>
                  <option value="budget_approval">Budget Approval</option>
                  <option value="delegated_authority_approval">Delegated Authority Approval</option>
                  <option value="corrective_action_directive">Corrective Action Directive</option>
                  <option value="policy_directive">Policy Directive</option>
                  <option value="board_escalation">Board Escalation</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Financial Impact (KES)</label>
                <input
                  type="number"
                  min={0}
                  value={decisionForm.financial_impact_kes}
                  onChange={(e) => setDecisionForm((f) => ({ ...f, financial_impact_kes: e.target.value }))}
                  placeholder="Optional"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={decisionForm.department_code}
                onChange={(e) => setDecisionForm((f) => ({ ...f, department_code: e.target.value }))}
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white h-fit"
              >
                <option value="">Group-Wide</option>
                {departmentsList.map((d) => (
                  <option key={d.department_code} value={d.department_code}>{d.department_name}</option>
                ))}
              </select>
              <div>
                <input
                  type="text"
                  name="summary"
                  placeholder="Executive summary of decision *"
                  value={decisionForm.summary}
                  onChange={(e) => {
                    setDecisionForm((f) => ({ ...f, summary: e.target.value }));
                    decisionHook.clearFieldError('summary');
                  }}
                  className={getInputErrorClass(decisionHook.fieldErrors.summary)}
                />
                <FormFieldError message={decisionHook.fieldErrors.summary} />
              </div>
              <div>
                <input
                  type="text"
                  name="rationale"
                  placeholder="Governance rationale *"
                  value={decisionForm.rationale}
                  onChange={(e) => {
                    setDecisionForm((f) => ({ ...f, rationale: e.target.value }));
                    decisionHook.clearFieldError('rationale');
                  }}
                  className={getInputErrorClass(decisionHook.fieldErrors.rationale)}
                />
                <FormFieldError message={decisionHook.fieldErrors.rationale} />
              </div>
            </div>
            <div className="flex items-center justify-end">
              <FormSubmitButton
                isSubmitting={decisionHook.isSubmitting}
                isSlow={decisionHook.isSlow}
                label="Record Decision"
                loadingLabel="Recording..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg"
              />
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Executive Decisions &amp; Board Escalations Register ({decisions.length})
            </div>
            {decisions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No executive decisions logged yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {decisions.map((dec) => (
                  <div key={dec.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {dec.decision_number} · {dec.title}
                      </div>
                      <div className="text-[11px] text-slate-700 mt-0.5">{dec.summary}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Category: {dec.category.replace(/_/g, ' ')} · Decided by {dec.decided_by_name} ·{' '}
                        {new Date(dec.decided_at).toLocaleString()}
                        {dec.financial_impact_kes != null ? ` · Impact: ${formatKes(dec.financial_impact_kes)}` : ''}
                        {dec.board_packet_ref ? ` · Board Ref: ${dec.board_packet_ref}` : ''}
                      </div>
                    </div>
                    <span
                      className={`uppercase font-bold text-[11px] whitespace-nowrap ${
                        dec.status === 'escalated_to_board' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {dec.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 10: IMMUTABLE EXECUTIVE AUDIT LOG */}
      {activeTab === 'ceo:audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Immutable Executive Audit Trail ({auditLogs.length})
            </h2>
            <p className="text-xs text-slate-500">
              Tamper-evident SHA-256 hash-chained log of all CEO executive actions, report reviews, Board escalations, and blocked access attempts.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Details</th>
                  <th className="px-4 py-2.5">Outcome</th>
                  <th className="px-4 py-2.5">Integrity Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900">{log.user_name}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{log.role}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-800">{log.action}</td>
                    <td className="px-4 py-2.5 text-slate-600 max-w-md">{log.details}</td>
                    <td
                      className={`px-4 py-2.5 uppercase font-bold text-[11px] ${
                        log.outcome === 'allowed' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {log.outcome}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {log.integrity_hash.slice(0, 12)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: CEO REPORT REVIEW & CAPA */}
      {reviewingReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Review Report — {reviewingReport.department_name}
              </h3>
              <button
                type="button"
                onClick={() => setReviewingReport(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
              <div className="font-semibold text-slate-900">{reviewingReport.title}</div>
              <div className="text-slate-600">{reviewingReport.executive_summary}</div>
            </div>
            <form ref={reviewHook.formRef} noValidate onSubmit={handleReviewReport} className="space-y-3">
              <FormBannerError message={reviewHook.fieldErrors.form} />
              <div>
                <label className="block font-medium text-slate-700 mb-1">Executive Decision *</label>
                <select
                  value={reviewForm.status}
                  onChange={(e) => setReviewForm((f) => ({ ...f, status: e.target.value as any }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="approved">Approve Report</option>
                  <option value="revision_requested">Request Revisions</option>
                  <option value="corrective_action_ordered">Order Corrective Action (CAPA)</option>
                  <option value="escalated_to_board">Escalate to Board</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">CEO Review Feedback *</label>
                <textarea
                  rows={3}
                  name="ceo_review_notes"
                  value={reviewForm.ceo_review_notes}
                  onChange={(e) => {
                    setReviewForm((f) => ({ ...f, ceo_review_notes: e.target.value }));
                    reviewHook.clearFieldError('ceo_review_notes');
                  }}
                  placeholder="Provide executive guidance, approvals, or corrective action instructions"
                  className={getInputErrorClass(reviewHook.fieldErrors.ceo_review_notes)}
                />
                <FormFieldError message={reviewHook.fieldErrors.ceo_review_notes} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reviewForm.create_capa_task}
                    onChange={(e) => setReviewForm((f) => ({ ...f, create_capa_task: e.target.checked }))}
                  />
                  <span>Create formal CAPA Task</span>
                </label>
                {reviewForm.create_capa_task && (
                  <input
                    type="date"
                    value={reviewForm.capa_deadline}
                    onChange={(e) => setReviewForm((f) => ({ ...f, capa_deadline: e.target.value }))}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    reviewHook.resetFormState();
                    setReviewingReport(null);
                  }}
                  disabled={reviewHook.isSubmitting}
                  className="px-4 py-2 border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={reviewHook.isSubmitting}
                  isSlow={reviewHook.isSlow}
                  label="Submit Executive Review"
                  loadingLabel="Submitting..."
                  className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
