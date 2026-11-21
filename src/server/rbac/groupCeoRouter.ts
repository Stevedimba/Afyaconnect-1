import { Router, Request, Response } from 'express';
import { UserSession } from '../../types';
import { storageManager } from '../storage';
import { klinikInternalEngine, ReportRangeType } from './KlinikInternalEngine';
import { groupCeoEngine } from './GroupCeoEngine';

export const groupCeoRouter = Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

function resolveUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) return storageManager.getState().users.find((u) => u.id === uid);
  return undefined;
}

function getIp(req: Request): string {
  return req.ip || (req.headers['x-forwarded-for'] as string) || '127.0.0.1';
}

function requireSuperAdminOnly(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    groupCeoEngine.recordCeoAudit({
      user_id: user.id,
      user_name: user.name,
      role: user.role,
      action: 'UNAUTHORIZED_SUPERADMIN_CEO_PROVISIONING',
      resource: req.path,
      details: `Blocked ${user.role} from accessing SuperAdmin CEO provisioning endpoint ${req.method} ${req.path}.`,
      outcome: 'denied',
      ip_address: getIp(req),
    });
    res.status(403).json({
      error: 'FORBIDDEN: Only Klinik SuperAdmin may appoint or administer the CEO – Klinik Group account.',
      code: 'SUPERADMIN_REQUIRED',
    });
    return null;
  }
  return user;
}

function requireGroupCeoOnly(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'klinik_group_ceo') {
    groupCeoEngine.recordCeoAudit({
      user_id: user.id,
      user_name: user.name,
      role: user.role,
      action: 'UNAUTHORIZED_CEO_PORTAL_ACCESS',
      resource: req.path,
      details: `Blocked role '${user.role}' from accessing Group CEO executive action ${req.method} ${req.path}.`,
      outcome: 'denied',
      ip_address: getIp(req),
    });
    res.status(403).json({
      error: 'FORBIDDEN: Executive oversight and approvals are strictly restricted to the appointed CEO – Klinik Group.',
      code: 'GROUP_CEO_REQUIRED',
    });
    return null;
  }
  const db = groupCeoEngine.ensureCollections();
  const profile = db.klinikGroupCeoProfiles!.find((c) => c.user_id === user.id);
  if (!profile || profile.status !== 'active' || user.status !== 'active') {
    res.status(403).json({
      error: `CEO executive access inactive (status: ${profile?.status || user.status || 'inactive'}).`,
      code: 'CEO_ACCOUNT_INACTIVE',
    });
    return null;
  }
  return user;
}

groupCeoRouter.use('/api/ceo', (req: AuthedReq, res: Response, next) => {
  if ((req as any).klinikAuthError) {
    return res.status(401).json({
      error: (req as any).klinikAuthError,
      code: 'SESSION_REVOKED',
    });
  }
  next();
});

// ==========================================
// 1. SUPERADMIN PROVISIONING OF CEO – KLINIK GROUP
// ==========================================

groupCeoRouter.get('/api/ceo/admin/status', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdminOnly(req, res);
  if (!admin) return;
  const db = groupCeoEngine.ensureCollections();
  res.json({
    active_ceo: groupCeoEngine.getActiveCeoProfile(),
    profiles: db.klinikGroupCeoProfiles,
    departments_reporting_count: db.klinikDepartments!.filter((d) => d.reports_to_ceo !== false).length,
    total_departments_count: db.klinikDepartments!.length,
  });
});

groupCeoRouter.post('/api/ceo/admin/assign', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdminOnly(req, res);
  if (!admin) return;
  try {
    const profile = groupCeoEngine.assignGroupCeo({
      actor: admin,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, ceo_profile: profile });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message || 'Unable to assign Group CEO.' });
  }
});

groupCeoRouter.patch('/api/ceo/admin/status', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdminOnly(req, res);
  if (!admin) return;
  const { ceo_id, status, reason } = req.body || {};
  if (!ceo_id || !['active', 'suspended', 'deactivated'].includes(status)) {
    return res.status(400).json({ error: 'ceo_id and valid status (active, suspended, deactivated) are required.' });
  }
  try {
    const profile = groupCeoEngine.updateCeoStatus({
      actor: admin,
      ceoId: ceo_id,
      status,
      reason,
      ip_address: getIp(req),
    });
    res.json({ success: true, ceo_profile: profile });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

groupCeoRouter.post('/api/ceo/admin/reset-password', (req: AuthedReq, res: Response) => {
  const admin = requireSuperAdminOnly(req, res);
  if (!admin) return;
  const { ceo_id, new_password, must_change_password } = req.body || {};
  if (!ceo_id || !new_password) {
    return res.status(400).json({ error: 'ceo_id and new_password are required.' });
  }
  try {
    const out = groupCeoEngine.resetCeoPassword({
      actor: admin,
      ceoId: ceo_id,
      new_password,
      must_change_password,
      ip_address: getIp(req),
    });
    res.json(out);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ==========================================
// 2. GROUP CEO EXECUTIVE DASHBOARD & ANALYTICS
// ==========================================

groupCeoRouter.get('/api/ceo/dashboard', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  const range = (req.query.range as ReportRangeType) || 'monthly';
  const startDate = req.query.start_date as string | undefined;
  const endDate = req.query.end_date as string | undefined;
  try {
    const dashboard = groupCeoEngine.computeDashboard(range, startDate, endDate);
    res.json(dashboard);
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to compute executive dashboard.' });
  }
});

groupCeoRouter.post('/api/ceo/business-units', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const unit = groupCeoEngine.createBusinessUnit({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, business_unit: unit });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

// ==========================================
// 3. EXECUTIVE OBJECTIVES, KPI TARGETS, BUDGETS, TASKS & DECISIONS
// ==========================================

groupCeoRouter.post('/api/ceo/objectives', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const objective = groupCeoEngine.createObjective({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, objective });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

groupCeoRouter.patch('/api/ceo/objectives/:id', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const objective = groupCeoEngine.updateObjective({
      actor: ceo,
      id: req.params.id,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.json({ success: true, objective });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

groupCeoRouter.post('/api/ceo/kpis', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const kpi = groupCeoEngine.upsertKpiTarget({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, kpi });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

groupCeoRouter.post('/api/ceo/budgets', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const budget = groupCeoEngine.upsertBudget({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, budget });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

groupCeoRouter.post('/api/ceo/tasks', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const task = groupCeoEngine.createExecutiveTask({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, task });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

groupCeoRouter.patch('/api/ceo/tasks/:id', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const task = groupCeoEngine.updateExecutiveTask({
      actor: ceo,
      taskId: req.params.id,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.json({ success: true, task });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

groupCeoRouter.post('/api/ceo/decisions', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const decision = groupCeoEngine.recordDecision({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, decision });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

groupCeoRouter.post('/api/ceo/risks', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const risk = groupCeoEngine.createRiskItem({
      actor: ceo,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, risk });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

groupCeoRouter.patch('/api/ceo/risks/:id', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  try {
    const risk = groupCeoEngine.updateRiskItem({
      actor: ceo,
      id: req.params.id,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.json({ success: true, risk });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

// ==========================================
// 4. DEPARTMENT HEAD MANDATORY REPORTING TO GROUP CEO
// ==========================================

groupCeoRouter.get('/api/ceo/reports', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  const db = groupCeoEngine.ensureCollections();

  if (user.role === 'klinik_group_ceo') {
    const deptFilter = req.query.department_code as string | undefined;
    const typeFilter = req.query.report_type as string | undefined;
    const statusFilter = req.query.status as string | undefined;
    let reports = [...db.ceoDepartmentReports!];
    if (deptFilter) reports = reports.filter((r) => r.department_code === deptFilter);
    if (typeFilter) reports = reports.filter((r) => r.report_type === typeFilter);
    if (statusFilter) reports = reports.filter((r) => r.status === statusFilter);
    return res.json({ reports });
  }

  if (user.role === 'klinik_internal_staff') {
    const ctx = klinikInternalEngine.resolveContext(user);
    if (!ctx) return res.status(403).json({ error: 'Staff profile required.' });
    const reports = db.ceoDepartmentReports!.filter((r) => r.department_code === ctx.department.code);
    return res.json({ reports });
  }

  return res.status(403).json({
    error: 'FORBIDDEN: Only CEO – Klinik Group and Department Heads can access executive reports.',
  });
});

groupCeoRouter.post('/api/ceo/reports', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'klinik_internal_staff') {
    return res.status(403).json({
      error: 'FORBIDDEN: Only Klinik Department Heads may submit mandatory executive reports to the Group CEO.',
      code: 'DEPT_HEAD_REQUIRED',
    });
  }
  try {
    const report = groupCeoEngine.submitDepartmentReport({
      actor: user,
      ...(req.body || {}),
      ip_address: getIp(req),
    });
    res.status(201).json({ success: true, report });
  } catch (err: any) {
    res.status(err.status || 400).json({ error: err.message || 'Unable to submit executive report.' });
  }
});

groupCeoRouter.patch('/api/ceo/reports/:id/review', (req: AuthedReq, res: Response) => {
  const ceo = requireGroupCeoOnly(req, res);
  if (!ceo) return;
  const { status, ceo_review_notes, create_capa_task, capa_deadline } = req.body || {};
  if (!['approved', 'revision_requested', 'corrective_action_ordered', 'escalated_to_board'].includes(status)) {
    return res.status(400).json({ error: 'Valid review status is required.' });
  }
  try {
    const out = groupCeoEngine.reviewDepartmentReport({
      actor: ceo,
      reportId: req.params.id,
      status,
      ceo_review_notes,
      create_capa_task,
      capa_deadline,
      ip_address: getIp(req),
    });
    res.json({ success: true, ...out });
  } catch (err: any) {
    res.status(404).json({ error: err.message });
  }
});

groupCeoRouter.get('/api/ceo/my-department-directives', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'klinik_internal_staff') {
    return res.status(403).json({ error: 'FORBIDDEN: Internal department access only.' });
  }
  const ctx = klinikInternalEngine.resolveContext(user);
  if (!ctx) return res.status(403).json({ error: 'Internal staff profile not found.' });

  const db = groupCeoEngine.ensureCollections();
  const deptCode = ctx.department.code;
  res.json({
    active_ceo: groupCeoEngine.getActiveCeoProfile(),
    objectives: db.ceoObjectives!.filter((o) => o.department_code === deptCode),
    kpis: db.ceoDepartmentKpis!.filter((k) => k.department_code === deptCode),
    executive_tasks: db.ceoExecutiveTasks!.filter((t) => t.department_code === deptCode),
    reports: db.ceoDepartmentReports!.filter((r) => r.department_code === deptCode),
    decisions: db.ceoDecisions!.filter((d) => d.department_code === deptCode),
  });
});

groupCeoRouter.patch('/api/ceo/my-department-tasks/:id', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'klinik_internal_staff') {
    return res.status(403).json({ error: 'FORBIDDEN: Department head access only.' });
  }
  const ctx = klinikInternalEngine.resolveContext(user);
  if (!ctx || ctx.staff.permission_level !== 'department_head') {
    return res.status(403).json({ error: 'FORBIDDEN: Only Department Heads can update CEO executive task execution.' });
  }

  const db = groupCeoEngine.ensureCollections();
  const task = db.ceoExecutiveTasks!.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Executive task not found.' });
  if (task.department_code !== ctx.department.code) {
    return res.status(403).json({ error: 'Cannot update executive task assigned to another department.' });
  }

  const updated = groupCeoEngine.updateExecutiveTask({
    actor: user,
    taskId: task.id,
    status: req.body?.status,
    progress_pct: req.body?.progress_pct,
    department_update_notes: req.body?.department_update_notes,
    ip_address: getIp(req),
  });
  res.json({ success: true, task: updated });
});

// ==========================================
// 5. IMMUTABLE EXECUTIVE AUDIT LOGS
// ==========================================

groupCeoRouter.get('/api/ceo/audit-logs', (req: AuthedReq, res: Response) => {
  const user = resolveUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role !== 'klinik_group_ceo' && user.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: Only Group CEO or SuperAdmin can view executive audit trails.' });
  }
  const db = groupCeoEngine.ensureCollections();
  res.json({ logs: db.ceoAuditLogs!.slice(0, 250) });
});

groupCeoRouter.all('/api/ceo/audit-logs*', (req: AuthedReq, res: Response, next) => {
  if (req.method === 'GET') return next();
  const user = resolveUser(req);
  groupCeoEngine.recordCeoAudit({
    user_id: user?.id || 'unknown',
    user_name: user?.name || 'Unknown',
    role: user?.role || 'patient',
    action: `TAMPER_ATTEMPT_${req.method}`,
    resource: req.path,
    details: 'Blocked attempt to modify or delete immutable executive audit log.',
    outcome: 'denied',
    ip_address: getIp(req),
  });
  return res.status(403).json({
    error: 'IMMUTABLE_EXECUTIVE_AUDIT: Executive audit logs cannot be modified or deleted.',
    code: 'IMMUTABLE_AUDIT_LOG',
  });
});
