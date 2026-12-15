import type { EmailSpecItem } from './templates';

/**
 * Extended Transactional, Authentication, Practitioner, Pharmacy, Patient,
 * and Platform/Operations Email Templates for AfyaConnect | Klinik.
 * Zero clinical PHI in subject lines or email previews.
 */
export const EXTENDED_EMAIL_SPECS: EmailSpecItem[] = [
  // ================= AUTHENTICATION EVENTS (SUPABASE AUTH & SECURITY) =================
  {
    event_key: 'auth_signup_confirm',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Auth: Confirm Your Email Address',
    description: 'Verification email dispatched via Truehost SMTP when a new account is created in Supabase Auth.',
    required_vars: ['recipient_name', 'action_url'],
    subject: () => 'Verify your AfyaConnect email address',
    headline: () => 'Confirm Your AfyaConnect Account',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">Thank you for registering with <strong>AfyaConnect</strong>. Please confirm your email address to activate secure access to your account.</p>
    `,
    ctaLabel: 'Confirm Email Address',
    ctaUrlKey: 'action_url',
    secondaryNote: 'If you did not create an AfyaConnect account, you can safely ignore this message or notify support@klinik.co.ke.',
  },
  {
    event_key: 'auth_password_reset',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Auth: Password Reset Recovery Link',
    description: 'Dispatches Supabase Auth native password recovery link via Truehost SMTP with Reply-To support@klinik.co.ke.',
    required_vars: ['recipient_name', 'action_url'],
    subject: () => 'Reset your AfyaConnect password',
    headline: () => 'Password Reset Request',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">We received a request to reset the password for your AfyaConnect account. Use the secure button below to choose a new password.</p>
    `,
    ctaLabel: 'Reset Password',
    ctaUrlKey: 'action_url',
    secondaryNote: 'This recovery link is single-use and expires automatically. If you did not request a password reset, contact support@klinik.co.ke.',
  },
  {
    event_key: 'auth_password_changed',
    profile_type: 'global',
    category: 'security',
    priority: 'CRITICAL',
    is_mandatory: true,
    name: 'Auth: Password Changed Security Confirmation',
    description: 'Mandatory security notice confirming an account password was updated.',
    required_vars: ['recipient_name', 'changed_at'],
    subject: () => 'Security Notice: Your AfyaConnect password was changed',
    headline: () => 'Your Password Has Been Updated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your AfyaConnect account password was successfully updated on <strong>${v.changed_at}</strong>.</p>
      <p style="margin:0 0 14px;">If you made this change, no further action is needed.</p>
    `,
    ctaLabel: 'Open AfyaConnect',
    ctaUrlKey: 'portal_url',
    secondaryNote: 'If you did NOT authorize this password change, contact support@klinik.co.ke immediately to lock your account.',
  },
  {
    event_key: 'auth_email_change_confirm',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Auth: Confirm Email Address Change',
    description: 'Confirms a pending email address update through Supabase Auth.',
    required_vars: ['recipient_name', 'new_email', 'action_url'],
    subject: () => 'Confirm your new AfyaConnect email address',
    headline: () => 'Confirm Email Address Change',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">Please confirm updating your AfyaConnect login email to <strong>${v.new_email}</strong>.</p>
    `,
    ctaLabel: 'Confirm Email Change',
    ctaUrlKey: 'action_url',
    secondaryNote: 'If you did not request this email change, ignore this email and contact support@klinik.co.ke immediately.',
  },
  {
    event_key: 'auth_user_invite',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Auth: User Account Invitation',
    description: 'Supabase Auth new user invitation routed with official AfyaConnect identity.',
    required_vars: ['recipient_name', 'action_url'],
    subject: () => 'You have been invited to AfyaConnect | Klinik',
    headline: () => 'Accept Your AfyaConnect Invitation',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">An administrator has invited you to activate your AfyaConnect account. Click below to set your password and complete onboarding.</p>
    `,
    ctaLabel: 'Accept Invitation',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'auth_security_alert',
    profile_type: 'global',
    category: 'security',
    priority: 'CRITICAL',
    is_mandatory: true,
    name: 'Auth: Account Security Alert',
    description: 'Critical security alert for suspicious sign-in attempts or account lockouts.',
    required_vars: ['recipient_name', 'alert_summary', 'occurred_at'],
    subject: () => 'Security Alert on your AfyaConnect account',
    headline: () => 'Account Security Notification',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">We detected a security event on your AfyaConnect account at <strong>${v.occurred_at}</strong>:</p>
      <p style="margin:0 0 14px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;">${v.alert_summary}</p>
    `,
    ctaLabel: 'Review Account Security',
    ctaUrlKey: 'portal_url',
  },

  // ================= FACILITY LIFECYCLE EVENTS =================
  {
    event_key: 'facility_registration_received',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Registration Received',
    description: 'Confirms receipt of facility registration submission awaiting SuperAdmin review.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `Registration received — ${v.facility_name} (${v.facility_code})`,
    headline: () => 'Facility Registration Received',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">We have received the AfyaConnect onboarding application for <strong>${v.facility_name}</strong> (<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${v.facility_code}</code>).</p>
      <p style="margin:0 0 14px;">Our clinical governance &amp; compliance team is reviewing your documents and payment reference.</p>
    `,
    ctaLabel: 'Check Application Status',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_awaiting_verification',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Facility Awaiting SuperAdmin Verification',
    description: 'Notifies facility lead that onboarding KYC is queued for SuperAdmin verification.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `${v.facility_name} — Awaiting Compliance Verification`,
    headline: () => 'Application Under Compliance Review',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.facility_name}</strong> (${v.facility_code}) is currently awaiting final SuperAdmin verification. You will receive an email immediately once approved.</p>
    `,
    ctaLabel: 'View Facility Portal',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_rejected',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Application Rejected / Requires Correction',
    description: 'Notifies facility administrator when onboarding application requires corrections.',
    required_vars: ['admin_name', 'facility_name', 'facility_code', 'reason'],
    subject: (v) => `Action Required: ${v.facility_name} (${v.facility_code}) verification update`,
    headline: () => 'Facility Application Requires Corrections',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your onboarding review for <strong>${v.facility_name}</strong> (${v.facility_code}) requires the following updates before approval:</p>
      <div style="margin:0 0 14px;padding:12px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#991b1b;">${v.reason}</div>
    `,
    ctaLabel: 'Update & Resubmit Application',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_documents_required',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Additional Documents Required',
    description: 'Requests missing regulatory licences or registration files from facility admin.',
    required_vars: ['admin_name', 'facility_name', 'facility_code', 'requested_documents'],
    subject: (v) => `Documents Required: ${v.facility_name} (${v.facility_code})`,
    headline: () => 'Additional Verification Documents Needed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Please upload the requested compliance documentation for <strong>${v.facility_name}</strong> (${v.facility_code}):</p>
      <div style="margin:0 0 14px;padding:12px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;color:#92400e;">${v.requested_documents}</div>
    `,
    ctaLabel: 'Upload Documents',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_activated',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Account Activated',
    description: 'Confirms facility workspace activation.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `${v.facility_name} is now active on AfyaConnect`,
    headline: () => 'Facility Workspace Activated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.facility_name}</strong> (<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${v.facility_code}</code>) is now active on AfyaConnect.</p>
    `,
    ctaLabel: 'Open Facility Workspace',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_suspended',
    profile_type: 'facility',
    category: 'security',
    priority: 'CRITICAL',
    is_mandatory: true,
    name: 'Facility Account Suspended',
    description: 'Notifies facility administrator if facility access is suspended.',
    required_vars: ['admin_name', 'facility_name', 'facility_code', 'reason'],
    subject: (v) => `Important: ${v.facility_name} (${v.facility_code}) suspended`,
    headline: () => 'Facility Access Suspended',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Access for <strong>${v.facility_name}</strong> (${v.facility_code}) has been temporarily suspended.</p>
      <p style="margin:0 0 14px;"><strong>Notes:</strong> ${v.reason}</p>
    `,
    ctaLabel: 'Contact Klinik Support',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_reactivated',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Account Reactivated',
    description: 'Confirms restoration of suspended facility access.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `${v.facility_name} (${v.facility_code}) reactivated`,
    headline: () => 'Facility Workspace Reactivated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Access for <strong>${v.facility_name}</strong> (${v.facility_code}) has been restored. Staff and patient operations can now resume.</p>
    `,
    ctaLabel: 'Sign In to Facility',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'facility_subscription_status',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Facility Subscription & Plan Update',
    description: 'Notifies facility admin of subscription plan activation, renewal, or billing status changes.',
    required_vars: ['admin_name', 'facility_name', 'plan_name', 'status_label'],
    subject: (v) => `Subscription Update: ${v.facility_name} (${v.plan_name})`,
    headline: () => 'Facility Subscription Status Update',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your subscription for <strong>${v.facility_name}</strong> on plan <strong>${v.plan_name}</strong> is now marked <strong>${v.status_label}</strong>.</p>
    `,
    ctaLabel: 'Manage Subscription',
    ctaUrlKey: 'portal_url',
  },

  // ================= DOCTORS & PRACTITIONERS =================
  {
    event_key: 'practitioner_registered',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Account Registered',
    description: 'Welcome confirmation sent when a practitioner profile is onboarded.',
    required_vars: ['practitioner_name', 'facility_name', 'registration_number'],
    subject: (v) => `Practitioner profile created at ${v.facility_name}`,
    headline: () => 'Practitioner Registration Received',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your clinical profile (Licence/Reg: <strong>${v.registration_number}</strong>) has been registered under <strong>${v.facility_name}</strong>.</p>
    `,
    ctaLabel: 'Activate Practitioner Profile',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'practitioner_verification_pending',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Practitioner Credential Verification Pending',
    description: 'Confirms credentials are queued for regulatory/SuperAdmin verification.',
    required_vars: ['practitioner_name', 'facility_name', 'registration_number'],
    subject: (v) => `Credential review in progress — ${v.facility_name}`,
    headline: () => 'Credential Verification Pending',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your credentials (${v.registration_number}) for <strong>${v.facility_name}</strong> are under verification review. You will be notified once approved.</p>
    `,
    ctaLabel: 'Open Practitioner Workspace',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_approved',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Credentials Approved',
    description: 'Notifies practitioner and facility when credential verification succeeds.',
    required_vars: ['practitioner_name', 'facility_name', 'registration_number'],
    subject: (v) => `Credentials approved — You are now live at ${v.facility_name}`,
    headline: () => 'Practitioner Verification Approved',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your practitioner credentials (<strong>${v.registration_number}</strong>) at <strong>${v.facility_name}</strong> have been verified and approved. Patient consultations are now enabled.</p>
    `,
    ctaLabel: 'Open Practitioner Dashboard',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_rejected',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Verification Rejected / Info Required',
    description: 'Notifies practitioner when licence/documents need resubmission.',
    required_vars: ['practitioner_name', 'facility_name', 'reason'],
    subject: (v) => `Credential update required — ${v.facility_name}`,
    headline: () => 'Credential Verification Update',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your credential review at <strong>${v.facility_name}</strong> requires action:</p>
      <div style="margin:0 0 14px;padding:12px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#991b1b;">${v.reason}</div>
    `,
    ctaLabel: 'Review Credentials',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_activated',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Account Activated',
    description: 'Confirms practitioner account activation.',
    required_vars: ['practitioner_name', 'facility_name'],
    subject: (v) => `Account activated — ${v.facility_name}`,
    headline: () => 'Practitioner Account Activated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your AfyaConnect practitioner account with <strong>${v.facility_name}</strong> is now active.</p>
    `,
    ctaLabel: 'Sign In',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_suspended',
    profile_type: 'facility',
    category: 'security',
    priority: 'CRITICAL',
    is_mandatory: true,
    name: 'Practitioner Account Suspended',
    description: 'Alerts practitioner when account status is suspended.',
    required_vars: ['practitioner_name', 'facility_name', 'reason'],
    subject: (v) => `Practitioner access suspended — ${v.facility_name}`,
    headline: () => 'Practitioner Account Suspended',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your practitioner access at <strong>${v.facility_name}</strong> has been suspended. Notes: ${v.reason}</p>
    `,
    ctaLabel: 'Contact Support',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_reactivated',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Account Reactivated',
    description: 'Confirms reactivation of practitioner account.',
    required_vars: ['practitioner_name', 'facility_name'],
    subject: (v) => `Practitioner access restored — ${v.facility_name}`,
    headline: () => 'Practitioner Account Reactivated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your practitioner profile at <strong>${v.facility_name}</strong> has been reactivated.</p>
    `,
    ctaLabel: 'Open Consultation Queue',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_new_consultation',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner New Consultation Booking',
    description: 'Notifies assigned practitioner of a confirmed consultation without clinical PHI in subject.',
    required_vars: ['practitioner_name', 'booking_ref', 'mode', 'scheduled_time', 'facility_name'],
    subject: (v) => `New Consultation Booking (${v.booking_ref}) — ${v.scheduled_time}`,
    headline: (v) => `Consultation Scheduled: ${v.booking_ref}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">A new <strong>${v.mode}</strong> consultation (Reference: <strong>${v.booking_ref}</strong>) has been booked at <strong>${v.facility_name}</strong> for <strong>${v.scheduled_time}</strong>.</p>
      <p style="margin:0 0 14px;">Sign in to your secure workspace to review patient intake details.</p>
    `,
    ctaLabel: 'Open Consultation Queue',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_appointment_cancelled',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Appointment Cancelled',
    description: 'Notifies practitioner when a consultation booking is cancelled.',
    required_vars: ['practitioner_name', 'booking_ref', 'scheduled_time'],
    subject: (v) => `Consultation Cancelled (${v.booking_ref})`,
    headline: () => 'Consultation Booking Cancelled',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Consultation reference <strong>${v.booking_ref}</strong> scheduled for <strong>${v.scheduled_time}</strong> has been cancelled.</p>
    `,
    ctaLabel: 'View Schedule',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_appointment_rescheduled',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Practitioner Appointment Rescheduled',
    description: 'Notifies practitioner of updated consultation date/time.',
    required_vars: ['practitioner_name', 'booking_ref', 'scheduled_time'],
    subject: (v) => `Consultation Rescheduled (${v.booking_ref})`,
    headline: () => 'Consultation Schedule Updated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Consultation <strong>${v.booking_ref}</strong> has been rescheduled to <strong>${v.scheduled_time}</strong>.</p>
    `,
    ctaLabel: 'Open Schedule',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'practitioner_appointment_reminder',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Practitioner Appointment Reminder',
    description: 'Reminder sent before scheduled consultation.',
    required_vars: ['practitioner_name', 'booking_ref', 'scheduled_time'],
    subject: (v) => `Upcoming Consultation Reminder (${v.booking_ref})`,
    headline: () => 'Upcoming Consultation Reminder',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.practitioner_name}</strong>,</p>
      <p style="margin:0 0 14px;">Reminder: Consultation <strong>${v.booking_ref}</strong> starts at <strong>${v.scheduled_time}</strong>.</p>
    `,
    ctaLabel: 'Join Workspace',
    ctaUrlKey: 'portal_url',
  },

  // ================= PHARMACY & PRESCRIPTIONS =================
  {
    event_key: 'pharmacy_registered',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Pharmacy Registered',
    description: 'Confirms receipt of pharmacy partner onboarding.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `Pharmacy registration received — ${v.facility_name}`,
    headline: () => 'Pharmacy Application Received',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your pharmacy <strong>${v.facility_name}</strong> (${v.facility_code}) has been submitted for PPB &amp; KYC verification.</p>
    `,
    ctaLabel: 'Open Pharmacy Portal',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'pharmacy_approved',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Pharmacy Approved',
    description: 'Confirms pharmacy verification approval.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `${v.facility_name} approved on AfyaConnect`,
    headline: () => 'Pharmacy Approval Confirmed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.facility_name}</strong> (${v.facility_code}) has been approved and is ready to dispense on AfyaConnect.</p>
    `,
    ctaLabel: 'Open Pharmacy Workspace',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'pharmacy_activated',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Pharmacy Activated',
    description: 'Confirms live dispensary activation.',
    required_vars: ['admin_name', 'facility_name', 'facility_code'],
    subject: (v) => `${v.facility_name} is now live`,
    headline: () => 'Pharmacy Workspace Live',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.facility_name}</strong> (${v.facility_code}) is active for digital prescriptions, POS sales, and courier dispatch.</p>
    `,
    ctaLabel: 'Go to Dispensary',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'pharmacy_prescription_received',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Pharmacy New Prescription Ticket Alert',
    description: 'Notifies pharmacy dispensary when a patient submits or routes a prescription (reference only, zero PHI).',
    required_vars: ['facility_name', 'ticket_ref'],
    subject: (v) => `New Prescription Ticket (${v.ticket_ref}) — ${v.facility_name}`,
    headline: (v) => `Prescription Ticket ${v.ticket_ref} Received`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.facility_name} Dispensary Team</strong>,</p>
      <p style="margin:0 0 14px;">A new prescription verification ticket (<strong>${v.ticket_ref}</strong>) has arrived in your queue. Sign in to review and quote safely inside the encrypted dispensary portal.</p>
    `,
    ctaLabel: 'Open Dispensary Queue',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'prescription_accepted',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Prescription Accepted by Pharmacy',
    description: 'Confirms pharmacy accepted prescription ticket for review/dispensing without medication details.',
    required_vars: ['first_name', 'ticket_ref', 'pharmacy_name'],
    subject: (v) => `Prescription ${v.ticket_ref} accepted by ${v.pharmacy_name}`,
    headline: () => 'Prescription Accepted for Processing',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.pharmacy_name}</strong> has accepted your prescription reference <strong>${v.ticket_ref}</strong> for verification and preparation.</p>
    `,
    ctaLabel: 'Track Prescription',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'prescription_rejected',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Prescription Requires Attention / Declined',
    description: 'Notifies patient if a prescription image or order needs re-upload without PHI.',
    required_vars: ['first_name', 'ticket_ref', 'pharmacy_name', 'reason'],
    subject: (v) => `Action Required on Prescription ${v.ticket_ref}`,
    headline: () => 'Prescription Review Update',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.pharmacy_name}</strong> sent an update regarding prescription <strong>${v.ticket_ref}</strong>:</p>
      <p style="margin:0 0 14px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;">${v.reason}</p>
    `,
    ctaLabel: 'Open Patient Portal',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'prescription_ready',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Prescription Ready for Pickup or Delivery',
    description: 'Notifies patient prescription is ready without medication PHI.',
    required_vars: ['first_name', 'ticket_ref', 'pharmacy_name'],
    subject: (v) => `Prescription ${v.ticket_ref} is ready at ${v.pharmacy_name}`,
    headline: () => 'Your Order Is Ready',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your order for ticket <strong>${v.ticket_ref}</strong> has been prepared by <strong>${v.pharmacy_name}</strong> and is ready for pickup or dispatch.</p>
    `,
    ctaLabel: 'View Order Status',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'order_dispatched',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Order Dispatched for Delivery',
    description: 'Notifies patient order has been handed to courier.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name'],
    subject: (v) => `Order ${v.order_id} dispatched`,
    headline: () => 'Order Out for Delivery',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your order <strong>${v.order_id}</strong> from <strong>${v.pharmacy_name}</strong> has been dispatched. Keep your handover OTP ready when the courier arrives.</p>
    `,
    ctaLabel: 'Track Delivery',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'order_cancelled',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Order Cancelled',
    description: 'Notifies patient or facility of order cancellation.',
    required_vars: ['recipient_name', 'order_id', 'reason'],
    subject: (v) => `Order ${v.order_id} cancelled`,
    headline: () => 'Order Cancellation Confirmation',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">Order <strong>${v.order_id}</strong> has been cancelled. Notes: ${v.reason}</p>
    `,
    ctaLabel: 'View Order History',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'payment_confirmed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Payment Confirmation Receipt',
    description: 'Confirms verified M-Pesa/SasaPay payment receipt.',
    required_vars: ['recipient_name', 'reference_number', 'amount_kes', 'payment_method'],
    subject: (v) => `Payment Confirmed — KES ${v.amount_kes} (${v.reference_number})`,
    headline: () => 'Payment Receipt Confirmed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">We have confirmed your payment of <strong>KES ${v.amount_kes}</strong> via <strong>${v.payment_method}</strong> (Reference: <strong>${v.reference_number}</strong>).</p>
    `,
    ctaLabel: 'View Receipt in Portal',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'refund_confirmed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Refund Processed Confirmation',
    description: 'Confirms approved refund disbursement.',
    required_vars: ['recipient_name', 'reference_number', 'amount_kes'],
    subject: (v) => `Refund Processed — KES ${v.amount_kes} (${v.reference_number})`,
    headline: () => 'Refund Confirmation',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">A refund of <strong>KES ${v.amount_kes}</strong> for reference <strong>${v.reference_number}</strong> has been processed.</p>
    `,
    ctaLabel: 'View Refund Details',
    ctaUrlKey: 'portal_url',
  },

  // ================= PATIENT LIFECYCLE ALIASES & EXTENSIONS =================
  {
    event_key: 'patient_welcome',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Patient Welcome Email',
    description: 'Welcome guide for newly registered AfyaConnect patients.',
    required_vars: ['first_name'],
    subject: () => 'Welcome to AfyaConnect | Klinik',
    headline: (v) => `Welcome to AfyaConnect, ${v.first_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your AfyaConnect account is ready. You can now book consultations, submit digital prescriptions to verified Kenyan pharmacies, and track deliveries securely.</p>
    `,
    ctaLabel: 'Open Patient Portal',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'consultation_confirmed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Consultation Confirmed',
    description: 'Confirms patient appointment booking.',
    required_vars: ['first_name', 'booking_ref', 'practitioner_name', 'scheduled_time', 'facility_name'],
    subject: (v) => `Consultation Confirmed (${v.booking_ref}) — ${v.scheduled_time}`,
    headline: (v) => `Booking Confirmed: ${v.booking_ref}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your consultation with <strong>${v.practitioner_name}</strong> at <strong>${v.facility_name}</strong> is confirmed for <strong>${v.scheduled_time}</strong> (Ref: <strong>${v.booking_ref}</strong>).</p>
    `,
    ctaLabel: 'View Appointment',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'consultation_cancelled',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Consultation Cancelled',
    description: 'Notifies patient when consultation appointment is cancelled.',
    required_vars: ['first_name', 'booking_ref', 'scheduled_time'],
    subject: (v) => `Consultation Cancelled (${v.booking_ref})`,
    headline: () => 'Consultation Cancelled',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your consultation reference <strong>${v.booking_ref}</strong> previously scheduled for <strong>${v.scheduled_time}</strong> has been cancelled.</p>
    `,
    ctaLabel: 'Book Another Slot',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'consultation_rescheduled',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Consultation Rescheduled',
    description: 'Notifies patient of updated appointment date/time.',
    required_vars: ['first_name', 'booking_ref', 'scheduled_time'],
    subject: (v) => `Consultation Rescheduled (${v.booking_ref})`,
    headline: () => 'Appointment Time Updated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your consultation <strong>${v.booking_ref}</strong> has been moved to <strong>${v.scheduled_time}</strong>.</p>
    `,
    ctaLabel: 'View Updated Appointment',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'patient_payment_confirmed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Payment Confirmed',
    description: 'Confirms patient payment.',
    required_vars: ['first_name', 'reference_number', 'amount_kes'],
    subject: (v) => `Payment Confirmed — KES ${v.amount_kes} (${v.reference_number})`,
    headline: () => 'Payment Received',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Thank you. Your payment of <strong>KES ${v.amount_kes}</strong> (Ref: <strong>${v.reference_number}</strong>) has been confirmed.</p>
    `,
    ctaLabel: 'Open My Account',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'patient_refund_confirmed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Refund Confirmed',
    description: 'Confirms refund to patient.',
    required_vars: ['first_name', 'reference_number', 'amount_kes'],
    subject: (v) => `Refund Confirmed — KES ${v.amount_kes} (${v.reference_number})`,
    headline: () => 'Refund Processed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your refund of <strong>KES ${v.amount_kes}</strong> for reference <strong>${v.reference_number}</strong> has been processed.</p>
    `,
    ctaLabel: 'View Account',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'patient_prescription_status',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Prescription Status Update',
    description: 'Notifies patient of generic prescription status change with zero PHI.',
    required_vars: ['first_name', 'ticket_ref', 'status_label', 'pharmacy_name'],
    subject: (v) => `Prescription ${v.ticket_ref} status: ${v.status_label}`,
    headline: (v) => `Prescription ${v.ticket_ref} Update`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your prescription ticket <strong>${v.ticket_ref}</strong> at <strong>${v.pharmacy_name}</strong> is now marked <strong>${v.status_label}</strong>. Sign in to AfyaConnect to view full details.</p>
    `,
    ctaLabel: 'Open Prescription Status',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'patient_account_security_alert',
    profile_type: 'patient',
    category: 'security',
    priority: 'CRITICAL',
    is_mandatory: true,
    name: 'Patient Account Security Alert',
    description: 'Mandatory security notice for patient accounts.',
    required_vars: ['first_name', 'alert_summary'],
    subject: () => 'Security Alert: Action on your AfyaConnect account',
    headline: () => 'Account Security Notice',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">${v.alert_summary}</p>
    `,
    ctaLabel: 'Secure My Account',
    ctaUrlKey: 'portal_url',
  },

  // ================= PLATFORM & OPERATIONS =================
  {
    event_key: 'superadmin_onboarding_alert',
    profile_type: 'global',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'SuperAdmin: New Facility / Practitioner Onboarding Alert',
    description: 'Alerts Klinik operations team when a new facility or practitioner requires verification.',
    required_vars: ['facility_name', 'facility_code', 'entity_type', 'submitted_by'],
    subject: (v) => `[Onboarding] New ${v.entity_type}: ${v.facility_name} (${v.facility_code})`,
    headline: () => 'New Onboarding Submission Pending Review',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>Klinik SuperAdmin Operations</strong>,</p>
      <p style="margin:0 0 14px;">A new <strong>${v.entity_type}</strong> submission requires compliance review:</p>
      <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Entity:</strong> ${v.facility_name} (${v.facility_code})</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Submitted By:</strong> ${v.submitted_by}</td></tr>
      </table>
    `,
    ctaLabel: 'Review in SuperAdmin Console',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_maintenance_notice',
    profile_type: 'global',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Platform Scheduled Maintenance Notice',
    description: 'Planned maintenance window announcement.',
    required_vars: ['recipient_name', 'window_label', 'impact_summary'],
    subject: (v) => `Scheduled Maintenance Notice — ${v.window_label}`,
    headline: () => 'Planned Platform Maintenance',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">Scheduled AfyaConnect maintenance is planned for <strong>${v.window_label}</strong>.</p>
      <p style="margin:0 0 14px;">${v.impact_summary}</p>
    `,
    ctaLabel: 'View Status',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_service_interruption',
    profile_type: 'global',
    category: 'transactional',
    priority: 'CRITICAL',
    is_mandatory: false,
    name: 'Platform Service Interruption Notice',
    description: 'Incident alert during active service disruption.',
    required_vars: ['recipient_name', 'incident_summary'],
    subject: () => 'Service Advisory: AfyaConnect Operational Notice',
    headline: () => 'Service Interruption Notice',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">${v.incident_summary}</p>
    `,
    ctaLabel: 'Open AfyaConnect',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_service_restored',
    profile_type: 'global',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Platform Downtime Restored Notice',
    description: 'Notifies stakeholders that platform services are fully restored.',
    required_vars: ['recipient_name', 'resolution_summary'],
    subject: () => 'Resolved: AfyaConnect services restored',
    headline: () => 'Normal Service Restored',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">${v.resolution_summary}</p>
    `,
    ctaLabel: 'Return to Workspace',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_policy_update',
    profile_type: 'global',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Platform Terms & Privacy Policy Update',
    description: 'Official notice when Klinik Telehealth Ltd updates terms or privacy policy.',
    required_vars: ['recipient_name', 'policy_title', 'effective_date'],
    subject: (v) => `Important Policy Update: ${v.policy_title}`,
    headline: (v) => `${v.policy_title} Update`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">We have updated the <strong>${v.policy_title}</strong> effective <strong>${v.effective_date}</strong>.</p>
    `,
    ctaLabel: 'Review Policy',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'platform_subscription_renewal',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Platform Subscription Renewal Reminder',
    description: 'Notifies facility admin of upcoming subscription renewal.',
    required_vars: ['admin_name', 'facility_name', 'plan_name', 'renewal_date'],
    subject: (v) => `Subscription Renewal Reminder — ${v.facility_name}`,
    headline: () => 'Upcoming Subscription Renewal',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your <strong>${v.plan_name}</strong> subscription for <strong>${v.facility_name}</strong> renews on <strong>${v.renewal_date}</strong>.</p>
    `,
    ctaLabel: 'Manage Billing',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_billing_notice',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Platform Billing & Invoice Notice',
    description: 'Billing notice dispatched for facility invoices or settlement.',
    required_vars: ['admin_name', 'facility_name', 'invoice_number', 'amount_kes'],
    subject: (v) => `Billing Notice (${v.invoice_number}) — ${v.facility_name}`,
    headline: (v) => `Invoice ${v.invoice_number}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Invoice <strong>${v.invoice_number}</strong> for <strong>${v.facility_name}</strong> (Amount: <strong>KES ${v.amount_kes}</strong>) has been issued.</p>
    `,
    ctaLabel: 'View Billing',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_integration_failure',
    profile_type: 'global',
    category: 'security',
    priority: 'CRITICAL',
    is_mandatory: true,
    name: 'Platform Critical Integration Failure Alert',
    description: 'Internal alert to SuperAdmin operations when a payment, SMS, or database integration fails.',
    required_vars: ['subsystem_name', 'error_summary', 'detected_at'],
    subject: (v) => `[CRITICAL] Integration Alert: ${v.subsystem_name}`,
    headline: (v) => `Integration Alert: ${v.subsystem_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>Klinik Operations</strong>,</p>
      <p style="margin:0 0 14px;">A critical subsystem alert was detected on <strong>${v.subsystem_name}</strong> at <strong>${v.detected_at}</strong>:</p>
      <p style="margin:0 0 14px;padding:10px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;color:#991b1b;">${v.error_summary}</p>
    `,
    ctaLabel: 'Inspect Health Dashboard',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'platform_announcement',
    profile_type: 'global',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Platform Operations Announcement',
    description: 'Authorized platform announcement dispatched by SuperAdmin.',
    required_vars: ['recipient_name', 'title', 'message_body'],
    subject: (v) => `${v.title} — AfyaConnect | Klinik`,
    headline: (v) => `${v.title}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <div style="margin:0 0 14px;white-space:pre-line;">${v.message_body}</div>
    `,
    ctaLabel: 'Open AfyaConnect',
    ctaUrlKey: 'portal_url',
  },
];
