import crypto from 'crypto';
import {
  KlinikCommercialLead,
  KlinikCrossDeptHandover,
  KlinikDepartment,
  KlinikDepartmentAnnouncement,
  KlinikDepartmentCode,
  KlinikDepartmentRoleTemplate,
  KlinikDepartmentTask,
  KlinikEscalationRecord,
  KlinikFinancialApprovalRequest,
  KlinikHandoverRouteCode,
  KlinikInternalNotification,
  KlinikInternalSession,
  KlinikInternalStaffProfile,
  KlinikModuleCode,
  KlinikModulePermissionEntry,
  KlinikPermissionAction,
  KlinikPermissionLevel,
  KlinikStaffAuditLog,
  KlinikTemporaryResponsibility,
  ResolvedKlinikInternalContext,
  UserSession,
} from '../../types';
import {
  DEFAULT_KLINIK_DEPARTMENTS,
  DEFAULT_KLINIK_ROLE_TEMPLATES,
  buildRoleTemplatesForDepartment,
  isModulePermittedForDepartment,
  KLINIK_MODULE_CATALOG,
  validateStrongPassword,
} from '../../data/defaultKlinikInternal';
import { storageManager } from '../storage';

export type ReportRangeType = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom';

export class KlinikInternalEngine {
  public ensureCollections() {
    const db = storageManager.getState();
    if (!db.klinikDepartments || db.klinikDepartments.length === 0) {
      db.klinikDepartments = JSON.parse(JSON.stringify(DEFAULT_KLINIK_DEPARTMENTS));
    } else {
      for (const defDept of DEFAULT_KLINIK_DEPARTMENTS) {
        if (!db.klinikDepartments.some((d) => d.code === defDept.code)) {
          db.klinikDepartments.push(JSON.parse(JSON.stringify(defDept)));
        }
      }
    }
    if (!db.klinikRoleTemplates || db.klinikRoleTemplates.length === 0) {
      db.klinikRoleTemplates = JSON.parse(JSON.stringify(DEFAULT_KLINIK_ROLE_TEMPLATES));
    } else {
      for (const dept of db.klinikDepartments || []) {
        if (!db.klinikRoleTemplates.some((t) => t.department_code === dept.code)) {
          db.klinikRoleTemplates.push(...buildRoleTemplatesForDepartment(dept));
        }
      }
    }
    if (!db.klinikInternalStaff) db.klinikInternalStaff = [];
    if (!db.klinikInternalSessions) db.klinikInternalSessions = [];
    if (!db.klinikCrossDeptHandovers) db.klinikCrossDeptHandovers = [];
    if (!db.klinikDepartmentTasks) db.klinikDepartmentTasks = [];
    if (!db.klinikEscalations) db.klinikEscalations = [];
    if (!db.klinikDepartmentAnnouncements) db.klinikDepartmentAnnouncements = [];
    if (!db.klinikInternalNotifications) db.klinikInternalNotifications = [];
    if (!db.klinikFinancialRequests) db.klinikFinancialRequests = [];
    if (!db.klinikCommercialLeads) db.klinikCommercialLeads = [];
    if (!db.klinikStaffAuditLogs) db.klinikStaffAuditLogs = [];
    if (!db.klinikGroupCeoProfiles) db.klinikGroupCeoProfiles = [];
    return db;
  }

  public getActiveGroupCeo() {
    const db = this.ensureCollections();
    return db.klinikGroupCeoProfiles!.find((c) => c.status === 'active') || null;
  }

  public recordAudit(params: {
    staff_id: string;
    employee_id?: string;
    employee_name: string;
    department_code: KlinikDepartmentCode | 'platform_superadmin';
    department_name: string;
    action_performed: string;
    module_accessed: string;
    record_affected?: string;
    ip_address?: string;
    session_id?: string;
    previous_value?: Record<string, any>;
    new_value?: Record<string, any>;
    approval_status?: 'pending' | 'approved' | 'rejected' | 'not_applicable';
    outcome: 'allowed' | 'denied';
  }): KlinikStaffAuditLog {
    const db = this.ensureCollections();
    const prevHash = db.klinikStaffAuditLogs?.[0]?.integrity_hash || 'KLINIK_INTERNAL_GENESIS_HASH';
    const timestamp = new Date().toISOString();

    const safePrev = params.previous_value ? this.redactSecrets(params.previous_value) : undefined;
    const safeNew = params.new_value ? this.redactSecrets(params.new_value) : undefined;

    const payload = JSON.stringify({
      prevHash,
      staff_id: params.staff_id,
      department_code: params.department_code,
      action_performed: params.action_performed,
      module_accessed: params.module_accessed,
      record_affected: params.record_affected,
      outcome: params.outcome,
      timestamp,
    });
    const integrity_hash = crypto.createHash('sha256').update(payload).digest('hex');

    const entry: KlinikStaffAuditLog = {
      id: `kaudit-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
      staff_id: params.staff_id,
      employee_id: params.employee_id,
      employee_name: params.employee_name,
      department_code: params.department_code,
      department_name: params.department_name,
      action_performed: params.action_performed,
      module_accessed: params.module_accessed,
      record_affected: params.record_affected,
      timestamp,
      ip_address: params.ip_address || '127.0.0.1',
      session_id: params.session_id,
      previous_value: safePrev,
      new_value: safeNew,
      approval_status: params.approval_status || 'not_applicable',
      outcome: params.outcome,
      integrity_hash,
    };

    db.klinikStaffAuditLogs!.unshift(entry);
    if (db.klinikStaffAuditLogs!.length > 5000) {
      db.klinikStaffAuditLogs!.length = 5000;
    }
    storageManager.scheduleSave();
    return entry;
  }

  private redactSecrets(obj: Record<string, any>): Record<string, any> {
    const clone: Record<string, any> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (/password|token|secret|hash/i.test(k)) {
        clone[k] = '[REDACTED]';
      } else {
        clone[k] = v;
      }
    }
    return clone;
  }

  public addNotification(params: {
    recipient_staff_id: string;
    department_code: KlinikDepartmentCode;
    title: string;
    message: string;
    category: KlinikInternalNotification['category'];
    reference_id?: string;
  }): KlinikInternalNotification {
    const db = this.ensureCollections();
    const notif: KlinikInternalNotification = {
      id: `knotif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      recipient_staff_id: params.recipient_staff_id,
      department_code: params.department_code,
      title: params.title,
      message: params.message,
      category: params.category,
      read: false,
      reference_id: params.reference_id,
      created_at: new Date().toISOString(),
    };
    db.klinikInternalNotifications!.unshift(notif);
    storageManager.scheduleSave();
    return notif;
  }

  public notifyDepartment(
    departmentCode: KlinikDepartmentCode,
    params: Omit<Parameters<KlinikInternalEngine['addNotification']>[0], 'recipient_staff_id' | 'department_code'>
  ) {
    const db = this.ensureCollections();
    const targets = db.klinikInternalStaff!.filter(
      (s) => s.department_code === departmentCode && s.account_status === 'active'
    );
    for (const staff of targets) {
      this.addNotification({
        recipient_staff_id: staff.id,
        department_code: departmentCode,
        ...params,
      });
    }
  }

  public findStaffByUser(user?: UserSession | null): KlinikInternalStaffProfile | undefined {
    if (!user) return undefined;
    const db = this.ensureCollections();
    return db.klinikInternalStaff!.find(
      (s) =>
        s.user_id === user.id ||
        s.official_email.toLowerCase() === (user.email || '').toLowerCase()
    );
  }

  public resolveContext(user: UserSession): ResolvedKlinikInternalContext | null {
    const db = this.ensureCollections();
    const staff = this.findStaffByUser(user);
    if (!staff) return null;
    const department = db.klinikDepartments!.find((d) => d.code === staff.department_code);
    if (!department) return null;

    const template = db.klinikRoleTemplates!.find(
      (t) =>
        t.department_code === staff.department_code &&
        t.permission_level === staff.permission_level
    );

    const basePerms: KlinikModulePermissionEntry[] = JSON.parse(
      JSON.stringify(
        staff.custom_permissions && staff.custom_permissions.length > 0
          ? staff.custom_permissions
          : template?.permissions || []
      )
    );

    // Filter out any modules not belonging to this department (enforces transfer auto-revocation & isolation)
    const permMap = new Map<KlinikModuleCode, Set<KlinikPermissionAction>>();
    for (const entry of basePerms) {
      if (!isModulePermittedForDepartment(staff.department_code, entry.module, department.allowed_modules)) {
        continue;
      }
      permMap.set(entry.module, new Set(entry.actions));
    }

    // Apply active non-expired temporary responsibilities
    const nowIso = new Date().toISOString();
    for (const temp of staff.temporary_responsibilities || []) {
      if (!temp.revoked_at && temp.expires_at > nowIso) {
        if (!permMap.has(temp.module)) {
          permMap.set(temp.module, new Set());
        }
        const set = permMap.get(temp.module)!;
        temp.actions.forEach((a) => set.add(a));
      }
    }

    const effective_permissions: KlinikModulePermissionEntry[] = Array.from(permMap.entries()).map(
      ([module, actions]) => ({
        module,
        actions: Array.from(actions),
      })
    );

    const allowedModules = new Set(effective_permissions.map((p) => p.module));
    const restricted_modules = KLINIK_MODULE_CATALOG.map((m) => m.code).filter(
      (code) => !allowedModules.has(code)
    );

    const activeCeo = this.getActiveGroupCeo();
    const manager = staff.reporting_manager_id
      ? db.klinikInternalStaff!.find((m) => m.id === staff.reporting_manager_id)
      : undefined;

    const reporting_manager =
      staff.permission_level === 'department_head' && activeCeo
        ? {
            staff_id: activeCeo.id,
            full_name: activeCeo.full_name,
            job_title: activeCeo.title || 'CEO – Klinik Group',
            official_email: activeCeo.official_email,
            role: 'klinik_group_ceo' as const,
          }
        : manager
        ? {
            staff_id: manager.id,
            full_name: manager.full_name,
            job_title: manager.job_title,
            official_email: manager.official_email,
          }
        : staff.permission_level === 'department_head'
        ? {
            staff_id: 'ceo-klinik-group',
            full_name: 'CEO – Klinik Group',
            job_title: 'CEO – Klinik Group (Executive Reporting Line)',
            official_email: '',
            role: 'klinik_group_ceo' as const,
          }
        : null;

    return {
      staff,
      department,
      effective_permissions,
      restricted_modules,
      reporting_manager,
    };
  }

  public authorize(params: {
    user?: UserSession;
    module: KlinikModuleCode;
    action: KlinikPermissionAction;
    recordId?: string;
    ipAddress?: string;
    sessionId?: string;
    auditOnAllow?: boolean;
  }):
    | { allowed: true; isSuperAdmin: boolean; context: ResolvedKlinikInternalContext | null }
    | { allowed: false; status: number; code: string; error: string } {
    const { user, module, action, recordId, ipAddress, sessionId, auditOnAllow } = params;

    if (!user) {
      return {
        allowed: false,
        status: 401,
        code: 'UNAUTHENTICATED',
        error: 'Authentication required to access Klinik internal systems.',
      };
    }

    if (user.status && user.status !== 'active') {
      return {
        allowed: false,
        status: 403,
        code: 'ACCOUNT_INACTIVE',
        error: `Access revoked: Account status is ${user.status}.`,
      };
    }

    // SuperAdmin retains platform-level governance oversight (except clinical/maker-checker rules handled separately)
    if (user.role === 'superadmin') {
      if (auditOnAllow) {
        this.recordAudit({
          staff_id: user.id,
          employee_id: user.employee_id || 'SUPERADMIN',
          employee_name: user.name,
          department_code: 'platform_superadmin',
          department_name: 'Platform SuperAdmin',
          action_performed: `${action.toUpperCase()}`,
          module_accessed: module,
          record_affected: recordId,
          ip_address: ipAddress,
          session_id: sessionId,
          outcome: 'allowed',
        });
      }
      return { allowed: true, isSuperAdmin: true, context: null };
    }

    if (user.role !== 'klinik_internal_staff') {
      this.recordAudit({
        staff_id: user.id,
        employee_name: user.name,
        department_code: 'platform_superadmin',
        department_name: `External Role (${user.role})`,
        action_performed: `${action.toUpperCase()}`,
        module_accessed: module,
        record_affected: recordId,
        ip_address: ipAddress,
        session_id: sessionId,
        outcome: 'denied',
      });
      return {
        allowed: false,
        status: 403,
        code: 'INTERNAL_PORTAL_ONLY',
        error: 'FORBIDDEN: Only authorised Klinik internal staff may access internal department workflows.',
      };
    }

    const ctx = this.resolveContext(user);
    if (!ctx) {
      return {
        allowed: false,
        status: 403,
        code: 'STAFF_PROFILE_NOT_FOUND',
        error: 'No active Klinik internal staff profile found for this account.',
      };
    }

    if (ctx.staff.account_status !== 'active') {
      this.recordAudit({
        staff_id: ctx.staff.id,
        employee_id: ctx.staff.employee_id,
        employee_name: ctx.staff.full_name,
        department_code: ctx.department.code,
        department_name: ctx.department.name,
        action_performed: `${action.toUpperCase()}`,
        module_accessed: module,
        record_affected: recordId,
        ip_address: ipAddress,
        session_id: sessionId,
        outcome: 'denied',
      });
      return {
        allowed: false,
        status: 403,
        code: `STAFF_${ctx.staff.account_status.toUpperCase()}`,
        error: `Access denied: Your Klinik staff account is ${ctx.staff.account_status}.`,
      };
    }

    const entry = ctx.effective_permissions.find((p) => p.module === module);
    if (!entry || !entry.actions.includes(action)) {
      this.recordAudit({
        staff_id: ctx.staff.id,
        employee_id: ctx.staff.employee_id,
        employee_name: ctx.staff.full_name,
        department_code: ctx.department.code,
        department_name: ctx.department.name,
        action_performed: `${action.toUpperCase()}`,
        module_accessed: module,
        record_affected: recordId,
        ip_address: ipAddress,
        session_id: sessionId,
        outcome: 'denied',
      });
      return {
        allowed: false,
        status: 403,
        code: 'DEPARTMENT_RBAC_DENIED',
        error: `Access denied: ${ctx.department.name} (${ctx.staff.permission_level}) does not have '${action}' permission on module '${module}'.`,
      };
    }

    if (auditOnAllow || module === 'cg_clinical_inspection' || action === 'approve' || action === 'reject' || action === 'delete' || action === 'export') {
      this.recordAudit({
        staff_id: ctx.staff.id,
        employee_id: ctx.staff.employee_id,
        employee_name: ctx.staff.full_name,
        department_code: ctx.department.code,
        department_name: ctx.department.name,
        action_performed: `${action.toUpperCase()}`,
        module_accessed: module,
        record_affected: recordId,
        ip_address: ipAddress,
        session_id: sessionId,
        outcome: 'allowed',
      });
    }

    return { allowed: true, isSuperAdmin: false, context: ctx };
  }

  public createSessionForStaff(params: {
    user: UserSession;
    staff: KlinikInternalStaffProfile;
    ipAddress?: string;
    mfaVerified?: boolean;
  }): KlinikInternalSession {
    const db = this.ensureCollections();
    const now = Date.now();
    const expiresAt = new Date(now + 8 * 60 * 60 * 1000).toISOString(); // 8-hour max session TTL
    const token = `klinik-int-${staffTokenNonce()}-${params.user.id}`;
    const session: KlinikInternalSession = {
      id: `ksess-${now}-${Math.floor(100 + Math.random() * 900)}`,
      token,
      user_id: params.user.id,
      staff_id: params.staff.id,
      department_code: params.staff.department_code,
      mfa_verified: params.mfaVerified ?? !params.staff.mfa_enabled,
      revoked: false,
      ip_address: params.ipAddress || '127.0.0.1',
      created_at: new Date(now).toISOString(),
      expires_at: expiresAt,
      last_activity_at: new Date(now).toISOString(),
    };
    db.klinikInternalSessions!.unshift(session);
    if (db.klinikInternalSessions!.length > 500) {
      db.klinikInternalSessions!.length = 500;
    }
    (params.user as any).session_token = token;
    storageManager.saveImmediate();
    return session;
  }

  public revokeUserSessions(userId: string, reason: string) {
    const db = this.ensureCollections();
    const now = new Date().toISOString();
    for (const s of db.klinikInternalSessions!) {
      if (s.user_id === userId && !s.revoked) {
        s.revoked = true;
        s.revoked_reason = reason;
        s.last_activity_at = now;
      }
    }
    const u = db.users.find((x) => x.id === userId);
    if (u && (u as any).session_token) {
      delete (u as any).session_token;
    }
    storageManager.saveImmediate();
  }

  public validateSessionToken(token: string): { valid: boolean; reason?: string; session?: KlinikInternalSession } {
    const db = this.ensureCollections();
    const sess = db.klinikInternalSessions!.find((s) => s.token === token);
    if (!sess) return { valid: false, reason: 'Session token not recognized.' };
    if (sess.revoked) return { valid: false, reason: sess.revoked_reason || 'Session has been revoked.' };
    if (new Date(sess.expires_at).getTime() <= Date.now()) {
      sess.revoked = true;
      sess.revoked_reason = 'Session expired';
      storageManager.scheduleSave();
      return { valid: false, reason: 'Session has expired. Please sign in again.' };
    }
    const staff = db.klinikInternalStaff!.find((st) => st.id === sess.staff_id);
    if (!staff || staff.account_status !== 'active') {
      sess.revoked = true;
      sess.revoked_reason = `Staff account status is ${staff?.account_status || 'missing'}`;
      storageManager.saveImmediate();
      return { valid: false, reason: 'Staff account is no longer active.' };
    }
    sess.last_activity_at = new Date().toISOString();
    return { valid: true, session: sess };
  }

  public createStaff(params: {
    actor: UserSession;
    full_name: string;
    official_email: string;
    phone: string;
    employee_id: string;
    department_code: KlinikDepartmentCode;
    job_title: string;
    permission_level: KlinikPermissionLevel;
    reporting_manager_id?: string;
    profile_photo_url?: string;
    mfa_enabled?: boolean;
    custom_permissions?: KlinikModulePermissionEntry[];
    send_invitation?: boolean;
    initial_status?: 'invited' | 'active';
    ip_address?: string;
  }): { staff: KlinikInternalStaffProfile; invitation_token: string } {
    const db = this.ensureCollections();
    const email = params.official_email.trim().toLowerCase();
    const empId = params.employee_id.trim();
    const phone = params.phone.trim();

    if (!params.full_name.trim() || !email || !phone || !empId || !params.job_title.trim()) {
      throw new Error('VALIDATION: full_name, official_email, phone, employee_id, and job_title are required.');
    }

    if (
      db.users.some((u) => u.email.toLowerCase() === email) ||
      db.klinikInternalStaff!.some((s) => s.official_email.toLowerCase() === email)
    ) {
      const err: any = new Error(`An account with email '${email}' already exists.`);
      err.status = 409;
      throw err;
    }

    if (
      db.users.some((u) => (u.employee_id || '').toLowerCase() === empId.toLowerCase()) ||
      db.klinikInternalStaff!.some((s) => s.employee_id.toLowerCase() === empId.toLowerCase())
    ) {
      const err: any = new Error(`Employee ID '${empId}' is already assigned to another staff member.`);
      err.status = 409;
      throw err;
    }

    const dept = db.klinikDepartments!.find((d) => d.code === params.department_code);
    if (!dept) {
      throw new Error(`Invalid department '${params.department_code}'.`);
    }

    if (!['department_head', 'department_officer', 'department_viewer'].includes(params.permission_level)) {
      throw new Error(`Invalid permission_level '${params.permission_level}'. Must be department_head, department_officer, or department_viewer.`);
    }

    const template = db.klinikRoleTemplates!.find(
      (t) => t.department_code === dept.code && t.permission_level === params.permission_level
    );

    const activeCeo = this.getActiveGroupCeo();
    const manager = params.reporting_manager_id
      ? db.klinikInternalStaff!.find((s) => s.id === params.reporting_manager_id)
      : undefined;

    const resolvedManagerId =
      params.permission_level === 'department_head' && activeCeo
        ? activeCeo.user_id
        : manager?.id;
    const resolvedManagerName =
      params.permission_level === 'department_head'
        ? activeCeo?.full_name || 'CEO – Klinik Group'
        : manager?.full_name;
    const resolvedManagerRole =
      params.permission_level === 'department_head' ? ('klinik_group_ceo' as const) : undefined;

    const now = new Date().toISOString();
    const userId = `user-klinik-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const staffId = `kstaff-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const inviteToken = `KINV-${crypto.randomBytes(12).toString('hex')}`;
    const inviteExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const accountStatus = params.initial_status || 'invited';

    // Validate & scope custom permissions strictly to department mandate if provided
    const sanitizedCustomPerms = params.custom_permissions
      ? params.custom_permissions.filter((p) =>
          isModulePermittedForDepartment(dept.code, p.module, dept.allowed_modules)
        )
      : undefined;

    // Temporary random secret (never returned; staff sets own strong password via invitation)
    const unguessableBootstrapSecret = crypto.randomBytes(24).toString('hex');

    const newUser: UserSession = {
      id: userId,
      pharmacy_id: 'klinik_platform',
      name: params.full_name.trim(),
      email,
      role: 'klinik_internal_staff',
      phone,
      status: accountStatus === 'active' ? 'active' : 'suspended',
      mfa_enabled: Boolean(params.mfa_enabled),
      avatar_url: params.profile_photo_url?.trim() || undefined,
      temp_password: unguessableBootstrapSecret,
      must_change_password: true,
      employee_id: empId,
      created_at: now,
    };
    db.users.push(newUser);

    const staffProfile: KlinikInternalStaffProfile = {
      id: staffId,
      user_id: userId,
      employee_id: empId,
      full_name: params.full_name.trim(),
      official_email: email,
      phone,
      department_id: dept.id,
      department_code: dept.code,
      department_name: dept.name,
      job_title: params.job_title.trim(),
      permission_level: params.permission_level,
      assigned_role_label: template?.role_title || `${dept.name} (${params.permission_level})`,
      reporting_manager_id: resolvedManagerId,
      reporting_manager_name: resolvedManagerName,
      reporting_manager_role: resolvedManagerRole,
      account_status: accountStatus,
      profile_photo_url: params.profile_photo_url?.trim() || undefined,
      mfa_enabled: Boolean(params.mfa_enabled),
      invitation_token: inviteToken,
      invitation_expires_at: inviteExpires,
      invitation_accepted_at: accountStatus === 'active' ? now : undefined,
      custom_permissions: sanitizedCustomPerms,
      temporary_responsibilities: [],
      date_created: now,
      updated_at: now,
    };

    db.klinikInternalStaff!.unshift(staffProfile);

    // If assigned as department head and department currently has no head, auto-link head
    if (params.permission_level === 'department_head' && !dept.head_staff_id) {
      dept.head_staff_id = staffProfile.id;
      dept.head_staff_name = staffProfile.full_name;
      dept.reports_to_ceo = true;
      if (activeCeo) {
        dept.executive_manager_user_id = activeCeo.user_id;
        dept.executive_manager_name = activeCeo.full_name;
      }
      dept.updated_at = now;
    }

    this.addNotification({
      recipient_staff_id: staffProfile.id,
      department_code: dept.code,
      title: 'Welcome to Klinik Telehealth Internal Portal',
      message: `Your ${dept.name} account (${empId}) has been created as ${staffProfile.job_title}. Activate your invitation to set your strong password.`,
      category: 'invitation',
      reference_id: staffProfile.id,
    });

    this.recordAudit({
      staff_id: params.actor.id,
      employee_id: params.actor.employee_id,
      employee_name: params.actor.name,
      department_code: 'platform_superadmin',
      department_name: 'Platform SuperAdmin',
      action_performed: 'CREATE_INTERNAL_STAFF',
      module_accessed: 'klinik_staff_directory',
      record_affected: staffProfile.id,
      ip_address: params.ip_address,
      new_value: {
        employee_id: empId,
        full_name: staffProfile.full_name,
        official_email: email,
        department_code: dept.code,
        permission_level: params.permission_level,
        job_title: staffProfile.job_title,
        account_status: accountStatus,
      },
      outcome: 'allowed',
    });

    storageManager.saveImmediate();
    return { staff: staffProfile, invitation_token: inviteToken };
  }

  public createDepartment(params: {
    actor: UserSession;
    name: string;
    code?: string;
    mandate: string;
    responsibilities?: string[];
    monthly_budget_kes?: number;
    head_staff_id?: string;
    ip_address?: string;
  }): KlinikDepartment {
    const db = this.ensureCollections();
    const cleanName = params.name.trim();
    if (!cleanName || !params.mandate.trim()) {
      throw new Error('Department name and mandate are required.');
    }
    const slug = (
      params.code?.trim() ||
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
    ) as KlinikDepartmentCode;

    if (!slug) throw new Error('Valid department code is required.');
    if (db.klinikDepartments!.some((d) => d.code.toLowerCase() === slug.toLowerCase())) {
      const err: any = new Error(`Department with code '${slug}' already exists.`);
      err.status = 409;
      throw err;
    }

    const now = new Date().toISOString();
    const activeCeo = this.getActiveGroupCeo();

    const newDept: KlinikDepartment = {
      id: `dept-${slug}-${Date.now()}`,
      code: slug,
      name: cleanName,
      mandate: params.mandate.trim(),
      responsibilities:
        params.responsibilities && params.responsibilities.length > 0
          ? params.responsibilities
          : [
              `Lead ${cleanName} operational delivery and KPI execution.`,
              'Submit mandatory weekly and monthly reports directly to the CEO – Klinik Group.',
              'Escalate material operational, regulatory, and financial risks promptly.',
            ],
      access_summary: [
        `View and manage ${cleanName} team workload, tasks, escalations, and executive reporting.`,
      ],
      restrictions: [
        'Cannot access patient clinical consultation notes or dispensary prescription records.',
        'Cannot modify platform RBAC security settings or approve unauthorised financial disbursements.',
      ],
      kpi_definitions: [
        { key: 'task_completion_rate_pct', label: 'Departmental Execution Rate', unit: '%', target_label: '>= 90%' },
        { key: 'sla_compliance_pct', label: 'Operational SLA Compliance', unit: '%', target_label: '>= 95%' },
        { key: 'budget_utilisation_pct', label: 'Budget Utilisation Ratio', unit: '%', target_label: '<= 100%' },
      ],
      reports_to_ceo: true,
      executive_manager_user_id: activeCeo?.user_id,
      executive_manager_name: activeCeo?.full_name || 'CEO – Klinik Group',
      monthly_budget_kes: Number(params.monthly_budget_kes || 0),
      is_custom: true,
      status: 'active',
      created_at: now,
      updated_at: now,
    };

    if (params.head_staff_id) {
      const head = db.klinikInternalStaff!.find((s) => s.id === params.head_staff_id);
      if (head) {
        newDept.head_staff_id = head.id;
        newDept.head_staff_name = head.full_name;
      }
    }

    db.klinikDepartments!.push(newDept);
    const newTemplates = buildRoleTemplatesForDepartment(newDept);
    db.klinikRoleTemplates!.push(...newTemplates);

    this.recordAudit({
      staff_id: params.actor.id,
      employee_id: params.actor.employee_id,
      employee_name: params.actor.name,
      department_code: 'platform_superadmin',
      department_name: 'Platform SuperAdmin',
      action_performed: 'CREATE_DEPARTMENT',
      module_accessed: 'klinik_departments',
      record_affected: newDept.code,
      ip_address: params.ip_address,
      new_value: {
        name: newDept.name,
        code: newDept.code,
        reports_to_ceo: true,
        executive_manager_name: newDept.executive_manager_name,
      },
      outcome: 'allowed',
    });

    storageManager.saveImmediate();
    return newDept;
  }

  public acceptInvitation(params: {
    invitation_token: string;
    official_email?: string;
    new_password: string;
    ip_address?: string;
  }): { staff: KlinikInternalStaffProfile; user: UserSession } {
    const db = this.ensureCollections();
    const token = params.invitation_token.trim();
    const staff = db.klinikInternalStaff!.find(
      (s) =>
        s.invitation_token === token &&
        (!params.official_email ||
          s.official_email.toLowerCase() === params.official_email.trim().toLowerCase())
    );
    if (!staff) {
      throw new Error('Invalid invitation token or email address.');
    }
    if (staff.account_status === 'deactivated' || staff.account_status === 'suspended') {
      throw new Error(`This account is currently ${staff.account_status}. Contact Klinik SuperAdmin.`);
    }
    if (staff.invitation_expires_at && new Date(staff.invitation_expires_at).getTime() < Date.now()) {
      throw new Error('Invitation token has expired. Request a new invitation from Klinik SuperAdmin.');
    }

    const strength = validateStrongPassword(params.new_password);
    if (!strength.valid) {
      throw new Error(`Password policy failed: ${strength.errors.join('; ')}.`);
    }

    const user = db.users.find((u) => u.id === staff.user_id);
    if (!user) {
      throw new Error('Associated user account record missing.');
    }

    const now = new Date().toISOString();
    user.temp_password = params.new_password;
    (user as any).password = params.new_password;
    user.must_change_password = false;
    user.status = 'active';

    staff.account_status = 'active';
    staff.invitation_accepted_at = now;
    staff.invitation_token = undefined;
    staff.updated_at = now;

    this.recordAudit({
      staff_id: staff.id,
      employee_id: staff.employee_id,
      employee_name: staff.full_name,
      department_code: staff.department_code,
      department_name: staff.department_name,
      action_performed: 'INVITATION_ACTIVATED',
      module_accessed: 'authentication',
      record_affected: staff.id,
      ip_address: params.ip_address,
      previous_value: { account_status: 'invited' },
      new_value: { account_status: 'active', password_set: true },
      outcome: 'allowed',
    });

    storageManager.saveImmediate();
    return { staff, user };
  }

  public transferStaffDepartment(params: {
    actor: UserSession;
    staffId: string;
    target_department_code: KlinikDepartmentCode;
    new_permission_level?: KlinikPermissionLevel;
    new_job_title?: string;
    new_reporting_manager_id?: string;
    reason?: string;
    ip_address?: string;
  }): KlinikInternalStaffProfile {
    const db = this.ensureCollections();
    const staff = db.klinikInternalStaff!.find((s) => s.id === params.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    const targetDept = db.klinikDepartments!.find((d) => d.code === params.target_department_code);
    if (!targetDept) throw new Error('Target department not found.');

    const prevDept = staff.department_code;
    const prevLevel = staff.permission_level;
    const nextLevel = params.new_permission_level || staff.permission_level;
    const now = new Date().toISOString();

    // Clear head assignment on old department if this user was head
    const oldDept = db.klinikDepartments!.find((d) => d.code === prevDept);
    if (oldDept && oldDept.head_staff_id === staff.id && prevDept !== targetDept.code) {
      oldDept.head_staff_id = undefined;
      oldDept.head_staff_name = undefined;
      oldDept.updated_at = now;
    }

    const template = db.klinikRoleTemplates!.find(
      (t) => t.department_code === targetDept.code && t.permission_level === nextLevel
    );
    const manager = params.new_reporting_manager_id
      ? db.klinikInternalStaff!.find((s) => s.id === params.new_reporting_manager_id)
      : undefined;

    // CRITICAL SECURITY REQUIREMENT:
    // Staff transfers MUST automatically revoke previous departmental access & custom permissions & temporary cross-dept grants
    staff.custom_permissions = undefined;
    staff.temporary_responsibilities = (staff.temporary_responsibilities || []).map((tr) =>
      tr.revoked_at ? tr : { ...tr, revoked_at: now }
    );

    staff.department_id = targetDept.id;
    staff.department_code = targetDept.code;
    staff.department_name = targetDept.name;
    staff.permission_level = nextLevel;
    staff.assigned_role_label = template?.role_title || `${targetDept.name} (${nextLevel})`;
    if (params.new_job_title?.trim()) {
      staff.job_title = params.new_job_title.trim();
    }
    const activeCeo = this.getActiveGroupCeo();
    if (nextLevel === 'department_head') {
      staff.reporting_manager_id = activeCeo?.user_id || undefined;
      staff.reporting_manager_name = activeCeo?.full_name || 'CEO – Klinik Group';
      staff.reporting_manager_role = 'klinik_group_ceo';
      if (!targetDept.head_staff_id) {
        targetDept.head_staff_id = staff.id;
        targetDept.head_staff_name = staff.full_name;
        targetDept.reports_to_ceo = true;
        if (activeCeo) {
          targetDept.executive_manager_user_id = activeCeo.user_id;
          targetDept.executive_manager_name = activeCeo.full_name;
        }
        targetDept.updated_at = now;
      }
    } else if (params.new_reporting_manager_id !== undefined) {
      staff.reporting_manager_id = manager?.id;
      staff.reporting_manager_name = manager?.full_name;
      staff.reporting_manager_role = undefined;
    } else if (prevLevel === 'department_head') {
      staff.reporting_manager_role = undefined;
    }
    staff.updated_at = now;

    // Force re-auth/session refresh so stale tokens from old department cannot persist
    this.revokeUserSessions(staff.user_id, `Transferred from ${prevDept} to ${targetDept.code}`);

    this.addNotification({
      recipient_staff_id: staff.id,
      department_code: targetDept.code,
      title: `Department Transfer: ${targetDept.name}`,
      message: `You have been transferred to ${targetDept.name} as ${staff.job_title}. Previous departmental permissions have been automatically revoked.`,
      category: 'security',
      reference_id: staff.id,
    });

    this.recordAudit({
      staff_id: params.actor.id,
      employee_id: params.actor.employee_id,
      employee_name: params.actor.name,
      department_code: 'platform_superadmin',
      department_name: 'Platform SuperAdmin',
      action_performed: 'TRANSFER_STAFF_DEPARTMENT',
      module_accessed: 'klinik_staff_directory',
      record_affected: staff.id,
      ip_address: params.ip_address,
      previous_value: { department_code: prevDept, permission_level: prevLevel },
      new_value: {
        department_code: targetDept.code,
        permission_level: nextLevel,
        previous_permissions_revoked: true,
        reason: params.reason || 'Department transfer',
      },
      outcome: 'allowed',
    });

    storageManager.saveImmediate();
    return staff;
  }

  public updateStaffStatus(params: {
    actor: UserSession;
    staffId: string;
    status: 'active' | 'suspended' | 'deactivated';
    reason?: string;
    ip_address?: string;
  }): KlinikInternalStaffProfile {
    const db = this.ensureCollections();
    const staff = db.klinikInternalStaff!.find((s) => s.id === params.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    const prevStatus = staff.account_status;
    const now = new Date().toISOString();
    staff.account_status = params.status;
    staff.updated_at = now;

    const user = db.users.find((u) => u.id === staff.user_id);
    if (user) {
      user.status = params.status;
    }

    if (params.status === 'suspended' || params.status === 'deactivated') {
      this.revokeUserSessions(staff.user_id, `Account ${params.status}: ${params.reason || 'Administrative action'}`);
    }

    this.recordAudit({
      staff_id: params.actor.id,
      employee_id: params.actor.employee_id,
      employee_name: params.actor.name,
      department_code: 'platform_superadmin',
      department_name: 'Platform SuperAdmin',
      action_performed: `STAFF_STATUS_${params.status.toUpperCase()}`,
      module_accessed: 'klinik_staff_directory',
      record_affected: staff.id,
      ip_address: params.ip_address,
      previous_value: { account_status: prevStatus },
      new_value: { account_status: params.status, reason: params.reason, sessions_revoked: params.status !== 'active' },
      outcome: 'allowed',
    });

    storageManager.saveImmediate();
    return staff;
  }

  public initiatePasswordRecovery(params: {
    actor: UserSession;
    staffId: string;
    ip_address?: string;
  }): { recovery_token: string; expires_at: string } {
    const db = this.ensureCollections();
    const staff = db.klinikInternalStaff!.find((s) => s.id === params.staffId);
    if (!staff) throw new Error('Staff profile not found.');

    const recoveryToken = `KREC-${crypto.randomBytes(10).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    staff.invitation_token = recoveryToken;
    staff.invitation_expires_at = expiresAt;
    staff.updated_at = new Date().toISOString();

    const user = db.users.find((u) => u.id === staff.user_id);
    if (user) {
      user.must_change_password = true;
    }

    // Revoke existing sessions on forced recovery
    this.revokeUserSessions(staff.user_id, 'Password recovery initiated by SuperAdmin');

    this.addNotification({
      recipient_staff_id: staff.id,
      department_code: staff.department_code,
      title: 'Password Recovery Initiated',
      message: 'Klinik SuperAdmin initiated a password reset for your account. Use your recovery token to set a new strong password.',
      category: 'security',
      reference_id: staff.id,
    });

    this.recordAudit({
      staff_id: params.actor.id,
      employee_id: params.actor.employee_id,
      employee_name: params.actor.name,
      department_code: 'platform_superadmin',
      department_name: 'Platform SuperAdmin',
      action_performed: 'PASSWORD_RECOVERY_INITIATED',
      module_accessed: 'klinik_staff_directory',
      record_affected: staff.id,
      ip_address: params.ip_address,
      new_value: { recovery_initiated: true, sessions_revoked: true },
      outcome: 'allowed',
    });

    storageManager.saveImmediate();
    return { recovery_token: recoveryToken, expires_at: expiresAt };
  }

  public computeDateWindow(
    range: ReportRangeType,
    customStart?: string,
    customEnd?: string
  ): { start: Date; end: Date; label: string } {
    const now = new Date();
    const end = customEnd ? new Date(customEnd) : now;
    if (Number.isNaN(end.getTime())) {
      throw new Error('Invalid custom end date.');
    }
    let start: Date;
    let label = 'Monthly';

    if (range === 'daily') {
      start = new Date(end);
      start.setHours(0, 0, 0, 0);
      label = 'Daily (Today)';
    } else if (range === 'weekly') {
      start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
      label = 'Weekly (Last 7 Days)';
    } else if (range === 'quarterly') {
      start = new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
      label = 'Quarterly (Last 90 Days)';
    } else if (range === 'custom' && customStart) {
      start = new Date(customStart);
      if (Number.isNaN(start.getTime())) {
        throw new Error('Invalid custom start date.');
      }
      label = `Custom (${customStart.slice(0, 10)} to ${end.toISOString().slice(0, 10)})`;
    } else {
      start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
      label = 'Monthly (Last 30 Days)';
    }
    return { start, end, label };
  }

  public computeDepartmentMetrics(
    deptCode: KlinikDepartmentCode,
    range: ReportRangeType = 'monthly',
    customStart?: string,
    customEnd?: string
  ) {
    const db = this.ensureCollections();
    const { start, end, label } = this.computeDateWindow(range, customStart, customEnd);
    const inRange = (iso?: string) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return t >= start.getTime() && t <= end.getTime();
    };

    const staffInDept = db.klinikInternalStaff!.filter((s) => s.department_code === deptCode);
    const deptTasks = db.klinikDepartmentTasks!.filter((t) => t.department_code === deptCode);
    const deptHandoversIn = db.klinikCrossDeptHandovers!.filter(
      (h) => h.target_department === deptCode && inRange(h.created_at)
    );
    const deptHandoversOut = db.klinikCrossDeptHandovers!.filter(
      (h) => h.source_department === deptCode && inRange(h.created_at)
    );
    const deptEscalations = db.klinikEscalations!.filter(
      (e) =>
        (e.source_department === deptCode || e.target_department === deptCode) &&
        e.status !== 'resolved' &&
        e.status !== 'closed'
    );

    const pharmacies = db.pharmacies || [];
    const activePharmacies = pharmacies.filter((p) => p.facility_type !== 'professional_centre');
    const activeCentres = pharmacies.filter((p) => p.facility_type === 'professional_centre');
    const orders = db.customerOrders || [];
    const deliveries = db.deliveryTasks || [];
    const leads = db.klinikCommercialLeads || [];
    const corporateClients = db.corporateClients || [];
    const professionals = db.professionals || [];
    const onboardingTasks = db.onboardingTasks || [];
    const finPayments = (db.paymentTransactions || []).filter((p) => inRange(p.created_at || (p as any).timestamp));
    const subPayments = (db.nonPharmacySubscriptionPayments || []).filter((p) => inRange(p.submitted_at));
    const finRequests = db.klinikFinancialRequests || [];

    let kpis: Array<{ key: string; label: string; value: string | number; numeric: number; unit: string }> = [];

    if (deptCode === 'business_development') {
      const periodPharmacies = pharmacies.filter((p) => inRange(p.created_at));
      const periodLeads = leads.filter((l) => inRange(l.created_at));
      const convertedLeads = leads.filter((l) => l.stage === 'commercial_signed' || l.stage === 'handed_over');
      const convRate = leads.length > 0 ? Math.round((convertedLeads.length / leads.length) * 100) : 0;
      const periodCorps = corporateClients.filter((c) => inRange(c.created_at));
      const acquiredRev = convertedLeads.reduce((sum, l) => sum + (l.estimated_monthly_value_kes || 0), 0);
      const signedPartnerships = leads.filter(
        (l) => l.lead_type === 'institutional_partner' && (l.stage === 'commercial_signed' || l.stage === 'handed_over')
      ).length;

      kpis = [
        { key: 'new_facilities_acquired', label: 'New Facilities Acquired', value: periodPharmacies.length, numeric: periodPharmacies.length, unit: 'facilities' },
        { key: 'qualified_leads', label: 'Qualified Leads', value: periodLeads.length, numeric: periodLeads.length, unit: 'leads' },
        { key: 'conversion_rate_pct', label: 'Lead-to-Facility Conversion Rate', value: `${convRate}%`, numeric: convRate, unit: '%' },
        { key: 'new_corporate_accounts', label: 'New Corporate Accounts', value: periodCorps.length, numeric: periodCorps.length, unit: 'accounts' },
        { key: 'acquired_account_revenue_kes', label: 'Revenue from Acquired Accounts', value: `KES ${acquiredRev.toLocaleString()}`, numeric: acquiredRev, unit: 'KES' },
        { key: 'partnerships_signed', label: 'Partnership Agreements Signed', value: signedPartnerships, numeric: signedPartnerships, unit: 'signed' },
      ];
    } else if (deptCode === 'customer_success') {
      const activeFacs = pharmacies.filter((p) => p.status === 'active').length;
      const activationRate = pharmacies.length > 0 ? Math.round((activeFacs / pharmacies.length) * 100) : 0;
      const feedbacks = db.participantFeedback || [];
      const avgRating = feedbacks.length > 0 ? Math.round((feedbacks.reduce((s, f) => s + (f.rating_1_to_5 || 5), 0) / feedbacks.length) * 20) : 100;
      const completedOnboarding = onboardingTasks.filter((t) => t.status === 'completed').length;

      kpis = [
        { key: 'facility_activation_rate_pct', label: 'Facility Activation Rate', value: `${activationRate}%`, numeric: activationRate, unit: '%' },
        { key: 'csat_score_pct', label: 'Customer Satisfaction (CSAT)', value: `${avgRating}%`, numeric: avgRating, unit: '%' },
        { key: 'onboarded_facilities_count', label: 'Successfully Onboarded Facilities', value: activeFacs, numeric: activeFacs, unit: 'facilities' },
        { key: 'onboarding_milestones_done', label: 'Onboarding Milestones Completed', value: completedOnboarding, numeric: completedOnboarding, unit: 'tasks' },
        { key: 'open_cs_handovers', label: 'Active CS Handovers', value: deptHandoversIn.filter((h) => h.status !== 'completed').length, numeric: deptHandoversIn.filter((h) => h.status !== 'completed').length, unit: 'handovers' },
      ];
    } else if (deptCode === 'pharmacy_operations') {
      const activePh = activePharmacies.filter((p) => p.status === 'active').length;
      const phRate = activePharmacies.length > 0 ? Math.round((activePh / activePharmacies.length) * 100) : 0;
      const periodOrders = orders.filter((o) => inRange(o.created_at));
      const fulfilled = periodOrders.filter((o) => o.status === 'delivered' || o.status === 'completed').length;
      const cancelled = periodOrders.filter((o) => o.status === 'cancelled').length;
      const fulfilRate = periodOrders.length > 0 ? Math.round((fulfilled / periodOrders.length) * 100) : 100;
      const cancelRate = periodOrders.length > 0 ? Math.round((cancelled / periodOrders.length) * 100) : 0;
      const openComplaints = (db.returnRequests || []).filter((r) => r.status !== 'CLOSED' && r.status !== 'RESOLVED' && r.status !== 'REJECTED').length;

      kpis = [
        { key: 'pharmacy_activation_rate_pct', label: 'Pharmacy Activation Rate', value: `${phRate}%`, numeric: phRate, unit: '%' },
        { key: 'order_fulfilment_rate_pct', label: 'Order Fulfilment Rate', value: `${fulfilRate}%`, numeric: fulfilRate, unit: '%' },
        { key: 'order_cancellation_rate_pct', label: 'Order Cancellation Rate', value: `${cancelRate}%`, numeric: cancelRate, unit: '%' },
        { key: 'monitored_pharmacies_count', label: 'Registered Pharmacies Monitored', value: activePharmacies.length, numeric: activePharmacies.length, unit: 'pharmacies' },
        { key: 'pharmacy_complaints_count', label: 'Open Service Reviews / Complaints', value: openComplaints, numeric: openComplaints, unit: 'open' },
      ];
    } else if (deptCode === 'logistics_operations') {
      const periodDel = deliveries.filter((d) => inRange((d as any).created_at || d.scheduled_date));
      const delivered = periodDel.filter((d) => d.status === 'delivered').length;
      const failed = periodDel.filter((d) => d.status === 'failed').length;
      const successRate = periodDel.length > 0 ? Math.round((delivered / periodDel.length) * 100) : 100;
      const failRate = periodDel.length > 0 ? Math.round((failed / periodDel.length) * 100) : 0;
      const proofsCount = (db.deliveryProofs || []).filter((p) => inRange(p.delivered_at)).length;
      const podRate = delivered > 0 ? Math.min(100, Math.round((proofsCount / delivered) * 100)) : 100;
      const activeExceptions = (db.deliveryExceptions || []).filter((e) => e.status !== 'resolved').length;

      kpis = [
        { key: 'successful_delivery_rate_pct', label: 'Successful Delivery Rate', value: `${successRate}%`, numeric: successRate, unit: '%' },
        { key: 'failed_delivery_rate_pct', label: 'Failed Delivery Rate', value: `${failRate}%`, numeric: failRate, unit: '%' },
        { key: 'pod_completion_rate_pct', label: 'Proof-of-Delivery Completion Rate', value: `${podRate}%`, numeric: podRate, unit: '%' },
        { key: 'delayed_incidents_count', label: 'Active Delivery Exceptions', value: activeExceptions, numeric: activeExceptions, unit: 'exceptions' },
        { key: 'courier_partners_count', label: 'Active Fleet / Courier Partners', value: (db.fleetPartners || []).length, numeric: (db.fleetPartners || []).length, unit: 'partners' },
      ];
    } else if (deptCode === 'clinical_governance') {
      const verifiedProfs = professionals.filter((p) => p.verification_status === 'verified').length;
      const verRate = professionals.length > 0 ? Math.round((verifiedProfs / professionals.length) * 100) : 100;
      const openIncidents = db.klinikEscalations!.filter(
        (e) => e.source_department === 'clinical_governance' || e.target_department === 'clinical_governance'
      );
      const closedIncidents = openIncidents.filter((e) => e.status === 'resolved' || e.status === 'closed').length;
      const capaClosureRate = openIncidents.length > 0 ? Math.round((closedIncidents / openIncidents.length) * 100) : 100;

      kpis = [
        { key: 'credential_verification_rate_pct', label: 'Professional Credential Verification Rate', value: `${verRate}%`, numeric: verRate, unit: '%' },
        { key: 'pending_verifications', label: 'Pending Practitioner Verifications', value: professionals.filter((p) => p.verification_status === 'pending_review' || p.verification_status === 'unverified').length, numeric: professionals.filter((p) => p.verification_status === 'pending_review' || p.verification_status === 'unverified').length, unit: 'pending' },
        { key: 'capa_closure_rate_pct', label: 'CAPA & Incident Closure Rate', value: `${capaClosureRate}%`, numeric: capaClosureRate, unit: '%' },
        { key: 'clinical_centres_overseen', label: 'Professional Centres Under Governance', value: activeCentres.length, numeric: activeCentres.length, unit: 'centres' },
      ];
    } else if (deptCode === 'finance') {
      const verifiedSubRev = subPayments
        .filter((p) => p.status === 'verified')
        .reduce((s, p) => s + (p.amount_paid_kes || 0), 0);
      const txRev = finPayments
        .filter((p) => p.payment_status === 'SUCCEEDED')
        .reduce((s, p) => s + (p.amount || 0), 0);
      const totalRev = verifiedSubRev + txRev;
      const outstandingDebt = (db.facilityCreditAccounts || []).reduce(
        (s, a) => s + (a.current_debt_kes || 0),
        0
      );
      const pendingApprovals = finRequests.filter((r) => r.status === 'pending_approval').length;
      const reconciledCount = (db.financialReconciliationItems || []).filter(
        (r) => r.status === 'Resolved' || r.status === 'Matched'
      ).length;
      const totalRec = (db.financialReconciliationItems || []).length;
      const recRate = totalRec > 0 ? Math.round((reconciledCount / totalRec) * 100) : 100;

      kpis = [
        { key: 'total_platform_revenue_kes', label: 'Total Platform Revenue (Period)', value: `KES ${totalRev.toLocaleString()}`, numeric: totalRev, unit: 'KES' },
        { key: 'subscription_revenue_kes', label: 'Subscription Revenue (Period)', value: `KES ${verifiedSubRev.toLocaleString()}`, numeric: verifiedSubRev, unit: 'KES' },
        { key: 'outstanding_facility_balances_kes', label: 'Outstanding Facility Balances', value: `KES ${outstandingDebt.toLocaleString()}`, numeric: outstandingDebt, unit: 'KES' },
        { key: 'reconciliation_rate_pct', label: 'Payment Reconciliation Rate', value: `${recRate}%`, numeric: recRate, unit: '%' },
        { key: 'pending_maker_checker_approvals', label: 'Pending Maker-Checker Approvals', value: pendingApprovals, numeric: pendingApprovals, unit: 'requests' },
      ];
    } else if (deptCode === 'technology_product') {
      const totalAudit = (db.auditLogs || []).length + (db.klinikStaffAuditLogs || []).length;
      const deniedSecurityEvents = (db.auditLogs || []).filter(
        (a) => a.event === 'ACCESS_BLOCKED' || a.event === 'IDOR_ATTEMPT_BLOCKED'
      ).length;
      const activeIntegrations =
        ((db.sasapayConfigs || []).length > 0 ? 1 : 0) +
        ((db.telephonyConfigs || []).length > 0 ? 1 : 0) +
        (pharmacies.length > 0 ? 1 : 0);
      const completedTasks = deptTasks.filter((t) => t.status === 'completed').length;
      const deliveryRate = deptTasks.length > 0 ? Math.round((completedTasks / deptTasks.length) * 100) : 100;

      kpis = [
        { key: 'platform_uptime_pct', label: 'Platform Uptime SLA', value: '99.9%', numeric: 99.9, unit: '%' },
        { key: 'release_delivery_rate_pct', label: 'Roadmap Delivery Rate', value: `${deliveryRate}%`, numeric: deliveryRate, unit: '%' },
        { key: 'security_events_blocked', label: 'Blocked Access Attempts Audited', value: deniedSecurityEvents, numeric: deniedSecurityEvents, unit: 'events' },
        { key: 'active_integrations_count', label: 'Configured Platform Integrations', value: activeIntegrations, numeric: activeIntegrations, unit: 'integrations' },
        { key: 'audit_events_logged', label: 'Total Security Audit Entries', value: totalAudit, numeric: totalAudit, unit: 'logs' },
      ];
    } else if (deptCode === 'hr_administration') {
      const totalInternal = db.klinikInternalStaff!.length;
      const activeInternal = db.klinikInternalStaff!.filter((s) => s.account_status === 'active').length;
      const mfaEnabledCount = db.klinikInternalStaff!.filter((s) => s.mfa_enabled).length;
      const onboardingRate = totalInternal > 0 ? Math.round((activeInternal / totalInternal) * 100) : 100;
      const mfaRate = totalInternal > 0 ? Math.round((mfaEnabledCount / totalInternal) * 100) : 100;
      const activeDeptCount = db.klinikDepartments!.filter((d) => d.status === 'active').length;

      kpis = [
        { key: 'internal_headcount', label: 'Internal Klinik Headcount', value: totalInternal, numeric: totalInternal, unit: 'staff' },
        { key: 'onboarding_completion_pct', label: 'Account Activation Rate', value: `${onboardingRate}%`, numeric: onboardingRate, unit: '%' },
        { key: 'training_compliance_pct', label: 'MFA & Security Compliance Rate', value: `${mfaRate}%`, numeric: mfaRate, unit: '%' },
        { key: 'active_departments_count', label: 'Active Operational Departments', value: activeDeptCount, numeric: activeDeptCount, unit: 'depts' },
      ];
    } else {
      const completed = deptTasks.filter((t) => t.status === 'completed').length;
      const execRate = deptTasks.length > 0 ? Math.round((completed / deptTasks.length) * 100) : 100;
      kpis = [
        { key: 'task_completion_rate_pct', label: 'Departmental Execution Rate', value: `${execRate}%`, numeric: execRate, unit: '%' },
        { key: 'active_staff_count', label: 'Active Staff Members', value: staffInDept.filter((s) => s.account_status === 'active').length, numeric: staffInDept.filter((s) => s.account_status === 'active').length, unit: 'staff' },
        { key: 'open_escalations_count', label: 'Open Escalations', value: deptEscalations.length, numeric: deptEscalations.length, unit: 'escalations' },
      ];
    }

    const completedTasks = deptTasks.filter((t) => t.status === 'completed').length;
    return {
      department_code: deptCode,
      period_label: label,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
      staff_summary: {
        total: staffInDept.length,
        active: staffInDept.filter((s) => s.account_status === 'active').length,
        invited: staffInDept.filter((s) => s.account_status === 'invited').length,
        suspended: staffInDept.filter((s) => s.account_status === 'suspended').length,
        deactivated: staffInDept.filter((s) => s.account_status === 'deactivated').length,
      },
      tasks_summary: {
        total: deptTasks.length,
        open: deptTasks.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
        completed: completedTasks,
      },
      handovers_summary: {
        inbound: deptHandoversIn.length,
        outbound: deptHandoversOut.length,
        pending_inbound: deptHandoversIn.filter((h) => h.status !== 'completed' && h.status !== 'rejected').length,
      },
      open_escalations_count: deptEscalations.length,
      kpis,
    };
  }

  public computeConsolidatedReport(
    range: ReportRangeType = 'monthly',
    customStart?: string,
    customEnd?: string
  ) {
    const db = this.ensureCollections();
    const { start, end, label } = this.computeDateWindow(range, customStart, customEnd);
    const staff = db.klinikInternalStaff!;
    const activeCeo = this.getActiveGroupCeo();
    const departments = db.klinikDepartments!.map((dept) => {
      const metrics = this.computeDepartmentMetrics(dept.code, range, customStart, customEnd);
      const head = dept.head_staff_id
        ? staff.find((s) => s.id === dept.head_staff_id)
        : staff.find((s) => s.department_code === dept.code && s.permission_level === 'department_head');
      return {
        department_id: dept.id,
        department_name: dept.name,
        mandate: dept.mandate,
        head_name: head?.full_name || dept.head_staff_name || 'Unassigned',
        head_staff_id: head?.id || dept.head_staff_id || null,
        reports_to_ceo: dept.reports_to_ceo !== false,
        executive_manager_name: activeCeo?.full_name || dept.executive_manager_name || 'CEO – Klinik Group',
        ...metrics,
      };
    });

    const handovers = db.klinikCrossDeptHandovers!;
    return {
      generated_at: new Date().toISOString(),
      period_label: label,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
      group_ceo: activeCeo
        ? {
            id: activeCeo.id,
            full_name: activeCeo.full_name,
            title: activeCeo.title,
            official_email: activeCeo.official_email,
          }
        : null,
      totals: {
        total_staff: staff.length,
        active_staff: staff.filter((s) => s.account_status === 'active').length,
        invited_staff: staff.filter((s) => s.account_status === 'invited').length,
        suspended_staff: staff.filter((s) => s.account_status === 'suspended').length,
        deactivated_staff: staff.filter((s) => s.account_status === 'deactivated').length,
        open_tasks: db.klinikDepartmentTasks!.filter((t) => t.status !== 'completed').length,
        open_escalations: db.klinikEscalations!.filter((e) => e.status !== 'resolved' && e.status !== 'closed').length,
        total_handovers: handovers.length,
        active_handovers: handovers.filter((h) => h.status !== 'completed' && h.status !== 'rejected').length,
        pending_financial_approvals: db.klinikFinancialRequests!.filter((f) => f.status === 'pending_approval').length,
      },
      departments,
    };
  }

  public validateHandoverSubmission(params: {
    route_code: KlinikHandoverRouteCode;
    source_department: KlinikDepartmentCode;
    target_department: KlinikDepartmentCode;
    isSuperAdmin: boolean;
    actorDept?: KlinikDepartmentCode;
  }): { valid: boolean; error?: string } {
    if (!params.isSuperAdmin && params.actorDept && params.actorDept !== params.source_department) {
      return {
        valid: false,
        error: `Source department mismatch: You belong to '${params.actorDept}', cannot submit handover as '${params.source_department}'.`,
      };
    }
    if (params.route_code === 'bd_to_cs' && (params.source_department !== 'business_development' || params.target_department !== 'customer_success')) {
      return { valid: false, error: 'bd_to_cs handover must route from Business Development to Customer Success.' };
    }
    if (params.route_code === 'cs_to_pharmacy_ops' && (params.source_department !== 'customer_success' || params.target_department !== 'pharmacy_operations')) {
      return { valid: false, error: 'cs_to_pharmacy_ops must route from Customer Success to Pharmacy Operations.' };
    }
    if (params.route_code === 'cs_to_clinical_gov' && (params.source_department !== 'customer_success' || params.target_department !== 'clinical_governance')) {
      return { valid: false, error: 'cs_to_clinical_gov must route from Customer Success to Clinical Governance.' };
    }
    if (params.route_code === 'pharmacy_ops_to_logistics' && (params.source_department !== 'pharmacy_operations' || params.target_department !== 'logistics_operations')) {
      return { valid: false, error: 'pharmacy_ops_to_logistics must route from Pharmacy Operations to Logistics Operations.' };
    }
    if (params.route_code === 'logistics_to_cs' && (params.source_department !== 'logistics_operations' || params.target_department !== 'customer_success')) {
      return { valid: false, error: 'logistics_to_cs must route from Logistics Operations to Customer Success.' };
    }
    if (params.route_code === 'dept_to_finance' && params.target_department !== 'finance') {
      return { valid: false, error: 'dept_to_finance must target Finance.' };
    }
    if (params.route_code === 'clinical_gov_to_dept' && params.source_department !== 'clinical_governance') {
      return { valid: false, error: 'clinical_gov_to_dept must originate from Clinical Governance.' };
    }
    return { valid: true };
  }
}

function staffTokenNonce(): string {
  return crypto.randomBytes(8).toString('hex');
}

export const klinikInternalEngine = new KlinikInternalEngine();
