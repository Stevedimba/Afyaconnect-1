import type {
  NotificationCategoryType,
  NotificationChannelType,
  NotificationPriority,
  NotificationProfileType,
  RenderedEmailResult,
  RenderedSmsResult,
  RenderedWhatsAppResult,
  TemplateDefinition,
} from './types';

import { EXTENDED_EMAIL_SPECS } from './extendedEmailSpecs';

export interface NotificationPlatformConfig {
  appBaseUrl: string;
  mailFromAddress: string;
  mailFromName: string;
  mailReplyTo: string;
  mobileSasaSenderId: string;
  whatsappPhoneId: string;
  logoUrl: string;
}

export function getNotificationConfig(): NotificationPlatformConfig {
  return {
    appBaseUrl: (process.env.APP_BASE_URL || 'https://www.afyaconnect.co.ke').replace(/\/+$/, ''),
    mailFromAddress: (
      process.env.SMTP_FROM_EMAIL ||
      process.env.FROM_EMAIL ||
      process.env.MAIL_FROM_ADDRESS ||
      'info@klinik.co.ke'
    ).trim(),
    mailFromName: (
      process.env.SMTP_FROM_NAME ||
      process.env.FROM_NAME ||
      process.env.MAIL_FROM_NAME ||
      'AfyaConnect | Klinik Telehealth'
    ).trim(),
    mailReplyTo: (
      process.env.SMTP_REPLY_TO ||
      process.env.REPLY_TO ||
      process.env.MAIL_REPLY_TO ||
      'support@klinik.co.ke'
    ).trim(),
    mobileSasaSenderId: (process.env.MOBILESASA_SENDER_ID || 'AFYACONNECT').trim(),
    whatsappPhoneId: (process.env.WHATSAPP_PHONE_ID || '').trim(),
    logoUrl: (process.env.AFYACONNECT_LOGO_URL || '').trim(),
  };
}

export function escapeHtml(input: unknown): string {
  const s = input === null || input === undefined ? '' : String(input);
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeKenyanPhone254(rawPhone: unknown): string {
  if (typeof rawPhone !== 'string') return '';
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';
  const cleaned = trimmed.replace(/[\s()-]+/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+254')) return cleaned.slice(1);
  if (cleaned.startsWith('254')) return cleaned;
  if (cleaned.startsWith('07') || cleaned.startsWith('01')) return `254${cleaned.slice(1)}`;
  if (cleaned.startsWith('0') && cleaned.length >= 10) return `254${cleaned.slice(1)}`;
  if (/^[17]\d{8}$/.test(cleaned)) return `254${cleaned}`;
  return cleaned.replace(/^\+/, '');
}

export function formatKenyanE164(rawPhone: unknown): string {
  const digits = normalizeKenyanPhone254(rawPhone);
  return digits ? `+${digits}` : '';
}

export const PROFILE_THEMES: Record<
  NotificationProfileType,
  { name: string; primary: string; secondary: string; softBg: string; badgeText: string; label: string }
> = {
  facility: {
    name: 'AfyaConnect Facility Portal',
    primary: '#DC2626',
    secondary: '#991B1B',
    softBg: '#FEF2F2',
    badgeText: '#991B1B',
    label: 'FACILITY PORTAL',
  },
  patient: {
    name: 'AfyaConnect Patient Care',
    primary: '#0EA5E9',
    secondary: '#14B8A6',
    softBg: '#F0F9FF',
    badgeText: '#0369A1',
    label: 'PATIENT CARE',
  },
  courier: {
    name: 'AfyaConnect Rider Dispatch',
    primary: '#22C55E',
    secondary: '#15803D',
    softBg: '#F0FDF4',
    badgeText: '#166534',
    label: 'COURIER DISPATCH',
  },
  global: {
    name: 'AfyaConnect Platform Security',
    primary: '#0F172A',
    secondary: '#0EA5E9',
    softBg: '#F8FAFC',
    badgeText: '#0F172A',
    label: 'KLINIK SECURITY',
  },
};

export interface EmailSpecItem {
  event_key: string;
  profile_type: NotificationProfileType;
  category: NotificationCategoryType;
  priority: NotificationPriority;
  is_mandatory: boolean;
  name: string;
  description: string;
  required_vars: string[];
  subject: (v: Record<string, string>) => string;
  headline: (v: Record<string, string>) => string;
  bodyHtml: (v: Record<string, string>) => string;
  ctaLabel?: string;
  ctaUrlKey?: string;
  secondaryNote?: string;
}

const EMAIL_SPECS: EmailSpecItem[] = [
  // ================= PROFILE A: FACILITY (8 EVENTS, RED #DC2626) =================
  {
    event_key: 'facility_registered',
    profile_type: 'facility',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Registered & Verification Required',
    description: 'Sent to facility administrator immediately after registration with 24h verification link.',
    required_vars: ['admin_name', 'facility_name', 'facility_code', 'verify_url'],
    subject: (v) => `Verify your AfyaConnect facility account — ${v.facility_name}`,
    headline: (v) => `Welcome to AfyaConnect, ${v.facility_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your facility <strong>${v.facility_name}</strong> (Facility Code: <code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${v.facility_code}</code>) has been registered on the AfyaConnect platform.</p>
      <p style="margin:0 0 14px;">To activate your workspace and verify ownership of this official address, click the button below within <strong>24 hours</strong>.</p>
    `,
    ctaLabel: 'Verify Facility Email',
    ctaUrlKey: 'verify_url',
    secondaryNote: 'This single-use verification link expires in 24 hours. If you did not register this facility, contact support@klinik.co.ke immediately.',
  },
  {
    event_key: 'facility_verified',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Approved & Live',
    description: 'Confirms SuperAdmin approval and operational activation of a facility.',
    required_vars: ['admin_name', 'facility_name', 'facility_code', 'portal_url'],
    subject: (v) => `${v.facility_name} (${v.facility_code}) is now approved and active on AfyaConnect`,
    headline: () => 'Facility Approval Complete',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your regulatory onboarding review for <strong>${v.facility_name}</strong> (<code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;">${v.facility_code}</code>) has been approved.</p>
      <p style="margin:0 0 14px;">Your dispensary, POS, inventory, and prescription routing modules are now live.</p>
    `,
    ctaLabel: 'Open Facility Workspace',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'staff_invited',
    profile_type: 'facility',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Staff Invitation',
    description: 'Sends single-use 48-hour invitation link to new facility staff member.',
    required_vars: ['staff_name', 'facility_name', 'role_label', 'invite_url'],
    subject: (v) => `Activate your ${v.facility_name} staff account on AfyaConnect`,
    headline: (v) => `Welcome to ${v.facility_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.staff_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.facility_name}</strong> has provisioned your staff account on <strong>AfyaConnect | Klinik Telehealth</strong>.</p>
      <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Facility:</strong> ${v.facility_name}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Assigned Role:</strong> ${v.role_label}${v.clinical_discipline ? ` · ${v.clinical_discipline}` : ''}</td></tr>
        ${v.recipient_email ? `<tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Sign-In Email:</strong> ${v.recipient_email}</td></tr>` : ''}
      </table>
      <p style="margin:0 0 14px;">Activate your account and set your private password using the single-use link below. This link expires in <strong>48 hours</strong> and cannot be reused after activation.</p>
    `,
    ctaLabel: 'Activate Account & Set Password',
    ctaUrlKey: 'invite_url',
    secondaryNote: 'For your security, temporary passwords are never emailed in plaintext. Never share your activation link or password with anyone.',
  },
  {
    event_key: 'staff_onboarded',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Staff Member Onboarded Confirmation',
    description: 'Confirms to facility admin or staff member that onboarding succeeded.',
    required_vars: ['recipient_name', 'staff_name', 'facility_name', 'role_label', 'portal_url'],
    subject: (v) => `Staff onboarding completed — ${v.staff_name} (${v.facility_name})`,
    headline: () => 'Staff Account Activated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.staff_name}</strong> has completed account activation and security setup for <strong>${v.facility_name}</strong> (${v.role_label}).</p>
    `,
    ctaLabel: 'View Staff Directory',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'low_stock_alert',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Low Stock Alert',
    description: 'Alerts pharmacy administrators/pharmacists when SKU quantity falls below threshold.',
    required_vars: ['recipient_name', 'facility_name', 'item_name', 'remaining_qty', 'reorder_level', 'inventory_url'],
    subject: (v) => `Low Stock Alert: ${v.item_name} at ${v.facility_name}`,
    headline: () => 'Inventory Reorder Threshold Reached',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">Stock levels at <strong>${v.facility_name}</strong> require replenishment attention:</p>
      <table style="width:100%;border-collapse:collapse;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;margin:0 0 16px;">
        <tr><td style="padding:10px 14px;font-size:13px;color:#7f1d1d;"><strong>Item:</strong> ${v.item_name}</td></tr>
        <tr><td style="padding:0 14px 10px;font-size:13px;color:#7f1d1d;"><strong>Remaining Quantity:</strong> ${v.remaining_qty} units (Reorder Level: ${v.reorder_level})</td></tr>
      </table>
    `,
    ctaLabel: 'Review Inventory',
    ctaUrlKey: 'inventory_url',
  },
  {
    event_key: 'pos_sale_receipt',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'POS Sale & Settlement Summary',
    description: 'Operational transaction receipt/settlement confirmation for facility sale.',
    required_vars: ['recipient_name', 'facility_name', 'receipt_number', 'amount_kes', 'payment_method', 'portal_url'],
    subject: (v) => `POS Sale Receipt ${v.receipt_number} — ${v.facility_name}`,
    headline: () => 'Point-of-Sale Transaction Recorded',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;">A completed Point-of-Sale transaction has been recorded for <strong>${v.facility_name}</strong>:</p>
      <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Receipt Reference:</strong> ${v.receipt_number}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Total Amount:</strong> KES ${v.amount_kes}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Payment Method:</strong> ${v.payment_method}</td></tr>
      </table>
    `,
    ctaLabel: 'Open Finance Ledger',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'compliance_report_ready',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Compliance & PPB Audit Report Ready',
    description: 'Notifies facility admin when scheduled or requested compliance audit export is ready.',
    required_vars: ['admin_name', 'facility_name', 'report_title', 'period_label', 'report_url'],
    subject: (v) => `Compliance Report Ready: ${v.report_title} (${v.facility_name})`,
    headline: () => 'Compliance Audit Export Available',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">The compliance report <strong>${v.report_title}</strong> covering <strong>${v.period_label}</strong> for <strong>${v.facility_name}</strong> is ready for authorized review inside the portal.</p>
    `,
    ctaLabel: 'Open Compliance Centre',
    ctaUrlKey: 'report_url',
  },
  {
    event_key: 'corporate_client_whitelisted',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Corporate Client Whitelisted',
    description: 'Notifies facility admin or corporate admin when a corporate billing partnership is whitelisted.',
    required_vars: ['recipient_name', 'facility_name', 'corporate_name', 'scheme_code', 'portal_url'],
    subject: (v) => `Corporate Scheme Linked: ${v.corporate_name} — ${v.facility_name}`,
    headline: () => 'Corporate Eligibility Whitelist Updated',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.recipient_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.corporate_name}</strong> (Scheme Code: <strong>${v.scheme_code}</strong>) has been whitelisted for <strong>${v.facility_name}</strong>.</p>
      <p style="margin:0 0 14px;">Eligible members can now authenticate prescriptions and corporate billing through your dispensary workflow.</p>
    `,
    ctaLabel: 'Manage Corporate Accounts',
    ctaUrlKey: 'portal_url',
  },

  // ================= PROFILE B: PATIENT (11 EVENTS, BLUE/TEAL #0EA5E9 / #14B8A6) =================
  {
    event_key: 'patient_registered_verify',
    profile_type: 'patient',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Account Email Verification',
    description: 'Single-use 15-minute verification link upon patient registration.',
    required_vars: ['first_name', 'verify_url'],
    subject: () => 'Verify your AfyaConnect patient account',
    headline: (v) => `Confirm your email address, ${v.first_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Thank you for creating your AfyaConnect account. Please confirm your email address within <strong>15 minutes</strong> to secure your profile.</p>
    `,
    ctaLabel: 'Verify My Account',
    ctaUrlKey: 'verify_url',
    secondaryNote: 'This single-use link expires in 15 minutes. For assistance, contact support@klinik.co.ke.',
  },
  {
    event_key: 'patient_verified_welcome',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Patient Account Verified Welcome',
    description: 'Confirms patient email verification completed cleanly.',
    required_vars: ['first_name', 'portal_url'],
    subject: () => 'Welcome to AfyaConnect — Your account is verified',
    headline: (v) => `Welcome to AfyaConnect, ${v.first_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your email verification is complete. You can now manage pharmacy orders, prescriptions, consultations, and communication preferences in your Patient Portal.</p>
    `,
    ctaLabel: 'Go to Patient Portal',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'prescription_uploaded',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Prescription Uploaded Confirmation (PHI-Free)',
    description: 'Confirms receipt of prescription ticket without exposing drug names, diagnoses, or clinical contents.',
    required_vars: ['first_name', 'ticket_ref', 'pharmacy_name', 'portal_url'],
    subject: (v) => `Prescription ticket ${v.ticket_ref} received`,
    headline: () => 'Prescription Received for Pharmacist Review',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">We received your prescription submission (Reference: <strong>${v.ticket_ref}</strong>) assigned to <strong>${v.pharmacy_name}</strong>.</p>
      <p style="margin:0 0 14px;">For your medical privacy, prescription items and clinical notes are never included in emails. Sign in to view pharmacist updates securely.</p>
    `,
    ctaLabel: 'View Ticket Status',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'prescription_approved',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Prescription Approved & Ready',
    description: 'Notifies patient that pharmacist review is complete and order/quotation is ready.',
    required_vars: ['first_name', 'ticket_ref', 'pharmacy_name', 'portal_url'],
    subject: (v) => `Prescription ${v.ticket_ref} reviewed and approved`,
    headline: () => 'Your Prescription Has Been Approved',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">A licensed pharmacist at <strong>${v.pharmacy_name}</strong> has reviewed and approved request <strong>${v.ticket_ref}</strong>.</p>
      <p style="margin:0 0 14px;">Open your secure AfyaConnect portal to view quotation details and confirm pickup or delivery.</p>
    `,
    ctaLabel: 'Proceed in AfyaConnect',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'otc_order_placed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'OTC Order Placed',
    description: 'Confirms patient OTC order submission.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'total_kes', 'portal_url'],
    subject: (v) => `Order ${v.order_id} placed with ${v.pharmacy_name}`,
    headline: () => 'Order Received',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your order <strong>${v.order_id}</strong> with <strong>${v.pharmacy_name}</strong> (Total: <strong>KES ${v.total_kes}</strong>) has been received and is awaiting confirmation.</p>
    `,
    ctaLabel: 'Track Order',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'otc_order_confirmed',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'OTC Order Confirmed & Packing',
    description: 'Confirms pharmacy accepted and started packing OTC order.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'portal_url'],
    subject: (v) => `Order ${v.order_id} confirmed by ${v.pharmacy_name}`,
    headline: () => 'Order Confirmed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;"><strong>${v.pharmacy_name}</strong> has confirmed order <strong>${v.order_id}</strong> and is preparing it for dispatch or collection.</p>
    `,
    ctaLabel: 'View Order Status',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'consultation_booked',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Telehealth Consultation Booked',
    description: 'Confirms scheduled consultation date/time without clinical details.',
    required_vars: ['first_name', 'booking_ref', 'practitioner_name', 'scheduled_time', 'portal_url'],
    subject: (v) => `Consultation confirmed (${v.booking_ref}) — ${v.scheduled_time}`,
    headline: () => 'Consultation Booking Confirmed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your consultation session (Ref: <strong>${v.booking_ref}</strong>) with <strong>${v.practitioner_name}</strong> is scheduled for <strong>${v.scheduled_time}</strong>.</p>
    `,
    ctaLabel: 'Open Consultation Room',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'consultation_reminder',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Consultation Upcoming Reminder',
    description: 'Reminds patient prior to consultation slot.',
    required_vars: ['first_name', 'booking_ref', 'practitioner_name', 'scheduled_time', 'portal_url'],
    subject: (v) => `Reminder: Consultation ${v.booking_ref} at ${v.scheduled_time}`,
    headline: () => 'Upcoming Consultation Reminder',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">This is a reminder for your scheduled consultation <strong>${v.booking_ref}</strong> with <strong>${v.practitioner_name}</strong> at <strong>${v.scheduled_time}</strong>.</p>
    `,
    ctaLabel: 'Join Session',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'order_out_for_delivery',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Order Out for Delivery',
    description: 'Notifies patient when rider has picked up package; hides clinical/medication info.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'pod_otp_hint', 'portal_url'],
    subject: (v) => `Order ${v.order_id} is out for delivery`,
    headline: () => 'Your Order Is On The Way',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your sealed package from <strong>${v.pharmacy_name}</strong> (Order <strong>${v.order_id}</strong>) has been collected by your assigned rider.</p>
      <p style="margin:0 0 14px;">Keep your Delivery Confirmation Code ready at handover (${v.pod_otp_hint}).</p>
    `,
    ctaLabel: 'Track Delivery',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'order_delivered',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Order Delivered Confirmation',
    description: 'Confirms completed delivery handover.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'portal_url'],
    subject: (v) => `Order ${v.order_id} delivered`,
    headline: () => 'Delivery Completed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your AfyaConnect order <strong>${v.order_id}</strong> from <strong>${v.pharmacy_name}</strong> has been marked delivered. Thank you for trusting AfyaConnect.</p>
    `,
    ctaLabel: 'View Order Receipt',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'password_reset',
    profile_type: 'patient',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Password Reset Request',
    description: 'Single-use 30-minute password reset link for patient or account user.',
    required_vars: ['first_name', 'reset_url'],
    subject: () => 'AfyaConnect Password Reset Request',
    headline: () => 'Reset Your AfyaConnect Password',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">We received a request to reset the password on your AfyaConnect account. Use the button below within <strong>30 minutes</strong>.</p>
    `,
    ctaLabel: 'Reset Password',
    ctaUrlKey: 'reset_url',
    secondaryNote: 'This single-use reset link expires in 30 minutes. If you did not request a reset, ignore this email or alert support@klinik.co.ke.',
  },

  // ================= PROFILE C: COURIER (7 EVENTS, GREEN #22C55E) =================
  {
    event_key: 'rider_invited',
    profile_type: 'courier',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Courier / Rider Invitation (Admin Provisioned)',
    description: 'Single-use 48-hour invite for admin-vetted riders. Public courier self-signup is blocked.',
    required_vars: ['first_name', 'fleet_name', 'rider_code', 'invite_url'],
    subject: (v) => `AfyaConnect Rider Invitation — ${v.rider_code}`,
    headline: (v) => `Welcome to AfyaConnect Dispatch, ${v.first_name}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">You have been invited as an authorized dispatch rider (Rider ID: <strong>${v.rider_code}</strong>) under <strong>${v.fleet_name}</strong>.</p>
      <p style="margin:0 0 14px;">Accept your onboarding link within <strong>48 hours</strong> to upload compliance documents and activate your Courier Portal access.</p>
    `,
    ctaLabel: 'Activate Rider Account',
    ctaUrlKey: 'invite_url',
    secondaryNote: 'Single-use invitation link valid for 48 hours.',
  },
  {
    event_key: 'rider_clearance_approved',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Rider Clearance Approved',
    description: 'Confirms rider KYC/safety compliance verification passed.',
    required_vars: ['first_name', 'rider_code', 'portal_url'],
    subject: (v) => `Rider clearance approved — ${v.rider_code}`,
    headline: () => 'Dispatch Clearance Approved',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your rider compliance documents for <strong>${v.rider_code}</strong> have been approved. You are now eligible to receive delivery assignments.</p>
    `,
    ctaLabel: 'Open Courier Portal',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'rider_clearance_rejected',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Rider Clearance Requires Update',
    description: 'Notifies rider when clearance documents require correction or resubmission.',
    required_vars: ['first_name', 'rider_code', 'review_note', 'portal_url'],
    subject: (v) => `Rider clearance review update — ${v.rider_code}`,
    headline: () => 'Clearance Document Update Required',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your rider clearance review for <strong>${v.rider_code}</strong> requires action before activation:</p>
      <p style="margin:0 0 14px;background:#fef2f2;border:1px solid #fecaca;padding:10px 12px;border-radius:6px;color:#991b1b;">${v.review_note}</p>
    `,
    ctaLabel: 'Resubmit Documents',
    ctaUrlKey: 'portal_url',
  },
  {
    event_key: 'delivery_assigned',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Delivery Offer Assigned (Strict Privacy Pre-Acceptance)',
    description: 'Dispatches minimal pre-acceptance offer (Order ID, pickup pharmacy/area, drop-off area, fee, distance, 5m expiry). Zero PHI.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'pharmacy_area', 'dropoff_area', 'fee', 'distance', 'expiry_minutes', 'action_url'],
    subject: (v) => `New delivery offer ${v.order_id} (${v.pharmacy_area} → ${v.dropoff_area})`,
    headline: (v) => `Delivery Offer: ${v.order_id}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">A new delivery job is available for acceptance within <strong>${v.expiry_minutes} minutes</strong>:</p>
      <table style="width:100%;border-collapse:collapse;background:#f0fdf4;border:1px solid #bbf7d0;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Order ID:</strong> ${v.order_id}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #bbf7d0;"><strong>Pickup Pharmacy:</strong> ${v.pharmacy_name} (${v.pharmacy_area})</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #bbf7d0;"><strong>Drop-off Area:</strong> ${v.dropoff_area}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #bbf7d0;"><strong>Estimated Distance / Fee:</strong> ${v.distance} · KES ${v.fee}</td></tr>
      </table>
    `,
    ctaLabel: 'Review & Accept Offer',
    ctaUrlKey: 'action_url',
    secondaryNote: 'Accept within 5 minutes before automatic reassignment to the next available rider.',
  },
  {
    event_key: 'delivery_accepted',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Delivery Accepted Pickup Instructions',
    description: 'Provides post-acceptance pickup location and handover reference only.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'pharmacy_address', 'dropoff_area', 'otp', 'action_url'],
    subject: (v) => `Delivery ${v.order_id} accepted — Proceed to ${v.pharmacy_name}`,
    headline: (v) => `Pickup Details for ${v.order_id}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">You have locked delivery <strong>${v.order_id}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;background:#f0fdf4;border:1px solid #bbf7d0;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Pickup Pharmacy:</strong> ${v.pharmacy_name}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #bbf7d0;"><strong>Dispensary Address:</strong> ${v.pharmacy_address}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #bbf7d0;"><strong>Drop-off Area:</strong> ${v.dropoff_area}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #bbf7d0;"><strong>Pickup Handover Code:</strong> <strong>${v.otp}</strong></td></tr>
      </table>
    `,
    ctaLabel: 'Open Active Delivery',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'delivery_completed',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Delivery Completed Confirmation',
    description: 'Confirms Proof-of-Delivery verified and rider earnings credited.',
    required_vars: ['first_name', 'order_id', 'fee', 'action_url'],
    subject: (v) => `Delivery ${v.order_id} completed — KES ${v.fee} credited`,
    headline: () => 'Delivery Handover Confirmed',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Proof of delivery for order <strong>${v.order_id}</strong> has been verified. Your rider earning of <strong>KES ${v.fee}</strong> has been recorded for payout.</p>
    `,
    ctaLabel: 'View Earnings Ledger',
    ctaUrlKey: 'action_url',
  },
  {
    event_key: 'payout_ready',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Courier Payout Ready / Processed',
    description: 'Notifies courier when payout settlement has been processed.',
    required_vars: ['first_name', 'payout_ref', 'amount_kes', 'action_url'],
    subject: (v) => `Payout processed (${v.payout_ref}) — KES ${v.amount_kes}`,
    headline: () => 'Rider Payout Settlement Notice',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.first_name}</strong>,</p>
      <p style="margin:0 0 14px;">Your rider settlement <strong>${v.payout_ref}</strong> for <strong>KES ${v.amount_kes}</strong> is ready / processed.</p>
    `,
    ctaLabel: 'View Payout Details',
    ctaUrlKey: 'action_url',
  },

  // ================= GLOBAL (1 EVENT) =================
  {
    event_key: 'klinik_staff_signin_otp',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Klinik Internal Staff Sign-In MFA Alert',
    description: 'Security notification for Klinik internal staff sign-in / authenticator verification.',
    required_vars: ['staff_name', 'otp', 'expiry_minutes'],
    subject: () => 'AfyaConnect Klinik Staff Security Verification Code',
    headline: () => 'Klinik Internal Security Verification',
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.staff_name}</strong>,</p>
      <p style="margin:0 0 14px;">Use this single-use security code to complete your Klinik internal portal sign-in. It expires in <strong>${v.expiry_minutes} minutes</strong>:</p>
      <div style="margin:16px 0;padding:14px 18px;background:#0f172a;color:#ffffff;font-family:monospace;font-size:24px;letter-spacing:6px;text-align:center;border-radius:8px;font-weight:700;">${v.otp}</div>
    `,
    secondaryNote: 'Never share this verification code with anyone. Klinik Security will never ask you for it.',
  },
  {
    event_key: 'return_issue_support_case',
    profile_type: 'global',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Klinik Support Return, Issue & Refund Case Dossier',
    description: 'Emails support@klinik.co.ke for Klinik staff to follow up returns and approved refunds to conclusion.',
    required_vars: [
      'case_code',
      'stage_label',
      'order_ref',
      'facility_name',
      'customer_name',
      'customer_phone',
      'category_label',
      'resolution_requested',
      'refund_amount_kes',
      'payment_channel_label',
      'original_tx_ref',
      'within_48h_label',
      'summary_notes',
      'next_action',
      'audit_timestamp',
      'portal_url',
    ],
    subject: (v) => `[Return ${v.case_code}] ${v.stage_label} — ${v.facility_name} (${v.order_ref})`,
    headline: (v) => `Return & Refund Case ${v.case_code}: ${v.stage_label}`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>Klinik Support &amp; Operations Team</strong>,</p>
      <p style="margin:0 0 14px;">An operational update has been logged on return/issue case <strong>${v.case_code}</strong> for follow-up through final conclusion and settlement documentation.</p>
      <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Case Code:</strong> ${v.case_code} &nbsp;|&nbsp; <strong>Stage:</strong> ${v.stage_label}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Order Reference:</strong> ${v.order_ref} &nbsp;|&nbsp; <strong>Facility:</strong> ${v.facility_name}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Customer:</strong> ${v.customer_name} (${v.customer_phone})</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Category:</strong> ${v.category_label} &nbsp;|&nbsp; <strong>Requested Resolution:</strong> ${v.resolution_requested}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Refund Value:</strong> KES ${v.refund_amount_kes} &nbsp;|&nbsp; <strong>Channel:</strong> ${v.payment_channel_label}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Original Tx Ref:</strong> ${v.original_tx_ref} &nbsp;|&nbsp; <strong>48h Window:</strong> ${v.within_48h_label}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #e2e8f0;"><strong>Logged At:</strong> ${v.audit_timestamp}</td></tr>
      </table>
      <div style="margin:0 0 14px;padding:12px 14px;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;">
        <div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;margin-bottom:4px;">Case Documentation &amp; Notes</div>
        <div style="font-size:13px;color:#0f172a;white-space:pre-line;">${v.summary_notes}</div>
      </div>
      <div style="margin:0 0 14px;padding:12px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
        <div style="font-size:12px;font-weight:700;color:#92400e;text-transform:uppercase;margin-bottom:4px;">Klinik Staff Follow-Up Action Required</div>
        <div style="font-size:13px;color:#78350f;">${v.next_action}</div>
      </div>
    `,
    ctaLabel: 'Open Legal & Compliance Register',
    ctaUrlKey: 'portal_url',
    secondaryNote: 'All emails sharing the same [Return RET-...] case reference prefix belong to the same audit dossier until final refund payout or resolution closure.',
  },
  {
    event_key: 'return_issue_facility_alert',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Return & Issue Action Required',
    description: 'Emails the dispensing pharmacy/facility admin when a customer submits a return, cancellation, or issue report.',
    required_vars: [
      'admin_name',
      'facility_name',
      'case_code',
      'order_ref',
      'category_label',
      'resolution_requested',
      'refund_amount_kes',
      'summary_notes',
      'portal_url',
    ],
    subject: (v) => `Action Required: Return/Issue ${v.case_code} (${v.order_ref}) — ${v.facility_name}`,
    headline: (v) => `Customer Return / Issue Alert (${v.case_code})`,
    bodyHtml: (v) => `
      <p style="margin:0 0 14px;">Hello <strong>${v.admin_name}</strong>,</p>
      <p style="margin:0 0 14px;">A customer has submitted a return, cancellation, or quality issue report for <strong>${v.facility_name}</strong>:</p>
      <table style="width:100%;border-collapse:collapse;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;margin:0 0 16px;">
        <tr><td style="padding:8px 12px;font-size:13px;"><strong>Case Code:</strong> ${v.case_code} &nbsp;|&nbsp; <strong>Order:</strong> ${v.order_ref}</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #fecaca;"><strong>Category:</strong> ${v.category_label} &nbsp;|&nbsp; <strong>Resolution:</strong> ${v.resolution_requested} (KES ${v.refund_amount_kes})</td></tr>
        <tr><td style="padding:8px 12px;font-size:13px;border-top:1px solid #fecaca;"><strong>Details:</strong> ${v.summary_notes}</td></tr>
      </table>
      <p style="margin:0 0 14px;">Sign in to <strong>Compliance &amp; Returns</strong> to review, respond to the customer, and initiate refund or replacement. All updates are copied to Klinik Support (support@klinik.co.ke).</p>
    `,
    ctaLabel: 'Review Return in Facility Portal',
    ctaUrlKey: 'portal_url',
  },
  ...EXTENDED_EMAIL_SPECS,
];

export interface SmsSpecItem {
  event_key: string;
  profile_type: NotificationProfileType;
  category: NotificationCategoryType;
  priority: NotificationPriority;
  is_mandatory: boolean;
  name: string;
  description: string;
  required_vars: string[];
  render: (v: Record<string, string>) => string;
}

const SMS_SPECS: SmsSpecItem[] = [
  {
    event_key: 'patient_verify_otp',
    profile_type: 'patient',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Verification OTP',
    description: '15-minute OTP for patient sign-up or phone verification.',
    required_vars: ['otp'],
    render: (v) => `AfyaConnect: Your verification code is ${v.otp}. Valid for 15 mins. Do not share this code.`,
  },
  {
    event_key: 'prescription_approved',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Prescription Approved SMS',
    description: 'Notifies patient prescription is ready without medication PHI.',
    required_vars: ['ticket_ref'],
    render: (v) => `AfyaConnect: Prescription ${v.ticket_ref} is approved and ready. Open AfyaConnect app to view quote and checkout.`,
  },
  {
    event_key: 'order_out_for_delivery',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Order Out for Delivery SMS',
    description: 'Dispatched alert with delivery reference.',
    required_vars: ['order_id', 'pod_otp'],
    render: (v) => `AfyaConnect: Order ${v.order_id} is out for delivery. Share handover code ${v.pod_otp} with rider upon arrival.`,
  },
  {
    event_key: 'consultation_reminder',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Consultation Reminder SMS',
    description: 'Upcoming consultation time alert.',
    required_vars: ['booking_ref', 'scheduled_time'],
    render: (v) => `AfyaConnect: Reminder for consultation ${v.booking_ref} at ${v.scheduled_time}. Open portal 5 mins early.`,
  },
  {
    event_key: 'order_delivered',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Order Delivered SMS',
    description: 'Confirms completed handover.',
    required_vars: ['order_id'],
    render: (v) => `AfyaConnect: Order ${v.order_id} has been delivered. Need help? Email support@klinik.co.ke.`,
  },
  {
    event_key: 'password_reset_otp',
    profile_type: 'patient',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Password Reset OTP SMS',
    description: '30-minute OTP for password reset.',
    required_vars: ['otp'],
    render: (v) => `AfyaConnect: Password reset code ${v.otp}. Expires in 30 mins. Ignore if not requested.`,
  },
  {
    event_key: 'delivery_assigned',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Courier Delivery Offer SMS',
    description: 'Pre-acceptance offer (Order ID, areas, fee, 5m window). Zero PHI.',
    required_vars: ['order_id', 'pharmacy_area', 'dropoff_area', 'fee'],
    render: (v) => `AfyaConnect: Job ${v.order_id} (${v.pharmacy_area} to ${v.dropoff_area}) KES ${v.fee}. Accept in 5 mins in Courier App.`,
  },
  {
    event_key: 'delivery_accepted',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Courier Delivery Accepted SMS',
    description: 'Pickup confirmation and handover code.',
    required_vars: ['order_id', 'pharmacy_name', 'otp'],
    render: (v) => `AfyaConnect: Job ${v.order_id} confirmed. Collect from ${v.pharmacy_name}. Pickup code: ${v.otp}.`,
  },
  {
    event_key: 'rider_clearance_approved',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Rider Clearance Approved SMS',
    description: 'Notifies vetted courier of activation.',
    required_vars: ['rider_code'],
    render: (v) => `AfyaConnect: Rider ${v.rider_code} clearance approved. Sign in to Courier Portal to start deliveries.`,
  },
  {
    event_key: 'payout_ready',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Courier Payout Ready SMS',
    description: 'Notifies rider of payout processing.',
    required_vars: ['payout_ref', 'amount_kes'],
    render: (v) => `AfyaConnect: Payout ${v.payout_ref} of KES ${v.amount_kes} is processed. View ledger in Courier Portal.`,
  },
  {
    event_key: 'low_stock_alert',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Low Stock SMS',
    description: 'Concise SMS alert to facility lead.',
    required_vars: ['item_name', 'remaining_qty'],
    render: (v) => `AfyaConnect: Low stock alert for ${v.item_name} (${v.remaining_qty} left). Review inventory portal.`,
  },
  {
    event_key: 'staff_invited',
    profile_type: 'facility',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Staff Invited SMS',
    description: 'Alerts invited staff to check official email within 48h.',
    required_vars: ['facility_name'],
    render: (v) => `AfyaConnect: You were invited to join ${v.facility_name}. Check email to activate within 48 hrs.`,
  },
  {
    event_key: 'klinik_staff_otp',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Klinik Internal Staff OTP SMS',
    description: '5-minute MFA code for Klinik staff.',
    required_vars: ['otp'],
    render: (v) => `AfyaConnect: Klinik staff login code ${v.otp}. Valid 5 mins. Never share this code.`,
  },
  // Operational Real-Time Alert SMS Templates (Zero PHI — Reference IDs & Actions Only)
  {
    event_key: 'consultation_new',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'New Consultation Ticket Alert SMS',
    description: 'Alerts facility intake/doctor when a confirmed consultation ticket is created.',
    required_vars: ['mode', 'booking_ref', 'patient_first_name', 'scheduled_time', 'facility_name'],
    render: (v) =>
      `AfyaConnect: New ${clampSmsVar(v.mode, 10)} ticket ${clampSmsVar(v.booking_ref, 18)} (${clampSmsVar(v.patient_first_name || v.patient_label || 'Patient', 14)}) ${clampSmsVar(v.scheduled_time || v.schedule_label, 20)}. Check ${clampSmsVar(v.facility_name, 22)}.`,
  },
  {
    event_key: 'consultation_urgent',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'CRITICAL',
    is_mandatory: false,
    name: 'Urgent Consultation Alert SMS',
    description: 'Immediate SMS for CRITICAL urgent consultation tickets (zero clinical details).',
    required_vars: ['mode', 'booking_ref', 'patient_first_name', 'scheduled_time'],
    render: (v) =>
      `AfyaConnect: URGENT ${clampSmsVar(v.mode, 10)} consultation ${clampSmsVar(v.booking_ref, 18)} for ${clampSmsVar(v.patient_first_name || v.patient_label || 'Patient', 14)} at ${clampSmsVar(v.scheduled_time || v.schedule_label, 20)}. Immediate review needed.`,
  },
  {
    event_key: 'consultation_payment_pending',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Consultation Payment Pending Verification SMS',
    description: 'Notifies responsible staff that booking awaits payment verification.',
    required_vars: ['booking_ref', 'patient_first_name', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Booking ${clampSmsVar(v.booking_ref, 18)} (${clampSmsVar(v.patient_first_name || v.patient_label || 'Patient', 14)}) awaiting payment check at ${clampSmsVar(v.facility_name, 24)}.`,
  },
  {
    event_key: 'consultation_payment_confirmed',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Consultation Payment Confirmed SMS',
    description: 'Notifies assigned doctor & facility once consultation payment is verified.',
    required_vars: ['booking_ref', 'scheduled_time', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Payment confirmed for ticket ${clampSmsVar(v.booking_ref, 18)} (${clampSmsVar(v.scheduled_time || v.schedule_label, 20)}). Proceed in ${clampSmsVar(v.facility_name, 22)}.`,
  },
  {
    event_key: 'consultation_rescheduled',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Consultation Rescheduled SMS',
    description: 'Alerts practitioner & facility when appointment date/time changes.',
    required_vars: ['booking_ref', 'scheduled_time', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Ticket ${clampSmsVar(v.booking_ref, 18)} rescheduled to ${clampSmsVar(v.scheduled_time || v.schedule_label, 22)}. Open ${clampSmsVar(v.facility_name, 22)} portal.`,
  },
  {
    event_key: 'consultation_cancelled',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Consultation Cancelled SMS',
    description: 'Alerts practitioner & facility when appointment is cancelled.',
    required_vars: ['booking_ref', 'scheduled_time', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Consultation ${clampSmsVar(v.booking_ref, 18)} (${clampSmsVar(v.scheduled_time || v.schedule_label, 20)}) cancelled. Check ${clampSmsVar(v.facility_name, 22)} portal.`,
  },
  {
    event_key: 'consultation_reassigned',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Consultation Reassigned SMS',
    description: 'Alerts newly assigned practitioner and facility admin of reassignment.',
    required_vars: ['booking_ref', 'practitioner_name', 'scheduled_time'],
    render: (v) =>
      `AfyaConnect: Ticket ${clampSmsVar(v.booking_ref, 18)} assigned to ${clampSmsVar(v.practitioner_name, 24)} (${clampSmsVar(v.scheduled_time || v.schedule_label, 20)}). Open portal.`,
  },
  {
    event_key: 'consultation_escalation',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'CRITICAL',
    is_mandatory: false,
    name: 'Unacknowledged Ticket Escalation SMS',
    description: 'Sent when an actionable ticket exceeds configured SLA without acknowledgement.',
    required_vars: ['booking_ref', 'elapsed_minutes', 'facility_name'],
    render: (v) =>
      `AfyaConnect: ESCALATION ${clampSmsVar(v.booking_ref || v.ticket_ref, 18)} unacknowledged (${clampSmsVar(v.elapsed_minutes || v.minutes_waiting, 6)}m). Action required at ${clampSmsVar(v.facility_name, 22)}.`,
  },
  {
    event_key: 'pharmacy_rx_new',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'New Pharmacy Ticket SMS',
    description: 'Alerts pharmacy primary contact when a new Rx or OTC ticket arrives.',
    required_vars: ['ticket_ref', 'facility_name'],
    render: (v) =>
      `AfyaConnect: New pharmacy ticket ${clampSmsVar(v.ticket_ref || v.order_id, 20)} received at ${clampSmsVar(v.facility_name, 26)}. Review in portal.`,
  },
  {
    event_key: 'pharmacy_payment_confirmed',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Pharmacy Order Payment Confirmed SMS',
    description: 'Alerts pharmacy to pack and dispatch paid order.',
    required_vars: ['order_id', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Payment confirmed for order ${clampSmsVar(v.order_id || v.order_ref || v.ticket_ref, 20)} at ${clampSmsVar(v.facility_name, 26)}. Pack and dispatch.`,
  },
  {
    event_key: 'pharmacy_courier_update',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Pharmacy Courier Dispatch Update SMS',
    description: 'Alerts facility staff on courier collection or delivery status change.',
    required_vars: ['order_id', 'status_label'],
    render: (v) =>
      `AfyaConnect: Dispatch update for ${clampSmsVar(v.order_id || v.order_ref || v.ticket_ref, 20)}: ${clampSmsVar(v.status_label, 34)}. Check delivery portal.`,
  },
  {
    event_key: 'therapy_booking_new',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Counselling & Therapy Alert SMS',
    description: 'Non-clinical alert for therapy booking or clinical manager review.',
    required_vars: ['booking_ref', 'scheduled_time', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Therapy update for ${clampSmsVar(v.booking_ref, 18)} (${clampSmsVar(v.scheduled_time || v.schedule_label || v.service_name, 20)}). Open ${clampSmsVar(v.facility_name, 22)} portal.`,
  },
  {
    event_key: 'facility_test_sms',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: false,
    name: 'Facility Safe SMS Test',
    description: 'Safe test message prefixed [TEST] without creating bookings or tickets.',
    required_vars: ['facility_name'],
    render: (v) =>
      `AfyaConnect: [TEST] SMS alerts active for ${clampSmsVar(v.facility_name, 32)}. No booking or clinical action required.`,
  },
  {
    event_key: 'return_request_submitted',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: false,
    name: 'Customer Return / Issue Alert SMS',
    description: 'Alerts facility admin/pharmacist when a customer submits a return, cancellation, or issue report.',
    required_vars: ['return_code', 'order_ref', 'category_label', 'facility_name'],
    render: (v) =>
      `AfyaConnect: Return/issue ${clampSmsVar(v.return_code, 16)} for ${clampSmsVar(v.order_ref, 18)} (${clampSmsVar(v.category_label, 22)}) at ${clampSmsVar(v.facility_name, 20)}. Review in portal.`,
  },
];

function clampSmsVar(val: string | undefined, maxLen: number): string {
  const s = String(val || '').replace(/\s+/g, ' ').trim();
  if (!s) return 'N/A';
  return s.length > maxLen ? `${s.slice(0, Math.max(1, maxLen - 2))}..` : s;
}

export interface WhatsAppSpecItem {
  event_key: string;
  template_name: string;
  profile_type: NotificationProfileType;
  category: NotificationCategoryType;
  priority: NotificationPriority;
  is_mandatory: boolean;
  name: string;
  description: string;
  required_vars: string[];
  bodyPreview: (v: Record<string, string>) => string;
  buttonLabel: string;
  buttonUrlKey: string;
}

const WHATSAPP_SPECS: WhatsAppSpecItem[] = [
  {
    event_key: 'patient_prescription_ready',
    template_name: 'afyaconnect_patient_rx_ready',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Prescription Ready (WhatsApp)',
    description: 'Interactive notification for approved prescription without Rx PHI.',
    required_vars: ['first_name', 'ticket_ref', 'portal_url'],
    bodyPreview: (v) => `Hello ${v.first_name}, your AfyaConnect request ${v.ticket_ref} has been reviewed and approved.`,
    buttonLabel: 'Open AfyaConnect',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'patient_order_out_for_delivery',
    template_name: 'afyaconnect_patient_out_delivery',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Out for Delivery (WhatsApp)',
    description: 'Notifies patient rider is en route.',
    required_vars: ['first_name', 'order_id', 'pod_otp', 'portal_url'],
    bodyPreview: (v) => `Hello ${v.first_name}, order ${v.order_id} is out for delivery. Handover OTP: ${v.pod_otp}.`,
    buttonLabel: 'Track Delivery',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'patient_consultation_reminder',
    template_name: 'afyaconnect_patient_consult_reminder',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Consultation Reminder (WhatsApp)',
    description: 'Session reminder with portal launch button.',
    required_vars: ['first_name', 'booking_ref', 'scheduled_time', 'portal_url'],
    bodyPreview: (v) => `Hello ${v.first_name}, reminder for consultation ${v.booking_ref} at ${v.scheduled_time}.`,
    buttonLabel: 'Join Consultation',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'patient_order_delivered',
    template_name: 'afyaconnect_patient_delivered',
    profile_type: 'patient',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Patient Order Delivered (WhatsApp)',
    description: 'Order completion confirmation.',
    required_vars: ['first_name', 'order_id', 'portal_url'],
    bodyPreview: (v) => `Hello ${v.first_name}, your AfyaConnect order ${v.order_id} has been delivered.`,
    buttonLabel: 'View Receipt',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'patient_verification_otp',
    template_name: 'afyaconnect_patient_otp',
    profile_type: 'patient',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Patient Verification OTP (WhatsApp)',
    description: 'Single-channel verification OTP template.',
    required_vars: ['first_name', 'otp', 'portal_url'],
    bodyPreview: (v) => `Hello ${v.first_name}, your AfyaConnect verification code is ${v.otp}. Valid for 15 minutes.`,
    buttonLabel: 'Verify Account',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'courier_delivery_assigned',
    template_name: 'afyaconnect_courier_offer',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Courier Delivery Offer (WhatsApp)',
    description: 'Minimal pre-acceptance offer with 5m expiry.',
    required_vars: ['first_name', 'order_id', 'pharmacy_area', 'dropoff_area', 'fee', 'action_url'],
    bodyPreview: (v) => `Hi ${v.first_name}, offer ${v.order_id}: ${v.pharmacy_area} to ${v.dropoff_area}, KES ${v.fee}. Accept in 5 mins.`,
    buttonLabel: 'Respond to Offer',
    buttonUrlKey: 'action_url',
  },
  {
    event_key: 'courier_delivery_accepted',
    template_name: 'afyaconnect_courier_pickup',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Courier Pickup Confirmed (WhatsApp)',
    description: 'Post-acceptance pickup instructions.',
    required_vars: ['first_name', 'order_id', 'pharmacy_name', 'otp', 'action_url'],
    bodyPreview: (v) => `Hi ${v.first_name}, delivery ${v.order_id} confirmed. Pickup from ${v.pharmacy_name} with code ${v.otp}.`,
    buttonLabel: 'Open Delivery',
    buttonUrlKey: 'action_url',
  },
  {
    event_key: 'courier_clearance_approved',
    template_name: 'afyaconnect_courier_cleared',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Courier Clearance Approved (WhatsApp)',
    description: 'Rider KYC approval notice.',
    required_vars: ['first_name', 'rider_code', 'portal_url'],
    bodyPreview: (v) => `Hi ${v.first_name}, rider ID ${v.rider_code} clearance has been approved.`,
    buttonLabel: 'Open Courier Portal',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'courier_payout_ready',
    template_name: 'afyaconnect_courier_payout',
    profile_type: 'courier',
    category: 'transactional',
    priority: 'NORMAL',
    is_mandatory: true,
    name: 'Courier Payout Ready (WhatsApp)',
    description: 'Settlement confirmation.',
    required_vars: ['first_name', 'payout_ref', 'amount_kes', 'action_url'],
    bodyPreview: (v) => `Hi ${v.first_name}, payout ${v.payout_ref} of KES ${v.amount_kes} is ready.`,
    buttonLabel: 'View Earnings',
    buttonUrlKey: 'action_url',
  },
  {
    event_key: 'facility_low_stock_alert',
    template_name: 'afyaconnect_facility_low_stock',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Low Stock Alert (WhatsApp)',
    description: 'Inventory reorder notice.',
    required_vars: ['facility_name', 'item_name', 'remaining_qty', 'inventory_url'],
    bodyPreview: (v) => `AfyaConnect Facility Alert (${v.facility_name}): ${v.item_name} has ${v.remaining_qty} units remaining.`,
    buttonLabel: 'Manage Stock',
    buttonUrlKey: 'inventory_url',
  },
  {
    event_key: 'facility_staff_invited',
    template_name: 'afyaconnect_staff_invited',
    profile_type: 'facility',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Staff Invitation (WhatsApp)',
    description: 'Directs invited staff to 48-hour onboarding link.',
    required_vars: ['staff_name', 'facility_name', 'invite_url'],
    bodyPreview: (v) => `Hello ${v.staff_name}, ${v.facility_name} invited you to AfyaConnect. Activate within 48 hours.`,
    buttonLabel: 'Activate Account',
    buttonUrlKey: 'invite_url',
  },
  {
    event_key: 'facility_verified',
    template_name: 'afyaconnect_facility_verified',
    profile_type: 'facility',
    category: 'transactional',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Facility Verified (WhatsApp)',
    description: 'Confirms facility portal activation.',
    required_vars: ['facility_name', 'facility_code', 'portal_url'],
    bodyPreview: (v) => `${v.facility_name} (${v.facility_code}) is now active on AfyaConnect.`,
    buttonLabel: 'Open Workspace',
    buttonUrlKey: 'portal_url',
  },
  {
    event_key: 'klinik_staff_otp',
    template_name: 'afyaconnect_klinik_otp',
    profile_type: 'global',
    category: 'security',
    priority: 'HIGH',
    is_mandatory: true,
    name: 'Klinik Staff Sign-In OTP (WhatsApp)',
    description: '5-minute MFA code.',
    required_vars: ['staff_name', 'otp', 'portal_url'],
    bodyPreview: (v) => `Klinik Security: ${v.staff_name}, your MFA verification code is ${v.otp} (valid 5 minutes).`,
    buttonLabel: 'Verify Login',
    buttonUrlKey: 'portal_url',
  },
];

export const EMAIL_EVENTS_MAP = new Map(EMAIL_SPECS.map((s) => [s.event_key, s]));
export const SMS_EVENTS_MAP = new Map(SMS_SPECS.map((s) => [s.event_key, s]));
export const WHATSAPP_EVENTS_MAP = new Map(WHATSAPP_SPECS.map((s) => [s.event_key, s]));

export function buildDefaultTemplateDefinitions(): TemplateDefinition[] {
  const now = new Date().toISOString();
  const defs: TemplateDefinition[] = [];
  for (const e of EMAIL_SPECS) {
    defs.push({
      id: `tpl-email-${e.event_key}`,
      event_key: e.event_key,
      profile_type: e.profile_type,
      channel: 'email',
      category: e.category,
      priority: e.priority,
      name: e.name,
      description: e.description,
      required_vars: e.required_vars,
      is_mandatory: e.is_mandatory,
      is_active: true,
      updated_at: now,
    });
  }
  for (const s of SMS_SPECS) {
    const samplePlaceholders: Record<string, string> = {};
    for (const reqKey of s.required_vars) {
      samplePlaceholders[reqKey] = `{{${reqKey}}}`;
    }
    defs.push({
      id: `tpl-sms-${s.event_key}`,
      event_key: s.event_key,
      profile_type: s.profile_type,
      channel: 'sms',
      category: s.category,
      priority: s.priority,
      name: s.name,
      description: s.description,
      template_content: s.render(samplePlaceholders),
      required_vars: s.required_vars,
      is_mandatory: s.is_mandatory,
      is_active: true,
      is_editable: true,
      updated_at: now,
    });
  }
  for (const w of WHATSAPP_SPECS) {
    defs.push({
      id: `tpl-whatsapp-${w.event_key}`,
      event_key: w.event_key,
      profile_type: w.profile_type,
      channel: 'whatsapp',
      category: w.category,
      priority: w.priority,
      name: w.name,
      description: w.description,
      whatsapp_template_name: w.template_name,
      required_vars: w.required_vars,
      is_mandatory: w.is_mandatory,
      is_active: true,
      updated_at: now,
    });
  }
  return defs;
}

const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function resolveAndEscapeVars(
  required: string[],
  rawPayload: Record<string, unknown>,
  escapeForHtml: boolean
): Record<string, string> {
  const cfg = getNotificationConfig();
  const defaults: Record<string, string> = {
    portal_url: cfg.appBaseUrl,
    action_url: cfg.appBaseUrl,
    inventory_url: cfg.appBaseUrl,
    report_url: cfg.appBaseUrl,
    expiry_minutes: '15',
    pod_otp_hint: 'check SMS / Order view',
    changed_at: new Date().toISOString(),
    occurred_at: new Date().toISOString(),
    detected_at: new Date().toISOString(),
  };

  const merged: Record<string, string> = {};
  for (const [k, val] of Object.entries(rawPayload || {})) {
    if (val === undefined || val === null) continue;
    const strVal = String(val).trim();
    merged[k] = escapeForHtml ? escapeHtml(strVal) : strVal;
  }
  for (const [k, def] of Object.entries(defaults)) {
    if (!merged[k]) {
      merged[k] = escapeForHtml ? escapeHtml(def) : def;
    }
  }

  // Resolve operational alias keys without loosening security/OTP required fields
  if (!merged.recipient_name) {
    merged.recipient_name =
      merged.admin_name ||
      merged.first_name ||
      merged.practitioner_name ||
      merged.staff_name ||
      merged.customer_name ||
      (escapeForHtml ? 'Valued User' : 'Valued User');
  }
  if (!merged.admin_name && (merged.recipient_name || merged.facility_name)) {
    merged.admin_name = merged.recipient_name || merged.facility_name;
  }
  if (!merged.first_name && merged.recipient_name) {
    merged.first_name = merged.recipient_name;
  }
  if (!merged.booking_ref && (merged.ticket_ref || merged.order_ref || merged.order_id)) {
    merged.booking_ref = merged.ticket_ref || merged.order_ref || merged.order_id;
  }
  if (!merged.ticket_ref && (merged.booking_ref || merged.order_ref || merged.order_id)) {
    merged.ticket_ref = merged.booking_ref || merged.order_ref || merged.order_id;
  }
  if (!merged.order_id && (merged.order_ref || merged.ticket_ref)) {
    merged.order_id = merged.order_ref || merged.ticket_ref;
  }
  if (!merged.scheduled_time && (merged.schedule_label || merged.service_name)) {
    merged.scheduled_time = merged.schedule_label || merged.service_name;
  }
  if (!merged.patient_first_name && merged.patient_label) {
    merged.patient_first_name = merged.patient_label;
  }
  if (!merged.elapsed_minutes && merged.minutes_waiting) {
    merged.elapsed_minutes = merged.minutes_waiting;
  }
  if (!merged.facility_name && merged.target_facility_id) {
    merged.facility_name = 'AfyaConnect Facility';
  }

  for (const key of required) {
    if (!merged[key]) {
      throw new Error(`Missing required template variable "${key}"`);
    }
  }
  return merged;
}

export function renderEmailTemplate(
  eventKey: string,
  payload: Record<string, unknown>,
  options?: { unsubscribeUrl?: string }
): RenderedEmailResult {
  const spec = EMAIL_EVENTS_MAP.get(eventKey);
  if (!spec) {
    throw new Error(`Unknown email notification template "${eventKey}"`);
  }
  const cfg = getNotificationConfig();
  const vars = resolveAndEscapeVars(spec.required_vars, payload, true);
  const rawVars = resolveAndEscapeVars(spec.required_vars, payload, false);
  const theme = PROFILE_THEMES[spec.profile_type];

  const subject = spec.subject(rawVars).replace(/[\r\n\0]+/g, ' ').trim();
  const headline = spec.headline(vars);
  const bodyHtml = spec.bodyHtml(vars);

  const ctaUrlRaw = spec.ctaUrlKey ? rawVars[spec.ctaUrlKey] || cfg.appBaseUrl : undefined;
  const safeHref = ctaUrlRaw && /^https?:\/\//i.test(ctaUrlRaw) ? escapeHtml(ctaUrlRaw) : escapeHtml(cfg.appBaseUrl);

  const privacyUrl = `${cfg.appBaseUrl}/privacy-policy`;
  const termsUrl = `${cfg.appBaseUrl}/terms-of-service`;
  const refundUrl = `${cfg.appBaseUrl}/return-refund-policy`;

  const logoMarkup =
    cfg.logoUrl && /^https?:\/\//i.test(cfg.logoUrl)
      ? `<img src="${escapeHtml(cfg.logoUrl)}" alt="AfyaConnect" style="height:28px;width:auto;vertical-align:middle;margin-right:10px;border-radius:4px;" />`
      : '';

  const marketingUnsubscribeBlock =
    spec.category === 'marketing' && options?.unsubscribeUrl
      ? `<p style="margin:10px 0 0;font-size:12px;color:#64748b;">Don't want optional updates? <a href="${escapeHtml(
          options.unsubscribeUrl
        )}" style="color:${theme.primary};text-decoration:underline;">Unsubscribe in one click</a>.</p>`
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background-color:${theme.primary};height:6px;line-height:6px;font-size:6px;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:20px 28px;border-bottom:1px solid #e2e8f0;background-color:#ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size:18px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;">
                    ${logoMarkup}AfyaConnect <span style="font-weight:500;color:#64748b;font-size:13px;">| Klinik Telehealth</span>
                  </td>
                  <td align="right" style="font-size:11px;font-weight:700;color:${theme.badgeText};background-color:${theme.softBg};padding:4px 10px;border-radius:6px;">
                    ${theme.label}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 20px;">
              <h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#0f172a;font-weight:700;">${headline}</h1>
              <div style="font-size:14px;line-height:1.6;color:#334155;">
                ${bodyHtml}
              </div>
              ${
                spec.ctaLabel
                  ? `<div style="margin:24px 0 12px;">
                <a href="${safeHref}" style="display:inline-block;background-color:${theme.primary};color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:8px;">${escapeHtml(
                      spec.ctaLabel
                    )}</a>
              </div>`
                  : ''
              }
              ${
                spec.secondaryNote
                  ? `<p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#64748b;">${escapeHtml(
                      spec.secondaryNote
                    )}</p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">
              <p style="margin:0 0 4px;font-weight:700;color:#0f172a;">AfyaConnect | Klinik Telehealth</p>
              <p style="margin:0 0 4px;color:#475569;">Operated by Klinik Telehealth Ltd.</p>
              <p style="margin:0 0 6px;color:#475569;">
                Website: <a href="${escapeHtml(cfg.appBaseUrl)}" style="color:#0f172a;text-decoration:underline;">${escapeHtml(cfg.appBaseUrl)}</a>
                &nbsp;·&nbsp;
                Support: <a href="mailto:${escapeHtml(cfg.mailReplyTo)}" style="color:#0f172a;text-decoration:underline;">${escapeHtml(cfg.mailReplyTo)}</a>
              </p>
              <p style="margin:0 0 8px;color:#475569;">
                This is an automated notification from AfyaConnect. Replies are directed to our support team at <a href="mailto:${escapeHtml(cfg.mailReplyTo)}" style="color:#0f172a;text-decoration:underline;">${escapeHtml(cfg.mailReplyTo)}</a>.
              </p>
              <p style="margin:0 0 8px;">
                <a href="${escapeHtml(privacyUrl)}" style="color:#475569;text-decoration:underline;">Privacy Policy</a>
                &nbsp;·&nbsp;
                <a href="${escapeHtml(termsUrl)}" style="color:#475569;text-decoration:underline;">Terms of Service</a>
                &nbsp;·&nbsp;
                <a href="${escapeHtml(refundUrl)}" style="color:#475569;text-decoration:underline;">Return &amp; Refund Policy</a>
              </p>
              <p style="margin:0;">&copy; 2026 Klinik Telehealth Ltd. All rights reserved.</p>
              ${marketingUnsubscribeBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const plainText = [
    'AfyaConnect | Klinik Telehealth',
    'Operated by Klinik Telehealth Ltd.',
    subject,
    '',
    spec.secondaryNote || '',
    ctaUrlRaw ? `Open: ${ctaUrlRaw}` : '',
    '',
    `Website: ${cfg.appBaseUrl}`,
    `Support: ${cfg.mailReplyTo}`,
    `This is an automated notification from AfyaConnect. Replies are directed to our support team at ${cfg.mailReplyTo}.`,
    `Privacy Policy: ${privacyUrl}`,
    `Terms of Service: ${termsUrl}`,
    `Return & Refund Policy: ${refundUrl}`,
    '© 2026 Klinik Telehealth Ltd. All rights reserved.',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    subject,
    html,
    text: plainText,
    from: `${cfg.mailFromName} <${cfg.mailFromAddress}>`,
    replyTo: cfg.mailReplyTo,
    accentColor: theme.primary,
    secondaryColor: theme.secondary,
  };
}

export function renderSmsTemplate(
  eventKey: string,
  payload: Record<string, unknown>,
  customTemplateContent?: string
): RenderedSmsResult {
  const spec = SMS_SPECS_MAP.get(eventKey);
  if (!spec && !customTemplateContent) {
    throw new Error(`Unknown SMS notification template "${eventKey}"`);
  }
  const cfg = getNotificationConfig();
  const required = spec ? spec.required_vars : [];
  const vars = resolveAndEscapeVars(required, payload, false);

  let body: string;
  if (customTemplateContent && customTemplateContent.trim()) {
    body = customTemplateContent
      .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key) => {
        const val = vars[key] ?? payload?.[key];
        return val !== undefined && val !== null ? String(val).trim() : '';
      })
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    body = spec!.render(vars).trim();
  }

  if (!body.startsWith('AfyaConnect:')) {
    throw new Error(`SMS template "${eventKey}" failed validation: must begin with "AfyaConnect:"`);
  }
  if (EMOJI_REGEX.test(body)) {
    throw new Error(`SMS template "${eventKey}" failed validation: emojis are prohibited in SMS.`);
  }
  if (body.length > 160) {
    throw new Error(
      `SMS template "${eventKey}" exceeds 160 character limit (${body.length} chars) after variable rendering.`
    );
  }

  return {
    body,
    length: body.length,
    senderId: cfg.mobileSasaSenderId,
  };
}

export function renderWhatsAppTemplate(
  eventKey: string,
  payload: Record<string, unknown>
): RenderedWhatsAppResult {
  const spec = WHATSAPP_EVENTS_MAP.get(eventKey);
  if (!spec) {
    throw new Error(`Unknown WhatsApp notification template "${eventKey}"`);
  }
  const vars = resolveAndEscapeVars(spec.required_vars, payload, false);
  const bodyText = spec.bodyPreview(vars);
  const buttonUrl = vars[spec.buttonUrlKey] || getNotificationConfig().appBaseUrl;
  const paramValues = spec.required_vars
    .filter((k: string) => k !== spec.buttonUrlKey)
    .map((k: string) => ({ type: 'text', text: vars[k] }));

  const components: Array<Record<string, unknown>> = [
    {
      type: 'body',
      parameters: paramValues,
    },
    {
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: buttonUrl }],
    },
  ];

  return {
    templateName: spec.template_name,
    languageCode: 'en',
    bodyText,
    components,
  };
}

export function getAllCatalogCounts(): { email: number; sms: number; whatsapp: number } {
  return {
    email: EMAIL_SPECS.length,
    sms: SMS_SPECS.length,
    whatsapp: WHATSAPP_SPECS.length,
  };
}

const SMS_SPECS_MAP = SMS_EVENTS_MAP;
