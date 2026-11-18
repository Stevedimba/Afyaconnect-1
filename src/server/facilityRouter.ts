import express, { Request, Response } from 'express';
import {
  CentrePermissionCategory,
  ConsultationAppointment,
  ConsultationMessageRecord,
  ConsultationMode,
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
  ProfessionalAvailabilitySlotRule,
  ProfessionalCategory,
  ProfessionalCredential,
  ProfessionalProfile,
  ProfessionalService,
  Role,
  UserSession,
} from '../types/index.ts';
import { DatabaseState, storageManager } from './storage.ts';
import { entitlementEngine } from './subscription/FeatureEntitlementEngine.ts';
import {
  isNonPharmacyFacility,
  professionalSubscriptionEngine,
} from './subscription/ProfessionalSubscriptionEngine.ts';
import { executeAtomicCorporateCharge } from './corporateRouter.ts';
import { rpDigitalTelephonyService } from './telephony/RPDigitalTelephonyService.ts';
import { recordGrowthLifecycleEvent } from './growthEngine.ts';
import {
  allocateVerifiedPaymentToWallet,
  processCompletedCorporateServiceFee,
} from './financeEngine.ts';
import {
  DEFAULT_PLATFORM_SERVICE_CATEGORIES,
  DEFAULT_PROFESSIONAL_CATEGORIES,
} from '../data/defaultFacilityConfig.ts';
import {
  centreRbacEngine,
  isProfessionalCentreFacility,
  PHARMACY_ONLY_ROLES,
} from './rbac/CentreRbacEngine.ts';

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
    reschedule_window_hours: 6,
    cancellation_window_hours: 12,
    reschedule_policy: 'Patients may reschedule at least 6 hours prior to appointment time.',
    cancellation_policy: 'Cancellations permitted up to 12 hours before consultation start.',
    video_provider: 'AfyaConnect Secure WebRTC Room',
    phone_telephony_mode: 'rp_digital',
    updated_at: new Date().toISOString(),
  };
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

function generateAvailableSlotsForProfessional(
  prof: ProfessionalProfile,
  facility: PharmacyTenant,
  dateStr: string,
  mode?: ConsultationMode
) {
  const db = ensureFacilityCollections();
  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) return [];
  const dow = parsedDate.getUTCDay();

  const facConfig = facility.consultation_config || defaultConsultationConfig();
  const rules = db.professionalAvailability.filter(
    (r) => r.professional_id === prof.id && r.is_active && r.day_of_week === dow
  );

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
            },
          ]
        : [];

  const bookedTimes = new Set(
    db.consultationAppointments
      .filter(
        (a) =>
          a.professional_id === prof.id &&
          a.scheduled_date === dateStr &&
          !['cancelled', 'rescheduled', 'no_show'].includes(a.status)
      )
      .map((a) => a.scheduled_time)
  );

  const slots: Array<{
    time: string;
    duration_minutes: number;
    available: boolean;
    allowed_modes: ConsultationMode[];
    consultation_room?: string;
  }> = [];

  effectiveWindows.forEach((win) => {
    if (mode && !win.allowed_modes.includes(mode)) return;
    const startMins = timeToMinutes(win.start_time);
    const endMins = timeToMinutes(win.end_time);
    const step = Math.max(10, win.slot_duration_minutes || 30);

    for (let t = startMins; t + step <= endMins; t += step) {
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

facilityRouter.get('/api/public/facilities', (req: Request, res: Response) => {
  const db = ensureFacilityCollections();
  const { facility_type, county, search } = req.query;

  let list = db.pharmacies.filter((p) => {
    if (p.status !== 'active') return false;
    if (isNonPharmacyFacility(p)) {
      return professionalSubscriptionEngine.isMarketplaceVisible(p.id).visible;
    }
    return true;
  });
  if (facility_type && facility_type !== 'all') {
    list = list.filter((p) => (p.facility_type || 'pharmacy') === facility_type);
  }
  if (county && county !== 'all') {
    list = list.filter((p) => p.county.toLowerCase() === String(county).toLowerCase());
  }
  if (search && typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.county.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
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
facilityRouter.post('/api/facilities/register', (req: Request, res: Response) => {
  try {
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

    const dupFacility = db.pharmacies.find(
      (p) => p.name.trim().toLowerCase() === trimmedName.toLowerCase() && p.county.toLowerCase() === facilityCounty.toLowerCase()
    );
    if (dupFacility) {
      return res.status(409).json({
        error: `A facility named "${trimmedName}" is already registered in ${facilityCounty}.`,
      });
    }

    const dupUser = db.users.find((u) => u.email.trim().toLowerCase() === trimmedAdminEmail);
    if (dupUser) {
      return res.status(409).json({
        error: `Email "${trimmedAdminEmail}" is already registered. Facility emails must be unique.`,
      });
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

    const isNonPharmTrial = facType === 'professional_centre' && Boolean(start_free_trial);
    const paymentRef = (payment?.reference || payment?.pasted_confirmation || payment?.confirmation_notes || '').trim();
    if (!isNonPharmTrial && (!payment || !paymentRef || Number(payment.amount_kes) <= 0)) {
      return res.status(400).json({ error: 'Activation payment details and transaction reference are required.' });
    }
    if (facType === 'professional_centre' && paymentRef && professionalSubscriptionEngine.isDuplicateTransactionReference(paymentRef)) {
      return res.status(409).json({
        error: `DUPLICATE_TRANSACTION_REFERENCE: Transaction reference "${paymentRef}" has already been submitted.`,
      });
    }

    const now = new Date().toISOString();
    const prefix = facType === 'pharmacy' ? 'pharmacy' : 'centre';
    const newFacilityId = `${prefix}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const codePrefix = facType === 'pharmacy' ? 'AFYA' : 'AFPC';
    let facilityCode = `${codePrefix}-${Math.floor(100 + Math.random() * 900)}`;
    while (db.pharmacies.some((p) => p.pharmacy_code === facilityCode)) {
      facilityCode = `${codePrefix}-${Math.floor(100 + Math.random() * 900)}`;
    }

    const normalizedPlan =
      facType === 'pharmacy'
        ? entitlementEngine.normalizePlan(subscription_plan)
        : professionalSubscriptionEngine.getPlanByCodeOrId(
            subscription_plan_code || subscription_plan,
            pMode === 'individual' ? 'individual' : 'professional_centre'
          ).code;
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

    const newAdminId = `user-${facType === 'pharmacy' ? 'admin' : 'centre'}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const adminRole: Role =
      facType === 'pharmacy'
        ? 'admin'
        : pMode === 'individual'
          ? 'professional'
          : req.body?.admin_role === 'centre_owner'
            ? 'centre_owner'
            : 'centre_admin';

    const newAdmin: UserSession = {
      id: newAdminId,
      pharmacy_id: newFacilityId,
      name: String(admin_name).trim(),
      email: trimmedAdminEmail,
      phone: (admin_phone || phone).trim(),
      role: adminRole,
      status: 'suspended', // Activated when SuperAdmin approves facility
      mfa_enabled: true,
      temp_password: admin_password,
      must_change_password: false,
      created_at: now,
    };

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
        actor: { id: newAdminId, name: newAdmin.name, role: adminRole },
      });
    }

    // Optional dedicated Clinical Director user account under the SAME single facility organisation
    let clinicalDirectorUserId: string | undefined;
    if (
      facType === 'professional_centre' &&
      clinical_director?.email &&
      String(clinical_director.email).trim().toLowerCase() !== trimmedAdminEmail &&
      String(clinical_director.email).includes('@')
    ) {
      const cdEmail = String(clinical_director.email).trim().toLowerCase();
      if (!db.users.some((u) => u.email.trim().toLowerCase() === cdEmail)) {
        clinicalDirectorUserId = `user-cd-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
        newFacility.clinical_director_user_id = clinicalDirectorUserId;
        const cdUser: UserSession = {
          id: clinicalDirectorUserId,
          pharmacy_id: newFacilityId,
          name: (clinical_director.name || superintendent_name || 'Clinical Director').trim(),
          email: cdEmail,
          phone: (clinical_director.phone || admin_phone || phone).trim(),
          role: 'clinical_director',
          status: 'suspended', // Activated when SuperAdmin approves the facility
          mfa_enabled: true,
          temp_password: clinical_director.password || admin_password,
          must_change_password: !clinical_director.password,
          created_at: now,
        };
        db.users.push(cdUser);
        centreRbacEngine.upsertAssignment({
          user_id: clinicalDirectorUserId,
          facility_id: newFacilityId,
          role_code: 'clinical_director',
          status: 'suspended',
          actor: newAdmin,
        });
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
        additional_practitioners.forEach((ap: any, idx: number) => {
          if (!ap || !ap.full_name || !String(ap.full_name).trim()) return;
          const apCat =
            db.professionalCategories.find((c) => c.id === ap.category_id || c.slug === ap.category_id) ||
            cat;
          const apProfId = `prof-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`;
          let apUserId: string | undefined;
          const apEmail = ap.email ? String(ap.email).trim().toLowerCase() : undefined;
          if (apEmail && apEmail.includes('@') && !db.users.some((u) => u.email.trim().toLowerCase() === apEmail)) {
            apUserId = `user-prof-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 900)}`;
            db.users.push({
              id: apUserId,
              pharmacy_id: newFacilityId,
              name: String(ap.full_name).trim(),
              email: apEmail,
              phone: (ap.phone || phone).trim(),
              role: 'professional',
              status: 'suspended',
              mfa_enabled: false,
              temp_password: ap.password || admin_password,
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
        });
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

    db.inAppNotifications.unshift({
      id: `notif-fac-${Date.now()}`,
      recipient_role: 'superadmin',
      category: 'action_required',
      title: `New ${facType === 'professional_centre' ? 'Professional Centre' : 'Pharmacy'} Registration`,
      message: `${trimmedName} (${facilityCode}) submitted onboarding application & KYC for review.`,
      target_tab: 'pharmacies',
      reference_id: newFacilityId,
      timestamp: now,
      read: false,
    });

    addFacilityAudit(
      newFacilityId,
      { id: newAdminId, name: newAdmin.name, role: adminRole },
      'SETTINGS_UPDATED',
      'high',
      `Registered new ${facType}${pMode ? ` (${pMode})` : ''} "${trimmedName}" (${facilityCode}). Pending SuperAdmin verification.`
    );

    storageManager.saveImmediate();

    res.status(201).json({
      success: true,
      facility: newFacility,
      pharmacy: newFacility,
      user: newAdmin,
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

  const { context, facility } = auth;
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

  const adminAccount =
    allFacilityUsers.find((s) => s.role === 'centre_admin' || s.role === 'centre_owner' || s.role === 'admin') || allFacilityUsers[0];
  const cdAccount = allFacilityUsers.find((s) => s.role === 'clinical_director');
  const cdProf = professionals.find((p) => p.is_clinical_director);

  res.json({
    facility,
    rbac_context: {
      role_code: context.role_code,
      role_display_name: context.role_display_name,
      can_view_clinical_notes: context.can_view_clinical_notes,
      permissions: context.permissions,
    },
    organisation_governance: {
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
      staff_accounts_count: allFacilityUsers.length,
    },
    staff_accounts: staffAccounts,
    consultation_config: facility.consultation_config || defaultConsultationConfig(),
    consultation_rooms: facility.consultation_rooms || [],
    professionals,
    credentials: canReadStaff || context.role_code === 'clinical_director' ? credentials : [],
    services,
    availability,
    appointments,
    customers: Array.from(uniqueCustomers.values()),
    subscription: isNonPharmacyFacility(facility) ? professionalSubscriptionEngine.getSubscription(facilityId) : undefined,
    subscription_entitlements: isNonPharmacyFacility(facility)
      ? professionalSubscriptionEngine.getEntitlements(facilityId)
      : undefined,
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
      consultation_revenue_kes: rawAppointments
        .filter((a) => a.payment_status === 'paid' || a.payment_status === 'corporate_billed' || a.payment_status === 'partial_paid')
        .reduce((s, a) => s + a.fee_kes, 0),
      active_corporate_clients: corporateClients.filter((c) => c.status === 'active').length,
    },
  });
});

facilityRouter.put('/api/facilities/:facilityId/governance', (req: AuthedReq, res: Response) => {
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
    const existing = db.users.find((u) => u.email.trim().toLowerCase() === cleanCdEmail);
    if (existing) {
      if (existing.pharmacy_id !== facilityId) {
        return res.status(409).json({ error: `Email "${cleanCdEmail}" is already registered under another facility.` });
      }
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
      db.users.push(createdCdAccount);
      facility.clinical_director_user_id = createdCdAccount.id;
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

  let linkedUserId: string | undefined;
  if (create_login_account && email) {
    const cleanEmail = String(email).trim().toLowerCase();
    const existing = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return res.status(409).json({ error: `Login account email "${cleanEmail}" is already in use.` });
    }
    linkedUserId = `user-prof-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    db.users.push({
      id: linkedUserId,
      pharmacy_id: facilityId,
      name: full_name.trim(),
      email: cleanEmail,
      phone: phone?.trim() || facility.phone,
      role: 'professional',
      status: 'active',
      mfa_enabled: false,
      temp_password: login_password || 'Afya#2026',
      must_change_password: !login_password,
      created_at: now,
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
    // CRITICAL GATE: Facilities CANNOT self-verify practitioners. Always pending_review until SuperAdmin approves.
    verification_status: 'pending_review',
    status: 'active',
    email: email?.trim().toLowerCase(),
    phone: phone?.trim(),
    created_at: now,
    updated_at: now,
  };

  db.professionals.unshift(newProf);
  db.inAppNotifications.unshift({
    id: `notif-prof-${Date.now()}`,
    recipient_role: 'superadmin',
    category: 'action_required',
    title: `Practitioner Verification Required: ${newProf.full_name}`,
    message: `${facility.name} added ${newProf.full_name} (${newProf.category_name}, Reg: ${newProf.registration_number}). Credentials await SuperAdmin verification.`,
    target_tab: 'professionals',
    reference_id: newProf.id,
    timestamp: now,
    read: false,
  });

  addFacilityAudit(
    facilityId,
    user,
    'STAFF_CREATED',
    'medium',
    `Added healthcare professional ${newProf.full_name} (${newProf.category_name}) pending SuperAdmin verification.`
  );
  storageManager.saveImmediate();

  res.status(201).json({ success: true, professional: newProf });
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

  // Prevent facility admins from bypassing credential review
  if (req.body.verification_status && user.role !== 'superadmin') {
    return res.status(403).json({
      error: 'Credential verification gate: Only SuperAdmin can verify or approve practitioner credentials.',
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

  storageManager.saveImmediate();
  res.json({ success: true, professional: prof });
});

facilityRouter.post('/api/facilities/:facilityId/professionals/:profId/credentials', (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'practitioner_management', 'UPDATE', {
    professional_id: profId,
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
    expiry_date,
    file_name,
    mime_type = 'application/pdf',
    data_url,
  } = req.body || {};

  if (!document_name || !file_name) {
    return res.status(400).json({ error: 'document_name and file_name are required.' });
  }

  const now = new Date().toISOString();
  const cred: ProfessionalCredential = {
    id: `cred-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    professional_id: prof.id,
    facility_id: facilityId,
    credential_type,
    document_name: document_name.trim(),
    license_number: license_number?.trim() || prof.registration_number,
    issuing_body: issuing_body?.trim() || prof.licensing_body,
    expiry_date: expiry_date || undefined,
    file_name: file_name.trim(),
    mime_type,
    data_url,
    review_status: 'pending_review',
    uploaded_at: now,
  };

  db.professionalCredentials.unshift(cred);
  if (prof.verification_status === 'unverified' || prof.verification_status === 'rejected') {
    prof.verification_status = 'pending_review';
    prof.updated_at = now;
  }

  storageManager.saveImmediate();
  res.status(201).json({ success: true, credential: cred, professional: prof });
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

// Availability Rules
facilityRouter.put('/api/facilities/:facilityId/professionals/:profId/availability', (req: AuthedReq, res: Response) => {
  const { facilityId, profId } = req.params;
  const auth = authorizeCentreRoute(req, res, facilityId, 'practitioner_management', 'UPDATE', {
    professional_id: profId,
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
  const prof = db.professionals.find((p) => p.id === profId && p.facility_id === facilityId);
  if (!prof) return res.status(404).json({ error: 'Professional not found in facility.' });

  const { rules } = req.body || {};
  if (!Array.isArray(rules)) return res.status(400).json({ error: 'rules array is required.' });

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
      start_time: r.start_time || '08:00',
      end_time: r.end_time || '17:00',
      slot_duration_minutes: Math.max(10, Number(r.slot_duration_minutes) || 30),
      allowed_modes: Array.isArray(r.allowed_modes) ? r.allowed_modes : ['physical', 'phone', 'video', 'chat'],
      is_active: r.is_active !== false,
      created_at: now,
      updated_at: now,
    };
    db.professionalAvailability.push(rule);
    return rule;
  });

  storageManager.saveImmediate();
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
    payment_reference,
    pay_now = true,
    corporate_phone,
    corporate_email,
    corporate_client_id,
    customer_id,
    customer_name,
    customer_phone,
    customer_email,
  } = req.body || {};

  if (!professional_id || !scheduled_date || !scheduled_time) {
    return res.status(400).json({ error: 'professional_id, scheduled_date and scheduled_time are required.' });
  }

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === professional_id);
  if (!prof) {
    return res.status(404).json({ error: 'Healthcare professional not found.' });
  }

  // CRITICAL CREDENTIAL VERIFICATION GATE
  if (prof.verification_status !== 'verified' || prof.status !== 'active') {
    return res.status(403).json({
      error: `Booking blocked: Practitioner ${prof.full_name} is currently "${prof.verification_status}" and cannot accept bookings until verified by AfyaConnect SuperAdmin.`,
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

  const facConfig = facility.consultation_config || defaultConsultationConfig();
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

  // Prevent double booking for the same professional, date & time slot
  const conflictingAppt = db.consultationAppointments.find(
    (a) =>
      a.professional_id === prof.id &&
      a.scheduled_date === scheduled_date &&
      a.scheduled_time === scheduled_time &&
      !['cancelled', 'rescheduled', 'no_show'].includes(a.status)
  );
  if (conflictingAppt) {
    return res.status(409).json({
      error: `Time slot ${scheduled_date} at ${scheduled_time} is already booked for ${prof.full_name}.`,
    });
  }

  const svc = service_id
    ? db.professionalServices.find((s) => s.id === service_id && s.facility_id === facility.id && s.is_active)
    : undefined;

  const grossFee = svc ? svc.fee_kes : prof.consultation_fee_kes;
  const durationMinutes = svc ? svc.duration_minutes : facConfig.default_slot_duration_minutes || 30;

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
  let customerCopayKes = grossFee;
  let finalFee = grossFee;
  let paymentStatus: ConsultationAppointment['payment_status'] = 'pending';
  let apptStatus: ConsultationAppointment['status'] = 'pending_payment';
  let resolvedPayRef = payment_reference;

  if (payment_method === 'corporate' || payment_method === 'corporate_full' || payment_method === 'corporate_split') {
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
      if (pay_now && payment_reference) {
        paymentStatus = 'partial_paid';
        apptStatus = 'confirmed';
        resolvedPayRef = `${corpRes.transaction.id} + ${payment_reference}`;
      } else {
        paymentStatus = 'pending';
        apptStatus = 'pending_payment';
      }
    }
  } else if (pay_now && payment_reference) {
    paymentStatus = 'paid';
    apptStatus = 'confirmed'; // NEVER auto-completed!
  }

  const videoRoomUrl = mode === 'video' ? `https://meet.afyaconnect.co.ke/room/${apptNumber}` : undefined;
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
    payment_method: effectivePaymentMethod,
    corporate_client_id: corporateClientId,
    corporate_client_name: corporateClientName,
    corporate_member_id: corporateMemberId,
    corporate_covered_kes: corporateCoveredKes,
    customer_copay_kes: customerCopayKes,
    payment_status: paymentStatus,
    payment_reference: resolvedPayRef,
    status: apptStatus,
    reason_notes: reason_notes.trim(),
    video_room_url: videoRoomUrl,
    created_at: now,
    updated_at: now,
  };

  const newSession: ConsultationSessionRecord = {
    id: `SESS-${Date.now()}`,
    appointment_id: apptId,
    facility_id: facility.id,
    professional_id: prof.id,
    customer_id: resolvedCustomerId,
    channel: mode,
    video_room_url: videoRoomUrl,
    video_access_token: mode === 'video' ? `tok_${apptId}_${Math.random().toString(36).slice(2, 10)}` : undefined,
    recommendations: [],
    prescribed_medications: [],
    session_status: 'scheduled',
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
        : `Appointment ${apptNumber} created and awaiting payment confirmation.`,
    sent_at: now,
  };

  db.consultationAppointments.unshift(newAppointment);
  db.consultationSessions.unshift(newSession);
  db.consultationMessages.push(welcomeMsg);

  db.customerNotifications.unshift({
    id: `notif-appt-${Date.now()}`,
    customer_id: resolvedCustomerId,
    category: 'appointment',
    title: `Appointment ${apptStatus === 'confirmed' ? 'Confirmed' : 'Pending Payment'}: ${prof.full_name}`,
    message: `${mode.toUpperCase()} consultation on ${scheduled_date} at ${scheduled_time} (${facility.name}).`,
    timestamp: now,
    read: false,
    reference_id: apptId,
  });

  storageManager.saveImmediate();

  try {
    const customerPaidPortion =
      newAppointment.corporate_covered_kes > 0
        ? newAppointment.customer_copay_kes
        : newAppointment.fee_kes;
    if (
      (newAppointment.payment_status === 'paid' || newAppointment.payment_status === 'partial_paid') &&
      customerPaidPortion > 0
    ) {
      const feeDecision = isNonPharmacyFacility(facility)
        ? professionalSubscriptionEngine.calculateAndAuditMarketplaceFee({
            facility_id: facility.id,
            appointment_id: newAppointment.id,
            booking_source: req.body?.booking_source === 'independent_direct' ? 'independent_direct' : 'afyaconnect_marketplace',
            gross_amount_kes: customerPaidPortion,
          })
        : undefined;
      allocateVerifiedPaymentToWallet({
        source_payment_id: newAppointment.payment_reference || newAppointment.id,
        source_type: 'consultation_appointment',
        source_id: newAppointment.id,
        facility_id: newAppointment.facility_id,
        gross_amount_kes: customerPaidPortion,
        external_reference: newAppointment.payment_reference,
        narration: `Consultation ${newAppointment.appointment_number} (${newAppointment.consultation_mode}) fee`,
        commission_pct_override: feeDecision ? feeDecision.fee_pct : undefined,
      });
    }
  } catch (finErr) {
    console.error('[Finance Consultation Booking Allocation Warning]', finErr);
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
    session: newSession,
  });
});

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

  const { payment_reference, payment_method = 'personal_mpesa' } = req.body || {};
  if (!payment_reference) {
    return res.status(400).json({ error: 'payment_reference is required to confirm payment.' });
  }

  const now = new Date().toISOString();
  appt.payment_status = appt.corporate_covered_kes > 0 ? 'partial_paid' : 'paid';
  appt.payment_reference = appt.payment_reference
    ? `${appt.payment_reference} + ${payment_reference}`
    : payment_reference;
  if (payment_method === 'personal_dtb') {
    appt.payment_method = appt.corporate_covered_kes > 0 ? 'corporate_split' : 'personal_dtb';
  }
  if (appt.status === 'pending_payment') {
    appt.status = 'confirmed'; // Explicitly NOT 'completed'!
  }
  appt.updated_at = now;

  storageManager.saveImmediate();

  try {
    const customerPaidPortion =
      appt.corporate_covered_kes > 0 ? appt.customer_copay_kes : appt.fee_kes;
    if (customerPaidPortion > 0) {
      const fac = db.pharmacies.find((p) => p.id === appt.facility_id);
      const feeDecision = isNonPharmacyFacility(fac)
        ? professionalSubscriptionEngine.calculateAndAuditMarketplaceFee({
            facility_id: appt.facility_id,
            appointment_id: appt.id,
            booking_source: req.body?.booking_source === 'independent_direct' ? 'independent_direct' : 'afyaconnect_marketplace',
            gross_amount_kes: customerPaidPortion,
          })
        : undefined;
      allocateVerifiedPaymentToWallet({
        source_payment_id: appt.payment_reference || appt.id,
        source_type: 'consultation_appointment',
        source_id: appt.id,
        facility_id: appt.facility_id,
        gross_amount_kes: customerPaidPortion,
        external_reference: appt.payment_reference,
        narration: `Consultation ${appt.appointment_number} payment (${payment_method})`,
        commission_pct_override: feeDecision ? feeDecision.fee_pct : undefined,
      });
    }
  } catch (finErr) {
    console.error('[Finance Consultation Payment Allocation Warning]', finErr);
  }

  res.json({ success: true, appointment: appt });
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
    recommendations,
    prescribed_medications,
    follow_up_date,
    follow_up_notes,
  } = req.body || {};

  if (!status) return res.status(400).json({ error: 'status is required.' });

  // Customers can only cancel or reschedule their own pending/confirmed appointments
  if (isOwningCustomer && !['cancelled', 'rescheduled'].includes(status)) {
    return res.status(403).json({ error: 'Only the assigned practitioner or facility may complete consultations.' });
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

  if (status === 'rescheduled') {
    if (!scheduled_date || !scheduled_time) {
      return res.status(400).json({ error: 'scheduled_date and scheduled_time are required to reschedule.' });
    }
    const conflict = db.consultationAppointments.find(
      (a) =>
        a.id !== appt.id &&
        a.professional_id === appt.professional_id &&
        a.scheduled_date === scheduled_date &&
        a.scheduled_time === scheduled_time &&
        !['cancelled', 'rescheduled', 'no_show'].includes(a.status)
    );
    if (conflict) {
      return res.status(409).json({ error: `Slot ${scheduled_date} ${scheduled_time} is already taken.` });
    }
    appt.rescheduled_from = `${appt.scheduled_date} ${appt.scheduled_time}`;
    appt.scheduled_date = scheduled_date;
    appt.scheduled_time = scheduled_time;
    appt.status = appt.payment_status === 'pending' ? 'pending_payment' : 'confirmed';
  } else {
    appt.status = status;
  }

  if (cancellation_reason) appt.cancellation_reason = cancellation_reason;
  if (consultation_room) appt.consultation_room = consultation_room;

  if (status === 'in_progress' && session) {
    session.started_at = session.started_at || now;
    session.session_status = 'active';
    session.updated_at = now;
  }

  if (status === 'completed') {
    appt.customer_summary =
      customer_summary || 'Consultation completed. Follow prescribed care guidance.';
    appt.recommendations = Array.isArray(recommendations) ? recommendations : appt.recommendations || [];
    appt.prescribed_medications = Array.isArray(prescribed_medications)
      ? prescribed_medications
      : appt.prescribed_medications || [];
    appt.follow_up_date = follow_up_date || appt.follow_up_date;
    appt.follow_up_notes = follow_up_notes || appt.follow_up_notes;

    if (session) {
      session.ended_at = now;
      session.session_status = 'completed';
      if (confidential_clinical_notes !== undefined) {
        session.confidential_clinical_notes = confidential_clinical_notes;
      }
      session.customer_summary = appt.customer_summary;
      session.recommendations = appt.recommendations;
      session.prescribed_medications = appt.prescribed_medications;
      session.follow_up_date = appt.follow_up_date;
      session.follow_up_notes = appt.follow_up_notes;
      session.updated_at = now;
    }

    db.customerNotifications.unshift({
      id: `notif-complete-${Date.now()}`,
      customer_id: appt.customer_id,
      category: 'appointment',
      title: `Consultation Summary Ready (${appt.appointment_number})`,
      message: `${appt.professional_name} has posted your consultation summary and follow-up guidance.`,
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

  const isOwningCustomer = user.role === 'patient' && appt.customer_id === user.id;
  if (!isOwningCustomer) {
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
    pros = pros.filter((p) => p.verification_status === verification_status);
  }
  if (facility_id && facility_id !== 'all') {
    pros = pros.filter((p) => p.facility_id === facility_id);
  }

  const enriched = pros.map((p) => ({
    ...p,
    credentials: db.professionalCredentials.filter((c) => c.professional_id === p.id),
    facility_status: db.pharmacies.find((f) => f.id === p.facility_id)?.status || 'unknown',
  }));

  res.json({ professionals: enriched });
});

facilityRouter.post('/api/superadmin/professionals/:profId/review', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const { action, notes = '' } = req.body || {};
  if (action !== 'approve' && action !== 'reject') {
    return res.status(400).json({ error: 'action must be "approve" or "reject".' });
  }

  const db = ensureFacilityCollections();
  const prof = db.professionals.find((p) => p.id === req.params.profId);
  if (!prof) return res.status(404).json({ error: 'Professional profile not found.' });

  const now = new Date().toISOString();
  prof.verification_status = action === 'approve' ? 'verified' : 'rejected';
  prof.verified_at = action === 'approve' ? now : undefined;
  prof.verified_by = action === 'approve' ? user.name : undefined;
  prof.rejection_reason = action === 'reject' ? notes || 'Credentials did not pass verification.' : undefined;
  prof.updated_at = now;

  db.professionalCredentials
    .filter((c) => c.professional_id === prof.id)
    .forEach((c) => {
      c.review_status = action === 'approve' ? 'verified' : 'rejected';
      c.reviewed_by = user.name;
      c.reviewed_at = now;
      c.review_notes = notes;
    });

  db.inAppNotifications.unshift({
    id: `notif-verif-${Date.now()}`,
    recipient_role: 'admin',
    pharmacy_id: prof.facility_id,
    category: action === 'approve' ? 'info' : 'urgent',
    title: `Practitioner ${action === 'approve' ? 'Verified' : 'Rejected'}: ${prof.full_name}`,
    message:
      action === 'approve'
        ? `${prof.full_name} is now verified and visible to patients for consultations.`
        : `${prof.full_name} credentials were rejected: ${prof.rejection_reason}`,
    reference_id: prof.id,
    timestamp: now,
    read: false,
  });

  addFacilityAudit(
    prof.facility_id,
    user,
    'SETTINGS_UPDATED',
    'high',
    `SuperAdmin ${user.name} ${action}d practitioner credentials for ${prof.full_name} (${prof.registration_number}).`
  );
  storageManager.saveImmediate();

  res.json({ success: true, professional: prof });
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
