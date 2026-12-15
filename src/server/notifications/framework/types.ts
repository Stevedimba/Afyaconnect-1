export type NotificationProfileType = 'facility' | 'patient' | 'courier' | 'global';

export type NotificationChannelType = 'email' | 'sms' | 'whatsapp' | 'push';

export type NotificationCategoryType = 'transactional' | 'security' | 'marketing';

export type NotificationPriority = 'CRITICAL' | 'HIGH' | 'NORMAL' | 'LOW';

export type ProviderConnectionStatus =
  | 'CONNECTED'
  | 'NOT_CONFIGURED'
  | 'FAILED'
  | 'PENDING_VERIFICATION';

export type DeliveryStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'DEAD_LETTER'
  | 'RATE_LIMITED'
  | 'BLOCKED'
  | 'SKIPPED_CONSENT'
  | 'SIMULATED_TEST';

export type EmailEventKey =
  // Profile A: Facility
  | 'facility_registered'
  | 'facility_registration_received'
  | 'facility_awaiting_verification'
  | 'facility_verified'
  | 'facility_rejected'
  | 'facility_documents_required'
  | 'facility_activated'
  | 'facility_suspended'
  | 'facility_reactivated'
  | 'facility_subscription_status'
  | 'staff_invited'
  | 'staff_onboarded'
  | 'low_stock_alert'
  | 'pos_sale_receipt'
  | 'compliance_report_ready'
  | 'corporate_client_whitelisted'
  // Doctors & Practitioners
  | 'practitioner_registered'
  | 'practitioner_verification_pending'
  | 'practitioner_approved'
  | 'practitioner_rejected'
  | 'practitioner_activated'
  | 'practitioner_suspended'
  | 'practitioner_reactivated'
  | 'practitioner_new_consultation'
  | 'practitioner_appointment_cancelled'
  | 'practitioner_appointment_rescheduled'
  | 'practitioner_appointment_reminder'
  // Pharmacy & Prescriptions
  | 'pharmacy_registered'
  | 'pharmacy_approved'
  | 'pharmacy_activated'
  | 'pharmacy_prescription_received'
  | 'prescription_accepted'
  | 'prescription_rejected'
  | 'prescription_ready'
  | 'order_dispatched'
  | 'order_cancelled'
  | 'payment_confirmed'
  | 'refund_confirmed'
  // Profile B: Patient
  | 'patient_registered_verify'
  | 'patient_verified_welcome'
  | 'patient_welcome'
  | 'prescription_uploaded'
  | 'prescription_approved'
  | 'otc_order_placed'
  | 'otc_order_confirmed'
  | 'consultation_booked'
  | 'consultation_confirmed'
  | 'consultation_cancelled'
  | 'consultation_rescheduled'
  | 'consultation_reminder'
  | 'patient_payment_confirmed'
  | 'patient_refund_confirmed'
  | 'patient_prescription_status'
  | 'patient_account_security_alert'
  | 'order_out_for_delivery'
  | 'order_delivered'
  | 'password_reset'
  // Auth Events (Supabase Auth & Security)
  | 'auth_signup_confirm'
  | 'auth_password_reset'
  | 'auth_password_changed'
  | 'auth_email_change_confirm'
  | 'auth_user_invite'
  | 'auth_security_alert'
  // Profile C: Courier
  | 'rider_invited'
  | 'rider_clearance_approved'
  | 'rider_clearance_rejected'
  | 'delivery_assigned'
  | 'delivery_accepted'
  | 'delivery_completed'
  | 'payout_ready'
  // Global & Platform Operations
  | 'klinik_staff_signin_otp'
  | 'superadmin_onboarding_alert'
  | 'platform_maintenance_notice'
  | 'platform_service_interruption'
  | 'platform_service_restored'
  | 'platform_policy_update'
  | 'platform_subscription_renewal'
  | 'platform_billing_notice'
  | 'platform_integration_failure'
  | 'platform_announcement';

export type SmsEventKey =
  | 'patient_verify_otp'
  | 'prescription_approved'
  | 'order_out_for_delivery'
  | 'consultation_reminder'
  | 'order_delivered'
  | 'password_reset_otp'
  | 'delivery_assigned'
  | 'delivery_accepted'
  | 'rider_clearance_approved'
  | 'payout_ready'
  | 'low_stock_alert'
  | 'staff_invited'
  | 'klinik_staff_otp';

export type WhatsAppEventKey =
  | 'patient_prescription_ready'
  | 'patient_order_out_for_delivery'
  | 'patient_consultation_reminder'
  | 'patient_order_delivered'
  | 'patient_verification_otp'
  | 'courier_delivery_assigned'
  | 'courier_delivery_accepted'
  | 'courier_clearance_approved'
  | 'courier_payout_ready'
  | 'facility_low_stock_alert'
  | 'facility_staff_invited'
  | 'facility_verified'
  | 'klinik_staff_otp';

export type NotificationEventKey = EmailEventKey | SmsEventKey | WhatsAppEventKey | (string & {});

export interface TemplateDefinition {
  id: string;
  event_key: string;
  profile_type: NotificationProfileType;
  channel: NotificationChannelType;
  category: NotificationCategoryType;
  priority: NotificationPriority;
  name: string;
  description: string;
  subject_template?: string;
  template_content?: string;
  whatsapp_template_name?: string;
  required_vars: string[];
  optional_vars?: string[];
  is_mandatory: boolean;
  is_active: boolean;
  is_editable?: boolean;
  updated_at: string;
}

export interface RenderedEmailResult {
  subject: string;
  html: string;
  text: string;
  from: string;
  replyTo: string;
  accentColor: string;
  secondaryColor?: string;
}

export interface RenderedSmsResult {
  body: string;
  length: number;
  senderId: string;
}

export interface RenderedWhatsAppResult {
  templateName: string;
  languageCode: string;
  bodyText: string;
  components: Array<Record<string, unknown>>;
}

export interface SendNotificationParams {
  idempotencyKey?: string;
  userId?: string;
  profileType: NotificationProfileType;
  role?: string;
  facilityId?: string | null;
  corporateId?: string | null;
  event: string;
  category?: NotificationCategoryType;
  channel: NotificationChannelType;
  recipient: string;
  payload: Record<string, unknown>;
  priority?: NotificationPriority;
  fallbackChannel?: 'sms' | 'email' | null;
  whatsappOptedIn?: boolean;
  testMode?: boolean;
  skipRateLimit?: boolean;
  queueMode?: 'immediate' | 'async';
  queueRetryOnFailure?: boolean;
  attemptNumber?: number;
  notificationId?: string;
  actorUserId?: string;
  accountStatus?: string;
}

export interface SendNotificationResult {
  ok: boolean;
  id?: string;
  jobId?: string;
  status: DeliveryStatus;
  deliveryStatus?: string;
  provider?: string;
  providerMessageId?: string;
  costKes?: number;
  channel: NotificationChannelType;
  event: string;
  error?: string;
  code?: string;
  retryAfterSeconds?: number;
  fallbackAttempted?: boolean;
  fallbackResult?: Omit<SendNotificationResult, 'fallbackResult'>;
  simulated?: boolean;
}

export interface NotificationLogEntry {
  id: string;
  facility_id?: string | null;
  corporate_id?: string | null;
  user_id?: string | null;
  profile_type: NotificationProfileType;
  event_key: string;
  channel: NotificationChannelType;
  category: NotificationCategoryType;
  provider: string;
  provider_message_id?: string | null;
  recipient_masked: string;
  recipient_raw?: string; // stored only server-side or omitted in responses
  status: DeliveryStatus;
  delivery_status?: string;
  priority: NotificationPriority;
  attempt_count: number;
  cost_kes?: number;
  notification_id?: string | null;
  error_code?: string | null;
  error_message?: string | null;
  metadata?: Record<string, unknown>;
  is_test: boolean;
  created_at: string;
  updated_at: string;
  delivered_at?: string | null;
}

export interface NotificationQueueJob {
  id: string;
  idempotency_key?: string | null;
  priority: NotificationPriority;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'DEAD_LETTER';
  attempts: number;
  max_attempts: number;
  next_attempt_at: number;
  locked_at?: number | null;
  locked_by?: string | null;
  params: SendNotificationParams;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProviderHealthSnapshot {
  provider: 'truehost_smtp' | 'resend' | 'mobilesasa' | 'whatsapp';
  label: string;
  channel: NotificationChannelType;
  status: ProviderConnectionStatus;
  configured: boolean;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  details: Record<string, unknown>;
}

export type EmailDeliveryStatus =
  | 'Queued'
  | 'Processing'
  | 'Sent'
  | 'Failed'
  | 'Retrying'
  | 'Permanently Failed';

export interface EmailNotificationRecord {
  id: string;
  event_type: string;
  recipient_email: string;
  recipient_masked: string;
  recipient_user_id?: string | null;
  facility_id?: string | null;
  subject: string;
  template_name: string;
  provider: 'truehost_smtp' | 'resend' | string;
  status: EmailDeliveryStatus;
  provider_message_id?: string | null;
  attempt_count: number;
  queued_at: string;
  sent_at?: string | null;
  failed_at?: string | null;
  last_error_code?: string | null;
  last_error_message?: string | null;
  idempotency_key?: string | null;
  is_test?: boolean;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface EmailNotificationSettingsRecord {
  scope_key: string;
  facility_id?: string | null;
  critical_auth_security_locked: true;
  transactional_facility_enabled: boolean;
  transactional_practitioner_enabled: boolean;
  transactional_pharmacy_enabled: boolean;
  transactional_patient_enabled: boolean;
  appointment_reminders_enabled: boolean;
  billing_notices_enabled: boolean;
  platform_announcements_enabled: boolean;
  marketing_campaigns_enabled: boolean;
  ops_alert_recipients: string[];
  announcement_audience_roles: string[];
  retention_days: number;
  updated_by_id?: string | null;
  updated_at: string;
}

export interface CommunicationPreferencesRecord {
  user_id: string;
  marketing_email: boolean;
  marketing_sms: boolean;
  marketing_whatsapp: boolean;
  research_consent: boolean;
  updated_at: string;
}

export interface ConsentAuditRecord {
  id: string;
  user_id: string;
  channel: string;
  consent_type: 'marketing_email' | 'marketing_sms' | 'marketing_whatsapp' | 'research_consent' | 'whatsapp_opt_in';
  previous_value: boolean;
  new_value: boolean;
  source: string;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}
