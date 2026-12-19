import type { PractitionerSubtype, Role } from '../types/index.ts';

export type CanonicalApplicationRole =
  | 'SUPERADMIN'
  | 'FACILITY_ADMIN'
  | 'FACILITY_OWNER'
  | 'CLINICAL_DIRECTOR'
  | 'CLINICAL_COUNSELLING_MANAGER'
  | 'PRACTITIONER'
  | 'RECEPTIONIST'
  | 'INTAKE_OFFICER'
  | 'INTAKE_COUNSELLOR'
  | 'CLINICAL_SUPPORT_ASSISTANT'
  | 'FINANCE_OFFICER'
  | 'CUSTOMER_CARE_OFFICER'
  | 'CORPORATE_ACCOUNT_MANAGER'
  | 'REPORTS_COMPLIANCE_OFFICER'
  | 'PHARMACIST'
  | 'PHARM_TECH'
  | 'PHARMACY_ASSISTANT'
  | 'PATIENT'
  | 'COURIER'
  | 'CORPORATE_ADMIN'
  | 'KLINIK_INTERNAL_STAFF'
  | 'KLINIK_GROUP_CEO';

export type CanonicalAccountStatus = 'ACTIVE' | 'PENDING_INVITATION' | 'SUSPENDED' | 'DEACTIVATED';

export const PRACTITIONER_CLINICAL_DISCIPLINES: PractitionerSubtype[] = [
  'General Practitioner',
  'Clinical Officer',
  'Nurse',
  'Clinical Pharmacist',
  'Nutritionist & Dietitian',
  'Psychologist',
  'Counsellor',
  'Other approved healthcare practitioners',
];

export function normalizeAccountStatus(
  rawStatus?: string | null,
  options?: { hasPendingInvite?: boolean; mustChangePassword?: boolean; lastLogin?: string }
): CanonicalAccountStatus {
  const s = String(rawStatus || '').trim().toLowerCase();
  if (s === 'deactivated' || s === 'deleted' || s === 'archived') return 'DEACTIVATED';
  if (s === 'suspended' || s === 'blocked' || s === 'disabled') return 'SUSPENDED';
  if (
    s === 'pending_invitation' ||
    s === 'pending_onboarding' ||
    s === 'pending_activation' ||
    s === 'pending_approval' ||
    s === 'invited' ||
    s === 'pending'
  ) {
    return 'PENDING_INVITATION';
  }
  if (options?.hasPendingInvite && !options?.lastLogin) {
    return 'PENDING_INVITATION';
  }
  return 'ACTIVE';
}

export function formatAccountStatusLabel(status: CanonicalAccountStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'ACTIVE';
    case 'PENDING_INVITATION':
      return 'PENDING INVITATION';
    case 'SUSPENDED':
      return 'SUSPENDED';
    case 'DEACTIVATED':
      return 'DEACTIVATED';
  }
}

/**
 * Maps any internal/storage role code to its canonical application role.
 * Never defaults an unknown or practitioner/front-desk role to FACILITY_ADMIN.
 */
export function toCanonicalApplicationRole(
  rawRole?: string | null,
  facilityType?: string | null
): CanonicalApplicationRole | null {
  const r = String(rawRole || '').trim().toLowerCase();
  if (!r) return null;

  if (r === 'superadmin') return 'SUPERADMIN';
  if (r === 'centre_owner') return 'FACILITY_OWNER';
  if (r === 'centre_admin' || r === 'facility_admin') return 'FACILITY_ADMIN';
  if (r === 'admin' || r === 'pharmacy_admin' || r === 'owner') {
    const ft = String(facilityType || '').toUpperCase();
    if (ft === 'PHARMACY') return 'FACILITY_ADMIN';
    return 'FACILITY_ADMIN';
  }
  if (r === 'clinical_director') return 'CLINICAL_DIRECTOR';
  if (r === 'clinical_counselling_manager') return 'CLINICAL_COUNSELLING_MANAGER';
  if (r === 'professional' || r === 'practitioner' || r === 'doctor' || r === 'clinician') return 'PRACTITIONER';
  if (r === 'receptionist' || r === 'front_desk') return 'RECEPTIONIST';
  if (r === 'intake_officer' || r === 'triage_officer' || r === 'intake') return 'INTAKE_OFFICER';
  if (r === 'intake_counsellor') return 'INTAKE_COUNSELLOR';
  if (r === 'clinical_support_assistant') return 'CLINICAL_SUPPORT_ASSISTANT';
  if (r === 'centre_finance_officer' || r === 'finance_officer') return 'FINANCE_OFFICER';
  if (r === 'customer_care_officer') return 'CUSTOMER_CARE_OFFICER';
  if (r === 'corporate_account_manager') return 'CORPORATE_ACCOUNT_MANAGER';
  if (r === 'reports_compliance_officer') return 'REPORTS_COMPLIANCE_OFFICER';
  if (r === 'pharmacist') return 'PHARMACIST';
  if (r === 'pharmtech') return 'PHARM_TECH';
  if (r === 'assistant') return 'PHARMACY_ASSISTANT';
  if (r === 'patient' || r === 'customer') return 'PATIENT';
  if (r === 'courier') return 'COURIER';
  if (r === 'corporate_admin') return 'CORPORATE_ADMIN';
  if (r === 'klinik_internal_staff') return 'KLINIK_INTERNAL_STAFF';
  if (r === 'klinik_group_ceo') return 'KLINIK_GROUP_CEO';
  // Generic Supabase marker 'facility' is NOT a granular application role on its own
  if (r === 'facility') return null;
  return null;
}

/**
 * Authoritative formatted role badge for Header dropdowns, profile drawers, Overview, Staff Management & Audit Logs.
 * Examples:
 * - PRACTITIONER | General Practitioner
 * - ADMINISTRATOR | Facility Management
 * - RECEPTIONIST
 * - INTAKE OFFICER
 */
export function formatAuthoritativeRoleBadge(params: {
  role?: string | null;
  practitionerSubtype?: string | null;
  practitioner_subtype?: string | null;
  clinicalDiscipline?: string | null;
  clinical_discipline?: string | null;
  facilityType?: string | null;
  facility_type?: string | null;
  isClinicalDirector?: boolean;
}): string {
  const facType = params.facilityType ?? params.facility_type;
  const canonical = toCanonicalApplicationRole(params.role, facType);
  const discipline = String(
    params.clinicalDiscipline ||
      params.clinical_discipline ||
      params.practitionerSubtype ||
      params.practitioner_subtype ||
      ''
  ).trim();

  if (canonical === 'SUPERADMIN') return 'SUPERADMIN';
  if (canonical === 'FACILITY_OWNER') return 'FACILITY OWNER | Facility Management';
  if (canonical === 'FACILITY_ADMIN') {
    const ft = String(facType || '').toUpperCase();
    return ft === 'PHARMACY'
      ? 'ADMINISTRATOR | Pharmacy Management'
      : 'ADMINISTRATOR | Facility Management';
  }
  if (canonical === 'CLINICAL_DIRECTOR' || params.isClinicalDirector) {
    return discipline ? `CLINICAL DIRECTOR | ${discipline}` : 'CLINICAL DIRECTOR | Clinical Governance';
  }
  if (canonical === 'CLINICAL_COUNSELLING_MANAGER') {
    return 'CLINICAL MANAGER | Counselling Oversight';
  }
  if (canonical === 'PRACTITIONER') {
    return discipline ? `PRACTITIONER | ${discipline}` : 'PRACTITIONER | Clinical Care';
  }
  if (canonical === 'RECEPTIONIST') return 'RECEPTIONIST';
  if (canonical === 'INTAKE_OFFICER') return 'INTAKE OFFICER';
  if (canonical === 'INTAKE_COUNSELLOR') return 'INTAKE COUNSELLOR';
  if (canonical === 'CLINICAL_SUPPORT_ASSISTANT') return 'CLINICAL SUPPORT ASSISTANT';
  if (canonical === 'FINANCE_OFFICER') return 'FINANCE & BILLING OFFICER';
  if (canonical === 'CUSTOMER_CARE_OFFICER') return 'CUSTOMER CARE OFFICER';
  if (canonical === 'CORPORATE_ACCOUNT_MANAGER') return 'CORPORATE ACCOUNT MANAGER';
  if (canonical === 'REPORTS_COMPLIANCE_OFFICER') return 'REPORTS & COMPLIANCE OFFICER';
  if (canonical === 'PHARMACIST') return 'PHARMACIST';
  if (canonical === 'PHARM_TECH') return 'PHARMACY TECHNOLOGIST';
  if (canonical === 'PHARMACY_ASSISTANT') return 'PHARMACY ASSISTANT';
  if (canonical === 'PATIENT') return 'PATIENT PORTAL';
  if (canonical === 'COURIER') return 'COURIER RIDER';
  if (canonical === 'CORPORATE_ADMIN') return 'CORPORATE WELLNESS ADMIN';
  if (canonical === 'KLINIK_GROUP_CEO') return 'GROUP CEO';
  if (canonical === 'KLINIK_INTERNAL_STAFF') return 'KLINIK INTERNAL STAFF';

  return String(params.role || 'STAFF').replace(/_/g, ' ').toUpperCase();
}

export function getShortRoleCategoryLabel(params: {
  role?: string | null;
  practitionerSubtype?: string | null;
  facilityType?: string | null;
}): string {
  return formatAuthoritativeRoleBadge(params);
}

/**
 * Normalizes any facility staff role input (e.g., 'FACILITY_ADMIN', 'PRACTITIONER', 'professional', 'receptionist')
 * into an internal storage `Role`. Returns `null` if invalid/unsupported (NEVER silently defaults to admin).
 */
export function normalizeSubmittedStaffRole(rawInput?: string | null): Role | null {
  const clean = String(rawInput || '').trim().toLowerCase();
  if (!clean) return null;

  const map: Record<string, Role> = {
    facility_admin: 'centre_admin',
    centre_admin: 'centre_admin',
    administrator: 'centre_admin',
    admin: 'admin',
    centre_owner: 'centre_owner',
    facility_owner: 'centre_owner',
    clinical_director: 'clinical_director',
    clinical_counselling_manager: 'clinical_counselling_manager',
    practitioner: 'professional',
    professional: 'professional',
    doctor: 'professional',
    clinician: 'professional',
    receptionist: 'receptionist',
    front_desk: 'receptionist',
    intake_officer: 'intake_officer',
    intake: 'intake_officer',
    triage_officer: 'intake_officer',
    intake_counsellor: 'intake_counsellor',
    clinical_support_assistant: 'clinical_support_assistant',
    centre_finance_officer: 'centre_finance_officer',
    finance_officer: 'finance_officer',
    customer_care_officer: 'customer_care_officer',
    corporate_account_manager: 'corporate_account_manager',
    reports_compliance_officer: 'reports_compliance_officer',
    pharmacist: 'pharmacist',
    pharmtech: 'pharmTech',
    assistant: 'assistant',
    superadmin: 'superadmin',
  };

  return map[clean] || null;
}

/**
 * Strict role-based tab allowlist for Professional Centre workspaces.
 * Prevents direct URL/state navigation from leaking clinical workspaces to non-clinical roles
 * or administrative/billing modules to practitioners/receptionists/intake officers.
 */
export function isCentreTabAllowedForRole(params: {
  tabId: string;
  role?: string | null;
  grantedCategories?: Array<{ category: string; actions: string[] }>;
}): boolean {
  const { tabId, role, grantedCategories } = params;
  if (!tabId || tabId === 'dashboard' || tabId === 'notifications' || tabId === 'help') {
    return true;
  }

  const canonical = toCanonicalApplicationRole(role, 'PROFESSIONAL_CENTRE');
  const hasPerm = (cat: string, action = 'READ'): boolean =>
    Boolean(
      grantedCategories?.some((p) => p.category === cat && p.actions.includes(action))
    );

  const isClinicalResultsTab = tabId === 'clinical_results_inbox';
  const isClinicalNoteTab = tabId === 'centre:clinical' || tabId === 'counselling:clinical_notes' || isClinicalResultsTab;
  const isFinanceTab = tabId.startsWith('finance:') || tabId === 'centre:payments';
  const isCorporateTab = tabId.startsWith('corporate:');
  const isSettingsAdminTab = tabId === 'settings' || tabId === 'settings:notifications' || tabId === 'settings:subscription';

  if (canonical === 'SUPERADMIN') {
    return !['centre:clinical', 'clinical_results_inbox', 'centre:triage'].includes(tabId);
  }

  if (canonical === 'RECEPTIONIST') {
    return [
      'centre:overview',
      'centre:reception',
      'centre:appointments',
      'centre:patients',
      'centre:payments',
      'counselling:bookings',
      'counselling:reception',
      'counselling:roster',
    ].includes(tabId);
  }

  if (canonical === 'INTAKE_OFFICER' || canonical === 'INTAKE_COUNSELLOR') {
    return [
      'centre:overview',
      'centre:triage',
      'centre:patients',
      'centre:appointments',
      'counselling:bookings',
      'counselling:reception',
      'counselling:roster',
      'counselling:intake',
      'counselling:records',
      'counselling:consents',
    ].includes(tabId);
  }

  if (canonical === 'PRACTITIONER') {
    return [
      'centre:overview',
      'centre:professionals',
      'centre:availability',
      'centre:appointments',
      'centre:triage',
      'centre:clinical',
      'clinical_results_inbox',
      'centre:patients',
      'referrals_receiving',
      'counselling:overview',
      'counselling:bookings',
      'counselling:roster',
      'counselling:intake',
      'counselling:clinical_notes',
      'counselling:records',
      'counselling:consents',
      'counselling:crisis',
    ].includes(tabId);
  }

  if (canonical === 'CLINICAL_DIRECTOR' || canonical === 'CLINICAL_COUNSELLING_MANAGER') {
    if (isFinanceTab || tabId === 'settings:subscription') return false;
    return true;
  }

  if (canonical === 'FACILITY_ADMIN' || canonical === 'FACILITY_OWNER') {
    // Non-clinical Facility Admin MUST NOT access Clinical Consultation Workspace or Clinical Results Inbox
    // unless explicitly granted clinical_consultations via RBAC override
    const hasExplicitClinicalConsult = hasPerm('clinical_consultations', 'READ') || hasPerm('counselling_therapy', 'READ');
    if (isClinicalNoteTab && !hasExplicitClinicalConsult) {
      return false;
    }
    return true;
  }

  if (canonical === 'FINANCE_OFFICER') {
    return isFinanceTab || isCorporateTab || tabId === 'reports' || tabId === 'centre:overview' || tabId === 'settings:subscription';
  }

  if (canonical === 'CORPORATE_ACCOUNT_MANAGER') {
    return ['centre:overview', 'centre:patients'].includes(tabId) || isCorporateTab;
  }

  if (canonical === 'CUSTOMER_CARE_OFFICER') {
    return ['centre:overview', 'centre:reception', 'centre:appointments', 'centre:patients'].includes(tabId);
  }

  if (canonical === 'REPORTS_COMPLIANCE_OFFICER') {
    return ['centre:overview', 'centre:etims', 'centre:staff_rbac', 'centre:audit_logs', 'centre:compliance_dpa', 'reports'].includes(tabId);
  }

  if (canonical === 'CLINICAL_SUPPORT_ASSISTANT') {
    return ['centre:overview', 'centre:triage', 'centre:patients', 'centre:appointments'].includes(tabId);
  }

  // Fallback for unknown centre roles: block clinical/finance/admin by default
  if (isClinicalNoteTab || isFinanceTab || isCorporateTab || isSettingsAdminTab) return false;
  return tabId === 'centre:overview';
}
