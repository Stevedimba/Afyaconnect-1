import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Layers,
  Key,
  Lock,
  Plus,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Edit3,
  FileText,
} from 'lucide-react';
import {
  CentreDepartment,
  CentreRbacAuditLog,
  CentreRoleCode,
  CentreRoleDefinition,
  CorporateClient,
  FacilityUserAssignment,
  PractitionerSubtype,
  Role,
  SensitiveRoleChangeRequest,
  UserSession,
} from '../../types';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import {
  CENTRE_PERMISSION_CATEGORIES,
  DEFAULT_CENTRE_ROLE_DEFINITIONS,
  PRACTITIONER_SUBTYPES,
} from '../../data/defaultCentreRbac';
import {
  useCreateForm,
  emitAppToast,
  checkProfileDuplicatesInSupabase,
  phonesMatchKenyan,
  sanitizeFriendlyErrorMessage,
  FRIENDLY_FORM_ERRORS,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface CentreStaffRbacViewProps {
  facilityId: string;
  facilityName: string;
  initialView?: 'staff' | 'departments' | 'audit_logs';
}

type StaffRow = UserSession & {
  assignment: FacilityUserAssignment | null;
  effective_role: Role;
  assignment_status: string;
  practitioner_subtype?: PractitionerSubtype;
  department_ids: string[];
  branch_ids: string[];
  assigned_corporate_client_ids: string[];
};

const DEPARTMENT_CATEGORIES: Array<{ value: CentreDepartment['category']; label: string }> = [
  { value: 'medical', label: 'Medical & General Practice' },
  { value: 'counselling_mental_health', label: 'Counselling & Mental Health' },
  { value: 'nutrition', label: 'Nutrition & Dietetics' },
  { value: 'laboratory', label: 'Laboratory & Diagnostics' },
  { value: 'operations', label: 'Front Desk & Operations' },
  { value: 'corporate_wellness', label: 'Corporate Wellness Programmes' },
];

export const CentreStaffRbacView: React.FC<CentreStaffRbacViewProps> = ({
  facilityId,
  facilityName,
  initialView = 'staff',
}) => {
  const { context, roleDefinitions: ctxRoles, can, refreshPermissions } = useCentreRbac();

  const mappedInitialTab: 'staff' | 'departments' | 'matrix' | 'audit' =
    initialView === 'departments' ? 'departments' : initialView === 'audit_logs' ? 'audit' : 'staff';

  const [subTab, setSubTab] = useState<'staff' | 'departments' | 'matrix' | 'audit'>(mappedInitialTab);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [pendingRequests, setPendingRequests] = useState<SensitiveRoleChangeRequest[]>([]);
  const [roleDefinitions, setRoleDefinitions] = useState<CentreRoleDefinition[]>(
    ctxRoles.length > 0 ? ctxRoles : DEFAULT_CENTRE_ROLE_DEFINITIONS
  );
  const [departments, setDepartments] = useState<CentreDepartment[]>([]);
  const [corporateClients, setCorporateClients] = useState<CorporateClient[]>([]);
  const [auditLogs, setAuditLogs] = useState<CentreRbacAuditLog[]>([]);

  // Filters
  const [staffSearch, setStaffSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [matrixRole, setMatrixRole] = useState<CentreRoleCode>('centre_owner');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('all');
  const [auditOutcomeFilter, setAuditOutcomeFilter] = useState<'all' | 'allowed' | 'denied'>('all');

  // Add / Assign Staff Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addMode, setAddMode] = useState<'new' | 'existing'>('new');
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    phone: '',
    role_code: 'receptionist' as CentreRoleCode,
    practitioner_subtype: 'General Practitioner' as PractitionerSubtype,
    department_ids: [] as string[],
    assigned_corporate_client_ids: [] as string[],
    employee_id: '',
    temp_password: '',
    existing_user_id: '',
  });

  // Edit Role & Scope Modal
  const [editingStaff, setEditingStaff] = useState<StaffRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    role_code: 'receptionist' as CentreRoleCode,
    practitioner_subtype: 'General Practitioner' as PractitionerSubtype,
    department_ids: [] as string[],
    assigned_corporate_client_ids: [] as string[],
    justification: '',
  });

  // New Department Form
  const [showDeptForm, setShowDeptForm] = useState(false);
  const [deptForm, setDeptForm] = useState({
    name: '',
    code: '',
    category: 'medical' as CentreDepartment['category'],
    head_name: '',
  });

  const createStaffForm = useCreateForm<
    'name' | 'email' | 'phone' | 'temp_password' | 'existing_user_id' | 'employee_id'
  >({ identifierLabel: 'Employee ID' });
  const editStaffForm = useCreateForm<'name' | 'phone'>();
  const deptFormHook = useCreateForm<'name' | 'code'>({ identifierLabel: 'Department Code' });

  useEffect(() => {
    setSubTab(
      initialView === 'departments' ? 'departments' : initialView === 'audit_logs' ? 'audit' : 'staff'
    );
  }, [initialView]);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const canReadStaff = can('staff_management', 'READ');
  const canCreateStaff = can('staff_management', 'CREATE');
  const canUpdateStaff = can('staff_management', 'UPDATE');
  const canApproveStaff = can('staff_management', 'APPROVE') || context?.role_code === 'centre_owner' || context?.role_code === 'superadmin';
  const canReadDepts = can('departments', 'READ');
  const canCreateDepts = can('departments', 'CREATE');
  const canReadAudit = can('audit_logs', 'READ');

  const isOwnerOrSuper = context?.role_code === 'centre_owner' || context?.role_code === 'superadmin';

  const loadData = useCallback(async () => {
    if (!facilityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const promises: Promise<any>[] = [];
      if (canReadStaff) {
        promises.push(
          api.getCentreStaff(facilityId).then((res) => {
            setStaff(res.staff || []);
            setPendingRequests(res.pending_role_requests || []);
            if (Array.isArray(res.role_definitions) && res.role_definitions.length > 0) {
              setRoleDefinitions(res.role_definitions);
            }
          })
        );
      }
      if (canReadDepts || canReadStaff) {
        promises.push(
          api
            .getCentreDepartments(facilityId)
            .then((res) => setDepartments(res.departments || []))
            .catch(() => {})
        );
      }
      if (can('corporate_clients', 'READ') || canReadStaff) {
        promises.push(
          api
            .getCorporateClients(facilityId)
            .then((res) => setCorporateClients(res.clients || []))
            .catch(() => {})
        );
      }
      if (canReadAudit) {
        promises.push(
          api
            .getCentreAuditLogs(facilityId)
            .then((res) => setAuditLogs(res.logs || []))
            .catch(() => {})
        );
      }
      await Promise.all(promises);
    } catch (err: any) {
      setErrorMsg(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  }, [facilityId, canReadStaff, canReadDepts, canReadAudit, can]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const roleDisplayMap = useMemo(() => {
    const map: Record<string, string> = {};
    roleDefinitions.forEach((r) => {
      map[r.role_code] = r.display_name;
    });
    return map;
  }, [roleDefinitions]);

  const assignableRoles = useMemo(
    () =>
      roleDefinitions.filter(
        (r) => r.role_code !== 'centre_owner' || isOwnerOrSuper
      ),
    [roleDefinitions, isOwnerOrSuper]
  );

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return staff.filter((s) => {
      const roleMatch = roleFilter === 'all' || s.effective_role === roleFilter;
      if (!roleMatch) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q)
      );
    });
  }, [staff, staffSearch, roleFilter]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      if (auditOutcomeFilter !== 'all' && l.outcome !== auditOutcomeFilter) return false;
      if (auditActionFilter !== 'all' && l.resource !== auditActionFilter) return false;
      return true;
    });
  }, [auditLogs, auditOutcomeFilter, auditActionFilter]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (addMode === 'new') {
      const valid = createStaffForm.validateFields([
        { field: 'name', value: addForm.name, required: true },
        { field: 'email', value: addForm.email, required: true, type: 'email' },
        { field: 'phone', value: addForm.phone, required: true, type: 'phone' },
        ...(addForm.temp_password.trim()
          ? [{ field: 'temp_password' as const, value: addForm.temp_password, type: 'password' as const, minLength: 6 }]
          : []),
      ]);
      if (!valid) return;

      const phoneDupLocal = staff.some((s) => phonesMatchKenyan(s.phone, addForm.phone));
      if (phoneDupLocal) {
        createStaffForm.failField('phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
        return;
      }
      const cleanEmail = addForm.email.trim().toLowerCase();
      const emailDupLocal = staff.some((s) => (s.email || '').trim().toLowerCase() === cleanEmail);
      if (emailDupLocal) {
        createStaffForm.failField('email', FRIENDLY_FORM_ERRORS.DUPLICATE_EMAIL);
        return;
      }

      const supaDup = await checkProfileDuplicatesInSupabase({
        phone: addForm.phone,
        email: addForm.email,
        roleFilter: 'any',
      });
      if (supaDup.duplicateField && supaDup.message) {
        createStaffForm.failField(supaDup.duplicateField, supaDup.message);
        return;
      }
    } else {
      const valid = createStaffForm.validateFields([
        { field: 'existing_user_id', value: addForm.existing_user_id, required: true },
      ]);
      if (!valid) return;
    }

    await createStaffForm.runSubmit(async () => {
      const payload =
        addMode === 'existing'
          ? {
              existing_user_id: addForm.existing_user_id.trim(),
              role_code: addForm.role_code,
              practitioner_subtype:
                addForm.role_code === 'professional' ? addForm.practitioner_subtype : undefined,
              department_ids: addForm.department_ids,
              assigned_corporate_client_ids: addForm.assigned_corporate_client_ids,
            }
          : {
              name: addForm.name.trim(),
              email: addForm.email.trim(),
              phone: addForm.phone.trim(),
              role_code: addForm.role_code,
              practitioner_subtype:
                addForm.role_code === 'professional' ? addForm.practitioner_subtype : undefined,
              department_ids: addForm.department_ids,
              assigned_corporate_client_ids: addForm.assigned_corporate_client_ids,
              employee_id: addForm.employee_id.trim() || undefined,
              temp_password: addForm.temp_password.trim() || undefined,
            };

      const res = await api.createCentreStaff(facilityId, payload);
      const createdName = res.staff?.name || addForm.name.trim() || 'staff member';
      setShowAddModal(false);
      setAddForm({
        name: '',
        email: '',
        phone: '',
        role_code: 'receptionist',
        practitioner_subtype: 'General Practitioner',
        department_ids: [],
        assigned_corporate_client_ids: [],
        employee_id: '',
        temp_password: '',
        existing_user_id: '',
      });
      createStaffForm.resetFormState();
      const msg = res.onboarding_notice || `Staff ${createdName} created successfully`;
      notify(msg);
      emitAppToast(`Staff ${createdName} created successfully`, 'success');
      await loadData();
    });
  };

  const handleUpdateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setErrorMsg(null);

    const valid = editStaffForm.validateFields([
      { field: 'name', value: editForm.name, required: true },
      { field: 'phone', value: editForm.phone, required: true, type: 'phone' },
    ]);
    if (!valid) return;

    const phoneDupLocal = staff.some(
      (s) => s.id !== editingStaff.id && phonesMatchKenyan(s.phone, editForm.phone)
    );
    if (phoneDupLocal) {
      editStaffForm.failField('phone', FRIENDLY_FORM_ERRORS.DUPLICATE_PHONE);
      return;
    }

    await editStaffForm.runSubmit(async () => {
      const res = await api.updateCentreStaff(facilityId, editingStaff.id, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        role_code: editForm.role_code,
        practitioner_subtype:
          editForm.role_code === 'professional' ? editForm.practitioner_subtype : undefined,
        department_ids: editForm.department_ids,
        assigned_corporate_client_ids: editForm.assigned_corporate_client_ids,
        justification: editForm.justification.trim() || undefined,
      });
      const updatedName = editForm.name.trim();
      setEditingStaff(null);
      editStaffForm.resetFormState();
      const msg = res.pending_owner_approval
        ? res.message || 'Sensitive role elevation queued for Facility Owner approval.'
        : `Staff ${updatedName} updated successfully`;
      notify(msg);
      emitAppToast(msg, 'success');
      await loadData();
      refreshPermissions();
    });
  };

  const handleReviewRoleRequest = async (reqId: string, decision: 'approve' | 'reject') => {
    setErrorMsg(null);
    try {
      await api.reviewCentreRoleChangeRequest(facilityId, reqId, {
        decision,
        notes: decision === 'approve' ? 'Approved via Centre Governance Console' : 'Declined by Facility Owner',
      });
      const msg =
        decision === 'approve'
          ? 'Sensitive role change approved and applied.'
          : 'Sensitive role change request rejected.';
      notify(msg);
      emitAppToast(msg, 'success');
      loadData();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleStatusChange = async (
    row: StaffRow,
    status: 'active' | 'suspended' | 'deactivated'
  ) => {
    setErrorMsg(null);
    try {
      await api.updateCentreStaffStatus(facilityId, row.id, status);
      const msg = `Account ${row.name} updated to ${status.toUpperCase()}.`;
      notify(msg);
      emitAppToast(msg, 'success');
      loadData();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handlePasswordReset = async (row: StaffRow) => {
    setErrorMsg(null);
    try {
      const res = await api.resetCentreStaffPassword(facilityId, row.id);
      const msg = res.message || `Password recovery initiated for ${row.name}.`;
      notify(msg);
      emitAppToast(msg, 'success');
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const valid = deptFormHook.validateFields([
      { field: 'name', value: deptForm.name, required: true },
    ]);
    if (!valid) return;

    const cleanName = deptForm.name.trim().toLowerCase();
    if (departments.some((d) => (d.name || '').trim().toLowerCase() === cleanName)) {
      deptFormHook.failField('name', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Department Name'));
      return;
    }
    const cleanCode = deptForm.code.trim().toLowerCase();
    if (cleanCode && departments.some((d) => (d.code || '').trim().toLowerCase() === cleanCode)) {
      deptFormHook.failField('code', FRIENDLY_FORM_ERRORS.duplicateIdentifier('Department Code'));
      return;
    }

    await deptFormHook.runSubmit(async () => {
      const res = await api.createCentreDepartment(facilityId, {
        name: deptForm.name.trim(),
        code: deptForm.code.trim() || undefined,
        category: deptForm.category,
        head_name: deptForm.head_name.trim() || undefined,
      });
      setShowDeptForm(false);
      setDeptForm({ name: '', code: '', category: 'medical', head_name: '' });
      deptFormHook.resetFormState();
      const msg = `Department "${res.department.name}" created successfully`;
      notify(msg);
      emitAppToast(msg, 'success');
      await loadData();
    });
  };

  const selectedMatrixRoleDef =
    roleDefinitions.find((r) => r.role_code === matrixRole) || roleDefinitions[0];

  const availableTabs = [
    ...(canReadStaff ? [{ id: 'staff' as const, label: `Staff Roster (${staff.length})`, icon: Users }] : []),
    ...(canReadDepts || canReadStaff
      ? [{ id: 'departments' as const, label: `Departments (${departments.length})`, icon: Layers }]
      : []),
    { id: 'matrix' as const, label: 'Role Permission Matrix (11 Roles)', icon: ShieldCheck },
    ...(canReadAudit ? [{ id: 'audit' as const, label: `Immutable Audit Logs (${auditLogs.length})`, icon: FileText }] : []),
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Professional Centre RBAC &amp; ODPC Governance · {facilityName}
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Staff Directory, Role Scopes, Departments &amp; Audit Trail
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforces least-privilege operational access, mandatory owner sign-off on privilege escalations, and clinical privacy separation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          {canCreateStaff && (
            <button
              type="button"
              onClick={() => {
                createStaffForm.resetFormState();
                setShowAddModal(true);
              }}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add / Assign Staff</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {availableTabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* STAFF ROSTER & PENDING APPROVALS */}
      {subTab === 'staff' && (
        <div className="space-y-5">
          {!canReadStaff ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600">
              Your assigned role ({context?.role_display_name}) does not include Staff Directory read permissions. Switch to Role Permission Matrix to inspect your allowed operational boundaries.
            </div>
          ) : (
            <>
              {/* Pending Sensitive Role Change Approvals */}
              {pendingRequests.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <h3 className="font-bold text-amber-950">
                        Pending Sensitive Role Elevations Requiring Facility Owner Sign-Off ({pendingRequests.length})
                      </h3>
                    </div>
                  </div>
                  <div className="divide-y divide-amber-200/80 bg-white border border-amber-200 rounded-lg">
                    {pendingRequests.map((req) => (
                      <div key={req.id} className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-900">
                            {req.target_user_name} ·{' '}
                            <span className="text-slate-600">
                              {roleDisplayMap[req.current_role] || req.current_role}
                            </span>{' '}
                            →{' '}
                            <span className="text-emerald-700">
                              {roleDisplayMap[req.requested_role] || req.requested_role}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Requested by {req.requested_by_name} · {req.created_at.slice(0, 16).replace('T', ' ')} · Justification: {req.justification}
                          </p>
                        </div>
                        {canApproveStaff ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleReviewRoleRequest(req.id, 'approve')}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewRoleRequest(req.id, 'reject')}
                              className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-800 whitespace-nowrap">
                            Awaiting Facility Owner Approval
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Search & Role Filter */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Search staff by name, email or phone..."
                    className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All Centre Roles</option>
                  {roleDefinitions.map((r) => (
                    <option key={r.role_code} value={r.role_code}>
                      {r.display_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Staff Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Staff Member</th>
                        <th className="py-3 px-4">Assigned Role &amp; Subtype</th>
                        <th className="py-3 px-4">Departments / Corporate Scope</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Governance Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading && staff.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500">
                            Loading Centre staff directory...
                          </td>
                        </tr>
                      ) : filteredStaff.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500">
                            No staff accounts match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredStaff.map((row) => {
                          const roleLabel =
                            roleDisplayMap[row.effective_role] || String(row.effective_role);
                          const deptNames = (row.department_ids || [])
                            .map((id) => departments.find((d) => d.id === id)?.name || id)
                            .join(', ');
                          const corpNames = (row.assigned_corporate_client_ids || [])
                            .map((id) => corporateClients.find((c) => c.id === id)?.organization_name || id)
                            .join(', ');
                          return (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4">
                                <p className="font-bold text-slate-900">{row.name}</p>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  {row.email} · {row.phone}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-slate-900">{roleLabel}</p>
                                <p className="text-[11px] text-slate-500">
                                  {row.practitioner_subtype || (row.effective_role === 'centre_owner' || row.effective_role === 'centre_admin' ? 'Administrative / Operational' : 'Facility Assignment')}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-[11px] text-slate-600">
                                <p>{deptNames ? `Depts: ${deptNames}` : 'All / Facility-wide'}</p>
                                {corpNames && <p className="text-cyan-800">Corps: {corpNames}</p>}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`font-bold uppercase text-[11px] ${
                                    row.assignment_status === 'active'
                                      ? 'text-emerald-700'
                                      : row.assignment_status === 'suspended'
                                      ? 'text-amber-700'
                                      : 'text-rose-700'
                                  }`}
                                >
                                  {row.assignment_status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {canUpdateStaff && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          editStaffForm.resetFormState();
                                          setEditingStaff(row);
                                          setEditForm({
                                            name: row.name,
                                            phone: row.phone || '',
                                            role_code: (row.effective_role === 'admin'
                                              ? 'centre_admin'
                                              : row.effective_role) as CentreRoleCode,
                                            practitioner_subtype:
                                              row.practitioner_subtype || 'General Practitioner',
                                            department_ids: row.department_ids || [],
                                            assigned_corporate_client_ids:
                                              row.assigned_corporate_client_ids || [],
                                            justification: '',
                                          });
                                        }}
                                        className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        <span>Edit Role</span>
                                      </button>
                                      {row.assignment_status === 'active' ? (
                                        <button
                                          type="button"
                                          onClick={() => handleStatusChange(row, 'suspended')}
                                          className="px-2.5 py-1 border border-amber-300 text-amber-800 hover:bg-amber-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                        >
                                          Suspend
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleStatusChange(row, 'active')}
                                          className="px-2.5 py-1 border border-emerald-300 text-emerald-700 hover:bg-emerald-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                        >
                                          Activate
                                        </button>
                                      )}
                                      {row.assignment_status !== 'deactivated' && (
                                        <button
                                          type="button"
                                          onClick={() => handleStatusChange(row, 'deactivated')}
                                          className="px-2.5 py-1 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                        >
                                          Deactivate
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handlePasswordReset(row)}
                                        className="px-2.5 py-1 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                        title="Initiate secure password recovery without displaying credentials"
                                      >
                                        <Key className="w-3 h-3" />
                                        <span>Reset Password</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* DEPARTMENTS */}
      {subTab === 'departments' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Clinical &amp; Operational Departments</h3>
              <p className="text-slate-500">
                Segment staff, Clinical Support Assistants, and patient intake queues by department.
              </p>
            </div>
            {canCreateDepts && (
              <button
                type="button"
                onClick={() => {
                  deptFormHook.resetFormState();
                  setShowDeptForm((v) => !v);
                }}
                className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Department</span>
              </button>
            )}
          </div>

          {showDeptForm && (
            <form
              ref={deptFormHook.formRef}
              onSubmit={handleCreateDepartment}
              noValidate
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
            >
              <h4 className="font-bold text-slate-900">Create Centre Department</h4>
              <FormBannerError message={deptFormHook.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Department Name *</label>
                  <input
                    name="name"
                    value={deptForm.name}
                    onChange={(e) => {
                      setDeptForm({ ...deptForm, name: e.target.value });
                      deptFormHook.clearFieldError('name');
                    }}
                    placeholder="e.g. Mental Health & Counselling"
                    className={getInputErrorClass(
                      deptFormHook.fieldErrors.name,
                      'w-full px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={deptFormHook.fieldErrors.name} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Department Code</label>
                  <input
                    name="code"
                    value={deptForm.code}
                    onChange={(e) => {
                      setDeptForm({ ...deptForm, code: e.target.value });
                      deptFormHook.clearFieldError('code');
                    }}
                    placeholder="e.g. MHC-01"
                    className={getInputErrorClass(
                      deptFormHook.fieldErrors.code,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={deptFormHook.fieldErrors.code} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Category *</label>
                  <select
                    value={deptForm.category}
                    onChange={(e) => setDeptForm({ ...deptForm, category: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {DEPARTMENT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Department Head (Optional)</label>
                  <input
                    value={deptForm.head_name}
                    onChange={(e) => setDeptForm({ ...deptForm, head_name: e.target.value })}
                    placeholder="e.g. Dr. Kamau"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDeptForm(false)}
                  disabled={deptFormHook.isSubmitting}
                  className="px-3.5 py-1.5 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={deptFormHook.isSubmitting}
                  isSlow={deptFormHook.isSlow}
                  label="Save Department"
                  loadingLabel="Saving..."
                  className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold text-xs"
                />
              </div>
            </form>
          )}

          {departments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No departments configured yet. Create departments to scope Clinical Support Assistants and specialty teams.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {departments.map((d) => (
                <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold text-slate-500">{d.code}</span>
                    <span className="text-[11px] font-semibold uppercase text-emerald-700">
                      {d.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{d.name}</h4>
                  <p className="text-[11px] text-slate-500 capitalize">
                    Category: {d.category.replace(/_/g, ' ')}
                  </p>
                  {d.head_name && (
                    <p className="text-[11px] text-slate-700 font-medium">Head: {d.head_name}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ROLE PERMISSION MATRIX */}
      {subTab === 'matrix' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Predefined Professional Centre Roles &amp; Least-Privilege Matrix
              </h3>
              <p className="text-slate-500">
                Inspect action scopes (CREATE, READ, UPDATE, DELETE, APPROVE, EXPORT) and clinical privacy clearance for all 11 roles.
              </p>
            </div>
            <select
              value={matrixRole}
              onChange={(e) => setMatrixRole(e.target.value as CentreRoleCode)}
              className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
            >
              {roleDefinitions.map((r) => (
                <option key={r.role_code} value={r.role_code}>
                  {r.display_name} ({r.role_code})
                </option>
              ))}
            </select>
          </div>

          {selectedMatrixRoleDef && (
            <>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <p className="font-bold text-slate-900 text-sm">{selectedMatrixRoleDef.display_name}</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">{selectedMatrixRoleDef.description}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Clinical Clearance</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {selectedMatrixRoleDef.is_clinical_role ? 'Clinical Role' : 'Non-Clinical Role'} ·{' '}
                    <span className="font-mono">{selectedMatrixRoleDef.sensitive_data_clearance}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Owner Approval Gate</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {selectedMatrixRoleDef.requires_owner_approval_to_assign
                      ? 'Required (Facility Owner Sign-Off)'
                      : 'Standard Admin Assignment'}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">Permission Category</th>
                      <th className="py-2.5 px-4">Allowed Actions</th>
                      <th className="py-2.5 px-4">Record Scope</th>
                      <th className="py-2.5 px-4">Privacy Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {CENTRE_PERMISSION_CATEGORIES.map((cat) => {
                      const entry = selectedMatrixRoleDef.default_permissions.find(
                        (p) => p.category === cat.id
                      );
                      return (
                        <tr key={cat.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4">
                            <p className="font-semibold text-slate-900">{cat.label}</p>
                            <p className="text-[11px] text-slate-500">
                              {cat.group} {cat.is_clinical ? '· Clinical Confidential' : ''}
                            </p>
                          </td>
                          <td className="py-2.5 px-4 font-mono">
                            {entry && entry.actions.length > 0 ? (
                              <span className="font-semibold text-emerald-700">
                                {entry.actions.join(', ')}
                              </span>
                            ) : (
                              <span className="text-slate-400 flex items-center gap-1">
                                <Lock className="w-3 h-3" /> Denied
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">
                            {entry ? entry.scope.replace(/_/g, ' ') : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-slate-500">{entry?.notes || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* IMMUTABLE AUDIT LOGS */}
      {subTab === 'audit' && (
        <div className="space-y-4 text-xs">
          {!canReadAudit ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-600">
              Audit log access is restricted to Facility Owner, Facility Administrator, Clinical Director, and Reports &amp; Compliance Officer.
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Append-Only Hash-Chained RBAC Audit Trail ({filteredAuditLogs.length})
                  </h3>
                  <p className="text-slate-500">
                    Tamper-evident ledger capturing clinical reads, break-glass grants, denied access attempts, and role mutations (KENYA DPA 2019).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={auditOutcomeFilter}
                    onChange={(e) => setAuditOutcomeFilter(e.target.value as any)}
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Outcomes</option>
                    <option value="allowed">Allowed</option>
                    <option value="denied">Denied (403)</option>
                  </select>
                  <select
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                    className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="all">All Resources</option>
                    <option value="role_assignment">Role Assignment</option>
                    <option value="break_glass">Break-Glass</option>
                    <option value="clinical_consultations">Clinical Consultations</option>
                    <option value="prescriptions">Prescriptions</option>
                    <option value="counselling_therapy">Counselling &amp; Therapy</option>
                    <option value="laboratory_requests">Laboratory Requests</option>
                    <option value="patient_records">Patient Records</option>
                    <option value="corporate_wellness">Corporate Wellness</option>
                  </select>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Timestamp</th>
                        <th className="py-3 px-4">Actor &amp; Role</th>
                        <th className="py-3 px-4">Action &amp; Resource</th>
                        <th className="py-3 px-4">Outcome &amp; Scope</th>
                        <th className="py-3 px-4">Integrity Hash &amp; IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAuditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500">
                            No audit entries match the selected filter.
                          </td>
                        </tr>
                      ) : (
                        filteredAuditLogs.slice(0, 120).map((log) => (
                          <tr key={log.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-600 whitespace-nowrap">
                              {log.timestamp.slice(0, 19).replace('T', ' ')}
                            </td>
                            <td className="py-2.5 px-4">
                              <p className="font-semibold text-slate-900">{log.user_name}</p>
                              <p className="text-[11px] text-slate-500 font-mono">{log.user_role}</p>
                            </td>
                            <td className="py-2.5 px-4">
                              <p className="font-semibold text-slate-900">{log.action}</p>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {log.resource}
                                {log.resource_id ? ` · ${log.resource_id}` : ''}
                              </p>
                              {log.emergency_reason && (
                                <p className="text-[11px] text-amber-800 mt-0.5">
                                  Reason: {log.emergency_reason}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-4">
                              <span
                                className={`font-bold uppercase text-[11px] ${
                                  log.outcome === 'allowed' ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {log.outcome}
                              </span>
                              <p className="text-[11px] text-slate-500 font-mono">
                                {log.access_scope}
                              </p>
                            </td>
                            <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">
                              <p>{log.integrity_hash.slice(0, 14)}...</p>
                              <p>{log.ip_address}</p>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* MODAL: ADD / ASSIGN STAFF */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Provision or Assign Centre Staff</h3>
                <p className="text-[11px] text-slate-500">
                  All new facility accounts require mandatory unique phone numbers and operate under {facilityName}.
                </p>
              </div>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>

            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => {
                  setAddMode('new');
                  createStaffForm.resetFormState();
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  addMode === 'new' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Create New Staff User
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddMode('existing');
                  createStaffForm.resetFormState();
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  addMode === 'existing' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                Attach Existing Multi-Facility User
              </button>
            </div>

            <form ref={createStaffForm.formRef} onSubmit={handleCreateStaff} noValidate className="space-y-3">
              <FormBannerError message={createStaffForm.fieldErrors.form} />
              {addMode === 'new' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Full Name *</label>
                    <input
                      name="name"
                      value={addForm.name}
                      onChange={(e) => {
                        setAddForm({ ...addForm, name: e.target.value });
                        createStaffForm.clearFieldError('name');
                      }}
                      placeholder="e.g. Grace Wambui"
                      className={getInputErrorClass(
                        createStaffForm.fieldErrors.name,
                        'w-full px-3 py-2 border rounded-lg focus:outline-none'
                      )}
                    />
                    <FormFieldError message={createStaffForm.fieldErrors.name} />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Work Email *</label>
                    <input
                      name="email"
                      type="email"
                      value={addForm.email}
                      onChange={(e) => {
                        setAddForm({ ...addForm, email: e.target.value });
                        createStaffForm.clearFieldError('email');
                      }}
                      placeholder="staff@centre.co.ke"
                      className={getInputErrorClass(
                        createStaffForm.fieldErrors.email,
                        'w-full px-3 py-2 border rounded-lg focus:outline-none'
                      )}
                    />
                    <FormFieldError message={createStaffForm.fieldErrors.email} />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Unique Phone Number *</label>
                    <input
                      name="phone"
                      value={addForm.phone}
                      onChange={(e) => {
                        setAddForm({ ...addForm, phone: e.target.value });
                        createStaffForm.clearFieldError('phone');
                      }}
                      placeholder="0712 345 678"
                      className={getInputErrorClass(
                        createStaffForm.fieldErrors.phone,
                        'w-full px-3 py-2 border rounded-lg focus:outline-none'
                      )}
                    />
                    <FormFieldError message={createStaffForm.fieldErrors.phone} />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Initial Password (Optional)</label>
                    <input
                      name="temp_password"
                      type="password"
                      value={addForm.temp_password}
                      onChange={(e) => {
                        setAddForm({ ...addForm, temp_password: e.target.value });
                        createStaffForm.clearFieldError('temp_password');
                      }}
                      placeholder="Min 6 chars (or system default)"
                      className={getInputErrorClass(
                        createStaffForm.fieldErrors.temp_password,
                        'w-full px-3 py-2 border rounded-lg focus:outline-none'
                      )}
                    />
                    <FormFieldError message={createStaffForm.fieldErrors.temp_password} />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1">Existing User ID *</label>
                  <input
                    name="existing_user_id"
                    value={addForm.existing_user_id}
                    onChange={(e) => {
                      setAddForm({ ...addForm, existing_user_id: e.target.value });
                      createStaffForm.clearFieldError('existing_user_id');
                    }}
                    placeholder="e.g. usr-..."
                    className={getInputErrorClass(
                      createStaffForm.fieldErrors.existing_user_id,
                      'w-full px-3 py-2 border rounded-lg font-mono focus:outline-none'
                    )}
                  />
                  <FormFieldError message={createStaffForm.fieldErrors.existing_user_id} />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Centre Role *</label>
                  <select
                    value={addForm.role_code}
                    onChange={(e) => setAddForm({ ...addForm, role_code: e.target.value as CentreRoleCode })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.role_code} value={r.role_code}>
                        {r.display_name}
                      </option>
                    ))}
                  </select>
                </div>

                {addForm.role_code === 'professional' && (
                  <div>
                    <label className="block font-semibold mb-1">Practitioner Subtype *</label>
                    <select
                      value={addForm.practitioner_subtype}
                      onChange={(e) =>
                        setAddForm({ ...addForm, practitioner_subtype: e.target.value as PractitionerSubtype })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {PRACTITIONER_SUBTYPES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {departments.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">Department Scope (Optional)</label>
                  <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                    {departments.map((d) => {
                      const checked = addForm.department_ids.includes(d.id);
                      return (
                        <label key={d.id} className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...addForm.department_ids, d.id]
                                : addForm.department_ids.filter((x) => x !== d.id);
                              setAddForm({ ...addForm, department_ids: next });
                            }}
                          />
                          <span className="truncate">{d.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {addForm.role_code === 'corporate_account_manager' && corporateClients.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">Assigned Corporate Accounts</label>
                  <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                    {corporateClients.map((c) => {
                      const checked = addForm.assigned_corporate_client_ids.includes(c.id);
                      return (
                        <label key={c.id} className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...addForm.assigned_corporate_client_ids, c.id]
                                : addForm.assigned_corporate_client_ids.filter((x) => x !== c.id);
                              setAddForm({ ...addForm, assigned_corporate_client_ids: next });
                            }}
                          />
                          <span className="truncate">{c.organization_name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  disabled={createStaffForm.isSubmitting}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={createStaffForm.isSubmitting}
                  isSlow={createStaffForm.isSlow}
                  label="Confirm Provisioning"
                  loadingLabel="Creating..."
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT STAFF ROLE & SCOPE */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-6 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit Role &amp; Scope · {editingStaff.name}</h3>
                <p className="text-[11px] text-slate-500">
                  Promoting to Facility Administrator or Clinical Director by non-owners automatically queues for Facility Owner approval.
                </p>
              </div>
              <button type="button" onClick={() => setEditingStaff(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>

            <form ref={editStaffForm.formRef} onSubmit={handleUpdateStaff} noValidate className="space-y-3">
              <FormBannerError message={editStaffForm.fieldErrors.form} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    name="name"
                    value={editForm.name}
                    onChange={(e) => {
                      setEditForm({ ...editForm, name: e.target.value });
                      editStaffForm.clearFieldError('name');
                    }}
                    className={getInputErrorClass(
                      editStaffForm.fieldErrors.name,
                      'w-full px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={editStaffForm.fieldErrors.name} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone Number *</label>
                  <input
                    name="phone"
                    value={editForm.phone}
                    onChange={(e) => {
                      setEditForm({ ...editForm, phone: e.target.value });
                      editStaffForm.clearFieldError('phone');
                    }}
                    className={getInputErrorClass(
                      editStaffForm.fieldErrors.phone,
                      'w-full px-3 py-2 border rounded-lg focus:outline-none'
                    )}
                  />
                  <FormFieldError message={editStaffForm.fieldErrors.phone} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Assigned Role *</label>
                  <select
                    value={editForm.role_code}
                    onChange={(e) => setEditForm({ ...editForm, role_code: e.target.value as CentreRoleCode })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.role_code} value={r.role_code}>
                        {r.display_name}
                      </option>
                    ))}
                  </select>
                </div>
                {editForm.role_code === 'professional' && (
                  <div>
                    <label className="block font-semibold mb-1">Practitioner Subtype</label>
                    <select
                      value={editForm.practitioner_subtype}
                      onChange={(e) =>
                        setEditForm({ ...editForm, practitioner_subtype: e.target.value as PractitionerSubtype })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {PRACTITIONER_SUBTYPES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {departments.length > 0 && (
                <div>
                  <label className="block font-semibold mb-1">Assigned Departments</label>
                  <div className="grid grid-cols-2 gap-1.5 max-h-24 overflow-y-auto">
                    {departments.map((d) => {
                      const checked = editForm.department_ids.includes(d.id);
                      return (
                        <label key={d.id} className="flex items-center gap-2 p-2 border border-slate-200 rounded-lg cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...editForm.department_ids, d.id]
                                : editForm.department_ids.filter((x) => x !== d.id);
                              setEditForm({ ...editForm, department_ids: next });
                            }}
                          />
                          <span className="truncate">{d.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold mb-1">Justification (Audit Trail)</label>
                <input
                  value={editForm.justification}
                  onChange={(e) => setEditForm({ ...editForm, justification: e.target.value })}
                  placeholder="Reason for role or scope adjustment"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  disabled={editStaffForm.isSubmitting}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={editStaffForm.isSubmitting}
                  isSlow={editStaffForm.isSlow}
                  label="Save Role Update"
                  loadingLabel="Saving..."
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold text-xs"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
