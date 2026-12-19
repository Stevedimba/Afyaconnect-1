import {
  KlinikDepartment,
  KlinikDepartmentCode,
  KlinikDepartmentRoleTemplate,
  KlinikHandoverRouteCode,
  KlinikModuleCode,
  KlinikModulePermissionEntry,
  KlinikPermissionAction,
  KlinikPermissionLevel,
} from '../types';

export const KLINIK_PERMISSION_ACTIONS: KlinikPermissionAction[] = [
  'view',
  'create',
  'edit',
  'submit',
  'approve',
  'reject',
  'export',
  'assign',
  'delete',
];

export const KLINIK_MODULE_CATALOG: Array<{
  code: KlinikModuleCode;
  label: string;
  department: KlinikDepartmentCode | 'shared';
  sensitive?: boolean;
  description: string;
}> = [
  // A. Business Development
  { code: 'bd_leads', label: 'CRM Leads & Pipeline', department: 'business_development', description: 'Prospective facilities, leads, demos & acquisition targets.' },
  { code: 'bd_prospective_facilities', label: 'Prospective Facilities', department: 'business_development', description: 'Submit prospective pharmacy & centre acquisition records.' },
  { code: 'bd_corporate_pipeline', label: 'Corporate & Institutional Pipeline', department: 'business_development', description: 'Employers, NGOs & strategic institutional partner pipeline.' },
  { code: 'bd_contracts', label: 'Commercial Contracts & Agreements', department: 'business_development', description: 'Commercial agreements & onboarding handover preparation.' },

  // B. Customer Success
  { code: 'cs_onboarding', label: 'Facility Onboarding & Activation', department: 'customer_success', description: 'Post-handover onboarding milestones & activation tracking.' },
  { code: 'cs_tickets', label: 'Customer & Facility Support Tickets', department: 'customer_success', description: 'Manage enquiries, complaints, SLAs & ticket escalations.' },
  { code: 'cs_facilities', label: 'Facility Adoption & Engagement', department: 'customer_success', description: 'Facility profiles, usage analytics & retention tracking.' },
  { code: 'cs_training', label: 'Customer & Staff Training', department: 'customer_success', description: 'Training schedules, attendance & enablement materials.' },
  { code: 'cs_engagement', label: 'CSAT & Account Reviews', department: 'customer_success', description: 'Customer feedback, CSAT tracking & account upgrade leads.' },

  // C. Pharmacy Operations
  { code: 'po_facilities', label: 'Pharmacy Profiles & Readiness', department: 'pharmacy_operations', description: 'Registered pharmacy operational profiles & SLA readiness.' },
  { code: 'po_fulfilment', label: 'Prescription Fulfilment Monitoring', department: 'pharmacy_operations', description: 'Track Rx clarification & medicine order fulfilment workflows.' },
  { code: 'po_inventory_summaries', label: 'Stock & Inventory Summaries', department: 'pharmacy_operations', description: 'Read-only summaries of pharmacy stock & SLA readiness.' },
  { code: 'po_audits', label: 'Pharmacy Operational Audits', department: 'pharmacy_operations', description: 'Assign operational investigations & flag facilities.' },
  { code: 'po_tickets', label: 'Pharmacy Operational Tickets', department: 'pharmacy_operations', description: 'Investigate pharmacy service complaints & SLA breaches.' },

  // D. Logistics Operations
  { code: 'lo_deliveries', label: 'Delivery Dispatch & Monitoring', department: 'logistics_operations', description: 'Monitor approved delivery requests & assign delivery partners.' },
  { code: 'lo_partners', label: 'Fleet & Courier Partner Allocation', department: 'logistics_operations', description: 'Onboard delivery partners & track SLA performance.' },
  { code: 'lo_pod', label: 'Proof-of-Delivery (POD) Records', department: 'logistics_operations', description: 'Upload & verify proof-of-delivery completion records.' },
  { code: 'lo_exceptions', label: 'Delivery Exceptions & Escalations', department: 'logistics_operations', description: 'Record delays, failed deliveries & coordinate CS escalations.' },

  // E. Clinical Governance
  { code: 'cg_credentials', label: 'Practitioner & Facility Credential Verification', department: 'clinical_governance', description: 'Independent verification of clinical licenses & accreditation.' },
  { code: 'cg_incidents', label: 'Patient Safety & Clinical Incidents', department: 'clinical_governance', description: 'Monitor, investigate & escalate clinical safety incidents.' },
  { code: 'cg_audits', label: 'Clinical Quality Audits', department: 'clinical_governance', description: 'Record audit findings & monitor teleconsultation quality.' },
  { code: 'cg_complaints', label: 'Clinical Complaints & Reviews', department: 'clinical_governance', description: 'Review clinical complaints & assign quality investigations.' },
  { code: 'cg_protocols', label: 'Clinical Governance Protocols', department: 'clinical_governance', description: 'Maintain clinical practice standards & SOP documentation.' },
  { code: 'cg_capa', label: 'Corrective & Preventive Actions (CAPA)', department: 'clinical_governance', description: 'Issue & monitor CAPA closure across departments.' },
  { code: 'cg_clinical_inspection', label: 'Scoped Clinical Record Inspection', department: 'clinical_governance', sensitive: true, description: 'Strictly logged governance-only read access for formal investigations.' },

  // F. Finance
  { code: 'fin_dashboard', label: 'Financial Operations Dashboard', department: 'finance', description: 'Platform revenue, subscriptions, fees & accounts receivable ageing.' },
  { code: 'fin_subscriptions', label: 'Subscription & Commission Revenue', department: 'finance', description: 'Monitor facility subscriptions, commissions & platform fees.' },
  { code: 'fin_invoices', label: 'Facility & Corporate Billing Invoices', department: 'finance', description: 'Prepare invoices, credit notes & arrears notices.' },
  { code: 'fin_reconciliation', label: 'M-Pesa & Bank Payment Reconciliation', department: 'finance', description: 'Reconcile M-Pesa/bank payment references & flag exceptions.' },
  { code: 'fin_wallets', label: 'Klinik Wallets & Facility Balances', department: 'finance', description: 'Monitor Klinik wallet balances, facility debts & payables.' },
  { code: 'fin_refunds_adjustments', label: 'Prepare Financial Refunds & Adjustments', department: 'finance', sensitive: true, description: 'Maker step: prepare & submit refunds/adjustments for independent approval.' },
  { code: 'fin_approvals', label: 'Approve Financial Adjustments (Maker-Checker)', department: 'finance', sensitive: true, description: 'Checker step: approve/reject financial requests prepared by another officer.' },

  // G. Technology & Product
  { code: 'tech_platform', label: 'Platform Uptime & Architecture', department: 'technology_product', description: 'Monitor platform reliability, SLA uptime, latency & incident remediation.' },
  { code: 'tech_deployments', label: 'Releases & Product Roadmap', department: 'technology_product', description: 'Track product releases, feature delivery & engineering velocity.' },
  { code: 'tech_security', label: 'Application Security & Hardening', department: 'technology_product', description: 'Track security posture, vulnerability remediation & access hardening.' },
  { code: 'tech_integrations', label: 'Partner API & Gateway Integrations', department: 'technology_product', description: 'Monitor M-Pesa, SasaPay, telephony & health integration stability.' },

  // H. Human Resources & Administration
  { code: 'hr_headcount', label: 'Staff Directory & Workforce Planning', department: 'hr_administration', description: 'Internal workforce planning, headcount & departmental staffing levels.' },
  { code: 'hr_recruitment', label: 'Recruitment & Onboarding Operations', department: 'hr_administration', description: 'Track open roles, time-to-fill & internal onboarding completion.' },
  { code: 'hr_performance', label: 'Performance Reviews & Training', department: 'hr_administration', description: 'Coordinate KPI appraisals, capability building & compliance training.' },
  { code: 'hr_policies', label: 'HR Policies & Workplace Compliance', department: 'hr_administration', description: 'Maintain employment policies, occupational compliance & administration.' },

  // Shared Department Governance & Collaboration
  { code: 'dept_team_management', label: 'Department Team & Workload', department: 'shared', description: 'View department roster & allocate team responsibilities.' },
  { code: 'dept_tasks', label: 'Department Tasks', department: 'shared', description: 'Create, assign & complete departmental operational tasks.' },
  { code: 'dept_handovers', label: 'Cross-Department Handovers', department: 'shared', description: 'Submit, acknowledge & complete controlled cross-dept handovers.' },
  { code: 'dept_escalations', label: 'Department Escalations', department: 'shared', description: 'Raise & resolve cross-department operational escalations.' },
  { code: 'dept_reports', label: 'Departmental Reports & Exports', department: 'shared', description: 'View departmental KPIs & export CSV/PDF performance reports.' },
];

export const DEFAULT_KLINIK_DEPARTMENTS: KlinikDepartment[] = [
  {
    id: 'dept-business-development',
    code: 'business_development',
    name: 'Business Development',
    mandate: "Acquire, onboard and grow AfyaConnect's commercial ecosystem.",
    responsibilities: [
      'Identify and acquire pharmacies and professional healthcare facilities.',
      'Identify corporate clients, employers, NGOs and institutional partners.',
      'Manage prospective facility and corporate client pipelines.',
      'Conduct product demonstrations and manage commercial negotiations.',
      'Coordinate commercial agreements and onboarding handovers to Customer Success.',
      'Manage strategic partnerships and monitor acquisition revenue growth.',
      'Identify opportunities for new service categories and track commercial targets.',
    ],
    access_summary: [
      'View and manage assigned CRM leads.',
      'Create prospective facility records and manage commercial opportunities.',
      'Submit new facility acquisition requests and commercial handovers.',
      'View authorised commercial contracts, sales dashboards & BD reports.',
    ],
    restrictions: [
      'Cannot independently approve facility clinical accreditation.',
      'Cannot modify pharmacy operational records.',
      'Cannot approve payments or issue financial refunds.',
      'Cannot change platform-wide pricing.',
      'Cannot access confidential clinical records.',
    ],
    kpi_definitions: [
      { key: 'new_facilities_acquired', label: 'New Facilities Acquired', unit: 'count', target_label: 'Monthly target' },
      { key: 'qualified_leads', label: 'Qualified Leads', unit: 'count', target_label: 'Active pipeline' },
      { key: 'conversion_rate_pct', label: 'Lead-to-Facility Conversion Rate', unit: '%', target_label: '>= 25%' },
      { key: 'new_corporate_accounts', label: 'New Corporate Accounts', unit: 'count', target_label: 'Active orgs' },
      { key: 'acquired_account_revenue_kes', label: 'Revenue from Acquired Accounts', unit: 'KES', target_label: 'Monthly recurring' },
      { key: 'partnerships_signed', label: 'Partnership Agreements Signed', unit: 'count', target_label: 'Signed contracts' },
      { key: 'customer_acquisition_cost_kes', label: 'Customer Acquisition Cost (CAC)', unit: 'KES', target_label: 'Per acquired account' },
    ],
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-customer-success',
    code: 'customer_success',
    name: 'Customer Success',
    mandate: 'Ensure facilities, corporate clients and customers successfully adopt and continuously use AfyaConnect.',
    responsibilities: [
      'Manage facility onboarding after commercial handover from Business Development.',
      'Support facility administrators and their staff.',
      'Manage customer enquiries and complaints.',
      'Monitor facility activation, adoption, retention and service satisfaction.',
      'Coordinate customer training and account reviews.',
      'Escalate unresolved operational issues to Pharmacy Operations, Logistics, or Clinical Governance.',
      'Identify opportunities for customer upgrades and additional services.',
    ],
    access_summary: [
      'View facility profiles and onboarding status.',
      'Access, create, assign and escalate customer support tickets.',
      'Communicate with facilities and customers and manage training schedules.',
      'View service usage analytics, CSAT reports & issue resolution timelines.',
    ],
    restrictions: [
      'Cannot approve clinical decisions.',
      'Cannot modify prescriptions or dispensing records.',
      'Cannot independently approve financial refunds.',
      'Cannot alter pharmacy stock records.',
      'Cannot change facility subscription pricing.',
    ],
    kpi_definitions: [
      { key: 'facility_activation_rate_pct', label: 'Facility Activation Rate', unit: '%', target_label: '>= 85%' },
      { key: 'csat_score_pct', label: 'Customer Satisfaction (CSAT)', unit: '%', target_label: '>= 90%' },
      { key: 'first_response_minutes', label: 'First Response Time', unit: 'mins', target_label: '<= 15 mins' },
      { key: 'ticket_resolution_hours', label: 'Ticket Resolution Time', unit: 'hrs', target_label: '<= 24 hrs' },
      { key: 'customer_retention_rate_pct', label: 'Customer Retention Rate', unit: '%', target_label: '>= 92%' },
      { key: 'facility_adoption_rate_pct', label: 'Facility Adoption Rate', unit: '%', target_label: '>= 80%' },
      { key: 'onboarded_facilities_count', label: 'Successfully Onboarded Facilities', unit: 'count', target_label: 'Cumulative active' },
    ],
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-pharmacy-operations',
    code: 'pharmacy_operations',
    name: 'Pharmacy Operations',
    mandate: 'Oversee the operational performance, compliance and service quality of pharmacies operating on AfyaConnect.',
    responsibilities: [
      'Monitor registered pharmacy facilities and operational readiness.',
      'Coordinate pharmacy onboarding operational requirements and training.',
      'Monitor prescription fulfilment workflows, clarification workflows & medicine order processing.',
      'Monitor pharmacy inventory operations and service-level agreements.',
      'Investigate pharmacy service complaints, coordinate operational audits & escalate violations.',
    ],
    access_summary: [
      'View pharmacy facility profiles, operational dashboards & stock summaries.',
      'Monitor order and fulfilment statuses and review pharmacy performance.',
      'Assign operational investigations, manage operational tickets & flag facilities.',
    ],
    restrictions: [
      'Cannot independently alter clinical prescriptions.',
      "Cannot override a pharmacist's professional decisions.",
      'Cannot access unrestricted patient clinical records.',
      'Cannot approve clinical accreditation.',
      'Cannot initiate or approve financial disbursements.',
    ],
    kpi_definitions: [
      { key: 'pharmacy_activation_rate_pct', label: 'Pharmacy Activation Rate', unit: '%', target_label: '>= 90%' },
      { key: 'order_fulfilment_rate_pct', label: 'Order Fulfilment Rate', unit: '%', target_label: '>= 95%' },
      { key: 'avg_fulfilment_minutes', label: 'Average Fulfilment Time', unit: 'mins', target_label: '<= 35 mins' },
      { key: 'rx_processing_minutes', label: 'Prescription Processing Time', unit: 'mins', target_label: '<= 15 mins' },
      { key: 'order_cancellation_rate_pct', label: 'Order Cancellation Rate', unit: '%', target_label: '<= 3%' },
      { key: 'operational_compliance_pct', label: 'Pharmacy Operational Compliance', unit: '%', target_label: '>= 96%' },
      { key: 'pharmacy_complaints_count', label: 'Pharmacy Service Complaints', unit: 'count', target_label: 'Open / resolved' },
    ],
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-logistics-operations',
    code: 'logistics_operations',
    name: 'Logistics Operations',
    mandate: 'Manage and monitor medicine delivery and other approved logistics workflows across AfyaConnect.',
    responsibilities: [
      'Coordinate medicine delivery operations and delivery partner onboarding/allocation.',
      'Monitor delivery requests, assign deliveries to available partners & track progress.',
      'Monitor failed and delayed deliveries and coordinate escalations with Customer Success.',
      'Manage proof-of-delivery (POD) records and monitor delivery partner performance.',
    ],
    access_summary: [
      'View approved delivery orders and fulfilment-scoped delivery addresses/contact info.',
      'Assign and reassign delivery partners and update delivery statuses.',
      'Record delivery exceptions, review POD records & generate logistics reports.',
    ],
    restrictions: [
      'Cannot approve prescriptions.',
      'Cannot modify medicine orders or prescribed quantities.',
      'Cannot independently authorise refunds.',
      'Cannot access unrelated patient clinical records.',
      'Cannot modify pharmacy inventory records.',
    ],
    kpi_definitions: [
      { key: 'successful_delivery_rate_pct', label: 'Successful Delivery Rate', unit: '%', target_label: '>= 97%' },
      { key: 'avg_delivery_minutes', label: 'Average Delivery Time', unit: 'mins', target_label: '<= 45 mins' },
      { key: 'failed_delivery_rate_pct', label: 'Failed Delivery Rate', unit: '%', target_label: '<= 2%' },
      { key: 'delivery_cost_per_order_kes', label: 'Delivery Cost Per Order', unit: 'KES', target_label: 'Average fee' },
      { key: 'partner_performance_pct', label: 'Delivery Partner Performance', unit: '%', target_label: '>= 95%' },
      { key: 'delayed_incidents_count', label: 'Delayed Delivery Incidents', unit: 'count', target_label: 'Active exceptions' },
      { key: 'pod_completion_rate_pct', label: 'Proof-of-Delivery Completion Rate', unit: '%', target_label: '100%' },
    ],
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-clinical-governance',
    code: 'clinical_governance',
    name: 'Clinical Governance',
    mandate: 'Safeguard clinical quality, patient safety, professional standards and clinical compliance across AfyaConnect.',
    responsibilities: [
      'Oversee clinical governance policies, practice standards & clinical protocols.',
      'Verify professional credentials and licensing through authorised independent processes.',
      'Monitor clinical service quality, teleconsultation quality & patient safety incidents.',
      'Coordinate clinical audits, compliance reviews & clinical complaint investigations.',
      'Escalate serious clinical incidents and oversee corrective and preventive actions (CAPA).',
    ],
    access_summary: [
      'Access clinical governance dashboards, incident reports & credential verification queues.',
      'Scoped, audited access to relevant clinical records strictly for authorised governance investigations.',
      'Record clinical audit findings, assign investigations & flag professionals or facilities.',
    ],
    restrictions: [
      'Cannot modify financial transactions.',
      'Cannot change subscription packages.',
      'Cannot modify pharmacy stock or logistics records.',
      'Cannot independently alter patient records.',
      "Cannot override a licensed professional's clinical judgement through administrative controls.",
    ],
    kpi_definitions: [
      { key: 'incident_resolution_hours', label: 'Clinical Incident Resolution Time', unit: 'hrs', target_label: '<= 12 hrs' },
      { key: 'credential_verification_rate_pct', label: 'Professional Credential Verification Rate', unit: '%', target_label: '100% verified' },
      { key: 'audit_completion_rate_pct', label: 'Clinical Audit Completion Rate', unit: '%', target_label: '>= 95%' },
      { key: 'complaint_resolution_rate_pct', label: 'Clinical Complaint Resolution Rate', unit: '%', target_label: '>= 95%' },
      { key: 'service_quality_index_pct', label: 'Clinical Service Quality Indicator', unit: '%', target_label: '>= 96%' },
      { key: 'capa_closure_rate_pct', label: 'Corrective Action (CAPA) Closure Rate', unit: '%', target_label: '>= 90%' },
      { key: 'compliance_review_completion_pct', label: 'Clinical Compliance Review Completion', unit: '%', target_label: '100%' },
    ],
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-finance',
    code: 'finance',
    name: 'Finance',
    mandate: "Manage AfyaConnect's financial operations, revenue assurance, billing, collections, reconciliation and financial reporting.",
    responsibilities: [
      'Monitor facility subscriptions, platform transaction fees, commissions & corporate client billing.',
      'Manage facility billing, Klinik wallet balances, facility outstanding balances & arrears.',
      'Manage invoices and reconcile M-Pesa and bank payment references.',
      'Prepare financial statements, monitor refunds/chargebacks & track receivables/payables.',
      'Enforce Maker-Checker separation between transaction preparation and approval.',
    ],
    access_summary: [
      'View financial dashboards, billing records, invoices, payment histories & wallet balances.',
      'Reconcile payments, prepare invoices/credit notes & flag overdue accounts.',
      'Prepare refunds/adjustments (Maker) or independently approve submissions (Checker).',
    ],
    restrictions: [
      'Cannot modify clinical records or approve clinical services.',
      'Cannot modify pharmacy stock.',
      'Cannot independently alter platform-wide pricing.',
      'Cannot independently approve their own financial adjustments (Maker-Checker enforced).',
      'Cannot delete financial transaction records.',
      'Cannot approve and execute the same high-risk financial transaction.',
    ],
    kpi_definitions: [
      { key: 'total_platform_revenue_kes', label: 'Total Platform Revenue', unit: 'KES', target_label: 'Gross collected' },
      { key: 'subscription_revenue_kes', label: 'Subscription Revenue', unit: 'KES', target_label: 'Monthly recurring' },
      { key: 'transaction_fee_revenue_kes', label: 'Transaction Fee & Commission Revenue', unit: 'KES', target_label: 'Platform fees' },
      { key: 'outstanding_facility_balances_kes', label: 'Outstanding Facility Balances', unit: 'KES', target_label: 'AR exposure' },
      { key: 'collection_rate_pct', label: 'Collection Rate', unit: '%', target_label: '>= 94%' },
      { key: 'reconciliation_rate_pct', label: 'Payment Reconciliation Rate', unit: '%', target_label: '>= 99%' },
      { key: 'refund_rate_pct', label: 'Refund Rate', unit: '%', target_label: '<= 2%' },
      { key: 'ar_ageing_30plus_kes', label: 'Accounts Receivable Ageing (30+ Days)', unit: 'KES', target_label: 'Overdue AR' },
      { key: 'revenue_growth_pct', label: 'Revenue Growth', unit: '%', target_label: 'Period-over-period' },
    ],
    status: 'active',
    reports_to_ceo: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-technology-product',
    code: 'technology_product',
    name: 'Technology & Product',
    mandate: 'Build, secure, and scale Klinik platforms, integrations, and digital health product capabilities across all business units.',
    responsibilities: [
      'Maintain high availability, performance, and reliability across AfyaConnect, Klinik Telehealth, Klinik Access, and Klinik Wallet.',
      'Deliver product roadmap milestones and platform enhancements aligned with Group CEO priorities.',
      'Enforce application security, encryption, and infrastructure hardening controls with Super Admin.',
      'Manage third-party payment, SMS, telephony, and healthcare partner integrations.',
    ],
    access_summary: [
      'View platform reliability, release tracking, and integration metrics.',
      'Manage Technology & Product operational tasks, escalations, and executive reports.',
    ],
    restrictions: [
      'Cannot access unredacted patient clinical consultation notes.',
      'Cannot approve financial disbursements or refunds.',
      'Cannot alter regulatory clinical governance decisions.',
    ],
    kpi_definitions: [
      { key: 'platform_uptime_pct', label: 'Platform Uptime SLA', unit: '%', target_label: '>= 99.9%' },
      { key: 'release_delivery_rate_pct', label: 'Roadmap Delivery Rate', unit: '%', target_label: '>= 90%' },
      { key: 'critical_bugs_resolved_hours', label: 'P1 Incident Resolution Time', unit: 'hrs', target_label: '<= 4 hrs' },
      { key: 'security_remediation_rate_pct', label: 'Security Patch SLA', unit: '%', target_label: '100%' },
    ],
    reports_to_ceo: true,
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'dept-hr-administration',
    code: 'hr_administration',
    name: 'Human Resources & Administration',
    mandate: 'Lead talent acquisition, performance management, internal policies, and corporate administration across the Klinik Group.',
    responsibilities: [
      'Coordinate recruitment, internal onboarding, and departmental workforce planning.',
      'Manage performance review cycles, staff training compliance, and employee relations.',
      'Maintain HR governance policies, workplace administration, and office operations.',
      'Support Department Heads and Group CEO on organisational capability and succession.',
    ],
    access_summary: [
      'View internal workforce analytics, onboarding metrics, and HR policy compliance.',
      'Manage HR & Administration tasks, cross-department handovers, escalations, and executive reports.',
    ],
    restrictions: [
      'Cannot access patient clinical records or pharmacy dispensing data.',
      'Cannot modify platform technical RBAC or approve financial disbursements.',
    ],
    kpi_definitions: [
      { key: 'staff_retention_pct', label: 'Annualised Staff Retention', unit: '%', target_label: '>= 92%' },
      { key: 'onboarding_completion_pct', label: 'Internal Onboarding Completion', unit: '%', target_label: '100%' },
      { key: 'training_compliance_pct', label: 'Mandatory Policy & Security Training', unit: '%', target_label: '>= 98%' },
      { key: 'open_roles_fill_days', label: 'Average Time-to-Fill', unit: 'days', target_label: '<= 30 days' },
    ],
    reports_to_ceo: true,
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

const DEPT_MODULES_MAP: Record<string, KlinikModuleCode[]> = {
  business_development: [
    'bd_leads',
    'bd_prospective_facilities',
    'bd_corporate_pipeline',
    'bd_contracts',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  customer_success: [
    'cs_onboarding',
    'cs_tickets',
    'cs_facilities',
    'cs_training',
    'cs_engagement',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  pharmacy_operations: [
    'po_facilities',
    'po_fulfilment',
    'po_inventory_summaries',
    'po_audits',
    'po_tickets',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  logistics_operations: [
    'lo_deliveries',
    'lo_partners',
    'lo_pod',
    'lo_exceptions',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  clinical_governance: [
    'cg_credentials',
    'cg_incidents',
    'cg_audits',
    'cg_complaints',
    'cg_protocols',
    'cg_capa',
    'cg_clinical_inspection',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  finance: [
    'fin_dashboard',
    'fin_subscriptions',
    'fin_invoices',
    'fin_reconciliation',
    'fin_wallets',
    'fin_refunds_adjustments',
    'fin_approvals',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  technology_product: [
    'tech_platform',
    'tech_deployments',
    'tech_security',
    'tech_integrations',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
  hr_administration: [
    'hr_headcount',
    'hr_recruitment',
    'hr_performance',
    'hr_policies',
    'dept_tasks',
    'dept_handovers',
    'dept_escalations',
    'dept_reports',
  ],
};

const SHARED_DEPT_MODULES: KlinikModuleCode[] = [
  'dept_team_management',
  'dept_tasks',
  'dept_handovers',
  'dept_escalations',
  'dept_reports',
];

export function getDepartmentNativeModules(
  dept: KlinikDepartmentCode,
  customModules?: KlinikModuleCode[]
): KlinikModuleCode[] {
  const base = DEPT_MODULES_MAP[dept] || ['dept_tasks', 'dept_handovers', 'dept_escalations', 'dept_reports'];
  return Array.from(new Set([...base, ...(customModules || []), 'dept_team_management']));
}

export function isModulePermittedForDepartment(
  dept: KlinikDepartmentCode,
  module: KlinikModuleCode,
  customModules?: KlinikModuleCode[]
): boolean {
  if (SHARED_DEPT_MODULES.includes(module)) {
    return true;
  }
  const native = DEPT_MODULES_MAP[dept] || [];
  if (native.includes(module)) return true;
  if (customModules && customModules.includes(module)) return true;
  return false;
}

export function buildRoleTemplatesForDepartment(dept: KlinikDepartment): KlinikDepartmentRoleTemplate[] {
  const now = new Date().toISOString();
  const coreModules = Array.from(
    new Set([
      ...(DEPT_MODULES_MAP[dept.code] || ['dept_tasks', 'dept_handovers', 'dept_escalations', 'dept_reports']),
      ...(dept.allowed_modules || []),
    ])
  );

  const headPerms: KlinikModulePermissionEntry[] = [
    ...coreModules.map((m): KlinikModulePermissionEntry => {
      if (m === 'cg_clinical_inspection') {
        return { module: m, actions: ['view', 'export'] };
      }
      if (m === 'fin_approvals') {
        return { module: m, actions: ['view', 'approve', 'reject', 'export'] };
      }
      if (m === 'fin_refunds_adjustments') {
        return { module: m, actions: ['view', 'export'] };
      }
      if (m === 'dept_reports') {
        return { module: m, actions: ['view', 'create', 'submit', 'export'] };
      }
      return {
        module: m,
        actions: ['view', 'create', 'edit', 'submit', 'approve', 'reject', 'assign', 'export'],
      };
    }),
    {
      module: 'dept_team_management',
      actions: ['view', 'assign', 'edit'],
    },
  ];

  const officerPerms: KlinikModulePermissionEntry[] = coreModules.map((m): KlinikModulePermissionEntry => {
    if (m === 'cg_clinical_inspection') {
      return { module: m, actions: ['view'] };
    }
    if (m === 'fin_approvals') {
      return { module: m, actions: ['view'] };
    }
    if (m === 'fin_refunds_adjustments') {
      return { module: m, actions: ['view', 'create', 'submit'] };
    }
    if (m === 'dept_reports') {
      return { module: m, actions: ['view', 'export'] };
    }
    return {
      module: m,
      actions: ['view', 'create', 'edit', 'submit'],
    };
  });

  const viewerPerms: KlinikModulePermissionEntry[] = coreModules
    .filter((m) => m !== 'cg_clinical_inspection' && m !== 'fin_approvals')
    .map((m): KlinikModulePermissionEntry => ({
      module: m,
      actions: ['view'],
    }));

  return [
    {
      id: `krole-${dept.code}-head`,
      department_code: dept.code,
      permission_level: 'department_head',
      role_title: `Head of ${dept.name}`,
      description: `Manages ${dept.name} team members, reports directly to the Klinik Group CEO, and oversees departmental KPIs & reports.`,
      permissions: headPerms,
      updated_at: now,
    },
    {
      id: `krole-${dept.code}-officer`,
      department_code: dept.code,
      permission_level: 'department_officer',
      role_title: `${dept.name} Officer`,
      description: `Performs assigned ${dept.name} operational tasks, handovers, and ticket resolution.`,
      permissions: officerPerms,
      updated_at: now,
    },
    {
      id: `krole-${dept.code}-viewer`,
      department_code: dept.code,
      permission_level: 'department_viewer',
      role_title: `${dept.name} Analyst / Viewer`,
      description: `Read-only access to authorised ${dept.name} dashboards and operational metrics.`,
      permissions: viewerPerms,
      updated_at: now,
    },
  ];
}

export function buildDefaultRoleTemplates(): KlinikDepartmentRoleTemplate[] {
  const templates: KlinikDepartmentRoleTemplate[] = [];
  for (const dept of DEFAULT_KLINIK_DEPARTMENTS) {
    templates.push(...buildRoleTemplatesForDepartment(dept));
  }
  return templates;
}

export const DEFAULT_KLINIK_ROLE_TEMPLATES: KlinikDepartmentRoleTemplate[] = buildDefaultRoleTemplates();

export const KLINIK_HANDOVER_ROUTES: Array<{
  route_code: KlinikHandoverRouteCode;
  source_department: KlinikDepartmentCode;
  target_department: KlinikDepartmentCode;
  label: string;
  description: string;
}> = [
  {
    route_code: 'bd_to_cs',
    source_department: 'business_development',
    target_department: 'customer_success',
    label: 'Business Development -> Customer Success',
    description: 'Hand over commercially signed facility with commercial agreement, agreed package, and onboarding requirements.',
  },
  {
    route_code: 'cs_to_pharmacy_ops',
    source_department: 'customer_success',
    target_department: 'pharmacy_operations',
    label: 'Customer Success -> Pharmacy Operations',
    description: 'Transfer onboarded pharmacy for operational readiness assessment and ongoing pharmacy monitoring.',
  },
  {
    route_code: 'cs_to_clinical_gov',
    source_department: 'customer_success',
    target_department: 'clinical_governance',
    label: 'Customer Success -> Clinical Governance',
    description: 'Submit professional centre or healthcare practitioner clinical credential verification request.',
  },
  {
    route_code: 'pharmacy_ops_to_logistics',
    source_department: 'pharmacy_operations',
    target_department: 'logistics_operations',
    label: 'Pharmacy Operations -> Logistics Operations',
    description: 'Release pharmacy-confirmed order as approved delivery request for partner dispatch.',
  },
  {
    route_code: 'logistics_to_cs',
    source_department: 'logistics_operations',
    target_department: 'customer_success',
    label: 'Logistics Operations -> Customer Success',
    description: 'Escalate delivery exceptions, delays, and unresolved customer delivery complaints for customer coordination.',
  },
  {
    route_code: 'dept_to_finance',
    source_department: 'business_development',
    target_department: 'finance',
    label: 'All Departments -> Finance',
    description: 'Submit billing queries, payment verification issues, commercial adjustments, or refund requests to Finance.',
  },
  {
    route_code: 'clinical_gov_to_dept',
    source_department: 'clinical_governance',
    target_department: 'pharmacy_operations',
    label: 'Clinical Governance -> Relevant Department',
    description: 'Escalate clinical incidents & compliance CAPA to operational department while Clinical Governance retains investigation oversight.',
  },
];

export function validateStrongPassword(password: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!password || password.length < 8) {
    errors.push('Minimum 8 characters required');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('At least 1 uppercase letter required');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('At least 1 lowercase letter required');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('At least 1 numeric digit required');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('At least 1 special character required');
  }
  return { valid: errors.length === 0, errors };
}
