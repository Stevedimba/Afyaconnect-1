import {
  CentrePermissionCategory,
  CentrePermissionEntry,
  CentreRoleCode,
  CentreRoleDefinition,
  PermissionAction,
  PractitionerSubtype,
} from '../types/index.ts';

export const CENTRE_PERMISSION_CATEGORIES: Array<{
  id: CentrePermissionCategory;
  label: string;
  group: 'operations' | 'clinical' | 'corporate' | 'finance' | 'governance';
  is_clinical: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', group: 'operations', is_clinical: false },
  { id: 'facility_management', label: 'Facility management', group: 'operations', is_clinical: false },
  { id: 'staff_management', label: 'Staff management', group: 'operations', is_clinical: false },
  { id: 'practitioner_management', label: 'Practitioner management', group: 'operations', is_clinical: false },
  { id: 'credential_upload', label: 'Credential upload', group: 'operations', is_clinical: false },
  { id: 'credential_review', label: 'Credential review', group: 'operations', is_clinical: false },
  { id: 'availability_update', label: 'Availability update', group: 'operations', is_clinical: false },
  { id: 'departments', label: 'Departments', group: 'operations', is_clinical: false },
  { id: 'appointments', label: 'Appointments', group: 'operations', is_clinical: false },
  { id: 'patient_registration', label: 'Patient registration', group: 'operations', is_clinical: false },
  { id: 'patient_records', label: 'Patient records', group: 'clinical', is_clinical: true },
  { id: 'clinical_consultations', label: 'Clinical consultations', group: 'clinical', is_clinical: true },
  { id: 'prescriptions', label: 'Prescriptions', group: 'clinical', is_clinical: true },
  { id: 'laboratory_requests', label: 'Laboratory requests', group: 'clinical', is_clinical: true },
  { id: 'counselling_therapy', label: 'Counselling and therapy', group: 'clinical', is_clinical: true },
  { id: 'corporate_clients', label: 'Corporate clients', group: 'corporate', is_clinical: false },
  { id: 'employee_enrolment', label: 'Employee enrolment', group: 'corporate', is_clinical: false },
  { id: 'corporate_wellness', label: 'Corporate wellness', group: 'corporate', is_clinical: false },
  { id: 'billing', label: 'Billing', group: 'finance', is_clinical: false },
  { id: 'payments', label: 'Payments', group: 'finance', is_clinical: false },
  { id: 'reports', label: 'Reports', group: 'governance', is_clinical: false },
  { id: 'audit_logs', label: 'Audit logs', group: 'governance', is_clinical: false },
  { id: 'settings', label: 'Settings', group: 'governance', is_clinical: false },
];

export const PRACTITIONER_SUBTYPES: PractitionerSubtype[] = [
  'General Practitioner',
  'Clinical Officer',
  'Clinical Pharmacist',
  'Nutritionist & Dietitian',
  'Psychologist',
  'Counsellor',
  'Other approved healthcare practitioners',
];

export const CLINICAL_SENSITIVE_CATEGORIES: CentrePermissionCategory[] = [
  'patient_records',
  'clinical_consultations',
  'prescriptions',
  'laboratory_requests',
  'counselling_therapy',
];

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'CREATE',
  'READ',
  'UPDATE',
  'DELETE',
  'APPROVE',
  'EXPORT',
];

const now = '2026-01-01T00:00:00.000Z';

function perm(
  category: CentrePermissionCategory,
  actions: PermissionAction[],
  scope: CentrePermissionEntry['scope'],
  clinical_restricted = false,
  notes?: string
): CentrePermissionEntry {
  return { category, actions, scope, clinical_restricted, notes };
}

export const DEFAULT_CENTRE_ROLE_DEFINITIONS: CentreRoleDefinition[] = [
  {
    id: 'role-def-centre-owner',
    role_code: 'centre_owner',
    display_name: 'Facility Owner',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Ultimate legal & commercial owner of the Professional Centre. Approves sensitive role elevations, administers billing/treasury, and oversees compliance without implicit access to confidential clinical notes.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: true,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('facility_management', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'APPROVE'], 'entire_facility'),
      perm('staff_management', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'APPROVE', 'EXPORT'], 'entire_facility'),
      perm('practitioner_management', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'APPROVE'], 'entire_facility'),
      perm('credential_upload', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('credential_review', ['READ', 'APPROVE'], 'entire_facility'),
      perm('availability_update', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('departments', ['CREATE', 'READ', 'UPDATE', 'DELETE'], 'entire_facility'),
      perm('appointments', ['READ', 'UPDATE'], 'entire_facility', false, 'Operational scheduling metadata only; clinical notes masked'),
      perm('patient_registration', ['READ'], 'entire_facility'),
      perm('corporate_clients', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'APPROVE'], 'entire_facility'),
      perm('employee_enrolment', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'EXPORT'], 'entire_facility'),
      perm('corporate_wellness', ['CREATE', 'READ', 'UPDATE', 'DELETE', 'APPROVE', 'EXPORT'], 'entire_facility'),
      perm('billing', ['CREATE', 'READ', 'UPDATE', 'APPROVE', 'EXPORT'], 'entire_facility'),
      perm('payments', ['CREATE', 'READ', 'UPDATE', 'APPROVE', 'EXPORT'], 'entire_facility'),
      perm('reports', ['READ', 'EXPORT'], 'entire_facility'),
      perm('audit_logs', ['READ', 'EXPORT'], 'entire_facility'),
      perm('settings', ['READ', 'UPDATE', 'APPROVE'], 'entire_facility'),
    ],
  },
  {
    id: 'role-def-centre-admin',
    role_code: 'centre_admin',
    display_name: 'Facility Administrator',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Manages facility operations, staff onboarding, departments, schedules, and subscriptions. Cannot promote self or others to Facility Owner, and cannot view confidential clinical consultations or therapy notes.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: true,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('facility_management', ['READ', 'UPDATE'], 'entire_facility'),
      perm('staff_management', ['CREATE', 'READ', 'UPDATE'], 'entire_facility', false, 'Cannot promote to Facility Owner or self-escalate'),
      perm('practitioner_management', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('credential_upload', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('credential_review', ['READ', 'APPROVE'], 'entire_facility'),
      perm('availability_update', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('departments', ['CREATE', 'READ', 'UPDATE', 'DELETE'], 'entire_facility'),
      perm('appointments', ['CREATE', 'READ', 'UPDATE'], 'entire_facility', false, 'Scheduling metadata only'),
      perm('patient_registration', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('corporate_clients', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('employee_enrolment', ['CREATE', 'READ', 'UPDATE', 'EXPORT'], 'entire_facility'),
      perm('corporate_wellness', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('billing', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('payments', ['READ'], 'entire_facility'),
      perm('reports', ['READ', 'EXPORT'], 'entire_facility', false, 'Operational and utilization reports only'),
      perm('audit_logs', ['READ'], 'entire_facility'),
      perm('settings', ['READ', 'UPDATE'], 'entire_facility'),
    ],
  },
  {
    id: 'role-def-clinical-director',
    role_code: 'clinical_director',
    display_name: 'Clinical Director',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Governs clinical safety, practitioner licensing oversight, peer reviews, and clinical protocols across the facility. All clinical record and break-glass views are immutably audited.',
    is_system_role: true,
    is_clinical_role: true,
    requires_owner_approval_to_assign: true,
    sensitive_data_clearance: 'clinical_governance',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('practitioner_management', ['READ', 'UPDATE', 'APPROVE'], 'entire_facility'),
      perm('credential_upload', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('credential_review', ['READ', 'APPROVE'], 'entire_facility'),
      perm('availability_update', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('departments', ['READ', 'UPDATE'], 'entire_facility'),
      perm('appointments', ['READ', 'UPDATE'], 'entire_facility'),
      perm('patient_registration', ['READ'], 'entire_facility'),
      perm('patient_records', ['READ', 'UPDATE', 'APPROVE'], 'entire_facility', true, 'Clinical governance privilege'),
      perm('clinical_consultations', ['CREATE', 'READ', 'UPDATE', 'APPROVE'], 'entire_facility', true),
      perm('prescriptions', ['CREATE', 'READ', 'UPDATE', 'APPROVE'], 'entire_facility', true),
      perm('laboratory_requests', ['CREATE', 'READ', 'UPDATE', 'APPROVE'], 'entire_facility', true),
      perm('counselling_therapy', ['READ', 'APPROVE'], 'entire_facility', true, 'Audited clinical governance oversight'),
      perm('reports', ['READ', 'EXPORT'], 'entire_facility'),
      perm('audit_logs', ['READ'], 'entire_facility'),
    ],
  },
  {
    id: 'role-def-receptionist',
    role_code: 'receptionist',
    display_name: 'Receptionist / Front Desk',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Handles patient check-in, appointment scheduling, demographic registration, and front-desk fee collection. Zero access to clinical notes, diagnoses, prescriptions, or counselling records.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('appointments', ['CREATE', 'READ', 'UPDATE'], 'entire_facility', false, 'Booking & check-in only; clinical notes redacted'),
      perm('patient_registration', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('billing', ['CREATE', 'READ'], 'entire_facility'),
      perm('payments', ['CREATE', 'READ'], 'entire_facility'),
    ],
  },
  {
    id: 'role-def-intake-officer',
    role_code: 'intake_officer',
    display_name: 'Intake Officer',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Captures patient onboarding, triage vitals, and corporate eligibility intake. Restricted from confidential consultation notes, diagnoses, prescriptions, and therapy records.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'intake_vitals',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('appointments', ['READ', 'UPDATE'], 'entire_facility', false, 'Check-in & triage queue only'),
      perm('patient_registration', ['CREATE', 'READ', 'UPDATE'], 'entire_facility'),
      perm('patient_records', ['CREATE', 'READ', 'UPDATE'], 'entire_facility', false, 'Intake demographics & baseline vitals ONLY; medical history/notes excluded'),
    ],
  },
  {
    id: 'role-def-professional',
    role_code: 'professional',
    display_name: 'Healthcare Professional',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Licensed practitioner (Doctor, Clinical Officer, Clinical Pharmacist, Nutritionist, Psychologist, Counsellor). Accesses assigned patients & own consultations unless emergency Break-Glass is invoked.',
    is_system_role: true,
    is_clinical_role: true,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'assigned_clinical',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'own_records'),
      perm('credential_upload', ['CREATE', 'READ', 'UPDATE'], 'own_records', false, 'Self-service credential uploads & status view only'),
      perm('availability_update', ['READ', 'UPDATE'], 'own_records', false, 'Self-service availability within company rules only'),
      perm('appointments', ['READ', 'UPDATE'], 'assigned_patients'),
      perm('patient_registration', ['READ'], 'assigned_patients'),
      perm('patient_records', ['CREATE', 'READ', 'UPDATE'], 'assigned_patients', true),
      perm('clinical_consultations', ['CREATE', 'READ', 'UPDATE'], 'assigned_patients', true),
      perm('prescriptions', ['CREATE', 'READ', 'UPDATE'], 'assigned_patients', true),
      perm('laboratory_requests', ['CREATE', 'READ', 'UPDATE'], 'assigned_patients', true),
      perm('counselling_therapy', ['CREATE', 'READ', 'UPDATE'], 'assigned_patients', true),
      perm('reports', ['READ'], 'own_records'),
    ],
  },
  {
    id: 'role-def-clinical-support',
    role_code: 'clinical_support_assistant',
    display_name: 'Clinical Support Assistant',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Assists assigned clinicians or departments with vitals capture, sample collection, and lab request logistics. Blocked from confidential counselling/therapy records and prescribing.',
    is_system_role: true,
    is_clinical_role: true,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'intake_vitals',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'assigned_department'),
      perm('appointments', ['READ', 'UPDATE'], 'assigned_department'),
      perm('patient_registration', ['READ', 'UPDATE'], 'assigned_department'),
      perm('patient_records', ['READ', 'UPDATE'], 'assigned_patients', false, 'Vitals & clinical prep only'),
      perm('laboratory_requests', ['CREATE', 'READ', 'UPDATE'], 'assigned_department'),
    ],
  },
  {
    id: 'role-def-finance-officer',
    role_code: 'centre_finance_officer',
    display_name: 'Finance Officer',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Manages billing, invoicing, payment reconciliation, settlements, and corporate receivables. Strictly isolated from clinical notes, prescriptions, lab findings, and therapy records.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('appointments', ['READ'], 'entire_facility', false, 'Billing metadata only; clinical fields masked'),
      perm('corporate_clients', ['READ', 'UPDATE'], 'entire_facility'),
      perm('corporate_wellness', ['READ'], 'entire_facility'),
      perm('billing', ['CREATE', 'READ', 'UPDATE', 'APPROVE', 'EXPORT'], 'entire_facility'),
      perm('payments', ['CREATE', 'READ', 'UPDATE', 'APPROVE', 'EXPORT'], 'entire_facility'),
      perm('reports', ['READ', 'EXPORT'], 'entire_facility', false, 'Financial & revenue reports only'),
    ],
  },
  {
    id: 'role-def-customer-care',
    role_code: 'customer_care_officer',
    display_name: 'Customer Care Officer',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Supports booking inquiries, rescheduling, corporate member verification support, and non-clinical follow-up coordination. Blocked from clinical records and financial payouts.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('appointments', ['CREATE', 'READ', 'UPDATE'], 'entire_facility', false, 'Non-clinical scheduling support'),
      perm('patient_registration', ['READ', 'UPDATE'], 'entire_facility'),
      perm('corporate_clients', ['READ'], 'entire_facility'),
      perm('reports', ['READ'], 'entire_facility', false, 'Service SLA metrics only'),
    ],
  },
  {
    id: 'role-def-corporate-manager',
    role_code: 'corporate_account_manager',
    display_name: 'Corporate Account Manager',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Manages corporate clients, employee enrolment, wellness packages, and k-anonymized aggregate utilization reports. Never accesses individual employee diagnoses, prescriptions, or clinical notes.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'assigned_corporate_account'),
      perm('corporate_clients', ['CREATE', 'READ', 'UPDATE'], 'assigned_corporate_account'),
      perm('employee_enrolment', ['CREATE', 'READ', 'UPDATE', 'EXPORT'], 'assigned_corporate_account'),
      perm('corporate_wellness', ['CREATE', 'READ', 'UPDATE', 'EXPORT'], 'assigned_corporate_account'),
      perm('billing', ['CREATE', 'READ'], 'assigned_corporate_account'),
      perm('payments', ['READ'], 'assigned_corporate_account'),
      perm('reports', ['READ', 'EXPORT'], 'assigned_corporate_account', false, 'Aggregated k-anonymized utilization reports only'),
    ],
  },
  {
    id: 'role-def-compliance-officer',
    role_code: 'reports_compliance_officer',
    display_name: 'Reports & Compliance Officer',
    facility_type: 'PROFESSIONAL_CENTRE',
    description:
      'Monitors ODPC privacy compliance, audit logs, security events, and non-clinical statutory reporting across the facility. Cannot read raw confidential clinical or therapy narratives.',
    is_system_role: true,
    is_clinical_role: false,
    requires_owner_approval_to_assign: false,
    sensitive_data_clearance: 'none',
    updated_at: now,
    default_permissions: [
      perm('dashboard', ['READ'], 'entire_facility'),
      perm('facility_management', ['READ'], 'entire_facility'),
      perm('corporate_wellness', ['READ'], 'entire_facility'),
      perm('reports', ['READ', 'EXPORT'], 'entire_facility', false, 'De-identified compliance & operational analytics'),
      perm('audit_logs', ['READ', 'EXPORT'], 'entire_facility'),
    ],
  },
];

export const CENTRE_ROLE_CODE_SET = new Set<CentreRoleCode>(
  DEFAULT_CENTRE_ROLE_DEFINITIONS.map((r) => r.role_code)
);

export function isCentreStaffRole(role: string): boolean {
  return CENTRE_ROLE_CODE_SET.has(role as CentreRoleCode);
}
