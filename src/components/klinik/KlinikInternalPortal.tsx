import React, { useEffect, useState, useMemo } from 'react';
import {
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Lock,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  Users,
  AlertTriangle,
  ArrowRightLeft,
  Megaphone,
  Search,
  X,
} from 'lucide-react';
import {
  KlinikCommercialLead,
  KlinikCrossDeptHandover,
  KlinikDepartmentAnnouncement,
  KlinikDepartmentCode,
  KlinikDepartmentTask,
  KlinikEscalationRecord,
  KlinikFinancialApprovalRequest,
  KlinikHandoverRouteCode,
  KlinikInternalNotification,
  KlinikInternalStaffProfile,
  KlinikModuleCode,
  KlinikPermissionAction,
  KlinikStaffAuditLog,
  ResolvedKlinikInternalContext,
  CeoDepartmentReport,
  CeoReportType,
  CeoStrategicObjective,
  CeoDepartmentKpiTarget,
  CeoExecutiveTask,
  KlinikGroupCeoProfile,
} from '../../types';
import { api } from '../../services/api';
import { KLINIK_HANDOVER_ROUTES } from '../../data/defaultKlinikInternal';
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

interface KlinikInternalPortalProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export const KlinikInternalPortal: React.FC<KlinikInternalPortalProps> = ({
  activeTab,
  onTabChange,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [context, setContext] = useState<ResolvedKlinikInternalContext | null>(null);
  const [teamMembers, setTeamMembers] = useState<KlinikInternalStaffProfile[]>([]);
  const [notifications, setNotifications] = useState<KlinikInternalNotification[]>([]);
  const [announcements, setAnnouncements] = useState<KlinikDepartmentAnnouncement[]>([]);
  const [deptReport, setDeptReport] = useState<any>(null);
  const [handovers, setHandovers] = useState<KlinikCrossDeptHandover[]>([]);
  const [tasks, setTasks] = useState<KlinikDepartmentTask[]>([]);
  const [escalations, setEscalations] = useState<KlinikEscalationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<KlinikStaffAuditLog[]>([]);

  // Department-specific operational datasets
  const [bdLeads, setBdLeads] = useState<KlinikCommercialLead[]>([]);
  const [csOverview, setCsOverview] = useState<{ facilities: any[]; onboarding_tasks: any[]; feedback: any[] } | null>(null);
  const [poOverview, setPoOverview] = useState<{ pharmacies: any[]; order_summaries: any[] } | null>(null);
  const [loOverview, setLoOverview] = useState<{ deliveries: any[]; fleet_partners: any[]; exceptions: any[]; proofs_count: number } | null>(null);
  const [cgOverview, setCgOverview] = useState<{ professionals: any[]; centres: any[] } | null>(null);
  const [finOverview, setFinOverview] = useState<{
    financial_requests: KlinikFinancialApprovalRequest[];
    wallets_count: number;
    total_wallet_balance_kes: number;
    outstanding_debt_kes: number;
    reconciliation_queue_count: number;
  } | null>(null);

  // Scoped Clinical Governance Inspection
  const [inspectionReason, setInspectionReason] = useState('');
  const [inspectionRecords, setInspectionRecords] = useState<any[] | null>(null);

  // Report controls
  const [reportRange, setReportRange] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom'>('monthly');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Action forms
  const [newLead, setNewLead] = useState({
    lead_type: 'pharmacy' as KlinikCommercialLead['lead_type'],
    organization_name: '',
    contact_person: '',
    contact_email: '',
    contact_phone: '',
    county: 'Nairobi County',
    estimated_monthly_value_kes: 15000,
    notes: '',
  });
  const [newFinReq, setNewFinReq] = useState({
    request_type: 'refund' as KlinikFinancialApprovalRequest['request_type'],
    facility_name: '',
    amount_kes: '',
    reference_code: '',
    justification: '',
  });
  const [newHandover, setNewHandover] = useState({
    route_code: '' as KlinikHandoverRouteCode | '',
    subject: '',
    facility_name: '',
    summary: '',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
  });
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
    assigned_to_staff_id: '',
  });
  const [newEscalation, setNewEscalation] = useState({
    target_department: 'customer_success' as KlinikDepartmentCode,
    title: '',
    description: '',
    severity: 'high' as 'medium' | 'high' | 'critical',
  });
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: '',
    message: '',
    priority: 'normal' as 'normal' | 'important',
  });

  // Department Head -> CEO – Klinik Group Mandatory Reporting & Directives
  const [activeCeo, setActiveCeo] = useState<KlinikGroupCeoProfile | null>(null);
  const [ceoObjectives, setCeoObjectives] = useState<CeoStrategicObjective[]>([]);
  const [ceoKpis, setCeoKpis] = useState<CeoDepartmentKpiTarget[]>([]);
  const [ceoExecTasks, setCeoExecTasks] = useState<CeoExecutiveTask[]>([]);
  const [ceoReports, setCeoReports] = useState<CeoDepartmentReport[]>([]);
  const [ceoReportForm, setCeoReportForm] = useState({
    report_type: 'weekly_progress' as CeoReportType,
    reporting_period: new Date().toISOString().slice(0, 10),
    title: '',
    executive_summary: '',
    key_achievements: '',
    budget_allocated_kes: '',
    budget_utilised_kes: '',
    risks_and_incidents: '',
    interdepartmental_issues: '',
    requested_ceo_decisions: '',
  });

  const leadForm = useCreateForm<
    'organization_name' | 'contact_person' | 'contact_phone' | 'contact_email'
  >();
  const inspectionForm = useCreateForm<'inspection_reason'>();
  const finReqForm = useCreateForm<'reference_code' | 'amount_kes' | 'justification'>();
  const handoverForm = useCreateForm<'route_code' | 'subject' | 'summary'>();
  const taskForm = useCreateForm<'title' | 'description'>();
  const escalationForm = useCreateForm<'title' | 'description'>();
  const announcementForm = useCreateForm<'title' | 'message'>();
  const ceoReportSubmitForm = useCreateForm<
    'reporting_period' | 'title' | 'executive_summary' | 'key_achievements'
  >();

  const showToast = (msg: string) => {
    setToast(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setToast(null), 4000);
  };

  const can = (module: KlinikModuleCode, action: KlinikPermissionAction = 'view'): boolean => {
    if (!context) return false;
    const entry = context.effective_permissions.find((p) => p.module === module);
    return Boolean(entry && entry.actions.includes(action));
  };

  const loadWorkspace = async () => {
    setLoading(true);
    setError(null);
    try {
      const ctxRes = await api.getKlinikMyContext();
      if (!ctxRes.context) {
        throw new Error('Internal staff profile context not found.');
      }
      const ctx = ctxRes.context;
      setContext(ctx);
      setTeamMembers(ctxRes.team_members || []);

      const hasPerm = (m: KlinikModuleCode, a: KlinikPermissionAction = 'view') =>
        ctx.effective_permissions.some((p) => p.module === m && p.actions.includes(a));

      const defaultRoute = KLINIK_HANDOVER_ROUTES.find(
        (r) => r.source_department === ctx.department.code
      );
      if (defaultRoute && !newHandover.route_code) {
        setNewHandover((h) => ({ ...h, route_code: defaultRoute.route_code }));
      }

      const [notifRes, annRes, handRes, taskRes, escRes, repRes, audRes] = await Promise.all([
        api.getKlinikNotifications().catch(() => ({ notifications: [] })),
        api.getKlinikAnnouncements().catch(() => ({ announcements: [] })),
        hasPerm('dept_handovers') ? api.getKlinikHandovers().catch(() => ({ handovers: [] })) : Promise.resolve({ handovers: [] }),
        hasPerm('dept_tasks') ? api.getKlinikTasks().catch(() => ({ tasks: [] })) : Promise.resolve({ tasks: [] }),
        hasPerm('dept_escalations') ? api.getKlinikEscalations().catch(() => ({ escalations: [] })) : Promise.resolve({ escalations: [] }),
        hasPerm('dept_reports')
          ? api.getKlinikDepartmentReport(ctx.department.code, {
              range: reportRange,
              start_date: reportRange === 'custom' ? customStart : undefined,
              end_date: reportRange === 'custom' ? customEnd : undefined,
            }).catch(() => null)
          : Promise.resolve(null),
        api.getKlinikAuditLogs().catch(() => ({ logs: [] })),
      ]);

      setNotifications(notifRes.notifications || []);
      setAnnouncements(annRes.announcements || []);
      setHandovers(handRes.handovers || []);
      setTasks(taskRes.tasks || []);
      setEscalations(escRes.escalations || []);
      setDeptReport(repRes);
      setAuditLogs(audRes.logs || []);

      // Load department-scoped operational feeds strictly based on effective permissions
      if (hasPerm('bd_leads')) {
        api.getKlinikBdLeads().then((r) => setBdLeads(r.leads || [])).catch(() => {});
      }
      if (hasPerm('cs_onboarding')) {
        api.getKlinikCsOverview().then(setCsOverview).catch(() => {});
      }
      if (hasPerm('po_facilities')) {
        api.getKlinikPoOverview().then(setPoOverview).catch(() => {});
      }
      if (hasPerm('lo_deliveries')) {
        api.getKlinikLoOverview().then(setLoOverview).catch(() => {});
      }
      if (hasPerm('cg_credentials')) {
        api.getKlinikCgOverview().then(setCgOverview).catch(() => {});
      }
      if (hasPerm('fin_dashboard')) {
        api.getKlinikFinOverview().then(setFinOverview).catch(() => {});
      }

      api
        .getCeoMyDepartmentDirectives()
        .then((dirRes) => {
          setActiveCeo(dirRes.active_ceo || null);
          setCeoObjectives(dirRes.objectives || []);
          setCeoKpis(dirRes.kpis || []);
          setCeoExecTasks(dirRes.executive_tasks || []);
          setCeoReports(dirRes.reports || []);
        })
        .catch(() => {});
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, []);

  const unreadNotifs = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);
  const myAssignedTasks = useMemo(
    () => tasks.filter((t) => t.assigned_to_staff_id === context?.staff.id || !t.assigned_to_staff_id),
    [tasks, context?.staff.id]
  );

  const outboundRoutes = useMemo(() => {
    if (!context) return [];
    return KLINIK_HANDOVER_ROUTES.filter((r) => r.source_department === context.department.code);
  }, [context]);

  const handleMarkNotifRead = async (id: string) => {
    await api.markKlinikNotificationRead(id).catch(() => {});
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = leadForm.validateFields([
      { field: 'organization_name', value: newLead.organization_name, required: true },
      { field: 'contact_person', value: newLead.contact_person, required: true },
      { field: 'contact_phone', value: newLead.contact_phone, required: true, type: 'phone' },
      { field: 'contact_email', value: newLead.contact_email, type: 'email' },
    ]);
    if (!ok) return;

    await leadForm.runSubmit(async () => {
      await api.createKlinikBdLead(newLead);
      setNewLead({
        lead_type: 'pharmacy',
        organization_name: '',
        contact_person: '',
        contact_email: '',
        contact_phone: '',
        county: 'Nairobi County',
        estimated_monthly_value_kes: 15000,
        notes: '',
      });
      leadForm.resetFormState();
      await loadWorkspace();
      showToast('Commercial lead created.');
    });
  };

  const handleAdvanceLeadStage = async (leadId: string, stage: KlinikCommercialLead['stage']) => {
    try {
      await api.updateKlinikBdLead(leadId, { stage });
      await loadWorkspace();
      showToast(`Lead updated to ${stage.replace(/_/g, ' ')}.`);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleCredentialDecision = async (profId: string, decision: 'verified' | 'rejected') => {
    try {
      await api.decideKlinikCgCredential(profId, decision);
      await loadWorkspace();
      showToast(`Practitioner credential marked ${decision.toUpperCase()}.`);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleRunClinicalInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = inspectionForm.validateFields([
      { field: 'inspection_reason', value: inspectionReason, required: true },
    ]);
    if (!ok) return;

    await inspectionForm.runSubmit(async () => {
      const res = await api.getKlinikCgClinicalInspection(inspectionReason.trim());
      setInspectionRecords(res.records || []);
      await loadWorkspace();
      showToast('Clinical governance inspection logged and opened.');
    });
  };

  const handleSubmitFinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = finReqForm.validateFields([
      { field: 'reference_code', value: newFinReq.reference_code, required: true },
      {
        field: 'amount_kes',
        value: newFinReq.amount_kes,
        required: true,
        custom: (val) => (Number(val) > 0 ? null : 'Enter a valid amount greater than 0'),
      },
      { field: 'justification', value: newFinReq.justification, required: true },
    ]);
    if (!ok) return;

    await finReqForm.runSubmit(async () => {
      await api.createKlinikFinRequest({
        request_type: newFinReq.request_type,
        facility_name: newFinReq.facility_name || undefined,
        amount_kes: Number(newFinReq.amount_kes),
        reference_code: newFinReq.reference_code,
        justification: newFinReq.justification,
      });
      setNewFinReq({ request_type: 'refund', facility_name: '', amount_kes: '', reference_code: '', justification: '' });
      finReqForm.resetFormState();
      await loadWorkspace();
      showToast('Financial adjustment/refund prepared and queued for separate Checker approval.');
    });
  };

  const handleReviewFinRequest = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await api.reviewKlinikFinRequest(id, decision);
      await loadWorkspace();
      showToast(`Financial request ${decision}.`);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleSubmitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!context) return;
    const ok = handoverForm.validateFields([
      { field: 'route_code', value: newHandover.route_code, required: true },
      { field: 'subject', value: newHandover.subject, required: true },
      { field: 'summary', value: newHandover.summary, required: true },
    ]);
    if (!ok) return;
    const route = KLINIK_HANDOVER_ROUTES.find((r) => r.route_code === newHandover.route_code);
    if (!route) return;

    await handoverForm.runSubmit(async () => {
      await api.submitKlinikHandover({
        route_code: route.route_code,
        source_department: context.department.code,
        target_department: route.target_department,
        subject: newHandover.subject,
        facility_name: newHandover.facility_name || undefined,
        summary: newHandover.summary,
        priority: newHandover.priority,
      });
      setNewHandover((h) => ({ ...h, subject: '', facility_name: '', summary: '' }));
      handoverForm.resetFormState();
      await loadWorkspace();
      showToast(`Handover dispatched to ${route.target_department.replace(/_/g, ' ')}.`);
    });
  };

  const handleUpdateHandoverStatus = async (id: string, status: KlinikCrossDeptHandover['status']) => {
    try {
      await api.updateKlinikHandover(id, { status });
      await loadWorkspace();
      showToast(`Handover updated to ${status.replace(/_/g, ' ')}.`);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = taskForm.validateFields([
      { field: 'title', value: newTask.title, required: true },
      { field: 'description', value: newTask.description, required: true },
    ]);
    if (!ok) return;

    await taskForm.runSubmit(async () => {
      await api.createKlinikTask({
        title: newTask.title,
        description: newTask.description,
        priority: newTask.priority,
        assigned_to_staff_id: newTask.assigned_to_staff_id || undefined,
      });
      setNewTask({ title: '', description: '', priority: 'medium', assigned_to_staff_id: '' });
      taskForm.resetFormState();
      await loadWorkspace();
      showToast('Department task created.');
    });
  };

  const handleUpdateTaskStatus = async (id: string, status: KlinikDepartmentTask['status']) => {
    try {
      await api.updateKlinikTask(id, { status });
      await loadWorkspace();
      showToast(`Task marked ${status.replace(/_/g, ' ')}.`);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  const handleCreateEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = escalationForm.validateFields([
      { field: 'title', value: newEscalation.title, required: true },
      { field: 'description', value: newEscalation.description, required: true },
    ]);
    if (!ok) return;

    await escalationForm.runSubmit(async () => {
      await api.createKlinikEscalation(newEscalation);
      setNewEscalation({ target_department: 'customer_success', title: '', description: '', severity: 'high' });
      escalationForm.resetFormState();
      await loadWorkspace();
      showToast('Escalation submitted.');
    });
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = announcementForm.validateFields([
      { field: 'title', value: newAnnouncement.title, required: true },
      { field: 'message', value: newAnnouncement.message, required: true },
    ]);
    if (!ok) return;

    await announcementForm.runSubmit(async () => {
      await api.createKlinikAnnouncement(newAnnouncement);
      setNewAnnouncement({ title: '', message: '', priority: 'normal' });
      announcementForm.resetFormState();
      await loadWorkspace();
      showToast('Department announcement posted.');
    });
  };

  const handleExportDeptCsv = async () => {
    if (!context) return;
    try {
      const csv = await api.downloadKlinikCsv('report', {
        range: reportRange,
        department_code: context.department.code,
        start_date: reportRange === 'custom' ? customStart : undefined,
        end_date: reportRange === 'custom' ? customEnd : undefined,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `klinik-${context.department.code}-report.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Department report exported as CSV.');
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    }
  };

  if (loading && !context) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
        Loading your Klinik Internal Department workspace...
      </div>
    );
  }

  if (!context) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-rose-500 mx-auto" />
        <div className="text-sm font-semibold text-slate-900">Internal Staff Access Unavailable</div>
        <p className="text-xs text-rose-700">{error || 'Unable to resolve active Klinik internal staff profile.'}</p>
      </div>
    );
  }

  const { staff, department, reporting_manager } = context;
  const isHead = staff.permission_level === 'department_head';

  return (
    <div className="space-y-5">
      {/* Staff Identity & Department Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          {staff.profile_photo_url ? (
            <img
              src={staff.profile_photo_url}
              alt={staff.full_name}
              decoding="async"
              className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm shrink-0">
              {staff.full_name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                Welcome, {staff.full_name}
              </h1>
              <span className="font-mono text-xs text-slate-500">{staff.employee_id}</span>
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              <span className="font-semibold text-slate-800">{department.name}</span> · {staff.job_title} ({staff.permission_level.replace('_', ' ')})
              {isHead
                ? ` · Reports directly to CEO – Klinik Group (${activeCeo?.full_name || 'Office of the Group CEO'})`
                : reporting_manager
                ? ` · Reports to ${reporting_manager.full_name}`
                : ' · Reports to Klinik Group Executive'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1 max-w-3xl">{department.mandate}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={loadWorkspace}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('klinik:workspace')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Open {department.name} Workspace</span>
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toast}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* VIEW 1: INTERNAL STAFF HOME */}
      {activeTab === 'klinik:home' && (
        <div className="space-y-5">
          {/* Live Department KPIs */}
          {deptReport?.kpis && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {deptReport.kpis.map((k: any) => (
                <div key={k.key} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">{k.label}</div>
                  <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">{k.value}</div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Pending Actions & Assigned Tasks */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900">Assigned Tasks &amp; Pending Actions</h2>
                <button
                  type="button"
                  onClick={() => onTabChange('klinik:tasks')}
                  className="text-xs font-medium text-cyan-700 hover:underline cursor-pointer"
                >
                  View all ({tasks.length}) →
                </button>
              </div>
              {myAssignedTasks.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No open department tasks assigned to you right now.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myAssignedTasks.slice(0, 6).map((t) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{t.title}</div>
                        <div className="text-[11px] text-slate-500">{t.description}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] uppercase text-slate-600">{t.status}</span>
                        {t.status !== 'completed' && can('dept_tasks', 'edit') && (
                          <button
                            type="button"
                            onClick={() => handleUpdateTaskStatus(t.id, 'completed')}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-medium cursor-pointer"
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Notifications & Announcements */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-semibold text-slate-900">Notifications ({unreadNotifs})</h2>
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500">No new notifications.</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {notifications.slice(0, 6).map((n) => (
                    <div key={n.id} className={`p-2.5 rounded-lg border text-xs ${n.read ? 'bg-white border-slate-100 text-slate-500' : 'bg-slate-50 border-slate-200 text-slate-900'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{n.title}</span>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkNotifRead(n.id)}
                            className="text-[11px] text-cyan-700 hover:underline cursor-pointer shrink-0"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] mt-0.5">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-800 mb-2">Department Announcements</h3>
                {announcements.length === 0 ? (
                  <p className="text-xs text-slate-500">No announcements posted.</p>
                ) : (
                  <div className="space-y-2">
                    {announcements.slice(0, 3).map((a) => (
                      <div key={a.id} className="text-xs border border-slate-100 rounded-lg p-2.5">
                        <div className="font-semibold text-slate-900">{a.title}</div>
                        <p className="text-[11px] text-slate-600 mt-0.5">{a.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Access Scope & Mandate Summary */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Department Responsibilities</h3>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                {department.responsibilities.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-rose-800 mb-2">Department Isolation Boundaries</h3>
              <ul className="list-disc pl-4 space-y-1 text-slate-600">
                {department.restrictions.map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DEPARTMENT WORKSPACE */}
      {activeTab === 'klinik:workspace' && (
        <div className="space-y-5">
          {/* A. BUSINESS DEVELOPMENT WORKSPACE */}
          {department.code === 'business_development' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {can('bd_leads', 'create') && (
                <form
                  ref={leadForm.formRef}
                  noValidate
                  onSubmit={handleCreateLead}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
                >
                  <h3 className="text-sm font-semibold text-slate-900">Register Commercial Lead / Partnership</h3>
                  <FormBannerError message={leadForm.fieldErrors.form} />
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Lead Type</label>
                    <select
                      value={newLead.lead_type}
                      onChange={(e) => setNewLead((l) => ({ ...l, lead_type: e.target.value as any }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="pharmacy">Pharmacy Facility</option>
                      <option value="professional_centre">Professional Centre / Clinic</option>
                      <option value="corporate_client">Corporate Wellness Client</option>
                      <option value="institutional_partner">Institutional Partner</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Organisation Name *</label>
                    <input
                      type="text"
                      name="organization_name"
                      value={newLead.organization_name}
                      onChange={(e) => {
                        setNewLead((l) => ({ ...l, organization_name: e.target.value }));
                        leadForm.clearFieldError('organization_name');
                      }}
                      className={getInputErrorClass(leadForm.fieldErrors.organization_name)}
                    />
                    <FormFieldError message={leadForm.fieldErrors.organization_name} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Contact Person *</label>
                      <input
                        type="text"
                        name="contact_person"
                        value={newLead.contact_person}
                        onChange={(e) => {
                          setNewLead((l) => ({ ...l, contact_person: e.target.value }));
                          leadForm.clearFieldError('contact_person');
                        }}
                        className={getInputErrorClass(leadForm.fieldErrors.contact_person)}
                      />
                      <FormFieldError message={leadForm.fieldErrors.contact_person} />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Phone *</label>
                      <input
                        type="text"
                        name="contact_phone"
                        placeholder="0712 345 678"
                        value={newLead.contact_phone}
                        onChange={(e) => {
                          setNewLead((l) => ({ ...l, contact_phone: e.target.value }));
                          leadForm.clearFieldError('contact_phone');
                        }}
                        className={getInputErrorClass(leadForm.fieldErrors.contact_phone)}
                      />
                      <FormFieldError message={leadForm.fieldErrors.contact_phone} />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Estimated Monthly Value (KES)</label>
                    <input
                      type="number"
                      min={0}
                      value={newLead.estimated_monthly_value_kes}
                      onChange={(e) => setNewLead((l) => ({ ...l, estimated_monthly_value_kes: Number(e.target.value) }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div className="w-full [&>div]:items-stretch">
                    <FormSubmitButton
                      isSubmitting={leadForm.isSubmitting}
                      isSlow={leadForm.isSlow}
                      label="Save Commercial Lead"
                      loadingLabel="Saving..."
                      className="w-full py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                    />
                  </div>
                </form>
              )}

              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Commercial Pipeline &amp; Partnerships ({bdLeads.length})</h3>
                </div>
                {bdLeads.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">No leads captured yet. Add your first prospect to begin commercial tracking.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Organisation</th>
                          <th className="px-4 py-2.5">Contact</th>
                          <th className="px-4 py-2.5 text-right">Est. Value</th>
                          <th className="px-4 py-2.5">Stage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bdLeads.map((l) => (
                          <tr key={l.id}>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-slate-900">{l.organization_name}</div>
                              <div className="text-[11px] text-slate-500 capitalize">{l.lead_type.replace(/_/g, ' ')} · {l.county}</div>
                            </td>
                            <td className="px-4 py-2.5">
                              <div>{l.contact_person}</div>
                              <div className="text-[11px] font-mono text-slate-500">{l.contact_phone}</div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">KES {l.estimated_monthly_value_kes.toLocaleString()}</td>
                            <td className="px-4 py-2.5">
                              {can('bd_leads', 'edit') ? (
                                <select
                                  value={l.stage}
                                  onChange={(e) => handleAdvanceLeadStage(l.id, e.target.value as any)}
                                  className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                >
                                  <option value="prospect">Prospect</option>
                                  <option value="qualified">Qualified</option>
                                  <option value="proposal_sent">Proposal Sent</option>
                                  <option value="commercial_signed">Commercial Signed</option>
                                  <option value="handed_over">Handed Over to CS</option>
                                </select>
                              ) : (
                                <span className="uppercase font-mono text-[11px]">{l.stage}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* B. CUSTOMER SUCCESS WORKSPACE */}
          {department.code === 'customer_success' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Registered Facilities Onboarding &amp; Adoption ({csOverview?.facilities?.length || 0})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Facility</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">County</th>
                      <th className="px-4 py-2.5">Plan</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(csOverview?.facilities || []).map((f: any) => (
                      <tr key={f.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{f.name} <span className="font-mono text-slate-400">({f.pharmacy_code})</span></td>
                        <td className="px-4 py-2.5 capitalize">{String(f.facility_type).replace(/_/g, ' ')}</td>
                        <td className="px-4 py-2.5">{f.county}</td>
                        <td className="px-4 py-2.5 uppercase font-mono text-[11px]">{f.subscription_plan}</td>
                        <td className="px-4 py-2.5 uppercase font-semibold text-[11px] text-emerald-700">{f.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* C. PHARMACY OPERATIONS WORKSPACE */}
          {department.code === 'pharmacy_operations' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Registered Pharmacies Inventory &amp; Fulfilment Readiness</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Pharmacy</th>
                        <th className="px-4 py-2.5">County</th>
                        <th className="px-4 py-2.5 text-right">SKUs</th>
                        <th className="px-4 py-2.5 text-right">Low Stock</th>
                        <th className="px-4 py-2.5 text-right">Orders</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(poOverview?.pharmacies || []).map((p: any) => (
                        <tr key={p.id}>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{p.name}</td>
                          <td className="px-4 py-2.5">{p.county}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{p.sku_count}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-700">{p.low_stock_skus}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">{p.orders_count}</td>
                          <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* D. LOGISTICS OPERATIONS WORKSPACE */}
          {department.code === 'logistics_operations' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Dispatch Monitoring (Clinical Data Scrubbed) · Proofs Collected: {loOverview?.proofs_count ?? 0}
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Delivery ID</th>
                        <th className="px-4 py-2.5">Courier</th>
                        <th className="px-4 py-2.5">Destination</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(loOverview?.deliveries || []).length === 0 ? (
                        <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No delivery tasks currently queued.</td></tr>
                      ) : (
                        (loOverview?.deliveries || []).map((d: any) => (
                          <tr key={d.id}>
                            <td className="px-4 py-2.5 font-mono">{d.id}</td>
                            <td className="px-4 py-2.5">{d.courier_name}</td>
                            <td className="px-4 py-2.5">{d.delivery_address || '—'}</td>
                            <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{d.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* E. CLINICAL GOVERNANCE WORKSPACE */}
          {department.code === 'clinical_governance' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Independent Practitioner Credential Verification ({cgOverview?.professionals?.length || 0})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Clinical Governance operates independently — Business Development and Finance cannot override clinical credentialing decisions.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Practitioner</th>
                        <th className="px-4 py-2.5">License &amp; Regulatory Body</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Governance Decision</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(cgOverview?.professionals || []).length === 0 ? (
                        <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No practitioner credentials awaiting review.</td></tr>
                      ) : (
                        (cgOverview?.professionals || []).map((p: any) => (
                          <tr key={p.id}>
                            <td className="px-4 py-2.5 font-semibold text-slate-900">{p.full_name}</td>
                            <td className="px-4 py-2.5 font-mono text-[11px]">{p.license_number} · {p.licensing_body}</td>
                            <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{p.verification_status}</td>
                            <td className="px-4 py-2.5 text-right space-x-1.5">
                              {can('cg_credentials', 'approve') && (
                                <button
                                  type="button"
                                  onClick={() => handleCredentialDecision(p.id, 'verified')}
                                  className="px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-medium cursor-pointer"
                                >
                                  Verify
                                </button>
                              )}
                              {can('cg_credentials', 'reject') && (
                                <button
                                  type="button"
                                  onClick={() => handleCredentialDecision(p.id, 'rejected')}
                                  className="px-2.5 py-1 bg-rose-700 text-white rounded text-[11px] font-medium cursor-pointer"
                                >
                                  Reject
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

              {can('cg_clinical_inspection', 'view') && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                  <h3 className="text-sm font-semibold text-slate-900">Justified Clinical Governance Audit Inspection</h3>
                  <p className="text-slate-600">
                    All access to de-identified clinical quality records requires an explicit documented justification reason and is logged in the immutable audit trail.
                  </p>
                  <FormBannerError message={inspectionForm.fieldErrors.form} />
                  <form ref={inspectionForm.formRef} noValidate onSubmit={handleRunClinicalInspection} className="flex flex-col sm:flex-row gap-2 items-start">
                    <div className="flex-1 w-full">
                      <input
                        type="text"
                        name="inspection_reason"
                        value={inspectionReason}
                        onChange={(e) => {
                          setInspectionReason(e.target.value);
                          inspectionForm.clearFieldError('inspection_reason');
                        }}
                        placeholder="Documented investigation / audit reference & justification..."
                        className={getInputErrorClass(inspectionForm.fieldErrors.inspection_reason)}
                      />
                      <FormFieldError message={inspectionForm.fieldErrors.inspection_reason} />
                    </div>
                    <FormSubmitButton
                      isSubmitting={inspectionForm.isSubmitting}
                      isSlow={inspectionForm.isSlow}
                      label="Log & Inspect"
                      loadingLabel="Inspecting..."
                      className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg whitespace-nowrap"
                    />
                  </form>
                  {inspectionRecords && (
                    <div className="pt-2 text-[11px] text-slate-600">
                      Showing {inspectionRecords.length} de-identified clinical governance records logged under this audit inquiry.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* F. FINANCE WORKSPACE (MAKER-CHECKER SEPARATION OF DUTIES) */}
          {department.code === 'finance' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500">Total Facility Wallets</div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-1">{finOverview?.wallets_count ?? 0}</div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500">Available Wallet Balances</div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-1">
                    KES {(finOverview?.total_wallet_balance_kes ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500">Outstanding Credit Balances</div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-1">
                    KES {(finOverview?.outstanding_debt_kes ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500">Open Reconciliation Items</div>
                  <div className="text-xl font-bold font-mono tabular-nums mt-1">{finOverview?.reconciliation_queue_count ?? 0}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {can('fin_refunds_adjustments', 'create') && (
                  <form
                    ref={finReqForm.formRef}
                    noValidate
                    onSubmit={handleSubmitFinRequest}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
                  >
                    <h3 className="text-sm font-semibold text-slate-900">Prepare Refund / Financial Adjustment (Maker)</h3>
                    <p className="text-[11px] text-slate-500">
                      Maker-Checker enforced: the officer who prepares a request cannot approve or execute it.
                    </p>
                    <FormBannerError message={finReqForm.fieldErrors.form} />
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Request Type</label>
                      <select
                        value={newFinReq.request_type}
                        onChange={(e) => setNewFinReq((f) => ({ ...f, request_type: e.target.value as any }))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="refund">Customer / Facility Refund</option>
                        <option value="balance_adjustment">Balance Adjustment</option>
                        <option value="payout_release">Payout Release</option>
                        <option value="credit_limit_override">Credit Limit Override</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Reference Code *</label>
                      <input
                        type="text"
                        name="reference_code"
                        placeholder="e.g. REF-2026-0041"
                        value={newFinReq.reference_code}
                        onChange={(e) => {
                          setNewFinReq((f) => ({ ...f, reference_code: e.target.value }));
                          finReqForm.clearFieldError('reference_code');
                        }}
                        className={getInputErrorClass(
                          finReqForm.fieldErrors.reference_code,
                          'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                        )}
                      />
                      <FormFieldError message={finReqForm.fieldErrors.reference_code} />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Amount (KES) *</label>
                      <input
                        type="number"
                        name="amount_kes"
                        min={1}
                        value={newFinReq.amount_kes}
                        onChange={(e) => {
                          setNewFinReq((f) => ({ ...f, amount_kes: e.target.value }));
                          finReqForm.clearFieldError('amount_kes');
                        }}
                        className={getInputErrorClass(
                          finReqForm.fieldErrors.amount_kes,
                          'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                        )}
                      />
                      <FormFieldError message={finReqForm.fieldErrors.amount_kes} />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Justification *</label>
                      <textarea
                        rows={2}
                        name="justification"
                        value={newFinReq.justification}
                        onChange={(e) => {
                          setNewFinReq((f) => ({ ...f, justification: e.target.value }));
                          finReqForm.clearFieldError('justification');
                        }}
                        className={getInputErrorClass(finReqForm.fieldErrors.justification)}
                      />
                      <FormFieldError message={finReqForm.fieldErrors.justification} />
                    </div>
                    <div className="w-full [&>div]:items-stretch">
                      <FormSubmitButton
                        isSubmitting={finReqForm.isSubmitting}
                        isSlow={finReqForm.isSlow}
                        label="Submit for Checker Approval"
                        loadingLabel="Submitting..."
                        className="w-full py-2 font-semibold text-white bg-slate-900 rounded-lg"
                      />
                    </div>
                  </form>
                )}

                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">Maker-Checker Financial Approval Queue</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                        <tr>
                          <th className="px-4 py-2.5">Ref</th>
                          <th className="px-4 py-2.5">Amount</th>
                          <th className="px-4 py-2.5">Prepared By</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Checker Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(finOverview?.financial_requests || []).map((r) => {
                          const isOwnPrepared = r.prepared_by_staff_id === staff.id;
                          return (
                            <tr key={r.id}>
                              <td className="px-4 py-2.5">
                                <div className="font-mono font-semibold">{r.reference_code}</div>
                                <div className="text-[11px] text-slate-500">{r.justification}</div>
                              </td>
                              <td className="px-4 py-2.5 font-mono tabular-nums font-semibold">KES {r.amount_kes.toLocaleString()}</td>
                              <td className="px-4 py-2.5">{r.prepared_by_name}</td>
                              <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{r.status}</td>
                              <td className="px-4 py-2.5 text-right">
                                {r.status === 'pending_approval' && can('fin_approvals', 'approve') ? (
                                  isOwnPrepared ? (
                                    <span className="text-[11px] text-amber-700 font-medium">
                                      Maker cannot self-approve
                                    </span>
                                  ) : (
                                    <div className="inline-flex gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleReviewFinRequest(r.id, 'approved')}
                                        className="px-2.5 py-1 bg-emerald-700 text-white rounded text-[11px] font-medium cursor-pointer"
                                      >
                                        Approve
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleReviewFinRequest(r.id, 'rejected')}
                                        className="px-2.5 py-1 bg-rose-700 text-white rounded text-[11px] font-medium cursor-pointer"
                                      >
                                        Reject
                                      </button>
                                    </div>
                                  )
                                ) : (
                                  <span className="text-[11px] text-slate-500">{r.approved_by_name || '—'}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: CROSS-DEPARTMENT HANDOVERS */}
      {activeTab === 'klinik:handovers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {can('dept_handovers', 'submit') && outboundRoutes.length > 0 && (
            <form
              ref={handoverForm.formRef}
              noValidate
              onSubmit={handleSubmitHandover}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900">Submit Outbound Handover</h3>
              <FormBannerError message={handoverForm.fieldErrors.form} />
              <div>
                <label className="block font-medium text-slate-700 mb-1">Collaboration Route *</label>
                <select
                  name="route_code"
                  value={newHandover.route_code}
                  onChange={(e) => {
                    setNewHandover((h) => ({ ...h, route_code: e.target.value as any }));
                    handoverForm.clearFieldError('route_code');
                  }}
                  className={getInputErrorClass(handoverForm.fieldErrors.route_code)}
                >
                  {outboundRoutes.map((r) => (
                    <option key={r.route_code} value={r.route_code}>{r.label}</option>
                  ))}
                </select>
                <FormFieldError message={handoverForm.fieldErrors.route_code} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Subject *</label>
                <input
                  type="text"
                  name="subject"
                  value={newHandover.subject}
                  onChange={(e) => {
                    setNewHandover((h) => ({ ...h, subject: e.target.value }));
                    handoverForm.clearFieldError('subject');
                  }}
                  className={getInputErrorClass(handoverForm.fieldErrors.subject)}
                />
                <FormFieldError message={handoverForm.fieldErrors.subject} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Facility / Order Reference</label>
                <input
                  type="text"
                  value={newHandover.facility_name}
                  onChange={(e) => setNewHandover((h) => ({ ...h, facility_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Handover Summary *</label>
                <textarea
                  rows={3}
                  name="summary"
                  value={newHandover.summary}
                  onChange={(e) => {
                    setNewHandover((h) => ({ ...h, summary: e.target.value }));
                    handoverForm.clearFieldError('summary');
                  }}
                  className={getInputErrorClass(handoverForm.fieldErrors.summary)}
                />
                <FormFieldError message={handoverForm.fieldErrors.summary} />
              </div>
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={handoverForm.isSubmitting}
                  isSlow={handoverForm.isSlow}
                  label="Submit Handover"
                  loadingLabel="Submitting..."
                  className="w-full py-2 font-semibold text-white bg-slate-900 rounded-lg"
                />
              </div>
            </form>
          )}

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Department Handover Queue ({handovers.length})</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {handovers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No handovers involving {department.name} yet.</div>
              ) : (
                handovers.map((h) => (
                  <div key={h.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {h.source_department.replace(/_/g, ' ')} → {h.target_department.replace(/_/g, ' ')}
                      </div>
                      <div className="font-semibold text-slate-900 mt-0.5">{h.subject}</div>
                      <p className="text-slate-600 mt-0.5">{h.summary}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="uppercase font-mono text-[11px] font-semibold text-cyan-700">{h.status}</span>
                      {can('dept_handovers', 'edit') && h.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateHandoverStatus(h.id, 'completed')}
                          className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-medium cursor-pointer"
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

      {/* VIEW 4: TASKS */}
      {activeTab === 'klinik:tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {can('dept_tasks', 'create') && (
            <form
              ref={taskForm.formRef}
              noValidate
              onSubmit={handleCreateTask}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900">Assign Department Task</h3>
              <FormBannerError message={taskForm.fieldErrors.form} />
              <div>
                <label className="block font-medium text-slate-700 mb-1">Task Title *</label>
                <input
                  type="text"
                  name="title"
                  value={newTask.title}
                  onChange={(e) => {
                    setNewTask((t) => ({ ...t, title: e.target.value }));
                    taskForm.clearFieldError('title');
                  }}
                  className={getInputErrorClass(taskForm.fieldErrors.title)}
                />
                <FormFieldError message={taskForm.fieldErrors.title} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description *</label>
                <textarea
                  rows={2}
                  name="description"
                  value={newTask.description}
                  onChange={(e) => {
                    setNewTask((t) => ({ ...t, description: e.target.value }));
                    taskForm.clearFieldError('description');
                  }}
                  className={getInputErrorClass(taskForm.fieldErrors.description)}
                />
                <FormFieldError message={taskForm.fieldErrors.description} />
              </div>
              {isHead && teamMembers.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Assign to Team Member</label>
                  <select
                    value={newTask.assigned_to_staff_id}
                    onChange={(e) => setNewTask((t) => ({ ...t, assigned_to_staff_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Department Queue (Unassigned)</option>
                    {teamMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name} ({m.job_title})</option>)}
                  </select>
                </div>
              )}
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={taskForm.isSubmitting}
                  isSlow={taskForm.isSlow}
                  label="Create Task"
                  loadingLabel="Creating..."
                  className="w-full py-2 font-semibold text-white bg-slate-900 rounded-lg"
                />
              </div>
            </form>
          )}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">{department.name} Tasks ({tasks.length})</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {tasks.map((t) => (
                <div key={t.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{t.title}</div>
                    <div className="text-slate-600">{t.description}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Assignee: {t.assigned_to_name || 'Department Pool'} · Priority: {t.priority}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="uppercase font-mono text-[11px]">{t.status}</span>
                    {t.status !== 'completed' && can('dept_tasks', 'edit') && (
                      <button
                        type="button"
                        onClick={() => handleUpdateTaskStatus(t.id, 'completed')}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] cursor-pointer"
                      >
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 5: ESCALATIONS */}
      {activeTab === 'klinik:escalations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {can('dept_escalations', 'create') && (
            <form
              ref={escalationForm.formRef}
              noValidate
              onSubmit={handleCreateEscalation}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs h-fit"
            >
              <h3 className="text-sm font-semibold text-slate-900">Raise Inter-Department Escalation</h3>
              <FormBannerError message={escalationForm.fieldErrors.form} />
              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Department *</label>
                <select
                  value={newEscalation.target_department}
                  onChange={(e) => setNewEscalation((es) => ({ ...es, target_department: e.target.value as any }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="customer_success">Customer Success</option>
                  <option value="pharmacy_operations">Pharmacy Operations</option>
                  <option value="logistics_operations">Logistics Operations</option>
                  <option value="clinical_governance">Clinical Governance</option>
                  <option value="finance">Finance</option>
                  <option value="business_development">Business Development</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Title *</label>
                <input
                  type="text"
                  name="title"
                  value={newEscalation.title}
                  onChange={(e) => {
                    setNewEscalation((es) => ({ ...es, title: e.target.value }));
                    escalationForm.clearFieldError('title');
                  }}
                  className={getInputErrorClass(escalationForm.fieldErrors.title)}
                />
                <FormFieldError message={escalationForm.fieldErrors.title} />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Description *</label>
                <textarea
                  rows={3}
                  name="description"
                  value={newEscalation.description}
                  onChange={(e) => {
                    setNewEscalation((es) => ({ ...es, description: e.target.value }));
                    escalationForm.clearFieldError('description');
                  }}
                  className={getInputErrorClass(escalationForm.fieldErrors.description)}
                />
                <FormFieldError message={escalationForm.fieldErrors.description} />
              </div>
              <div className="w-full [&>div]:items-stretch">
                <FormSubmitButton
                  isSubmitting={escalationForm.isSubmitting}
                  isSlow={escalationForm.isSlow}
                  label="Dispatch Escalation"
                  loadingLabel="Dispatching..."
                  className="w-full py-2 font-semibold text-white bg-rose-700 rounded-lg"
                />
              </div>
            </form>
          )}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Department Escalations ({escalations.length})</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {escalations.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No escalations involving {department.name}.</div>
              ) : (
                escalations.map((e) => (
                  <div key={e.id} className="p-4 text-xs flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-slate-900">{e.title}</div>
                      <p className="text-slate-600">{e.description}</p>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {e.source_department.replace(/_/g, ' ')} → {e.target_department.replace(/_/g, ' ')} · Severity: {e.severity}
                      </div>
                    </div>
                    <span className="uppercase font-mono text-[11px] font-semibold">{e.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 6: DEPARTMENT TEAM ROSTER (HEAD ONLY) */}
      {activeTab === 'klinik:team' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {department.name} Team Roster ({teamMembers.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Employee ID</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Job Title</th>
                    <th className="px-4 py-2.5">Level</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teamMembers.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 font-mono">{m.employee_id}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{m.full_name}</td>
                      <td className="px-4 py-2.5">{m.job_title}</td>
                      <td className="px-4 py-2.5">{m.permission_level.replace('_', ' ')}</td>
                      <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{m.account_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {can('dept_team_management', 'assign') && (
            <form
              ref={announcementForm.formRef}
              noValidate
              onSubmit={handleCreateAnnouncement}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs max-w-xl"
            >
              <h3 className="text-sm font-semibold text-slate-900">Post {department.name} Announcement</h3>
              <FormBannerError message={announcementForm.fieldErrors.form} />
              <div>
                <input
                  type="text"
                  name="title"
                  placeholder="Announcement headline"
                  value={newAnnouncement.title}
                  onChange={(e) => {
                    setNewAnnouncement((a) => ({ ...a, title: e.target.value }));
                    announcementForm.clearFieldError('title');
                  }}
                  className={getInputErrorClass(announcementForm.fieldErrors.title)}
                />
                <FormFieldError message={announcementForm.fieldErrors.title} />
              </div>
              <div>
                <textarea
                  rows={2}
                  name="message"
                  placeholder="Announcement details for your team..."
                  value={newAnnouncement.message}
                  onChange={(e) => {
                    setNewAnnouncement((a) => ({ ...a, message: e.target.value }));
                    announcementForm.clearFieldError('message');
                  }}
                  className={getInputErrorClass(announcementForm.fieldErrors.message)}
                />
                <FormFieldError message={announcementForm.fieldErrors.message} />
              </div>
              <FormSubmitButton
                isSubmitting={announcementForm.isSubmitting}
                isSlow={announcementForm.isSlow}
                label="Publish to Team"
                loadingLabel="Publishing..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg"
              />
            </form>
          )}
        </div>
      )}

      {/* VIEW 7: DEPARTMENT REPORTS & EXPORTS */}
      {activeTab === 'klinik:reports' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Timeframe</label>
                <select
                  value={reportRange}
                  onChange={(e) => setReportRange(e.target.value as any)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>
              {reportRange === 'custom' && (
                <>
                  <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                  <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                </>
              )}
              <button
                type="button"
                onClick={loadWorkspace}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
              >
                Refresh Report
              </button>
            </div>
            {can('dept_reports', 'export') && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportDeptCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                {department.name} Performance Indicators — {deptReport?.period_label || 'Monthly'}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">KPI</th>
                    <th className="px-4 py-2.5 text-right">Current Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(deptReport?.kpis || []).map((k: any) => (
                    <tr key={k.key}>
                      <td className="px-4 py-2.5 font-medium text-slate-800">{k.label}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">{k.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 8: PERSONAL / DEPARTMENT ACTIVITY AUDIT LOG */}
      {activeTab === 'klinik:activity' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              {isHead ? `${department.name} Activity Audit Log` : 'My Activity Audit Log'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(l.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{l.employee_name}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">{l.action_performed}</td>
                    <td className="px-4 py-2.5 text-slate-600">{l.module_accessed}</td>
                    <td className={`px-4 py-2.5 uppercase font-semibold text-[11px] ${l.outcome === 'allowed' ? 'text-emerald-700' : 'text-rose-700'}`}>
                      {l.outcome}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 9: DEPARTMENT HEAD MANDATORY REPORTING & DIRECTIVES TO CEO – KLINIK GROUP */}
      {activeTab === 'klinik:ceo_reporting' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                CEO – Klinik Group Reporting &amp; Directives ({department.name})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Direct Reporting Manager: <strong className="text-slate-900">{activeCeo?.full_name || 'CEO – Klinik Group'}</strong>{' '}
                {activeCeo?.official_email ? `(${activeCeo.official_email})` : ''} · Submit mandatory progress, KPI, budget, and risk reports directly to the Group CEO.
              </p>
            </div>
            <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
              {ceoReports.length} submitted reports · {ceoExecTasks.length} CEO directives
            </span>
          </div>

          {/* Submit Mandatory Report Form */}
          {isHead ? (
            <form
              ref={ceoReportSubmitForm.formRef}
              noValidate
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = ceoReportSubmitForm.validateFields([
                  { field: 'reporting_period', value: ceoReportForm.reporting_period, required: true },
                  { field: 'title', value: ceoReportForm.title, required: true },
                  { field: 'executive_summary', value: ceoReportForm.executive_summary, required: true },
                  { field: 'key_achievements', value: ceoReportForm.key_achievements, required: true },
                ]);
                if (!ok) return;
                await ceoReportSubmitForm.runSubmit(async () => {
                  await api.submitCeoReport({
                    report_type: ceoReportForm.report_type,
                    reporting_period: ceoReportForm.reporting_period,
                    title: ceoReportForm.title,
                    executive_summary: ceoReportForm.executive_summary,
                    key_achievements: ceoReportForm.key_achievements,
                    budget_allocated_kes: ceoReportForm.budget_allocated_kes ? Number(ceoReportForm.budget_allocated_kes) : undefined,
                    budget_utilised_kes: ceoReportForm.budget_utilised_kes ? Number(ceoReportForm.budget_utilised_kes) : undefined,
                    risks_and_incidents: ceoReportForm.risks_and_incidents || undefined,
                    interdepartmental_issues: ceoReportForm.interdepartmental_issues || undefined,
                    requested_ceo_decisions: ceoReportForm.requested_ceo_decisions || undefined,
                  });
                  setCeoReportForm((f) => ({
                    ...f,
                    title: '',
                    executive_summary: '',
                    key_achievements: '',
                    risks_and_incidents: '',
                    interdepartmental_issues: '',
                    requested_ceo_decisions: '',
                  }));
                  ceoReportSubmitForm.resetFormState();
                  await loadWorkspace();
                  showToast('Mandatory report submitted directly to CEO – Klinik Group.');
                });
              }}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
            >
              <h4 className="text-sm font-semibold text-slate-900">Submit Mandatory Report to CEO – Klinik Group</h4>
              <FormBannerError message={ceoReportSubmitForm.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Report Type *</label>
                  <select
                    value={ceoReportForm.report_type}
                    onChange={(e) => setCeoReportForm((f) => ({ ...f, report_type: e.target.value as CeoReportType }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="weekly_progress">Weekly Progress Report</option>
                    <option value="monthly_kpi">Monthly KPI Performance Report</option>
                    <option value="monthly_budget">Monthly Budget &amp; Expenditure Report</option>
                    <option value="quarterly_strategy">Quarterly Strategy &amp; Operations Report</option>
                    <option value="incident_risk_escalation">Incident &amp; Risk Escalation Report</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Reporting Period *</label>
                  <input
                    type="text"
                    name="reporting_period"
                    value={ceoReportForm.reporting_period}
                    onChange={(e) => {
                      setCeoReportForm((f) => ({ ...f, reporting_period: e.target.value }));
                      ceoReportSubmitForm.clearFieldError('reporting_period');
                    }}
                    className={getInputErrorClass(
                      ceoReportSubmitForm.fieldErrors.reporting_period,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={ceoReportSubmitForm.fieldErrors.reporting_period} />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Report Title *</label>
                  <input
                    type="text"
                    name="title"
                    placeholder="e.g. Week 47 Operational & SLA Summary"
                    value={ceoReportForm.title}
                    onChange={(e) => {
                      setCeoReportForm((f) => ({ ...f, title: e.target.value }));
                      ceoReportSubmitForm.clearFieldError('title');
                    }}
                    className={getInputErrorClass(ceoReportSubmitForm.fieldErrors.title)}
                  />
                  <FormFieldError message={ceoReportSubmitForm.fieldErrors.title} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <textarea
                    rows={2}
                    name="executive_summary"
                    placeholder="Executive Summary *"
                    value={ceoReportForm.executive_summary}
                    onChange={(e) => {
                      setCeoReportForm((f) => ({ ...f, executive_summary: e.target.value }));
                      ceoReportSubmitForm.clearFieldError('executive_summary');
                    }}
                    className={getInputErrorClass(ceoReportSubmitForm.fieldErrors.executive_summary)}
                  />
                  <FormFieldError message={ceoReportSubmitForm.fieldErrors.executive_summary} />
                </div>
                <div>
                  <textarea
                    rows={2}
                    name="key_achievements"
                    placeholder="Key Achievements & Milestones *"
                    value={ceoReportForm.key_achievements}
                    onChange={(e) => {
                      setCeoReportForm((f) => ({ ...f, key_achievements: e.target.value }));
                      ceoReportSubmitForm.clearFieldError('key_achievements');
                    }}
                    className={getInputErrorClass(ceoReportSubmitForm.fieldErrors.key_achievements)}
                  />
                  <FormFieldError message={ceoReportSubmitForm.fieldErrors.key_achievements} />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="number"
                  min={0}
                  placeholder="Budget Allocated (KES)"
                  value={ceoReportForm.budget_allocated_kes}
                  onChange={(e) => setCeoReportForm((f) => ({ ...f, budget_allocated_kes: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Budget Utilised (KES)"
                  value={ceoReportForm.budget_utilised_kes}
                  onChange={(e) => setCeoReportForm((f) => ({ ...f, budget_utilised_kes: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
                <input
                  type="text"
                  placeholder="Risks / Incidents (if any)"
                  value={ceoReportForm.risks_and_incidents}
                  onChange={(e) => setCeoReportForm((f) => ({ ...f, risks_and_incidents: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Decisions Requested from CEO"
                  value={ceoReportForm.requested_ceo_decisions}
                  onChange={(e) => setCeoReportForm((f) => ({ ...f, requested_ceo_decisions: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                placeholder="Cross-Departmental Issues / Blockers requiring CEO escalation"
                value={ceoReportForm.interdepartmental_issues}
                onChange={(e) => setCeoReportForm((f) => ({ ...f, interdepartmental_issues: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <FormSubmitButton
                isSubmitting={ceoReportSubmitForm.isSubmitting}
                isSlow={ceoReportSubmitForm.isSlow}
                label="Submit Report to Group CEO"
                loadingLabel="Submitting..."
                className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              />
            </form>
          ) : (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-xs">
              Only the appointed Department Head may submit mandatory executive reports to CEO – Klinik Group.
            </div>
          )}

          {/* CEO Directives, Objectives & CAPA Tasks for this Department */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                CEO Executive Tasks &amp; CAPAs ({ceoExecTasks.length})
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {ceoExecTasks.length === 0 ? (
                  <div className="p-5 text-slate-500">No executive directives assigned to your department yet.</div>
                ) : (
                  ceoExecTasks.map((t) => (
                    <div key={t.id} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900">
                          {t.task_type === 'corrective_action_plan' ? '[CAPA] ' : ''}
                          {t.title}
                        </div>
                        <div className="text-[11px] text-slate-600">{t.description}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Priority: <strong className="uppercase">{t.priority}</strong> · Deadline: {t.deadline} · Progress: {t.progress_pct}%
                        </div>
                      </div>
                      {isHead && t.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateCeoDepartmentTask(t.id, {
                              status: 'completed',
                              progress_pct: 100,
                              department_update_notes: 'Completed by Department Head',
                            });
                            await loadWorkspace();
                            showToast('Executive task marked completed.');
                          }}
                          className="px-2.5 py-1.5 font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          Mark Done
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
                CEO Strategic Objectives &amp; KPI Targets ({ceoObjectives.length + ceoKpis.length})
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {ceoObjectives.map((o) => (
                  <div key={o.id} className="p-4">
                    <div className="font-semibold text-slate-900">{o.title}</div>
                    <div className="text-[11px] text-slate-600">{o.description}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Status: <strong className="uppercase">{o.status.replace(/_/g, ' ')}</strong> · Target: {o.target_value} {o.unit} · Deadline: {o.deadline}
                    </div>
                  </div>
                ))}
                {ceoKpis.map((k) => (
                  <div key={k.id} className="p-4 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{k.kpi_label}</div>
                      <div className="text-[11px] text-slate-500">{k.period}</div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900">
                      {k.actual_value}/{k.target_value} {k.unit} ({k.achievement_pct}%)
                    </div>
                  </div>
                ))}
                {ceoObjectives.length === 0 && ceoKpis.length === 0 && (
                  <div className="p-5 text-slate-500">No CEO strategic objectives or KPI targets assigned yet.</div>
                )}
              </div>
            </div>
          </div>

          {/* Submitted Reports & CEO Feedback */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-900">
              Submitted Reports &amp; CEO Review Feedback ({ceoReports.length})
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {ceoReports.length === 0 ? (
                <div className="p-5 text-slate-500">No reports submitted to CEO – Klinik Group yet.</div>
              ) : (
                ceoReports.map((r) => (
                  <div key={r.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{r.title}</span>
                      <span className="uppercase font-bold text-[11px] text-slate-800">{r.status.replace(/_/g, ' ')}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {r.report_type.replace(/_/g, ' ')} · Period: {r.reporting_period} · Submitted {new Date(r.submitted_at).toLocaleString()}
                    </div>
                    <p className="text-slate-700">{r.executive_summary}</p>
                    {r.ceo_review_notes && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 mt-1">
                        <strong>CEO Review Feedback:</strong> {r.ceo_review_notes}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
