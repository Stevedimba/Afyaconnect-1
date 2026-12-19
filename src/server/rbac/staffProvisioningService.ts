import crypto from 'node:crypto';
import type {
  AdminApprovalRequestRecord,
  CentreRoleCode,
  ProfessionalProfile,
  Role,
  StaffInvitationRecord,
  UserSession,
} from '../../types/index.ts';
import {
  formatAuthoritativeRoleBadge,
  normalizeSubmittedStaffRole,
  toCanonicalApplicationRole,
} from '../../utils/identityDisplay.ts';
import { notificationRouter } from '../notifications/framework/NotificationRouter.ts';
import { getNotificationConfig } from '../notifications/framework/templates.ts';
import { storageManager } from '../storage.ts';
import { supabaseRepository } from '../supabaseRepository.ts';
import { centreRbacEngine } from './CentreRbacEngine.ts';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const DUPLICATE_SEND_COOLDOWN_MS = 30 * 1000;

export function hashActivationToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '').trim()).digest('hex');
}

export function buildStaffActivationUrl(rawToken: string, baseOrigin?: string): string {
  const cfg = getNotificationConfig();
  const base = (baseOrigin || cfg.appBaseUrl || 'https://www.afyaconnect.co.ke').replace(/\/+$/, '');
  return `${base}/activate-account?token=${encodeURIComponent(rawToken)}`;
}

export interface SendWelcomeEmailParams {
  facilityId: string;
  facilityName: string;
  user: UserSession;
  roleLabel?: string;
  clinicalDiscipline?: string;
  registrationNumber?: string;
  actor?: Partial<UserSession>;
  isResend?: boolean;
  baseOrigin?: string;
}

export interface WelcomeEmailDispatchOutcome {
  invitation: StaffInvitationRecord;
  delivered: boolean;
  delivery_status: StaffInvitationRecord['delivery_status'];
  error_code?: string;
  error_message?: string;
  cooldown_blocked?: boolean;
}

/**
 * Generates a single-use cryptographic activation token (stored hashed only),
 * revokes prior pending tokens on resend, enforces duplicate-send cooldown,
 * and dispatches the welcome email strictly through the real Central Notification Router.
 * NEVER fabricates SENT status when SMTP / Resend is unconfigured or rejects the recipient.
 */
export async function issueStaffActivationAndSendEmail(
  params: SendWelcomeEmailParams
): Promise<WelcomeEmailDispatchOutcome> {
  const db = centreRbacEngine.ensureRbacCollections();
  const now = new Date();
  const nowIso = now.toISOString();
  const cleanEmail = String(params.user.email || '').trim().toLowerCase();

  // Duplicate-send guard within cooldown window for same facility+email
  const recentInvite = db.staffInvitations.find(
    (inv) =>
      inv.facility_id === params.facilityId &&
      inv.email.toLowerCase() === cleanEmail &&
      (inv.status === 'PENDING' || inv.status === 'QUEUED' || inv.status === 'SENT') &&
      now.getTime() - new Date(inv.last_sent_at || inv.created_at).getTime() < DUPLICATE_SEND_COOLDOWN_MS
  );

  if (recentInvite && !params.isResend) {
    return {
      invitation: recentInvite,
      delivered: recentInvite.delivery_status === 'SENT' || recentInvite.delivery_status === 'DELIVERED',
      delivery_status: recentInvite.delivery_status,
      cooldown_blocked: true,
      error_message: recentInvite.delivery_error || undefined,
    };
  }

  // Revoke any previous non-accepted invitations for this user in this facility before issuing fresh token
  for (const prev of db.staffInvitations) {
    if (
      prev.facility_id === params.facilityId &&
      (prev.user_id === params.user.id || prev.email.toLowerCase() === cleanEmail) &&
      prev.status !== 'ACCEPTED' &&
      prev.status !== 'REVOKED'
    ) {
      prev.status = 'REVOKED';
    }
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashActivationToken(rawToken);
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS).toISOString();
  const inviteUrl = buildStaffActivationUrl(rawToken, params.baseOrigin);

  const roleBadge =
    params.roleLabel ||
    formatAuthoritativeRoleBadge({
      role: params.user.role,
      practitioner_subtype: params.user.practitioner_subtype,
      clinical_discipline: params.clinicalDiscipline || params.user.clinical_discipline,
    });

  const existingAttempts = db.staffInvitations
    .filter((i) => i.facility_id === params.facilityId && i.email.toLowerCase() === cleanEmail)
    .reduce((max, i) => Math.max(max, Number(i.attempt_count || 0)), 0);

  const invitation: StaffInvitationRecord = {
    id: `inv-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: params.facilityId,
    facility_name: params.facilityName,
    user_id: params.user.id,
    email: cleanEmail,
    full_name: params.user.name,
    role: params.user.role,
    application_role: toCanonicalApplicationRole(params.user.role),
    clinical_discipline: params.clinicalDiscipline || params.user.clinical_discipline || params.user.practitioner_subtype,
    token_hash: tokenHash,
    status: 'PENDING',
    delivery_status: 'PENDING',
    attempt_count: existingAttempts + 1,
    expires_at: expiresAt,
    created_by: params.actor?.id || 'system',
    created_by_name: params.actor?.name || 'System',
    created_at: nowIso,
  };

  db.staffInvitations.unshift(invitation);

  const dispatchResult = await notificationRouter.sendNotification({
    userId: params.user.id,
    facilityId: params.facilityId,
    profileType: 'facility',
    event: 'staff_invited',
    category: 'security',
    priority: 'HIGH',
    channel: 'email',
    recipient: cleanEmail,
    skipRateLimit: Boolean(params.isResend),
    idempotencyKey: `staff-invite-${invitation.id}`,
    payload: {
      staff_name: params.user.name,
      recipient_email: cleanEmail,
      facility_name: params.facilityName,
      role_label: roleBadge,
      clinical_discipline: invitation.clinical_discipline || '',
      registration_number: params.registrationNumber || params.user.registration_number || '',
      invite_url: inviteUrl,
    },
  });

  if (dispatchResult.status === 'SENT' || dispatchResult.status === 'DELIVERED') {
    invitation.status = 'SENT';
    invitation.delivery_status = 'SENT';
    invitation.provider = dispatchResult.provider;
    invitation.provider_message_id = dispatchResult.providerMessageId;
    invitation.last_sent_at = new Date().toISOString();
    invitation.delivery_error = undefined;

    centreRbacEngine.recordIdentityAudit({
      facility_id: params.facilityId,
      actor_user_id: params.actor?.id,
      actor_name: params.actor?.name,
      target_user_id: params.user.id,
      target_email: cleanEmail,
      event_type: 'WELCOME_EMAIL_SENT',
      outcome: 'success',
      details: {
        invitation_id: invitation.id,
        provider: dispatchResult.provider,
        provider_message_id: dispatchResult.providerMessageId,
        is_resend: Boolean(params.isResend),
      },
    });
  } else {
    invitation.status = 'FAILED';
    invitation.delivery_status = 'FAILED';
    invitation.provider = dispatchResult.provider;
    invitation.last_error_code = dispatchResult.code || dispatchResult.status;
    invitation.delivery_error =
      dispatchResult.error ||
      `Email delivery could not complete (${dispatchResult.status}).`;

    centreRbacEngine.recordIdentityAudit({
      facility_id: params.facilityId,
      actor_user_id: params.actor?.id,
      actor_name: params.actor?.name,
      target_user_id: params.user.id,
      target_email: cleanEmail,
      event_type: 'WELCOME_EMAIL_FAILED',
      outcome: 'failed',
      details: {
        invitation_id: invitation.id,
        provider: dispatchResult.provider,
        status: dispatchResult.status,
        error_code: dispatchResult.code,
        error_message: invitation.delivery_error,
      },
    });
  }

  storageManager.saveImmediate();

  return {
    invitation,
    delivered: dispatchResult.status === 'SENT' || dispatchResult.status === 'DELIVERED',
    delivery_status: invitation.delivery_status,
    error_code: invitation.last_error_code,
    error_message: invitation.delivery_error,
  };
}

export function verifyStaffActivationToken(rawToken: string): {
  valid: boolean;
  status: number;
  error?: string;
  invitation?: StaffInvitationRecord;
  professional?: ProfessionalProfile;
  user?: UserSession;
  preview?: {
    staff_name: string;
    email: string;
    facility_name: string;
    role_display: string;
    clinical_discipline?: string;
    expires_at?: string;
  };
} {
  const token = String(rawToken || '').trim();
  if (!token) {
    return { valid: false, status: 400, error: 'Activation token is required.' };
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const tokenHash = hashActivationToken(token);
  const inv = db.staffInvitations.find((i) => i.token_hash === tokenHash);

  if (inv) {
    if (inv.status === 'ACCEPTED' || inv.used_at) {
      return {
        valid: false,
        status: 410,
        error: 'This activation link has already been used. Sign in with your password or request a password reset.',
      };
    }
    if (inv.status === 'REVOKED') {
      return {
        valid: false,
        status: 410,
        error: 'This activation link was superseded by a newer invitation. Use the latest email link.',
      };
    }
    if (inv.status === 'EXPIRED' || (inv.expires_at && new Date(inv.expires_at).getTime() < Date.now())) {
      inv.status = 'EXPIRED';
      storageManager.saveImmediate();
      return {
        valid: false,
        status: 410,
        error: 'Activation link has expired (48h limit). Please ask your Facility Administrator to resend the invite.',
      };
    }

    const user =
      db.users.find((u) => u.id === inv.user_id) ||
      db.users.find((u) => u.email.trim().toLowerCase() === inv.email.toLowerCase());
    const prof = (db.professionals || []).find(
      (p) =>
        p.facility_id === inv.facility_id &&
        ((inv.user_id && p.user_id === inv.user_id) || (p.email || '').trim().toLowerCase() === inv.email.toLowerCase())
    );
    const fac = db.pharmacies.find((f) => f.id === inv.facility_id);
    const roleDisplay = formatAuthoritativeRoleBadge({
      role: inv.role || inv.role_code,
      practitioner_subtype: inv.clinical_discipline || user?.practitioner_subtype,
      clinical_discipline: inv.clinical_discipline || user?.clinical_discipline,
    });

    return {
      valid: true,
      status: 200,
      invitation: inv,
      professional: prof,
      user,
      preview: {
        staff_name: user?.name || inv.full_name || inv.email,
        email: inv.email,
        facility_name: fac?.name || inv.facility_name || 'AfyaConnect Facility',
        role_display: roleDisplay,
        clinical_discipline: inv.clinical_discipline || prof?.clinical_discipline || prof?.specialty,
        expires_at: inv.expires_at,
      },
    };
  }

  // Fallback compatibility with legacy professionals.activation_token or users.reset_token
  const prof = (db.professionals || []).find((p) => p.activation_token === token);
  if (prof) {
    if (prof.activation_expires_at && new Date(prof.activation_expires_at).getTime() < Date.now()) {
      return {
        valid: false,
        status: 410,
        error: 'Activation link has expired. Request a new invitation from your Facility Administrator.',
      };
    }
    const user = prof.user_id
      ? db.users.find((u) => u.id === prof.user_id)
      : db.users.find((u) => (u.email || '').trim().toLowerCase() === (prof.email || '').trim().toLowerCase());
    const fac = db.pharmacies.find((f) => f.id === prof.facility_id);
    return {
      valid: true,
      status: 200,
      professional: prof,
      user,
      preview: {
        staff_name: prof.full_name,
        email: prof.email || user?.email || '',
        facility_name: fac?.name || 'AfyaConnect Facility',
        role_display: formatAuthoritativeRoleBadge({
          role: 'professional',
          clinical_discipline: prof.clinical_discipline || prof.specialty,
        }),
        clinical_discipline: prof.clinical_discipline || prof.specialty,
        expires_at: prof.activation_expires_at,
      },
    };
  }

  const userByReset = db.users.find((u) => (u as any).reset_token === token);
  if (userByReset) {
    const exp = (userByReset as any).reset_token_expires;
    if (exp && new Date(exp).getTime() < Date.now()) {
      return {
        valid: false,
        status: 410,
        error: 'Password reset link has expired. Request a new password reset.',
      };
    }
    const fac = db.pharmacies.find((f) => f.id === userByReset.pharmacy_id);
    return {
      valid: true,
      status: 200,
      user: userByReset,
      preview: {
        staff_name: userByReset.name,
        email: userByReset.email,
        facility_name: fac?.name || 'AfyaConnect Facility',
        role_display: formatAuthoritativeRoleBadge(userByReset),
        clinical_discipline: userByReset.clinical_discipline || userByReset.practitioner_subtype,
        expires_at: exp,
      },
    };
  }

  return {
    valid: false,
    status: 404,
    error: 'Activation link is invalid or has already been used.',
  };
}

export async function consumeStaffActivationToken(params: {
  rawToken: string;
  newPassword: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<{
  ok: boolean;
  status: number;
  error?: string;
  message?: string;
  user?: UserSession;
  professional?: ProfessionalProfile;
}> {
  const passwordStr = String(params.newPassword || '');
  if (passwordStr.length < 6) {
    return {
      ok: false,
      status: 400,
      error: 'Valid activation token and password (min 6 characters) are required.',
    };
  }

  const verified = verifyStaffActivationToken(params.rawToken);
  if (!verified.valid) {
    return { ok: false, status: verified.status, error: verified.error };
  }

  const db = centreRbacEngine.ensureRbacCollections();
  const now = new Date().toISOString();
  const inv = verified.invitation;
  let targetUser = verified.user;
  const prof = verified.professional;

  const facilityId = inv?.facility_id || prof?.facility_id || targetUser?.pharmacy_id || '';
  const targetRole = (inv?.role || (prof ? 'professional' : targetUser?.role) || 'receptionist') as Role;

  if (targetUser) {
    targetUser.temp_password = passwordStr;
    (targetUser as any).password = passwordStr;
    targetUser.must_change_password = false;
    targetUser.status = 'active';
    targetUser.account_status = 'ACTIVE';
    (targetUser as any).reset_token = undefined;
    (targetUser as any).reset_token_expires = undefined;
  } else if (inv) {
    const newId = inv.user_id || `user-pc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const newUserCreated: UserSession = {
      id: newId,
      pharmacy_id: facilityId,
      name: inv.full_name,
      email: inv.email.toLowerCase(),
      phone: '',
      role: targetRole,
      application_role: toCanonicalApplicationRole(targetRole) || undefined,
      status: 'active',
      account_status: 'ACTIVE',
      mfa_enabled: ['centre_owner', 'centre_admin', 'clinical_director', 'professional', 'admin', 'pharmacist', 'pharmTech'].includes(targetRole),
      temp_password: passwordStr,
      must_change_password: false,
      clinical_discipline: inv.clinical_discipline,
      created_at: now,
    };
    targetUser = newUserCreated;
    db.users.push(newUserCreated);
  } else if (prof) {
    const newId = prof.user_id || `user-prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    prof.user_id = newId;
    targetUser = {
      id: newId,
      pharmacy_id: prof.facility_id,
      name: prof.full_name,
      email: (prof.email || '').toLowerCase(),
      phone: prof.phone || '',
      role: 'professional',
      application_role: 'PRACTITIONER',
      status: 'active',
      account_status: 'ACTIVE',
      mfa_enabled: false,
      temp_password: passwordStr,
      must_change_password: false,
      clinical_discipline: prof.clinical_discipline || prof.specialty,
      created_at: now,
    };
    db.users.push(targetUser);
  }

  if (targetUser && facilityId) {
    const existingAssignment = db.facilityUserAssignments.find(
      (a) => a.user_id === targetUser!.id && a.facility_id === facilityId
    );
    if (existingAssignment) {
      existingAssignment.status = 'active';
      existingAssignment.updated_at = now;
    } else if (prof || inv) {
      try {
        centreRbacEngine.upsertAssignment({
          user_id: targetUser.id,
          facility_id: facilityId,
          role_code: targetRole,
          practitioner_subtype: (inv?.clinical_discipline || prof?.clinical_discipline || targetUser.practitioner_subtype) as any,
          status: 'active',
          actor: targetUser,
        });
      } catch {
        // Ignore if assignment role is pharmacy-specific
      }
    }

    if (supabaseRepository.isConfigured()) {
      try {
        const supaRes = await supabaseRepository.updateUserPasswordOrProvision({
          email: targetUser.email,
          password: passwordStr,
          role: targetRole,
          pharmacy_id: facilityId,
          full_name: targetUser.name,
          userId: targetUser.id,
        });
        if (supaRes?.userId && supaRes.userId !== targetUser.id) {
          const oldId = targetUser.id;
          targetUser.id = supaRes.userId;
          targetUser.auth_provider_linked = true;
          if (prof) prof.user_id = supaRes.userId;
          for (const a of db.facilityUserAssignments) {
            if (a.user_id === oldId) a.user_id = supaRes.userId;
          }
          if (inv) inv.user_id = supaRes.userId;
        }
      } catch (err) {
        console.warn('[staff-activate] Supabase user update skipped:', (err as any)?.message || err);
      }
    }
  }

  if (prof) {
    prof.activation_token = undefined;
    prof.activated_at = now;
    prof.verification_status = 'verified';
    prof.verification_state = 'APPROVED';
    prof.regulatory_verification_status = 'verified';
    prof.status = 'active';
    prof.updated_at = now;
    if (targetUser) prof.user_id = targetUser.id;
    prof.verification_history = prof.verification_history || [];
    prof.verification_history.push({
      action: 'ACCOUNT_ACTIVATED',
      previous_state: 'INVITED',
      new_state: 'APPROVED',
      actor_id: targetUser?.id || 'self',
      actor_name: prof.full_name,
      actor_role: 'professional',
      timestamp: now,
    });
  }

  if (inv) {
    inv.status = 'ACCEPTED';
    inv.accepted_at = now;
    inv.used_at = now;
    if (targetUser) inv.user_id = targetUser.id;
  }

  if (targetUser && facilityId) {
    centreRbacEngine.recordIdentityAudit({
      facility_id: facilityId,
      actor_user_id: targetUser.id,
      actor_name: targetUser.name,
      target_user_id: targetUser.id,
      target_email: targetUser.email,
      event_type: inv ? 'INVITATION_ACCEPTED' : 'PASSWORD_SET',
      outcome: 'success',
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      details: {
        invitation_id: inv?.id,
        role: targetRole,
      },
    });
    centreRbacEngine.recordIdentityAudit({
      facility_id: facilityId,
      actor_user_id: targetUser.id,
      actor_name: targetUser.name,
      target_user_id: targetUser.id,
      target_email: targetUser.email,
      event_type: 'PASSWORD_SET',
      outcome: 'success',
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
      details: { via: inv ? 'activation_link' : prof ? 'practitioner_activation' : 'reset_token' },
    });
  }

  storageManager.saveImmediate();

  return {
    ok: true,
    status: 200,
    user: targetUser,
    professional: prof,
    message: 'Account activated successfully. You can now sign in with your password.',
  };
}

/**
 * Queues a Facility Administrator creation/promotion request for SuperAdmin approval.
 */
export function createSuperAdminApprovalRequest(params: {
  facilityId: string;
  facilityName: string;
  requestType: AdminApprovalRequestRecord['request_type'];
  targetEmail: string;
  targetName: string;
  targetPhone?: string;
  targetUserId?: string;
  currentRole?: Role;
  requestedRole: Role;
  justification?: string;
  actor: UserSession;
}): AdminApprovalRequestRecord {
  const db = centreRbacEngine.ensureRbacCollections();
  const now = new Date().toISOString();
  const cleanEmail = params.targetEmail.trim().toLowerCase();

  // Deduplicate existing pending request for the same target email & facility
  const existing = db.adminApprovalRequests.find(
    (r) =>
      r.facility_id === params.facilityId &&
      r.target_email.toLowerCase() === cleanEmail &&
      r.status === 'PENDING_SUPERADMIN_APPROVAL'
  );
  if (existing) return existing;

  const record: AdminApprovalRequestRecord = {
    id: `apr-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: params.facilityId,
    facility_name: params.facilityName,
    request_type: params.requestType,
    target_user_id: params.targetUserId,
    target_email: cleanEmail,
    target_name: params.targetName.trim(),
    target_phone: params.targetPhone,
    current_role: params.currentRole,
    requested_role: params.requestedRole,
    justification: params.justification?.trim() || 'Requested elevated Facility Administrator privileges',
    requested_by_id: params.actor.id,
    requested_by_name: params.actor.name,
    requested_by_email: params.actor.email,
    status: 'PENDING_SUPERADMIN_APPROVAL',
    created_at: now,
  };

  db.adminApprovalRequests.unshift(record);

  centreRbacEngine.recordIdentityAudit({
    facility_id: params.facilityId,
    actor_user_id: params.actor.id,
    actor_name: params.actor.name,
    target_user_id: params.targetUserId,
    target_email: cleanEmail,
    event_type: 'ADMIN_APPROVAL_REQUESTED',
    outcome: 'allowed',
    details: {
      approval_request_id: record.id,
      request_type: record.request_type,
      requested_role: record.requested_role,
    },
  });

  storageManager.saveImmediate();
  return record;
}

export { normalizeSubmittedStaffRole, formatAuthoritativeRoleBadge };
