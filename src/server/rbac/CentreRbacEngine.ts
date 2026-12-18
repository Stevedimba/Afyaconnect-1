import crypto from 'crypto';
import {
  CentreDepartment,
  CentrePatientRegistration,
  CentrePermissionCategory,
  CentrePermissionEntry,
  CentreRbacAuditLog,
  CentreRoleCode,
  CentreRoleDefinition,
  ClinicalBreakGlassGrant,
  ConsultationAppointment,
  FacilityCategoryType,
  FacilityUserAssignment,
  PermissionAction,
  PharmacyTenant,
  PractitionerSubtype,
  RecordScope,
  ResolvedCentreRbacContext,
  Role,
  UserSession,
} from '../../types/index.ts';
import {
  CENTRE_ROLE_CODE_SET,
  CLINICAL_SENSITIVE_CATEGORIES,
  DEFAULT_CENTRE_ROLE_DEFINITIONS,
} from '../../data/defaultCentreRbac.ts';
import { DEFAULT_PROFESSIONAL_CATEGORIES } from '../../data/defaultFacilityConfig.ts';
import { DatabaseState, storageManager } from '../storage.ts';

export const PHARMACY_ONLY_ROLES: Role[] = ['pharmacist', 'pharmTech', 'assistant'];
export const K_ANONYMITY_THRESHOLD = 5;

export type RbacDbState = DatabaseState &
  Required<
    Pick<
      DatabaseState,
      | 'pharmacies'
      | 'users'
      | 'auditLogs'
      | 'inAppNotifications'
      | 'professionals'
      | 'consultationAppointments'
      | 'consultationSessions'
      | 'consultationMessages'
      | 'corporateClients'
      | 'corporateMembers'
      | 'corporateTransactions'
      | 'centreRoleDefinitions'
      | 'centreDepartments'
      | 'facilityUserAssignments'
      | 'sensitiveRoleChangeRequests'
      | 'clinicalBreakGlassGrants'
      | 'centrePatientRegistrations'
      | 'centreClinicalRecords'
      | 'centrePrescriptions'
      | 'centreLabRequests'
      | 'centreCounsellingRecords'
      | 'corporateWellnessPackages'
      | 'centreRbacAuditLogs'
    >
  >;

export function getNormalizedFacilityType(facility?: PharmacyTenant | null): FacilityCategoryType {
  if (!facility) return 'PHARMACY';
  const raw = String(facility.facility_type || 'pharmacy').toUpperCase();
  return raw === 'PROFESSIONAL_CENTRE' ? 'PROFESSIONAL_CENTRE' : 'PHARMACY';
}

export function isProfessionalCentreFacility(facility?: PharmacyTenant | null): boolean {
  return getNormalizedFacilityType(facility) === 'PROFESSIONAL_CENTRE';
}

export function mapRoleToCentreRoleCode(role: Role): CentreRoleCode | null {
  if (role === 'admin') return 'centre_admin';
  if (CENTRE_ROLE_CODE_SET.has(role as CentreRoleCode)) return role as CentreRoleCode;
  return null;
}

class CentreRbacEngine {
  private migrated = false;

  public ensureRbacCollections(): RbacDbState {
    const db = storageManager.getState();
    if (!db.pharmacies) db.pharmacies = [];
    if (!db.users) db.users = [];
    if (!db.auditLogs) db.auditLogs = [];
    if (!db.inAppNotifications) db.inAppNotifications = [];
    if (!db.professionals) db.professionals = [];
    if (!db.consultationAppointments) db.consultationAppointments = [];
    if (!db.consultationSessions) db.consultationSessions = [];
    if (!db.consultationMessages) db.consultationMessages = [];
    if (!db.corporateClients) db.corporateClients = [];
    if (!db.corporateMembers) db.corporateMembers = [];
    if (!db.corporateTransactions) db.corporateTransactions = [];
    if (!db.centreRoleDefinitions || db.centreRoleDefinitions.length === 0) {
      db.centreRoleDefinitions = JSON.parse(JSON.stringify(DEFAULT_CENTRE_ROLE_DEFINITIONS));
    }
    if (!db.centreDepartments) db.centreDepartments = [];
    if (!db.facilityUserAssignments) db.facilityUserAssignments = [];
    if (!db.sensitiveRoleChangeRequests) db.sensitiveRoleChangeRequests = [];
    if (!db.clinicalBreakGlassGrants) db.clinicalBreakGlassGrants = [];
    if (!db.centrePatientRegistrations) db.centrePatientRegistrations = [];
    if (!db.centreClinicalRecords) db.centreClinicalRecords = [];
    if (!db.centrePrescriptions) db.centrePrescriptions = [];
    if (!db.centreLabRequests) db.centreLabRequests = [];
    if (!db.centreCounsellingRecords) db.centreCounsellingRecords = [];
    if (!db.corporateWellnessPackages) db.corporateWellnessPackages = [];
    if (!db.centreRbacAuditLogs) db.centreRbacAuditLogs = [];

    if (!this.migrated) {
      this.migrated = true;
      this.migrateExistingData(db as RbacDbState);
    }
    return db as RbacDbState;
  }

  /**
   * Idempotent migration backfill:
   * Preserves all existing Pharmacy & Professional Centre users by creating explicit FacilityUserAssignment
   * records when missing, without altering existing Pharmacy permissions or roles.
   */
  public migrateExistingData(dbInput?: RbacDbState): { assignments_created: number } {
    const db = dbInput || (storageManager.getState() as RbacDbState);
    let created = 0;
    const now = new Date().toISOString();
        for (const a of db.facilityUserAssignments || []) {
            if (!a.role_code || a.role_code === 'centre_admin') continue;
      const usr = (db.users || []).find((x) => x.id === a.user_id);
            console.log('[RBAC sync]', a.user_id, usr?.email, usr?.role);
            if (usr && ['admin','centre_admin'].includes(usr.role)) { usr.role = a.role_code as Role; created += 1; }
    }

    for (const u of db.users || []) {
      if (!u.pharmacy_id || ['klinik_platform', 'all', 'customer_portal'].includes(u.pharmacy_id)) continue;
      if (['superadmin', 'patient', 'courier', 'finance_officer', 'corporate_admin'].includes(u.role)) continue;

      const fac = db.pharmacies.find((p) => p.id === u.pharmacy_id);
      if (!fac) continue;
      const facType = getNormalizedFacilityType(fac);

      const exists = db.facilityUserAssignments.some(
        (a) => a.user_id === u.id && a.facility_id === fac.id
      );
      if (!exists) {
        const linkedProf = db.professionals.find((p) => p.user_id === u.id && p.facility_id === fac.id);
        db.facilityUserAssignments.push({
          id: `fua-mig-${u.id}-${fac.id}`,
          user_id: u.id,
          facility_id: fac.id,
          facility_type: facType,
          role_code: linkedProf ? 'professional' : (mapRoleToCentreRoleCode(u.role) ?? u.role),
          practitioner_subtype:
            u.practitioner_subtype ||
            (linkedProf?.category_name as PractitionerSubtype | undefined),
          department_ids: u.department_ids || [],
          branch_ids: u.branch_ids || (linkedProf?.branch_id ? [linkedProf.branch_id] : []),
          assigned_corporate_client_ids: u.assigned_corporate_client_ids || [],
          status: u.status || 'active',
          assigned_by_id: 'system-migration',
          assigned_by_name: 'AfyaConnect RBAC Migration',
          created_at: u.created_at || now,
          updated_at: now,
        });
        created += 1;
                if (linkedProf && ['admin', 'centre_admin'].includes(u.role)) {
          u.role = 'professional' as Role;
        }
      }
       else {
        const existing = db.facilityUserAssignments.find(
          (a) => a.user_id === u.id && a.facility_id === fac.id
        );
        if (existing && !CENTRE_ROLE_CODE_SET.has(existing.role_code as CentreRoleCode)) {
          const linkedProf = db.professionals.find((p) => p.user_id === u.id && p.facility_id === fac.id);
          existing.role_code = linkedProf ? 'professional' : (mapRoleToCentreRoleCode(u.role) ?? existing.role_code);
          existing.updated_at = now;
          created += 1;
                    if (linkedProf && ['admin', 'centre_admin'].includes(u.role)) {
            u.role = 'professional' as Role;
          }
        }
                 if (existing && existing.role_code === 'professional' && u.role === 'admin') {
          u.role = 'professional' as Role;
          created += 1;
        }
      }
    }

    const intakeRole = (db.centreRoleDefinitions || []).find((r) => r.role_code === 'intake_officer');
    if (intakeRole && !intakeRole.updated_by) {
      const prPerm = intakeRole.default_permissions.find((p) => p.category === 'patient_records');
      if (prPerm && !prPerm.actions.includes('UPDATE')) {
        prPerm.actions.push('UPDATE');
        created += 1;
      }
    }

    // Backfill newly introduced role templates (e.g. intake_counsellor, clinical_counselling_manager)
    for (const defRole of DEFAULT_CENTRE_ROLE_DEFINITIONS) {
      if (!(db.centreRoleDefinitions || []).some((r) => r.role_code === defRole.role_code)) {
        db.centreRoleDefinitions.push(JSON.parse(JSON.stringify(defRole)));
        created += 1;
      }
    }

    // Backfill newly introduced granular practitioner categories into persisted role templates
    // and ensure 'professional' never retains broad 'practitioner_management' UPDATE permission.
    for (const storedRole of db.centreRoleDefinitions || []) {
      const defaultRole = DEFAULT_CENTRE_ROLE_DEFINITIONS.find((d) => d.role_code === storedRole.role_code);
      if (!defaultRole) continue;
      for (const reqCat of ['credential_upload', 'credential_review', 'availability_update', 'clinical_triage'] as const) {
        const defaultPerm = defaultRole.default_permissions.find((p) => p.category === reqCat);
        const hasPerm = storedRole.default_permissions.some((p) => p.category === reqCat);
        if (defaultPerm && !hasPerm) {
          storedRole.default_permissions.push({ ...defaultPerm, actions: [...defaultPerm.actions] });
          created += 1;
        }
      }
      // Strictly strip clinical_triage from non-clinical receptionist & admin roles if accidentally present
      if (['receptionist', 'centre_admin', 'centre_owner', 'centre_finance_officer', 'customer_care_officer', 'corporate_account_manager', 'reports_compliance_officer'].includes(storedRole.role_code)) {
        const beforeTriageLen = storedRole.default_permissions.length;
        storedRole.default_permissions = storedRole.default_permissions.filter(
          (p) => p.category !== 'clinical_triage'
        );
        if (storedRole.default_permissions.length !== beforeTriageLen) {
          created += 1;
        }
      }
      if (storedRole.role_code === 'centre_owner') {
        const patPerm = storedRole.default_permissions.find((p) => p.category === 'patient_registration');
        if (patPerm) {
          for (const act of ['CREATE', 'READ', 'UPDATE'] as const) {
            if (!patPerm.actions.includes(act)) {
              patPerm.actions.push(act);
              created += 1;
            }
          }
        }
      }
      if (storedRole.role_code === 'professional') {
        const beforeLen = storedRole.default_permissions.length;
        storedRole.default_permissions = storedRole.default_permissions.filter(
          (p) => p.category !== 'practitioner_management'
        );
        if (storedRole.default_permissions.length !== beforeLen) {
          created += 1;
        }
      }
    }

    // Backfill Nurse category into professionalCategories if missing
    if (Array.isArray(db.professionalCategories)) {
      const nurseDef = DEFAULT_PROFESSIONAL_CATEGORIES.find((c) => c.slug === 'nurse');
      if (nurseDef && !db.professionalCategories.some((c) => c.slug === 'nurse')) {
        db.professionalCategories.push(JSON.parse(JSON.stringify(nurseDef)));
        created += 1;
      }
    }

    if (created > 0) {
      storageManager.saveImmediate();
    }
    return { assignments_created: created };
  }

  public getRoleDefinitions(): CentreRoleDefinition[] {
    const db = this.ensureRbacCollections();
    return db.centreRoleDefinitions;
  }

  public getRoleDefinition(roleCode: CentreRoleCode): CentreRoleDefinition | undefined {
    const db = this.ensureRbacCollections();
    return db.centreRoleDefinitions.find((r) => r.role_code === roleCode);
  }

  public getActiveBreakGlassGrants(userId: string, facilityId: string): ClinicalBreakGlassGrant[] {
    const db = this.ensureRbacCollections();
    const nowMs = Date.now();
    return db.clinicalBreakGlassGrants.filter(
      (g) =>
        g.facility_id === facilityId &&
        g.user_id === userId &&
        !g.revoked_at &&
        new Date(g.expires_at).getTime() > nowMs
    );
  }

  public hasActiveBreakGlassFor(
    userId: string,
    facilityId: string,
    target?: { patient_id?: string; appointment_id?: string }
  ): ClinicalBreakGlassGrant | undefined {
    const active = this.getActiveBreakGlassGrants(userId, facilityId);
    if (active.length === 0) return undefined;
    if (!target?.patient_id && !target?.appointment_id) return active[0];
    return active.find(
      (g) =>
        (target.patient_id && g.patient_id === target.patient_id) ||
        (target.appointment_id && g.appointment_id === target.appointment_id) ||
        (!g.patient_id && !g.appointment_id)
    );
  }

  public getUserFacilityAssignments(userId: string): FacilityUserAssignment[] {
    const db = this.ensureRbacCollections();
    return db.facilityUserAssignments.filter((a) => a.user_id === userId);
  }

  public upsertAssignment(params: {
    user_id: string;
    facility_id: string;
    role_code: Role;
    practitioner_subtype?: PractitionerSubtype;
    department_ids?: string[];
    branch_ids?: string[];
    assigned_corporate_client_ids?: string[];
    custom_permission_overrides?: CentrePermissionEntry[];
    status?: 'active' | 'suspended' | 'deactivated';
    actor: UserSession;
  }): FacilityUserAssignment {
    const db = this.ensureRbacCollections();
    const fac = db.pharmacies.find((p) => p.id === params.facility_id);
    if (!fac) throw new Error('Target facility not found.');
    const facType = getNormalizedFacilityType(fac);
    const now = new Date().toISOString();

    let assignment = db.facilityUserAssignments.find(
      (a) => a.user_id === params.user_id && a.facility_id === params.facility_id
    );

    if (assignment) {
      assignment.facility_type = facType;
      assignment.role_code = params.role_code;
      if (params.practitioner_subtype !== undefined) assignment.practitioner_subtype = params.practitioner_subtype;
      if (params.department_ids !== undefined) assignment.department_ids = params.department_ids;
      if (params.branch_ids !== undefined) assignment.branch_ids = params.branch_ids;
      if (params.assigned_corporate_client_ids !== undefined) {
        assignment.assigned_corporate_client_ids = params.assigned_corporate_client_ids;
      }
      if (params.custom_permission_overrides !== undefined) {
        assignment.custom_permission_overrides = params.custom_permission_overrides;
      }
      if (params.status !== undefined) assignment.status = params.status;
      assignment.updated_at = now;
    } else {
      assignment = {
        id: `fua-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        user_id: params.user_id,
        facility_id: params.facility_id,
        facility_type: facType,
        role_code: params.role_code,
        practitioner_subtype: params.practitioner_subtype,
        department_ids: params.department_ids || [],
        branch_ids: params.branch_ids || [],
        assigned_corporate_client_ids: params.assigned_corporate_client_ids || [],
        custom_permission_overrides: params.custom_permission_overrides,
        status: params.status || 'active',
        assigned_by_id: params.actor.id,
        assigned_by_name: params.actor.name,
        created_at: now,
        updated_at: now,
      };
      db.facilityUserAssignments.push(assignment);
    }

    storageManager.saveImmediate();
    return assignment;
  }

  /**
   * Resolves effective RBAC context for a user within a specific Professional Centre.
   * Enforces strict facility-type isolation (PHARMACY vs PROFESSIONAL_CENTRE),
   * active account status, explicit multi-facility membership, and clinical privacy separation.
   */
  public resolveUserFacilityContext(
    user: UserSession | undefined,
    facilityId: string
  ): { ok: true; context: ResolvedCentreRbacContext; facility: PharmacyTenant } | { ok: false; status: number; code: string; error: string } {
    if (!user) {
      return { ok: false, status: 401, code: 'UNAUTHENTICATED', error: 'Authentication required.' };
    }
    if (user.status !== 'active') {
      return {
        ok: false,
        status: 403,
        code: user.status === 'deactivated' ? 'ACCOUNT_DEACTIVATED' : 'ACCOUNT_SUSPENDED',
        error: `Account is ${user.status}. All platform and facility access has been revoked.`,
      };
    }

    const db = this.ensureRbacCollections();
    const facility = db.pharmacies.find((p) => p.id === facilityId);
    if (!facility) {
      return { ok: false, status: 404, code: 'FACILITY_NOT_FOUND', error: 'Facility not found.' };
    }

    const facType = getNormalizedFacilityType(facility);

    // SuperAdmin global platform oversight (with zero implicit access to clinical notes)
    if (user.role === 'superadmin') {
      return {
        ok: true,
        facility,
        context: {
          facility_id: facility.id,
          facility_type: facType,
          user_id: user.id,
          role_code: 'superadmin',
          role_display_name: 'Platform SuperAdmin',
          department_ids: [],
          branch_ids: [],
          assigned_corporate_client_ids: [],
          is_clinical_role: false,
          can_view_clinical_notes: false, // STRICT: SuperAdmin never implicitly reads clinical records
          permissions: [
            { category: 'dashboard', actions: ['READ'], scope: 'entire_facility' },
            { category: 'facility_management', actions: ['READ', 'UPDATE', 'APPROVE'], scope: 'entire_facility' },
            { category: 'staff_management', actions: ['CREATE', 'READ', 'UPDATE', 'APPROVE'], scope: 'entire_facility' },
            { category: 'practitioner_management', actions: ['CREATE', 'READ', 'UPDATE', 'APPROVE'], scope: 'entire_facility' },
            { category: 'credential_upload', actions: ['CREATE', 'READ', 'UPDATE'], scope: 'entire_facility' },
            { category: 'credential_review', actions: ['READ', 'APPROVE'], scope: 'entire_facility' },
            { category: 'availability_update', actions: ['CREATE', 'READ', 'UPDATE'], scope: 'entire_facility' },
            { category: 'departments', actions: ['READ'], scope: 'entire_facility' },
            { category: 'appointments', actions: ['READ'], scope: 'entire_facility' },
            { category: 'corporate_clients', actions: ['READ'], scope: 'entire_facility' },
            { category: 'billing', actions: ['READ'], scope: 'entire_facility' },
            { category: 'payments', actions: ['READ'], scope: 'entire_facility' },
            { category: 'reports', actions: ['READ', 'EXPORT'], scope: 'entire_facility' },
            { category: 'audit_logs', actions: ['READ', 'EXPORT'], scope: 'entire_facility' },
            { category: 'settings', actions: ['READ', 'UPDATE', 'APPROVE'], scope: 'entire_facility' },
          ],
          active_break_glass_grants: [],
        },
      };
    }

    // Platform Finance Officer only sees platform billing/treasury — not Professional Centre operations/clinical
    if (user.role === 'patient' || user.role === 'courier' || user.role === 'corporate_admin') {
      return {
        ok: false,
        status: 403,
        code: 'PORTAL_ISOLATION_DENIED',
        error: `Role "${user.role}" cannot access Professional Centre operational endpoints.`,
      };
    }

    // Strict Facility Type Isolation: Pharmacy roles cannot enter Professional Centre operations
    if (PHARMACY_ONLY_ROLES.includes(user.role)) {
      return {
        ok: false,
        status: 403,
        code: 'FACILITY_TYPE_ISOLATION_DENIED',
        error: `Pharmacy role "${user.role}" is strictly isolated from Professional Centre workflows.`,
      };
    }

    // Explicit multi-facility assignment lookup
    let assignment = db.facilityUserAssignments.find(
      (a) => a.user_id === user.id && a.facility_id === facilityId
    );

    const userEmailLower = String(user.email || '').trim().toLowerCase();
    if (!assignment && userEmailLower) {
  const duplicateIds = db.users
    .filter((u) => u.email?.trim().toLowerCase() === userEmailLower)
    .map((u) => u.id);
  assignment = db.facilityUserAssignments.find(
    (a) => duplicateIds.includes(a.user_id) && a.facility_id === facilityId
  );
  if (assignment) assignment.user_id = user.id;
}
    const isFacilityAdminEmailMatch = Boolean(
      userEmailLower &&
        ((facility.administrator_email && facility.administrator_email.trim().toLowerCase() === userEmailLower) ||
          (facility.email && facility.email.trim().toLowerCase() === userEmailLower))
    );

    // Fallback check ONLY if user has matching primary pharmacy_id without conflicting explicit assignments,
    // or matches the facility's registered administrator/owner email
    const anyAssignmentsForUser = db.facilityUserAssignments.some((a) => a.user_id === user.id);
    if (!assignment && !isFacilityAdminEmailMatch) {
      if (anyAssignmentsForUser || user.pharmacy_id !== facilityId) {
        return {
          ok: false,
          status: 403,
          code: 'FACILITY_MEMBERSHIP_REQUIRED',
          error: `Cross-facility access denied: User ${user.email} is not assigned to facility ${facility.name}.`,
        };
      }
    }

    if (assignment && assignment.status !== 'active') {
      return {
        ok: false,
        status: 403,
        code: 'ASSIGNMENT_INACTIVE',
        error: `Your assignment at ${facility.name} is currently ${assignment.status}.`,
      };
    }

    const effectiveRawRole = assignment?.role_code || user.role;
    if (PHARMACY_ONLY_ROLES.includes(effectiveRawRole)) {
      return {
        ok: false,
        status: 403,
        code: 'FACILITY_TYPE_ISOLATION_DENIED',
        error: `Pharmacy role "${effectiveRawRole}" is not permitted inside Professional Centre "${facility.name}".`,
      };
    }

    if (facType === 'PHARMACY' && CENTRE_ROLE_CODE_SET.has(effectiveRawRole as CentreRoleCode)) {
      return {
        ok: false,
        status: 403,
        code: 'FACILITY_TYPE_ISOLATION_DENIED',
        error: `Professional Centre role "${effectiveRawRole}" cannot automatically access Pharmacy facility "${facility.name}".`,
      };
    }

    const mappedCentreRole = mapRoleToCentreRoleCode(effectiveRawRole);
    if (!mappedCentreRole) {
      return {
        ok: false,
        status: 403,
        code: 'ROLE_NOT_SUPPORTED_FOR_CENTRE',
        error: `Role "${effectiveRawRole}" does not have Professional Centre clearance.`,
      };
    }

    const roleDef = this.getRoleDefinition(mappedCentreRole);
    if (!roleDef) {
      return { ok: false, status: 500, code: 'ROLE_TEMPLATE_MISSING', error: 'Role definition missing.' };
    }

    // Merge role permissions with any owner-approved overrides
    const mergedMap = new Map<CentrePermissionCategory, CentrePermissionEntry>();
    for (const p of roleDef.default_permissions) {
      mergedMap.set(p.category, { ...p, actions: [...p.actions] });
    }
    if (assignment?.custom_permission_overrides) {
      for (const ov of assignment.custom_permission_overrides) {
        mergedMap.set(ov.category, { ...ov, actions: [...ov.actions] });
      }
    }

    const permissions = Array.from(mergedMap.values());
    const activeGrants = this.getActiveBreakGlassGrants(user.id, facilityId);

    const hasClinicalPerm = permissions.some(
      (p) =>
        ['clinical_consultations', 'counselling_therapy', 'prescriptions'].includes(p.category) &&
        p.actions.includes('READ')
    );

    return {
      ok: true,
      facility,
      context: {
        facility_id: facility.id,
        facility_type: facType,
        user_id: user.id,
        role_code: mappedCentreRole,
        role_display_name: roleDef.display_name,
        practitioner_subtype: assignment?.practitioner_subtype || user.practitioner_subtype,
        department_ids: assignment?.department_ids || user.department_ids || [],
        branch_ids: assignment?.branch_ids || user.branch_ids || [],
        assigned_corporate_client_ids:
          assignment?.assigned_corporate_client_ids || user.assigned_corporate_client_ids || [],
        is_clinical_role: roleDef.is_clinical_role,
        can_view_clinical_notes: hasClinicalPerm || activeGrants.length > 0,
        permissions,
        active_break_glass_grants: activeGrants,
      },
    };
  }

  /**
   * Authoritative RBAC & Clinical Privacy check for Professional Centre operations.
   */
  public authorize(params: {
    user: UserSession | undefined;
    facilityId: string;
    category: CentrePermissionCategory;
    action: PermissionAction;
    target?: {
      patient_id?: string;
      appointment_id?: string;
      professional_id?: string;
      department_id?: string;
      corporate_client_id?: string;
      resource_id?: string;
    };
    ipAddress?: string;
    deviceInfo?: string;
    auditOnAllow?: boolean;
  }):
    | { allowed: true; context: ResolvedCentreRbacContext; facility: PharmacyTenant; via_break_glass: boolean; break_glass_grant?: ClinicalBreakGlassGrant }
    | { allowed: false; status: number; code: string; error: string } {
    const resolved = this.resolveUserFacilityContext(params.user, params.facilityId);
    if (!resolved.ok) {
      if (params.user) {
        this.recordAudit({
          facility_id: params.facilityId,
          user: params.user,
          action: params.action,
          resource: params.category,
          resource_id: params.target?.resource_id || params.target?.patient_id || params.target?.appointment_id,
          outcome: 'denied',
          access_scope: 'entire_facility',
          after_state: { code: resolved.code, reason: resolved.error },
          ip_address: params.ipAddress || '127.0.0.1',
          device_info: params.deviceInfo,
        });
      }
      return { allowed: false, status: resolved.status, code: resolved.code, error: resolved.error };
    }

    const { context, facility } = resolved;
    const user = params.user!;
    const db = this.ensureRbacCollections();

    // Check Break-Glass for clinical sensitive categories
    const isClinicalCategory = CLINICAL_SENSITIVE_CATEGORIES.includes(params.category);
    const activeBreakGlass = isClinicalCategory
      ? this.hasActiveBreakGlassFor(user.id, params.facilityId, {
          patient_id: params.target?.patient_id,
          appointment_id: params.target?.appointment_id,
        })
      : undefined;

    // SuperAdmin cannot access confidential clinical categories even via break-glass unless explicit audit exception
    if (context.role_code === 'superadmin' && isClinicalCategory) {
      this.recordAudit({
        facility_id: params.facilityId,
        user,
        action: params.action,
        resource: params.category,
        resource_id: params.target?.resource_id || params.target?.patient_id,
        outcome: 'denied',
        access_scope: 'platform',
        after_state: { reason: 'SuperAdmin blocked from confidential clinical content' },
        ip_address: params.ipAddress || '127.0.0.1',
        device_info: params.deviceInfo,
      });
      return {
        allowed: false,
        status: 403,
        code: 'SUPERADMIN_CLINICAL_PRIVACY_BLOCK',
        error: 'Confidentiality Violation Blocked: SuperAdmin does not have access to confidential clinical notes, prescriptions, lab findings, or therapy records.',
      };
    }

    const permEntry = context.permissions.find((p) => p.category === params.category);
    const hasCategoryPermission = Boolean(permEntry && permEntry.actions.includes(params.action));

    // Break-Glass can temporarily unlock READ on clinical records if staff member is an active facility clinician/director or authorized emergency responder
    if (!hasCategoryPermission) {
      if (activeBreakGlass && params.action === 'READ' && isClinicalCategory) {
        this.recordAudit({
          facility_id: params.facilityId,
          user,
          action: `BREAK_GLASS_${params.action}`,
          resource: params.category,
          resource_id: params.target?.resource_id || params.target?.patient_id || params.target?.appointment_id,
          outcome: 'allowed',
          access_scope: 'break_glass',
          emergency_reason: activeBreakGlass.reason,
          ip_address: params.ipAddress || '127.0.0.1',
          device_info: params.deviceInfo,
        });
        return { allowed: true, context, facility, via_break_glass: true, break_glass_grant: activeBreakGlass };
      }

      const deniedReason = isClinicalCategory
        ? `Clinical Confidentiality Enforced: Role "${context.role_display_name}" is not authorized to ${params.action} ${params.category.replace(/_/g, ' ')}.`
        : `RBAC Denied: Role "${context.role_display_name}" lacks "${params.action}" permission on "${params.category.replace(/_/g, ' ')}".`;

      this.recordAudit({
        facility_id: params.facilityId,
        user,
        action: params.action,
        resource: params.category,
        resource_id: params.target?.resource_id || params.target?.patient_id || params.target?.appointment_id,
        outcome: 'denied',
        access_scope: permEntry?.scope || 'entire_facility',
        after_state: { reason: deniedReason },
        ip_address: params.ipAddress || '127.0.0.1',
        device_info: params.deviceInfo,
      });

      return {
        allowed: false,
        status: 403,
        code: isClinicalCategory ? 'CLINICAL_CONFIDENTIALITY_DENIED' : 'RBAC_PERMISSION_DENIED',
        error: deniedReason,
      };
    }

    // Record-level Scope Enforcement
    const scope = permEntry!.scope;
    if (scope === 'assigned_patients' || scope === 'own_records') {
      const targetPatientId = params.target?.patient_id;
      const targetApptId = params.target?.appointment_id;
      const targetProfId = params.target?.professional_id;

      if (targetPatientId || targetApptId || targetProfId) {
        const myProf = db.professionals.find(
          (p) => p.user_id === user.id && p.facility_id === params.facilityId
        );

        let isAssigned = false;
        if (targetProfId && (targetProfId === user.id || (myProf && targetProfId === myProf.id))) {
          isAssigned = true;
        }
        if (targetApptId) {
          const appt = db.consultationAppointments.find(
            (a) => a.id === targetApptId && a.facility_id === params.facilityId
          );
          if (appt && ((myProf && appt.professional_id === myProf.id) || appt.professional_id === user.id)) {
            isAssigned = true;
          }
        }
        if (!isAssigned && targetPatientId) {
          const reg = db.centrePatientRegistrations.find(
            (r) =>
              r.facility_id === params.facilityId &&
              (r.id === targetPatientId || r.customer_id === targetPatientId)
          );
          const linkedCust = db.customerProfiles?.find(
            (c) => c.id === targetPatientId || c.user_id === targetPatientId || c.id === reg?.customer_id
          );
          const candidatePatientIds = new Set<string>(
            [targetPatientId, reg?.id, reg?.customer_id, linkedCust?.id, linkedCust?.user_id].filter(
              (v): v is string => Boolean(v)
            )
          );
          if (
            reg &&
            (reg.assigned_practitioner_id === user.id ||
              (myProf && reg.assigned_practitioner_id === myProf.id))
          ) {
            isAssigned = true;
          }
          const hasApptWithPatient = db.consultationAppointments.some(
            (a) =>
              a.facility_id === params.facilityId &&
              candidatePatientIds.has(a.customer_id) &&
              ((myProf && a.professional_id === myProf.id) || a.professional_id === user.id)
          );
          if (hasApptWithPatient) isAssigned = true;
        }

        if (!isAssigned) {
          if (activeBreakGlass) {
            this.recordAudit({
              facility_id: params.facilityId,
              user,
              action: `BREAK_GLASS_${params.action}`,
              resource: params.category,
              resource_id: targetPatientId || targetApptId,
              outcome: 'allowed',
              access_scope: 'break_glass',
              emergency_reason: activeBreakGlass.reason,
              ip_address: params.ipAddress || '127.0.0.1',
              device_info: params.deviceInfo,
            });
            return { allowed: true, context, facility, via_break_glass: true, break_glass_grant: activeBreakGlass };
          }

          this.recordAudit({
            facility_id: params.facilityId,
            user,
            action: params.action,
            resource: params.category,
            resource_id: targetPatientId || targetApptId,
            outcome: 'denied',
            access_scope: scope,
            after_state: { reason: 'Unassigned patient/record access blocked' },
            ip_address: params.ipAddress || '127.0.0.1',
            device_info: params.deviceInfo,
          });
          return {
            allowed: false,
            status: 403,
            code: 'UNASSIGNED_PATIENT_ACCESS_DENIED',
            error: 'Clinical Scope Enforced: Healthcare professionals can only access records of assigned patients unless an emergency Break-Glass grant is active.',
          };
        }
      }
    }

    if (
      scope === 'assigned_department' &&
      params.target?.department_id &&
      context.department_ids.length > 0 &&
      !context.department_ids.includes(params.target.department_id)
    ) {
      this.recordAudit({
        facility_id: params.facilityId,
        user,
        action: params.action,
        resource: params.category,
        resource_id: params.target.department_id,
        outcome: 'denied',
        access_scope: 'assigned_department',
        after_state: { reason: 'Department scope mismatch' },
        ip_address: params.ipAddress || '127.0.0.1',
        device_info: params.deviceInfo,
      });
      return {
        allowed: false,
        status: 403,
        code: 'DEPARTMENT_SCOPE_DENIED',
        error: 'Access denied: Record belongs to a department outside your assigned scope.',
      };
    }

    if (
      scope === 'assigned_corporate_account' &&
      params.target?.corporate_client_id &&
      context.assigned_corporate_client_ids.length > 0 &&
      !context.assigned_corporate_client_ids.includes(params.target.corporate_client_id)
    ) {
      this.recordAudit({
        facility_id: params.facilityId,
        user,
        action: params.action,
        resource: params.category,
        resource_id: params.target.corporate_client_id,
        outcome: 'denied',
        access_scope: 'assigned_corporate_account',
        after_state: { reason: 'Corporate account scope mismatch' },
        ip_address: params.ipAddress || '127.0.0.1',
        device_info: params.deviceInfo,
      });
      return {
        allowed: false,
        status: 403,
        code: 'CORPORATE_SCOPE_DENIED',
        error: 'Access denied: Corporate client is outside your assigned corporate accounts.',
      };
    }

    if (params.auditOnAllow || isClinicalCategory || params.action === 'EXPORT' || params.action === 'DELETE' || params.action === 'APPROVE') {
      this.recordAudit({
        facility_id: params.facilityId,
        user,
        action: params.action,
        resource: params.category,
        resource_id: params.target?.resource_id || params.target?.patient_id || params.target?.appointment_id,
        outcome: 'allowed',
        access_scope: scope,
        ip_address: params.ipAddress || '127.0.0.1',
        device_info: params.deviceInfo,
      });
    }

    return { allowed: true, context, facility, via_break_glass: false };
  }

  public sanitizeAppointmentForContext(
    appt: ConsultationAppointment,
    ctx: ResolvedCentreRbacContext
  ): ConsultationAppointment {
    if (ctx.can_view_clinical_notes) {
      return appt;
    }
    return {
      ...appt,
      reason_notes: undefined,
      customer_summary: undefined,
      recommendations: undefined,
      prescribed_medications: undefined,
      follow_up_notes: undefined,
    };
  }

  public filterAppointmentsForContext(
    appointments: ConsultationAppointment[],
    ctx: ResolvedCentreRbacContext
  ): ConsultationAppointment[] {
    const db = this.ensureRbacCollections();
    let filtered = appointments;

    const apptPerm = ctx.permissions.find((p) => p.category === 'appointments');
    if (apptPerm && (apptPerm.scope === 'assigned_patients' || apptPerm.scope === 'own_records')) {
      const myProf = db.professionals.find(
        (p) => p.user_id === ctx.user_id && p.facility_id === ctx.facility_id
      );
      filtered = appointments.filter(
        (a) =>
          (myProf && a.professional_id === myProf.id) ||
          a.professional_id === ctx.user_id ||
          ctx.active_break_glass_grants.some(
            (g) => g.appointment_id === a.id || g.patient_id === a.customer_id
          )
      );
    }

    return filtered.map((a) => this.sanitizeAppointmentForContext(a, ctx));
  }

  public recordAudit(entry: {
    facility_id: string;
    user: Pick<UserSession, 'id' | 'name' | 'role'>;
    action: string;
    resource: CentreRbacAuditLog['resource'];
    resource_id?: string;
    outcome: 'allowed' | 'denied';
    access_scope: RecordScope | 'platform' | 'break_glass';
    before_state?: Record<string, any>;
    after_state?: Record<string, any>;
    emergency_reason?: string;
    ip_address?: string;
    device_info?: string;
  }): CentreRbacAuditLog {
    const db = storageManager.getState() as RbacDbState;
    if (!db.centreRbacAuditLogs) db.centreRbacAuditLogs = [];
    if (!db.auditLogs) db.auditLogs = [];

    const facility = db.pharmacies?.find((p) => p.id === entry.facility_id);
    const timestamp = new Date().toISOString();
    const prevHash = db.centreRbacAuditLogs[0]?.integrity_hash || 'GENESIS_CENTRE_RBAC';
    const payloadStr = JSON.stringify({
      prevHash,
      timestamp,
      facility_id: entry.facility_id,
      user_id: entry.user.id,
      action: entry.action,
      resource: entry.resource,
      resource_id: entry.resource_id,
      outcome: entry.outcome,
      emergency_reason: entry.emergency_reason,
    });
    const integrity_hash = crypto.createHash('sha256').update(payloadStr).digest('hex');

    const log: CentreRbacAuditLog = {
      id: `crbac-audit-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: entry.facility_id,
      facility_name: facility?.name || 'AfyaConnect Facility',
      user_id: entry.user.id,
      user_name: entry.user.name,
      user_role: entry.user.role,
      action: entry.action,
      resource: entry.resource,
      resource_id: entry.resource_id,
      outcome: entry.outcome,
      access_scope: entry.access_scope,
      before_state: entry.before_state,
      after_state: entry.after_state,
      emergency_reason: entry.emergency_reason,
      ip_address: entry.ip_address || '127.0.0.1',
      device_info: entry.device_info,
      timestamp,
      integrity_hash,
    };

    db.centreRbacAuditLogs.unshift(log);

    // Mirror security/clinical/role events to global auditLogs for unified platform visibility
    db.auditLogs.unshift({
      id: `audit-${log.id}`,
      pharmacy_id: entry.facility_id,
      pharmacy_name: facility?.name || 'AfyaConnect Facility',
      user_id: entry.user.id,
      user_name: entry.user.name,
      user_role: entry.user.role,
      event:
        entry.outcome === 'denied'
          ? 'ACCESS_BLOCKED'
          : entry.access_scope === 'break_glass'
            ? 'BREAK_GLASS'
            : ('SETTINGS_UPDATED' as any),
      severity:
        entry.access_scope === 'break_glass'
          ? 'critical'
          : entry.outcome === 'denied'
            ? 'high'
            : 'info',
      details: `[${entry.resource}] ${entry.action} (${entry.outcome.toUpperCase()}) scope=${entry.access_scope}${entry.resource_id ? ` ref=${entry.resource_id}` : ''}${entry.emergency_reason ? ` reason="${entry.emergency_reason}"` : ''}`,
      timestamp,
      ip_address: log.ip_address,
    });

    storageManager.scheduleSave();
    return log;
  }

  /**
   * Computes k-anonymity suppressed aggregate corporate wellness utilization report.
   * Cohorts with fewer than K_ANONYMITY_THRESHOLD (5) employees have exact counts & breakdowns
   * suppressed to prevent re-identification under Kenya Data Protection Act, 2019.
   * NEVER exposes employee names, diagnoses, clinical notes, prescriptions, or counselling records.
   */
  public computeKAnonymizedCorporateReport(params: {
    facilityId: string;
    context: ResolvedCentreRbacContext;
    corporateClientId?: string;
  }) {
    const db = this.ensureRbacCollections();
    let clients = db.corporateClients.filter((c) => c.facility_id === params.facilityId);

    if (params.context.assigned_corporate_client_ids.length > 0) {
      clients = clients.filter((c) =>
        params.context.assigned_corporate_client_ids.includes(c.id)
      );
    }
    if (params.corporateClientId) {
      clients = clients.filter((c) => c.id === params.corporateClientId);
    }

    const orgReports = clients.map((client) => {
      const members = db.corporateMembers.filter((m) => m.corporate_client_id === client.id);
      const activeMembers = members.filter((m) => m.status === 'active');
      const txs = db.corporateTransactions.filter((t) => t.corporate_client_id === client.id);
      const packages = db.corporateWellnessPackages.filter((p) => p.corporate_client_id === client.id);

      const enrolledCount = members.length;
      const distinctUtilizingMembers = new Set(txs.map((t) => t.corporate_member_id)).size;
      const totalSpendKes = txs.reduce((s, t) => s + t.corporate_covered_kes, 0);
      const kSuppressed = enrolledCount > 0 && enrolledCount < K_ANONYMITY_THRESHOLD;
      const usageSuppressed = distinctUtilizingMembers > 0 && distinctUtilizingMembers < K_ANONYMITY_THRESHOLD;

      // Aggregate by service category ONLY if cohort meets k-anonymity threshold (>= 5)
      const byServiceCategory: Array<{
        service_category: string;
        sessions_count: number | string;
        total_covered_kes: number | string;
        suppressed: boolean;
      }> = [];

      const catMap = new Map<string, { members: Set<string>; count: number; totalKes: number }>();
      txs.forEach((tx) => {
        const entry = catMap.get(tx.service_category) || {
          members: new Set<string>(),
          count: 0,
          totalKes: 0,
        };
        entry.members.add(tx.corporate_member_id);
        entry.count += 1;
        entry.totalKes += tx.corporate_covered_kes;
        catMap.set(tx.service_category, entry);
      });

      catMap.forEach((val, cat) => {
        const subgroupTooSmall = val.members.size < K_ANONYMITY_THRESHOLD;
        byServiceCategory.push({
          service_category: cat,
          sessions_count: subgroupTooSmall ? `<${K_ANONYMITY_THRESHOLD} (Suppressed)` : val.count,
          total_covered_kes: subgroupTooSmall ? 'Suppressed (k<5)' : val.totalKes,
          suppressed: subgroupTooSmall,
        });
      });

      return {
        corporate_client_id: client.id,
        organization_name: client.organization_name,
        status: client.status,
        enrolled_employees: kSuppressed ? `<${K_ANONYMITY_THRESHOLD} (Suppressed)` : enrolledCount,
        active_employees: kSuppressed ? `<${K_ANONYMITY_THRESHOLD} (Suppressed)` : activeMembers.length,
        utilizing_employees: usageSuppressed
          ? `<${K_ANONYMITY_THRESHOLD} (Suppressed)`
          : distinctUtilizingMembers,
        k_anonymity_suppressed: kSuppressed || usageSuppressed,
        suppression_threshold: K_ANONYMITY_THRESHOLD,
        suppression_notice:
          kSuppressed || usageSuppressed
            ? `Subgroup size is below ${K_ANONYMITY_THRESHOLD} employees; granular counts and clinical breakdown suppressed per Kenya DPA 2019 k-anonymity policy.`
            : 'Cohort meets k-anonymity threshold (>= 5). Clinical details remain strictly excluded.',
        total_corporate_spend_kes: totalSpendKes,
        credit_limit_kes: client.credit_limit_kes,
        current_balance_kes: client.current_balance_kes,
        active_wellness_packages_count: packages.filter((p) => p.status === 'active').length,
        service_utilization_breakdown: byServiceCategory,
      };
    });

    return {
      k_anonymity_threshold: K_ANONYMITY_THRESHOLD,
      privacy_guarantee:
        'Aggregated non-clinical wellness report only. Employee identities, diagnoses, ICD-10 codes, consultation notes, prescriptions, and therapy notes are strictly excluded.',
      generated_at: new Date().toISOString(),
      organizations: orgReports,
    };
  }
}

export const centreRbacEngine = new CentreRbacEngine();

export function normalizeKenyanPhoneDigits(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254') && digits.length >= 12) return digits.slice(-9);
  if (digits.startsWith('0') && digits.length >= 10) return digits.slice(1, 10);
  if (digits.length >= 9) return digits.slice(-9);
  return digits;
}

/**
 * Ensures every paid/confirmed/active consultation booking has a corresponding
 * CentrePatientRegistration record in the facility's Patient Directory and sets
 * appt.patient_id = patient.id. Idempotent across multiple bookings for the same patient.
 */
export function ensurePatientRegistrationForBooking(
  dbInput: DatabaseState,
  appt: ConsultationAppointment,
  options?: { actorId?: string }
): { patient: CentrePatientRegistration; created: boolean } {
  if (!dbInput.centrePatientRegistrations) dbInput.centrePatientRegistrations = [];
  const regs = dbInput.centrePatientRegistrations;
  const facRegs = regs.filter((r) => r.facility_id === appt.facility_id);

  const apptPhoneKey = normalizeKenyanPhoneDigits(appt.customer_phone);
  const apptEmailLower = String(appt.customer_email || '').trim().toLowerCase();

  let existing =
    (appt.patient_id ? facRegs.find((r) => r.id === appt.patient_id) : undefined) ||
    (appt.customer_id && appt.customer_id !== 'guest'
      ? facRegs.find((r) => r.customer_id === appt.customer_id)
      : undefined) ||
    (apptPhoneKey
      ? facRegs.find((r) => normalizeKenyanPhoneDigits(r.phone) === apptPhoneKey)
      : undefined) ||
    (apptEmailLower
      ? facRegs.find((r) => String(r.email || '').trim().toLowerCase() === apptEmailLower)
      : undefined);

  const now = new Date().toISOString();
  if (existing) {
    let changed = false;
    if (!appt.patient_id || appt.patient_id !== existing.id) {
      appt.patient_id = existing.id;
    }
    if (!existing.customer_id && appt.customer_id) {
      existing.customer_id = appt.customer_id;
      changed = true;
    }
    if (!existing.linked_appointment_id) {
      existing.linked_appointment_id = appt.id;
      existing.linked_appointment_number = appt.appointment_number;
      changed = true;
    }
    if (!existing.assigned_practitioner_id && appt.professional_id) {
      existing.assigned_practitioner_id = appt.professional_id;
      existing.assigned_practitioner_name = appt.professional_name;
      changed = true;
    }
    if (!existing.corporate_client_id && appt.corporate_client_id) {
      existing.corporate_client_id = appt.corporate_client_id;
      existing.corporate_client_name = appt.corporate_client_name;
      changed = true;
    }
    if (appt.status === 'in_progress' && existing.intake_status === 'registered') {
      existing.intake_status = 'in_care';
      changed = true;
    }
    if (changed) existing.updated_at = now;
    return { patient: existing, created: false };
  }

  const nextNum = 101 + facRegs.length;
  const reg: CentrePatientRegistration = {
    id: `cpat-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: appt.facility_id,
    patient_number: `AC-PT-${String(nextNum).padStart(4, '0')}`,
    customer_id: appt.customer_id,
    linked_appointment_id: appt.id,
    linked_appointment_number: appt.appointment_number,
    full_name: String(appt.customer_name || 'Patient').trim(),
    phone: String(appt.customer_phone || '').trim() || '+254700000000',
    email: apptEmailLower || undefined,
    corporate_client_id: appt.corporate_client_id,
    corporate_client_name: appt.corporate_client_name,
    assigned_practitioner_id: appt.professional_id,
    assigned_practitioner_name: appt.professional_name,
    intake_status: appt.status === 'in_progress' ? 'in_care' : 'registered',
    created_by_id: options?.actorId || appt.customer_id || 'system-booking-sync',
    created_at: appt.created_at || now,
    updated_at: now,
  };

  regs.unshift(reg);
  appt.patient_id = reg.id;
  return { patient: reg, created: true };
}
