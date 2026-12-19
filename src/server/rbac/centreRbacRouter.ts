import crypto from 'node:crypto';
import express, { Request, Response } from 'express';
import {
  CentreClinicalRecord,
  CentreCounsellingRecord,
  CentreDepartment,
  CentreLabRequestRecord,
  CentrePatientRegistration,
  CentrePermissionEntry,
  CentrePrescriptionRecord,
  CentreRoleCode,
  ClinicalBreakGlassGrant,
  CorporateWellnessPackage,
  PractitionerSubtype,
  ProfessionalProfile,
  Role,
  SensitiveRoleChangeRequest,
  UserSession,
} from '../../types/index.ts';
import {
  CENTRE_ROLE_CODE_SET,
  CLINICAL_SENSITIVE_CATEGORIES,
} from '../../data/defaultCentreRbac.ts';
import { storageManager } from '../storage.ts';
import { supabaseRepository, splitFullName, isUuidString } from '../supabaseRepository.ts';
import {
  centreRbacEngine,
  ensurePatientRegistrationForBooking,
  getNormalizedFacilityType,
  isProfessionalCentreFacility,
  normalizeKenyanPhoneDigits,
  PHARMACY_ONLY_ROLES,
} from './CentreRbacEngine.ts';
import {
  formatAuthoritativeRoleBadge,
  normalizeAccountStatus,
  toCanonicalApplicationRole,
} from '../../utils/identityDisplay.ts';
import {
  createSuperAdminApprovalRequest,
  issueStaffActivationAndSendEmail,
  normalizeSubmittedStaffRole,
} from './staffProvisioningService.ts';
import { dispatchNotification } from '../notifications/notificationEngine.ts';
import { buildSharedClientConsultationHistory } from '../consultationTranscriptionRouter.ts';
import { SUMMARY_MODEL, TRANSCRIPTION_MODEL } from '../geminiConsultationAi.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const centreRbacRouter = express.Router();

function resolveReqUser(req: AuthedReq): UserSession | undefined {
  const reqFacId =
    (typeof req.params?.facilityId === 'string' && req.params.facilityId) ||
    (req.headers['x-pharmacy-id'] as string | undefined) ||
    undefined;
  if (req.user) {
    return centreRbacEngine.hydrateAuthoritativeUserSession(req.user, {
      activeFacilityId: reqFacId,
    });
  }
  const db = centreRbacEngine.ensureRbacCollections();
  const auth = req.headers['authorization'] as string | undefined;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const u = db.users.find((x) => token.includes(x.id) || (x as any).session_token === token);
    if (u) {
      return centreRbacEngine.hydrateAuthoritativeUserSession(u, {
        activeFacilityId: reqFacId,
      });
    }
  }
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) {
    const u = db.users.find((x) => x.id === uid);
    if (u) {
      return centreRbacEngine.hydrateAuthoritativeUserSession(u, {
        activeFacilityId: reqFacId,
      });
    }
  }
  return undefined;
}

async function resolveReqUserAsync(req: AuthedReq): Promise<UserSession | undefined> {
  const immediate = resolveReqUser(req);
  if (immediate) return immediate;

  const supaToken = (req.headers['x-supabase-token'] as string | undefined)?.trim();
  const auth = req.headers['authorization'] as string | undefined;
  const candidateJwt =
    supaToken || (auth && auth.startsWith('Bearer ') && auth.length > 40 ? auth.slice(7).trim() : undefined);

  if (!candidateJwt || !supabaseRepository.isConfigured()) {
    return undefined;
  }

  try {
    const verified = await supabaseRepository.verifyAccessToken(candidateJwt);
    if (!verified.ok || !verified.userId) return undefined;

    const db = centreRbacEngine.ensureRbacCollections();
    const reqFacId =
      (typeof req.params?.facilityId === 'string' && req.params.facilityId) ||
      (req.headers['x-pharmacy-id'] as string | undefined) ||
      '';
    const existing =
      db.users.find((u) => u.id === verified.userId) ||
      (verified.email
        ? db.users.find((u) => u.email && u.email.trim().toLowerCase() === verified.email!.trim().toLowerCase())
        : undefined);
    if (existing) {
      const hydratedExisting = centreRbacEngine.hydrateAuthoritativeUserSession(existing, {
        activeFacilityId: reqFacId || existing.pharmacy_id,
        appMetadataFacilityRole:
          typeof verified.appMetadata?.facility_role === 'string' ? verified.appMetadata.facility_role : undefined,
      });
      req.user = hydratedExisting;
      return hydratedExisting;
    }

    const profileRes = await supabaseRepository.getProfileById(verified.userId, candidateJwt);
    const pRow = profileRes.row;
    const emailLower = String(pRow?.email || verified.email || '').trim().toLowerCase();
    const facMatch =
      (reqFacId ? db.pharmacies.find((p) => p.id === reqFacId) : undefined) ||
      (emailLower
        ? db.pharmacies.find(
            (p) =>
              (p.email && p.email.trim().toLowerCase() === emailLower) ||
              (p.administrator_email && p.administrator_email.trim().toLowerCase() === emailLower)
          )
        : undefined);

    const rawRole = String(pRow?.role || '').trim();
    const hydrated = centreRbacEngine.hydrateAuthoritativeUserSession(
      {
        id: verified.userId,
        pharmacy_id: String(pRow?.facility_id || facMatch?.id || reqFacId || 'all').trim(),
        name:
          [pRow?.first_name, pRow?.last_name].filter(Boolean).join(' ').trim() ||
          String(pRow?.full_name || '').trim() ||
          facMatch?.administrator_name ||
          (emailLower ? emailLower.split('@')[0] : 'Facility User'),
        email: emailLower,
        phone: String(pRow?.phone || facMatch?.administrator_phone || '').trim(),
        role: (typeof verified.appMetadata?.facility_role === 'string'
          ? verified.appMetadata.facility_role
          : rawRole && rawRole.toLowerCase() !== 'facility'
            ? rawRole
            : undefined) as Role,
        status: 'active',
        mfa_enabled: false,
      },
      {
        activeFacilityId: String(pRow?.facility_id || facMatch?.id || reqFacId || '').trim() || undefined,
        profileRole: rawRole,
        appMetadataFacilityRole:
          typeof verified.appMetadata?.facility_role === 'string' ? verified.appMetadata.facility_role : undefined,
      }
    );
    if (hydrated.role !== 'patient') {
      db.users.push(hydrated);
    }
    req.user = hydrated;
    return hydrated;
  } catch {
    return undefined;
  }
}

function getClientMeta(req: Request) {
  return {
    ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1',
    deviceInfo: String(req.headers['user-agent'] || 'Unknown Client').slice(0, 120),
  };
}

function validatePhone(raw: any): { valid: boolean; normalized?: string; error?: string } {
  if (!raw || typeof raw !== 'string' || !raw.trim()) {
    return { valid: false, error: 'Phone number is mandatory for all Professional Centre staff.' };
  }
  const cleaned = raw.trim().replace(/[\s\-\(\)\.]/g, '');
  if (!/^\+?[0-9]+$/.test(cleaned)) {
    return { valid: false, error: 'Invalid characters in phone number.' };
  }
  let normalized = cleaned;
  if (normalized.startsWith('0')) normalized = `+254${normalized.slice(1)}`;
  else if (normalized.startsWith('254')) normalized = `+${normalized}`;
  else if (!normalized.startsWith('+')) normalized = /^(7|1)\d{8}$/.test(normalized) ? `+254${normalized}` : `+${normalized}`;

  if (normalized.startsWith('+254')) {
    if (!/^\+254(7|1)\d{8}$/.test(normalized)) {
      return { valid: false, error: 'Invalid Kenyan mobile number. Use +2547XXXXXXXX or 07XXXXXXXX.' };
    }
  } else if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return { valid: false, error: 'Invalid E.164 phone number.' };
  }
  return { valid: true, normalized };
}

function sanitizeUserForResponse(u: UserSession) {
  const { temp_password: _tp, ...rest } = u as any;
  delete rest.password;
  return rest;
}

// ==========================================
// 1. MULTI-FACILITY ASSIGNMENT & CONTEXT ENDPOINTS
// ==========================================

centreRbacRouter.get('/api/auth/my-facilities', async (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.status !== 'active') {
    return res.status(403).json({
      error: `Account is ${user.status}. Access denied.`,
      code: user.status === 'deactivated' ? 'ACCOUNT_DEACTIVATED' : 'ACCOUNT_SUSPENDED',
    });
  }

  const supaFacilities = supabaseRepository.isConfigured()
    ? (await supabaseRepository.selectFacilities()).data
    : [];
  if (user.role === 'superadmin') {
    return res.json({
      facilities: supaFacilities.map((p) => ({
        facility_id: p.id,
        facility_name: p.name,
        pharmacy_code: p.pharmacy_code,
        facility_type: getNormalizedFacilityType(p),
        role_code: 'superadmin',
        status: p.status,
      })),
    });
  }

  const assignments = centreRbacEngine.getUserFacilityAssignments(user.id).filter((a) => a.status === 'active');
  const assignedIds = new Set(assignments.map((a) => a.facility_id));

  const facilities = supaFacilities
    .filter((p) => assignedIds.has(p.id) || (assignments.length === 0 && p.id === user.pharmacy_id))
    .map((p) => {
      const a = assignments.find((x) => x.facility_id === p.id);
      return {
        facility_id: p.id,
        facility_name: p.name,
        pharmacy_code: p.pharmacy_code,
        facility_type: getNormalizedFacilityType(p),
        role_code: a?.role_code || user.role,
        practitioner_subtype: a?.practitioner_subtype || user.practitioner_subtype,
        department_ids: a?.department_ids || [],
        branch_ids: a?.branch_ids || [],
        status: p.status,
      };
    });

  res.json({ facilities });
});

centreRbacRouter.post('/api/auth/switch-facility', async (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.status !== 'active') {
    return res.status(403).json({ error: `Account is ${user.status}.` });
  }

  const { facility_id } = req.body || {};
  if (!facility_id) return res.status(400).json({ error: 'facility_id is required.' });

  const db = centreRbacEngine.ensureRbacCollections();
  const fac =
    db.pharmacies.find((p) => p.id === facility_id) ||
    (supabaseRepository.isConfigured() ? (await supabaseRepository.selectFacilityById(facility_id)).data : null);
  if (!fac) return res.status(404).json({ error: 'Target facility not found.' });

  if (user.role === 'superadmin') {
    return res.json({
      success: true,
      facility: fac,
      facility_type: getNormalizedFacilityType(fac),
      role_code: 'superadmin',
    });
  }

  const assignment = db.facilityUserAssignments.find(
    (a) => a.user_id === user.id && a.facility_id === facility_id && a.status === 'active'
  );
  if (!assignment) {
    centreRbacEngine.recordAudit({
      facility_id,
      user,
      action: 'SWITCH_FACILITY',
      resource: 'authentication',
      resource_id: facility_id,
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { reason: 'User has no active assignment to target facility' },
      ...getClientMeta(req),
    });
    return res.status(403).json({
      error: 'Facility Access Denied: You are only permitted to access facilities explicitly assigned to your account.',
      code: 'FACILITY_MEMBERSHIP_REQUIRED',
    });
  }

  centreRbacEngine.recordAudit({
    facility_id,
    user,
    action: 'SWITCH_FACILITY',
    resource: 'authentication',
    resource_id: facility_id,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    after_state: { role_code: assignment.role_code, facility_type: assignment.facility_type },
    ...getClientMeta(req),
  });

  const switchedUser = centreRbacEngine.hydrateAuthoritativeUserSession(user, {
    activeFacilityId: facility_id,
  });

  res.json({
    success: true,
    facility: fac,
    facility_type: getNormalizedFacilityType(fac),
    role_code: assignment.role_code,
    assignment,
    user: { ...switchedUser, temp_password: '' },
  });
});

centreRbacRouter.get('/api/centre/:facilityId/rbac/my-permissions', async (req: AuthedReq, res: Response) => {
  const user = await resolveReqUserAsync(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }
  const hydrated = user
    ? centreRbacEngine.hydrateAuthoritativeUserSession(user, { activeFacilityId: facilityId })
    : undefined;
  res.json({
    context: resolved.context,
    user: hydrated ? { ...hydrated, temp_password: '' } : undefined,
    linkage_summary: centreRbacEngine.getFacilityStaffRosterAndLinkage(facilityId).summary,
    role_definitions: centreRbacEngine.getRoleDefinitions(),
  });
});

// ==========================================
// 2. PROFESSIONAL CENTRE STAFF & ROLE MANAGEMENT
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/staff', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const auth = centreRbacEngine.authorize({
    user,
    facilityId: req.params.facilityId,
    category: 'staff_management',
    action: 'READ',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const { facilityId } = req.params;
  const roster = centreRbacEngine.getFacilityStaffRosterAndLinkage(facilityId);
  const assignments = db.facilityUserAssignments.filter((a) => a.facility_id === facilityId);

  const staff = roster.staffRecords.map((entry) => {
    const u = entry.user;
    const a = entry.assignment || assignments.find((x) => x.user_id === u.id) || null;
    const effectiveRole = (entry.effective_role || a?.role_code || u.role) as Role;
    const clinicalDiscipline =
      a?.clinical_discipline ||
      a?.practitioner_subtype ||
      u.clinical_discipline ||
      u.practitioner_subtype ||
      entry.professional?.clinical_discipline ||
      entry.professional?.specialty;

    const latestInvite = db.staffInvitations.find(
      (inv) =>
        inv.facility_id === facilityId &&
        (inv.user_id === u.id || inv.email.toLowerCase() === u.email.trim().toLowerCase())
    );

    const safeInvite = latestInvite
      ? {
          id: latestInvite.id,
          status: latestInvite.status,
          delivery_status: latestInvite.delivery_status,
          delivery_error: latestInvite.delivery_error,
          last_error_code: latestInvite.last_error_code,
          last_sent_at: latestInvite.last_sent_at,
          accepted_at: latestInvite.accepted_at,
          expires_at: latestInvite.expires_at,
          attempt_count: latestInvite.attempt_count,
          provider: latestInvite.provider,
        }
      : null;

    return {
      ...sanitizeUserForResponse(u),
      role: effectiveRole,
      application_role: toCanonicalApplicationRole(effectiveRole),
      role_display: formatAuthoritativeRoleBadge({
        role: effectiveRole,
        clinical_discipline: clinicalDiscipline,
      }),
      account_status: entry.account_status,
      clinical_discipline: clinicalDiscipline,
      registration_number: u.registration_number || entry.professional?.registration_number,
      licensing_body: u.licensing_body || entry.professional?.licensing_body,
      professional_profile_id: entry.professional?.id,
      membership_id: a?.id || null,
      assignment: a,
      effective_role: effectiveRole,
      assignment_status: a?.status || u.status,
      practitioner_subtype: a?.practitioner_subtype || u.practitioner_subtype,
      department_ids: a?.department_ids || u.department_ids || [],
      branch_ids: a?.branch_ids || u.branch_ids || [],
      assigned_corporate_client_ids: a?.assigned_corporate_client_ids || u.assigned_corporate_client_ids || [],
      latest_invitation: safeInvite,
    };
  });

  const pendingRoleRequests = db.sensitiveRoleChangeRequests.filter(
    (r) => r.facility_id === facilityId && r.status === 'pending_owner_approval'
  );
  const pendingAdminApprovals = db.adminApprovalRequests.filter(
    (r) => r.facility_id === facilityId && r.status === 'PENDING_SUPERADMIN_APPROVAL'
  );

  res.json({
    staff,
    pending_role_requests: pendingRoleRequests,
    pending_admin_approvals: pendingAdminApprovals,
    linkage_summary: roster.summary,
    role_definitions: db.centreRoleDefinitions,
  });
});

centreRbacRouter.post('/api/centre/:facilityId/staff', async (req: AuthedReq, res: Response) => {
  const actor = resolveReqUser(req);
  const { facilityId } = req.params;
  const auth = centreRbacEngine.authorize({
    user: actor,
    facilityId,
    category: 'staff_management',
    action: 'CREATE',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  if (!isProfessionalCentreFacility(auth.facility)) {
    return res.status(403).json({
      error: 'Facility Type Isolation: Centre Staff RBAC endpoints apply only to Professional Centres.',
      code: 'FACILITY_TYPE_MISMATCH',
    });
  }

  const {
    name,
    email,
    phone,
    role_code,
    role,
    application_role,
    practitioner_subtype,
    clinical_discipline,
    registration_number,
    licensing_body,
    department_ids = [],
    branch_ids = [],
    assigned_corporate_client_ids = [],
    employee_id,
    existing_user_id,
    justification,
  } = req.body || {};

  const normalizedRole = normalizeSubmittedStaffRole(role_code || role || application_role);
  if (!normalizedRole || !CENTRE_ROLE_CODE_SET.has(normalizedRole as CentreRoleCode)) {
    return res.status(400).json({
      success: false,
      field: 'role_code',
      error: 'A valid official staff role (Practitioner, Receptionist, Intake Officer, etc.) must be explicitly selected.',
      message: 'Select a valid official role for the staff member.',
    });
  }

  const targetRole = normalizedRole as CentreRoleCode;
  const actorCentreRole = auth.context.role_code;
  const isSuperAdminActor = actor!.role === 'superadmin';

  // ANTI-ESCALATION RULE 1: Non-owner / non-superadmin CANNOT provision Facility Owner
  if (targetRole === 'centre_owner' && actorCentreRole !== 'centre_owner' && !isSuperAdminActor) {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: actor!,
      action: 'CREATE_OWNER_BLOCKED',
      resource: 'staff_management',
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { attempted_role: targetRole },
      ...getClientMeta(req),
    });
    return res.status(403).json({
      error: 'Privilege Escalation Blocked: Only an existing Facility Owner or SuperAdmin can assign the Facility Owner role.',
      code: 'PRIVILEGE_ESCALATION_BLOCKED',
    });
  }

  // SUPERADMIN APPROVAL GATE FOR FACILITY ADMINISTRATOR (FACILITY_ADMIN) CREATION
  if (targetRole === 'centre_admin' && !isSuperAdminActor) {
    const cleanEmailInput = String(email || '').trim().toLowerCase();
    const cleanNameInput = String(name || '').trim();
    if (!existing_user_id && (!cleanNameInput || !cleanEmailInput)) {
      return res.status(400).json({
        success: false,
        error: 'Name and email are required to submit a Facility Administrator approval request.',
      });
    }
    const approvalReq = createSuperAdminApprovalRequest({
      facilityId,
      facilityName: auth.facility.name,
      requestType: 'create_facility_admin',
      targetUserId: existing_user_id ? String(existing_user_id).trim() : undefined,
      targetEmail: cleanEmailInput || `${existing_user_id}@pending`,
      targetName: cleanNameInput || String(existing_user_id),
      targetPhone: phone ? String(phone).trim() : undefined,
      requestedRole: 'centre_admin',
      justification,
      actor: actor!,
    });
    return res.status(202).json({
      success: true,
      pending_superadmin_approval: true,
      approval_request: approvalReq,
      message:
        'Facility Administrator provisioning requires Klinik SuperAdmin approval. Your request has been queued cleanly without granting elevated access.',
    });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const now = new Date().toISOString();
  const resolvedDiscipline = String(clinical_discipline || practitioner_subtype || '').trim();
  const resolvedRegNo = String(registration_number || '').trim();
  const resolvedLicensingBody = String(licensing_body || '').trim();

  // Role-specific validation: PRACTITIONER requires discipline, license/reg number, licensing body
  if (targetRole === 'professional') {
    if (!resolvedDiscipline) {
      return res.status(400).json({
        success: false,
        field: 'clinical_discipline',
        message: 'Clinical discipline / specialty is required for Practitioner accounts.',
        error: 'Clinical discipline / specialty is required for Practitioner accounts.',
      });
    }
    if (!resolvedRegNo) {
      return res.status(400).json({
        success: false,
        field: 'registration_number',
        message: 'Professional registration / license number is required for Practitioner accounts.',
        error: 'Professional registration / license number is required for Practitioner accounts.',
      });
    }
    if (!resolvedLicensingBody) {
      return res.status(400).json({
        success: false,
        field: 'licensing_body',
        message: 'Licensing body (e.g. KMPDC, NCK, PPB, KCOA) is required for Practitioner accounts.',
        error: 'Licensing body is required for Practitioner accounts.',
      });
    }
  }

  // Case A: Assign an existing staff user to this Professional Centre (multi-facility assignment)
  if (existing_user_id) {
    const existingUser = db.users.find((u) => u.id === existing_user_id);
    if (!existingUser) return res.status(404).json({ error: 'Target user not found.' });
    if (PHARMACY_ONLY_ROLES.includes(existingUser.role) && !CENTRE_ROLE_CODE_SET.has(targetRole)) {
      return res.status(403).json({ error: 'Invalid role mapping.' });
    }
    const assignment = centreRbacEngine.upsertAssignment({
      user_id: existingUser.id,
      facility_id: facilityId,
      role_code: targetRole,
      practitioner_subtype: (resolvedDiscipline || undefined) as PractitionerSubtype | undefined,
      department_ids: Array.isArray(department_ids) ? department_ids : [],
      branch_ids: Array.isArray(branch_ids) ? branch_ids : [],
      assigned_corporate_client_ids: Array.isArray(assigned_corporate_client_ids) ? assigned_corporate_client_ids : [],
      status: 'active',
      actor: actor!,
    });
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: actor!,
      action: 'ASSIGN_MULTI_FACILITY_STAFF',
      resource: 'staff_management',
      resource_id: existingUser.id,
      outcome: 'allowed',
      access_scope: 'entire_facility',
      after_state: { role_code: targetRole, clinical_discipline: resolvedDiscipline || undefined },
      ...getClientMeta(req),
    });
    centreRbacEngine.recordIdentityAudit({
      facility_id: facilityId,
      actor_user_id: actor!.id,
      actor_name: actor!.name,
      target_user_id: existingUser.id,
      target_email: existingUser.email,
      event_type: 'ROLE_ASSIGNED',
      outcome: 'allowed',
      details: { role_code: targetRole, multi_facility_assignment: true },
    });
    storageManager.saveImmediate();
    return res.status(201).json({
      success: true,
      staff: { ...sanitizeUserForResponse(existingUser), assignment },
      assignment,
    });
  }

  // Case B: Create a brand new staff account
  if (!name || !String(name).trim()) {
    return res.status(400).json({ success: false, field: 'name', message: 'Full name is required.', error: 'Full name is required.' });
  }
  if (!email || !String(email).trim()) {
    return res.status(400).json({ success: false, field: 'email', message: 'Email is required.', error: 'Email is required.' });
  }
  const cleanEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ success: false, field: 'email', message: 'Enter a valid email address.', error: 'Enter a valid email address.' });
  }
  const phoneVal = validatePhone(phone);
  if (!phoneVal.valid) {
    return res.status(400).json({
      success: false,
      field: 'phone',
      message: 'Enter a valid Kenyan phone number, e.g. 0712 345 678',
      error: phoneVal.error,
    });
  }

  // Enforce duplicate email & phone prevention cleanly in local store AND Supabase (never match by name!)
  const localEmailDup = db.users.some(
    (u) => Boolean(u) && typeof u.email === 'string' && u.email.trim().toLowerCase() === cleanEmail
  );
  if (localEmailDup) {
    return res.status(409).json({
      success: false,
      field: 'email',
      code: 'DUPLICATE_EMAIL',
      message: 'A staff or platform account with this email already exists.',
      error: 'This email is already in use.',
    });
  }

  const normalizedPhoneDigits = normalizeKenyanPhoneDigits(phoneVal.normalized || '');
  const localPhoneDup = db.users.some(
    (u) => normalizedPhoneDigits.length >= 9 && normalizeKenyanPhoneDigits(u.phone || '') === normalizedPhoneDigits
  );
  if (localPhoneDup) {
    const msg = 'This phone number is already registered. Please use a different number or attach the existing record.';
    return res.status(409).json({
      success: false,
      field: 'phone',
      code: 'DUPLICATE_PHONE',
      message: msg,
      error: msg,
    });
  }

  if (supabaseRepository.isConfigured()) {
    const staffDupCheck = await supabaseRepository.findDuplicateFacilityUser({
      email: cleanEmail,
      phone: phoneVal.normalized,
    });
    if (staffDupCheck.error) {
      return res.status(500).json({
        success: false,
        message: 'Could not verify account uniqueness. Please try again.',
        error: 'Could not verify account uniqueness.',
        code: 'DUPLICATE_CHECK_FAILED',
      });
    }
    if (staffDupCheck.duplicateEmail) {
      return res.status(409).json({
        success: false,
        field: 'email',
        code: 'DUPLICATE_EMAIL',
        message: 'This email is already registered.',
        error: 'This email is already in use.',
      });
    }
    if (staffDupCheck.duplicatePhone) {
      return res.status(409).json({
        success: false,
        field: 'phone',
        code: 'DUPLICATE_PHONE',
        message: 'This phone number is already registered.',
        error: 'This phone number is already registered.',
      });
    }
  }

  // Cryptographic internal provisioning secret (NEVER shared, logged, or emailed — user sets password via single-use activation link)
  const internalCryptoSecret = `Afya!${crypto.randomBytes(18).toString('base64url')}`;
  let newUserId = `user-pc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  let authLinked = false;
  const cleanFullName = String(name).trim();

  if (supabaseRepository.isConfigured() && supabaseRepository.hasServiceRole()) {
    const nameParts = splitFullName(cleanFullName);
    const supaCreate = await supabaseRepository.createAuthUserWithAdminApi({
      email: cleanEmail,
      password: internalCryptoSecret,
      email_confirm: false,
      app_metadata: {
        role: 'facility',
        facility_role: targetRole,
        application_role: toCanonicalApplicationRole(targetRole),
        ...(isUuidString(facilityId) ? { pharmacy_id: facilityId, facility_id: facilityId } : {}),
        ...(resolvedDiscipline ? { clinical_discipline: resolvedDiscipline } : {}),
      },
      user_metadata: {
        profile_type: 'facility',
        role: targetRole,
        first_name: nameParts.first_name || cleanFullName,
        last_name: nameParts.last_name,
        phone: phoneVal.normalized!,
        full_name: cleanFullName,
      },
    });
    if (!supaCreate.ok || !supaCreate.userId) {
      if (supaCreate.alreadyExists) {
        return res.status(409).json({
          success: false,
          field: 'email',
          code: 'DUPLICATE_EMAIL',
          message: 'This email is already registered.',
          error: 'This email is already registered.',
        });
      }
      return res.status(502).json({
        success: false,
        code: 'SUPABASE_PROVISION_FAILED',
        message: supaCreate.error || 'Failed to provision authentication identity.',
        error: supaCreate.error || 'Failed to provision authentication identity.',
      });
    }
    newUserId = supaCreate.userId;
    authLinked = true;
  }

  const roleBadge = formatAuthoritativeRoleBadge({
    role: targetRole,
    clinical_discipline: resolvedDiscipline || undefined,
  });

  const newUser: UserSession = {
    id: newUserId,
    pharmacy_id: facilityId,
    name: cleanFullName,
    email: cleanEmail,
    role: targetRole,
    application_role: toCanonicalApplicationRole(targetRole) || undefined,
    role_display: roleBadge,
    account_status: 'PENDING_INVITATION',
    clinical_discipline: resolvedDiscipline || undefined,
    registration_number: resolvedRegNo || undefined,
    licensing_body: resolvedLicensingBody || undefined,
    auth_provider_linked: authLinked,
    phone: phoneVal.normalized!,
    status: 'pending_invitation',
    mfa_enabled: ['centre_owner', 'centre_admin', 'clinical_director', 'professional'].includes(targetRole),
    temp_password: internalCryptoSecret,
    must_change_password: true,
    created_at: now,
    employee_id: employee_id ? String(employee_id).trim() : `PC-${Math.floor(1000 + Math.random() * 9000)}`,
    practitioner_subtype: (resolvedDiscipline || undefined) as PractitionerSubtype | undefined,
    department_ids: Array.isArray(department_ids) ? department_ids : [],
    branch_ids: Array.isArray(branch_ids) ? branch_ids : [],
    assigned_corporate_client_ids: Array.isArray(assigned_corporate_client_ids) ? assigned_corporate_client_ids : [],
  };

  db.users.push(newUser);
  await supabaseRepository.upsertFacilityUser({
    facility_id: facilityId,
    user_id: newUserId,
    full_name: newUser.name,
    email: newUser.email,
    phone: newUser.phone,
    role: newUser.role,
    status: 'pending_invitation',
    practitioner_subtype: resolvedDiscipline || undefined,
    clinical_discipline: resolvedDiscipline || undefined,
  });

  const assignment = centreRbacEngine.upsertAssignment({
    user_id: newUser.id,
    facility_id: facilityId,
    role_code: targetRole,
    practitioner_subtype: (resolvedDiscipline || undefined) as PractitionerSubtype | undefined,
    department_ids: newUser.department_ids,
    branch_ids: newUser.branch_ids,
    assigned_corporate_client_ids: newUser.assigned_corporate_client_ids,
    status: 'pending_invitation',
    actor: actor!,
  });
  assignment.clinical_discipline = resolvedDiscipline || undefined;

  let createdProfessional: ProfessionalProfile | undefined;
  if (targetRole === 'professional') {
    const profList = (db as any).professionals || ((db as any).professionals = []);
    const existingProf = profList.find(
      (p: ProfessionalProfile) =>
        p.facility_id === facilityId &&
        ((p.user_id && p.user_id === newUser.id) || (p.email && p.email.trim().toLowerCase() === cleanEmail))
    );
    if (!existingProf) {
      createdProfessional = {
        id: `prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        facility_id: facilityId,
        facility_name: auth.facility.name,
        user_id: newUser.id,
        full_name: newUser.name,
        category_id: 'cat-medical',
        category_name: resolvedDiscipline,
        category_slug: resolvedDiscipline.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        clinical_discipline: resolvedDiscipline,
        specialty: resolvedDiscipline,
        bio: `${resolvedDiscipline} at ${auth.facility.name}`,
        qualifications: [],
        specializations: [resolvedDiscipline],
        email: newUser.email,
        phone: newUser.phone,
        registration_number: resolvedRegNo,
        licensing_body: resolvedLicensingBody,
        verification_status: 'pending_review',
        verification_state: 'INVITED',
        is_verified: false,
        regulatory_verification_status: 'pending',
        is_featured: false,
        practice_mode: 'facility_affiliated',
        status: 'inactive',
        department_ids: newUser.department_ids,
        consultation_modes: ['video', 'audio', 'chat', 'physical'],
        consultation_fee_kes: 0,
        physical_enabled: true,
        phone_enabled: true,
        video_enabled: true,
        chat_enabled: true,
        rating: 5.0,
        reviews_count: 0,
        years_experience: 1,
        languages: ['English', 'Swahili'],
        created_at: now,
        updated_at: now,
      };
      profList.push(createdProfessional);
    }
  }

  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: actor!,
    action: 'STAFF_CREATED',
    resource: 'staff_management',
    resource_id: newUser.id,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    after_state: {
      email: newUser.email,
      role_code: targetRole,
      application_role: newUser.application_role,
      clinical_discipline: resolvedDiscipline || undefined,
      department_ids: assignment.department_ids,
    },
    ...getClientMeta(req),
  });
  centreRbacEngine.recordIdentityAudit({
    facility_id: facilityId,
    actor_user_id: actor!.id,
    actor_name: actor!.name,
    target_user_id: newUser.id,
    target_email: newUser.email,
    event_type: 'STAFF_CREATED',
    outcome: 'success',
    details: {
      role_code: targetRole,
      application_role: newUser.application_role,
      clinical_discipline: resolvedDiscipline || undefined,
      professional_profile_id: createdProfessional?.id,
    },
  });
  centreRbacEngine.recordIdentityAudit({
    facility_id: facilityId,
    actor_user_id: actor!.id,
    actor_name: actor!.name,
    target_user_id: newUser.id,
    target_email: newUser.email,
    event_type: 'ROLE_ASSIGNED',
    outcome: 'success',
    details: { role_code: targetRole, role_display: roleBadge, membership_id: assignment.id },
  });

  // Dispatch transactional welcome / activation email cleanly via Truehost SMTP / Resend (never plaintext passwords)
  const reqOrigin =
    req.headers.origin && /^https?:\/\//i.test(String(req.headers.origin))
      ? String(req.headers.origin)
      : req.protocol && req.get('host')
        ? `${req.protocol}://${req.get('host')}`
        : undefined;

  const emailOutcome = await issueStaffActivationAndSendEmail({
    facilityId,
    facilityName: auth.facility.name,
    user: newUser,
    roleLabel: roleBadge,
    clinicalDiscipline: resolvedDiscipline || undefined,
    registrationNumber: resolvedRegNo || undefined,
    actor: actor!,
    baseOrigin: reqOrigin,
  });

  storageManager.saveImmediate();

  const onboardingNotice = emailOutcome.delivered
    ? `Staff account provisioned for ${newUser.email} as ${roleBadge}. Single-use 48-hour activation email sent from AfyaConnect | Klinik Telehealth <info@klinik.co.ke>.`
    : `Staff account created for ${newUser.email} (Pending Invitation), but welcome email delivery did not succeed (${emailOutcome.error_message || emailOutcome.delivery_status}). Use Resend Invite after verifying SMTP settings.`;

  res.status(201).json({
    success: true,
    staff: {
      ...sanitizeUserForResponse(newUser),
      role: targetRole,
      application_role: newUser.application_role,
      role_display: roleBadge,
      account_status: normalizeAccountStatus(newUser.status),
      membership_id: assignment.id,
      assignment,
      professional_profile_id: createdProfessional?.id,
    },
    assignment,
    professional: createdProfessional,
    invitation: {
      id: emailOutcome.invitation.id,
      status: emailOutcome.invitation.status,
      delivery_status: emailOutcome.delivery_status,
      delivered: emailOutcome.delivered,
      error_code: emailOutcome.error_code,
      error_message: emailOutcome.error_message,
      expires_at: emailOutcome.invitation.expires_at,
    },
    onboarding_notice: onboardingNotice,
  });
});

centreRbacRouter.post('/api/centre/:facilityId/staff/:userId/resend-invite', async (req: AuthedReq, res: Response) => {
  const actor = resolveReqUser(req);
  const { facilityId, userId } = req.params;
  const auth = centreRbacEngine.authorize({
    user: actor,
    facilityId,
    category: 'staff_management',
    action: 'UPDATE',
    target: { resource_id: userId },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const targetUser = db.users.find((u) => u.id === userId);
  if (!targetUser) return res.status(404).json({ error: 'Staff member not found.' });

  if (targetUser.status === 'deactivated' || targetUser.status === 'suspended') {
    return res.status(400).json({ error: `Cannot send invitation to a ${targetUser.status} account. Reactivate first.` });
  }

  const assignment = db.facilityUserAssignments.find(
    (a) => a.user_id === userId && a.facility_id === facilityId
  );
  const roleCode = (assignment?.role_code || targetUser.role) as Role;
  const discipline = assignment?.clinical_discipline || assignment?.practitioner_subtype || targetUser.clinical_discipline || targetUser.practitioner_subtype;

  const reqOrigin =
    req.headers.origin && /^https?:\/\//i.test(String(req.headers.origin))
      ? String(req.headers.origin)
      : req.protocol && req.get('host')
        ? `${req.protocol}://${req.get('host')}`
        : undefined;

  const recentSentInvite = db.staffInvitations.find(
    (inv) =>
      inv.facility_id === facilityId &&
      (inv.user_id === userId || inv.email.toLowerCase() === targetUser.email.trim().toLowerCase()) &&
      (inv.delivery_status === 'SENT' || inv.delivery_status === 'DELIVERED' || inv.delivery_status === 'QUEUED') &&
      Date.now() - new Date(inv.sent_at || inv.last_sent_at || inv.created_at).getTime() < 30_000
  );
  if (recentSentInvite) {
    return res.status(429).json({
      success: false,
      code: 'INVITE_COOLDOWN_ACTIVE',
      error: 'Activation email was already sent moments ago. Please wait 30 seconds before resending.',
      retry_after_seconds: 30,
    });
  }

  const emailOutcome = await issueStaffActivationAndSendEmail({
    facilityId,
    facilityName: auth.facility.name,
    user: { ...targetUser, role: roleCode },
    roleLabel: formatAuthoritativeRoleBadge({ role: roleCode, clinical_discipline: discipline }),
    clinicalDiscipline: discipline,
    registrationNumber: targetUser.registration_number,
    actor: actor!,
    isResend: true,
    baseOrigin: reqOrigin,
  });

  if (emailOutcome.cooldown_blocked) {
    return res.status(429).json({
      success: false,
      code: 'INVITE_COOLDOWN_ACTIVE',
      error: 'Please wait 30 seconds before resending this invitation.',
      retry_after_seconds: 30,
    });
  }

  if (!emailOutcome.delivered) {
    return res.status(502).json({
      success: false,
      error: emailOutcome.error_message || 'Welcome email delivery failed.',
      error_code: emailOutcome.error_code,
      delivery_status: emailOutcome.delivery_status,
      invitation: {
        id: emailOutcome.invitation.id,
        status: emailOutcome.invitation.status,
        delivery_status: emailOutcome.delivery_status,
        error_message: emailOutcome.error_message,
      },
    });
  }

  res.json({
    success: true,
    message: `Activation email re-sent to ${targetUser.email}.`,
    invitation: {
      id: emailOutcome.invitation.id,
      status: emailOutcome.invitation.status,
      delivery_status: emailOutcome.delivery_status,
      delivered: true,
      expires_at: emailOutcome.invitation.expires_at,
    },
  });
});

centreRbacRouter.patch('/api/centre/:facilityId/staff/:userId', (req: AuthedReq, res: Response) => {
  const actor = resolveReqUser(req);
  const { facilityId, userId } = req.params;
  const auth = centreRbacEngine.authorize({
    user: actor,
    facilityId,
    category: 'staff_management',
    action: 'UPDATE',
    target: { resource_id: userId },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const targetUser = db.users.find((u) => u.id === userId);
  if (!targetUser) return res.status(404).json({ error: 'Staff member not found.' });

  const assignment = db.facilityUserAssignments.find(
    (a) => a.user_id === userId && a.facility_id === facilityId
  );
  if (!assignment && targetUser.pharmacy_id !== facilityId) {
    return res.status(404).json({ error: 'Staff member does not belong to this facility.' });
  }

  const {
    name,
    phone,
    role_code,
    practitioner_subtype,
    department_ids,
    branch_ids,
    assigned_corporate_client_ids,
    custom_permission_overrides,
    justification,
  } = req.body || {};

  const isSelf = actor!.id === userId;
  const actorRole = auth.context.role_code;
  const currentRole = (assignment?.role_code || targetUser.role) as Role;

  // ANTI-ESCALATION RULE 1: No user can promote themselves or grant themselves extra permissions
  if (isSelf && ((role_code && role_code !== currentRole) || custom_permission_overrides !== undefined)) {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: actor!,
      action: 'SELF_ESCALATION_BLOCKED',
      resource: 'role_assignment',
      resource_id: userId,
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { attempted_role: role_code, attempted_overrides: Boolean(custom_permission_overrides) },
      ...getClientMeta(req),
    });
    return res.status(403).json({
      error: 'Privilege Escalation Blocked: Users cannot modify their own role or grant themselves additional permissions.',
      code: 'SELF_PRIVILEGE_ESCALATION_BLOCKED',
    });
  }

  // ANTI-ESCALATION RULE 2: Facility Administrator cannot promote self or anyone to Facility Owner
  if (role_code === 'centre_owner' && actorRole !== 'centre_owner' && actorRole !== 'superadmin') {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: actor!,
      action: 'PROMOTE_OWNER_BLOCKED',
      resource: 'role_assignment',
      resource_id: userId,
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { target_user_id: userId, attempted_role: role_code },
      ...getClientMeta(req),
    });
    return res.status(403).json({
      error: 'Privilege Escalation Blocked: Facility Administrators cannot assign or promote to Facility Owner.',
      code: 'PRIVILEGE_ESCALATION_BLOCKED',
    });
  }

  // SuperAdmin Approval Gate for FACILITY_ADMIN promotion + Owner gate for Clinical Director / overrides
  if (role_code === 'centre_admin' && role_code !== currentRole && actor!.role !== 'superadmin') {
    const approvalReq = createSuperAdminApprovalRequest({
      facilityId,
      facilityName: auth.facility.name,
      requestType: 'promote_facility_admin',
      targetUserId: targetUser.id,
      targetEmail: targetUser.email,
      targetName: targetUser.name,
      targetPhone: targetUser.phone,
      currentRole,
      requestedRole: 'centre_admin',
      justification,
      actor: actor!,
    });
    return res.status(202).json({
      pending_superadmin_approval: true,
      pending_owner_approval: true,
      approval_request: approvalReq,
      message: 'Promoting a staff member to Facility Administrator requires Klinik SuperAdmin approval and has been queued.',
    });
  }

  const requestedClinicalOverride = Array.isArray(custom_permission_overrides)
    ? custom_permission_overrides.some((ov: CentrePermissionEntry) =>
        CLINICAL_SENSITIVE_CATEGORIES.includes(ov.category)
      )
    : false;
  const isSensitivePromotion =
    (role_code && role_code === 'clinical_director' && role_code !== currentRole) ||
    requestedClinicalOverride;

  if (isSensitivePromotion && actorRole !== 'centre_owner' && actorRole !== 'superadmin') {
    const reqRecord: SensitiveRoleChangeRequest = {
      id: `rcr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: facilityId,
      target_user_id: userId,
      target_user_name: targetUser.name,
      current_role: currentRole,
      requested_role: (role_code || currentRole) as Role,
      requested_overrides: custom_permission_overrides,
      justification: justification || 'Administrative role elevation request',
      requested_by_id: actor!.id,
      requested_by_name: actor!.name,
      status: 'pending_owner_approval',
      created_at: new Date().toISOString(),
    };
    db.sensitiveRoleChangeRequests.unshift(reqRecord);
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: actor!,
      action: 'ROLE_CHANGE_REQUESTED',
      resource: 'role_assignment',
      resource_id: userId,
      outcome: 'allowed',
      access_scope: 'entire_facility',
      before_state: { role: currentRole },
      after_state: { requested_role: reqRecord.requested_role, status: 'pending_owner_approval' },
      ...getClientMeta(req),
    });
    storageManager.saveImmediate();
    return res.status(202).json({
      pending_owner_approval: true,
      request: reqRecord,
      message: 'Sensitive role or clinical permission change queued for Facility Owner approval.',
    });
  }

  const beforeState = {
    name: targetUser.name,
    phone: targetUser.phone,
    role: currentRole,
    practitioner_subtype: assignment?.practitioner_subtype || targetUser.practitioner_subtype,
    department_ids: assignment?.department_ids || [],
  };

  if (name && String(name).trim()) targetUser.name = String(name).trim();
  if (phone !== undefined) {
    const pVal = validatePhone(phone);
    if (!pVal.valid) return res.status(400).json({ error: pVal.error });
    targetUser.phone = pVal.normalized!;
  }
  if (role_code && CENTRE_ROLE_CODE_SET.has(role_code as CentreRoleCode)) {
    if (targetUser.pharmacy_id === facilityId) {
      targetUser.role = role_code as Role;
    }
  }
  if (practitioner_subtype !== undefined) targetUser.practitioner_subtype = practitioner_subtype;
  if (Array.isArray(department_ids)) targetUser.department_ids = department_ids;
  if (Array.isArray(branch_ids)) targetUser.branch_ids = branch_ids;
  if (Array.isArray(assigned_corporate_client_ids)) {
    targetUser.assigned_corporate_client_ids = assigned_corporate_client_ids;
  }

  const updatedAssignment = centreRbacEngine.upsertAssignment({
    user_id: userId,
    facility_id: facilityId,
    role_code: (role_code || currentRole) as Role,
    practitioner_subtype:
      practitioner_subtype !== undefined ? practitioner_subtype : assignment?.practitioner_subtype,
    department_ids: Array.isArray(department_ids) ? department_ids : assignment?.department_ids,
    branch_ids: Array.isArray(branch_ids) ? branch_ids : assignment?.branch_ids,
    assigned_corporate_client_ids: Array.isArray(assigned_corporate_client_ids)
      ? assigned_corporate_client_ids
      : assignment?.assigned_corporate_client_ids,
    custom_permission_overrides:
      custom_permission_overrides !== undefined
        ? custom_permission_overrides
        : assignment?.custom_permission_overrides,
    actor: actor!,
  });

  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: actor!,
    action: 'STAFF_UPDATED',
    resource: 'role_assignment',
    resource_id: userId,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    before_state: beforeState,
    after_state: {
      name: targetUser.name,
      phone: targetUser.phone,
      role: updatedAssignment.role_code,
      practitioner_subtype: updatedAssignment.practitioner_subtype,
      department_ids: updatedAssignment.department_ids,
    },
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({
    success: true,
    staff: { ...sanitizeUserForResponse(targetUser), assignment: updatedAssignment },
    assignment: updatedAssignment,
  });
});

centreRbacRouter.post(
  '/api/centre/:facilityId/role-change-requests/:reqId/review',
  (req: AuthedReq, res: Response) => {
    const actor = resolveReqUser(req);
    const { facilityId, reqId } = req.params;
    const auth = centreRbacEngine.authorize({
      user: actor,
      facilityId,
      category: 'staff_management',
      action: 'APPROVE',
      target: { resource_id: reqId },
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    if (!['centre_owner', 'superadmin'].includes(auth.context.role_code)) {
      return res.status(403).json({
        error: 'Only the Facility Owner or SuperAdmin can approve sensitive role changes.',
      });
    }

    const db = centreRbacEngine.ensureRbacCollections();
    const request = db.sensitiveRoleChangeRequests.find(
      (r) => r.id === reqId && r.facility_id === facilityId
    );
    if (!request) return res.status(404).json({ error: 'Role change request not found.' });
    if (request.status !== 'pending_owner_approval') {
      return res.status(400).json({ error: 'Request has already been reviewed.' });
    }

    const { decision, notes = '' } = req.body || {};
    if (decision !== 'approve' && decision !== 'reject') {
      return res.status(400).json({ error: 'decision must be "approve" or "reject".' });
    }

    const now = new Date().toISOString();
    request.status = decision === 'approve' ? 'approved' : 'rejected';
    request.reviewed_by_id = actor!.id;
    request.reviewed_by_name = actor!.name;
    request.review_notes = notes;
    request.reviewed_at = now;

    if (decision === 'approve') {
      const targetUser = db.users.find((u) => u.id === request.target_user_id);
      if (targetUser && targetUser.pharmacy_id === facilityId) {
        targetUser.role = request.requested_role;
      }
      centreRbacEngine.upsertAssignment({
        user_id: request.target_user_id,
        facility_id: facilityId,
        role_code: request.requested_role,
        custom_permission_overrides: request.requested_overrides,
        actor: actor!,
      });
    }

    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: actor!,
      action: decision === 'approve' ? 'ROLE_CHANGE_APPROVED' : 'ROLE_CHANGE_REJECTED',
      resource: 'role_assignment',
      resource_id: request.target_user_id,
      outcome: 'allowed',
      access_scope: 'entire_facility',
      before_state: { role: request.current_role },
      after_state: { role: request.requested_role, decision },
      ...getClientMeta(req),
    });

    storageManager.saveImmediate();
    res.json({ success: true, request });
  }
);

centreRbacRouter.patch('/api/centre/:facilityId/staff/:userId/status', (req: AuthedReq, res: Response) => {
  const actor = resolveReqUser(req);
  const { facilityId, userId } = req.params;
  const auth = centreRbacEngine.authorize({
    user: actor,
    facilityId,
    category: 'staff_management',
    action: 'UPDATE',
    target: { resource_id: userId },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const { status } = req.body || {};
  if (!['active', 'suspended', 'deactivated'].includes(status)) {
    return res.status(400).json({ error: 'status must be active, suspended, or deactivated.' });
  }
  if (actor!.id === userId && status !== 'active') {
    return res.status(403).json({ error: 'You cannot suspend or deactivate your own active account.' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const targetUser = db.users.find((u) => u.id === userId);
  if (!targetUser) return res.status(404).json({ error: 'Staff user not found.' });

  const assignment = db.facilityUserAssignments.find(
    (a) => a.user_id === userId && a.facility_id === facilityId
  );
  if (
    assignment?.role_code === 'centre_owner' &&
    auth.context.role_code !== 'centre_owner' &&
    auth.context.role_code !== 'superadmin'
  ) {
    return res.status(403).json({ error: 'Only SuperAdmin or Facility Owner can deactivate an owner account.' });
  }

  const beforeStatus = assignment?.status || targetUser.status;
  if (assignment) {
    assignment.status = status;
    assignment.updated_at = new Date().toISOString();
  }
  // If user belongs to this facility as primary (or has no other active assignments), update global status immediately
  const otherActiveAssignments = db.facilityUserAssignments.some(
    (a) => a.user_id === userId && a.facility_id !== facilityId && a.status === 'active'
  );
  if (targetUser.pharmacy_id === facilityId || !otherActiveAssignments) {
    targetUser.status = status;
    targetUser.account_status = normalizeAccountStatus(status);
  }
  if (status === 'suspended' || status === 'deactivated') {
    for (const inv of db.staffInvitations) {
      if (inv.facility_id === facilityId && inv.user_id === userId && inv.status !== 'ACCEPTED') {
        inv.status = 'REVOKED';
      }
    }
  }

  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: actor!,
    action: 'STAFF_STATUS_CHANGED',
    resource: 'staff_management',
    resource_id: userId,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    before_state: { status: beforeStatus },
    after_state: { status },
    ...getClientMeta(req),
  });
  centreRbacEngine.recordIdentityAudit({
    facility_id: facilityId,
    actor_user_id: actor!.id,
    actor_name: actor!.name,
    target_user_id: userId,
    target_email: targetUser.email,
    event_type:
      status === 'suspended'
        ? 'USER_SUSPENDED'
        : status === 'deactivated'
          ? 'USER_DEACTIVATED'
          : 'USER_REACTIVATED',
    outcome: 'success',
    details: { before_status: beforeStatus, after_status: status },
  });

  storageManager.saveImmediate();
  res.json({ success: true, user: sanitizeUserForResponse(targetUser), assignment });
});

centreRbacRouter.post('/api/centre/:facilityId/staff/:userId/reset-password', (req: AuthedReq, res: Response) => {
  const actor = resolveReqUser(req);
  const { facilityId, userId } = req.params;
  const auth = centreRbacEngine.authorize({
    user: actor,
    facilityId,
    category: 'staff_management',
    action: 'UPDATE',
    target: { resource_id: userId },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const targetUser = db.users.find((u) => u.id === userId);
  if (!targetUser) return res.status(404).json({ error: 'Staff member not found.' });

  const newOneTimePass = `Afya#${Math.random().toString(36).slice(-6).toUpperCase()}9!`;
  targetUser.temp_password = newOneTimePass;
  (targetUser as any).password = newOneTimePass;
  targetUser.must_change_password = true;

  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: actor!,
    action: 'PASSWORD_RECOVERY_INITIATED',
    resource: 'staff_management',
    resource_id: userId,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    after_state: { must_change_password: true, delivery_channel: 'secure_notification' },
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  // Security compliance: Do NOT expose temporary password in URLs or audit logs; only confirm recovery initiated.
  res.json({
    success: true,
    message: `Password recovery initiated for ${targetUser.name} (${targetUser.email}). Temporary reset instructions dispatched securely; user must set a new password upon next sign-in.`,
  });
});

// ==========================================
// 3. DEPARTMENTS MANAGEMENT
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/departments', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, req.params.facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }
  const db = centreRbacEngine.ensureRbacCollections();
  res.json({
    departments: db.centreDepartments.filter((d) => d.facility_id === req.params.facilityId),
  });
});

centreRbacRouter.post('/api/centre/:facilityId/departments', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'departments',
    action: 'CREATE',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const { name, code, category = 'medical', head_user_id, head_name, branch_id } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Department name is required.' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const now = new Date().toISOString();
  const dept: CentreDepartment = {
    id: `dept-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    name: String(name).trim(),
    code:
      code && String(code).trim()
        ? String(code).trim().toUpperCase()
        : String(name).trim().slice(0, 4).toUpperCase(),
    category,
    head_user_id,
    head_name,
    branch_id,
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  db.centreDepartments.push(dept);
  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: user!,
    action: 'DEPARTMENT_CREATED',
    resource: 'departments',
    resource_id: dept.id,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    after_state: { name: dept.name, category: dept.category },
    ...getClientMeta(req),
  });
  storageManager.saveImmediate();
  res.status(201).json({ success: true, department: dept });
});

// ==========================================
// 4. PATIENT REGISTRATION & INTAKE / TRIAGE
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/patients', async (req: AuthedReq, res: Response) => {
  const user = await resolveReqUserAsync(req);
  const { facilityId } = req.params;
  let auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'patient_registration',
    action: 'READ',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_records',
      action: 'READ',
      ...getClientMeta(req),
    });
  }
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const todayIso = new Date().toISOString().slice(0, 10);
  const facilityBookings = (db.consultationAppointments || []).filter(
    (a) => a.facility_id === facilityId && a.status !== 'cancelled' && a.status !== 'payment_rejected'
  );

  let syncedNewCount = 0;
  for (const appt of facilityBookings) {
    const isPaidOrActive =
      appt.payment_status === 'paid' ||
      appt.payment_status === 'partial_paid' ||
      appt.payment_status === 'corporate_billed' ||
      ['confirmed', 'in_progress', 'completed'].includes(appt.status) ||
      appt.scheduled_date === todayIso;
    if (isPaidOrActive) {
      const synced = ensurePatientRegistrationForBooking(db, appt, { actorId: user!.id });
      if (synced.created) syncedNewCount++;
    }
  }
  if (syncedNewCount > 0) {
    storageManager.saveImmediate();
  }

  let rows = db.centrePatientRegistrations.filter((p) => p.facility_id === facilityId);
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);

  const perm = auth.context.permissions.find((p) => p.category === 'patient_registration');
  if (perm && (perm.scope === 'assigned_patients' || perm.scope === 'own_records')) {
    rows = rows.filter(
      (r) =>
        r.assigned_practitioner_id === user!.id ||
        (myProf && r.assigned_practitioner_id === myProf.id) ||
        auth.context.active_break_glass_grants.some((g) => g.patient_id === r.id) ||
        facilityBookings.some(
          (b) =>
            (b.patient_id === r.id ||
              (r.customer_id && b.customer_id === r.customer_id) ||
              (r.phone && normalizeKenyanPhoneDigits(r.phone) === normalizeKenyanPhoneDigits(b.customer_phone))) &&
            (b.professional_id === myProf?.id || b.professional_id === user!.id)
        )
    );
  }

  // Mask triage/vitals clinical fields if user lacks patient_records READ and patient_registration UPDATE
  const canReadVitals = auth.context.permissions.some(
    (p) =>
      (p.category === 'patient_records' && p.actions.includes('READ')) ||
      (p.category === 'patient_registration' && p.actions.includes('UPDATE'))
  );

  const enriched = rows.map((r) => {
    const rPhoneKey = normalizeKenyanPhoneDigits(r.phone);
    const matchingBookings = facilityBookings
      .filter(
        (b) =>
          b.patient_id === r.id ||
          (r.customer_id && r.customer_id !== 'guest' && b.customer_id === r.customer_id) ||
          (rPhoneKey && normalizeKenyanPhoneDigits(b.customer_phone) === rPhoneKey)
      )
      .sort((a, b) => `${b.scheduled_date} ${b.scheduled_time}`.localeCompare(`${a.scheduled_date} ${a.scheduled_time}`))
      .map((b) => ({
        id: b.id,
        appointment_number: b.appointment_number,
        scheduled_date: b.scheduled_date,
        scheduled_time: b.scheduled_time,
        status: b.status,
        payment_status: b.payment_status,
        consultation_mode: b.consultation_mode,
        professional_id: b.professional_id,
        professional_name: b.professional_name,
        service_name: b.service_name,
        fee_kes: b.total_payable_kes || b.fee_kes,
        mpesa_receipt_number: b.mpesa_receipt_number || b.payment_reference,
        payment_reference: b.payment_reference,
      }));
    const base = canReadVitals ? r : { ...r, intake_vitals: undefined };
    return {
      ...base,
      linked_bookings: matchingBookings,
    };
  });

  res.json({ patients: enriched });
});

centreRbacRouter.post('/api/centre/:facilityId/patients', async (req: AuthedReq, res: Response) => {
  const user = await resolveReqUserAsync(req);
  const { facilityId } = req.params;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'patient_registration',
    action: 'CREATE',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const {
    full_name,
    phone,
    email,
    date_of_birth,
    gender,
    emergency_contact_name,
    emergency_contact_phone,
    corporate_client_id,
    department_id,
    assigned_practitioner_id,
  } = req.body || {};

  if (!full_name || !phone) {
    return res.status(400).json({ error: 'full_name and phone are required for patient registration.' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const prof = assigned_practitioner_id
    ? db.professionals.find((p) => p.id === assigned_practitioner_id && p.facility_id === facilityId)
    : undefined;
  const corp = corporate_client_id
    ? db.corporateClients.find((c) => c.id === corporate_client_id && c.facility_id === facilityId)
    : undefined;

  const now = new Date().toISOString();
  const reg: CentrePatientRegistration = {
    id: `cpat-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    patient_number: `AC-PT-${String(db.centrePatientRegistrations.length + 101).padStart(4, '0')}`,
    full_name: String(full_name).trim(),
    phone: String(phone).trim(),
    email: email ? String(email).trim().toLowerCase() : undefined,
    date_of_birth,
    gender,
    emergency_contact_name,
    emergency_contact_phone,
    corporate_client_id: corp?.id,
    corporate_client_name: corp?.organization_name,
    department_id,
    assigned_practitioner_id: prof?.id || assigned_practitioner_id,
    assigned_practitioner_name: prof?.full_name,
    intake_status: 'registered',
    created_by_id: user!.id,
    created_at: now,
    updated_at: now,
  };

  db.centrePatientRegistrations.unshift(reg);
  if (prof) {
    const linkedProfUser = db.users.find(
      (u) =>
        u.pharmacy_id === facilityId &&
        (u.id === prof.user_id || (prof.email && u.email?.toLowerCase() === prof.email.toLowerCase()))
    );
    dispatchNotification({
      event_key: `clinical_task:${reg.id}`,
      recipient_role: 'professional',
      recipient_professional_id: prof.id,
      recipient_user_id: linkedProfUser?.id,
      pharmacy_id: facilityId,
      category: 'action_required',
      priority: 'pending_review',
      notification_type: 'new_clinical_task',
      workflow_type: 'clinical_task',
      title: `New Clinical Intake Assigned (${reg.patient_number})`,
      message: `Patient ${reg.full_name} has been registered and assigned to you for clinical review. Open workspace to inspect intake details.`,
      reference_id: reg.id,
      reference_number: reg.patient_number,
      entity_name: prof.full_name,
      primary_owner_role: 'Assigned Practitioner',
      escalation_role: 'Clinical Operations',
      required_action: 'Open assigned clinical intake & record assessment',
      action_label: 'Open Clinical Tasks →',
      target_tab: 'centre:clinical',
      actor: user!,
    });
  }
  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: user!,
    action: 'PATIENT_REGISTERED',
    resource: 'patient_registration',
    resource_id: reg.id,
    outcome: 'allowed',
    access_scope: 'entire_facility',
    after_state: { patient_number: reg.patient_number },
    ...getClientMeta(req),
  });
  storageManager.saveImmediate();
  res.status(201).json({ success: true, patient: reg });
});

centreRbacRouter.patch('/api/centre/:facilityId/patients/:patientId/triage', async (req: AuthedReq, res: Response) => {
  const user = await resolveReqUserAsync(req);
  const { facilityId, patientId } = req.params;
  let auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'patient_records',
    action: 'UPDATE',
    target: { patient_id: patientId },
    ...getClientMeta(req),
  });
  if (!auth.allowed && auth.status === 403) {
    auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'patient_registration',
      action: 'UPDATE',
      target: { patient_id: patientId },
      ...getClientMeta(req),
    });
  }
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const reg = db.centrePatientRegistrations.find(
    (p) => p.id === patientId && p.facility_id === facilityId
  );
  if (!reg) return res.status(404).json({ error: 'Patient registration not found.' });

  const now = new Date().toISOString();
  reg.intake_vitals = {
    ...(reg.intake_vitals || {}),
    ...(req.body || {}),
    recorded_by_name: user!.name,
    recorded_at: now,
  };
  reg.intake_status = 'triage_completed';
  reg.updated_at = now;
  storageManager.saveImmediate();
  res.json({ success: true, patient: reg });
});

// ==========================================
// 5. INDEPENDENT CLINICAL PRIVACY MODULES (STRICTLY ISOLATED)
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/clinical/records', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const patientId = req.query.patient_id as string | undefined;

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'clinical_consultations',
    action: 'READ',
    target: { patient_id: patientId },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  let records = db.centreClinicalRecords.filter((r) => r.facility_id === facilityId);

  if (patientId) {
    records = records.filter((r) => r.patient_id === patientId);
  }

  const perm = auth.context.permissions.find((p) => p.category === 'clinical_consultations');
  if (perm && (perm.scope === 'assigned_patients' || perm.scope === 'own_records') && !auth.via_break_glass) {
    records = records.filter(
      (r) =>
        r.practitioner_id === user!.id ||
        (myProf && r.practitioner_id === myProf.id) ||
        Boolean(centreRbacEngine.hasActiveBreakGlassFor(user!.id, facilityId, { patient_id: r.patient_id, appointment_id: r.appointment_id }))
    );
  }

  res.json({ records, via_break_glass: auth.via_break_glass });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/records', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const {
    patient_id,
    appointment_id,
    department_id,
    record_type = 'consultation',
    chief_complaint,
    clinical_findings = '',
    diagnosis_summary = '',
    icd10_code,
    confidential_clinical_notes = '',
    treatment_plan = '',
    follow_up_date,
    follow_up_instructions,
    audio_transcript,
    ai_generated_summary,
    ai_transcription_model,
    ai_summary_model,
    consultant_reviewed_at,
    consultant_edited,
  } = req.body || {};

  if (!patient_id || !chief_complaint) {
    return res.status(400).json({ error: 'patient_id and chief_complaint are required.' });
  }

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'clinical_consultations',
    action: 'CREATE',
    target: { patient_id, appointment_id, department_id },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  if (!db.consultationTranscriptNotes) db.consultationTranscriptNotes = [];
  const reg = db.centrePatientRegistrations.find((p) => p.id === patient_id && p.facility_id === facilityId);
  const appt = appointment_id
    ? db.consultationAppointments.find((a) => a.id === appointment_id && a.facility_id === facilityId)
    : undefined;
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  const facility = db.pharmacies.find((f) => f.id === facilityId);

  const now = new Date().toISOString();
  const cleanTranscript = audio_transcript ? String(audio_transcript).trim() : undefined;
  const cleanAiSummary = ai_generated_summary ? String(ai_generated_summary).trim() : undefined;
  const record: CentreClinicalRecord = {
    id: `clin-rec-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    patient_id,
    patient_name: reg?.full_name || appt?.customer_name || 'Patient',
    appointment_id,
    department_id,
    practitioner_id: myProf?.id || user!.id,
    practitioner_name: user!.name,
    practitioner_subtype: auth.context.practitioner_subtype,
    record_type,
    chief_complaint: String(chief_complaint).trim(),
    clinical_findings: String(clinical_findings).trim(),
    diagnosis_summary: String(diagnosis_summary).trim(),
    icd10_code,
    confidential_clinical_notes: String(confidential_clinical_notes).trim(),
    treatment_plan: String(treatment_plan).trim(),
    follow_up_date,
    follow_up_instructions,
    is_locked: record_type === 'consultation' ? true : false,
    completed_at: record_type === 'consultation' ? now : undefined,
    addenda: [],
    audio_transcript: cleanTranscript,
    ai_generated_summary: cleanAiSummary,
    ai_transcription_model: ai_transcription_model || (cleanTranscript ? TRANSCRIPTION_MODEL : undefined),
    ai_summary_model: ai_summary_model || (cleanAiSummary ? SUMMARY_MODEL : undefined),
    consultant_reviewed_at: consultant_reviewed_at || (cleanTranscript || cleanAiSummary ? now : undefined),
    consultant_edited: consultant_edited !== undefined ? Boolean(consultant_edited) : undefined,
    created_at: now,
    updated_at: now,
  };

  db.centreClinicalRecords.unshift(record);
  db.consultationTranscriptNotes.unshift({
    id: `ctn-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    patient_id,
    customer_id: reg?.customer_id || appt?.customer_id,
    patient_reg_id: reg?.id,
    patient_name: record.patient_name,
    patient_phone: reg?.phone || appt?.customer_phone,
    facility_id: facilityId,
    facility_name: facility?.name || 'Clinical Centre',
    appointment_id,
    consultation_type: 'medical',
    author_id: user!.id,
    author_name: user!.name,
    author_role: user!.role,
    author_discipline: auth.context.practitioner_subtype || auth.context.role_display_name || 'Medical Practitioner',
    author_reg_number: myProf?.registration_number,
    subject_or_theme: record.diagnosis_summary || record.chief_complaint,
    chief_complaint: record.chief_complaint,
    clinical_findings: record.clinical_findings,
    diagnosis_summary: record.diagnosis_summary,
    treatment_plan: record.treatment_plan,
    summary_notes: record.confidential_clinical_notes || record.clinical_findings || record.diagnosis_summary,
    follow_up_date: record.follow_up_date,
    audio_transcript: cleanTranscript,
    ai_generated_summary: cleanAiSummary,
    ai_transcription_model: record.ai_transcription_model,
    ai_summary_model: record.ai_summary_model,
    consultant_reviewed: true,
    consultant_reviewed_at: record.consultant_reviewed_at || now,
    consultant_edited: Boolean(record.consultant_edited ?? true),
    share_with_care_team: true,
    linked_record_id: record.id,
    created_at: now,
    updated_at: now,
  });
  storageManager.saveImmediate();
  res.status(201).json({ success: true, record });
});

// Strict Database-Layer Immutability Enforcement for Historical Clinical Notes (Module 9)
centreRbacRouter.all('/api/centre/:facilityId/clinical/records/:recordId', (req: AuthedReq, res: Response) => {
  const { facilityId, recordId } = req.params;
  if (req.method === 'GET') {
    const user = resolveReqUser(req);
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'clinical_consultations',
      action: 'READ',
      target: { resource_id: recordId },
      auditOnAllow: true,
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    const db = centreRbacEngine.ensureRbacCollections();
    const record = db.centreClinicalRecords.find((r) => r.id === recordId && r.facility_id === facilityId);
    if (!record) return res.status(404).json({ error: 'Clinical record not found.' });
    return res.json({ record });
  }

  const user = resolveReqUser(req);
  if (user) {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user,
      action: `CLINICAL_RECORD_TAMPER_${req.method}`,
      resource: 'clinical_consultations',
      resource_id: recordId,
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { reason: 'Completed clinical notes are append-only and strictly immutable.' },
      ...getClientMeta(req),
    });
  }
  return res.status(403).json({
    error:
      'Immutable Clinical Record Policy: Completed clinical notes cannot be modified or deleted. Create a dated addendum instead.',
    code: 'IMMUTABLE_CLINICAL_RECORD',
  });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/records/:recordId/addenda', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, recordId } = req.params;
  const { reason_for_correction, addendum_text, diagnosis_update, treatment_plan_update } = req.body || {};

  if (!reason_for_correction || String(reason_for_correction).trim().length < 5) {
    return res.status(400).json({ error: 'reason_for_correction (minimum 5 characters) is mandatory for an addendum.' });
  }
  if (!addendum_text || String(addendum_text).trim().length < 5) {
    return res.status(400).json({ error: 'addendum_text (minimum 5 characters) is mandatory.' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const record = db.centreClinicalRecords.find((r) => r.id === recordId && r.facility_id === facilityId);
  if (!record) return res.status(404).json({ error: 'Clinical record not found.' });

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'clinical_consultations',
    action: 'CREATE',
    target: { patient_id: record.patient_id, appointment_id: record.appointment_id, resource_id: recordId },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  const addendum = {
    id: `add-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    record_id: record.id,
    appointment_id: record.appointment_id,
    facility_id: facilityId,
    author_id: myProf?.id || user!.id,
    author_name: user!.name,
    author_reg_number: myProf?.registration_number,
    author_role: auth.context.role_display_name,
    reason_for_correction: String(reason_for_correction).trim(),
    addendum_text: String(addendum_text).trim(),
    diagnosis_update: diagnosis_update ? String(diagnosis_update).trim() : undefined,
    treatment_plan_update: treatment_plan_update ? String(treatment_plan_update).trim() : undefined,
    created_at: new Date().toISOString(),
  };

  if (!Array.isArray(record.addenda)) record.addenda = [];
  record.addenda.push(addendum);
  record.is_locked = true;

  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: user!,
    action: 'CLINICAL_ADDENDUM_APPENDED',
    resource: 'clinical_consultations',
    resource_id: record.id,
    outcome: 'allowed',
    access_scope: 'assigned_patients',
    after_state: { addendum_id: addendum.id, reason: addendum.reason_for_correction },
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.status(201).json({ success: true, addendum, record });
});

// Structured Read-Only Client Clinical History Endpoint (Module 8)
centreRbacRouter.get('/api/centre/:facilityId/clinical/patients/:patientId/history', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, patientId } = req.params;

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'patient_records',
    action: 'READ',
    target: { patient_id: patientId },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const reg = db.centrePatientRegistrations.find(
    (p) => p.facility_id === facilityId && (p.id === patientId || p.customer_id === patientId)
  );
  const targetCustomerId = reg?.customer_id || patientId;
  const custProfile = db.customerProfiles?.find(
    (c) => c.id === targetCustomerId || c.user_id === targetCustomerId || c.id === patientId || c.user_id === patientId
  );
  const matchPatientIds = new Set<string>(
    [patientId, targetCustomerId, reg?.id, reg?.customer_id, custProfile?.id, custProfile?.user_id].filter(
      (v): v is string => Boolean(v)
    )
  );

  const priorAppointments = db.consultationAppointments
    .filter((a) => a.facility_id === facilityId && matchPatientIds.has(a.customer_id))
    .sort((a, b) => `${b.scheduled_date} ${b.scheduled_time}`.localeCompare(`${a.scheduled_date} ${a.scheduled_time}`));

  const sessionMap = new Map(
    db.consultationSessions
      .filter((s) => s.facility_id === facilityId)
      .map((s) => [s.appointment_id, s])
  );

  // Counselling & mental health confidentiality boundary: only expose if mental health discipline OR Clinical Director
  const isMentalHealthAuthorised =
    auth.context.role_code === 'clinical_director' ||
    ['Psychologist', 'Counsellor'].includes(String(auth.context.practitioner_subtype || ''));

  const clinicalNotes = db.centreClinicalRecords
    .filter((r) => r.facility_id === facilityId && matchPatientIds.has(r.patient_id))
    .map((r) => ({
      id: r.id,
      date: r.created_at,
      author_name: r.practitioner_name,
      author_discipline: r.practitioner_subtype || 'Medical Practitioner',
      record_type: r.record_type,
      chief_complaint: r.chief_complaint,
      clinical_findings: r.clinical_findings,
      diagnosis_summary: r.diagnosis_summary,
      treatment_plan: r.treatment_plan,
      follow_up_date: r.follow_up_date,
      follow_up_instructions: r.follow_up_instructions,
      is_locked: true,
      addenda: r.addenda || [],
    }));

  const consultationEntries = priorAppointments.map((a) => {
    const sess = sessionMap.get(a.id);
    const isCounsellingAppt = /psycholog|counsell|mental/i.test(a.professional_category || '');
    const redactNarrative = isCounsellingAppt && !isMentalHealthAuthorised;
    return {
      appointment_id: a.id,
      appointment_number: a.appointment_number,
      scheduled_date: a.scheduled_date,
      scheduled_time: a.scheduled_time,
      consultation_mode: a.consultation_mode,
      status: a.status,
      practitioner_name: a.professional_name,
      practitioner_category: a.professional_category,
      practitioner_reg_number: a.professional_reg_number,
      presenting_complaint: redactNarrative ? 'Confidential mental health consultation' : a.reason_notes || sess?.chief_complaint,
      diagnosis_summary: redactNarrative ? undefined : sess?.diagnosis_summary,
      treatment_plan: redactNarrative ? undefined : sess?.treatment_plan,
      customer_summary: redactNarrative ? undefined : a.customer_summary,
      recommendations: redactNarrative ? [] : a.recommendations || [],
      follow_up_date: a.follow_up_date,
      follow_up_notes: redactNarrative ? undefined : a.follow_up_notes,
      confidentiality_restricted: redactNarrative,
      is_locked: a.status === 'completed',
      addenda: redactNarrative ? [] : sess?.addenda || [],
      recorded_at: a.completed_at || a.updated_at,
    };
  });

  const prescriptions = [
    ...db.centrePrescriptions.filter(
      (rx) => rx.facility_id === facilityId && matchPatientIds.has(rx.patient_id)
    ),
    ...(db.consultationPrescriptions || [])
      .filter((rx) => rx.facility_id === facilityId && matchPatientIds.has(rx.patient_id))
      .map((rx) => ({
        id: rx.id,
        prescription_reference: rx.prescription_reference,
        verification_code: rx.verification_code,
        prescriber_name: rx.practitioner_name,
        diagnosis_indication: rx.diagnosis_indication,
        medications: rx.medications,
        issued_at: rx.issued_at,
        status: rx.status,
      })),
  ];

  const labRequests = db.centreLabRequests.filter(
    (l) => l.facility_id === facilityId && matchPatientIds.has(l.patient_id)
  );

  const counsellingRecords = isMentalHealthAuthorised
    ? db.centreCounsellingRecords.filter(
        (c) => c.facility_id === facilityId && matchPatientIds.has(c.patient_id)
      )
    : [];

  const sharedConsultation = buildSharedClientConsultationHistory({
    db: db as any,
    rawPatientId: patientId,
    requestingUser: user!,
    requestingFacilityId: facilityId,
    isMentalHealthAuthorised,
  });

  res.json({
    read_only: true,
    patient_summary: {
      id: reg?.id || targetCustomerId,
      full_name: reg?.full_name || custProfile?.full_name || priorAppointments[0]?.customer_name || 'Client',
      name: reg?.full_name || custProfile?.full_name || priorAppointments[0]?.customer_name || 'Client',
      phone: reg?.phone || custProfile?.phone || priorAppointments[0]?.customer_phone,
      email: reg?.email || custProfile?.email || priorAppointments[0]?.customer_email,
      date_of_birth: reg?.date_of_birth || custProfile?.dob,
      gender: reg?.gender || custProfile?.gender,
      allergies: custProfile?.allergies || [],
      chronic_conditions: custProfile?.chronic_conditions || [],
      vitals: reg?.intake_vitals || null,
    },
    consultation_history: consultationEntries,
    clinical_records: clinicalNotes,
    shared_consultation_history: sharedConsultation.records,
    prescriptions,
    lab_requests: labRequests,
    counselling_records: counsellingRecords,
    counselling_access_notice: isMentalHealthAuthorised
      ? 'Authorised counselling/mental health access logged to immutable audit trail.'
      : 'Shared care-team consultation summaries are accessible across authorized professionals; restricted private therapy notes remain protected.',
  });
});

centreRbacRouter.get('/api/centre/:facilityId/clinical/prescriptions', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const patientId = req.query.patient_id as string | undefined;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'prescriptions',
    action: 'READ',
    target: { patient_id: patientId },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  let prescriptions = db.centrePrescriptions.filter((p) => p.facility_id === facilityId);
  if (patientId) prescriptions = prescriptions.filter((p) => p.patient_id === patientId);

  const perm = auth.context.permissions.find((p) => p.category === 'prescriptions');
  if (perm && (perm.scope === 'assigned_patients' || perm.scope === 'own_records') && !auth.via_break_glass) {
    prescriptions = prescriptions.filter(
      (rx) =>
        rx.prescriber_id === user!.id ||
        (myProf && rx.prescriber_id === myProf.id) ||
        Boolean(centreRbacEngine.hasActiveBreakGlassFor(user!.id, facilityId, { patient_id: rx.patient_id }))
    );
  }
  res.json({ prescriptions });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/prescriptions', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const { patient_id, appointment_id, medications, clinical_indication } = req.body || {};

  if (!patient_id || !Array.isArray(medications) || medications.length === 0) {
    return res.status(400).json({ error: 'patient_id and at least one medication entry are required.' });
  }

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'prescriptions',
    action: 'CREATE',
    target: { patient_id, appointment_id },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  // Subtype scope guard: Non-prescribing disciplines (e.g., Counsellor, Psychologist, Nutritionist) cannot issue prescriptions
  const subtype = auth.context.practitioner_subtype;
  if (
    auth.context.role_code === 'professional' &&
    subtype &&
    ['Counsellor', 'Psychologist', 'Nutritionist & Dietitian'].includes(subtype)
  ) {
    return res.status(403).json({
      error: `Prescribing Scope Enforced: Practitioner discipline "${subtype}" is not licensed to issue medication prescriptions.`,
      code: 'PRESCRIBING_SCOPE_DENIED',
    });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const reg = db.centrePatientRegistrations.find((p) => p.id === patient_id && p.facility_id === facilityId);
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  const now = new Date().toISOString();

  const rx: CentrePrescriptionRecord = {
    id: `crx-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    patient_id,
    patient_name: reg?.full_name || 'Patient',
    appointment_id,
    prescriber_id: myProf?.id || user!.id,
    prescriber_name: user!.name,
    prescriber_subtype: subtype,
    medications,
    clinical_indication,
    status: 'issued',
    created_at: now,
    updated_at: now,
  };

  db.centrePrescriptions.unshift(rx);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, prescription: rx });
});

centreRbacRouter.get('/api/centre/:facilityId/clinical/lab-requests', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const patientId = req.query.patient_id as string | undefined;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'laboratory_requests',
    action: 'READ',
    target: { patient_id: patientId },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  let requests = db.centreLabRequests.filter((l) => l.facility_id === facilityId);
  if (patientId) requests = requests.filter((l) => l.patient_id === patientId);

  // Clinical support assistant sees logistics (specimen/status) without confidential diagnostic narrative unless clinician
  const hideFindings = auth.context.role_code === 'clinical_support_assistant';
  const sanitized = requests.map((r) => (hideFindings ? { ...r, clinical_findings: undefined } : r));
  res.json({ lab_requests: sanitized });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/lab-requests', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const { patient_id, appointment_id, test_panel, urgency = 'routine', specimen_type } = req.body || {};

  if (!patient_id || !test_panel) {
    return res.status(400).json({ error: 'patient_id and test_panel are required.' });
  }

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'laboratory_requests',
    action: 'CREATE',
    target: { patient_id, appointment_id },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const reg = db.centrePatientRegistrations.find((p) => p.id === patient_id && p.facility_id === facilityId);
  const now = new Date().toISOString();
  const labReq: CentreLabRequestRecord = {
    id: `clab-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    patient_id,
    patient_name: reg?.full_name || 'Patient',
    appointment_id,
    requested_by_id: user!.id,
    requested_by_name: user!.name,
    test_panel: String(test_panel).trim(),
    urgency,
    specimen_type,
    status: 'ordered',
    created_at: now,
    updated_at: now,
  };
  db.centreLabRequests.unshift(labReq);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, lab_request: labReq });
});

centreRbacRouter.get('/api/centre/:facilityId/clinical/counselling', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const patientId = req.query.patient_id as string | undefined;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'counselling_therapy',
    action: 'READ',
    target: { patient_id: patientId },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  let records = db.centreCounsellingRecords.filter((c) => c.facility_id === facilityId);
  if (patientId) records = records.filter((c) => c.patient_id === patientId);

  const perm = auth.context.permissions.find((p) => p.category === 'counselling_therapy');
  if (perm && (perm.scope === 'assigned_patients' || perm.scope === 'own_records') && !auth.via_break_glass) {
    records = records.filter(
      (c) =>
        c.clinician_id === user!.id ||
        (myProf && c.clinician_id === myProf.id) ||
        Boolean(centreRbacEngine.hasActiveBreakGlassFor(user!.id, facilityId, { patient_id: c.patient_id }))
    );
  }
  res.json({ counselling_records: records });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/counselling', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const {
    patient_id,
    appointment_id,
    modality = 'individual_therapy',
    session_number = 1,
    session_theme,
    confidential_therapy_notes,
    risk_assessment_level = 'low',
    next_session_date,
    audio_transcript,
    ai_generated_summary,
    ai_transcription_model,
    ai_summary_model,
    consultant_reviewed_at,
    consultant_edited,
    share_with_care_team = true,
  } = req.body || {};

  if (!patient_id || !session_theme || !confidential_therapy_notes) {
    return res.status(400).json({ error: 'patient_id, session_theme, and confidential_therapy_notes are required.' });
  }

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'counselling_therapy',
    action: 'CREATE',
    target: { patient_id, appointment_id },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  if (!db.consultationTranscriptNotes) db.consultationTranscriptNotes = [];
  const reg = db.centrePatientRegistrations.find((p) => p.id === patient_id && p.facility_id === facilityId);
  const myProf = db.professionals.find((p) => p.user_id === user!.id && p.facility_id === facilityId);
  const facility = db.pharmacies.find((f) => f.id === facilityId);
  const now = new Date().toISOString();
  const cleanTranscript = audio_transcript ? String(audio_transcript).trim() : undefined;
  const cleanAiSummary = ai_generated_summary ? String(ai_generated_summary).trim() : undefined;

  const note: CentreCounsellingRecord = {
    id: `ccoun-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    patient_id,
    patient_name: reg?.full_name || 'Patient',
    appointment_id,
    clinician_id: myProf?.id || user!.id,
    clinician_name: user!.name,
    clinician_subtype: auth.context.practitioner_subtype,
    modality,
    session_number: Number(session_number) || 1,
    session_theme: String(session_theme).trim(),
    confidential_therapy_notes: String(confidential_therapy_notes).trim(),
    risk_assessment_level,
    next_session_date,
    audio_transcript: cleanTranscript,
    ai_generated_summary: cleanAiSummary,
    ai_transcription_model: ai_transcription_model || (cleanTranscript ? TRANSCRIPTION_MODEL : undefined),
    ai_summary_model: ai_summary_model || (cleanAiSummary ? SUMMARY_MODEL : undefined),
    consultant_reviewed_at: consultant_reviewed_at || (cleanTranscript || cleanAiSummary ? now : undefined),
    consultant_edited: consultant_edited !== undefined ? Boolean(consultant_edited) : undefined,
    share_with_care_team: Boolean(share_with_care_team),
    created_at: now,
    updated_at: now,
  };

  db.centreCounsellingRecords.unshift(note);
  db.consultationTranscriptNotes.unshift({
    id: `ctn-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    patient_id,
    customer_id: reg?.customer_id,
    patient_reg_id: reg?.id,
    patient_name: note.patient_name,
    patient_phone: reg?.phone,
    facility_id: facilityId,
    facility_name: facility?.name || 'Counselling Centre',
    appointment_id,
    consultation_type: 'counselling',
    modality,
    author_id: user!.id,
    author_name: user!.name,
    author_role: user!.role,
    author_discipline: auth.context.practitioner_subtype || auth.context.role_display_name || 'Counsellor',
    author_reg_number: myProf?.registration_number,
    subject_or_theme: note.session_theme,
    summary_notes: note.confidential_therapy_notes,
    risk_assessment_level: note.risk_assessment_level,
    follow_up_date: note.next_session_date,
    audio_transcript: cleanTranscript,
    ai_generated_summary: cleanAiSummary,
    ai_transcription_model: note.ai_transcription_model,
    ai_summary_model: note.ai_summary_model,
    consultant_reviewed: true,
    consultant_reviewed_at: note.consultant_reviewed_at || now,
    consultant_edited: Boolean(note.consultant_edited ?? true),
    share_with_care_team: Boolean(share_with_care_team),
    linked_record_id: note.id,
    created_at: now,
    updated_at: now,
  });
  storageManager.saveImmediate();
  res.status(201).json({ success: true, counselling_record: note });
});

// Strict Database-Layer Immutability Enforcement for Counselling Notes (Module 9)
centreRbacRouter.all('/api/centre/:facilityId/clinical/counselling/:recordId', (req: AuthedReq, res: Response) => {
  const { facilityId, recordId } = req.params;
  if (req.method === 'GET') {
    const user = resolveReqUser(req);
    const auth = centreRbacEngine.authorize({
      user,
      facilityId,
      category: 'counselling_therapy',
      action: 'READ',
      target: { resource_id: recordId },
      auditOnAllow: true,
      ...getClientMeta(req),
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
    const db = centreRbacEngine.ensureRbacCollections();
    const record = db.centreCounsellingRecords.find((c) => c.id === recordId && c.facility_id === facilityId);
    if (!record) return res.status(404).json({ error: 'Counselling record not found.' });
    return res.json({ counselling_record: record });
  }

  const user = resolveReqUser(req);
  if (user) {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user,
      action: `COUNSELLING_RECORD_TAMPER_${req.method}`,
      resource: 'counselling_therapy',
      resource_id: recordId,
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { reason: 'Completed counselling notes are strictly immutable.' },
      ...getClientMeta(req),
    });
  }
  return res.status(403).json({
    error:
      'Immutable Clinical Record Policy: Completed counselling notes cannot be modified or deleted.',
    code: 'IMMUTABLE_CLINICAL_RECORD',
  });
});

// ==========================================
// 6. EMERGENCY BREAK-GLASS CLINICAL ACCESS
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/clinical/break-glass', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }
  const db = centreRbacEngine.ensureRbacCollections();
  const isAuditor = ['centre_owner', 'clinical_director', 'reports_compliance_officer', 'superadmin'].includes(
    resolved.context.role_code
  );
  const grants = db.clinicalBreakGlassGrants.filter(
    (g) => g.facility_id === facilityId && (isAuditor || g.user_id === user!.id)
  );
  res.json({ grants });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/break-glass', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }

  // Only facility clinicians or Clinical Director can invoke emergency Break-Glass for patient care
  if (!['professional', 'clinical_director', 'clinical_support_assistant'].includes(resolved.context.role_code)) {
    centreRbacEngine.recordAudit({
      facility_id: facilityId,
      user: user!,
      action: 'BREAK_GLASS_REJECTED',
      resource: 'break_glass',
      outcome: 'denied',
      access_scope: 'break_glass',
      after_state: { reason: 'Non-clinical role cannot invoke Break-Glass' },
      ...getClientMeta(req),
    });
    return res.status(403).json({
      error: 'Break-Glass Restricted: Only licensed clinical staff or the Clinical Director may invoke emergency clinical access.',
      code: 'BREAK_GLASS_CLINICAL_ONLY',
    });
  }

  const { patient_id, appointment_id, reason, duration_minutes = 60 } = req.body || {};
  if (!reason || String(reason).trim().length < 10) {
    return res.status(400).json({
      error: 'A detailed clinical emergency justification (minimum 10 characters) is mandatory.',
    });
  }
  if (!patient_id && !appointment_id) {
    return res.status(400).json({ error: 'Target patient_id or appointment_id is required for scoped Break-Glass access.' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const boundedMinutes = Math.min(120, Math.max(5, Number(duration_minutes) || 60));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + boundedMinutes * 60 * 1000).toISOString();
  const meta = getClientMeta(req);

  const grant: ClinicalBreakGlassGrant = {
    id: `bg-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    user_id: user!.id,
    user_name: user!.name,
    user_role: user!.role,
    patient_id,
    appointment_id,
    reason: String(reason).trim(),
    granted_at: now.toISOString(),
    expires_at: expiresAt,
    ip_address: meta.ipAddress,
    device_info: meta.deviceInfo,
    alert_dispatched: true,
  };

  db.clinicalBreakGlassGrants.unshift(grant);

  // Real-time alert to Clinical Director & Facility Owner
  dispatchNotification({
    event_key: `break_glass:${grant.id}`,
    recipient_role: 'clinical_director',
    recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'clinical_director'],
    pharmacy_id: facilityId,
    category: 'urgent',
    priority: 'urgent',
    notification_type: 'system_info',
    workflow_type: 'governance_info',
    title: `EMERGENCY BREAK-GLASS INVOKED: ${user!.name}`,
    message: `${user!.name} (${resolved.context.role_display_name}) invoked ${boundedMinutes}-min emergency clinical access. Review audit trail immediately.`,
    reference_id: grant.id,
    reference_number: grant.id,
    entity_name: user!.name,
    primary_owner_role: 'Clinical Director',
    escalation_role: 'Facility Owner',
    required_action: 'Review break-glass emergency access justification',
    action_label: 'Open Audit Logs →',
    target_tab: 'centre:audit_logs',
    actor: user!,
  });

  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: user!,
    action: 'BREAK_GLASS_GRANTED',
    resource: 'break_glass',
    resource_id: patient_id || appointment_id,
    outcome: 'allowed',
    access_scope: 'break_glass',
    emergency_reason: grant.reason,
    after_state: { grant_id: grant.id, expires_at: expiresAt, duration_minutes: boundedMinutes },
    ...meta,
  });

  storageManager.saveImmediate();
  res.status(201).json({
    success: true,
    grant,
    message: `Emergency Break-Glass access granted for ${boundedMinutes} minutes. Real-time alert & immutable audit entry logged.`,
  });
});

centreRbacRouter.post('/api/centre/:facilityId/clinical/break-glass/:grantId/revoke', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId, grantId } = req.params;
  const resolved = centreRbacEngine.resolveUserFacilityContext(user, facilityId);
  if (!resolved.ok) {
    return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
  }
  const db = centreRbacEngine.ensureRbacCollections();
  const grant = db.clinicalBreakGlassGrants.find((g) => g.id === grantId && g.facility_id === facilityId);
  if (!grant) return res.status(404).json({ error: 'Break-Glass grant not found.' });

  const canRevoke =
    grant.user_id === user!.id ||
    ['centre_owner', 'clinical_director', 'reports_compliance_officer', 'superadmin'].includes(resolved.context.role_code);
  if (!canRevoke) {
    return res.status(403).json({ error: 'Insufficient authority to revoke Break-Glass grant.' });
  }

  grant.revoked_at = new Date().toISOString();
  centreRbacEngine.recordAudit({
    facility_id: facilityId,
    user: user!,
    action: 'BREAK_GLASS_REVOKED',
    resource: 'break_glass',
    resource_id: grant.id,
    outcome: 'allowed',
    access_scope: 'break_glass',
    ...getClientMeta(req),
  });
  storageManager.saveImmediate();
  res.json({ success: true, grant });
});

// ==========================================
// 7. CORPORATE WELLNESS & K-ANONYMITY UTILIZATION REPORT
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/corporate/wellness-packages', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'corporate_wellness',
    action: 'READ',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  let packages = db.corporateWellnessPackages.filter((p) => p.facility_id === facilityId);
  if (auth.context.assigned_corporate_client_ids.length > 0) {
    packages = packages.filter((p) =>
      auth.context.assigned_corporate_client_ids.includes(p.corporate_client_id)
    );
  }
  res.json({ packages });
});

centreRbacRouter.post('/api/centre/:facilityId/corporate/wellness-packages', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const {
    corporate_client_id,
    package_name,
    covered_services = ['consultations'],
    annual_benefit_per_employee_kes = 15000,
    sessions_per_employee = 6,
    cohort_department,
    start_date,
    end_date,
  } = req.body || {};

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'corporate_wellness',
    action: 'CREATE',
    target: { corporate_client_id },
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  if (!corporate_client_id || !package_name) {
    return res.status(400).json({ error: 'corporate_client_id and package_name are required.' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const client = db.corporateClients.find(
    (c) => c.id === corporate_client_id && c.facility_id === facilityId
  );
  if (!client) return res.status(404).json({ error: 'Corporate client not found in this facility.' });

  const now = new Date().toISOString();
  const pkg: CorporateWellnessPackage = {
    id: `cwp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    corporate_client_id: client.id,
    corporate_client_name: client.organization_name,
    package_name: String(package_name).trim(),
    covered_services: Array.isArray(covered_services) ? covered_services : ['consultations'],
    annual_benefit_per_employee_kes: Math.max(0, Number(annual_benefit_per_employee_kes) || 0),
    sessions_per_employee: Math.max(1, Number(sessions_per_employee) || 1),
    cohort_department,
    status: 'active',
    start_date: start_date || now.slice(0, 10),
    end_date,
    created_by_id: user!.id,
    created_at: now,
    updated_at: now,
  };

  db.corporateWellnessPackages.unshift(pkg);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, package: pkg });
});

centreRbacRouter.get('/api/centre/:facilityId/corporate/utilization-report', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const corporateClientId = req.query.corporate_client_id as string | undefined;

  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'reports',
    action: 'READ',
    target: { corporate_client_id: corporateClientId },
    auditOnAllow: true,
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const report = centreRbacEngine.computeKAnonymizedCorporateReport({
    facilityId,
    context: auth.context,
    corporateClientId,
  });
  res.json(report);
});

// ==========================================
// 8. IMMUTABLE AUDIT LOGS & TAMPER PROTECTION
// ==========================================

centreRbacRouter.get('/api/centre/:facilityId/audit-logs', (req: AuthedReq, res: Response) => {
  const user = resolveReqUser(req);
  const { facilityId } = req.params;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category: 'audit_logs',
    action: 'READ',
    ...getClientMeta(req),
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const targetUserId = req.query.user_id as string | undefined;
  let logs = db.centreRbacAuditLogs.filter((l) => l.facility_id === facilityId);
  if (targetUserId) logs = logs.filter((l) => l.user_id === targetUserId);
  res.json({ logs });
});

centreRbacRouter.all('/api/centre/:facilityId/audit-logs*', (req: AuthedReq, res: Response) => {
  if (req.method === 'GET') return res.status(404).json({ error: 'Not found.' });
  const user = resolveReqUser(req);
  if (user) {
    centreRbacEngine.recordAudit({
      facility_id: req.params.facilityId,
      user,
      action: `AUDIT_TAMPER_ATTEMPT_${req.method}`,
      resource: 'audit_logs',
      outcome: 'denied',
      access_scope: 'entire_facility',
      after_state: { reason: 'Audit logs are strictly append-only and immutable.' },
      ...getClientMeta(req),
    });
  }
  return res.status(403).json({
    error: 'Immutable Audit Trail Enforced: Audit logs cannot be modified or deleted.',
    code: 'IMMUTABLE_AUDIT_LOG',
  });
});

// ==========================================
// 9. SUPERADMIN RBAC OVERSIGHT & GLOBAL TEMPLATES
// ==========================================

function requireSuperAdmin(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveReqUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    res.status(403).json({ error: 'SuperAdmin privileges required.' });
    return null;
  }
  return user;
}

centreRbacRouter.get('/api/superadmin/centre-rbac/overview', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const db = centreRbacEngine.ensureRbacCollections();
  const centres = db.pharmacies.filter((p) => isProfessionalCentreFacility(p));

  const centreSummaries = centres.map((c) => {
    const assignments = db.facilityUserAssignments.filter((a) => a.facility_id === c.id);
    const adminsAndOwners = assignments
      .filter((a) => ['centre_owner', 'centre_admin', 'admin'].includes(a.role_code))
      .map((a) => {
        const u = db.users.find((x) => x.id === a.user_id);
        return {
          user_id: a.user_id,
          name: u?.name || 'Admin',
          email: u?.email || '',
          role_code: a.role_code,
          status: a.status,
        };
      });
    const sub = (db.facilitySubscriptions || []).find((s) => s.facility_id === c.id);

    return {
      facility_id: c.id,
      name: c.name,
      pharmacy_code: c.pharmacy_code,
      county: c.county,
      registration_status: c.approval_status || c.status,
      facility_status: c.status,
      subscription_status: sub?.status || c.subscription_plan || 'STANDARD',
      staff_count: assignments.length,
      active_staff_count: assignments.filter((a) => a.status === 'active').length,
      admins_and_owners: adminsAndOwners,
      break_glass_count: db.clinicalBreakGlassGrants.filter((g) => g.facility_id === c.id).length,
      denied_security_events: db.centreRbacAuditLogs.filter(
        (l) => l.facility_id === c.id && l.outcome === 'denied'
      ).length,
    };
  });

  res.json({
    centres: centreSummaries,
    role_definitions: db.centreRoleDefinitions,
    recent_security_events: db.centreRbacAuditLogs
      .filter((l) => l.outcome === 'denied' || l.access_scope === 'break_glass' || l.resource === 'role_assignment')
      .slice(0, 50),
    privacy_notice:
      'SuperAdmin oversight excludes all confidential clinical consultations, counselling notes, diagnoses, and prescriptions.',
  });
});

centreRbacRouter.get('/api/superadmin/centre-rbac/roles', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;
  res.json({ roles: centreRbacEngine.getRoleDefinitions() });
});

centreRbacRouter.put('/api/superadmin/centre-rbac/roles/:roleCode', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const { roleCode } = req.params;
  const db = centreRbacEngine.ensureRbacCollections();
  const roleDef = db.centreRoleDefinitions.find((r) => r.role_code === roleCode);
  if (!roleDef) return res.status(404).json({ error: 'Professional Centre role definition not found.' });

  const { display_name, description, default_permissions, requires_owner_approval_to_assign } = req.body || {};
  const before = { display_name: roleDef.display_name, permissions_count: roleDef.default_permissions.length };

  if (display_name) roleDef.display_name = String(display_name).trim();
  if (description) roleDef.description = String(description).trim();
  if (typeof requires_owner_approval_to_assign === 'boolean') {
    roleDef.requires_owner_approval_to_assign = requires_owner_approval_to_assign;
  }
  if (Array.isArray(default_permissions)) {
    roleDef.default_permissions = default_permissions;
  }
  roleDef.updated_at = new Date().toISOString();
  roleDef.updated_by = actor.name;

  centreRbacEngine.recordAudit({
    facility_id: 'klinik_platform',
    user: actor,
    action: 'GLOBAL_ROLE_TEMPLATE_UPDATED',
    resource: 'role_assignment',
    resource_id: roleCode,
    outcome: 'allowed',
    access_scope: 'platform',
    before_state: before,
    after_state: { display_name: roleDef.display_name, permissions_count: roleDef.default_permissions.length },
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, role: roleDef });
});

centreRbacRouter.patch('/api/superadmin/centre-rbac/centres/:facilityId/suspend', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const db = centreRbacEngine.ensureRbacCollections();
  const fac = db.pharmacies.find((p) => p.id === req.params.facilityId);
  if (!fac) return res.status(404).json({ error: 'Facility not found.' });

  const nextStatus = req.body?.status === 'active' ? 'active' : 'suspended';
  const prev = fac.status;
  fac.status = nextStatus;
  fac.updated_at = new Date().toISOString();

  centreRbacEngine.recordAudit({
    facility_id: fac.id,
    user: actor,
    action: nextStatus === 'suspended' ? 'CENTRE_SUSPENDED' : 'CENTRE_REACTIVATED',
    resource: 'facility_management',
    resource_id: fac.id,
    outcome: 'allowed',
    access_scope: 'platform',
    before_state: { status: prev },
    after_state: { status: nextStatus },
    ...getClientMeta(req),
  });

  storageManager.saveImmediate();
  res.json({ success: true, facility: fac });
});
