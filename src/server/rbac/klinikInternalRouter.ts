import { Router, Request, Response } from 'express';
import {
  KlinikCommercialLead,
  KlinikCrossDeptHandover,
  KlinikDepartmentAnnouncement,
  KlinikDepartmentCode,
  KlinikDepartmentTask,
  KlinikEscalationRecord,
  KlinikFinancialApprovalRequest,
  KlinikHandoverRouteCode,
  KlinikModuleCode,
  KlinikModulePermissionEntry,
  KlinikPermissionAction,
  KlinikPermissionLevel,
  KlinikTemporaryResponsibility,
  UserSession,
} from '../../types';
import {
  isModulePermittedForDepartment,
  KLINIK_HANDOVER_ROUTES,
  KLINIK_MODULE_CATALOG,
  KLINIK_PERMISSION_ACTIONS,
} from '../../data/defaultKlinikInternal';
import { storageManager } from '../storage';
import { supabaseRepository } from '../supabaseRepository';
import { klinikInternalEngine, ReportRangeType } from './KlinikInternalEngine';
import { botAuthDefenseMiddleware } from '../botDefenseFramework.ts';

export const klinikInternalRouter = Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

function resolveReqUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = storageManager.getState();
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) return db.users.find((u) => u.id === uid);
  return undefined;
}

function getClientMeta(req: Request) {
  return {
    ipAddress: req.ip || (req.headers['x-forwarded-for'] as string) || '127.0.0.1',
    sessionId: (req.headers['authorization'] || '').toString().slice(0, 32) || undefined,
  };
}

function requireSuperAdmin(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveReqUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    klinikInternalEngine.recordAudit({
      staff_id: user.id,
      employee_id: user.employee_id,
      employee_name: user.name,
      department_code: 'platform_superadmin',
      department_name: `Non-SuperAdmin (${user.role})`,
      action_performed: 'SUPERADMIN_ONLY_ACTION',
      module_accessed: req.path,
      ip_address: req.ip || '127.0.0.1',
      outcome: 'denied',
    });
    res.status(403).json({
      error: 'FORBIDDEN: Only Klinik SuperAdmin may perform platform-wide staff & department administration.',
      code: 'SUPERADMIN_REQUIRED',
    });
    return null;
  }
  return user;
}

function toCsvCell(val: any): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// ==========================================
// 1. PUBLIC INVITATION VERIFICATION & ACTIVATION
// ==========================================

klinikInternalRouter.get('/api/klinik/invitations/verify', (req: Request, res: Response) => {
  const token = (req.query.token || '').toString().trim();
  if (!token) {
    return res.status(400).json({ error: 'Invitation token is required.' });
  }
  const db = klinikInternalEngine.ensureCollections();
  const staff = db.klinikInternalStaff!.find((s) => s.invitation_token === token);
  if (!staff) {
    return res.status(404).json({ error: 'Invitation or recovery token not found or already used.' });
  }
  if (staff.invitation_expires_at && new Date(staff.invitation_expires_at).getTime() < Date.now()) {
    return res.status(410).json({ error: 'Invitation token has expired. Ask SuperAdmin to reissue an invitation.' });
  }
  res.json({
    valid: true,
    full_name: staff.full_name,
    official_email: staff.official_email,
    employee_id: staff.employee_id,
    department_name: staff.department_name,
    job_title: staff.job_title,
    permission_level: staff.permission_level,
    account_status: staff.account_status,
  });
});

klinikInternalRouter.post('/api/klinik/invitations/accept', botAuthDefenseMiddleware, (req: Request, res: Response) => {
  const { invitation_token, official_email, new_password } = req.body || {};
  if (!invitation_token || !new_password) {
    return res.status(400).json({ error: 'invitation_token and new_password are required.' });
  }
  try {
    const result = klinikInternalEngine.acceptInvitation({
      invitation_token,
      official_email,
      new_password,
      ip_address: req.ip || '127.0.0.1',
    });
    res.json({
      success: true,
      message: 'Account activated and strong password established. You may now sign in.',
      staff: {
        id: result.staff.id,
        employee_id: result.staff.employee_id,
        full_name: result.staff.full_name,
        official_email: result.staff.official_email,
        department_code: result.staff.department_code,
        department_name: result.staff.department_name,
        account_status: result.staff.account_status,
      },
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Unable to activate account.' });
  }
});

// ==========================================
// 2. INTERNAL STAFF SELF-CONTEXT, NOTIFICATIONS & ANNOUNCEMENTS
// ==========================================

klinikInternalRouter.use('/api/klinik', (req: AuthedReq, res: Response, next) => {
  if ((req as any).klinikAuthError) {
    return res.status(401).json({
      error: (req as any).klinikAuthError,
      code: 'SESSION_REVOKED',
    });
  }
  next();
});

klinikInternalRouter.get('/api/klinik/my-context', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (user.role === 'superadmin') {
    const db = klinikInternalEngine.ensureCollections();
    return res.json({
      is_superadmin: true,
      departments: db.klinikDepartments,
      modules_catalog: KLINIK_MODULE_CATALOG,
      handover_routes: KLINIK_HANDOVER_ROUTES,
    });
  }

  if (user.role !== 'klinik_internal_staff') {
    return res.status(403).json({
      error: 'FORBIDDEN: Only Klinik internal staff accounts can access internal department context.',
    });
  }

  const context = klinikInternalEngine.resolveContext(user);
  if (!context) {
    return res.status(404).json({ error: 'Internal staff profile not found.' });
  }

  const db = klinikInternalEngine.ensureCollections();
  const teamMembers =
    context.staff.permission_level === 'department_head'
      ? db.klinikInternalStaff!.filter((s) => s.department_code === context.department.code)
      : [];

  res.json({
    is_superadmin: false,
    context,
    team_members: teamMembers.map((m) => ({ ...m, invitation_token: undefined })),
    modules_catalog: KLINIK_MODULE_CATALOG,
    handover_routes: KLINIK_HANDOVER_ROUTES,
  });
});

klinikInternalRouter.get('/api/klinik/notifications', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = klinikInternalEngine.ensureCollections();

  if (user.role === 'superadmin') {
    return res.json({ notifications: db.klinikInternalNotifications!.slice(0, 60) });
  }
  const staff = klinikInternalEngine.findStaffByUser(user);
  if (!staff) return res.status(403).json({ error: 'Internal staff profile required.' });

  const notifications = db.klinikInternalNotifications!
    .filter((n) => n.recipient_staff_id === staff.id)
    .slice(0, 60);
  res.json({ notifications });
});

klinikInternalRouter.patch('/api/klinik/notifications/:id/read', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = klinikInternalEngine.ensureCollections();
  const staff = klinikInternalEngine.findStaffByUser(user);
  const notif = db.klinikInternalNotifications!.find((n) => n.id === req.params.id);
  if (!notif) return res.status(404).json({ error: 'Notification not found.' });
  if (user.role !== 'superadmin' && notif.recipient_staff_id !== staff?.id) {
    return res.status(403).json({ error: 'Cannot update another staff member notification.' });
  }
  notif.read = true;
  storageManager.scheduleSave();
  res.json({ success: true, notification: notif });
});

klinikInternalRouter.get('/api/klinik/announcements', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = klinikInternalEngine.ensureCollections();

  if (user.role === 'superadmin') {
    return res.json({ announcements: db.klinikDepartmentAnnouncements });
  }
  const staff = klinikInternalEngine.findStaffByUser(user);
  if (!staff) return res.status(403).json({ error: 'Internal staff profile required.' });

  const announcements = db.klinikDepartmentAnnouncements!.filter(
    (a) => a.department_code === 'all' || a.department_code === staff.department_code
  );
  res.json({ announcements });
});

klinikInternalRouter.post('/api/klinik/announcements', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const { department_code, title, message, priority = 'normal' } = req.body || {};
  if (!title || !message) {
    return res.status(400).json({ error: 'title and message are required.' });
  }

  let targetDept: KlinikDepartmentCode | 'all' = department_code || 'all';
  if (user.role !== 'superadmin') {
    const auth = klinikInternalEngine.authorize({
      user,
      module: 'dept_team_management',
      action: 'assign',
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    targetDept = auth.context!.department.code;
  }

  const db = klinikInternalEngine.ensureCollections();
  const ann: KlinikDepartmentAnnouncement = {
    id: `kann-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    department_code: targetDept,
    title: String(title).trim(),
    message: String(message).trim(),
    author_id: user.id,
    author_name: user.name,
    priority: priority === 'important' ? 'important' : 'normal',
    created_at: new Date().toISOString(),
  };
  db.klinikDepartmentAnnouncements!.unshift(ann);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, announcement: ann });
});

// ==========================================
// 3. DEPARTMENTS & ROLE PERMISSION TEMPLATES
// ==========================================

klinikInternalRouter.get('/api/klinik/departments', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'superadmin' && user.role !== 'klinik_internal_staff' && user.role !== 'klinik_group_ceo') {
    return res.status(403).json({ error: 'FORBIDDEN: Internal access only.' });
  }

  const db = klinikInternalEngine.ensureCollections();
  const activeCeo = klinikInternalEngine.getActiveGroupCeo();
  const departments = db.klinikDepartments!.map((dept) => {
    const members = db.klinikInternalStaff!.filter((s) => s.department_code === dept.code);
    const head = dept.head_staff_id
      ? members.find((m) => m.id === dept.head_staff_id)
      : members.find((m) => m.permission_level === 'department_head');
    return {
      ...dept,
      reports_to_ceo: dept.reports_to_ceo !== false,
      executive_manager_user_id: activeCeo?.user_id || dept.executive_manager_user_id,
      executive_manager_name: activeCeo?.full_name || dept.executive_manager_name || 'CEO – Klinik Group',
      head_staff_id: head?.id || dept.head_staff_id,
      head_staff_name: head?.full_name || dept.head_staff_name,
      staff_count: members.length,
      active_staff_count: members.filter((m) => m.account_status === 'active').length,
    };
  });

  res.json({
    departments,
    modules_catalog: KLINIK_MODULE_CATALOG,
    permission_actions: KLINIK_PERMISSION_ACTIONS,
    handover_routes: KLINIK_HANDOVER_ROUTES,
  });
});

klinikInternalRouter.post('/api/klinik/departments', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  try {
    const dept = klinikInternalEngine.createDepartment({
      actor: admin,
      ...(req.body || {}),
      ip_address: req.ip || '127.0.0.1',
    });
    res.status(201).json({ success: true, department: dept });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message || 'Failed to create department.' });
  }
});

klinikInternalRouter.patch('/api/klinik/departments/:code', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = klinikInternalEngine.ensureCollections();
  const dept = db.klinikDepartments!.find((d) => d.code === req.params.code);
  if (!dept) return res.status(404).json({ error: 'Department not found.' });

  const { head_staff_id, mandate, status, monthly_budget_kes } = req.body || {};
  const prev = { head_staff_id: dept.head_staff_id, mandate: dept.mandate, status: dept.status };
  const activeCeo = klinikInternalEngine.getActiveGroupCeo();

  if (head_staff_id !== undefined) {
    if (!head_staff_id) {
      dept.head_staff_id = undefined;
      dept.head_staff_name = undefined;
    } else {
      const staff = db.klinikInternalStaff!.find((s) => s.id === head_staff_id);
      if (!staff) return res.status(404).json({ error: 'Selected department head staff record not found.' });
      if (staff.department_code !== dept.code) {
        return res.status(400).json({ error: 'Department head must belong to this department (transfer staff first).' });
      }
      dept.head_staff_id = staff.id;
      dept.head_staff_name = staff.full_name;
      dept.reports_to_ceo = true;
      if (activeCeo) {
        dept.executive_manager_user_id = activeCeo.user_id;
        dept.executive_manager_name = activeCeo.full_name;
      }
      staff.permission_level = 'department_head';
      staff.reporting_manager_id = activeCeo?.user_id;
      staff.reporting_manager_name = activeCeo?.full_name || 'CEO – Klinik Group';
      staff.reporting_manager_role = 'klinik_group_ceo';
      staff.updated_at = new Date().toISOString();
    }
  }
  if (typeof mandate === 'string' && mandate.trim()) {
    dept.mandate = mandate.trim();
  }
  if (typeof monthly_budget_kes === 'number' && monthly_budget_kes >= 0) {
    dept.monthly_budget_kes = monthly_budget_kes;
  }
  if (status === 'active' || status === 'inactive') {
    dept.status = status;
  }
  dept.updated_at = new Date().toISOString();

  klinikInternalEngine.recordAudit({
    staff_id: admin.id,
    employee_id: admin.employee_id,
    employee_name: admin.name,
    department_code: 'platform_superadmin',
    department_name: 'Platform SuperAdmin',
    action_performed: 'UPDATE_DEPARTMENT',
    module_accessed: 'klinik_departments',
    record_affected: dept.code,
    previous_value: prev,
    new_value: { head_staff_id: dept.head_staff_id, mandate: dept.mandate, status: dept.status, reports_to_ceo: true },
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, department: dept });
});

klinikInternalRouter.get('/api/klinik/role-templates', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user || (user.role !== 'superadmin' && user.role !== 'klinik_internal_staff')) {
    return res.status(403).json({ error: 'Internal access required.' });
  }
  const db = klinikInternalEngine.ensureCollections();
  res.json({
    role_templates: db.klinikRoleTemplates,
    modules_catalog: KLINIK_MODULE_CATALOG,
    permission_actions: KLINIK_PERMISSION_ACTIONS,
  });
});

klinikInternalRouter.put('/api/klinik/role-templates/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = klinikInternalEngine.ensureCollections();
  const tpl = db.klinikRoleTemplates!.find((t) => t.id === req.params.id);
  if (!tpl) return res.status(404).json({ error: 'Department role template not found.' });

  const { role_title, description, permissions } = req.body || {};
  const prev = { role_title: tpl.role_title, permissions_count: tpl.permissions.length };

  if (typeof role_title === 'string' && role_title.trim()) tpl.role_title = role_title.trim();
  if (typeof description === 'string') tpl.description = description.trim();
  if (Array.isArray(permissions)) {
    const blocked = permissions.find(
      (p: KlinikModulePermissionEntry) => !isModulePermittedForDepartment(tpl.department_code, p.module)
    );
    if (blocked) {
      return res.status(403).json({
        error: `MANDATE_GUARDRAIL: Module '${blocked.module}' cannot be assigned to ${tpl.department_code}. Use time-limited temporary responsibilities if cross-dept oversight is required.`,
        code: 'MANDATE_GUARDRAIL',
      });
    }
    tpl.permissions = permissions;
  }
  tpl.updated_at = new Date().toISOString();
  tpl.updated_by = admin.name;

  klinikInternalEngine.recordAudit({
    staff_id: admin.id,
    employee_id: admin.employee_id,
    employee_name: admin.name,
    department_code: 'platform_superadmin',
    department_name: 'Platform SuperAdmin',
    action_performed: 'UPDATE_ROLE_TEMPLATE',
    module_accessed: 'klinik_role_templates',
    record_affected: tpl.id,
    previous_value: prev,
    new_value: { role_title: tpl.role_title, permissions: tpl.permissions },
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, role_template: tpl });
});

// ==========================================
// 4. INTERNAL STAFF LIFECYCLE MANAGEMENT (SUPERADMIN + SCOPED DEPT HEAD VIEW)
// ==========================================

klinikInternalRouter.get('/api/klinik/staff', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = klinikInternalEngine.ensureCollections();
  const deptFilter = req.query.department_code as KlinikDepartmentCode | undefined;
  const statusFilter = req.query.status as string | undefined;

  if (user.role === 'superadmin') {
    let list = [...db.klinikInternalStaff!];
    if (deptFilter) list = list.filter((s) => s.department_code === deptFilter);
    if (statusFilter) list = list.filter((s) => s.account_status === statusFilter);
    return res.json({ staff: list });
  }

  if (user.role === 'klinik_group_ceo') {
    let list = db.klinikInternalStaff!.map((s) => ({ ...s, invitation_token: undefined }));
    if (deptFilter) list = list.filter((s) => s.department_code === deptFilter);
    if (statusFilter) list = list.filter((s) => s.account_status === statusFilter);
    return res.json({ staff: list });
  }

  // Non-SuperAdmin: only Department Head can view their OWN department's team roster
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_team_management',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }
  const ownDept = auth.context!.department.code;
  if (deptFilter && deptFilter !== ownDept) {
    return res.status(403).json({
      error: `DEPARTMENT_ISOLATION: You cannot view staff directory for '${deptFilter}'.`,
      code: 'DEPARTMENT_ISOLATION',
    });
  }
  let list = db.klinikInternalStaff!
    .filter((s) => s.department_code === ownDept)
    .map((s) => ({ ...s, invitation_token: undefined }));
  if (statusFilter) list = list.filter((s) => s.account_status === statusFilter);
  res.json({ staff: list });
});

klinikInternalRouter.post('/api/klinik/staff', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  try {
    const result = klinikInternalEngine.createStaff({
      actor: admin,
      ...(req.body || {}),
      ip_address: req.ip || '127.0.0.1',
    });
    res.status(201).json({
      success: true,
      staff: result.staff,
      invitation_token: result.invitation_token,
    });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message || 'Failed to create Klinik staff member.' });
  }
});

klinikInternalRouter.patch('/api/klinik/staff/:id', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = klinikInternalEngine.ensureCollections();
  const staff = db.klinikInternalStaff!.find((s) => s.id === req.params.id);
  if (!staff) return res.status(404).json({ error: 'Internal staff profile not found.' });

  const {
    full_name,
    official_email,
    phone,
    employee_id,
    job_title,
    permission_level,
    reporting_manager_id,
    profile_photo_url,
    mfa_enabled,
    custom_permissions,
  } = req.body || {};

  const prevSnapshot = {
    full_name: staff.full_name,
    official_email: staff.official_email,
    job_title: staff.job_title,
    permission_level: staff.permission_level,
    mfa_enabled: staff.mfa_enabled,
  };

  if (official_email && official_email.trim().toLowerCase() !== staff.official_email.toLowerCase()) {
    const cleanEmail = official_email.trim().toLowerCase();
    const dup =
      db.users.some((u) => u.id !== staff.user_id && u.email.toLowerCase() === cleanEmail) ||
      db.klinikInternalStaff!.some((s) => s.id !== staff.id && s.official_email.toLowerCase() === cleanEmail);
    if (dup) return res.status(409).json({ error: `Email '${cleanEmail}' is already in use.` });
    staff.official_email = cleanEmail;
  }

  if (employee_id && employee_id.trim().toLowerCase() !== staff.employee_id.toLowerCase()) {
    const cleanEmp = employee_id.trim();
    const dupEmp = db.klinikInternalStaff!.some(
      (s) => s.id !== staff.id && s.employee_id.toLowerCase() === cleanEmp.toLowerCase()
    );
    if (dupEmp) return res.status(409).json({ error: `Employee ID '${cleanEmp}' is already in use.` });
    staff.employee_id = cleanEmp;
  }

  if (typeof full_name === 'string' && full_name.trim()) staff.full_name = full_name.trim();
  if (typeof phone === 'string' && phone.trim()) staff.phone = phone.trim();
  if (typeof job_title === 'string' && job_title.trim()) staff.job_title = job_title.trim();
  if (permission_level) {
    staff.permission_level = permission_level;
    const tpl = db.klinikRoleTemplates!.find(
      (t) => t.department_code === staff.department_code && t.permission_level === permission_level
    );
    if (tpl) staff.assigned_role_label = tpl.role_title;
  }
  if (reporting_manager_id !== undefined) {
    if (!reporting_manager_id) {
      staff.reporting_manager_id = undefined;
      staff.reporting_manager_name = undefined;
    } else {
      const mgr = db.klinikInternalStaff!.find((s) => s.id === reporting_manager_id);
      staff.reporting_manager_id = mgr?.id;
      staff.reporting_manager_name = mgr?.full_name;
    }
  }
  if (profile_photo_url !== undefined) {
    staff.profile_photo_url = profile_photo_url || undefined;
  }
  if (typeof mfa_enabled === 'boolean') {
    staff.mfa_enabled = mfa_enabled;
  }
  if (Array.isArray(custom_permissions)) {
    const invalid = custom_permissions.find(
      (p: KlinikModulePermissionEntry) => !isModulePermittedForDepartment(staff.department_code, p.module)
    );
    if (invalid) {
      return res.status(403).json({
        error: `MANDATE_GUARDRAIL: Module '${invalid.module}' is restricted outside '${staff.department_name}'. Use time-bound Temporary Responsibilities for explicit cross-department delegation.`,
        code: 'MANDATE_GUARDRAIL',
      });
    }
    staff.custom_permissions = custom_permissions;
  }

  staff.updated_at = new Date().toISOString();

  const linkedUser = db.users.find((u) => u.id === staff.user_id);
  if (linkedUser) {
    linkedUser.name = staff.full_name;
    linkedUser.email = staff.official_email;
    linkedUser.phone = staff.phone;
    linkedUser.employee_id = staff.employee_id;
    linkedUser.mfa_enabled = staff.mfa_enabled;
    linkedUser.avatar_url = staff.profile_photo_url;
  }

  klinikInternalEngine.recordAudit({
    staff_id: admin.id,
    employee_id: admin.employee_id,
    employee_name: admin.name,
    department_code: 'platform_superadmin',
    department_name: 'Platform SuperAdmin',
    action_performed: 'UPDATE_INTERNAL_STAFF',
    module_accessed: 'klinik_staff_directory',
    record_affected: staff.id,
    previous_value: prevSnapshot,
    new_value: {
      full_name: staff.full_name,
      official_email: staff.official_email,
      job_title: staff.job_title,
      permission_level: staff.permission_level,
      mfa_enabled: staff.mfa_enabled,
      custom_permissions_updated: Array.isArray(custom_permissions),
    },
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, staff });
});

klinikInternalRouter.patch('/api/klinik/staff/:id/status', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const { status, reason } = req.body || {};
  if (!['active', 'suspended', 'deactivated'].includes(status)) {
    return res.status(400).json({ error: 'status must be active, suspended, or deactivated.' });
  }
  try {
    const staff = klinikInternalEngine.updateStaffStatus({
      actor: admin,
      staffId: req.params.id,
      status,
      reason,
      ip_address: req.ip || '127.0.0.1',
    });
    res.json({ success: true, staff });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

klinikInternalRouter.post('/api/klinik/staff/:id/transfer', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const {
    target_department_code,
    new_permission_level,
    new_job_title,
    new_reporting_manager_id,
    reason,
  } = req.body || {};
  if (!target_department_code) {
    return res.status(400).json({ error: 'target_department_code is required.' });
  }
  try {
    const staff = klinikInternalEngine.transferStaffDepartment({
      actor: admin,
      staffId: req.params.id,
      target_department_code,
      new_permission_level,
      new_job_title,
      new_reporting_manager_id,
      reason,
      ip_address: req.ip || '127.0.0.1',
    });
    res.json({
      success: true,
      message: `Transferred ${staff.full_name} to ${staff.department_name}. Previous departmental permissions automatically revoked.`,
      staff,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

klinikInternalRouter.post('/api/klinik/staff/:id/reset-password', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  try {
    const resData = klinikInternalEngine.initiatePasswordRecovery({
      actor: admin,
      staffId: req.params.id,
      ip_address: req.ip || '127.0.0.1',
    });
    res.json({
      success: true,
      message: 'Secure password recovery token generated and active sessions terminated.',
      recovery_token: resData.recovery_token,
      expires_at: resData.expires_at,
    });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

klinikInternalRouter.post('/api/klinik/staff/:id/temporary-responsibilities', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = klinikInternalEngine.ensureCollections();
  const staff = db.klinikInternalStaff!.find((s) => s.id === req.params.id);
  if (!staff) return res.status(404).json({ error: 'Staff profile not found.' });

  const { title, module, actions, duration_hours = 48, reason } = req.body || {};
  if (!title || !module || !Array.isArray(actions) || actions.length === 0 || !reason) {
    return res.status(400).json({ error: 'title, module, actions[], and reason are required.' });
  }
  if (module === 'fin_approvals' && staff.department_code !== 'finance') {
    return res.status(403).json({ error: 'Financial Maker-Checker approval cannot be delegated outside Finance.' });
  }

  const now = Date.now();
  const expiresAt = new Date(now + Math.max(1, Number(duration_hours)) * 60 * 60 * 1000).toISOString();
  const temp: KlinikTemporaryResponsibility = {
    id: `ktemp-${now}-${Math.floor(100 + Math.random() * 900)}`,
    title: String(title).trim(),
    module,
    actions,
    expires_at: expiresAt,
    reason: String(reason).trim(),
    granted_by_id: admin.id,
    granted_by_name: admin.name,
    granted_at: new Date(now).toISOString(),
  };

  staff.temporary_responsibilities.unshift(temp);
  staff.updated_at = new Date(now).toISOString();

  klinikInternalEngine.recordAudit({
    staff_id: admin.id,
    employee_id: admin.employee_id,
    employee_name: admin.name,
    department_code: 'platform_superadmin',
    department_name: 'Platform SuperAdmin',
    action_performed: 'GRANT_TEMPORARY_RESPONSIBILITY',
    module_accessed: 'klinik_staff_directory',
    record_affected: staff.id,
    new_value: temp,
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, temporary_responsibility: temp, staff });
});

klinikInternalRouter.delete('/api/klinik/staff/:id/temporary-responsibilities/:tempId', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = klinikInternalEngine.ensureCollections();
  const staff = db.klinikInternalStaff!.find((s) => s.id === req.params.id);
  if (!staff) return res.status(404).json({ error: 'Staff profile not found.' });
  const tr = staff.temporary_responsibilities.find((x) => x.id === req.params.tempId);
  if (!tr) return res.status(404).json({ error: 'Temporary responsibility not found.' });

  tr.revoked_at = new Date().toISOString();
  staff.updated_at = tr.revoked_at;
  storageManager.saveImmediate();
  res.json({ success: true, staff });
});

// ==========================================
// 5. DEPARTMENT WORKFLOWS (STRICTLY PERMISSION-GUARDED)
// ==========================================

// A. BUSINESS DEVELOPMENT: Leads & Commercial Pipeline
klinikInternalRouter.get('/api/klinik/bd/leads', (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'bd_leads',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  res.json({
    leads: db.klinikCommercialLeads,
    corporate_clients_count: (db.corporateClients || []).length,
    facilities_count: (db.pharmacies || []).length,
  });
});

klinikInternalRouter.post('/api/klinik/bd/leads', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'bd_leads',
    action: 'create',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const {
    lead_type = 'pharmacy',
    organization_name,
    contact_person,
    contact_email,
    contact_phone,
    county = 'Nairobi County',
    estimated_monthly_value_kes = 0,
    notes,
  } = req.body || {};

  if (!organization_name || !contact_person || !contact_phone) {
    return res.status(400).json({ error: 'organization_name, contact_person, and contact_phone are required.' });
  }

  const db = klinikInternalEngine.ensureCollections();
  const now = new Date().toISOString();
  const lead: KlinikCommercialLead = {
    id: `klead-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    lead_type,
    organization_name: String(organization_name).trim(),
    contact_person: String(contact_person).trim(),
    contact_email: String(contact_email || '').trim().toLowerCase(),
    contact_phone: String(contact_phone).trim(),
    county: String(county).trim(),
    stage: 'prospect',
    estimated_monthly_value_kes: Number(estimated_monthly_value_kes) || 0,
    assigned_staff_id: auth.context?.staff.id,
    assigned_staff_name: auth.context?.staff.full_name || user?.name,
    notes: notes ? String(notes).trim() : undefined,
    created_at: now,
    updated_at: now,
  };
  db.klinikCommercialLeads!.unshift(lead);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, lead });
});

klinikInternalRouter.patch('/api/klinik/bd/leads/:id', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'bd_leads',
    action: 'edit',
    recordId: req.params.id,
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const lead = db.klinikCommercialLeads!.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ error: 'Commercial lead not found.' });

  const { stage, notes, estimated_monthly_value_kes } = req.body || {};
  if (stage) lead.stage = stage;
  if (notes !== undefined) lead.notes = notes;
  if (estimated_monthly_value_kes !== undefined) lead.estimated_monthly_value_kes = Number(estimated_monthly_value_kes) || 0;
  lead.updated_at = new Date().toISOString();

  storageManager.saveImmediate();
  res.json({ success: true, lead });
});

// B. CUSTOMER SUCCESS: Onboarding, Facility Adoption & Support Overview
klinikInternalRouter.get('/api/klinik/cs/overview', async (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'cs_onboarding',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const supaFacilities = supabaseRepository.isConfigured()
    ? (await supabaseRepository.selectFacilities()).data
    : [];
  const facilities = supaFacilities.map((p) => ({
    id: p.id,
    name: p.name,
    pharmacy_code: p.pharmacy_code,
    facility_type: p.facility_type || 'pharmacy',
    county: p.county,
    status: p.status,
    subscription_plan: p.subscription_plan,
    created_at: p.created_at,
  }));
  const onboarding = (db.onboardingTasks || []).slice(0, 50);
  const feedback = (db.participantFeedback || []).slice(0, 30);
  res.json({ facilities, onboarding_tasks: onboarding, feedback });
});

// C. PHARMACY OPERATIONS: Pharmacy Monitoring, Order Fulfilment Summaries & Operational Flagging
klinikInternalRouter.get('/api/klinik/po/overview', async (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'po_facilities',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const supaFacilities = supabaseRepository.isConfigured()
    ? (await supabaseRepository.selectFacilities()).data
    : [];
  const pharmacies = supaFacilities
    .filter((p) => p.facility_type !== 'professional_centre')
    .map((p) => {
      const invCount = (db.inventory || []).filter((i) => i.pharmacy_id === p.id).length;
      const lowStockCount = (db.inventory || []).filter(
        (i) => i.pharmacy_id === p.id && (i.current_stock || 0) <= (i.reorder_level || 10)
      ).length;
      const orderCount = (db.customerOrders || []).filter((o) => o.pharmacy_id === p.id).length;
      return {
        id: p.id,
        name: p.name,
        pharmacy_code: p.pharmacy_code,
        county: p.county,
        status: p.status,
        sku_count: invCount,
        low_stock_skus: lowStockCount,
        orders_count: orderCount,
      };
    });

  // Note: NEVER expose raw clinical prescription text/diagnoses to Pharmacy Operations summary
  const orderSummaries = (db.customerOrders || []).slice(0, 40).map((o) => ({
    id: o.id,
    order_number: (o as any).order_number || o.id,
    pharmacy_id: o.pharmacy_id,
    pharmacy_name: o.pharmacy_name,
    status: o.status,
    delivery_mode: (o as any).delivery_mode || 'delivery',
    total_kes: o.total_kes,
    created_at: o.created_at,
  }));

  res.json({ pharmacies, order_summaries: orderSummaries });
});

// D. LOGISTICS OPERATIONS: Approved Deliveries, Couriers, POD & Exceptions
klinikInternalRouter.get('/api/klinik/lo/overview', (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'lo_deliveries',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  // Strict clinical privacy: strip any prescription/clinical fields from logistics responses
  const deliveries = (db.deliveryTasks || []).slice(0, 50).map((d) => ({
    id: d.id,
    pharmacy_id: d.pharmacy_id,
    order_id: (d as any).order_id,
    courier_name: (d as any).courier_name || (d as any).rider_name || 'Unassigned',
    status: d.status,
    delivery_address: d.delivery_address || '',
    eta_minutes: (d as any).eta_minutes,
    created_at: (d as any).created_at || d.scheduled_date,
  }));
  const fleetPartners = (db.fleetPartners || []).map((f) => ({
    id: f.id,
    fleet_name: f.fleet_name,
    status: f.status,
    operating_counties: f.operating_counties,
    total_deliveries: f.total_deliveries,
  }));
  const exceptions = (db.deliveryExceptions || []).slice(0, 30);
  const proofsCount = (db.deliveryProofs || []).length;

  res.json({ deliveries, fleet_partners: fleetPartners, exceptions, proofs_count: proofsCount });
});

// E. CLINICAL GOVERNANCE: Independent Credential Verification, Audits & Scoped Record Inspection
klinikInternalRouter.get('/api/klinik/cg/overview', async (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'cg_credentials',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const supaFacilities = supabaseRepository.isConfigured()
    ? (await supabaseRepository.selectFacilities()).data
    : [];
  const professionals = (db.professionals || []).map((p) => ({
    id: p.id,
    facility_id: p.facility_id,
    full_name: p.full_name,
    category: (p as any).category_name || p.category_id,
    license_number: p.registration_number,
    licensing_body: p.licensing_body,
    verification_status: p.verification_status,
    created_at: p.created_at,
  }));
  const centres = supaFacilities
    .filter((p) => p.facility_type === 'professional_centre')
    .map((c) => ({
      id: c.id,
      name: c.name,
      pharmacy_code: c.pharmacy_code,
      county: c.county,
      status: c.status,
      approval_status: (c as any).approval_status,
    }));

  res.json({ professionals, centres });
});

klinikInternalRouter.post('/api/klinik/cg/credentials/:professionalId/decision', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { decision, notes } = req.body || {};
  if (decision !== 'verified' && decision !== 'rejected') {
    return res.status(400).json({ error: "decision must be 'verified' or 'rejected'." });
  }
  const requiredAction: KlinikPermissionAction = decision === 'verified' ? 'approve' : 'reject';
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'cg_credentials',
    action: requiredAction,
    recordId: req.params.professionalId,
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const prof = (db.professionals || []).find((p) => p.id === req.params.professionalId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  const prevStatus = prof.verification_status;
  prof.verification_status = decision;
  (prof as any).verification_notes = notes || `Reviewed by Clinical Governance (${user?.name})`;
  (prof as any).verified_at = new Date().toISOString();

  klinikInternalEngine.recordAudit({
    staff_id: auth.context?.staff.id || user!.id,
    employee_id: auth.context?.staff.employee_id || user!.employee_id,
    employee_name: auth.context?.staff.full_name || user!.name,
    department_code: auth.context?.department.code || 'platform_superadmin',
    department_name: auth.context?.department.name || 'Platform SuperAdmin',
    action_performed: `CREDENTIAL_${decision.toUpperCase()}`,
    module_accessed: 'cg_credentials',
    record_affected: prof.id,
    previous_value: { verification_status: prevStatus },
    new_value: { verification_status: decision, notes },
    approval_status: decision === 'verified' ? 'approved' : 'rejected',
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, professional: prof });
});

klinikInternalRouter.get('/api/klinik/cg/clinical-inspection', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'cg_clinical_inspection',
    action: 'view',
    recordId: (req.query.incident_id as string) || 'governance_inspection',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  // Requires explicit documented justification or incident context
  const reason = (req.query.reason || '').toString().trim();
  if (!reason) {
    return res.status(400).json({
      error: 'GOVERNANCE_JUSTIFICATION_REQUIRED: Provide a documented investigation reason to inspect scoped clinical governance records.',
    });
  }

  const db = klinikInternalEngine.ensureCollections();
  // Return de-identified clinical quality summary (not unrestricted dump)
  const records = (db.centreClinicalRecords || []).slice(0, 25).map((r) => ({
    id: r.id,
    facility_id: r.facility_id,
    practitioner_name: r.practitioner_name,
    practitioner_subtype: r.practitioner_subtype,
    record_type: r.record_type,
    diagnosis_summary: r.diagnosis_summary,
    icd10_code: r.icd10_code,
    created_at: r.created_at,
  }));

  res.json({
    governance_notice: 'Access strictly logged under Clinical Governance Investigation Protocol.',
    reason,
    records,
  });
});

// F. FINANCE: Dashboard & Maker-Checker Financial Separation of Duties
klinikInternalRouter.get('/api/klinik/fin/overview', (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'fin_dashboard',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const requests = db.klinikFinancialRequests!;
  const walletsCount = (db.financeWallets || []).length;
  const totalWalletBalance = (db.financeWallets || []).reduce((s, w) => s + (w.available_balance_kes || 0), 0);
  const outstandingDebt = (db.facilityCreditAccounts || []).reduce((s, a) => s + (a.current_debt_kes || 0), 0);

  res.json({
    financial_requests: requests,
    wallets_count: walletsCount,
    total_wallet_balance_kes: totalWalletBalance,
    outstanding_debt_kes: outstandingDebt,
    reconciliation_queue_count: (db.financialReconciliationItems || []).filter((r) => r.status !== 'Resolved' && r.status !== 'Matched').length,
  });
});

klinikInternalRouter.post('/api/klinik/fin/requests', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'fin_refunds_adjustments',
    action: 'create',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const {
    request_type = 'refund',
    facility_id,
    facility_name,
    amount_kes,
    reference_code,
    justification,
  } = req.body || {};

  if (!amount_kes || Number(amount_kes) <= 0 || !justification || !reference_code) {
    return res.status(400).json({ error: 'Positive amount_kes, reference_code, and justification are required.' });
  }

  const db = klinikInternalEngine.ensureCollections();
  const threshold = 10000;
  const amount = Number(amount_kes);
  const makerStaffId = auth.context?.staff.id || user!.id;
  const makerName = auth.context?.staff.full_name || user!.name;

  const finReq: KlinikFinancialApprovalRequest = {
    id: `kfin-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    request_type,
    facility_id,
    facility_name,
    amount_kes: amount,
    threshold_kes: threshold,
    requires_dual_approval: amount >= threshold,
    reference_code: String(reference_code).trim(),
    justification: String(justification).trim(),
    status: 'pending_approval',
    prepared_by_staff_id: makerStaffId,
    prepared_by_name: makerName,
    created_at: new Date().toISOString(),
  };

  db.klinikFinancialRequests!.unshift(finReq);
  klinikInternalEngine.notifyDepartment('finance', {
    title: `Financial Approval Required: ${finReq.reference_code}`,
    message: `${makerName} submitted a ${finReq.request_type} request for KES ${amount.toLocaleString()}. Separate Checker approval required.`,
    category: 'approval',
    reference_id: finReq.id,
  });

  klinikInternalEngine.recordAudit({
    staff_id: makerStaffId,
    employee_id: auth.context?.staff.employee_id || user!.employee_id,
    employee_name: makerName,
    department_code: auth.context?.department.code || 'platform_superadmin',
    department_name: auth.context?.department.name || 'Platform SuperAdmin',
    action_performed: 'PREPARE_FINANCIAL_REQUEST',
    module_accessed: 'fin_refunds_adjustments',
    record_affected: finReq.id,
    new_value: finReq,
    approval_status: 'pending',
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, request: finReq });
});

klinikInternalRouter.post('/api/klinik/fin/requests/:id/review', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { decision, review_notes } = req.body || {};
  if (decision !== 'approved' && decision !== 'rejected') {
    return res.status(400).json({ error: "decision must be 'approved' or 'rejected'." });
  }

  const actionNeeded: KlinikPermissionAction = decision === 'approved' ? 'approve' : 'reject';
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'fin_approvals',
    action: actionNeeded,
    recordId: req.params.id,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const finReq = db.klinikFinancialRequests!.find((r) => r.id === req.params.id);
  if (!finReq) return res.status(404).json({ error: 'Financial request not found.' });
  if (finReq.status !== 'pending_approval') {
    return res.status(409).json({ error: `Financial request is already ${finReq.status}.` });
  }

  const checkerStaffId = auth.context?.staff.id || user!.id;
  const checkerName = auth.context?.staff.full_name || user!.name;

  // CRITICAL SEPARATION OF DUTIES (MAKER-CHECKER):
  // Preparer / reconciler can NEVER approve or reject their own financial request!
  if (finReq.prepared_by_staff_id === checkerStaffId || finReq.prepared_by_staff_id === user!.id) {
    klinikInternalEngine.recordAudit({
      staff_id: checkerStaffId,
      employee_id: auth.context?.staff.employee_id || user!.employee_id,
      employee_name: checkerName,
      department_code: auth.context?.department.code || 'platform_superadmin',
      department_name: auth.context?.department.name || 'Platform SuperAdmin',
      action_performed: 'SELF_APPROVE_FINANCIAL_REQUEST',
      module_accessed: 'fin_approvals',
      record_affected: finReq.id,
      approval_status: 'rejected',
      outcome: 'denied',
      ...getClientMeta(req),
    });
    return res.status(403).json({
      error: 'MAKER_CHECKER_VIOLATION: Separation of duties enforced. The officer who prepared a financial adjustment or refund cannot approve or execute it.',
      code: 'MAKER_CHECKER_VIOLATION',
    });
  }

  finReq.status = decision;
  finReq.approved_by_staff_id = checkerStaffId;
  finReq.approved_by_name = checkerName;
  finReq.review_notes = review_notes ? String(review_notes).trim() : undefined;
  finReq.reviewed_at = new Date().toISOString();

  klinikInternalEngine.recordAudit({
    staff_id: checkerStaffId,
    employee_id: auth.context?.staff.employee_id || user!.employee_id,
    employee_name: checkerName,
    department_code: auth.context?.department.code || 'platform_superadmin',
    department_name: auth.context?.department.name || 'Platform SuperAdmin',
    action_performed: `FINANCIAL_REQUEST_${decision.toUpperCase()}`,
    module_accessed: 'fin_approvals',
    record_affected: finReq.id,
    previous_value: { status: 'pending_approval' },
    new_value: { status: decision, approved_by_name: checkerName, amount_kes: finReq.amount_kes },
    approval_status: decision,
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, request: finReq });
});

klinikInternalRouter.delete('/api/klinik/fin/requests/:id', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  klinikInternalEngine.recordAudit({
    staff_id: user?.id || 'unknown',
    employee_name: user?.name || 'Unknown',
    department_code: 'platform_superadmin',
    department_name: 'Financial Controls',
    action_performed: 'DELETE_FINANCIAL_RECORD_ATTEMPT',
    module_accessed: 'fin_approvals',
    record_affected: req.params.id,
    outcome: 'denied',
    ...getClientMeta(req),
  });
  res.status(403).json({
    error: 'IMMUTABLE_FINANCIAL_RECORD: Financial transaction and adjustment records cannot be deleted.',
    code: 'IMMUTABLE_FINANCIAL_RECORD',
  });
});

// ==========================================
// 6. CROSS-DEPARTMENT HANDOVERS, TASKS & ESCALATIONS
// ==========================================

klinikInternalRouter.get('/api/klinik/handovers', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (user?.role === 'klinik_group_ceo') {
    const db = klinikInternalEngine.ensureCollections();
    return res.json({ handovers: db.klinikCrossDeptHandovers });
  }
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_handovers',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  if (auth.isSuperAdmin) {
    return res.json({ handovers: db.klinikCrossDeptHandovers });
  }
  const dept = auth.context!.department.code;
  const handovers = db.klinikCrossDeptHandovers!.filter(
    (h) => h.source_department === dept || h.target_department === dept
  );
  res.json({ handovers });
});

klinikInternalRouter.post('/api/klinik/handovers', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_handovers',
    action: 'submit',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const {
    route_code,
    source_department,
    target_department,
    facility_id,
    facility_name,
    order_id,
    subject,
    summary,
    payload = {},
    priority = 'medium',
  } = req.body || {};

  if (!route_code || !source_department || !target_department || !subject || !summary) {
    return res.status(400).json({
      error: 'route_code, source_department, target_department, subject, and summary are required.',
    });
  }

  const validation = klinikInternalEngine.validateHandoverSubmission({
    route_code: route_code as KlinikHandoverRouteCode,
    source_department,
    target_department,
    isSuperAdmin: auth.isSuperAdmin,
    actorDept: auth.context?.department.code,
  });
  if (!validation.valid) {
    return res.status(403).json({ error: validation.error, code: 'INVALID_HANDOVER_ROUTE' });
  }

  const db = klinikInternalEngine.ensureCollections();
  const now = new Date().toISOString();
  const handover: KlinikCrossDeptHandover = {
    id: `khand-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    route_code,
    source_department,
    target_department,
    facility_id,
    facility_name,
    order_id,
    subject: String(subject).trim(),
    summary: String(summary).trim(),
    payload,
    priority,
    status: 'submitted',
    submitted_by_staff_id: auth.context?.staff.id || user!.id,
    submitted_by_name: auth.context?.staff.full_name || user!.name,
    created_at: now,
    updated_at: now,
  };
  db.klinikCrossDeptHandovers!.unshift(handover);

  klinikInternalEngine.notifyDepartment(target_department, {
    title: `Inbound Handover: ${handover.subject}`,
    message: `New ${handover.priority} handover from ${source_department.replace(/_/g, ' ')}: ${handover.summary}`,
    category: 'handover',
    reference_id: handover.id,
  });

  klinikInternalEngine.recordAudit({
    staff_id: auth.context?.staff.id || user!.id,
    employee_id: auth.context?.staff.employee_id || user!.employee_id,
    employee_name: auth.context?.staff.full_name || user!.name,
    department_code: auth.context?.department.code || 'platform_superadmin',
    department_name: auth.context?.department.name || 'Platform SuperAdmin',
    action_performed: 'SUBMIT_CROSS_DEPT_HANDOVER',
    module_accessed: 'dept_handovers',
    record_affected: handover.id,
    new_value: { route_code, source_department, target_department, subject: handover.subject },
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, handover });
});

klinikInternalRouter.patch('/api/klinik/handovers/:id', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_handovers',
    action: 'edit',
    recordId: req.params.id,
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const handover = db.klinikCrossDeptHandovers!.find((h) => h.id === req.params.id);
  if (!handover) return res.status(404).json({ error: 'Handover not found.' });

  if (
    !auth.isSuperAdmin &&
    handover.target_department !== auth.context!.department.code &&
    handover.source_department !== auth.context!.department.code
  ) {
    return res.status(403).json({ error: 'You cannot update a handover outside your department.' });
  }

  const { status, resolution_notes, assigned_to_staff_id } = req.body || {};
  const prevStatus = handover.status;
  if (status) handover.status = status;
  if (resolution_notes !== undefined) handover.resolution_notes = resolution_notes;
  if (assigned_to_staff_id) {
    const assignee = db.klinikInternalStaff!.find((s) => s.id === assigned_to_staff_id);
    handover.assigned_to_staff_id = assignee?.id;
    handover.assigned_to_name = assignee?.full_name;
  }
  const now = new Date().toISOString();
  if (status === 'completed') handover.completed_at = now;
  handover.updated_at = now;

  klinikInternalEngine.recordAudit({
    staff_id: auth.context?.staff.id || user!.id,
    employee_id: auth.context?.staff.employee_id || user!.employee_id,
    employee_name: auth.context?.staff.full_name || user!.name,
    department_code: auth.context?.department.code || 'platform_superadmin',
    department_name: auth.context?.department.name || 'Platform SuperAdmin',
    action_performed: 'UPDATE_CROSS_DEPT_HANDOVER',
    module_accessed: 'dept_handovers',
    record_affected: handover.id,
    previous_value: { status: prevStatus },
    new_value: { status: handover.status, resolution_notes },
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, handover });
});

klinikInternalRouter.get('/api/klinik/tasks', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (user?.role === 'klinik_group_ceo') {
    const db = klinikInternalEngine.ensureCollections();
    return res.json({ tasks: db.klinikDepartmentTasks });
  }
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_tasks',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  if (auth.isSuperAdmin) {
    return res.json({ tasks: db.klinikDepartmentTasks });
  }
  const tasks = db.klinikDepartmentTasks!.filter(
    (t) => t.department_code === auth.context!.department.code
  );
  res.json({ tasks });
});

klinikInternalRouter.post('/api/klinik/tasks', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_tasks',
    action: 'create',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const { department_code, title, description, priority = 'medium', assigned_to_staff_id, due_date } = req.body || {};
  if (!title || !description) {
    return res.status(400).json({ error: 'title and description are required.' });
  }
  const targetDept: KlinikDepartmentCode = auth.isSuperAdmin
    ? department_code || 'customer_success'
    : auth.context!.department.code;

  const db = klinikInternalEngine.ensureCollections();
  const assignee = assigned_to_staff_id
    ? db.klinikInternalStaff!.find((s) => s.id === assigned_to_staff_id)
    : undefined;
  const now = new Date().toISOString();
  const task: KlinikDepartmentTask = {
    id: `ktask-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    department_code: targetDept,
    title: String(title).trim(),
    description: String(description).trim(),
    priority,
    status: 'open',
    assigned_to_staff_id: assignee?.id,
    assigned_to_name: assignee?.full_name,
    created_by_staff_id: auth.context?.staff.id || user!.id,
    created_by_name: auth.context?.staff.full_name || user!.name,
    due_date,
    created_at: now,
    updated_at: now,
  };
  db.klinikDepartmentTasks!.unshift(task);
  if (assignee) {
    klinikInternalEngine.addNotification({
      recipient_staff_id: assignee.id,
      department_code: targetDept,
      title: `Task Assigned: ${task.title}`,
      message: `${task.created_by_name} assigned you a ${task.priority} priority task.`,
      category: 'task',
      reference_id: task.id,
    });
  }
  storageManager.saveImmediate();
  res.status(201).json({ success: true, task });
});

klinikInternalRouter.patch('/api/klinik/tasks/:id', (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'dept_tasks',
    action: 'edit',
    recordId: req.params.id,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const task = db.klinikDepartmentTasks!.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  if (!auth.isSuperAdmin && task.department_code !== auth.context!.department.code) {
    return res.status(403).json({ error: 'Cannot edit task from another department.' });
  }

  const { status, assigned_to_staff_id, priority } = req.body || {};
  if (status) {
    task.status = status;
    if (status === 'completed') task.completed_at = new Date().toISOString();
  }
  if (priority) task.priority = priority;
  if (assigned_to_staff_id !== undefined) {
    const assignee = db.klinikInternalStaff!.find((s) => s.id === assigned_to_staff_id);
    task.assigned_to_staff_id = assignee?.id;
    task.assigned_to_name = assignee?.full_name;
  }
  task.updated_at = new Date().toISOString();
  storageManager.saveImmediate();
  res.json({ success: true, task });
});

klinikInternalRouter.get('/api/klinik/escalations', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (user?.role === 'klinik_group_ceo') {
    const db = klinikInternalEngine.ensureCollections();
    return res.json({ escalations: db.klinikEscalations });
  }
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_escalations',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  if (auth.isSuperAdmin) return res.json({ escalations: db.klinikEscalations });
  const dept = auth.context!.department.code;
  res.json({
    escalations: db.klinikEscalations!.filter(
      (e) => e.source_department === dept || e.target_department === dept
    ),
  });
});

klinikInternalRouter.post('/api/klinik/escalations', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_escalations',
    action: 'create',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const {
    source_department,
    target_department,
    title,
    description,
    severity = 'high',
    related_facility_id,
    related_facility_name,
  } = req.body || {};

  if (!target_department || !title || !description) {
    return res.status(400).json({ error: 'target_department, title, and description are required.' });
  }
  const srcDept: KlinikDepartmentCode = auth.isSuperAdmin
    ? source_department || 'clinical_governance'
    : auth.context!.department.code;

  const db = klinikInternalEngine.ensureCollections();
  const now = new Date().toISOString();
  const esc: KlinikEscalationRecord = {
    id: `kesc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    source_department: srcDept,
    target_department,
    title: String(title).trim(),
    description: String(description).trim(),
    severity,
    status: 'open',
    related_facility_id,
    related_facility_name,
    raised_by_staff_id: auth.context?.staff.id || user!.id,
    raised_by_name: auth.context?.staff.full_name || user!.name,
    clinical_oversight_retained: srcDept === 'clinical_governance' || target_department === 'clinical_governance',
    created_at: now,
    updated_at: now,
  };
  db.klinikEscalations!.unshift(esc);

  klinikInternalEngine.notifyDepartment(target_department, {
    title: `Escalation [${severity.toUpperCase()}]: ${esc.title}`,
    message: `Raised by ${srcDept.replace(/_/g, ' ')}: ${esc.description}`,
    category: 'escalation',
    reference_id: esc.id,
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, escalation: esc });
});

klinikInternalRouter.patch('/api/klinik/escalations/:id', (req: AuthedReq, res: Response) => {
  const auth = klinikInternalEngine.authorize({
    user: resolveReqUser(req),
    module: 'dept_escalations',
    action: 'edit',
    recordId: req.params.id,
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const db = klinikInternalEngine.ensureCollections();
  const esc = db.klinikEscalations!.find((e) => e.id === req.params.id);
  if (!esc) return res.status(404).json({ error: 'Escalation not found.' });

  if (
    !auth.isSuperAdmin &&
    esc.source_department !== auth.context!.department.code &&
    esc.target_department !== auth.context!.department.code
  ) {
    return res.status(403).json({ error: 'Escalation belongs to other departments.' });
  }

  const { status, corrective_action_notes } = req.body || {};
  if (status) {
    esc.status = status;
    if (status === 'resolved' || status === 'closed') esc.resolved_at = new Date().toISOString();
  }
  if (corrective_action_notes !== undefined) esc.corrective_action_notes = corrective_action_notes;
  esc.updated_at = new Date().toISOString();

  storageManager.saveImmediate();
  res.json({ success: true, escalation: esc });
});

// ==========================================
// 7. DEPARTMENTAL & CONSOLIDATED REPORTS + CSV EXPORTS
// ==========================================

klinikInternalRouter.get('/api/klinik/reports/consolidated', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'superadmin' && user.role !== 'klinik_group_ceo') {
    return res.status(403).json({ error: 'FORBIDDEN: Executive or SuperAdmin access required.', code: 'EXECUTIVE_OR_SUPERADMIN_REQUIRED' });
  }
  const range = (req.query.range as ReportRangeType) || 'monthly';
  const start = req.query.start_date as string | undefined;
  const end = req.query.end_date as string | undefined;
  try {
    const report = klinikInternalEngine.computeConsolidatedReport(range, start, end);
    res.json(report);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

klinikInternalRouter.get('/api/klinik/reports/department/:code', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const targetDept = req.params.code as KlinikDepartmentCode;
  if (user?.role === 'klinik_group_ceo') {
    const range = (req.query.range as ReportRangeType) || 'monthly';
    const start = req.query.start_date as string | undefined;
    const end = req.query.end_date as string | undefined;
    try {
      return res.json(klinikInternalEngine.computeDepartmentMetrics(targetDept, range, start, end));
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_reports',
    action: 'view',
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  if (!auth.isSuperAdmin && auth.context!.department.code !== targetDept) {
    return res.status(403).json({
      error: `DEPARTMENT_ISOLATION: Cannot view reports for '${targetDept}'.`,
      code: 'DEPARTMENT_ISOLATION',
    });
  }

  const range = (req.query.range as ReportRangeType) || 'monthly';
  const start = req.query.start_date as string | undefined;
  const end = req.query.end_date as string | undefined;
  try {
    const report = klinikInternalEngine.computeDepartmentMetrics(targetDept, range, start, end);
    res.json(report);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

klinikInternalRouter.get('/api/klinik/exports/staff.csv', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdmin(req, res);
  if (!admin) return;
  const db = klinikInternalEngine.ensureCollections();
  const headers = [
    'Employee ID',
    'Full Name',
    'Official Email',
    'Phone',
    'Department',
    'Job Title',
    'Permission Level',
    'Reporting Manager',
    'Status',
    'MFA Enabled',
    'Date Created',
    'Last Login',
  ];
  const rows = db.klinikInternalStaff!.map((s) =>
    [
      s.employee_id,
      s.full_name,
      s.official_email,
      s.phone,
      s.department_name,
      s.job_title,
      s.permission_level,
      s.reporting_manager_name || '',
      s.account_status,
      s.mfa_enabled ? 'Yes' : 'No',
      s.date_created,
      s.last_login || 'Never',
    ]
      .map(toCsvCell)
      .join(',')
  );

  klinikInternalEngine.recordAudit({
    staff_id: admin.id,
    employee_id: admin.employee_id,
    employee_name: admin.name,
    department_code: 'platform_superadmin',
    department_name: 'Platform SuperAdmin',
    action_performed: 'EXPORT_STAFF_CSV',
    module_accessed: 'klinik_staff_directory',
    outcome: 'allowed',
    ...getClientMeta(req),
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="klinik-internal-staff.csv"');
  res.send([headers.join(','), ...rows].join('\n'));
});

klinikInternalRouter.get('/api/klinik/exports/report.csv', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = klinikInternalEngine.authorize({
    user,
    module: 'dept_reports',
    action: 'export',
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) return res.status(auth.status).json({ error: auth.error, code: auth.code });

  const range = (req.query.range as ReportRangeType) || 'monthly';
  const start = req.query.start_date as string | undefined;
  const end = req.query.end_date as string | undefined;
  const deptParam = req.query.department_code as KlinikDepartmentCode | undefined;

  if (!auth.isSuperAdmin && deptParam && deptParam !== auth.context!.department.code) {
    return res.status(403).json({ error: 'Cannot export reports for another department.' });
  }

  const lines: string[] = ['Department,Period,KPI,Value,Active Staff,Open Tasks,Open Escalations'];
  if (auth.isSuperAdmin && !deptParam) {
    const consolidated = klinikInternalEngine.computeConsolidatedReport(range, start, end);
    for (const d of consolidated.departments) {
      for (const k of d.kpis) {
        lines.push(
          [
            d.department_name,
            consolidated.period_label,
            k.label,
            k.value,
            d.staff_summary.active,
            d.tasks_summary.open,
            d.open_escalations_count,
          ]
            .map(toCsvCell)
            .join(',')
        );
      }
    }
  } else {
    const targetDept = deptParam || auth.context!.department.code;
    const m = klinikInternalEngine.computeDepartmentMetrics(targetDept, range, start, end);
    for (const k of m.kpis) {
      lines.push(
        [
          targetDept,
          m.period_label,
          k.label,
          k.value,
          m.staff_summary.active,
          m.tasks_summary.open,
          m.open_escalations_count,
        ]
          .map(toCsvCell)
          .join(',')
      );
    }
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="klinik-departmental-report.csv"');
  res.send(lines.join('\n'));
});

// ==========================================
// 8. CENTRAL IMMUTABLE STAFF ACTIVITY AUDIT LOG
// ==========================================

klinikInternalRouter.get('/api/klinik/audit-logs', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = klinikInternalEngine.ensureCollections();
  const deptFilter = req.query.department_code as string | undefined;
  const staffFilter = req.query.staff_id as string | undefined;

  if (user.role === 'superadmin') {
    let logs = db.klinikStaffAuditLogs!;
    if (deptFilter) logs = logs.filter((l) => l.department_code === deptFilter);
    if (staffFilter) logs = logs.filter((l) => l.staff_id === staffFilter);
    return res.json({ logs: logs.slice(0, 200) });
  }

  if (user.role !== 'klinik_internal_staff') {
    return res.status(403).json({ error: 'FORBIDDEN: Internal audit log access only.' });
  }
  const ctx = klinikInternalEngine.resolveContext(user);
  if (!ctx) return res.status(403).json({ error: 'Staff profile not found.' });

  // Staff sees own activity; Department Head sees activity within their own department
  const logs = db.klinikStaffAuditLogs!.filter((l) =>
    ctx.staff.permission_level === 'department_head'
      ? l.department_code === ctx.department.code
      : l.staff_id === ctx.staff.id
  );
  res.json({ logs: logs.slice(0, 150) });
});

klinikInternalRouter.all('/api/klinik/audit-logs*', (req: AuthedReq, res: Response, next) => {
  if (req.method === 'GET') return next();
  const user = resolveReqUser(req);
  klinikInternalEngine.recordAudit({
    staff_id: user?.id || 'unknown',
    employee_name: user?.name || 'Unknown',
    department_code: 'platform_superadmin',
    department_name: 'Audit Governance',
    action_performed: `TAMPER_ATTEMPT_${req.method}`,
    module_accessed: 'klinik_audit_logs',
    record_affected: req.path,
    outcome: 'denied',
    ...getClientMeta(req),
  });
  return res.status(403).json({
    error: 'IMMUTABLE_AUDIT_LOG: Staff activity audit records are tamper-resistant and cannot be modified or deleted.',
    code: 'IMMUTABLE_AUDIT_LOG',
  });
});

export function getKlinikModuleMeta() {
  return KLINIK_MODULE_CATALOG;
}
