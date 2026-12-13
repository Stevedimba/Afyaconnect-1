import express, { Request, Response } from 'express';
import {
  CentrePermissionCategory,
  CorporateClient,
  CorporateEligibilityCheckResult,
  CorporateInvoice,
  CorporateMember,
  CorporatePayment,
  CorporateServiceCategory,
  CorporateServiceEntitlement,
  CorporateTransaction,
  PermissionAction,
  Role,
  UserSession,
} from '../types/index.ts';
import { DatabaseState, storageManager } from './storage.ts';
import { calculateAgeYears } from './compliance/PatientPrivacyService.ts';
import {
  calculateFacilityCorporateFee,
  checkCorporateCreditExposureAllowed,
  getOrInitFacilityBillingProfile,
  processCompletedCorporateServiceFee,
} from './financeEngine.ts';
import {
  isNonPharmacyFacility,
  professionalSubscriptionEngine,
} from './subscription/ProfessionalSubscriptionEngine.ts';
import { centreRbacEngine, isProfessionalCentreFacility } from './rbac/CentreRbacEngine.ts';
import { isCentreStaffRole } from '../data/defaultCentreRbac.ts';

export const corporateRouter = express.Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

type CorporateDbState = DatabaseState &
  Required<
    Pick<
      DatabaseState,
      | 'pharmacies'
      | 'users'
      | 'auditLogs'
      | 'corporateClients'
      | 'corporateMembers'
      | 'corporateEntitlements'
      | 'corporateTransactions'
      | 'corporateInvoices'
      | 'corporatePayments'
    >
  >;

export function ensureCorporateCollections(): CorporateDbState {
  const db = storageManager.getState();
  if (!db.pharmacies) db.pharmacies = [];
  if (!db.users) db.users = [];
  if (!db.auditLogs) db.auditLogs = [];
  if (!db.corporateClients) db.corporateClients = [];
  if (!db.corporateMembers) db.corporateMembers = [];
  if (!db.corporateEntitlements) db.corporateEntitlements = [];
  if (!db.corporateTransactions) db.corporateTransactions = [];
  if (!db.corporateInvoices) db.corporateInvoices = [];
  if (!db.corporatePayments) db.corporatePayments = [];
  return db as CorporateDbState;
}

function resolveRequestUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = ensureCorporateCollections();
  const authHeader = req.headers['authorization'] as string | undefined;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim();
    const tokenUser = db.users.find((u) => token.includes(u.id) || (u as any).session_token === token);
    if (tokenUser) return tokenUser;
  }
  const reqUserId = req.headers['x-user-id'] as string | undefined;
  if (reqUserId) {
    return db.users.find((u) => u.id === reqUserId);
  }
  return undefined;
}

function normalizePhone(phone?: string): string {
  if (!phone) return '';
  const digits = String(phone).replace(/[^0-9]/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if (digits.startsWith('7') && digits.length === 9) {
    return `254${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 9) {
    return `254${digits}`;
  }
  return digits;
}

function phonesMatch(a?: string, b?: string): boolean {
  const na = normalizePhone(a);
  const nb = normalizePhone(b);
  if (!na || !nb) return false;
  return na === nb || (na.length >= 9 && nb.length >= 9 && (na.endsWith(nb.slice(-9)) || nb.endsWith(na.slice(-9))));
}

function isFacilityAdminOrStaff(user: UserSession | undefined, facilityId?: string): boolean {
  if (!user) return false;
  if (user.status && user.status !== 'active') return false;
  if (user.role === 'superadmin') return true;
  if (user.role === 'patient' || user.role === 'courier') return false;
  if (!facilityId) return true;
  const assignments = centreRbacEngine.getUserFacilityAssignments(user.id);
  if (assignments.length > 0) {
    return assignments.some((a) => a.facility_id === facilityId && a.status === 'active');
  }
  return user.pharmacy_id === facilityId;
}

function authorizeCorporateOperation(
  user: UserSession | undefined,
  facilityId: string | undefined,
  category: CentrePermissionCategory,
  action: PermissionAction,
  corporateClientId?: string
): { allowed: true; assignedCorporateIds?: string[] } | { allowed: false; status: number; error: string } {
  if (!user) return { allowed: false, status: 401, error: 'Authentication required.' };
  if (user.status && user.status !== 'active') {
    return { allowed: false, status: 403, error: `Account is ${user.status}. Access denied.` };
  }
  if (user.role === 'superadmin') return { allowed: true };
  if (user.role === 'patient' || user.role === 'courier') {
    return { allowed: false, status: 403, error: 'Facility staff or SuperAdmin role required.' };
  }

  const targetFacId = facilityId || user.pharmacy_id;
  const db = ensureCorporateCollections();
  const fac = db.pharmacies.find((p) => p.id === targetFacId);

  if (isProfessionalCentreFacility(fac) || isCentreStaffRole(user.role)) {
    const auth = centreRbacEngine.authorize({
      user,
      facilityId: targetFacId,
      category,
      action,
      target: corporateClientId ? { corporate_client_id: corporateClientId } : undefined,
    });
    if (!auth.allowed) {
      return { allowed: false, status: auth.status, error: auth.error };
    }
    return {
      allowed: true,
      assignedCorporateIds:
        auth.context.assigned_corporate_client_ids.length > 0
          ? auth.context.assigned_corporate_client_ids
          : undefined,
    };
  }

  // Existing Pharmacy facility authorization preserved intact
  if (!isFacilityAdminOrStaff(user, targetFacId)) {
    return { allowed: false, status: 403, error: 'Cross-facility access denied for corporate client records.' };
  }
  return { allowed: true };
}

function recordCorporateAudit(
  facilityId: string,
  user: { id: string; name: string; role: Role },
  event: string,
  severity: 'info' | 'medium' | 'high',
  details: string
) {
  const db = ensureCorporateCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  db.auditLogs.unshift({
    id: `audit-corp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: facilityId,
    pharmacy_name: facility?.name || 'AfyaConnect Facility',
    user_id: user.id,
    user_name: user.name,
    user_role: user.role,
    event: event as any,
    severity,
    details,
    timestamp: new Date().toISOString(),
    ip_address: '127.0.0.1',
  });
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Authoritative Server-Side Corporate Coverage Verification
 */
export function verifyCorporateEligibility(params: {
  facility_id: string;
  service_category: CorporateServiceCategory | string;
  gross_amount_kes: number;
  phone?: string;
  email?: string;
  corporate_client_id?: string;
}): CorporateEligibilityCheckResult {
  const db = ensureCorporateCollections();
  const { facility_id, service_category, gross_amount_kes, phone, email, corporate_client_id } = params;
  const normalizedEmail = (email || '').trim().toLowerCase();
  const gross = Math.max(0, Number(gross_amount_kes) || 0);

  if (!facility_id || (!phone && !email)) {
    return {
      eligible: false,
      reason_code: 'NOT_FOUND',
      reason_message: 'Facility ID and corporate member phone or email are required for verification.',
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: false,
      effective_charge_kes: gross,
      corporate_share_kes: 0,
      customer_copay_kes: gross,
      remaining_org_credit_kes: 0,
      remaining_member_limit_kes: null,
    };
  }

  // Strictly scope lookup to the selected facility to prevent cross-tenant leakage
  const facilityMembers = db.corporateMembers.filter((m) => m.facility_id === facility_id);
  const matchedMembers = facilityMembers.filter((m) => {
    if (corporate_client_id && m.corporate_client_id !== corporate_client_id) return false;
    const matchEmail = normalizedEmail && (m.email || '').trim().toLowerCase() === normalizedEmail;
    const matchPhone = phone && phonesMatch(m.phone, phone);
    return Boolean(matchEmail || matchPhone);
  });

  if (matchedMembers.length === 0) {
    return {
      eligible: false,
      reason_code: 'NOT_FOUND',
      reason_message: 'No corporate whitelist record found for this phone or email at the selected facility.',
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: false,
      effective_charge_kes: gross,
      corporate_share_kes: 0,
      customer_copay_kes: gross,
      remaining_org_credit_kes: 0,
      remaining_member_limit_kes: null,
    };
  }

  // Prefer active member if duplicate entries exist across orgs at same facility
  const member = matchedMembers.find((m) => m.status === 'active') || matchedMembers[0];
  const client = db.corporateClients.find(
    (c) => c.id === member.corporate_client_id && c.facility_id === facility_id
  );

  if (!client || client.status !== 'active') {
    return {
      eligible: false,
      reason_code: 'ORG_INACTIVE',
      reason_message: `Corporate account "${client?.organization_name || 'Organization'}" is currently ${client?.status || 'inactive'}. Please pay personally.`,
      corporate_client_id: client?.id,
      organization_name: client?.organization_name,
      corporate_member_id: member.id,
      member_name: member.full_name,
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: false,
      effective_charge_kes: gross,
      corporate_share_kes: 0,
      customer_copay_kes: gross,
      remaining_org_credit_kes: 0,
      remaining_member_limit_kes: null,
    };
  }

  // Check expiry date against current date
  const currentDate = todayISO();
  if (member.expiry_date && member.expiry_date < currentDate) {
    if (member.status !== 'expired') {
      member.status = 'expired';
      member.updated_at = new Date().toISOString();
    }
    return {
      eligible: false,
      reason_code: 'MEMBER_EXPIRED',
      reason_message: `Corporate membership for ${member.full_name} expired on ${member.expiry_date}. You may continue using personal payment.`,
      corporate_client_id: client.id,
      organization_name: client.organization_name,
      corporate_member_id: member.id,
      member_name: member.full_name,
      employee_member_number: member.employee_member_number,
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: false,
      effective_charge_kes: gross,
      corporate_share_kes: 0,
      customer_copay_kes: gross,
      remaining_org_credit_kes: Math.max(0, client.credit_limit_kes - client.current_balance_kes),
      remaining_member_limit_kes:
        typeof member.benefit_limit_kes === 'number' ? Math.max(0, member.benefit_limit_kes - member.used_benefit_kes) : null,
    };
  }

  if (member.status !== 'active') {
    return {
      eligible: false,
      reason_code: member.status === 'expired' ? 'MEMBER_EXPIRED' : 'MEMBER_SUSPENDED',
      reason_message: `Corporate membership for ${member.full_name} is ${member.status}. Please use personal payment or contact your HR coordinator.`,
      corporate_client_id: client.id,
      organization_name: client.organization_name,
      corporate_member_id: member.id,
      member_name: member.full_name,
      employee_member_number: member.employee_member_number,
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: false,
      effective_charge_kes: gross,
      corporate_share_kes: 0,
      customer_copay_kes: gross,
      remaining_org_credit_kes: Math.max(0, client.credit_limit_kes - client.current_balance_kes),
      remaining_member_limit_kes:
        typeof member.benefit_limit_kes === 'number' ? Math.max(0, member.benefit_limit_kes - member.used_benefit_kes) : null,
    };
  }

  // Check service authorization on member & org entitlements
  const memberAuthorized =
    member.authorized_services.includes('all_services') ||
    member.authorized_services.includes(service_category as CorporateServiceCategory);

  const clientEntitlements = db.corporateEntitlements.filter(
    (e) => e.corporate_client_id === client.id && e.facility_id === facility_id
  );
  const specificEntitlement =
    clientEntitlements.find((e) => e.service_category === service_category) ||
    clientEntitlements.find((e) => e.service_category === 'all_services');

  const orgAuthorized = specificEntitlement ? specificEntitlement.is_authorized : clientEntitlements.length === 0;

  if (!memberAuthorized || !orgAuthorized) {
    return {
      eligible: false,
      reason_code: 'SERVICE_UNAUTHORIZED',
      reason_message: `Service category "${service_category}" is not covered under ${client.organization_name} whitelist entitlements for ${member.full_name}.`,
      corporate_client_id: client.id,
      organization_name: client.organization_name,
      corporate_member_id: member.id,
      member_name: member.full_name,
      employee_member_number: member.employee_member_number,
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: false,
      effective_charge_kes: gross,
      corporate_share_kes: 0,
      customer_copay_kes: gross,
      remaining_org_credit_kes: Math.max(0, client.credit_limit_kes - client.current_balance_kes),
      remaining_member_limit_kes:
        typeof member.benefit_limit_kes === 'number' ? Math.max(0, member.benefit_limit_kes - member.used_benefit_kes) : null,
    };
  }

  // Apply pre-agreed corporate rate if configured (e.g. fixed consultation rate)
  let effectiveCharge = gross;
  let agreedRateApplied = false;
  if (
    specificEntitlement &&
    typeof specificEntitlement.agreed_rate_kes === 'number' &&
    specificEntitlement.agreed_rate_kes > 0 &&
    (service_category === 'consultations' || service_category === 'diagnostics')
  ) {
    effectiveCharge = specificEntitlement.agreed_rate_kes;
    agreedRateApplied = true;
  }

  const coveragePct = specificEntitlement ? Math.min(100, Math.max(0, specificEntitlement.coverage_percentage)) : 100;
  let desiredCorporateShare = Math.round((effectiveCharge * coveragePct) / 100);

  if (specificEntitlement?.per_visit_cap_kes && specificEntitlement.per_visit_cap_kes > 0) {
    desiredCorporateShare = Math.min(desiredCorporateShare, specificEntitlement.per_visit_cap_kes);
  }

  const remainingOrgCredit = Math.max(0, client.credit_limit_kes - client.current_balance_kes);
  const remainingMemberLimit =
    typeof member.benefit_limit_kes === 'number'
      ? Math.max(0, member.benefit_limit_kes - member.used_benefit_kes)
      : null;

  if (remainingOrgCredit <= 0) {
    return {
      eligible: false,
      reason_code: 'CREDIT_LIMIT_EXCEEDED',
      reason_message: `${client.organization_name} has reached its facility credit limit (KES ${client.credit_limit_kes.toLocaleString()}).`,
      corporate_client_id: client.id,
      organization_name: client.organization_name,
      corporate_member_id: member.id,
      member_name: member.full_name,
      employee_member_number: member.employee_member_number,
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: agreedRateApplied,
      effective_charge_kes: effectiveCharge,
      corporate_share_kes: 0,
      customer_copay_kes: effectiveCharge,
      remaining_org_credit_kes: 0,
      remaining_member_limit_kes: remainingMemberLimit,
    };
  }

  if (remainingMemberLimit !== null && remainingMemberLimit <= 0) {
    return {
      eligible: false,
      reason_code: 'MEMBER_BENEFIT_EXCEEDED',
      reason_message: `Member benefit allowance exhausted for ${member.full_name}. Personal payment required.`,
      corporate_client_id: client.id,
      organization_name: client.organization_name,
      corporate_member_id: member.id,
      member_name: member.full_name,
      employee_member_number: member.employee_member_number,
      service_category,
      coverage_percentage: 0,
      gross_amount_kes: gross,
      agreed_rate_applied: agreedRateApplied,
      effective_charge_kes: effectiveCharge,
      corporate_share_kes: 0,
      customer_copay_kes: effectiveCharge,
      remaining_org_credit_kes: remainingOrgCredit,
      remaining_member_limit_kes: 0,
    };
  }

  // Cap corporate share by remaining credit & remaining member allowance -> remainder falls onto customer co-pay
  let finalCorporateShare = Math.min(desiredCorporateShare, remainingOrgCredit);
  if (remainingMemberLimit !== null) {
    finalCorporateShare = Math.min(finalCorporateShare, remainingMemberLimit);
  }
  const customerCopay = Math.max(0, effectiveCharge - finalCorporateShare);
  const coverageMode: 'full' | 'partial' = customerCopay === 0 ? 'full' : 'partial';

  return {
    eligible: true,
    reason_code: 'ELIGIBLE',
    reason_message:
      coverageMode === 'full'
        ? `Fully covered under ${client.organization_name} (${coveragePct}% corporate coverage).`
        : `Partial corporate coverage (${client.organization_name}): Corporate covers KES ${finalCorporateShare.toLocaleString()}, customer co-payment KES ${customerCopay.toLocaleString()}.`,
    corporate_client_id: client.id,
    organization_name: client.organization_name,
    corporate_member_id: member.id,
    member_name: member.full_name,
    employee_member_number: member.employee_member_number,
    service_category,
    coverage_mode: coverageMode,
    coverage_percentage: coveragePct,
    gross_amount_kes: gross,
    agreed_rate_applied: agreedRateApplied,
    effective_charge_kes: effectiveCharge,
    corporate_share_kes: finalCorporateShare,
    customer_copay_kes: customerCopay,
    remaining_org_credit_kes: remainingOrgCredit,
    remaining_member_limit_kes: remainingMemberLimit,
  };
}

/**
 * Atomic Corporate Charge Posting (Re-verifies server-side before debiting)
 */
export function executeAtomicCorporateCharge(params: {
  facility_id: string;
  phone?: string;
  email?: string;
  corporate_client_id?: string;
  service_category: CorporateServiceCategory | string;
  reference_type: 'otc_order' | 'prescription_order' | 'consultation' | 'service_charge';
  reference_id: string;
  description: string;
  gross_amount_kes: number;
}): { success: true; eligibility: CorporateEligibilityCheckResult; transaction: CorporateTransaction } | { success: false; error: string; eligibility: CorporateEligibilityCheckResult } {
  const db = ensureCorporateCollections();
  const eligibility = verifyCorporateEligibility({
    facility_id: params.facility_id,
    phone: params.phone,
    email: params.email,
    corporate_client_id: params.corporate_client_id,
    service_category: params.service_category,
    gross_amount_kes: params.gross_amount_kes,
  });

  if (!eligibility.eligible || !eligibility.corporate_client_id || !eligibility.corporate_member_id) {
    return {
      success: false,
      error: eligibility.reason_message,
      eligibility,
    };
  }

  const client = db.corporateClients.find(
    (c) => c.id === eligibility.corporate_client_id && c.facility_id === params.facility_id
  );
  const member = db.corporateMembers.find(
    (m) => m.id === eligibility.corporate_member_id && m.facility_id === params.facility_id
  );
  const facility = db.pharmacies.find((p) => p.id === params.facility_id);

  if (!client || !member) {
    return {
      success: false,
      error: 'Corporate client or member record missing during atomic charge.',
      eligibility,
    };
  }

  if (client.current_balance_kes + eligibility.corporate_share_kes > client.credit_limit_kes) {
    return {
      success: false,
      error: 'Corporate credit limit exceeded during transaction lock.',
      eligibility,
    };
  }

  // Facility credit & PND exposure check before extending unsecured corporate platform fee credit
  const facProfile = getOrInitFacilityBillingProfile(params.facility_id);
  const expectedPlatformFeeKes = calculateFacilityCorporateFee(
    facProfile,
    eligibility.corporate_share_kes || params.gross_amount_kes
  );
  const exposureCheck = checkCorporateCreditExposureAllowed(params.facility_id, expectedPlatformFeeKes);
  if (!exposureCheck.allowed) {
    return {
      success: false,
      error: exposureCheck.reason || 'Facility corporate credit exposure limit exceeded or Post No Debit active.',
      eligibility,
    };
  }

  const now = new Date().toISOString();
  client.current_balance_kes = Number((client.current_balance_kes + eligibility.corporate_share_kes).toFixed(2));
  client.total_billed_kes = Number((client.total_billed_kes + eligibility.corporate_share_kes).toFixed(2));
  client.updated_at = now;

  member.used_benefit_kes = Number((member.used_benefit_kes + eligibility.corporate_share_kes).toFixed(2));
  member.updated_at = now;

  const tx: CorporateTransaction = {
    id: `CORP-TX-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: params.facility_id,
    facility_name: facility?.name || client.facility_name,
    corporate_client_id: client.id,
    organization_name: client.organization_name,
    corporate_member_id: member.id,
    member_name: member.full_name,
    reference_type: params.reference_type,
    reference_id: params.reference_id,
    service_category: params.service_category,
    description: params.description,
    gross_amount_kes: eligibility.effective_charge_kes,
    corporate_covered_kes: eligibility.corporate_share_kes,
    customer_copay_kes: eligibility.customer_copay_kes,
    status: 'posted',
    created_at: now,
  };

  db.corporateTransactions.unshift(tx);
  storageManager.saveImmediate();

  return { success: true, eligibility, transaction: tx };
}

function parseCsvMembers(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (line: string) => {
    const delimiter = line.includes('\t') ? '\t' : ',';
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim().replace(/^"|"$/g, ''));
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim().replace(/^"|"$/g, ''));
    return cells;
  };

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const parsed: Array<Record<string, string>> = [];
  for (let r = 1; r < lines.length; r++) {
    const vals = splitRow(lines[r]);
    if (vals.every((v) => !v)) continue;
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] || '';
    });
    parsed.push(obj);
  }
  return parsed;
}

// ==========================================
// PUBLIC / CUSTOMER CORPORATE VERIFICATION
// ==========================================

corporateRouter.post('/api/corporate/verify-eligibility', (req: AuthedReq, res: Response) => {
  const { facility_id, service_category = 'otc_medicines', gross_amount_kes = 0, phone, email, corporate_client_id } =
    req.body || {};

  if (!facility_id) {
    return res.status(400).json({ error: 'facility_id is required to verify corporate eligibility.' });
  }

  const result = verifyCorporateEligibility({
    facility_id,
    service_category,
    gross_amount_kes: Number(gross_amount_kes) || 0,
    phone,
    email,
    corporate_client_id,
  });

  res.json(result);
});

// ==========================================
// CORPORATE CLIENTS CRUD (FACILITY-SCOPED)
// ==========================================

corporateRouter.get('/api/corporate/clients', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const requestedFacilityId = (req.query.facility_id as string) || user.pharmacy_id;
  const auth = authorizeCorporateOperation(user, requestedFacilityId, 'corporate_clients', 'READ');
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const db = ensureCorporateCollections();
  let clients =
    user.role === 'superadmin' && (!req.query.facility_id || req.query.facility_id === 'all')
      ? db.corporateClients
      : db.corporateClients.filter((c) => c.facility_id === requestedFacilityId);

  if (auth.assignedCorporateIds && auth.assignedCorporateIds.length > 0) {
    clients = clients.filter((c) => auth.assignedCorporateIds!.includes(c.id));
  }

  const enriched = clients.map((c) => {
    const members = db.corporateMembers.filter((m) => m.corporate_client_id === c.id);
    const entitlements = db.corporateEntitlements.filter((e) => e.corporate_client_id === c.id);
    const invoices = db.corporateInvoices.filter((inv) => inv.corporate_client_id === c.id);
    return {
      ...c,
      members_count: members.length,
      active_members_count: members.filter((m) => m.status === 'active').length,
      entitlements,
      unpaid_invoices_count: invoices.filter((i) => i.balance_due_kes > 0 && i.status !== 'void').length,
      available_credit_kes: Math.max(0, c.credit_limit_kes - c.current_balance_kes),
    };
  });

  res.json({ clients: enriched });
});

corporateRouter.post('/api/corporate/clients', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  if (user.role === 'patient' || user.role === 'courier') {
    return res.status(403).json({ error: 'Facility staff or SuperAdmin role required.' });
  }

  const body = req.body || {};
  const facilityId = user.role === 'superadmin' && body.facility_id ? body.facility_id : user.pharmacy_id;
  const auth = authorizeCorporateOperation(user, facilityId, 'corporate_clients', 'CREATE');
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const {
    organization_name,
    registration_number = '',
    contact_person,
    corporate_email,
    corporate_phone,
    billing_address = '',
    billing_contact = '',
    payment_terms = 'Net 30',
    credit_limit_kes = 100000,
    effective_date,
    contract_attachment_name,
    contract_attachment_data_url,
    entitlements = [],
  } = body;

  if (!organization_name || !String(organization_name).trim()) {
    return res.status(400).json({ success: false, field: 'organization_name', message: 'This field is required', error: 'Organization name is required.' });
  }
  if (!contact_person || !String(contact_person).trim()) {
    return res.status(400).json({ success: false, field: 'contact_person', message: 'This field is required', error: 'Contact person is required.' });
  }
  if (!corporate_email || !String(corporate_email).trim()) {
    return res.status(400).json({ success: false, field: 'corporate_email', message: 'This field is required', error: 'Email is required.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(corporate_email).trim())) {
    return res.status(400).json({ success: false, field: 'corporate_email', message: 'Enter a valid email address', error: 'Enter a valid email address' });
  }
  if (!corporate_phone || !String(corporate_phone).trim()) {
    return res.status(400).json({ success: false, field: 'corporate_phone', message: 'This field is required', error: 'Phone number is required.' });
  }
  if (!/^(?:07\d{8}|\+?2547\d{8}|01\d{8}|\+?2541\d{8})$/.test(String(corporate_phone).trim().replace(/[\s()-]/g, ''))) {
    return res.status(400).json({ success: false, field: 'corporate_phone', message: 'Enter a valid Kenyan phone number, e.g. 0712 345 678', error: 'Enter a valid Kenyan phone number, e.g. 0712 345 678' });
  }

  const db = ensureCorporateCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  if (!facility) {
    return res.status(404).json({ success: false, message: 'Parent facility not found.', error: 'Parent facility not found.' });
  }

  if (isNonPharmacyFacility(facility)) {
    const gate = professionalSubscriptionEngine.checkFeatureAccess(facilityId, 'corporate_management');
    if (!gate.allowed) {
      return res.status(403).json({
        success: false,
        error: 'FEATURE_NOT_ENTITLED',
        feature: 'corporate_management',
        upgrade_required: true,
        required_plan: gate.required_plan || 'Professional Centre Plus',
        message: gate.message,
      });
    }
  }

  const duplicate = db.corporateClients.find(
    (c) =>
      c.facility_id === facilityId &&
      c.organization_name.trim().toLowerCase() === organization_name.trim().toLowerCase()
  );
  if (duplicate) {
    return res.status(409).json({
      success: false,
      field: 'organization_name',
      code: 'DUPLICATE_IDENTIFIER',
      message: 'This Organization Name already exists.',
      error: 'This Organization Name already exists.',
    });
  }
  const dupPhone = db.corporateClients.find((c) => c.facility_id === facilityId && phonesMatch(c.corporate_phone, corporate_phone));
  if (dupPhone) {
    const msg = 'This phone number is already registered. Please use a different number or search for the existing record.';
    return res.status(409).json({ success: false, field: 'corporate_phone', code: 'DUPLICATE_PHONE', message: msg, error: msg });
  }
  const dupEmail = db.corporateClients.find(
    (c) => c.facility_id === facilityId && c.corporate_email.trim().toLowerCase() === String(corporate_email).trim().toLowerCase()
  );
  if (dupEmail) {
    return res.status(409).json({ success: false, field: 'corporate_email', code: 'DUPLICATE_EMAIL', message: 'This email is already in use.', error: 'This email is already in use.' });
  }

  const now = new Date().toISOString();
  const clientId = `corp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

  const newClient: CorporateClient = {
    id: clientId,
    facility_id: facilityId,
    facility_name: facility.name,
    organization_name: organization_name.trim(),
    registration_number: registration_number.trim(),
    contact_person: contact_person.trim(),
    corporate_email: corporate_email.trim().toLowerCase(),
    corporate_phone: corporate_phone.trim(),
    billing_address: billing_address.trim(),
    billing_contact: billing_contact.trim() || contact_person.trim(),
    payment_terms,
    status: 'active',
    credit_limit_kes: Math.max(0, Number(credit_limit_kes) || 0),
    current_balance_kes: 0,
    total_billed_kes: 0,
    total_collected_kes: 0,
    effective_date: effective_date || todayISO(),
    contract_attachment_name,
    contract_attachment_data_url,
    created_by_id: user.id,
    created_by_name: user.name,
    created_at: now,
    updated_at: now,
  };

  db.corporateClients.unshift(newClient);

  const defaultServices: Array<Partial<CorporateServiceEntitlement>> =
    Array.isArray(entitlements) && entitlements.length > 0
      ? entitlements
      : [
          {
            service_category:
              facility.facility_type === 'professional_centre' ? 'consultations' : 'otc_medicines',
            is_authorized: true,
            coverage_percentage: 100,
            copay_percentage: 0,
          },
        ];

  defaultServices.forEach((ent) => {
    if (!ent.service_category) return;
    const pct = Math.min(100, Math.max(0, Number(ent.coverage_percentage ?? 100)));
    db.corporateEntitlements.push({
      id: `ent-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: facilityId,
      corporate_client_id: clientId,
      service_category: ent.service_category,
      is_authorized: ent.is_authorized !== false,
      coverage_percentage: pct,
      copay_percentage: 100 - pct,
      agreed_rate_kes: ent.agreed_rate_kes ? Number(ent.agreed_rate_kes) : undefined,
      per_visit_cap_kes: ent.per_visit_cap_kes ? Number(ent.per_visit_cap_kes) : undefined,
      annual_member_cap_kes: ent.annual_member_cap_kes ? Number(ent.annual_member_cap_kes) : undefined,
      created_at: now,
      updated_at: now,
    });
  });

  recordCorporateAudit(
    facilityId,
    user,
    'SETTINGS_UPDATED',
    'medium',
    `Created corporate client "${newClient.organization_name}" with credit limit KES ${newClient.credit_limit_kes.toLocaleString()}.`
  );
  storageManager.saveImmediate();

  res.status(201).json({ success: true, client: newClient });
});

corporateRouter.patch('/api/corporate/clients/:clientId', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const auth = authorizeCorporateOperation(user, client.facility_id, 'corporate_clients', 'UPDATE', client.id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const fac = db.pharmacies.find((p) => p.id === client.facility_id);
  if (isNonPharmacyFacility(fac)) {
    const gate = professionalSubscriptionEngine.checkFeatureAccess(client.facility_id, 'corporate_management');
    if (!gate.allowed) {
      return res.status(403).json({
        error: 'FEATURE_NOT_ENTITLED',
        feature: 'corporate_management',
        upgrade_required: true,
        required_plan: gate.required_plan || 'Professional Centre Plus',
        message: gate.message,
      });
    }
  }

  const updatable = [
    'organization_name',
    'registration_number',
    'contact_person',
    'corporate_email',
    'corporate_phone',
    'billing_address',
    'billing_contact',
    'payment_terms',
    'status',
    'credit_limit_kes',
    'effective_date',
    'contract_attachment_name',
    'contract_attachment_data_url',
  ] as const;

  updatable.forEach((key) => {
    if (req.body[key] !== undefined) {
      (client as any)[key] = key === 'credit_limit_kes' ? Number(req.body[key]) : req.body[key];
    }
  });
  client.updated_at = new Date().toISOString();

  storageManager.saveImmediate();
  res.json({ success: true, client });
});

// ==========================================
// CORPORATE ENTITLEMENTS & RATES
// ==========================================

corporateRouter.put('/api/corporate/clients/:clientId/entitlements', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const auth = authorizeCorporateOperation(user, client.facility_id, 'corporate_clients', 'UPDATE', client.id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const fac = db.pharmacies.find((p) => p.id === client.facility_id);
  if (isNonPharmacyFacility(fac)) {
    const gate = professionalSubscriptionEngine.checkFeatureAccess(client.facility_id, 'corporate_management');
    if (!gate.allowed) {
      return res.status(403).json({
        error: 'FEATURE_NOT_ENTITLED',
        feature: 'corporate_management',
        upgrade_required: true,
        required_plan: gate.required_plan || 'Professional Centre Plus',
        message: gate.message,
      });
    }
  }

  const { entitlements } = req.body || {};
  if (!Array.isArray(entitlements)) {
    return res.status(400).json({ error: 'entitlements array is required.' });
  }

  const now = new Date().toISOString();
  db.corporateEntitlements = db.corporateEntitlements.filter((e) => e.corporate_client_id !== client.id);

  const created: CorporateServiceEntitlement[] = entitlements.map((e: any) => {
    const pct = Math.min(100, Math.max(0, Number(e.coverage_percentage ?? 100)));
    const record: CorporateServiceEntitlement = {
      id: `ent-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      facility_id: client.facility_id,
      corporate_client_id: client.id,
      service_category: e.service_category,
      is_authorized: e.is_authorized !== false,
      coverage_percentage: pct,
      copay_percentage: 100 - pct,
      agreed_rate_kes: e.agreed_rate_kes ? Number(e.agreed_rate_kes) : undefined,
      per_visit_cap_kes: e.per_visit_cap_kes ? Number(e.per_visit_cap_kes) : undefined,
      annual_member_cap_kes: e.annual_member_cap_kes ? Number(e.annual_member_cap_kes) : undefined,
      created_at: now,
      updated_at: now,
    };
    db.corporateEntitlements.push(record);
    return record;
  });

  storageManager.saveImmediate();
  res.json({ success: true, entitlements: created });
});

// ==========================================
// CORPORATE WHITELISTED MEMBERS (MANUAL + CSV)
// ==========================================

corporateRouter.get('/api/corporate/clients/:clientId/members', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const auth = authorizeCorporateOperation(user, client.facility_id, 'employee_enrolment', 'READ', client.id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const { status, search } = req.query;
  const current = todayISO();
  let members = db.corporateMembers.filter((m) => m.corporate_client_id === client.id);
  members.forEach((m) => {
    if (m.expiry_date && m.expiry_date < current && m.status === 'active') {
      m.status = 'expired';
    }
  });

  if (status && status !== 'all') {
    members = members.filter((m) => m.status === status);
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    members = members.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q) ||
        (m.employee_member_number || '').toLowerCase().includes(q) ||
        (m.department || '').toLowerCase().includes(q)
    );
  }

  res.json({ members });
});

corporateRouter.post('/api/corporate/clients/:clientId/members', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const auth = authorizeCorporateOperation(user, client.facility_id, 'employee_enrolment', 'CREATE', client.id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const fac = db.pharmacies.find((p) => p.id === client.facility_id);
  if (isNonPharmacyFacility(fac)) {
    const gate = professionalSubscriptionEngine.checkFeatureAccess(client.facility_id, 'corporate_management');
    if (!gate.allowed) {
      return res.status(403).json({
        error: 'FEATURE_NOT_ENTITLED',
        feature: 'corporate_management',
        upgrade_required: true,
        required_plan: gate.required_plan || 'Professional Centre Plus',
        message: gate.message,
      });
    }
  }

  const {
    full_name,
    phone,
    email,
    employee_member_number,
    department,
    status = 'active',
    authorized_services = ['all_services'],
    benefit_limit_kes,
    start_date,
    expiry_date,
  } = req.body || {};

  if (!full_name || !String(full_name).trim()) {
    return res.status(400).json({ success: false, field: 'full_name', message: 'This field is required', error: 'Member full name is required.' });
  }
  if (!phone || !String(phone).trim()) {
    return res.status(400).json({ success: false, field: 'phone', message: 'This field is required', error: 'Phone number is required.' });
  }
  if (!/^(?:07\d{8}|\+?2547\d{8}|01\d{8}|\+?2541\d{8})$/.test(String(phone).trim().replace(/[\s()-]/g, ''))) {
    return res.status(400).json({ success: false, field: 'phone', message: 'Enter a valid Kenyan phone number, e.g. 0712 345 678', error: 'Invalid phone number.' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    return res.status(400).json({ success: false, field: 'email', message: 'Enter a valid email address', error: 'Enter a valid email address' });
  }

  const dupPhone = db.corporateMembers.find((m) => m.corporate_client_id === client.id && phonesMatch(m.phone, phone));
  if (dupPhone) {
    const msg = 'This phone number is already registered. Please use a different number or search for the existing record.';
    return res.status(409).json({ success: false, field: 'phone', code: 'DUPLICATE_PHONE', message: msg, error: msg });
  }
  const dupEmail = email
    ? db.corporateMembers.find((m) => m.corporate_client_id === client.id && m.email && m.email.toLowerCase() === String(email).trim().toLowerCase())
    : undefined;
  if (dupEmail) {
    return res.status(409).json({ success: false, field: 'email', code: 'DUPLICATE_EMAIL', message: 'This email is already in use.', error: 'This email is already in use.' });
  }

  const now = new Date().toISOString();
  const newMember: CorporateMember = {
    id: `cmem-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: client.facility_id,
    corporate_client_id: client.id,
    corporate_client_name: client.organization_name,
    full_name: full_name.trim(),
    phone: phone.trim(),
    email: email?.trim().toLowerCase() || undefined,
    employee_member_number: employee_member_number?.trim() || undefined,
    department: department?.trim() || undefined,
    status: expiry_date && expiry_date < todayISO() ? 'expired' : status,
    authorized_services: Array.isArray(authorized_services) && authorized_services.length > 0 ? authorized_services : ['all_services'],
    benefit_limit_kes: benefit_limit_kes !== undefined && benefit_limit_kes !== '' ? Number(benefit_limit_kes) : undefined,
    used_benefit_kes: 0,
    start_date: start_date || todayISO(),
    expiry_date: expiry_date || undefined,
    created_at: now,
    updated_at: now,
  };

  db.corporateMembers.unshift(newMember);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, member: newMember });
});

corporateRouter.post('/api/corporate/clients/:clientId/members/bulk-import', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const auth = authorizeCorporateOperation(user, client.facility_id, 'employee_enrolment', 'CREATE', client.id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }
  const fac = db.pharmacies.find((p) => p.id === client.facility_id);
  if (isNonPharmacyFacility(fac)) {
    const gate = professionalSubscriptionEngine.checkFeatureAccess(client.facility_id, 'corporate_management');
    if (!gate.allowed) {
      return res.status(403).json({
        error: 'FEATURE_NOT_ENTITLED',
        feature: 'corporate_management',
        upgrade_required: true,
        required_plan: gate.required_plan || 'Professional Centre Plus',
        message: gate.message,
      });
    }
  }

  const { csv_text, rows } = req.body || {};
  const inputRows: Array<Record<string, any>> = Array.isArray(rows)
    ? rows
    : typeof csv_text === 'string'
      ? parseCsvMembers(csv_text)
      : [];

  if (inputRows.length === 0) {
    return res.status(400).json({ error: 'No valid rows detected in bulk upload payload.' });
  }

  const now = new Date().toISOString();
  const current = todayISO();
  const imported: CorporateMember[] = [];
  const errors: Array<{ row: number; reason: string }> = [];

  inputRows.forEach((row, idx) => {
    const fullName = (row.full_name || row.name || row.member_name || '').toString().trim();
    const phone = (row.phone || row.mobile || row.phone_number || '').toString().trim();
    const email = (row.email || row.corporate_email || '').toString().trim().toLowerCase() || undefined;

    if (!fullName || !phone) {
      errors.push({ row: idx + 1, reason: 'Missing full_name or phone' });
      return;
    }

    const exists = db.corporateMembers.some(
      (m) =>
        m.corporate_client_id === client.id &&
        (phonesMatch(m.phone, phone) || (email && m.email === email))
    );
    if (exists) {
      errors.push({ row: idx + 1, reason: `Duplicate phone/email (${phone})` });
      return;
    }

    const rawServices = row.authorized_services
      ? String(row.authorized_services)
          .split(/[;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : ['all_services'];
    const expiryDate = row.expiry_date ? String(row.expiry_date).trim() : undefined;
    const benefitLimit =
      row.benefit_limit_kes !== undefined && row.benefit_limit_kes !== ''
        ? Number(row.benefit_limit_kes)
        : undefined;

    const newMember: CorporateMember = {
      id: `cmem-${Date.now()}-${idx}-${Math.floor(10 + Math.random() * 89)}`,
      facility_id: client.facility_id,
      corporate_client_id: client.id,
      corporate_client_name: client.organization_name,
      full_name: fullName,
      phone,
      email,
      employee_member_number: (row.employee_member_number || row.member_number || row.staff_id || '').toString().trim() || undefined,
      department: (row.department || '').toString().trim() || undefined,
      status: expiryDate && expiryDate < current ? 'expired' : ((row.status as any) || 'active'),
      authorized_services: rawServices as CorporateServiceCategory[],
      benefit_limit_kes: benefitLimit,
      used_benefit_kes: 0,
      start_date: (row.start_date || current).toString().trim(),
      expiry_date: expiryDate,
      created_at: now,
      updated_at: now,
    };

    db.corporateMembers.unshift(newMember);
    imported.push(newMember);
  });

  recordCorporateAudit(
    client.facility_id,
    user,
    'SETTINGS_UPDATED',
    'medium',
    `Bulk imported ${imported.length} whitelisted members into "${client.organization_name}" (${errors.length} skipped).`
  );
  storageManager.saveImmediate();

  res.status(201).json({
    success: true,
    imported_count: imported.length,
    skipped_count: errors.length,
    errors,
    members: imported,
  });
});

corporateRouter.patch('/api/corporate/clients/:clientId/members/:memberId', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const member = db.corporateMembers.find(
    (m) => m.id === req.params.memberId && m.corporate_client_id === req.params.clientId
  );
  if (!member) return res.status(404).json({ error: 'Corporate member not found.' });
  const authPatch = authorizeCorporateOperation(user, member.facility_id, 'employee_enrolment', 'UPDATE', member.corporate_client_id);
  if (!authPatch.allowed) {
    return res.status(authPatch.status).json({ error: authPatch.error });
  }

  const fields = [
    'full_name',
    'phone',
    'email',
    'employee_member_number',
    'department',
    'status',
    'authorized_services',
    'benefit_limit_kes',
    'start_date',
    'expiry_date',
  ] as const;

  fields.forEach((f) => {
    if (req.body[f] !== undefined) {
      (member as any)[f] =
        f === 'benefit_limit_kes'
          ? req.body[f] === '' || req.body[f] === null
            ? undefined
            : Number(req.body[f])
          : req.body[f];
    }
  });
  member.updated_at = new Date().toISOString();
  storageManager.saveImmediate();

  res.json({ success: true, member });
});

corporateRouter.delete('/api/corporate/clients/:clientId/members/:memberId', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const idx = db.corporateMembers.findIndex(
    (m) => m.id === req.params.memberId && m.corporate_client_id === req.params.clientId
  );
  if (idx < 0) return res.status(404).json({ error: 'Corporate member not found.' });
  const authDel = authorizeCorporateOperation(user, db.corporateMembers[idx].facility_id, 'employee_enrolment', 'DELETE', db.corporateMembers[idx].corporate_client_id);
  if (!authDel.allowed) {
    return res.status(authDel.status).json({ error: authDel.error });
  }

  const [removed] = db.corporateMembers.splice(idx, 1);
  storageManager.saveImmediate();
  res.json({ success: true, removed });
});

corporateRouter.post('/api/corporate/clients/:clientId/members/remove-expired', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === req.params.clientId);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const authRem = authorizeCorporateOperation(user, client.facility_id, 'employee_enrolment', 'UPDATE', client.id);
  if (!authRem.allowed) {
    return res.status(authRem.status).json({ error: authRem.error });
  }

  const current = todayISO();
  const before = db.corporateMembers.length;
  db.corporateMembers = db.corporateMembers.filter(
    (m) => !(m.corporate_client_id === client.id && (m.status === 'expired' || (m.expiry_date && m.expiry_date < current)))
  );
  const removedCount = before - db.corporateMembers.length;
  storageManager.saveImmediate();

  res.json({ success: true, removed_count: removedCount });
});

// ==========================================
// CORPORATE BILLING, INVOICES, PAYMENTS & ANALYTICS
// ==========================================

corporateRouter.post('/api/corporate/charges', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const {
    facility_id,
    phone,
    email,
    corporate_client_id,
    service_category = 'otc_medicines',
    reference_type = 'service_charge',
    reference_id = `REF-${Date.now()}`,
    description = 'Corporate Healthcare Service Charge',
    gross_amount_kes,
  } = req.body || {};

  const targetFacilityId = facility_id || user.pharmacy_id;
  if (!targetFacilityId || gross_amount_kes === undefined) {
    return res.status(400).json({ error: 'facility_id and gross_amount_kes are required.' });
  }

  if (user.role !== 'patient') {
    const auth = authorizeCorporateOperation(user, targetFacilityId, 'billing', 'CREATE', corporate_client_id);
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error });
    }
  }

  const charge = executeAtomicCorporateCharge({
    facility_id: targetFacilityId,
    phone,
    email,
    corporate_client_id,
    service_category,
    reference_type,
    reference_id,
    description,
    gross_amount_kes: Number(gross_amount_kes),
  });

  if (!charge.success) {
    return res.status(400).json({ error: charge.error, eligibility: charge.eligibility });
  }

  try {
    processCompletedCorporateServiceFee({
      facility_id: targetFacilityId,
      corporate_client_id: charge.transaction.corporate_client_id,
      corporate_client_name: charge.transaction.organization_name,
      corporate_member_id: charge.transaction.corporate_member_id,
      member_name: charge.transaction.member_name,
      service_type: charge.transaction.service_category,
      service_reference_id: charge.transaction.reference_id,
      gross_amount_kes: charge.transaction.gross_amount_kes,
      corporate_covered_kes: charge.transaction.corporate_covered_kes,
      customer_copay_kes: charge.transaction.customer_copay_kes,
      actor: { id: user?.id || 'system', name: user?.name || 'System', role: user?.role || 'system' },
    });
  } catch (finErr) {
    console.error('[Finance Corporate Charge Fee Warning]', finErr);
  }

  res.status(201).json(charge);
});

corporateRouter.get('/api/corporate/transactions', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const requestedFacilityId = (req.query.facility_id as string) || user.pharmacy_id;
  const auth = authorizeCorporateOperation(user, requestedFacilityId, 'billing', 'READ');
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const db = ensureCorporateCollections();
  let txs =
    user.role === 'superadmin' && (!req.query.facility_id || req.query.facility_id === 'all')
      ? db.corporateTransactions
      : db.corporateTransactions.filter((t) => t.facility_id === requestedFacilityId);

  if (auth.assignedCorporateIds && auth.assignedCorporateIds.length > 0) {
    txs = txs.filter((t) => auth.assignedCorporateIds!.includes(t.corporate_client_id));
  }
  if (req.query.corporate_client_id && req.query.corporate_client_id !== 'all') {
    txs = txs.filter((t) => t.corporate_client_id === req.query.corporate_client_id);
  }
  if (req.query.month && typeof req.query.month === 'string') {
    txs = txs.filter((t) => t.created_at.startsWith(req.query.month as string));
  }

  const fullDb = storageManager.getState();
  const minorIds = new Set<string>(
    (fullDb.minorGuardianConsents || []).map((mc) => mc.minor_customer_id || '').filter(Boolean)
  );
  (fullDb.customerProfiles || []).forEach((p) => {
    const age = calculateAgeYears(p.dob);
    if (age !== null && age < 18) minorIds.add(p.id);
  });
  (fullDb.customerDependants || []).forEach((d) => {
    const age = calculateAgeYears(d.dob);
    if (age !== null && age < 18) minorIds.add(d.id);
  });

  // Strict exclusion of minor records and clinical diagnoses from corporate client views
  const sanitizedTxs = txs
    .filter((t) => !minorIds.has(t.corporate_member_id || '') && !minorIds.has((t as any).patient_id || '') && !minorIds.has((t as any).customer_id || ''))
    .map((t) => {
      const { clinical_notes, diagnosis, prescription_details, ...safeTx } = t as any;
      return safeTx;
    });

  res.json({ transactions: sanitizedTxs, privacy_isolation_applied: true });
});

corporateRouter.get('/api/corporate/invoices', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const requestedFacilityId = (req.query.facility_id as string) || user.pharmacy_id;
  const auth = authorizeCorporateOperation(user, requestedFacilityId, 'billing', 'READ');
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const db = ensureCorporateCollections();
  let invs =
    user.role === 'superadmin' && (!req.query.facility_id || req.query.facility_id === 'all')
      ? db.corporateInvoices
      : db.corporateInvoices.filter((i) => i.facility_id === requestedFacilityId);

  let payments =
    user.role === 'superadmin' && (!req.query.facility_id || req.query.facility_id === 'all')
      ? db.corporatePayments
      : db.corporatePayments.filter((p) => p.facility_id === requestedFacilityId);

  if (auth.assignedCorporateIds && auth.assignedCorporateIds.length > 0) {
    invs = invs.filter((i) => auth.assignedCorporateIds!.includes(i.corporate_client_id));
    payments = payments.filter((p) => auth.assignedCorporateIds!.includes(p.corporate_client_id));
  }

  res.json({ invoices: invs, payments });
});

corporateRouter.post('/api/corporate/invoices', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const { corporate_client_id, billing_period_start, billing_period_end, due_date } = req.body || {};
  const db = ensureCorporateCollections();
  const client = db.corporateClients.find((c) => c.id === corporate_client_id);
  if (!client) return res.status(404).json({ error: 'Corporate client not found.' });
  const auth = authorizeCorporateOperation(user, client.facility_id, 'billing', 'CREATE', client.id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const uninvoiced = db.corporateTransactions.filter(
    (t) => t.corporate_client_id === client.id && t.status === 'posted'
  );
  if (uninvoiced.length === 0) {
    return res.status(400).json({ error: 'No uninvoiced posted corporate transactions found for this organization.' });
  }

  const totalAmount = uninvoiced.reduce((sum, t) => sum + t.corporate_covered_kes, 0);
  const now = new Date().toISOString();
  const invId = `CORP-INV-${Date.now()}`;
  const invoiceNumber = `CINV-${1000 + db.corporateInvoices.length + 1}`;
  const defaultDue = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const newInvoice: CorporateInvoice = {
    id: invId,
    facility_id: client.facility_id,
    facility_name: client.facility_name,
    corporate_client_id: client.id,
    organization_name: client.organization_name,
    invoice_number: invoiceNumber,
    billing_period_start: billing_period_start || uninvoiced[uninvoiced.length - 1].created_at.slice(0, 10),
    billing_period_end: billing_period_end || todayISO(),
    transaction_ids: uninvoiced.map((t) => t.id),
    total_amount_kes: Number(totalAmount.toFixed(2)),
    amount_paid_kes: 0,
    balance_due_kes: Number(totalAmount.toFixed(2)),
    due_date: due_date || defaultDue,
    status: 'issued',
    created_by_name: user.name,
    created_at: now,
    updated_at: now,
  };

  uninvoiced.forEach((t) => {
    t.status = 'invoiced';
    t.invoice_id = invId;
  });

  db.corporateInvoices.unshift(newInvoice);
  storageManager.saveImmediate();

  res.status(201).json({ success: true, invoice: newInvoice });
});

corporateRouter.post('/api/corporate/invoices/:invoiceId/payments', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureCorporateCollections();
  const invoice = db.corporateInvoices.find((i) => i.id === req.params.invoiceId);
  if (!invoice) return res.status(404).json({ error: 'Corporate invoice not found.' });
  const auth = authorizeCorporateOperation(user, invoice.facility_id, 'payments', 'CREATE', invoice.corporate_client_id);
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const { amount_kes, payment_method = 'bank_transfer', payment_reference, notes } = req.body || {};
  const amount = Number(amount_kes);
  if (!amount || amount <= 0 || !payment_reference) {
    return res.status(400).json({ error: 'Valid positive amount_kes and payment_reference are required.' });
  }

  const client = db.corporateClients.find((c) => c.id === invoice.corporate_client_id);
  const applied = Math.min(amount, invoice.balance_due_kes);
  const now = new Date().toISOString();

  invoice.amount_paid_kes = Number((invoice.amount_paid_kes + applied).toFixed(2));
  invoice.balance_due_kes = Number(Math.max(0, invoice.total_amount_kes - invoice.amount_paid_kes).toFixed(2));
  invoice.status = invoice.balance_due_kes <= 0 ? 'paid' : 'partial';
  invoice.updated_at = now;

  if (client) {
    client.current_balance_kes = Number(Math.max(0, client.current_balance_kes - applied).toFixed(2));
    client.total_collected_kes = Number((client.total_collected_kes + applied).toFixed(2));
    client.updated_at = now;
  }

  if (invoice.balance_due_kes <= 0) {
    db.corporateTransactions
      .filter((t) => t.invoice_id === invoice.id)
      .forEach((t) => (t.status = 'settled'));
  }

  const payment: CorporatePayment = {
    id: `CORP-PAY-${Date.now()}`,
    facility_id: invoice.facility_id,
    corporate_client_id: invoice.corporate_client_id,
    organization_name: invoice.organization_name,
    corporate_invoice_id: invoice.id,
    invoice_number: invoice.invoice_number,
    amount_kes: applied,
    payment_method,
    payment_reference: payment_reference.trim(),
    paid_at: now,
    recorded_by: user.name,
    notes,
  };

  db.corporatePayments.unshift(payment);
  storageManager.saveImmediate();

  res.status(201).json({ success: true, invoice, payment, client });
});

corporateRouter.get('/api/corporate/analytics', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const requestedFacilityId = (req.query.facility_id as string) || user.pharmacy_id;
  const auth = authorizeCorporateOperation(user, requestedFacilityId, 'reports', 'READ');
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const db = ensureCorporateCollections();
  const isAll = user.role === 'superadmin' && (!req.query.facility_id || req.query.facility_id === 'all');
  let clients = isAll ? db.corporateClients : db.corporateClients.filter((c) => c.facility_id === requestedFacilityId);
  let txs = isAll
    ? db.corporateTransactions
    : db.corporateTransactions.filter((t) => t.facility_id === requestedFacilityId);
  let invoices = isAll ? db.corporateInvoices : db.corporateInvoices.filter((i) => i.facility_id === requestedFacilityId);

  if (auth.assignedCorporateIds && auth.assignedCorporateIds.length > 0) {
    clients = clients.filter((c) => auth.assignedCorporateIds!.includes(c.id));
    txs = txs.filter((t) => auth.assignedCorporateIds!.includes(t.corporate_client_id));
    invoices = invoices.filter((i) => auth.assignedCorporateIds!.includes(i.corporate_client_id));
  }

  const monthFilter = typeof req.query.month === 'string' && req.query.month ? req.query.month : '';
  const fullDb = storageManager.getState();
  const minorIds = new Set<string>(
    (fullDb.minorGuardianConsents || []).map((mc) => mc.minor_customer_id || '').filter(Boolean)
  );
  (fullDb.customerProfiles || []).forEach((p) => {
    const age = calculateAgeYears(p.dob);
    if (age !== null && age < 18) minorIds.add(p.id);
  });
  const nonMinorTxs = txs.filter(
    (t) => !minorIds.has(t.corporate_member_id || '') && !minorIds.has((t as any).patient_id || '') && !minorIds.has((t as any).customer_id || '')
  );
  const filteredTxs = monthFilter ? nonMinorTxs.filter((t) => t.created_at.startsWith(monthFilter)) : nonMinorTxs;

  const totalCreditLimit = clients.reduce((s, c) => s + c.credit_limit_kes, 0);
  const totalOutstanding = clients.reduce((s, c) => s + c.current_balance_kes, 0);
  const totalCollected = clients.reduce((s, c) => s + c.total_collected_kes, 0);
  const periodVolume = filteredTxs.reduce((s, t) => s + t.corporate_covered_kes, 0);
  const overdueInvoices = invoices.filter((i) => i.balance_due_kes > 0 && i.due_date < todayISO());

  res.json({
    summary: {
      active_clients: clients.filter((c) => c.status === 'active').length,
      total_clients: clients.length,
      total_credit_limit_kes: totalCreditLimit,
      total_outstanding_kes: totalOutstanding,
      total_collected_kes: totalCollected,
      period_billed_kes: periodVolume,
      overdue_invoices_count: overdueInvoices.length,
      overdue_amount_kes: overdueInvoices.reduce((s, i) => s + i.balance_due_kes, 0),
    },
    by_organization: clients.map((c) => ({
      corporate_client_id: c.id,
      organization_name: c.organization_name,
      credit_limit_kes: c.credit_limit_kes,
      current_balance_kes: c.current_balance_kes,
      utilization_pct: c.credit_limit_kes > 0 ? Math.round((c.current_balance_kes / c.credit_limit_kes) * 100) : 0,
      transactions_count: filteredTxs.filter((t) => t.corporate_client_id === c.id).length,
      volume_kes: filteredTxs
        .filter((t) => t.corporate_client_id === c.id)
        .reduce((s, t) => s + t.corporate_covered_kes, 0),
    })),
  });
});
