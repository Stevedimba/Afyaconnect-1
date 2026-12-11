import { Request } from 'express';
import { PharmacyTenant, UserSession } from '../types/index.ts';
import { isCentreStaffRole } from '../data/defaultCentreRbac.ts';
import { buildProviderDpaSeedForFacility } from './compliance/ProviderDPAService.ts';
import { centreRbacEngine, isProfessionalCentreFacility } from './rbac/CentreRbacEngine.ts';
import { storageManager } from './storage.ts';
import { supabaseRepository } from './supabaseRepository.ts';

function isUuidString(value?: string | null): boolean {
  return Boolean(
    value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
  );
}

export interface FacilityResolutionResult {
  facility: PharmacyTenant | null;
  authorized: boolean;
  statusCode: number;
  error?: string;
}

export function extractSupabaseJwtFromReq(req?: Request): string | undefined {
  if (!req) return undefined;
  const supaHeader = req.headers['x-supabase-token'] as string | undefined;
  if (supaHeader && supaHeader.trim()) return supaHeader.trim();
  const auth = req.headers['authorization'] as string | undefined;
  if (auth && auth.startsWith('Bearer ') && auth.length > 40) {
    return auth.slice(7).trim();
  }
  return undefined;
}

export function isFinanceAdminUser(user?: UserSession): boolean {
  return Boolean(user && ['superadmin', 'finance_officer'].includes(user.role));
}

/**
 * Keeps runtime finance/DPA store metadata aligned with the resolved Supabase facility
 * without writing back to Supabase or altering non-finance records.
 */
export function syncFacilityMetadataForFinance(facility: PharmacyTenant): void {
  const db = storageManager.getState();
  db.pharmacies ??= [];
  const existingIdx = db.pharmacies.findIndex((p) => p.id === facility.id);
  if (existingIdx >= 0) {
    db.pharmacies[existingIdx] = { ...db.pharmacies[existingIdx], ...facility };
  } else {
    db.pharmacies.push(facility);
  }

  db.providerDpaAgreements ??= [];
  const existingDpa = db.providerDpaAgreements.find((d) => d.facility_id === facility.id);
  if (!existingDpa) {
    db.providerDpaAgreements.push(buildProviderDpaSeedForFacility(facility, (facility as any).partner_acceptance));
  }
}

async function resolveMemberFacilityId(
  user: UserSession,
  req?: Request,
  userJwt?: string
): Promise<string | undefined> {
  if (user.pharmacy_id && user.pharmacy_id !== 'all' && user.pharmacy_id !== 'klinik_platform') {
    return user.pharmacy_id.trim();
  }

  const headerPharmacyId = String(req?.headers?.['x-pharmacy-id'] || '').trim();
  if (headerPharmacyId && headerPharmacyId !== 'all' && headerPharmacyId !== 'klinik_platform') {
    return headerPharmacyId;
  }

  const assignments = centreRbacEngine
    .getUserFacilityAssignments(user.id)
    .filter((a) => a.status === 'active');
  if (assignments.length > 0 && assignments[0].facility_id) {
    return assignments[0].facility_id.trim();
  }

  if (supabaseRepository.isConfigured()) {
    const memberFacility = await supabaseRepository.selectFacilityForStaffUser(user.id, user.email, userJwt);
    if (memberFacility?.id) {
      return memberFacility.id;
    }
  }

  return undefined;
}

async function isAuthorizedForFacility(params: {
  user: UserSession;
  facility: PharmacyTenant;
  action: 'READ' | 'CREATE' | 'UPDATE';
  userJwt?: string;
}): Promise<boolean> {
  const { user, facility, action, userJwt } = params;
  if (user.status && user.status !== 'active') return false;
  if (isFinanceAdminUser(user)) return true;

  // Verify user belongs to this facility via session, RBAC assignment, or Supabase membership
  const assignments = centreRbacEngine
    .getUserFacilityAssignments(user.id)
    .filter((a) => a.status === 'active');
  const assignedToFacility = assignments.some((a) => a.facility_id === facility.id);
  const sessionMatches = user.pharmacy_id === facility.id;

  let supabaseMemberMatches = false;
  if (!assignedToFacility && !sessionMatches && supabaseRepository.isConfigured()) {
    const facEmail = String(facility.email || '').trim().toLowerCase();
    const cfgAdminEmail = String((facility as any).consultation_config?.admin_email || '').trim().toLowerCase();
    const userEmail = String(user.email || '').trim().toLowerCase();
    const ownerId = String(
      (facility as any).owner_id || (facility as any).consultation_config?.owner_id || ''
    ).trim();
    if (
      (ownerId && ownerId === user.id) ||
      (userEmail && ((facEmail && facEmail === userEmail) || (cfgAdminEmail && cfgAdminEmail === userEmail)))
    ) {
      supabaseMemberMatches = true;
    } else if (isUuidString(user.id)) {
      const profileRes = await supabaseRepository.getProfileById(user.id, userJwt);
      if (profileRes.row?.facility_id && String(profileRes.row.facility_id).trim() === facility.id) {
        supabaseMemberMatches = true;
      } else {
        const staffFac = await supabaseRepository.selectFacilityForStaffUser(
          user.id,
          user.email || profileRes.row?.email,
          userJwt
        );
        if (staffFac?.id === facility.id) {
          supabaseMemberMatches = true;
        }
      }
    }
  }

  if (!sessionMatches && !assignedToFacility && !supabaseMemberMatches) {
    return false;
  }

  // Ensure RBAC engine sees current facility metadata before checking role permissions
  syncFacilityMetadataForFinance(facility);

  if (isProfessionalCentreFacility(facility) || isCentreStaffRole(user.role)) {
    const auth = centreRbacEngine.authorize({
      user,
      facilityId: facility.id,
      category: action === 'READ' ? 'billing' : 'payments',
      action,
    });
    return auth.allowed;
  }

  const normalizedRole = String(user.role || '').trim().toLowerCase();
  return [
    'admin',
    'facility',
    'pharmacy_admin',
    'facility_admin',
    'owner',
    'pharmacy_owner',
    'pharmacist',
    'pharmtech',
  ].includes(normalizedRole);
}

/**
 * Shared server-side helper:
 * Resolves facility from session / facility membership, then looks up strictly by `facilities.id`
 * in `public.facilities` where `status='active'` AND `approval_status='approved'`.
 * Never looks up by premise_code, AFYA-356, facility_code, or user_id.
 */
export async function getCurrentFacility(params: {
  req?: Request & { user?: UserSession };
  user?: UserSession;
  facilityId?: string;
  action?: 'READ' | 'CREATE' | 'UPDATE';
  requireApprovedActive?: boolean;
}): Promise<FacilityResolutionResult> {
  const actor = params.user || params.req?.user;
  if (!actor) {
    return {
      facility: null,
      authorized: false,
      statusCode: 401,
      error: 'Authentication required.',
    };
  }
  if (actor.status && actor.status !== 'active') {
    return {
      facility: null,
      authorized: false,
      statusCode: 403,
      error: `Account is ${actor.status}. Access denied.`,
    };
  }

  const userJwt = extractSupabaseJwtFromReq(params.req);
  const action = params.action || 'READ';
  const requireApprovedActive = params.requireApprovedActive !== false;

  const rawRequested = String(params.facilityId ?? params.req?.params?.facilityId ?? '').trim();
  let candidateFacilityId: string | undefined =
    rawRequested && rawRequested !== 'all' ? rawRequested : undefined;

  if (!candidateFacilityId) {
    candidateFacilityId = await resolveMemberFacilityId(actor, params.req, userJwt);
  }

  if (!candidateFacilityId) {
    return {
      facility: null,
      authorized: false,
      statusCode: 404,
      error: 'Facility not found (no facility membership ID resolved for current session).',
    };
  }

  let facility: PharmacyTenant | null = null;
  let supaDiag: any = null;

  if (supabaseRepository.isConfigured()) {
    if (requireApprovedActive) {
      const supaRes = await supabaseRepository.selectApprovedActiveFacilityById(
        candidateFacilityId,
        userJwt
      );
      if (supaRes.error) {
        return {
          facility: null,
          authorized: false,
          statusCode: 500,
          error: `Facility lookup failed for id "${candidateFacilityId}": ${supaRes.error}`,
        };
      }
      supaDiag = supaRes.diagnostic;
      facility = supaRes.data;

      // If actor's own session/profile held a stale non-existent UUID (never when requesting another existing facility),
      // safely reconcile via verified membership (owner_id / consultation_config.owner_id / email -> status='active' & approval_status='approved')
      const isOwnStaleLookup =
        !facility &&
        (!supaDiag || supaDiag.exists === false) &&
        !isFinanceAdminUser(actor) &&
        (!rawRequested || rawRequested === actor.pharmacy_id || !actor.pharmacy_id || actor.pharmacy_id === 'all');
      if (isOwnStaleLookup) {
        const reconciled = await supabaseRepository.selectFacilityForStaffUser(actor.id, actor.email, userJwt);
        if (reconciled?.id) {
          console.warn('[Facilities Finance Diagnostic] Reconciled stale facility ID from verified membership:', {
            staleCandidateId: candidateFacilityId,
            resolvedFacilityId: reconciled.id,
            facilityCode: reconciled.pharmacy_code,
            actorId: actor.id,
          });
          facility = reconciled;
          candidateFacilityId = reconciled.id;
        }
      }
    } else if (isUuidString(candidateFacilityId)) {
      const supaRes = await supabaseRepository.selectFacilityById(candidateFacilityId);
      if (supaRes.error) {
        return {
          facility: null,
          authorized: false,
          statusCode: 500,
          error: `Facility lookup failed for id "${candidateFacilityId}": ${supaRes.error}`,
        };
      }
      facility = supaRes.data;
    }

    // Optional dev/test seed fallback strictly by exact id (never by facility_code/premise_code)
    if (!facility && !isUuidString(candidateFacilityId) && !storageManager.isProduction()) {
      const localMatch = storageManager.getState().pharmacies.find((p) => p.id === candidateFacilityId);
      if (
        localMatch &&
        (!requireApprovedActive ||
          (localMatch.status === 'active' &&
            localMatch.approval_status !== 'pending_approval' &&
            localMatch.approval_status !== 'rejected'))
      ) {
        facility = localMatch;
      }
    }
  } else {
    const localMatch = storageManager.getState().pharmacies.find((p) => p.id === candidateFacilityId);
    if (
      localMatch &&
      (!requireApprovedActive ||
        (localMatch.status === 'active' &&
          localMatch.approval_status !== 'pending_approval' &&
          localMatch.approval_status !== 'rejected'))
    ) {
      facility = localMatch;
    }
  }

  if (!facility) {
    console.warn('[Facilities Finance Diagnostic] getCurrentFacility failed:', {
      candidateFacilityId,
      rawRequested,
      actorId: actor.id,
      actorEmail: actor.email,
      actorPharmacyId: actor.pharmacy_id,
      supabaseConfigured: supabaseRepository.isConfigured(),
      hasServiceRole: supabaseRepository.hasServiceRole(),
      hasUserJwt: Boolean(userJwt),
      diagnostic: supaDiag,
    });
    const statusHint =
      supaDiag && supaDiag.exists
        ? ` (found row "${supaDiag.name || supaDiag.facility_code || candidateFacilityId}" with status=${supaDiag.status}, approval_status=${supaDiag.approval_status})`
        : '';
    return {
      facility: null,
      authorized: false,
      statusCode: 404,
      error: `Active approved facility not found for facilities.id "${candidateFacilityId}"${statusHint}.`,
    };
  }

  const authorized = await isAuthorizedForFacility({
    user: actor,
    facility,
    action,
    userJwt,
  });

  if (!authorized) {
    return {
      facility: null,
      authorized: false,
      statusCode: 403,
      error: 'Forbidden: Cross-facility financial access denied.',
    };
  }

  syncFacilityMetadataForFinance(facility);

  return {
    facility,
    authorized: true,
    statusCode: 200,
  };
}
