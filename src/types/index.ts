export type Role =
  | 'superadmin'
  | 'finance_officer'
  | 'admin'
  | 'centre_owner'
  | 'centre_admin'
  | 'clinical_director'
  | 'clinical_counselling_manager'
  | 'receptionist'
  | 'intake_officer'
  | 'intake_counsellor'
  | 'professional'
  | 'clinical_support_assistant'
  | 'centre_finance_officer'
  | 'customer_care_officer'
  | 'corporate_account_manager'
  | 'reports_compliance_officer'
  | 'pharmacist'
  | 'pharmTech'
  | 'assistant'
  | 'patient'
  | 'courier'
  | 'corporate_admin'
  | 'klinik_internal_staff'
  | 'klinik_group_ceo';

export type TenantStatus = 'active' | 'suspended' | 'pending' | 'pending_onboarding' | 'pending_approval' | 'deactivated';
export type SubscriptionTier = 'basic' | 'standard' | 'premium';
export type SubscriptionPlan = SubscriptionTier | 'starter' | 'growth' | 'pro' | 'enterprise';
export type SubscriptionStatus =
  | 'TRIAL'
  | 'ACTIVE'
  | 'UPGRADE_PENDING'
  | 'DOWNGRADE_SCHEDULED'
  | 'PAST_DUE'
  | 'GRACE_PERIOD'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'EXPIRED';

export type FeatureId =
  | 'pos_operations'
  | 'catalogue_inventory'
  | 'expiry_fefo_batches'
  | 'basic_sales_reports'
  | 'basic_patient_profile'
  | 'compliance_audit_trail'
  | 'basic_sms'
  | 'patient_crm'
  | 'patient_segmentation'
  | 'chronic_care'
  | 'refill_management'
  | 'automated_reminders'
  | 'whatsapp_communication'
  | 'patient_reactivation'
  | 'business_analytics'
  | 'multi_branch'
  | 'voice_communication'
  | 'advanced_campaigns'
  | 'advanced_chronic_care'
  | 'claims_management'
  | 'executive_analytics'
  | 'api_webhooks'
  | 'predictive_alerts';

export interface FeatureEntitlement {
  feature_id: FeatureId;
  feature_name: string;
  description: string;
  category: 'operations' | 'crm' | 'clinical' | 'communication' | 'analytics' | 'enterprise';
  basic_enabled: boolean;
  standard_enabled: boolean;
  premium_enabled: boolean;
  usage_limit?: string;
  unit?: string;
  overage_allowed: boolean;
  required_plan: SubscriptionTier;
  benefits: string[];
}

export interface PackageDefinition {
  id: SubscriptionTier;
  name: string;
  monthly_price_kes: number;
  quarterly_price_kes?: number;
  annual_price_kes: number;
  currency?: string; // 'KES'
  badge?: string;
  description: string;
  target_customer: string;
  is_active?: boolean;
  storage_limit_gb?: number;
  analytics_access?: 'basic' | 'advanced' | 'executive';
  support_level?: 'community' | 'standard_email' | 'priority_sla' | 'dedicated_manager';
  trial_days: number;
  grace_period_days: number;
  applicable_discounts?: {
    quarterly_discount_pct?: number;
    annual_discount_pct?: number;
  };
  overage_pricing?: {
    extra_user_kes_per_month: number;
    extra_branch_kes_per_month: number;
    extra_1k_patients_kes: number;
    extra_sms_kes: number;
    extra_whatsapp_kes: number;
  };
  limits: {
    max_staff_users: number; // 3, 10, -1 for unlimited
    max_branches: number; // 1, 1, -1 for multi-branch
    max_patient_records: number; // 1000, 5000, 25000
    sms_monthly_allowance: number; // 500, 2500, 10000
    whatsapp_monthly_allowance: number; // 0, 1000, 5000
    voice_monthly_minutes: number; // 0, 0, 200
    campaigns_monthly_max: number; // 0, 10, 50
    api_access_allowed: boolean;
  };
  features_summary: string[];
}

export interface ScheduledPackageDowngrade {
  target_plan: SubscriptionTier;
  billing_cycle: 'monthly' | 'quarterly' | 'annual';
  effective_date: string;
  scheduled_at: string;
  scheduled_by_id: string;
  scheduled_by_name: string;
  reason?: string;
  notes?: string;
}

export type SubscriptionRequestStatus =
  | 'PENDING_PAYMENT'
  | 'PENDING_APPROVAL'
  | 'PENDING_REVIEW'
  | 'ACTION_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'ACTIVATION_FAILED';

export interface PendingPackageUpgrade {
  target_plan: SubscriptionTier;
  billing_cycle: 'monthly' | 'quarterly' | 'annual';
  invoice_id: string;
  invoice_number: string;
  amount_kes: number;
  payment_method: 'SASAPAY_MPESA' | 'BANK_TRANSFER';
  status: SubscriptionRequestStatus;
  requested_at: string;
  submission_id?: string;
}

export interface TenantSubscription {
  tenant_id: string;
  plan: SubscriptionTier;
  status: SubscriptionStatus;
  billing_cycle: 'monthly' | 'quarterly' | 'annual';
  start_date: string;
  renewal_date: string;
  trial_end_date?: string;
  monthly_fee_kes: number;
  currency: string;
  communication_provider_id?: ProviderId;
  communication_provider_name?: string;
  communication_bouquet: CommunicationBouquet;
  communication_cost_kes: number;
  overage_cost_kes: number;
  total_monthly_bill_kes: number;
  communication_billing_model?: CommunicationBillingModel;
  usage: {
    staff_users_count: number;
    branches_count: number;
    patient_records_count: number;
    sms_sent_this_month: number;
    whatsapp_sent_this_month: number;
    voice_minutes_this_month: number;
    api_calls_this_month: number;
    storage_used_gb?: number;
    campaigns_sent_this_month: number;
    automated_reminders_this_month?: number;
  };
  limits: PackageDefinition['limits'];
  demo_mode?: boolean;
  demo_plan?: SubscriptionTier;
  pending_upgrade?: PendingPackageUpgrade;
  scheduled_downgrade?: ScheduledPackageDowngrade;
}

export interface PaymentSubmissionRecord {
  id: string;
  pharmacy_id: string;
  pharmacy_name: string;
  pharmacy_code?: string;
  invoice_id: string;
  invoice_number: string;
  submission_type: 'UPGRADE' | 'RENEWAL' | 'ADDON';
  current_plan: SubscriptionTier;
  target_plan: SubscriptionTier;
  billing_cycle: 'monthly' | 'quarterly' | 'annual';
  payment_method: 'SASAPAY_MPESA' | 'BANK_TRANSFER';
  amount_expected: number;
  amount_paid: number;
  currency: string;
  transaction_reference: string;
  transaction_date: string;
  payer_name?: string;
  payer_phone?: string;
  evidence_url?: string;
  evidence_notes?: string;
  receipt_url?: string;
  receipt_filename?: string;
  status: SubscriptionRequestStatus;
  submitted_by_id: string;
  submitted_by_name: string;
  submitted_at: string;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  action_required_notes?: string;
  history?: Array<{
    status: SubscriptionRequestStatus;
    timestamp: string;
    actor_id: string;
    actor_name: string;
    notes?: string;
  }>;
}

export type NotificationLifecycleStatus =
  | 'NEW'
  | 'READ'
  | 'IN_PROGRESS'
  | 'ACTION_REQUIRED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'OVERDUE';

export type NotificationType =
  | 'new_prescription_ticket'
  | 'prescription_clarification'
  | 'prescription_paid'
  | 'new_consultation_request'
  | 'consultation_payment_verified'
  | 'new_clinical_task'
  | 'facility_approval'
  | 'practitioner_verification'
  | 'consultation_payment_verification'
  | 'withdrawal_request'
  | 'ceo_report_submitted'
  | 'executive_escalation'
  | 'clinical_document_issued'
  | 'referral_submission_received'
  | 'referral_acknowledged'
  | 'clinical_results_submitted'
  | 'clinical_results_reviewed'
  | 'abnormal_result_escalated'
  | 'clinical_sos_alert'
  | 'suicide_crisis_alert'
  | 'crisis_follow_up_due'
  | 'stock_intelligence_alert'
  | 'manual_mpesa_verification'
  | 'manual_mpesa_amount_mismatch'
  | 'payment_failed'
  | 'return_issue_submitted'
  | 'return_status_updated'
  | 'refund_initiated'
  | 'refund_completed'
  | 'system_info';

export type NotificationWorkflowType =
  | 'prescription_quotation'
  | 'prescription_fulfillment'
  | 'consultation_request'
  | 'clinical_task'
  | 'clinical_continuity'
  | 'clinical_crisis'
  | 'stock_intelligence'
  | 'facility_approval'
  | 'credential_verification'
  | 'payment_verification'
  | 'withdrawal_approval'
  | 'executive_reporting'
  | 'return_refund_resolution'
  | 'governance_info';

export interface NotificationAuditEntry {
  event:
    | 'CREATED'
    | 'UPDATED'
    | 'ACKNOWLEDGED'
    | 'IN_PROGRESS'
    | 'COMPLETED'
    | 'REJECTED'
    | 'ESCALATED'
    | 'ACCESS_DENIED';
  actor_id: string;
  actor_name: string;
  actor_role: string;
  timestamp: string;
  details?: string;
}

export interface InAppNotification {
  id: string;
  recipient_role:
    | 'superadmin'
    | 'klinik_group_ceo'
    | 'admin'
    | 'pharmacist'
    | 'pharmTech'
    | 'professional'
    | 'clinical_director'
    | 'clinical_counselling_manager'
    | 'intake_counsellor'
    | 'centre_owner'
    | 'centre_admin'
    | 'finance_officer'
    | 'courier'
    | 'all';
  recipient_roles?: string[];
  recipient_user_id?: string;
  recipient_professional_id?: string;
  pharmacy_id?: string;
  category: 'urgent' | 'action_required' | 'info';
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  action_label?: string;
  target_tab?: string;
  reference_id?: string;
  event_key?: string;
  notification_type?: NotificationType;
  workflow_type?: NotificationWorkflowType;
  primary_owner_role?: string;
  primary_owner_name?: string;
  escalation_role?: string;
  escalation_reason?: string;
  lifecycle_status?: NotificationLifecycleStatus;
  priority?: 'urgent' | 'pending_review' | 'info';
  reference_number?: string;
  entity_name?: string;
  required_action?: string;
  checklist_items?: string[];
  sla_due_at?: string;
  acknowledged_at?: string;
  acknowledged_by_id?: string;
  acknowledged_by_name?: string;
  actioned_at?: string;
  actioned_by_id?: string;
  actioned_by_name?: string;
  audit_trail?: NotificationAuditEntry[];
  // Centralized Notification & Escalation Framework extensions
  priority_level?: 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';
  module_category?: 'Consultations' | 'Pharmacy' | 'Therapy' | 'Payments' | 'System Alerts';
  related_entity_type?: string;
  related_entity_id?: string;
  action_url?: string;
  read_at?: string;
  dismissed_at?: string;
  dismissed_by_id?: string;
  escalated_level?: number;
  escalated_at?: string;
  next_escalation_at?: string;
  sms_sent?: boolean;
  sms_status?: string;
  idempotency_key?: string;
  metadata?: Record<string, unknown>;
}

export type NotificationModuleCategory =
  | 'Consultations'
  | 'Pharmacy'
  | 'Therapy'
  | 'Payments'
  | 'System Alerts';

export type CentralizedNotificationPriority = 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';

export interface FacilityNotificationSettings {
  facility_id: string;
  facility_name?: string;
  sms_enabled: boolean;
  in_app_enabled: boolean;
  sound_alert_enabled: boolean;
  primary_contact_user_id?: string;
  primary_contact_name?: string;
  primary_contact_phone?: string;
  primary_contact_email?: string;
  secondary_contact_user_id?: string;
  secondary_contact_name?: string;
  secondary_contact_phone?: string;
  secondary_contact_email?: string;
  sms_recipient_phones: string[];
  in_app_recipient_user_ids: string[];
  category_toggles: Record<NotificationModuleCategory, { in_app: boolean; sms: boolean }>;
  per_doctor_preferences: Record<string, { in_app: boolean; sms: boolean; phone?: string }>;
  escalation_override?: {
    enabled: boolean;
    reminder_minutes: number;
    secondary_minutes: number;
    admin_escalation_minutes: number;
  };
  updated_at: string;
  updated_by_id?: string;
}

export interface NotificationEscalationRule {
  id: string;
  name: string;
  event_category: NotificationModuleCategory | 'ALL';
  priority_filter: 'ALL' | 'CRITICAL' | 'HIGH';
  reminder_minutes: number;
  secondary_minutes: number;
  admin_escalation_minutes: number;
  max_escalations: number;
  sms_on_escalation: boolean;
  is_active: boolean;
  updated_at: string;
  updated_by_id?: string;
}

export interface NotificationEscalationLog {
  id: string;
  notification_id: string;
  facility_id?: string;
  event_key?: string;
  reference_number?: string;
  escalation_level: number;
  target_role: string;
  target_user_id?: string;
  target_phone_masked?: string;
  channel: 'in_app' | 'sms' | 'in_app+sms';
  reason: string;
  sms_log_id?: string;
  created_at: string;
}

export interface UserNotificationPreference {
  user_id: string;
  sound_enabled: boolean;
  banner_enabled: boolean;
  in_app_categories: Record<string, boolean>;
  updated_at: string;
}

export interface PlatformPaymentConfig {
  mpesa_paybill: {
    enabled: boolean;
    business_name: string;
    paybill_number: string;
    account_number?: string;
    provider?: string;
    account_reference_instructions: string;
  };
  bank_transfer: {
    enabled: boolean;
    bank_name: string;
    account_name: string;
    account_number: string;
    branch_name: string;
    branch_code?: string;
    swift_code?: string;
    reference_instructions: string;
  };
}

export interface SubscriptionExpiryReminder {
  id: string;
  pharmacy_id: string;
  pharmacy_name: string;
  current_plan: SubscriptionTier;
  renewal_date: string;
  days_until_expiry: number;
  interval_type: '7_DAYS_BEFORE' | '3_DAYS_BEFORE' | '1_DAY_BEFORE' | 'ON_EXPIRY';
  amount_kes: number;
  status: 'DELIVERED' | 'ACKNOWLEDGED';
  sent_at: string;
  message: string;
}


export interface QuotaMetricItem {
  metric: string;
  label: string;
  current: number;
  limit: number;
  pct: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  current: number;
  limit: number;
  remaining: number;
  usage_pct: number;
  status: 'ok' | 'warning_80' | 'critical_90' | 'exceeded_100';
  message: string;
  label: string;
}

export interface PharmacyQuotaStatus {
  pharmacy_id: string;
  pharmacy_name: string;
  current_plan: SubscriptionTier;
  current_package: PackageDefinition;
  has_exceeded_quota: boolean;
  has_warning: boolean;
  exceeded_count: number;
  exceeded_metrics: QuotaMetricItem[];
  warning_metrics: QuotaMetricItem[];
  quotas: Record<string, QuotaCheckResult>;
  recommended_upgrade: {
    target_plan: SubscriptionTier;
    target_package?: PackageDefinition;
    advice_title: string;
    advice_message: string;
    highlights: string[];
  };
}


export interface ProviderBouquetConfig {
  id: string;
  provider_id: ProviderId;
  provider_name: string;
  bouquet_tier: CommunicationBouquet;
  name: string;
  description: string;
  sms_quantity: number;
  whatsapp_quantity: number;
  voice_minutes: number;
  monthly_price_kes: number;
  overage_sms_kes: number;
  overage_whatsapp_kes: number;
  overage_voice_min_kes: number;
  unit_cost_sms_kes: number;
  unit_cost_whatsapp_kes: number;
  unit_cost_voice_min_kes: number;
  validity_days: number;
  is_active: boolean;
  features: string[];
}

export interface PharmacyBranch {
  id: string;
  tenant_id: string;
  branch_code: string;
  name: string;
  premise_license_number: string;
  supervising_pharmacist_name: string;
  phone: string;
  email: string;
  address: string;
  county: string;
  status: 'active' | 'pending_inspection' | 'closed';
  created_at: string;
}

export type ProviderId = 'MOBILE_SASA' | 'RP_DIGITAL' | 'CELLCOM' | string;
export type CommunicationChannel = 'sms' | 'whatsapp' | 'voice' | 'otp' | 'two_way';
export type CommunicationBouquet = 'BASIC' | 'STANDARD' | 'PREMIUM';
export type CommunicationStatus = 'QUEUED' | 'SENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'REJECTED' | 'CANCELLED' | 'OPTED_OUT';

export interface ProviderCapabilities {
  sms: boolean;
  whatsapp: boolean;
  voice: boolean;
  otp: boolean;
  two_way_sms: boolean;
  shortcode: boolean;
  ussd: boolean;
  bulk_messaging: boolean;
  personalized_bulk: boolean;
  templates: boolean;
  delivery_reports: boolean;
  read_receipts: boolean;
  campaigns: boolean;
  scheduling: boolean;
}

export interface CommunicationProviderInfo {
  id: ProviderId;
  name: string;
  code: string;
  description: string;
  status: 'CONNECTED' | 'DEGRADED' | 'OFFLINE' | 'DISABLED' | 'NOT_CONFIGURED';
  capabilities: ProviderCapabilities;
  supported_channels: CommunicationChannel[];
  balance: {
    amount: number;
    currency: string;
    last_checked: string;
    low_balance_threshold: number;
  };
  metrics: {
    sent_count: number;
    delivered_count: number;
    failed_count: number;
    delivery_rate: number;
    avg_latency_ms: number;
    last_successful_request?: string;
    last_failed_request?: string;
    last_error_message?: string;
  };
  credentials_status: 'CONFIGURED_SERVER_SIDE' | 'MISSING';
  sender_ids: string[];
  cost_per_unit: {
    sms: number;
    whatsapp: number;
    voice_per_min: number;
    otp: number;
  };
}

export interface ChannelProviderConfig {
  channel: CommunicationChannel;
  primary_provider: ProviderId;
  fallback_provider?: ProviderId;
  fallback_enabled: boolean;
  max_retries: number;
  retry_interval_sec: number;
  sender_id?: string;
  status: 'active' | 'degraded' | 'disabled';
}

export interface ProviderAttempt {
  id: string;
  communication_id: string;
  pharmacy_id: string;
  provider_id: ProviderId;
  provider_name: string;
  channel: CommunicationChannel;
  attempt_number: number;
  request_timestamp: string;
  response_timestamp: string;
  provider_message_id?: string;
  status: CommunicationStatus;
  error_code?: string;
  error_message?: string;
  cost: number;
  currency: string;
  is_fallback: boolean;
}

export type CommunicationBillingModel =
  | 'included'
  | 'prepaid'
  | 'pass-through'
  | 'marked_up'
  | 'billed_separately';

export interface CommunicationGlobalDefaults {
  default_bouquet: CommunicationBouquet;
  billing_model?: CommunicationBillingModel;
  markup_percentage?: number;
  default_sms_provider: ProviderId;
  default_whatsapp_provider: ProviderId;
  default_voice_provider: ProviderId;
  default_otp_provider: ProviderId;
  default_sms_fallback: ProviderId;
  default_whatsapp_fallback: ProviderId;
  max_retries: number;
  retry_interval_sec: number;
  low_balance_alert_kes: number;
}

export interface CommunicationMessageTemplate {
  id: string;
  title: string;
  category: 'transactional' | 'clinical' | 'marketing';
  channel: 'sms' | 'whatsapp' | 'all';
  language: 'en' | 'sw';
  body: string;
  variables: string[];
  approved_by_provider?: boolean;
  created_at: string;
}

export interface PatientCommunicationPreferences {
  patient_id: string;
  sms_enabled: boolean;
  whatsapp_enabled: boolean;
  email_enabled: boolean;
  medication_reminders_enabled: boolean;
  refill_reminders_enabled: boolean;
  appointment_reminders_enabled: boolean;
  health_education_enabled: boolean;
  marketing_enabled: boolean;
  preferred_language: 'en' | 'sw';
  preferred_reminder_time: 'morning' | 'afternoon' | 'evening';
  phone_verified: boolean;
  whatsapp_verified: boolean;
  consent_timestamp: string;
  consent_source: 'patient_portal' | 'pharmacist_intake' | 'sms_opt_in';
  opt_out_status: boolean;
  opt_out_timestamp?: string;
}

export interface PharmacyCommunicationProfile {
  pharmacy_id: string;
  bouquet: CommunicationBouquet;
  channels: {
    sms: ChannelProviderConfig;
    whatsapp: ChannelProviderConfig;
    voice: ChannelProviderConfig;
    otp: ChannelProviderConfig;
  };
  limits: {
    sms_monthly_allowance: number;
    sms_daily_max: number;
    whatsapp_monthly_allowance: number;
    whatsapp_daily_max: number;
    voice_monthly_minutes: number;
    campaigns_monthly_max: number;
    recipients_per_campaign_max: number;
  };
  usage: {
    sms_sent_this_month: number;
    whatsapp_sent_this_month: number;
    voice_minutes_this_month: number;
    otp_sent_this_month: number;
    failed_count: number;
    fallback_count: number;
    estimated_cost_kes: number;
  };
  commercial: {
    monthly_subscription_kes: number;
    included_sms: number;
    overage_sms_kes: number;
    overage_whatsapp_kes: number;
    voice_rate_per_min_kes: number;
    klinik_margin_percent: number;
    billing_status: 'active' | 'past_due' | 'trial';
    renewal_date: string;
  };
  status: 'active' | 'suspended' | 'pending_activation';
  last_test_at?: string;
  last_test_status?: 'success' | 'failed';
}

export interface CommunicationConfig {
  voice_enabled: boolean;
  did_number: string;
  did_provider: string;
  did_provider_id?: string;
  voice_mode: 'shared' | 'dedicated';
  sms_enabled: boolean;
  sms_mode: 'shared' | 'dedicated' | 'shortcode' | 'alphanumeric';
  sms_sender: string;
  sms_shortcode?: string;
  sms_keyword?: string;
  whatsapp_enabled: boolean;
  whatsapp_number: string;
  whatsapp_business_account_id?: string;
  whatsapp_phone_number_id?: string;
  whatsapp_mode: 'shared' | 'dedicated';
  status: 'active' | 'degraded' | 'disabled';
  last_test_at?: string;
  last_test_status?: 'success' | 'failed';
  bouquet?: CommunicationBouquet;
  profile?: PharmacyCommunicationProfile;
  usage: {
    sms_count: number;
    whatsapp_count: number;
    voice_minutes: number;
    calls_count: number;
    failed_count: number;
  };
}

export interface PharmacyKycDocument {
  id: string;
  name: string;
  doc_type: 'ppb_license' | 'superintendent_license' | 'incorporation_cert' | 'kra_pin';
  file_name: string;
  file_size_kb?: number;
  uploaded_at: string;
  status: 'verified' | 'pending' | 'rejected';
  verified_by?: string;
  verified_at?: string;
  document_url?: string;
  data_url?: string;
  mime_type?: string;
}

export interface PharmacyPaymentRecord {
  payment_id: string;
  reference: string;
  method: 'mpesa' | 'card' | 'bank_transfer';
  phone_number?: string;
  amount_kes: number;
  plan: string;
  billing_cycle: 'monthly' | 'annual';
  status: 'completed' | 'pending' | 'failed' | 'submitted_for_review';
  paid_at: string;
  confirmation_notes?: string;
  pasted_confirmation_raw?: string;
}

export interface PharmacyTenant {
  id: string;
  pharmacy_code: string;
  name: string;
  registration_number: string;
  phone: string;
  email: string;
  address: string;
  county: string;
  status: TenantStatus;
  subscription_plan: SubscriptionPlan;
  communication_profile_type: 'KLINIK_SHARED' | 'PHARMACY_STANDARD' | 'PHARMACY_PREMIUM';
  communications: CommunicationConfig;
  branches?: PharmacyBranch[];
  logo_url?: string;
  brand_color?: string;
  superintendent_name?: string;
  superintendent_reg_number?: string;
  kyc_status?: 'verified' | 'pending' | 'rejected' | 'unverified';
  kyc_documents?: Record<string, PharmacyKycDocument>;
  payment_record?: PharmacyPaymentRecord;
  approval_status?: 'pending_approval' | 'approved' | 'rejected';
  approved_at?: string;
  approved_by?: string;
  congratulations_dismissed?: boolean;
  congratulations_dismissed_at?: string;
  rejection_reason?: string;
  rejected_at?: string;
  rejected_by?: string;
  rejection_history?: Array<{ reason: string; rejected_at: string; rejected_by: string }>;
  resubmitted_at?: string;
  pasted_payment_confirmation?: string;
  sub_county?: string;
  town_estate?: string;
  landmark?: string;
  building_street?: string;
  plus_code?: string;
  delivery_radius_km?: number;
  is_24_hours?: boolean;
  operating_hours?: string;
  delivery_available?: boolean;
  delivery_fee?: number;
  delivery_pricing?: DeliveryPricingConfig;
  distance_km?: number;
  contact_phone?: string;
  latitude?: number;
  longitude?: number;
  facility_type?: FacilityTypeCode;
  practice_mode?: PracticeMode;
  primary_category_id?: string;
  licensing_body?: string;
  administrator_name?: string;
  administrator_email?: string;
  administrator_phone?: string;
  clinical_director_name?: string;
  clinical_director_reg_number?: string;
  clinical_director_licensing_body?: string;
  clinical_director_category_id?: string;
  clinical_director_user_id?: string;
  clinical_director_email?: string;
  clinical_director_phone?: string;
  consultation_config?: FacilityConsultationConfig;
  consultation_rooms?: ConsultationRoom[];
  partner_acceptance?: PartnerAcceptanceRecord;
  created_at: string;
  updated_at: string;
}

export interface UserSession {
  id: string;
  pharmacy_id: string;
  name: string;
  email: string;
  role: Role;
  application_role?: string;
  role_display?: string;
  phone: string;
  status: 'active' | 'pending_invitation' | 'suspended' | 'deactivated';
  account_status?: 'ACTIVE' | 'PENDING_INVITATION' | 'SUSPENDED' | 'DEACTIVATED';
  mfa_enabled: boolean;
  last_login?: string;
  avatar_url?: string;
  associated_patient_id?: string; // For patient role
  temp_password?: string;
  must_change_password?: boolean;
  created_at?: string;
  employee_id?: string;
  practitioner_subtype?: PractitionerSubtype;
  clinical_discipline?: string;
  professional_designation?: string;
  registration_number?: string;
  licensing_body?: string;
  auth_provider_linked?: boolean;
  membership_id?: string;
  department_ids?: string[];
  branch_ids?: string[];
  assigned_corporate_client_ids?: string[];
  assigned_facility_ids?: string[];
}

export interface ChronicCondition {
  id: string;
  pharmacy_id: string;
  patient_id: string;
  condition_name: string;
  icd_code: string;
  severity: 'mild' | 'moderate' | 'severe';
  diagnosed_date: string;
  status: 'Under active monitoring' | 'well_controlled' | 'moderately_controlled' | 'uncontrolled' | 'critical' | string;
  notes: string;
}

export interface VitalSign {
  id: string;
  pharmacy_id: string;
  patient_id: string;
  recorded_at: string;
  entered_by: 'clinician' | 'assistant' | 'patient';
  entered_by_name: string;
  systolic_bp?: number;
  diastolic_bp?: number;
  pulse_bpm?: number;
  blood_glucose_mg_dl?: number;
  glucose_type?: 'fasting' | 'random' | 'post-prandial';
  spo2_percent?: number;
  weight_kg?: number;
  temperature_c?: number;
  status: 'normal' | 'elevated' | 'critical';
  notes?: string;
}

export interface PatientConsent {
  privacy_notice_acknowledged: boolean;
  healthcare_processing: boolean;
  sms_consent: boolean;
  whatsapp_consent: boolean;
  sponsor_consent: boolean;
  marketing_consent?: boolean;
  consent_date: string;
  version: string;
  captured_by: string;
}

export interface MedicationAllergy {
  id: string;
  medication_name: string;
  reaction: string;
  severity: 'mild' | 'moderate' | 'severe' | 'life_threatening';
  diagnosed_date?: string;
  clinical_notes?: string;
}

export interface MedicationSummary {
  id: string;
  medicine_name: string;
  strength: string;
  dosage: string;
  frequency: string;
  route: string;
  prescriber: string;
  start_date: string;
  indication: string;
  quantity_dispensed?: number;
  estimated_remaining_quantity?: number;
  estimated_days_remaining?: number;
  next_dose?: string;
  instructions?: string;
  dosage_times?: string[];
  last_taken_at?: string;
  next_refill_date?: string;
  status: 'active' | 'discontinued';
  discontinued_date?: string;
  discontinuation_reason?: string;
}

export interface DoseEvent {
  id: string;
  patient_id: string;
  medication_id: string;
  medicine_name: string;
  scheduled_time: string;
  recorded_at: string;
  status: 'taken' | 'missed';
  missed_reason?: string;
  recorded_by: 'patient' | 'caregiver' | 'clinician';
}

export type RefillStatus =
  | 'REQUESTED'
  | 'PHARMACIST_REVIEWING'
  | 'APPROVED'
  | 'PREPARING'
  | 'READY_FOR_COLLECTION'
  | 'OUT_FOR_DELIVERY'
  | 'COMPLETED'
  | 'REJECTED';

export interface RefillEvent {
  status: RefillStatus;
  timestamp: string;
  updated_by: string;
  note?: string;
}

export interface RefillRequest {
  id: string;
  patient_id: string;
  patient_name: string;
  pharmacy_id: string;
  medication_id: string;
  medicine_name: string;
  strength: string;
  requested_quantity: number;
  current_estimated_supply_days: number;
  delivery_preference: 'delivery' | 'pickup';
  delivery_address?: string;
  patient_notes?: string;
  status: RefillStatus;
  pharmacist_notes?: string;
  reviewed_by?: string;
  created_at: string;
  updated_at: string;
  history: RefillEvent[];
}

export interface VitalAlert {
  id: string;
  patient_id: string;
  pharmacy_id: string;
  vital_id?: string;
  metric: 'bp' | 'glucose' | 'pulse' | 'spo2';
  value: string;
  severity: 'elevated' | 'critical' | 'low';
  message: string;
  rule_triggered: string;
  patient_action?: string;
  status: 'active' | 'acknowledged' | 'under_review' | 'resolved';
  pharmacist_review?: {
    reviewed_by: string;
    reviewed_at: string;
    action_taken: string;
    resolution_notes: string;
  };
  created_at: string;
}

export interface StructuredMessage {
  id: string;
  patient_id: string;
  pharmacy_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: Role;
  category: 'medication' | 'refill' | 'vitals' | 'appointment' | 'care_plan' | 'general_enquiry' | 'follow_up';
  subject: string;
  content: string;
  read: boolean;
  timestamp: string;
}

export interface CareTeamMember {
  id: string;
  name: string;
  role_title: string;
  facility_name: string;
  qualification: string;
  specialty?: string;
  available_days?: string;
  contact_mode: 'in_app' | 'rp_digital_voice';
}

export interface ConsultationStructuredSummary {
  subject_or_theme: string;
  chief_complaint: string;
  subjective_notes: string;
  objective_findings: string;
  assessment_diagnosis: string;
  plan_and_follow_up: string;
  patient_friendly_summary: string;
  recommendations: string[];
  clinical_summary_text: string;
  risk_level: 'low' | 'moderate' | 'high';
}

export interface ConsultationTranscriptNoteRecord {
  id: string;
  patient_id: string;
  customer_id?: string;
  patient_reg_id?: string;
  patient_name: string;
  patient_phone?: string;
  facility_id: string;
  facility_name: string;
  appointment_id?: string;
  consultation_type: 'medical' | 'counselling';
  modality?: string;
  author_id: string;
  author_name: string;
  author_role: string;
  author_discipline: string;
  author_reg_number?: string;
  subject_or_theme: string;
  chief_complaint?: string;
  clinical_findings?: string;
  diagnosis_summary?: string;
  treatment_plan?: string;
  summary_notes: string;
  patient_friendly_summary?: string;
  recommendations?: string[];
  risk_assessment_level?: 'low' | 'moderate' | 'high';
  follow_up_date?: string;
  audio_transcript?: string;
  ai_generated_summary?: string;
  ai_transcription_model?: string;
  ai_summary_model?: string;
  consultant_reviewed: boolean;
  consultant_reviewed_at: string;
  consultant_edited: boolean;
  share_with_care_team: boolean;
  linked_record_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ClinicalConsultationNote {
  id: string;
  patient_id: string;
  pharmacy_id: string;
  author_id: string;
  author_name: string;
  author_role: Role;
  author_discipline?: string;
  facility_name?: string;
  created_at: string;
  note_type: 'mtm_review' | 'consultation' | 'adherence_counseling' | 'interaction_check' | 'follow_up';
  subject: string;
  content: string;
  plan?: string;
  audio_transcript?: string;
  ai_generated_summary?: string;
  ai_transcription_model?: string;
  ai_summary_model?: string;
  consultant_reviewed_at?: string;
  consultant_edited?: boolean;
  consultation_discipline?: 'medical' | 'counselling';
}

export interface FollowUpSchedule {
  id: string;
  scheduled_date: string;
  title: string;
  reason: string;
  assigned_to_name: string;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface CarePlanStatus {
  id: string;
  title: string;
  status: 'active' | 'under_review' | 'target_reached' | 'needs_intervention';
  primary_goal: string;
  review_cycle_days: number;
  last_reviewed_at: string;
  next_review_due: string;
  interventions: string[];
}

export interface PatientRecord {
  id: string;
  pharmacy_id: string;
  patient_number: string;
  name: string;
  preferred_name?: string;
  preferred_title?: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other';
  phone: string;
  email: string;
  address: string;
  emergency_contact: {
    name: string;
    relationship: string;
    phone: string;
  };
  sponsor_id?: string;
  assigned_pharmacist_id?: string;
  assigned_pharmacist_name?: string;
  assigned_assistant_id?: string;
  assigned_assistant_name?: string;
  assigned_care_team?: CareTeamMember[];
  care_status?: string;
  status: 'active' | 'archived';
  allergies: string[];
  medication_allergies?: MedicationAllergy[];
  chronic_conditions: ChronicCondition[];
  current_medications?: MedicationSummary[];
  previous_medications?: MedicationSummary[];
  clinical_notes?: ClinicalConsultationNote[];
  follow_up_dates?: FollowUpSchedule[];
  care_plan?: CarePlanStatus;
  adherence_rate: number; // percentage e.g. 88
  adherence_details?: {
    recorded_doses: number;
    scheduled_doses: number;
    missed_doses: number;
    period_days: number;
    methodology: string;
  };
  consent: PatientConsent;
  created_at: string;
  refill_status?: 'due' | 'overdue' | 'scheduled' | 'dispensed' | 'pending';
  next_refill_date?: string;
  county?: string;
  preferred_delivery_method?: string;
  vitals?: VitalSign[];
  adherence_score?: number;
  risk_level?: 'low' | 'medium' | 'high' | 'critical' | string;
  risk_factors?: string[];
  created_by?: string;
  created_by_name?: string;
  updated_by?: string;
  updated_by_name?: string;
  updated_at?: string;
}

export type InventoryItemType = 'medication' | 'supplement';

export type InventoryDosageForm =
  | 'Tablet'
  | 'Capsule'
  | 'Softgel'
  | 'Gummies'
  | 'Powder'
  | 'Effervescent Tablet'
  | 'Syrup'
  | 'Liquid'
  | 'Injection'
  | 'Inhaler'
  | 'Cream'
  | 'Suspension';

export type InventoryCategory =
  | 'Cardiovascular'
  | 'Endocrine'
  | 'Respiratory'
  | 'Anti-Infective'
  | 'Analgesic'
  | 'Renal'
  | 'Vitamins & Minerals'
  | 'Herbal & Botanical'
  | 'Joint & Bone Health'
  | 'Immunity & Antioxidants'
  | 'Digestive & Probiotics'
  | 'Nutritional & Protein'
  | 'Other';

export interface InventoryItem {
  id: string;
  pharmacy_id: string;
  item_type?: InventoryItemType;
  brand_name: string;
  generic_name: string;
  dosage_form: InventoryDosageForm;
  strength: string;
  category: InventoryCategory | string;
  current_stock: number;
  reorder_level: number;
  unit_price_kes: number;
  batch_number: string;
  expiry_date: string;
  storage_condition: string;
  status: 'in_stock' | 'low_stock' | 'out_of_stock' | 'critical' | 'expired' | 'quarantined';
  quarantine_reason?: string;
  quarantined_at?: string;
  quarantined_by?: string;
  quarantine_return_id?: string;
  serving_size?: string;
  dietary_flags?: string[];
  is_prescription_required?: boolean;
  purchase_cost_kes?: number;
  weighted_avg_cost_kes?: number;
  costing_method?: 'weighted_average' | 'batch_specific';
  supplier_id?: string;
  supplier_name?: string;
  supplier_lead_time_days?: number;
  branch_id?: string;
  branch_name?: string;
  storage_location?: string;
  max_stock_level?: number;
  received_at?: string;
  last_restocked_at?: string;
  is_opening_balance?: boolean;
  is_essential_or_emergency?: boolean;
  purchasing_restricted?: boolean;
  purchasing_restriction_reason?: string;
  capital_action_note?: string;
  last_counted_at?: string;
  name?: string;
  price?: number;
  form?: string;
  requires_prescription?: boolean;
  created_by?: string;
  created_by_name?: string;
  updated_by?: string;
  updated_by_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PosCartItem {
  inventory_id: string;
  brand_name: string;
  generic_name: string;
  dosage_form: string;
  strength: string;
  batch_number: string;
  expiry_date: string;
  unit_price_kes: number;
  quantity: number;
  discount_kes?: number;
  subtotal_kes: number;
  is_prescription_required?: boolean;
}

export interface PosSale {
  id: string;
  receipt_number: string;
  pharmacy_id: string;
  pharmacy_name?: string;
  branch_id?: string;
  branch_name?: string;
  cashier_id: string;
  cashier_name: string;
  customer_type: 'walk_in' | 'registered_patient';
  patient_id?: string;
  patient_name?: string;
  patient_phone?: string;
  items: PosCartItem[];
  subtotal_kes: number;
  discount_kes: number;
  tax_kes: number;
  total_kes: number;
  payment_method: 'mpesa' | 'cash' | 'card' | 'insurance';
  payment_status: 'completed' | 'pending' | 'failed';
  mpesa_reference?: string;
  mpesa_phone?: string;
  cash_tendered_kes?: number;
  change_returned_kes?: number;
  insurance_provider?: string;
  insurance_member_no?: string;
  notes?: string;
  is_reversed?: boolean;
  is_cancelled?: boolean;
  reversed_at?: string;
  reversed_by_id?: string;
  reversed_by_name?: string;
  reversal_reason?: string;
  returned_quantity_total?: number;
  created_at: string;
}

export type PosSalePayload = Omit<PosSale, 'id' | 'receipt_number' | 'created_at'> & {
  receipt_number?: string;
  created_at?: string;
};

export interface PrescriptionItem {
  medication_id: string;
  medicine_name: string;
  strength: string;
  dosage: string;
  frequency: string;
  duration_days: number;
  quantity_prescribed: number;
  instructions: string;
}

export interface Prescription {
  id: string;
  facility_id?: string;
  pharmacy_id: string;
  patient_id: string;
  patient_name: string;
  prescription_code: string;
  prescriber_name: string;
  prescriber_reg_no: string;
  status:
    | 'created'
    | 'pending_verification'
    | 'awaiting_payment'
    | 'awaiting_verification'
    | 'verified'
    | 'paid'
    | 'dispensed'
    | 'completed'
    | 'cancelled';
  items: PrescriptionItem[];
  mpesa_code?: string;
  mpesa_phone?: string;
  payment_method?: string;
  payment_status?: 'unpaid' | 'pending_verification' | 'verified' | 'amount_mismatch' | 'rejected' | 'paid';
  mpesa_verified_at?: string;
  total_amount?: number;
  verified_by_id?: string;
  verified_by_name?: string;
  verified_at?: string;
  verification_notes?: string;
  completed_by_id?: string;
  completed_by_name?: string;
  completed_at?: string;
  completion_notes?: string;
  created_at: string;
  created_by?: string;
  created_by_name?: string;
  updated_by?: string;
  updated_by_name?: string;
  updated_at?: string;
}

export interface DispensingRecord {
  id: string;
  pharmacy_id: string;
  prescription_id: string;
  patient_id: string;
  patient_name: string;
  dispensed_by_id: string;
  dispensed_by_name: string;
  medication_id: string;
  medicine_name: string;
  strength: string;
  form: string;
  quantity_prescribed: number;
  quantity_dispensed: number;
  batch_number: string;
  expiry_date: string;
  dispensing_date: string;
  next_refill_date: string;
  notes?: string;
  is_reversed?: boolean;
  reversed_at?: string;
}

export interface RenewalAlert {
  id: string;
  pharmacy_id: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  prescription_id: string;
  medicine_name: string;
  next_refill_date: string;
  days_remaining: number;
  status: 'upcoming' | 'due_today' | 'overdue' | 'renewed' | 'missed';
  automated_alert_queued: boolean;
  last_alert_sent_at?: string;
  alert_channel?: 'sms' | 'whatsapp';
  alert_delivery_status?: 'queued' | 'sent' | 'delivered' | 'failed';
  adherence_score: number;
}

export interface CommunicationEvent {
  id: string;
  pharmacy_id: string;
  patient_id: string;
  patient_name?: string;
  sponsor_id?: string;
  staff_id: string;
  staff_name: string;
  channel: 'sms' | 'whatsapp' | 'voice' | 'otp' | 'two_way';
  direction: 'outbound' | 'inbound';
  event_type: 'refill_reminder' | 'vitals_due' | 'adherence_check' | 'delivery_update' | 'call_log' | 'patient_inquiry' | 'otp_verification' | 'campaign' | 'health_education' | 'transactional';
  provider: 'rp_digital' | 'mobile_sasa' | 'cellcom' | string;
  provider_id?: ProviderId;
  provider_name?: string;
  bouquet?: CommunicationBouquet;
  provider_message_id: string;
  tracking_id?: string;
  recipient: string;
  message_content: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed' | 'rejected' | 'read' | 'opted_out' | CommunicationStatus;
  timestamp: string;
  scheduled_at?: string;
  sent_at?: string;
  delivered_at?: string;
  read_at?: string;
  failed_at?: string;
  failure_reason?: string;
  call_duration_seconds?: number;
  recording_ref?: string;
  cost?: number;
  currency?: string;
  attempts_count?: number;
  is_fallback?: boolean;
}

export interface Sponsor {
  id: string;
  pharmacy_id: string;
  name: string;
  type: 'employer' | 'diaspora_relative' | 'family' | 'corporate' | 'foundation' | 'self_paying' | 'insurance';
  contact_person: string;
  phone: string;
  email: string;
  relationship_to_patient?: string; // e.g. "Employer HR Wellness", "Son in USA", "Family Trustee"
  payment_method?: 'mpesa_paybill' | 'mpesa_till' | 'bank_transfer' | 'credit_card' | 'corporate_invoice';
  billing_cycle?: 'monthly' | 'quarterly' | 'annual' | 'per_refill';
  policy_number: string;
  coverage_limit_kes: number;
  balance_remaining_kes?: number;
  status: 'active' | 'inactive';
  // CRITICAL RULE: A sponsor must not automatically see the patient's clinical information simply because they pay!
  clinical_access_allowed: boolean; // default: false (Strict privacy enforcement)
  allowed_data_scope: ('billing' | 'invoices' | 'receipts' | 'delivery_confirmation' | 'balance')[];
  notes?: string;
}

export type PayerType = 'sha_public' | 'private_insurance' | 'employer_self_funded' | 'micro_insurance';

export interface Payer {
  id: string;
  pharmacy_id: string;
  name: string; // e.g. "Social Health Authority (SHA)", "Jubilee Health Insurance", "Britam Health"
  scheme_code: string; // e.g. "SHA-NAT-01", "JUB-MED-CORP", "AAR-EXEC-02"
  type: PayerType;
  contact_person: string;
  phone: string;
  email: string;
  policy_number: string;
  coverage_limit_kes: number;
  copay_percentage: number; // e.g. 0%, 10%, 20%
  preauth_required: boolean;
  claims_portal_url?: string;
  status: 'active' | 'inactive';
  clinical_access_level: 'preauth_justification_only' | 'none';
}

export type CaregiverRelationship =
  | 'spouse'
  | 'child'
  | 'parent'
  | 'sibling'
  | 'home_nurse'
  | 'community_health_worker'
  | 'guardian'
  | 'other';

export interface Caregiver {
  id: string;
  patient_id: string;
  patient_name?: string;
  name: string; // e.g. "Mary Wambui Kimani (Spouse)"
  relationship: CaregiverRelationship;
  phone: string;
  email?: string;
  address?: string;
  is_primary: boolean;
  can_receive_deliveries: boolean; // Authorized to physically receive medication at home
  can_view_adherence_schedule: boolean; // Allowed to see dosage timetable and refill alerts
  can_log_vitals: boolean; // Allowed to submit BP/glucose on patient's behalf
  can_view_clinical_records: boolean; // Strictly requires explicit patient consent
  preferred_language?: 'swahili' | 'english';
  notification_channels: ('sms' | 'whatsapp' | 'phone_call')[];
  status: 'active' | 'inactive';
}

export interface PatientCareCircle {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_number: string;
  sponsor: Sponsor;
  payer: Payer;
  caregiver: Caregiver;
  permissions: {
    sponsor_can_view_clinical: boolean; // strictly FALSE
    sponsor_can_view_billing: boolean;  // TRUE
    payer_can_view_preauth: boolean;    // TRUE
    payer_can_view_clinical_notes: boolean; // FALSE
    caregiver_can_view_timetable: boolean; // TRUE
    caregiver_can_receive_delivery: boolean; // TRUE
    caregiver_can_view_clinical_records: boolean; // FALSE unless explicit consent on file
  };
  notes?: string;
  created_at: string;
}

export interface CourierPartner {
  id: string;
  pharmacy_id: string;
  name: string;
  courier_type: 'in_house_rider' | 'third_party_logistics' | 'pharmacy_assistant';
  phone: string;
  email?: string;
  vehicle_type?: 'motorcycle' | 'bicycle' | 'van' | 'car' | 'foot';
  vehicle_plate?: string;
  national_id?: string;
  coverage_zones?: string[];
  assigned_branch_id?: string;
  assigned_branch_name?: string;
  status: 'active' | 'suspended' | 'inactive';
  suspension_reason?: string;
  suspended_at?: string;
  total_deliveries?: number;
  notes?: string;
  created_at: string;
  updated_at?: string;
}

export interface DeliveryTask {
  id: string;
  task_code?: string; // e.g. '#AC-10482'
  pharmacy_id: string;
  patient_id: string;
  patient_name: string;
  patient_number?: string;
  prescription_id?: string;
  medication_summary?: string;
  item_count?: number; // e.g. 2 medicines
  supply_days?: number; // e.g. 30-day supply
  delivery_window?: string; // e.g. 'After 10:00 AM'
  recipient_name: string;
  delivery_address: string;
  contact_phone?: string;
  masked_contact_phone?: string;
  generic_package_ref?: string;
  pod_requirement?: string;
  sanitized_for_courier?: boolean;
  assigned_to_id: string;
  assigned_to_name: string;
  assigned_courier_name?: string;
  courier_vehicle_plate?: string;
  customer_id?: string;
  order_id?: string;
  courier_id?: string;
  courier_name?: string;
  courier_phone?: string;
  task_type?: 'delivery' | 'reminder' | 'vitals' | 'followup';
  priority?: 'urgent' | 'high' | 'normal' | 'low';
  is_overdue?: boolean;
  escalated?: boolean;
  escalation_reason?: string;
  due_time?: string; // e.g. '10:00'
  status:
    | 'pending'
    | 'scheduled'
    | 'due'
    | 'assigned'
    | 'offered_to_courier'
    | 'accepted'
    | 'arrived_at_pickup'
    | 'picked_up'
    | 'pickup_verified'
    | 'dispatched'
    | 'out_for_delivery'
    | 'arrived_at_customer'
    | 'delivered'
    | 'completed'
    | 'rejected'
    | 'expired'
    | 'failed'
    | 'cancelled'
    | 'return_to_pharmacy';
  scheduled_date: string;
  assigned_at?: string;
  delivered_at?: string;
  delivery_notes?: string;
  doorstep_instructions?: string;
  scheduled_by_id?: string;
  scheduled_by_name?: string;
  scheduled_by_role?: string;
  delivery_fee_kes?: number;
  courier_fee_kes?: number;
  fleet_commission_kes?: number;
  cold_chain_required?: boolean;
  tamper_seal_number?: string;
  fleet_partner_id?: string;
  fleet_partner_name?: string;
  pharmacy_name?: string;
  pharmacy_code?: string;
  pharmacy_branch_name?: string;
  pharmacy_phone?: string;
  pharmacy_address?: string;
  order_number?: string;
  ticket_number?: string;
  order_type?: 'otc' | 'prescription' | 'manual';
  order_items?: Array<{
    name: string;
    strength?: string;
    dosage_form?: string;
    quantity: number;
    unit_price_kes?: number;
    total_kes?: number;
  }>;
  estimated_distance_km?: number;
  pickup_code?: string; // 4-digit verification code given by pharmacist upon handover
  pickup_code_generated_at?: string;
  pickup_code_generated_by?: string;
  pickup_code_verified_at?: string;
  pickup_code_verified_by?: string;
  delivery_otp?: string; // 6-digit verification OTP given by customer upon doorstep arrival
  delivery_otp_generated_at?: string;
  delivery_otp_generated_by?: string;
  otp_verified?: boolean;
  accepted_at?: string;
  arrived_at_pickup_at?: string;
  picked_up_at?: string;
  arrived_at_customer_at?: string;
  pod_completed_at?: string;
  rejection_reason?: string;
  rejection_history?: Array<{
    courier_id: string;
    courier_name: string;
    reason: string;
    rejected_at: string;
  }>;
  customer_rating?: number;
  customer_feedback?: string;
  rated_at?: string;
  exception_status?: string;
  exception_notes?: string;
  offer_expires_at?: string;
}

export interface AuditLog {
  id: string;
  pharmacy_id: string;
  pharmacy_name?: string;
  user_id: string;
  user_name: string;
  user_role: Role;
  event:
    | 'LOGIN'
    | 'LOGOUT'
    | 'FAILED_LOGIN'
    | 'PATIENT_VIEWED'
    | 'PATIENT_CREATED'
    | 'PATIENT_EDITED'
    | 'PATIENT_REASSIGNED_CLINICIAN'
    | 'PATIENT_REASSIGNED_ASSISTANT'
    | 'DIAGNOSIS_CHANGED'
    | 'MEDICATION_CHANGED'
    | 'PRESCRIPTION_VERIFIED'
    | 'PRESCRIPTION_SUBMITTED'
    | 'PRESCRIPTION_COMPLETED'
    | 'CLINICAL_NOTE_ADDED'
    | 'FOLLOW_UP_SCHEDULED'
    | 'DISPENSED'
    | 'VITAL_ADDED'
    | 'COMMUNICATION_SENT'
    | 'BREAK_GLASS'
    | 'IDOR_ATTEMPT_BLOCKED'
    | 'DATA_EXPORT'
    | 'DATA_EXPORT_PRIVILEGED'
    | 'SUPPORT_MODE_SESSION_STARTED'
    | 'SUPPORT_MODE_SESSION_TERMINATED'
    | 'ACTION_REQUIRED_RESOLVED'
    | 'GO_LIVE_APPROVED'
    | 'PHARMACY_LOGO_UPDATED'
    | 'USER_CREDENTIALS_CREATED'
    | 'USER_PASSWORD_RESET'
    | 'USER_STATUS_UPDATED'
    | 'SECURITY_ALERT_DISMISSED'
    | 'TENANT_ONBOARDED'
    | 'PATIENT_DATA_EXPORTED'
    | 'SUPPORT_MODE_INITIATED'
    | 'SUPPORT_MODE_TERMINATED'
    | 'SETTINGS_UPDATED'
    | 'PROVIDER_CONFIGURED'
    | 'CONSENT_GRANTED'
    | 'DATA_ISOLATION_VERIFIED'
    | 'ACCESS_BLOCKED'
    | 'USER_LOGIN_SUCCESS'
    | 'USER_PROFILE_UPDATED'
    | 'DATA_BACKUP_CREATED'
    | 'DEMO_DATA_RESET'
    | 'PROVIDER_FALLBACK'
    | 'INVOICE_GENERATED'
    | 'PAYMENT_RECEIVED'
    | 'INVENTORY_RESTOCKED'
    | 'COMMUNICATION_TRIGGERED'
    | 'COURIER_REGISTERED'
    | 'COURIER_UPDATED'
    | 'COURIER_SUSPENDED'
    | 'COURIER_ACTIVATED'
    | 'COURIER_DELETED'
    | 'USER_CREATED'
    | 'PRESCRIPTION_DISPENSED'
    | 'SECURITY_INCIDENT'
    | 'LEGAL_POLICY_DRAFT_SAVED'
    | 'LEGAL_POLICY_PUBLISHED'
    | 'LEGAL_POLICY_ARCHIVED'
    | 'COMPLIANCE_SETTINGS_UPDATED'
    | 'CONSENT_WITHDRAWN'
    | 'PHARMACY_COMPLIANCE_UPDATED'
    | 'PHARMACY_COMPLIANCE_VERIFIED'
    | 'PHARMACY_COMPLIANCE_SUSPENDED'
    | 'RETURN_REQUEST_SUBMITTED'
    | 'RETURN_REQUEST_UPDATED'
    | 'MEDICINE_BATCH_QUARANTINED'
    | 'MEDICINE_BATCH_RELEASED'
    | 'REFUND_INITIATED'
    | 'REFUND_COMPLETED'
    | 'REFUND_REJECTED'
    | 'DELIVERY_INCIDENT_REPORTED'
    | 'DELIVERY_INCIDENT_RESOLVED'
    | 'PRIVACY_REQUEST_SUBMITTED'
    | 'PRIVACY_REQUEST_UPDATED'
    | 'STOCKTAKE_INITIATED'
    | 'STOCKTAKE_SUBMITTED'
    | 'STOCKTAKE_APPROVED'
    | 'STOCKTAKE_REJECTED'
    | 'STOCK_COST_UPDATED'
    | 'STOCK_CAPITAL_ACTION'
    | 'POS_SALE_REVERSED'
    | 'EXPIRED_BATCH_BLOCKED'
    | 'PURCHASE_ORDER_CREATED'
    | 'PURCHASE_ORDER_RECEIVED'
    | 'SECURITY_SETTING_CHANGED'
    | 'CONSULTATION_AUDIO_TRANSCRIBED'
    | 'CONSULTATION_SUMMARY_REGENERATED'
    | 'CONSULTATION_NOTE_REVIEWED_AND_SAVED'
    | 'CROSS_PROFESSIONAL_HISTORY_VIEWED'
    | 'CUSTOMER_REGISTERED'
    | 'LEGAL_POLICY_TRANSITION'
    | 'RESPONSIBILITY_MATRIX_UPDATED'
    | 'MINOR_CONSENT_REVIEWED'
    | 'PATIENT_DATA_EXPORT_JSON'
    | 'PATIENT_DATA_EXPORT_PDF'
    | 'RETENTION_RULE_UPDATED'
    | 'DATA_BREACH_REPORTED'
    | 'DATA_BREACH_CONTAINMENT_UPDATED'
    | 'DATA_BREACH_ODPC_NOTIFIED'
    | 'DATA_BREACH_PATIENTS_NOTIFIED'
    | 'LEGAL_DECISION_UPDATED'
    | 'PROVIDER_DPA_ACCEPTED'
    | 'PROVIDER_DPA_UPDATED'
    | 'ACCOUNT_CLOSED_BY_DATA_SUBJECT'
    | 'LEGAL_HOLD_PLACED'
    | 'LEGAL_HOLD_RELEASED'
    | 'RECORD_DELETED_WITH_CERT'
    | 'PATIENT_CONSENT_PREFERENCES_UPDATED'
    | 'DATA_DELETION_CERTIFIED'
    | 'SUB_PROCESSOR_REGISTER_UPDATED'
    | 'PROVIDER_DPA_STATUS_UPDATED';
  severity: 'info' | 'warning' | 'high' | 'critical' | 'low' | 'medium';
  details: string;
  timestamp: string;
  ip_address: string;
}

export interface MonthlyPrescriptionTrend {
  month: string;
  total_prescriptions: number;
  verified_count: number;
  dispensed_count: number;
  pending_count: number;
  refill_count: number;
  pharmacy_breakdown: Record<string, number>;
}

export interface PatientGrowthTrend {
  month: string;
  total_active_patients: number;
  new_enrollments: number;
  churned_or_inactive: number;
  adherent_patients: number;
}

export interface PharmacyPerformanceSummary {
  id: string;
  code: string;
  name: string;
  county: string;
  status: 'active' | 'suspended';
  active_patients: number;
  monthly_prescriptions: number;
  verification_rate: number;
  adherence_score: number;
  growth_rate_mom: number;
  avg_fulfillment_hours: number;
  primary_condition: string;
}

export interface CategoryDistribution {
  category: string;
  prescriptions_count: number;
  percentage: number;
  color: string;
}

export interface CountyDistribution {
  county: string;
  patient_count: number;
  pharmacy_count: number;
}

export interface AdherenceCohort {
  cohort: string;
  count: number;
  percentage: number;
  color: string;
  description: string;
}

export interface PerformanceMetricsData {
  timeframe: string;
  summary: {
    total_network_patients: number;
    patient_growth_mom: number;
    total_prescriptions: number;
    prescription_growth_mom: number;
    network_verification_rate: number;
    average_adherence_rate: number;
    digital_refill_conversion_rate: number;
    total_tenants: number;
    active_tenants: number;
  };
  prescription_trends: MonthlyPrescriptionTrend[];
  patient_growth: PatientGrowthTrend[];
  pharmacy_comparisons: PharmacyPerformanceSummary[];
  category_distribution: CategoryDistribution[];
  county_distribution: CountyDistribution[];
  adherence_cohorts: AdherenceCohort[];
}

// ==========================================
// PRODUCTION-GRADE PLATFORM COMMAND CENTRE TYPES
// ==========================================

export interface EvidenceRecord {
  evidence_id: string;
  title: string;
  document_type: string;
  reference_number: string;
  verified_by: string;
  verification_date: string;
  valid_until: string;
  status: 'verified' | 'provisional' | 'expired' | 'under_review' | 'missing';
  file_url?: string;
  sha256_hash?: string;
}

export interface RegulatoryPostureControl {
  id: string;
  domain: 'odpc_registration' | 'dpia' | 'dha_certification' | 'security_assessment' | 'consent_controls' | 'audit_controls' | 'data_retention';
  title: string;
  standard: string;
  status: 'COMPLIANT' | 'IN_PROGRESS' | 'PARTIAL' | 'ACTION_REQUIRED' | 'NON_COMPLIANT';
  evidence?: EvidenceRecord;
  last_audited: string;
  notes: string;
}

export interface ActionRequiredItem {
  id: string;
  title: string;
  category: 'onboarding' | 'license' | 'security' | 'mfa' | 'communication' | 'integration' | 'governance';
  severity: 'critical' | 'high' | 'medium' | 'low';
  tenant_id?: string;
  tenant_name?: string;
  owner_role: string;
  owner_name: string;
  due_date: string;
  description: string;
  impact: string;
  status: 'unresolved' | 'in_progress' | 'resolved';
  resolved_at?: string;
  resolved_by?: string;
  resolution_notes?: string;
}

export interface OnboardingStageRequirement {
  id: string;
  label: string;
  satisfied: boolean;
  evidence_required: boolean;
  evidence_ref?: string;
}

export interface OnboardingStage {
  stage_number: number;
  name: string;
  description: string;
  status: 'completed' | 'in_progress' | 'pending' | 'blocked';
  completed_at?: string;
  completed_by?: string;
  requirements: OnboardingStageRequirement[];
  gate_keeper_approval?: {
    approved: boolean;
    approver_name?: string;
    approved_at?: string;
    signature_hash?: string;
  };
}

export interface SupportModeSession {
  id: string;
  superadmin_id: string;
  superadmin_name: string;
  target_tenant_id: string;
  target_tenant_name: string;
  reason: string;
  ticket_reference: string;
  duration_minutes: number;
  started_at: string;
  expires_at: string;
  is_active: boolean;
  audit_log_id: string;
  actions_performed_count: number;
}

export interface IntegrationHealthMetric {
  id: string;
  service_name: string;
  channel: 'voice_did' | 'sms_gateway' | 'whatsapp_cloud' | 'mpesa_daraja' | 'cdss_engine' | 'dha_kdod';
  provider: string;
  status: 'operational' | 'degraded' | 'failing' | 'maintenance';
  uptime_24h: number;
  avg_latency_ms: number;
  requests_count: number;
  failure_rate_percent: number;
  failed_webhooks_count: number;
  pending_retries: number;
  last_success_timestamp: string;
  last_error_message?: string;
}

export interface DataFlowMapItem {
  id: string;
  data_category: string;
  source_system: string;
  destination_system: string;
  direction: 'inbound' | 'outbound' | 'bidirectional';
  purpose: string;
  legal_basis_odpc: string;
  consent_requirement: 'explicit_opt_in' | 'vital_interests' | 'legal_obligation' | 'contractual';
  encryption_in_transit: string;
  encryption_at_rest: string;
  cross_border_transfer: boolean;
  integration_status: 'active' | 'sandboxed' | 'planned';
}

export interface DataSubjectRequest {
  id: string;
  patient_id: string;
  patient_name: string;
  tenant_id: string;
  tenant_name: string;
  request_type: 'access' | 'rectification' | 'objection' | 'portability' | 'erasure_anonymisation';
  submitted_at: string;
  due_date: string;
  status: 'pending_verification' | 'in_review' | 'fulfilled' | 'rejected_statutory';
  statutory_exemption_reason?: string;
  fulfilled_at?: string;
  fulfilled_by?: string;
  evidence_hash?: string;
}

export interface PrivilegedExportLog {
  id: string;
  requested_by_id: string;
  requested_by_name: string;
  tenant_id: string;
  tenant_name: string;
  purpose_justification: string;
  record_count: number;
  format: 'json' | 'csv' | 'fhir_json';
  anonymised: boolean;
  export_timestamp: string;
  signature_hash: string;
}

export interface AccessReviewUser {
  id: string;
  tenant_id: string;
  tenant_name: string;
  name: string;
  email: string;
  role: Role;
  mfa_enabled: boolean;
  last_login: string;
  days_inactive: number;
  is_dormant: boolean;
  has_excessive_permissions: boolean;
  risk_flags: string[];
}

// ==========================================
// RP DIGITAL CLOUD TELEPHONY INTEGRATION TYPES
// ==========================================

export type CallDirection = 'outbound' | 'inbound';
export type TelephonyCallStatus =
  | 'INITIATED'
  | 'RINGING'
  | 'ANSWER'
  | 'BUSY'
  | 'ABANDONMENT'
  | 'CANCELLATION'
  | 'FAILED'
  | 'COMPLETED'
  | 'NO_ANSWER';

export interface PharmacyTelephonyConfig {
  id: string;
  pharmacy_id: string;
  provider_id: ProviderId; // 'RP_DIGITAL'
  enabled: boolean;
  authcode: string; // Account authentication key
  deskphone: string; // Assigned DID or deskphone, e.g. "+254207900000"
  click_to_call_endpoint: string;
  survey_broadcast_endpoint: string;
  live_call_endpoint: string;
  call_list_endpoint: string;
  browser_phone_base_url: string;
  webhook_secret: string;
  firewall_ip_status: 'CONFIRMED' | 'UNCONFIRMED' | 'PENDING';
  outbound_ip_checklist: string[];
  default_wait_time: number; // e.g. 30 sec
  default_call_limit: number; // e.g. 1800 sec
  survey_base_loc: string; // Public HTTPS base url for WAV prompts
  default_survey_welcome_prompt: string;
  maximum_retries: number; // default 2
  retry_interval_minutes: number; // default 15
  status: 'active' | 'inactive' | 'degraded' | 'not_configured';
  recording_allowlist_domains: string[];
  last_sync_at?: string;
  last_webhook_at?: string;
  last_error?: string;
  created_at: string;
  updated_at: string;
}

export interface TelephonyCallRecord {
  id: string;
  pharmacy_id: string;
  uid: string; // Application generated call id
  call_sid?: string; // Provider Call SID from webhook or call_list
  direction: CallDirection;
  calling_party_a: string; // Agent / Pharmacist phone
  calling_party_b: string; // Patient / Customer phone (normalized)
  deskphone: string; // DID
  source_number?: string;
  destination_number?: string;
  dial_whom_number?: string;
  patient_id?: string;
  patient_name?: string;
  staff_id?: string;
  staff_name?: string;
  status: TelephonyCallStatus;
  start_time: string; // UTC ISO
  end_time?: string; // UTC ISO
  duration_seconds: number;
  coins?: number; // Provider reported cost/coins
  recording_url?: string;
  recording_authorized: boolean;
  follow_up_notes?: string;
  follow_up_action?: string;
  follow_up_by?: string;
  follow_up_at?: string;
  campaign_id?: string;
  created_at: string;
  updated_at: string;
}

export type VoiceCampaignType =
  | 'refill_reminder'
  | 'collection_notice'
  | 'appointment_reminder'
  | 'wellness_followup';

export interface VoiceCampaign {
  id: string;
  pharmacy_id: string;
  name: string;
  campaign_type: VoiceCampaignType;
  status: 'draft' | 'scheduled' | 'running' | 'completed' | 'paused' | 'failed';
  voice_prompt_id: string;
  voice_prompt_name: string;
  welcome_prompt_file: string; // .wav filename
  maximum_retries: number; // max 2
  retry_interval_minutes: number;
  deskphone: string;
  created_by_user_id: string;
  created_by_user_name: string;
  consent_verified: boolean;
  recipients_count: number;
  submitted_count: number;
  answered_count: number;
  unanswered_count: number;
  failed_count: number;
  retried_count: number;
  scheduled_at?: string;
  launched_at?: string;
  completed_at?: string;
  created_at: string;
}

export interface VoiceCampaignRecipient {
  id: string;
  campaign_id: string;
  pharmacy_id: string;
  patient_id: string;
  patient_name: string;
  phone: string;
  status: 'pending' | 'queued' | 'calling' | 'answered' | 'unanswered' | 'failed';
  retry_count: number;
  call_record_id?: string;
  last_attempt_at?: string;
  outcome_notes?: string;
}

export interface VoicePrompt {
  id: string;
  pharmacy_id: string; // 'klinik_platform' for platform-wide or specific pharmacy
  title: string;
  category: VoiceCampaignType;
  filename: string; // .wav
  audio_url: string; // Public HTTPS URL
  duration_seconds: number;
  format_specs: {
    channels: 'mono';
    bit_depth: 16;
    sample_rate_hz: 8000;
    format: 'WAV';
  };
  is_approved: boolean;
  transcript: string;
  created_at: string;
}

export interface TelephonyWebhookEvent {
  id: string;
  event_id: string; // unique hash/id for deduplication
  pharmacy_id: string;
  call_sid?: string;
  source_number?: string;
  destination_number?: string;
  status?: string;
  call_duration?: number;
  recording_url?: string;
  raw_payload: Record<string, any>;
  processed: boolean;
  verification_status: 'VERIFIED' | 'UNVERIFIED_PENDING_PROVIDER_SPEC' | 'INVALID_SIGNATURE';
  created_at: string;
}

export interface TelephonyDashboardStats {
  total_calls: number;
  answered_calls: number;
  missed_calls: number;
  failed_calls: number;
  total_duration_seconds: number;
  avg_duration_seconds: number;
  outbound_calls: number;
  inbound_calls: number;
  live_calls_count: number;
  provider_balance_coins?: number;
  provider_status: 'CONNECTED' | 'AWAITING_PROVIDER_SETUP' | 'ERROR' | 'NOT_CONFIGURED';
}

export interface ClickToCallPayload {
  patient_id?: string;
  patient_phone: string;
  agent_phone: string;
  deskphone?: string;
  call_limit_seconds?: number;
  wait_time_seconds?: number;
  notes?: string;
}

export interface BrowserDialerLaunchResponse {
  launch_url: string;
  direct_url: string;
  patient_id?: string;
  patient_name: string;
  normalized_phone: string;
  deskphone: string;
  timestamp: string;
}

// ==========================================
// SASAPAY PAYMENT GATEWAY & INVOICING TYPES
// ==========================================

export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID';

export type PaymentTransactionStatus =
  | 'CREATED'
  | 'PENDING'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED'
  | 'UNKNOWN'
  | 'REQUIRES_REVIEW';

export type SasaPayChannelCode = '63902' | '63903' | '0' | '63907';

export interface InvoiceItem {
  id: string;
  inventory_id?: string;
  description: string;
  quantity: number;
  unit_price_kes: number;
  tax_rate?: number; // e.g. 0.16 for 16% VAT
  discount_kes?: number;
  total_kes: number;
}

export interface PharmacyInvoice {
  id: string;
  pharmacy_id: string;
  pharmacy_name?: string;
  invoice_number: string;
  customer_id?: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  prescription_id?: string;
  items: InvoiceItem[];
  subtotal_kes: number;
  tax_kes: number;
  discount_kes: number;
  total_kes: number;
  amount_paid_kes: number;
  balance_due_kes: number;
  currency: string; // 'KES'
  status: InvoiceStatus;
  due_date: string;
  notes?: string;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  paid_at?: string;
}

export interface SasaPayConfig {
  id: string;
  pharmacy_tenant_id?: string;
  provider_name: 'SASAPAY';
  environment: 'SANDBOX' | 'PRODUCTION';
  client_id: string;
  client_secret?: string;
  merchant_code: string;
  collection_channel: SasaPayChannelCode;
  callback_url: string;
  api_base_url: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface PaymentTransaction {
  id: string;
  pharmacy_tenant_id: string;
  facility_id?: string;
  invoice_id: string;
  invoice_number?: string;
  customer_id?: string;
  customer_name?: string;
  customer_phone?: string;
  provider_name: 'SASAPAY' | 'M-Pesa' | string;
  merchant_transaction_reference: string;
  merchant_reference?: string;
  provider_checkout_request_id?: string;
  provider_transaction_code?: string;
  provider_transaction_id?: string;
  source_type?: string;
  source_id?: string;
  gross_amount_cents?: number;
  amount: number;
  amount_requested?: number;
  amount_paid?: number;
  shortfall?: number;
  reconciliation_status?: 'MATCHED' | 'UNDERPAID' | 'OVERPAID' | 'PENDING';
  currency: string;
  payment_channel: SasaPayChannelCode | 'manual_mpesa' | string;
  payment_status:
    | PaymentTransactionStatus
    | 'pending_verification'
    | 'verified'
    | 'rejected'
    | 'amount_mismatch'
    | 'underpaid'
    | 'paid';
  payment_provider?: string;
  paybill_number?: string;
  paybill_account?: string;
  provider_response_code?: string;
  provider_message?: string;
  customer_mobile?: string;
  created_at: string;
  updated_at: string;
  verified_at?: string;
  raw_response?: any;
  raw_payload?: any;
}

export interface CallbackProcessingRecord {
  id: string;
  provider_name: 'SASAPAY';
  provider_event_identifier?: string;
  related_payment_id?: string;
  merchant_transaction_reference?: string;
  processing_status: 'PROCESSED' | 'FAILED' | 'DUPLICATE_IGNORED' | 'SIGNATURE_INVALID' | 'UNMATCHED';
  received_at: string;
  processed_at: string;
  sanitized_error_code?: string;
  http_status_returned: number;
}

export interface ReconciliationException {
  id: string;
  pharmacy_tenant_id?: string;
  transaction_id?: string;
  merchant_reference?: string;
  sasapay_transaction_code?: string;
  invoice_id?: string;
  exception_type:
    | 'UNMATCHED_PAYMENT'
    | 'AMOUNT_MISMATCH'
    | 'PENDING_TIMEOUT'
    | 'DUPLICATE_CALLBACK'
    | 'UNVERIFIED_INVOICE_PAID'
    | 'STATUS_DISCREPANCY';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  amount_expected?: number;
  amount_received?: number;
  amount_requested?: number;
  amount_paid?: number;
  shortfall?: number;
  details: string;
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'IGNORED';
  created_at: string;
  resolved_at?: string;
  resolved_by?: string;
  resolution_notes?: string;
}

export interface ReconciliationSummary {
  total_invoiced_kes: number;
  total_collected_kes: number;
  pending_amount_kes: number;
  successful_transactions_count: number;
  pending_transactions_count: number;
  failed_transactions_count: number;
  exceptions_count: number;
  channel_breakdown: Record<string, { count: number; total_kes: number }>;
  last_reconciled_at: string;
}

// ==========================================
// REPORTS & ANALYTICS MODULE TYPES
// ==========================================

export type ReportDatePeriod =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'quarter'
  | 'year'
  | 'custom';

export type OperatingExpenseCategory =
  | 'rent'
  | 'utilities'
  | 'salaries'
  | 'packaging'
  | 'maintenance'
  | 'marketing'
  | 'licenses'
  | 'other';

export interface OperatingExpense {
  id: string;
  pharmacy_id: string;
  category: OperatingExpenseCategory;
  description: string;
  amount_kes: number;
  date: string;
  recorded_by_id: string;
  recorded_by_name: string;
  reference_receipt_no?: string;
  created_at: string;
}

export type ScheduledReportType =
  | 'daily_sales'
  | 'weekly_performance'
  | 'monthly_financial'
  | 'weekly_stock'
  | 'expiry_alert'
  | 'monthly_staff';

export interface ScheduledReportConfig {
  id: string;
  pharmacy_id: string;
  report_type: ScheduledReportType;
  title: string;
  frequency: 'daily' | 'weekly' | 'monthly';
  delivery_channel: 'in_app' | 'email' | 'download';
  is_enabled: boolean;
  recipients: string[];
  last_generated_at?: string;
  next_run_date?: string;
}

export interface KpiMetricWithDelta {
  current: number;
  previous: number;
  delta_percentage: number;
  trend: 'up' | 'down' | 'neutral';
  is_positive: boolean;
  formatted_current: string;
  formatted_previous: string;
  subtitle?: string;
}

export interface SalesByProductItem {
  inventory_id: string;
  product_name: string;
  category: string;
  quantity_sold: number;
  unit_price_kes: number;
  total_revenue_kes: number;
  total_discount_kes: number;
  net_revenue_kes: number;
  transaction_count: number;
}

export interface SalesByCategoryItem {
  category: string;
  quantity_sold: number;
  revenue_kes: number;
  percentage: number;
}

export interface SalesByStaffItem {
  staff_id: string;
  staff_name: string;
  role: string;
  transaction_count: number;
  total_sales_kes: number;
  dispensed_prescriptions_count: number;
  avg_basket_kes: number;
}

export interface SalesByPaymentMethodItem {
  payment_method: string;
  display_name: string;
  transaction_count: number;
  total_kes: number;
  percentage: number;
}

export interface DailySalesTrendPoint {
  date: string;
  formatted_date: string;
  sales_kes: number;
  cogs_kes: number;
  gross_profit_kes: number;
  transactions_count: number;
}

export interface InventoryValuationSummary {
  total_sku_count: number;
  total_stock_units: number;
  total_valuation_retail_kes: number;
  total_valuation_cost_kes: number;
  potential_gross_margin_kes: number;
  low_stock_count: number;
  out_of_stock_count: number;
  expiring_30_days_count: number;
  expiring_60_days_count: number;
  expiring_90_days_count: number;
  expired_count: number;
  damaged_adjusted_count: number;
}

export interface ReportsAnalyticsData {
  period: ReportDatePeriod;
  period_label: string;
  start_date: string;
  end_date: string;
  comparison_start_date: string;
  comparison_end_date: string;
  pharmacy_id: string;
  pharmacy_name: string;
  branch_id?: string;
  kpis: {
    total_sales: KpiMetricWithDelta;
    total_purchases: KpiMetricWithDelta;
    gross_profit: KpiMetricWithDelta;
    total_operating_expenses: KpiMetricWithDelta;
    net_profit: KpiMetricWithDelta;
    transactions_count: KpiMetricWithDelta;
    total_patients: KpiMetricWithDelta;
    low_stock_items: KpiMetricWithDelta;
    expiring_medicines: KpiMetricWithDelta;
    out_of_stock_medicines: KpiMetricWithDelta;
    gross_margin_percentage: number;
    net_margin_percentage: number | null;
    has_expense_records: boolean;
  };
  sales_trends: DailySalesTrendPoint[];
  sales_by_category: SalesByCategoryItem[];
  sales_by_payment_method: SalesByPaymentMethodItem[];
  sales_by_staff: SalesByStaffItem[];
  top_selling_products: SalesByProductItem[];
  slow_moving_products: SalesByProductItem[];
  cancelled_or_refunded: {
    count: number;
    total_kes: number;
    records: Array<{
      id: string;
      receipt_number: string;
      reason?: string;
      amount_kes: number;
      created_at: string;
      cashier_name: string;
    }>;
  };
  inventory_valuation: InventoryValuationSummary;
  prescriptions_summary: {
    total_prescriptions: number;
    verified_prescriptions: number;
    dispensed_prescriptions: number;
    pending_prescriptions: number;
    fulfilment_rate_pct: number;
    dispensing_by_pharmacist: Array<{
      pharmacist_id: string;
      pharmacist_name: string;
      dispense_count: number;
      quantity_dispensed: number;
    }>;
    dispensing_by_medicine: Array<{
      medicine_name: string;
      dispense_count: number;
      total_quantity: number;
    }>;
  };
  patients_summary: {
    total_active_patients: number;
    new_registrations_period: number;
    returning_patients_period: number;
    chronic_adherence_rate_pct: number;
    refills_adherent: number;
    refills_due: number;
    refills_overdue: number;
    condition_breakdown: Array<{
      condition: string;
      count: number;
      percentage: number;
    }>;
  };
  communications_summary: {
    total_sms_sent: number;
    total_whatsapp_sent: number;
    total_voice_calls: number;
    delivered_count: number;
    failed_count: number;
    success_rate_pct: number;
    total_telecom_cost_kes: number;
    refill_reminders_count: number;
    provider_breakdown: Array<{
      provider_name: string;
      channel: string;
      count: number;
      cost_kes: number;
    }>;
  };
  recent_sales_ledger: PosSale[];
}

// ==========================================
// CUSTOMER / PATIENT PORTAL INTERFACES
// ==========================================

export interface CustomerProfile {
  id: string; // e.g. CUST-2026-XXXX
  user_id: string;
  name: string;
  full_name?: string;
  customer_id?: string;
  phone: string;
  email: string;
  dob: string;
  gender: 'Female' | 'Male' | 'Other' | 'Prefer not to say' | 'female' | 'male' | 'other';
  national_id?: string;
  county: string;
  town_estate: string;
  town?: string;
  address?: string;
  physical_address?: string;
  emergency_contact: {
    name: string;
    phone: string;
    relationship: string;
  };
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  allergies: string[];
  existing_conditions: string[];
  chronic_conditions: string[];
  current_medications: string[];
  medical_history: string;
  preferred_pharmacy_id?: string;
  preferred_pharmacy_name?: string;
  insurance_provider?: string;
  insurance_number?: string;
  sha_number?: string;
  insurance?: {
    insurer: string;
    policy_number: string;
    sha_membership_number?: string;
  };
  account_status?: 'active' | 'suspended' | 'closed_by_data_subject';
  closed_at?: string;
  closure_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerDependant {
  id: string;
  customer_id: string;
  name: string;
  full_name?: string;
  relationship: 'Child' | 'Elderly Dependant' | 'Spouse' | 'Parent' | 'Other' | 'child' | 'elderly_parent' | 'spouse' | 'other';
  dob: string;
  gender: string;
  allergies?: string[];
  chronic_conditions?: string[];
  guardian_consent: boolean;
  notes?: string;
  created_at: string;
}

export interface PrescriptionUploadSubmission {
  id: string; // e.g. RX-2026-XXXX
  prescription_number?: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  dependant_id?: string;
  dependant_name?: string;
  pharmacy_id: string;
  pharmacy_name: string;
  file_url: string;
  file_name: string;
  file_type: 'image' | 'pdf';
  customer_notes?: string;
  status:
    | 'submitted'
    | 'awaiting_review'
    | 'under_review'
    | 'awaiting_quotation'
    | 'quoted'
    | 'awaiting_payment'
    | 'approved'
    | 'paid'
    | 'processing'
    | 'ready_for_collection'
    | 'out_for_delivery'
    | 'dispensed'
    | 'delivered'
    | 'completed'
    | 'rejected'
    | 'cancelled';
  pharmacist_notes?: string;
  quoted_price?: number;
  quoted_items?: Array<{ name: string; quantity: number; price: number }>;
  pharmacist_review?: {
    reviewer_id: string;
    reviewer_name: string;
    reviewed_at: string;
    verified: boolean;
    clinical_notes?: string;
  };
  quotation?: {
    items: Array<{
      name: string;
      quantity: number;
      unit_price_kes: number;
      total_kes: number;
      requires_prescription: boolean;
    }>;
    subtotal_kes: number; // product fees as shared by pharmacy
    delivery_fee_kes: number; // delivery fees to be paid to the rider
    service_fee_kes?: number; // Service fee ksh.30 to be paid to afyaconnect
    total_kes: number; // Total bill
    quoted_at: string;
    valid_until: string;
  };
  delivery_type: 'delivery' | 'collection';
  delivery_address?: string;
  payment_reference?: string;
  payment_status: 'unpaid' | 'paid' | 'verified' | 'refunded';
  created_at: string;
  updated_at: string;
}

export interface CustomerOrder {
  id: string; // e.g. ORD-2026-XXXX
  order_number?: string;
  total_amount?: number;
  mpesa_receipt?: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
  pharmacy_id: string;
  pharmacy_name?: string;
  order_type: 'otc' | 'prescription';
  prescription_id?: string;
  ticket_id?: string;
  quotation_id?: string;
  idempotency_key?: string;
  paid_at?: string;
  completed_at?: string;
  items: Array<{
    item_id?: string;
    medicine_name?: string;
    brand_name?: string;
    generic_name?: string;
    strength?: string;
    dosage_form?: string;
    quantity: number;
    unit_price?: number;
    unit_price_kes?: number;
    total_price?: number;
    total_kes?: number;
    requires_prescription?: boolean;
  }>;
  product_fees_kes?: number;
  subtotal_kes?: number;
  delivery_fee?: number;
  delivery_fee_kes?: number;
  service_fee_kes?: number; // Service fee ksh.30 to be paid to afyaconnect
  total_kes?: number;
  delivery_type: 'delivery' | 'collection' | 'pickup';
  delivery_address?: string;
  contact_phone?: string;
  notes?: string;
  status:
    | 'submitted'
    | 'pending'
    | 'awaiting_payment'
    | 'awaiting_verification'
    | 'paid'
    | 'processing'
    | 'assigned'
    | 'accepted'
    | 'arrived_at_pickup'
    | 'picked_up'
    | 'ready_for_pickup'
    | 'ready_for_collection'
    | 'out_for_delivery'
    | 'arrived_at_customer'
    | 'dispatched'
    | 'delivered'
    | 'completed'
    | 'cancelled';
  delivery_status?: string;
  assigned_at?: string;
  accepted_at?: string;
  picked_up_at?: string;
  delivered_at?: string;
  payment_method?: 'mpesa' | 'manual_mpesa' | 'card' | 'cash_on_delivery' | 'bank' | 'corporate' | 'corporate_split';
  payment_reference?: string;
  payment_status:
    | 'unpaid'
    | 'pending_verification'
    | 'verified'
    | 'amount_mismatch'
    | 'rejected'
    | 'paid'
    | 'pending'
    | 'refunded';
  mpesa_code?: string;
  provider_transaction_id?: string;
  mpesa_phone?: string;
  mpesa_verified_at?: string;
  mpesa_amount_received?: number;
  mpesa_verification_notes?: string;
  mpesa_rejected_reason?: string;
  payment_verified_by?: string;
  gross_amount_cents?: number;
  prescription_code?: string;
  created_at: string;
  updated_at?: string;
  delivery_task_id?: string;
  assigned_courier_id?: string;
  assigned_courier_name?: string;
  assigned_courier_phone?: string;
  assigned_fleet_id?: string;
  assigned_fleet_name?: string;
  dispatch_pickup_code?: string;
  pickup_verification_code?: string;
  pickup_verification_status?: 'unverified' | 'verified';
  pickup_verified_by?: string;
  pickup_verified_at?: string;
  pickup_id_document?: string;
  delivery_otp?: string;
  delivery_otp_generated_at?: string;
  clarification_thread?: TicketClarificationMessage[];
  clarification_status?:
    | 'none'
    | 'clarification_requested'
    | 'awaiting_patient_response'
    | 'patient_responded'
    | 'further_clarification_requested'
    | 'clarification_resolved';
}

export interface HealthcareProfessional {
  id: string;
  name: string;
  title?: string;
  category?: 'doctor' | 'pharmacist' | 'clinical_officer' | 'mental_health' | 'nutrition';
  registration_number?: string;
  license_number?: string;
  specialty: string;
  experience_years?: number;
  years_experience?: number;
  qualifications?: string[];
  facility_affiliation?: string;
  avatar_url?: string;
  languages: string[];
  fee_kes?: number;
  consultation_fee?: number;
  available_days?: string[];
  available_hours?: string;
  rating: number;
  reviews_count?: number;
  is_verified?: boolean;
  bio?: string;
}

export interface CustomerConsultation {
  id: string; // e.g. CONS-2026-XXXX
  customer_id: string;
  customer_name: string;
  customer_phone?: string;
  category?: 'doctor' | 'pharmacist' | 'clinical_officer' | 'mental_health' | 'nutrition';
  professional_id: string;
  professional_name: string;
  professional_title?: string;
  professional_reg_no?: string;
  professional_specialty?: string;
  specialty?: string;
  channel?: 'chat' | 'phone' | 'video';
  modality?: 'chat' | 'phone' | 'video';
  date?: string;
  scheduled_date?: string;
  time_slot?: string;
  scheduled_time?: string;
  fee_kes?: number;
  fee_amount?: number;
  chief_complaint?: string;
  payment_status?: 'unpaid' | 'paid' | 'waived';
  payment_reference?: string;
  status: 'booked' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  meeting_link?: string;
  notes?: string;
  clinical_summary?: {
    summary: string;
    recommendations: string[];
    prescribed_medications?: string[];
    follow_up_date?: string;
    recorded_at: string;
  };
  messages: Array<{
    id: string;
    sender?: 'customer' | 'professional';
    sender_id?: string;
    sender_name: string;
    message?: string;
    text?: string;
    timestamp: string;
  }>;
  created_at: string;
}

export interface ClinicalRecordShare {
  id: string;
  customer_id: string;
  customer_name?: string;
  recipient_type?: 'doctor' | 'pharmacist' | 'hospital';
  recipient_role?: 'doctor' | 'pharmacist' | 'hospital';
  recipient_id?: string;
  recipient_name: string;
  recipient_facility?: string;
  records_shared?: Array<'vitals' | 'prescriptions' | 'consultations' | 'medications' | 'lab_reports'>;
  shared_sections?: string[];
  sections_included?: string[];
  access_token?: string;
  passcode?: string;
  reason?: string;
  access_period_days?: number;
  duration_days?: number;
  expires_at: string;
  status: 'active' | 'revoked' | 'expired';
  approved_at?: string;
  revoked_at?: string;
  created_at?: string;
}

export interface CustomerMedicationReminder {
  id: string;
  customer_id: string;
  medicine_name: string;
  medication_name?: string;
  dosage: string;
  frequency: string;
  times?: string[];
  timing_of_day?: string[];
  start_date?: string;
  end_date?: string;
  remaining_count?: number;
  refill_threshold?: number;
  preferred_pharmacy_id?: string;
  notify_via?: Array<'in_app' | 'sms' | 'whatsapp' | 'email'>;
  is_active: boolean;
  dose_history?: Array<{ timestamp: string; taken: boolean }>;
}

export interface CustomerNotificationItem {
  id: string;
  customer_id: string;
  category?: 'order' | 'prescription' | 'appointment' | 'medication' | 'payment' | 'account' | 'info';
  type?: 'order' | 'prescription' | 'consultation' | 'reminder' | 'alert' | string;
  title: string;
  message: string;
  timestamp?: string;
  created_at?: string;
  read?: boolean;
  is_read?: boolean;
  action_url?: string;
  link_tab?: string;
  reference_id?: string;
}

// ==========================================
// PRESCRIPTION TICKETING & ITEMISED QUOTATION WORKFLOW
// ==========================================

export interface DeliveryPricingConfig {
  base_fee_kes: number; // e.g. 100
  per_km_rate_kes: number; // e.g. 25
  minimum_fee_kes: number; // e.g. 100
  maximum_fee_kes?: number; // e.g. 1000
  maximum_radius_km: number; // e.g. 25
  free_delivery_threshold_kes?: number; // e.g. 5000
  is_enabled: boolean;
  updated_at?: string;
  updated_by?: string;
}

export type PrescriptionTicketStatus =
  | 'NEW – AWAITING PHARMACY RESPONSE'
  | 'NEW'
  | 'VIEWED'
  | 'QUOTATION IN PROGRESS'
  | 'QUOTATION SENT'
  | 'CUSTOMER REVIEW'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'PAYMENT PENDING'
  | 'PAID'
  | 'PROCESSING'
  | 'READY FOR COLLECTION'
  | 'OUT FOR DELIVERY'
  | 'COMPLETED'
  | 'NEEDS CLARIFICATION'
  | 'CLARIFICATION REQUESTED'
  | 'PATIENT RESPONDED – AWAITING PHARMACIST REVIEW'
  | 'PATIENT RESPONDED'
  | 'ON HOLD'
  | 'PARTIALLY AVAILABLE'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface PrescriptionTicketItem {
  item_number: number;
  medicine_name: string;
  strength: string;
  dosage_form: string; // Tablet, Syrup, Capsule, Injection, Inhaler, Drops, etc.
  quantity: number;
  unit_price_kes: number;
  total_kes: number;
  availability: 'available' | 'partially_available' | 'out_of_stock' | 'alternative_suggested';
  is_alternative?: boolean;
  alternative_reason?: string;
}

export interface PrescriptionTicketQuotation {
  quotation_number: string;
  items: PrescriptionTicketItem[];
  medicine_subtotal_kes: number;
  delivery_fee_kes: number;
  service_fee_kes: number;
  other_charges_kes: number;
  grand_total_kes: number;
  distance_km?: number;
  delivery_rate_applied?: {
    base_rate: number;
    per_km_rate: number;
    calculated_distance_km: number;
  };
  comments?: string;
  quoted_at: string;
  valid_until: string;
  status: 'draft' | 'submitted' | 'accepted' | 'declined' | 'locked';
  is_locked?: boolean;
  locked_at?: string;
  submission_idempotency_key?: string;
  revision_count?: number;
  revised_at?: string;
}

export interface TicketAuditTrailEntry {
  timestamp: string;
  user_id: string;
  user_name: string;
  user_role: string;
  previous_status: string;
  new_status: string;
  comments?: string;
}

export interface TicketClarificationMessage {
  id: string;
  order_id?: string;
  ticket_id?: string;
  pharmacy_id?: string;
  sender_role: 'pharmacy' | 'customer' | 'admin' | 'pharmacist' | 'patient';
  sender_id: string;
  sender_name: string;
  message: string;
  attachment_url?: string;
  attachment_name?: string;
  attachment_type?: 'image' | 'pdf' | 'document';
  timestamp: string;
  read?: boolean;
}

export interface PrescriptionTicket {
  id: string; // Unique Prescription Ticket ID (e.g. TKT-RX-2026-0842)
  ticket_number: string;
  ticket_type?: 'prescription' | 'otc_order';
  order_id?: string;
  idempotency_key?: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  dependant_id?: string;
  dependant_name?: string;
  pharmacy_id: string;
  pharmacy_name: string;
  file_url: string;
  file_name: string;
  file_type: 'image' | 'pdf';
  order_items?: Array<{
    item_id?: string;
    medicine_name: string;
    strength?: string;
    dosage_form?: string;
    quantity: number;
    unit_price_kes: number;
    total_kes: number;
  }>;
  submission_date: string;
  delivery_type: 'delivery' | 'collection';
  delivery_address?: string;
  delivery_coordinates?: {
    lat: number;
    lng: number;
  };
  distance_km?: number;
  status: PrescriptionTicketStatus;
  payment_status?: 'unpaid' | 'paid' | 'refunded';
  payment_reference?: string;
  payment_method?: string;
  paid_at?: string;
  completed_at?: string;
  clarification_status?:
    | 'none'
    | 'clarification_requested'
    | 'awaiting_patient_response'
    | 'patient_responded'
    | 'further_clarification_requested'
    | 'clarification_resolved';
  opened_by_pharmacy: boolean;
  opened_at?: string;
  opened_by_user_id?: string;
  opened_by_user_name?: string;
  customer_notes?: string;
  allow_generic?: boolean;
  pharmacy_notes?: string;
  rejection_reason?: string;
  quotation?: PrescriptionTicketQuotation;
  clarification_thread: TicketClarificationMessage[];
  audit_trail: TicketAuditTrailEntry[];
  pickup_verification_code?: string;
  pickup_verification_status?: 'unverified' | 'verified';
  pickup_verified_by?: string;
  pickup_verified_at?: string;
  pickup_id_document?: string;
  assigned_courier_id?: string;
  assigned_courier_name?: string;
  assigned_fleet_id?: string;
  assigned_fleet_name?: string;
  delivery_task_id?: string;
  dispatch_pickup_code?: string;
  delivery_otp?: string;
  delivery_otp_generated_at?: string;
  packed_by?: string;
  packed_at?: string;
  created_at: string;
  updated_at: string;
}

// ==========================================
// AFYACONNECT FLEET COURIER PORTAL TYPES
// ==========================================

export interface AssignedPharmacyRef {
  id: string;
  name: string;
  pharmacy_code?: string;
  assigned_at?: string;
}

export interface FleetPartner {
  id: string;
  fleet_name: string;
  business_registration: string;
  contact_person: string;
  phone: string;
  email: string;
  operating_counties: string[];
  status: 'active' | 'suspended' | 'inactive';
  commission_rate_pct: number;
  total_couriers?: number;
  active_deliveries_count?: number;
  total_deliveries?: number;
  notes?: string;
  assigned_pharmacy_ids?: string[];
  assigned_pharmacies?: AssignedPharmacyRef[];
  created_by_id?: string;
  created_by_name?: string;
  created_by_role?: string;
  created_by_pharmacy_id?: string;
  portal_user_id?: string;
  password_reset_at?: string;
  created_at: string;
  updated_at?: string;
}

export interface CourierProfile {
  id: string; // Courier profile UUID
  user_id?: string;
  courier_id_code: string; // Courier code
  fleet_partner_id: string;
  fleet_partner_name: string;
  full_name: string;
  phone: string;
  email: string;
  vehicle_type: 'motorbike' | 'bicycle' | 'car' | 'other';
  vehicle_registration?: string;
  operating_area: string;
  emergency_contact: {
    name: string;
    phone: string;
    relationship: string;
  };
  profile_photo_url?: string;
  status: 'active' | 'suspended' | 'inactive';
  is_online: boolean;
  current_location?: {
    lat: number;
    lng: number;
    last_updated: string;
    address?: string;
  };
  assigned_pharmacy_ids?: string[];
  assigned_pharmacies?: AssignedPharmacyRef[];
  primary_pharmacy_id?: string;
  created_by_pharmacy_id?: string;
  password_reset_at?: string;
  acceptance_rate_pct?: number;
  completion_rate_pct?: number;
  average_delivery_minutes?: number;
  on_time_rate_pct?: number;
  total_deliveries?: number;
  avg_rating?: number;
  ratings_count?: number;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at?: string;
}

export interface DeliveryProof {
  id: string;
  delivery_task_id: string;
  order_code: string;
  courier_id: string;
  courier_name: string;
  recipient_name: string;
  delivered_at: string;
  verification_method: 'customer_otp' | 'admin_override';
  otp_code_entered?: string;
  otp_verified: boolean;
  override_authorizer_id?: string;
  override_authorizer_name?: string;
  override_reason?: string;
  recipient_signature_confirmed?: boolean;
  gps_coordinates?: {
    lat: number;
    lng: number;
  };
  notes?: string;
}

export interface DeliveryException {
  id: string;
  delivery_task_id: string;
  order_code: string;
  courier_id: string;
  courier_name: string;
  pharmacy_id: string;
  pharmacy_name?: string;
  reason:
    | 'customer_unavailable'
    | 'incorrect_address'
    | 'customer_unreachable'
    | 'package_not_ready'
    | 'package_damaged'
    | 'vehicle_breakdown'
    | 'emergency'
    | 'area_inaccessible'
    | 'customer_refused'
    | 'other';
  reason_label: string;
  notes?: string;
  reported_at: string;
  status: 'open' | 'investigating' | 'resolved' | 'reassigned' | 'returned';
  resolution?: string;
  resolved_by_id?: string;
  resolved_at?: string;
}

export interface CourierEarning {
  id: string;
  courier_id: string;
  courier_name: string;
  fleet_partner_id: string;
  fleet_partner_name: string;
  delivery_task_id: string;
  order_code: string;
  pharmacy_id: string;
  pharmacy_name: string;
  pickup_location: string;
  delivery_area: string;
  distance_km: number;
  customer_delivery_fee_kes: number;
  courier_payable_fee_kes: number;
  fleet_commission_kes: number;
  net_courier_earnings_kes: number;
  earned_at: string;
  payment_status: 'unpaid' | 'pending_settlement' | 'paid';
  settlement_reference?: string;
  settled_at?: string;
}

export interface CourierNotification {
  id: string;
  courier_id: string;
  title: string;
  message: string;
  type: 'new_request' | 'assignment' | 'cancellation' | 'earnings' | 'system' | 'exception';
  delivery_task_id?: string;
  created_at: string;
  is_read: boolean;
}

export interface CourierDashboardSummary {
  available_requests_count: number;
  accepted_deliveries_count: number;
  pickups_pending_count: number;
  out_for_delivery_count: number;
  completed_today_count: number;
  today_earnings_kes: number;
  week_earnings_kes: number;
  month_earnings_kes: number;
  total_completed_count: number;
  pending_payment_kes: number;
  paid_deliveries_kes: number;
  acceptance_rate_pct: number;
  completion_rate_pct: number;
  avg_rating: number;
  ratings_count: number;
}

// ==========================================
// AFYACONNECT LEGAL, PRIVACY, RISK & COMPLIANCE MODULE TYPES
// ==========================================

export type LegalDocumentSlug =
  | 'privacy-policy'
  | 'terms-of-service'
  | 'return-refund-policy'
  | 'facility-partner-terms'
  | 'facility-privacy-policy'
  | 'patient-privacy-notice'
  | 'patient-consent-policy'
  | 'provider-dpa'
  | 'sub-processor-register'
  | 'data-retention-policy'
  | 'data-breach-policy';

export type LegalPolicyStatus =
  | 'draft'
  | 'under_review'
  | 'approved'
  | 'published'
  | 'superseded'
  | 'archived';

export interface LegalPolicySection {
  id: string;
  number?: string;
  title: string;
  content: string;
  subsections?: Array<{
    subtitle: string;
    content: string;
    bullets?: string[];
  }>;
  bullets?: string[];
}

export interface LegalDocumentVersion {
  id: string;
  slug: LegalDocumentSlug;
  document_title: string;
  version: string;
  status: LegalPolicyStatus;
  effective_date: string;
  last_updated_date: string;
  change_summary: string;
  is_material_change: boolean;
  requires_reconsent: boolean;
  approved_by_id?: string;
  approved_by_name?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  published_at?: string;
  pdf_url?: string;
  sections: LegalPolicySection[];
  created_at: string;
}

export interface LegalDocumentSummary {
  id: string;
  slug: LegalDocumentSlug;
  title: string;
  subtitle: string;
  current_version: string;
  status?: LegalPolicyStatus;
  effective_date: string;
  last_updated_date: string;
  jurisdiction: string;
  requires_reconsent_version?: string;
  pdf_url?: string;
  updated_at: string;
}

export type ConsentPolicyType =
  | 'terms_of_service'
  | 'privacy_policy'
  | 'return_refund_policy'
  | 'account_platform_privacy'
  | 'health_data_processing'
  | 'marketing_communications'
  | 'research_product_improvement'
  | 'minor_guardian_consent'
  | 'facility_partner_terms'
  | 'facility_privacy_policy'
  | 'provider_dpa';

export interface PartnerAcceptanceRecord {
  acceptance_reference: string;
  facility_legal_name: string;
  facility_registration_number: string;
  schedule1_facility_category: string;
  authorised_representative: string;
  designation: string;
  official_email: string;
  electronic_signature: string;
  terms_accepted: boolean;
  terms_version: string;
  terms_effective_date: string;
  terms_pdf_url: string;
  privacy_accepted: boolean;
  privacy_version: string;
  privacy_effective_date: string;
  privacy_pdf_url: string;
  dpa_accepted?: boolean;
  dpa_version?: string;
  dpa_reference?: string;
  declarations_confirmed: {
    authorised_to_represent: boolean;
    accurate_documents_supplied: boolean;
    licences_held_or_obtained_before_activation: boolean;
    read_understood_partner_terms: boolean;
    agrees_category_obligations: boolean;
    acknowledges_privacy_and_dpa: boolean;
  };
  schedule2_commercial_summary?: {
    subscription_package: string;
    billing_cycle: string;
    amount_kes: number;
    platform_commission_note?: string;
    effective_date: string;
  };
  accepted_at: string;
  accepted_ip?: string;
  accepted_user_agent?: string;
  klinik_countersignature?: string;
  integrity_hash: string;
}

export interface UserConsentRecord {
  id: string;
  user_id: string;
  customer_id?: string;
  user_name?: string;
  user_email?: string;
  user_phone?: string;
  policy_type: ConsentPolicyType;
  policy_version: string;
  consent_purpose: string;
  consent_status: 'granted' | 'withdrawn' | 'declined';
  marketing_consent: boolean;
  marketing_channels?: {
    sms: boolean;
    email: boolean;
    whatsapp: boolean;
  };
  research_scope?: 'none' | 'anonymous_aggregate' | 'pseudonymised';
  ai_training_opted_in?: boolean;
  touchpoint?:
    | 'registration'
    | 'first_booking'
    | 'first_consultation'
    | 'prescription_upload'
    | 'first_purchase'
    | 'first_counselling'
    | 'reconsent'
    | 'profile'
    | 'facility_onboarding';
  source:
    | 'registration'
    | 'checkout'
    | 'reconsent'
    | 'profile'
    | 'consultation_booking'
    | 'prescription_upload'
    | 'counselling_intake'
    | 'facility_portal';
  order_or_ticket_id?: string;
  ip_address?: string;
  user_agent?: string;
  accepted_at: string;
  withdrawn_at?: string;
  withdrawal_reason?: string;
}

export type PharmacyComplianceStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'SUSPENDED';

export interface ComplianceSupportingDocument {
  id: string;
  pharmacy_id: string;
  doc_type: 'ppb_premise_license' | 'pharmacist_license' | 'business_registration' | 'kra_pin_cert' | 'other';
  doc_label: string;
  file_name: string;
  file_url: string;
  mime_type: string;
  size_bytes?: number;
  uploaded_by_id: string;
  uploaded_by_name: string;
  uploaded_at: string;
  verification_status: 'pending' | 'verified' | 'rejected';
  reviewer_notes?: string;
}

export interface PharmacyComplianceProfile {
  id: string;
  pharmacy_id: string;
  pharmacy_name: string;
  legal_entity_name: string;
  kra_pin?: string;
  ppb_premise_license_no: string;
  ppb_license_expiry_date: string;
  superintendent_pharmacist_name: string;
  superintendent_reg_no: string;
  superintendent_license_expiry_date: string;
  physical_address: string;
  county?: string;
  emergency_contact_phone: string;
  direct_mpesa_paybill_or_till?: string;
  direct_mpesa_account_owner?: string;
  compliance_status: PharmacyComplianceStatus;
  review_notes?: string;
  verified_by_id?: string;
  verified_by_name?: string;
  verified_at?: string;
  submitted_at?: string;
  created_at: string;
  updated_at: string;
}

export type ReturnRequestCategory =
  | 'incorrect_product'
  | 'damaged_product'
  | 'expired_product'
  | 'defective_product'
  | 'incomplete_order'
  | 'suspected_counterfeit'
  | 'cancellation_request'
  | 'quality_concern'
  | 'refund_request';

export type ReturnRequestStatus =
  | 'SUBMITTED'
  | 'UNDER_PHARMACY_REVIEW'
  | 'AWAITING_CUSTOMER_INFO'
  | 'APPROVED_FOR_REPLACEMENT'
  | 'APPROVED_FOR_REFUND'
  | 'QUARANTINED'
  | 'REJECTED'
  | 'ESCALATED_TO_KLINIK'
  | 'RESOLVED'
  | 'CLOSED'
  | 'CANCELLED_BEFORE_ACCEPTANCE';

export interface ReturnThreadMessage {
  id: string;
  sender_role: 'customer' | 'pharmacy' | 'superadmin';
  sender_id: string;
  sender_name: string;
  message: string;
  attachment_url?: string;
  attachment_name?: string;
  timestamp: string;
}

export interface ReturnSupportEmailDispatch {
  id: string;
  stage: string;
  recipient: string;
  status: string;
  provider_message_id?: string;
  error?: string;
  sent_at: string;
  summary: string;
}

export interface ReturnRequest {
  id: string;
  return_code: string;
  order_id: string;
  order_number?: string;
  order_type: 'otc' | 'prescription_ticket';
  customer_id: string;
  customer_name: string;
  customer_phone?: string;
  pharmacy_id: string;
  pharmacy_name: string;
  category: ReturnRequestCategory;
  description: string;
  affected_items?: Array<{
    item_id?: string;
    inventory_id?: string;
    item_name: string;
    batch_number?: string;
    quantity: number;
    amount_kes: number;
  }>;
  evidence_urls: string[];
  evidence_names?: string[];
  is_medicine_quality_incident: boolean;
  quarantined_inventory_ids?: string[];
  within_48_hours: boolean;
  statutory_rights_note: string;
  status: ReturnRequestStatus;
  requested_resolution: 'refund' | 'replacement' | 'cancellation' | 'investigation';
  requested_refund_kes?: number;
  original_payment_method?: string;
  original_payment_ref?: string;
  pharmacy_response?: string;
  rejection_reason?: string;
  escalation_reason?: string;
  resolution_notes?: string;
  support_email_dispatches?: ReturnSupportEmailDispatch[];
  thread: ReturnThreadMessage[];
  created_at: string;
  updated_at: string;
  resolved_at?: string;
}

export type PaymentRecipientType = 'pharmacy_direct' | 'klinik_sasapay' | 'intermediary';

export type RefundTransactionStatus =
  | 'PENDING_APPROVAL'
  | 'DIRECT_PHARMACY_INSTRUCTED'
  | 'INITIATED'
  | 'COMPLETED'
  | 'FAILED'
  | 'REJECTED';

export interface RefundTransaction {
  id: string;
  idempotency_key: string;
  return_request_id: string;
  order_id: string;
  customer_id: string;
  customer_name: string;
  pharmacy_id: string;
  pharmacy_name: string;
  payment_recipient_type: PaymentRecipientType;
  payment_channel: 'mpesa_paybill_direct' | 'mpesa_till_direct' | 'klinik_sasapay_stk' | 'klinik_bank' | 'other';
  original_tx_ref?: string;
  refund_amount_kes: number;
  refund_channel: 'original_mpesa' | 'bank_reversal' | 'direct_pharmacy_reversal' | 'store_credit_optional';
  status: RefundTransactionStatus;
  approved_by_id?: string;
  approved_by_name?: string;
  approved_at?: string;
  initiated_by_id?: string;
  initiated_by_name?: string;
  initiated_at?: string;
  refund_tx_ref?: string;
  completed_at?: string;
  failure_reason?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export type DeliveryIncidentType =
  | 'order_not_delivered'
  | 'wrong_recipient'
  | 'wrong_delivery_address'
  | 'damaged_package'
  | 'tampered_package'
  | 'missing_package'
  | 'delivery_delay'
  | 'customer_unavailable'
  | 'courier_misconduct';

export interface DeliveryIncident {
  id: string;
  incident_code: string;
  delivery_task_id: string;
  order_id?: string;
  order_code: string;
  courier_id?: string;
  courier_name?: string;
  pharmacy_id: string;
  pharmacy_name?: string;
  customer_id?: string;
  customer_name?: string;
  incident_type: DeliveryIncidentType;
  reported_by_role: 'courier' | 'pharmacy' | 'customer' | 'superadmin';
  reported_by_id: string;
  reported_by_name: string;
  description: string;
  evidence_url?: string;
  evidence_name?: string;
  status: 'OPEN' | 'UNDER_INVESTIGATION' | 'RESOLVED' | 'CLOSED';
  responsible_party?: 'courier_partner' | 'pharmacy_partner' | 'customer' | 'platform' | 'undetermined';
  investigation_outcome?: string;
  resolution?: string;
  resolved_by_id?: string;
  resolved_by_name?: string;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
}

export type PrivacyRequestType =
  | 'access_data'
  | 'correct_data'
  | 'delete_data'
  | 'withdraw_consent'
  | 'restrict_processing'
  | 'data_portability'
  | 'privacy_complaint';

export interface PrivacyRequest {
  id: string;
  request_code: string;
  user_id: string;
  customer_id?: string;
  requester_name: string;
  requester_email?: string;
  requester_phone?: string;
  request_type: PrivacyRequestType;
  details: string;
  identity_verified: boolean;
  identity_verified_by?: string;
  identity_verified_at?: string;
  status: 'SUBMITTED' | 'IDENTITY_VERIFIED' | 'UNDER_REVIEW' | 'COMPLETED' | 'PARTIALLY_FULFILLED' | 'REJECTED_STATUTORY_RETENTION';
  assigned_to_id?: string;
  assigned_to_name?: string;
  lawful_retention_basis?: string;
  response_summary?: string;
  due_date: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ComplianceSettings {
  id: string;
  registered_legal_entity: string;
  registered_office_address: string;
  dpo_name_or_title: string;
  dpo_email: string;
  dpo_phone: string;
  support_email: string;
  support_phone: string;
  website_url: string;
  odpc_registration_status: string;
  odpc_registration_reference: string;
  ppb_regulatory_status: string;
  ppb_reference: string;
  updated_by_id?: string;
  updated_by_name?: string;
  updated_at: string;
}

export interface ComplianceNotification {
  id: string;
  recipient_role: 'customer' | 'pharmacy' | 'courier' | 'superadmin';
  recipient_user_id?: string;
  pharmacy_id?: string;
  category: 'policy_update' | 'reconsent_required' | 'license_expiry' | 'return_complaint' | 'medicine_quarantine' | 'refund_status' | 'delivery_incident' | 'privacy_request';
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
  action_url?: string;
  reference_id?: string;
  is_read: boolean;
  created_at: string;
}

// ==========================================
// AFYACONNECT 90-DAY GROWTH & SUCCESS CENTRE TYPES
// ==========================================

export type GrowthParticipantType =
  | 'customer'
  | 'pharmacy'
  | 'courier'
  | 'healthcare_professional';

export type GrowthOwnerTeam =
  | 'SuperAdmin'
  | 'Business Development'
  | 'Customer Success'
  | 'Pharmacy Operations'
  | 'Logistics Operations'
  | 'Clinical Governance'
  | 'Finance';

export type GrowthJourneyStatus =
  | 'not_started'
  | 'in_progress'
  | 'activated'
  | 'at_risk'
  | 'completed'
  | 'paused'
  | 'churned'
  | 'excluded';

export type MilestoneCompletionStatus =
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'overdue'
  | 'skipped'
  | 'blocked';

export type HealthBand = 'Healthy' | 'Watch' | 'At Risk' | 'Critical';

export type GrowthCommunicationChannel =
  | 'in_app'
  | 'sms'
  | 'whatsapp'
  | 'email'
  | 'telephone_task';

export interface JourneyDefinition {
  id: string;
  participant_type: GrowthParticipantType;
  name: string;
  description: string;
  window_days: number;
  activation_milestone_key: string;
  activation_definition: string;
  is_active: boolean;
  version: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface JourneyMilestoneDefinition {
  id: string;
  journey_id: string;
  participant_type: GrowthParticipantType;
  stage_order: number;
  stage_key: string;
  title: string;
  description: string;
  target_day: number;
  sla_hours?: number;
  trigger_event_type: string;
  is_activation_milestone: boolean;
  is_mandatory: boolean;
  owner_team: GrowthOwnerTeam;
  auto_task_on_overdue: boolean;
  default_template_key?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ParticipantMilestoneState {
  stage_key: string;
  stage_order: number;
  title: string;
  status: MilestoneCompletionStatus;
  due_at: string;
  completed_at?: string;
  evidence_ref?: string;
  completed_by?: string;
  override_note?: string;
}

export interface ParticipantJourney {
  id: string;
  journey_id: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  participant_name: string;
  pharmacy_id?: string;
  county?: string;
  enrolled_at: string;
  cohort_month: string; // e.g. '2026-11'
  current_stage_key: string;
  current_day: number;
  journey_status: GrowthJourneyStatus;
  is_activated: boolean;
  activated_at?: string;
  completed_milestones_count: number;
  total_milestones_count: number;
  overdue_milestones_count: number;
  milestone_states: Record<string, ParticipantMilestoneState>;
  suppressed_promos_reason?: string | null;
  paused_reason?: string | null;
  assigned_owner_team: GrowthOwnerTeam;
  assigned_owner_id?: string;
  assigned_owner_name?: string;
  last_event_at?: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface JourneyEvent {
  id: string;
  event_key: string; // Idempotency unique key
  participant_type: GrowthParticipantType;
  participant_id: string;
  journey_id?: string;
  event_type: string;
  source_system: string;
  source_record_id?: string;
  milestone_key_matched?: string;
  metadata: Record<string, string | number | boolean | null>;
  occurred_at: string;
  processed_at: string;
}

export interface OnboardingTask {
  id: string;
  task_code: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  participant_name: string;
  pharmacy_id?: string;
  journey_id?: string;
  milestone_key?: string;
  title: string;
  description: string;
  task_type:
    | 'overdue_milestone'
    | 'verification_followup'
    | 'activation_nudge'
    | 'at_risk_intervention'
    | 'telephone_checkin'
    | 'complaint_followup'
    | 'license_renewal'
    | 'custom';
  assigned_team: GrowthOwnerTeam;
  assigned_user_id?: string;
  assigned_user_name?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'completed' | 'cancelled' | 'escalated';
  due_at: string;
  completed_at?: string;
  resolution_notes?: string;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface GrowthCommunicationTemplate {
  id: string;
  template_key: string;
  participant_type: GrowthParticipantType;
  milestone_key?: string;
  title: string;
  channel: GrowthCommunicationChannel;
  message_category: 'transactional' | 'onboarding' | 'retention' | 'marketing';
  subject?: string;
  body_template: string;
  variables: string[];
  delay_hours_after_trigger: number;
  is_active: boolean;
  privacy_checked: boolean;
  created_at: string;
  updated_at: string;
}

export interface GrowthCommunicationLog {
  id: string;
  dedup_key: string;
  template_id?: string;
  template_key?: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  participant_name: string;
  channel: GrowthCommunicationChannel;
  message_category: 'transactional' | 'onboarding' | 'retention' | 'marketing';
  recipient: string;
  rendered_subject?: string;
  rendered_body: string;
  delivery_status:
    | 'queued'
    | 'sent'
    | 'delivered'
    | 'failed'
    | 'suppressed_opt_out'
    | 'suppressed_complaint'
    | 'suppressed_dedup';
  suppression_reason?: string;
  retry_count: number;
  provider_ref?: string;
  timezone: string; // Africa/Nairobi
  dispatched_at_nairobi: string;
  dispatched_by_id: string;
  dispatched_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface HealthScoreDimension {
  key: 'core_activity' | 'engagement' | 'quality' | 'responsiveness' | 'retention';
  label: string;
  weight_pct: number;
  score: number | null; // null = missing data (treated neutrally, does not penalize)
  available: boolean;
  rationale: string;
}

export interface ParticipantHealthScore {
  id: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  participant_name: string;
  score: number; // 0-100
  previous_score?: number;
  score_delta?: number;
  band: HealthBand;
  dimensions: HealthScoreDimension[];
  missing_dimensions: string[];
  risk_flags: string[];
  recommended_actions: string[];
  assigned_owner_team: GrowthOwnerTeam;
  clinical_compliance_summary?: {
    credential_verified: boolean;
    registration_number_masked?: string;
    consultation_completion_rate_pct: number | null;
    patient_rating: number | null;
    note: string;
  };
  calculated_at: string;
  updated_at: string;
}

export interface GrowthHealthWeightConfig {
  participant_type: GrowthParticipantType;
  core_activity_pct: number;
  engagement_pct: number;
  quality_pct: number;
  responsiveness_pct: number;
  retention_pct: number;
  updated_by_name?: string;
  updated_at: string;
}

export interface ParticipantFeedback {
  id: string;
  feedback_code: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  participant_name: string;
  pharmacy_id?: string;
  feedback_type: 'nps' | 'csat' | 'complaint' | 'partner_review' | 'delivery_rating';
  rating_1_to_5?: number;
  nps_score_0_to_10?: number;
  category: string;
  comment: string;
  linked_order_or_ticket_id?: string;
  linked_return_request_id?: string;
  status: 'open' | 'acknowledged' | 'in_review' | 'resolved' | 'escalated';
  suppress_promos: boolean;
  resolution_notes?: string;
  resolved_by_name?: string;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AccountManagerAssignment {
  id: string;
  participant_type: GrowthParticipantType;
  participant_id: string;
  participant_name: string;
  owner_team: GrowthOwnerTeam;
  owner_user_id?: string;
  owner_user_name: string;
  assigned_by_name: string;
  notes?: string;
  assigned_at: string;
  updated_at: string;
}

export interface ReferralRecord {
  id: string;
  referral_code: string;
  referrer_type: GrowthParticipantType;
  referrer_id: string;
  referrer_name: string;
  referred_type: GrowthParticipantType;
  referred_name: string;
  referred_contact: string;
  referred_participant_id?: string;
  status: 'invited' | 'registered' | 'activated' | 'reward_eligible' | 'rewarded' | 'cancelled';
  reward_type?: 'credit_kes' | 'subscription_discount' | 'commission_bonus' | 'voucher';
  reward_amount_kes?: number;
  notes?: string;
  invited_at: string;
  registered_at?: string;
  activated_at?: string;
  rewarded_at?: string;
  updated_at: string;
}

export interface CommercialKpiMetric {
  kpi_key: string;
  domain: 'customers' | 'pharmacies' | 'couriers' | 'healthcare_professionals' | 'financial';
  label: string;
  window_days: 7 | 30 | 60 | 90;
  value: number | null;
  value_display: string; // Formatted figure or 'Not Available'
  unit: 'count' | 'percent' | 'kes' | 'hours' | 'days' | 'rating';
  numerator: number | null;
  denominator: number | null;
  formula_definition: string;
  source_tables: string[];
  calculated_at: string;
}

export interface CommercialKpiSnapshot {
  id: string;
  window_days: 7 | 30 | 60 | 90;
  metrics: CommercialKpiMetric[];
  generated_at: string;
  generated_by_id: string;
  generated_by_name: string;
}

export interface UnifiedParticipantCrmRecord {
  participant_type: GrowthParticipantType;
  participant_id: string;
  display_name: string;
  contact_phone_masked?: string;
  contact_email?: string;
  county: string;
  status: string;
  verification_status: string;
  joined_at: string;
  journey?: ParticipantJourney;
  health?: ParticipantHealthScore;
  owner?: AccountManagerAssignment;
  metrics: {
    orders_or_tasks_count: number;
    completed_count: number;
    revenue_or_gmv_kes: number | null;
    last_activity_at: string | null;
    open_complaints_count: number;
    marketing_opt_in: boolean;
  };
  privacy_notice: string; // Strictly zero clinical data exposed
}

// ==========================================
// MULTI-FACILITY HEALTHCARE & CORPORATE PLATFORM
// ==========================================

export type FacilityTypeCode = 'pharmacy' | 'professional_centre';
export type PracticeMode = 'individual' | 'multi_professional';
export type ConsultationMode = 'physical' | 'phone' | 'video' | 'chat';
export type ProfessionalVerificationStatus = 'unverified' | 'pending_review' | 'verified' | 'rejected';
export type PractitionerLifecycleStatus =
  | 'INVITED'
  | 'PROFILE_INCOMPLETE'
  | 'PENDING_CREDENTIALS'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'ADDITIONAL_INFO_REQUIRED'
  | 'SUSPENDED'
  | 'EXPIRED_CREDENTIALS';

export type AppointmentStatus =
  | 'pending_payment'
  | 'pending_payment_verification'
  | 'payment_rejected'
  | 'confirmed'
  | 'checked_in'
  | 'awaiting_consultation'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'rescheduled'
  | 'no_show';

export interface ConsultationRoom {
  id: string;
  name: string;
  branch_id?: string;
  branch_name?: string;
  floor_or_wing?: string;
  is_active: boolean;
}

export interface FacilityConsultationConfig {
  physical_enabled: boolean;
  phone_enabled: boolean;
  video_enabled: boolean;
  chat_enabled: boolean;
  operating_days: number[]; // 0=Sun..6=Sat
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  default_slot_duration_minutes: number;
  slot_interval_minutes?: number;
  reschedule_window_hours: number;
  cancellation_window_hours: number;
  reschedule_policy: string;
  cancellation_policy: string;
  break_periods?: Array<{ start_time: string; end_time: string; label?: string }>;
  public_holidays?: Array<{ date: string; name: string }>;
  temporary_closures?: Array<{ start_date: string; end_date: string; reason: string }>;
  max_appointments_per_day?: number;
  min_booking_notice_hours?: number;
  max_advance_booking_days?: number;
  payment_reservation_ttl_minutes?: number;
  video_provider?: string;
  phone_telephony_mode?: 'rp_digital' | 'clinic_did' | 'facility_phone';
  updated_at?: string;
  updated_by_id?: string;
  updated_by_name?: string;
}

export interface ProfessionalCategory {
  id: string;
  slug: string;
  name: string;
  licensing_body: string;
  description: string;
  default_consultation_modes: ConsultationMode[];
  is_active: boolean;
  sort_order: number;
  created_by_id?: string;
  created_by_name?: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformServiceCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  applicable_facility_types: FacilityTypeCode[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfessionalProfile {
  id: string;
  facility_id: string;
  facility_name: string;
  branch_id?: string;
  branch_name?: string;
  user_id?: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  clinical_discipline?: string;
  specialty?: string;
  full_name: string;
  title?: string;
  photo_url?: string;
  bio: string;
  qualifications: string[];
  registration_number: string;
  licensing_body: string;
  years_experience: number;
  specializations: string[];
  languages: string[];
  department_ids?: string[];
  consultation_modes?: string[];
  consultation_fee_kes: number;
  physical_enabled: boolean;
  phone_enabled: boolean;
  video_enabled: boolean;
  chat_enabled: boolean;
  is_verified?: boolean;
  is_featured?: boolean;
  practice_mode?: string;
  verification_status: ProfessionalVerificationStatus;
  verification_state?: PractitionerLifecycleStatus;
  regulatory_verification_status?: 'pending' | 'pending_verification' | 'verified' | 'rejected' | 'suspended';
  is_first_practitioner?: boolean;
  verified_at?: string;
  verified_by?: string;
  verified_by_role?: string;
  operational_approved_by_id?: string;
  operational_approved_by_name?: string;
  operational_approved_at?: string;
  rejection_reason?: string;
  additional_info_request?: string;
  suspended_by?: string;
  suspended_at?: string;
  suspension_reason?: string;
  activation_token?: string;
  activation_expires_at?: string;
  activated_at?: string;
  invite_sent_at?: string;
  expiry_alert_sent_at?: string;
  verification_history?: Array<{
    action: string;
    previous_state?: string;
    new_state: string;
    actor_id: string;
    actor_name: string;
    actor_role: string;
    notes?: string;
    timestamp: string;
  }>;
  status: 'active' | 'inactive' | 'suspended';
  email?: string;
  phone?: string;
  is_clinical_director?: boolean;
  rating?: number;
  reviews_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ProfessionalCredential {
  id: string;
  professional_id: string;
  facility_id: string;
  credential_type:
    | 'practice_license'
    | 'registration_certificate'
    | 'degree_certificate'
    | 'national_id'
    | 'specialist_certificate'
    | 'indemnity_cover'
    | 'other';
  document_name: string;
  license_number?: string;
  issuing_body?: string;
  issue_date?: string;
  expiry_date?: string;
  is_expired?: boolean;
  file_name: string;
  mime_type?: string;
  file_size_bytes?: number;
  data_url?: string;
  document_url?: string;
  review_status: 'pending_review' | 'verified' | 'rejected' | 'additional_info_required';
  reviewed_by?: string;
  reviewed_at?: string;
  review_notes?: string;
  uploaded_at: string;
}

export interface ProfessionalService {
  id: string;
  facility_id: string;
  professional_id?: string; // undefined = facility-wide service
  professional_name?: string;
  service_category: string;
  name: string;
  description: string;
  duration_minutes: number;
  fee_kes: number;
  supported_modes: ConsultationMode[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfessionalAvailabilitySlotRule {
  id: string;
  professional_id: string;
  facility_id: string;
  branch_id?: string;
  consultation_room?: string;
  day_of_week: number; // 0=Sun..6=Sat
  start_time: string; // '08:00'
  end_time: string; // '17:00'
  slot_duration_minutes: number;
  allowed_modes: ConsultationMode[];
  break_periods?: Array<{ start_time: string; end_time: string; label?: string }>;
  blocked_periods?: Array<{ date: string; start_time?: string; end_time?: string; reason?: string }>;
  leave_dates?: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClinicalNoteAddendum {
  id: string;
  appointment_id?: string;
  record_id?: string;
  facility_id: string;
  author_id: string;
  author_name: string;
  author_reg_number?: string;
  author_role: string;
  reason_for_correction: string;
  addendum_text: string;
  diagnosis_update?: string;
  treatment_plan_update?: string;
  created_at: string;
}

export interface ConsultationAppointment {
  id: string;
  appointment_number: string;
  facility_id: string;
  facility_name: string;
  facility_address?: string;
  facility_county?: string;
  branch_id?: string;
  branch_name?: string;
  professional_id: string;
  professional_name: string;
  professional_category: string;
  professional_reg_number: string;
  service_id?: string;
  service_name?: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string;
  consultation_mode: ConsultationMode;
  scheduled_date: string; // YYYY-MM-DD
  scheduled_time: string; // HH:MM
  duration_minutes: number;
  consultation_room?: string;
  fee_kes: number;
  gross_fee_kes: number;
  payment_method: 'personal_mpesa' | 'personal_dtb' | 'corporate_full' | 'corporate_split';
  corporate_client_id?: string;
  corporate_client_name?: string;
  corporate_member_id?: string;
  corporate_covered_kes: number;
  customer_copay_kes: number;
  payment_status: 'pending' | 'pending_verification' | 'paid' | 'underpaid' | 'rejected' | 'corporate_billed' | 'partial_paid' | 'refunded';
  payment_reference?: string;
  payment_provider?: string;
  paybill_number?: string;
  paybill_account?: string;
  sasapay_account?: string;
  checkout_request_id?: string;
  mpesa_receipt_number?: string;
  payment_submission_id?: string;
  payment_receipt_number?: string;
  patient_id?: string;
  reservation_expires_at?: string;
  checked_in_at?: string;
  status: AppointmentStatus;
  reason_notes?: string;
  cancellation_reason?: string;
  rescheduled_from?: string;
  video_platform?: 'Microsoft Teams' | 'Google Meet' | 'Zoom' | 'Other';
  video_room_url?: string;
  video_instructions?: string;
  video_link_updated_at?: string;
  video_link_updated_by?: string;
  video_link_history?: Array<{
    platform: string;
    url: string;
    instructions?: string;
    updated_by_id: string;
    updated_by_name: string;
    updated_at: string;
  }>;
  telephony_call_id?: string;
  customer_summary?: string;
  recommendations?: string[];
  prescribed_medications?: Array<{ name: string; dosage: string; frequency: string; duration: string }>;
  prescription_ids?: string[];
  follow_up_date?: string;
  follow_up_notes?: string;
  is_clinical_record_locked?: boolean;
  completed_at?: string;
  medical_service_fee_kes?: number;
  platform_fee_kes?: number;
  total_payable_kes?: number;
  amount_requested_kes?: number;
  amount_paid_kes?: number;
  shortfall_kes?: number;
  reconciliation_status?: 'MATCHED' | 'UNDERPAID' | 'OVERPAID' | 'PENDING';
  booking_receipt_id?: string;
  booking_receipt_number?: string;
  provider_tax_invoice_id?: string;
  klinik_tax_invoice_id?: string;
  seller_allocation_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ConsultationSessionRecord {
  id: string;
  appointment_id: string;
  facility_id: string;
  professional_id: string;
  professional_name?: string;
  professional_reg_number?: string;
  customer_id: string;
  channel: ConsultationMode;
  video_platform?: string;
  video_room_url?: string;
  video_instructions?: string;
  video_access_token?: string;
  telephony_call_id?: string;
  started_at?: string;
  ended_at?: string;
  chief_complaint?: string;
  confidential_clinical_notes?: string; // Strictly hidden from SuperAdmin & non-participants
  customer_summary?: string;
  diagnosis_summary?: string;
  treatment_plan?: string;
  recommendations: string[];
  prescribed_medications: Array<{ name: string; dosage: string; frequency: string; duration: string }>;
  follow_up_date?: string;
  follow_up_notes?: string;
  audio_transcript?: string;
  ai_generated_summary?: string;
  ai_transcription_model?: string;
  ai_summary_model?: string;
  consultant_reviewed_at?: string;
  consultant_edited?: boolean;
  share_with_care_team?: boolean;
  session_status: 'scheduled' | 'active' | 'completed' | 'terminated';
  is_locked?: boolean;
  completed_at?: string;
  addenda?: ClinicalNoteAddendum[];
  created_at: string;
  updated_at: string;
}

export interface ConsultationPaymentSubmission {
  id: string;
  booking_reference: string;
  appointment_id: string;
  facility_id: string;
  facility_name: string;
  professional_id: string;
  professional_name: string;
  service_name?: string;
  consultation_mode: ConsultationMode;
  scheduled_date: string;
  scheduled_time: string;
  customer_id: string;
  customer_name: string;
  payment_method: 'personal_mpesa' | 'personal_dtb';
  payment_provider?: string;
  paybill_number?: string;
  paybill_account?: string;
  sasapay_account?: string;
  checkout_request_id?: string;
  mpesa_receipt_number?: string;
  transaction_reference: string;
  normalized_reference: string;
  account_holder_name: string;
  payment_phone: string;
  amount_kes: number;
  amount_requested_kes?: number;
  amount_paid_kes?: number;
  shortfall_kes?: number;
  reconciliation_status?: 'MATCHED' | 'UNDERPAID' | 'OVERPAID' | 'PENDING';
  transaction_date: string;
  transaction_time: string;
  attachment_name?: string;
  attachment_mime?: string;
  attachment_size_bytes?: number;
  attachment_data_url?: string;
  signed_attachment_preview_url?: string;
  signed_attachment_download_url?: string;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'UNDERPAID';
  verification_mode: 'manual' | 'automated_callback';
  receipt_number?: string;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  internal_notes?: Array<{
    id: string;
    author_id: string;
    author_name: string;
    note: string;
    created_at: string;
  }>;
  audit_trail: Array<{
    action: string;
    actor_id: string;
    actor_name: string;
    actor_role: string;
    details: string;
    timestamp: string;
  }>;
  submitted_at: string;
  updated_at: string;
}

export interface SuspiciousPaymentFlag {
  id: string;
  transaction_reference: string;
  normalized_reference: string;
  attempted_by_user_id: string;
  attempted_by_name: string;
  attempted_appointment_id?: string;
  existing_submission_id?: string;
  existing_booking_reference?: string;
  reason: string;
  status: 'open' | 'reviewed_false_positive' | 'confirmed_fraud';
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  created_at: string;
}

export interface ConsultationPrescriptionItem {
  medicine_name: string;
  brand_name?: string;
  strength: string;
  dosage: string;
  dosage_form?: string;
  dose_amount?: number;
  dose_unit?: string;
  route: string;
  frequency: string;
  duration: string;
  quantity: string | number;
  plain_language_directions?: string;
  refills_count?: number;
  refill_instructions?: string;
  additional_instructions?: string;
}

export interface ConsultationPrescriptionPdfRecord {
  id: string;
  prescription_reference: string;
  verification_code: string;
  appointment_id: string;
  appointment_number: string;
  facility_id: string;
  facility_name: string;
  facility_phone?: string;
  facility_email?: string;
  facility_address?: string;
  facility_license_number?: string;
  patient_id: string;
  patient_number?: string;
  patient_name: string;
  patient_phone?: string;
  patient_dob?: string;
  patient_sex?: string;
  patient_weight_kg?: number;
  patient_address?: string;
  allergy_status?: string;
  patient_allergies?: any[];
  allergy_verified_by?: string;
  allergy_verified_at?: string;
  practitioner_id: string;
  practitioner_name: string;
  practitioner_qualifications: string;
  practitioner_category: string;
  practitioner_reg_number: string;
  practitioner_regulator?: string;
  diagnosis_indication: string;
  general_instructions?: string;
  patient_instructions?: string;
  internal_notes?: string;
  stewardship_override_reason?: string;
  late_signing_reason?: string;
  consultation_date?: string;
  valid_until?: string;
  expires_at?: string;
  medications: ConsultationPrescriptionItem[];
  practitioner_signature: string;
  issued_at: string;
  pdf_base64: string;
  pdf_file_name: string;
  status: 'issued' | 'shared_with_pharmacy' | 'partially_dispensed' | 'dispensed' | 'cancelled' | 'expired' | 'superseded';
  quantity_dispensed_total?: number;
  dispensing_history?: any[];
  cancellation_reason?: string;
  cancelled_by?: string;
  cancelled_at?: string;
  superseded_by_ref?: string;
  supersedes_ref?: string;
  audit_flags?: Record<string, any>;
  safety_compliance_flag?: string;
  shared_pharmacy_ids: string[];
  fulfilment_request_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface PrescriptionFulfilmentRequest {
  id: string;
  request_reference: string;
  prescription_id: string;
  prescription_reference: string;
  verification_code: string;
  ticket_id?: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  target_pharmacy_id: string;
  target_pharmacy_name: string;
  prescriber_name: string;
  prescriber_reg_number: string;
  issuing_facility_name: string;
  medications: ConsultationPrescriptionItem[];
  diagnosis_indication?: string;
  patient_notes?: string;
  consent_confirmed: boolean;
  consent_timestamp: string;
  status: 'Submitted' | 'Reviewing' | 'Quoted' | 'Approved' | 'Packed' | 'Ready / Out for Delivery' | 'Completed' | 'Cancelled';
  created_at: string;
  updated_at: string;
}

export interface ConsultationMessageRecord {
  id: string;
  appointment_id: string;
  facility_id: string;
  sender_type: 'customer' | 'professional' | 'system';
  sender_id: string;
  sender_name: string;
  message_text: string;
  attachment_url?: string;
  sent_at: string;
}

export type CorporateServiceCategory =
  | 'otc_medicines'
  | 'prescription_medicines'
  | 'consultations'
  | 'diagnostics'
  | 'delivery'
  | 'all_services';

export interface CorporateClient {
  id: string;
  facility_id: string;
  facility_name: string;
  organization_name: string;
  registration_number?: string;
  contact_person: string;
  corporate_email: string;
  corporate_phone: string;
  billing_address: string;
  billing_contact?: string;
  payment_terms: string; // e.g. 'Net 15', 'Net 30', 'Prepaid'
  status: 'active' | 'suspended' | 'inactive';
  credit_limit_kes: number;
  current_balance_kes: number;
  total_billed_kes: number;
  total_collected_kes: number;
  effective_date: string;
  contract_attachment_name?: string;
  contract_attachment_data_url?: string;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CorporateMember {
  id: string;
  facility_id: string;
  corporate_client_id: string;
  corporate_client_name: string;
  full_name: string;
  phone: string;
  email?: string;
  employee_member_number?: string;
  department?: string;
  status: 'active' | 'suspended' | 'expired';
  authorized_services: CorporateServiceCategory[];
  benefit_limit_kes?: number; // undefined = uses shared org credit limit only
  used_benefit_kes: number;
  start_date: string;
  expiry_date?: string;
  created_at: string;
  updated_at: string;
}

export interface CorporateServiceEntitlement {
  id: string;
  facility_id: string;
  corporate_client_id: string;
  service_category: CorporateServiceCategory;
  is_authorized: boolean;
  coverage_percentage: number; // 0..100
  copay_percentage: number; // 0..100
  agreed_rate_kes?: number;
  per_visit_cap_kes?: number;
  annual_member_cap_kes?: number;
  created_at: string;
  updated_at: string;
}

export interface CorporateEligibilityCheckResult {
  eligible: boolean;
  reason_code:
    | 'ELIGIBLE'
    | 'NOT_FOUND'
    | 'ORG_INACTIVE'
    | 'MEMBER_SUSPENDED'
    | 'MEMBER_EXPIRED'
    | 'SERVICE_UNAUTHORIZED'
    | 'CREDIT_LIMIT_EXCEEDED'
    | 'MEMBER_BENEFIT_EXCEEDED';
  reason_message: string;
  corporate_client_id?: string;
  organization_name?: string;
  corporate_member_id?: string;
  member_name?: string;
  employee_member_number?: string;
  service_category: string;
  coverage_mode?: 'full' | 'partial';
  coverage_percentage: number;
  gross_amount_kes: number;
  agreed_rate_applied: boolean;
  effective_charge_kes: number;
  corporate_share_kes: number;
  customer_copay_kes: number;
  remaining_org_credit_kes: number;
  remaining_member_limit_kes: number | null;
}

export interface CorporateTransaction {
  id: string;
  facility_id: string;
  facility_name: string;
  corporate_client_id: string;
  organization_name: string;
  corporate_member_id: string;
  member_name: string;
  reference_type: 'otc_order' | 'prescription_order' | 'consultation' | 'service_charge';
  reference_id: string;
  service_category: CorporateServiceCategory | string;
  description: string;
  gross_amount_kes: number;
  corporate_covered_kes: number;
  customer_copay_kes: number;
  status: 'posted' | 'invoiced' | 'settled' | 'reversed';
  invoice_id?: string;
  created_at: string;
}

export interface CorporateInvoice {
  id: string;
  facility_id: string;
  facility_name: string;
  corporate_client_id: string;
  organization_name: string;
  invoice_number: string;
  billing_period_start: string;
  billing_period_end: string;
  transaction_ids: string[];
  total_amount_kes: number;
  amount_paid_kes: number;
  balance_due_kes: number;
  due_date: string;
  status: 'issued' | 'partial' | 'paid' | 'overdue' | 'void';
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CorporatePayment {
  id: string;
  facility_id: string;
  corporate_client_id: string;
  organization_name: string;
  corporate_invoice_id?: string;
  invoice_number?: string;
  amount_kes: number;
  payment_method: 'bank_transfer' | 'mpesa_paybill' | 'cheque' | 'eft' | 'rtgs';
  payment_reference: string;
  paid_at: string;
  recorded_by: string;
  notes?: string;
}

// ==========================================
// FINANCE, WALLET, CORPORATE BILLING, CREDIT & PND TYPES
// ==========================================

export type WalletOwnerType = 'platform' | 'facility' | 'rider';
export type WalletBucket =
  | 'pending_settlement'
  | 'available_balance'
  | 'disputed_amount'
  | 'reserved_withdrawal'
  | 'debt_ledger'
  | 'platform_revenue';

export type LedgerEntryCategory =
  | 'customer_payment_allocation'
  | 'settlement_release'
  | 'platform_commission'
  | 'rider_delivery_earning'
  | 'corporate_service_fee'
  | 'subscription_fee'
  | 'debt_creation'
  | 'debt_recovery'
  | 'dispute_hold'
  | 'dispute_release'
  | 'refund_debit'
  | 'withdrawal_reservation'
  | 'withdrawal_release'
  | 'withdrawal_payout'
  | 'invoice_payment_allocation'
  | 'adjustment_reversal';

export interface FinanceWallet {
  id: string;
  wallet_code: string;
  owner_type: WalletOwnerType;
  owner_id: string;
  owner_name: string;
  facility_type?: 'pharmacy' | 'professional_centre' | 'platform' | 'rider';
  currency: 'KES';
  pending_settlement_kes: number;
  available_balance_kes: number;
  disputed_amount_kes: number;
  reserved_withdrawal_kes: number;
  // Derived: pending_settlement_kes + available_balance_kes + disputed_amount_kes
  total_balance_kes: number;
  withdrawable_balance_kes: number; // available_balance_kes - reserved_withdrawal_kes
  is_pnd_active: boolean;
  status: 'active' | 'restricted_pnd' | 'suspended' | 'closed';
  created_at: string;
  updated_at: string;
}

export interface WalletLedgerEntry {
  id: string;
  entry_ref: string;
  transaction_group_id: string;
  wallet_id: string;
  owner_type: WalletOwnerType;
  owner_id: string;
  owner_name?: string;
  bucket: WalletBucket;
  entry_type: 'credit' | 'debit';
  amount_kes: number;
  balance_after_kes: number;
  category: LedgerEntryCategory;
  source_type: string;
  source_id: string;
  external_reference?: string;
  narration: string;
  created_by_id: string;
  created_by_role: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface WalletHold {
  id: string;
  hold_ref: string;
  wallet_id: string;
  owner_id: string;
  hold_type: 'dispute_hold' | 'withdrawal_reservation' | 'compliance_hold' | 'recovery_hold';
  amount_kes: number;
  remaining_amount_kes: number;
  source_bucket: 'pending_settlement' | 'available_balance';
  reference_type: string;
  reference_id: string;
  reason: string;
  status: 'active' | 'partially_released' | 'released' | 'applied_to_refund' | 'applied_to_payout';
  created_by_id: string;
  released_by_id?: string;
  released_at?: string;
  created_at: string;
  updated_at: string;
}

export interface SettlementTransaction {
  id: string;
  settlement_ref: string;
  wallet_id: string;
  owner_type: 'facility' | 'rider';
  owner_id: string;
  owner_name?: string;
  source_payment_id: string;
  source_type: 'customer_order' | 'consultation_appointment' | 'delivery_task' | 'corporate_copay' | 'sasapay_invoice';
  source_id: string;
  gross_amount_kes: number;
  platform_fee_kes: number;
  rider_share_kes: number;
  net_wallet_credit_kes: number;
  holding_hours: number;
  hold_started_at: string;
  release_eligible_at: string;
  released_at?: string;
  status: 'pending_settlement' | 'released' | 'disputed_hold' | 'refunded' | 'cancelled';
  dispute_hold_kes: number;
  retry_count: number;
  last_error?: string;
  created_at: string;
  updated_at: string;
}

export interface FinanceDispute {
  id: string;
  dispute_code: string;
  settlement_id?: string;
  wallet_id: string;
  facility_id: string;
  facility_name?: string;
  customer_id?: string;
  customer_name?: string;
  order_or_appointment_id: string;
  disputed_amount_kes: number;
  original_bucket: 'pending_settlement' | 'available_balance' | 'post_withdrawal_liability';
  recovery_liability_kes: number;
  reason: string;
  evidence_urls: string[];
  status: 'open' | 'under_review' | 'resolved_refund_customer' | 'resolved_release_facility' | 'closed';
  opened_by_id: string;
  opened_by_role: string;
  resolved_by_id?: string;
  resolved_by_role?: string;
  resolution_notes?: string;
  resolved_at?: string;
  created_at: string;
  updated_at: string;
}

export interface FinancePaymentDestination {
  id: string;
  owner_type: 'facility' | 'rider';
  owner_id: string;
  owner_name?: string;
  channel_type: 'mpesa_paybill' | 'mpesa_till' | 'mpesa_phone' | 'bank_account';
  account_name: string;
  account_number: string;
  bank_or_provider_name: string;
  branch_or_paybill?: string;
  verification_status: 'pending' | 'verified' | 'rejected';
  verified_by_id?: string;
  verified_at?: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface WithdrawalRequest {
  id: string;
  withdrawal_ref: string;
  wallet_id: string;
  owner_type: 'facility' | 'rider';
  owner_id: string;
  owner_name: string;
  destination_id: string;
  destination_summary?: string;
  requested_amount_kes: number;
  fee_kes: number;
  net_payout_kes: number;
  hold_id?: string;
  batch_id?: string;
  status:
    | 'pending_approval'
    | 'approved_queued_for_batch'
    | 'batch_exported'
    | 'paid'
    | 'rejected'
    | 'cancelled'
    | 'failed';
  requested_by_id: string;
  requested_by_name?: string;
  approved_by_id?: string;
  approved_by_name?: string;
  payout_reference?: string;
  rejection_reason?: string;
  requested_at: string;
  approved_at?: string;
  paid_at?: string;
  created_at: string;
  updated_at: string;
}

export interface WithdrawalBatchItem {
  id: string;
  batch_id: string;
  withdrawal_id: string;
  withdrawal_ref: string;
  owner_type: 'facility' | 'rider';
  owner_name: string;
  channel_type: string;
  account_number: string;
  bank_or_provider_name: string;
  amount_kes: number;
  payout_reference?: string;
  status: 'queued' | 'paid' | 'failed';
}

export interface WithdrawalBatch {
  id: string;
  batch_number: string;
  total_requests: number;
  total_amount_kes: number;
  status: 'draft' | 'exported' | 'partially_paid' | 'completed';
  items: WithdrawalBatchItem[];
  generated_by_id: string;
  generated_by_name: string;
  completed_by_id?: string;
  generated_at: string;
  completed_at?: string;
}

export type FacilityFeeStructure = 'percentage' | 'fixed' | 'monthly_subscription' | 'combined';

export interface FacilityBillingProfile {
  id: string;
  facility_id: string;
  facility_name: string;
  facility_type: 'pharmacy' | 'professional_centre';
  corporate_billing_enabled: boolean;
  corporate_agreement_ref?: string;
  fee_structure: FacilityFeeStructure;
  corporate_commission_pct: number;
  corporate_fixed_fee_kes: number;
  monthly_subscription_fee_kes: number;
  customer_order_commission_pct: number;
  consultation_commission_pct: number;
  billing_frequency: 'immediate' | 'weekly' | 'monthly';
  invoice_due_days: number;
  credit_limit_kes: number;
  grace_period_days: number;
  overdraft_allowed: boolean;
  pnd_trigger_threshold_kes: number;
  auto_pnd_on_breach: boolean;
  auto_lift_pnd_on_clearance: boolean;
  partial_debt_recovery_pct: number;
  version_no: number;
  effective_from: string;
  updated_by_id: string;
  updated_by_name?: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformFeeRuleHistory {
  id: string;
  facility_id: string;
  version_no: number;
  fee_structure: FacilityFeeStructure;
  corporate_commission_pct: number;
  corporate_fixed_fee_kes: number;
  monthly_subscription_fee_kes: number;
  customer_order_commission_pct: number;
  consultation_commission_pct: number;
  credit_limit_kes: number;
  grace_period_days: number;
  change_reason: string;
  changed_by_id: string;
  changed_by_name: string;
  effective_from: string;
  created_at: string;
}

export interface FacilityCreditAccount {
  id: string;
  facility_id: string;
  facility_name: string;
  approved_credit_limit_kes: number;
  current_debt_kes: number;
  overdue_debt_kes: number;
  available_credit_kes: number;
  grace_period_days: number;
  overdraft_allowed: boolean;
  oldest_unpaid_debt_at?: string;
  credit_status: 'in_good_standing' | 'near_limit' | 'limit_exceeded' | 'overdue_pnd' | 'suspended';
  updated_at: string;
}

export interface FacilityDebtLedgerEntry {
  id: string;
  debt_ref: string;
  facility_id: string;
  facility_name: string;
  entry_type: 'debt_incurred' | 'debt_recovered_from_wallet' | 'debt_cleared_via_invoice' | 'debt_adjustment';
  amount_kes: number;
  balance_after_kes: number;
  source_type: string;
  source_id: string;
  due_at?: string;
  notes: string;
  created_by_id: string;
  created_at: string;
}

export interface CorporateServiceFeeRecord {
  id: string;
  tx_ref: string;
  facility_id: string;
  facility_name: string;
  corporate_client_id: string;
  corporate_client_name: string;
  corporate_member_id: string;
  member_name: string;
  service_type: string;
  service_reference_id: string;
  gross_amount_kes: number;
  corporate_covered_kes: number;
  customer_copay_kes: number;
  fee_structure_applied: FacilityFeeStructure;
  fee_rate_snapshot: Record<string, any>;
  platform_fee_kes: number;
  fee_collected_from_wallet_kes: number;
  fee_recorded_as_debt_kes: number;
  status: 'completed' | 'invoiced' | 'settled' | 'reversed';
  completed_at: string;
  created_at: string;
}

export interface FacilityInvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_amount_kes: number;
  total_amount_kes: number;
  source_tx_id?: string;
}

export interface FacilityPlatformInvoice {
  id: string;
  invoice_number: string;
  facility_id: string;
  facility_name: string;
  invoice_type: 'corporate_commission' | 'subscription' | 'combined_platform_dues';
  billing_period_start: string;
  billing_period_end: string;
  items: FacilityInvoiceItem[];
  subtotal_kes: number;
  tax_kes: number;
  total_amount_kes: number;
  amount_paid_kes: number;
  balance_due_kes: number;
  due_date: string;
  grace_expires_date: string;
  status: 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled' | 'under_review';
  issued_by_id: string;
  issued_by_name?: string;
  issued_at: string;
  paid_at?: string;
  created_at: string;
  updated_at: string;
}

export interface FacilityInvoicePaymentSubmission {
  id: string;
  submission_ref: string;
  invoice_id: string;
  invoice_number: string;
  facility_id: string;
  facility_name: string;
  submitted_amount_kes: number;
  verified_amount_kes?: number;
  payment_channel: 'mpesa_paybill' | 'bank_transfer' | 'eft_rtgs' | 'sasapay' | 'wallet_offset';
  payment_provider?: string;
  paybill_number?: string;
  paybill_account?: string;
  external_payment_ref: string;
  evidence_url?: string;
  evidence_filename?: string;
  status: 'submitted_pending_verification' | 'verified_and_allocated' | 'rejected' | 'evidence_requested';
  submitted_by_id: string;
  submitted_by_name: string;
  verified_by_id?: string;
  verified_by_name?: string;
  verification_notes?: string;
  allocated_at?: string;
  created_at: string;
  updated_at: string;
}

export interface FacilityAccountRestriction {
  id: string;
  restriction_ref: string;
  facility_id: string;
  facility_name: string;
  restriction_type: 'post_no_debit' | 'withdrawal_freeze' | 'credit_freeze';
  trigger_reason:
    | 'credit_limit_exceeded'
    | 'overdue_invoice_past_grace'
    | 'debt_recovery_breach'
    | 'manual_superadmin_hold'
    | 'fraud_dispute_review';
  reason_details: string;
  debt_at_trigger_kes: number;
  invoice_ref?: string;
  is_active: boolean;
  activated_by_id: string;
  activated_by_name: string;
  activated_at: string;
  lifted_by_id?: string;
  lifted_by_name?: string;
  lift_reason?: string;
  lifted_at?: string;
  created_at: string;
}

export type ReconciliationDiscrepancyType =
  | 'matched'
  | 'payment_confirmed_not_credited'
  | 'order_delivered_no_settlement'
  | 'pending_settlement_past_holding'
  | 'corporate_fee_uncollected'
  | 'invoice_paid_not_cleared'
  | 'pnd_active_debt_zero'
  | 'debt_overdue_no_pnd'
  | 'dispute_mismatch'
  | 'duplicate_payment_callback'
  | 'withdrawal_payout_mismatch'
  | 'ledger_balance_mismatch'
  | 'orphaned_transaction';

export interface FinancialReconciliationItem {
  id: string;
  reconciliation_ref: string;
  run_id: string;
  discrepancy_type: ReconciliationDiscrepancyType;
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  facility_id?: string;
  facility_name?: string;
  entity_type: string;
  entity_id: string;
  expected_kes: number;
  actual_kes: number;
  variance_kes: number;
  status: 'Matched' | 'Unmatched' | 'Partially Matched' | 'Duplicate' | 'Under Investigation' | 'Resolved';
  details: string;
  resolution_notes?: string;
  resolved_by_id?: string;
  resolved_at?: string;
  created_at: string;
}

export interface FinanceAuditLog {
  id: string;
  event_type: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  facility_id?: string;
  entity_type: string;
  entity_id: string;
  summary: string;
  before_state?: Record<string, any>;
  after_state?: Record<string, any>;
  ip_address?: string;
  created_at: string;
}

export interface SettlementJobLog {
  id: string;
  run_ref: string;
  trigger_mode: 'scheduled' | 'manual' | 'retry';
  checked_count: number;
  released_count: number;
  recovered_debt_count: number;
  released_amount_kes: number;
  recovered_debt_kes: number;
  failed_count: number;
  status: 'completed' | 'completed_with_errors' | 'failed';
  error_summary?: string;
  started_at: string;
  completed_at: string;
}

export interface FinanceSettingsVersion {
  id: string;
  version_no: number;
  default_holding_hours: number;
  default_customer_commission_pct: number;
  default_consultation_commission_pct: number;
  default_corporate_commission_pct: number;
  default_credit_limit_kes: number;
  default_grace_period_days: number;
  min_withdrawal_kes: number;
  auto_pnd_enabled: boolean;
  auto_debt_recovery_enabled: boolean;
  updated_by_id: string;
  updated_by_name: string;
  change_reason: string;
  is_current: boolean;
  created_at: string;
}

// =============================================================================
// NON-PHARMACY HEALTHCARE FACILITIES SUBSCRIPTION & BILLING MODULE TYPES
// =============================================================================

export type NonPharmacyFacilityCategory = 'individual' | 'professional_centre' | 'enterprise';

export type NonPharmacyBillingCycle = 'monthly' | 'quarterly' | 'annual';

export type NonPharmacySubscriptionStatus =
  | 'FREE TRIAL'
  | 'ACTIVE'
  | 'PAYMENT PENDING'
  | 'PAYMENT VERIFICATION PENDING'
  | 'EXPIRING SOON'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'CANCELLED';

export type NonPharmacyFeatureKey =
  | 'verified_professional_profile'
  | 'marketplace_listing'
  | 'appointment_scheduling'
  | 'physical_consultation_booking'
  | 'phone_consultation_booking'
  | 'video_consultation_booking'
  | 'chat_consultation_booking'
  | 'patient_directory'
  | 'basic_consultation_management'
  | 'payment_collection'
  | 'basic_revenue_reports'
  | 'appointment_notifications'
  | 'centralised_reception'
  | 'staff_role_management'
  | 'shared_calendar'
  | 'multiple_service_categories'
  | 'followup_management'
  | 'payment_tracking'
  | 'invoice_management'
  | 'centre_level_analytics'
  | 'customer_communication_tools'
  | 'advanced_scheduling'
  | 'room_resource_allocation'
  | 'advanced_revenue_analytics'
  | 'practitioner_performance_reporting'
  | 'corporate_management'
  | 'automated_reminders'
  | 'advanced_followup_workflows'
  | 'priority_support'
  | 'multi_branch_management'
  | 'centralised_admin'
  | 'consolidated_reporting'
  | 'advanced_role_permissions'
  | 'corporate_institutional_billing'
  | 'api_integrations'
  | 'custom_configurations'
  | 'dedicated_account_management'
  | 'custom_onboarding';

export interface NonPharmacyFeatureDefinition {
  key: NonPharmacyFeatureKey;
  name: string;
  category: 'core' | 'operations' | 'analytics' | 'enterprise';
  description: string;
  minimum_plan_code: string;
  is_active: boolean;
}

export interface NonPharmacySubscriptionPlan {
  id: string;
  code: string;
  name: string;
  tagline: string;
  supported_categories: NonPharmacyFacilityCategory[];
  monthly_price_kes: number;
  quarterly_price_kes: number;
  annual_price_kes: number;
  is_custom_quoted?: boolean;
  flagship_recommended?: boolean;
  included_practitioners: number;
  included_branches: number;
  extra_practitioner_fee_kes: number;
  extra_branch_fee_kes: number;
  trial_days_default: number;
  grace_period_days_default: number;
  sms_monthly_credits: number;
  whatsapp_monthly_credits: number;
  promo_discount_pct?: number;
  promo_label?: string;
  features: Record<string, boolean>;
  feature_highlights: string[];
  status: 'active' | 'inactive' | 'archived';
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface NonPharmacyAddonCatalogItem {
  id: string;
  code: 'extra_practitioner' | 'extra_branch' | 'standard_onboarding' | 'custom_integration' | 'sms_whatsapp_bundle';
  name: string;
  billing_type: 'recurring_monthly' | 'one_time' | 'quotation' | 'usage_based';
  unit_price_kes: number;
  unit_label: string;
  description: string;
  is_active: boolean;
}

export interface FacilitySubscription {
  id: string;
  facility_id: string;
  facility_name: string;
  facility_code: string;
  facility_category: NonPharmacyFacilityCategory;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  status: NonPharmacySubscriptionStatus;
  billing_cycle: NonPharmacyBillingCycle;
  currency: 'KES';
  base_price_kes: number;
  grandfathered_price_locked: boolean;
  grandfathered_snapshot?: {
    plan_code: string;
    plan_name: string;
    monthly_price_kes: number;
    quarterly_price_kes: number;
    annual_price_kes: number;
    included_practitioners: number;
    included_branches: number;
    extra_practitioner_fee_kes: number;
    extra_branch_fee_kes: number;
    features: Record<string, boolean>;
    locked_at: string;
  };
  promo_discount_pct: number;
  included_practitioners: number;
  extra_practitioner_seats: number;
  extra_practitioner_unit_fee_kes: number;
  included_branches: number;
  extra_branches: number;
  extra_branch_unit_fee_kes: number;
  custom_practitioner_limit?: number | null;
  custom_branch_limit?: number | null;
  total_recurring_kes: number;
  has_ever_activated: boolean;
  start_date: string;
  renewal_date: string;
  trial_ends_at?: string;
  grace_period_days: number;
  grace_ends_at?: string;
  is_read_only_restricted: boolean;
  marketplace_visible: boolean;
  scheduled_downgrade?: {
    target_plan_id: string;
    target_plan_code: string;
    target_plan_name: string;
    target_billing_cycle: NonPharmacyBillingCycle;
    effective_date: string;
    requested_at: string;
    requested_by_id: string;
    requested_by_name: string;
  };
  override_features?: Record<string, boolean>;
  suspended_reason?: string;
  suspended_at?: string;
  cancelled_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface FacilitySubscriptionEntitlement {
  facility_id: string;
  subscription_id: string;
  plan_code: string;
  plan_name: string;
  status: NonPharmacySubscriptionStatus;
  is_read_only_restricted: boolean;
  in_grace_period: boolean;
  grace_days_remaining: number;
  marketplace_visible: boolean;
  practitioners_used: number;
  practitioners_limit: number;
  practitioners_remaining: number;
  branches_used: number;
  branches_limit: number;
  branches_remaining: number;
  features: Record<string, boolean>;
  updated_at: string;
}

export interface NonPharmacySubscriptionAddonPurchase {
  id: string;
  subscription_id: string;
  facility_id: string;
  addon_code: NonPharmacyAddonCatalogItem['code'];
  name: string;
  quantity: number;
  unit_price_kes: number;
  total_kes: number;
  billing_cycle: NonPharmacyBillingCycle;
  status: 'active' | 'pending_verification' | 'rejected' | 'cancelled';
  activated_at?: string;
  created_at: string;
}

export interface NonPharmacySubscriptionPayment {
  id: string;
  subscription_id: string;
  facility_id: string;
  facility_name: string;
  invoice_id: string;
  change_request_id?: string;
  payment_method: 'mpesa' | 'bank_transfer' | 'card' | 'enterprise_invoice';
  transaction_reference: string;
  amount_expected_kes: number;
  amount_paid_kes: number;
  currency: 'KES';
  payer_name: string;
  payer_phone: string;
  evidence_notes?: string;
  status: 'pending_verification' | 'verified' | 'rejected';
  submitted_by_id: string;
  submitted_by_name: string;
  submitted_at: string;
  verified_by_id?: string;
  verified_by_name?: string;
  verified_at?: string;
  rejection_reason?: string;
}

export interface NonPharmacySubscriptionInvoice {
  id: string;
  invoice_number: string;
  subscription_id: string;
  facility_id: string;
  facility_name: string;
  facility_code: string;
  billing_cycle: NonPharmacyBillingCycle;
  period_start: string;
  period_end: string;
  due_date: string;
  items: Array<{
    description: string;
    quantity: number;
    unit_price_kes: number;
    total_kes: number;
  }>;
  subtotal_kes: number;
  discount_kes: number;
  tax_kes: number;
  total_kes: number;
  amount_paid_kes: number;
  balance_due_kes: number;
  currency: 'KES';
  status: 'ISSUED' | 'PENDING_VERIFICATION' | 'PAID' | 'OVERDUE' | 'VOID';
  payment_reference?: string;
  paid_at?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionChangeRequest {
  id: string;
  subscription_id: string;
  facility_id: string;
  facility_name: string;
  request_type: 'initial_activation' | 'upgrade' | 'downgrade' | 'renewal' | 'addon_purchase' | 'enterprise_quote';
  current_plan_code: string;
  current_plan_name: string;
  target_plan_code: string;
  target_plan_name: string;
  target_billing_cycle: NonPharmacyBillingCycle;
  extra_practitioner_seats_delta: number;
  extra_branches_delta: number;
  itemized_charges: Array<{ label: string; quantity?: number; unit_price_kes?: number; amount_kes: number }>;
  prorated_credit_kes: number;
  total_due_kes: number;
  effective_mode: 'on_payment_verification' | 'end_of_cycle' | 'on_approval';
  effective_date: string;
  payment_id?: string;
  invoice_id?: string;
  status: 'pending_payment' | 'pending_verification' | 'scheduled' | 'approved' | 'rejected' | 'cancelled';
  requested_by_id: string;
  requested_by_name: string;
  requested_at: string;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  review_notes?: string;
}

export interface SubscriptionAuditLog {
  id: string;
  facility_id: string;
  facility_name: string;
  subscription_id?: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  details: string;
  before_state?: Record<string, any>;
  after_state?: Record<string, any>;
  created_at: string;
}

export interface SubscriptionNotificationRecord {
  id: string;
  facility_id: string;
  facility_name: string;
  subscription_id: string;
  recipient_role: 'facility_admin' | 'superadmin';
  notification_type:
    | 'expiry_7d'
    | 'expiry_final'
    | 'grace_started'
    | 'restricted_readonly'
    | 'payment_submitted'
    | 'payment_verified'
    | 'payment_rejected'
    | 'upgrade_approved'
    | 'downgrade_scheduled'
    | 'trial_started'
    | 'suspended'
    | 'reactivated';
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface MarketplaceFeeConfig {
  id: string;
  platform_sourced_fee_pct: number;
  independent_booking_fee_pct: number;
  gateway_processing_note: string;
  vat_inclusive: boolean;
  effective_from: string;
  updated_by_id: string;
  updated_by_name: string;
  updated_at: string;
}

export interface MarketplaceFeeAuditRecord {
  id: string;
  appointment_id: string;
  facility_id: string;
  facility_name: string;
  booking_source: 'afyaconnect_marketplace' | 'independent_direct';
  gross_amount_kes: number;
  fee_pct_applied: number;
  platform_fee_kes: number;
  net_facility_kes: number;
  gateway_note: string;
  created_at: string;
}

// ==========================================
// PROFESSIONAL CENTRE RBAC & CLINICAL PRIVACY FRAMEWORK
// ==========================================

export type FacilityCategoryType = 'PHARMACY' | 'PROFESSIONAL_CENTRE';

export type CentreRoleCode =
  | 'centre_owner'
  | 'centre_admin'
  | 'clinical_director'
  | 'clinical_counselling_manager'
  | 'receptionist'
  | 'intake_officer'
  | 'intake_counsellor'
  | 'professional'
  | 'clinical_support_assistant'
  | 'centre_finance_officer'
  | 'customer_care_officer'
  | 'corporate_account_manager'
  | 'reports_compliance_officer';

export type PractitionerSubtype =
  | 'General Practitioner'
  | 'Clinical Officer'
  | 'Nurse'
  | 'Clinical Pharmacist'
  | 'Nutritionist & Dietitian'
  | 'Psychologist'
  | 'Counsellor'
  | 'Other approved healthcare practitioners';

export type CentrePermissionCategory =
  | 'dashboard'
  | 'facility_management'
  | 'staff_management'
  | 'practitioner_management'
  | 'credential_upload'
  | 'credential_review'
  | 'availability_update'
  | 'departments'
  | 'appointments'
  | 'patient_registration'
  | 'clinical_triage'
  | 'patient_records'
  | 'clinical_consultations'
  | 'prescriptions'
  | 'laboratory_requests'
  | 'counselling_therapy'
  | 'corporate_clients'
  | 'employee_enrolment'
  | 'corporate_wellness'
  | 'billing'
  | 'payments'
  | 'reports'
  | 'audit_logs'
  | 'settings';

export type PermissionAction = 'CREATE' | 'READ' | 'UPDATE' | 'DELETE' | 'APPROVE' | 'EXPORT';

export type RecordScope =
  | 'own_records'
  | 'assigned_patients'
  | 'assigned_department'
  | 'entire_facility'
  | 'assigned_corporate_account';

export interface CentrePermissionEntry {
  category: CentrePermissionCategory;
  actions: PermissionAction[];
  scope: RecordScope;
  clinical_restricted?: boolean;
  notes?: string;
}

export interface CentreRoleDefinition {
  id: string;
  role_code: CentreRoleCode;
  display_name: string;
  facility_type: 'PROFESSIONAL_CENTRE';
  description: string;
  is_system_role: boolean;
  is_clinical_role: boolean;
  requires_owner_approval_to_assign: boolean;
  sensitive_data_clearance: 'none' | 'intake_vitals' | 'assigned_clinical' | 'clinical_governance';
  default_permissions: CentrePermissionEntry[];
  updated_at: string;
  updated_by?: string;
}

export interface CentreDepartment {
  id: string;
  facility_id: string;
  name: string;
  code: string;
  category: 'medical' | 'counselling_mental_health' | 'nutrition' | 'laboratory' | 'operations' | 'corporate_wellness';
  head_user_id?: string;
  head_name?: string;
  branch_id?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FacilityUserAssignment {
  id: string;
  user_id: string;
  facility_id: string;
  facility_type: FacilityCategoryType;
  role_code: Role;
  practitioner_subtype?: PractitionerSubtype;
  professional_designation?: string;
  clinical_discipline?: string;
  department_ids: string[];
  branch_ids: string[];
  assigned_corporate_client_ids: string[];
  custom_permission_overrides?: CentrePermissionEntry[];
  status: 'active' | 'pending_invitation' | 'suspended' | 'deactivated';
  assigned_by_id: string;
  assigned_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface SensitiveRoleChangeRequest {
  id: string;
  facility_id: string;
  facility_name?: string;
  target_user_id: string;
  target_user_email?: string;
  target_user_name: string;
  current_role: Role;
  requested_role: Role;
  requested_overrides?: CentrePermissionEntry[];
  justification: string;
  requested_by_id: string;
  requested_by_name: string;
  status: 'pending_owner_approval' | 'pending_superadmin_approval' | 'approved' | 'rejected';
  requires_superadmin_approval?: boolean;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  review_notes?: string;
  created_at: string;
  reviewed_at?: string;
}

export interface StaffInvitationRecord {
  id: string;
  user_id: string;
  facility_id: string;
  facility_name?: string;
  email: string;
  full_name: string;
  role?: Role;
  role_code?: Role;
  invited_role?: Role;
  application_role?: string | null;
  practitioner_subtype?: string;
  clinical_discipline?: string;
  token_hash: string;
  purpose?: 'staff_invite' | 'practitioner_invite' | 'password_reset';
  status?: 'PENDING' | 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';
  delivery_status: 'PENDING' | 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'EXPIRED' | 'ACCEPTED';
  provider?: string;
  provider_message_id?: string;
  error_code?: string;
  last_error_code?: string;
  error_message?: string;
  delivery_error?: string;
  attempt_count: number;
  last_attempt_at?: string;
  last_sent_at?: string;
  sent_at?: string;
  accepted_at?: string;
  used_at?: string;
  expires_at: string;
  invited_by_id?: string;
  invited_by_name?: string;
  created_by?: string;
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
}

export interface AdminApprovalRequestRecord {
  id: string;
  facility_id: string;
  facility_name: string;
  request_type: 'create_facility_admin' | 'promote_facility_admin';
  target_user_id?: string;
  target_email: string;
  target_name: string;
  target_phone?: string;
  current_role?: Role;
  requested_role: Role;
  justification?: string;
  department_ids?: string[];
  requested_by_id: string;
  requested_by_name: string;
  requested_by_email?: string;
  status: 'PENDING_SUPERADMIN_APPROVAL' | 'APPROVED' | 'REJECTED';
  reviewed_by?: string;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  review_notes?: string;
  created_at: string;
  reviewed_at?: string;
  updated_at?: string;
}

export interface IdentityAuditLogRecord {
  id: string;
  facility_id?: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action:
    | 'STAFF_CREATED'
    | 'ROLE_ASSIGNED'
    | 'ROLE_CHANGED'
    | 'ADMIN_APPROVAL_REQUESTED'
    | 'ADMIN_APPROVAL_GRANTED'
    | 'ADMIN_APPROVAL_REJECTED'
    | 'ADMIN_APPROVED'
    | 'ADMIN_REJECTED'
    | 'WELCOME_EMAIL_SENT'
    | 'WELCOME_EMAIL_FAILED'
    | 'INVITATION_ACCEPTED'
    | 'PASSWORD_SET'
    | 'PASSWORD_RESET_REQUESTED'
    | 'ACCOUNT_SUSPENDED'
    | 'ACCOUNT_DEACTIVATED'
    | 'ACCOUNT_REACTIVATED'
    | 'USER_SUSPENDED'
    | 'USER_DEACTIVATED'
    | 'USER_REACTIVATED'
    | 'LOGIN_SUCCESS'
    | 'LOGIN_DENIED'
    | 'UNAUTHORIZED_ACCESS_BLOCKED'
    | 'ACCOUNT_RECONCILED'
    | 'IDENTITY_RECONCILED';
  target_user_id?: string;
  target_email?: string;
  details: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface StaffLinkageSummary {
  facility_id: string;
  subscription_count: number;
  subscription_status: string;
  total_staff_records: number;
  linked_auth_accounts: number;
  active_accounts: number;
  pending_invitations: number;
  suspended_accounts: number;
  deactivated_accounts: number;
  practitioner_profiles_count: number;
  unlinked_profiles_count: number;
}

export interface ClinicalBreakGlassGrant {
  id: string;
  facility_id: string;
  user_id: string;
  user_name: string;
  user_role: Role;
  patient_id?: string;
  appointment_id?: string;
  reason: string;
  granted_at: string;
  expires_at: string;
  revoked_at?: string;
  ip_address: string;
  device_info?: string;
  alert_dispatched: boolean;
}

export interface CentrePatientRegistration {
  id: string;
  facility_id: string;
  patient_number: string;
  customer_id?: string;
  linked_appointment_id?: string;
  linked_appointment_number?: string;
  linked_bookings?: Array<{
    id: string;
    appointment_number: string;
    scheduled_date: string;
    scheduled_time: string;
    status: string;
    payment_status: string;
    consultation_mode: string;
    professional_id?: string;
    professional_name: string;
    service_name?: string;
    fee_kes: number;
    mpesa_receipt_number?: string;
    payment_reference?: string;
  }>;
  full_name: string;
  phone: string;
  email?: string;
  date_of_birth?: string;
  gender?: string;
  national_id_masked?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  corporate_client_id?: string;
  corporate_client_name?: string;
  department_id?: string;
  assigned_practitioner_id?: string;
  assigned_practitioner_name?: string;
  intake_status: 'registered' | 'triage_completed' | 'in_care' | 'discharged';
  intake_vitals?: {
    systolic_bp?: number;
    diastolic_bp?: number;
    pulse_bpm?: number;
    temperature_c?: number;
    weight_kg?: number;
    triage_priority?: 'routine' | 'priority' | 'urgent';
    triage_notes?: string;
    recorded_by_name?: string;
    recorded_at?: string;
  };
  // Unified Patient Registration Extensions (Part A §2)
  preferred_name?: string;
  gender_identity?: string;
  id_document_type?: 'national_id' | 'passport' | 'alien_id' | 'birth_certificate' | 'other';
  national_id?: string;
  nationality?: string;
  alternative_phone?: string;
  residential_location?: string;
  county?: string;
  sub_county_or_town?: string;
  preferred_communication_channel?: 'sms' | 'whatsapp' | 'email' | 'phone_call';
  emergency_contact_relationship?: string;
  emergency_contact_reachable?: boolean;
  // Patient-reported medical fields (treated as patient-reported until clinically verified)
  patient_reported_medical_info?: {
    known_allergies?: string;
    existing_conditions?: string;
    current_medication?: string;
    medical_alerts?: string;
    previous_patient_reference?: string;
    is_clinically_verified?: boolean;
    verified_by_id?: string;
    verified_by_name?: string;
    verified_at?: string;
  };
  registration_source?: 'patient_portal' | 'facility_reception' | 'walk_in' | 'appointment' | 'corporate_enrolment' | 'emergency_override';
  registering_user_id?: string;
  registering_user_name?: string;
  preferred_facility_id?: string;
  patient_status?: 'active' | 'provisional_emergency' | 'inactive' | 'merged';
  merged_into_patient_id?: string;
  identity_verified?: boolean;
  identity_verified_by?: string;
  identity_verified_at?: string;
  // Minor & vulnerable patient guardian details (§2.3)
  is_minor_or_vulnerable?: boolean;
  guardian_details?: {
    guardian_name: string;
    relationship_to_patient: string;
    guardian_phone: string;
    guardian_email?: string;
    consent_authority_status: 'verified' | 'pending_verification' | 'emergency_implied';
    documentation_reference?: string;
    adolescent_confidentiality_restricted?: boolean;
  };
  consent_status?: 'complete' | 'partial' | 'pending' | 'emergency_deferred';
  structured_consents?: Array<{
    purpose:
      | 'patient_registration'
      | 'personal_info_processing'
      | 'clinical_consultation'
      | 'professional_sharing'
      | 'telehealth_consultation'
      | 'communications_reminders'
      | 'guardian_consent';
    granted: boolean;
    version: string;
    captured_at: string;
    captured_by_name: string;
    signatory_name: string;
    signatory_capacity: 'patient' | 'guardian' | 'authorised_representative';
    capture_method: 'patient_portal' | 'digital_signature' | 'verbal_witnessed' | 'paper_scan';
  }>;
  created_by_id: string;
  created_at: string;
  updated_at: string;
}

export interface CentreClinicalRecord {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  appointment_id?: string;
  department_id?: string;
  practitioner_id: string;
  practitioner_name: string;
  practitioner_subtype?: PractitionerSubtype;
  record_type: 'consultation' | 'clinical_governance_review' | 'follow_up_plan';
  chief_complaint: string;
  clinical_findings: string;
  diagnosis_summary: string;
  icd10_code?: string;
  confidential_clinical_notes: string;
  treatment_plan: string;
  follow_up_date?: string;
  follow_up_instructions?: string;
  is_locked?: boolean;
  completed_at?: string;
  addenda?: ClinicalNoteAddendum[];
  reviewed_by_director_id?: string;
  reviewed_by_director_name?: string;
  reviewed_at?: string;
  audio_transcript?: string;
  ai_generated_summary?: string;
  ai_transcription_model?: string;
  ai_summary_model?: string;
  consultant_reviewed_at?: string;
  consultant_edited?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CentrePrescriptionRecord {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  appointment_id?: string;
  prescriber_id: string;
  prescriber_name: string;
  prescriber_subtype?: PractitionerSubtype;
  medications: Array<{
    drug_name: string;
    strength: string;
    dosage: string;
    duration_days: number;
    instructions: string;
  }>;
  clinical_indication?: string;
  status: 'draft' | 'issued' | 'approved' | 'dispensed' | 'cancelled';
  approved_by_id?: string;
  created_at: string;
  updated_at: string;
}

export interface CentreLabRequestRecord {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  appointment_id?: string;
  requested_by_id: string;
  requested_by_name: string;
  test_panel: string;
  urgency: 'routine' | 'urgent' | 'stat';
  specimen_type?: string;
  specimen_collected_at?: string;
  specimen_collected_by?: string;
  clinical_findings?: string;
  status: 'ordered' | 'sample_collected' | 'in_lab' | 'results_ready' | 'reviewed';
  created_at: string;
  updated_at: string;
}

export interface CentreCounsellingRecord {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  appointment_id?: string;
  clinician_id: string;
  clinician_name: string;
  clinician_subtype?: PractitionerSubtype;
  modality: 'individual_therapy' | 'couples_therapy' | 'group_wellness' | 'psychological_assessment';
  session_number: number;
  session_theme: string;
  confidential_therapy_notes: string;
  risk_assessment_level: 'low' | 'moderate' | 'high';
  next_session_date?: string;
  audio_transcript?: string;
  ai_generated_summary?: string;
  ai_transcription_model?: string;
  ai_summary_model?: string;
  consultant_reviewed_at?: string;
  consultant_edited?: boolean;
  share_with_care_team?: boolean;
  created_at: string;
  updated_at: string;
}

export interface CorporateWellnessPackage {
  id: string;
  facility_id: string;
  corporate_client_id: string;
  corporate_client_name: string;
  package_name: string;
  covered_services: string[];
  annual_benefit_per_employee_kes: number;
  sessions_per_employee: number;
  cohort_department?: string;
  status: 'active' | 'paused' | 'expired';
  start_date: string;
  end_date?: string;
  created_by_id: string;
  created_at: string;
  updated_at: string;
}

export interface CentreRbacAuditLog {
  id: string;
  facility_id: string;
  facility_name?: string;
  user_id: string;
  user_name: string;
  user_role: Role;
  action: string;
  resource: CentrePermissionCategory | 'break_glass' | 'role_assignment' | 'authentication' | 'audit_logs';
  resource_id?: string;
  outcome: 'allowed' | 'denied';
  access_scope: RecordScope | 'platform' | 'break_glass';
  before_state?: Record<string, any>;
  after_state?: Record<string, any>;
  emergency_reason?: string;
  ip_address: string;
  device_info?: string;
  timestamp: string;
  integrity_hash: string;
}

export interface ResolvedCentreRbacContext {
  facility_id: string;
  facility_type: FacilityCategoryType;
  user_id: string;
  role_code: CentreRoleCode | 'superadmin' | 'admin';
  role_display_name: string;
  practitioner_subtype?: PractitionerSubtype;
  department_ids: string[];
  branch_ids: string[];
  assigned_corporate_client_ids: string[];
  is_clinical_role: boolean;
  can_view_clinical_notes: boolean;
  permissions: CentrePermissionEntry[];
  active_break_glass_grants: ClinicalBreakGlassGrant[];
}

// ==========================================
// KLINIK INTERNAL STAFF & DEPARTMENT ROLE MANAGEMENT
// ==========================================

export type KlinikDepartmentCode =
  | 'business_development'
  | 'customer_success'
  | 'pharmacy_operations'
  | 'logistics_operations'
  | 'clinical_governance'
  | 'finance'
  | 'technology_product'
  | 'hr_administration'
  | (string & {});

export type KlinikPermissionLevel =
  | 'department_head'
  | 'department_officer'
  | 'department_viewer';

export type KlinikPermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'submit'
  | 'approve'
  | 'reject'
  | 'export'
  | 'assign'
  | 'delete';

export type KlinikModuleCode =
  | 'bd_leads'
  | 'bd_prospective_facilities'
  | 'bd_corporate_pipeline'
  | 'bd_contracts'
  | 'cs_onboarding'
  | 'cs_tickets'
  | 'cs_facilities'
  | 'cs_training'
  | 'cs_engagement'
  | 'po_facilities'
  | 'po_fulfilment'
  | 'po_inventory_summaries'
  | 'po_audits'
  | 'po_tickets'
  | 'lo_deliveries'
  | 'lo_partners'
  | 'lo_pod'
  | 'lo_exceptions'
  | 'cg_credentials'
  | 'cg_incidents'
  | 'cg_audits'
  | 'cg_complaints'
  | 'cg_protocols'
  | 'cg_capa'
  | 'cg_clinical_inspection'
  | 'fin_dashboard'
  | 'fin_subscriptions'
  | 'fin_invoices'
  | 'fin_reconciliation'
  | 'fin_wallets'
  | 'fin_refunds_adjustments'
  | 'fin_approvals'
  | 'tech_platform'
  | 'tech_deployments'
  | 'tech_security'
  | 'tech_integrations'
  | 'hr_headcount'
  | 'hr_recruitment'
  | 'hr_performance'
  | 'hr_policies'
  | 'dept_team_management'
  | 'dept_tasks'
  | 'dept_handovers'
  | 'dept_escalations'
  | 'dept_reports';

export interface KlinikModulePermissionEntry {
  module: KlinikModuleCode;
  actions: KlinikPermissionAction[];
}

export interface KlinikDepartment {
  id: string;
  code: KlinikDepartmentCode;
  name: string;
  mandate: string;
  responsibilities: string[];
  access_summary: string[];
  restrictions: string[];
  kpi_definitions: Array<{
    key: string;
    label: string;
    unit: string;
    target_label: string;
  }>;
  head_staff_id?: string;
  head_staff_name?: string;
  reports_to_ceo?: boolean;
  executive_manager_user_id?: string;
  executive_manager_name?: string;
  monthly_budget_kes?: number;
  allowed_modules?: KlinikModuleCode[];
  is_custom?: boolean;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface KlinikDepartmentRoleTemplate {
  id: string;
  department_code: KlinikDepartmentCode;
  permission_level: KlinikPermissionLevel;
  role_title: string;
  description: string;
  permissions: KlinikModulePermissionEntry[];
  updated_at: string;
  updated_by?: string;
}

export interface KlinikTemporaryResponsibility {
  id: string;
  title: string;
  module: KlinikModuleCode;
  actions: KlinikPermissionAction[];
  expires_at: string;
  reason: string;
  granted_by_id: string;
  granted_by_name: string;
  granted_at: string;
  revoked_at?: string;
}

export interface KlinikInternalStaffProfile {
  id: string;
  user_id: string;
  employee_id: string;
  full_name: string;
  official_email: string;
  phone: string;
  department_id: string;
  department_code: KlinikDepartmentCode;
  department_name: string;
  job_title: string;
  permission_level: KlinikPermissionLevel;
  assigned_role_label: string;
  reporting_manager_id?: string;
  reporting_manager_name?: string;
  reporting_manager_role?: Role;
  account_status: 'invited' | 'active' | 'suspended' | 'deactivated';
  profile_photo_url?: string;
  mfa_enabled: boolean;
  invitation_token?: string;
  invitation_expires_at?: string;
  invitation_accepted_at?: string;
  custom_permissions?: KlinikModulePermissionEntry[];
  temporary_responsibilities: KlinikTemporaryResponsibility[];
  date_created: string;
  last_login?: string;
  updated_at: string;
}

export interface KlinikInternalSession {
  id: string;
  token: string;
  user_id: string;
  staff_id: string;
  department_code: KlinikDepartmentCode;
  mfa_verified: boolean;
  revoked: boolean;
  revoked_reason?: string;
  ip_address: string;
  created_at: string;
  expires_at: string;
  last_activity_at: string;
}

export type KlinikHandoverRouteCode =
  | 'bd_to_cs'
  | 'cs_to_pharmacy_ops'
  | 'cs_to_clinical_gov'
  | 'pharmacy_ops_to_logistics'
  | 'logistics_to_cs'
  | 'dept_to_finance'
  | 'clinical_gov_to_dept';

export interface KlinikCrossDeptHandover {
  id: string;
  route_code: KlinikHandoverRouteCode;
  source_department: KlinikDepartmentCode;
  target_department: KlinikDepartmentCode;
  facility_id?: string;
  facility_name?: string;
  order_id?: string;
  subject: string;
  summary: string;
  payload: Record<string, any>;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'submitted' | 'acknowledged' | 'in_progress' | 'completed' | 'rejected';
  submitted_by_staff_id: string;
  submitted_by_name: string;
  assigned_to_staff_id?: string;
  assigned_to_name?: string;
  resolution_notes?: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface KlinikDepartmentTask {
  id: string;
  department_code: KlinikDepartmentCode;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'blocked' | 'completed';
  assigned_to_staff_id?: string;
  assigned_to_name?: string;
  created_by_staff_id: string;
  created_by_name: string;
  related_entity_type?: string;
  related_entity_id?: string;
  due_date?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface KlinikEscalationRecord {
  id: string;
  source_department: KlinikDepartmentCode;
  target_department: KlinikDepartmentCode;
  title: string;
  description: string;
  severity: 'medium' | 'high' | 'critical';
  status: 'open' | 'investigating' | 'capa_issued' | 'resolved' | 'closed';
  related_facility_id?: string;
  related_facility_name?: string;
  raised_by_staff_id: string;
  raised_by_name: string;
  owner_staff_id?: string;
  owner_name?: string;
  corrective_action_notes?: string;
  clinical_oversight_retained: boolean;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
}

export interface KlinikDepartmentAnnouncement {
  id: string;
  department_code: KlinikDepartmentCode | 'all';
  title: string;
  message: string;
  author_id: string;
  author_name: string;
  priority: 'normal' | 'important';
  created_at: string;
}

export interface KlinikInternalNotification {
  id: string;
  recipient_staff_id: string;
  department_code: KlinikDepartmentCode;
  title: string;
  message: string;
  category: 'invitation' | 'task' | 'handover' | 'escalation' | 'approval' | 'security';
  read: boolean;
  reference_id?: string;
  created_at: string;
}

export interface KlinikFinancialApprovalRequest {
  id: string;
  request_type: 'refund' | 'credit_note' | 'commission_adjustment' | 'disbursement' | 'debt_writeoff';
  facility_id?: string;
  facility_name?: string;
  amount_kes: number;
  threshold_kes: number;
  requires_dual_approval: boolean;
  reference_code: string;
  justification: string;
  status: 'pending_approval' | 'approved' | 'rejected' | 'executed';
  prepared_by_staff_id: string;
  prepared_by_name: string;
  approved_by_staff_id?: string;
  approved_by_name?: string;
  review_notes?: string;
  created_at: string;
  reviewed_at?: string;
}

export interface KlinikCommercialLead {
  id: string;
  lead_type: 'pharmacy' | 'professional_centre' | 'corporate_client' | 'institutional_partner';
  organization_name: string;
  contact_person: string;
  contact_email: string;
  contact_phone: string;
  county: string;
  stage: 'prospect' | 'demo_scheduled' | 'negotiation' | 'commercial_signed' | 'handed_over' | 'lost';
  estimated_monthly_value_kes: number;
  assigned_staff_id?: string;
  assigned_staff_name?: string;
  notes?: string;
  handover_id?: string;
  created_at: string;
  updated_at: string;
}

export interface KlinikStaffAuditLog {
  id: string;
  staff_id: string;
  employee_id?: string;
  employee_name: string;
  department_code: KlinikDepartmentCode | 'platform_superadmin';
  department_name: string;
  action_performed: string;
  module_accessed: string;
  record_affected?: string;
  timestamp: string;
  ip_address: string;
  session_id?: string;
  previous_value?: Record<string, any>;
  new_value?: Record<string, any>;
  approval_status?: 'pending' | 'approved' | 'rejected' | 'not_applicable';
  outcome: 'allowed' | 'denied';
  integrity_hash: string;
}

export interface ResolvedKlinikInternalContext {
  staff: KlinikInternalStaffProfile;
  department: KlinikDepartment;
  effective_permissions: KlinikModulePermissionEntry[];
  restricted_modules: KlinikModuleCode[];
  reporting_manager?: {
    staff_id: string;
    full_name: string;
    job_title: string;
    official_email: string;
    role?: Role;
  } | null;
}

// ==========================================
// KLINIK GROUP CEO – EXECUTIVE MANAGEMENT ROLE TYPES
// ==========================================

export type CeoReportType =
  | 'weekly_progress'
  | 'monthly_kpi'
  | 'monthly_budget'
  | 'quarterly_strategy'
  | 'incident_risk_escalation';

export type CeoEnterpriseRiskCategory =
  | 'clinical_governance'
  | 'financial'
  | 'regulatory_compliance'
  | 'data_protection'
  | 'cybersecurity'
  | 'operational'
  | 'reputational';

export interface KlinikGroupCeoProfile {
  id: string;
  user_id: string;
  employee_id: string;
  full_name: string;
  official_email: string;
  phone: string;
  title: string; // 'CEO – Klinik Group'
  status: 'active' | 'suspended' | 'deactivated';
  mfa_enabled: boolean;
  delegated_approval_limit_kes: number;
  appointed_by_user_id: string;
  appointed_by_name: string;
  appointed_at: string;
  last_login?: string;
  updated_at: string;
}

export interface KlinikCeoSession {
  id: string;
  token: string;
  user_id: string;
  ceo_profile_id: string;
  revoked: boolean;
  revoked_reason?: string;
  ip_address: string;
  created_at: string;
  expires_at: string;
  last_activity_at: string;
}

export interface CeoBusinessUnitConfig {
  id: string;
  code: string;
  name: string;
  unit_head_name: string;
  supporting_departments: KlinikDepartmentCode[];
  description: string;
  status: 'active' | 'planned' | 'paused';
  created_at: string;
  updated_at: string;
}

export interface CeoStrategicObjective {
  id: string;
  title: string;
  description: string;
  department_code: KlinikDepartmentCode;
  department_name: string;
  business_unit_code: string;
  target_metric: string;
  target_value: number;
  actual_value: number;
  unit: string;
  progress_pct: number;
  deadline: string;
  status: 'on_track' | 'at_risk' | 'behind' | 'completed' | 'corrective_action_required';
  corrective_action_plan?: string;
  assigned_by_user_id: string;
  assigned_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CeoDepartmentKpiTarget {
  id: string;
  department_code: KlinikDepartmentCode;
  department_name: string;
  kpi_key: string;
  kpi_label: string;
  period: string; // e.g., '2026-11' or 'Q4-2026'
  target_value: number;
  actual_value: number;
  unit: string;
  achievement_pct: number;
  status: 'exceeding' | 'on_track' | 'below_target' | 'critical';
  set_by_user_id: string;
  set_by_name: string;
  updated_at: string;
}

export interface CeoExecutiveTask {
  id: string;
  title: string;
  description: string;
  department_code: KlinikDepartmentCode;
  department_name: string;
  assigned_head_staff_id?: string;
  assigned_head_name?: string;
  business_unit_code?: string;
  task_type: 'executive_action' | 'corrective_action_plan' | 'interdepartmental_resolution' | 'strategy_execution';
  priority: 'medium' | 'high' | 'critical';
  deadline: string;
  progress_pct: number;
  status: 'assigned' | 'in_progress' | 'blocked' | 'submitted_for_review' | 'completed';
  department_update_notes?: string;
  ceo_notes?: string;
  assigned_by_user_id: string;
  assigned_by_name: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
}

export interface CeoExecutiveDecision {
  id: string;
  decision_number: string;
  category:
    | 'operational_plan_approval'
    | 'delegated_authority_approval'
    | 'corrective_action_directive'
    | 'board_escalation'
    | 'policy_directive'
    | 'budget_approval';
  title: string;
  summary: string;
  rationale: string;
  department_code?: KlinikDepartmentCode;
  department_name?: string;
  business_unit_code?: string;
  related_report_id?: string;
  financial_impact_kes?: number;
  within_delegated_authority: boolean;
  status: 'approved' | 'rejected' | 'escalated_to_board' | 'directive_issued';
  board_packet_ref?: string;
  decided_by_user_id: string;
  decided_by_name: string;
  decided_at: string;
}

export interface CeoDepartmentReport {
  id: string;
  report_number: string;
  department_code: KlinikDepartmentCode;
  department_name: string;
  report_type: CeoReportType;
  reporting_period: string;
  title: string;
  executive_summary: string;
  key_achievements: string;
  kpi_summary: Array<{ label: string; target: string; actual: string; unit?: string }>;
  budget_allocated_kes: number;
  budget_utilised_kes: number;
  risks_and_incidents: string;
  interdepartmental_issues: string;
  requested_ceo_decisions: string;
  submitted_by_staff_id: string;
  submitted_by_user_id: string;
  submitted_by_name: string;
  submitted_by_title: string;
  status: 'submitted' | 'under_review' | 'approved' | 'revision_requested' | 'corrective_action_ordered' | 'escalated_to_board';
  ceo_review_notes?: string;
  reviewed_by_user_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  submitted_at: string;
  updated_at: string;
}

export interface CeoDepartmentBudget {
  id: string;
  department_code: KlinikDepartmentCode;
  department_name: string;
  period: string; // YYYY-MM
  allocated_budget_kes: number;
  actual_expenditure_kes: number;
  committed_kes: number;
  notes?: string;
  approved_by_user_id?: string;
  approved_by_name?: string;
  updated_at: string;
}

export interface CeoEnterpriseRiskItem {
  id: string;
  category: CeoEnterpriseRiskCategory;
  title: string;
  description: string;
  department_code?: KlinikDepartmentCode;
  business_unit_code?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  likelihood: 'low' | 'medium' | 'high';
  mitigation_plan: string;
  owner_name: string;
  status: 'open' | 'mitigating' | 'escalated_to_board' | 'closed';
  logged_by_user_id: string;
  logged_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CeoAuditLog {
  id: string;
  user_id: string;
  user_name: string;
  role: Role;
  action: string;
  resource: string;
  resource_id?: string;
  details: string;
  outcome: 'allowed' | 'denied';
  date: string;
  timestamp: string;
  ip_address: string;
  integrity_hash: string;
}

// ============================================================================
// POST-CONSULTATION PRESCRIPTION, REFERRAL & RESULTS MANAGEMENT MODULE
// ============================================================================

export type ClinicalDocumentType =
  | 'medication_prescription'
  | 'laboratory_request'
  | 'specialist_referral'
  | 'imaging_request'
  | 'other_clinical_referral';

export type ClinicalDocumentStatus =
  | 'Draft'
  | 'Issued'
  | 'Viewed by Patient'
  | 'Downloaded'
  | 'Submitted to Partner Facility'
  | 'Acknowledged by Facility'
  | 'In Progress'
  | 'Fulfilled'
  | 'Cancelled'
  | 'Expired';

export type ClinicalResultsWorkflowStatus =
  | 'Awaiting Results'
  | 'Results Uploaded'
  | 'Submitted for Practitioner Review'
  | 'Awaiting Practitioner Review'
  | 'Practitioner Reviewing'
  | 'Further Action Required'
  | 'Follow-up Recommended'
  | 'Review Completed';

export interface ClinicalDocumentVersionEntry {
  version: number;
  document_id: string;
  document_reference: string;
  reason?: string;
  updated_by_id: string;
  updated_by_name: string;
  timestamp: string;
}

export interface ClinicalDocumentRecord {
  id: string;
  document_reference: string;
  verification_code: string;
  qr_payload: string;
  document_type: ClinicalDocumentType;
  title: string;
  patient_id: string;
  patient_name: string;
  patient_phone?: string;
  patient_dob?: string;
  consultation_id: string;
  appointment_number?: string;
  consultation_date: string;
  practitioner_id: string;
  practitioner_user_id?: string;
  practitioner_name: string;
  practitioner_reg_number: string;
  practitioner_category: string;
  practitioner_qualifications?: string;
  facility_id: string;
  facility_name: string;
  facility_phone?: string;
  facility_address?: string;
  status: ClinicalDocumentStatus;
  results_status: ClinicalResultsWorkflowStatus;
  linked_prescription_id?: string;
  linked_lab_request_id?: string;
  linked_referral_id?: string;
  priority?: 'Routine' | 'Urgent';
  expires_at?: string;
  practitioner_signature: string;
  signed_at: string;
  issued_at: string;
  viewed_at?: string;
  downloaded_at?: string;
  archived_by_patient?: boolean;
  version: number;
  amended_from_document_id?: string;
  superseded_by_document_id?: string;
  amendment_reason?: string;
  version_history: ClinicalDocumentVersionEntry[];
  pdf_base64: string;
  pdf_file_name: string;
  audit_metadata: {
    created_by: string;
    ip_address?: string;
    source_context: 'consultation' | 'results_review' | 'amendment';
  };
  created_at: string;
  updated_at: string;
}

export interface ClinicalPrescriptionMedicationEntry {
  medicine_name: string;
  strength: string;
  dosage: string;
  route: string;
  frequency: string;
  duration: string;
  quantity: string;
  refill_instructions?: string;
  clinical_instructions?: string;
  additional_instructions?: string;
}

export interface ClinicalPrescriptionRecord {
  id: string;
  document_id: string;
  document_reference: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id: string;
  diagnosis_indication: string;
  general_instructions?: string;
  practitioner_notes?: string;
  medications: ClinicalPrescriptionMedicationEntry[];
  status: ClinicalDocumentStatus;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface ClinicalLabInvestigationItem {
  test_name: string;
  specimen_or_modality?: string;
  notes?: string;
}

export interface ClinicalLaboratoryRequestRecord {
  id: string;
  document_id: string;
  document_reference: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id: string;
  request_subtype: 'laboratory' | 'imaging' | 'other_investigation';
  investigations: ClinicalLabInvestigationItem[];
  clinical_indication: string;
  relevant_clinical_notes?: string;
  priority: 'Routine' | 'Urgent';
  additional_instructions?: string;
  status: ClinicalDocumentStatus;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface ClinicalReferralAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  data_base64: string;
}

export interface ClinicalSpecialistReferralRecord {
  id: string;
  document_id: string;
  document_reference: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id: string;
  specialty_required: string;
  preferred_facility_or_specialist?: string;
  reason_for_referral: string;
  relevant_clinical_history: string;
  working_diagnosis?: string;
  requested_assessment_or_intervention: string;
  priority: 'Routine' | 'Urgent';
  attachments?: ClinicalReferralAttachment[];
  status: ClinicalDocumentStatus;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface ReferralSubmissionRecord {
  id: string;
  tracking_id: string;
  document_id: string;
  document_reference: string;
  document_type: ClinicalDocumentType;
  patient_id: string;
  patient_name: string;
  patient_phone?: string;
  consultation_id: string;
  practitioner_id: string;
  practitioner_name: string;
  issuing_facility_id: string;
  issuing_facility_name: string;
  target_facility_id: string;
  target_facility_name: string;
  target_facility_category: 'pharmacy' | 'laboratory' | 'hospital_specialist' | 'imaging_centre' | 'clinical_partner';
  target_practitioner_id?: string;
  target_practitioner_name?: string;
  consent_granted: boolean;
  consent_timestamp: string;
  consent_revoked?: boolean;
  consent_revoked_at?: string;
  fulfilment_mode?: 'delivery' | 'collection' | 'in_person' | 'virtual';
  delivery_address?: string;
  patient_notes?: string;
  linked_ticket_id?: string;
  linked_lab_request_id?: string;
  status: 'Submitted to Partner Facility' | 'Acknowledged by Facility' | 'In Progress' | 'Fulfilled' | 'Declined' | 'Cancelled';
  acknowledged_at?: string;
  acknowledged_by?: string;
  fulfilled_at?: string;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface ReferralFacilityResponseFile {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  data_base64: string;
}

export interface ReferralFacilityResponseRecord {
  id: string;
  submission_id: string;
  document_id: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id: string;
  facility_name: string;
  responder_id: string;
  responder_name: string;
  responder_role: string;
  response_type: 'acknowledgement' | 'status_update' | 'patient_message' | 'service_report' | 'specialist_decision' | 'quotation_linked';
  decision?: 'accepted' | 'declined' | 'in_progress' | 'completed';
  message: string;
  report_files?: ReferralFacilityResponseFile[];
  status: string;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface ClinicalResultUploadedFile {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  data_base64: string;
}

export interface ClinicalResultsUploadRecord {
  id: string;
  document_id: string;
  document_reference: string;
  patient_id: string;
  patient_name: string;
  consultation_id: string;
  practitioner_id: string;
  practitioner_name: string;
  facility_id: string;
  source_type: 'patient_external' | 'partner_facility';
  classification_label: 'PATIENT-SUBMITTED / EXTERNAL FACILITY DOCUMENT' | 'PARTNER FACILITY REPORT';
  verified_clinically: boolean;
  result_document_type: string;
  external_facility_name: string;
  service_date: string;
  external_practitioner_name?: string;
  patient_comments?: string;
  files: ClinicalResultUploadedFile[];
  sent_to_practitioner: boolean;
  sent_to_practitioner_at?: string;
  patient_question?: string;
  follow_up_requested?: boolean;
  interpretation_requested?: boolean;
  status: ClinicalResultsWorkflowStatus;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface PractitionerResultsReviewRecord {
  id: string;
  upload_id: string;
  document_id: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  practitioner_name: string;
  facility_id: string;
  review_status: 'Practitioner Reviewing' | 'Further Action Required' | 'Follow-up Recommended' | 'Review Completed';
  clinical_notes: string;
  interpretation_guidance: string;
  next_step_guidance?: string;
  abnormal_flag: 'normal' | 'abnormal' | 'critical_urgent';
  escalation_triggered: boolean;
  escalation_reason?: string;
  escalation_action_taken?: string;
  follow_up_required_before_advice: boolean;
  follow_up_recommended_date?: string;
  follow_up_document_ids: string[];
  reviewed_at: string;
  status: ClinicalResultsWorkflowStatus;
  audit_metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface ClinicalDocumentAccessLogRecord {
  id: string;
  document_id: string;
  document_reference?: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id?: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action:
    | 'DOCUMENT_ISSUED'
    | 'DOCUMENT_AMENDED'
    | 'VIEWED_BY_PATIENT'
    | 'VIEWED_BY_CLINICIAN'
    | 'VIEWED_BY_PARTNER'
    | 'DOWNLOADED_PDF'
    | 'QR_VERIFIED'
    | 'SHARED_WITH_PARTNER'
    | 'CONSENT_REVOKED'
    | 'FACILITY_ACKNOWLEDGED'
    | 'FACILITY_RESPONDED'
    | 'RESULTS_UPLOADED'
    | 'RESULTS_SENT_TO_PRACTITIONER'
    | 'PRACTITIONER_REVIEWED'
    | 'ABNORMAL_RESULT_ESCALATED'
    | 'ACCESS_DENIED';
  outcome: 'allowed' | 'denied';
  details: string;
  ip_address: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentNotificationRecord {
  id: string;
  document_id: string;
  patient_id: string;
  consultation_id: string;
  practitioner_id: string;
  facility_id?: string;
  recipient_user_id?: string;
  recipient_role: string;
  event_type:
    | 'new_prescription_issued'
    | 'new_referral_issued'
    | 'partner_acknowledged'
    | 'facility_responded'
    | 'results_uploaded'
    | 'results_sent_to_practitioner'
    | 'practitioner_reviewed_results'
    | 'further_action_required'
    | 'abnormal_result_escalation'
    | 'new_partner_submission';
  title: string;
  message: string;
  channel_in_app: boolean;
  channel_sms_whatsapp: boolean;
  read: boolean;
  status: 'sent' | 'read';
  created_at: string;
  updated_at: string;
}

// ==========================================
// COUNSELLING / PSYCHOLOGY RATE CARD & CLIENT INTAKE MODULE
// ==========================================

export type CounsellingRateUnit = 'session' | 'hour' | 'day' | 'individual' | 'group' | 'programme';

export type CounsellingServiceCategory =
  | 'intake'
  | 'individual'
  | 'tele_counselling'
  | 'onsite_provision'
  | 'couple'
  | 'home_visit'
  | 'family'
  | 'group'
  | 'training'
  | 'personal_development'
  | 'assessment'
  | 'eap_corporate';

export type CounsellingBillingTerm =
  | 'immediate'
  | 'monthly_invoice'
  | 'upon_completion'
  | 'prepaid'
  | 'custom';

export interface CounsellingRateCardEntry {
  id: string;
  facility_id: string;
  service_code: string;
  service_name: string;
  description: string;
  service_category: CounsellingServiceCategory;
  client_type_scope: 'individual' | 'corporate' | 'both';
  unit_of_measurement: CounsellingRateUnit;
  unit_price_kes: number;
  corporate_unit_price_kes?: number;
  promotional_price_kes?: number;
  promotional_label?: string;
  session_duration_label: string;
  duration_minutes: number;
  min_participants?: number;
  max_participants?: number;
  tax_config: {
    vat_applicable: boolean;
    vat_rate_percent: number;
    tax_label: string;
    price_is_vat_inclusive: boolean;
  };
  transport_accommodation_config: {
    facilitation_fee_included: boolean;
    transport_within_nairobi_included: boolean;
    transport_outside_nairobi_excluded: boolean;
    accommodation_outside_nairobi_excluded: boolean;
    billing_note?: string;
  };
  payment_terms: CounsellingBillingTerm;
  payment_terms_note?: string;
  supported_modes: ConsultationMode[];
  is_active: boolean;
  is_archived: boolean;
  has_transactions: boolean;
  effective_date: string;
  last_updated_by_id: string;
  last_updated_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CounsellingRateCardSettings {
  facility_id: string;
  included_items: string[];
  excluded_items: string[];
  billing_arrangements: Array<{
    category_label: string;
    billing_term: CounsellingBillingTerm;
    description: string;
  }>;
  require_payment_before_confirmation: boolean;
  allow_client_pre_intake_completion: boolean;
  default_currency: 'KES';
  updated_by_name: string;
  updated_at: string;
}

export interface CounsellingCorporateNegotiatedRate {
  id: string;
  facility_id: string;
  corporate_client_id: string;
  corporate_client_name: string;
  rate_card_entry_id: string;
  service_name: string;
  standard_price_kes: number;
  negotiated_price_kes: number;
  effective_date: string;
  expiry_date?: string;
  notes?: string;
  is_active: boolean;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface CounsellingRateCardAuditLog {
  id: string;
  facility_id: string;
  rate_card_entry_id?: string;
  service_name?: string;
  action:
    | 'INITIAL_IMPORT'
    | 'CREATED'
    | 'PRICE_UPDATED'
    | 'ACTIVATED'
    | 'DEACTIVATED'
    | 'ARCHIVED'
    | 'DELETED'
    | 'NEGOTIATED_RATE_SET'
    | 'SETTINGS_UPDATED';
  previous_price_kes?: number;
  new_price_kes?: number;
  changes_summary: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  timestamp: string;
}

export interface CounsellingEapPackage {
  id: string;
  facility_id: string;
  corporate_client_id: string;
  corporate_client_name: string;
  package_name: string;
  total_sessions_purchased: number;
  sessions_used: number;
  sessions_remaining: number;
  unit_price_kes: number;
  total_value_kes: number;
  billing_arrangement: string;
  start_date: string;
  end_date?: string;
  status: 'active' | 'exhausted' | 'expired';
  utilization_by_category?: Record<string, number>;
  created_by_name: string;
  created_at: string;
  updated_at: string;
}

export type CounsellingRecipientType = 'self' | 'another_adult' | 'minor';

export type CounsellingWorkflowStatus =
  | 'New Request'
  | 'Awaiting Verification'
  | 'Awaiting Intake'
  | 'Intake In Progress'
  | 'Awaiting Consent'
  | 'Awaiting Guardian Consent'
  | 'Intake Completed'
  | 'Clinical Review Required'
  | 'Counsellor Assigned'
  | 'Booking Confirmed'
  | 'Completed'
  | 'Cancelled';

export interface CounsellingClientProfile {
  id: string;
  client_code: string;
  facility_id: string;
  linked_user_id?: string;
  recipient_type: CounsellingRecipientType;
  full_name: string;
  phone: string;
  email?: string;
  date_of_birth?: string;
  age?: number;
  gender?: string;
  residence?: string;
  nationality?: string;
  religion?: string;
  marital_status?: string;
  school?: string;
  preferred_contact_method?: 'Phone' | 'SMS' | 'Email' | 'WhatsApp' | 'Other';
  preferred_callback_time?: string;
  booked_by: {
    user_id: string;
    name: string;
    phone: string;
    email?: string;
    relationship_to_client: string;
  };
  adult_verification: {
    status: 'not_applicable' | 'pending_client_confirmation' | 'verified';
    verification_token?: string;
    confirmed_at?: string;
    notes?: string;
  };
  guardian_details?: {
    full_name: string;
    phone: string;
    email?: string;
    relationship_to_minor: string;
    id_number_masked?: string;
    verification_status: 'pending' | 'verified' | 'flagged';
    emergency_contact_name: string;
    emergency_contact_phone: string;
    supporting_doc_name?: string;
    supporting_doc_data_url?: string;
  };
  safeguarding_restricted_access: boolean;
  created_at: string;
  updated_at: string;
}

export interface CounsellingBookingCase {
  id: string;
  booking_reference: string;
  appointment_id?: string;
  facility_id: string;
  facility_name: string;
  client_profile_id: string;
  client_code: string;
  client_display_name: string;
  recipient_type: CounsellingRecipientType;
  booked_by_user_id: string;
  booked_by_name: string;
  booked_by_relationship: string;
  rate_card_entry_id: string;
  service_name: string;
  service_category: CounsellingServiceCategory;
  unit_of_measurement: CounsellingRateUnit;
  locked_unit_price_kes: number;
  locked_tax_kes: number;
  locked_total_kes: number;
  pricing_snapshot_at: string;
  corporate_client_id?: string;
  corporate_client_name?: string;
  eap_package_id?: string;
  payment_terms: CounsellingBillingTerm;
  payment_status: 'pending' | 'pending_verification' | 'paid' | 'corporate_billed' | 'monthly_invoiced' | 'rejected';
  payment_channel?: 'mpesa_paybill' | 'bank_transfer' | 'corporate_eap' | 'monthly_invoice';
  payment_provider?: string;
  paybill_number?: string;
  paybill_account?: string;
  payment_phone?: string;
  payment_reference?: string;
  payment_submitted_at?: string;
  payment_verified_at?: string;
  payment_verified_by_name?: string;
  payment_verification_notes?: string;
  requested_date: string;
  requested_time: string;
  consultation_mode: ConsultationMode;
  workflow_status: CounsellingWorkflowStatus;
  assigned_intake_counsellor_id?: string;
  assigned_intake_counsellor_name?: string;
  assigned_counsellor_id?: string;
  assigned_counsellor_name?: string;
  intake_record_id?: string;
  therapy_consent_id?: string;
  guardian_consent_id?: string;
  minor_assent_id?: string;
  intake_scheduled_at?: string;
  intake_completed_at?: string;
  clinical_reviewed_at?: string;
  clinical_reviewed_by_name?: string;
  counsellor_assigned_at?: string;
  confirmed_at?: string;
  clinical_exception_override?: {
    approved_by_id: string;
    approved_by_name: string;
    reason: string;
    approved_at: string;
  };
  safeguarding_flagged: boolean;
  status_history: Array<{
    status: CounsellingWorkflowStatus;
    actor_name: string;
    notes?: string;
    timestamp: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface CounsellingIntakeRecord {
  id: string;
  facility_id: string;
  booking_case_id: string;
  client_profile_id: string;
  client_code: string;
  form_version: 'v1.0';
  status: 'draft' | 'in_progress' | 'submitted_for_review' | 'reviewed';
  section_1_interview: {
    client_code: string;
    date_of_interview: string;
    time_of_interview: string;
    interviewer_id: string;
    interviewer_name: string;
  };
  section_2_personal: {
    full_name: string;
    phone_number: string;
    email_address: string;
    preferred_callback_time: string;
    preferred_contact_mode: 'Phone' | 'SMS' | 'Email' | 'WhatsApp' | 'Other';
    residence: string;
    age: string;
    nationality: string;
    gender: 'Male' | 'Female' | 'Non-binary' | 'Prefer not to say' | '';
    religion: string;
    marital_status: 'Single' | 'Married' | 'Divorced' | 'Widowed' | 'Separated' | 'Other' | '';
    has_children: boolean;
    number_of_children?: string;
    children_ages_and_gender?: string;
  };
  section_3_family: {
    number_of_siblings: string;
    birth_order_position: string;
    parents_status_or_relationship: string;
  };
  section_4_education_work: {
    highest_qualification: string;
    occupation: string;
    employer_place_of_work: string;
    referral_source: 'Friend' | 'Family' | 'Doctor' | 'Social Media' | 'Self' | 'Other' | '';
  };
  section_5_health_history: {
    previous_counselling: boolean;
    previous_counselling_details?: string;
    seen_doctor_last_12_months: boolean;
    doctor_or_hospital_name?: string;
    currently_on_medication: boolean;
    medication_description?: string;
    brief_medical_history: string;
    psychological_medication: boolean;
    psychological_medication_details?: string;
    consumes_alcohol_or_drugs: boolean;
    alcohol_or_drugs_details?: string;
  };
  section_6_mental_health_safety: {
    experiencing_suicidal_thoughts: boolean;
    self_harm_history_or_urge: boolean;
    harm_to_others_concern: boolean;
    experiencing_abuse_or_violence: boolean;
    minor_safeguarding_concern: boolean;
    immediate_safety_risk_level: 'none' | 'low' | 'moderate' | 'immediate_concern';
    safety_notes: string;
    flagged_for_clinical_review: boolean;
    escalation_status: 'none' | 'flagged_pending_review' | 'clinical_reviewing' | 'escalated_safeguarding' | 'resolved';
    escalation_timestamp?: string;
    reviewed_by_clinical_manager_id?: string;
    reviewed_by_clinical_manager_name?: string;
    clinical_review_notes?: string;
  };
  section_7_presenting_issues: {
    selected_issues: string[];
    other_issue_text?: string;
    brief_explanation: string;
  };
  section_8_onset_goals: {
    issues_begin_when: string;
    major_disruptive_symptoms: string;
    therapy_goals: string;
    available_days: string[];
    preferred_time: string;
    fluent_languages: string;
  };
  section_9_emergency_contact: {
    name: string;
    phone_number: string;
    relationship: string;
  };
  section_10_declaration: {
    declarant_name: string;
    declarant_role: 'client' | 'guardian';
    digital_signature: string;
    declaration_date: string;
    minor_assent_name?: string;
    minor_assent_signature?: string;
    minor_assent_date?: string;
  };
  section_11_counsellor_details: {
    counselling_begins_date: string;
    counsellor_name: string;
    counsellor_id?: string;
  };
  section_12_official_use: {
    sessions_contracted?: number;
    additional_counsellor_comments?: string;
  };
  interview_notes?: string;
  supporting_documents: Array<{
    id: string;
    file_name: string;
    mime_type: string;
    data_base64: string;
    uploaded_by_name: string;
    uploaded_at: string;
  }>;
  created_at: string;
  updated_at: string;
  submitted_at?: string;
}

export interface CounsellingConsentRecord {
  id: string;
  facility_id: string;
  booking_case_id?: string;
  client_profile_id?: string;
  client_code?: string;
  consent_type: 'therapy_consent' | 'guardian_consent' | 'minor_assent' | 'counsellor_nda' | 'release_of_information';
  consent_version: string;
  status: 'pending' | 'signed' | 'revoked' | 'expired';
  signer_role: 'client' | 'guardian' | 'minor' | 'counsellor';
  signer_name: string;
  digital_signature: string;
  signed_at?: string;
  revoked_at?: string;
  revocation_reason?: string;
  provisions_acknowledged: string[];
  nda_details?: {
    counsellor_name: string;
    centre_official_email: string;
    signed_date: string;
  };
  roi_details?: {
    authorising_person: string;
    recipient: string;
    information_authorized: string;
    purpose: string;
    date: string;
    expiry_date?: string;
  };
  audit_trail: Array<{
    action: string;
    actor_name: string;
    timestamp: string;
    details: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface CounsellingSafeguardingAlert {
  id: string;
  facility_id: string;
  booking_case_id: string;
  intake_record_id: string;
  client_code: string;
  alert_source: 'intake_safety_section' | 'minor_safeguarding' | 'conflict_of_interest';
  severity: 'moderate' | 'high' | 'critical';
  flagged_by_id: string;
  flagged_by_name: string;
  reason_summary: string;
  status: 'open' | 'under_clinical_review' | 'actioned' | 'closed';
  clinical_reviewer_id?: string;
  clinical_reviewer_name?: string;
  clinical_action_notes?: string;
  created_at: string;
  updated_at: string;
}

// ==========================================
// CLINICAL SOS, EMERGENCY ESCALATION & SUICIDE RISK PROTOCOL
// ==========================================

export type SosEmergencyType =
  | 'Risk of self-harm or suicide'
  | 'Threat of harm from another person'
  | 'Physical violence or assault'
  | 'Abuse or safeguarding emergency'
  | 'Serious medical emergency'
  | 'Other urgent clinical emergency';

export type SosRiskClassification =
  | 'Critical – Immediate danger'
  | 'High – Urgent intervention required';

export type SosIncidentLifecycleStatus =
  | 'active_unacknowledged'
  | 'acknowledged'
  | 'in_progress'
  | 'escalated'
  | 'closed';

export type SosInterventionOption =
  | 'Contacted counsellor'
  | 'Contacted client'
  | 'Contacted emergency person'
  | 'Called SHA ambulance 922'
  | 'Called police 999/112'
  | 'Medical assistance requested'
  | 'Safeguarding intervention initiated'
  | 'Referral to emergency facility'
  | 'Other intervention';

export type SosEmergencyOutcomeOption =
  | 'Awaiting emergency assistance'
  | 'Client receiving immediate assistance'
  | 'Emergency contact notified'
  | 'Referred to emergency medical facility'
  | 'Police assistance requested'
  | 'Incident stabilised'
  | 'Further clinical intervention required';

export interface SosNotificationAttempt {
  id: string;
  channel: 'in_app' | 'sms' | 'whatsapp' | 'email';
  recipient_role: string;
  recipient_user_id?: string;
  recipient_name: string;
  recipient_contact?: string;
  status: 'delivered' | 'failed' | 'pending_retry';
  fallback_triggered: boolean;
  fallback_channel?: 'sms' | 'whatsapp' | 'in_app';
  retry_count: number;
  provider_ref?: string;
  error_message?: string;
  sent_at: string;
}

export interface SosInterventionEntry {
  id: string;
  intervention_type: SosInterventionOption;
  outcome?: SosEmergencyOutcomeOption;
  notes: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  timestamp: string;
}

export interface SosCallLogEntry {
  id: string;
  target_party: 'client' | 'counsellor' | 'emergency_contact' | 'sha_ambulance_922' | 'police_999' | 'police_112';
  target_label: string;
  dialed_number?: string;
  call_outcome: string;
  emergency_services_contacted_flag: boolean;
  actor_id: string;
  actor_name: string;
  timestamp: string;
}

export interface SosEmergencyDisclosureEntry {
  id: string;
  recipient_name: string;
  recipient_relationship_or_agency: string;
  recipient_contact?: string;
  consent_obtained: boolean;
  emergency_justification: string;
  information_shared_summary: string;
  safeguard_perpetrator_check_confirmed: boolean;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  timestamp: string;
}

export interface SosPostIncidentFollowUp {
  client_wellbeing_follow_up: string;
  clinical_review_summary: string;
  nok_engagement_status: 'not_required' | 'pending' | 'engaged' | 'declined_or_unsafe';
  nok_engagement_notes?: string;
  referral_to_higher_care?: string;
  updated_safety_plan_id?: string;
  follow_up_appointment_date?: string;
  assigned_responsible_clinician_id?: string;
  assigned_responsible_clinician_name?: string;
  intervention_outcome?: string;
  reminder_notification_id?: string;
  updated_by_id: string;
  updated_by_name: string;
  updated_at: string;
}

export interface SosClosureRecord {
  closed_by_id: string;
  closed_by_name: string;
  closed_by_role: string;
  closed_at: string;
  incident_outcome: SosEmergencyOutcomeOption;
  referrals_summary?: string;
  safeguarding_actions_taken?: string;
  follow_up_requirements: string;
  closure_note: string;
  next_review_date?: string;
}

export interface SosAuditEntry {
  id: string;
  action: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  timestamp: string;
  details: string;
}

export interface CounsellingCrisisEscalationConfig {
  facility_id: string;
  primary_clinical_manager_user_id?: string;
  primary_clinical_manager_name?: string;
  primary_clinical_manager_phone?: string;
  primary_clinical_manager_email?: string;
  secondary_clinical_manager_user_id?: string;
  secondary_clinical_manager_name?: string;
  secondary_clinical_manager_phone?: string;
  secondary_clinical_manager_email?: string;
  clinical_governance_officer_user_id?: string;
  clinical_governance_officer_name?: string;
  clinical_governance_officer_phone?: string;
  clinical_governance_officer_email?: string;
  on_call_emergency_name?: string;
  on_call_emergency_phone?: string;
  escalation_timeout_minutes: number;
  channels: {
    in_app_enabled: boolean;
    sms_enabled: boolean;
    whatsapp_enabled: boolean;
    email_enabled: boolean;
    simulate_gateway_failure?: boolean;
  };
  emergency_numbers: {
    sha_ambulance: string;
    police_primary: string;
    police_secondary: string;
  };
  protocol_approval?: {
    approved: boolean;
    protocol_version: string;
    approved_by_id: string;
    approved_by_name: string;
    approved_by_role: string;
    approved_at: string;
    governance_notes?: string;
  };
  updated_at: string;
  updated_by_name: string;
}

export interface CounsellingSosIncident {
  id: string;
  incident_reference: string;
  facility_id: string;
  facility_name: string;
  source_trigger: 'consultation_sos_button' | 'suicide_assessment_escalation' | 'counselling_case_sos';
  consultation_id?: string;
  appointment_number?: string;
  booking_case_id?: string;
  booking_reference?: string;
  suicide_assessment_id?: string;
  client_profile_id?: string;
  client_code?: string;
  client_name: string;
  client_phone?: string;
  counsellor_id: string;
  counsellor_user_id?: string;
  counsellor_name: string;
  counsellor_phone?: string;
  consultation_mode: 'physical' | 'video' | 'phone' | 'chat' | 'unknown';
  session_location: {
    location_type: 'facility_premises' | 'remote_client_residence' | 'remote_manual_or_unverified';
    facility_address?: string;
    client_location_text?: string;
    landmarks_or_notes?: string;
    location_confirmed: boolean;
  };
  emergency_contacts_snapshot: Array<{
    source: 'intake_record' | 'client_profile' | 'centre_patient' | 'safety_plan';
    name: string;
    phone: string;
    relationship: string;
    consent_status?: string;
    is_suspected_harm_source?: boolean;
  }>;
  missing_emergency_contact: boolean;
  safeguarding_warning?: {
    suspected_perpetrator_contact: boolean;
    do_not_contact_emergency_contact: boolean;
    warning_reason?: string;
    updated_by_name?: string;
    updated_at?: string;
  };
  emergency_type?: SosEmergencyType;
  risk_classification: SosRiskClassification;
  description?: string;
  status: SosIncidentLifecycleStatus;
  alert_sent: boolean;
  emergency_services_contacted: boolean;
  response_confirmed: boolean;
  external_dispatch_confirmation?: {
    service_name: string;
    dispatch_reference?: string;
    confirmed_by_name: string;
    confirmed_at: string;
    notes?: string;
  };
  triggered_at: string;
  duplicate_trigger_events: Array<{
    triggered_by_id: string;
    triggered_by_name: string;
    triggered_at: string;
    source: string;
    note?: string;
  }>;
  escalation_due_at: string;
  escalated_to_secondary: boolean;
  escalated_at?: string;
  escalation_reason?: string;
  acknowledged_at?: string;
  acknowledged_by_id?: string;
  acknowledged_by_name?: string;
  acknowledgement_sla_seconds?: number;
  owner_manager_id?: string;
  owner_manager_name?: string;
  ownership_taken_at?: string;
  notification_attempts: SosNotificationAttempt[];
  has_delivery_failures: boolean;
  call_logs: SosCallLogEntry[];
  interventions: SosInterventionEntry[];
  emergency_response_outcome?: SosEmergencyOutcomeOption;
  emergency_disclosures: SosEmergencyDisclosureEntry[];
  follow_up?: SosPostIncidentFollowUp;
  closure?: SosClosureRecord;
  audit_trail: SosAuditEntry[];
  created_at: string;
  updated_at: string;
}

export type SuicideRiskLevel =
  | 'Low concern'
  | 'Moderate concern'
  | 'High concern'
  | 'Imminent danger / emergency';

export type SuicideAssessmentStatus =
  | 'in_progress'
  | 'completed'
  | 'escalated'
  | 'reviewed';

export interface SuicideRiskAssessment {
  id: string;
  assessment_reference: string;
  facility_id: string;
  consultation_id?: string;
  appointment_number?: string;
  booking_case_id?: string;
  booking_reference?: string;
  client_profile_id?: string;
  client_code?: string;
  client_name: string;
  client_phone?: string;
  counsellor_id: string;
  counsellor_user_id?: string;
  counsellor_name: string;
  disclosure_timestamp: string;
  presenting_concern: string;
  clinical_observations: string;
  thoughts_of_self_harm_or_suicide: 'yes' | 'no';
  thoughts_timing?: 'current' | 'historical' | 'both' | 'not_applicable';
  suicidal_intent: 'yes' | 'no';
  suicidal_intent_details?: string;
  plan_made: 'yes' | 'no';
  plan_summary?: string;
  access_to_means_summary?: string;
  previous_history_summary?: string;
  distress_level: 'low' | 'moderate' | 'high' | 'severe';
  protective_factors_and_support: string;
  substance_or_contributing_concerns?: string;
  overall_risk_assessment: string;
  immediate_intervention_required: boolean;
  clinical_notes: string;
  clinician_risk_classification: SuicideRiskLevel;
  assessment_status: SuicideAssessmentStatus;
  linked_sos_incident_id?: string;
  linked_safety_plan_id?: string;
  quick_tips_acknowledged: boolean;
  clinical_manager_review?: {
    reviewed_by_id: string;
    reviewed_by_name: string;
    reviewed_at: string;
    review_notes: string;
    supervisor_escalation_override?: SuicideRiskLevel;
  };
  audit_trail: SosAuditEntry[];
  created_at: string;
  updated_at: string;
}

export interface SafetyPlanSupportContact {
  id: string;
  full_name: string;
  phone: string;
  relationship: string;
  consent_status: 'consent_given' | 'emergency_only' | 'declined';
  emergency_contact: boolean;
  preferred_contact_method: 'call' | 'sms' | 'whatsapp';
  verification_status: 'Pending' | 'Verified';
  verified_by_name?: string;
  verified_at?: string;
}

export interface ClientSafetyPlan {
  id: string;
  plan_reference: string;
  facility_id: string;
  assessment_id?: string;
  consultation_id?: string;
  booking_case_id?: string;
  client_profile_id?: string;
  client_code?: string;
  client_name: string;
  counsellor_id: string;
  counsellor_name: string;
  section_a_support_commitment_accepted: boolean;
  section_b_professional_support: {
    centre_name: string;
    centre_phone: string;
    centre_address: string;
    counsellor_name: string;
    counsellor_phone: string;
    emergency_escalation_instructions: string;
  };
  personal_support_contacts: SafetyPlanSupportContact[];
  section_d_safety_actions: {
    people_to_contact_in_distress: string;
    professional_services_to_contact: string;
    safe_environments_or_actions: string;
    steps_to_reduce_access_to_means: string;
    follow_up_arrangements: string;
    additional_clinical_interventions: string;
  };
  section_e_acknowledgement: {
    client_signed: boolean;
    client_signature_name?: string;
    client_signed_at?: string;
    client_declined_to_sign: boolean;
    client_decline_reason?: string;
    counsellor_confirmed: boolean;
    counsellor_confirmed_by_name?: string;
    counsellor_confirmed_at?: string;
    clinical_manager_reviewed_by_name?: string;
    clinical_manager_reviewed_at?: string;
  };
  status: 'draft' | 'active' | 'updated' | 'reviewed';
  audit_trail: SosAuditEntry[];
  created_at: string;
  updated_at: string;
}

// ==========================================
// STOCK INTELLIGENCE & CAPITAL OPTIMISATION TYPES
// ==========================================

export type StockAgeingClass =
  | 'FAST_MOVING'
  | 'SLOW_MOVING'
  | 'NON_MOVING'
  | 'NEW_STOCK'
  | 'NO_SALES_HISTORY'
  | 'ZERO_STOCK';

export type ExpiryBucket =
  | 'already_expired'
  | 'expiring_30'
  | 'expiring_60'
  | 'expiring_90'
  | 'beyond_90'
  | 'missing_expiry';

export type PurchasingRecommendationStatus =
  | 'REORDER_NOW'
  | 'REORDER_SOON'
  | 'ADEQUATELY_STOCKED'
  | 'REDUCE_PURCHASE_QUANTITY'
  | 'PAUSE_FURTHER_PURCHASING'
  | 'REVIEW_NON_MOVING_STOCK';

export interface StockMovementLedgerEntry {
  id: string;
  pharmacy_id: string;
  branch_id?: string;
  branch_name?: string;
  inventory_id: string;
  brand_name: string;
  batch_number: string;
  movement_type:
    | 'opening_balance'
    | 'migrated_stock'
    | 'purchase_receive'
    | 'pos_sale'
    | 'rx_dispense'
    | 'sale_reversal'
    | 'customer_return'
    | 'stocktake_adjustment'
    | 'manual_adjustment'
    | 'expiry_writeoff';
  quantity_delta: number;
  unit_cost_kes?: number;
  total_cost_kes?: number;
  reference_id?: string;
  reference_code?: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  notes?: string;
  timestamp: string;
}

export interface StocktakeLineItem {
  inventory_id: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  batch_number: string;
  expiry_date: string;
  category: string;
  storage_location: string;
  system_quantity: number;
  physical_quantity: number | null;
  variance_units: number;
  unit_cost_kes: number | null;
  variance_value_kes: number | null;
  data_incomplete: boolean;
  variance_reason?: string;
  counted_by_id?: string;
  counted_by_name?: string;
  counted_at?: string;
}

export interface StocktakeSession {
  id: string;
  reference_number: string;
  pharmacy_id: string;
  branch_id?: string;
  branch_name: string;
  storage_location: string;
  scope_description: string;
  status: 'draft' | 'counting' | 'pending_approval' | 'approved' | 'rejected';
  items: StocktakeLineItem[];
  assigned_counter_ids?: string[];
  initiated_by_id: string;
  initiated_by_name: string;
  initiated_by_role: string;
  initiated_at: string;
  submitted_by_id?: string;
  submitted_by_name?: string;
  submitted_at?: string;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  review_notes?: string;
  total_system_units: number;
  total_physical_units: number;
  total_shortage_units: number;
  total_surplus_units: number;
  total_shortage_kes: number;
  total_surplus_kes: number;
  net_variance_kes: number;
  audit_trail: Array<{
    action: string;
    actor_id: string;
    actor_name: string;
    actor_role: string;
    timestamp: string;
    details: string;
  }>;
}

export interface PersistedPurchaseOrderItem {
  inventory_id?: string;
  brand_name: string;
  generic_name?: string;
  batch_number?: string;
  expiry_date?: string;
  quantity: number;
  unit_cost_kes: number;
  total_cost_kes: number;
  received_quantity?: number;
}

export interface PersistedPurchaseOrder {
  id: string;
  po_number: string;
  pharmacy_id: string;
  branch_id?: string;
  branch_name?: string;
  supplier_name: string;
  supplier_lead_time_days: number;
  status: 'draft' | 'approved' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
  urgency: 'routine' | 'soon' | 'urgent';
  items: PersistedPurchaseOrderItem[];
  total_cost_kes: number;
  recommendation_source?: string;
  notes?: string;
  created_by_id: string;
  created_by_name: string;
  approved_by_id?: string;
  approved_by_name?: string;
  received_by_id?: string;
  received_by_name?: string;
  expected_delivery_date?: string;
  received_at?: string;
  created_at: string;
  updated_at: string;
}

export interface StockNotificationThresholds {
  slow_moving_alert_days: number;
  non_moving_alert_days: number;
  new_stock_grace_days: number;
  expiry_warning_days: number;
  high_non_moving_capital_kes: number;
  high_non_moving_pct: number;
  stockout_cover_days: number;
  stocktake_reminder_days: number;
}

export interface HealthScoreDimensionWeights {
  inventory_movement: number;
  expiry_management: number;
  stock_availability: number;
  replenishment_discipline: number;
  inventory_reconciliation: number;
  capital_utilisation: number;
}

export interface PharmacyStockIntelligenceConfig {
  pharmacy_id: string;
  feature_enabled: boolean;
  thresholds: StockNotificationThresholds;
  score_weights: HealthScoreDimensionWeights;
  updated_by_name?: string;
  updated_at: string;
}

export interface MonthlyHealthScoreSnapshot {
  id: string;
  pharmacy_id: string;
  month_key: string; // YYYY-MM in Africa/Nairobi
  overall_score: number;
  dimensions: {
    inventory_movement: { score: number; weight: number; detail: string };
    expiry_management: { score: number; weight: number; detail: string };
    stock_availability: { score: number; weight: number; detail: string };
    replenishment_discipline: { score: number; weight: number; detail: string };
    inventory_reconciliation: { score: number; weight: number; detail: string };
    capital_utilisation: { score: number; weight: number; detail: string };
  };
  essential_medicines_exempted_count: number;
  areas_needing_improvement: string[];
  corrective_actions: string[];
  computed_at: string;
}

export interface StockAgeingItem {
  inventory_id: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  category: string;
  branch_id: string;
  branch_name: string;
  storage_location: string;
  supplier_name: string;
  supplier_lead_time_days: number;
  batch_number: string;
  expiry_date: string;
  days_to_expiry: number | null;
  expiry_bucket: ExpiryBucket;
  current_stock: number;
  reorder_level: number;
  max_stock_level: number;
  purchase_cost_kes: number | null;
  weighted_avg_cost_kes: number | null;
  effective_unit_cost_kes: number | null;
  unit_selling_price_kes: number;
  total_value_at_cost_kes: number | null;
  pct_of_total_inventory_value: number;
  data_incomplete: boolean;
  data_incomplete_reason?: string;
  costing_method: 'weighted_average' | 'batch_specific' | 'missing';
  last_sale_date: string | null;
  days_since_last_sale: number | null;
  days_in_stock: number;
  units_sold_in_period: number;
  avg_daily_units_sold: number;
  estimated_days_of_cover: number | null;
  ageing_class: StockAgeingClass;
  is_essential_or_emergency: boolean;
  purchasing_restricted: boolean;
  purchasing_restriction_reason?: string;
  received_at?: string;
  is_opening_balance?: boolean;
  capital_action_note?: string;
}

export interface ExpiryBatchItem {
  inventory_id: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  category: string;
  branch_id: string;
  branch_name: string;
  supplier_name: string;
  batch_number: string;
  expiry_date: string;
  days_to_expiry: number | null;
  expiry_bucket: ExpiryBucket;
  current_stock: number;
  effective_unit_cost_kes: number | null;
  cost_exposure_kes: number | null;
  data_incomplete: boolean;
  fefo_rank: number;
  fefo_recommended: boolean;
  is_blocked_from_sale: boolean;
  ageing_class: StockAgeingClass;
}

export interface PurchasingRecommendationItem {
  inventory_id: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  category: string;
  branch_id: string;
  branch_name: string;
  supplier_name: string;
  supplier_lead_time_days: number;
  current_stock: number;
  incoming_po_units: number;
  reorder_level: number;
  max_stock_level: number;
  avg_daily_units_sold: number;
  days_of_cover: number | null;
  effective_unit_cost_kes: number | null;
  suggested_order_qty: number;
  estimated_po_cost_kes: number | null;
  status: PurchasingRecommendationStatus;
  reason: string;
  ageing_class: StockAgeingClass;
  near_expiry_units: number;
  purchasing_restricted: boolean;
  is_essential_or_emergency: boolean;
}

export interface CapitalRecoveryItem {
  inventory_id: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  category: string;
  branch_id: string;
  branch_name: string;
  batch_number: string;
  expiry_date: string;
  days_to_expiry: number | null;
  supplier_name: string;
  current_stock: number;
  effective_unit_cost_kes: number | null;
  capital_tied_up_kes: number | null;
  data_incomplete: boolean;
  days_since_last_sale: number | null;
  last_sale_date: string | null;
  purchasing_restricted: boolean;
  suggested_interventions: string[];
  capital_action_note?: string;
}

export interface StockIntelligenceOverview {
  pharmacy_id: string;
  pharmacy_name: string;
  timezone: 'Africa/Nairobi';
  generated_at: string;
  filters: {
    branch_id: string;
    date_from: string;
    date_to: string;
    category: string;
    supplier: string;
    search: string;
  };
  branches: Array<{ id: string; name: string }>;
  categories: string[];
  suppliers: string[];
  summary: {
    total_inventory_value_kes: number;
    active_sku_count: number;
    zero_stock_excluded_count: number;
    data_incomplete_count: number;
    data_incomplete_units: number;
    fast_moving_value_kes: number;
    fast_moving_pct: number;
    fast_moving_count: number;
    slow_moving_value_kes: number;
    slow_moving_pct: number;
    slow_moving_count: number;
    non_moving_value_kes: number;
    non_moving_pct: number;
    non_moving_count: number;
    new_stock_value_kes: number;
    new_stock_pct: number;
    new_stock_count: number;
    no_sales_history_value_kes: number;
    no_sales_history_pct: number;
    no_sales_history_count: number;
    expired_stock_value_kes: number;
    expired_stock_count: number;
    approaching_expiry_value_kes: number;
    approaching_expiry_count: number;
    expiring_30_value_kes: number;
    expiring_30_count: number;
    expiring_60_value_kes: number;
    expiring_60_count: number;
    expiring_90_value_kes: number;
    expiring_90_count: number;
    capital_tied_non_moving_kes: number;
    products_requiring_replenishment_count: number;
    potential_stockout_alerts_count: number;
    capital_recovery_opportunity_kes: number;
    capital_recovery_scenarios: {
      pct_25_target_kes: number;
      pct_50_target_kes: number;
      pct_75_target_kes: number;
      pct_100_target_kes: number;
    };
  };
  last_completed_stocktake: {
    id: string;
    reference_number: string;
    approved_at: string;
    reviewed_by_name: string;
    net_variance_kes: number;
    status: string;
  } | null;
  pending_stocktakes_count: number;
  items: StockAgeingItem[];
  expiry_batches: ExpiryBatchItem[];
  purchasing_recommendations: PurchasingRecommendationItem[];
  capital_recovery_items: CapitalRecoveryItem[];
  health_score: {
    current: MonthlyHealthScoreSnapshot;
    previous: MonthlyHealthScoreSnapshot | null;
    delta_points: number | null;
    trend: 'improving' | 'stable' | 'declining' | 'baseline';
  };
  config: PharmacyStockIntelligenceConfig;
}

// ==============================================================================
// AFYACONNECT MULTI-SELLER INVOICING, SPLIT BILLING & eTIMS FRAMEWORK
// ==============================================================================

export type EtimsTaxClassification = 'EX' | 'ZR' | 'B_16' | 'NON_VAT' | 'OTHER';

export type EtimsIntegrationStatus =
  | 'Connected'
  | 'Not Configured'
  | 'Pending Verification'
  | 'Failed'
  | 'Suspended';

export type EtimsParticipationStatus =
  | 'active_etims'
  | 'manual_upload_only'
  | 'exempt_below_threshold'
  | 'pending_setup';

export type SplitFeePricingMode = 'percentage' | 'fixed' | 'percentage_plus_fixed';

export type SplitCollectionModel = 'patient_surcharge' | 'provider_commission';

export interface KlinikTaxConfig {
  id: string;
  legal_name: string;
  marketplace_brand: string;
  kra_pin: string;
  vat_registered: boolean;
  vat_registration_number?: string;
  business_address: string;
  default_platform_vat_classification: EtimsTaxClassification;
  default_platform_vat_rate_pct: number;
  platform_fee_vat_inclusive: boolean;
  fee_collection_model: SplitCollectionModel;
  fee_pricing_mode: SplitFeePricingMode;
  default_platform_fee_pct: number;
  default_platform_fee_fixed_kes: number;
  etims_environment: 'sandbox' | 'production';
  etims_integration_status: EtimsIntegrationStatus;
  etims_control_unit_number?: string;
  etims_api_base_url?: string;
  etims_branch_id?: string;
  etims_encrypted_credentials?: string;
  has_credentials?: boolean;
  last_successful_transmission_at?: string;
  last_error_message?: string;
  reconciliation_status: 'Matched' | 'Needs Review' | 'Unreconciled';
  updated_by_id?: string;
  updated_by_name?: string;
  updated_at: string;
}

export interface ProviderTaxInvoicingProfile {
  id: string;
  facility_id: string;
  legal_business_name: string;
  trading_name: string;
  kra_pin: string;
  business_registration_number: string;
  professional_licence_number: string;
  licensing_body: string;
  vat_registered: boolean;
  vat_registration_number?: string;
  default_vat_classification: EtimsTaxClassification;
  default_vat_rate_pct: number;
  etims_participation_status: EtimsParticipationStatus;
  etims_integration_status: EtimsIntegrationStatus;
  etims_control_unit_number?: string;
  etims_branch_id?: string;
  etims_environment: 'sandbox' | 'production';
  etims_api_base_url?: string;
  etims_encrypted_credentials?: string;
  has_credentials?: boolean;
  business_address: string;
  billing_contact_email: string;
  finance_contact_phone: string;
  custom_fee_collection_model?: SplitCollectionModel;
  custom_fee_pricing_mode?: SplitFeePricingMode;
  custom_platform_fee_pct?: number;
  custom_platform_fee_fixed_kes?: number;
  approval_status: 'pending_approval' | 'approved' | 'rejected' | 'suspended';
  approved_by_id?: string;
  approved_by_name?: string;
  approved_at?: string;
  rejection_reason?: string;
  last_successful_transmission_at?: string;
  last_error_message?: string;
  created_at: string;
  updated_at: string;
}

export interface TaxProfileAuditLog {
  id: string;
  facility_id: string;
  target_type: 'klinik' | 'provider';
  action: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  summary: string;
  before_state?: Record<string, any>;
  after_state?: Record<string, any>;
  created_at: string;
}

export interface SellerAllocationLine {
  seller_type: 'provider' | 'platform';
  seller_id: string;
  seller_name: string;
  seller_pin: string;
  gross_amount_kes: number;
  net_amount_ex_vat_kes: number;
  vat_amount_kes: number;
  vat_rate_pct: number;
  vat_code: EtimsTaxClassification;
  etims_provider_status: EtimsIntegrationStatus;
  accounting_category: 'provider_payable' | 'platform_revenue';
}

export interface SellerAllocationRecord {
  id: string;
  allocation_number: string;
  source_payment_id: string;
  booking_id: string;
  booking_reference: string;
  source_type: 'consultation_appointment' | 'customer_order';
  facility_id: string;
  facility_name: string;
  facility_type: string;
  service_category: string;
  patient_id: string;
  patient_name: string;
  patient_phone?: string;
  patient_email?: string;
  payment_method: string;
  mpesa_transaction_code: string;
  normalized_mpesa_code: string;
  payment_status: 'pending_verification' | 'succeeded' | 'underpaid' | 'failed' | 'refunded' | 'partially_refunded' | 'disputed';
  fee_collection_model: SplitCollectionModel;
  total_collected_kes: number;
  amount_requested_kes?: number;
  amount_paid_kes?: number;
  shortfall_kes?: number;
  reconciliation_status?: 'MATCHED' | 'UNDERPAID' | 'OVERPAID' | 'PENDING';
  provider_gross_kes: number;
  provider_net_ex_vat_kes: number;
  provider_vat_kes: number;
  provider_payable_kes: number;
  platform_fee_gross_kes: number;
  platform_fee_ex_vat_kes: number;
  platform_output_vat_kes: number;
  gateway_fee_kes: number;
  sellers: SellerAllocationLine[];
  receipt_id?: string;
  receipt_number?: string;
  provider_tax_invoice_id?: string;
  klinik_tax_invoice_id?: string;
  ledger_journal_id?: string;
  settlement_id?: string;
  is_historical_migration?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConsolidatedBookingReceipt {
  id: string;
  receipt_number: string; // AFC-2026-XXXXXX
  is_tax_invoice: false;
  issued_at: string;
  booking_id: string;
  booking_reference: string;
  source_type: 'consultation_appointment' | 'customer_order';
  allocation_id: string;
  patient_id: string;
  patient_name: string;
  patient_phone: string;
  patient_email?: string;
  provider_id: string;
  provider_display_name: string;
  provider_legal_name: string;
  service_description: string;
  appointment_datetime_label: string;
  line_items: Array<{
    description: string;
    seller_name: string;
    seller_type: 'provider' | 'platform';
    amount_kes: number;
  }>;
  total_paid_kes: number;
  amount_requested_kes?: number;
  amount_paid_kes?: number;
  shortfall_kes?: number;
  reconciliation_status?: 'MATCHED' | 'UNDERPAID' | 'OVERPAID' | 'PENDING';
  medical_service_amount_kes: number;
  platform_fee_kes: number;
  provider_payable_kes: number;
  klinik_platform_revenue_kes: number;
  klinik_vat_inclusive: boolean;
  payment_method: string;
  mpesa_transaction_code: string;
  payment_status: 'Successful' | 'Pending' | 'Underpaid' | 'Refunded' | 'Partially Refunded';
  terms_notice: string;
  provider_tax_invoice_id: string;
  klinik_tax_invoice_id: string;
  email_sent_to?: string;
  email_sent_at?: string;
  created_at: string;
}

export type SellerTaxInvoiceStatus =
  | 'PENDING_ETIMS_ISSUANCE'
  | 'SUBMITTED'
  | 'ISSUED'
  | 'PENDING_MANUAL_UPLOAD'
  | 'MANUAL_UPLOADED_PENDING_VERIFICATION'
  | 'FAILED'
  | 'CREDIT_NOTE_ISSUED'
  | 'PARTIALLY_CREDITED';

export interface SellerTaxInvoiceLine {
  description: string;
  quantity: number;
  unit_price_kes: number;
  subtotal_ex_vat_kes: number;
  vat_rate_pct: number;
  vat_amount_kes: number;
  total_kes: number;
  vat_classification: EtimsTaxClassification;
}

export interface SellerTaxInvoiceRecord {
  id: string;
  issuer_type: 'provider' | 'platform';
  seller_id: string; // facility_id or 'klinik'
  seller_legal_name: string;
  seller_trading_name?: string;
  seller_kra_pin: string;
  seller_vat_number?: string;
  seller_licence_label?: string;
  seller_address: string;
  invoice_number?: string; // Strictly assigned ONLY upon authentic eTIMS ack or verified manual upload
  etims_control_unit_number?: string;
  etims_qr_payload?: string;
  etims_scu_receipt_signature?: string;
  etims_acknowledgement_ref?: string;
  etims_submitted_at?: string;
  etims_acknowledged_at?: string;
  manual_upload_url?: string;
  manual_upload_filename?: string;
  manual_upload_verified?: boolean;
  manual_upload_verified_by_id?: string;
  manual_upload_verified_by_name?: string;
  manual_upload_verified_at?: string;
  booking_id: string;
  booking_reference: string;
  receipt_id: string;
  receipt_number: string;
  allocation_id: string;
  bill_to_name: string;
  bill_to_phone?: string;
  bill_to_email?: string;
  bill_to_pin?: string;
  issue_date: string;
  line_items: SellerTaxInvoiceLine[];
  subtotal_ex_vat_kes: number;
  vat_amount_kes: number;
  total_kes: number;
  vat_classification: EtimsTaxClassification;
  vat_classification_label: string;
  mpesa_reference: string;
  seller_note: string;
  status: SellerTaxInvoiceStatus;
  failure_reason?: string;
  retry_count: number;
  is_immutable: boolean;
  version: number;
  credit_note_ids: string[];
  audit_history: Array<{
    action: string;
    actor_id: string;
    actor_name: string;
    actor_role: string;
    details: string;
    timestamp: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface ETIMSTransmissionRecord {
  id: string;
  invoice_id: string;
  issuer_type: 'provider' | 'platform';
  seller_id: string;
  seller_name: string;
  environment: 'sandbox' | 'production';
  endpoint_url?: string;
  attempt_number: number;
  request_payload_summary: Record<string, any>;
  response_status_code?: number;
  response_summary?: string;
  acknowledgement_ref?: string;
  returned_invoice_number?: string;
  returned_cu_number?: string;
  returned_qr_payload?: string;
  status: 'PENDING' | 'ACKNOWLEDGED' | 'FAILED';
  error_message?: string;
  created_at: string;
}

export type GLAccountType = 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EXPENSE';

export interface GLAccount {
  code: string;
  name: string;
  account_type: GLAccountType;
  normal_balance: 'DEBIT' | 'CREDIT';
  description: string;
}

export interface GLJournalLine {
  account_code: string;
  account_name: string;
  account_type: GLAccountType;
  debit_kes: number;
  credit_kes: number;
  seller_type?: 'provider' | 'platform';
  seller_id?: string;
  narration?: string;
}

export interface GLJournalEntry {
  id: string;
  journal_number: string;
  posting_date: string;
  source_type:
    | 'booking_payment'
    | 'provider_payout'
    | 'gateway_charge'
    | 'sms_notification_charge'
    | 'split_refund'
    | 'payment_dispute'
    | 'dispute_release'
    | 'historical_migration';
  source_id: string;
  booking_id?: string;
  booking_reference?: string;
  facility_id?: string;
  mpesa_reference?: string;
  description: string;
  lines: GLJournalLine[];
  total_debit_kes: number;
  total_credit_kes: number;
  is_balanced: boolean;
  created_by_id: string;
  created_by_name: string;
  created_at: string;
}

export type SplitRefundType =
  | 'full_refund'
  | 'partial_provider_refund'
  | 'platform_fee_refund'
  | 'combined_refund'
  | 'payment_reversal'
  | 'disputed_payment';

export interface TaxCreditNoteRecord {
  id: string;
  credit_note_number: string;
  seller_type: 'provider' | 'platform';
  seller_id: string;
  seller_legal_name: string;
  seller_kra_pin: string;
  original_invoice_id: string;
  original_invoice_number?: string;
  split_refund_id: string;
  booking_id: string;
  booking_reference: string;
  receipt_number: string;
  amount_ex_vat_kes: number;
  vat_adjustment_kes: number;
  total_credit_kes: number;
  reason: string;
  etims_credit_note_ref?: string;
  status: 'PENDING_ETIMS_CREDIT_NOTE' | 'ISSUED' | 'MANUAL_ADJUSTMENT_REQUIRED';
  approved_by_id: string;
  approved_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface SplitRefundRecord {
  id: string;
  refund_reference: string;
  refund_type: SplitRefundType;
  original_booking_id: string;
  original_booking_reference: string;
  original_receipt_id: string;
  original_receipt_number: string;
  original_provider_invoice_id?: string;
  original_provider_invoice_number?: string;
  original_klinik_invoice_id?: string;
  original_klinik_invoice_number?: string;
  allocation_id: string;
  facility_id: string;
  facility_name: string;
  patient_id: string;
  patient_name: string;
  refunded_seller: 'provider' | 'platform' | 'both';
  provider_refund_kes: number;
  platform_refund_gross_kes: number;
  platform_refund_ex_vat_kes: number;
  platform_vat_adjustment_kes: number;
  total_refund_kes: number;
  refund_reason: string;
  approval_officer_id: string;
  approval_officer_name: string;
  refund_transaction_reference: string;
  provider_credit_note_id?: string;
  provider_credit_note_number?: string;
  klinik_credit_note_id?: string;
  klinik_credit_note_number?: string;
  journal_entry_id?: string;
  status: 'COMPLETED' | 'PENDING_TAX_ADJUSTMENT';
  created_at: string;
}

// ==========================================
// DATA PROTECTION, PRIVACY, CONSENT & PROVIDER DPA TYPES
// ==========================================

export type DataProcessingRoleType =
  | 'klinik_controller'
  | 'provider_controller'
  | 'klinik_processor'
  | 'joint_controller';

export interface DataProcessingRoleMatrixRow {
  id: string;
  activity_code: string;
  activity_name: string;
  role_classification: DataProcessingRoleType;
  controller_entity: string;
  processor_entity: string;
  data_categories: string[];
  lawful_basis_dpa2019: string;
  section_41_health_condition?: string;
  purpose_summary: string;
  joint_responsibility_allocation?: string;
  retention_category_code: string;
  is_active: boolean;
  updated_at: string;
  updated_by?: string;
}

export type ProviderDPAStatus =
  | 'unsigned'
  | 'active'
  | 'expired'
  | 'terminated'
  | 'superseded_pending_reacceptance';

export interface ProviderDPASecurityControlItem {
  control_id: string;
  control_name: string;
  category:
    | 'encryption_transport'
    | 'encryption_rest'
    | 'access_control'
    | 'audit_logging'
    | 'incident_response'
    | 'backup_recovery'
    | 'sub_processor_vetting'
    | 'ai_data_governance';
  implementation_state: 'verified_technical' | 'documented_organizational' | 'unverified_pending';
  notes: string;
  verified_by?: string;
  verified_at?: string;
}

export interface ProviderDPAAgreement {
  id: string;
  dpa_reference: string;
  facility_id: string;
  facility_name: string;
  facility_type: 'pharmacy' | 'professional_centre';
  provider_legal_name: string;
  provider_registration_number?: string;
  provider_licence_number?: string;
  provider_kra_pin?: string;
  provider_odpc_registration?: string;
  provider_address?: string;
  provider_contact_email?: string;
  klinik_entity_name: string;
  dpa_version: string;
  status: ProviderDPAStatus;
  mandatory_clauses_count: number;
  clauses_acknowledged: boolean;
  security_controls_checklist: ProviderDPASecurityControlItem[];
  sub_processor_snapshot_version: string;
  cross_border_transfer_basis?: string;
  accepted_by_user_id?: string;
  accepted_by_name?: string;
  accepted_by_designation?: string;
  electronic_signature?: string;
  accepted_at?: string;
  accepted_ip?: string;
  accepted_user_agent?: string;
  effective_from?: string;
  expires_at?: string;
  terminated_at?: string;
  termination_reason?: string;
  integrity_hash?: string;
  pdf_url?: string;
  created_at: string;
  updated_at: string;
}

export type SubProcessorVerificationStatus =
  | 'verified_dpa_executed'
  | 'pending_dpa_execution'
  | 'cross_border_safeguard_pending'
  | 'internal_platform_runtime';

export interface SubProcessorRecord {
  id: string;
  vendor_name: string;
  service_purpose: string;
  processing_role: 'sub_processor' | 'payment_gateway' | 'regulatory_authority_endpoint' | 'ai_inference_processor';
  data_categories_shared: string[];
  identifiable_health_data_shared: boolean;
  hosting_country_or_region: string;
  cross_border_transfer: boolean;
  transfer_safeguard_s48: string;
  dpa_execution_status: SubProcessorVerificationStatus;
  dpa_reference_or_notes?: string;
  configured_env_vars: string[];
  is_active: boolean;
  last_reviewed_at: string;
  reviewed_by?: string;
  created_at?: string;
  updated_at?: string;
}

export type ConsentTouchpointKey =
  | 'registration'
  | 'first_booking'
  | 'first_consultation'
  | 'prescription_upload'
  | 'first_purchase'
  | 'first_counselling';

export interface PatientTouchpointAcknowledgement {
  id: string;
  user_id: string;
  customer_id: string;
  touchpoint: ConsentTouchpointKey;
  notice_version: string;
  notice_title: string;
  acknowledged_at: string;
  facility_id?: string;
  reference_id?: string;
  ip_address?: string;
}

export interface MinorGuardianConsentRecord {
  id: string;
  minor_reference_code: string;
  minor_user_id?: string;
  minor_customer_id?: string;
  minor_name: string;
  minor_dob: string;
  minor_age_years: number;
  guardian_user_id?: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
  guardian_email?: string;
  guardian_id_number_last4?: string;
  service_context: 'registration' | 'consultation' | 'counselling' | 'prescription' | 'dependant_profile';
  facility_id?: string;
  practitioner_id?: string;
  consent_status: 'granted_by_guardian' | 'pending_clinical_legal_review' | 'approved_after_review' | 'withdrawn' | 'declined';
  requires_clinical_legal_review: boolean;
  clinical_legal_review_reason?: string;
  reviewed_by_id?: string;
  reviewed_by_name?: string;
  reviewed_at?: string;
  review_notes?: string;
  exclude_from_corporate_reporting: true;
  counselling_safeguard_note?: string;
  granted_at: string;
  withdrawn_at?: string;
  created_at: string;
  updated_at: string;
}

export interface DataRetentionPolicyRule {
  id: string;
  category_code: string;
  category_name: string;
  data_scope_description: string;
  controller_owner: string;
  retention_period_value: number;
  retention_period_unit: 'days' | 'months' | 'years';
  retention_days_equivalent: number;
  statutory_basis: string;
  legal_verification_status: 'verified_statutory' | 'configurable_policy_pending_signoff';
  deletion_action: 'secure_erase' | 'anonymise' | 'archive_locked_for_statutory_retention';
  backup_expiry_days: number;
  auto_alert_days_before_expiry: number;
  is_active: boolean;
  updated_at: string;
  updated_by?: string;
}

export interface LegalHoldRecord {
  id: string;
  hold_reference: string;
  category_code: string;
  target_record_type: string;
  target_record_id: string;
  patient_or_facility_id?: string;
  reason: string;
  authority_or_case_ref?: string;
  status: 'active' | 'released';
  placed_by_id: string;
  placed_by_name: string;
  placed_at: string;
  released_by_id?: string;
  released_by_name?: string;
  released_at?: string;
  release_notes?: string;
}

export interface DeletionCertificationRecord {
  id: string;
  certificate_number: string;
  category_code: string;
  target_record_type: string;
  target_record_id: string;
  subject_id?: string;
  subject_name?: string;
  action_taken: 'anonymised' | 'erased' | 'account_closed_clinical_retained';
  retention_rule_applied: string;
  backup_purge_due_at: string;
  executed_by_id: string;
  executed_by_name: string;
  executed_at: string;
  integrity_hash: string;
  notes?: string;
}

export type BreachSeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export interface DataBreachIncident {
  id: string;
  incident_reference: string;
  title: string;
  description: string;
  breach_category:
    | 'unauthorised_access'
    | 'data_exfiltration'
    | 'misdirected_clinical_record'
    | 'device_loss'
    | 'sub_processor_incident'
    | 'ransomware_or_integrity'
    | 'other';
  severity: BreachSeverityLevel;
  affected_controller: 'klinik_telehealth_limited' | 'healthcare_provider' | 'joint';
  affected_facility_ids: string[];
  affected_data_categories: string[];
  estimated_affected_subjects: number;
  includes_sensitive_health_data: boolean;
  includes_minor_data: boolean;
  status: 'detected' | 'assessing' | 'contained' | 'notified_provider' | 'notified_odpc' | 'notified_patients' | 'closed';
  discovered_at: string;
  internal_assessment_due_at: string; // 24h SLA
  internal_assessment_completed_at?: string;
  provider_notification_due_at: string; // 48h processor-to-controller SLA
  provider_notified_at?: string;
  provider_notification_notes?: string;
  odpc_notification_due_at: string; // 72h DPA 2019 s.43 SLA
  odpc_notified_at?: string;
  odpc_reference_number?: string;
  patient_notification_required: boolean;
  patient_notified_at?: string;
  patient_notification_channel?: string;
  containment_actions: Array<{
    id: string;
    action: string;
    actor_name: string;
    timestamp: string;
  }>;
  remediation_summary?: string;
  reported_by_id: string;
  reported_by_name: string;
  created_at: string;
  updated_at: string;
}

export interface DPIARecord {
  id: string;
  dpia_reference: string;
  processing_activity: string;
  system_module: string;
  data_types_involved: string[];
  risk_level: 'low' | 'medium' | 'high';
  mitigation_measures: string[];
  residual_risk_acceptable: boolean;
  odpc_consultation_required: boolean;
  status: 'draft' | 'under_review' | 'approved' | 'requires_remediation';
  owner_name: string;
  approved_by_name?: string;
  approved_at?: string;
  next_review_date: string;
  updated_at: string;
}

export interface LegalReconciliationItem {
  id: string;
  document_slug: LegalDocumentSlug;
  document_name: string;
  existing_status: 'exists_needs_reconciliation' | 'exists_aligned' | 'missing_to_create';
  findings: string;
  required_action: string;
  reconciliation_status: 'reconciled' | 'pending_legal_signoff';
  updated_at: string;
}

export interface OutstandingLegalDecision {
  id: string;
  decision_code: string;
  title: string;
  category:
    | 'entity_registration'
    | 'dpo_designation'
    | 'odpc_registration'
    | 'retention_schedule'
    | 'cross_border_transfers'
    | 'minor_consent_thresholds'
    | 'sub_processor_dpa'
    | 'clinical_liability';
  status: 'pending_superadmin_approval' | 'approved_and_resolved';
  description: string;
  recommended_action: string;
  resolution_notes?: string;
  resolved_by_name?: string;
  resolved_at?: string;
  updated_at: string;
}

// ============================================================================
// PART A-M: PATIENT REGISTRATION, RECEPTION, TRIAGE, SOAP, COUNSELLING & QUEUES
// ============================================================================

export type OperationalQueueType =
  | 'medical_reception'
  | 'medical_triage'
  | 'medical_consultation'
  | 'counselling_reception'
  | 'counselling_allocation';

export type MedicalPhysicalStatus =
  | 'Booked'
  | 'Awaiting Check-in'
  | 'Checked In'
  | 'Payment Pending'
  | 'Payment Cleared'
  | 'Awaiting Triage'
  | 'Triage in Progress'
  | 'Emergency Escalation'
  | 'Very Urgent'
  | 'Urgent'
  | 'Routine'
  | 'Reassessment Required'
  | 'Awaiting Practitioner'
  | 'Assigned'
  | 'In Consultation'
  | 'Completed'
  | 'Follow-up Required'
  | 'Referred'
  | 'Rescheduled'
  | 'Cancelled'
  | 'No-show';

export type CounsellingPhysicalStatus =
  | 'Booked'
  | 'Awaiting Check-in'
  | 'Checked In'
  | 'Payment Pending'
  | 'Payment Cleared'
  | 'Awaiting Assignment'
  | 'Assigned'
  | 'Counsellor Notified'
  | 'Ready for Session'
  | 'In Session'
  | 'Completed'
  | 'Follow-up Required'
  | 'Rescheduled'
  | 'Cancelled'
  | 'No-show';

export type ValidatedPaymentMethod =
  | 'mpesa'
  | 'sasapay'
  | 'card'
  | 'cash'
  | 'corporate_sponsorship'
  | 'insurance_coverage'
  | 'prepaid_package'
  | 'approved_complimentary'
  | 'approved_exemption';

export type ValidatedPaymentStatus =
  | 'Pending'
  | 'Awaiting Verification'
  | 'Paid'
  | 'Partially Paid'
  | 'Corporate Sponsored'
  | 'Prepaid'
  | 'Waived / Approved Exemption'
  | 'Failed'
  | 'Refunded';

export interface PatientDuplicateReconciliationLog {
  id: string;
  facility_id: string;
  primary_patient_id: string;
  duplicate_patient_id: string;
  reason: string;
  reconciled_by_id: string;
  reconciled_by_name: string;
  reconciled_at: string;
  preserved_snapshot: Record<string, any>;
}

export interface PatientCheckInRecord {
  id: string;
  facility_id: string;
  service_track: 'medical' | 'counselling';
  consultation_channel: ConsultationMode;
  queue_type: OperationalQueueType;
  patient_id: string;
  patient_name: string;
  patient_number: string;
  appointment_id?: string;
  appointment_reference?: string;
  is_walk_in: boolean;
  is_returning_patient: boolean;
  requested_service: string;
  preferred_practitioner_id?: string;
  preferred_practitioner_name?: string;
  assigned_practitioner_id?: string;
  assigned_practitioner_name?: string;
  identity_confirmed: boolean;
  identity_confirmation_method?: string;
  consent_verified: boolean;
  payment_method: ValidatedPaymentMethod;
  payment_status: ValidatedPaymentStatus;
  payment_reference?: string;
  payment_verified_source?: 'sasapay_gateway' | 'cash_receipt' | 'corporate_eligibility' | 'insurance_auth' | 'prepaid_entitlement' | 'manager_waiver' | 'emergency_bypass';
  amount_due_kes: number;
  amount_paid_kes: number;
  operational_status: MedicalPhysicalStatus | CounsellingPhysicalStatus;
  emergency_override_active: boolean;
  minimal_reception_instruction?: string; // e.g., "Immediate clinical assistance required" or "Urgent clinician/supervisor assistance required."
  checked_in_by_id: string;
  checked_in_by_name: string;
  checked_in_at: string;
  triage_id?: string;
  encounter_id?: string;
  status_history: Array<{
    from_status?: string;
    to_status: string;
    changed_by_id: string;
    changed_by_name: string;
    reason?: string;
    timestamp: string;
  }>;
  created_at: string;
  updated_at: string;
}

export type TriageUrgencyCategory =
  | 'Emergency'
  | 'Very Urgent'
  | 'Urgent'
  | 'Routine'
  | 'Reassessment Required';

export interface TriageVitalObservation {
  vital_type:
    | 'systolic_bp'
    | 'diastolic_bp'
    | 'blood_pressure_combined'
    | 'pulse_rate'
    | 'respiratory_rate'
    | 'temperature'
    | 'spo2'
    | 'weight'
    | 'height'
    | 'bmi'
    | 'blood_glucose'
    | 'pain_score'
    | 'other';
  label: string;
  value: string | number;
  unit: string;
  measured_at: string;
  method?: string;
  source: 'measured_directly' | 'patient_reported';
  recorded_by_id: string;
  recorded_by_name: string;
}

export interface ClinicalTriageAssessmentRecord {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  patient_number: string;
  checkin_id?: string;
  appointment_id?: string;
  appointment_reference?: string;
  encounter_reference: string;
  arrival_at: string;
  triage_at: string;
  triage_officer_id: string;
  triage_officer_name: string;
  professional_designation: string;
  consultation_type: string;
  visit_origin: 'walk_in' | 'scheduled_appointment' | 'emergency_arrival';
  // Presenting Complaint (§4.2.B)
  presenting_complaint: {
    main_reason: string;
    symptom_description: string;
    onset?: string;
    duration?: string;
    severity?: string;
    progression?: string;
    associated_symptoms?: string;
    relevant_history?: string;
    immediate_concern?: string;
    source_of_information: 'patient' | 'guardian' | 'companion' | 'paramedic' | 'other';
  };
  // Vital Signs (§4.2.C) - strictly only recorded values, never defaulted normal
  vital_observations: TriageVitalObservation[];
  calculated_bmi?: number;
  // Initial Clinical Assessment (§4.2.D)
  initial_clinical_assessment: {
    general_appearance?: string;
    level_of_consciousness?: string;
    breathing_difficulty?: string;
    visible_distress?: string;
    mobility_ability_to_walk?: string;
    pain_or_discomfort?: string;
    bleeding_or_injury?: string;
    neurological_symptoms?: string;
    warning_signs?: string;
    actions_taken?: string;
  };
  // Decision support alerts (clearly labeled advisory only)
  decision_support_alerts?: Array<{
    rule_id: string;
    label: string;
    advisory_message: string;
    reviewed_by_name?: string;
    reviewed_at?: string;
    action_taken?: string;
  }>;
  urgency_category: TriageUrgencyCategory;
  // Handover (§4.6)
  handover?: {
    routed_to_practitioner_id?: string;
    routed_to_practitioner_name?: string;
    routed_to_service?: string;
    handover_notes: string;
    handed_over_at: string;
    handed_over_by_id: string;
    handed_over_by_name: string;
  };
  document_status: 'draft' | 'pending_signoff' | 'signed' | 'amended_addendum';
  signed_at?: string;
  signed_by_id?: string;
  signed_by_name?: string;
  addenda?: Array<{
    id: string;
    reason: string;
    text: string;
    author_id: string;
    author_name: string;
    created_at: string;
  }>;
  reassessment_ids: string[];
  escalation_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ClinicalTriageReassessmentRecord {
  id: string;
  triage_assessment_id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  reassessed_at: string;
  new_observations: TriageVitalObservation[];
  clinical_findings_update: string;
  previous_urgency: TriageUrgencyCategory;
  updated_urgency: TriageUrgencyCategory;
  reason_for_reassessment: string;
  action_taken: string;
  responsible_professional_id: string;
  responsible_professional_name: string;
  responsible_designation: string;
  created_at: string;
}

export interface ClinicalTriageEmergencyEscalation {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  checkin_id?: string;
  triage_assessment_id?: string;
  appointment_id?: string;
  bypassed_registration: boolean;
  bypassed_payment: boolean;
  emergency_reason: string;
  clinical_indicators: string[];
  escalated_to_practitioner_id?: string;
  escalated_to_practitioner_name?: string;
  response_team_notified_ids: string[];
  actions_taken: string;
  referral_or_transfer_record?: string;
  status: 'active' | 'stabilised' | 'transferred' | 'resolved';
  triggered_by_id: string;
  triggered_by_name: string;
  triggered_by_role: Role;
  escalated_at: string;
  resolved_at?: string;
  resolved_by_name?: string;
}

export type ClinicalInformationSource =
  | 'Practitioner Observed'
  | 'Patient Reported'
  | 'Third-Party Reported'
  | 'Device Measured'
  | 'Patient Submitted'
  | 'Not Assessed'
  | 'Not Applicable';

export type ClinicalDocumentSignOffStatus =
  | 'draft'
  | 'pending_signoff'
  | 'signed'
  | 'amended_addendum';

export interface StructuredMedicalSoapNote {
  id: string;
  facility_id: string;
  patient_id: string;
  patient_name: string;
  practitioner_id: string;
  practitioner_name: string;
  practitioner_designation: string;
  appointment_id?: string;
  appointment_reference?: string;
  encounter_reference: string;
  triage_assessment_id?: string;
  consultation_date_time: string;
  consultation_type: string;
  consultation_channel: ConsultationMode;
  template_used?: string;
  // Subjective (§5.1.A)
  subjective: {
    chief_complaint: string;
    history_of_presenting_complaint: string;
    onset_and_duration?: string;
    severity?: string;
    frequency_and_progression?: string;
    associated_symptoms?: string;
    aggravating_and_relieving_factors?: string;
    relevant_medical_history?: string;
    surgical_history?: string;
    medication_history?: string;
    allergies_and_adverse_reactions?: string;
    family_history?: string;
    social_history?: string;
    relevant_lifestyle_factors?: string;
    previous_treatment_and_response?: string;
    review_of_systems?: string;
    source_classification?: ClinicalInformationSource;
  };
  // Objective (§5.1.B)
  objective: {
    vital_signs_summary?: string;
    physical_examination?: string;
    relevant_clinical_observations?: string;
    investigation_results?: string;
    uploaded_clinical_documents?: string[];
    relevant_images?: string[];
    findings_sources?: Record<string, ClinicalInformationSource>;
  };
  // Channel-specific documentation (§5.3)
  channel_specific: {
    physical?: {
      directly_measured_vitals?: boolean;
      physical_exam_findings?: string;
      practitioner_observations?: string;
      investigations_reviewed?: string;
    };
    video?: {
      visual_observations?: string;
      patient_or_device_reported_vitals?: string;
      visual_limitations?: string;
      areas_not_physically_examined?: string;
      physical_exam_recommended?: boolean;
    };
    phone?: {
      verbal_history_summary?: string;
      audible_observations?: string;
      patient_reported_measurements?: string;
      assessment_limitations?: string;
      in_person_exam_recommended?: boolean;
    };
    chat?: {
      written_history_summary?: string;
      conversation_summary?: string;
      uploaded_files_reviewed?: string[];
      patient_reported_measurements?: string;
      practitioner_observations?: string;
      assessment_limitations?: string;
      recommended_followup_channel?: 'none' | 'physical' | 'video' | 'phone';
    };
  };
  // Assessment (§5.1.C)
  assessment: {
    primary_diagnosis: string;
    secondary_diagnosis?: string;
    differential_diagnosis?: string;
    icd10_code?: string;
    clinical_reasoning?: string;
    supporting_findings?: string;
    clinical_severity_or_urgency?: string;
  };
  // Plan (§5.1.D)
  plan: {
    treatment_plan: string;
    medications?: Array<{
      medication_name: string;
      dosage: string;
      frequency: string;
      duration: string;
      route_of_administration: string;
    }>;
    investigations_ordered?: string;
    referrals?: string;
    patient_education?: string;
    lifestyle_recommendations?: string;
    warning_signs_return_precautions?: string;
    follow_up_date?: string;
    follow_up_instructions?: string;
  };
  document_status: ClinicalDocumentSignOffStatus;
  signed_at?: string;
  signed_by_id?: string;
  signed_by_name?: string;
  addenda: ClinicalNoteAddendum[];
  created_by_id: string;
  updated_by_id?: string;
  created_at: string;
  updated_at: string;
}

export type CounsellingSessionType =
  | 'Initial counselling assessment'
  | 'Individual counselling'
  | 'Couple counselling'
  | 'Family counselling'
  | 'Group counselling'
  | 'Psychological assessment'
  | 'Follow-up counselling'
  | 'Crisis intervention'
  | 'Psychosocial support';

export type CounsellingScreeningToolName = 'PHQ-9' | 'GAD-7' | 'WHO-5' | 'PCL-5';

export interface CounsellingScreeningRecord {
  id: string;
  facility_id: string;
  client_id: string;
  client_name: string;
  session_note_id?: string;
  appointment_id?: string;
  tool_name: CounsellingScreeningToolName;
  tool_version: string;
  administration_date: string;
  responses: Array<{ item_index: number; question: string; score: number; answer_label?: string }>;
  total_score: number;
  interpretation_band: string;
  practitioner_comments?: string;
  recommended_action?: string;
  follow_up_assessment_date?: string;
  // Guardrail: screening score is advisory only, never an automated psychiatric diagnosis
  is_automated_diagnosis: false;
  administered_by_id: string;
  administered_by_name: string;
  created_at: string;
}

export type CounsellingRiskLevel =
  | 'No immediate risk identified'
  | 'Low'
  | 'Moderate'
  | 'High'
  | 'Imminent'
  | 'Further assessment required';

export interface CounsellingSmartGoal {
  id: string;
  goal_description: string;
  desired_outcome: string;
  agreed_actions: string;
  target_date?: string;
  progress_status: 'not_started' | 'in_progress' | 'achieved' | 'revised' | 'discontinued';
  review_date?: string;
  outcome?: string;
}

export interface CounsellingClinicalNoteRecord {
  id: string;
  facility_id: string;
  client_id: string;
  client_name: string;
  counsellor_id: string;
  counsellor_name: string;
  professional_designation: string;
  appointment_id?: string;
  encounter_reference: string;
  session_date_time: string;
  session_number: number;
  consultation_channel: ConsultationMode;
  session_duration_minutes: number;
  referral_source?: string;
  session_type: CounsellingSessionType;
  note_category: 'initial_assessment' | 'progress_note' | 'closure_discharge';
  // §6.2 Initial Counselling Assessment
  initial_assessment?: {
    presenting_concerns: {
      main_reason: string;
      client_description: string;
      onset_and_duration?: string;
      frequency_and_severity?: string;
      impact_on_daily_functioning?: string;
      impact_on_relationships?: string;
      impact_on_work_school_social?: string;
      client_expectations?: string;
    };
    psychosocial_history?: {
      family_relationship_context?: string;
      social_support?: string;
      employment_or_education?: string;
      financial_stressors?: string;
      significant_life_events?: string;
      trauma_history?: string;
      previous_counselling_experience?: string;
      previous_mental_health_support?: string;
      relevant_substance_use?: string;
      other_psychosocial_factors?: string;
    };
    strengths_and_protective_factors?: {
      personal_strengths?: string;
      coping_strategies?: string;
      support_networks?: string;
      positive_relationships?: string;
      personal_goals?: string;
      resilience_factors?: string;
    };
  };
  // §6.3 Channel-adapted Observations / MSE (appearance strictly disallowed when phone)
  mental_status_observations?: {
    appearance?: string; // omitted/blocked for phone channel
    behaviour?: string;
    engagement?: string;
    speech_and_communication?: string;
    mood_as_reported?: string;
    affect_as_observed?: string;
    thought_process?: string;
    attention_and_concentration?: string;
    orientation?: string;
    emotional_expression?: string;
    relevant_behavioural_observations?: string;
  };
  // §6.4 Screenings linked
  screening_ids?: string[];
  // §6.5 Restricted Risk & Safeguarding Assessment
  risk_safeguarding?: {
    suicidal_thoughts?: string;
    self_harm_thoughts_or_behaviours?: string;
    previous_suicide_attempts?: string;
    intent?: string;
    plan?: string;
    access_to_means?: string;
    harm_to_others?: string;
    abuse_or_violence?: string;
    gbv_concerns?: string;
    child_or_vulnerable_adult_safeguarding?: string;
    severe_psychological_distress?: string;
    substance_related_risks?: string;
    immediate_safety_concerns?: string;
    protective_factors?: string;
    risk_classification: CounsellingRiskLevel;
    assessed_by_human_id: string;
    assessed_by_human_name: string;
    assessed_at: string;
    escalation_actions?: string;
    safety_plan_created?: boolean;
    referral_details?: string;
    supervisor_notified_id?: string;
    supervisor_notified_name?: string;
    supervisor_notified_at?: string;
    follow_up_arrangements?: string;
  };
  // §6.6 Counselling Formulation
  formulation?: {
    presenting_problems: string;
    precipitating_factors?: string;
    maintaining_factors?: string;
    protective_factors?: string;
    social_environmental_context?: string;
    emotional_behavioural_patterns?: string;
    professional_formulation: string;
  };
  // §6.7 SMART Goals & Interventions
  smart_goals?: CounsellingSmartGoal[];
  interventions_applied?: string[];
  // §6.8 Session Progress Note
  progress_note?: {
    progress_since_previous_session?: string;
    goals_reviewed?: string;
    client_response?: string;
    challenges_encountered?: string;
    risk_reassessment_summary?: string;
    agreed_actions?: string;
    next_session_objectives?: string;
    follow_up_arrangements?: string;
  };
  // §6.9 Closure & Discharge Summary
  closure_discharge?: {
    reason_for_closure: string;
    total_sessions_completed: number;
    initial_presenting_concerns?: string;
    goals_achieved?: string;
    progress_made?: string;
    outstanding_concerns?: string;
    final_risk_assessment?: CounsellingRiskLevel;
    referral_or_onward_care?: string;
    coping_or_relapse_prevention_plan?: string;
    recommendations?: string;
    closure_date: string;
  };
  // §6.10 Channel-specific adaptation notes
  channel_adaptation?: {
    identity_confirmed?: boolean;
    privacy_confirmed?: boolean;
    consent_confirmed?: boolean;
    connectivity_interruptions?: string;
    assessment_limitations?: string;
    session_start_time?: string;
    session_end_time?: string;
  };
  // §13 Strict Confidentiality Separation
  private_process_notes?: string; // Never exposed to receptionists, facility admins, general medical summary, or general exports
  approved_client_facing_plan?: string; // Only this summary/plan may be shared with the client
  document_status: ClinicalDocumentSignOffStatus;
  signed_at?: string;
  signed_by_id?: string;
  signed_by_name?: string;
  addenda: ClinicalNoteAddendum[];
  created_at: string;
  updated_at: string;
}

export interface CounsellingClientPreferenceRecord {
  id: string;
  facility_id: string;
  client_id: string;
  client_name: string;
  selection_mode:
    | 'specific_counsellor'
    | 'previous_preferred_counsellor'
    | 'next_available_qualified'
    | 'no_preference';
  preferred_counsellor_id?: string;
  preferred_counsellor_name?: string;
  previous_counsellor_id?: string;
  preferred_gender: 'Male' | 'Female' | 'No preference' | 'Prefer not to disclose';
  preferred_age_bracket: '20-30' | '31-40' | '41-50' | 'Above 50' | 'No preference' | 'Prefer not to disclose';
  preferred_languages: string[];
  specialisations: string[];
  optional_preferences?: {
    communication_style?: string;
    cultural_understanding?: string;
    faith_sensitive_counselling?: string;
    format_experience?: 'individual' | 'couple' | 'family' | 'any';
    accessibility_requirements?: string;
    other_notes?: string;
  };
  updated_by_id: string;
  updated_by_name: string;
  updated_at: string;
}

export type CounsellorDutyStatus =
  | 'On Duty'
  | 'Available'
  | 'In Session'
  | 'On Break'
  | 'Unavailable'
  | 'Off Duty'
  | 'On Leave';

export interface CounsellorDutyRosterRecord {
  id: string;
  facility_id: string;
  counsellor_id: string;
  counsellor_name: string;
  professional_designation: string;
  gender?: 'Male' | 'Female' | 'Other';
  age_bracket?: '20-30' | '31-40' | '41-50' | 'Above 50';
  languages: string[];
  specialisations: string[];
  qualifications?: string;
  registration_number?: string;
  years_experience?: number;
  photo_url?: string;
  working_days: number[]; // 0..6
  working_hours_start: string; // HH:mm
  working_hours_end: string;
  available_slots?: string[];
  break_windows?: Array<{ start: string; end: string; label?: string }>;
  leave_dates?: string[];
  max_daily_sessions: number;
  current_daily_sessions: number;
  channel_availability: {
    physical: boolean;
    video: boolean;
    phone: boolean;
    chat: boolean;
  };
  duty_status: CounsellorDutyStatus;
  updated_at: string;
}

export interface CounsellorAllocationRecord {
  id: string;
  facility_id: string;
  checkin_id: string;
  appointment_id?: string;
  client_id: string;
  client_name: string;
  preferred_counsellor_id?: string;
  preferred_counsellor_name?: string;
  assigned_counsellor_id: string;
  assigned_counsellor_name: string;
  is_substitute_assignment: boolean;
  client_agreed_to_substitute: boolean;
  client_choice_if_preferred_unavailable?: 'accepted_substitute' | 'waiting_for_preferred' | 'rescheduled' | 'direct_match';
  matching_priority_used: number;
  matching_reason: string;
  reassignment_reason?: string;
  allocated_by_id: string;
  allocated_by_name: string;
  notified_counsellor_at?: string;
  session_status: CounsellingPhysicalStatus;
  created_at: string;
  updated_at: string;
}










