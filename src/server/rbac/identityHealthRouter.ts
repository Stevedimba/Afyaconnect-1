import { Router, Request, Response } from 'express';
import { storageManager } from '../storage.ts';
import { centreRbacEngine } from './CentreRbacEngine.ts';
import { supabaseRepository } from '../supabaseRepository.ts';
import { getEmailConfigHealth } from '../notifications/framework/emailSmtpService.ts';
import {
  formatAuthoritativeRoleBadge,
  normalizeAccountStatus,
  toCanonicalApplicationRole,
} from '../../utils/identityDisplay.ts';
import { issueStaffActivationAndSendEmail } from './staffProvisioningService.ts';
import type { ProfessionalProfile, Role, UserSession } from '../../types/index.ts';

interface AuthedReq extends Request {
  user?: UserSession;
}

export const identityHealthRouter = Router();

function requireSuperAdmin(req: AuthedReq, res: Response): UserSession | null {
  const user = req.user;
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    res.status(403).json({
      error: 'Access Denied (403): Klinik SuperAdmin clearance is required for identity governance and approval operations.',
      code: 'SUPERADMIN_REQUIRED',
    });
    return null;
  }
  return user;
}

function normalizePhoneTail(raw?: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export function buildIdentityHealthDiagnostics() {
  const db = centreRbacEngine.ensureRbacCollections();
  const users = db.users || [];
  const assignments = db.facilityUserAssignments || [];
  const professionals: ProfessionalProfile[] = (db as any).professionals || [];
  const invitations = db.staffInvitations || [];
  const approvals = db.adminApprovalRequests || [];
  const auditLogs = db.identityAuditLogs || [];
  const pharmacies = db.pharmacies || [];

  const emailConfig = getEmailConfigHealth();
  const supaHealth = supabaseRepository.getDiagnostics();

  // Duplicate normalized emails across users
  const emailBuckets = new Map<string, UserSession[]>();
  const phoneBuckets = new Map<string, UserSession[]>();
  const nameBuckets = new Map<string, UserSession[]>();

  for (const u of users) {
    const cleanEmail = (u.email || '').trim().toLowerCase();
    if (cleanEmail) {
      emailBuckets.set(cleanEmail, [...(emailBuckets.get(cleanEmail) || []), u]);
    }
    const tail = normalizePhoneTail(u.phone);
    if (tail.length === 9) {
      phoneBuckets.set(tail, [...(phoneBuckets.get(tail) || []), u]);
    }
    const cleanName = (u.name || '').trim().toLowerCase();
    if (cleanName) {
      nameBuckets.set(cleanName, [...(nameBuckets.get(cleanName) || []), u]);
    }
  }

  const duplicateEmails = Array.from(emailBuckets.entries())
    .filter(([, list]) => list.length > 1)
    .map(([email, list]) => ({
      email,
      count: list.length,
      user_ids: list.map((u) => u.id),
      roles: list.map((u) => u.role),
    }));

  const duplicatePhones = Array.from(phoneBuckets.entries())
    .filter(([, list]) => list.length > 1)
    .map(([phoneTail, list]) => ({
      phone_suffix: phoneTail,
      count: list.length,
      emails: list.map((u) => u.email),
    }));

  const sharedDisplayNamesPreserved = Array.from(nameBuckets.entries())
    .filter(([, list]) => {
      const uniqueEmails = new Set(list.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean));
      return list.length > 1 && uniqueEmails.size > 1;
    })
    .map(([name, list]) => ({
      display_name: list[0].name,
      distinct_accounts: list.map((u) => ({
        user_id: u.id,
        email: u.email,
        role: formatAuthoritativeRoleBadge({
          role: u.role,
          clinicalDiscipline: u.clinical_discipline || u.practitioner_subtype,
        }),
        facility_id: u.pharmacy_id,
      })),
    }));

  // Orphaned facility users (non-patient/non-superadmin/non-courier without active facility)
  const facilityIds = new Set(pharmacies.map((p) => p.id));
  const orphanedUsers = users
    .filter((u) => !['superadmin', 'patient', 'courier', 'klinik_internal_staff', 'klinik_group_ceo'].includes(u.role))
    .filter((u) => !u.pharmacy_id || !facilityIds.has(u.pharmacy_id))
    .map((u) => ({
      user_id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      pharmacy_id: u.pharmacy_id,
    }));

  // Practitioner profiles missing corresponding user login
  const orphanedPractitionerProfiles = professionals
    .filter((p) => {
      const byId = p.user_id && users.some((u) => u.id === p.user_id);
      const byEmail = p.email && users.some((u) => (u.email || '').trim().toLowerCase() === p.email!.trim().toLowerCase());
      return !byId && !byEmail;
    })
    .map((p) => ({
      professional_id: p.id,
      full_name: p.full_name,
      email: p.email,
      facility_id: p.facility_id,
    }));

  // Subscription / Staff linkage across all Professional Centres
  const centreSummaries = pharmacies
    .filter((p) => p.facility_type === 'professional_centre' || p.id === 'e332394b-09bf-462d-8089-b192c096a4dc')
    .map((fac) => {
      const roster = centreRbacEngine.getFacilityStaffRosterAndLinkage(fac.id);
      return {
        facility_id: fac.id,
        facility_name: fac.name,
        facility_code: fac.pharmacy_code,
        subscription_plan: fac.subscription_plan || 'standard',
        linkage_summary: roster.summary,
        staff_count: roster.staffRecords.length,
        mismatched_cached_count:
          typeof (fac as any).staff_accounts_count === 'number' &&
          (fac as any).staff_accounts_count !== roster.summary.linked_auth_accounts,
      };
    });

  // Test Medical Center exact 6-account verification audit
  const TMC_ID = 'e332394b-09bf-462d-8089-b192c096a4dc';
  const expectedTmcAccounts = [
    { email: 'stevedimba+test2@gmail.com', expected_name: 'Dr. Jane Test', expected_role: 'PRACTITIONER', expected_discipline: 'General Practitioner' },
    { email: 'stevedimba+testmed@gmail.com', expected_name: 'Dr. John Test', expected_role: 'FACILITY_ADMIN', expected_discipline: null },
    { email: 'stevedimba+doc@gmail.com', expected_name: 'Dr. John Test', expected_role: 'PRACTITIONER', expected_discipline: 'General Practitioner' },
    { email: 'stevedimba+test3@gmail.com', expected_name: 'Alice Test', expected_role: 'RECEPTIONIST', expected_discipline: null },
    { email: 'stevedimba+test4@gmail.com', expected_name: 'Bob Test', expected_role: 'RECEPTIONIST', expected_discipline: null },
    { email: 'stevedimba+test5@gmail.com', expected_name: 'Grace TEST', expected_role: 'INTAKE_OFFICER', expected_discipline: null },
  ];

  const tmcRoster = centreRbacEngine.getFacilityStaffRosterAndLinkage(TMC_ID);
  const tmcAccountVerification = expectedTmcAccounts.map((exp) => {
    const matched = tmcRoster.staffRecords.find(
      (r) => (r.user.email || '').trim().toLowerCase() === exp.email
    );
    const actualCanonical = matched ? toCanonicalApplicationRole(matched.effective_role) : null;
    const roleMatches = actualCanonical === exp.expected_role;
    const profMatched = professionals.find(
      (p) => p.facility_id === TMC_ID && (p.email || '').trim().toLowerCase() === exp.email
    );
    const nonClinNoProf = exp.expected_role !== 'PRACTITIONER' ? !profMatched : Boolean(profMatched);
    return {
      email: exp.email,
      expected_name: exp.expected_name,
      expected_role: exp.expected_role,
      found: Boolean(matched),
      user_id: matched?.user.id || null,
      actual_name: matched?.user.name || null,
      actual_role: actualCanonical,
      role_display: matched
        ? formatAuthoritativeRoleBadge({
            role: matched.effective_role,
            clinicalDiscipline: matched.assignment?.clinical_discipline || matched.user.clinical_discipline,
          })
        : null,
      status: matched?.account_status || 'MISSING',
      professional_profile_id: profMatched?.id || null,
      healthy: Boolean(matched && roleMatches && nonClinNoProf && matched.account_status === 'ACTIVE'),
    };
  });

  const failedInvitations = invitations.filter(
    (inv) => inv.delivery_status === 'FAILED' || (inv.status === 'PENDING' && inv.delivery_status !== 'SENT' && inv.delivery_status !== 'DELIVERED')
  );

  return {
    generated_at: new Date().toISOString(),
    environment_readiness: {
      supabase_configured: supaHealth.configured,
      supabase_service_role_configured: supaHealth.hasServiceRoleKey,
      smtp_configured: emailConfig.smtpConfigured,
      resend_configured: emailConfig.resendConfigured,
      email_transport_ready: emailConfig.emailTransportReady,
      sender_identity: `${emailConfig.senderName} <${emailConfig.senderEmail}>`,
      reply_to: emailConfig.replyToEmail,
      smtp_host: emailConfig.smtpHost,
      smtp_port: emailConfig.smtpPort,
    },
    counts: {
      total_users: users.length,
      total_assignments: assignments.length,
      duplicate_emails: duplicateEmails.length,
      duplicate_phones: duplicatePhones.length,
      orphaned_users: orphanedUsers.length,
      orphaned_practitioner_profiles: orphanedPractitionerProfiles.length,
      pending_admin_approvals: approvals.filter((a) => a.status === 'PENDING_SUPERADMIN_APPROVAL').length,
      total_invitations: invitations.length,
      failed_or_undelivered_invitations: failedInvitations.length,
    },
    duplicate_emails: duplicateEmails,
    duplicate_phones: duplicatePhones,
    shared_display_names_preserved: sharedDisplayNamesPreserved,
    orphaned_users: orphanedUsers,
    orphaned_practitioner_profiles: orphanedPractitionerProfiles,
    centre_linkage_summaries: centreSummaries,
    test_medical_center: {
      facility_id: TMC_ID,
      linkage_summary: tmcRoster.summary,
      accounts: tmcAccountVerification,
      all_healthy: tmcAccountVerification.every((a) => a.healthy) && tmcRoster.summary.linked_auth_accounts >= 6,
    },
    pending_admin_approvals: approvals.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)),
    invitations: invitations.slice(0, 60),
    recent_identity_audit_logs: auditLogs.slice(0, 100),
  };
}

identityHealthRouter.get('/api/superadmin/identity-health', (req: AuthedReq, res: Response) => {
  if (!requireSuperAdmin(req, res)) return;
  return res.json(buildIdentityHealthDiagnostics());
});

identityHealthRouter.post('/api/superadmin/identity-health/reconcile', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;
  const result = centreRbacEngine.reconcileTestMedicalCenterAccounts();
  centreRbacEngine.recordIdentityAudit({
    facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
    actor_user_id: actor.id,
    actor_name: actor.name,
    event_type: 'IDENTITY_RECONCILED',
    outcome: 'success',
    details: { ...result },
  });
  storageManager.saveImmediate();
  return res.json({
    success: true,
    reconciliation: result,
    health: buildIdentityHealthDiagnostics(),
  });
});

identityHealthRouter.get('/api/superadmin/admin-approvals', (req: AuthedReq, res: Response) => {
  if (!requireSuperAdmin(req, res)) return;
  const db = centreRbacEngine.ensureRbacCollections();
  return res.json({
    approvals: (db.adminApprovalRequests || []).slice().sort((a, b) => b.created_at.localeCompare(a.created_at)),
  });
});

identityHealthRouter.post('/api/superadmin/admin-approvals/:id/decision', async (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const { id } = req.params;
  const { decision, notes } = req.body || {};
  if (!['approve', 'reject'].includes(String(decision || ''))) {
    return res.status(400).json({ error: 'decision must be "approve" or "reject".' });
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const approval = (db.adminApprovalRequests || []).find((a) => a.id === id);
  if (!approval) return res.status(404).json({ error: 'Approval request not found.' });
  if (approval.status !== 'PENDING_SUPERADMIN_APPROVAL') {
    return res.status(409).json({ error: `Request has already been ${approval.status}.` });
  }

  const now = new Date().toISOString();
  approval.reviewed_by_id = actor.id;
  approval.reviewed_by = actor.id;
  approval.reviewed_by_name = actor.name;
  approval.review_notes = notes ? String(notes).trim() : undefined;
  approval.reviewed_at = now;
  approval.updated_at = now;

  if (decision === 'reject') {
    approval.status = 'REJECTED';
    centreRbacEngine.recordIdentityAudit({
      facility_id: approval.facility_id,
      actor_user_id: actor.id,
      actor_name: actor.name,
      target_user_id: approval.target_user_id,
      target_email: approval.target_email,
      event_type: 'ADMIN_REJECTED',
      outcome: 'success',
      details: { request_id: approval.id, notes: approval.review_notes },
    });
    storageManager.saveImmediate();
    return res.json({ success: true, approval_request: approval });
  }

  approval.status = 'APPROVED';
  const facility = db.pharmacies.find((p) => p.id === approval.facility_id);
  const facilityName = facility?.name || approval.facility_name;
  const cleanEmail = approval.target_email.trim().toLowerCase();
  const targetRole = (approval.requested_role || 'centre_admin') as Role;

  // Match strictly by ID or exact normalized email — NEVER by name
  let targetUser =
    (approval.target_user_id && db.users.find((u) => u.id === approval.target_user_id)) ||
    db.users.find((u) => (u.email || '').trim().toLowerCase() === cleanEmail);

  let inviteOutcome: any = null;
  if (targetUser) {
    targetUser.role = targetRole;
    targetUser.application_role = toCanonicalApplicationRole(targetRole) || 'FACILITY_ADMIN';
    targetUser.role_display = formatAuthoritativeRoleBadge({
      role: targetRole,
      facilityType: facility?.facility_type,
    });
    targetUser.account_status = 'ACTIVE';
    targetUser.status = 'active';
    targetUser.pharmacy_id = approval.facility_id;

    centreRbacEngine.upsertAssignment({
      user_id: targetUser.id,
      facility_id: approval.facility_id,
      role_code: targetRole as any,
      status: 'active',
      actor,
    });

    await supabaseRepository.upsertFacilityUser({
      facility_id: approval.facility_id,
      user_id: targetUser.id,
      full_name: targetUser.name,
      email: targetUser.email,
      phone: targetUser.phone,
      role: targetRole,
      status: 'active',
    });

    centreRbacEngine.recordIdentityAudit({
      facility_id: approval.facility_id,
      actor_user_id: actor.id,
      actor_name: actor.name,
      target_user_id: targetUser.id,
      target_email: targetUser.email,
      event_type: 'ADMIN_APPROVED',
      outcome: 'success',
      details: { request_id: approval.id, role_code: targetRole },
    });
  } else {
    const newId = `user-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const roleBadge = formatAuthoritativeRoleBadge({
      role: targetRole,
      facilityType: facility?.facility_type,
    });
    const createdAdminUser: UserSession = {
      id: newId,
      pharmacy_id: approval.facility_id,
      name: approval.target_name,
      email: cleanEmail,
      phone: approval.target_phone || `+2547${Math.floor(10000000 + Math.random() * 89999999)}`,
      role: targetRole,
      application_role: toCanonicalApplicationRole(targetRole) || 'FACILITY_ADMIN',
      role_display: roleBadge,
      account_status: 'PENDING_INVITATION',
      status: 'pending_invitation',
      mfa_enabled: true,
      temp_password: '',
      must_change_password: true,
      created_at: now,
      employee_id: `ADM-${Math.floor(1000 + Math.random() * 9000)}`,
    };
    targetUser = createdAdminUser;
    db.users.push(createdAdminUser);

    centreRbacEngine.upsertAssignment({
      user_id: createdAdminUser.id,
      facility_id: approval.facility_id,
      role_code: targetRole as any,
      status: 'pending_invitation',
      actor,
    });

    await supabaseRepository.upsertFacilityUser({
      facility_id: approval.facility_id,
      user_id: createdAdminUser.id,
      full_name: createdAdminUser.name,
      email: createdAdminUser.email,
      phone: createdAdminUser.phone,
      role: targetRole,
      status: 'pending_invitation',
    });

    inviteOutcome = await issueStaffActivationAndSendEmail({
      facilityId: approval.facility_id,
      facilityName,
      user: createdAdminUser,
      roleLabel: roleBadge,
      actor,
    });

    centreRbacEngine.recordIdentityAudit({
      facility_id: approval.facility_id,
      actor_user_id: actor.id,
      actor_name: actor.name,
      target_user_id: createdAdminUser.id,
      target_email: createdAdminUser.email,
      event_type: 'ADMIN_APPROVED',
      outcome: 'success',
      details: {
        request_id: approval.id,
        role_code: targetRole,
        invitation_id: inviteOutcome?.invitation?.id,
        delivery_status: inviteOutcome?.delivery_status,
      },
    });
  }

  storageManager.saveImmediate();
  return res.json({
    success: true,
    approval_request: approval,
    user: { ...targetUser, temp_password: '' },
    invitation: inviteOutcome?.invitation,
  });
});

identityHealthRouter.post('/api/superadmin/identity-health/invitations/:id/retry', async (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const db = centreRbacEngine.ensureRbacCollections();
  const inv = (db.staffInvitations || []).find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ error: 'Invitation record not found.' });

  const targetUser =
    db.users.find((u) => u.id === inv.user_id) ||
    db.users.find((u) => (u.email || '').trim().toLowerCase() === inv.email.trim().toLowerCase());
  if (!targetUser) {
    return res.status(404).json({ error: 'Linked staff user not found for this invitation.' });
  }

  const outcome = await issueStaffActivationAndSendEmail({
    facilityId: inv.facility_id,
    facilityName: inv.facility_name || 'AfyaConnect Facility',
    user: targetUser,
    roleLabel: formatAuthoritativeRoleBadge({
      role: inv.invited_role || inv.role_code || inv.role || targetUser.role,
      clinicalDiscipline: inv.clinical_discipline || targetUser.clinical_discipline,
    }),
    clinicalDiscipline: inv.clinical_discipline || targetUser.clinical_discipline,
    actor,
    isResend: true,
  });

  storageManager.saveImmediate();
  return res.json({
    success: outcome.delivered,
    invitation: outcome.invitation,
    delivery_status: outcome.delivery_status,
    error_message: outcome.error_message,
  });
});

identityHealthRouter.get('/api/superadmin/identity-health/audit-report', (req: AuthedReq, res: Response) => {
  if (!requireSuperAdmin(req, res)) return;
  const diag = buildIdentityHealthDiagnostics();
  return res.json({
    title: 'AfyaConnect Production Identity & User Management Audit – Root Cause and Corrective Actions',
    generated_at: diag.generated_at,
    sections: {
      A_executive_summary: {
        summary:
          'Resolved systemic identity leakage, facility_admin coercion, duplicate-name conflation, plaintext-password onboarding, stale subscription counts, and permissive non-clinical UI exposure across Test Medical Center and all AfyaConnect facilities.',
        live_metrics: diag.counts,
        test_medical_center_healthy: diag.test_medical_center.all_healthy,
      },
      B_root_causes_fixed: [
        {
          id: 'RC-1',
          area: 'Auth / Login Role Coercion',
          cause: 'Client login coerced any facility metadata marker directly to role="admin", collapsing Practitioner, Receptionist, and Intake Officer logins into Administrator badges.',
          fix: 'Replaced with server-authoritative /api/auth/me session hydration returning canonical application_role, role_display, account_status, and facility_id membership.',
        },
        {
          id: 'RC-2',
          area: 'Practitioner Seed / Name Collision',
          cause: 'Marketplace ETIMS auto-seeder created phantom practitioners and matched by display name regex instead of user_id or email, risking collision between Dr. John Test (+testmed vs +doc).',
          fix: 'Removed phantom seeding and removed all display-name merges. Reconciled all 6 Test Medical Center accounts strictly by normalized email and user_id.',
        },
        {
          id: 'RC-3',
          area: 'Non-Clinical Admin Access & Privilege Escalation',
          cause: 'Staff creation modal exposed plaintext temporary passwords and allowed non-SuperAdmin accounts to attempt direct administrator creation; Left Navigation allowed Clinical Workspace leakage.',
          fix: 'Enforced HTTP 202 SuperAdmin approval queue for FACILITY_ADMIN provisioning/promotion; removed plaintext passwords in favor of 48h single-use SHA-256 activation tokens; strictly filtered Centre Left Navigation and route guard by canonical role.',
        },
        {
          id: 'RC-4',
          area: 'Transactional Email Delivery & Truthfulness',
          cause: 'Default sender used generic Klinik/AfyaCare fallback and CreateUserModal showed a local credential slip instead of tracking real SMTP/Resend delivery outcomes.',
          fix: 'Standardized From identity to AfyaConnect | Klinik Telehealth <info@klinik.co.ke>, wired real SMTP/Resend delivery status tracking (PENDING/QUEUED/SENT/FAILED/ACCEPTED), and added Resend Invite + retry diagnostics.',
        },
        {
          id: 'RC-5',
          area: 'Subscription Linkage Visibility',
          cause: 'Facility Overview showed dynamic staff linkage only when staff_accounts array was populated for admins.',
          fix: 'Added server-computed staff_linkage_summary across dashboard, permissions, and RBAC APIs so linked login accounts under 1 subscription reflect live totals accurately for all roles.',
        },
      ],
      C_schema_rls_auth_changes: [
        'supabase/migrations/20261220_identity_rbac_invitations_rls.sql: Added facility_memberships, staff_invitations, admin_approval_requests, identity_audit_logs, clinical_discipline/account_status columns, least-privilege RLS policies, and Test Medical Center reconciliation block.',
        'Server session hydration + RBAC engine + staffProvisioningService + identityHealthRouter enforcing server-side tenant & role separation.',
      ],
      D_test_medical_center_reconciliation: diag.test_medical_center,
      E_verification_matrix: [
        { item: 'Canonical Role & Authoritative /api/auth/me Hydration', status: 'Fixed & Verified Locally', live_note: 'Verify with real Supabase JWT once SUPABASE_URL/SERVICE_ROLE_KEY are set in deployment.' },
        { item: 'Duplicate-Name Isolation (Dr. John Test +testmed vs +doc)', status: 'Fixed & Verified Locally', live_note: 'Email-keyed SQL reconciliation included in 20261220 migration.' },
        { item: 'SuperAdmin Approval Gate for FACILITY_ADMIN', status: 'Fixed & Verified Locally', live_note: 'Interactive SuperAdmin queue & decision API ready.' },
        { item: 'Welcome Email Single-Use 48h Activation Pipeline', status: 'Fixed Locally / Pending SMTP Env in Sandbox', live_note: diag.environment_readiness.email_transport_ready ? 'Email transport active' : 'SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY not configured in this sandbox; failures surface honestly.' },
        { item: 'Strict Left Navigation & Clinical Workspace Isolation', status: 'Fixed & Verified Locally', live_note: 'UI menu, route guard, and API RBAC all enforce least-privilege boundaries.' },
        { item: 'Dynamic Subscription Staff Linkage Count', status: 'Fixed & Verified Locally', live_note: 'Computed dynamically from facility memberships & assignments.' },
      ],
      F_security_compliance_posture: [
        'Zero plaintext passwords stored in email templates, activation URLs, or staff JSON creation responses.',
        'Activation tokens stored as SHA-256 hashes, single-use, 48-hour expiry, invalidated upon consumption or suspension.',
        'Least-privilege separation between operational Administration, Front Desk Reception, Pre-Triage Intake, and Clinical Practitioners.',
      ],
      G_remaining_deployment_steps: [
        'Apply supabase/migrations/20261220_identity_rbac_invitations_rls.sql in live Supabase SQL Editor or CLI.',
        'Ensure production environment variables SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (for info@klinik.co.ke) or RESEND_API_KEY are set.',
      ],
    },
  });
});
