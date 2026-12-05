import React, { useEffect, useState, useMemo } from 'react';
import {
  Users,
  Building2,
  ShieldCheck,
  FileText,
  BarChart3,
  Plus,
  Download,
  Printer,
  RefreshCw,
  ArrowRightLeft,
  KeyRound,
  UserX,
  UserCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  SlidersHorizontal,
  Send,
  Lock,
  Copy,
  X,
} from 'lucide-react';
import {
  KlinikCrossDeptHandover,
  KlinikDepartment,
  KlinikDepartmentAnnouncement,
  KlinikDepartmentCode,
  KlinikDepartmentRoleTemplate,
  KlinikDepartmentTask,
  KlinikEscalationRecord,
  KlinikFinancialApprovalRequest,
  KlinikHandoverRouteCode,
  KlinikInternalStaffProfile,
  KlinikModuleCode,
  KlinikModulePermissionEntry,
  KlinikPermissionAction,
  KlinikPermissionLevel,
  KlinikStaffAuditLog,
  KlinikGroupCeoProfile,
} from '../../types';
import { api } from '../../services/api';
import {
  isModulePermittedForDepartment,
  KLINIK_HANDOVER_ROUTES,
  KLINIK_MODULE_CATALOG,
  KLINIK_PERMISSION_ACTIONS,
} from '../../data/defaultKlinikInternal';

type AdminSubTab =
  | 'overview'
  | 'staff'
  | 'departments'
  | 'collaboration'
  | 'reports'
  | 'audit';

export const KlinikStaffDepartmentsAdminView: React.FC = () => {
  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [departments, setDepartments] = useState<Array<KlinikDepartment & { staff_count: number; active_staff_count: number }>>([]);
  const [roleTemplates, setRoleTemplates] = useState<KlinikDepartmentRoleTemplate[]>([]);
  const [staffList, setStaffList] = useState<KlinikInternalStaffProfile[]>([]);
  const [consolidatedReport, setConsolidatedReport] = useState<any>(null);
  const [handovers, setHandovers] = useState<KlinikCrossDeptHandover[]>([]);
  const [tasks, setTasks] = useState<KlinikDepartmentTask[]>([]);
  const [escalations, setEscalations] = useState<KlinikEscalationRecord[]>([]);
  const [announcements, setAnnouncements] = useState<KlinikDepartmentAnnouncement[]>([]);
  const [finRequests, setFinRequests] = useState<KlinikFinancialApprovalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<KlinikStaffAuditLog[]>([]);

  // Filters
  const [staffSearch, setStaffSearch] = useState('');
  const [staffDeptFilter, setStaffDeptFilter] = useState<string>('all');
  const [staffStatusFilter, setStaffStatusFilter] = useState<string>('all');
  const [auditDeptFilter, setAuditDeptFilter] = useState<string>('all');
  const [auditStaffFilter, setAuditStaffFilter] = useState<string>('all');

  // Reporting controls
  const [reportRange, setReportRange] = useState<'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom'>('monthly');
  const [reportDeptScope, setReportDeptScope] = useState<string>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Department & Role Matrix Editor state
  const [selectedDeptCode, setSelectedDeptCode] = useState<KlinikDepartmentCode>('business_development');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [editingTemplatePerms, setEditingTemplatePerms] = useState<KlinikModulePermissionEntry[]>([]);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createdTokenInfo, setCreatedTokenInfo] = useState<{
    title: string;
    email: string;
    token: string;
    expires_at?: string;
  } | null>(null);
  const [editTarget, setEditTarget] = useState<KlinikInternalStaffProfile | null>(null);
  const [transferTarget, setTransferTarget] = useState<KlinikInternalStaffProfile | null>(null);

  // CEO – Klinik Group Governance & Custom Department Modals
  const [ceoStatus, setCeoStatus] = useState<{
    active_ceo: KlinikGroupCeoProfile | null;
    profiles: KlinikGroupCeoProfile[];
    departments_reporting_count: number;
    total_departments_count: number;
  } | null>(null);
  const [showCeoModal, setShowCeoModal] = useState(false);
  const [ceoForm, setCeoForm] = useState({
    full_name: '',
    official_email: '',
    phone: '',
    employee_id: '',
    password: '',
    must_change_password: false,
    mfa_enabled: true,
    delegated_approval_limit_kes: 2500000,
  });
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [deptForm, setDeptForm] = useState({
    code: '',
    name: '',
    mandate: '',
    responsibilities: '',
    restrictions: '',
    monthly_budget_kes: 500000,
  });

  // Create Staff Form
  const [createForm, setCreateForm] = useState({
    full_name: '',
    official_email: '',
    phone: '',
    employee_id: '',
    department_code: 'business_development' as KlinikDepartmentCode,
    job_title: '',
    permission_level: 'department_officer' as KlinikPermissionLevel,
    reporting_manager_id: '',
    profile_photo_url: '',
    mfa_enabled: true,
    initial_status: 'invited' as 'invited' | 'active',
  });

  // Edit Staff + Temp Responsibility Form
  const [editForm, setEditForm] = useState({
    full_name: '',
    official_email: '',
    phone: '',
    employee_id: '',
    job_title: '',
    permission_level: 'department_officer' as KlinikPermissionLevel,
    reporting_manager_id: '',
    profile_photo_url: '',
    mfa_enabled: true,
  });
  const [editCustomPerms, setEditCustomPerms] = useState<KlinikModulePermissionEntry[]>([]);
  const [tempForm, setTempForm] = useState({
    title: '',
    module: 'cs_onboarding' as KlinikModuleCode,
    actions: ['view'] as KlinikPermissionAction[],
    duration_hours: 48,
    reason: '',
  });

  // Transfer Staff Form
  const [transferForm, setTransferForm] = useState({
    target_department_code: 'customer_success' as KlinikDepartmentCode,
    new_permission_level: 'department_officer' as KlinikPermissionLevel,
    new_job_title: '',
    reason: '',
  });

  // Handover / Escalation / Announcement Composers
  const [handoverForm, setHandoverForm] = useState({
    route_code: 'bd_to_cs' as KlinikHandoverRouteCode,
    subject: '',
    summary: '',
    facility_name: '',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
  });
  const [announcementForm, setAnnouncementForm] = useState({
    department_code: 'all' as KlinikDepartmentCode | 'all',
    title: '',
    message: '',
    priority: 'normal' as 'normal' | 'important',
  });
  const [escalationForm, setEscalationForm] = useState({
    source_department: 'clinical_governance' as KlinikDepartmentCode,
    target_department: 'pharmacy_operations' as KlinikDepartmentCode,
    title: '',
    description: '',
    severity: 'high' as 'medium' | 'high' | 'critical',
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        deptRes,
        tplRes,
        staffRes,
        repRes,
        handRes,
        taskRes,
        escRes,
        annRes,
        finRes,
        audRes,
        ceoRes,
      ] = await Promise.all([
        api.getKlinikDepartments(),
        api.getKlinikRoleTemplates(),
        api.getKlinikStaff(),
        api.getKlinikConsolidatedReport({
          range: reportRange,
          start_date: reportRange === 'custom' ? customStart : undefined,
          end_date: reportRange === 'custom' ? customEnd : undefined,
        }),
        api.getKlinikHandovers(),
        api.getKlinikTasks(),
        api.getKlinikEscalations(),
        api.getKlinikAnnouncements(),
        api.getKlinikFinOverview(),
        api.getKlinikAuditLogs(),
        api.getCeoAdminStatus().catch(() => null),
      ]);

      setDepartments(deptRes.departments || []);
      setRoleTemplates(tplRes.role_templates || []);
      setStaffList(staffRes.staff || []);
      setConsolidatedReport(repRes);
      setHandovers(handRes.handovers || []);
      setTasks(taskRes.tasks || []);
      setEscalations(escRes.escalations || []);
      setAnnouncements(annRes.announcements || []);
      setFinRequests(finRes.financial_requests || []);
      setAuditLogs(audRes.logs || []);
      setCeoStatus(ceoRes);
    } catch (err: any) {
      setError(err.message || 'Failed to load Klinik staff and department governance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshReportOnly = async () => {
    try {
      const rep = await api.getKlinikConsolidatedReport({
        range: reportRange,
        start_date: reportRange === 'custom' ? customStart : undefined,
        end_date: reportRange === 'custom' ? customEnd : undefined,
      });
      setConsolidatedReport(rep);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Sync selected role template when department changes
  const deptTemplates = useMemo(
    () => roleTemplates.filter((t) => t.department_code === selectedDeptCode),
    [roleTemplates, selectedDeptCode]
  );

  useEffect(() => {
    if (deptTemplates.length > 0) {
      const current = deptTemplates.find((t) => t.id === selectedTemplateId) || deptTemplates[0];
      setSelectedTemplateId(current.id);
      setEditingTemplatePerms(JSON.parse(JSON.stringify(current.permissions || [])));
    }
  }, [selectedDeptCode, roleTemplates]);

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = roleTemplates.find((t) => t.id === tplId);
    setEditingTemplatePerms(JSON.parse(JSON.stringify(tpl?.permissions || [])));
  };

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staffList.filter((s) => {
      if (staffDeptFilter !== 'all' && s.department_code !== staffDeptFilter) return false;
      if (staffStatusFilter !== 'all' && s.account_status !== staffStatusFilter) return false;
      if (q) {
        return (
          s.full_name.toLowerCase().includes(q) ||
          s.official_email.toLowerCase().includes(q) ||
          s.employee_id.toLowerCase().includes(q) ||
          s.job_title.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [staffList, staffSearch, staffDeptFilter, staffStatusFilter]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      if (auditDeptFilter !== 'all' && l.department_code !== auditDeptFilter) return false;
      if (auditStaffFilter !== 'all' && l.staff_id !== auditStaffFilter) return false;
      return true;
    });
  }, [auditLogs, auditDeptFilter, auditStaffFilter]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createKlinikStaff({
        full_name: createForm.full_name,
        official_email: createForm.official_email,
        phone: createForm.phone,
        employee_id: createForm.employee_id,
        department_code: createForm.department_code,
        job_title: createForm.job_title,
        permission_level: createForm.permission_level,
        reporting_manager_id: createForm.reporting_manager_id || undefined,
        profile_photo_url: createForm.profile_photo_url || undefined,
        mfa_enabled: createForm.mfa_enabled,
        initial_status: createForm.initial_status,
      });
      setShowCreateModal(false);
      setCreatedTokenInfo({
        title: 'Internal Staff Account Created & Invitation Issued',
        email: res.staff.official_email,
        token: res.invitation_token,
        expires_at: res.staff.invitation_expires_at,
      });
      setCreateForm({
        full_name: '',
        official_email: '',
        phone: '',
        employee_id: '',
        department_code: 'business_development',
        job_title: '',
        permission_level: 'department_officer',
        reporting_manager_id: '',
        profile_photo_url: '',
        mfa_enabled: true,
        initial_status: 'invited',
      });
      await loadAll();
      showToast(`Created staff account for ${res.staff.full_name} (${res.staff.employee_id})`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openEditModal = (s: KlinikInternalStaffProfile) => {
    setEditTarget(s);
    setEditForm({
      full_name: s.full_name,
      official_email: s.official_email,
      phone: s.phone,
      employee_id: s.employee_id,
      job_title: s.job_title,
      permission_level: s.permission_level,
      reporting_manager_id: s.reporting_manager_id || '',
      profile_photo_url: s.profile_photo_url || '',
      mfa_enabled: s.mfa_enabled,
    });
    const tpl = roleTemplates.find(
      (t) => t.department_code === s.department_code && t.permission_level === s.permission_level
    );
    const seedPerms = s.custom_permissions && s.custom_permissions.length > 0
      ? s.custom_permissions
      : tpl?.permissions || [];
    setEditCustomPerms(JSON.parse(JSON.stringify(seedPerms)));
  };

  const toggleStaffCustomAction = (mod: KlinikModuleCode, action: KlinikPermissionAction) => {
    setEditCustomPerms((prev) => {
      const next = [...prev];
      const idx = next.findIndex((p) => p.module === mod);
      if (idx === -1) {
        next.push({ module: mod, actions: [action] });
        return next;
      }
      const existing = next[idx];
      const has = existing.actions.includes(action);
      const updatedActions = has
        ? existing.actions.filter((a) => a !== action)
        : [...existing.actions, action];
      if (updatedActions.length === 0) {
        next.splice(idx, 1);
      } else {
        next[idx] = { ...existing, actions: updatedActions };
      }
      return next;
    });
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    try {
      await api.updateKlinikStaff(editTarget.id, {
        ...editForm,
        reporting_manager_id: editForm.reporting_manager_id || null,
        profile_photo_url: editForm.profile_photo_url || null,
        custom_permissions: editCustomPerms,
      });
      setEditTarget(null);
      await loadAll();
      showToast(`Updated profile & permissions for ${editForm.full_name}`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleGrantTempResponsibility = async () => {
    if (!editTarget) return;
    try {
      const res = await api.grantKlinikTemporaryResponsibility(editTarget.id, tempForm);
      setEditTarget(res.staff);
      setTempForm({
        title: '',
        module: 'cs_onboarding',
        actions: ['view'],
        duration_hours: 48,
        reason: '',
      });
      await loadAll();
      showToast('Temporary time-bound responsibility granted.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleRevokeTempResponsibility = async (tempId: string) => {
    if (!editTarget) return;
    try {
      const res = await api.revokeKlinikTemporaryResponsibility(editTarget.id, tempId);
      setEditTarget(res.staff);
      await loadAll();
      showToast('Temporary responsibility revoked.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleTransferStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    try {
      const res = await api.transferKlinikStaff(transferTarget.id, transferForm);
      setTransferTarget(null);
      await loadAll();
      showToast(res.message);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStatusChange = async (s: KlinikInternalStaffProfile, nextStatus: 'active' | 'suspended' | 'deactivated') => {
    try {
      await api.updateKlinikStaffStatus(s.id, nextStatus, `SuperAdmin set status to ${nextStatus}`);
      await loadAll();
      showToast(`${s.full_name} account is now ${nextStatus.toUpperCase()}. Active sessions terminated.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handlePasswordRecovery = async (s: KlinikInternalStaffProfile) => {
    try {
      const res = await api.initiateKlinikPasswordRecovery(s.id);
      setCreatedTokenInfo({
        title: 'Password Recovery Token Generated',
        email: s.official_email,
        token: res.recovery_token,
        expires_at: res.expires_at,
      });
      await loadAll();
      showToast(`Password recovery initiated for ${s.full_name}. Prior sessions revoked.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAssignDeptHead = async (deptCode: KlinikDepartmentCode, headStaffId: string) => {
    try {
      await api.updateKlinikDepartment(deptCode, { head_staff_id: headStaffId || null });
      await loadAll();
      showToast('Department head updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleTemplateAction = (mod: KlinikModuleCode, action: KlinikPermissionAction) => {
    setEditingTemplatePerms((prev) => {
      const next = [...prev];
      const idx = next.findIndex((p) => p.module === mod);
      if (idx === -1) {
        next.push({ module: mod, actions: [action] });
        return next;
      }
      const has = next[idx].actions.includes(action);
      const actions = has ? next[idx].actions.filter((a) => a !== action) : [...next[idx].actions, action];
      if (actions.length === 0) next.splice(idx, 1);
      else next[idx] = { ...next[idx], actions };
      return next;
    });
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplateId) return;
    try {
      await api.updateKlinikRoleTemplate(selectedTemplateId, { permissions: editingTemplatePerms });
      await loadAll();
      showToast('Department role permission matrix updated.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleExportCsv = async (kind: 'staff' | 'report') => {
    try {
      const csv = await api.downloadKlinikCsv(kind, {
        range: reportRange,
        department_code: reportDeptScope !== 'all' ? reportDeptScope : undefined,
        start_date: reportRange === 'custom' ? customStart : undefined,
        end_date: reportRange === 'custom' ? customEnd : undefined,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = kind === 'staff' ? 'klinik-internal-staff.csv' : `klinik-report-${reportRange}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Exported ${kind === 'staff' ? 'staff directory' : 'departmental report'} CSV.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    const routeMeta = KLINIK_HANDOVER_ROUTES.find((r) => r.route_code === handoverForm.route_code);
    if (!routeMeta) return;
    try {
      await api.submitKlinikHandover({
        route_code: handoverForm.route_code,
        source_department: routeMeta.source_department,
        target_department: routeMeta.target_department,
        subject: handoverForm.subject,
        summary: handoverForm.summary,
        facility_name: handoverForm.facility_name || undefined,
        priority: handoverForm.priority,
      });
      setHandoverForm({ route_code: 'bd_to_cs', subject: '', summary: '', facility_name: '', priority: 'medium' });
      await loadAll();
      showToast('Cross-department handover submitted & target department notified.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createKlinikAnnouncement(announcementForm);
      setAnnouncementForm({ department_code: 'all', title: '', message: '', priority: 'normal' });
      await loadAll();
      showToast('Department announcement published.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createKlinikEscalation(escalationForm);
      setEscalationForm({
        source_department: 'clinical_governance',
        target_department: 'pharmacy_operations',
        title: '',
        description: '',
        severity: 'high',
      });
      await loadAll();
      showToast('Escalation dispatched.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleFilePhotoUpload = (file: File | null, target: 'create' | 'edit') => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (target === 'create') setCreateForm((f) => ({ ...f, profile_photo_url: dataUrl }));
      else setEditForm((f) => ({ ...f, profile_photo_url: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleAppointCeo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.assignGroupCeo(ceoForm);
      setShowCeoModal(false);
      setCeoForm({
        full_name: '',
        official_email: '',
        phone: '',
        employee_id: '',
        password: '',
        must_change_password: false,
        mfa_enabled: true,
        delegated_approval_limit_kes: 2500000,
      });
      await loadAll();
      showToast('CEO – Klinik Group appointed and all Department Heads linked to CEO reporting line.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleCeoStatus = async (ceoId: string, status: 'active' | 'suspended' | 'deactivated') => {
    try {
      await api.updateGroupCeoStatus({ ceo_id: ceoId, status });
      await loadAll();
      showToast(`CEO – Klinik Group account status updated to ${status}.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleResetCeoPassword = async (ceoId: string) => {
    const newPass = window.prompt('Enter strong temporary password for CEO – Klinik Group (min 8 chars, mixed case + number + special char):');
    if (!newPass) return;
    try {
      await api.resetGroupCeoPassword({ ceo_id: ceoId, new_password: newPass, must_change_password: true });
      await loadAll();
      showToast('CEO credentials reset and active executive sessions revoked.');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createKlinikDepartment({
        code: deptForm.code,
        name: deptForm.name,
        mandate: deptForm.mandate,
        responsibilities: deptForm.responsibilities.split('\n').map((s) => s.trim()).filter(Boolean),
        restrictions: deptForm.restrictions.split('\n').map((s) => s.trim()).filter(Boolean),
        monthly_budget_kes: Number(deptForm.monthly_budget_kes || 500000),
      });
      setShowDeptModal(false);
      setDeptForm({ code: '', name: '', mandate: '', responsibilities: '', restrictions: '', monthly_budget_kes: 500000 });
      await loadAll();
      setSelectedDeptCode(res.department.code);
      showToast(`Department '${res.department.name}' added and linked to CEO reporting line.`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const activeDepartment = departments.find((d) => d.code === selectedDeptCode);

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Klinik Staff &amp; Departments Governance
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Internal HQ employee lifecycle, {departments.length} operational departments, CEO – Klinik Group reporting line, granular 9-action RBAC matrix, and tamper-evident activity audits. Strictly isolated from external Facility, Pharmacy, Courier, and Customer accounts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleExportCsv('staff')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Staff CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Internal Staff</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            title="Refresh data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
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
          <button type="button" onClick={() => setToast(null)} className="text-emerald-700 hover:text-emerald-900 cursor-pointer">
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
          <button type="button" onClick={() => setError(null)} className="text-rose-700 hover:text-rose-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Invitation / Recovery Token Banner */}
      {createdTokenInfo && (
        <div className="bg-slate-900 text-white rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-semibold text-emerald-300">{createdTokenInfo.title}</div>
            <div className="text-slate-300">
              Account: <span className="font-mono text-white">{createdTokenInfo.email}</span> · Share this secure one-time activation token with the employee to set their strong password on the login portal:
            </div>
            <div className="font-mono text-sm text-amber-300 bg-slate-800 px-3 py-1.5 rounded-lg inline-block mt-1">
              {createdTokenInfo.token}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(createdTokenInfo.token);
                showToast('Token copied to clipboard.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white text-slate-900 font-semibold rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Token</span>
            </button>
            <button
              type="button"
              onClick={() => setCreatedTokenInfo(null)}
              className="px-3 py-2 text-slate-300 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'overview', label: 'Consolidated Overview', icon: Building2 },
          { id: 'staff', label: `Staff Directory (${staffList.length})`, icon: Users },
          { id: 'departments', label: 'Departments & Role Matrix', icon: SlidersHorizontal },
          { id: 'collaboration', label: `Handovers & Escalations (${handovers.length})`, icon: ArrowRightLeft },
          { id: 'reports', label: 'Reports & Exports', icon: BarChart3 },
          { id: 'audit', label: `Activity Audit Logs (${auditLogs.length})`, icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as AdminSubTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CONSOLIDATED OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* CEO – Klinik Group Governance & Appointment Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-slate-900 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900">
                  CEO – Klinik Group · Executive Appointment &amp; Reporting Line
                </h3>
                {ceoStatus?.active_ceo ? (
                  <span className="text-[11px] font-bold uppercase text-emerald-700">
                    {ceoStatus.active_ceo.status}
                  </span>
                ) : (
                  <span className="text-[11px] font-bold uppercase text-amber-700">Not Appointed</span>
                )}
              </div>
              {ceoStatus?.active_ceo ? (
                <p className="text-xs text-slate-600">
                  Appointed Executive: <strong className="text-slate-900">{ceoStatus.active_ceo.full_name}</strong> ({ceoStatus.active_ceo.official_email} · {ceoStatus.active_ceo.employee_id}) · Delegated Limit:{' '}
                  <span className="font-mono">KES {Number(ceoStatus.active_ceo.delegated_approval_limit_kes || 0).toLocaleString()}</span> ·{' '}
                  {ceoStatus.departments_reporting_count} of {ceoStatus.total_departments_count} Department Heads reporting directly to Group CEO.
                </p>
              ) : (
                <p className="text-xs text-slate-600">
                  No active CEO – Klinik Group appointed yet. Appoint the Group CEO to establish executive reporting across all {departments.length} departments.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCeoModal(true)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {ceoStatus?.active_ceo ? 'Update / Reappoint Group CEO' : 'Appoint CEO – Klinik Group'}
              </button>
              {ceoStatus?.active_ceo && (
                <>
                  <button
                    type="button"
                    onClick={() => handleResetCeoPassword(ceoStatus.active_ceo!.id)}
                    className="px-3 py-2 text-xs font-medium text-amber-800 bg-white border border-amber-300 hover:bg-amber-50 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Reset CEO Password
                  </button>
                  {ceoStatus.active_ceo.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => handleToggleCeoStatus(ceoStatus.active_ceo!.id, 'suspended')}
                      className="px-3 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Suspend CEO
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleCeoStatus(ceoStatus.active_ceo!.id, 'active')}
                      className="px-3 py-2 text-xs font-medium text-emerald-700 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Activate CEO
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Org KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total Internal Staff', val: consolidatedReport?.totals?.total_staff ?? staffList.length },
              { label: 'Active Staff', val: consolidatedReport?.totals?.active_staff ?? 0 },
              { label: 'Pending Invites', val: consolidatedReport?.totals?.invited_staff ?? 0 },
              { label: 'Suspended', val: consolidatedReport?.totals?.suspended_staff ?? 0 },
              { label: 'Open Dept Tasks', val: consolidatedReport?.totals?.open_tasks ?? 0 },
              { label: 'Open Escalations', val: consolidatedReport?.totals?.open_escalations ?? 0 },
              { label: 'Fin Checker Queue', val: consolidatedReport?.totals?.pending_financial_approvals ?? 0 },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-[11px] font-medium text-slate-500">{kpi.label}</div>
                <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">{kpi.val}</div>
              </div>
            ))}
          </div>

          {/* Operational Departments Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {departments.map((dept) => {
              const repDept = consolidatedReport?.departments?.find((d: any) => d.department_code === dept.code);
              return (
                <div key={dept.code} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{dept.name}</h3>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Head: <span className="font-medium text-slate-800">{dept.head_staff_name || 'Unassigned'}</span>
                        </div>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-700 font-semibold whitespace-nowrap">
                        {dept.active_staff_count}/{dept.staff_count} active
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{dept.mandate}</p>
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      {(repDept?.kpis || []).slice(0, 3).map((k: any) => (
                        <div key={k.key} className="flex items-center justify-between text-xs gap-2">
                          <span className="text-slate-500 truncate">{k.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">{k.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setStaffDeptFilter(dept.code);
                        setSubTab('staff');
                      }}
                      className="text-slate-700 hover:text-slate-900 font-medium hover:underline cursor-pointer"
                    >
                      View Staff ({dept.staff_count})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDeptCode(dept.code);
                        setSubTab('departments');
                      }}
                      className="text-cyan-700 hover:text-cyan-900 font-medium hover:underline cursor-pointer"
                    >
                      Configure RBAC
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: INTERNAL STAFF DIRECTORY */}
      {subTab === 'staff' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search name, email, employee ID, or job title..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={staffDeptFilter}
                onChange={(e) => setStaffDeptFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                <option value="all">All {departments.length} Departments</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>{d.name}</option>
                ))}
              </select>
              <select
                value={staffStatusFilter}
                onChange={(e) => setStaffStatusFilter(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="invited">Invited (Pending)</option>
                <option value="suspended">Suspended</option>
                <option value="deactivated">Deactivated</option>
              </select>
            </div>
          </div>

          {filteredStaff.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-800">No internal Klinik staff accounts found</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click "Add Internal Staff" above to onboard employees across Business Development, Customer Success, Pharmacy Operations, Logistics Operations, Clinical Governance, or Finance.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Employee</th>
                    <th className="px-4 py-3 font-semibold">Employee ID</th>
                    <th className="px-4 py-3 font-semibold">Department</th>
                    <th className="px-4 py-3 font-semibold">Job Title &amp; Level</th>
                    <th className="px-4 py-3 font-semibold">Manager</th>
                    <th className="px-4 py-3 font-semibold">Status &amp; Security</th>
                    <th className="px-4 py-3 font-semibold">Last Login</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {s.profile_photo_url ? (
                            <img
                              src={s.profile_photo_url}
                              alt={s.full_name}
                              loading="lazy"
                              decoding="async"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-semibold text-slate-700 shrink-0">
                              {s.full_name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{s.full_name}</div>
                            <div className="text-[11px] text-slate-500 font-mono truncate">{s.official_email}</div>
                            <div className="text-[11px] text-slate-400 font-mono">{s.phone}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">{s.employee_id}</td>
                      <td className="px-4 py-3 text-slate-800 font-medium">{s.department_name}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{s.job_title}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.permission_level.replace('_', ' ')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{s.reporting_manager_name || '—'}</td>
                      <td className="px-4 py-3">
                        <div
                          className={`font-semibold uppercase text-[11px] ${
                            s.account_status === 'active'
                              ? 'text-emerald-700'
                              : s.account_status === 'invited'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {s.account_status}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {s.mfa_enabled ? 'MFA On' : 'MFA Off'}
                          {s.temporary_responsibilities?.some((t) => !t.revoked_at && t.expires_at > new Date().toISOString())
                            ? ' · Temp Grant Active'
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                        {s.last_login ? new Date(s.last_login).toLocaleString() : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded cursor-pointer whitespace-nowrap"
                          >
                            Edit / Permissions
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferTarget(s);
                              setTransferForm({
                                target_department_code: s.department_code === 'business_development' ? 'customer_success' : 'business_development',
                                new_permission_level: s.permission_level,
                                new_job_title: s.job_title,
                                reason: '',
                              });
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-cyan-800 bg-white border border-cyan-300 hover:bg-cyan-50 rounded cursor-pointer whitespace-nowrap"
                          >
                            Transfer
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePasswordRecovery(s)}
                            className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-white border border-amber-300 hover:bg-amber-50 rounded cursor-pointer whitespace-nowrap"
                          >
                            Reset Password
                          </button>
                          {s.account_status === 'active' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(s, 'suspended')}
                                className="px-2 py-1 text-[11px] font-medium text-rose-700 bg-white border border-rose-300 hover:bg-rose-50 rounded cursor-pointer whitespace-nowrap"
                              >
                                Suspend
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStatusChange(s, 'deactivated')}
                                className="px-2 py-1 text-[11px] font-medium text-rose-900 bg-rose-50 border border-rose-300 hover:bg-rose-100 rounded cursor-pointer whitespace-nowrap"
                              >
                                Offboard
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(s, 'active')}
                              className="px-2 py-1 text-[11px] font-medium text-emerald-700 bg-white border border-emerald-300 hover:bg-emerald-50 rounded cursor-pointer whitespace-nowrap"
                            >
                              Activate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setAuditStaffFilter(s.id);
                              setSubTab('audit');
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer whitespace-nowrap"
                          >
                            Logs
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DEPARTMENTS & GRANULAR 9-ACTION ROLE MATRIX */}
      {subTab === 'departments' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          {/* Dept Selector List */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5 h-fit">
            <div className="px-2 py-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {departments.length} Departments
              </span>
              <button
                type="button"
                onClick={() => setShowDeptModal(true)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>Add Dept</span>
              </button>
            </div>
            {departments.map((d) => (
              <button
                key={d.code}
                type="button"
                onClick={() => setSelectedDeptCode(d.code)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors cursor-pointer ${
                  selectedDeptCode === d.code
                    ? 'bg-slate-900 text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>{d.name}</span>
                  <span className="font-mono tabular-nums text-[11px] opacity-80">{d.staff_count}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Dept Governance & Role Matrix */}
          <div className="lg:col-span-3 space-y-5">
            {activeDepartment && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{activeDepartment.name}</h3>
                    <p className="text-xs text-slate-600 mt-1">{activeDepartment.mandate}</p>
                  </div>
                  <div className="min-w-[220px]">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Assigned Department Head
                    </label>
                    <select
                      value={activeDepartment.head_staff_id || ''}
                      onChange={(e) => handleAssignDeptHead(activeDepartment.code, e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                    >
                      <option value="">-- Unassigned --</option>
                      {staffList
                        .filter((s) => s.department_code === activeDepartment.code)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} ({s.employee_id})
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800 mb-1.5">Core Mandate &amp; Responsibilities</div>
                    <ul className="space-y-1 text-slate-600 list-disc pl-4">
                      {activeDepartment.responsibilities.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-rose-800 mb-1.5">Hard Boundary Restrictions</div>
                    <ul className="space-y-1 text-slate-600 list-disc pl-4">
                      {activeDepartment.restrictions.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* Granular Role Template Matrix */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Department Role Template &amp; 9-Action Permission Matrix
                  </h4>
                  <p className="text-xs text-slate-500">
                    Configure default granular permissions per permission level. Department mandate guardrails prevent cross-mandate leakage.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
                  >
                    {deptTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.role_title} ({t.permission_level.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSaveTemplate}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Save Matrix
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Module</th>
                      {KLINIK_PERMISSION_ACTIONS.map((act) => (
                        <th key={act} className="px-2 py-2.5 font-semibold text-center">{act}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {KLINIK_MODULE_CATALOG.filter((m) =>
                      isModulePermittedForDepartment(selectedDeptCode, m.code)
                    ).map((mod) => {
                      const entry = editingTemplatePerms.find((p) => p.module === mod.code);
                      return (
                        <tr key={mod.code} className="hover:bg-slate-50/60">
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">{mod.label}</div>
                            <div className="text-[11px] text-slate-500">{mod.description}</div>
                          </td>
                          {KLINIK_PERMISSION_ACTIONS.map((act) => {
                            const checked = Boolean(entry && entry.actions.includes(act));
                            return (
                              <td key={act} className="px-2 py-2.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleTemplateAction(mod.code, act)}
                                  className="w-4 h-4 rounded border-slate-300 text-slate-900 cursor-pointer"
                                />
                              </td>
                            );
                          })}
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

      {/* TAB 4: COLLABORATION, HANDOVERS, ESCALATIONS, FINANCE MAKER-CHECKER */}
      {subTab === 'collaboration' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Submit Cross-Dept Handover */}
            <form onSubmit={handleSubmitHandover} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Submit Cross-Department Handover</h3>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Handover Route *</label>
                <select
                  value={handoverForm.route_code}
                  onChange={(e) => setHandoverForm((f) => ({ ...f, route_code: e.target.value as KlinikHandoverRouteCode }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {KLINIK_HANDOVER_ROUTES.map((r) => (
                    <option key={r.route_code} value={r.route_code}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Subject *</label>
                <input
                  type="text"
                  required
                  value={handoverForm.subject}
                  onChange={(e) => setHandoverForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="e.g. Onboard Nairobi Central Pharmacy"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Facility / Order Ref</label>
                <input
                  type="text"
                  value={handoverForm.facility_name}
                  onChange={(e) => setHandoverForm((f) => ({ ...f, facility_name: e.target.value }))}
                  placeholder="Optional facility or order name"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Summary *</label>
                <textarea
                  rows={2}
                  required
                  value={handoverForm.summary}
                  onChange={(e) => setHandoverForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="Describe action required by receiving department..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Dispatch Handover
              </button>
            </form>

            {/* Raise Escalation */}
            <form onSubmit={handleSubmitEscalation} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Dispatch Departmental Escalation</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">From Dept</label>
                  <select
                    value={escalationForm.source_department}
                    onChange={(e) => setEscalationForm((f) => ({ ...f, source_department: e.target.value as KlinikDepartmentCode }))}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Target Dept</label>
                  <select
                    value={escalationForm.target_department}
                    onChange={(e) => setEscalationForm((f) => ({ ...f, target_department: e.target.value as KlinikDepartmentCode }))}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Escalation Title *</label>
                <input
                  type="text"
                  required
                  value={escalationForm.title}
                  onChange={(e) => setEscalationForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Urgent SLA breach / Safety review"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Description *</label>
                <textarea
                  rows={2}
                  required
                  value={escalationForm.description}
                  onChange={(e) => setEscalationForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
              >
                Raise Escalation
              </button>
            </form>

            {/* Department Announcements */}
            <form onSubmit={handleSubmitAnnouncement} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Publish Internal Announcement</h3>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Audience</label>
                <select
                  value={announcementForm.department_code}
                  onChange={(e) => setAnnouncementForm((f) => ({ ...f, department_code: e.target.value as any }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All {departments.length} Klinik Departments</option>
                  {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Headline *</label>
                <input
                  type="text"
                  required
                  value={announcementForm.title}
                  onChange={(e) => setAnnouncementForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Message *</label>
                <textarea
                  rows={2}
                  required
                  value={announcementForm.message}
                  onChange={(e) => setAnnouncementForm((f) => ({ ...f, message: e.target.value }))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Publish Announcement
              </button>
            </form>
          </div>

          {/* Active Cross-Dept Handover Queue & Escalations */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Cross-Department Handover Queue</h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">{handovers.length} total</span>
            </div>
            {handovers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No cross-department handovers recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Route</th>
                      <th className="px-4 py-2.5">Subject &amp; Facility</th>
                      <th className="px-4 py-2.5">Submitted By</th>
                      <th className="px-4 py-2.5">Priority</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {handovers.map((h) => (
                      <tr key={h.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-800 whitespace-nowrap">
                          {h.source_department.replace(/_/g, ' ')} → {h.target_department.replace(/_/g, ' ')}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{h.subject}</div>
                          <div className="text-[11px] text-slate-500">{h.summary}</div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{h.submitted_by_name}</td>
                        <td className="px-4 py-2.5 uppercase font-mono text-[11px]">{h.priority}</td>
                        <td className="px-4 py-2.5 uppercase font-semibold text-[11px] text-cyan-700">{h.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Finance Maker-Checker Approvals Ledger */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Finance Maker-Checker Queue (Separation of Duties)</h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">{finRequests.length} requests</span>
            </div>
            {finRequests.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No Maker-Checker financial approval requests submitted yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Ref</th>
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5">Amount</th>
                      <th className="px-4 py-2.5">Prepared By (Maker)</th>
                      <th className="px-4 py-2.5">Reviewed By (Checker)</th>
                      <th className="px-4 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {finRequests.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-mono">{r.reference_code}</td>
                        <td className="px-4 py-2.5 capitalize">{r.request_type.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums font-semibold">KES {r.amount_kes.toLocaleString()}</td>
                        <td className="px-4 py-2.5">{r.prepared_by_name}</td>
                        <td className="px-4 py-2.5">{r.approved_by_name || 'Awaiting Separate Checker'}</td>
                        <td className="px-4 py-2.5 uppercase font-semibold text-[11px]">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CONSOLIDATED & DEPARTMENTAL REPORTS + CSV / PDF EXPORT */}
      {subTab === 'reports' && (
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
                  <option value="daily">Daily (Today)</option>
                  <option value="weekly">Weekly (7 Days)</option>
                  <option value="monthly">Monthly (30 Days)</option>
                  <option value="quarterly">Quarterly (90 Days)</option>
                  <option value="custom">Custom Date Range</option>
                </select>
              </div>
              {reportRange === 'custom' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">End Date</label>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Department Scope</label>
                <select
                  value={reportDeptScope}
                  onChange={(e) => setReportDeptScope(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">Consolidated (All 6 Departments)</option>
                  {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                </select>
              </div>
              <button
                type="button"
                onClick={refreshReportOnly}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Apply Filter
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportCsv('report')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Report CSV</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Klinik Operational Performance Report — {consolidatedReport?.period_label || 'Monthly'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Generated {consolidatedReport?.generated_at ? new Date(consolidatedReport.generated_at).toLocaleString() : ''}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Dept Head</th>
                    <th className="px-4 py-3">KPI Indicator</th>
                    <th className="px-4 py-3 text-right">Value</th>
                    <th className="px-4 py-3 text-right">Active Staff</th>
                    <th className="px-4 py-3 text-right">Open Tasks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(consolidatedReport?.departments || [])
                    .filter((d: any) => reportDeptScope === 'all' || d.department_code === reportDeptScope)
                    .flatMap((d: any) =>
                      (d.kpis || []).map((k: any, idx: number) => (
                        <tr key={`${d.department_code}-${k.key}`}>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {idx === 0 ? d.department_name : ''}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {idx === 0 ? d.head_name : ''}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">{k.label}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">{k.value}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                            {idx === 0 ? d.staff_summary?.active : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                            {idx === 0 ? d.tasks_summary?.open : ''}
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

      {/* TAB 6: CENTRAL IMMUTABLE ACTIVITY AUDIT LOGS */}
      {subTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Immutable Staff Activity Audit Ledger</h3>
              <p className="text-[11px] text-slate-500">
                SHA-256 hash-chained records covering logins, permission updates, transfers, financial approvals, clinical inspection, and denied boundary attempts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={auditDeptFilter}
                onChange={(e) => setAuditDeptFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Departments</option>
                <option value="platform_superadmin">Platform Governance</option>
                {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
              </select>
              <select
                value={auditStaffFilter}
                onChange={(e) => setAuditStaffFilter(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">All Employees</option>
                {staffList.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.employee_id})</option>)}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Action &amp; Module</th>
                  <th className="px-4 py-2.5">Outcome</th>
                  <th className="px-4 py-2.5">Integrity Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No matching audit log events recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(l.timestamp).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{l.employee_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{l.employee_id || l.staff_id}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{l.department_name}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-mono text-[11px] font-semibold text-slate-900">{l.action_performed}</div>
                        <div className="text-[11px] text-slate-500">{l.module_accessed}{l.record_affected ? ` (${l.record_affected})` : ''}</div>
                      </td>
                      <td className={`px-4 py-2.5 uppercase font-semibold text-[11px] ${l.outcome === 'allowed' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {l.outcome}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                        {l.integrity_hash.slice(0, 14)}...
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: CREATE INTERNAL STAFF */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Create Klinik Internal Staff Account</h3>
                <p className="text-xs text-slate-500">Internal HQ staff account (strictly isolated from Facility, Courier, and Customer accounts).</p>
              </div>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateStaff} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={createForm.full_name}
                    onChange={(e) => setCreateForm((f) => ({ ...f, full_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Employee ID (Unique) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. KLK-EMP-102"
                    value={createForm.employee_id}
                    onChange={(e) => setCreateForm((f) => ({ ...f, employee_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Official Klinik Email *</label>
                  <input
                    type="email"
                    required
                    placeholder="name@klinik.co.ke"
                    value={createForm.official_email}
                    onChange={(e) => setCreateForm((f) => ({ ...f, official_email: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    placeholder="+254 712 000 000"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department *</label>
                  <select
                    value={createForm.department_code}
                    onChange={(e) => setCreateForm((f) => ({ ...f, department_code: e.target.value as KlinikDepartmentCode }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Permission Level *</label>
                  <select
                    value={createForm.permission_level}
                    onChange={(e) => setCreateForm((f) => ({ ...f, permission_level: e.target.value as KlinikPermissionLevel }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="department_head">Department Head</option>
                    <option value="department_officer">Department Officer</option>
                    <option value="department_viewer">Department Analyst / Viewer</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Job Title (Flexible Role) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Regional Growth Lead / Compliance Auditor"
                    value={createForm.job_title}
                    onChange={(e) => setCreateForm((f) => ({ ...f, job_title: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Reporting Manager</label>
                  <select
                    value={createForm.reporting_manager_id}
                    onChange={(e) => setCreateForm((f) => ({ ...f, reporting_manager_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Reports to Klinik SuperAdmin</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>{s.full_name} ({s.department_name})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Profile Photograph (Optional)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePhotoUpload(e.target.files?.[0] || null, 'create')}
                    className="w-full text-[11px] text-slate-600"
                  />
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="create-mfa"
                    type="checkbox"
                    checked={createForm.mfa_enabled}
                    onChange={(e) => setCreateForm((f) => ({ ...f, mfa_enabled: e.target.checked }))}
                    className="w-4 h-4 rounded"
                  />
                  <label htmlFor="create-mfa" className="font-medium text-slate-700">
                    Require Multi-Factor Authentication (MFA) on Sign-In
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Create &amp; Issue Invitation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT STAFF, CUSTOM PERMISSIONS & TEMPORARY RESPONSIBILITIES */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 space-y-5 my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Edit Staff Profile &amp; Permissions — {editTarget.full_name} ({editTarget.employee_id})
                </h3>
                <p className="text-xs text-slate-500">Department: {editTarget.department_name}</p>
              </div>
              <button type="button" onClick={() => setEditTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStaffEdit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editForm.full_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Official Email</label>
                  <input
                    type="email"
                    required
                    value={editForm.official_email}
                    onChange={(e) => setEditForm((f) => ({ ...f, official_email: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    required
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Job Title</label>
                  <input
                    type="text"
                    required
                    value={editForm.job_title}
                    onChange={(e) => setEditForm((f) => ({ ...f, job_title: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Permission Level</label>
                  <select
                    value={editForm.permission_level}
                    onChange={(e) => setEditForm((f) => ({ ...f, permission_level: e.target.value as KlinikPermissionLevel }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="department_head">Department Head</option>
                    <option value="department_officer">Department Officer</option>
                    <option value="department_viewer">Department Viewer</option>
                  </select>
                </div>
                <div className="flex items-center gap-2 pt-5">
                  <input
                    id="edit-mfa"
                    type="checkbox"
                    checked={editForm.mfa_enabled}
                    onChange={(e) => setEditForm((f) => ({ ...f, mfa_enabled: e.target.checked }))}
                    className="w-4 h-4 rounded"
                  />
                  <label htmlFor="edit-mfa" className="font-medium text-slate-700">MFA Required</label>
                </div>
              </div>

              {/* Staff Custom Permissions Matrix */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-800">Individual Module &amp; Action Overrides ({editTarget.department_name})</div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase">
                      <tr>
                        <th className="px-3 py-2">Module</th>
                        {KLINIK_PERMISSION_ACTIONS.map((a) => (
                          <th key={a} className="px-1.5 py-2 text-center">{a}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {KLINIK_MODULE_CATALOG.filter((m) =>
                        isModulePermittedForDepartment(editTarget.department_code, m.code)
                      ).map((mod) => {
                        const entry = editCustomPerms.find((p) => p.module === mod.code);
                        return (
                          <tr key={mod.code}>
                            <td className="px-3 py-2 font-medium text-slate-800">{mod.label}</td>
                            {KLINIK_PERMISSION_ACTIONS.map((a) => (
                              <td key={a} className="px-1.5 py-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={Boolean(entry && entry.actions.includes(a))}
                                  onChange={() => toggleStaffCustomAction(mod.code, a)}
                                  className="w-4 h-4 rounded cursor-pointer"
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Save Profile &amp; Permissions
                </button>
              </div>
            </form>

            {/* Time-Limited Temporary Responsibilities */}
            <div className="pt-4 border-t border-slate-200 space-y-3 text-xs">
              <div className="font-semibold text-slate-900">Temporary Time-Bound Responsibilities</div>
              {editTarget.temporary_responsibilities.length > 0 && (
                <div className="space-y-1.5">
                  {editTarget.temporary_responsibilities.map((tr) => (
                    <div key={tr.id} className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
                      <div>
                        <span className="font-semibold text-slate-900">{tr.title}</span> — module{' '}
                        <span className="font-mono">{tr.module}</span> ({tr.actions.join(', ')}) · Expires{' '}
                        {new Date(tr.expires_at).toLocaleString()}
                      </div>
                      {!tr.revoked_at ? (
                        <button
                          type="button"
                          onClick={() => handleRevokeTempResponsibility(tr.id)}
                          className="text-rose-700 font-semibold hover:underline cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-slate-400">Revoked</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Grant Title</label>
                  <input
                    type="text"
                    value={tempForm.title}
                    onChange={(e) => setTempForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Acting Onboarding Cover"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Module</label>
                  <select
                    value={tempForm.module}
                    onChange={(e) => setTempForm((f) => ({ ...f, module: e.target.value as KlinikModuleCode }))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {KLINIK_MODULE_CATALOG.filter((m) => m.code !== 'fin_approvals').map((m) => (
                      <option key={m.code} value={m.code}>{m.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-1">Hours &amp; Reason</label>
                  <input
                    type="text"
                    value={tempForm.reason}
                    onChange={(e) => setTempForm((f) => ({ ...f, reason: e.target.value }))}
                    placeholder="Reason for temporary cover"
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleGrantTempResponsibility}
                  className="px-3 py-1.5 font-semibold text-white bg-cyan-700 hover:bg-cyan-800 rounded-lg cursor-pointer"
                >
                  Grant 48h Access
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TRANSFER EMPLOYEE BETWEEN DEPARTMENTS */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Transfer Department — {transferTarget.full_name}
              </h3>
              <button type="button" onClick={() => setTransferTarget(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
              Transferring departments automatically revokes all previous departmental permissions, custom grants, temporary delegations, and active sessions.
            </div>
            <form onSubmit={handleTransferStaff} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Department *</label>
                <select
                  value={transferForm.target_department_code}
                  onChange={(e) => setTransferForm((f) => ({ ...f, target_department_code: e.target.value as KlinikDepartmentCode }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {departments.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">New Permission Level</label>
                <select
                  value={transferForm.new_permission_level}
                  onChange={(e) => setTransferForm((f) => ({ ...f, new_permission_level: e.target.value as KlinikPermissionLevel }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="department_head">Department Head</option>
                  <option value="department_officer">Department Officer</option>
                  <option value="department_viewer">Department Viewer</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">New Job Title</label>
                <input
                  type="text"
                  value={transferForm.new_job_title}
                  onChange={(e) => setTransferForm((f) => ({ ...f, new_job_title: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Transfer Reason</label>
                <input
                  type="text"
                  value={transferForm.reason}
                  onChange={(e) => setTransferForm((f) => ({ ...f, reason: e.target.value }))}
                  placeholder="Optional operational rationale"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL: APPOINT OR UPDATE CEO – KLINIK GROUP */}
      {showCeoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Appoint / Update CEO – Klinik Group
              </h3>
              <button type="button" onClick={() => setShowCeoModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              This role sits above all Klinik Department Heads and business units. SuperAdmin manages appointment, suspension, and password resets; executive governance and reporting belong strictly to the appointed CEO.
            </p>
            <form onSubmit={handleAppointCeo} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={ceoForm.full_name}
                    onChange={(e) => setCeoForm((f) => ({ ...f, full_name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Official Email *</label>
                  <input
                    type="email"
                    required
                    value={ceoForm.official_email}
                    onChange={(e) => setCeoForm((f) => ({ ...f, official_email: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={ceoForm.phone}
                    onChange={(e) => setCeoForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Employee ID</label>
                  <input
                    type="text"
                    placeholder="Auto-generated if empty"
                    value={ceoForm.employee_id}
                    onChange={(e) => setCeoForm((f) => ({ ...f, employee_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Strong Password *</label>
                  <input
                    type="password"
                    required
                    placeholder="Min 8 chars, mixed case, digit & symbol"
                    value={ceoForm.password}
                    onChange={(e) => setCeoForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Delegated Limit (KES)</label>
                  <input
                    type="number"
                    min={0}
                    value={ceoForm.delegated_approval_limit_kes}
                    onChange={(e) => setCeoForm((f) => ({ ...f, delegated_approval_limit_kes: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ceoForm.mfa_enabled}
                    onChange={(e) => setCeoForm((f) => ({ ...f, mfa_enabled: e.target.checked }))}
                  />
                  <span>MFA Required</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ceoForm.must_change_password}
                    onChange={(e) => setCeoForm((f) => ({ ...f, must_change_password: e.target.checked }))}
                  />
                  <span>Force Password Reset on 1st Login</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCeoModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
                  Confirm CEO Appointment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW KLINIK DEPARTMENT */}
      {showDeptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Create New Klinik Operational Department
              </h3>
              <button type="button" onClick={() => setShowDeptModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDepartment} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. legal_compliance"
                    value={deptForm.code}
                    onChange={(e) => setDeptForm((f) => ({ ...f, code: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Legal & Regulatory Affairs"
                    value={deptForm.name}
                    onChange={(e) => setDeptForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mandate *</label>
                <input
                  type="text"
                  required
                  value={deptForm.mandate}
                  onChange={(e) => setDeptForm((f) => ({ ...f, mandate: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Responsibilities (one per line)</label>
                <textarea
                  rows={2}
                  value={deptForm.responsibilities}
                  onChange={(e) => setDeptForm((f) => ({ ...f, responsibilities: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Monthly Baseline Budget (KES)</label>
                <input
                  type="number"
                  min={0}
                  value={deptForm.monthly_budget_kes}
                  onChange={(e) => setDeptForm((f) => ({ ...f, monthly_budget_kes: Number(e.target.value) }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDeptModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
                  Create Department
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
