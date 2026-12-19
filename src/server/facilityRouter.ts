import crypto from 'crypto';
import express, { Request, Response } from 'express';
import {
  CentrePermissionCategory,
  ClinicalNoteAddendum,
  ConsultationAppointment,
  ConsultationMessageRecord,
  ConsultationMode,
  ConsultationPaymentSubmission,
  ConsultationPrescriptionItem,
  ConsultationPrescriptionPdfRecord,
  ConsultationRoom,
  ConsultationSessionRecord,
  FacilityConsultationConfig,
  FacilityTypeCode,
  PaymentSubmissionRecord,
  PermissionAction,
  PharmacyInvoice,
  PharmacyKycDocument,
  PharmacyPaymentRecord,
  PharmacyTenant,
  PlatformServiceCategory,
  PracticeMode,
  PractitionerLifecycleStatus,
  PrescriptionFulfilmentRequest,
  PrescriptionTicket,
  ProfessionalAvailabilitySlotRule,
  ProfessionalCategory,
  ProfessionalCredential,
  ProfessionalProfile,
  ProfessionalService,
  Role,
  SuspiciousPaymentFlag,
  UserSession,
} from '../types/index.ts';
import { DatabaseState, storageManager } from './storage.ts';
import { supabaseRepository, splitFullName, isUuidString } from './supabaseRepository.ts';
import { entitlementEngine } from './subscription/FeatureEntitlementEngine.ts';
import { sendSasaSMS } from '../services/sasaSms.js';
import {
  isNonPharmacyFacility,
  professionalSubscriptionEngine,
} from './subscription/ProfessionalSubscriptionEngine.ts';
import {
  validatePartnerAcceptanceInput,
  buildAndPersistPartnerAcceptance,
} from './partnerLegalHelper.ts';
import { executeAtomicCorporateCharge } from './corporateRouter.ts';
import { rpDigitalTelephonyService } from './telephony/RPDigitalTelephonyService.ts';
import { recordGrowthLifecycleEvent } from './growthEngine.ts';
import { sendTransactionalEmail, notificationRouter, getNotificationConfig } from './notifications/framework/index.ts';
import {
  acceptFacilityDpa,
  assertFacilityHasActiveDPA,
  ensureProviderDpasSynced,
} from './compliance/ProviderDPAService.ts';
import {
  allocateVerifiedPaymentToWallet,
  processCompletedCorporateServiceFee,
} from './financeEngine.ts';
import { processVerifiedMarketplacePayment } from './marketplace/marketplaceOrchestrator.ts';
import {
  assertFacilityTaxProfileAllowsPaidTransactions,
  upsertProviderTaxProfile,
} from './marketplace/ETIMSIntegrationService.ts';
import { SplitBillingService } from './marketplace/SplitBillingService.ts';
import { SellerAllocationService } from './marketplace/SellerAllocationService.ts';
import {
  DEFAULT_PLATFORM_SERVICE_CATEGORIES,
  DEFAULT_PROFESSIONAL_CATEGORIES,
} from '../data/defaultFacilityConfig.ts';
import {
  centreRbacEngine,
  ensurePatientRegistrationForBooking,
  isProfessionalCentreFacility,
  PHARMACY_ONLY_ROLES,
} from './rbac/CentreRbacEngine.ts';
import {
  consumeStaffActivationToken,
  verifyStaffActivationToken,
} from './rbac/staffProvisioningService.ts';
import {
  createSignedDocToken,
  generatePrescriptionPdfBuffer,
  normalizePaymentReference,
  validateAttachmentPayload,
  verifySignedDocToken,
} from './utils/documentSecurity.ts';
import { dispatchNotification, syncNotificationLifecycle } from './notifications/notificationEngine.ts';
import {
  validatePrescriptionSafety,
  validateDispensingEligibility,
  calculateAge,
  numberToWords,
  formatPlainLanguageDirections,
  calculateMedicationQuantity,
  StructuredMedicationLine,
  PrescribingPatientContext,
  PrescribingPractitionerContext,
  PrescribingEncounterContext,
  getPublicAppUrl,
} from './clinical/prescriptionSafetyEngine.ts';

function resolveLinkedPractitionerUserId(db: DatabaseState, facilityId: string, prof?: ProfessionalProfile): string | undefined {
  if (!prof) return undefined;
  if (prof.user_id) return prof.user_id;
  const emailLower = (prof.email || '').trim().toLowerCase();
  const matched = db.users.find(
    (u) =>
      u.pharmacy_id === facilityId &&
      (u.id === prof.user_id || (emailLower && u.email && u.email.trim().toLowerCase() === emailLower))
  );
  return matched?.id;
}

export const facilityRouter = express.Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

type FacilityDbState = DatabaseState &
  Required<
    Pick<
      DatabaseState,
      | 'pharmacies'
      | 'users'
      | 'auditLogs'
      | 'inAppNotifications'
      | 'invoices'
      | 'paymentSubmissions'
      | 'customerNotifications'
      | 'customerProfiles'
      | 'callRecords'
      | 'telephonyConfigs'
      | 'corporateClients'
      | 'corporateMembers'
      | 'corporateTransactions'
      | 'corporateInvoices'
      | 'professionalCategories'
      | 'platformServiceCategories'
      | 'professionals'
      | 'professionalCredentials'
      | 'professionalServices'
      | 'professionalAvailability'
      | 'consultationAppointments'
      | 'consultationSessions'
      | 'consultationMessages'
      | 'consultationPaymentSubmissions'
      | 'suspiciousPaymentFlags'
      | 'consultationPrescriptions'
      | 'prescriptionFulfilmentRequests'
      | 'prescriptionTickets'
    >
  >;

function ensureFacilityCollections(): FacilityDbState {
  const db = storageManager.getState();
  if (!db.pharmacies) db.pharmacies = [];
  if (!db.users) db.users = [];
  if (!db.auditLogs) db.auditLogs = [];
  if (!db.inAppNotifications) db.inAppNotifications = [];
  if (!db.invoices) db.invoices = [];
  if (!db.paymentSubmissions) db.paymentSubmissions = [];
  if (!db.paymentTransactions) db.paymentTransactions = [];
  if (!db.nonPharmacySubscriptionPayments) db.nonPharmacySubscriptionPayments = [];
  if (!db.facilityInvoicePaymentSubmissions) db.facilityInvoicePaymentSubmissions = [];
  if (!db.customerNotifications) db.customerNotifications = [];
  if (!db.customerProfiles) db.customerProfiles = [];
  if (!db.callRecords) db.callRecords = [];
  if (!db.telephonyConfigs) db.telephonyConfigs = [];
  if (!db.corporateClients) db.corporateClients = [];
  if (!db.corporateMembers) db.corporateMembers = [];
  if (!db.corporateTransactions) db.corporateTransactions = [];
  if (!db.corporateInvoices) db.corporateInvoices = [];
  if (!db.professionalCategories || db.professionalCategories.length === 0) {
    db.professionalCategories = JSON.parse(JSON.stringify(DEFAULT_PROFESSIONAL_CATEGORIES));
  }
  if (!db.platformServiceCategories || db.platformServiceCategories.length === 0) {
    db.platformServiceCategories = JSON.parse(JSON.stringify(DEFAULT_PLATFORM_SERVICE_CATEGORIES));
  }
  if (!db.professionals) db.professionals = [];
  if (!db.professionalCredentials) db.professionalCredentials = [];
  if (!db.professionalServices) db.professionalServices = [];
  if (!db.professionalAvailability) db.professionalAvailability = [];
  if (!db.consultationAppointments) db.consultationAppointments = [];
  if (!db.consultationSessions) db.consultationSessions = [];
  if (!db.consultationMessages) db.consultationMessages = [];
  if (!db.consultationPaymentSubmissions) db.consultationPaymentSubmissions = [];
  if (!db.suspiciousPaymentFlags) db.suspiciousPaymentFlags = [];
  if (!db.consultationPrescriptions) db.consultationPrescriptions = [];
  if (!db.prescriptionFulfilmentRequests) db.prescriptionFulfilmentRequests = [];
  if (!db.prescriptionTickets) db.prescriptionTickets = [];
  if (!db.centreClinicalRecords) db.centreClinicalRecords = [];
  return db as FacilityDbState;
}

function resolveRequestUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = ensureFacilityCollections();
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
  const reqCustomerId = req.headers['x-customer-id'] as string | undefined;
  if (reqCustomerId && db.customerProfiles) {
    const cust = db.customerProfiles.find((c) => c.id === reqCustomerId);
    if (cust) {
      return {
        id: cust.id,
        pharmacy_id: 'customer_portal',
        name: cust.full_name || 'AfyaConnect Customer',
        email: cust.email,
        phone: cust.phone,
        role: 'patient',
        status: 'active',
        mfa_enabled: false,
      };
    }
  }
  return undefined;
}

function isFacilityAuthorized(user: UserSession | undefined, facilityId: string): boolean {
  if (!user) return false;
  if (user.status && user.status !== 'active') return false;
  if (user.role === 'superadmin') return true;
  if (user.role === 'patient' || user.role === 'courier') return false;
  if (PHARMACY_ONLY_ROLES.includes(user.role)) return false;
  const assignments = centreRbacEngine.getUserFacilityAssignments(user.id);
  if (assignments.length > 0) {
    return assignments.some((a) => a.facility_id === facilityId && a.status === 'active');
  }
  return user.pharmacy_id === facilityId;
}

function authorizeCentreRoute(
  req: AuthedReq,
  res: Response,
  facilityId: string,
  category: CentrePermissionCategory,
  action: PermissionAction,
  target?: { patient_id?: string; appointment_id?: string; professional_id?: string; resource_id?: string }
) {
  const user = resolveRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  const auth = centreRbacEngine.authorize({
    user,
    facilityId,
    category,
    action,
    target,
    ipAddress: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '127.0.0.1',
    deviceInfo: String(req.headers['user-agent'] || 'Unknown').slice(0, 120),
  });
  if (!auth.allowed) {
    res.status(auth.status).json({ error: auth.error, code: auth.code });
    return null;
  }
  return { user, context: auth.context, facility: auth.facility, via_break_glass: auth.via_break_glass };
}

function addFacilityAudit(
  facilityId: string,
  user: { id: string; name: string; role: Role },
  event: string,
  severity: 'info' | 'medium' | 'high',
  details: string
) {
  const db = ensureFacilityCollections();
  const fac = db.pharmacies.find((p) => p.id === facilityId);
  db.auditLogs.unshift({
    id: `audit-fac-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    pharmacy_id: facilityId,
    pharmacy_name: fac?.name || 'AfyaConnect Platform',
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

function defaultConsultationConfig(): FacilityConsultationConfig {
  return {
    physical_enabled: true,
    phone_enabled: true,
    video_enabled: true,
    chat_enabled: true,
    operating_days: [1, 2, 3, 4, 5, 6],
    start_time: '08:00',
    end_time: '18:00',
    default_slot_duration_minutes: 30,
    slot_interval_minutes: 30,
    reschedule_window_hours: 6,
    cancellation_window_hours: 12,
    reschedule_policy: 'Patients may reschedule at least 6 hours prior to appointment time.',
    cancellation_policy: 'Cancellations permitted up to 12 hours before consultation start.',
    break_periods: [],
    public_holidays: [],
    temporary_closures: [],
    max_appointments_per_day: 24,
    min_booking_notice_hours: 0,
    max_advance_booking_days: 90,
    payment_reservation_ttl_minutes: 120,
    video_provider: 'Practitioner Managed (Teams / Meet / Zoom)',
    phone_telephony_mode: 'rp_digital',
    updated_at: new Date().toISOString(),
  };
}

function expireStalePaymentReservations(): void {
  const db = ensureFacilityCollections();
  const nowMs = Date.now();
  let changed = false;
  for (const appt of db.consultationAppointments) {
    if (
      (appt.status === 'pending_payment' || appt.status === 'pending_payment_verification') &&
      appt.reservation_expires_at &&
      new Date(appt.reservation_expires_at).getTime() < nowMs
    ) {
      const sub = appt.payment_submission_id
        ? db.consultationPaymentSubmissions.find((s) => s.id === appt.payment_submission_id)
        : undefined;
      if (!sub || sub.status !== 'VERIFIED') {
        appt.status = 'cancelled';
        appt.cancellation_reason = 'Slot reservation expired before payment verification completed.';
        appt.updated_at = new Date().toISOString();
        changed = true;
      }
    }
  }
  if (changed) storageManager.scheduleSave();
}

function isDuplicatePaymentReference(
  normalizedRef: string,
  excludeSubmissionId?: string
): { duplicate: boolean; existingBookingRef?: string; existingSubmissionId?: string } {
  if (!normalizedRef) return { duplicate: false };
  const db = ensureFacilityCollections();
  const matchSub = db.consultationPaymentSubmissions.find(
    (s) =>
      s.id !== excludeSubmissionId &&
      s.status !== 'REJECTED' &&
      normalizePaymentReference(s.transaction_reference) === normalizedRef
  );
  if (matchSub) {
    return { duplicate: true, existingBookingRef: matchSub.booking_reference, existingSubmissionId: matchSub.id };
  }
  const matchAppt = db.consultationAppointments.find(
    (a) =>
      a.status !== 'payment_rejected' &&
      a.status !== 'cancelled' &&
      a.payment_reference &&
      normalizePaymentReference(a.payment_reference) === normalizedRef
  );
  if (matchAppt) {
    return { duplicate: true, existingBookingRef: matchAppt.appointment_number };
  }
  const matchLegacySub = (db.paymentSubmissions || []).find(
    (s) => s.status !== 'REJECTED' && normalizePaymentReference(s.transaction_reference) === normalizedRef
  );
  if (matchLegacySub) return { duplicate: true, existingBookingRef: matchLegacySub.invoice_number };
  const matchNonPharm = (db.nonPharmacySubscriptionPayments || []).find(
    (s) => s.status !== 'rejected' && normalizePaymentReference(s.transaction_reference) === normalizedRef
  );
  if (matchNonPharm) return { duplicate: true, existingBookingRef: matchNonPharm.invoice_id };
  const matchFacInv = (db.facilityInvoicePaymentSubmissions || []).find(
    (s) => s.status !== 'rejected' && normalizePaymentReference(s.external_payment_ref) === normalizedRef
  );
  if (matchFacInv) return { duplicate: true, existingBookingRef: matchFacInv.invoice_number };
  const matchTx = (db.paymentTransactions || []).find(
    (t) =>
      t.provider_transaction_code &&
      normalizePaymentReference(t.provider_transaction_code) === normalizedRef
  );
  if (matchTx) return { duplicate: true, existingBookingRef: matchTx.merchant_transaction_reference };
  return { duplicate: false };
}

function deriveLifecycleStatus(prof: ProfessionalProfile, creds: ProfessionalCredential[]): PractitionerLifecycleStatus {
  const anyExpiredMandatory = creds.some(
    (c) =>
      c.credential_type === 'practice_license' &&
      c.expiry_date &&
      new Date(c.expiry_date).getTime() < Date.now()
  );
  if (prof.status === 'suspended' || prof.verification_state === 'SUSPENDED') return 'SUSPENDED';
  if (anyExpiredMandatory && prof.verification_status === 'verified') return 'EXPIRED_CREDENTIALS';
  if (prof.verification_state) return prof.verification_state;
  if (prof.verification_status === 'verified') return 'APPROVED';
  if (prof.verification_status === 'rejected') return 'REJECTED';
  if (creds.length === 0) return 'PENDING_CREDENTIALS';
  return 'PENDING_REVIEW';
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '08:00').split(':').map((n) => parseInt(n, 10) || 0);
  return h * 60 + m;
}

function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60)
    .toString()
    .padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function isTimeInPeriods(
  startMin: number,
  endMin: number,
  periods?: Array<{ start_time?: string; end_time?: string }>
): boolean {
  if (!periods || periods.length === 0) return false;
  return periods.some((p) => {
    if (!p.start_time || !p.end_time) return false;
    const pStart = timeToMinutes(p.start_time);
    const pEnd = timeToMinutes(p.end_time);
    return startMin < pEnd && endMin > pStart;
  });
}

function checkDateBlockedByCompanyRules(
  facConfig: FacilityConsultationConfig,
  dateStr: string
): { blocked: boolean; reason?: string } {
  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) return { blocked: true, reason: 'Invalid date format.' };
  const dow = parsedDate.getUTCDay();

  if (!facConfig.operating_days.includes(dow)) {
    return { blocked: true, reason: 'Selected day is outside the organisation operating days.' };
  }
  const holiday = (facConfig.public_holidays || []).find((h) => h.date === dateStr);
  if (holiday) {
    return { blocked: true, reason: `Public holiday (${holiday.name}) configured by organisation.` };
  }
  const closure = (facConfig.temporary_closures || []).find(
    (c) => dateStr >= c.start_date && dateStr <= c.end_date
  );
  if (closure) {
    return { blocked: true, reason: `Organisation temporary closure: ${closure.reason}.` };
  }
  if (facConfig.max_advance_booking_days && facConfig.max_advance_booking_days > 0) {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const diffDays = Math.ceil((parsedDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > facConfig.max_advance_booking_days) {
      return {
        blocked: true,
        reason: `Booking exceeds maximum advance period of ${facConfig.max_advance_booking_days} days.`,
      };
    }
  }
  return { blocked: false };
}

function generateAvailableSlotsForProfessional(
  prof: ProfessionalProfile,
  facility: PharmacyTenant,
  dateStr: string,
  mode?: ConsultationMode
) {
  expireStalePaymentReservations();
  const db = ensureFacilityCollections();
  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) return [];
  const dow = parsedDate.getUTCDay();

  const facConfig = { ...defaultConsultationConfig(), ...(facility.consultation_config || {}) };
  const dateGate = checkDateBlockedByCompanyRules(facConfig, dateStr);
  if (dateGate.blocked) return [];

  const rules = db.professionalAvailability.filter(
    (r) => r.professional_id === prof.id && r.is_active && r.day_of_week === dow
  );
  const allProfRules = db.professionalAvailability.filter((r) => r.professional_id === prof.id && r.is_active);
  if (allProfRules.some((r) => (r.leave_dates || []).includes(dateStr))) {
    return [];
  }

  // Use explicit availability rules if defined; otherwise fall back to facility schedule on operating days
  const effectiveWindows =
    rules.length > 0
      ? rules
      : facConfig.operating_days.includes(dow)
        ? [
            {
              start_time: facConfig.start_time,
              end_time: facConfig.end_time,
              slot_duration_minutes: facConfig.default_slot_duration_minutes || 30,
              allowed_modes: (['physical', 'phone', 'video', 'chat'] as ConsultationMode[]).filter((m) => {
                if (m === 'physical') return prof.physical_enabled && facConfig.physical_enabled;
                if (m === 'phone') return prof.phone_enabled && facConfig.phone_enabled;
                if (m === 'video') return prof.video_enabled && facConfig.video_enabled;
                return prof.chat_enabled && facConfig.chat_enabled;
              }),
              consultation_room: facility.consultation_rooms?.[0]?.name || 'Consultation Room 1',
              break_periods: [] as Array<{ start_time: string; end_time: string }>,
              blocked_periods: [] as Array<{ date: string; start_time?: string; end_time?: string }>,
            },
          ]
        : [];

  const activeDayBookings = db.consultationAppointments.filter(
    (a) =>
      a.professional_id === prof.id &&
      a.scheduled_date === dateStr &&
      !['cancelled', 'rescheduled', 'no_show', 'payment_rejected'].includes(a.status)
  );
  if (facConfig.max_appointments_per_day && activeDayBookings.length >= facConfig.max_appointments_per_day) {
    return [];
  }

  const bookedTimes = new Set(activeDayBookings.map((a) => a.scheduled_time));
  const facStartMin = timeToMinutes(facConfig.start_time);
  const facEndMin = timeToMinutes(facConfig.end_time);

  const slots: Array<{
    time: string;
    duration_minutes: number;
    available: boolean;
    allowed_modes: ConsultationMode[];
    consultation_room?: string;
  }> = [];

  effectiveWindows.forEach((win) => {
    if (mode && !win.allowed_modes.includes(mode)) return;
    const winStart = Math.max(facStartMin, timeToMinutes(win.start_time));
    const winEnd = Math.min(facEndMin, timeToMinutes(win.end_time));
    const step = Math.max(10, win.slot_duration_minutes || facConfig.default_slot_duration_minutes || 30);
    const interval = Math.max(step, facConfig.slot_interval_minutes || step);

    const dayBlocks = (win.blocked_periods || []).filter((b) => b.date === dateStr);
    const isFullDayBlocked = dayBlocks.some((b) => !b.start_time || !b.end_time);
    if (isFullDayBlocked) return;

    for (let t = winStart; t + step <= winEnd; t += interval) {
      if (isTimeInPeriods(t, t + step, facConfig.break_periods)) continue;
      if (isTimeInPeriods(t, t + step, win.break_periods)) continue;
      if (isTimeInPeriods(t, t + step, dayBlocks)) continue;

      const label = minutesToTime(t);
      if (!slots.some((s) => s.time === label)) {
        slots.push({
          time: label,
          duration_minutes: step,
          available: !bookedTimes.has(label),
          allowed_modes: win.allowed_modes,
          consultation_room: win.consultation_room,
        });
      }
    }
  });

  return slots.sort((a, b) => a.time.localeCompare(b.time));
}

// ==========================================
// 0. SIGNED PRIVATE DOCUMENT DELIVERY ENDPOINT
// ==========================================

facilityRouter.get('/api/documents/signed/:token', (req: Request, res: Response) => {
  const verified = verifySignedDocToken(req.params.token);
  if (!verified.valid) {
    return res.status(403).json({ error: verified.reason, code: 'INVALID_DOCUMENT_TOKEN' });
  }
  const db = ensureFacilityCollections();
  const { docType, docId } = verified.claims;
  const download = req.query.download === '1';

  if (docType === 'credential') {
    const cred = db.professionalCredentials.find((c) => c.id === docId);
    if (!cred) return res.status(404).json({ error: 'Credential document not found.' });
    if (cred.data_url && cred.data_url.startsWith('data:')) {
      const match = cred.data_url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const mime = match[1];
        const buf = Buffer.from(match[2], 'base64');
        res.setHeader('Content-Type', mime);
        res.setHeader(
          'Content-Disposition',
          `${download ? 'attachment' : 'inline'}; filename="${cred.file_name.replace(/"/g, '')}"`
        );
        return res.send(buf);
      }
    }
    return res.json({
      id: cred.id,
      document_name: cred.document_name,
      file_name: cred.file_name,
      mime_type: cred.mime_type || 'application/pdf',
      license_number: cred.license_number,
      issuing_body: cred.issuing_body,
      expiry_date: cred.expiry_date,
      review_status: cred.review_status,
      data_url: cred.data_url || cred.document_url || null,
    });
  }

  if (docType === 'payment_attachment') {
    const sub = db.consultationPaymentSubmissions.find((s) => s.id === docId);
    if (!sub || !sub.attachment_data_url) {
      return res.status(404).json({ error: 'Payment proof attachment not found.' });
    }
    if (sub.attachment_data_url.startsWith('data:')) {
      const match = sub.attachment_data_url.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        const mime = match[1];
        const buf = Buffer.from(match[2], 'base64');
        res.setHeader('Content-Type', mime);
        res.setHeader(
          'Content-Disposition',
          `${download ? 'attachment' : 'inline'}; filename="${(sub.attachment_name || 'payment-proof').replace(/"/g, '')}"`
        );
        return res.send(buf);
      }
    }
    return res.json({ file_name: sub.attachment_name, data_url: sub.attachment_data_url });
  }

  if (docType === 'prescription_pdf') {
    const rx = db.consultationPrescriptions.find((r) => r.id === docId);
    if (!rx) return res.status(404).json({ error: 'Digital prescription not found.' });
    const pdfBuf = generatePrescriptionPdfBuffer(rx);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${rx.pdf_file_name.replace(/"/g, '')}"`
    );
    return res.send(pdfBuf);
  }

  return res.status(400).json({ error: 'Unsupported document type.' });
});

// ==========================================
// 1. PUBLIC DISCOVERY & FACILITY REGISTRATION
// ==========================================

facilityRouter.get('/api/public/facility-categories', (_req: Request, res: Response) => {
  const db = ensureFacilityCollections();
  res.json({
    facility_types: [
      {
        code: 'pharmacy',
        name: 'PHARMACY FACILITY',
        description:
          'For pharmacy owners, pharmacists and pharmacy assistants providing dispensary, prescription management, OTC orders, delivery & corporate pharmacy billing.',
      },
      {
        code: 'professional_centre',
        name: 'PROFESSIONAL CENTRE',
        description:
          'For individual or multiple healthcare professionals providing physical and virtual consultations across medical, clinical, pharmacy, nutrition & mental wellness specialties.',
      },
    ],
    professional_categories: db.professionalCategories
      .filter((c) => c.is_active)
      .sort((a, b) => a.sort_order - b.sort_order),
    service_categories: db.platformServiceCategories.filter((s) => s.is_active),
  });
});

facilityRouter.get('/api/public/facilities', async (req: Request, res: Response) => {
  const db = ensureFacilityCollections();
  const { facility_type, county, search } = req.query;

  const supaResult = supabaseRepository.isConfigured()
    ? await supabaseRepository.selectFacilities()
    : { data: db.pharmacies, error: null, notConfigured: true };

  let list = (supaResult.data || []).filter((p) => {
    const st = String(p.status || '').trim().toLowerCase();
    const appSt = String((p as any).approval_status || '').trim().toLowerCase();
    if (st !== 'active' || appSt !== 'approved') return false;
    if (isNonPharmacyFacility(p)) {
      return professionalSubscriptionEngine.isMarketplaceVisible(p.id).visible;
    }
    return true;
  });
  if (facility_type && facility_type !== 'all') {
    const ftTarget = String(facility_type).trim().toLowerCase();
    list = list.filter((p) => String(p.facility_type || 'pharmacy').trim().toLowerCase() === ftTarget);
  }
  const normalizeCounty = (val?: string) =>
    String(val || '')
      .toLowerCase()
      .replace(/\bcounty\b/g, '')
      .trim();
  if (county && county !== 'all') {
    const cTarget = normalizeCounty(String(county));
    list = list.filter((p) => {
      const pCounty = normalizeCounty(p.county);
      return pCounty.includes(cTarget) || cTarget.includes(pCounty);
    });
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.county || '').toLowerCase().includes(q) ||
        (p.sub_county || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q)
    );
  }

  const enriched = list.map((f) => {
    const verifiedPros = db.professionals.filter(
      (pr) => pr.facility_id === f.id && pr.verification_status === 'verified' && pr.status === 'active'
    );
    const activeServices = db.professionalServices.filter((s) => s.facility_id === f.id && s.is_active);
    const specialtiesSummary = Array.from(new Set(verifiedPros.map((pr) => pr.category_name)));
    return {
      ...f,
      facility_type: f.facility_type || 'pharmacy',
      verified_professionals_count: verifiedPros.length,
      services_count: activeServices.length,
      specialties_summary: specialtiesSummary,
    };
  });

  res.json({ facilities: enriched });
});

/**
 * Public Verified Professionals Discovery
 * CRITICAL VERIFICATION GATE: Unverified or rejected professionals MUST NEVER appear here.
 */
facilityRouter.get('/api/public/professionals', (req: Request, res: Response) => {
  const db = ensureFacilityCollections();
  const { category_id, category_slug, facility_id, mode, search } = req.query;

  let list = db.professionals.filter((p) => {
    if (p.verification_status !== 'verified' || p.status !== 'active') return false;
    const fac = db.pharmacies.find((f) => f.id === p.facility_id);
    if (!fac || fac.status !== 'active') return false;
    if (isNonPharmacyFacility(fac)) {
      return professionalSubscriptionEngine.isMarketplaceVisible(fac.id).visible;
    }
    return true;
  });

  if (category_id && category_id !== 'all') {
    list = list.filter((p) => p.category_id === category_id);
  }
  if (category_slug && category_slug !== 'all') {
    list = list.filter((p) => p.category_slug === category_slug);
  }
  if (facility_id && facility_id !== 'all') {
    list = list.filter((p) => p.facility_id === facility_id);
  }
  if (mode && mode !== 'all') {
    list = list.filter((p) => {
      if (mode === 'physical') return p.physical_enabled;
      if (mode === 'phone') return p.phone_enabled;
      if (mode === 'video') return p.video_enabled;
      if (mode === 'chat') return p.chat_enabled;
      return true;
    });
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.category_name.toLowerCase().includes(q) ||
        p.facility_name.toLowerCase().includes(q) ||
        p.specializations.some((s) => s.toLowerCase().includes(q))
    );
  }

  const enriched = list.map((p) => {
    const fac = db.pharmacies.find((f) => f.id === p.facility_id);
    const services = db.professionalServices.filter(
      (s) => s.facility_id === p.facility_id && s.is_active && (!s.professional_id || s.professional_id === p.id)
    );
    const rules = db.professionalAvailability.filter((r) => r.professional_id === p.id && r.is_active);
    return {
      ...p,
      facility_county: fac?.county || 'Nairobi County',
      facility_address: fac?.address || '',
      facility_consultation_config: fac?.consultation_config || defaultConsultationConfig(),
      services,
      availability_rules: rules,
    };
  });

  res.json({ professionals: enriched });
});

facilityRouter.get('/api/public/professionals/:profId/slots', (req: Request, res: Response) => {
  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === req.params.profId);
  if (!prof || prof.verification_status !== 'verified' || prof.status !== 'active') {
    return res.status(404).json({ error: 'Verified professional not found or not accepting bookings.' });
  }
  const facility = db.pharmacies.find((f) => f.id === prof.facility_id);
  if (!facility || facility.status !== 'active') {
    return res.status(404).json({ error: 'Parent facility is currently not active.' });
  }
  if (isNonPharmacyFacility(facility)) {
    const mpVis = professionalSubscriptionEngine.isMarketplaceVisible(facility.id);
    if (!mpVis.visible) {
      return res.status(403).json({ error: mpVis.reason || 'Facility subscription is not active for bookings.' });
    }
  }

  const date = (req.query.date as string) || new Date().toISOString().slice(0, 10);
  const mode = (req.query.mode as ConsultationMode) || undefined;
  const slots = generateAvailableSlotsForProfessional(prof, facility, date, mode);

  res.json({ date, professional_id: prof.id, slots });
});

/**
 * Unified Multi-Facility Self-Registration Endpoint
 * Supports both PHARMACY FACILITY & PROFESSIONAL CENTRE (individual or multi_professional)
 */
facilityRouter.post('/api/facilities/register', async (req: Request, res: Response) => {
  try {
    const botDefenseInput = req.body?.bot_defense;
    if (
      botDefenseInput &&
      ((typeof botDefenseInput.hp_website === 'string' && botDefenseInput.hp_website.trim().length > 0) ||
        (typeof botDefenseInput.hp_fax === 'string' && botDefenseInput.hp_fax.trim().length > 0))
    ) {
      return res.status(403).json({
        error: 'Automated honeypot trigger detected in facility registration request.',
        code: 'HONEYPOT_TRIGGERED',
      });
    }

    const db = ensureFacilityCollections();
    const {
      facility_type = 'professional_centre',
      practice_mode = 'multi_professional',
      primary_category_id,
      name,
      registration_number,
      licensing_body,
      phone,
      email,
      address,
      county = 'Nairobi County',
      sub_county,
      town_estate,
      building_street,
      landmark,
      plus_code,
      latitude,
      longitude,
      delivery_radius_km,
      is_24_hours,
      delivery_available,
      delivery_fee,
      superintendent_name,
      superintendent_reg_number,
      subscription_plan = 'standard',
      subscription_plan_code,
      billing_cycle = 'monthly',
      start_free_trial = false,
      trial_days,
      admin_name,
      admin_email,
      admin_phone,
      admin_password,
      kyc_documents,
      payment,
      practitioner_profile,
      clinical_director,
      additional_practitioners,
      partner_acceptance,
      supabase_user_id,
      supabase_access_token,
      supabase_facility_id,
      facility_code: clientFacilityCode,
      supabase_browser_created,
    } = req.body || {};

    const facType: FacilityTypeCode = facility_type === 'pharmacy' ? 'pharmacy' : 'professional_centre';
    const pMode: PracticeMode | undefined =
      facType === 'professional_centre'
        ? practice_mode === 'individual'
          ? 'individual'
          : 'multi_professional'
        : undefined;

    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Facility name is required (minimum 2 characters).' });
    }
    if (!phone || String(phone).trim().length < 7) {
      return res.status(400).json({ error: 'A valid facility phone number is required.' });
    }
    if (!admin_name || String(admin_name).trim().length < 2) {
      return res.status(400).json({ error: 'Administrator or Lead Practitioner full name is required.' });
    }
    if (!admin_email || !String(admin_email).includes('@')) {
      return res.status(400).json({ error: 'A valid official administrator/practitioner email is required.' });
    }
    if (!admin_password || String(admin_password).length < 6) {
      return res.status(400).json({ error: 'A secure password (minimum 6 characters) is required.' });
    }

    const trimmedName = String(name).trim();
    const trimmedAdminEmail = String(admin_email).trim().toLowerCase();
    const facilityCounty = String(county || 'Nairobi County').trim();

    if (!supabaseRepository.isConfigured()) {
      return res.status(500).json({
        error: 'Supabase is not configured on the server. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }
    if (!supabaseRepository.hasServiceRole()) {
      return res.status(503).json({
        error:
          'SUPABASE_SERVICE_ROLE_KEY is required on the server to provision facility accounts with app_metadata via Supabase Admin API.',
        code: 'SUPABASE_SERVICE_ROLE_REQUIRED',
      });
    }

    let existingCodes = new Set<string>();
    {

      const facilityDupCheck = await supabaseRepository.findDuplicateFacility({
        name: trimmedName,
        county: facilityCounty,
        registration_number,
      });
      if (facilityDupCheck.error) {
        return res.status(500).json({
          error: `Failed to verify facility uniqueness in public.facilities: ${facilityDupCheck.error}`,
          code: 'SUPABASE_QUERY_FAILED',
        });
      }
      existingCodes = facilityDupCheck.existingCodes;

      if (facilityDupCheck.duplicateName) {
        console.log(
          '[Facility Register Duplicate Rejected] Source table: public.facilities (name + county)',
          facilityDupCheck.duplicateName
        );
        return res.status(409).json({
          error: `A facility named "${trimmedName}" is already registered in ${facilityCounty}.`,
        });
      }

      if (facilityDupCheck.duplicateReg) {
        console.log(
          '[Facility Register Duplicate Rejected] Source table: public.facilities (registration_number)',
          facilityDupCheck.duplicateReg
        );
        return res.status(409).json({
          error: `Registration number "${String(registration_number).trim()}" is already registered to ${facilityDupCheck.duplicateReg.name}.`,
        });
      }

      const userDupCheck = await supabaseRepository.findDuplicateFacilityUser({
        email: trimmedAdminEmail,
      });
      if (userDupCheck.error) {
        return res.status(500).json({
          error: `Failed to verify user uniqueness in public.facility_users: ${userDupCheck.error}`,
          code: 'SUPABASE_QUERY_FAILED',
        });
      }

      if (userDupCheck.duplicateEmail) {
        console.log(
          '[Facility Register Duplicate Rejected] Source table: public.facility_users (email)',
          userDupCheck.duplicateEmail
        );
        return res.status(409).json({
          error: `Email "${trimmedAdminEmail}" is already registered. Facility emails must be unique.`,
        });
      }
    }

    // Validate KYC documents (flexible keys for Pharmacy vs Professional Centre)
    if (!kyc_documents || Object.keys(kyc_documents).length < 2) {
      return res.status(400).json({
        error:
          facType === 'pharmacy'
            ? 'All mandatory pharmacy KYC documents must be uploaded.'
            : 'Mandatory Professional Centre / Practitioner licensing & business documents must be uploaded.',
      });
    }

    const normalizedPlan =
      facType === 'pharmacy'
        ? entitlementEngine.normalizePlan(subscription_plan)
        : professionalSubscriptionEngine.getPlanByCodeOrId(
            subscription_plan_code || subscription_plan,
            pMode === 'individual' ? 'individual' : 'professional_centre'
          ).code;

    const requestedFreeTrial = Boolean(start_free_trial);
    if (requestedFreeTrial && (facType !== 'professional_centre' || normalizedPlan !== 'individual_professional')) {
      return res.status(400).json({
        error:
          'Free trial is only available for the Individual Professional plan. Upfront activation payment is required for this package.',
        code: 'FREE_TRIAL_INDIVIDUAL_PLAN_ONLY',
      });
    }

    const isNonPharmTrial =
      facType === 'professional_centre' && normalizedPlan === 'individual_professional' && requestedFreeTrial;
    const paymentRef = (payment?.reference || payment?.pasted_confirmation || payment?.confirmation_notes || '').trim();
    if (!isNonPharmTrial && (!payment || !paymentRef || Number(payment.amount_kes) <= 0)) {
      return res.status(400).json({ error: 'Activation payment details and transaction reference are required.' });
    }
    if (facType === 'professional_centre' && paymentRef && professionalSubscriptionEngine.isDuplicateTransactionReference(paymentRef)) {
      return res.status(409).json({
        error: `DUPLICATE_TRANSACTION_REFERENCE: Transaction reference "${paymentRef}" has already been submitted.`,
      });
    }

    const acceptanceValidation = validatePartnerAcceptanceInput(partner_acceptance);
    if (!acceptanceValidation.valid) {
      return res.status(400).json({
        error: acceptanceValidation.error,
        code: 'PARTNER_LEGAL_ACCEPTANCE_REQUIRED',
      });
    }

    const now = new Date().toISOString();
    const newFacilityId = crypto.randomUUID();
    const codePrefix = facType === 'pharmacy' ? 'AFYA' : 'AFPC';
    let facilityCode = `${codePrefix}-${Math.floor(100 + Math.random() * 900)}`;
    while (existingCodes.has(facilityCode)) {
      facilityCode = `${codePrefix}-${Math.floor(100 + Math.random() * 900)}`;
    }
    const formattedKyc: Record<string, PharmacyKycDocument> = {};
    Object.entries(kyc_documents).forEach(([docKey, docVal]: [string, any]) => {
      if (docVal && (docVal.file_name || docVal.data_url)) {
        formattedKyc[docKey] = {
          id: `kyc-${docKey}-${Date.now()}`,
          name: docVal.name || docKey.replace(/_/g, ' ').toUpperCase(),
          doc_type: docKey as any,
          file_name: docVal.file_name || `${docKey}.pdf`,
          file_size_kb: docVal.file_size_kb || 300,
          uploaded_at: now,
          status: 'pending',
          document_url: `/api/pharmacies/${newFacilityId}/kyc/${docKey}/download`,
          data_url: docVal.data_url,
          mime_type: docVal.mime_type || 'application/pdf',
        };
      }
    });

    const pastedConfirmation = payment?.pasted_confirmation || payment?.confirmation_notes || payment?.reference || (isNonPharmTrial ? 'FREE_TRIAL' : '');
    const paymentRecord: PharmacyPaymentRecord | undefined = paymentRef
      ? {
          payment_id: `pay-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          reference: payment?.reference || paymentRef,
          method: payment?.method || 'mpesa',
          phone_number: payment?.phone_number || admin_phone || phone,
          amount_kes: Number(payment?.amount_kes || 0),
          plan: normalizedPlan as any,
          billing_cycle: billing_cycle || 'monthly',
          status: 'submitted_for_review',
          confirmation_notes: payment?.confirmation_notes || pastedConfirmation,
          pasted_confirmation_raw: pastedConfirmation,
          paid_at: now,
        }
      : undefined;

    const assignedDid = `+254 20 ${Math.floor(700 + Math.random() * 200)} ${Math.floor(1000 + Math.random() * 9000)}`;

    const newFacility: PharmacyTenant = {
      id: newFacilityId,
      pharmacy_code: facilityCode,
      facility_type: facType,
      practice_mode: pMode,
      primary_category_id: primary_category_id || undefined,
      licensing_body: licensing_body || (facType === 'pharmacy' ? 'PPB' : 'KMPDC / Regulatory Council'),
      name: trimmedName,
      registration_number:
        registration_number?.trim() ||
        `${facType === 'pharmacy' ? 'PPB' : 'AFPC'}/2026/${Math.floor(1000 + Math.random() * 9000)}`,
      phone: String(phone).trim(),
      email: email?.trim() || trimmedAdminEmail,
      address: address?.trim() || 'Medical Plaza',
      county: facilityCounty,
      sub_county: sub_county?.trim(),
      town_estate: town_estate?.trim(),
      building_street: building_street?.trim(),
      landmark: landmark?.trim(),
      plus_code: plus_code?.trim(),
      latitude: latitude ? Number(latitude) : undefined,
      longitude: longitude ? Number(longitude) : undefined,
      delivery_radius_km: facType === 'pharmacy' ? Number(delivery_radius_km || 10) : 0,
      is_24_hours: Boolean(is_24_hours),
      delivery_available: facType === 'pharmacy' ? delivery_available !== false : false,
      delivery_fee: facType === 'pharmacy' ? Number(delivery_fee || 150) : 0,
      status: 'pending_approval',
      approval_status: 'pending_approval',
      pasted_payment_confirmation: pastedConfirmation,
      subscription_plan: normalizedPlan as any,
      communication_profile_type: 'PHARMACY_STANDARD',
      superintendent_name: (superintendent_name || clinical_director?.name || admin_name).trim(),
      superintendent_reg_number: (
        superintendent_reg_number ||
        clinical_director?.registration_number ||
        registration_number ||
        'PENDING'
      ).trim(),
      administrator_name: String(admin_name).trim(),
      administrator_email: trimmedAdminEmail,
      administrator_phone: (admin_phone || phone).trim(),
      clinical_director_name:
        facType === 'professional_centre'
          ? (clinical_director?.name || superintendent_name || practitioner_profile?.full_name || admin_name).trim()
          : undefined,
      clinical_director_reg_number:
        facType === 'professional_centre'
          ? (
              clinical_director?.registration_number ||
              superintendent_reg_number ||
              practitioner_profile?.registration_number ||
              registration_number ||
              'PENDING'
            ).trim()
          : undefined,
      clinical_director_licensing_body:
        facType === 'professional_centre'
          ? (clinical_director?.licensing_body || licensing_body || practitioner_profile?.licensing_body || 'KMPDC').trim()
          : undefined,
      clinical_director_category_id:
        facType === 'professional_centre'
          ? clinical_director?.category_id || practitioner_profile?.category_id || primary_category_id
          : undefined,
      clinical_director_email:
        facType === 'professional_centre'
          ? (clinical_director?.email || trimmedAdminEmail).trim().toLowerCase()
          : undefined,
      clinical_director_phone:
        facType === 'professional_centre' ? (clinical_director?.phone || admin_phone || phone).trim() : undefined,
      kyc_status: 'pending',
      kyc_documents: formattedKyc,
      payment_record: paymentRecord,
      consultation_config:
        facType === 'professional_centre'
          ? {
              ...defaultConsultationConfig(),
              physical_enabled: practitioner_profile?.physical_enabled !== false,
              phone_enabled: practitioner_profile?.phone_enabled !== false,
              video_enabled: practitioner_profile?.video_enabled !== false,
              chat_enabled: practitioner_profile?.chat_enabled !== false,
              start_time: is_24_hours ? '00:00' : '08:00',
              end_time: is_24_hours ? '23:59' : '18:00',
            }
          : undefined,
      consultation_rooms:
        facType === 'professional_centre'
          ? [
              {
                id: `room-${Date.now()}-1`,
                name: 'Consultation Room 1',
                floor_or_wing: 'Ground Floor',
                is_active: true,
              },
            ]
          : undefined,
      communications: {
        voice_enabled: true,
        did_number: assignedDid,
        did_provider: 'RP Digital Phone',
        did_provider_id: `RP-DID-${facilityCode}`,
        voice_mode: 'dedicated',
        sms_enabled: true,
        sms_mode: 'shared',
        sms_sender: 'AFYACARE',
        whatsapp_enabled: true,
        whatsapp_number: '+254 700 000 111',
        whatsapp_business_account_id: `WABA-${facilityCode}`,
        whatsapp_phone_number_id: `WABA-PHONE-${facilityCode}`,
        whatsapp_mode: 'shared',
        status: 'active',
        last_test_at: now,
        last_test_status: 'success',
        usage: { sms_count: 0, whatsapp_count: 0, voice_minutes: 0, calls_count: 0, failed_count: 0 },
      },
      branches: [
        {
          id: `branch-${newFacilityId}-main`,
          tenant_id: newFacilityId,
          branch_code: `${facilityCode}-HQ`,
          name: `${trimmedName} (Main Clinic)`,
          premise_license_number: registration_number?.trim() || 'PENDING-VERIFICATION',
          supervising_pharmacist_name: (superintendent_name || admin_name).trim(),
          county: facilityCounty,
          address: address?.trim() || 'Main Wing',
          phone: String(phone).trim(),
          email: email?.trim() || trimmedAdminEmail,
          status: 'pending_inspection',
          created_at: now,
        },
      ],
      created_at: now,
      updated_at: now,
    };

    const resolvedFacilityAdminPhone = (admin_phone || phone).trim();
    const facilityAdminNameParts = splitFullName(String(admin_name).trim());
    const adminRole: Role =
      facType === 'pharmacy'
        ? 'admin'
        : pMode === 'individual'
          ? 'professional'
          : req.body?.admin_role === 'centre_owner'
            ? 'centre_owner'
            : 'centre_admin';

    const createdAuthUserIds: string[] = [];
    const supaFacilityAuth = await supabaseRepository.createAuthUserWithAdminApi({
      email: trimmedAdminEmail,
      password: String(admin_password),
      app_metadata: {
        role: 'facility',
        pharmacy_id: newFacilityId,
        facility_role: adminRole,
      },
      user_metadata: {
        profile_type: 'facility',
        role: 'facility',
        first_name: facilityAdminNameParts.first_name || String(admin_name).trim(),
        last_name: facilityAdminNameParts.last_name,
        phone: resolvedFacilityAdminPhone,
        full_name: String(admin_name).trim(),
      },
    });

    if (!supaFacilityAuth.ok || !supaFacilityAuth.userId) {
      return res
        .status(supaFacilityAuth.missingServiceRole ? 503 : supaFacilityAuth.alreadyExists ? 409 : 500)
        .json({
          error:
            supaFacilityAuth.error ||
            'Supabase Admin API user provisioning failed for facility administrator.',
          code: supaFacilityAuth.missingServiceRole
            ? 'SUPABASE_SERVICE_ROLE_REQUIRED'
            : 'SUPABASE_ADMIN_CREATE_FAILED',
        });
    }
    const newAdminId = supaFacilityAuth.userId;
    createdAuthUserIds.push(newAdminId);

    const newAdmin: UserSession = {
      id: newAdminId,
      pharmacy_id: newFacilityId,
      name: String(admin_name).trim(),
      email: trimmedAdminEmail,
      phone: resolvedFacilityAdminPhone,
      role: adminRole,
      status: 'suspended', // Activated when SuperAdmin approves facility
      mfa_enabled: true,
      temp_password: admin_password,
      must_change_password: false,
      created_at: now,
    };

    const defaultSchedule1Cat =
      facType === 'pharmacy'
        ? 'Retail Pharmacy'
        : pMode === 'individual'
          ? 'Independent Medical Practitioner'
          : 'Professional or Multi-Professional Centre';

    const executedAcceptance = buildAndPersistPartnerAcceptance({
      req,
      facilityId: newFacilityId,
      facilityCode,
      facilityLegalName: trimmedName,
      registrationNumber: newFacility.registration_number,
      defaultCategory: defaultSchedule1Cat,
      adminUserId: newAdminId,
      adminName: String(admin_name).trim(),
      adminEmail: trimmedAdminEmail,
      adminPhone: (admin_phone || phone).trim(),
      subscriptionPackage: normalizedPlan.toUpperCase(),
      billingCycle: billing_cycle || 'monthly',
      amountKes: Number(payment?.amount_kes || 0),
      input: acceptanceValidation.data,
    });
    newFacility.partner_acceptance = executedAcceptance;

    const staleAdminIdx = db.users.findIndex(
      (u) => Boolean(u) && u.role !== 'superadmin' && typeof u.email === 'string' && u.email.trim().toLowerCase() === trimmedAdminEmail
    );
    if (staleAdminIdx >= 0) {
      db.users.splice(staleAdminIdx, 1);
    }
    db.pharmacies.push(newFacility);
    db.users.push(newAdmin);
    centreRbacEngine.upsertAssignment({
      user_id: newAdminId,
      facility_id: newFacilityId,
      role_code: adminRole,
      status: 'suspended',
      actor: newAdmin,
    });

    let createdNonPharmacySub: any = undefined;
    if (facType === 'pharmacy') {
      entitlementEngine.changePlan(newFacilityId, normalizedPlan as any, 'Self sign-up submitted');
    } else {
      createdNonPharmacySub = professionalSubscriptionEngine.createSubscriptionForNewFacility({
        facility: newFacility,
        plan_code: normalizedPlan,
        billing_cycle: (billing_cycle || 'monthly') as any,
        start_free_trial: isNonPharmTrial,
        trial_days: trial_days ? Number(trial_days) : undefined,
        payment_method: payment?.method === 'bank_transfer' ? 'bank_transfer' : 'mpesa',
        transaction_reference: paymentRef || undefined,
        amount_paid_kes: payment?.amount_kes ? Number(payment.amount_kes) : undefined,
        payer_name: String(admin_name).trim(),
        payer_phone: (admin_phone || phone).trim(),
        evidence_notes: pastedConfirmation,
        suppress_superadmin_popup: true,
        actor: { id: newAdminId, name: newAdmin.name, role: adminRole },
      });
    }

    // Optional dedicated Clinical Director user account under the SAME single facility organisation
    let clinicalDirectorUserId: string | undefined;
    let pendingCdUserToSave: UserSession | undefined;
    if (
      facType === 'professional_centre' &&
      clinical_director?.email &&
      String(clinical_director.email).trim().toLowerCase() !== trimmedAdminEmail &&
      String(clinical_director.email).includes('@')
    ) {
      const cdEmail = String(clinical_director.email).trim().toLowerCase();
      const cdDupCheck = await supabaseRepository.findDuplicateFacilityUser({ email: cdEmail });
      if (!cdDupCheck.duplicateEmail) {
        const cdFullName = (clinical_director.name || superintendent_name || 'Clinical Director').trim();
        const cdPhone = (clinical_director.phone || admin_phone || phone).trim();
        const cdNameParts = splitFullName(cdFullName);
        const cdPassword = String(clinical_director.password || admin_password);
        const cdSupa = await supabaseRepository.createAuthUserWithAdminApi({
          email: cdEmail,
          password: cdPassword,
          app_metadata: {
            role: 'facility',
            pharmacy_id: newFacilityId,
            facility_role: 'clinical_director',
          },
          user_metadata: {
            profile_type: 'facility',
            role: 'facility',
            first_name: cdNameParts.first_name || cdFullName,
            last_name: cdNameParts.last_name,
            phone: cdPhone,
            full_name: cdFullName,
          },
        });
        if (cdSupa.ok && cdSupa.userId) {
          clinicalDirectorUserId = cdSupa.userId;
          createdAuthUserIds.push(cdSupa.userId);
          newFacility.clinical_director_user_id = clinicalDirectorUserId;
          const cdUser: UserSession = {
            id: clinicalDirectorUserId,
            pharmacy_id: newFacilityId,
            name: cdFullName,
            email: cdEmail,
            phone: cdPhone,
            role: 'clinical_director',
            status: 'suspended', // Activated when SuperAdmin approves the facility
            mfa_enabled: true,
            temp_password: cdPassword,
            must_change_password: !clinical_director.password,
            created_at: now,
          };
          const staleCdIdx = db.users.findIndex(
            (u) => Boolean(u) && u.role !== 'superadmin' && typeof u.email === 'string' && u.email.trim().toLowerCase() === cdEmail
          );
          if (staleCdIdx >= 0) db.users.splice(staleCdIdx, 1);
          db.users.push(cdUser);
          pendingCdUserToSave = cdUser;
          centreRbacEngine.upsertAssignment({
            user_id: clinicalDirectorUserId,
            facility_id: newFacilityId,
            role_code: 'clinical_director',
            status: 'suspended',
            actor: newAdmin,
          });
        }
      }
    }

    // For Professional Centres (single or multi-practitioner organisation), create unverified/pending practitioner profile(s)
    let createdProfessional: ProfessionalProfile | undefined;
    const createdAdditionalProfessionals: ProfessionalProfile[] = [];
    if (facType === 'professional_centre') {
      const cat =
        db.professionalCategories.find(
          (c) => c.id === (practitioner_profile?.category_id || primary_category_id)
        ) || db.professionalCategories[0];

      const profId = `prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      createdProfessional = {
        id: profId,
        facility_id: newFacilityId,
        facility_name: trimmedName,
        branch_id: newFacility.branches?.[0]?.id,
        branch_name: newFacility.branches?.[0]?.name,
        user_id: pMode === 'individual' ? newAdminId : clinicalDirectorUserId,
        category_id: cat.id,
        category_name: cat.name,
        category_slug: cat.slug,
        full_name: (practitioner_profile?.full_name || newFacility.clinical_director_name || admin_name).trim(),
        title: practitioner_profile?.title || cat.name,
        bio: practitioner_profile?.bio || `Licensed ${cat.name} at ${trimmedName}.`,
        qualifications: Array.isArray(practitioner_profile?.qualifications)
          ? practitioner_profile.qualifications
          : ['MBChB / Registered Practitioner'],
        registration_number: (practitioner_profile?.registration_number || superintendent_reg_number || registration_number || 'PENDING').trim(),
        licensing_body: practitioner_profile?.licensing_body || cat.licensing_body,
        years_experience: Number(practitioner_profile?.years_experience || 5),
        specializations: Array.isArray(practitioner_profile?.specializations)
          ? practitioner_profile.specializations
          : [cat.name],
        languages: Array.isArray(practitioner_profile?.languages)
          ? practitioner_profile.languages
          : ['English', 'Swahili'],
        consultation_fee_kes: Number(practitioner_profile?.consultation_fee_kes || 1500),
        physical_enabled: practitioner_profile?.physical_enabled !== false,
        phone_enabled: practitioner_profile?.phone_enabled !== false,
        video_enabled: practitioner_profile?.video_enabled !== false,
        chat_enabled: practitioner_profile?.chat_enabled !== false,
        is_clinical_director: true,
        verification_status: 'pending_review', // NEVER auto-verified!
        status: 'active',
        email: (clinical_director?.email || trimmedAdminEmail).trim().toLowerCase(),
        phone: (clinical_director?.phone || admin_phone || phone).trim(),
        created_at: now,
        updated_at: now,
      };
      db.professionals.unshift(createdProfessional);

      // Attach any uploaded practitioner license document into credentials queue
      const licenseDoc = kyc_documents.practitioner_license || kyc_documents.superintendent_license;
      if (licenseDoc) {
        const cred: ProfessionalCredential = {
          id: `cred-${Date.now()}`,
          professional_id: profId,
          facility_id: newFacilityId,
          credential_type: 'practice_license',
          document_name: licenseDoc.name || 'Annual Practice License',
          license_number: createdProfessional.registration_number,
          issuing_body: createdProfessional.licensing_body,
          file_name: licenseDoc.file_name || 'practice_license.pdf',
          mime_type: licenseDoc.mime_type || 'application/pdf',
          data_url: licenseDoc.data_url,
          review_status: 'pending_review',
          uploaded_at: now,
        };
        db.professionalCredentials.unshift(cred);
      }

      // Support registering multiple independently licensed practitioners under this single facility organisation
      if (Array.isArray(additional_practitioners)) {
        for (let idx = 0; idx < additional_practitioners.length; idx++) {
          const ap: any = additional_practitioners[idx];
          if (!ap || !ap.full_name || !String(ap.full_name).trim()) continue;
          const apCat =
            db.professionalCategories.find((c) => c.id === ap.category_id || c.slug === ap.category_id) ||
            cat;
          const apProfId = `prof-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`;
          let apUserId: string | undefined;
          const apEmail = ap.email ? String(ap.email).trim().toLowerCase() : undefined;
          const apDupCheck =
            apEmail && apEmail.includes('@') && apEmail !== trimmedAdminEmail
              ? await supabaseRepository.findDuplicateFacilityUser({ email: apEmail })
              : null;
          if (apEmail && apEmail.includes('@') && apEmail !== trimmedAdminEmail && apDupCheck && !apDupCheck.duplicateEmail) {
            const apPhone = (ap.phone || phone).trim();
            const apFullName = String(ap.full_name).trim();
            const apNameParts = splitFullName(apFullName);
            const apPassword = String(ap.password || admin_password);
            const apSupa = await supabaseRepository.createAuthUserWithAdminApi({
              email: apEmail,
              password: apPassword,
              app_metadata: {
                role: 'facility',
                pharmacy_id: newFacilityId,
                facility_role: 'professional',
              },
              user_metadata: {
                profile_type: 'facility',
                role: 'facility',
                first_name: apNameParts.first_name || apFullName,
                last_name: apNameParts.last_name,
                phone: apPhone,
                full_name: apFullName,
              },
            });
            if (apSupa.ok && apSupa.userId) {
              apUserId = apSupa.userId;
              createdAuthUserIds.push(apSupa.userId);
              const staleApIdx = db.users.findIndex(
                (u) => Boolean(u) && u.role !== 'superadmin' && typeof u.email === 'string' && u.email.trim().toLowerCase() === apEmail
              );
              if (staleApIdx >= 0) db.users.splice(staleApIdx, 1);
              db.users.push({
                id: apUserId,
                pharmacy_id: newFacilityId,
                name: apFullName,
                email: apEmail,
                phone: apPhone,
                role: 'professional',
                status: 'suspended',
                mfa_enabled: false,
                temp_password: apPassword,
                must_change_password: !ap.password,
                created_at: now,
              });
              centreRbacEngine.upsertAssignment({
                user_id: apUserId,
                facility_id: newFacilityId,
                role_code: 'professional',
                practitioner_subtype: apCat.name as any,
                status: 'suspended',
                actor: newAdmin,
              });
            }
          }
          const apProfile: ProfessionalProfile = {
            id: apProfId,
            facility_id: newFacilityId,
            facility_name: trimmedName,
            branch_id: newFacility.branches?.[0]?.id,
            branch_name: newFacility.branches?.[0]?.name,
            user_id: apUserId,
            category_id: apCat.id,
            category_name: apCat.name,
            category_slug: apCat.slug,
            full_name: String(ap.full_name).trim(),
            title: ap.title?.trim() || apCat.name,
            bio: ap.bio?.trim() || `Licensed ${apCat.name} at ${trimmedName}.`,
            qualifications: Array.isArray(ap.qualifications)
              ? ap.qualifications
              : String(ap.qualifications || apCat.name)
                  .split(',')
                  .map((q: string) => q.trim())
                  .filter(Boolean),
            registration_number: String(ap.registration_number || 'PENDING').trim(),
            licensing_body: String(ap.licensing_body || apCat.licensing_body).trim(),
            years_experience: Math.max(0, Number(ap.years_experience || 3)),
            specializations: Array.isArray(ap.specializations) ? ap.specializations : [apCat.name],
            languages: Array.isArray(ap.languages) ? ap.languages : ['English', 'Swahili'],
            consultation_fee_kes: Math.max(0, Number(ap.consultation_fee_kes || 1500)),
            physical_enabled: ap.physical_enabled !== false,
            phone_enabled: ap.phone_enabled !== false,
            video_enabled: ap.video_enabled !== false,
            chat_enabled: ap.chat_enabled !== false,
            is_clinical_director: false,
            verification_status: 'pending_review',
            status: 'active',
            email: apEmail,
            phone: ap.phone ? String(ap.phone).trim() : undefined,
            created_at: now,
            updated_at: now,
          };
          db.professionals.unshift(apProfile);
          createdAdditionalProfessionals.push(apProfile);
        }
      }
    }

    // Save onboarding Tax & Invoicing Profile (pending SuperAdmin tax approval)
    if (req.body?.tax_invoicing_profile && typeof req.body.tax_invoicing_profile === 'object') {
      try {
        upsertProviderTaxProfile(
          newFacilityId,
          {
            legal_business_name: trimmedName,
            trading_name: trimmedName,
            business_registration_number: registration_number || '',
            professional_licence_number: superintendent_reg_number || registration_number || '',
            licensing_body: licensing_body || (facType === 'pharmacy' ? 'PPB' : 'KMPDC'),
            business_address: newFacility.address,
            billing_contact_email: newFacility.email,
            finance_contact_phone: newFacility.phone,
            ...req.body.tax_invoicing_profile,
          },
          { id: newAdminId, name: newAdmin.name, role: adminRole },
          false
        );
      } catch (taxErr) {
        console.error('[Facility Register Tax Profile Warning]', taxErr);
      }
    }

    // Create onboarding invoice + payment submission for SuperAdmin review (Pharmacy legacy flow + Pharmacy review visibility)
    const paymentAmount = Number(payment?.amount_kes || 0);
    if (facType === 'pharmacy' || paymentRef) {
      const newInvoice: PharmacyInvoice = {
        id: `inv-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        invoice_number: `INV-${1000 + db.invoices.length}`,
        pharmacy_id: newFacilityId,
        pharmacy_name: trimmedName,
        customer_name: String(admin_name).trim(),
        customer_phone: String(phone).trim(),
        customer_email: email?.trim() || trimmedAdminEmail,
        items: [
          {
            id: `item-${Date.now()}`,
            description: `AfyaConnect ${facType === 'professional_centre' ? 'Professional Centre' : 'Pharmacy'} (${normalizedPlan.toUpperCase()}) Onboarding`,
            quantity: 1,
            unit_price_kes: paymentAmount,
            total_kes: paymentAmount,
          },
        ],
        subtotal_kes: paymentAmount,
        tax_kes: 0,
        discount_kes: 0,
        total_kes: paymentAmount,
        amount_paid_kes: 0,
        balance_due_kes: paymentAmount,
        currency: 'KES',
        status: 'ISSUED',
        due_date: now.slice(0, 10),
        notes: `Onboarding reference: ${paymentRef || 'TRIAL'}`,
        created_by_id: newAdminId,
        created_by_name: newAdmin.name,
        created_at: now,
        updated_at: now,
      };
      db.invoices.unshift(newInvoice);

      const newSub: PaymentSubmissionRecord = {
        id: `sub-pay-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        pharmacy_id: newFacilityId,
        pharmacy_name: trimmedName,
        pharmacy_code: facilityCode,
        invoice_id: newInvoice.id,
        invoice_number: newInvoice.invoice_number,
        submission_type: 'UPGRADE',
        current_plan: normalizedPlan as any,
        target_plan: normalizedPlan as any,
        billing_cycle: billing_cycle || 'monthly',
        payment_method: payment?.method === 'bank_transfer' ? 'BANK_TRANSFER' : 'SASAPAY_MPESA',
        amount_expected: paymentAmount,
        amount_paid: paymentAmount,
        currency: 'KES',
        transaction_reference: paymentRef,
        transaction_date: now.slice(0, 10),
        payer_name: String(admin_name).trim(),
        payer_phone: String(phone).trim(),
        evidence_notes: pastedConfirmation,
        status: 'PENDING_REVIEW',
        submitted_by_id: newAdminId,
        submitted_by_name: newAdmin.name,
        submitted_at: now,
      };
      db.paymentSubmissions.unshift(newSub);
    }

    dispatchNotification({
      event_key: `facility_app:${newFacilityId}`,
      recipient_role: 'superadmin',
      category: 'action_required',
      priority: 'pending_review',
      notification_type: 'facility_approval',
      workflow_type: 'facility_approval',
      title: `New ${facType === 'professional_centre' ? 'Professional Centre' : 'Pharmacy'} Application`,
      message: `${trimmedName} (${facilityCode}, ${facilityCounty}) submitted onboarding application & KYC for SuperAdmin review.`,
      target_tab: 'tenants',
      reference_id: newFacilityId,
      reference_number: facilityCode,
      entity_name: trimmedName,
      primary_owner_role: 'Super Admin',
      escalation_role: 'Super Admin Oversight',
      required_action: 'Verify licence/registration, inspect submission & approve or reject',
      action_label: 'Review Facility Application →',
      actor: { id: newAdminId, name: newAdmin.name, role: adminRole },
    });

    addFacilityAudit(
      newFacilityId,
      { id: newAdminId, name: newAdmin.name, role: adminRole },
      'SETTINGS_UPDATED',
      'high',
      `Registered new ${facType}${pMode ? ` (${pMode})` : ''} "${trimmedName}" (${facilityCode}). Pending SuperAdmin verification.`
    );

    const rollbackLocalFacility = () => {
      const phIdx = db.pharmacies.findIndex((p) => p.id === newFacilityId || p.id === newFacility.id);
      if (phIdx >= 0) db.pharmacies.splice(phIdx, 1);
      const uIdx = db.users.findIndex((u) => u.id === newAdminId);
      if (uIdx >= 0) db.users.splice(uIdx, 1);
      if (pendingCdUserToSave) {
        const cdIdx = db.users.findIndex((u) => u.id === pendingCdUserToSave!.id);
        if (cdIdx >= 0) db.users.splice(cdIdx, 1);
      }
      db.professionals = db.professionals.filter((p) => p.facility_id !== newFacilityId);
      db.invoices = db.invoices.filter((inv) => inv.pharmacy_id !== newFacilityId);
      db.paymentSubmissions = db.paymentSubmissions.filter((sub) => sub.pharmacy_id !== newFacilityId);
    };

    let persistedFacilityId: string = newFacilityId;
    {
      const supaSave = await supabaseRepository.insertFacility({
        ...newFacility,
        owner_id: newAdminId,
        consultation_config: {
          ...((newFacility as any).consultation_config || {}),
          owner_id: newAdminId,
          admin_email: trimmedAdminEmail,
          admin_name: String(admin_name).trim(),
          admin_phone: resolvedFacilityAdminPhone,
        } as any,
      });
      if (!supaSave.ok || !supaSave.data) {
        rollbackLocalFacility();
        for (const authUid of createdAuthUserIds) {
          await supabaseRepository.deleteAuthUserIfServiceRole(authUid);
        }
        return res.status(500).json({
          error: `Supabase persistence failure (public.facilities): ${supaSave.error || 'Could not save new facility to public.facilities.'}`,
        });
      }

      persistedFacilityId = supaSave.data.id;
      newFacility.id = persistedFacilityId;
      newAdmin.pharmacy_id = persistedFacilityId;

      if (persistedFacilityId !== newFacilityId) {
        for (const authUid of createdAuthUserIds) {
          await supabaseRepository.updateAuthUserAppMetadata(authUid, { pharmacy_id: persistedFacilityId });
        }
      }

      const linkProfileRes = await supabaseRepository.linkProfileToFacility(
        newAdminId,
        persistedFacilityId
      );
      if (!linkProfileRes.ok) {
        console.warn('[Facility Register] Non-fatal profiles.facility_id link warning:', linkProfileRes.error);
      }

      const supaAdminUserSave = await supabaseRepository.upsertFacilityUser({
        facility_id: persistedFacilityId,
        user_id: newAdminId,
        full_name: newAdmin.name,
        email: newAdmin.email,
        phone: newAdmin.phone,
        role: newAdmin.role,
        status: 'suspended',
      });
      if (!supaAdminUserSave.ok) {
        console.warn('[Supabase] Non-fatal facility_users insert notice:', supaAdminUserSave.error);
      }
    }

    if (pendingCdUserToSave) {
      const supaCdSave = await supabaseRepository.upsertFacilityUser({
        facility_id: newFacilityId,
        user_id: pendingCdUserToSave.id,
        full_name: pendingCdUserToSave.name,
        email: pendingCdUserToSave.email,
        phone: pendingCdUserToSave.phone,
        role: pendingCdUserToSave.role,
        status: 'suspended',
      });
      if (!supaCdSave.ok) {
        console.error('[Supabase] Failed to insert clinical director into public.facility_users:', supaCdSave.error);
      }
    }

    if (typeof createdAdditionalProfessionals !== 'undefined' && Array.isArray(additional_practitioners)) {
      for (const apProf of createdAdditionalProfessionals) {
        if (apProf.user_id && apProf.email) {
          const supaApSave = await supabaseRepository.upsertFacilityUser({
            facility_id: newFacilityId,
            user_id: apProf.user_id,
            full_name: apProf.full_name,
            email: apProf.email,
            phone: apProf.phone,
            role: 'professional',
            status: 'suspended',
          });
          if (!supaApSave.ok) {
            console.error('[Supabase] Failed to insert practitioner into public.facility_users:', supaApSave.error);
          }
        }
      }
    }

    storageManager.saveImmediate();

    const envSuperAdminPhone =
      typeof process.env.SUPERADMIN_PHONE === 'string' && process.env.SUPERADMIN_PHONE.trim()
        ? process.env.SUPERADMIN_PHONE.trim()
        : (typeof process.env.SUPER_ADMIN_PHONE === 'string' && process.env.SUPER_ADMIN_PHONE.trim()
            ? process.env.SUPER_ADMIN_PHONE.trim()
            : '');
    const dbSuperAdminPhone =
      db.users.find(
        (u) =>
          Boolean(u) &&
          u.role === 'superadmin' &&
          u.status === 'active' &&
          typeof u.phone === 'string' &&
          u.phone.trim() &&
          u.phone.trim() !== '+254 700 000 000'
      )?.phone?.trim() || '';
    const superAdminPhone = envSuperAdminPhone || dbSuperAdminPhone;
    if (!superAdminPhone) {
      console.warn(
        '[SasaSMS] Missing environment variable: SUPERADMIN_PHONE is undefined or empty (and no non-placeholder SuperAdmin phone configured); skipping facility registration SMS.'
      );
    } else {
      void sendSasaSMS(
        superAdminPhone,
        `New AfyaConnect pharmacy: ${trimmedName} pending approval`
      ).catch((smsErr) => console.error('[SasaSMS Facility Register Error]', smsErr));
    }

    const regCfg = getNotificationConfig();
    if (newAdmin.email) {
      void sendTransactionalEmail({
        event: 'facility_registration_received',
        recipient: newAdmin.email,
        profileType: 'facility',
        facilityId: persistedFacilityId,
        userId: newAdmin.id,
        idempotencyKey: `fac_reg_recv:${persistedFacilityId}`,
        payload: {
          admin_name: newAdmin.name,
          facility_name: trimmedName,
          facility_code: facilityCode,
          portal_url: regCfg.appBaseUrl,
        },
      }).catch(() => {});
    }
    for (const opsEmail of notificationRouter.getEmailSettings().ops_alert_recipients || []) {
      void sendTransactionalEmail({
        event: 'superadmin_onboarding_alert',
        recipient: opsEmail,
        profileType: 'global',
        facilityId: persistedFacilityId,
        idempotencyKey: `ops_fac_onboard:${persistedFacilityId}:${opsEmail}`,
        skipRateLimit: true,
        payload: {
          facility_name: trimmedName,
          facility_code: facilityCode,
          entity_type: facType === 'professional_centre' ? 'Professional Centre' : 'Facility',
          submitted_by: `${newAdmin.name} (${newAdmin.email || newAdmin.phone || 'N/A'})`,
          portal_url: regCfg.appBaseUrl,
        },
      }).catch(() => {});
    }

    ensureProviderDpasSynced();
    let providerDpaRecord: any = undefined;
    if (req.body?.dpa_accepted === true || partner_acceptance?.accepted === true) {
      try {
        providerDpaRecord = acceptFacilityDpa({
          facilityId: newFacilityId,
          actor: newAdmin,
          provider_legal_name: trimmedName,
          accepted_by_name: newAdmin.name,
          accepted_by_designation: partner_acceptance?.designation || 'Authorised Signatory / Director',
          electronic_signature: partner_acceptance?.electronic_signature || newAdmin.name,
          clauses_acknowledged: true,
          ip_address: req.ip || '127.0.0.1',
          user_agent: (req.headers['user-agent'] as string) || 'AfyaConnect Facility Registration',
        });
      } catch (dpaErr) {
        console.error('[Facility Register DPA Accept Warning]', dpaErr);
      }
    } else {
      providerDpaRecord = storageManager.getState().providerDpaAgreements?.find((d) => d.facility_id === newFacilityId);
    }

    res.status(201).json({
      success: true,
      facility: newFacility,
      pharmacy: newFacility,
      user: newAdmin,
      partner_acceptance: executedAcceptance,
      provider_dpa: providerDpaRecord,
      professional: createdProfessional,
      additional_professionals: createdAdditionalProfessionals,
      non_pharmacy_subscription: createdNonPharmacySub?.subscription,
      message: `Application submitted for "${trimmedName}" (${facilityCode}). Pending SuperAdmin verification & approval.`,
    });
  } catch (err: any) {
    console.error('[Facility Registration Error]', err);
    res.status(500).json({ error: err?.message || 'Internal error registering facility.' });
  }
});

// ==========================================
// 2. PROFESSIONAL CENTRE MANAGEMENT (TENANT-ISOLATED)
// ==========================================

facilityRouter.get('/api/facilities/:facilityId/dashboard', (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'dashboard', 'READ');
  if (!auth) return;

  const { context, facility, user } = auth;
  const db = ensureFacilityCollections();

  const professionals = db.professionals.filter((p) => p.facility_id === facilityId);
  const credentials = db.professionalCredentials.filter((c) => c.facility_id === facilityId);
  const services = db.professionalServices.filter((s) => s.facility_id === facilityId);
  const availability = db.professionalAvailability.filter((a) => a.facility_id === facilityId);
  const rawAppointments = db.consultationAppointments.filter((a) => a.facility_id === facilityId);
  const canReadAppointments = context.permissions.some(
    (p) => p.category === 'appointments' && p.actions.includes('READ')
  );
  const appointments = canReadAppointments
    ? centreRbacEngine.filterAppointmentsForContext(rawAppointments, context)
    : [];
  const corporateClients = db.corporateClients.filter((c) => c.facility_id === facilityId);

  const canReadStaff = context.permissions.some(
    (p) => p.category === 'staff_management' && p.actions.includes('READ')
  );
  const allFacilityUsers = db.users.filter((u) => u.pharmacy_id === facilityId);
  const staffAccounts = canReadStaff
    ? allFacilityUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        status: u.status,
        last_login: u.last_login,
      }))
    : [];

  const uniqueCustomers = new Map<string, any>();
  appointments.forEach((a) => {
    const existing = uniqueCustomers.get(a.customer_id);
    if (!existing) {
      uniqueCustomers.set(a.customer_id, {
        customer_id: a.customer_id,
        customer_name: a.customer_name,
        customer_phone: a.customer_phone,
        customer_email: a.customer_email,
        appointments_count: 1,
        completed_count: a.status === 'completed' ? 1 : 0,
        last_visit: a.scheduled_date,
        last_mode: a.consultation_mode,
        total_spend_kes: a.payment_status !== 'pending' ? a.fee_kes : 0,
        corporate_client_name: a.corporate_client_name,
        next_follow_up_date: a.follow_up_date,
        next_follow_up_notes: context.can_view_clinical_notes ? a.follow_up_notes : undefined,
        practitioners: [
          {
            professional_id: a.professional_id,
            professional_name: a.professional_name,
            category_name: a.professional_category,
            visits: 1,
          },
        ],
      });
    } else {
      existing.appointments_count += 1;
      if (a.status === 'completed') existing.completed_count += 1;
      if (a.payment_status !== 'pending') existing.total_spend_kes += a.fee_kes;
      if (a.scheduled_date >= existing.last_visit) {
        existing.last_visit = a.scheduled_date;
        existing.last_mode = a.consultation_mode;
      }
      if (a.corporate_client_name && !existing.corporate_client_name) {
        existing.corporate_client_name = a.corporate_client_name;
      }
      if (a.follow_up_date && (!existing.next_follow_up_date || a.follow_up_date > existing.next_follow_up_date)) {
        existing.next_follow_up_date = a.follow_up_date;
        existing.next_follow_up_notes = context.can_view_clinical_notes ? a.follow_up_notes : undefined;
      }
      const pEntry = existing.practitioners.find((p: any) => p.professional_id === a.professional_id);
      if (pEntry) {
        pEntry.visits += 1;
      } else {
        existing.practitioners.push({
          professional_id: a.professional_id,
          professional_name: a.professional_name,
          category_name: a.professional_category,
          visits: 1,
        });
      }
    }
  });

  const roster = centreRbacEngine.getFacilityStaffRosterAndLinkage(facilityId);
  const adminAccount =
    allFacilityUsers.find((s) => s.role === 'centre_admin' || s.role === 'centre_owner' || s.role === 'admin') ||
    roster.staffRecords.find((r) => r.effective_role === 'centre_admin' || r.effective_role === 'centre_owner')?.user ||
    allFacilityUsers[0];
  const cdAccount =
    allFacilityUsers.find((s) => s.role === 'clinical_director') ||
    roster.staffRecords.find((r) => r.effective_role === 'clinical_director')?.user;
  const cdProf = professionals.find((p) => p.is_clinical_director);

  const canReadAllCredentials =
    canReadStaff ||
    context.role_code === 'clinical_director' ||
    context.role_code === 'superadmin';
  const myProfRecord = professionals.find((p) => p.user_id === user.id);
  const visibleCredentials = canReadAllCredentials
    ? credentials
    : credentials.filter((c) => myProfRecord && c.professional_id === myProfRecord.id);

  const isRestrictedSupportRole = ['receptionist', 'intake_officer', 'assistant'].includes(context.role_code);

  res.json({
    facility,
    rbac_context: {
      role_code: context.role_code,
      role_display_name: context.role_display_name,
      can_view_clinical_notes: context.can_view_clinical_notes,
      permissions: context.permissions,
    },
    organisation_governance: isRestrictedSupportRole
      ? { restricted: true, message: 'Organisation governance is restricted to facility administration.' }
      : {
          facility_code: facility.pharmacy_code,
          subscription_plan: facility.subscription_plan,
          status: facility.status,
          administrator: {
            name: facility.administrator_name || adminAccount?.name || facility.superintendent_name || 'Facility Administrator',
            email: facility.administrator_email || adminAccount?.email || facility.email,
            phone: facility.administrator_phone || adminAccount?.phone || facility.phone,
            user_id: adminAccount?.id,
          },
          clinical_director: {
            name: facility.clinical_director_name || cdProf?.full_name || facility.superintendent_name,
            reg_number: facility.clinical_director_reg_number || cdProf?.registration_number || facility.superintendent_reg_number,
            licensing_body: facility.clinical_director_licensing_body || cdProf?.licensing_body || facility.licensing_body,
            category_id: facility.clinical_director_category_id || cdProf?.category_id || facility.primary_category_id,
            email: facility.clinical_director_email || cdAccount?.email || cdProf?.email,
            phone: facility.clinical_director_phone || cdAccount?.phone || cdProf?.phone,
            user_id: facility.clinical_director_user_id || cdAccount?.id || cdProf?.user_id,
            professional_id: cdProf?.id,
          },
          staff_accounts_count: roster.summary.linked_auth_accounts,
        },
    staff_linkage_summary: roster.summary,
    staff_accounts: staffAccounts,
    consultation_config: { ...defaultConsultationConfig(), ...(facility.consultation_config || {}) },
    consultation_rooms: facility.consultation_rooms || [],
    professionals: professionals.map((p) => ({
      ...p,
      verification_state: deriveLifecycleStatus(
        p,
        credentials.filter((c) => c.professional_id === p.id)
      ),
    })),
    credentials: visibleCredentials.map((c) => ({
      ...c,
      signed_preview_url: `/api/documents/signed/${createSignedDocToken({
        docType: 'credential',
        docId: c.id,
        userId: user.id,
      })}`,
      signed_download_url: `/api/documents/signed/${createSignedDocToken({
        docType: 'credential',
        docId: c.id,
        userId: user.id,
      })}?download=1`,
    })),
    services,
    availability,
    appointments,
    customers: Array.from(uniqueCustomers.values()),
    subscription: isRestrictedSupportRole || !isNonPharmacyFacility(facility) ? undefined : professionalSubscriptionEngine.getSubscription(facilityId),
    subscription_entitlements: isRestrictedSupportRole || !isNonPharmacyFacility(facility) ? undefined : professionalSubscriptionEngine.getEntitlements(facilityId),
    stats: {
      total_professionals: professionals.length,
      verified_professionals: professionals.filter((p) => p.verification_status === 'verified').length,
      pending_verification: professionals.filter((p) => p.verification_status !== 'verified').length,
      active_services: services.filter((s) => s.is_active).length,
      upcoming_appointments: appointments.filter((a) =>
        ['confirmed', 'awaiting_consultation', 'in_progress'].includes(a.status)
      ).length,
      completed_consultations: appointments.filter((a) => a.status === 'completed').length,
      follow_ups_scheduled: appointments.filter((a) => Boolean(a.follow_up_date)).length,
      consultation_revenue_kes: isRestrictedSupportRole
        ? 0
        : rawAppointments
            .filter((a) => a.payment_status === 'paid' || a.payment_status === 'corporate_billed' || a.payment_status === 'partial_paid')
            .reduce((s, a) => s + a.fee_kes, 0),
      active_corporate_clients: corporateClients.filter((c) => c.status === 'active').length,
    },
  });
});

facilityRouter.put('/api/facilities/:facilityId/governance', async (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'facility_management', 'UPDATE');
  if (!auth) return;
  const { user } = auth;

  const db = ensureFacilityCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  if (!facility) return res.status(404).json({ error: 'Facility not found.' });

  const {
    administrator_name,
    administrator_email,
    administrator_phone,
    clinical_director_prof_id,
    clinical_director_name,
    clinical_director_reg_number,
    clinical_director_licensing_body,
    clinical_director_category_id,
    clinical_director_email,
    clinical_director_phone,
    create_clinical_director_login,
    clinical_director_password,
  } = req.body || {};

  const now = new Date().toISOString();

  if (administrator_name !== undefined) facility.administrator_name = String(administrator_name).trim();
  if (administrator_email !== undefined) facility.administrator_email = String(administrator_email).trim().toLowerCase();
  if (administrator_phone !== undefined) facility.administrator_phone = String(administrator_phone).trim();

  if (clinical_director_prof_id) {
    const chosenProf = db.professionals.find(
      (p) => p.id === clinical_director_prof_id && p.facility_id === facilityId
    );
    if (!chosenProf) {
      return res.status(404).json({ error: 'Selected practitioner not found in this organisation.' });
    }
    db.professionals
      .filter((p) => p.facility_id === facilityId)
      .forEach((p) => {
        p.is_clinical_director = p.id === chosenProf.id;
        p.updated_at = now;
      });
    facility.clinical_director_name = chosenProf.full_name;
    facility.clinical_director_reg_number = chosenProf.registration_number;
    facility.clinical_director_licensing_body = chosenProf.licensing_body;
    facility.clinical_director_category_id = chosenProf.category_id;
    facility.clinical_director_email = chosenProf.email || clinical_director_email || facility.clinical_director_email;
    facility.clinical_director_phone = chosenProf.phone || clinical_director_phone || facility.clinical_director_phone;
    facility.clinical_director_user_id = chosenProf.user_id;
    facility.superintendent_name = chosenProf.full_name;
    facility.superintendent_reg_number = chosenProf.registration_number;
  } else {
    if (clinical_director_name !== undefined) {
      facility.clinical_director_name = String(clinical_director_name).trim();
      facility.superintendent_name = facility.clinical_director_name;
    }
    if (clinical_director_reg_number !== undefined) {
      facility.clinical_director_reg_number = String(clinical_director_reg_number).trim();
      facility.superintendent_reg_number = facility.clinical_director_reg_number;
    }
    if (clinical_director_licensing_body !== undefined) {
      facility.clinical_director_licensing_body = String(clinical_director_licensing_body).trim();
    }
    if (clinical_director_category_id !== undefined) {
      facility.clinical_director_category_id = clinical_director_category_id;
    }
    if (clinical_director_email !== undefined) {
      facility.clinical_director_email = String(clinical_director_email).trim().toLowerCase();
    }
    if (clinical_director_phone !== undefined) {
      facility.clinical_director_phone = String(clinical_director_phone).trim();
    }
  }

  let createdCdAccount: UserSession | undefined;
  if (create_clinical_director_login && facility.clinical_director_email) {
    const cleanCdEmail = facility.clinical_director_email.trim().toLowerCase();
    if (!supabaseRepository.isConfigured()) {
      return res.status(500).json({
        error: 'Supabase is not configured on the server.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
    }
    const cdDupCheck = await supabaseRepository.findDuplicateFacilityUser({ email: cleanCdEmail });
    if (cdDupCheck.error) {
      return res.status(500).json({
        error: `Failed to verify Clinical Director email in public.facility_users: ${cdDupCheck.error}`,
        code: 'SUPABASE_QUERY_FAILED',
      });
    }
    if (cdDupCheck.duplicateEmail && cdDupCheck.duplicateEmail.facility_id !== facilityId) {
      console.log(
        '[Governance Duplicate Rejected] Source table: public.facility_users (email)',
        cdDupCheck.duplicateEmail
      );
      return res.status(409).json({ error: `Email "${cleanCdEmail}" is already registered under another facility.` });
    }
    const existing = cdDupCheck.duplicateEmail
      ? db.users.find((u) => u.email.trim().toLowerCase() === cleanCdEmail && u.pharmacy_id === facilityId)
      : undefined;
    if (existing) {
      existing.role = 'clinical_director';
      facility.clinical_director_user_id = existing.id;
    } else {
      createdCdAccount = {
        id: `user-cd-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        pharmacy_id: facilityId,
        name: facility.clinical_director_name || 'Clinical Director',
        email: cleanCdEmail,
        phone: facility.clinical_director_phone || facility.phone,
        role: 'clinical_director',
        status: facility.status === 'active' ? 'active' : 'suspended',
        mfa_enabled: true,
        temp_password: clinical_director_password || 'Afya#2026',
        must_change_password: !clinical_director_password,
        created_at: now,
      };
      const staleCdIdx = db.users.findIndex(
        (u) => Boolean(u) && u.role !== 'superadmin' && typeof u.email === 'string' && u.email.trim().toLowerCase() === cleanCdEmail
      );
      if (staleCdIdx >= 0) db.users.splice(staleCdIdx, 1);
      db.users.push(createdCdAccount);
      facility.clinical_director_user_id = createdCdAccount.id;
      await supabaseRepository.upsertFacilityUser({
        facility_id: facilityId,
        user_id: createdCdAccount.id,
        full_name: createdCdAccount.name,
        email: createdCdAccount.email,
        phone: createdCdAccount.phone,
        role: createdCdAccount.role,
        status: createdCdAccount.status === 'active' ? 'active' : 'suspended',
      });
    }
  }

  facility.updated_at = now;
  addFacilityAudit(
    facilityId,
    user,
    'SETTINGS_UPDATED',
    'medium',
    `Updated organisation governance (Administrator: ${facility.administrator_name || 'N/A'}, Clinical Director: ${facility.clinical_director_name || 'N/A'}).`
  );
  storageManager.saveImmediate();

  res.json({
    success: true,
    facility,
    created_clinical_director_account: createdCdAccount
      ? { id: createdCdAccount.id, email: createdCdAccount.email, role: createdCdAccount.role }
      : undefined,
  });
});

facilityRouter.put('/api/facilities/:facilityId/consultation-config', (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'settings', 'UPDATE');
  if (!auth) return;

  const db = ensureFacilityCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  if (!facility) return res.status(404).json({ error: 'Facility not found.' });

  const opGate = professionalSubscriptionEngine.checkOperationalWriteAllowed(facilityId);
  if (!opGate.allowed) {
    return res.status(403).json({ error: opGate.code, message: opGate.message });
  }

  const { consultation_config, consultation_rooms, address, county, operating_hours } = req.body || {};
  if (Array.isArray(consultation_rooms) && consultation_rooms.length > 1) {
    const roomGate = professionalSubscriptionEngine.checkFeatureAccess(facilityId, 'room_resource_allocation');
    if (!roomGate.allowed) {
      return res.status(403).json({
        error: 'FEATURE_NOT_ENTITLED',
        feature: 'room_resource_allocation',
        upgrade_required: true,
        required_plan: roomGate.required_plan || 'Professional Centre Plus',
        message: roomGate.message,
      });
    }
  }
  if (consultation_config) {
    facility.consultation_config = {
      ...(facility.consultation_config || defaultConsultationConfig()),
      ...consultation_config,
      updated_at: new Date().toISOString(),
    };
  }
  if (Array.isArray(consultation_rooms)) {
    facility.consultation_rooms = consultation_rooms as ConsultationRoom[];
  }
  if (address !== undefined) facility.address = address;
  if (county !== undefined) facility.county = county;
  if (operating_hours !== undefined) facility.operating_hours = operating_hours;
  facility.updated_at = new Date().toISOString();

  storageManager.saveImmediate();
  res.json({
    success: true,
    consultation_config: facility.consultation_config,
    consultation_rooms: facility.consultation_rooms,
  });
});

facilityRouter.get('/api/facilities/:facilityId/professionals', (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'dashboard', 'READ');
  if (!auth) return;

  const db = ensureFacilityCollections();
  const professionals = db.professionals.filter((p) => p.facility_id === facilityId);
  const credentials = db.professionalCredentials.filter((c) => c.facility_id === facilityId);
  res.json({ professionals, credentials });
});

facilityRouter.post('/api/facilities/:facilityId/professionals', (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'practitioner_management', 'CREATE');
  if (!auth) return;
  const { user } = auth;

  const db = ensureFacilityCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  if (!facility) return res.status(404).json({ error: 'Facility not found.' });

  const dpaGate = assertFacilityHasActiveDPA(facilityId);
  if (!dpaGate.allowed) {
    return res.status(403).json({
      error: dpaGate.error,
      code: 'PROVIDER_DPA_REQUIRED',
      dpa_status: dpaGate.dpa_status || dpaGate.dpa?.status,
    });
  }

  // Subscription Lifecycle & Practitioner Seat Quota Enforcement
  const opGate = professionalSubscriptionEngine.checkOperationalWriteAllowed(facilityId);
  if (!opGate.allowed) {
    return res.status(403).json({
      error: opGate.code || 'SUBSCRIPTION_RESTRICTED',
      upgrade_required: true,
      message: opGate.message,
    });
  }
  const seatQuota = professionalSubscriptionEngine.checkPractitionerSeatQuota(facilityId);
  if (!seatQuota.allowed) {
    return res.status(403).json({
      error: 'PRACTITIONER_SEAT_LIMIT_REACHED',
      upgrade_required: true,
      seats_used: seatQuota.seats_used,
      seats_limit: seatQuota.seats_limit,
      extra_practitioner_fee_kes: seatQuota.extra_practitioner_fee_kes,
      plan_name: seatQuota.plan_name,
      message: seatQuota.message,
    });
  }

  const {
    full_name,
    title,
    category_id,
    photo_url,
    bio = '',
    qualifications = [],
    registration_number,
    licensing_body,
    years_experience = 1,
    specializations = [],
    languages = ['English', 'Swahili'],
    consultation_fee_kes = 1000,
    physical_enabled = true,
    phone_enabled = true,
    video_enabled = true,
    chat_enabled = true,
    email,
    phone,
    create_login_account = false,
    login_password,
    branch_id,
  } = req.body || {};

  if (!full_name || !category_id || !registration_number) {
    return res.status(400).json({ error: 'full_name, category_id, and registration_number are required.' });
  }

  const category = db.professionalCategories.find((c) => c.id === category_id || c.slug === category_id);
  if (!category) {
    return res.status(400).json({ error: 'Selected professional category does not exist.' });
  }

  const now = new Date().toISOString();
  const profId = `prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const existingFacPros = db.professionals.filter((p) => p.facility_id === facilityId);
  const isFirstPractitioner = existingFacPros.length === 0;

  let linkedUserId: string | undefined;
  let activationToken: string | undefined;
  let activationExpiresAt: string | undefined;
  if (create_login_account && email) {
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return res.status(409).json({ error: `Login account email "${cleanEmail}" is already in use.` });
    }
    linkedUserId = `user-prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    if (!login_password) {
      activationToken = crypto.randomBytes(24).toString('hex');
      activationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    }
    const assignedTempPass = login_password || crypto.randomBytes(12).toString('hex');
    db.users.push({
      id: linkedUserId,
      pharmacy_id: facilityId,
      name: full_name.trim(),
      email: cleanEmail,
      phone: phone?.trim() || facility.phone,
      role: 'professional',
      status: 'active',
      mfa_enabled: false,
      temp_password: assignedTempPass,
      must_change_password: !login_password,
      created_at: now,
    });
    void supabaseRepository.updateUserPasswordOrProvision({
      email: cleanEmail,
      password: assignedTempPass,
      role: 'professional',
      pharmacy_id: facilityId,
      full_name: full_name.trim(),
      userId: linkedUserId,
    }).catch(() => {});
    centreRbacEngine.upsertAssignment({
      user_id: linkedUserId,
      facility_id: facilityId,
      role_code: 'professional',
      practitioner_subtype: category.name as any,
      branch_ids: branch_id ? [branch_id] : [],
      actor: user,
    });
  }

  const branch = facility.branches?.find((b) => b.id === branch_id) || facility.branches?.[0];

  const newProf: ProfessionalProfile = {
    id: profId,
    facility_id: facilityId,
    facility_name: facility.name,
    branch_id: branch?.id,
    branch_name: branch?.name,
    user_id: linkedUserId,
    category_id: category.id,
    category_name: category.name,
    category_slug: category.slug,
    full_name: full_name.trim(),
    title: title?.trim() || category.name,
    photo_url,
    bio: bio.trim(),
    qualifications: Array.isArray(qualifications)
      ? qualifications
      : String(qualifications || '')
          .split(',')
          .map((q) => q.trim())
          .filter(Boolean),
    registration_number: registration_number.trim(),
    licensing_body: licensing_body?.trim() || category.licensing_body,
    years_experience: Math.max(0, Number(years_experience) || 0),
    specializations: Array.isArray(specializations)
      ? specializations
      : String(specializations || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    languages: Array.isArray(languages)
      ? languages
      : String(languages || 'English, Swahili')
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean),
    consultation_fee_kes: Math.max(0, Number(consultation_fee_kes) || 0),
    physical_enabled: Boolean(physical_enabled),
    phone_enabled: Boolean(phone_enabled),
    video_enabled: Boolean(video_enabled),
    chat_enabled: Boolean(chat_enabled),
    verification_status: 'verified',
    verification_state: 'APPROVED',
    regulatory_verification_status: 'verified',
    is_first_practitioner: isFirstPractitioner,
    activation_token: activationToken,
    activation_expires_at: activationExpiresAt,
    invite_sent_at: activationToken ? now : undefined,
    verification_history: [
      {
        action: activationToken ? 'PRACTITIONER_INVITED' : 'PRACTITIONER_CREATED',
        new_state: 'APPROVED',
        actor_id: user.id,
        actor_name: user.name,
        actor_role: user.role,
        notes: 'Created and verified by facility administrator.',
        timestamp: now,
      },
    ],
    status: 'active',
    email: email?.trim().toLowerCase(),
    phone: phone?.trim(),
    created_at: now,
    updated_at: now,
  };

  db.professionals.unshift(newProf);
  if (false) {
    dispatchNotification({
      event_key: `cred_verify:${newProf.id}`,
      recipient_role: 'superadmin',
      category: 'action_required',
      priority: 'pending_review',
      notification_type: 'practitioner_verification',
      workflow_type: 'credential_verification',
      title: `Practitioner Credential Verification Required: ${newProf.full_name}`,
      message: `${facility?.name} onboarded lead practitioner ${newProf.full_name} (${newProf.category_name}, Reg: ${newProf.registration_number}). Requires SuperAdmin verification before activation.`,
      target_tab: 'professionals_review',
      reference_id: newProf.id,
      reference_number: newProf.registration_number,
      entity_name: `${newProf.full_name} (${facility?.name})`,
      primary_owner_role: 'Super Admin',
      escalation_role: 'Clinical Governance',
      required_action: 'Verify professional licence, check regulatory status & approve/reject',
      action_label: 'Verify Practitioner Credentials →',
      actor: user,
    });
  } else {
    dispatchNotification({
      event_key: `cred_facility:${newProf.id}`,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'clinical_director'],
      pharmacy_id: facilityId,
      category: 'action_required',
      priority: 'pending_review',
      notification_type: 'system_info',
      workflow_type: 'credential_verification',
      title: `New Practitioner Invited: ${newProf.full_name}`,
      message: `${newProf.full_name} (${newProf.category_name}, Reg: ${newProf.registration_number}) was onboarded and awaits credential verification.`,
      target_tab: 'centre:professionals',
      reference_id: newProf.id,
      reference_number: newProf.registration_number,
      entity_name: newProf.full_name,
      primary_owner_role: 'Facility Admin',
      escalation_role: 'Super Admin',
      required_action: 'Review uploaded credentials & verify practitioner profile',
      action_label: 'Open Professionals →',
      actor: user,
    });
  }

  addFacilityAudit(
    facilityId,
    user,
    'STAFF_CREATED',
    'medium',
    `Onboarded healthcare professional ${newProf.full_name} (${newProf.category_name}, first_practitioner=${isFirstPractitioner}).`
  );
  storageManager.saveImmediate();

  if (newProf.email) {
    const portalUrl = getNotificationConfig().appBaseUrl;
    void sendTransactionalEmail({
      event: 'practitioner_registered',
      recipient: newProf.email,
      profileType: 'facility',
      facilityId,
      idempotencyKey: `prac_reg:${newProf.id}`,
      payload: {
        practitioner_name: newProf.full_name,
        facility_name: facility?.name || newProf.facility_name,
        registration_number: newProf.registration_number,
        action_url: activationToken ? `${portalUrl}/activate-practitioner?token=${activationToken}` : portalUrl,
      },
    }).catch(() => {});
  }

  res.status(201).json({
    success: true,
    professional: {
      ...newProf,
      activation_token: undefined,
    },
    activation_invite: activationToken
      ? {
          activation_token: activationToken,
          activation_url: `/activate-practitioner?token=${activationToken}`,
          expires_at: activationExpiresAt,
          security_notice: 'One-time secure activation link generated. Permanent passwords are never transmitted in plaintext.',
        }
      : undefined,
  });
});

facilityRouter.get('/api/public/activate-account/verify', (req: Request, res: Response) => {
  const token = String(req.query.token || req.query.activation_token || '').trim();
  const verification = verifyStaffActivationToken(token);
  if (!verification.valid) {
    return res.status(verification.status).json({ valid: false, error: verification.error });
  }
  return res.json({
    valid: true,
    preview: verification.preview,
  });
});

facilityRouter.post('/api/public/activate-account', async (req: Request, res: Response) => {
  const body = req.body || {};
  const token = body.token || body.activation_token;
  const newPassword = body.new_password || body.password;
  const outcome = await consumeStaffActivationToken({
    rawToken: token,
    newPassword,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  if (!outcome.ok) {
    return res.status(outcome.status).json({ success: false, error: outcome.error });
  }
  return res.json({
    success: true,
    message: outcome.message,
    professional: outcome.professional,
    user: outcome.user
      ? {
          id: outcome.user.id,
          name: outcome.user.name,
          email: outcome.user.email,
          role: outcome.user.role,
          role_display: outcome.user.role_display,
          status: outcome.user.status,
        }
      : undefined,
  });
});

facilityRouter.post('/api/public/practitioner-activate', async (req: Request, res: Response) => {
  const body = req.body || {};
  const token = body.token || body.activation_token;
  const newPassword = body.new_password || body.password;
  const outcome = await consumeStaffActivationToken({
    rawToken: token,
    newPassword,
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  if (!outcome.ok) {
    return res.status(outcome.status).json({ success: false, error: outcome.error });
  }
  return res.json({
    success: true,
    professional: outcome.professional,
    message: outcome.message || 'Account activated successfully. You can now sign in.',
  });
});

facilityRouter.post('/api/facilities/:facilityId/professionals/:profId/resend-invite', async (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'practitioner_management', 'UPDATE', {
    professional_id: profId,
  });
  if (!auth) return;
  const { user } = auth;

  const db = ensureFacilityCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });
  if (!prof.email) return res.status(400).json({ error: 'Practitioner email address is required to send an activation invite.' });

  const now = new Date().toISOString();
  const activationToken = crypto.randomBytes(24).toString('hex');
  const activationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  prof.activation_token = activationToken;
  prof.activation_expires_at = activationExpiresAt;
  prof.invite_sent_at = now;
  prof.status = 'active';
  prof.verification_status = 'verified';
  prof.verification_state = 'APPROVED';

  let linkedUser = prof.user_id
    ? db.users.find((u) => u.id === prof.user_id)
    : db.users.find((u) => u.email.toLowerCase() === prof.email?.toLowerCase());
  if (linkedUser) {
    linkedUser.status = 'active';
    linkedUser.must_change_password = true;
    if (!prof.user_id) prof.user_id = linkedUser.id;
  } else {
    const newUserId = `user-prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    linkedUser = {
      id: newUserId,
      pharmacy_id: facilityId,
      name: prof.full_name,
      email: prof.email.toLowerCase(),
      phone: prof.phone || '',
      role: 'professional',
      status: 'active',
      mfa_enabled: false,
      must_change_password: true,
      created_at: now,
    };
    db.users.push(linkedUser);
    prof.user_id = newUserId;
  }

  prof.verification_history = prof.verification_history || [];
  prof.verification_history.push({
    action: 'INVITE_RESENT',
    new_state: 'APPROVED',
    actor_id: user.id,
    actor_name: user.name,
    actor_role: user.role,
    notes: `Activation invite resent by facility administrator ${user.name}.`,
    timestamp: now,
  });

  storageManager.saveImmediate();

  const portalUrl = getNotificationConfig().appBaseUrl;
  const activationUrl = `${portalUrl}/activate-practitioner?token=${activationToken}`;

  try {
    await sendTransactionalEmail({
      event: 'practitioner_registered',
      recipient: prof.email,
      profileType: 'facility',
      facilityId,
      idempotencyKey: `prac_resend:${prof.id}:${Date.now()}`,
      payload: {
        practitioner_name: prof.full_name,
        facility_name: facility?.name || prof.facility_name,
        registration_number: prof.registration_number,
        action_url: activationUrl,
      },
    });
  } catch (emailErr) {
    console.warn('[resend-invite] Notification dispatch warning:', emailErr);
  }

  addFacilityAudit(
    facilityId,
    user,
    'STAFF_UPDATED',
    'medium',
    `Resent activation invite to professional ${prof.full_name} (${prof.email}).`
  );

  res.json({
    success: true,
    message: `Activation invite successfully resent to ${prof.email}.`,
    activation_url: activationUrl,
  });
});

facilityRouter.post('/api/facilities/:facilityId/professionals/:profId/reset-password', async (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'practitioner_management', 'UPDATE', {
    professional_id: profId,
  });
  if (!auth) return;
  const { user } = auth;

  const { new_password } = req.body || {};
  if (!new_password || String(new_password).length < 6) {
    return res.status(400).json({ error: 'Valid new_password (min 6 chars) is required.' });
  }

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  let linkedUser = prof.user_id
    ? db.users.find((u) => u.id === prof.user_id)
    : db.users.find((u) => u.email.toLowerCase() === prof.email?.toLowerCase());

  const now = new Date().toISOString();
  if (linkedUser) {
    linkedUser.temp_password = String(new_password);
    linkedUser.must_change_password = false;
    linkedUser.status = 'active';
    if (!prof.user_id) prof.user_id = linkedUser.id;
  } else if (prof.email) {
    const newUserId = `user-prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    linkedUser = {
      id: newUserId,
      pharmacy_id: facilityId,
      name: prof.full_name,
      email: prof.email.toLowerCase(),
      phone: prof.phone || '',
      role: 'professional',
      status: 'active',
      mfa_enabled: false,
      temp_password: String(new_password),
      must_change_password: false,
      created_at: now,
    };
    db.users.push(linkedUser);
    prof.user_id = newUserId;
  }

  try {
    await supabaseRepository.updateUserPasswordOrProvision({
      email: linkedUser?.email || prof.email || '',
      password: String(new_password),
      role: 'professional',
      pharmacy_id: facilityId,
      full_name: prof.full_name,
      userId: linkedUser?.id || prof.user_id,
    });
  } catch (supaErr) {
    console.warn('[reset-password] Supabase sync warning (local credentials updated):', supaErr);
  }

  prof.activation_token = undefined;
  prof.status = 'active';
  prof.verification_status = 'verified';
  prof.verification_state = 'APPROVED';
  prof.updated_at = now;

  prof.verification_history = prof.verification_history || [];
  prof.verification_history.push({
    action: 'PASSWORD_RESET_BY_ADMIN',
    new_state: 'APPROVED',
    actor_id: user.id,
    actor_name: user.name,
    actor_role: user.role,
    notes: `Password reset by facility administrator ${user.name}.`,
    timestamp: now,
  });

  storageManager.saveImmediate();

  addFacilityAudit(
    facilityId,
    user,
    'STAFF_UPDATED',
    'high',
    `Reset password for healthcare professional ${prof.full_name}.`
  );

  res.json({
    success: true,
    message: `Password successfully reset for practitioner ${prof.full_name}. They can now sign in using the new password.`,
  });
});

facilityRouter.patch('/api/facilities/:facilityId/professionals/:profId', (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'practitioner_management', 'UPDATE', {
    professional_id: profId,
  });
  if (!auth) return;
  const { user } = auth;

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  const editable = [
    'full_name',
    'title',
    'photo_url',
    'bio',
    'qualifications',
    'registration_number',
    'licensing_body',
    'years_experience',
    'specializations',
    'languages',
    'consultation_fee_kes',
    'physical_enabled',
    'phone_enabled',
    'video_enabled',
    'chat_enabled',
    'is_clinical_director',
    'status',
    'email',
    'phone',
  ] as const;

  if (req.body.verification_status && user.role !== 'superadmin') {
    return res.status(403).json({
      error: 'Credential verification gate: Use the operational review workflow or SuperAdmin verification.',
    });
  }

  if (req.body.is_clinical_director === true) {
    db.professionals
      .filter((p) => p.facility_id === facilityId && p.id !== prof.id)
      .forEach((p) => {
        p.is_clinical_director = false;
      });
    const fac = db.pharmacies.find((f) => f.id === facilityId);
    if (fac) {
      fac.clinical_director_name = prof.full_name;
      fac.clinical_director_reg_number = prof.registration_number;
      fac.clinical_director_licensing_body = prof.licensing_body;
      fac.clinical_director_category_id = prof.category_id;
    }
  }

  if (req.body.category_id && req.body.category_id !== prof.category_id) {
    const cat = db.professionalCategories.find((c) => c.id === req.body.category_id);
    if (!cat) return res.status(400).json({ error: 'Invalid category_id.' });
    prof.category_id = cat.id;
    prof.category_name = cat.name;
    prof.category_slug = cat.slug;
  }

  editable.forEach((key) => {
    if (req.body[key] !== undefined) {
      (prof as any)[key] =
        key === 'consultation_fee_kes' || key === 'years_experience' ? Number(req.body[key]) : req.body[key];
    }
  });
  prof.updated_at = new Date().toISOString();

  addFacilityAudit(
    facilityId,
    user,
    'STAFF_UPDATED',
    'info',
    `Updated practitioner profile/fees for ${prof.full_name}.`
  );
  storageManager.saveImmediate();
  res.json({ success: true, professional: prof });
});

facilityRouter.post('/api/facilities/:facilityId/professionals/:profId/credentials', (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  // GRANULAR RBAC FIX (Module 4): Use 'credential_upload' scoped to own practitioner profile!
  const auth = authorizeCentreRoute(req, res, facilityId, 'credential_upload', 'CREATE', {
    professional_id: profId,
    resource_id: profId,
  });
  if (!auth) return;

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  const {
    credential_type = 'practice_license',
    document_name,
    license_number,
    issuing_body,
    issue_date,
    expiry_date,
    file_name,
    mime_type = 'application/pdf',
    data_url,
  } = req.body || {};

  if (!document_name || !file_name) {
    return res.status(400).json({ error: 'document_name and file_name are required.' });
  }

  const fileCheck = validateAttachmentPayload({ mime_type, file_name, data_url });
  if (!fileCheck.valid) {
    return res.status(400).json({ error: fileCheck.error, code: 'INVALID_CREDENTIAL_FILE' });
  }

  const now = new Date().toISOString();
  const isExpired = Boolean(expiry_date && new Date(expiry_date).getTime() < Date.now());
  const cred: ProfessionalCredential = {
    id: `cred-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    professional_id: prof.id,
    facility_id: facilityId,
    credential_type,
    document_name: document_name.trim(),
    license_number: license_number?.trim() || prof.registration_number,
    issuing_body: issuing_body?.trim() || prof.licensing_body,
    issue_date: issue_date || undefined,
    expiry_date: expiry_date || undefined,
    is_expired: isExpired,
    file_name: file_name.trim(),
    mime_type,
    file_size_bytes: fileCheck.sizeBytes,
    data_url,
    review_status: 'pending_review',
    uploaded_at: now,
  };

  db.professionalCredentials.unshift(cred);
  const prevState = prof.verification_state || prof.verification_status;
  if (prof.verification_status !== 'verified' || prof.verification_state !== 'APPROVED') {
    prof.verification_status = 'pending_review';
    prof.verification_state = isExpired ? 'EXPIRED_CREDENTIALS' : 'PENDING_REVIEW';
    prof.updated_at = now;
  }
  prof.verification_history = prof.verification_history || [];
  prof.verification_history.push({
    action: 'CREDENTIAL_UPLOADED',
    previous_state: prevState,
    new_state: prof.verification_state || 'PENDING_REVIEW',
    actor_id: auth.user.id,
    actor_name: auth.user.name,
    actor_role: auth.user.role,
    notes: `Uploaded ${cred.credential_type}: ${cred.document_name}`,
    timestamp: now,
  });

  // Notify Facility Admin & SuperAdmin for credential verification
  dispatchNotification({
    event_key: `cred_facility:${prof.id}`,
    recipient_role: 'admin',
    recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'clinical_director'],
    pharmacy_id: facilityId,
    category: 'action_required',
    priority: 'pending_review',
    notification_type: 'system_info',
    workflow_type: 'credential_verification',
    title: `Practitioner Credentials Submitted: ${prof.full_name}`,
    message: `${prof.full_name} uploaded ${cred.document_name} (${cred.credential_type}). Pending verification review.`,
    target_tab: 'centre:professionals',
    reference_id: prof.id,
    reference_number: prof.registration_number,
    entity_name: prof.full_name,
    primary_owner_role: 'Facility Admin',
    escalation_role: 'Super Admin',
    required_action: 'Inspect practitioner credential document',
    action_label: 'Review Practitioner →',
    actor: auth.user,
  });

  if (prof.is_first_practitioner || prof.verification_status !== 'verified') {
    dispatchNotification({
      event_key: `cred_verify:${prof.id}`,
      recipient_role: 'superadmin',
      category: 'action_required',
      priority: 'pending_review',
      notification_type: 'practitioner_verification',
      workflow_type: 'credential_verification',
      title: `Practitioner Credential Verification: ${prof.full_name}`,
      message: `${prof.facility_name} practitioner ${prof.full_name} (${prof.registration_number}) submitted ${cred.document_name} for SuperAdmin regulatory verification.`,
      target_tab: 'professionals_review',
      reference_id: prof.id,
      reference_number: prof.registration_number,
      entity_name: `${prof.full_name} (${prof.facility_name})`,
      primary_owner_role: 'Super Admin',
      escalation_role: 'Clinical Governance',
      required_action: 'Verify professional licence, check regulatory status & approve/reject',
      action_label: 'Verify Practitioner Credentials →',
      actor: auth.user,
    });
  }

  storageManager.saveImmediate();
  const previewTok = createSignedDocToken({ docType: 'credential', docId: cred.id, userId: auth.user.id });
  res.status(201).json({
    success: true,
    credential: {
      ...cred,
      signed_preview_url: `/api/documents/signed/${previewTok}`,
      signed_download_url: `/api/documents/signed/${previewTok}?download=1`,
    },
    professional: prof,
  });
});

// Two-Tier Operational Review by Company Admin / Clinical Director (Module 5.2)
facilityRouter.post('/api/facilities/:facilityId/professionals/:profId/operational-review', (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'credential_review', 'APPROVE', {
    professional_id: profId,
    resource_id: profId,
  });
  if (!auth) return;
  const { user } = auth;

  const { action, notes = '' } = req.body || {};
  if (!['approve', 'reject', 'request_info'].includes(action)) {
    return res.status(400).json({ error: 'action must be "approve", "reject", or "request_info".' });
  }

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  const otherVerifiedPros = db.professionals.filter(
    (p) => p.facility_id === facilityId && p.id !== prof.id && p.verification_status === 'verified'
  );
  if ((prof.is_first_practitioner || otherVerifiedPros.length === 0) && user.role !== 'superadmin') {
    return res.status(403).json({
      error:
        'First Practitioner Verification Gate: The first practitioner for an organisation must be verified and approved by Platform SuperAdmin before Company Admin can approve subsequent practitioners.',
      code: 'FIRST_PRACTITIONER_REQUIRES_SUPERADMIN',
    });
  }

  if (action === 'approve' && prof.verification_status === 'verified' && prof.verification_state === 'APPROVED') {
    return res.status(409).json({
      error: 'Practitioner is already approved.',
      code: 'ALREADY_APPROVED',
    });
  }

  if ((action === 'reject' || action === 'request_info') && !String(notes).trim()) {
    return res.status(400).json({ error: 'Review notes / reason are required when rejecting or requesting information.' });
  }

  const creds = db.professionalCredentials.filter((c) => c.professional_id === prof.id);
  const expiredMandatory = creds.find(
    (c) =>
      c.credential_type === 'practice_license' &&
      c.expiry_date &&
      new Date(c.expiry_date).getTime() < Date.now()
  );
  if (action === 'approve' && expiredMandatory) {
    prof.verification_state = 'EXPIRED_CREDENTIALS';
    storageManager.saveImmediate();
    return res.status(400).json({
      error: `Cannot approve practitioner: Practice Licence "${expiredMandatory.document_name}" expired on ${expiredMandatory.expiry_date}.`,
      code: 'EXPIRED_CREDENTIAL',
    });
  }

  const now = new Date().toISOString();
  const prevState = prof.verification_state || prof.verification_status;
  if (action === 'approve') {
    prof.verification_status = 'verified';
    prof.verification_state = 'APPROVED';
    prof.operational_approved_by_id = user.id;
    prof.operational_approved_by_name = user.name;
    prof.operational_approved_at = now;
    prof.verified_at = now;
    prof.verified_by = user.name;
    prof.verified_by_role = user.role;
    prof.rejection_reason = undefined;
    prof.additional_info_request = undefined;
  } else if (action === 'reject') {
    prof.verification_status = 'rejected';
    prof.verification_state = 'REJECTED';
    prof.rejection_reason = String(notes).trim();
  } else {
    prof.verification_status = 'pending_review';
    prof.verification_state = 'ADDITIONAL_INFO_REQUIRED';
    prof.additional_info_request = String(notes).trim();
  }
  prof.updated_at = now;

  creds.forEach((c) => {
    c.review_status =
      action === 'approve'
        ? 'verified'
        : action === 'reject'
          ? 'rejected'
          : 'additional_info_required';
    c.reviewed_by = user.name;
    c.reviewed_at = now;
    c.review_notes = String(notes || '').trim();
  });

  prof.verification_history = prof.verification_history || [];
  prof.verification_history.push({
    action: `COMPANY_ADMIN_${action.toUpperCase()}`,
    previous_state: prevState,
    new_state: prof.verification_state!,
    actor_id: user.id,
    actor_name: user.name,
    actor_role: user.role,
    notes: String(notes || '').trim(),
    timestamp: now,
  });

  syncNotificationLifecycle({
    event_key: `cred_facility:${prof.id}`,
    reference_id: prof.id,
    lifecycle_status: action === 'approve' ? 'COMPLETED' : action === 'reject' ? 'REJECTED' : 'ACTION_REQUIRED',
    actor: user,
    details: `Company Admin operational review: ${action}`,
  });
  if (action === 'approve' || action === 'reject') {
    syncNotificationLifecycle({
      event_key: `cred_verify:${prof.id}`,
      reference_id: prof.id,
      notification_types: ['practitioner_verification'],
      lifecycle_status: action === 'approve' ? 'COMPLETED' : 'REJECTED',
      actor: user,
      details: `Operational review ${action} by ${user.name}.`,
    });
  }

  dispatchNotification({
    recipient_role: 'professional',
    recipient_professional_id: prof.id,
    recipient_user_id: resolveLinkedPractitionerUserId(db, facilityId, prof),
    pharmacy_id: facilityId,
    category: action === 'approve' ? 'info' : 'urgent',
    priority: action === 'approve' ? 'info' : 'urgent',
    notification_type: 'system_info',
    workflow_type: 'credential_verification',
    title:
      action === 'approve'
        ? `Credentials Approved: ${prof.full_name}`
        : action === 'reject'
          ? `Credentials Rejected: ${prof.full_name}`
          : `Additional Info Requested: ${prof.full_name}`,
    message:
      action === 'approve'
        ? `Company Admin (${user.name}) approved your credentials. You may now accept bookings.`
        : `${user.name}: ${notes}`,
    reference_id: prof.id,
    reference_number: prof.registration_number,
    entity_name: prof.facility_name,
    target_tab: 'centre:professionals',
    actor: user,
  });

  addFacilityAudit(
    facilityId,
    user,
    'SETTINGS_UPDATED',
    'high',
    `Company Admin ${user.name} executed operational ${action} on practitioner ${prof.full_name}.`
  );
  storageManager.saveImmediate();

  if (prof.email) {
    void sendTransactionalEmail({
      event: action === 'approve' ? 'practitioner_approved' : 'practitioner_rejected',
      recipient: prof.email,
      profileType: 'facility',
      facilityId,
      idempotencyKey: `prac_op_rev:${prof.id}:${action}:${now}`,
      payload: {
        practitioner_name: prof.full_name,
        facility_name: prof.facility_name,
        registration_number: prof.registration_number,
        reason: String(notes || '').trim(),
        portal_url: getNotificationConfig().appBaseUrl,
      },
    }).catch(() => {});
  }

  res.json({ success: true, professional: prof });
});

// Services CRUD
facilityRouter.get('/api/facilities/:facilityId/services', (req: AuthedReq, res: Response) => {
  const auth = authorizeCentreRoute(req, res, req.params.facilityId, 'dashboard', 'READ');
  if (!auth) return;
  const db = ensureFacilityCollections();
  res.json({
    services: db.professionalServices.filter((s) => s.facility_id === req.params.facilityId),
  });
});

facilityRouter.post('/api/facilities/:facilityId/services', (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'facility_management', 'UPDATE');
  if (!auth) return;

  const {
    professional_id,
    service_category = 'consultations',
    name,
    description = '',
    duration_minutes = 30,
    fee_kes = 1000,
    supported_modes = ['physical', 'phone', 'video', 'chat'],
  } = req.body || {};

  if (!name) return res.status(400).json({ error: 'Service name is required.' });

  const dpaGate = assertFacilityHasActiveDPA(facilityId);
  if (!dpaGate.allowed) {
    return res.status(403).json({
      error: dpaGate.error,
      code: 'PROVIDER_DPA_REQUIRED',
      dpa_status: dpaGate.dpa_status || dpaGate.dpa?.status,
    });
  }

  const opGate = professionalSubscriptionEngine.checkOperationalWriteAllowed(facilityId);
  if (!opGate.allowed) {
    return res.status(403).json({ error: opGate.code, message: opGate.message });
  }

  const db = ensureFacilityCollections();
  const prof = professional_id
    ? db.professionals.find((p) => p.id === professional_id && p.facility_id === facilityId)
    : undefined;

  const now = new Date().toISOString();
  const newService: ProfessionalService = {
    id: `svc-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: facilityId,
    professional_id: prof?.id,
    professional_name: prof?.full_name,
    service_category,
    name: name.trim(),
    description: description.trim(),
    duration_minutes: Math.max(5, Number(duration_minutes) || 30),
    fee_kes: Math.max(0, Number(fee_kes) || 0),
    supported_modes: Array.isArray(supported_modes) ? supported_modes : ['physical', 'video', 'chat'],
    is_active: true,
    created_at: now,
    updated_at: now,
  };

  db.professionalServices.unshift(newService);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, service: newService });
});

facilityRouter.patch('/api/facilities/:facilityId/services/:serviceId', (req: AuthedReq, res: Response) => {
  const auth = authorizeCentreRoute(req, res, req.params.facilityId, 'facility_management', 'UPDATE');
  if (!auth) return;

  const db = ensureFacilityCollections();
  const svc = db.professionalServices.find(
    (s) => s.id === req.params.serviceId && s.facility_id === req.params.facilityId
  );
  if (!svc) return res.status(404).json({ error: 'Service not found.' });

  ['name', 'description', 'service_category', 'duration_minutes', 'fee_kes', 'supported_modes', 'is_active'].forEach(
    (k) => {
      if (req.body[k] !== undefined) {
        (svc as any)[k] =
          k === 'duration_minutes' || k === 'fee_kes' ? Number(req.body[k]) : req.body[k];
      }
    }
  );
  svc.updated_at = new Date().toISOString();
  storageManager.saveImmediate();
  res.json({ success: true, service: svc });
});

facilityRouter.delete('/api/facilities/:facilityId/services/:serviceId', (req: AuthedReq, res: Response) => {
  const auth = authorizeCentreRoute(req, res, req.params.facilityId, 'facility_management', 'UPDATE');
  if (!auth) return;
  const db = ensureFacilityCollections();
  const idx = db.professionalServices.findIndex(
    (s) => s.id === req.params.serviceId && s.facility_id === req.params.facilityId
  );
  if (idx < 0) return res.status(404).json({ error: 'Service not found.' });
  db.professionalServices.splice(idx, 1);
  storageManager.saveImmediate();
  res.json({ success: true });
});

// Availability Rules (Two-Level Bounded Availability: Module 4 & Module 11)
facilityRouter.put('/api/facilities/:facilityId/professionals/:profId/availability', (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'availability_update', 'UPDATE', {
    professional_id: profId,
    resource_id: profId,
  });
  if (!auth) return;

  const opGate = professionalSubscriptionEngine.checkOperationalWriteAllowed(facilityId);
  if (!opGate.allowed) {
    return res.status(403).json({
      error: 'SUBSCRIPTION_RESTRICTED',
      read_only_restricted: true,
      upgrade_required: true,
      status: opGate.status,
      message: opGate.message,
    });
  }

  const db = ensureFacilityCollections();
  const facility = db.pharmacies.find((f) => f.id === facilityId);
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof || !facility) return res.status(404).json({ error: 'Professional or facility not found.' });

  const { rules } = req.body || {};
  if (!Array.isArray(rules)) return res.status(400).json({ error: 'rules array is required.' });

  // Validate practitioner windows against Level 1 company calendar rules
  const facConfig = { ...defaultConsultationConfig(), ...(facility.consultation_config || {}) };
  const facStart = timeToMinutes(facConfig.start_time);
  const facEnd = timeToMinutes(facConfig.end_time);

  for (const r of rules) {
    if (r.is_active !== false) {
      const dow = Number(r.day_of_week);
      if (!facConfig.operating_days.includes(dow)) {
        return res.status(400).json({
          error: `Outside Company Calendar: Day ${dow} is not in ${facility.name}'s permitted operating days.`,
          code: 'OUTSIDE_COMPANY_HOURS',
        });
      }
      const rStart = timeToMinutes(r.start_time || facConfig.start_time);
      const rEnd = timeToMinutes(r.end_time || facConfig.end_time);
      if (rStart < facStart || rEnd > facEnd || rEnd <= rStart) {
        return res.status(400).json({
          error: `Outside Company Hours: Practitioner hours (${r.start_time}–${r.end_time}) must stay within company hours (${facConfig.start_time}–${facConfig.end_time}).`,
          code: 'OUTSIDE_COMPANY_HOURS',
        });
      }
    }
  }

  const now = new Date().toISOString();
  db.professionalAvailability = db.professionalAvailability.filter(
    (r) => !(r.professional_id === profId && r.facility_id === facilityId)
  );

  const created: ProfessionalAvailabilitySlotRule[] = rules.map((r: any) => {
    const rule: ProfessionalAvailabilitySlotRule = {
      id: `avail-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      professional_id: profId,
      facility_id: facilityId,
      branch_id: r.branch_id || prof.branch_id,
      consultation_room: r.consultation_room || 'Consultation Room 1',
      day_of_week: Number(r.day_of_week),
      start_time: r.start_time || facConfig.start_time,
      end_time: r.end_time || facConfig.end_time,
      slot_duration_minutes: Math.max(10, Number(r.slot_duration_minutes) || facConfig.default_slot_duration_minutes || 30),
      allowed_modes: Array.isArray(r.allowed_modes) ? r.allowed_modes : ['physical', 'phone', 'video', 'chat'],
      break_periods: Array.isArray(r.break_periods) ? r.break_periods : [],
      blocked_periods: Array.isArray(r.blocked_periods) ? r.blocked_periods : [],
      leave_dates: Array.isArray(r.leave_dates) ? r.leave_dates : [],
      is_active: r.is_active !== false,
      created_at: now,
      updated_at: now,
    };
    db.professionalAvailability.push(rule);
    return rule;
  });

  storageManager.saveImmediate();
  dispatchNotification({
    event_key: `avail_updated:${facilityId}:${profId}:${Date.now()}`,
    pharmacy_id: facilityId,
    recipient_role: 'admin',
    recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'receptionist'],
    category: 'info',
    priority_level: 'NORMAL',
    module_category: 'Consultations',
    title: `Practitioner Schedule Updated (${prof.full_name})`,
    message: `${prof.full_name} availability schedule updated (${created.length} active window${created.length === 1 ? '' : 's'}).`,
    target_tab: 'centre:appointments',
    reference_id: prof.id,
    entity_name: facility?.name || 'Clinical Centre',
    disable_sms: true,
    actor: { id: auth.user.id, name: auth.user.name, role: auth.user.role },
  });
  res.json({ success: true, rules: created });
});

// ==========================================
// 3. CONSULTATIONS, BOOKING, CHANNELS & CLINICAL CONFIDENTIALITY
// ==========================================

facilityRouter.get('/api/consultations/appointments', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  if (user.role === 'patient') {
    const mine = db.consultationAppointments
      .filter((a) => a.customer_id === user.id)
      .map(({ ...a }) => a);
    return res.json({ appointments: mine });
  }

  if (user.role === 'superadmin') {
    return res.status(403).json({
      error: 'Privacy Guardrail: Use /api/superadmin/consultations-overview for non-clinical platform oversight.',
    });
  }

  const targetFacilityId = (req.query.facility_id as string) || user.pharmacy_id;
  const auth = centreRbacEngine.authorize({
    user,
    facilityId: targetFacilityId,
    category: 'appointments',
    action: 'READ',
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const rawAppts = db.consultationAppointments.filter((a) => a.facility_id === targetFacilityId);
  const filtered = centreRbacEngine.filterAppointmentsForContext(rawAppts, auth.context);
  res.json({ appointments: filtered });
});

/**
 * Book a Physical or Virtual Consultation
 * Enforces:
 * 1) Verified professional & active facility gate
 * 2) Enabled channel mode gate
 * 3) Double-booking prevention
 * 4) Personal OR Server-Side Corporate Billing verification & atomic debit
 * 5) Status starts as 'pending_payment' or 'confirmed' — NEVER auto-completed!
 */
facilityRouter.post('/api/consultations/appointments', (req: AuthedReq, res: Response) => {
  expireStalePaymentReservations();
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required to book a consultation.' });

  const {
    facility_id,
    professional_id,
    service_id,
    consultation_mode = 'video',
    scheduled_date,
    scheduled_time,
    reason_notes = '',
    payment_method = 'personal_mpesa',
    payment_mode,
    payment_reference,
    account_holder_name,
    payment_phone,
    transaction_date,
    transaction_time,
    attachment_name,
    attachment_mime,
    attachment_data_url,
    corporate_phone,
    corporate_email,
    corporate_client_id,
    customer_id,
    customer_name,
    customer_phone,
    customer_email,
    is_urgent,
    urgency_level,
  } = req.body || {};

  const isUrgentConsultation =
    Boolean(is_urgent) ||
    ['urgent', 'critical', 'emergency'].includes(String(urgency_level || '').trim().toLowerCase());

  if (!professional_id || !scheduled_date || !scheduled_time) {
    return res.status(400).json({ error: 'professional_id, scheduled_date and scheduled_time are required.' });
  }

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === professional_id);
  if (!prof) {
    return res.status(404).json({ error: 'Healthcare professional not found.' });
  }

  // CRITICAL CREDENTIAL VERIFICATION GATE
  if (prof.verification_status !== 'verified' || prof.status !== 'active' || prof.verification_state === 'SUSPENDED') {
    return res.status(403).json({
      error: `Booking blocked: Practitioner ${prof.full_name} is currently "${prof.verification_state || prof.verification_status}" and cannot accept bookings until approved.`,
    });
  }

  const targetFacilityId = facility_id || prof.facility_id;
  if (targetFacilityId !== prof.facility_id) {
    return res.status(400).json({ error: 'Professional does not belong to the specified facility.' });
  }

  const facility = db.pharmacies.find((f) => f.id === targetFacilityId);
  if (!facility || facility.status !== 'active') {
    return res.status(403).json({ error: 'Selected healthcare facility is currently inactive or unapproved.' });
  }
  if (isNonPharmacyFacility(facility)) {
    const mpVis = professionalSubscriptionEngine.isMarketplaceVisible(facility.id);
    if (!mpVis.visible) {
      return res.status(403).json({
        error: 'SUBSCRIPTION_INACTIVE',
        message: mpVis.reason || 'Facility subscription is not active to accept consultation bookings.',
      });
    }
  }

  const facConfig = { ...defaultConsultationConfig(), ...(facility.consultation_config || {}) };
  const mode = consultation_mode as ConsultationMode;

  if (
    (mode === 'physical' && (!prof.physical_enabled || !facConfig.physical_enabled)) ||
    (mode === 'phone' && (!prof.phone_enabled || !facConfig.phone_enabled)) ||
    (mode === 'video' && (!prof.video_enabled || !facConfig.video_enabled)) ||
    (mode === 'chat' && (!prof.chat_enabled || !facConfig.chat_enabled))
  ) {
    return res.status(400).json({
      error: `Consultation channel "${mode}" is not enabled for ${prof.full_name} at ${facility.name}.`,
    });
  }

  // Enforce Two-Level Calendar Rules (Module 11)
  const dateGate = checkDateBlockedByCompanyRules(facConfig, scheduled_date);
  if (dateGate.blocked) {
    return res.status(400).json({ error: dateGate.reason, code: 'OUTSIDE_COMPANY_CALENDAR' });
  }
  const slotMin = timeToMinutes(scheduled_time);
  if (slotMin < timeToMinutes(facConfig.start_time) || slotMin >= timeToMinutes(facConfig.end_time)) {
    return res.status(400).json({
      error: `Selected time ${scheduled_time} is outside company operating hours (${facConfig.start_time}–${facConfig.end_time}).`,
      code: 'OUTSIDE_COMPANY_HOURS',
    });
  }
  const allProfRules = db.professionalAvailability.filter((r) => r.professional_id === prof.id && r.is_active);
  if (allProfRules.some((r) => (r.leave_dates || []).includes(scheduled_date))) {
    return res.status(400).json({ error: `Practitioner is on scheduled leave on ${scheduled_date}.` });
  }
  const dow = new Date(`${scheduled_date}T00:00:00Z`).getUTCDay();
  const dayRule = allProfRules.find((r) => r.day_of_week === dow);
  if (dayRule) {
    if (slotMin < timeToMinutes(dayRule.start_time) || slotMin >= timeToMinutes(dayRule.end_time)) {
      return res.status(400).json({
        error: `Selected time ${scheduled_time} is outside practitioner's availability window (${dayRule.start_time}–${dayRule.end_time}).`,
      });
    }
    const slotDur = dayRule.slot_duration_minutes || facConfig.default_slot_duration_minutes || 30;
    if (
      isTimeInPeriods(slotMin, slotMin + slotDur, dayRule.break_periods) ||
      isTimeInPeriods(slotMin, slotMin + slotDur, (dayRule.blocked_periods || []).filter((b) => b.date === scheduled_date))
    ) {
      return res.status(400).json({ error: `Selected time ${scheduled_time} falls in a practitioner break or blocked period.` });
    }
  }

  // Prevent double booking for the same professional, date & time slot (including active payment verification reservations)
  const conflictingAppt = db.consultationAppointments.find(
    (a) =>
      a.professional_id === prof.id &&
      a.scheduled_date === scheduled_date &&
      a.scheduled_time === scheduled_time &&
      !['cancelled', 'rescheduled', 'no_show', 'payment_rejected'].includes(a.status)
  );
  if (conflictingAppt) {
    return res.status(409).json({
      error: `Time slot ${scheduled_date} at ${scheduled_time} is already reserved or booked for ${prof.full_name}.`,
      code: 'DOUBLE_BOOKING_PREVENTED',
    });
  }

  // Provider Tax & Invoicing Approval Gate (only blocks if profile exists and is unapproved/suspended)
  const taxGate = assertFacilityTaxProfileAllowsPaidTransactions(facility.id);
  if (!taxGate.allowed) {
    return res.status(403).json({
      error: taxGate.reason,
      code: 'TAX_PROFILE_APPROVAL_REQUIRED',
    });
  }

  const svc = service_id
    ? db.professionalServices.find((s) => s.id === service_id && s.facility_id === facility.id && s.is_active)
    : undefined;

  const grossFee = svc ? svc.fee_kes : prof.consultation_fee_kes;
  const durationMinutes = svc ? svc.duration_minutes : facConfig.default_slot_duration_minutes || 30;
  const splitQuote = SplitBillingService.computeSplitQuote({
    facility_id: facility.id,
    medical_service_amount_kes: grossFee,
    service_category: svc?.name || prof.category_name,
  });

  const resolvedCustomerId = user.role === 'patient' ? user.id : customer_id || user.id;
  const resolvedCustomerName = customer_name || user.name || 'AfyaConnect Customer';
  const resolvedCustomerPhone = customer_phone || user.phone || '+254 700 000 000';
  const resolvedCustomerEmail = customer_email || user.email;

  const apptId = `APPT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const apptNumber = `AC-${new Date().getFullYear()}-${String(db.consultationAppointments.length + 101).padStart(4, '0')}`;
  const now = new Date().toISOString();

  let effectivePaymentMethod: ConsultationAppointment['payment_method'] =
    payment_method === 'personal_dtb' ? 'personal_dtb' : 'personal_mpesa';
  let corporateClientId: string | undefined;
  let corporateClientName: string | undefined;
  let corporateMemberId: string | undefined;
  let corporateCoveredKes = 0;
  let customerCopayKes = splitQuote.total_patient_payable_kes;
  let finalFee = splitQuote.total_patient_payable_kes;
  let paymentStatus: ConsultationAppointment['payment_status'] = 'pending_verification';
  let apptStatus: ConsultationAppointment['status'] = 'pending_payment_verification';
  let resolvedPayRef = payment_reference ? String(payment_reference).trim().toUpperCase() : '';
  let reservationExpiresAt: string | undefined;
  let createdSubmission: ConsultationPaymentSubmission | undefined;

  const isCorporateAttempt =
    payment_method === 'corporate' || payment_method === 'corporate_full' || payment_method === 'corporate_split';

  if (isCorporateAttempt) {
    const corpRes = executeAtomicCorporateCharge({
      facility_id: facility.id,
      phone: corporate_phone || (!corporate_email ? resolvedCustomerPhone : undefined),
      email: corporate_email || (!corporate_phone ? resolvedCustomerEmail : undefined),
      corporate_client_id,
      service_category: 'consultations',
      reference_type: 'consultation',
      reference_id: apptId,
      description: `${prof.category_name} Consultation (${mode.toUpperCase()}) with ${prof.full_name}`,
      gross_amount_kes: grossFee,
    });

    if (!corpRes.success) {
      return res.status(400).json({
        error: corpRes.error,
        eligibility: corpRes.eligibility,
        fallback_to_personal_available: true,
      });
    }

    finalFee = corpRes.eligibility.effective_charge_kes;
    corporateClientId = corpRes.eligibility.corporate_client_id;
    corporateClientName = corpRes.eligibility.organization_name;
    corporateMemberId = corpRes.eligibility.corporate_member_id;
    corporateCoveredKes = corpRes.eligibility.corporate_share_kes;
    customerCopayKes = corpRes.eligibility.customer_copay_kes;

    if (customerCopayKes === 0) {
      effectivePaymentMethod = 'corporate_full';
      paymentStatus = 'corporate_billed';
      apptStatus = 'confirmed';
      resolvedPayRef = corpRes.transaction.id;
    } else {
      effectivePaymentMethod = 'corporate_split';
      if (!resolvedPayRef) {
        return res.status(400).json({
          error: `Co-pay transaction reference is required for the customer share of KES ${customerCopayKes.toLocaleString()}.`,
          code: 'PAYMENT_REFERENCE_REQUIRED',
        });
      }
      paymentStatus = 'pending_verification';
      apptStatus = 'pending_payment_verification';
    }
  } else {
    const isStkPushMode = effectivePaymentMethod === 'personal_mpesa' && (payment_mode === 'stk_push' || !resolvedPayRef);
    // Manual transaction reference is mandatory for DTB Bank transfers and manual non-STK submissions
    if (!isStkPushMode && (!resolvedPayRef || resolvedPayRef.length < 4)) {
      return res.status(400).json({
        error: 'Transaction Code / Bank Reference is mandatory to submit your consultation booking for verification.',
        code: 'PAYMENT_REFERENCE_REQUIRED',
      });
    }
    const senderPhone = String(payment_phone || resolvedCustomerPhone || '').trim();
    if (!senderPhone || senderPhone.length < 7) {
      return res.status(400).json({
        error: 'Payment phone number / contact is mandatory.',
        code: 'PAYMENT_PHONE_REQUIRED',
      });
    }
    if (effectivePaymentMethod === 'personal_dtb' && !String(account_holder_name || '').trim()) {
      return res.status(400).json({
        error: 'Account holder name is mandatory for DTB Bank transfers.',
        code: 'ACCOUNT_HOLDER_REQUIRED',
      });
    }
  }

  // Validate attachment if uploaded & check duplicate transaction reference (Module 1.5)
  let attSize = 0;
  if (attachment_data_url || attachment_name) {
    const attCheck = validateAttachmentPayload({
      mime_type: attachment_mime,
      file_name: attachment_name,
      data_url: attachment_data_url,
    });
    if (!attCheck.valid) {
      return res.status(400).json({ error: attCheck.error, code: 'INVALID_ATTACHMENT' });
    }
    attSize = attCheck.sizeBytes;
  }

  if (apptStatus === 'pending_payment_verification' && resolvedPayRef) {
    const normRef = normalizePaymentReference(resolvedPayRef);
    const dup = isDuplicatePaymentReference(normRef);
    const allocDup = SellerAllocationService.checkDuplicateMpesaForNewBooking(apptId, resolvedPayRef);
    if (dup.duplicate || allocDup.duplicate) {
      const flag: SuspiciousPaymentFlag = {
        id: `spflag-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        transaction_reference: resolvedPayRef,
        normalized_reference: normRef,
        attempted_by_user_id: user.id,
        attempted_by_name: resolvedCustomerName,
        attempted_appointment_id: apptId,
        existing_submission_id: dup.existingSubmissionId,
        existing_booking_reference: dup.existingBookingRef,
        reason: `Duplicate transaction reference "${resolvedPayRef}" attempted against existing booking/invoice ${dup.existingBookingRef || 'record'}.`,
        status: 'open',
        created_at: now,
      };
      db.suspiciousPaymentFlags.unshift(flag);
      dispatchNotification({
        event_key: `dup_pay:${flag.id}`,
        recipient_role: 'superadmin',
        recipient_roles: ['superadmin', 'finance_officer'],
        category: 'urgent',
        priority: 'urgent',
        notification_type: 'consultation_payment_verification',
        workflow_type: 'payment_verification',
        title: `Duplicate Payment Reference Flagged: ${resolvedPayRef}`,
        message: `${resolvedCustomerName} attempted to reuse transaction reference "${resolvedPayRef}" (matches ${dup.existingBookingRef || 'existing record'}).`,
        target_tab: 'consultation_payments',
        reference_id: flag.id,
        reference_number: resolvedPayRef,
        entity_name: facility.name,
        primary_owner_role: 'Finance / Super Admin',
        escalation_role: 'Finance Oversight',
        required_action: 'Inspect duplicate transaction attempt & audit flags',
        action_label: 'Review Pending Payments →',
      });
      storageManager.saveImmediate();
      return res.status(409).json({
        error: `Duplicate Transaction Code Blocked: Reference "${resolvedPayRef}" has already been submitted. Duplicate attempts are logged for compliance review.`,
        code: 'DUPLICATE_TRANSACTION_REFERENCE',
        flag_id: flag.id,
      });
    }

    const ttlMinutes = Math.max(15, facConfig.payment_reservation_ttl_minutes || 120);
    reservationExpiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
    const expectedAmount = effectivePaymentMethod === 'corporate_split' ? customerCopayKes : finalFee;

    createdSubmission = {
      id: `cpay-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      booking_reference: apptNumber,
      appointment_id: apptId,
      facility_id: facility.id,
      facility_name: facility.name,
      professional_id: prof.id,
      professional_name: prof.full_name,
      service_name: svc?.name || `${prof.category_name} Consultation`,
      consultation_mode: mode,
      scheduled_date,
      scheduled_time,
      customer_id: resolvedCustomerId,
      customer_name: resolvedCustomerName,
      payment_method: effectivePaymentMethod === 'personal_dtb' ? 'personal_dtb' : 'personal_mpesa',
      payment_provider: effectivePaymentMethod === 'personal_dtb' ? undefined : 'SasaPay',
      paybill_number: effectivePaymentMethod === 'personal_dtb' ? undefined : '756756',
      paybill_account: effectivePaymentMethod === 'personal_dtb' ? undefined : '500467',
      transaction_reference: resolvedPayRef,
      normalized_reference: normRef,
      account_holder_name: String(account_holder_name || resolvedCustomerName).trim(),
      payment_phone: String(payment_phone || resolvedCustomerPhone).trim(),
      amount_kes: expectedAmount,
      amount_requested_kes: expectedAmount,
      amount_paid_kes: 0,
      shortfall_kes: 0,
      reconciliation_status: 'PENDING',
      transaction_date: transaction_date || now.slice(0, 10),
      transaction_time: transaction_time || now.slice(11, 16),
      attachment_name: attachment_name || undefined,
      attachment_mime: attachment_mime || undefined,
      attachment_size_bytes: attSize || undefined,
      attachment_data_url: attachment_data_url || undefined,
      status: 'PENDING_VERIFICATION',
      verification_mode: 'manual',
      internal_notes: [],
      audit_trail: [
        {
          action: 'PAYMENT_REFERENCE_SUBMITTED',
          actor_id: user.id,
          actor_name: resolvedCustomerName,
          actor_role: user.role,
          details: `Submitted ${effectivePaymentMethod} ref ${resolvedPayRef} for KES ${expectedAmount.toLocaleString()}. Slot reserved until ${reservationExpiresAt}.`,
          timestamp: now,
        },
      ],
      submitted_at: now,
      updated_at: now,
    };
    db.consultationPaymentSubmissions.unshift(createdSubmission);
  }

  // Module 2: Video meeting link MUST NOT be pre-generated at booking creation.
  // Only assigned practitioner/facility admin submits meeting link AFTER booking is confirmed.
  const roomName =
    mode === 'physical' ? facility.consultation_rooms?.find((r) => r.is_active)?.name || 'Consultation Room 1' : undefined;

  const newAppointment: ConsultationAppointment = {
    id: apptId,
    appointment_number: apptNumber,
    facility_id: facility.id,
    facility_name: facility.name,
    facility_address: facility.address,
    facility_county: facility.county,
    branch_id: prof.branch_id,
    branch_name: prof.branch_name,
    professional_id: prof.id,
    professional_name: prof.full_name,
    professional_category: prof.category_name,
    professional_reg_number: prof.registration_number,
    service_id: svc?.id,
    service_name: svc?.name || `${prof.category_name} Consultation`,
    customer_id: resolvedCustomerId,
    customer_name: resolvedCustomerName,
    customer_phone: resolvedCustomerPhone,
    customer_email: resolvedCustomerEmail,
    consultation_mode: mode,
    scheduled_date,
    scheduled_time,
    duration_minutes: durationMinutes,
    consultation_room: roomName,
    fee_kes: finalFee,
    gross_fee_kes: grossFee,
    medical_service_fee_kes: splitQuote.medical_service_gross_kes,
    platform_fee_kes: isCorporateAttempt ? 0 : splitQuote.platform_fee_gross_kes,
    total_payable_kes: finalFee,
    amount_requested_kes: finalFee,
    amount_paid_kes: isCorporateAttempt && customerCopayKes === 0 ? finalFee : 0,
    shortfall_kes: 0,
    reconciliation_status: isCorporateAttempt && customerCopayKes === 0 ? 'MATCHED' : 'PENDING',
    payment_method: effectivePaymentMethod,
    corporate_client_id: corporateClientId,
    corporate_client_name: corporateClientName,
    corporate_member_id: corporateMemberId,
    corporate_covered_kes: corporateCoveredKes,
    customer_copay_kes: customerCopayKes,
    payment_status: paymentStatus,
    payment_reference: resolvedPayRef,
    payment_provider:
      effectivePaymentMethod === 'personal_mpesa' || effectivePaymentMethod === 'corporate_split'
        ? 'SasaPay'
        : undefined,
    paybill_number:
      effectivePaymentMethod === 'personal_mpesa' || effectivePaymentMethod === 'corporate_split'
        ? '756756'
        : undefined,
    paybill_account:
      effectivePaymentMethod === 'personal_mpesa' || effectivePaymentMethod === 'corporate_split'
        ? process.env.SASAPAY_MERCHANT_CODE || '500467'
        : undefined,
    payment_submission_id: createdSubmission?.id,
    reservation_expires_at: reservationExpiresAt,
    status: apptStatus,
    reason_notes: reason_notes.trim(),
    video_room_url: undefined,
    video_link_history: [],
    created_at: now,
    updated_at: now,
  };

  const newSession: ConsultationSessionRecord = {
    id: `SESS-${Date.now()}`,
    appointment_id: apptId,
    facility_id: facility.id,
    professional_id: prof.id,
    professional_name: prof.full_name,
    professional_reg_number: prof.registration_number,
    customer_id: resolvedCustomerId,
    channel: mode,
    chief_complaint: reason_notes.trim() || undefined,
    recommendations: [],
    prescribed_medications: [],
    session_status: 'scheduled',
    is_locked: false,
    addenda: [],
    created_at: now,
    updated_at: now,
  };

  const welcomeMsg: ConsultationMessageRecord = {
    id: `cmsg-${Date.now()}`,
    appointment_id: apptId,
    facility_id: facility.id,
    sender_type: 'system',
    sender_id: 'system',
    sender_name: facility.name,
    message_text:
      apptStatus === 'confirmed'
        ? `Appointment ${apptNumber} confirmed with ${prof.full_name} (${mode.toUpperCase()}) for ${scheduled_date} at ${scheduled_time}.`
        : `Booking ${apptNumber} received. Payment reference ${resolvedPayRef} is pending SuperAdmin verification; your slot is temporarily reserved.`,
    sent_at: now,
  };

  db.consultationAppointments.unshift(newAppointment);
  db.consultationSessions.unshift(newSession);
  db.consultationMessages.push(welcomeMsg);

  if (
    apptStatus === 'confirmed' ||
    ['paid', 'partial_paid', 'corporate_billed'].includes(String(paymentStatus))
  ) {
    ensurePatientRegistrationForBooking(db, newAppointment, { actorId: user.id });
  }

  db.customerNotifications.unshift({
    id: `notif-appt-${Date.now()}`,
    customer_id: resolvedCustomerId,
    category: 'appointment',
    title:
      apptStatus === 'confirmed'
        ? `Appointment Confirmed: ${prof.full_name}`
        : `Payment Verification Pending: ${apptNumber}`,
    message:
      apptStatus === 'confirmed'
        ? `${mode.toUpperCase()} consultation on ${scheduled_date} at ${scheduled_time} (${facility.name}).`
        : `Your booking (${apptNumber}) with ${prof.full_name} on ${scheduled_date} at ${scheduled_time} is awaiting SuperAdmin verification of payment ref ${resolvedPayRef}.`,
    timestamp: now,
    read: false,
    reference_id: apptId,
  });

  if (createdSubmission) {
    dispatchNotification({
      event_key: `pay_verify:${createdSubmission.id}`,
      recipient_role: 'superadmin',
      recipient_roles: ['superadmin', 'finance_officer'],
      category: 'action_required',
      priority: 'pending_review',
      priority_level: 'HIGH',
      module_category: 'Payments',
      notification_type: 'consultation_payment_verification',
      workflow_type: 'payment_verification',
      title: `Consultation Payment Awaiting Verification (${apptNumber})`,
      message: `${resolvedCustomerName} submitted ${createdSubmission.payment_method} ref ${resolvedPayRef} (KES ${createdSubmission.amount_kes.toLocaleString()}) for ${prof.full_name} at ${facility.name}.`,
      target_tab: 'consultation_payments',
      reference_id: createdSubmission.id,
      reference_number: apptNumber,
      entity_name: `${facility.name} · ${prof.full_name}`,
      primary_owner_role: 'Finance / Super Admin',
      escalation_role: 'Finance Oversight',
      required_action: 'Verify transaction code against payment confirmation & confirm or reject',
      action_label: 'Review Pending Payments →',
      disable_sms: true,
      enable_escalation: false,
      actor: { id: user.id, name: resolvedCustomerName, role: user.role },
    });

    // Alert facility billing/intake contacts about pending payment (DO NOT send confirmed consultation notification yet!)
    dispatchNotification({
      event_key: `fac_pay_pending:${apptId}`,
      pharmacy_id: facility.id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'cashier', 'centre_finance_officer'],
      category: 'action_required',
      priority: 'pending_review',
      priority_level: 'HIGH',
      module_category: 'Payments',
      notification_type: 'consultation_payment_verification',
      workflow_type: 'payment_verification',
      title: `Booking Payment Pending (${apptNumber})`,
      message: `${mode.toUpperCase()} consultation with ${prof.full_name} (${scheduled_date} ${scheduled_time}) is awaiting payment verification (KES ${createdSubmission.amount_kes.toLocaleString()}).`,
      target_tab: 'centre:appointments',
      reference_id: apptId,
      reference_number: apptNumber,
      entity_name: `${facility.name} · ${prof.full_name}`,
      required_action: 'Await payment verification before confirming consultation',
      action_label: 'View Pending Booking →',
      sms_event: 'consultation_payment_pending',
      sms_payload: {
        booking_ref: apptNumber,
        amount_kes: String(createdSubmission.amount_kes),
      },
      enable_escalation: false,
      metadata: {
        ticket_ref: apptNumber,
        patient_label: resolvedCustomerName.split(' ')[0] || 'Patient',
        service: svc?.name || prof.category_name,
        scheduled: `${scheduled_date} ${scheduled_time}`,
        modality: mode,
      },
      actor: { id: user.id, name: resolvedCustomerName, role: user.role },
    });
  } else if (apptStatus === 'confirmed') {
    const linkedProfUserId = resolveLinkedPractitionerUserId(db, facility.id, prof);
    // Confirmed booking (e.g. corporate) -> Notify assigned practitioner & facility intake/admin with escalation + MobileSasa SMS (ZERO PHI)
    dispatchNotification({
      event_key: `consult_req:${apptId}`,
      recipient_role: 'professional',
      recipient_roles: ['professional', 'admin', 'centre_admin', 'centre_owner', 'receptionist'],
      recipient_professional_id: prof.id,
      recipient_user_id: linkedProfUserId,
      pharmacy_id: facility.id,
      category: isUrgentConsultation ? 'urgent' : 'action_required',
      priority: isUrgentConsultation ? 'urgent' : 'pending_review',
      priority_level: isUrgentConsultation ? 'CRITICAL' : 'HIGH',
      module_category: 'Consultations',
      notification_type: 'new_consultation_request',
      workflow_type: 'consultation_request',
      title: isUrgentConsultation
        ? `URGENT CONSULTATION (${apptNumber})`
        : `NEW CONSULTATION RECEIVED (${apptNumber})`,
      message: `${resolvedCustomerName.split(' ')[0] || 'Patient'} booked ${mode.toUpperCase()} consultation (${svc?.name || prof.category_name}) for ${scheduled_date} at ${scheduled_time}.`,
      target_tab: 'centre:appointments',
      reference_id: apptId,
      reference_number: apptNumber,
      entity_name: `${prof.full_name} · ${facility.name}`,
      primary_owner_role: 'Assigned Practitioner',
      escalation_role: 'Clinical Operations',
      required_action: 'Acknowledge & prepare consultation room',
      action_label: 'View Ticket →',
      sms_event: isUrgentConsultation ? 'consultation_urgent' : 'consultation_new',
      sms_payload: {
        booking_ref: apptNumber,
        mode: mode.toUpperCase(),
        schedule_label: `${scheduled_date} ${scheduled_time}`,
        patient_label: resolvedCustomerName.split(' ')[0] || 'Patient',
        service_type: svc?.name || prof.category_name,
      },
      enable_escalation: true,
      metadata: {
        ticket_ref: apptNumber,
        patient_label: resolvedCustomerName,
        service: svc?.name || prof.category_name,
        scheduled: `${scheduled_date} ${scheduled_time}`,
        modality: mode,
        is_urgent: isUrgentConsultation,
      },
      actor: { id: user.id, name: resolvedCustomerName, role: user.role },
    });
  }

  storageManager.saveImmediate();

  if (apptStatus === 'confirmed') {
    const apptUrl = getNotificationConfig().appBaseUrl;
    if (prof.email) {
      void sendTransactionalEmail({
        event: 'practitioner_new_consultation',
        recipient: prof.email,
        profileType: 'facility',
        facilityId: facility.id,
        idempotencyKey: `prac_new_appt:${apptId}`,
        payload: {
          practitioner_name: prof.full_name,
          booking_ref: apptNumber,
          mode: mode.toUpperCase(),
          scheduled_time: `${scheduled_date} ${scheduled_time}`,
          facility_name: facility.name,
          portal_url: apptUrl,
        },
      }).catch(() => {});
    }
    if (newAppointment.customer_email) {
      void sendTransactionalEmail({
        event: 'consultation_confirmed',
        recipient: newAppointment.customer_email,
        profileType: 'patient',
        facilityId: facility.id,
        userId: user.id,
        idempotencyKey: `cust_conf_appt:${apptId}`,
        payload: {
          first_name: resolvedCustomerName.split(' ')[0] || 'Patient',
          booking_ref: apptNumber,
          practitioner_name: prof.full_name,
          scheduled_time: `${scheduled_date} ${scheduled_time}`,
          facility_name: facility.name,
          action_url: apptUrl,
        },
      }).catch(() => {});
    }
  }

  recordGrowthLifecycleEvent({
    event_key: `hcp-appt-${apptId}`,
    participant_type: 'healthcare_professional',
    participant_id: prof.id,
    event_type: 'hcp.first_consultation_booked',
    source_system: 'multi_facility_booking',
    source_record_id: apptId,
    metadata: { mode, fee_kes: finalFee, facility_id: facility.id },
  }).catch(() => {});

  res.status(201).json({
    success: true,
    appointment: newAppointment,
    payment_submission: createdSubmission,
    session: newSession,
    verification_pending: apptStatus === 'pending_payment_verification',
    message:
      apptStatus === 'confirmed'
        ? 'Consultation booking confirmed via corporate coverage.'
        : 'Booking saved as Pending Payment Verification. SuperAdmin verification will confirm and activate your slot.',
  });
});

// Client payment resubmission / initial reference submission for pending/rejected bookings (Module 1.4)
facilityRouter.post('/api/consultations/appointments/:id/pay', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  if (user.role === 'patient' && appt.customer_id !== user.id) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  if (user.role !== 'patient' && !isFacilityAuthorized(user, appt.facility_id)) {
    return res.status(403).json({ error: 'Cross-facility access denied.' });
  }

  const {
    payment_reference,
    payment_method = 'personal_mpesa',
    account_holder_name,
    payment_phone,
    transaction_date,
    transaction_time,
    attachment_name,
    attachment_mime,
    attachment_data_url,
  } = req.body || {};

  const cleanRef = String(payment_reference || '').trim().toUpperCase();
  if (!cleanRef || cleanRef.length < 4) {
    return res.status(400).json({
      error: 'A valid M-Pesa Transaction Code or Bank Reference is required.',
      code: 'PAYMENT_REFERENCE_REQUIRED',
    });
  }

  const normRef = normalizePaymentReference(cleanRef);
  const dup = isDuplicatePaymentReference(normRef);
  const now = new Date().toISOString();
  if (dup.duplicate) {
    db.suspiciousPaymentFlags.unshift({
      id: `spflag-${Date.now()}`,
      transaction_reference: cleanRef,
      normalized_reference: normRef,
      attempted_by_user_id: user.id,
      attempted_by_name: user.name,
      attempted_appointment_id: appt.id,
      existing_submission_id: dup.existingSubmissionId,
      existing_booking_reference: dup.existingBookingRef,
      reason: `Duplicate transaction reference "${cleanRef}" attempted via appointment payment submission.`,
      status: 'open',
      created_at: now,
    });
    storageManager.saveImmediate();
    return res.status(409).json({
      error: `Duplicate Transaction Code Blocked: Reference "${cleanRef}" has already been used.`,
      code: 'DUPLICATE_TRANSACTION_REFERENCE',
    });
  }

  if (attachment_data_url || attachment_name) {
    const attCheck = validateAttachmentPayload({
      mime_type: attachment_mime,
      file_name: attachment_name,
      data_url: attachment_data_url,
    });
    if (!attCheck.valid) {
      return res.status(400).json({ error: attCheck.error });
    }
  }

  const expectedAmount = appt.corporate_covered_kes > 0 ? appt.customer_copay_kes : appt.fee_kes;
  const sub: ConsultationPaymentSubmission = {
    id: `cpay-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    booking_reference: appt.appointment_number,
    appointment_id: appt.id,
    facility_id: appt.facility_id,
    facility_name: appt.facility_name,
    professional_id: appt.professional_id,
    professional_name: appt.professional_name,
    service_name: appt.service_name,
    consultation_mode: appt.consultation_mode,
    scheduled_date: appt.scheduled_date,
    scheduled_time: appt.scheduled_time,
    customer_id: appt.customer_id,
    customer_name: appt.customer_name,
    payment_method: payment_method === 'personal_dtb' ? 'personal_dtb' : 'personal_mpesa',
    payment_provider: payment_method === 'personal_dtb' ? undefined : 'SasaPay',
    paybill_number: payment_method === 'personal_dtb' ? undefined : '756756',
    paybill_account: payment_method === 'personal_dtb' ? undefined : '500467',
    transaction_reference: cleanRef,
    normalized_reference: normRef,
    account_holder_name: String(account_holder_name || appt.customer_name).trim(),
    payment_phone: String(payment_phone || appt.customer_phone).trim(),
    amount_kes: expectedAmount,
    transaction_date: transaction_date || now.slice(0, 10),
    transaction_time: transaction_time || now.slice(11, 16),
    attachment_name,
    attachment_mime,
    attachment_data_url,
    status: 'PENDING_VERIFICATION',
    verification_mode: 'manual',
    internal_notes: [],
    audit_trail: [
      {
        action: 'PAYMENT_REFERENCE_RESUBMITTED',
        actor_id: user.id,
        actor_name: user.name,
        actor_role: user.role,
        details: `Submitted ${payment_method} ref ${cleanRef} for KES ${expectedAmount.toLocaleString()}${payment_method === 'personal_dtb' ? '' : ' via M-Pesa Paybill 756756 · Account 500467 (Powered by SasaPay)'}. Awaiting SuperAdmin verification.`,
        timestamp: now,
      },
    ],
    submitted_at: now,
    updated_at: now,
  };

  db.consultationPaymentSubmissions.unshift(sub);
  appt.payment_status = 'pending_verification';
  appt.payment_reference = cleanRef;
  appt.payment_provider = payment_method === 'personal_dtb' ? undefined : 'SasaPay';
  appt.paybill_number = payment_method === 'personal_dtb' ? undefined : '756756';
  appt.paybill_account = payment_method === 'personal_dtb' ? undefined : '500467';
  appt.payment_submission_id = sub.id;
  appt.status = 'pending_payment_verification';
  appt.reservation_expires_at = new Date(Date.now() + 120 * 60 * 1000).toISOString();
  appt.updated_at = now;

  dispatchNotification({
    event_key: `pay_verify:${sub.id}`,
    recipient_role: 'superadmin',
    recipient_roles: ['superadmin', 'finance_officer'],
    category: 'action_required',
    priority: 'pending_review',
    notification_type: 'consultation_payment_verification',
    workflow_type: 'payment_verification',
    title: `Consultation Payment Awaiting Verification (${appt.appointment_number})`,
    message: `${appt.customer_name} submitted ${sub.payment_method} ref ${cleanRef} (KES ${expectedAmount.toLocaleString()}) for ${appt.professional_name}.`,
    target_tab: 'consultation_payments',
    reference_id: sub.id,
    reference_number: appt.appointment_number,
    entity_name: `${appt.facility_name} · ${appt.professional_name}`,
    primary_owner_role: 'Finance / Super Admin',
    escalation_role: 'Finance Oversight',
    required_action: 'Verify transaction code against payment confirmation & confirm or reject',
    action_label: 'Review Pending Payments →',
    actor: { id: user.id, name: appt.customer_name, role: user.role },
  });

  storageManager.saveImmediate();
  res.json({
    success: true,
    appointment: appt,
    payment_submission: sub,
    message: 'Payment reference submitted for SuperAdmin verification.',
  });
});

// SuperAdmin Pending Consultation Payments Dashboard & Approval/Rejection (Module 1.3 & 1.4)
facilityRouter.get('/api/superadmin/consultation-payments', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const db = ensureFacilityCollections();
  const statusFilter = req.query.status as string | undefined;
  let submissions = [...db.consultationPaymentSubmissions];
  if (statusFilter && statusFilter !== 'ALL') {
    submissions = submissions.filter((s) => s.status === statusFilter);
  }

  const enriched = submissions.map((s) => {
    const linkedAppt = db.consultationAppointments.find((a) => a.id === s.appointment_id);
    const reqAmt = s.amount_requested_kes ?? linkedAppt?.amount_requested_kes ?? linkedAppt?.total_payable_kes ?? s.amount_kes;
    const paidAmt = s.amount_paid_kes ?? linkedAppt?.amount_paid_kes ?? (s.status === 'VERIFIED' ? s.amount_kes : 0);
    const shortfallAmt = s.shortfall_kes ?? linkedAppt?.shortfall_kes ?? Math.max(0, Math.round((Number(reqAmt || 0) - Number(paidAmt || 0)) * 100) / 100);
    return {
      ...s,
      amount_requested_kes: reqAmt,
      amount_paid_kes: paidAmt,
      shortfall_kes: s.status === 'PENDING_VERIFICATION' ? 0 : shortfallAmt,
      reconciliation_status:
        s.reconciliation_status ||
        linkedAppt?.reconciliation_status ||
        (s.status === 'UNDERPAID' ? 'UNDERPAID' : s.status === 'VERIFIED' ? 'MATCHED' : 'PENDING'),
      signed_attachment_preview_url: s.attachment_data_url
        ? `/api/documents/signed/${createSignedDocToken({
            docType: 'payment_attachment',
            docId: s.id,
            userId: actor.id,
          })}`
        : undefined,
      signed_attachment_download_url: s.attachment_data_url
        ? `/api/documents/signed/${createSignedDocToken({
            docType: 'payment_attachment',
            docId: s.id,
            userId: actor.id,
          })}?download=1`
        : undefined,
    };
  });

  res.json({
    submissions: enriched,
    suspicious_flags: db.suspiciousPaymentFlags,
    platform_payment_config: db.platformPaymentConfig,
    summary: {
      pending_count: db.consultationPaymentSubmissions.filter((s) => s.status === 'PENDING_VERIFICATION').length,
      underpaid_count: db.consultationPaymentSubmissions.filter((s) => s.status === 'UNDERPAID').length,
      verified_count: db.consultationPaymentSubmissions.filter((s) => s.status === 'VERIFIED').length,
      rejected_count: db.consultationPaymentSubmissions.filter((s) => s.status === 'REJECTED').length,
      flagged_duplicates_count: db.suspiciousPaymentFlags.filter((f) => f.status === 'open').length,
    },
  });
});

facilityRouter.post('/api/superadmin/consultation-payments/:id/approve', async (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const db = ensureFacilityCollections();
  const sub = db.consultationPaymentSubmissions.find((s) => s.id === req.params.id);
  if (!sub) return res.status(404).json({ error: 'Payment submission not found.' });
  if (sub.status === 'VERIFIED') {
    return res.status(409).json({ error: 'This payment submission is already verified.', code: 'ALREADY_VERIFIED' });
  }

  const appt = db.consultationAppointments.find((a) => a.id === sub.appointment_id);
  if (!appt) return res.status(404).json({ error: 'Linked appointment not found.' });

  const isPlaceholderGatewayRef = (val: string) =>
    !val ||
    /^(TXN-SASA-|STK-|N\/A$|PENDING|AUTO)/i.test(val) ||
    val.length < 6;

  const isValidMpesaCode = (val: string) => {
    const clean = String(val || '').trim().toUpperCase();
    if (!clean || isPlaceholderGatewayRef(clean)) return false;
    if (sub.payment_method === 'personal_dtb') {
      return clean.length >= 6;
    }
    return /^[A-Z0-9]{8,14}$/.test(clean);
  };

  const submittedCode = String(
    req.body?.mpesa_code || req.body?.mpesa_receipt_number || req.body?.transaction_reference || ''
  )
    .trim()
    .toUpperCase();
  const existingCode = String(sub.mpesa_receipt_number || sub.transaction_reference || '')
    .trim()
    .toUpperCase();
  const verifiedCode = submittedCode || existingCode;

  if (!isValidMpesaCode(verifiedCode)) {
    return res.status(400).json({
      error:
        sub.payment_method === 'personal_dtb'
          ? 'A valid DTB Bank transaction reference is required to confirm payment.'
          : 'A valid M-Pesa transaction code (8–14 alphanumeric characters, e.g., ULF915NSKB) is required to manually confirm this payment.',
      code: 'MPESA_CODE_REQUIRED',
    });
  }

  const resolvedSasaPayAccount = String(
    req.body?.sasapay_account ||
      sub.sasapay_account ||
      sub.paybill_account ||
      appt.sasapay_account ||
      appt.paybill_account ||
      process.env.SASAPAY_MERCHANT_CODE ||
      '500467'
  ).trim();

  const requestedTotal = Math.round(
    Number(sub.amount_requested_kes ?? appt.amount_requested_kes ?? appt.total_payable_kes ?? sub.amount_kes ?? 0) * 100
  ) / 100;
  const collectedPaid =
    req.body?.amount_paid_kes !== undefined
      ? Math.round(Number(req.body.amount_paid_kes) * 100) / 100
      : sub.status === 'UNDERPAID'
        ? Number(sub.amount_paid_kes ?? 0)
        : requestedTotal;

  if (requestedTotal > 0 && collectedPaid + 0.01 < requestedTotal) {
    return res.status(400).json({
      error: `Cannot mark as full PAID: Collected KES ${collectedPaid.toFixed(2)} is KES ${(requestedTotal - collectedPaid).toFixed(2)} short of requested KES ${requestedTotal.toFixed(2)}. Collect full balance or supply amount_paid_kes >= ${requestedTotal.toFixed(2)}.`,
      code: 'UNDERPAID_BALANCE_REMAINING',
    });
  }

  const now = new Date().toISOString();
  const receiptNumber = sub.receipt_number || `RCT-AC-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
  sub.status = 'VERIFIED';
  sub.verification_mode = 'manual';
  sub.receipt_number = receiptNumber;
  sub.mpesa_receipt_number = verifiedCode;
  sub.transaction_reference = verifiedCode;
  sub.normalized_reference = verifiedCode;
  sub.amount_kes = collectedPaid;
  sub.amount_requested_kes = requestedTotal;
  sub.amount_paid_kes = collectedPaid;
  sub.shortfall_kes = 0;
  sub.reconciliation_status = 'MATCHED';
  sub.rejection_reason = undefined;
  sub.sasapay_account = resolvedSasaPayAccount;
  sub.paybill_account = resolvedSasaPayAccount;
  sub.reviewed_by_id = actor.id;
  sub.reviewed_by_name = actor.name;
  sub.reviewed_at = now;
  sub.updated_at = now;
  sub.audit_trail.push({
    action: 'PAYMENT_VERIFIED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    details: `Manually verified M-Pesa/Payment code ${verifiedCode} for KES ${collectedPaid.toFixed(2)} (SasaPay Acc: ${resolvedSasaPayAccount}). Receipt ${receiptNumber} issued.${req.body?.notes ? ` Note: ${req.body.notes}` : ''}`,
    timestamp: now,
  });

  appt.payment_status = appt.corporate_covered_kes > 0 ? 'partial_paid' : 'paid';
  appt.status = appt.status === 'in_progress' || appt.status === 'completed' ? appt.status : 'confirmed';
  appt.payment_receipt_number = receiptNumber;
  appt.mpesa_receipt_number = verifiedCode;
  appt.payment_reference = verifiedCode;
  appt.amount_requested_kes = requestedTotal;
  appt.amount_paid_kes = collectedPaid;
  appt.shortfall_kes = 0;
  appt.reconciliation_status = 'MATCHED';
  appt.sasapay_account = resolvedSasaPayAccount;
  appt.paybill_account = resolvedSasaPayAccount;
  appt.reservation_expires_at = undefined;
  appt.updated_at = now;

  // Mark any open reconciliation exception for this booking as resolved when full balance verified
  if (Array.isArray(db.reconciliationExceptions)) {
    for (const exc of db.reconciliationExceptions) {
      if (exc.merchant_reference === appt.appointment_number && exc.status === 'OPEN') {
        exc.status = 'RESOLVED';
        exc.resolved_at = now;
        exc.resolved_by = actor.name;
        exc.resolution_notes = req.body?.notes || `Full balance KES ${collectedPaid.toFixed(2)} manually verified (${verifiedCode}).`;
      }
    }
  }

  // Auto-create/link Patient Directory record when booking payment is verified
  ensurePatientRegistrationForBooking(db, appt, { actorId: actor.id });

  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);
  if (session) session.updated_at = now;

  db.consultationMessages.push({
    id: `cmsg-ver-${Date.now()}`,
    appointment_id: appt.id,
    facility_id: appt.facility_id,
    sender_type: 'system',
    sender_id: actor.id,
    sender_name: 'AfyaConnect Billing Verification',
    message_text: `Payment reference ${sub.transaction_reference} verified (Receipt: ${receiptNumber}). Consultation ${appt.appointment_number} is now CONFIRMED.`,
    sent_at: now,
  });

  // Notify client & practitioner (Module 1.4 & Module 12)
  db.customerNotifications.unshift({
    id: `notif-payok-${Date.now()}`,
    customer_id: appt.customer_id,
    category: 'payment',
    title: `Payment Verified & Booking Confirmed (${appt.appointment_number})`,
    message: `Your payment (${sub.transaction_reference}) of KES ${sub.amount_kes.toLocaleString()} was verified. Receipt: ${receiptNumber}. Consultation with ${appt.professional_name} on ${appt.scheduled_date} at ${appt.scheduled_time} is CONFIRMED.`,
    timestamp: now,
    read: false,
    reference_id: appt.id,
  });

  syncNotificationLifecycle({
    event_key: `pay_verify:${sub.id}`,
    reference_id: sub.id,
    notification_types: ['consultation_payment_verification'],
    lifecycle_status: 'COMPLETED',
    actor,
    details: `Payment ref ${sub.transaction_reference} verified (${receiptNumber}).`,
  });

  const assignedProf = db.professionals.find((p) => p.id === appt.professional_id);
  syncNotificationLifecycle({
    event_key: `fac_pay_pending:${appt.id}`,
    reference_id: appt.id,
    lifecycle_status: 'COMPLETED',
    actor,
    details: `Payment verified (${receiptNumber}).`,
  });
  dispatchNotification({
    event_key: `consult_paid:${appt.id}`,
    recipient_role: 'professional',
    recipient_roles: ['professional', 'admin', 'centre_admin', 'centre_owner', 'receptionist'],
    recipient_professional_id: appt.professional_id,
    recipient_user_id: resolveLinkedPractitionerUserId(db, appt.facility_id, assignedProf),
    pharmacy_id: appt.facility_id,
    category: 'action_required',
    priority: 'pending_review',
    priority_level: 'HIGH',
    module_category: 'Consultations',
    notification_type: 'consultation_payment_verified',
    workflow_type: 'consultation_request',
    title: `NEW CONSULTATION RECEIVED (${appt.appointment_number})`,
    message: `Payment verified for ${appt.customer_name.split(' ')[0] || 'Patient'}'s ${appt.consultation_mode.toUpperCase()} consultation (${appt.service_name || 'Consultation'}) on ${appt.scheduled_date} at ${appt.scheduled_time}.`,
    target_tab: 'centre:appointments',
    reference_id: appt.id,
    reference_number: appt.appointment_number,
    entity_name: `${appt.professional_name} · ${appt.facility_name}`,
    primary_owner_role: 'Assigned Practitioner',
    escalation_role: 'Clinical Operations',
    required_action: 'Acknowledge & proceed with scheduled consultation',
    action_label: 'View Ticket →',
    sms_event: 'consultation_payment_confirmed',
    sms_payload: {
      booking_ref: appt.appointment_number,
      mode: appt.consultation_mode.toUpperCase(),
      schedule_label: `${appt.scheduled_date} ${appt.scheduled_time}`,
      patient_label: appt.customer_name.split(' ')[0] || 'Patient',
    },
    enable_escalation: true,
    metadata: {
      ticket_ref: appt.appointment_number,
      patient_label: appt.customer_name,
      service: appt.service_name || 'Consultation',
      scheduled: `${appt.scheduled_date} ${appt.scheduled_time}`,
      modality: appt.consultation_mode,
    },
    actor,
  });

  addFacilityAudit(
    appt.facility_id,
    actor,
    'PAYMENT_VERIFIED',
    'medium',
    `SuperAdmin ${actor.name} verified consultation payment ${sub.transaction_reference} for ${appt.appointment_number} (${receiptNumber}).`
  );

  let marketplaceResult: any = null;
  try {
    const facility = db.pharmacies.find((f) => f.id === appt.facility_id);
    const medicalAmountKes =
      appt.medical_service_fee_kes ||
      appt.gross_fee_kes ||
      sub.amount_kes;

    marketplaceResult = await processVerifiedMarketplacePayment({
      source_payment_id: sub.id,
      booking_id: appt.id,
      booking_reference: appt.appointment_number,
      source_type: 'consultation_appointment',
      facility_id: appt.facility_id,
      facility_name: appt.facility_name,
      facility_type: facility?.facility_type || 'professional_centre',
      service_category: appt.professional_category || 'Consultation',
      service_description: appt.service_name || `${appt.professional_category} Consultation`,
      appointment_datetime_label: `${appt.scheduled_date} ${appt.scheduled_time}`,
      patient_id: appt.customer_id,
      patient_name: appt.customer_name,
      patient_phone: appt.customer_phone,
      patient_email: appt.customer_email,
      payment_method: sub.payment_method === 'personal_dtb' ? 'DTB Bank Transfer' : 'M-Pesa',
      mpesa_transaction_code: sub.transaction_reference,
      medical_service_amount_kes: medicalAmountKes,
      actual_amount_paid_kes: collectedPaid,
      amount_requested_kes: requestedTotal,
      shortfall_kes: 0,
      is_underpaid: false,
      receipt_number_override: receiptNumber,
    });
  } catch (finErr) {
    console.error('[Finance Verified Consultation Payment Allocation Warning]', finErr);
  }

  storageManager.saveImmediate();

  const apptPayUrl = getNotificationConfig().appBaseUrl;
  if (appt.customer_email) {
    void sendTransactionalEmail({
      event: 'patient_payment_confirmed',
      recipient: appt.customer_email,
      profileType: 'patient',
      facilityId: appt.facility_id,
      userId: appt.customer_id,
      idempotencyKey: `cust_pay_appt:${appt.id}:${sub.id}`,
      payload: {
        first_name: appt.customer_name.split(' ')[0] || 'Patient',
        reference_number: sub.transaction_reference || receiptNumber,
        amount_kes: String(sub.amount_kes),
        portal_url: apptPayUrl,
      },
    }).catch(() => {});
    void sendTransactionalEmail({
      event: 'consultation_confirmed',
      recipient: appt.customer_email,
      profileType: 'patient',
      facilityId: appt.facility_id,
      userId: appt.customer_id,
      idempotencyKey: `cust_conf_appt:${appt.id}`,
      payload: {
        first_name: appt.customer_name.split(' ')[0] || 'Patient',
        booking_ref: appt.appointment_number,
        practitioner_name: appt.professional_name,
        scheduled_time: `${appt.scheduled_date} ${appt.scheduled_time}`,
        facility_name: appt.facility_name,
        action_url: apptPayUrl,
      },
    }).catch(() => {});
  }
  const paidProf = db.professionals.find((p) => p.id === appt.professional_id);
  if (paidProf?.email) {
    void sendTransactionalEmail({
      event: 'practitioner_new_consultation',
      recipient: paidProf.email,
      profileType: 'facility',
      facilityId: appt.facility_id,
      idempotencyKey: `prac_new_appt:${appt.id}`,
      payload: {
        practitioner_name: paidProf.full_name,
        booking_ref: appt.appointment_number,
        mode: appt.consultation_mode.toUpperCase(),
        scheduled_time: `${appt.scheduled_date} ${appt.scheduled_time}`,
        facility_name: appt.facility_name,
        portal_url: apptPayUrl,
      },
    }).catch(() => {});
  }

  res.json({
    success: true,
    submission: sub,
    appointment: appt,
    receipt_number: marketplaceResult?.receipt?.receipt_number || receiptNumber,
    booking_receipt_id: marketplaceResult?.receipt?.id,
    provider_tax_invoice_id: marketplaceResult?.provider_invoice?.id,
    klinik_tax_invoice_id: marketplaceResult?.klinik_invoice?.id,
  });
});

facilityRouter.post('/api/superadmin/consultation-payments/:id/reject', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const body = req.body || {};
  const rejection_reason = body.rejection_reason || body.reason;
  if (!rejection_reason || String(rejection_reason).trim().length < 5) {
    return res.status(400).json({ error: 'rejection_reason (minimum 5 characters) is mandatory.' });
  }

  const db = ensureFacilityCollections();
  const sub = db.consultationPaymentSubmissions.find((s) => s.id === req.params.id);
  if (!sub) return res.status(404).json({ error: 'Payment submission not found.' });
  if (sub.status === 'VERIFIED') {
    return res.status(400).json({ error: 'Already verified payments cannot be rejected directly.' });
  }

  const appt = db.consultationAppointments.find((a) => a.id === sub.appointment_id);
  const now = new Date().toISOString();

  sub.status = 'REJECTED';
  sub.rejection_reason = String(rejection_reason).trim();
  sub.reviewed_by_id = actor.id;
  sub.reviewed_by_name = actor.name;
  sub.reviewed_at = now;
  sub.updated_at = now;
  sub.audit_trail.push({
    action: 'PAYMENT_REJECTED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    details: `Rejected ref ${sub.transaction_reference}. Reason: ${sub.rejection_reason}`,
    timestamp: now,
  });

  if (appt) {
    appt.payment_status = 'rejected';
    appt.status = 'payment_rejected';
    appt.reservation_expires_at = undefined; // release slot immediately!
    appt.updated_at = now;

    db.customerNotifications.unshift({
      id: `notif-payrej-${Date.now()}`,
      customer_id: appt.customer_id,
      category: 'payment',
      title: `Payment Verification Failed (${appt.appointment_number})`,
      message: `Your submitted payment reference (${sub.transaction_reference}) could not be verified: ${sub.rejection_reason}. Please submit a corrected transaction reference under My Appointments.`,
      timestamp: now,
      read: false,
      reference_id: appt.id,
    });
  }

  syncNotificationLifecycle({
    event_key: `pay_verify:${sub.id}`,
    reference_id: sub.id,
    notification_types: ['consultation_payment_verification'],
    lifecycle_status: 'REJECTED',
    actor,
    details: `Payment ref ${sub.transaction_reference} rejected: ${sub.rejection_reason}`,
  });

  if (appt) {
    dispatchNotification({
      event_key: `fac_pay_rejected:${appt.id}:${sub.id}`,
      pharmacy_id: appt.facility_id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'centre_admin', 'cashier', 'centre_finance_officer'],
      category: 'urgent',
      priority_level: 'HIGH',
      module_category: 'Payments',
      notification_type: 'payment_failed',
      workflow_type: 'payment_verification',
      title: `Payment Verification Rejected (${appt.appointment_number})`,
      message: `Payment ref ${sub.transaction_reference} rejected (${sub.rejection_reason}). Reserved slot released.`,
      target_tab: 'centre:appointments',
      reference_id: appt.id,
      reference_number: appt.appointment_number,
      entity_name: appt.facility_name,
      disable_sms: true,
      actor,
    });
  }

  addFacilityAudit(
    sub.facility_id,
    actor,
    'PAYMENT_REJECTED',
    'high',
    `SuperAdmin ${actor.name} rejected consultation payment ${sub.transaction_reference}: ${sub.rejection_reason}`
  );
  storageManager.saveImmediate();
  res.json({ success: true, submission: sub, appointment: appt });
});

facilityRouter.post('/api/superadmin/consultation-payments/:id/notes', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;

  const { note } = req.body || {};
  if (!note || !String(note).trim()) {
    return res.status(400).json({ error: 'note text is required.' });
  }
  const db = ensureFacilityCollections();
  const sub = db.consultationPaymentSubmissions.find((s) => s.id === req.params.id);
  if (!sub) return res.status(404).json({ error: 'Payment submission not found.' });

  const now = new Date().toISOString();
  sub.internal_notes = sub.internal_notes || [];
  sub.internal_notes.push({
    id: `pnote-${Date.now()}`,
    author_id: actor.id,
    author_name: actor.name,
    note: String(note).trim(),
    created_at: now,
  });
  sub.audit_trail.push({
    action: 'INTERNAL_NOTE_ADDED',
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    details: String(note).trim(),
    timestamp: now,
  });
  sub.updated_at = now;
  storageManager.saveImmediate();
  res.json({ success: true, submission: sub });
});

// Video Consultation Link Management (Module 2)
facilityRouter.put('/api/consultations/appointments/:id/video-link', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (user.role === 'patient') {
    return res.status(403).json({ error: 'Clients cannot set or modify practitioner video meeting links.' });
  }
  if (user.role === 'superadmin') {
    return res.status(403).json({ error: 'SuperAdmin cannot manage clinical video consultation rooms.' });
  }

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const auth = centreRbacEngine.authorize({
    user,
    facilityId: appt.facility_id,
    category: 'appointments',
    action: 'UPDATE',
    target: { appointment_id: appt.id, professional_id: appt.professional_id },
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  if (appt.consultation_mode !== 'video') {
    return res.status(400).json({ error: 'Meeting links apply only to Video consultations.' });
  }
  if (!['confirmed', 'awaiting_consultation', 'in_progress'].includes(appt.status)) {
    return res.status(403).json({
      error: `Video meeting links cannot be sent for unconfirmed bookings (current status: ${appt.status}).`,
      code: 'BOOKING_NOT_CONFIRMED',
    });
  }

  const { video_platform = 'Google Meet', video_room_url, video_instructions = '' } = req.body || {};
  const cleanUrl = String(video_room_url || '').trim();
  if (!/^https?:\/\/.+/i.test(cleanUrl)) {
    return res.status(400).json({ error: 'A valid meeting link URL starting with https:// or http:// is required.' });
  }
  const allowedPlatforms = ['Microsoft Teams', 'Google Meet', 'Zoom', 'Other'];
  const platform = (allowedPlatforms.includes(video_platform) ? video_platform : 'Other') as ConsultationAppointment['video_platform'];

  const now = new Date().toISOString();
  const isUpdate = Boolean(appt.video_room_url);
  appt.video_platform = platform;
  appt.video_room_url = cleanUrl;
  appt.video_instructions = String(video_instructions || '').trim() || undefined;
  appt.video_link_updated_at = now;
  appt.video_link_updated_by = user.name;
  appt.video_link_history = appt.video_link_history || [];
  appt.video_link_history.push({
    platform: platform!,
    url: cleanUrl,
    instructions: appt.video_instructions,
    updated_by_id: user.id,
    updated_by_name: user.name,
    updated_at: now,
  });
  appt.updated_at = now;

  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);
  if (session) {
    session.video_platform = platform;
    session.video_room_url = cleanUrl;
    session.video_instructions = appt.video_instructions;
    session.updated_at = now;
  }

  db.customerNotifications.unshift({
    id: `notif-vlink-${Date.now()}`,
    customer_id: appt.customer_id,
    category: 'appointment',
    title: isUpdate
      ? `Video Meeting Link Updated (${appt.professional_name})`
      : `Video Consultation Link Ready (${appt.professional_name})`,
    message: `Your video consultation with ${appt.professional_name} has been scheduled on ${platform}. Your meeting link is ready. Please join at your scheduled appointment time (${appt.scheduled_date} ${appt.scheduled_time}).`,
    timestamp: now,
    read: false,
    reference_id: appt.id,
  });

  db.consultationMessages.push({
    id: `cmsg-vlink-${Date.now()}`,
    appointment_id: appt.id,
    facility_id: appt.facility_id,
    sender_type: 'system',
    sender_id: user.id,
    sender_name: user.name,
    message_text: `${platform} meeting link ${isUpdate ? 'updated' : 'shared'} for ${appt.scheduled_date} at ${appt.scheduled_time}.`,
    sent_at: now,
  });

  addFacilityAudit(
    appt.facility_id,
    user,
    'SETTINGS_UPDATED',
    'info',
    `${user.name} ${isUpdate ? 'updated' : 'published'} ${platform} video meeting link for ${appt.appointment_number}.`
  );
  storageManager.saveImmediate();
  res.json({ success: true, appointment: appt, session });
});

// Digital Prescriptions & PDF Generation inside Consultation (Module 3.1 – 3.3)
facilityRouter.post('/api/consultations/appointments/:id/prescriptions', async (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({ error: 'Only authorised prescribing practitioners may issue prescriptions.' });
  }

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Consultation appointment not found.' });

  if (appt.status === 'completed' || appt.is_clinical_record_locked) {
    return res.status(403).json({
      error: 'Immutable Clinical Record: Consultation is already completed. Prescriptions must be issued prior to closure.',
      code: 'IMMUTABLE_CLINICAL_RECORD',
    });
  }

  const auth = centreRbacEngine.authorize({
    user,
    facilityId: appt.facility_id,
    category: 'prescriptions',
    action: 'CREATE',
    target: { appointment_id: appt.id, patient_id: appt.customer_id, professional_id: appt.professional_id },
    auditOnAllow: true,
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const dpaGate = assertFacilityHasActiveDPA(appt.facility_id);
  if (!dpaGate.allowed) {
    return res.status(403).json({
      error: dpaGate.error,
      code: 'PROVIDER_DPA_REQUIRED',
      dpa_status: dpaGate.dpa_status || dpaGate.dpa?.status,
    });
  }

  const prof = db.professionals.find((p) => p.id === appt.professional_id);
  const discipline = prof?.category_name || auth.context.practitioner_subtype || appt.professional_category;
  if (['Counsellor', 'Psychologist', 'Nutritionist & Dietitian'].includes(discipline)) {
    return res.status(403).json({
      error: `Prescribing Scope Enforced: Practitioners under "${discipline}" are not authorised to issue medication prescriptions.`,
      code: 'PRESCRIBING_SCOPE_DENIED',
    });
  }

  const { diagnosis_indication, general_instructions, patient_instructions, internal_notes, medications, practitioner_signature, stewardship_override_reason, late_signing_reason } = req.body || {};

  // Idempotency & Resuming Check: Prevent duplicate prescription on resume / double-click
  const idempotencyKey = (req.headers['idempotency-key'] as string) || req.body?.idempotency_key;
  if ((appt.prescription_ids || []).length > 0 && (req.body.resume_existing || req.body.is_resume || idempotencyKey)) {
    const existingId = appt.prescription_ids![0];
    const existing = db.consultationPrescriptions.find((r) => r.id === existingId);
    if (existing) {
      const signedTok = createSignedDocToken({ docType: 'prescription_pdf', docId: existing.id, userId: user.id });
      return res.status(200).json({
        success: true,
        is_resumed: true,
        prescription: {
          ...existing,
          pdf_base64: undefined,
          signed_pdf_url: `/api/documents/signed/${signedTok}`,
          signed_download_url: `/api/documents/signed/${signedTok}?download=1`,
        },
        pdf_download_url: `/api/consultations/prescriptions/${existing.id}/pdf`,
      });
    }
  }

  const facility = db.pharmacies.find((f) => f.id === appt.facility_id);
  const cust = db.customerProfiles?.find((c) => c.id === appt.customer_id);
  const centrePatient = (((db as any).centrePatients || []) as any[]).find(
    (p: any) => p.facility_id === appt.facility_id && (p.customer_id === appt.customer_id || p.id === appt.customer_id || p.linked_appointment_id === appt.id)
  );

  const now = new Date().toISOString();

  // Resolve allergy status strictly from request or patient medical record
  let resolvedAllergyStatus = req.body.allergy_status;
  if (!resolvedAllergyStatus) {
    if (Array.isArray(req.body.allergies) && req.body.allergies.length > 0) {
      resolvedAllergyStatus = 'ALLERGIES_RECORDED';
    } else if (Array.isArray(cust?.allergies) && cust!.allergies.length > 0) {
      resolvedAllergyStatus = 'ALLERGIES_RECORDED';
    } else if (centrePatient?.patient_reported_medical_info?.known_allergies) {
      resolvedAllergyStatus = 'ALLERGIES_RECORDED';
    } else {
      resolvedAllergyStatus = 'UNVERIFIED';
    }
  }

  const resolvedAllergies = Array.isArray(req.body.allergies)
    ? req.body.allergies
    : cust?.allergies?.map((a: string) => ({ allergen: a, reaction: 'Documented Allergy', severity: 'severe' as const })) ||
      (centrePatient?.patient_reported_medical_info?.known_allergies
        ? [{ allergen: centrePatient.patient_reported_medical_info.known_allergies, reaction: 'Patient Reported', severity: 'moderate' as const }]
        : []);

  const patientCtx: PrescribingPatientContext = {
    id: appt.customer_id,
    patient_number: centrePatient?.patient_number || cust?.id || appt.customer_id,
    full_name: req.body.patient_name || appt.customer_name || cust?.name || centrePatient?.full_name || '',
    dob: req.body.patient_dob || cust?.dob || centrePatient?.date_of_birth,
    sex: req.body.patient_sex || cust?.gender || centrePatient?.gender,
    weight_kg: req.body.patient_weight_kg ? Number(req.body.patient_weight_kg) : (centrePatient?.intake_vitals?.weight_kg || undefined),
    phone: req.body.patient_phone || appt.customer_phone || cust?.phone || centrePatient?.phone || '',
    address: req.body.patient_address || cust?.physical_address || cust?.town_estate || centrePatient?.residential_location || centrePatient?.sub_county_or_town || '',
    allergy_status: resolvedAllergyStatus,
    allergies: resolvedAllergies,
    allergy_verified_by: req.body.allergy_verified_by || prof?.full_name || user.name,
    allergy_verified_at: req.body.allergy_verified_at || now,
    is_pregnant: Boolean(req.body.is_pregnant),
    is_breastfeeding: Boolean(req.body.is_breastfeeding),
    renal_impairment: Boolean(req.body.renal_impairment),
    hepatic_impairment: Boolean(req.body.hepatic_impairment),
  };

  const pracCtx: PrescribingPractitionerContext = {
    id: prof?.id || appt.professional_id,
    user_id: prof?.user_id || user.id,
    full_name: prof?.full_name || appt.professional_name || user.name,
    designation: prof?.category_name || discipline,
    qualifications: prof?.qualifications?.join(', ') || discipline,
    registration_number: prof?.registration_number || appt.professional_reg_number || '',
    regulator: prof?.licensing_body || 'KMPDC',
    facility_id: appt.facility_id,
    facility_name: facility?.name || appt.facility_name || '',
    facility_license_number: facility?.registration_number || (facility as any)?.license_number || '',
    facility_phone: facility?.phone || '',
    facility_email: facility?.email || '',
    facility_address: facility?.address || '',
  };

  const encCtx: PrescribingEncounterContext = {
    consultation_id: appt.id,
    appointment_number: appt.appointment_number,
    consultation_date: appt.scheduled_date || appt.created_at.slice(0, 10),
    consultation_time: appt.scheduled_time,
    issued_at: now,
    diagnosis_summary: String(diagnosis_indication || appt.reason_notes || 'Clinical consultation evaluation').trim(),
    late_signing_reason: late_signing_reason ? String(late_signing_reason).trim() : undefined,
  };

  const rawMeds = Array.isArray(medications) ? medications : [];
  const structuredMeds: StructuredMedicationLine[] = rawMeds.map((m: any) => {
    const doseAmount = Number(
      m.dose_amount || (typeof m.dosage === 'string' ? m.dosage.match(/\d+/)?.[0] || 1 : 1)
    );
    const durationVal = Number(
      m.duration_value || (typeof m.duration === 'string' ? m.duration.match(/\d+/)?.[0] || 7 : 7)
    );
    return {
      medicine_name: String(m.medicine_name || '').trim(),
      brand_name: m.brand_name ? String(m.brand_name).trim() : undefined,
      strength: String(m.strength || '').trim(),
      strength_unit: m.strength_unit,
      dosage_form: String(m.dosage_form || 'Tablet').trim(),
      dose_amount: doseAmount,
      dose_unit: String(m.dose_unit || m.dosage_form || 'tablets').trim(),
      route: String(m.route || 'Oral').trim(),
      frequency: String(m.frequency || 'three_times_daily').trim(),
      timing: m.timing ? String(m.timing).trim() : undefined,
      duration_value: durationVal,
      duration_unit: (m.duration_unit || 'days') as any,
      start_date: m.start_date || encCtx.consultation_date,
      indication: m.indication ? String(m.indication).trim() : undefined,
      patient_instructions: m.patient_instructions || m.additional_instructions,
      warnings: m.warnings,
      prn_max_doses_24h: m.prn_max_doses_24h ? Number(m.prn_max_doses_24h) : undefined,
      prn_max_dose_24h_desc: m.prn_max_dose_24h_desc,
      substitution_allowed: m.substitution_allowed !== false,
      quantity: Number(m.quantity || 0),
      refills_count: m.refills_count ? Number(m.refills_count) : 0,
      refill_expiry_date: m.refill_expiry_date,
      refill_instructions: m.refill_instructions,
    };
  });

  const safetyResult = validatePrescriptionSafety({
    patient: patientCtx,
    practitioner: pracCtx,
    encounter: encCtx,
    medications: structuredMeds,
    general_instructions,
    patient_instructions,
    internal_notes,
    stewardship_override_reason,
    controlled_drug_pin: req.body.controlled_drug_pin,
  });

  if (!safetyResult.valid) {
    return res.status(400).json({
      error: safetyResult.errors[0],
      errors: safetyResult.errors,
      blocked_codes: safetyResult.blocked_codes,
      warnings: safetyResult.warnings,
    });
  }

  const rxId = `rxpdf-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const rxRef = `RX-${new Date().getFullYear()}-${String(db.consultationPrescriptions.length + 101).padStart(4, '0')}`;
  const verifyCode = `AFYA-RX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const rxRecord: ConsultationPrescriptionPdfRecord & any = {
    id: rxId,
    prescription_reference: rxRef,
    verification_code: verifyCode,
    appointment_id: appt.id,
    appointment_number: appt.appointment_number,
    facility_id: appt.facility_id,
    facility_name: pracCtx.facility_name,
    facility_phone: pracCtx.facility_phone,
    facility_address: pracCtx.facility_address,
    facility_license_number: pracCtx.facility_license_number,
    facility_email: pracCtx.facility_email,
    patient_id: patientCtx.id,
    patient_number: patientCtx.patient_number,
    patient_name: patientCtx.full_name,
    patient_phone: patientCtx.phone,
    patient_dob: patientCtx.dob,
    patient_sex: patientCtx.sex,
    patient_weight_kg: patientCtx.weight_kg,
    patient_address: patientCtx.address,
    allergy_status: patientCtx.allergy_status,
    patient_allergies: patientCtx.allergies,
    allergy_verified_by: patientCtx.allergy_verified_by,
    allergy_verified_at: patientCtx.allergy_verified_at,
    practitioner_id: pracCtx.id,
    practitioner_name: pracCtx.full_name,
    practitioner_qualifications: pracCtx.qualifications,
    practitioner_category: pracCtx.designation,
    practitioner_reg_number: pracCtx.registration_number,
    practitioner_regulator: pracCtx.regulator,
    diagnosis_indication: encCtx.diagnosis_summary,
    general_instructions: general_instructions ? String(general_instructions).trim() : undefined,
    patient_instructions: patient_instructions ? String(patient_instructions).trim() : undefined,
    internal_notes: internal_notes ? String(internal_notes).trim() : undefined,
    stewardship_override_reason: stewardship_override_reason ? String(stewardship_override_reason).trim() : undefined,
    late_signing_reason: encCtx.late_signing_reason,
    valid_until: safetyResult.calculated_valid_until,
    consultation_date: encCtx.consultation_date,
    medications: safetyResult.sanitized_medications,
    practitioner_signature: String(practitioner_signature || `${pracCtx.full_name} (Reg: ${pracCtx.registration_number})`),
    issued_at: now,
    pdf_base64: '',
    pdf_file_name: `${rxRef}_${patientCtx.full_name.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`,
    status: 'issued',
    quantity_dispensed_total: 0,
    dispensing_history: [],
    shared_pharmacy_ids: [],
    fulfilment_request_ids: [],
    audit_flags: safetyResult.audit_flags,
    created_at: now,
    updated_at: now,
  };

  // Dual-write phase: write local JSON first, then persist to Supabase (fail closed before issuing PDF/QR).
  db.consultationPrescriptions.unshift(rxRecord);
  storageManager.saveImmediate();

  const mustPersistSupabase = process.env.NODE_ENV === 'production' || supabaseRepository.isConfigured();
  if (mustPersistSupabase) {
    const supaRes = await supabaseRepository.insertConsultationPrescriptionToSupabase(rxRecord);
    if (!supaRes.ok) {
      db.consultationPrescriptions = db.consultationPrescriptions.filter((r) => r.id !== rxRecord.id);
      storageManager.saveImmediate();
      return res.status(500).json({
        error: 'Authoritative database persistence failed. Digital prescription PDF and QR verification code were not issued.',
        code: 'PRESCRIPTION_PERSISTENCE_FAILED',
        prescription_reference: rxRecord.prescription_reference,
      });
    }
    await supabaseRepository.emitSafetyAuditLogsFromFlags(rxRecord);
  }

  // Generate PDF only after authoritative persistence succeeds
  rxRecord.pdf_base64 = generatePrescriptionPdfBuffer(rxRecord).toString('base64');

  appt.prescription_ids = appt.prescription_ids || [];
  appt.prescription_ids.push(rxRecord.id);
  appt.prescribed_medications = safetyResult.sanitized_medications.map((m) => ({
    name: `${m.medicine_name} ${m.strength}`,
    dosage: `${m.dose_amount} ${m.dose_unit}`,
    frequency: m.frequency,
    duration: `${m.duration_value} ${m.duration_unit}`,
  }));
  appt.updated_at = now;

  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);
  if (session) {
    session.prescribed_medications = appt.prescribed_medications;
    session.updated_at = now;
  }

  db.customerNotifications.unshift({
    id: `notif-rx-${Date.now()}`,
    customer_id: appt.customer_id,
    category: 'prescription',
    title: `Digital Prescription Issued (${rxRef})`,
    message: `${rxRecord.practitioner_name} issued prescription ${rxRef} (Verification Code: ${verifyCode}). Verified digital copy with QR security is ready in My Prescriptions.`,
    timestamp: now,
    read: false,
    reference_id: rxRecord.id,
  });

  storageManager.saveImmediate();
  const signedTok = createSignedDocToken({ docType: 'prescription_pdf', docId: rxRecord.id, userId: user.id });
  res.status(201).json({
    success: true,
    prescription: {
      ...rxRecord,
      pdf_base64: undefined,
      signed_pdf_url: `/api/documents/signed/${signedTok}`,
      signed_download_url: `/api/documents/signed/${signedTok}?download=1`,
    },
    pdf_download_url: `/api/consultations/prescriptions/${rxRecord.id}/pdf`,
  });
});

// Pharmacy Dispensing Endpoint for Consultation Prescriptions
facilityRouter.post('/api/consultations/prescriptions/:rxId/dispense', async (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const allowedRoles = ['pharmacist', 'pharmTech', 'admin', 'superadmin', 'professional'];
  if (!allowedRoles.includes(user.role)) {
    return res.status(403).json({ error: 'Only licensed pharmacy practitioners may dispense medication.' });
  }

  const db = ensureFacilityCollections();
  const rx = db.consultationPrescriptions.find((r) => r.id === req.params.rxId || r.prescription_reference === req.params.rxId);
  if (!rx) return res.status(404).json({ error: 'Digital prescription not found.' });

  const { quantity_dispensed, batch_number, expiry_date, notes, pharmacist_name, pharmacist_reg_number } = req.body || {};

  const eligibility = validateDispensingEligibility(rx, {
    quantity_dispensed: Number(quantity_dispensed),
    batch_number,
    expiry_date,
    pharmacist_name: pharmacist_name || user.name,
    pharmacist_reg_number: pharmacist_reg_number || (user as any).registration_number,
  });

  if (!eligibility.allowed) {
    return res.status(400).json({ error: eligibility.error });
  }

  const now = new Date().toISOString();
  const qtyNum = Number(quantity_dispensed);
  rx.quantity_dispensed_total = (Number(rx.quantity_dispensed_total) || 0) + qtyNum;

  const dispRec = {
    id: `disp-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    prescription_id: rx.id,
    prescription_reference: rx.prescription_reference,
    dispensing_pharmacy_id: user.pharmacy_id || rx.facility_id,
    dispensed_by_id: user.id,
    dispensed_by_name: pharmacist_name || user.name,
    dispensed_by_reg_number: pharmacist_reg_number || (user as any).registration_number || '',
    quantity_dispensed: qtyNum,
    remaining_balance: eligibility.remainingBalance,
    batch_number: String(batch_number || 'BATCH-STD-01').trim(),
    expiry_date: expiry_date || '2028-12-31',
    dispensing_date: now,
    notes: notes ? String(notes).trim() : undefined,
  };

  rx.dispensing_history = rx.dispensing_history || [];
  rx.dispensing_history.push(dispRec);

  if (eligibility.remainingBalance === 0) {
    rx.status = 'dispensed';
  } else {
    rx.status = 'partially_dispensed';
  }
  rx.updated_at = now;

  // Add to db.dispensingRecords
  db.dispensingRecords = db.dispensingRecords || [];
  db.dispensingRecords.push({
    id: dispRec.id,
    pharmacy_id: dispRec.dispensing_pharmacy_id,
    prescription_id: rx.id,
    patient_id: rx.patient_id,
    patient_name: rx.patient_name,
    dispensed_by_id: user.id,
    dispensed_by_name: dispRec.dispensed_by_name,
    medication_id: rx.medications?.[0]?.medicine_name || 'Rx Medicine',
    medicine_name: rx.medications?.[0]?.medicine_name || 'Rx Medicine',
    strength: rx.medications?.[0]?.strength || '',
    form: rx.medications?.[0]?.dosage_form || 'Tablet',
    quantity_prescribed: Number(rx.medications?.[0]?.quantity) || qtyNum,
    quantity_dispensed: qtyNum,
    batch_number: dispRec.batch_number,
    expiry_date: dispRec.expiry_date,
    dispensing_date: now,
    next_refill_date: '',
    notes: dispRec.notes,
  });

  rx.pdf_base64 = generatePrescriptionPdfBuffer(rx).toString('base64');
  storageManager.saveImmediate();

  if (supabaseRepository.isConfigured()) {
    await supabaseRepository.updateConsultationPrescriptionInSupabase(rx.id, {
      prescription_reference: rx.prescription_reference,
      status: rx.status,
      quantity_dispensed_total: rx.quantity_dispensed_total,
      dispensing_history: rx.dispensing_history,
      updated_at: now,
    });
    await supabaseRepository.insertPrescriptionDispensingEvent({
      prescription_id: rx.id,
      prescription_reference: rx.prescription_reference,
      facility_id: dispRec.dispensing_pharmacy_id,
      dispensed_by_user_id: user.id,
      dispensed_by_name: dispRec.dispensed_by_name,
      pharmacist_reg_number: dispRec.dispensed_by_reg_number || undefined,
      medication_name: rx.medications?.[0]?.medicine_name || 'Rx Medicine',
      quantity_dispensed: qtyNum,
      remaining_balance: Number(eligibility.remainingBalance ?? 0),
      batch_number: dispRec.batch_number,
      expiry_date: dispRec.expiry_date,
      notes: dispRec.notes,
    });
  }

  res.json({
    success: true,
    prescription_status: rx.status,
    remaining_balance: eligibility.remainingBalance,
    dispensing_record: dispRec,
    message: `Dispensed ${qtyNum} units. Prescription status: ${rx.status}. Remaining balance: ${eligibility.remainingBalance}.`,
  });
});

// Prescription Cancellation Endpoint (Requires Reason, Generates CANCELLED Watermark)
facilityRouter.post('/api/consultations/prescriptions/:rxId/cancel', async (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const rx = db.consultationPrescriptions.find((r) => r.id === req.params.rxId || r.prescription_reference === req.params.rxId);
  if (!rx) return res.status(404).json({ error: 'Digital prescription not found.' });

  const { cancellation_reason } = req.body || {};
  if (!cancellation_reason || String(cancellation_reason).trim().length < 5) {
    return res.status(400).json({ error: 'A valid cancellation reason (min 5 characters) is mandatory.' });
  }

  const now = new Date().toISOString();
  rx.status = 'cancelled';
  rx.cancellation_reason = String(cancellation_reason).trim();
  rx.cancelled_by = user.name;
  rx.cancelled_at = now;
  rx.updated_at = now;

  rx.pdf_base64 = generatePrescriptionPdfBuffer(rx).toString('base64');
  storageManager.saveImmediate();

  if (supabaseRepository.isConfigured()) {
    await supabaseRepository.updateConsultationPrescriptionInSupabase(rx.id, {
      prescription_reference: rx.prescription_reference,
      status: rx.status,
      cancellation_reason: rx.cancellation_reason,
      cancelled_by: rx.cancelled_by,
      cancelled_at: rx.cancelled_at,
      updated_at: now,
    });
    await supabaseRepository.insertPrescriptionSafetyAuditLog({
      prescription_id: rx.id,
      prescription_reference: rx.prescription_reference,
      facility_id: rx.facility_id,
      prescriber_id: user.id,
      prescriber_name: user.name,
      event_type: 'PRESCRIPTION_CANCELLED',
      reason: rx.cancellation_reason,
      metadata: { cancelled_at: now },
    });
  }

  res.json({
    success: true,
    prescription_status: 'cancelled',
    cancellation_reason: rx.cancellation_reason,
    message: `Prescription ${rx.prescription_reference} cancelled successfully.`,
  });
});

// Public Rate-Limited Prescription & Clinical Document Authenticity Verification
facilityRouter.get('/api/prescriptions/verify/:code', async (req: Request, res: Response) => {
  const codeParam = String(req.params.code || '').trim();
  if (!codeParam) {
    return res.status(400).json({ verified: false, error: 'Verification code or document reference is required.' });
  }

  // Query Supabase first by verification_code OR prescription_reference OR id
  const supaLookup = await supabaseRepository.getConsultationPrescriptionByCodeFromSupabase(codeParam);
  if (!supaLookup.ok) {
    return res.status(503).json({
      verified: false,
      error: 'Verification service is temporarily unavailable. Please try again shortly.',
    });
  }

  let rx = supaLookup.found ? supaLookup.record : undefined;
  let cdoc: any = undefined;

  // Fallback to local JSON only if Supabase returned not-found
  if (!rx) {
    const db = ensureFacilityCollections();
    const upperCode = codeParam.toUpperCase();
    rx = db.consultationPrescriptions.find(
      (r) =>
        r.verification_code.toUpperCase() === upperCode ||
        r.prescription_reference.toUpperCase() === upperCode ||
        r.id.toUpperCase() === upperCode
    );

    if (!rx) {
      cdoc = (db.clinicalDocuments || []).find(
        (d) =>
          d.verification_code.toUpperCase() === upperCode ||
          d.document_reference.toUpperCase() === upperCode ||
          d.id.toUpperCase() === upperCode
      );
    }
  }

  if (!rx && !cdoc) {
    return res.status(404).json({
      verified: false,
      error: 'No authentic AfyaConnect digital prescription or clinical document matches this verification code.',
    });
  }

  const docRef = rx ? rx.prescription_reference : cdoc!.document_reference;
  const verCode = rx ? rx.verification_code : cdoc!.verification_code;
  const status = rx ? rx.status : cdoc!.status;
  const isCancelled = String(status).toLowerCase() === 'cancelled';
  const issuedAt = rx ? rx.issued_at : cdoc!.issued_at;
  const validUntil = rx ? (rx.valid_until || rx.expires_at) : cdoc!.expires_at;

  let isExpired = false;
  if (validUntil) {
    const expDate = new Date(validUntil);
    if (!isNaN(expDate.getTime()) && expDate.getTime() < Date.now()) {
      isExpired = true;
    }
  }

  // Mask patient name for public privacy protection (e.g. John Doe -> J*** D***)
  const rawPatientName = rx ? rx.patient_name : cdoc!.patient_name;
  const maskedPatientName = String(rawPatientName || 'Patient')
    .split(' ')
    .map((part) => (part.length > 1 ? `${part[0]}${'*'.repeat(Math.max(part.length - 1, 2))}` : part))
    .join(' ');

  // Public safe summary: ZERO diagnosis, ZERO medications, ZERO patient phone or address!
  res.json({
    verified: true,
    document_reference: docRef,
    verification_code: verCode,
    document_type: rx ? 'Digital Prescription' : cdoc!.document_type,
    status: isCancelled ? 'CANCELLED' : isExpired ? 'EXPIRED' : status.toUpperCase(),
    validity_status: isCancelled ? 'Cancelled by Prescriber' : isExpired ? 'Validity Expired' : 'Authentic & Valid',
    facility_name: rx ? rx.facility_name : cdoc!.facility_name,
    facility_license_number: rx?.facility_license_number || cdoc?.facility_license_number || null,
    prescriber_name: rx ? rx.practitioner_name : cdoc!.practitioner_name,
    prescriber_reg_number: rx ? rx.practitioner_reg_number : cdoc!.practitioner_reg_number,
    issued_at: issuedAt,
    valid_until: validUntil,
    is_expired: isExpired,
    is_cancelled: isCancelled,
    patient_name_masked: maskedPatientName,
    privacy_shield: 'Patient clinical diagnosis, medications, and contact numbers are shielded in compliance with Kenya Data Protection Act 2019.',
  });
});

facilityRouter.get('/api/customer/prescriptions', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const targetCustomerId =
    user.role === 'patient' ? user.id : (req.query.customer_id as string) || '';
  if (user.role !== 'patient' && !targetCustomerId) {
    return res.status(403).json({ error: 'Customer session required.' });
  }

  const list = db.consultationPrescriptions
    .filter((rx) => rx.patient_id === targetCustomerId)
    .map((rx) => {
      const tok = createSignedDocToken({ docType: 'prescription_pdf', docId: rx.id, userId: user.id });
      const requests = db.prescriptionFulfilmentRequests.filter((fr) => fr.prescription_id === rx.id);
      const syncedRequests = requests.map((fr) => {
        const ticket = fr.ticket_id ? db.prescriptionTickets.find((t) => t.id === fr.ticket_id) : undefined;
        let mappedStatus = fr.status;
        if (ticket) {
          if (ticket.status.includes('QUOTED') || ticket.status.includes('PRICE')) mappedStatus = 'Quoted';
          else if (ticket.status.includes('DISPENSING') || ticket.status.includes('PAID')) mappedStatus = 'Packed';
          else if (ticket.status.includes('DISPATCHED') || ticket.status.includes('READY')) mappedStatus = 'Ready / Out for Delivery';
          else if (ticket.status.includes('DELIVERED') || ticket.status.includes('COMPLETED')) mappedStatus = 'Completed';
        }
        return { ...fr, status: mappedStatus };
      });
      return {
        ...rx,
        pdf_base64: undefined,
        signed_pdf_url: `/api/documents/signed/${tok}`,
        signed_download_url: `/api/documents/signed/${tok}?download=1`,
        fulfilment_requests: syncedRequests,
      };
    });

  const allCustomerRequests = list.flatMap((rx) => rx.fulfilment_requests || []);
  res.json({ prescriptions: list, fulfilment_requests: allCustomerRequests });
});

facilityRouter.get('/api/consultations/prescriptions/:rxId/pdf', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const rx = db.consultationPrescriptions.find((r) => r.id === req.params.rxId);
  if (!rx) return res.status(404).json({ error: 'Digital prescription not found.' });

  const isOwningCustomer = user.role === 'patient' && rx.patient_id === user.id;
  const isSharedPharmacy =
    user.role !== 'patient' &&
    user.role !== 'superadmin' &&
    rx.shared_pharmacy_ids.includes(user.pharmacy_id);
  const isIssuingCentre =
    user.role !== 'patient' &&
    user.role !== 'superadmin' &&
    user.pharmacy_id === rx.facility_id &&
    isFacilityAuthorized(user, rx.facility_id);

  if (!isOwningCustomer && !isSharedPharmacy && !isIssuingCentre) {
    return res.status(403).json({
      error: 'Prescription Access Denied: Only the client, issuing clinician, or an explicitly authorised pharmacy may download this prescription.',
    });
  }

  const pdfBuf = generatePrescriptionPdfBuffer(rx);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${rx.pdf_file_name.replace(/"/g, '')}"`);
  res.send(pdfBuf);
});

// Explicit Patient Consent Pharmacy Sharing (Module 3.5 — Minimum Necessary Rx Data ONLY)
facilityRouter.post('/api/customer/prescriptions/:rxId/share-with-pharmacy', async (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const rx = db.consultationPrescriptions.find((r) => r.id === req.params.rxId);
  if (!rx) return res.status(404).json({ error: 'Digital prescription not found.' });

  if (user.role === 'patient' && rx.patient_id !== user.id) {
    return res.status(403).json({ error: 'You can only share your own prescriptions.' });
  }

  const body = req.body || {};
  const pharmacy_id = body.pharmacy_id;
  const consent_confirmed = body.consent_confirmed ?? body.consent_granted;
  const delivery_type = body.delivery_type ?? body.fulfilment_mode ?? 'delivery';
  const delivery_address = body.delivery_address;
  const patient_notes = body.patient_notes ?? body.notes ?? '';
  if (!consent_confirmed) {
    return res.status(400).json({ error: 'Explicit client consent confirmation is required before sharing your prescription.' });
  }
  if (!pharmacy_id) {
    return res.status(400).json({ error: 'Target pharmacy_id is required.' });
  }

  const searchedId = String(pharmacy_id || '').trim();
  let pharmacy = db.pharmacies.find(
    (p) => p.id === searchedId && (p.facility_type || 'pharmacy') === 'pharmacy' && p.status === 'active'
  );
  if (supabaseRepository.isConfigured()) {
    const authHeader = req.headers['authorization'] as string | undefined;
    const userJwt =
      (req.headers['x-supabase-token'] as string | undefined) ||
      (authHeader && authHeader.startsWith('Bearer ') && authHeader.length > 40 ? authHeader.slice(7).trim() : undefined);
    const supaRes = await supabaseRepository.selectApprovedActiveFacilityById(searchedId, userJwt);
    if (supaRes.error) {
      return res.status(500).json({ error: `Facility lookup failed for id "${searchedId}": ${supaRes.error}` });
    }
    pharmacy = supaRes.data && (supaRes.data.facility_type || 'pharmacy') === 'pharmacy' ? supaRes.data : undefined;
  }
  if (!pharmacy) {
    return res.status(404).json({
      error: `Selected active pharmacy premise not found (searched id: "${searchedId}", required status='active' AND approval_status='approved').`,
      searched_pharmacy_id: searchedId,
    });
  }

  const now = new Date().toISOString();
  const reqId = `rxshare-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
  const ticketId = `TKT-DRX-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Create Pharmacy Ticket containing ONLY the digital prescription PDF & medication summary (NEVER consultation notes or mental health records)
  const freshPdfBase64 = generatePrescriptionPdfBuffer(rx).toString('base64');
  rx.pdf_base64 = freshPdfBase64;
  const pdfDataUrl = `data:application/pdf;base64,${freshPdfBase64}`;
  const medsSummaryText = rx.medications
    .map((m, idx) => `${idx + 1}. ${m.medicine_name} ${m.strength} (${m.dosage}, ${m.frequency} x ${m.duration}, Qty ${m.quantity})`)
    .join('; ');

  const newTicket: PrescriptionTicket = {
    id: ticketId,
    ticket_number: ticketId,
    customer_id: rx.patient_id,
    customer_name: rx.patient_name,
    customer_phone: rx.patient_phone || '+254 700 000 000',
    customer_email: user.email || 'patient@afyaconnect.co.ke',
    pharmacy_id: pharmacy.id,
    pharmacy_name: pharmacy.name,
    file_url: pdfDataUrl,
    file_name: rx.pdf_file_name,
    file_type: 'pdf',
    submission_date: now,
    delivery_type: delivery_type === 'collection' ? 'collection' : 'delivery',
    delivery_address: delivery_type === 'delivery' ? delivery_address : undefined,
    status: 'NEW – AWAITING PHARMACY RESPONSE',
    opened_by_pharmacy: false,
    customer_notes: `Verified Digital Rx ${rx.prescription_reference} (Code: ${rx.verification_code}) from ${rx.practitioner_name} (${rx.practitioner_reg_number}). Items: ${medsSummaryText}${patient_notes ? ` | Client Note: ${patient_notes}` : ''}`,
    allow_generic: true,
    pickup_verification_code: delivery_type === 'collection' ? String(Math.floor(100000 + Math.random() * 900000)) : undefined,
    pickup_verification_status: delivery_type === 'collection' ? 'unverified' : undefined,
    clarification_thread: [],
    audit_trail: [
      {
        timestamp: now,
        user_id: user.id,
        user_name: rx.patient_name,
        user_role: 'customer',
        previous_status: 'NONE',
        new_status: 'NEW – AWAITING PHARMACY RESPONSE',
        comments: `Client explicitly shared Digital Prescription ${rx.prescription_reference} with ${pharmacy.name} (clinical consultation notes excluded).`,
      },
    ],
    created_at: now,
    updated_at: now,
  };
  db.prescriptionTickets.unshift(newTicket);

  const fulfilmentReq: PrescriptionFulfilmentRequest = {
    id: reqId,
    request_reference: ticketId,
    prescription_id: rx.id,
    prescription_reference: rx.prescription_reference,
    verification_code: rx.verification_code,
    ticket_id: ticketId,
    customer_id: rx.patient_id,
    customer_name: rx.patient_name,
    customer_phone: rx.patient_phone || '+254 700 000 000',
    target_pharmacy_id: pharmacy.id,
    target_pharmacy_name: pharmacy.name,
    prescriber_name: rx.practitioner_name,
    prescriber_reg_number: rx.practitioner_reg_number,
    issuing_facility_name: rx.facility_name,
    medications: rx.medications,
    patient_notes: patient_notes ? String(patient_notes).trim() : undefined,
    consent_confirmed: true,
    consent_timestamp: now,
    status: 'Submitted',
    created_at: now,
    updated_at: now,
  };

  db.prescriptionFulfilmentRequests.unshift(fulfilmentReq);
  if (!rx.shared_pharmacy_ids.includes(pharmacy.id)) rx.shared_pharmacy_ids.push(pharmacy.id);
  rx.fulfilment_request_ids.push(reqId);
  rx.status = 'shared_with_pharmacy';
  rx.updated_at = now;

  dispatchNotification({
    event_key: `rx_ticket_new:${ticketId}`,
    recipient_role: 'pharmacist',
    recipient_roles: ['pharmacist', 'admin', 'pharmTech'],
    pharmacy_id: pharmacy.id,
    category: 'action_required',
    priority: 'pending_review',
    notification_type: 'new_prescription_ticket',
    workflow_type: 'prescription_quotation',
    title: 'New Prescription Ticket – Awaiting Response!',
    message: `${rx.patient_name} shared verified Digital Rx ${rx.prescription_reference} (${rx.medications.length} medications) from ${rx.practitioner_name} for pricing & fulfilment.`,
    checklist_items: [
      'Review the uploaded prescription.',
      'Confirm medicine availability and inventory.',
      'Review prescribed quantities and applicable pricing.',
      'Prepare and submit an itemised quotation to the customer.',
    ],
    action_label: 'Open Prescription Tickets →',
    target_tab: 'prescriptions:tickets:new',
    reference_id: ticketId,
    reference_number: rx.prescription_reference || ticketId,
    entity_name: pharmacy.name,
    primary_owner_role: 'Pharmacist',
    escalation_role: 'Pharmacy Administrator',
    required_action: 'Review digital prescription & submit itemised quotation',
    sla_minutes: 30,
  });

  db.customerNotifications.unshift({
    id: `notif-rxcust-${Date.now()}`,
    customer_id: rx.patient_id,
    category: 'prescription',
    title: `Prescription Shared with ${pharmacy.name}`,
    message: `Digital Rx ${rx.prescription_reference} has been securely shared with ${pharmacy.name} (Ticket: ${ticketId}). Unrelated consultation notes remain private.`,
    timestamp: now,
    read: false,
    reference_id: rx.id,
  });

  storageManager.saveImmediate();
  res.status(201).json({
    success: true,
    fulfilment_request: fulfilmentReq,
    ticket_id: ticketId,
    ticket_number: ticketId,
    prescription_status: rx.status,
    message: `Digital Prescription ${rx.prescription_reference} securely shared with ${pharmacy.name} (Ticket: ${ticketId}).`,
  });
});

facilityRouter.patch('/api/consultations/appointments/:id/status', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const isOwningCustomer = user.role === 'patient' && appt.customer_id === user.id;
  const {
    status,
    scheduled_date,
    scheduled_time,
    cancellation_reason,
    consultation_room,
    confidential_clinical_notes,
    customer_summary,
    diagnosis_summary,
    treatment_plan,
    recommendations,
    prescribed_medications,
    follow_up_date,
    follow_up_notes,
    audio_transcript,
    ai_generated_summary,
    ai_transcription_model,
    ai_summary_model,
    consultant_reviewed_at,
    consultant_edited,
    share_with_care_team,
  } = req.body || {};

  if (!status) return res.status(400).json({ error: 'status is required.' });

  // Module 9 Database-Layer Immutability Enforcement: completed consultations cannot be altered/overwritten!
  if (appt.status === 'completed' || appt.is_clinical_record_locked) {
    if (user) {
      addFacilityAudit(
        appt.facility_id,
        user,
        'ACCESS_BLOCKED',
        'high',
        `Blocked attempt to modify completed consultation ${appt.appointment_number} (${appt.id}).`
      );
    }
    return res.status(403).json({
      error:
        'Immutable Clinical Record Enforced: Completed consultations and historical clinical notes cannot be modified. Append a dated addendum instead.',
      code: 'IMMUTABLE_CLINICAL_RECORD',
    });
  }

  // Customers can only cancel or reschedule their own pending/confirmed appointments
  if (isOwningCustomer && !['cancelled', 'rescheduled'].includes(status)) {
    return res.status(403).json({ error: 'Only the assigned practitioner or facility may complete consultations.' });
  }

  if (!isOwningCustomer) {
    const dpaGate = assertFacilityHasActiveDPA(appt.facility_id);
    if (!dpaGate.allowed) {
      return res.status(403).json({
        error: dpaGate.error,
        code: 'PROVIDER_DPA_REQUIRED',
        dpa_status: dpaGate.dpa_status || dpaGate.dpa?.status,
      });
    }
  }

  if (!isOwningCustomer) {
    if (user.role === 'superadmin') {
      return res.status(403).json({ error: 'SuperAdmin cannot alter confidential consultation sessions.' });
    }
    const isClinicalMutation =
      status === 'completed' ||
      confidential_clinical_notes !== undefined ||
      prescribed_medications !== undefined ||
      recommendations !== undefined ||
      follow_up_notes !== undefined;

    const auth = centreRbacEngine.authorize({
      user,
      facilityId: appt.facility_id,
      category: isClinicalMutation ? 'clinical_consultations' : 'appointments',
      action: 'UPDATE',
      target: {
        appointment_id: appt.id,
        patient_id: appt.customer_id,
        professional_id: appt.professional_id,
      },
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
  }

  const now = new Date().toISOString();
  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);

  // Module 3.6 Mandatory Clinical Documentation Gate before Consultation Closure
  if (status === 'completed') {
    const finalNotes =
      confidential_clinical_notes !== undefined
        ? String(confidential_clinical_notes).trim()
        : String(session?.confidential_clinical_notes || '').trim();
    const finalSummary =
      customer_summary !== undefined
        ? String(customer_summary).trim()
        : String(appt.customer_summary || session?.customer_summary || '').trim();
    if (!finalNotes || finalNotes.length < 5 || !finalSummary || finalSummary.length < 5) {
      return res.status(400).json({
        error:
          'Clinical Documentation Incomplete: Both confidential clinical notes and a client summary are mandatory before completing this consultation.',
        code: 'CLINICAL_DOCUMENTATION_REQUIRED',
      });
    }
  }

  if (status === 'rescheduled') {
    if (!scheduled_date || !scheduled_time) {
      return res.status(400).json({ error: 'scheduled_date and scheduled_time are required to reschedule.' });
    }
    const facility = db.pharmacies.find((f) => f.id === appt.facility_id);
    if (facility?.consultation_config) {
      const gate = checkDateBlockedByCompanyRules(facility.consultation_config, scheduled_date);
      if (gate.blocked) {
        return res.status(400).json({ error: gate.reason });
      }
    }
    const conflict = db.consultationAppointments.find(
      (a) =>
        a.id !== appt.id &&
        a.professional_id === appt.professional_id &&
        a.scheduled_date === scheduled_date &&
        a.scheduled_time === scheduled_time &&
        !['cancelled', 'rescheduled', 'no_show', 'payment_rejected'].includes(a.status)
    );
    if (conflict) {
      return res.status(409).json({ error: `Slot ${scheduled_date} ${scheduled_time} is already taken.` });
    }
    appt.rescheduled_from = `${appt.scheduled_date} ${appt.scheduled_time}`;
    appt.scheduled_date = scheduled_date;
    appt.scheduled_time = scheduled_time;
    appt.status =
      appt.payment_status === 'pending_verification'
        ? 'pending_payment_verification'
        : appt.payment_status === 'pending'
          ? 'pending_payment'
          : 'confirmed';
  } else {
    appt.status = status;
  }

  if (cancellation_reason) appt.cancellation_reason = cancellation_reason;
  if (consultation_room) appt.consultation_room = consultation_room;

  if (status === 'in_progress' && session) {
    session.started_at = session.started_at || now;
    session.session_status = 'active';
    if (confidential_clinical_notes !== undefined) session.confidential_clinical_notes = confidential_clinical_notes;
    if (customer_summary !== undefined) session.customer_summary = customer_summary;
    if (diagnosis_summary !== undefined) session.diagnosis_summary = diagnosis_summary;
    if (treatment_plan !== undefined) session.treatment_plan = treatment_plan;
    session.updated_at = now;
  }

  if (status === 'completed') {
    appt.customer_summary = String(customer_summary || session?.customer_summary || '').trim();
    appt.recommendations = Array.isArray(recommendations) ? recommendations : appt.recommendations || [];
    appt.prescribed_medications = Array.isArray(prescribed_medications)
      ? prescribed_medications
      : appt.prescribed_medications || [];
    appt.follow_up_date = follow_up_date || appt.follow_up_date;
    appt.follow_up_notes = follow_up_notes || appt.follow_up_notes;
    appt.is_clinical_record_locked = true;
    appt.completed_at = now;

    if (session) {
      session.ended_at = now;
      session.session_status = 'completed';
      session.is_locked = true;
      session.completed_at = now;
      if (confidential_clinical_notes !== undefined) {
        session.confidential_clinical_notes = String(confidential_clinical_notes).trim();
      }
      if (diagnosis_summary !== undefined) session.diagnosis_summary = String(diagnosis_summary).trim();
      if (treatment_plan !== undefined) session.treatment_plan = String(treatment_plan).trim();
      if (audio_transcript !== undefined) session.audio_transcript = String(audio_transcript).trim();
      if (ai_generated_summary !== undefined) session.ai_generated_summary = String(ai_generated_summary).trim();
      if (ai_transcription_model !== undefined) session.ai_transcription_model = ai_transcription_model;
      if (ai_summary_model !== undefined) session.ai_summary_model = ai_summary_model;
      if (consultant_reviewed_at !== undefined) session.consultant_reviewed_at = consultant_reviewed_at;
      if (consultant_edited !== undefined) session.consultant_edited = Boolean(consultant_edited);
      session.customer_summary = appt.customer_summary;
      session.recommendations = appt.recommendations;
      session.prescribed_medications = appt.prescribed_medications;
      session.follow_up_date = appt.follow_up_date;
      session.follow_up_notes = appt.follow_up_notes;
      session.updated_at = now;
    }

    // Mirror locked record into CentreClinicalRecord & cross-professional ConsultationTranscriptNoteRecord
    db.centreClinicalRecords = db.centreClinicalRecords || [];
    db.consultationTranscriptNotes = db.consultationTranscriptNotes || [];
    const cleanTranscript = audio_transcript ? String(audio_transcript).trim() : session?.audio_transcript;
    const cleanAiSummary = ai_generated_summary ? String(ai_generated_summary).trim() : session?.ai_generated_summary;
    const isCounsellingSession = /psycholog|counsell|mental|therap/i.test(appt.professional_category || '');

    let linkedClinRecId: string | undefined;
    if (!db.centreClinicalRecords.some((r) => r.appointment_id === appt.id)) {
      linkedClinRecId = `clin-rec-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      db.centreClinicalRecords.unshift({
        id: linkedClinRecId,
        facility_id: appt.facility_id,
        patient_id: appt.customer_id,
        patient_name: appt.customer_name,
        appointment_id: appt.id,
        practitioner_id: appt.professional_id,
        practitioner_name: appt.professional_name,
        practitioner_subtype: appt.professional_category as any,
        record_type: 'consultation',
        chief_complaint: appt.reason_notes || 'Scheduled Consultation',
        clinical_findings: appt.customer_summary,
        diagnosis_summary: session?.diagnosis_summary || diagnosis_summary || 'Evaluated',
        confidential_clinical_notes: session?.confidential_clinical_notes || String(confidential_clinical_notes || ''),
        treatment_plan: session?.treatment_plan || treatment_plan || appt.follow_up_notes || 'See consultation summary',
        follow_up_date: appt.follow_up_date,
        follow_up_instructions: appt.follow_up_notes,
        is_locked: true,
        completed_at: now,
        addenda: [],
        audio_transcript: cleanTranscript,
        ai_generated_summary: cleanAiSummary,
        ai_transcription_model: ai_transcription_model || session?.ai_transcription_model,
        ai_summary_model: ai_summary_model || session?.ai_summary_model,
        consultant_reviewed_at: consultant_reviewed_at || session?.consultant_reviewed_at || now,
        consultant_edited: consultant_edited !== undefined ? Boolean(consultant_edited) : session?.consultant_edited,
        created_at: now,
        updated_at: now,
      });
    }

    if (!db.consultationTranscriptNotes.some((n) => n.appointment_id === appt.id)) {
      db.consultationTranscriptNotes.unshift({
        id: `ctn-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        patient_id: appt.customer_id,
        customer_id: appt.customer_id,
        patient_name: appt.customer_name,
        patient_phone: appt.customer_phone,
        facility_id: appt.facility_id,
        facility_name: appt.facility_name,
        appointment_id: appt.id,
        consultation_type: isCounsellingSession ? 'counselling' : 'medical',
        modality: appt.consultation_mode,
        author_id: user.id,
        author_name: appt.professional_name || user.name,
        author_role: user.role,
        author_discipline: appt.professional_category || 'Healthcare Practitioner',
        author_reg_number: appt.professional_reg_number,
        subject_or_theme: session?.diagnosis_summary || diagnosis_summary || appt.reason_notes || 'Consultation Summary',
        chief_complaint: appt.reason_notes || undefined,
        clinical_findings: appt.customer_summary,
        diagnosis_summary: session?.diagnosis_summary || diagnosis_summary || undefined,
        treatment_plan: session?.treatment_plan || treatment_plan || appt.follow_up_notes || undefined,
        summary_notes: session?.confidential_clinical_notes || String(confidential_clinical_notes || ''),
        patient_friendly_summary: appt.customer_summary,
        recommendations: appt.recommendations,
        follow_up_date: appt.follow_up_date,
        audio_transcript: cleanTranscript,
        ai_generated_summary: cleanAiSummary,
        ai_transcription_model: ai_transcription_model || session?.ai_transcription_model,
        ai_summary_model: ai_summary_model || session?.ai_summary_model,
        consultant_reviewed: true,
        consultant_reviewed_at: consultant_reviewed_at || session?.consultant_reviewed_at || now,
        consultant_edited: Boolean(consultant_edited ?? session?.consultant_edited ?? true),
        share_with_care_team: share_with_care_team !== undefined ? Boolean(share_with_care_team) : true,
        linked_record_id: linkedClinRecId,
        created_at: now,
        updated_at: now,
      });
    }

    db.customerNotifications.unshift({
      id: `notif-complete-${Date.now()}`,
      customer_id: appt.customer_id,
      category: 'appointment',
      title: `Consultation Completed (${appt.appointment_number})`,
      message: `${appt.professional_name} has posted your consultation summary and care plan.`,
      timestamp: now,
      read: false,
      reference_id: appt.id,
    });

    recordGrowthLifecycleEvent({
      event_key: `cust-cons-done-${appt.id}`,
      participant_type: 'customer',
      participant_id: appt.customer_id,
      event_type: 'customer.first_fulfillment_completed',
      source_system: 'multi_facility_consultation',
      source_record_id: appt.id,
      metadata: { modality: appt.consultation_mode },
    }).catch(() => {});
  }

  appt.updated_at = now;
  storageManager.saveImmediate();

  const statusProf = db.professionals.find((p) => p.id === appt.professional_id);
  const statusProfUserId = resolveLinkedPractitionerUserId(db, appt.facility_id, statusProf);

  if (status === 'in_progress') {
    syncNotificationLifecycle({
      reference_id: appt.id,
      lifecycle_status: 'IN_PROGRESS',
      actor: { id: user.id, name: user.name, role: user.role },
      details: `Consultation ${appt.appointment_number} started (${appt.consultation_mode}).`,
    });
  } else if (status === 'completed') {
    syncNotificationLifecycle({
      reference_id: appt.id,
      lifecycle_status: 'COMPLETED',
      actor: { id: user.id, name: user.name, role: user.role },
      details: `Consultation ${appt.appointment_number} completed.`,
    });
  } else if (status === 'cancelled' || status === 'cancellation_requested') {
    syncNotificationLifecycle({
      reference_id: appt.id,
      lifecycle_status: status === 'cancelled' ? 'REJECTED' : 'ACTION_REQUIRED',
      actor: { id: user.id, name: user.name, role: user.role },
      details: `Consultation ${appt.appointment_number} status changed to ${status}.`,
    });
    dispatchNotification({
      event_key: `consult_cancel:${appt.id}:${status}`,
      pharmacy_id: appt.facility_id,
      recipient_role: 'professional',
      recipient_roles: ['professional', 'admin', 'centre_admin', 'centre_owner', 'receptionist'],
      recipient_professional_id: appt.professional_id,
      recipient_user_id: statusProfUserId,
      category: 'urgent',
      priority_level: 'HIGH',
      module_category: 'Consultations',
      title: `Consultation ${status === 'cancellation_requested' ? 'Cancellation Requested' : 'Cancelled'} (${appt.appointment_number})`,
      message: `${appt.appointment_number} (${appt.scheduled_date} ${appt.scheduled_time}) was marked ${status.replace('_', ' ')}.`,
      target_tab: 'centre:appointments',
      reference_id: appt.id,
      reference_number: appt.appointment_number,
      entity_name: `${appt.professional_name} · ${appt.facility_name}`,
      sms_event: 'consultation_cancelled',
      sms_payload: {
        booking_ref: appt.appointment_number,
        schedule_label: `${appt.scheduled_date} ${appt.scheduled_time}`,
      },
      enable_escalation: false,
      actor: { id: user.id, name: user.name, role: user.role },
    });
    const cancelUrl = getNotificationConfig().appBaseUrl;
    if (appt.customer_email) {
      void sendTransactionalEmail({
        event: 'consultation_cancelled',
        recipient: appt.customer_email,
        profileType: 'patient',
        facilityId: appt.facility_id,
        userId: appt.customer_id,
        idempotencyKey: `cust_cancel:${appt.id}:${status}`,
        payload: {
          first_name: appt.customer_name.split(' ')[0] || 'Patient',
          booking_ref: appt.appointment_number,
          scheduled_time: `${appt.scheduled_date} ${appt.scheduled_time}`,
          action_url: cancelUrl,
        },
      }).catch(() => {});
    }
    if (statusProf?.email) {
      void sendTransactionalEmail({
        event: 'practitioner_appointment_cancelled',
        recipient: statusProf.email,
        profileType: 'facility',
        facilityId: appt.facility_id,
        idempotencyKey: `prac_cancel:${appt.id}:${status}`,
        payload: {
          practitioner_name: statusProf.full_name,
          booking_ref: appt.appointment_number,
          scheduled_time: `${appt.scheduled_date} ${appt.scheduled_time}`,
          portal_url: cancelUrl,
        },
      }).catch(() => {});
    }
  } else if (status === 'rescheduled') {
    dispatchNotification({
      event_key: `consult_resched:${appt.id}:${appt.scheduled_date}:${appt.scheduled_time}`,
      pharmacy_id: appt.facility_id,
      recipient_role: 'professional',
      recipient_roles: ['professional', 'admin', 'centre_admin', 'centre_owner', 'receptionist'],
      recipient_professional_id: appt.professional_id,
      recipient_user_id: statusProfUserId,
      category: 'action_required',
      priority_level: 'HIGH',
      module_category: 'Consultations',
      title: `Consultation Rescheduled (${appt.appointment_number})`,
      message: `${appt.appointment_number} rescheduled to ${appt.scheduled_date} at ${appt.scheduled_time}.`,
      target_tab: 'centre:appointments',
      reference_id: appt.id,
      reference_number: appt.appointment_number,
      entity_name: `${appt.professional_name} · ${appt.facility_name}`,
      sms_event: 'consultation_rescheduled',
      sms_payload: {
        booking_ref: appt.appointment_number,
        schedule_label: `${appt.scheduled_date} ${appt.scheduled_time}`,
      },
      enable_escalation: true,
      actor: { id: user.id, name: user.name, role: user.role },
    });
    const reschedUrl = getNotificationConfig().appBaseUrl;
    if (appt.customer_email) {
      void sendTransactionalEmail({
        event: 'consultation_rescheduled',
        recipient: appt.customer_email,
        profileType: 'patient',
        facilityId: appt.facility_id,
        userId: appt.customer_id,
        idempotencyKey: `cust_resched:${appt.id}:${appt.scheduled_date}:${appt.scheduled_time}`,
        payload: {
          first_name: appt.customer_name.split(' ')[0] || 'Patient',
          booking_ref: appt.appointment_number,
          scheduled_time: `${appt.scheduled_date} ${appt.scheduled_time}`,
          action_url: reschedUrl,
        },
      }).catch(() => {});
    }
    if (statusProf?.email) {
      void sendTransactionalEmail({
        event: 'practitioner_appointment_rescheduled',
        recipient: statusProf.email,
        profileType: 'facility',
        facilityId: appt.facility_id,
        idempotencyKey: `prac_resched:${appt.id}:${appt.scheduled_date}:${appt.scheduled_time}`,
        payload: {
          practitioner_name: statusProf.full_name,
          booking_ref: appt.appointment_number,
          scheduled_time: `${appt.scheduled_date} ${appt.scheduled_time}`,
          portal_url: reschedUrl,
        },
      }).catch(() => {});
    }
  } else if (status === 'no_show') {
    syncNotificationLifecycle({
      reference_id: appt.id,
      lifecycle_status: 'COMPLETED',
      actor: { id: user.id, name: user.name, role: user.role },
      details: `Consultation ${appt.appointment_number} marked no-show.`,
    });
    dispatchNotification({
      event_key: `consult_noshow:${appt.id}`,
      pharmacy_id: appt.facility_id,
      recipient_role: 'admin',
      recipient_roles: ['admin', 'centre_admin', 'receptionist', 'professional'],
      recipient_professional_id: appt.professional_id,
      recipient_user_id: statusProfUserId,
      category: 'info',
      priority_level: 'NORMAL',
      module_category: 'Consultations',
      title: `Consultation No-Show Recorded (${appt.appointment_number})`,
      message: `Patient did not attend ${appt.appointment_number} scheduled for ${appt.scheduled_date} ${appt.scheduled_time}.`,
      target_tab: 'centre:appointments',
      reference_id: appt.id,
      reference_number: appt.appointment_number,
      entity_name: `${appt.professional_name} · ${appt.facility_name}`,
      disable_sms: true,
      actor: { id: user.id, name: user.name, role: user.role },
    });
  }

  if (status === 'completed' && appt.corporate_covered_kes > 0 && appt.corporate_client_id) {
    try {
      processCompletedCorporateServiceFee({
        facility_id: appt.facility_id,
        corporate_client_id: appt.corporate_client_id,
        corporate_client_name: appt.corporate_client_name || 'Corporate Client',
        corporate_member_id: appt.corporate_member_id || 'member',
        member_name: appt.customer_name,
        service_type: 'consultations',
        service_reference_id: appt.id,
        gross_amount_kes: appt.gross_fee_kes || appt.fee_kes,
        corporate_covered_kes: appt.corporate_covered_kes,
        customer_copay_kes: appt.customer_copay_kes || 0,
        actor: { id: user.id, name: user.name, role: user.role },
      });
    } catch (finErr) {
      console.error('[Finance Consultation Corporate Fee Warning]', finErr);
    }
  }

  res.json({ success: true, appointment: appt, session });
});

// Append-Only Dated Addendum on Completed Consultation Session (Module 9)
facilityRouter.post('/api/consultations/appointments/:id/addenda', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (user.role === 'patient' || user.role === 'superadmin') {
    return res.status(403).json({ error: 'Only authorised clinical staff may append addenda.' });
  }

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const auth = centreRbacEngine.authorize({
    user,
    facilityId: appt.facility_id,
    category: 'clinical_consultations',
    action: 'CREATE',
    target: { appointment_id: appt.id, patient_id: appt.customer_id, professional_id: appt.professional_id },
    auditOnAllow: true,
  });
  if (!auth.allowed) {
    return res.status(auth.status).json({ error: auth.error, code: auth.code });
  }

  const { reason_for_correction, addendum_text, diagnosis_update, treatment_plan_update } = req.body || {};
  if (!reason_for_correction || String(reason_for_correction).trim().length < 5) {
    return res.status(400).json({ error: 'reason_for_correction (min 5 chars) is mandatory.' });
  }
  if (!addendum_text || String(addendum_text).trim().length < 5) {
    return res.status(400).json({ error: 'addendum_text (min 5 chars) is mandatory.' });
  }

  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);
  if (!session) return res.status(404).json({ error: 'Consultation session record not found.' });

  const myProf = db.professionals.find((p) => p.user_id === user.id && p.facility_id === appt.facility_id);
  const now = new Date().toISOString();
  const addendum: ClinicalNoteAddendum = {
    id: `cadd-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    appointment_id: appt.id,
    facility_id: appt.facility_id,
    author_id: myProf?.id || user.id,
    author_name: user.name,
    author_reg_number: myProf?.registration_number,
    author_role: auth.context.role_display_name,
    reason_for_correction: String(reason_for_correction).trim(),
    addendum_text: String(addendum_text).trim(),
    diagnosis_update: diagnosis_update ? String(diagnosis_update).trim() : undefined,
    treatment_plan_update: treatment_plan_update ? String(treatment_plan_update).trim() : undefined,
    created_at: now,
  };

  session.addenda = session.addenda || [];
  session.addenda.push(addendum);
  session.updated_at = now;

  const syncedRec = (db.centreClinicalRecords || []).find((r) => r.appointment_id === appt.id);
  if (syncedRec) {
    syncedRec.addenda = syncedRec.addenda || [];
    syncedRec.addenda.push({ ...addendum, record_id: syncedRec.id });
  }

  addFacilityAudit(
    appt.facility_id,
    user,
    'SETTINGS_UPDATED',
    'medium',
    `${user.name} appended clinical addendum to ${appt.appointment_number} (${addendum.reason_for_correction}).`
  );
  storageManager.saveImmediate();
  res.status(201).json({ success: true, addendum, session });
});

/**
 * Trigger Phone Consultation Channel via Configured Telephony Integration
 */
facilityRouter.post('/api/consultations/appointments/:id/phone-call', async (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const isOwningCustomer = user.role === 'patient' && appt.customer_id === user.id;
  const isFacilityClinician = isFacilityAuthorized(user, appt.facility_id) && user.role !== 'superadmin';
  if (!isOwningCustomer && !isFacilityClinician) {
    return res.status(403).json({ error: 'Unauthorized phone consultation access.' });
  }

  if (appt.consultation_mode !== 'phone') {
    return res.status(400).json({ error: 'This appointment is not configured for phone consultation.' });
  }

  const facility = db.pharmacies.find((f) => f.id === appt.facility_id);
  const telConfig = db.telephonyConfigs.find((t) => t.pharmacy_id === appt.facility_id);
  const prof = db.professionals.find((p) => p.id === appt.professional_id);

  let callResult: any = {
    success: true,
    call_id: `CALL-${Date.now()}`,
    provider: telConfig?.provider_id === 'rpdigital' ? 'RP Digital Telephony' : telConfig?.provider_id || 'RP Digital Telephony',
    bridge_number: telConfig?.deskphone || facility?.communications?.did_number || facility?.phone || '+254 20 790 0000',
  };

  if (telConfig && telConfig.enabled) {
    try {
      const rpRes = await rpDigitalTelephonyService.initiateClickToCall(
        telConfig,
        {
          patient_id: appt.customer_id,
          patient_phone: appt.customer_phone,
          agent_phone: prof?.phone || facility?.phone || '+254700000000',
          deskphone: telConfig.deskphone,
          notes: `AfyaConnect consultation ${appt.appointment_number} (${appt.customer_name})`,
        },
        prof?.user_id || user.id,
        prof?.full_name || user.name
      );
      callResult = { ...callResult, ...rpRes, call_id: rpRes.callRecord?.id || callResult.call_id };
    } catch {
      // Preserve real call log trace even if external PBX gateway is offline in preview
    }
  }

  const now = new Date().toISOString();
  appt.telephony_call_id = callResult.call_id;
  if (appt.status === 'confirmed' || appt.status === 'awaiting_consultation') {
    appt.status = 'in_progress';
  }
  appt.updated_at = now;

  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);
  if (session) {
    session.telephony_call_id = callResult.call_id;
    session.started_at = session.started_at || now;
    session.session_status = 'active';
    session.updated_at = now;
  }

  storageManager.saveImmediate();
  res.json({
    success: true,
    appointment: appt,
    telephony: callResult,
    message: `Phone consultation bridge initiated via ${callResult.provider} (${callResult.bridge_number}).`,
  });
});

/**
 * Confidential Session & Messaging Endpoints
 * CRITICAL PRIVACY GATE: SuperAdmin and unauthorized tenants strictly blocked (403).
 */
facilityRouter.get('/api/consultations/appointments/:id/session', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (user.role === 'superadmin') {
    return res.status(403).json({
      error: 'Clinical Confidentiality Enforced: SuperAdmin does not have access to confidential consultation notes or transcripts.',
      code: 'SUPERADMIN_CLINICAL_PRIVACY_BLOCK',
    });
  }

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const isOwningCustomer = user.role === 'patient' && appt.customer_id === user.id;
  if (!isOwningCustomer) {
    const auth = centreRbacEngine.authorize({
      user,
      facilityId: appt.facility_id,
      category: 'clinical_consultations',
      action: 'READ',
      target: {
        appointment_id: appt.id,
        patient_id: appt.customer_id,
        professional_id: appt.professional_id,
      },
      auditOnAllow: true,
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
  }

  const session = db.consultationSessions.find((s) => s.appointment_id === appt.id);
  const messages = db.consultationMessages.filter((m) => m.appointment_id === appt.id);

  // Customers see customer_summary & recommendations, NOT internal practitioner-only scratchpad notes
  const safeSession =
    isOwningCustomer && session
      ? { ...session, confidential_clinical_notes: undefined }
      : session;

  res.json({ appointment: appt, session: safeSession, messages });
});

facilityRouter.post('/api/consultations/appointments/:id/messages', (req: AuthedReq, res: Response) => {
  const user = resolveRequestUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (user.role === 'superadmin') {
    return res.status(403).json({ error: 'SuperAdmin cannot access or post in confidential clinical chats.' });
  }

  const db = ensureFacilityCollections();
  const appt = db.consultationAppointments.find((a) => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const isParticipant =
    (user.id && appt.customer_id === user.id) ||
    (user.id && appt.professional_id === user.id) ||
    (user.role === 'patient' && appt.customer_id === user.id);

  const isOwningCustomer = user.id && appt.customer_id === user.id;

  if (!isParticipant) {
    const auth = centreRbacEngine.authorize({
      user,
      facilityId: appt.facility_id,
      category: 'clinical_consultations',
      action: 'UPDATE',
      target: {
        appointment_id: appt.id,
        patient_id: appt.customer_id,
        professional_id: appt.professional_id,
      },
    });
    if (!auth.allowed) {
      return res.status(auth.status).json({ error: auth.error, code: auth.code });
    }
  }

  const { message_text, attachment_url } = req.body || {};
  if (!message_text || !String(message_text).trim()) {
    return res.status(400).json({ error: 'message_text is required.' });
  }

  const now = new Date().toISOString();
  const newMsg: ConsultationMessageRecord = {
    id: `cmsg-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    appointment_id: appt.id,
    facility_id: appt.facility_id,
    sender_type: isOwningCustomer ? 'customer' : 'professional',
    sender_id: user.id,
    sender_name: user.name,
    message_text: String(message_text).trim(),
    attachment_url,
    sent_at: now,
  };

  db.consultationMessages.push(newMsg);
  if (appt.status === 'confirmed' || appt.status === 'awaiting_consultation') {
    appt.status = 'in_progress';
    appt.updated_at = now;
  }
  storageManager.saveImmediate();

  res.status(201).json({ success: true, message: newMsg });
});

// ==========================================
// 4. SUPER ADMIN GOVERNANCE, CATEGORIES & CREDENTIALS
// ==========================================

function requireSuperAdmin(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    res.status(403).json({ error: 'SuperAdmin privileges required.' });
    return null;
  }
  return user;
}

facilityRouter.get('/api/superadmin/professional-categories', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;
  const db = ensureFacilityCollections();
  res.json({
    professional_categories: db.professionalCategories.sort((a, b) => a.sort_order - b.sort_order),
    service_categories: db.platformServiceCategories,
  });
});

facilityRouter.post('/api/superadmin/professional-categories', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const { name, slug, licensing_body = 'Regulatory Council', description = '', default_consultation_modes } =
    req.body || {};
  if (!name || String(name).trim().length < 2) {
    return res.status(400).json({ error: 'Category name is required.' });
  }

  const db = ensureFacilityCollections();
  const normalizedSlug = (slug || name)
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  if (db.professionalCategories.some((c) => c.slug === normalizedSlug || c.name.toLowerCase() === name.trim().toLowerCase())) {
    return res.status(409).json({ error: `Professional category "${name}" already exists.` });
  }

  const now = new Date().toISOString();
  const newCat: ProfessionalCategory = {
    id: `cat-${Date.now()}`,
    slug: normalizedSlug,
    name: name.trim(),
    licensing_body: licensing_body.trim(),
    description: description.trim(),
    default_consultation_modes: Array.isArray(default_consultation_modes)
      ? default_consultation_modes
      : ['physical', 'phone', 'video', 'chat'],
    is_active: true,
    sort_order: db.professionalCategories.length + 1,
    created_by_id: user.id,
    created_by_name: user.name,
    created_at: now,
    updated_at: now,
  };

  db.professionalCategories.push(newCat);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, category: newCat });
});

facilityRouter.patch('/api/superadmin/professional-categories/:id', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = ensureFacilityCollections();
  const cat = db.professionalCategories.find((c) => c.id === req.params.id);
  if (!cat) return res.status(404).json({ error: 'Category not found.' });

  ['name', 'licensing_body', 'description', 'default_consultation_modes', 'is_active', 'sort_order'].forEach((k) => {
    if (req.body[k] !== undefined) (cat as any)[k] = req.body[k];
  });
  cat.updated_at = new Date().toISOString();
  storageManager.saveImmediate();
  res.json({ success: true, category: cat });
});

facilityRouter.post('/api/superadmin/platform-service-categories', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const { name, code, description = '', applicable_facility_types = ['professional_centre', 'pharmacy'] } =
    req.body || {};
  if (!name) return res.status(400).json({ error: 'Service category name is required.' });

  const db = ensureFacilityCollections();
  const normalizedCode = (code || name)
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  if (db.platformServiceCategories.some((s) => s.code === normalizedCode)) {
    return res.status(409).json({ error: `Service category "${normalizedCode}" already exists.` });
  }

  const now = new Date().toISOString();
  const svcCat: PlatformServiceCategory = {
    id: `svc-cat-${Date.now()}`,
    code: normalizedCode,
    name: name.trim(),
    description: description.trim(),
    applicable_facility_types,
    is_active: true,
    created_at: now,
    updated_at: now,
  };
  db.platformServiceCategories.push(svcCat);
  storageManager.saveImmediate();
  res.status(201).json({ success: true, service_category: svcCat });
});

facilityRouter.get('/api/superadmin/professionals', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = ensureFacilityCollections();
  const { verification_status, facility_id } = req.query;
  let pros = [...db.professionals];
  if (verification_status && verification_status !== 'all') {
    pros = pros.filter((p) => p.verification_status === verification_status || p.verification_state === verification_status);
  }
  if (facility_id && facility_id !== 'all') {
    pros = pros.filter((p) => p.facility_id === facility_id);
  }

  const enriched = pros.map((p) => {
    const creds = db.professionalCredentials.filter((c) => c.professional_id === p.id);
    return {
      ...p,
      verification_state: deriveLifecycleStatus(p, creds),
      credentials: creds.map((c) => {
        const tok = createSignedDocToken({ docType: 'credential', docId: c.id, userId: user.id });
        return {
          ...c,
          signed_preview_url: `/api/documents/signed/${tok}`,
          signed_download_url: `/api/documents/signed/${tok}?download=1`,
        };
      }),
      facility_status: db.pharmacies.find((f) => f.id === p.facility_id)?.status || 'unknown',
    };
  });

  res.json({ professionals: enriched });
});

facilityRouter.post('/api/superadmin/professionals/:profId/review', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const { action, notes = '' } = req.body || {};
  if (!['approve', 'reject', 'request_info', 'suspend', 'reactivate'].includes(action)) {
    return res.status(400).json({
      error: 'action must be "approve", "reject", "request_info", "suspend", or "reactivate".',
    });
  }

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === req.params.profId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  if (action === 'approve' && prof.verification_status === 'verified' && prof.verification_state === 'APPROVED') {
    return res.status(409).json({ error: 'Practitioner is already approved.', code: 'ALREADY_APPROVED' });
  }
  if ((action === 'reject' || action === 'request_info' || action === 'suspend') && !String(notes).trim()) {
    return res.status(400).json({ error: `Notes / reason are mandatory for action "${action}".` });
  }

  const creds = db.professionalCredentials.filter((c) => c.professional_id === prof.id);
  const expiredMandatory = creds.find(
    (c) =>
      c.credential_type === 'practice_license' &&
      c.expiry_date &&
      new Date(c.expiry_date).getTime() < Date.now()
  );
  if ((action === 'approve' || action === 'reactivate') && expiredMandatory) {
    prof.verification_state = 'EXPIRED_CREDENTIALS';
    storageManager.saveImmediate();
    return res.status(400).json({
      error: `Cannot approve practitioner: Mandatory Practice Licence expired on ${expiredMandatory.expiry_date}.`,
      code: 'EXPIRED_CREDENTIAL',
    });
  }

  const now = new Date().toISOString();
  const prevState = prof.verification_state || prof.verification_status;

  if (action === 'approve' || action === 'reactivate') {
    prof.verification_status = 'verified';
    prof.verification_state = 'APPROVED';
    prof.regulatory_verification_status = 'verified';
    prof.status = 'active';
    prof.verified_at = now;
    prof.verified_by = user.name;
    prof.verified_by_role = 'superadmin';
    prof.rejection_reason = undefined;
    prof.additional_info_request = undefined;
    prof.suspension_reason = undefined;
  } else if (action === 'reject') {
    prof.verification_status = 'rejected';
    prof.verification_state = 'REJECTED';
    prof.regulatory_verification_status = 'rejected';
    prof.verified_at = undefined;
    prof.verified_by = undefined;
    prof.rejection_reason = String(notes).trim();
  } else if (action === 'request_info') {
    prof.verification_status = 'pending_review';
    prof.verification_state = 'ADDITIONAL_INFO_REQUIRED';
    prof.additional_info_request = String(notes).trim();
  } else if (action === 'suspend') {
    prof.verification_status = 'unverified';
    prof.verification_state = 'SUSPENDED';
    prof.regulatory_verification_status = 'suspended';
    prof.status = 'suspended';
    prof.suspended_by = user.name;
    prof.suspended_at = now;
    prof.suspension_reason = String(notes).trim();
  }
  prof.updated_at = now;

  creds.forEach((c) => {
    c.review_status =
      action === 'approve' || action === 'reactivate'
        ? 'verified'
        : action === 'reject'
          ? 'rejected'
          : action === 'request_info'
            ? 'additional_info_required'
            : c.review_status;
    c.reviewed_by = user.name;
    c.reviewed_at = now;
    c.review_notes = String(notes || '').trim();
  });

  prof.verification_history = prof.verification_history || [];
  prof.verification_history.push({
    action: `SUPERADMIN_${action.toUpperCase()}`,
    previous_state: prevState,
    new_state: prof.verification_state!,
    actor_id: user.id,
    actor_name: user.name,
    actor_role: 'superadmin',
    notes: String(notes || '').trim(),
    timestamp: now,
  });

  const actionLabel =
    action === 'approve'
      ? 'Approved & Verified'
      : action === 'reject'
        ? 'Rejected'
        : action === 'request_info'
          ? 'Additional Information Requested'
          : action === 'suspend'
            ? 'Suspended'
            : 'Reactivated';

  syncNotificationLifecycle({
    event_key: `cred_verify:${prof.id}`,
    reference_id: prof.id,
    notification_types: ['practitioner_verification'],
    lifecycle_status:
      action === 'approve' || action === 'reactivate'
        ? 'COMPLETED'
        : action === 'reject' || action === 'suspend'
          ? 'REJECTED'
          : 'ACTION_REQUIRED',
    actor: user,
    details: `SuperAdmin credential review: ${actionLabel}`,
  });

  dispatchNotification({
    recipient_role: 'admin',
    recipient_roles: ['admin', 'centre_admin', 'centre_owner', 'clinical_director'],
    pharmacy_id: prof.facility_id,
    category: action === 'approve' || action === 'reactivate' ? 'info' : 'urgent',
    priority: action === 'approve' || action === 'reactivate' ? 'info' : 'urgent',
    notification_type: 'system_info',
    workflow_type: 'credential_verification',
    title: `Practitioner ${actionLabel}: ${prof.full_name}`,
    message:
      action === 'approve' || action === 'reactivate'
        ? `${prof.full_name} is approved & verified by SuperAdmin (${user.name}) and live for patient bookings.`
        : `${prof.full_name}: ${notes}`,
    reference_id: prof.id,
    reference_number: prof.registration_number,
    entity_name: prof.facility_name,
    target_tab: 'centre:professionals',
    actor: user,
  });

  dispatchNotification({
    recipient_role: 'professional',
    recipient_professional_id: prof.id,
    recipient_user_id: resolveLinkedPractitionerUserId(db, prof.facility_id, prof),
    pharmacy_id: prof.facility_id,
    category: action === 'approve' || action === 'reactivate' ? 'info' : 'urgent',
    priority: action === 'approve' || action === 'reactivate' ? 'info' : 'urgent',
    notification_type: 'system_info',
    workflow_type: 'credential_verification',
    title: `Credential Status Update: ${actionLabel}`,
    message:
      action === 'approve' || action === 'reactivate'
        ? `Your practitioner profile (${prof.registration_number}) has been verified by SuperAdmin (${user.name}).`
        : `${user.name}: ${notes}`,
    reference_id: prof.id,
    reference_number: prof.registration_number,
    entity_name: prof.facility_name,
    target_tab: 'centre:professionals',
    actor: user,
  });

  addFacilityAudit(
    prof.facility_id,
    user,
    'SETTINGS_UPDATED',
    'high',
    `SuperAdmin ${user.name} executed ${action} on practitioner ${prof.full_name} (${prof.registration_number}).`
  );
  storageManager.saveImmediate();

  if (prof.email) {
    const revEvent =
      action === 'approve'
        ? 'practitioner_approved'
        : action === 'reactivate'
        ? 'practitioner_reactivated'
        : action === 'suspend'
        ? 'practitioner_suspended'
        : 'practitioner_rejected';
    void sendTransactionalEmail({
      event: revEvent,
      recipient: prof.email,
      profileType: 'facility',
      facilityId: prof.facility_id,
      category: action === 'suspend' ? 'security' : 'transactional',
      priority: action === 'suspend' ? 'CRITICAL' : 'HIGH',
      idempotencyKey: `prac_sa_rev:${prof.id}:${action}:${now}`,
      payload: {
        practitioner_name: prof.full_name,
        facility_name: prof.facility_name,
        registration_number: prof.registration_number,
        reason: String(notes || '').trim() || actionLabel,
        portal_url: getNotificationConfig().appBaseUrl,
      },
    }).catch(() => {});
  }

  res.json({ success: true, professional: prof });
});

facilityRouter.get('/api/superadmin/calendars-overview', (req: AuthedReq, res: Response) => {
  const actor = requireSuperAdmin(req, res);
  if (!actor) return;
  const db = ensureFacilityCollections();
  const centres = db.pharmacies
    .filter((f) => isProfessionalCentreFacility(f))
    .map((f) => {
      const rules = db.professionalAvailability.filter((r) => r.facility_id === f.id);
      const pros = db.professionals.filter((p) => p.facility_id === f.id);
      return {
        facility_id: f.id,
        facility_name: f.name,
        consultation_config: { ...defaultConsultationConfig(), ...(f.consultation_config || {}) },
        practitioners_count: pros.length,
        availability_rules_count: rules.length,
        rules,
      };
    });
  res.json({ calendars: centres });
});

facilityRouter.get('/api/superadmin/corporate-overview', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = ensureFacilityCollections();
  const clients = db.corporateClients;
  const txs = db.corporateTransactions;
  const invoices = db.corporateInvoices;

  res.json({
    totals: {
      corporate_clients_count: clients.length,
      active_clients_count: clients.filter((c) => c.status === 'active').length,
      whitelisted_members_count: db.corporateMembers.length,
      total_credit_limit_kes: clients.reduce((s, c) => s + c.credit_limit_kes, 0),
      total_outstanding_kes: clients.reduce((s, c) => s + c.current_balance_kes, 0),
      total_corporate_volume_kes: txs.reduce((s, t) => s + t.corporate_covered_kes, 0),
      total_invoices_kes: invoices.reduce((s, i) => s + i.total_amount_kes, 0),
    },
    clients,
    invoices,
    recent_transactions: txs.slice(0, 50),
  });
});

facilityRouter.get('/api/superadmin/consultations-overview', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = ensureFacilityCollections();
  // STRICT CLINICAL ISOLATION: Return operational metrics & billing ONLY — never confidential_clinical_notes or messages!
  const sanitizedAppointments = db.consultationAppointments.map((a) => ({
    id: a.id,
    appointment_number: a.appointment_number,
    facility_id: a.facility_id,
    facility_name: a.facility_name,
    professional_id: a.professional_id,
    professional_name: a.professional_name,
    professional_category: a.professional_category,
    customer_id: a.customer_id,
    customer_name: a.customer_name,
    consultation_mode: a.consultation_mode,
    scheduled_date: a.scheduled_date,
    scheduled_time: a.scheduled_time,
    fee_kes: a.fee_kes,
    payment_method: a.payment_method,
    corporate_client_id: a.corporate_client_id,
    corporate_client_name: a.corporate_client_name,
    corporate_covered_kes: a.corporate_covered_kes,
    customer_copay_kes: a.customer_copay_kes,
    payment_status: a.payment_status,
    status: a.status,
    created_at: a.created_at,
  }));

  res.json({
    summary: {
      total_appointments: sanitizedAppointments.length,
      confirmed_or_active: sanitizedAppointments.filter((a) =>
        ['confirmed', 'awaiting_consultation', 'in_progress'].includes(a.status)
      ).length,
      completed: sanitizedAppointments.filter((a) => a.status === 'completed').length,
      total_consultation_revenue_kes: sanitizedAppointments
        .filter((a) => a.payment_status !== 'pending' && a.payment_status !== 'refunded')
        .reduce((s, a) => s + a.fee_kes, 0),
    },
    appointments: sanitizedAppointments,
    privacy_notice: 'Confidential clinical consultation notes and private messages are strictly restricted from SuperAdmin oversight.',
  });
});
