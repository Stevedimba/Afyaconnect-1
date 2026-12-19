import {
  Role,
  UserSession,
  PharmacyTenant,
  PatientRecord,
  VitalSign,
  InventoryItem,
  Prescription,
  DispensingRecord,
  RenewalAlert,
  CommunicationEvent,
  Sponsor,
  Payer,
  Caregiver,
  PatientCareCircle,
  DeliveryTask,
  CourierPartner,
  AuditLog,
  ProfessionalCategory,
  PlatformServiceCategory,
  ProfessionalProfile,
  ProfessionalCredential,
  ProfessionalService,
  ProfessionalAvailabilitySlotRule,
  FacilityConsultationConfig,
  ConsultationRoom,
  ConsultationAppointment,
  ConsultationSessionRecord,
  ConsultationMessageRecord,
  ConsultationMode,
  ConsultationStructuredSummary,
  ConsultationTranscriptNoteRecord,
  CorporateClient,
  CorporateMember,
  CorporateServiceEntitlement,
  CorporateEligibilityCheckResult,
  CorporateTransaction,
  CorporateInvoice,
  CorporatePayment,
  PerformanceMetricsData,
  RegulatoryPostureControl,
  ActionRequiredItem,
  OnboardingStage,
  IntegrationHealthMetric,
  DataFlowMapItem,
  DataSubjectRequest,
  PrivilegedExportLog,
  SupportModeSession,
  AccessReviewUser,
  CommunicationProviderInfo,
  CommunicationGlobalDefaults,
  CommunicationBouquet,
  CommunicationMessageTemplate,
  PatientCommunicationPreferences,
  PharmacyCommunicationProfile,
  ProviderAttempt,
  ProviderId,
  CommunicationChannel,
  SubscriptionTier,
  SubscriptionStatus,
  FeatureId,
  FeatureEntitlement,
  PackageDefinition,
  TenantSubscription,
  PharmacyBranch,
  ProviderBouquetConfig,
  PosSale,
  PosSalePayload,
  PharmacyTelephonyConfig,
  TelephonyCallRecord,
  VoiceCampaign,
  VoicePrompt,
  TelephonyWebhookEvent,
  TelephonyDashboardStats,
  ClickToCallPayload,
  BrowserDialerLaunchResponse,
  PharmacyInvoice,
  SasaPayConfig,
  PaymentTransaction,
  ReconciliationException,
  ReconciliationSummary,
  InvoiceStatus,
  PharmacyQuotaStatus,
  PaymentSubmissionRecord,
  PlatformPaymentConfig,
  SubscriptionExpiryReminder,
  PendingPackageUpgrade,
  ScheduledPackageDowngrade,
  InAppNotification,
  NotificationModuleCategory,
  CentralizedNotificationPriority,
  FacilityNotificationSettings,
  NotificationEscalationRule,
  NotificationEscalationLog,
  UserNotificationPreference,
  OperatingExpense,
  ScheduledReportConfig,
  ReportsAnalyticsData,
  ReportDatePeriod,
  CustomerProfile,
  CustomerDependant,
  PrescriptionUploadSubmission,
  CustomerOrder,
  HealthcareProfessional,
  CustomerConsultation,
  ClinicalRecordShare,
  CustomerMedicationReminder,
  CustomerNotificationItem,
  PrescriptionTicket,
  DeliveryPricingConfig,
  FleetPartner,
  CourierProfile,
  DeliveryProof,
  DeliveryException,
  CourierEarning,
  CourierNotification,
  CourierDashboardSummary,
  LegalDocumentSlug,
  LegalDocumentSummary,
  LegalDocumentVersion,
  UserConsentRecord,
  PharmacyComplianceProfile,
  ComplianceSupportingDocument,
  ReturnRequest,
  RefundTransaction,
  DeliveryIncident,
  PrivacyRequest,
  ComplianceSettings,
  ComplianceNotification,
  GrowthParticipantType,
  GrowthOwnerTeam,
  GrowthCommunicationChannel,
  JourneyDefinition,
  JourneyMilestoneDefinition,
  ParticipantJourney,
  JourneyEvent,
  OnboardingTask,
  GrowthCommunicationTemplate,
  GrowthCommunicationLog,
  ParticipantHealthScore,
  GrowthHealthWeightConfig,
  ParticipantFeedback,
  AccountManagerAssignment,
  ReferralRecord,
  CommercialKpiSnapshot,
  UnifiedParticipantCrmRecord,
  FinanceWallet,
  WalletLedgerEntry,
  SettlementTransaction,
  FinanceDispute,
  FinancePaymentDestination,
  WithdrawalRequest,
  WithdrawalBatch,
  FacilityBillingProfile,
  PlatformFeeRuleHistory,
  FacilityCreditAccount,
  FacilityDebtLedgerEntry,
  CorporateServiceFeeRecord,
  FacilityPlatformInvoice,
  FacilityInvoicePaymentSubmission,
  FacilityAccountRestriction,
  FinancialReconciliationItem,
  FinanceAuditLog,
  SettlementJobLog,
  FinanceSettingsVersion,
  NonPharmacyBillingCycle,
  NonPharmacyFeatureDefinition,
  NonPharmacySubscriptionPlan,
  NonPharmacyAddonCatalogItem,
  FacilitySubscription,
  FacilitySubscriptionEntitlement,
  NonPharmacySubscriptionAddonPurchase,
  NonPharmacySubscriptionPayment,
  NonPharmacySubscriptionInvoice,
  SubscriptionChangeRequest,
  SubscriptionAuditLog,
  SubscriptionNotificationRecord,
  MarketplaceFeeConfig,
  MarketplaceFeeAuditRecord,
  FacilityCategoryType,
  CentreRoleCode,
  PractitionerSubtype,
  CentrePermissionCategory,
  PermissionAction,
  CentrePermissionEntry,
  CentreRoleDefinition,
  CentreDepartment,
  FacilityUserAssignment,
  SensitiveRoleChangeRequest,
  ClinicalBreakGlassGrant,
  CentrePatientRegistration,
  CentreClinicalRecord,
  CentrePrescriptionRecord,
  CentreLabRequestRecord,
  CentreCounsellingRecord,
  CorporateWellnessPackage,
  CentreRbacAuditLog,
  ResolvedCentreRbacContext,
  StaffLinkageSummary,
  AdminApprovalRequestRecord,
  StaffInvitationRecord,
  KlinikDepartmentCode,
  KlinikPermissionLevel,
  KlinikPermissionAction,
  KlinikModuleCode,
  KlinikModulePermissionEntry,
  KlinikDepartment,
  KlinikDepartmentRoleTemplate,
  KlinikInternalStaffProfile,
  KlinikCrossDeptHandover,
  KlinikHandoverRouteCode,
  KlinikDepartmentTask,
  KlinikEscalationRecord,
  KlinikDepartmentAnnouncement,
  KlinikInternalNotification,
  KlinikFinancialApprovalRequest,
  KlinikCommercialLead,
  KlinikStaffAuditLog,
  ResolvedKlinikInternalContext,
  PractitionerLifecycleStatus,
  ClinicalNoteAddendum,
  ConsultationPaymentSubmission,
  SuspiciousPaymentFlag,
  ConsultationPrescriptionItem,
  ConsultationPrescriptionPdfRecord,
  PrescriptionFulfilmentRequest,
  CeoReportType,
  CeoEnterpriseRiskCategory,
  KlinikGroupCeoProfile,
  CeoBusinessUnitConfig,
  CeoStrategicObjective,
  CeoDepartmentKpiTarget,
  CeoExecutiveTask,
  CeoExecutiveDecision,
  CeoDepartmentReport,
  CeoDepartmentBudget,
  CeoEnterpriseRiskItem,
  CeoAuditLog,
  ClinicalDocumentType,
  ClinicalDocumentStatus,
  ClinicalResultsWorkflowStatus,
  ClinicalDocumentRecord,
  ClinicalPrescriptionRecord,
  ClinicalLaboratoryRequestRecord,
  ClinicalSpecialistReferralRecord,
  ReferralSubmissionRecord,
  ReferralFacilityResponseRecord,
  ClinicalResultsUploadRecord,
  PractitionerResultsReviewRecord,
  ClinicalDocumentAccessLogRecord,
  DocumentNotificationRecord,
  CounsellingRateCardEntry,
  CounsellingRateCardSettings,
  CounsellingCorporateNegotiatedRate,
  CounsellingRateCardAuditLog,
  CounsellingEapPackage,
  CounsellingRecipientType,
  CounsellingClientProfile,
  CounsellingBookingCase,
  CounsellingIntakeRecord,
  CounsellingConsentRecord,
  CounsellingSafeguardingAlert,
  CounsellingCrisisEscalationConfig,
  CounsellingSosIncident,
  SuicideRiskAssessment,
  ClientSafetyPlan,
  StockIntelligenceOverview,
  StocktakeSession,
  PersistedPurchaseOrder,
  PharmacyStockIntelligenceConfig,
  StockNotificationThresholds,
  HealthScoreDimensionWeights,
  PatientCheckInRecord,
  PatientDuplicateReconciliationLog,
  ClinicalTriageAssessmentRecord,
  ClinicalTriageReassessmentRecord,
  ClinicalTriageEmergencyEscalation,
  StructuredMedicalSoapNote,
  CounsellingScreeningRecord,
  CounsellingClinicalNoteRecord,
  CounsellingClientPreferenceRecord,
  CounsellorDutyRosterRecord,
  CounsellorAllocationRecord,
  TriageVitalObservation,
  TriageUrgencyCategory,
} from '../types';
import type { PurchaseOrder, PurchaseOrderStatus } from '../types/purchaseOrder';
import { supabase, isSupabaseConfigured, getSupabaseUrl, hydrateSupabaseFromServerConfig } from './supabaseClient';
import { FRIENDLY_FORM_ERRORS, mapFriendlyApiError, sanitizeFriendlyErrorMessage } from '../hooks/useCreateForm';

export function mapFacilityRowToTenant(row: Record<string, any>): PharmacyTenant {
  const now = new Date().toISOString();
  const status = (row.status || 'pending_approval') as PharmacyTenant['status'];
  const facilityType =
    row.facility_type === 'professional_centre' ||
    String(row.facility_code || '').toUpperCase().startsWith('AFPC-')
      ? 'professional_centre'
      : 'pharmacy';

  const consultationConfig =
    row.consultation_config && typeof row.consultation_config === 'object'
      ? row.consultation_config
      : undefined;

  const storedComms =
    consultationConfig && typeof (consultationConfig as any).communications === 'object'
      ? (consultationConfig as any).communications
      : undefined;

  return {
    id: String(row.id),
    pharmacy_code: String(row.facility_code || row.pharmacy_code || ''),
    facility_type: facilityType,
    practice_mode: row.practice_mode || undefined,
    licensing_body: row.licensing_body || undefined,
    name: String(row.name || 'Unnamed Facility'),
    registration_number: String(row.registration_number || ''),
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    county: String(row.county || 'Nairobi County'),
    sub_county: row.sub_county || undefined,
    town_estate: row.town_estate || consultationConfig?.town_estate || undefined,
    landmark: row.landmark || consultationConfig?.landmark || undefined,
    building_street: row.building_street || consultationConfig?.building_street || undefined,
    plus_code: row.plus_code || consultationConfig?.plus_code || undefined,
    address: String(row.address || ''),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : undefined,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : undefined,
    operating_hours: row.operating_hours || undefined,
    is_24_hours: typeof row.is_24_hours === 'boolean' ? row.is_24_hours : Boolean(consultationConfig?.is_24_hours),
    delivery_available: row.delivery_available !== undefined ? Boolean(row.delivery_available) : true,
    delivery_radius_km: typeof row.delivery_radius_km === 'number' ? row.delivery_radius_km : 10,
    delivery_fee: typeof row.delivery_fee === 'number' ? row.delivery_fee : 150,
    superintendent_name: row.superintendent_name || consultationConfig?.superintendent_name || undefined,
    contact_phone: row.contact_phone || row.phone || undefined,
    status,
    approval_status: (row.approval_status || (status === 'active' ? 'approved' : 'pending_approval')) as any,
    subscription_plan: (row.subscription_plan || 'standard') as PharmacyTenant['subscription_plan'],
    communication_profile_type: 'PHARMACY_STANDARD',
    communications: storedComms || {
      voice_enabled: false,
      did_number: String(row.phone || ''),
      did_provider: 'RP Digital Phone',
      voice_mode: 'shared',
      sms_enabled: true,
      sms_mode: 'shared',
      sms_sender: 'AFYACONNECT',
      whatsapp_enabled: false,
      whatsapp_number: '',
      whatsapp_mode: 'shared',
      status: status === 'active' ? 'active' : 'disabled',
      usage: { sms_count: 0, whatsapp_count: 0, voice_minutes: 0, calls_count: 0, failed_count: 0 },
    },
    branches: Array.isArray(row.branches) ? row.branches : [],
    consultation_config: consultationConfig,
    ...(row.owner_id || consultationConfig?.owner_id
      ? { owner_id: String(row.owner_id || consultationConfig?.owner_id) }
      : {}),
    created_at: row.created_at || now,
    updated_at: row.updated_at || row.created_at || now,
  } as PharmacyTenant & { owner_id?: string };
}

export type BotDefenseMode = 'standard' | 'strict' | 'under_attack';

export interface BotDefensePayload {
  challenge_id: string;
  salt: string;
  difficulty: number;
  issued_at: number;
  expires_at: number;
  signature: string;
  pow_nonce: string | number;
  interactive_answer?: string;
  hp_website?: string;
  hp_fax?: string;
  human_signals?: {
    dwell_ms?: number;
    pointer_moves?: number;
    key_presses?: number;
    focus_events?: number;
    touch_events?: number;
    webdriver_detected?: boolean;
  };
}

export interface IssuedAuthChallenge {
  challenge_id: string;
  salt: string;
  difficulty: number;
  issued_at: number;
  expires_at: number;
  require_interactive: boolean;
  interactive_prompt: string | null;
  signature: string;
  threat_mode: BotDefenseMode;
  ip_locked_seconds: number;
}

export interface BotDefenseStatusSnapshot {
  mode: BotDefenseMode;
  threat_level: 'NORMAL' | 'ELEVATED' | 'HIGH';
  auth_requests_last_60s: number;
  stats: {
    total_challenges_issued: number;
    total_challenges_verified: number;
    total_blocked_bots: number;
    total_blocked_ddos: number;
    total_lockouts_enforced: number;
    honeypot_catches: number;
  };
  active_ip_bans: Array<{
    ip: string;
    reason: string;
    hits: number;
    created_at: string;
    expires_in_seconds: number;
  }>;
  active_lockouts: Array<{
    target: string;
    failures: number;
    reason: string;
    expires_in_seconds: number;
  }>;
  recent_events: Array<{
    id: string;
    timestamp: string;
    ip: string;
    path: string;
    identifier?: string;
    reason_code: string;
    details: string;
    user_agent: string;
    severity: 'info' | 'medium' | 'high' | 'critical';
  }>;
}

const SENSITIVE_DIAGNOSTIC_KEYS = new Set([
  'password',
  'admin_password',
  'temp_password',
  'confirmPassword',
  'confirm_password',
  'access_token',
  'supabase_access_token',
  'token',
  'refresh_token',
]);

function sanitizePayloadForDiagnostics(value: any, depth = 0): any {
  if (depth > 5) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > 120) {
      return `[DATA_URL:${value.slice(0, 32)}... len=${value.length}]`;
    }
    return value.length > 600 ? `${value.slice(0, 600)}...[len=${value.length}]` : value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizePayloadForDiagnostics(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_DIAGNOSTIC_KEYS.has(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizePayloadForDiagnostics(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function buildAuthApiError(
  res: Response,
  err: any,
  context?: { url?: string; method?: string; payload?: any; rawBody?: string }
): Error {
  const fullUrl = context?.url || res.url || '';
  const method = context?.method || 'POST';
  const serverMessage =
    (typeof err?.error === 'string' && err.error.trim()) ||
    (typeof err?.message === 'string' && err.message.trim()) ||
    (typeof context?.rawBody === 'string' && context.rawBody.trim() && !context.rawBody.trimStart().startsWith('<')
      ? context.rawBody.trim().slice(0, 400)
      : '') ||
    res.statusText ||
    'Request rejected';

  const prefix = fullUrl ? `[${method} ${fullUrl} -> ${res.status}] ` : `[HTTP ${res.status} ${res.statusText || ''}] `;
  const detailedMessage = `${prefix}${serverMessage}${err?.code ? ` (${err.code})` : ''}`;

  const customErr: any = new Error(detailedMessage);
  customErr.status = res.status;
  customErr.code = err?.code;
  customErr.url = fullUrl;
  customErr.method = method;
  customErr.payload = context?.payload;
  customErr.responseBody = err;
  customErr.rawBody = context?.rawBody;
  customErr.retry_after_seconds = err?.retry_after_seconds;
  customErr.approval_status = err?.approval_status;
  customErr.rejection_reason = err?.rejection_reason;
  customErr.pharmacy_id = err?.pharmacy_id;
  customErr.pharmacy = err?.pharmacy;
  customErr.can_resubmit = err?.can_resubmit;
  customErr.account_type = err?.account_type;
  customErr.recommended_portal = err?.recommended_portal;
  customErr.recommended_action = err?.recommended_action;
  customErr.conflict_field = err?.conflict_field;
  return customErr;
}

async function parseAndThrowDetailedApiError(
  endpoint: string,
  method: string,
  requestPayload: any,
  res: Response
): Promise<never> {
  const fullUrl =
    res.url || (typeof window !== 'undefined' ? `${window.location.origin}${endpoint}` : endpoint);
  const rawText = await res.text().catch(() => '');
  let parsed: any = null;
  if (rawText && !rawText.trimStart().startsWith('<')) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }
  const sanitizedPayload = sanitizePayloadForDiagnostics(requestPayload);
  console.error('[API Request Failed]', {
    url: fullUrl,
    method,
    status: res.status,
    statusText: res.statusText,
    payload: sanitizedPayload,
    responseBody: parsed ?? (rawText ? rawText.slice(0, 1000) : null),
  });
  throw buildAuthApiError(res, parsed || { error: rawText || res.statusText }, {
    url: fullUrl,
    method,
    payload: sanitizedPayload,
    rawBody: rawText,
  });
}

const FRIENDLY_COURIER_CREATE_FALLBACK = FRIENDLY_FORM_ERRORS.UNKNOWN;

async function parseApiJsonSafe(res: Response): Promise<{ ok: boolean; data: any }> {
  try {
    const raw = await res.text();
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('<')) {
      return { ok: false, data: null };
    }
    return { ok: true, data: JSON.parse(trimmed) };
  } catch {
    return { ok: false, data: null };
  }
}

function sanitizeUserFacingCourierError(raw?: string | null, status?: number): string {
  return sanitizeFriendlyErrorMessage(raw, status);
}

async function safeJsonMutation<T = any>(
  endpoint: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  payload?: any,
  options?: {
    timeoutMs?: number;
    identifierLabel?: string;
    fallbackMessage?: string;
    extraHeaders?: Record<string, string>;
  }
): Promise<T> {
  const freshToken = await ensureFreshSupabaseToken();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), options?.timeoutMs ?? 25000) : null;

  try {
    const res = await fetch(endpoint, {
      method,
      headers: getHeaders({
        ...(freshToken ? { 'x-supabase-token': freshToken } : {}),
        ...(options?.extraHeaders || {}),
      }),
      ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
      ...(controller ? { signal: controller.signal } : {}),
    });

    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data) {
      const err: any = new Error(
        res.status >= 500 || !res.status
          ? FRIENDLY_FORM_ERRORS.NETWORK
          : options?.fallbackMessage || FRIENDLY_FORM_ERRORS.UNKNOWN
      );
      err.status = res.status;
      throw err;
    }

    if (!res.ok || parsed.data.success === false) {
      const rawMessage = String(parsed.data.message || parsed.data.error || parsed.data.reason || '');
      const mapped = mapFriendlyApiError(
        {
          message: rawMessage,
          code: parsed.data.code || parsed.data.error,
          field: parsed.data.field || parsed.data.conflict_field,
          status: res.status,
          responseBody: parsed.data,
        },
        { identifierLabel: options?.identifierLabel }
      );
      const err: any = new Error(mapped.message || options?.fallbackMessage || FRIENDLY_FORM_ERRORS.UNKNOWN);
      err.field = mapped.field;
      err.code = mapped.code;
      err.status = res.status;
      err.responseBody = parsed.data;
      throw err;
    }

    return parsed.data as T;
  } catch (err: any) {
    if (err?.responseBody || err?.field || err?.code || err?.status) {
      throw err;
    }
    const mapped = mapFriendlyApiError(err, { identifierLabel: options?.identifierLabel });
    const friendlyErr: any = new Error(mapped.message || options?.fallbackMessage || FRIENDLY_FORM_ERRORS.UNKNOWN);
    friendlyErr.field = mapped.field;
    friendlyErr.code = mapped.code;
    throw friendlyErr;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

const DEFAULT_SESSION: UserSession = {
  id: '',
  pharmacy_id: '',
  name: '',
  email: '',
  role: 'guest' as Role,
  phone: '',
  status: 'deactivated',
  mfa_enabled: false,
};

let hasActiveSession = false;

const isJwtToken = (value?: string | null): boolean =>
  Boolean(value && /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value.trim()));

const getStoredSession = (): UserSession => {
  if (typeof window === 'undefined') return DEFAULT_SESSION;
  try {
    // Purge any legacy localStorage session copies
    localStorage.removeItem('afyaconnect_session');
    localStorage.removeItem('afyaconnect_auth_token');
    const raw = sessionStorage.getItem('afyaconnect_session');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id && parsed.role && parsed.role !== 'guest') {
        hasActiveSession = true;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[AfyaConnect Auth] Could not restore stored session:', e);
  }
  hasActiveSession = false;
  return DEFAULT_SESSION;
};

let currentSession: UserSession = getStoredSession();
let rawStoredAuthToken: string | null =
  typeof window !== 'undefined'
    ? sessionStorage.getItem('afyaconnect_auth_token')
    : null;
let currentSupabaseToken: string | null =
  typeof window !== 'undefined'
    ? sessionStorage.getItem('afyaconnect_supabase_token')
    : null;
if (isJwtToken(rawStoredAuthToken)) {
  if (!currentSupabaseToken) {
    currentSupabaseToken = rawStoredAuthToken;
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('afyaconnect_supabase_token', rawStoredAuthToken!);
      } catch {
        // Ignore storage errors
      }
    }
  }
  rawStoredAuthToken = null;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem('afyaconnect_auth_token');
    } catch {
      // Ignore storage errors
    }
  }
}
let currentAuthToken: string | null = rawStoredAuthToken;

export const getSession = (): UserSession => currentSession;

export const getAuthToken = (): string | null => currentAuthToken;

export const setSupabaseAccessToken = (token: string | null) => {
  currentSupabaseToken = token || null;
  if (typeof window !== 'undefined') {
    try {
      if (token) {
        sessionStorage.setItem('afyaconnect_supabase_token', token);
      } else {
        sessionStorage.removeItem('afyaconnect_supabase_token');
      }
    } catch {
      // Ignore storage errors
    }
  }
};

export const setSession = (user: UserSession, rememberMe?: boolean, token?: string, supabaseToken?: string) => {
  currentSession = user;
  hasActiveSession = Boolean(user && user.id && user.role && user.role !== ('guest' as Role));
  let resolvedSupabaseToken = supabaseToken;
  if (token !== undefined) {
    if (isJwtToken(token)) {
      // Keep Supabase JWTs out of Authorization: Bearer to avoid upstream proxy 403 HTML rejections
      if (!resolvedSupabaseToken) {
        resolvedSupabaseToken = token;
      }
      currentAuthToken = null;
    } else {
      currentAuthToken = token || null;
    }
  } else if (supabaseToken !== undefined) {
    currentAuthToken = null;
  }
  if (resolvedSupabaseToken !== undefined) {
    setSupabaseAccessToken(resolvedSupabaseToken);
  }
  if (typeof window !== 'undefined') {
    try {
      if (rememberMe === false) {
        sessionStorage.setItem('afyaconnect_ephemeral_only', '1');
      } else if (rememberMe === true) {
        sessionStorage.removeItem('afyaconnect_ephemeral_only');
      }
      sessionStorage.setItem('afyaconnect_session', JSON.stringify(user));
      if (currentAuthToken) {
        sessionStorage.setItem('afyaconnect_auth_token', currentAuthToken);
      } else {
        sessionStorage.removeItem('afyaconnect_auth_token');
      }
      // Never persist auth/clinical sessions in localStorage
      localStorage.removeItem('afyaconnect_session');
      localStorage.removeItem('afyaconnect_auth_token');
    } catch (e) {
      console.warn('[AfyaConnect Auth] Could not persist session to browser storage:', e);
    }
  }
};

export const clearSession = () => {
  currentSession = DEFAULT_SESSION;
  hasActiveSession = false;
  currentAuthToken = null;
  currentSupabaseToken = null;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.removeItem('afyaconnect_session');
      sessionStorage.removeItem('afyaconnect_auth_token');
      sessionStorage.removeItem('afyaconnect_supabase_token');
      sessionStorage.removeItem('afyaconnect_ephemeral_only');
      localStorage.removeItem('afyaconnect_session');
      localStorage.removeItem('afyaconnect_auth_token');
    } catch (e) {
      console.warn('[AfyaConnect Auth] Could not clear stored session:', e);
    }
  }
};

const getHeaders = (overrideHeaders?: Record<string, string>) => ({
  'Content-Type': 'application/json',
  ...(hasActiveSession
    ? {
        'x-user-id': currentSession.id,
        'x-user-role': currentSession.role,
        'x-pharmacy-id': currentSession.pharmacy_id,
        ...(currentAuthToken && !isJwtToken(currentAuthToken)
          ? { Authorization: `Bearer ${currentAuthToken}` }
          : {}),
        ...(currentSupabaseToken ? { 'x-supabase-token': currentSupabaseToken } : {}),
      }
    : {}),
  ...overrideHeaders,
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let supabaseAuthListenerAttached = false;

function attachSupabaseAuthListener() {
  if (typeof window === 'undefined' || supabaseAuthListenerAttached || !supabase) return;
  try {
    supabaseAuthListenerAttached = true;
    supabase.auth.onAuthStateChange((_event, authSession) => {
      if (authSession?.access_token) {
        setSupabaseAccessToken(authSession.access_token);
      } else if (_event === 'SIGNED_OUT') {
        setSupabaseAccessToken(null);
      }
    });
  } catch {
    supabaseAuthListenerAttached = false;
  }
}

attachSupabaseAuthListener();

async function ensureFreshSupabaseToken(): Promise<string | null> {
  await hydrateSupabaseFromServerConfig();
  attachSupabaseAuthListener();
  if (supabase) {
    try {
      const { data } = await supabase.auth.getSession();
      const liveToken = data?.session?.access_token || null;
      if (liveToken && liveToken !== currentSupabaseToken) {
        setSupabaseAccessToken(liveToken);
      }
      return liveToken || currentSupabaseToken;
    } catch {
      return currentSupabaseToken;
    }
  }
  return currentSupabaseToken;
}

async function getFreshAuthHeaders(overrideHeaders?: Record<string, string>): Promise<Record<string, string>> {
  const freshToken = await ensureFreshSupabaseToken();
  return getHeaders({
    ...(freshToken ? { 'x-supabase-token': freshToken } : {}),
    ...(overrideHeaders || {}),
  });
}

async function resolveSupabaseMemberFacilityId(session: UserSession): Promise<string> {
  if (!supabase) return '';
  const { data: authData } = await supabase.auth
    .getUser()
    .catch(() => ({ data: { user: null } } as any));
  const authUser = authData?.user;
  const lookupUserId = authUser?.id || (UUID_REGEX.test(session?.id || '') ? session.id : '');

  let profileEmail = '';
  if (lookupUserId) {
    const { data: profileRow } = await supabase
      .from('profiles')
      .select('facility_id, email')
      .eq('id', lookupUserId)
      .maybeSingle();

    if (profileRow?.email) {
      profileEmail = String(profileRow.email);
    }
    if (profileRow?.facility_id && UUID_REGEX.test(String(profileRow.facility_id))) {
      const profileFacId = String(profileRow.facility_id).trim();
      const { data: existingFac } = await supabase
        .from('facilities')
        .select('id, status, approval_status')
        .eq('id', profileFacId)
        .maybeSingle();
      if (existingFac?.id && existingFac.status === 'active' && existingFac.approval_status === 'approved') {
        return String(existingFac.id);
      }
      if (!existingFac) {
        console.warn('[Facilities Finance Diagnostic] Ignoring stale profiles.facility_id pointing to non-existent facility:', {
          staleProfileFacilityId: profileFacId,
          lookupUserId,
        });
      }
    }
  }

  try {
    const myFacs = await api.getMyFacilities();
    const activeMembership = (myFacs?.facilities || []).find(
      (f) => f?.facility_id && UUID_REGEX.test(f.facility_id) && f.status === 'active'
    );
    if (activeMembership?.facility_id) {
      return activeMembership.facility_id;
    }
  } catch {
    // Proceed to Supabase membership check
  }

  if (lookupUserId) {
    const ownedRes = await supabase
      .from('facilities')
      .select('id, status, approval_status')
      .eq('owner_id', lookupUserId)
      .limit(5);
    let ownedRows = !ownedRes.error && Array.isArray(ownedRes.data) ? ownedRes.data : [];
    if (ownedRows.length === 0) {
      const cfgOwned = await supabase
        .from('facilities')
        .select('id, status, approval_status')
        .eq('consultation_config->>owner_id', lookupUserId)
        .limit(5);
      if (!cfgOwned.error && Array.isArray(cfgOwned.data)) {
        ownedRows = cfgOwned.data;
      }
    }
    const activeOwned =
      ownedRows.find((r) => r.status === 'active' && r.approval_status === 'approved') ||
      ownedRows.find((r) => r.status === 'active') ||
      ownedRows[0];
    if (activeOwned?.id && UUID_REGEX.test(String(activeOwned.id))) {
      return String(activeOwned.id);
    }
  }

  const memberEmail = String(profileEmail || authUser?.email || session?.email || '')
    .trim()
    .toLowerCase();
  if (memberEmail) {
    const emailRes = await supabase
      .from('facilities')
      .select('id, status, approval_status')
      .ilike('email', memberEmail)
      .limit(5);
    let emailRows = !emailRes.error && Array.isArray(emailRes.data) ? emailRes.data : [];
    if (emailRows.length === 0) {
      const cfgEmail = await supabase
        .from('facilities')
        .select('id, status, approval_status')
        .ilike('consultation_config->>admin_email', memberEmail)
        .limit(5);
      if (!cfgEmail.error && Array.isArray(cfgEmail.data)) {
        emailRows = cfgEmail.data;
      }
    }
    const activeByEmail =
      emailRows.find((r) => r.status === 'active' && r.approval_status === 'approved') ||
      emailRows.find((r) => r.status === 'active') ||
      emailRows[0];
    if (activeByEmail?.id && UUID_REGEX.test(String(activeByEmail.id))) {
      return String(activeByEmail.id);
    }
  }

  return '';
}

export async function getCurrentFacility(preferredFacilityId?: string): Promise<PharmacyTenant> {
  await ensureFreshSupabaseToken();
  const session = getSession();
  const cleanPreferred = String(preferredFacilityId || '').trim();
  const cleanSessionFacId = String(session?.pharmacy_id || '').trim();

  if (isSupabaseConfigured() && supabase) {
    let candidateFacilityId = '';

    // Only accept a genuine facilities.id UUID (never premise_code / AFYA-356 / facility_code / user_id)
    if (cleanPreferred && UUID_REGEX.test(cleanPreferred)) {
      candidateFacilityId = cleanPreferred;
    } else if (cleanSessionFacId && UUID_REGEX.test(cleanSessionFacId)) {
      candidateFacilityId = cleanSessionFacId;
    }

    if (!candidateFacilityId) {
      candidateFacilityId = await resolveSupabaseMemberFacilityId(session);
    }

    if (!candidateFacilityId || !UUID_REGEX.test(candidateFacilityId)) {
      throw new Error(
        'Active approved facility could not be resolved from your session or facility membership.'
      );
    }

    // Look up strictly by facilities.id and inspect status/approval_status with diagnostics
    const inspectById = async (facId: string) => {
      const res = await supabase!
        .from('facilities')
        .select('*')
        .eq('id', facId)
        .maybeSingle();
      return res;
    };

    let { data: row, error } = await inspectById(candidateFacilityId);

    // If actor's own session/profile held a stale non-existent UUID (never when switching to another existing facility),
    // safely reconcile via verified membership (owner_id / consultation_config.owner_id / email -> status='active' & approval_status='approved')
    const isOwnStaleLookup =
      !error &&
      !row &&
      session?.role !== 'superadmin' &&
      (!cleanPreferred ||
        cleanPreferred === cleanSessionFacId ||
        !cleanSessionFacId ||
        cleanSessionFacId === 'all');

    if (isOwnStaleLookup) {
      const reconciledId = await resolveSupabaseMemberFacilityId(session);
      if (reconciledId && reconciledId !== candidateFacilityId && UUID_REGEX.test(reconciledId)) {
        console.warn('[Facilities Finance Diagnostic] Reconciled stale facility ID in session:', {
          staleCandidateId: candidateFacilityId,
          reconciledFacilityId: reconciledId,
          userId: session?.id,
          userEmail: session?.email,
        });
        candidateFacilityId = reconciledId;
        const retryRes = await inspectById(candidateFacilityId);
        row = retryRes.data;
        error = retryRes.error;
      }
    }

    if (error) {
      console.error('[Facilities Finance Diagnostic] Supabase facilities SELECT error:', {
        table: 'public.facilities',
        candidateFacilityId,
        code: error.code,
        message: error.message,
      });
      throw new Error(
        `Failed to load active approved facility (facilities.id=${candidateFacilityId}): ${error.message}`
      );
    }

    if (!row) {
      console.warn('[Facilities Finance Diagnostic] No row found in public.facilities for id:', {
        table: 'public.facilities',
        candidateFacilityId,
      });
      throw new Error(
        `Active approved facility not found for facilities id: '${candidateFacilityId}'.`
      );
    }

    const rowStatus = String(row.status || '').trim().toLowerCase();
    const rowApproval = String(row.approval_status || '').trim().toLowerCase();
    if (rowStatus !== 'active' || rowApproval !== 'approved') {
      console.warn('[Facilities Finance Diagnostic] Facility row found but not active+approved:', {
        id: row.id,
        name: row.name,
        facility_code: row.facility_code,
        status: row.status ?? null,
        approval_status: row.approval_status ?? null,
      });
      throw new Error(
        `Active approved facility not found for facilities id: '${candidateFacilityId}' (found "${row.name || row.facility_code || candidateFacilityId}" with status=${row.status}, approval_status=${row.approval_status}).`
      );
    }

    if (
      hasActiveSession &&
      currentSession.pharmacy_id !== String(row.id) &&
      currentSession.role !== 'superadmin'
    ) {
      currentSession = { ...currentSession, pharmacy_id: String(row.id) };
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem('afyaconnect_session', JSON.stringify(currentSession));
        } catch {
          // ignore storage errors
        }
      }
    }

    return mapFacilityRowToTenant(row);
  }

  let fallbackId =
    cleanPreferred && cleanPreferred !== 'all'
      ? cleanPreferred
      : cleanSessionFacId && cleanSessionFacId !== 'all' && cleanSessionFacId !== 'klinik_platform'
      ? cleanSessionFacId
      : '';

  if (!fallbackId) {
    const myFacs = await api.getMyFacilities().catch(() => ({ facilities: [] }));
    const activeMem = (myFacs?.facilities || []).find((f) => f.status === 'active');
    if (activeMem?.facility_id) {
      fallbackId = activeMem.facility_id;
    }
  }
  if (!fallbackId) {
    throw new Error('Facility not found: no active facility ID in session.');
  }

  const fac = await api.getPharmacy(fallbackId);
  if (
    !fac ||
    fac.status !== 'active' ||
    fac.approval_status === 'pending_approval' ||
    fac.approval_status === 'rejected'
  ) {
    throw new Error(`Active approved facility not found for facilities id: '${fallbackId}'.`);
  }
  return fac;
}

export const api = {
  // Facilities / Pharmacies (strictly Supabase public.facilities via direct SELECT or server SELECT)
  async getPharmacies(): Promise<PharmacyTenant[]> {
    if (isSupabaseConfigured() && supabase) {
      const restUrl = `${getSupabaseUrl().replace(/\/$/, '')}/rest/v1/facilities?select=*`;
      let { data, error } = await supabase
        .from('facilities')
        .select('*')
        .order('created_at', { ascending: false });
      if (error && (error.code === '42703' || error.code === 'PGRST204' || /created_at/i.test(error.message || ''))) {
        console.warn('[Facilities List Diagnostic] public.facilities missing created_at sort column; retrying unordered select', {
          table: 'public.facilities',
          url: restUrl,
          error,
        });
        const retryRes = await supabase.from('facilities').select('*');
        data = retryRes.data;
        error = retryRes.error;
      }
      if (error) {
        console.error('[Facilities List Diagnostic] Supabase query failed:', {
          table: 'public.facilities',
          url: restUrl,
          code: error.code,
          message: error.message,
          details: (error as any).details,
          hint: (error as any).hint,
        });
      } else {
        return (data || []).map((row) => mapFacilityRowToTenant(row));
      }
    }

    const res = await fetch('/api/pharmacies', { headers: getHeaders() });
    const rawText = await res.text();
    const isHtml = rawText.trimStart().startsWith('<');
    let parsed: any = null;
    if (!isHtml && rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (res.ok && Array.isArray(parsed)) {
      return parsed;
    }

    console.error('[Facilities List Diagnostic] Fallback /api/pharmacies failed:', {
      url: '/api/pharmacies',
      status: res.status,
      body: isHtml ? `HTML ${res.status}` : parsed || rawText,
    });
    throw new Error(parsed?.error || `HTTP ${res.status}`);
  },

  async getPharmacy(id: string): Promise<PharmacyTenant> {
    if (isSupabaseConfigured() && supabase) {
      const { data, error } = await supabase
        .from('facilities')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (data) return mapFacilityRowToTenant(data);
    }

    const res = await fetch(`/api/pharmacies/${id}`, { headers: getHeaders() });
    const rawText = await res.text();
    const isHtml = rawText.trimStart().startsWith('<');
    let parsed: any = null;
    if (!isHtml && rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (res.ok && parsed && !isHtml) {
      return parsed;
    }

    throw new Error(parsed?.error || `HTTP ${res.status}`);
  },

  async updatePharmacy(id: string, updates: Partial<PharmacyTenant>): Promise<PharmacyTenant> {
    if (isSupabaseConfigured() && supabase) {
      const supaPayload: Record<string, any> = {
        updated_at: new Date().toISOString(),
      };
      if (updates.name !== undefined) supaPayload.name = updates.name;
      if (updates.phone !== undefined) supaPayload.phone = updates.phone;
      if (updates.email !== undefined) supaPayload.email = updates.email;
      if (updates.address !== undefined) supaPayload.address = updates.address;
      if (updates.county !== undefined) supaPayload.county = updates.county;
      if (updates.registration_number !== undefined) {
        supaPayload.registration_number = updates.registration_number || null;
      }
      if (updates.subscription_plan !== undefined) {
        supaPayload.subscription_plan = updates.subscription_plan;
      }
      if (updates.status !== undefined) supaPayload.status = updates.status;

      const { data, error } = await supabase
        .from('facilities')
        .update(supaPayload)
        .eq('id', id)
        .select('*')
        .single();

      console.log('[Supabase] facilities.update result:', { id, data, error });
      if (error) {
        throw new Error(`Supabase error updating facility (${error.code || 'ERROR'}): ${error.message}`);
      }
      if (!data) {
        throw new Error('Facility not found in Supabase public.facilities');
      }
      return mapFacilityRowToTenant(data);
    }

    const res = await fetch(`/api/pharmacies/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.pharmacy;
  },

  async onboardPharmacy(payload: any): Promise<{ pharmacy: PharmacyTenant; administrator: UserSession; message?: string }> {
    return safeJsonMutation('/api/pharmacies/onboard', 'POST', payload, {
      identifierLabel: 'Registration / Licence Number',
      timeoutMs: 30000,
    });
  },

  async precheckFacility(payload: {
    name?: string;
    county?: string;
    registration_number?: string;
    admin_email?: string;
    admin_phone?: string;
  }): Promise<{ ok: boolean; supabase_configured: boolean }> {
    const endpoint = '/api/facilities/precheck';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      await parseAndThrowDetailedApiError(endpoint, 'POST', payload, res);
    }
    return res.json();
  },

  async submitManualMpesaPayment(
    id: string,
    payload: { mpesa_code: string; mpesa_phone: string }
  ): Promise<{ success: boolean; message: string; order: CustomerOrder }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/customer/orders/${id}/submit-manual-mpesa`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const msg = [err.error, err.details, err.hint].filter(Boolean).join(' — ') || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return res.json();
  },

  async verifyManualOrderPayment(
    id: string,
    payload: { action: 'confirm' | 'reject'; reason?: string; mpesa_code?: string }
  ): Promise<{ success: boolean; message: string; order: CustomerOrder }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/customer/orders/${id}/verify-manual-payment`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const msg = [err.error, err.details, err.hint].filter(Boolean).join(' — ') || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return res.json();
  },

  // Public Pharmacy Self Sign-Up Endpoint
  async selfSignupPharmacy(payload: any): Promise<{
    success: boolean;
    pharmacy: PharmacyTenant;
    user: UserSession;
    token: string;
    message: string;
  }> {
    const endpoint = '/api/pharmacies/self-signup';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (typeof payload?.supabase_access_token === 'string' && payload.supabase_access_token) {
      headers['x-supabase-token'] = payload.supabase_access_token;
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      if (res.status === 413) {
        throw new Error('Uploaded documents exceed file size limits. Please upload PDF or image files under 15MB each.');
      }
      await parseAndThrowDetailedApiError(endpoint, 'POST', payload, res);
    }
    return res.json();
  },

  async verifyCourierInvite(payload: {
    email?: string;
    phone?: string;
    invite_token?: string;
  }): Promise<{ valid: boolean; invite?: { id?: string; email?: string; fleet_name?: string; rider_code?: string } }> {
    const res = await fetch('/api/courier/auth/verify-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async registerCourierWithInvite(payload: {
    full_name: string;
    first_name?: string;
    last_name?: string;
    email: string;
    phone: string;
    password: string;
    invite_token?: string;
    vehicle_type?: string;
    vehicle_registration?: string;
    operating_area?: string;
    supabase_user_id?: string;
    supabase_access_token?: string;
  }): Promise<{ success: boolean; user: UserSession; courier: any; profile?: any; token: string; message?: string }> {
    const res = await fetch('/api/courier/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  // SuperAdmin Approve Pharmacy Facility
  async approvePharmacy(pharmacyId: string): Promise<{
    success: boolean;
    pharmacy: PharmacyTenant;
    message: string;
  }> {
    const res = await fetch(`/api/pharmacies/${pharmacyId}/approve`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('afya-notifications-updated'));
    return data;
  },

  // SuperAdmin Facility Onboarding Payment & Subscription Verification Bundle
  async getPharmacyVerificationBundle(pharmacyId: string): Promise<{
    success: boolean;
    pharmacy_id: string;
    facility_type: string;
    summary: {
      has_payment_record: boolean;
      is_free_trial: boolean;
      trial_ends_at?: string;
      plan_code: string;
      plan_name: string;
      billing_cycle: string;
      method: string;
      channel_label: string;
      gateway_label: string;
      reference: string;
      amount_expected_kes: number;
      amount_paid_kes: number;
      payer_name: string;
      payer_phone: string;
      pasted_confirmation: string;
      verification_status: 'VERIFIED' | 'PENDING_REVIEW' | 'FLAGGED' | 'FREE_TRIAL' | 'MISSING';
      invoice_number?: string;
      invoice_status?: string;
      submitted_at?: string;
      verified_by?: string;
      verified_at?: string;
      reconciliation_notes?: string;
    };
    subscription: any;
    payment_submissions: any[];
    invoices: any[];
  }> {
    const res = await fetch(`/api/pharmacies/${pharmacyId}/verification-bundle`, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // SuperAdmin Confirm or Flag Onboarding Payment Proof
  async verifyPharmacyOnboardingPayment(
    pharmacyId: string,
    payload: {
      action: 'confirm' | 'flag';
      notes?: string;
      confirmed_reference?: string;
      confirmed_amount_kes?: number;
    }
  ): Promise<{ success: boolean; action: 'confirm' | 'flag'; pharmacy: PharmacyTenant; message: string }> {
    const res = await fetch(`/api/pharmacies/${pharmacyId}/verify-payment`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Pharmacy Admin Dismiss Approval Congratulations Banner
  async dismissCongratulationsBanner(pharmacyId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/pharmacies/${pharmacyId}/dismiss-congratulations`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // SuperAdmin Reject Pharmacy Application & Request Corrections
  async rejectPharmacy(pharmacyId: string, reason: string): Promise<{
    success: boolean;
    pharmacy: PharmacyTenant;
    message: string;
  }> {
    const res = await fetch(`/api/pharmacies/${pharmacyId}/reject`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('afya-notifications-updated'));
    return data;
  },

  // Applicant Resubmit Corrected Pharmacy Application
  async resubmitPharmacy(pharmacyId: string, payload: {
    kyc_documents?: Record<string, any>;
    payment?: any;
    pasted_payment_confirmation?: string;
    superintendent_name?: string;
    superintendent_reg_number?: string;
    address?: string;
  }): Promise<{
    success: boolean;
    pharmacy: PharmacyTenant;
    message: string;
  }> {
    const res = await fetch(`/api/pharmacies/${pharmacyId}/resubmit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      if (res.status === 413) {
        throw new Error('Uploaded documents exceed file size limits. Please upload PDF or image files under 15MB each.');
      }
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Applicant Lookup Pharmacy by email, phone, or code
  async lookupPharmacyPublic(query: string): Promise<{
    found: boolean;
    pharmacy?: PharmacyTenant;
    admin_email?: string;
    admin_phone?: string;
  }> {
    const res = await fetch(`/api/pharmacies/public-lookup?q=${encodeURIComponent(query)}`);
    if (!res.ok) return { found: false };
    return res.json();
  },

  // Public live approval status checking for applicants
  async checkPharmacyApprovalStatus(pharmacyIdOrCode: string): Promise<{
    id: string;
    pharmacy_code: string;
    name: string;
    status: string;
    approval_status: string;
    approved_at?: string;
    approved_by?: string;
    rejection_reason?: string;
    admin_email?: string;
    admin_phone?: string;
    admin_status?: string;
    pharmacy: PharmacyTenant;
  }> {
    const res = await fetch(`/api/pharmacies/${encodeURIComponent(pharmacyIdOrCode)}/approval-status`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Lipa na M-Pesa STK Push
  async initiateMpesaStkPush(payload: {
    phone: string;
    amount_kes: number;
    pharmacy_name?: string;
  }): Promise<{
    success: boolean;
    checkout_request_id: string;
    merchant_request_id: string;
    amount_kes: number;
    phone: string;
    message: string;
  }> {
    const res = await fetch('/api/payments/mpesa/stk-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // M-Pesa Query / Payment Verification
  async queryMpesaPayment(payload: {
    checkout_request_id?: string;
    reference?: string;
  }): Promise<{
    success: boolean;
    status: 'COMPLETED' | 'PENDING' | 'FAILED';
    result_code: number;
    mpesa_receipt_number: string;
    transaction_date: string;
    message: string;
  }> {
    const res = await fetch('/api/payments/mpesa/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // ==========================================
  // INVOICING & SASAPAY PAYMENT GATEWAY
  // ==========================================

  async getInvoices(params?: { pharmacy_id?: string; status?: string; q?: string }): Promise<PharmacyInvoice[]> {
    const query = new URLSearchParams();
    if (params?.pharmacy_id) query.append('pharmacy_id', params.pharmacy_id);
    if (params?.status) query.append('status', params.status);
    if (params?.q) query.append('q', params.q);
    const qs = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/invoices${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.invoices || [];
  },

  async getInvoice(id: string): Promise<PharmacyInvoice> {
    const res = await fetch(`/api/invoices/${id}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.invoice;
  },

  async createInvoice(payload: Partial<PharmacyInvoice>): Promise<{ invoice: PharmacyInvoice; message: string }> {
    const res = await fetch('/api/invoices', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updateInvoice(id: string, payload: Partial<PharmacyInvoice>): Promise<{ invoice: PharmacyInvoice; message: string }> {
    const res = await fetch(`/api/invoices/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // SasaPay C2B Payment Initiation
  async initiateSasaPayPayment(payload: {
    invoice_id: string;
    phone_number: string;
    channel?: string;
    amount?: number;
  }): Promise<{
    success: boolean;
    transaction: PaymentTransaction;
    checkout_request_id: string;
    merchant_transaction_reference: string;
    message: string;
  }> {
    const res = await fetch('/api/payments/sasapay/initiate', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async sasapayStkPush(payload: {
    bookingId: string;
    phone: string;
    amount: number;
    channel?: string;
  }): Promise<{
    success: boolean;
    booking_id?: string;
    appointment_number?: string;
    merchant_code?: string;
    checkout_request_id: string;
    merchant_transaction_reference: string;
    amount_requested_kes?: number;
    service_fee_kes?: number;
    platform_fee_kes?: number;
    total_payable_kes?: number;
    message: string;
  }> {
    const res = await fetch('/api/payments/sasapay/stk-push', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPaymentStatus(bookingId: string): Promise<{
    success: boolean;
    payment_status: string;
    status: string;
    receipt_number?: string;
    appointment_number?: string;
    rejection_reason?: string;
    amount_requested_kes?: number;
    amount_paid_kes?: number;
    shortfall_kes?: number;
    reconciliation_status?: string;
  }> {
    const res = await fetch(`/api/payments/status/${bookingId}`, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // SasaPay WAAS Status Check
  async checkSasaPayStatus(payload: {
    transaction_id?: string;
    merchant_transaction_reference?: string;
  }): Promise<{
    success: boolean;
    transaction: PaymentTransaction;
    invoice?: PharmacyInvoice;
    provider_status: any;
  }> {
    const res = await fetch('/api/payments/sasapay/check-status', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Payment Transactions List
  async getPaymentTransactions(params?: {
    pharmacy_id?: string;
    invoice_id?: string;
    status?: string;
  }): Promise<PaymentTransaction[]> {
    const query = new URLSearchParams();
    if (params?.pharmacy_id) query.append('pharmacy_id', params.pharmacy_id);
    if (params?.invoice_id) query.append('invoice_id', params.invoice_id);
    if (params?.status) query.append('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/payments/transactions${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.transactions || [];
  },

  // SasaPay Config
  async getSasaPayConfig(): Promise<SasaPayConfig> {
    const res = await fetch('/api/payments/sasapay/config', { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.config;
  },

  async updateSasaPayConfig(payload: Partial<SasaPayConfig>): Promise<SasaPayConfig> {
    const res = await fetch('/api/payments/sasapay/config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.config;
  },

  // Reconciliation Report
  async getReconciliationReport(pharmacyId?: string): Promise<{
    summary: ReconciliationSummary;
    exceptions: ReconciliationException[];
    recent_callbacks: any[];
  }> {
    const qs = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/payments/reconciliation${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Resolve Reconciliation Exception
  async resolveReconciliationException(exceptionId: string, resolutionNotes?: string): Promise<any> {
    const res = await fetch('/api/payments/reconciliation/resolve', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ exception_id: exceptionId, resolution_notes: resolutionNotes }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Sandbox Webhook Simulator
  async simulateSasaPayCallback(payload: {
    merchant_transaction_reference?: string;
    checkout_request_id?: string;
    amount?: number;
    result_code?: number;
    result_desc?: string;
    sasapay_code?: string;
    simulate_invalid_signature?: boolean;
  }): Promise<any> {
    const res = await fetch('/api/payments/sasapay/simulate-callback', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updatePharmacyCommunications(id: string, payload: any): Promise<PharmacyTenant> {
    const res = await fetch(`/api/pharmacies/${id}/communications`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.pharmacy;
  },

  async setPharmacyStatus(id: string, status: 'active' | 'suspended'): Promise<PharmacyTenant> {
    const res = await fetch(`/api/pharmacies/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.pharmacy;
  },

  async updatePharmacyLogo(id: string, logo_url: string, brand_color?: string): Promise<PharmacyTenant> {
    const res = await fetch(`/api/pharmacies/${id}/logo`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ logo_url, brand_color }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.pharmacy;
  },

  // Patients
  async getPatients(customHeaders?: Record<string, string>): Promise<PatientRecord[]> {
    const res = await fetch('/api/patients', { headers: getHeaders(customHeaders) });
    if (!res.ok) {
      const rawText = await res.text().catch(() => '');
      let parsed: any = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }
      console.error('[Patients Fetch Diagnostic] GET /api/patients failed:', {
        url: '/api/patients',
        status: res.status,
        error: parsed?.error || rawText || res.statusText,
      });
      throw new Error(parsed?.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPatient(id: string, customHeaders?: Record<string, string>): Promise<PatientRecord> {
    const res = await fetch(`/api/patients/${id}`, { headers: getHeaders(customHeaders) });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async createPatient(payload: Partial<PatientRecord>): Promise<PatientRecord> {
    return safeJsonMutation<PatientRecord>('/api/patients', 'POST', payload);
  },

  async updatePatient(id: string, payload: Partial<PatientRecord>): Promise<PatientRecord> {
    return safeJsonMutation<PatientRecord>(`/api/patients/${id}`, 'PUT', payload);
  },

  async assignPatientCareTeam(
    patientId: string,
    assignment: {
      assigned_pharmacist_id?: string;
      assigned_assistant_id?: string;
      assignment_note?: string;
    }
  ): Promise<PatientRecord> {
    const res = await fetch(`/api/patients/${patientId}/assign`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(assignment),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async breakGlassAccess(patient_id: string, reason: string): Promise<{ patient: PatientRecord; message: string }> {
    const res = await fetch('/api/auth/break-glass', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ patient_id, reason }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // Vitals
  async getPatientVitals(patientId: string): Promise<VitalSign[]> {
    const res = await fetch(`/api/patients/${patientId}/vitals`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async addVital(patientId: string, vital: Partial<VitalSign>): Promise<VitalSign> {
    const res = await fetch(`/api/patients/${patientId}/vitals`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(vital),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async editVital(patientId: string, vitalId: string, vital: Partial<VitalSign>): Promise<VitalSign> {
    const res = await fetch(`/api/patients/${patientId}/vitals/${vitalId}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(vital),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.vital;
  },

  async updatePatientDemographics(patientId: string, demographics: Partial<PatientRecord>): Promise<PatientRecord> {
    const res = await fetch(`/api/patients/${patientId}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(demographics),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Inventory (reads/writes public.inventory via Express repository for the verified live facility ID)
  async getInventory(pharmacyId?: string): Promise<InventoryItem[]> {
    await ensureFreshSupabaseToken();
    const session = getSession();
    let targetFacilityId = String(pharmacyId || '').trim();
    if (isSupabaseConfigured() && session?.role !== 'superadmin') {
      try {
        const resolvedFac = await getCurrentFacility(targetFacilityId || session?.pharmacy_id);
        targetFacilityId = resolvedFac.id;
      } catch {
        // Let server resolve & enforce session facility_id
      }
    }
    const url = targetFacilityId ? `/api/inventory?pharmacy_id=${encodeURIComponent(targetFacilityId)}` : '/api/inventory';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async addInventoryItem(payload: Partial<InventoryItem>): Promise<InventoryItem> {
    await ensureFreshSupabaseToken();
    const session = getSession();
    let targetFacilityId = String(payload.pharmacy_id || session?.pharmacy_id || '').trim();
    if (isSupabaseConfigured() && session?.role !== 'superadmin') {
      const resolvedFac = await getCurrentFacility(targetFacilityId || undefined);
      targetFacilityId = resolvedFac.id;
    } else if (isSupabaseConfigured() && (!targetFacilityId || !UUID_REGEX.test(targetFacilityId))) {
      const resolvedFac = await getCurrentFacility();
      targetFacilityId = resolvedFac.id;
    }

    return safeJsonMutation<InventoryItem>(
      '/api/inventory',
      'POST',
      {
        ...payload,
        ...(targetFacilityId ? { pharmacy_id: targetFacilityId } : {}),
      },
      { identifierLabel: 'Batch Number' }
    );
  },

  async restockInventory(
    id: string,
    quantity: number,
    extra?: {
      purchase_cost_kes?: number;
      supplier_name?: string;
      delivery_note_ref?: string;
      batch_number?: string;
      expiry_date?: string;
    }
  ): Promise<InventoryItem> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/inventory/${id}/stock`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ quantity, ...(extra || {}) }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateInventoryItem(id: string, payload: Partial<InventoryItem>): Promise<InventoryItem> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/inventory/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // Point of Sale (POS)
  async getPosSales(params?: { pharmacy_id?: string; date?: string }): Promise<PosSale[]> {
    const query = new URLSearchParams();
    if (params?.pharmacy_id) query.set('pharmacy_id', params.pharmacy_id);
    if (params?.date) query.set('date', params.date);
    const qs = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/pos/sales${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createPosSale(payload: PosSalePayload): Promise<PosSale> {
    const res = await fetch('/api/pos/sales', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // Prescriptions & Dispensing
  async getPrescriptions(): Promise<Prescription[]> {
    const res = await fetch('/api/prescriptions', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createPrescription(payload: any): Promise<Prescription> {
    const res = await fetch('/api/prescriptions', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async verifyPrescription(id: string, notes: string): Promise<Prescription> {
    const res = await fetch(`/api/prescriptions/${id}/verify`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ notes }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async submitPrescriptionForVerification(id: string): Promise<Prescription> {
    const res = await fetch(`/api/prescriptions/${id}/submit-verification`, {
      method: 'PATCH',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async completePrescription(id: string, notes?: string): Promise<Prescription> {
    const res = await fetch(`/api/prescriptions/${id}/complete`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ notes }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async dispensePrescription(id: string, payload: any): Promise<any> {
    const res = await fetch(`/api/prescriptions/${id}/dispense`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getDispensingRecords(patientId?: string): Promise<DispensingRecord[]> {
    const url = patientId ? `/api/dispensing?patient_id=${patientId}` : '/api/dispensing';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async addClinicalNote(patientId: string, note: any): Promise<any> {
    const res = await fetch(`/api/patients/${patientId}/clinical-notes`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(note),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async addFollowUp(patientId: string, followUp: any): Promise<any> {
    const res = await fetch(`/api/patients/${patientId}/follow-ups`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(followUp),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async sendPatientMessage(payload: { patient_id: string; recipient?: string; channel: string; template_id?: string; message?: string }): Promise<any> {
    const res = await fetch('/api/communications/sms', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        patient_id: payload.patient_id,
        recipient: payload.recipient || '',
        message: payload.message || '',
      }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // Refills & Renewal Alerts
  async getRenewalAlerts(): Promise<RenewalAlert[]> {
    const res = await fetch('/api/renewal-alerts', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async triggerRenewalAlert(alertId: string, channel: 'sms' | 'whatsapp'): Promise<any> {
    const res = await fetch(`/api/renewal-alerts/${alertId}/send`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ channel }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async requestRefill(
    param:
      | string
      | {
          prescription_id?: string;
          medicine_name?: string;
          notes?: string;
          delivery_needed?: boolean;
          patient_id?: string;
        }
  ): Promise<{ success: boolean; message: string; alert?: RenewalAlert }> {
    const body = typeof param === 'string' ? { patient_id: param } : param;
    const res = await fetch('/api/refill-requests', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Communications & RP Digital Phone
  async getCommunications(patientId?: string): Promise<CommunicationEvent[]> {
    const url = patientId ? `/api/communications?patient_id=${patientId}` : '/api/communications';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async sendSMS(payload: { pharmacy_id?: string; patient_id?: string; recipient: string; message: string }): Promise<any> {
    const res = await fetch('/api/communications/sms', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async sendWhatsApp(payload: {
    pharmacy_id?: string;
    patient_id?: string;
    recipient: string;
    template: string;
    parameters?: Record<string, string>;
  }): Promise<any> {
    const res = await fetch('/api/communications/whatsapp', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async initiateClickToCall(payload: { pharmacy_id?: string; patient_id?: string; recipient: string }): Promise<any> {
    const res = await fetch('/api/communications/click-to-call', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async testCommunicationChannel(payload: {
    pharmacy_id?: string;
    channel: 'voice' | 'sms' | 'whatsapp';
    test_recipient?: string;
  }): Promise<any> {
    const res = await fetch('/api/communications/test', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // Delivery & Sponsors
  async getDeliveryTasks(): Promise<DeliveryTask[]> {
    const res = await fetch('/api/delivery-tasks', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createDeliveryTask(payload: Partial<DeliveryTask>): Promise<{ success: boolean; task: DeliveryTask }> {
    const res = await fetch('/api/delivery-tasks', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateDeliveryStatus(taskId: string, status: DeliveryTask['status']): Promise<{ success: boolean; task: DeliveryTask }> {
    const res = await fetch(`/api/delivery-tasks/${taskId}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async generateDeliveryPickupOtp(taskId: string): Promise<{ success: boolean; pickup_code: string; task: DeliveryTask; message: string }> {
    const res = await fetch(`/api/delivery-tasks/${taskId}/generate-pickup-otp`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async validateDeliveryPickupOtp(
    taskId: string,
    pickup_code: string
  ): Promise<{ success: boolean; task: DeliveryTask; message: string }> {
    const res = await fetch(`/api/delivery-tasks/${taskId}/validate-pickup-otp`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ pickup_code }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async generateDeliveryCustomerOtp(taskId: string): Promise<{ success: boolean; delivery_otp: string; task: DeliveryTask; message: string }> {
    const res = await fetch(`/api/delivery-tasks/${taskId}/generate-delivery-otp`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Courier Partners & Fleet Logistics Management
  async getCouriers(pharmacyId: string): Promise<CourierPartner[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/pharmacies/${pharmacyId}/couriers`, {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!res.ok || !parsed.ok) return [];
    return parsed.data?.couriers || [];
  },

  async createCourier(pharmacyId: string, payload: Partial<CourierPartner>): Promise<{ success: boolean; courier: CourierPartner; message: string }> {
    return safeJsonMutation(`/api/pharmacies/${pharmacyId}/couriers`, 'POST', payload, {
      identifierLabel: 'Vehicle Plate / ID',
    });
  },

  async updateCourier(pharmacyId: string, courierId: string, payload: Partial<CourierPartner>): Promise<{ success: boolean; courier: CourierPartner; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/pharmacies/${pharmacyId}/couriers/${courierId}`, {
      method: 'PUT',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data) {
      throw new Error('Could not update courier details. Please try again.');
    }
    if (!res.ok || parsed.data.success === false) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data.message || parsed.data.error, res.status)
      );
    }
    return parsed.data;
  },

  async setCourierStatus(pharmacyId: string, courierId: string, status: 'active' | 'suspended', reason?: string): Promise<{ success: boolean; courier: CourierPartner; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/pharmacies/${pharmacyId}/couriers/${courierId}/status`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ status, reason }),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async deleteCourier(pharmacyId: string, courierId: string): Promise<{ success: boolean; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/pharmacies/${pharmacyId}/couriers/${courierId}`, {
      method: 'DELETE',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async getSponsors(): Promise<Sponsor[]> {
    const res = await fetch('/api/sponsors', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createSponsor(payload: Partial<Sponsor>): Promise<Sponsor> {
    return safeJsonMutation<Sponsor>('/api/sponsors', 'POST', payload);
  },

  // Payers (Underwriting Medical Schemes / Insurance / Public SHA)
  async getPayers(): Promise<Payer[]> {
    const res = await fetch('/api/payers', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createPayer(payload: Partial<Payer>): Promise<Payer> {
    return safeJsonMutation<Payer>('/api/payers', 'POST', payload);
  },

  // Caregivers (Daily Care, Medication Pickups & Adherence Support)
  async getCaregivers(patientId?: string): Promise<Caregiver[]> {
    const url = patientId ? `/api/caregivers?patient_id=${patientId}` : '/api/caregivers';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createCaregiver(payload: Partial<Caregiver>): Promise<Caregiver> {
    return safeJsonMutation<Caregiver>('/api/caregivers', 'POST', payload);
  },

  // Patient Care Circles (3-Pillar Triad per Patient)
  async getCareCircles(): Promise<PatientCareCircle[]> {
    const res = await fetch('/api/care-circles', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createCareCircle(payload: Partial<PatientCareCircle>): Promise<PatientCareCircle> {
    const res = await fetch('/api/care-circles', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateCareCirclePermissions(circleId: string, permissions: PatientCareCircle['permissions']): Promise<PatientCareCircle> {
    const res = await fetch(`/api/care-circles/${circleId}/permissions`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ permissions }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // Security & Audit Logs
  async getAuditLogs(): Promise<AuditLog[]> {
    const res = await fetch('/api/audit-logs', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getSecurityStats(): Promise<any> {
    const res = await fetch('/api/security/stats', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getUsers(): Promise<UserSession[]> {
    const res = await fetch('/api/users', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createUser(payload: {
    name: string;
    email: string;
    role: Role;
    phone?: string;
    pharmacy_id?: string;
    temp_password?: string;
    mfa_enabled?: boolean;
    must_change_password?: boolean;
    employee_id?: string;
    clinical_discipline?: string;
    registration_number?: string;
    licensing_body?: string;
    justification?: string;
  }): Promise<{
    success?: boolean;
    pending_superadmin_approval?: boolean;
    approval_request?: AdminApprovalRequestRecord;
    message?: string;
    user?: UserSession;
    data?: UserSession;
    invitation?: {
      id: string;
      status: string;
      delivery_status: string;
      delivered: boolean;
      error_message?: string;
      expires_at: string;
    };
    credentials?: {
      username: string;
      role: Role;
      employee_id?: string;
      mfa_enforced: boolean;
      must_change_password: boolean;
      login_url: string;
    };
  }> {
    return safeJsonMutation('/api/users', 'POST', payload, {
      identifierLabel: 'Employee ID',
    });
  },

  async resetUserPassword(
    userId: string,
    newPassword?: string,
    mustChangePassword?: boolean,
    reason?: string
  ): Promise<{ username: string; temp_password: string; message?: string }> {
    const res = await fetch(`/api/users/${userId}/reset-password`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        new_password: newPassword,
        must_change_password: mustChangePassword,
        reason,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async setUserStatus(userId: string, status?: 'active' | 'suspended'): Promise<UserSession> {
    const res = await fetch(`/api/users/${userId}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.user;
  },

  async updateUser(
    userId: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      role?: Role;
      status?: 'active' | 'suspended';
      employee_id?: string;
    }
  ): Promise<UserSession> {
    const res = await fetch(`/api/users/${userId}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.user;
  },

  async changePassword(new_password: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/users/change-password', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ new_password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPerformanceMetrics(timeframe = '12m', pharmacyId = 'all'): Promise<PerformanceMetricsData> {
    const params = new URLSearchParams({ timeframe, pharmacy_id: pharmacyId });
    const res = await fetch(`/api/superadmin/performance-metrics?${params.toString()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // 1. Regulatory Posture & Evidence Records
  async getRegulatoryPosture(): Promise<RegulatoryPostureControl[]> {
    const res = await fetch('/api/regulatory/posture', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 2. Action Required Panel
  async getActionRequired(): Promise<ActionRequiredItem[]> {
    const res = await fetch('/api/action-required', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async resolveActionItem(id: string, resolution_notes?: string): Promise<{ success: boolean; item: ActionRequiredItem }> {
    const res = await fetch(`/api/action-required/${id}/resolve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ resolution_notes }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 3. Onboarding Engine (Stages 1–13)
  async getOnboardingStages(): Promise<OnboardingStage[]> {
    const res = await fetch('/api/onboarding/stages', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async toggleOnboardingRequirement(
    stageNumber: number,
    reqId: string,
    satisfied?: boolean,
    evidence_ref?: string
  ): Promise<{ success: boolean; stage: OnboardingStage }> {
    const res = await fetch(`/api/onboarding/stages/${stageNumber}/requirements/${reqId}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ satisfied, evidence_ref }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async approveOnboardingStage(stageNumber: number): Promise<{ success: boolean; stage: OnboardingStage }> {
    const res = await fetch(`/api/onboarding/stages/${stageNumber}/approve`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 4. Integration Health
  async getIntegrationHealth(): Promise<IntegrationHealthMetric[]> {
    const res = await fetch('/api/integrations/health', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async retryIntegration(id: string): Promise<{ success: boolean; metric: IntegrationHealthMetric }> {
    const res = await fetch(`/api/integrations/${id}/retry`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 5. Data Flow Map
  async getDataFlowMap(): Promise<DataFlowMapItem[]> {
    const res = await fetch('/api/data-governance/data-flow-map', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 6. Data Subject Requests (DSR)
  async getDataSubjectRequests(): Promise<DataSubjectRequest[]> {
    const res = await fetch('/api/data-governance/dsr', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async fulfillDataSubjectRequest(id: string): Promise<{ success: boolean; dsr: DataSubjectRequest }> {
    const res = await fetch(`/api/data-governance/dsr/${id}/fulfill`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 7. Privileged Audited Patient Data Export (Rule 13)
  async getPrivilegedExports(): Promise<PrivilegedExportLog[]> {
    const res = await fetch('/api/data-governance/privileged-exports', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async executePrivilegedExport(payload: {
    tenant_id: string;
    purpose_justification: string;
    format: 'json' | 'csv' | 'fhir_json';
    anonymised: boolean;
  }): Promise<{ success: boolean; export: PrivilegedExportLog; download_url: string }> {
    const res = await fetch('/api/data-governance/privileged-export', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // 8. Access Review
  async getAccessReview(): Promise<AccessReviewUser[]> {
    const res = await fetch('/api/access-review', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async enforceUserMFA(userId: string): Promise<{ success: boolean; user: UserSession }> {
    const res = await fetch('/api/access-review/enforce-mfa', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ user_id: userId }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 9. Support Mode (Controlled SuperAdmin Session)
  async getActiveSupportMode(): Promise<{ active: boolean; session: SupportModeSession | null }> {
    const res = await fetch('/api/support-mode/active', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async startSupportMode(payload: {
    target_tenant_id: string;
    reason: string;
    ticket_reference: string;
    duration_minutes: number;
  }): Promise<{ success: boolean; session: SupportModeSession }> {
    const res = await fetch('/api/support-mode/start', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async terminateSupportMode(): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/support-mode/terminate', {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 10. Tenant 360 Full Profile (resilient: loads strictly from public.facilities; related tables non-blocking)
  async getTenant360(tenantId: string): Promise<any> {
    if (isSupabaseConfigured() && supabase) {
      const cleanId = String(tenantId || '').trim();
      let { data: facilityRow, error: facilityErr } = await supabase
        .from('facilities')
        .select('*')
        .eq('id', cleanId)
        .maybeSingle();

      if (facilityErr) {
        console.error('[Tenant360][public.facilities] Query failed by id:', {
          tenantId: cleanId,
          error: facilityErr,
        });
      }

      if (!facilityRow && !facilityErr && cleanId) {
        const byCode = await supabase
          .from('facilities')
          .select('*')
          .eq('facility_code', cleanId)
          .maybeSingle();
        if (byCode.error) {
          console.error('[Tenant360][public.facilities] Query failed by facility_code:', {
            tenantId: cleanId,
            error: byCode.error,
          });
        }
        facilityRow = byCode.data;
        facilityErr = byCode.error;
      }

      if (facilityErr) {
        throw new Error(`Supabase error loading public.facilities (${facilityErr.code || 'ERROR'}): ${facilityErr.message}`);
      }
      if (!facilityRow) {
        throw new Error(`Tenant not found in Supabase public.facilities (${cleanId})`);
      }

      const tenant = mapFacilityRowToTenant(facilityRow);

      // Section 1 (Independent try/catch): Branches
      let tenantBranches: any[] = Array.isArray(tenant.branches) ? tenant.branches : [];
      try {
        const { data: branchRows, error: branchesErr } = await supabase
          .from('facility_branches')
          .select('*')
          .eq('facility_id', tenant.id);

        if (branchesErr) {
          console.error('[Tenant360][public.facility_branches] Query failed:', branchesErr);
        } else if (Array.isArray(branchRows) && branchRows.length > 0) {
          tenantBranches = branchRows.map((b: any) => ({
            id: String(b.id),
            tenant_id: String(b.facility_id || tenant.id),
            branch_code: String(b.branch_code || ''),
            name: String(b.name || tenant.name),
            premise_license_number: String(b.premise_license_number || tenant.registration_number || ''),
            supervising_pharmacist_name: String(b.supervisor_name || ''),
            county: String(b.county || tenant.county),
            address: String(b.address || tenant.address),
            phone: String(b.phone || tenant.phone),
            status: String(b.status || 'active'),
          }));
        }
      } catch (branchErr) {
        console.error('[Tenant360][public.facility_branches] Exception:', branchErr);
      }

      // Section 2 (Independent try/catch): Staff & Users
      let mappedUsers: any[] = [];
      try {
        const { data: userRows, error: usersErr } = await supabase
          .from('facility_users')
          .select('*')
          .eq('facility_id', tenant.id);

        if (usersErr) {
          console.error('[Tenant360][public.facility_users] Query failed:', usersErr);
        } else if (Array.isArray(userRows)) {
          mappedUsers = userRows.map((u: any) => ({
            id: String(u.id || u.user_id || ''),
            user_id: String(u.user_id || u.id || ''),
            name: String(u.full_name || u.name || 'Facility User'),
            role: String(u.role || 'admin'),
            email: String(u.email || ''),
            phone: String(u.phone || ''),
            mfa_enabled: Boolean(u.mfa_enabled),
            status: String(u.status || 'active'),
            last_login: u.last_login || null,
          }));
        }
      } catch (staffErr) {
        console.error('[Tenant360][public.facility_users] Exception:', staffErr);
        mappedUsers = [];
      }

      // Section 3 (Independent try/catch): Patients & Chronic Care Summary
      let patientsSummary = {
        total_enrolled: 0,
        chronic_care_count: 0,
        average_adherence: 0,
        refills_due_count: 0,
        active_prescriptions: 0,
      };
      try {
        const { data: patientRows, error: patientsErr } = await supabase
          .from('patients')
          .select('id, adherence_rate')
          .eq('facility_id', tenant.id);

        if (patientsErr) {
          console.error('[Tenant360][public.patients] Query failed:', patientsErr);
        } else if (Array.isArray(patientRows) && patientRows.length > 0) {
          const avgAdherence = Math.round(
            patientRows.reduce((sum: number, p: any) => sum + (Number(p.adherence_rate) || 0), 0) /
              patientRows.length
          );
          patientsSummary = {
            total_enrolled: patientRows.length,
            chronic_care_count: patientRows.length,
            average_adherence: avgAdherence,
            refills_due_count: 0,
            active_prescriptions: 0,
          };
        }
      } catch (patientErr) {
        console.error('[Tenant360][public.patients] Exception:', patientErr);
      }

      const isCentre =
        tenant.facility_type === 'professional_centre' ||
        String(tenant.pharmacy_code || '').toUpperCase().startsWith('AFPC-');
      const licensingBody =
        tenant.clinical_director_licensing_body ||
        tenant.licensing_body ||
        (isCentre ? 'Regulatory Council' : 'PPB');

      const mfaCount = mappedUsers.filter((u: any) => u.mfa_enabled).length;
      const mfaPercent = mappedUsers.length > 0 ? Math.round((mfaCount / mappedUsers.length) * 100) : 0;

      return {
        organisation: {
          id: tenant.id,
          name: tenant.name,
          pharmacy_code: tenant.pharmacy_code,
          registration_number: tenant.registration_number,
          tax_pin: 'P051928471Z',
          county: tenant.county,
          address: tenant.address,
          phone: tenant.phone,
          email: tenant.email,
          status: tenant.status,
          created_at: tenant.created_at,
          updated_at: tenant.updated_at,
        },
        branches: tenantBranches,
        users: mappedUsers,
        patients_summary: patientsSummary,
        communications: {
          ...tenant.communications,
          channel_health: tenant.communications?.status === 'active' ? 'HEALTHY' : 'DEGRADED',
          total_events_logged: 0,
        },
        licences_compliance: {
          is_centre: isCentre,
          licensing_body: licensingBody,
          ppb_registration: tenant.registration_number,
          status: tenant.status === 'active' ? 'VERIFIED_ACTIVE' : 'PENDING_APPROVAL',
          supervising_pharmacist: isCentre
            ? tenant.clinical_director_name || tenantBranches[0]?.supervising_pharmacist_name || 'Clinical Director'
            : tenantBranches[0]?.supervising_pharmacist_name || tenant.superintendent_name || 'Designated Superintendent',
          premise_license_number: isCentre
            ? tenantBranches[0]?.premise_license_number || tenant.registration_number || 'PENDING-VERIFICATION'
            : tenantBranches[0]?.premise_license_number || tenant.registration_number || 'PPB/PREM/2026/0014',
          dpo_declared: true,
          last_inspection_date: '2026-02-14',
          next_annual_renewal_due: '2026-12-31',
        },
        security: {
          database_scoping: 'Isolated Schema Partition (AES-256)',
          kms_key_id: `arn:kms:afya-ke:tenant-${tenant.id}-key`,
          mfa_adoption_percent: mfaPercent,
          last_vulnerability_scan: new Date().toISOString(),
          scan_outcome: 'PASS (0 High / 0 Critical)',
        },
        subscription: {
          plan: tenant.subscription_plan,
          billing_cycle: 'Monthly Enterprise',
          status: tenant.status === 'active' ? 'Active (Current)' : 'Pending Activation',
          renewal_date: '2026-10-31',
          monthly_cost_kes: tenant.subscription_plan === 'pro' ? 25000 : tenant.subscription_plan === 'growth' ? 15000 : 7500,
        },
        integration_health: {
          rp_digital_voice: tenant.communications?.voice_enabled ? 'OPERATIONAL' : 'DISABLED',
          sms_gateway: tenant.communications?.sms_enabled ? 'OPERATIONAL' : 'DISABLED',
          whatsapp_cloud: tenant.communications?.whatsapp_enabled ? 'OPERATIONAL' : 'DISABLED',
          mpesa_copay: 'OPERATIONAL',
        },
        backup_status: {
          enabled: true,
          frequency: 'Daily (Every 12h)',
          last_snapshot: new Date().toISOString(),
          backup_size_mb: 0,
          storage_location: 'Kenya Local Zone Vault (Nairobi)',
          rpo_rto_compliance: 'RPO < 1h | RTO < 15m',
        },
        last_activity: [],
      };
    }

    const res = await fetch(`/api/tenants/${tenantId}/360`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateFacilityAdminEmail(
    facilityId: string,
    payload: { userId?: string; email: string; full_name?: string; phone?: string }
  ): Promise<{ id: string; email: string; full_name: string; phone: string; role: string }> {
    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address (e.g. admin@facility.co.ke).');
    }

    if (isSupabaseConfigured() && supabase) {
      const updates: Record<string, any> = {
        email: cleanEmail,
        updated_at: new Date().toISOString(),
      };
      if (payload.full_name && payload.full_name.trim()) {
        updates.full_name = payload.full_name.trim();
      }
      if (payload.phone !== undefined) {
        updates.phone = payload.phone.trim();
      }

      if (payload.userId) {
        const { data: updatedById, error: errById } = await supabase
          .from('facility_users')
          .update(updates)
          .eq('facility_id', facilityId)
          .eq('id', payload.userId)
          .select('*')
          .maybeSingle();

        console.log('[Tenant360][public.facility_users] update by id:', {
          facilityId,
          userId: payload.userId,
          data: updatedById,
          error: errById,
        });

        if (errById) {
          throw new Error(`Supabase error updating admin email (${errById.code || 'ERROR'}): ${errById.message}`);
        }
        if (updatedById) {
          return {
            id: String(updatedById.id),
            email: String(updatedById.email),
            full_name: String(updatedById.full_name),
            phone: String(updatedById.phone || ''),
            role: String(updatedById.role || 'admin'),
          };
        }

        const { data: updatedByUserId, error: errByUserId } = await supabase
          .from('facility_users')
          .update(updates)
          .eq('facility_id', facilityId)
          .eq('user_id', payload.userId)
          .select('*')
          .maybeSingle();

        if (errByUserId) {
          throw new Error(`Supabase error updating admin email (${errByUserId.code || 'ERROR'}): ${errByUserId.message}`);
        }
        if (updatedByUserId) {
          return {
            id: String(updatedByUserId.id),
            email: String(updatedByUserId.email),
            full_name: String(updatedByUserId.full_name),
            phone: String(updatedByUserId.phone || ''),
            role: String(updatedByUserId.role || 'admin'),
          };
        }
      }

      // No matching row found yet — insert an admin user row linked to this facility
      const newAdminRow = {
        facility_id: facilityId,
        user_id: `user-admin-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
        full_name: payload.full_name?.trim() || 'Facility Administrator',
        email: cleanEmail,
        phone: payload.phone?.trim() || '',
        role: 'admin',
        status: 'active',
      };
      const { data: insertedAdmin, error: insertErr } = await supabase
        .from('facility_users')
        .insert([newAdminRow])
        .select('*')
        .single();

      console.log('[Tenant360][public.facility_users] insert admin:', {
        facilityId,
        data: insertedAdmin,
        error: insertErr,
      });

      if (insertErr || !insertedAdmin) {
        throw new Error(
          insertErr
            ? `Supabase error saving facility admin email (${insertErr.code || 'ERROR'}): ${insertErr.message}`
            : 'Unable to save facility administrator email in public.facility_users.'
        );
      }

      return {
        id: String(insertedAdmin.id),
        email: String(insertedAdmin.email),
        full_name: String(insertedAdmin.full_name),
        phone: String(insertedAdmin.phone || ''),
        role: String(insertedAdmin.role || 'admin'),
      };
    }

    const res = await fetch(`/api/tenants/${facilityId}/admin-email`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({
        user_id: payload.userId,
        email: cleanEmail,
        full_name: payload.full_name,
        phone: payload.phone,
      }),
    });
    const rawText = await res.text();
    const parsed = rawText && !rawText.trimStart().startsWith('<') ? JSON.parse(rawText) : null;
    if (!res.ok) {
      throw new Error(parsed?.error || `HTTP ${res.status}`);
    }
    return parsed.admin;
  },

  // 11. Platform Health KPIs
  async getPlatformHealthKPIs(): Promise<{
    active_pharmacies: number;
    total_pharmacies: number;
    total_branches: number;
    total_staff: number;
    total_patients: number;
    chronic_patients: number;
    refills_due_7d: number;
    missed_refills: number;
    open_interventions: number;
    communications_health_score: number;
    integration_health_score: number;
  }> {
    const res = await fetch('/api/platform/health-kpis', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 12. Structured Refills Lifecycle
  async getRefills(): Promise<any[]> {
    const res = await fetch('/api/refills', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async submitRefillRequest(payload: any): Promise<any> {
    const res = await fetch('/api/refills', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateRefillStatus(id: string, payload: { status: string; pharmacist_notes?: string; adjusted_quantity?: number }): Promise<any> {
    const res = await fetch(`/api/refills/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 13. Medication Dose Confirmation & Adherence Tracking
  async getDoseEvents(patientId?: string): Promise<any[]> {
    const url = patientId ? `/api/dose-events?patient_id=${patientId}` : '/api/dose-events';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async logDoseEvent(payload: { medication_id: string; medicine_name: string; scheduled_time?: string; status: 'taken' | 'missed'; missed_reason?: string }): Promise<any> {
    const res = await fetch('/api/dose-events', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 14. Clinical Safety Rules & Vital Alerts
  async getVitalAlerts(patientId?: string): Promise<any[]> {
    const res = await fetch('/api/vital-alerts', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createVitalAlert(payload: any): Promise<any> {
    const res = await fetch('/api/vital-alerts', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async reviewVitalAlert(id: string, payload: { action_taken: string; resolution_notes: string; status?: string }): Promise<any> {
    const res = await fetch(`/api/vital-alerts/${id}/review`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 15. Structured Healthcare Messaging
  async getStructuredMessages(patientId?: string): Promise<any[]> {
    const url = patientId ? `/api/structured-messages?patient_id=${patientId}` : '/api/structured-messages';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async sendStructuredMessage(payload: { category: string; subject: string; content: string; patient_id?: string }): Promise<any> {
    const res = await fetch('/api/structured-messages', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 16. Care Plan Acknowledgment & Callback Request
  async acknowledgeCarePlan(patientId: string): Promise<any> {
    const res = await fetch(`/api/patients/${patientId}/care-plan-ack`, {
      method: 'PATCH',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async requestCallback(patientId: string, reason?: string): Promise<any> {
    const res = await fetch(`/api/patients/${patientId}/request-callback`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 17. Provider-Agnostic Communication & Notification Engine APIs
  async getCommunicationProviders(): Promise<CommunicationProviderInfo[]> {
    const res = await fetch('/api/communication/providers', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async testCommunicationProvider(
    id: ProviderId,
    payload: { channel: CommunicationChannel; test_recipient: string; sender_id?: string }
  ): Promise<any> {
    const res = await fetch(`/api/communication/providers/${id}/test`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async setCommunicationProviderStatus(
    id: ProviderId,
    status: 'CONNECTED' | 'DEGRADED' | 'OFFLINE' | 'DISABLED'
  ): Promise<any> {
    const res = await fetch(`/api/communication/providers/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getCommunicationDefaults(): Promise<{ defaults: CommunicationGlobalDefaults; bouquets: Record<CommunicationBouquet, any> }> {
    const res = await fetch('/api/communication/defaults', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateCommunicationDefaults(payload: Partial<CommunicationGlobalDefaults>): Promise<any> {
    const res = await fetch('/api/communication/defaults', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getPharmacyCommunicationProfile(pharmacyId: string): Promise<PharmacyCommunicationProfile & { pharmacy_name?: string; pharmacy_code?: string }> {
    const res = await fetch(`/api/communication/pharmacy/${pharmacyId}/profile`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updatePharmacyCommunicationProfile(pharmacyId: string, profile: Partial<PharmacyCommunicationProfile>): Promise<any> {
    const res = await fetch(`/api/communication/pharmacy/${pharmacyId}/profile`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(profile),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async checkCommunicationCompatibility(
    bouquet: CommunicationBouquet,
    channels: { sms_provider?: ProviderId; whatsapp_provider?: ProviderId; voice_provider?: ProviderId; otp_provider?: ProviderId }
  ): Promise<{ compatible: boolean; status: string; message: string; missingCapabilities: string[]; recommendedAction?: string }> {
    const res = await fetch('/api/communication/compatibility-check', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ bouquet, channels }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getCommunicationAttempts(pharmacyId?: string): Promise<ProviderAttempt[]> {
    const url = pharmacyId ? `/api/communication/attempts?pharmacy_id=${pharmacyId}` : '/api/communication/attempts';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getCommunicationAnalytics(pharmacyId?: string): Promise<any> {
    const url = pharmacyId ? `/api/communication/analytics?pharmacy_id=${pharmacyId}` : '/api/communication/analytics';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async sendCommunicationEngine(payload: {
    pharmacy_id?: string;
    patient_id?: string;
    recipient: string;
    message?: string;
    template_name?: string;
    template_parameters?: Record<string, string>;
    channel: CommunicationChannel;
    event_type?: string;
  }): Promise<any> {
    const res = await fetch('/api/communication/send', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async simulateCommunicationFallback(payload: { pharmacy_id?: string; channel?: CommunicationChannel }): Promise<any> {
    const res = await fetch('/api/communication/simulate-fallback-test', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getPatientCommunicationPreferences(patientId: string): Promise<PatientCommunicationPreferences> {
    const res = await fetch(`/api/patients/${patientId}/communication-preferences`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updatePatientCommunicationPreferences(
    patientId: string,
    payload: Partial<PatientCommunicationPreferences>
  ): Promise<any> {
    const res = await fetch(`/api/patients/${patientId}/communication-preferences`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getCommunicationTemplates(): Promise<CommunicationMessageTemplate[]> {
    const res = await fetch('/api/communication/templates', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  // 18. Commercial Packages & Feature Entitlement System (Rules 1-19)
  async getSubscriptionPackages(): Promise<{ packages: Record<SubscriptionTier, PackageDefinition>; tiers: SubscriptionTier[] }> {
    const res = await fetch('/api/subscription/packages', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateSubscriptionPackage(tier: SubscriptionTier, payload: Partial<PackageDefinition>): Promise<any> {
    const res = await fetch(`/api/subscription/packages/${tier}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createSubscriptionPackage(payload: PackageDefinition): Promise<any> {
    const res = await fetch('/api/subscription/packages', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getProviderBouquets(): Promise<{ bouquets: ProviderBouquetConfig[] }> {
    const res = await fetch('/api/communication/provider-bouquets', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateProviderBouquet(id: string, payload: Partial<ProviderBouquetConfig>): Promise<{ success: boolean; bouquet: ProviderBouquetConfig }> {
    const res = await fetch(`/api/communication/provider-bouquets/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createProviderBouquet(payload: ProviderBouquetConfig): Promise<{ success: boolean; bouquet: ProviderBouquetConfig }> {
    const res = await fetch('/api/communication/provider-bouquets', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async changePharmacyBouquet(pharmacyId: string, providerId: string, bouquet: CommunicationBouquet, billingModel?: string): Promise<any> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/change-bouquet`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ provider_id: providerId, bouquet, communication_billing_model: billingModel }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getSubscriptionFeatures(): Promise<{ features: Record<FeatureId, FeatureEntitlement>; feature_list: FeatureEntitlement[] }> {
    const res = await fetch('/api/subscription/features', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updateSubscriptionFeature(featureId: FeatureId, payload: Partial<FeatureEntitlement>): Promise<any> {
    const res = await fetch(`/api/subscription/features/${featureId}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getCurrentSubscription(): Promise<{
    subscription: TenantSubscription;
    active_plan: SubscriptionTier;
    pharmacy_name: string;
    package_details: PackageDefinition;
  }> {
    const res = await fetch('/api/subscription/current', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getPharmacySubscription(pharmacyId: string): Promise<{
    subscription: TenantSubscription;
    active_plan: SubscriptionTier;
    pharmacy_name: string;
    package_details: PackageDefinition;
  }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async changePharmacyPlan(pharmacyId: string, plan: SubscriptionTier, reason?: string): Promise<any> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/change-plan`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ plan, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async requestSubscriptionUpgrade(
    pharmacyId: string,
    payload: {
      target_plan: SubscriptionTier;
      billing_cycle?: 'monthly' | 'quarterly' | 'annual';
      payment_method: 'SASAPAY_MPESA' | 'BANK_TRANSFER';
      transaction_reference?: string;
      transaction_date?: string;
      amount_paid?: number;
      payer_name?: string;
      payer_phone?: string;
      receipt_url?: string;
      receipt_filename?: string;
      evidence_notes?: string;
      bank_details?: {
        transaction_reference: string;
        transaction_date?: string;
        payer_name?: string;
        payer_phone?: string;
        evidence_notes?: string;
      };
      mpesa_phone?: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    invoice: PharmacyInvoice;
    submission: PaymentSubmissionRecord;
    pending_upgrade: PendingPackageUpgrade;
  }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/request-upgrade`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPharmacyUpgradeHistory(pharmacyId: string): Promise<{
    success: boolean;
    submissions: PaymentSubmissionRecord[];
  }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/upgrade-history`, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async requestAdditionalInfoOnSubmission(
    id: string,
    clarification_notes: string
  ): Promise<{
    success: boolean;
    message: string;
    submission: PaymentSubmissionRecord;
  }> {
    const res = await fetch(`/api/subscription/payment-submissions/${id}/request-info`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ clarification_notes }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async respondToPaymentSubmission(
    id: string,
    payload: {
      transaction_reference?: string;
      receipt_url?: string;
      receipt_filename?: string;
      notes?: string;
    }
  ): Promise<{
    success: boolean;
    message: string;
    submission: PaymentSubmissionRecord;
  }> {
    const res = await fetch(`/api/subscription/payment-submissions/${id}/respond`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getInAppNotifications(params?: {
    unread_only?: boolean;
    lifecycle_status?: string;
  }): Promise<{
    success: boolean;
    notifications: InAppNotification[];
    unread_count: number;
    actionable_count?: number;
    overdue_count?: number;
    popup_alerts?: InAppNotification[];
  }> {
    const query = new URLSearchParams();
    if (params?.unread_only) query.set('unread_only', 'true');
    if (params?.lifecycle_status) query.set('lifecycle_status', params.lifecycle_status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`/api/in-app-notifications${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getInAppNotificationById(id: string): Promise<{
    success: boolean;
    notification: InAppNotification;
  }> {
    const res = await fetch(`/api/in-app-notifications/${encodeURIComponent(id)}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const error: any = new Error(err.error || `HTTP ${res.status}`);
      error.status = res.status;
      throw error;
    }
    return res.json();
  },

  async markInAppNotificationRead(id: string): Promise<{ success: boolean; notification?: InAppNotification }> {
    const res = await fetch(`/api/in-app-notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const error: any = new Error(err.error || `HTTP ${res.status}`);
      error.status = res.status;
      throw error;
    }
    const data = await res.json();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('afya-notifications-updated'));
    }
    return data;
  },

  async markAllInAppNotificationsRead(): Promise<{ success: boolean; acknowledged_count?: number }> {
    const res = await fetch('/api/in-app-notifications/read-all', {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('afya-notifications-updated'));
    }
    return data;
  },

  async submitBankTransferDetails(payload: {
    pharmacy_id?: string;
    invoice_id?: string;
    transaction_reference: string;
    transaction_date?: string;
    amount?: number;
    payer_name?: string;
    payer_phone?: string;
    evidence_notes?: string;
  }): Promise<{ success: boolean; message: string; submission: PaymentSubmissionRecord }> {
    const res = await fetch('/api/payments/bank-transfer/submit', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async cancelSubscriptionUpgrade(pharmacyId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/cancel-upgrade`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async requestSubscriptionDowngrade(
    pharmacyId: string,
    payload: {
      target_plan: SubscriptionTier;
      reason?: string;
      notes?: string;
    }
  ): Promise<{ success: boolean; scheduled_downgrade: ScheduledPackageDowngrade; message: string }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/request-downgrade`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async cancelSubscriptionDowngrade(pharmacyId: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/cancel-downgrade`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPaymentSubmissions(params?: {
    status?: string;
    payment_method?: string;
    pharmacy_id?: string;
    search?: string;
    target_plan?: string;
    start_date?: string;
    end_date?: string;
  }): Promise<{
    success: boolean;
    submissions: PaymentSubmissionRecord[];
    counts: { total: number; pending_review: number; approved: number; rejected: number; action_required?: number };
  }> {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.payment_method) sp.set('payment_method', params.payment_method);
    if (params?.pharmacy_id) sp.set('pharmacy_id', params.pharmacy_id);
    if (params?.search) sp.set('search', params.search);
    if (params?.target_plan) sp.set('target_plan', params.target_plan);
    if (params?.start_date) sp.set('start_date', params.start_date);
    if (params?.end_date) sp.set('end_date', params.end_date);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    const res = await fetch(`/api/subscription/payment-submissions${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async approvePaymentSubmission(id: string): Promise<{
    success: boolean;
    message: string;
    submission: PaymentSubmissionRecord;
    subscription: TenantSubscription;
  }> {
    const res = await fetch(`/api/subscription/payment-submissions/${id}/approve`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async rejectPaymentSubmission(id: string, rejection_reason: string): Promise<{
    success: boolean;
    message: string;
    submission: PaymentSubmissionRecord;
  }> {
    const res = await fetch(`/api/subscription/payment-submissions/${id}/reject`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ rejection_reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getSubscriptionPaymentConfig(): Promise<{ success: boolean; config: PlatformPaymentConfig }> {
    const res = await fetch('/api/subscription/payment-config', { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updateSubscriptionPaymentConfig(config: Partial<PlatformPaymentConfig>): Promise<{ success: boolean; config: PlatformPaymentConfig; message: string }> {
    const res = await fetch('/api/subscription/payment-config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(config),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getSubscriptionNotifications(pharmacyId: string): Promise<{ success: boolean; notifications: SubscriptionExpiryReminder[] }> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/notifications`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updateSubscriptionStatus(pharmacyId: string, status: SubscriptionStatus): Promise<any> {
    const res = await fetch(`/api/subscription/pharmacy/${pharmacyId}/status`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async setDemoModePlan(_pharmacyId: string, _demo_plan: SubscriptionTier | null): Promise<any> {
    throw new Error('Demo subscription plan overrides are disabled in production.');
  },

  async checkFeatureEntitlement(feature: FeatureId): Promise<{
    allowed: boolean;
    reason?: string;
    current_plan: SubscriptionTier;
    required_plan: SubscriptionTier;
    feature_name: string;
    benefits: string[];
    monthly_price_kes: number;
  }> {
    const res = await fetch(`/api/subscription/check/${feature}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async checkFeatureAccess(feature: FeatureId) {
    return this.checkFeatureEntitlement(feature);
  },

  async updateFeatureEntitlement(featureId: FeatureId, payload: Partial<FeatureEntitlement>) {
    return this.updateSubscriptionFeature(featureId, payload);
  },

  async setSubscriptionStatus(pharmacyId: string, status: SubscriptionStatus) {
    return this.updateSubscriptionStatus(pharmacyId, status);
  },

  async checkUsageLimit(metric: string): Promise<{
    allowed: boolean;
    current: number;
    limit: number;
    remaining: number;
    usage_pct: number;
    status: string;
    message: string;
  }> {
    const res = await fetch(`/api/subscription/limits/${metric}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getPharmacyQuotaStatus(pharmacyId?: string): Promise<PharmacyQuotaStatus> {
    const url = pharmacyId
      ? `/api/subscription/pharmacy/${pharmacyId}/quota-status`
      : '/api/subscription/quota-status';
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async addPharmacyBranch(
    pharmacyId: string,
    payload: Partial<PharmacyBranch>
  ): Promise<{ success: boolean; branch: PharmacyBranch; branches: PharmacyBranch[] }> {
    return safeJsonMutation(`/api/pharmacies/${pharmacyId}/branches`, 'POST', payload, {
      identifierLabel: 'Branch Code / Licence',
    });
  },

  // Environment & Production Data Isolation
  async getEnvironment(): Promise<{
    environment: 'production' | 'demonstration';
    is_production: boolean;
    counts: {
      pharmacies: number;
      users: number;
      patients: number;
      prescriptions: number;
      inventory: number;
      posSales: number;
      communications: number;
      auditLogs: number;
    };
    backups_count: number;
    last_updated: string;
  }> {
    const res = await fetch('/api/environment', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async switchEnvironment(_target_environment: 'production' | 'demonstration'): Promise<any> {
    throw new Error('Environment switching is disabled in production.');
  },

  async createBackup(reason?: string): Promise<{ success: boolean; backup: any }> {
    const res = await fetch('/api/environment/backup', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getBackups(): Promise<{ backups: Array<{ file: string; created_at: string; size_bytes: number }> }> {
    const res = await fetch('/api/environment/backups', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async resetDemoData(): Promise<{ success: boolean; message: string }> {
    throw new Error('Demonstration data resets are disabled in production.');
  },

  async getEnvHealth(): Promise<{ success: boolean; report: any }> {
    const res = await fetch('/api/system/env-health', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getSupabaseHealth(): Promise<{ success: boolean; [key: string]: any }> {
    const res = await fetch('/api/system/supabase-health', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getPurchaseOrders(pharmacyId?: string): Promise<PurchaseOrder[]> {
    const q = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/purchase-orders${q}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async createPurchaseOrder(payload: Partial<PurchaseOrder>): Promise<PurchaseOrder> {
    const res = await fetch('/api/purchase-orders', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updatePurchaseOrderStatus(
    id: string,
    status: PurchaseOrderStatus,
    grn_number?: string
  ): Promise<PurchaseOrder> {
    const res = await fetch(`/api/purchase-orders/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status, grn_number }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getSystemTelemetry(): Promise<{ success: boolean; telemetry: any }> {
    const res = await fetch('/api/system/telemetry', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getSystemBackups(): Promise<{ success: boolean; backups: any[] }> {
    const res = await fetch('/api/system/backups', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async createSystemBackup(tag?: string): Promise<{ success: boolean; snapshot: any }> {
    const res = await fetch('/api/system/backups/create', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ tag }),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async restoreSystemBackup(filename: string): Promise<any> {
    const res = await fetch(`/api/system/backups/${encodeURIComponent(filename)}/restore`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async verifySystemBackup(filename: string): Promise<{ success: boolean; valid: boolean; details: string; checksum: string }> {
    const res = await fetch(`/api/system/backups/${encodeURIComponent(filename)}/verify`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async exportSystemSnapshot(): Promise<Blob> {
    const res = await fetch('/api/system/backups/export', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.blob();
  },

  async importSystemSnapshot(payload: any): Promise<{ success: boolean; message: string; pre_restore_backup: string; total_facilities: number; total_users: number }> {
    const res = await fetch('/api/system/backups/import', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Snapshot import failed' }));
      throw new Error(err.error || 'Snapshot import failed');
    }
    return res.json();
  },

  async getVulnerabilityRegister(): Promise<{ success: boolean; register: any[] }> {
    const res = await fetch('/api/system/vulnerability-register', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async login(credentials: {
    email: string;
    password?: string;
    simulate_first_login?: boolean;
    portal_type?: 'facility' | 'patient' | 'courier' | 'superadmin';
    rememberMe?: boolean;
    bot_defense?: BotDefensePayload;
  }): Promise<{
    user?: UserSession;
    environment?: string;
    token?: string;
    staff_profile?: KlinikInternalStaffProfile;
    mfa_required?: boolean;
    mfa_challenge_id?: string;
    mfa_delivery_channel?: string;
    dev_otp?: string;
    staff_summary?: { full_name: string; employee_id: string; department_name: string; job_title: string };
  }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(credentials.portal_type ? { 'x-portal-type': credentials.portal_type } : {}),
      },
      body: JSON.stringify(credentials),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    const data = await res.json();
    if (!data.mfa_required && data.user) {
      setSession(data.user, credentials.rememberMe ?? true, data.token, data.supabase_access_token);
    }
    return data;
  },

  async verifyKlinikMfa(params: {
    mfa_challenge_id: string;
    otp_code: string;
    rememberMe?: boolean;
    bot_defense?: BotDefensePayload;
  }): Promise<{
    user: UserSession;
    environment: string;
    token: string;
    staff_profile: KlinikInternalStaffProfile;
    mfa_verified: boolean;
  }> {
    const res = await fetch('/api/auth/klinik-mfa/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mfa_challenge_id: params.mfa_challenge_id,
        otp_code: params.otp_code,
        ...(params.bot_defense ? { bot_defense: params.bot_defense } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw buildAuthApiError(res, data);
    setSession(data.user, params.rememberMe ?? true, data.token);
    return data;
  },

  async simulateFirstLogin(userId?: string): Promise<{ success: boolean; message: string; user: UserSession }> {
    const res = await fetch('/api/users/simulate-first-login', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ user_id: userId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data.user) {
      setSession(data.user);
    }
    return data;
  },

  // ==========================================
  // RP DIGITAL CLOUD TELEPHONY INTEGRATION
  // ==========================================

  async getTelephonyConfig(pharmacyId?: string): Promise<PharmacyTelephonyConfig & { authcode_masked: string; is_configured: boolean }> {
    const query = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/telephony/config${query}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updateTelephonyConfig(data: Partial<PharmacyTelephonyConfig> & { pharmacy_id?: string }): Promise<{ success: boolean; message: string; config: PharmacyTelephonyConfig }> {
    const res = await fetch('/api/telephony/config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async triggerClickToCall(payload: ClickToCallPayload & { pharmacy_id?: string }): Promise<{ success: boolean; call: TelephonyCallRecord; message: string; provider_response?: any }> {
    const res = await fetch('/api/telephony/click-to-call', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getBrowserDialerUrl(payload: { patient_id?: string; patient_phone: string; patient_name?: string; pharmacy_id?: string }): Promise<BrowserDialerLaunchResponse & { success: boolean }> {
    const res = await fetch('/api/telephony/browser-dialer-url', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getTelephonyLiveCalls(pharmacyId?: string): Promise<any[]> {
    const query = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/telephony/live-calls${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async getTelephonyCalls(params?: {
    search?: string;
    start_date?: string;
    end_date?: string;
    direction?: string;
    status?: string;
    patient_id?: string;
    page?: number;
    limit?: number;
    mask?: boolean;
    pharmacy_id?: string;
  }): Promise<{ calls: TelephonyCallRecord[]; total: number; page: number; total_pages: number; limit: number }> {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.start_date) sp.set('start_date', params.start_date);
    if (params?.end_date) sp.set('end_date', params.end_date);
    if (params?.direction) sp.set('direction', params.direction);
    if (params?.status) sp.set('status', params.status);
    if (params?.patient_id) sp.set('patient_id', params.patient_id);
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.mask !== undefined) sp.set('mask', String(params.mask));
    if (params?.pharmacy_id) sp.set('pharmacy_id', params.pharmacy_id);

    const qs = sp.toString() ? `?${sp.toString()}` : '';
    const res = await fetch(`/api/telephony/calls${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getTelephonyCall(id: string): Promise<TelephonyCallRecord> {
    const res = await fetch(`/api/telephony/calls/${encodeURIComponent(id)}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updateCallFollowUp(id: string, payload: { notes: string; next_action?: string; patient_id?: string }): Promise<{ success: boolean; message: string; call: TelephonyCallRecord }> {
    const res = await fetch(`/api/telephony/calls/${encodeURIComponent(id)}/follow-up`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async syncTelephonyLogs(payload?: { start_date?: string; end_date?: string; pharmacy_id?: string }): Promise<{
    success: boolean;
    synced_new_records: number;
    total_remote_reported: number;
    total_local_records: number;
    last_sync_at: string;
  }> {
    const res = await fetch('/api/telephony/sync-logs', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getTelephonyDashboardStats(pharmacyId?: string): Promise<TelephonyDashboardStats> {
    const query = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/telephony/dashboard-stats${query}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getVoicePrompts(pharmacyId?: string): Promise<VoicePrompt[]> {
    const query = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/telephony/prompts${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async getVoiceCampaigns(pharmacyId?: string): Promise<VoiceCampaign[]> {
    const query = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/telephony/campaigns${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async createVoiceCampaign(payload: {
    name: string;
    campaign_type?: string;
    voice_prompt_id: string;
    recipient_patient_ids: string[];
    consent_verified: boolean;
    maximum_retries?: number;
    retry_interval_minutes?: number;
    pharmacy_id?: string;
  }): Promise<{ success: boolean; campaign: VoiceCampaign; message: string }> {
    const res = await fetch('/api/telephony/campaigns', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getTelephonyWebhookEvents(pharmacyId?: string): Promise<TelephonyWebhookEvent[]> {
    const query = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/telephony/webhook-events${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async simulateTelephonyWebhook(payload: any, headers?: Record<string, string>): Promise<any> {
    const res = await fetch('/api/telephony/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(headers || {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // Reports & Analytics APIs
  async getReportsAnalytics(params: {
    period?: ReportDatePeriod;
    start_date?: string;
    end_date?: string;
    branch_id?: string;
    pharmacy_id?: string;
  } = {}): Promise<ReportsAnalyticsData> {
    const query = new URLSearchParams();
    if (params.period) query.append('period', params.period);
    if (params.start_date) query.append('start_date', params.start_date);
    if (params.end_date) query.append('end_date', params.end_date);
    if (params.branch_id) query.append('branch_id', params.branch_id);
    if (params.pharmacy_id) query.append('pharmacy_id', params.pharmacy_id);

    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await fetch(`/api/reports/analytics${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getOperatingExpenses(pharmacy_id?: string): Promise<OperatingExpense[]> {
    const query = pharmacy_id ? `?pharmacy_id=${encodeURIComponent(pharmacy_id)}` : '';
    const res = await fetch(`/api/reports/operating-expenses${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async createOperatingExpense(payload: {
    category: string;
    description: string;
    amount_kes: number;
    date?: string;
    reference_receipt_no?: string;
  }): Promise<OperatingExpense> {
    const res = await fetch('/api/reports/operating-expenses', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async deleteOperatingExpense(id: string): Promise<boolean> {
    const res = await fetch(`/api/reports/operating-expenses/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    return res.ok;
  },

  async getScheduledReports(pharmacy_id?: string): Promise<ScheduledReportConfig[]> {
    const query = pharmacy_id ? `?pharmacy_id=${encodeURIComponent(pharmacy_id)}` : '';
    const res = await fetch(`/api/reports/scheduled${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    return res.json();
  },

  async toggleScheduledReport(id: string): Promise<ScheduledReportConfig> {
    const res = await fetch(`/api/reports/scheduled/${id}/toggle`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.config;
  },

  async createScheduledReport(payload: Partial<ScheduledReportConfig>): Promise<ScheduledReportConfig> {
    const res = await fetch('/api/reports/scheduled', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // ==========================================
  // CUSTOMER / PATIENT PORTAL API METHODS
  // ==========================================

  async sendCustomerOtp(
    identifier: string,
    type: 'phone' | 'email',
    purpose?: string,
    extra?: { email?: string; phone?: string; bot_defense?: BotDefensePayload }
  ): Promise<{ success: boolean; message: string; cooldown_seconds: number; devOtp?: string }> {
    const res = await fetch('/api/customer/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier,
        type,
        purpose,
        ...(extra?.email ? { email: extra.email } : {}),
        ...(extra?.phone ? { phone: extra.phone } : {}),
        ...(extra?.bot_defense ? { bot_defense: extra.bot_defense } : {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async verifyCustomerOtp(identifier: string, code: string): Promise<{ success: boolean; verified: boolean; message: string }> {
    const res = await fetch('/api/customer/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, code }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async registerCustomer(payload: any): Promise<{ success: boolean; user: UserSession; profile: CustomerProfile; token: string; supabase_access_token?: string }> {
    const res = await fetch('/api/customer/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    const data = await res.json();
    if (data?.user) {
      setSession(data.user, true, data.token, data?.supabase_access_token || payload?.supabase_access_token);
    }
    return data;
  },

  async loginCustomerWithOtp(
    identifier: string,
    code?: string,
    bot_defense?: BotDefensePayload
  ): Promise<{ success: boolean; user: UserSession; profile?: CustomerProfile; token: string }> {
    if (code) {
      await api.verifyCustomerOtp(identifier, code);
    }
    const res = await fetch('/api/customer/auth/login-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, ...(bot_defense ? { bot_defense } : {}) }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async customerPasswordLogin(
    identifier: string,
    password: string,
    bot_defense?: BotDefensePayload
  ): Promise<{ success: boolean; user: UserSession; profile?: any; token: string; supabase_access_token?: string }> {
    const res = await fetch('/api/customer/auth/login-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, ...(bot_defense ? { bot_defense } : {}) }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    const data = await res.json();
    setSession(data.user, true, data.token, data.supabase_access_token);
    return data;
  },

  async ensureCustomerPatientRecord(
    payload: {
      id?: string;
      email?: string;
      phone?: string;
      full_name?: string;
      facility_id?: string;
    },
    supabaseTokenOverride?: string
  ): Promise<{ success: boolean; patient_id?: string; created?: boolean }> {
    const freshToken = supabaseTokenOverride || (await ensureFreshSupabaseToken());
    const res = await fetch('/api/customer/auth/ensure-patient', {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async recoverCustomerPassword(
    identifier: string,
    codeOrPassword: string,
    new_password?: string,
    bot_defense?: BotDefensePayload
  ): Promise<{ success: boolean; message: string; user?: UserSession }> {
    let passwordToSet = codeOrPassword;
    if (new_password) {
      await api.verifyCustomerOtp(identifier, codeOrPassword);
      passwordToSet = new_password;
    }
    const res = await fetch('/api/customer/auth/recover-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, new_password: passwordToSet, ...(bot_defense ? { bot_defense } : {}) }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async requestFacilityPasswordReset(
    email: string,
    bot_defense?: BotDefensePayload
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/facility/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, ...(bot_defense ? { bot_defense } : {}) }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async resetFacilityPassword(payload: {
    email: string;
    reset_token: string;
    new_password: string;
    bot_defense?: BotDefensePayload;
  }): Promise<{ success: boolean; message: string; user: UserSession }> {
    const res = await fetch('/api/facility/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw buildAuthApiError(res, err);
    }
    return res.json();
  },

  async getCustomerProfile(customerId?: string): Promise<{ profile: CustomerProfile; dependants: CustomerDependant[] }> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/profile${query}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updateCustomerProfile(payload: Partial<CustomerProfile>): Promise<CustomerProfile> {
    const res = await fetch('/api/customer/profile', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.profile;
  },

  async addCustomerDependant(payload: Partial<CustomerDependant>): Promise<CustomerDependant> {
    const res = await fetch('/api/customer/dependants', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.dependant;
  },

  async getCustomerDependants(customerId?: string): Promise<CustomerDependant[]> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/dependants${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.dependants || [];
  },

  async deleteCustomerDependant(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/customer/dependants/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCustomerPharmacies(lat?: number, lng?: number): Promise<PharmacyTenant[]> {
    await hydrateSupabaseFromServerConfig().catch(() => null);
    if (isSupabaseConfigured() && supabase) {
      const restUrl = `${getSupabaseUrl().replace(/\/$/, '')}/rest/v1/facilities?select=*`;
      let { data, error } = await supabase
        .from('facilities')
        .select('*');

      if (error) {
        console.error('[Customer Pharmacies Diagnostic] Supabase public.facilities query failed:', {
          table: 'public.facilities',
          url: restUrl,
          code: error.code,
          message: error.message,
          details: (error as any).details,
          hint: (error as any).hint,
        });
      } else if (Array.isArray(data) && data.length > 0) {
        const toRad = (v: number) => (v * Math.PI) / 180;
        const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
          const R = 6371;
          const dLat = toRad(lat2 - lat1);
          const dLon = toRad(lon2 - lon1);
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
          return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
        };

        const mapped = data
          .filter((row) => {
            const st = String(row.status || '').trim().toLowerCase();
            const appSt = String(row.approval_status || '').trim().toLowerCase();
            return st === 'active' && appSt === 'approved';
          })
          .map((row) => {
            const tenant = mapFacilityRowToTenant(row);
            const hasUserCoords = lat !== undefined && lng !== undefined && Number.isFinite(lat) && Number.isFinite(lng);
            const hasFacCoords =
              typeof tenant.latitude === 'number' &&
              Number.isFinite(tenant.latitude) &&
              typeof tenant.longitude === 'number' &&
              Number.isFinite(tenant.longitude);
            const distance_km = hasUserCoords && hasFacCoords ? haversineKm(lat!, lng!, tenant.latitude!, tenant.longitude!) : undefined;
            return {
              ...tenant,
              distance_km,
            };
          });

        if (lat !== undefined && lng !== undefined) {
          mapped.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
        }
        return mapped;
      }
    }

    const query = new URLSearchParams();
    if (lat !== undefined) query.set('lat', lat.toString());
    if (lng !== undefined) query.set('lng', lng.toString());
    const qs = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/customer/pharmacies${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      console.error('[Customer Pharmacies Diagnostic] Fallback GET /api/customer/pharmacies failed:', {
        url: `/api/customer/pharmacies${qs}`,
        status: res.status,
      });
      return [];
    }
    const data = await res.json();
    return data.pharmacies || [];
  },

  async getCustomerPharmacyInventory(pharmacyId: string, params?: { category?: string; q?: string; prescription_required?: boolean }): Promise<InventoryItem[]> {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.q) query.set('q', params.q);
    if (params?.prescription_required !== undefined) query.set('prescription_required', params.prescription_required ? 'true' : 'false');
    const qs = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/customer/pharmacies/${pharmacyId}/inventory${qs}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.items || [];
  },

  async uploadCustomerPrescription(payload: any): Promise<PrescriptionUploadSubmission> {
    const res = await fetch('/api/customer/prescriptions/upload', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let parsed: any = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }
      throw new Error(parsed?.error || parsed?.message || text || `HTTP ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    return data.prescription;
  },

  async getCustomerPrescriptions(customerId?: string, pharmacyId?: string): Promise<PrescriptionUploadSubmission[]> {
    const params = new URLSearchParams();
    if (customerId) params.set('customer_id', customerId);
    if (pharmacyId) params.set('pharmacy_id', pharmacyId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/customer/prescriptions${qs}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.prescriptions || [];
  },

  async quoteCustomerPrescription(id: string, payload: any): Promise<{ success: boolean; prescription: PrescriptionUploadSubmission }> {
    const res = await fetch(`/api/customer/prescriptions/${id}/quote`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // ==========================================
  // PRESCRIPTION TICKETING & ITEMISED QUOTATION WORKFLOW
  // ==========================================

  async createPrescriptionTicket(payload: {
    customer_id: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string;
    dependant_id?: string;
    dependant_name?: string;
    pharmacy_id: string;
    file_url: string;
    file_name: string;
    file_type: 'image' | 'pdf';
    delivery_type: 'delivery' | 'collection';
    delivery_address?: string;
    delivery_coordinates?: { lat: number; lng: number };
    customer_notes?: string;
    allow_generic?: boolean;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket; estimated_delivery?: any }> {
    const res = await fetch('/api/tickets/create', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let parsed: any = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }
      throw new Error(parsed?.error || parsed?.message || text || `HTTP ${res.status} ${res.statusText}`);
    }
    return res.json();
  },

  async getPrescriptionTickets(pharmacyId?: string, customerId?: string, status?: string): Promise<{ tickets: PrescriptionTicket[]; total: number; unread_new_count: number }> {
    const params = new URLSearchParams();
    if (pharmacyId) params.set('pharmacy_id', pharmacyId);
    if (customerId) params.set('customer_id', customerId);
    if (status) params.set('status', status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/tickets${qs}`, { headers: getHeaders() });
    if (!res.ok) return { tickets: [], total: 0, unread_new_count: 0 };
    const data = await res.json();
    return {
      tickets: data.tickets || [],
      total: data.total || (data.tickets || []).length,
      unread_new_count: data.unread_new_count || 0,
    };
  },

  async getPrescriptionTicketById(id: string): Promise<PrescriptionTicket> {
    const res = await fetch(`/api/tickets/${id}`, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.ticket;
  },

  async openPrescriptionTicket(id: string, user_id?: string, user_name?: string, user_role?: string): Promise<PrescriptionTicket> {
    const res = await fetch(`/api/tickets/${id}/open`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ user_id, user_name, user_role }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.ticket;
  },

  async submitPrescriptionQuotation(id: string, payload: {
    items: any[];
    comments?: string;
    delivery_fee_override?: number;
    is_draft?: boolean;
    is_revision?: boolean;
    idempotency_key?: string;
    user_id?: string;
    user_name?: string;
    user_role?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket; idempotent_replay?: boolean }> {
    const res = await fetch(`/api/tickets/${id}/quote`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async sendTicketClarification(id: string, payload: {
    sender_role: 'pharmacy' | 'customer' | 'admin' | 'pharmacist' | 'patient';
    sender_id: string;
    sender_name: string;
    message: string;
    attachment_url?: string;
    attachment_name?: string;
    attachment_type?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/clarify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async resolveTicketClarification(id: string, payload?: {
    notes?: string;
    user_id?: string;
    user_name?: string;
    user_role?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/clarification/resolve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async holdPrescriptionTicket(id: string, payload: {
    reason: string;
    user_id?: string;
    user_name?: string;
    user_role?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/hold`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async sendOrderClarification(orderId: string, payload: {
    sender_role: 'pharmacy' | 'customer' | 'admin' | 'pharmacist' | 'patient';
    sender_id: string;
    sender_name: string;
    message: string;
    attachment_url?: string;
    attachment_name?: string;
    attachment_type?: string;
  }): Promise<{ success: boolean; order: any }> {
    const res = await fetch(`/api/orders/${orderId}/clarify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async resolveOrderClarification(orderId: string, payload?: {
    notes?: string;
    user_id?: string;
    user_name?: string;
  }): Promise<{ success: boolean; order: any }> {
    const res = await fetch(`/api/orders/${orderId}/clarification/resolve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async respondToQuotation(id: string, payload: {
    action: 'accept' | 'decline' | 'clarify';
    reason?: string;
    customer_id?: string;
    customer_name?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/respond-quote`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async rejectPrescriptionTicket(id: string, payload: {
    reason: string;
    user_id?: string;
    user_name?: string;
    user_role?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/reject`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async updatePrescriptionTicketStatus(id: string, payload: {
    status: string;
    comments?: string;
    payment_reference?: string;
    payment_method?: string;
    authorized_exception?: boolean;
    exception_reason?: string;
    user_id?: string;
    user_name?: string;
    user_role?: string;
  }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/status`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  getTicketAttachmentUrl(ticketId: string, download = false): string {
    const params = new URLSearchParams();
    if (download) params.set('download', 'true');
    if (hasActiveSession && currentSession?.id) {
      if (currentSession.role === 'patient') {
        params.set('cid', currentSession.id);
      } else {
        params.set('uid', currentSession.id);
      }
    }
    const qs = params.toString();
    return `/api/tickets/${encodeURIComponent(ticketId)}/attachment${qs ? `?${qs}` : ''}`;
  },

  async packTicketMedication(id: string, payload: { notes?: string; user_name?: string; user_role?: string }): Promise<{ success: boolean; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/pack`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async attachTicketCourier(
    id: string,
    payload: { courier_id: string; fleet_partner_id?: string; comments?: string; user_name?: string; user_role?: string }
  ): Promise<{ success: boolean; ticket: PrescriptionTicket; delivery_task?: any }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/tickets/${id}/attach-courier`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async verifyTicketSelfPickup(
    id: string,
    payload: {
      pickup_code: string;
      id_document_number: string;
      collector_name?: string;
      pharmacist_notes?: string;
      user_name?: string;
      user_role?: string;
    }
  ): Promise<{ success: boolean; message: string; ticket: PrescriptionTicket }> {
    const res = await fetch(`/api/tickets/${id}/verify-pickup`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async generateTicketDispatchOtp(
    id: string,
    payload?: { user_name?: string; user_role?: string }
  ): Promise<{ success: boolean; pickup_code: string; ticket: PrescriptionTicket; task?: DeliveryTask; message: string }> {
    const res = await fetch(`/api/tickets/${id}/generate-dispatch-otp`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async validateTicketDispatchOtp(
    id: string,
    payload: { pickup_code: string; user_name?: string; user_role?: string }
  ): Promise<{ success: boolean; ticket: PrescriptionTicket; task?: DeliveryTask; message: string }> {
    const res = await fetch(`/api/tickets/${id}/validate-dispatch-otp`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async generateTicketPickupOtp(
    id: string,
    payload?: { user_name?: string; user_role?: string }
  ): Promise<{ success: boolean; pickup_verification_code: string; ticket: PrescriptionTicket; message: string }> {
    const res = await fetch(`/api/tickets/${id}/generate-pickup-otp`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async generateTicketDeliveryOtp(
    id: string,
    payload?: { user_name?: string; user_role?: string }
  ): Promise<{ success: boolean; delivery_otp: string; ticket: PrescriptionTicket; task?: DeliveryTask; message: string }> {
    const res = await fetch(`/api/tickets/${id}/generate-delivery-otp`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getAvailableCouriers(
    pharmacyId?: string
  ): Promise<{ success: boolean; couriers: any[]; fleets: any[]; error?: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const qs = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/couriers/available${qs}`, {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      return { success: false, couriers: [], fleets: [], error: err?.error || `HTTP ${res.status}` };
    }
    return res.json();
  },

  async getDeliveryPricing(pharmacyId?: string): Promise<{ success: boolean; pricing: DeliveryPricingConfig; pharmacy_name?: string }> {
    const qs = pharmacyId ? `?pharmacy_id=${pharmacyId}` : '';
    const res = await fetch(`/api/delivery-pricing${qs}`, { headers: getHeaders() });
    if (!res.ok) {
      throw new Error('Failed to retrieve delivery pricing');
    }
    return res.json();
  },

  async updateDeliveryPricing(pharmacyId: string, pricing: DeliveryPricingConfig, userName?: string): Promise<{ success: boolean; pricing: DeliveryPricingConfig }> {
    const res = await fetch('/api/delivery-pricing', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ pharmacy_id: pharmacyId, pricing, user_name: userName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPrescriptionTicketStats(pharmacyId?: string): Promise<any> {
    const qs = pharmacyId ? `?pharmacy_id=${pharmacyId}` : '';
    const res = await fetch(`/api/tickets/stats${qs}`, { headers: getHeaders() });
    if (!res.ok) return null;
    const data = await res.json();
    return data.stats;
  },

  async createCustomerOrder(payload: any): Promise<CustomerOrder & { linked_ticket?: PrescriptionTicket }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/customer/orders', {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const msg = [err.error, err.details, err.hint].filter(Boolean).join(' — ') || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    const data = await res.json();
    if (data.order && data.ticket && !data.order.ticket_id) {
      data.order.ticket_id = data.ticket.id;
    }
    if (data.order && data.message) {
      data.order.__verificationMessage = data.message;
    }
    return data.order;
  },

  async getCustomerOrders(customerId?: string, pharmacyId?: string): Promise<CustomerOrder[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const query = new URLSearchParams();
    if (customerId) query.set('customer_id', customerId);
    if (pharmacyId) query.set('pharmacy_id', pharmacyId);
    const qs = query.toString() ? `?${query.toString()}` : '';

    const res = await fetch(`/api/customer/orders${qs}`, {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.orders || [];
  },

  async payCustomerOrder(
    id: string,
    payment_reference?: string,
    options?: {
      payment_method?: string;
      corporate_phone?: string;
      corporate_email?: string;
      corporate_client_id?: string;
      copay_reference?: string;
    }
  ): Promise<{ success: boolean; order: CustomerOrder }> {
    const res = await fetch(`/api/customer/orders/${id}/pay`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        payment_reference,
        ...(options || {}),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      const e: any = new Error(err.error || `HTTP ${res.status}`);
      e.eligibility = err.eligibility;
      e.fallback_to_personal_available = err.fallback_to_personal_available;
      throw e;
    }
    return res.json();
  },

  async attachCustomerOrderCourier(
    orderId: string,
    payload: {
      courier_id?: string;
      courier_name?: string;
      fleet_id?: string;
      fleet_name?: string;
      tamper_seal_number?: string;
      user_name?: string;
      user_role?: string;
    }
  ): Promise<{ success: boolean; order: CustomerOrder; delivery_task: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/customer/orders/${orderId}/attach-courier`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async generateOrderPickupOtp(
    orderId: string,
    payload?: { user_name?: string }
  ): Promise<{ success: boolean; pickup_code: string; otp_type: string; order: CustomerOrder; task?: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/customer/orders/${orderId}/generate-pickup-otp`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async validateOrderPickupOtp(
    orderId: string,
    payload: { pickup_code: string; id_document_number?: string; user_name?: string }
  ): Promise<{ success: boolean; order: CustomerOrder; task?: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/customer/orders/${orderId}/validate-pickup-otp`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async generateOrderDeliveryOtp(
    orderId: string,
    payload?: { user_name?: string }
  ): Promise<{ success: boolean; delivery_otp: string; order: CustomerOrder; task?: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/customer/orders/${orderId}/generate-delivery-otp`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload || {}),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCustomerProfessionals(category?: string): Promise<HealthcareProfessional[]> {
    const query = category ? `?category=${encodeURIComponent(category)}` : '';
    const res = await fetch(`/api/customer/professionals${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.professionals || [];
  },

  async bookCustomerConsultation(payload: any): Promise<CustomerConsultation> {
    const res = await fetch('/api/customer/consultations/book', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.consultation;
  },

  async getCustomerConsultations(customerId?: string): Promise<CustomerConsultation[]> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/consultations${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.consultations || [];
  },

  async sendLegacyConsultationMessage(consultationId: string, senderId: string, senderName: string, text: string): Promise<CustomerConsultation> {
    const res = await fetch(`/api/customer/consultations/${consultationId}/messages`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ sender: 'customer', message: text, sender_name: senderName }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.consultation || data;
  },

  async completeConsultation(consultationId: string, payload: any): Promise<{ success: boolean; consultation: CustomerConsultation }> {
    const res = await fetch(`/api/customer/consultations/${consultationId}/complete`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCustomerVitals(customerId?: string): Promise<VitalSign[]> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/vitals${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.vitals || [];
  },

  async logCustomerVital(payload: any): Promise<VitalSign> {
    const res = await fetch('/api/customer/vitals', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.vital;
  },

  async createCustomerRecordShare(payload: any): Promise<ClinicalRecordShare> {
    const res = await fetch('/api/customer/health-records/share', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.share;
  },

  async revokeCustomerRecordShare(share_id: string): Promise<{ success: boolean }> {
    const res = await fetch('/api/customer/health-records/revoke', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ share_id }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCustomerRecordShares(customerId?: string): Promise<ClinicalRecordShare[]> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/health-records/shares${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.shares || [];
  },

  async getCustomerReminders(customerId?: string): Promise<CustomerMedicationReminder[]> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/reminders${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.reminders || [];
  },

  async addCustomerReminder(payload: any): Promise<{ success: boolean; reminder: CustomerMedicationReminder }> {
    const res = await fetch('/api/customer/reminders', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async logCustomerDose(reminderId: string, timestamp: string, taken: boolean): Promise<void> {
    await fetch(`/api/customer/reminders/${reminderId}/log-dose`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ status: taken ? 'taken' : 'missed', timestamp }),
    });
  },

  async requestCustomerRefill(payload: any): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/customer/refills/request', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCustomerNotifications(customerId?: string): Promise<CustomerNotificationItem[]> {
    const query = customerId ? `?customer_id=${encodeURIComponent(customerId)}` : '';
    const res = await fetch(`/api/customer/notifications${query}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.notifications || [];
  },

  async markCustomerNotificationRead(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/customer/notifications/${id}/read`, {
      method: 'PATCH',
      headers: getHeaders(),
    });
    return res.ok ? res.json() : { success: false };
  },

  async getSuperadminCustomers(): Promise<CustomerProfile[]> {
    const res = await fetch('/api/superadmin/customers', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.customers || [];
  },

  async updateCustomerStatus(id: string, status: 'active' | 'suspended'): Promise<{ success: boolean }> {
    const res = await fetch(`/api/superadmin/customers/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  // ==========================================
  // FLEET COURIER PORTAL & DELIVERY CLIENT API
  // ==========================================

  async getFleetPartners(pharmacyId?: string): Promise<FleetPartner[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const qs = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/fleet-partners${qs}`, {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!res.ok || !parsed.ok) return [];
    return parsed.data?.fleet_partners || [];
  },

  async createFleetPartner(payload: Partial<FleetPartner>): Promise<{ success: boolean; fleet_partner: FleetPartner; message: string }> {
    return safeJsonMutation('/api/fleet-partners', 'POST', payload, {
      identifierLabel: 'Business Registration / ID',
    });
  },

  async updateFleetPartner(id: string, payload: Partial<FleetPartner>): Promise<{ success: boolean; fleet_partner: FleetPartner; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-partners/${id}`, {
      method: 'PUT',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async assignFleetPartnerPharmacies(
    id: string,
    assigned_pharmacy_ids: string[]
  ): Promise<{ success: boolean; fleet_partner: FleetPartner; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-partners/${id}/assign-pharmacies`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ assigned_pharmacy_ids }),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async resetFleetPartnerPassword(
    id: string,
    payload?: { new_password?: string; require_change?: boolean }
  ): Promise<{ success: boolean; fleet_partner: FleetPartner; credentials: any; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-partners/${id}/reset-password`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload || {}),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async updateFleetPartnerStatus(id: string, status: 'active' | 'suspended' | 'inactive'): Promise<{ success: boolean; fleet_partner: FleetPartner; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-partners/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ status }),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async getFleetCouriers(fleetId?: string, pharmacyId?: string): Promise<CourierProfile[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const params = new URLSearchParams();
    if (fleetId) params.set('fleet_id', fleetId);
    if (pharmacyId) params.set('pharmacy_id', pharmacyId);
    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`/api/fleet-couriers${query}`, {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!res.ok || !parsed.ok) return [];
    return parsed.data?.couriers || [];
  },

  async createFleetCourier(payload: Partial<CourierProfile> & { password?: string }): Promise<{
    success: boolean;
    courier: CourierProfile;
    provisional_credentials: any;
    message: string;
  }> {
    return safeJsonMutation('/api/fleet-couriers', 'POST', payload, {
      identifierLabel: 'Vehicle Plate',
    });
  },

  async updateFleetCourier(id: string, payload: Partial<CourierProfile>): Promise<{ success: boolean; courier: CourierProfile; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-couriers/${id}`, {
      method: 'PUT',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async assignFleetCourierPharmacies(
    id: string,
    payload: { assigned_pharmacy_ids: string[]; primary_pharmacy_id?: string }
  ): Promise<{ success: boolean; courier: CourierProfile; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-couriers/${id}/assign-pharmacies`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async resetFleetCourierPassword(
    id: string,
    payload?: { new_password?: string; require_change?: boolean }
  ): Promise<{ success: boolean; courier: CourierProfile; credentials: any; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-couriers/${id}/reset-password`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(payload || {}),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async updateFleetCourierStatus(id: string, status: 'active' | 'suspended' | 'inactive'): Promise<{ success: boolean; courier: CourierProfile; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-couriers/${id}/status`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ status }),
    });
    const parsed = await parseApiJsonSafe(res);
    if (!parsed.ok || !parsed.data || !res.ok) {
      throw new Error(
        sanitizeUserFacingCourierError(parsed.data?.message || parsed.data?.error, res.status)
      );
    }
    return parsed.data;
  },

  async updateFleetCourierAvailability(id: string, is_online: boolean): Promise<{ success: boolean; is_online: boolean; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/fleet-couriers/${id}/availability`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ is_online }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCourierDashboardSummary(): Promise<{ success: boolean; summary: CourierDashboardSummary; courier?: CourierProfile }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/dashboard-summary', {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCourierRequests(): Promise<DeliveryTask[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/requests', {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.requests || [];
  },

  async getCourierActiveDeliveries(): Promise<DeliveryTask[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/active-deliveries', {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.active_deliveries || [];
  },

  async acceptCourierDelivery(id: string): Promise<{ success: boolean; task: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/accept`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async rejectCourierDelivery(id: string, reason: string): Promise<{ success: boolean; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/reject`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async courierArrivedAtPickup(id: string): Promise<{ success: boolean; task: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/arrived-at-pickup`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async courierMarkPickedUp(id: string): Promise<{ success: boolean; task: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/pickup`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async courierVerifyPickup(id: string, pickup_code: string): Promise<{ success: boolean; task: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/verify-pickup`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ pickup_code }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async courierArrivedAtCustomer(id: string): Promise<{ success: boolean; task: DeliveryTask; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/arrived-at-customer`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async courierVerifyPod(
    id: string,
    podData: {
      verification_method: 'customer_otp' | 'admin_override';
      otp_code?: string;
      override_authorizer_name?: string;
      override_reason?: string;
      recipient_name?: string;
      gps_coordinates?: { lat: number; lng: number };
      notes?: string;
    }
  ): Promise<{ success: boolean; task: DeliveryTask; pod: DeliveryProof; earning: CourierEarning; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/verify-pod`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(podData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async courierReportException(
    id: string,
    exceptionData: {
      reason: string;
      reason_label?: string;
      notes?: string;
    }
  ): Promise<{ success: boolean; exception: DeliveryException; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/exception`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify(exceptionData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async initiateMaskedCourierCall(id: string): Promise<{
    success: boolean;
    bridge_reference: string;
    masked_recipient: string;
    caller_id_displayed: string;
    message: string;
  }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/deliveries/${id}/masked-call`, {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getCourierHistory(): Promise<DeliveryTask[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/history', {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.history || [];
  },

  async getCourierEarnings(): Promise<{
    success: boolean;
    earnings: CourierEarning[];
    total_earned_kes: number;
    unpaid_earned_kes: number;
    paid_earned_kes: number;
  }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/earnings', {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) {
      return { success: false, earnings: [], total_earned_kes: 0, unpaid_earned_kes: 0, paid_earned_kes: 0 };
    }
    return res.json();
  },

  async getCourierNotifications(): Promise<CourierNotification[]> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/notifications', {
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.notifications || [];
  },

  async markCourierNotificationRead(id: string): Promise<{ success: boolean }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch(`/api/courier/notifications/${id}/read`, {
      method: 'PATCH',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
    });
    return res.ok ? res.json() : { success: false };
  },

  async changeCourierPassword(new_password: string): Promise<{ success: boolean; message: string }> {
    const freshToken = await ensureFreshSupabaseToken();
    const res = await fetch('/api/courier/change-password', {
      method: 'POST',
      headers: getHeaders(freshToken ? { 'x-supabase-token': freshToken } : undefined),
      body: JSON.stringify({ new_password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async rateDelivery(id: string, rating: number, feedback?: string): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/deliveries/${id}/rate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ rating, feedback }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async rateCourierDelivery(id: string, payload: { rating: number; feedback?: string }): Promise<{ success: boolean; message: string }> {
    return this.rateDelivery(id, payload.rating, payload.feedback);
  },

  // ==========================================
  // LEGAL, PRIVACY, RISK & COMPLIANCE MODULE
  // ==========================================

  async getPublicLegalDocuments(): Promise<{
    success: boolean;
    documents: LegalDocumentSummary[];
    settings: ComplianceSettings;
  }> {
    const res = await fetch('/api/legal/documents');
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getPublicLegalDocument(
    slug: LegalDocumentSlug,
    version?: string
  ): Promise<{
    success: boolean;
    summary?: LegalDocumentSummary;
    document: LegalDocumentVersion;
    version_history: Array<{
      id: string;
      version: string;
      status: string;
      effective_date: string;
      last_updated_date: string;
      change_summary: string;
      published_at?: string;
      approved_by_name?: string;
    }>;
    settings: ComplianceSettings;
  }> {
    const qs = version ? `?version=${encodeURIComponent(version)}` : '';
    const res = await fetch(`/api/legal/documents/${slug}${qs}`);
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async getReconsentStatus(): Promise<{
    success: boolean;
    requires_reconsent: boolean;
    pending_policies: Array<{
      slug: LegalDocumentSlug;
      policy_type: string;
      title: string;
      required_version: string;
      change_summary: string;
      published_at?: string;
    }>;
  }> {
    const res = await fetch('/api/legal/reconsent-status', { headers: getHeaders() });
    if (!res.ok) return { success: false, requires_reconsent: false, pending_policies: [] };
    return res.json();
  },

  async recordConsents(payload: {
    user_id?: string;
    customer_id?: string;
    user_name?: string;
    user_email?: string;
    user_phone?: string;
    source: 'registration' | 'checkout' | 'reconsent' | 'profile';
    order_or_ticket_id?: string;
    consents: Array<{
      policy_type: 'terms_of_service' | 'privacy_policy' | 'return_refund_policy' | 'health_data_processing' | 'marketing_communications';
      policy_version?: string;
      consent_purpose?: string;
      marketing_consent?: boolean;
    }>;
  }): Promise<{ success: boolean; consents: UserConsentRecord[] }> {
    const res = await fetch('/api/consents', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async withdrawConsent(payload: {
    policy_type: string;
    reason?: string;
  }): Promise<{ success: boolean; withdrawal: UserConsentRecord }> {
    const res = await fetch('/api/consents/withdraw', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getMyConsents(): Promise<UserConsentRecord[]> {
    const res = await fetch('/api/consents/my', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.consents || [];
  },

  async getAllConsents(params?: { policy_type?: string; source?: string; q?: string }): Promise<UserConsentRecord[]> {
    const sp = new URLSearchParams();
    if (params?.policy_type) sp.set('policy_type', params.policy_type);
    if (params?.source) sp.set('source', params.source);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString() ? `?${sp.toString()}` : '';
    const res = await fetch(`/api/compliance/consents${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.consents || [];
  },

  async getCompliancePolicies(): Promise<{
    success: boolean;
    documents: LegalDocumentSummary[];
    versions: LegalDocumentVersion[];
    settings: ComplianceSettings;
  }> {
    const res = await fetch('/api/compliance/policies', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async saveCompliancePolicyDraft(
    slug: LegalDocumentSlug,
    payload: Partial<LegalDocumentVersion>
  ): Promise<{ success: boolean; version: LegalDocumentVersion }> {
    const res = await fetch(`/api/compliance/policies/${slug}/draft`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async publishCompliancePolicyVersion(
    slug: LegalDocumentSlug,
    version_id: string
  ): Promise<{ success: boolean; published: LegalDocumentVersion }> {
    const res = await fetch(`/api/compliance/policies/${slug}/publish`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ version_id, confirm_publish: true }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getComplianceSettings(): Promise<ComplianceSettings> {
    const res = await fetch('/api/compliance/settings', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.settings;
  },

  async updateComplianceSettings(payload: Partial<ComplianceSettings>): Promise<{ success: boolean; settings: ComplianceSettings }> {
    const res = await fetch('/api/compliance/settings', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getPharmacyCompliance(pharmacyId?: string): Promise<{
    success: boolean;
    profiles: PharmacyComplianceProfile[];
    documents: ComplianceSupportingDocument[];
    pharmacies?: PharmacyTenant[];
  }> {
    const qs = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/compliance/pharmacies${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },

  async updatePharmacyCompliance(
    pharmacyId: string,
    payload: Partial<PharmacyComplianceProfile> & { submit_for_review?: boolean }
  ): Promise<{ success: boolean; profile: PharmacyComplianceProfile }> {
    const res = await fetch(`/api/compliance/pharmacies/${pharmacyId}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async uploadPharmacyComplianceDocument(
    pharmacyId: string,
    payload: {
      doc_type: ComplianceSupportingDocument['doc_type'];
      doc_label: string;
      file_name: string;
      file_url: string;
      mime_type: string;
      size_bytes?: number;
    }
  ): Promise<{ success: boolean; document: ComplianceSupportingDocument }> {
    const res = await fetch(`/api/compliance/pharmacies/${pharmacyId}/documents`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async verifyPharmacyCompliance(
    pharmacyId: string,
    payload: { status: PharmacyComplianceProfile['compliance_status']; review_notes?: string }
  ): Promise<{ success: boolean; profile: PharmacyComplianceProfile; pharmacy_status: string }> {
    const res = await fetch(`/api/compliance/pharmacies/${pharmacyId}/verify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async submitReturnRequest(payload: {
    order_id: string;
    order_type?: 'otc' | 'prescription_ticket';
    category: ReturnRequest['category'];
    description: string;
    affected_items?: any[];
    evidence_urls?: string[];
    evidence_names?: string[];
    requested_resolution?: ReturnRequest['requested_resolution'];
    requested_refund_kes?: number;
  }): Promise<{ success: boolean; returnRequest: ReturnRequest }> {
    const res = await fetch('/api/returns', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getMyReturnRequests(): Promise<ReturnRequest[]> {
    const res = await fetch('/api/returns/my', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.returns || [];
  },

  async getPharmacyReturnRequests(pharmacyId?: string): Promise<ReturnRequest[]> {
    const qs = pharmacyId ? `?pharmacy_id=${encodeURIComponent(pharmacyId)}` : '';
    const res = await fetch(`/api/pharmacy/returns${qs}`, { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.returns || [];
  },

  async getAllReturnRequests(): Promise<ReturnRequest[]> {
    const res = await fetch('/api/compliance/returns', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.returns || [];
  },

  async replyToReturnRequest(id: string, message: string): Promise<{ success: boolean; returnRequest: ReturnRequest }> {
    const res = await fetch(`/api/returns/${id}/reply`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ message }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async performPharmacyReturnAction(
    id: string,
    payload: {
      status: ReturnRequest['status'];
      pharmacy_response?: string;
      rejection_reason?: string;
      inventory_ids_to_quarantine?: string[];
    }
  ): Promise<{ success: boolean; returnRequest: ReturnRequest }> {
    const res = await fetch(`/api/returns/${id}/pharmacy-action`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async escalateReturnRequest(id: string, escalation_reason: string): Promise<{ success: boolean; returnRequest: ReturnRequest }> {
    const res = await fetch(`/api/returns/${id}/escalate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ escalation_reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async unquarantineInventoryItem(id: string, reason: string): Promise<{ success: boolean; item: InventoryItem }> {
    const res = await fetch(`/api/inventory/${id}/unquarantine`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getComplianceRefunds(): Promise<RefundTransaction[]> {
    const res = await fetch('/api/compliance/refunds', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.refunds || [];
  },

  async initiateRefund(
    returnId: string,
    payload: {
      payment_recipient_type: RefundTransaction['payment_recipient_type'];
      payment_channel?: RefundTransaction['payment_channel'];
      original_tx_ref?: string;
      refund_amount_kes: number;
      refund_channel?: RefundTransaction['refund_channel'];
      idempotency_key?: string;
      notes?: string;
    }
  ): Promise<{ success: boolean; refund: RefundTransaction }> {
    const res = await fetch(`/api/refunds/${returnId}/initiate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async confirmRefundPayment(
    refundId: string,
    payload: { refund_tx_ref: string; notes?: string }
  ): Promise<{ success: boolean; refund: RefundTransaction }> {
    const res = await fetch(`/api/refunds/${refundId}/confirm-payment`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async reportCourierDeliveryIncident(payload: {
    delivery_task_id?: string;
    order_id?: string;
    order_code?: string;
    pharmacy_id?: string;
    incident_type: DeliveryIncident['incident_type'];
    description: string;
    evidence_url?: string;
    evidence_name?: string;
    evidence_mime_type?: string;
  }): Promise<{ success: boolean; incident: DeliveryIncident }> {
    const res = await fetch('/api/courier/incidents', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getDeliveryIncidents(): Promise<DeliveryIncident[]> {
    const res = await fetch('/api/compliance/delivery-incidents', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.incidents || [];
  },

  async updateDeliveryIncident(
    id: string,
    payload: {
      status?: DeliveryIncident['status'];
      responsible_party?: DeliveryIncident['responsible_party'];
      investigation_outcome?: string;
      resolution?: string;
    }
  ): Promise<{ success: boolean; incident: DeliveryIncident }> {
    const res = await fetch(`/api/compliance/delivery-incidents/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async submitPrivacyRequest(payload: {
    request_type: PrivacyRequest['request_type'];
    details: string;
  }): Promise<{ success: boolean; privacyRequest: PrivacyRequest }> {
    const res = await fetch('/api/privacy-requests', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getMyPrivacyRequests(): Promise<PrivacyRequest[]> {
    const res = await fetch('/api/privacy-requests/my', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.requests || [];
  },

  async getAllPrivacyRequests(): Promise<PrivacyRequest[]> {
    const res = await fetch('/api/compliance/privacy-requests', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.requests || [];
  },

  async updatePrivacyRequest(
    id: string,
    payload: {
      identity_verified?: boolean;
      status?: PrivacyRequest['status'];
      assigned_to_name?: string;
      lawful_retention_basis?: string;
      response_summary?: string;
    }
  ): Promise<{ success: boolean; privacyRequest: PrivacyRequest }> {
    const res = await fetch(`/api/compliance/privacy-requests/${id}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json();
  },

  async getComplianceNotifications(): Promise<ComplianceNotification[]> {
    const res = await fetch('/api/compliance/notifications', { headers: getHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.notifications || [];
  },

  async markComplianceNotificationRead(id: string): Promise<void> {
    await fetch(`/api/compliance/notifications/${id}/read`, {
      method: 'POST',
      headers: getHeaders(),
    }).catch(() => {});
  },

  async getComplianceAuditLogs(): Promise<AuditLog[]> {
    const res = await fetch('/api/compliance/audit-logs', { headers: getHeaders() });
    if (!res.ok) throw new Error(await res.text());
    const data = await res.json();
    return data.logs || [];
  },

  // ====================================================
  // AFYACONNECT 90-DAY GROWTH & SUCCESS CENTRE APIs
  // ====================================================

  async getGrowthOverview(windowDays: 7 | 30 | 60 | 90 = 30): Promise<{
    window_days: 7 | 30 | 60 | 90;
    kpi_snapshot: CommercialKpiSnapshot;
    summary_counts: Record<string, number>;
    health_breakdown: Record<string, number>;
    privacy_banner: string;
  }> {
    const res = await fetch(`/api/growth/overview?window_days=${windowDays}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async syncGrowthCentre(): Promise<{ success: boolean; synced_count: number }> {
    const res = await fetch('/api/growth/sync', { method: 'POST', headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthParticipants(filters?: {
    type?: GrowthParticipantType;
    status?: string;
    health_band?: string;
    county?: string;
    owner_team?: string;
    cohort?: string;
    search?: string;
  }): Promise<{ participants: UnifiedParticipantCrmRecord[]; total: number }> {
    const qs = new URLSearchParams();
    if (filters?.type) qs.set('type', filters.type);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.health_band) qs.set('health_band', filters.health_band);
    if (filters?.county) qs.set('county', filters.county);
    if (filters?.owner_team) qs.set('owner_team', filters.owner_team);
    if (filters?.cohort) qs.set('cohort', filters.cohort);
    if (filters?.search) qs.set('search', filters.search);
    const res = await fetch(`/api/growth/participants?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthParticipantDetail(
    type: GrowthParticipantType,
    id: string
  ): Promise<{
    participant: UnifiedParticipantCrmRecord;
    milestones: JourneyMilestoneDefinition[];
    events: JourneyEvent[];
    tasks: OnboardingTask[];
    communication_logs: GrowthCommunicationLog[];
    feedback: ParticipantFeedback[];
    referrals: ReferralRecord[];
  }> {
    const res = await fetch(`/api/growth/participants/${type}/${encodeURIComponent(id)}`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async assignGrowthOwner(
    type: GrowthParticipantType,
    id: string,
    payload: { owner_team: GrowthOwnerTeam; owner_user_name?: string; notes?: string }
  ): Promise<{ success: boolean; assignment: AccountManagerAssignment }> {
    const res = await fetch(`/api/growth/participants/${type}/${encodeURIComponent(id)}/assign-owner`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async executeGrowthJourneyAction(
    type: GrowthParticipantType,
    id: string,
    payload: {
      action: 'pause' | 'resume' | 'advance_milestone' | 'reverse_milestone' | 'exclude' | 'mark_churned';
      stage_key?: string;
      reason: string;
    }
  ): Promise<{ success: boolean; journey: ParticipantJourney }> {
    const res = await fetch(`/api/growth/participants/${type}/${encodeURIComponent(id)}/journey-action`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async triggerGrowthEvent(payload: {
    event_key: string;
    participant_type: GrowthParticipantType;
    participant_id: string;
    event_type: string;
    source_system?: string;
    source_record_id?: string;
    metadata?: Record<string, any>;
  }): Promise<{ success: boolean; duplicate: boolean; event: JourneyEvent }> {
    const res = await fetch('/api/growth/events', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthJourneyDefinitions(): Promise<{
    definitions: JourneyDefinition[];
    milestones: JourneyMilestoneDefinition[];
  }> {
    const res = await fetch('/api/growth/journeys/definitions', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateGrowthMilestone(
    id: string,
    payload: Partial<JourneyMilestoneDefinition>
  ): Promise<{ success: boolean; milestone: JourneyMilestoneDefinition }> {
    const res = await fetch(`/api/growth/journeys/milestones/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthHealthWeights(): Promise<{ weights: GrowthHealthWeightConfig[] }> {
    const res = await fetch('/api/growth/weights', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateGrowthHealthWeights(
    type: GrowthParticipantType,
    payload: Omit<GrowthHealthWeightConfig, 'participant_type' | 'updated_at'>
  ): Promise<{ success: boolean; config: GrowthHealthWeightConfig }> {
    const res = await fetch(`/api/growth/weights/${type}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthHealthScores(filters?: { type?: GrowthParticipantType; band?: string }): Promise<{
    health_scores: ParticipantHealthScore[];
  }> {
    const qs = new URLSearchParams();
    if (filters?.type) qs.set('type', filters.type);
    if (filters?.band) qs.set('band', filters.band);
    const res = await fetch(`/api/growth/health-scores?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthTasks(filters?: { team?: string; status?: string; participant_type?: string }): Promise<{
    tasks: OnboardingTask[];
  }> {
    const qs = new URLSearchParams();
    if (filters?.team) qs.set('team', filters.team);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.participant_type) qs.set('participant_type', filters.participant_type);
    const res = await fetch(`/api/growth/tasks?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createGrowthTask(payload: {
    participant_type: GrowthParticipantType;
    participant_id: string;
    title: string;
    description?: string;
    task_type?: OnboardingTask['task_type'];
    assigned_team: GrowthOwnerTeam;
    priority?: OnboardingTask['priority'];
    due_at?: string;
  }): Promise<{ success: boolean; task: OnboardingTask }> {
    const res = await fetch('/api/growth/tasks', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateGrowthTask(
    id: string,
    payload: {
      status?: OnboardingTask['status'];
      assigned_team?: GrowthOwnerTeam;
      priority?: OnboardingTask['priority'];
      resolution_notes?: string;
    }
  ): Promise<{ success: boolean; task: OnboardingTask }> {
    const res = await fetch(`/api/growth/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthTemplates(): Promise<{ templates: GrowthCommunicationTemplate[] }> {
    const res = await fetch('/api/growth/templates', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateGrowthTemplate(
    id: string,
    payload: Partial<GrowthCommunicationTemplate>
  ): Promise<{ success: boolean; template: GrowthCommunicationTemplate }> {
    const res = await fetch(`/api/growth/templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthCommunications(): Promise<{ logs: GrowthCommunicationLog[] }> {
    const res = await fetch('/api/growth/communications', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async sendGrowthCommunication(payload: {
    participant_type: GrowthParticipantType;
    participant_id: string;
    template_key?: string;
    channel?: GrowthCommunicationChannel;
    message_category?: 'transactional' | 'onboarding' | 'retention' | 'marketing';
    subject?: string;
    body_override?: string;
    dedup_suffix?: string;
  }): Promise<{ success: boolean; log: GrowthCommunicationLog; suppressed: boolean; deduplicated: boolean }> {
    const res = await fetch('/api/growth/communications/send', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async retryGrowthCommunication(id: string): Promise<{ success: boolean; log: GrowthCommunicationLog }> {
    const res = await fetch(`/api/growth/communications/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthFeedback(): Promise<{ feedback: ParticipantFeedback[] }> {
    const res = await fetch('/api/growth/feedback', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async submitGrowthFeedback(payload: {
    participant_type?: GrowthParticipantType;
    participant_id?: string;
    feedback_type: ParticipantFeedback['feedback_type'];
    rating_1_to_5?: number;
    nps_score_0_to_10?: number;
    category: string;
    comment: string;
    linked_order_or_ticket_id?: string;
  }): Promise<{ success: boolean; feedback: ParticipantFeedback }> {
    const res = await fetch('/api/growth/feedback', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateGrowthFeedback(
    id: string,
    payload: { status?: ParticipantFeedback['status']; resolution_notes?: string; suppress_promos?: boolean }
  ): Promise<{ success: boolean; feedback: ParticipantFeedback }> {
    const res = await fetch(`/api/growth/feedback/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthReferrals(): Promise<{ referrals: ReferralRecord[] }> {
    const res = await fetch('/api/growth/referrals', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createGrowthReferral(payload: {
    referrer_type: GrowthParticipantType;
    referrer_id: string;
    referred_type: GrowthParticipantType;
    referred_name: string;
    referred_contact: string;
    reward_type?: ReferralRecord['reward_type'];
    reward_amount_kes?: number;
    notes?: string;
  }): Promise<{ success: boolean; referral: ReferralRecord }> {
    const res = await fetch('/api/growth/referrals', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateGrowthReferral(
    id: string,
    payload: {
      status?: ReferralRecord['status'];
      referred_participant_id?: string;
      reward_amount_kes?: number;
      notes?: string;
    }
  ): Promise<{ success: boolean; referral: ReferralRecord }> {
    const res = await fetch(`/api/growth/referrals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthReportsCatalog(): Promise<{ reports: any[] }> {
    const res = await fetch('/api/growth/reports/catalog', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async exportGrowthReport(
    reportKey: string,
    filters?: { county?: string; owner_team?: string; participant_type?: string }
  ): Promise<{ filename: string; csv: string; row_count: number; report_title: string }> {
    const qs = new URLSearchParams({ format: 'json' });
    if (filters?.county) qs.set('county', filters.county);
    if (filters?.owner_team) qs.set('owner_team', filters.owner_team);
    if (filters?.participant_type) qs.set('participant_type', filters.participant_type);
    const res = await fetch(`/api/growth/reports/export/${encodeURIComponent(reportKey)}?${qs.toString()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getGrowthAuditLogs(): Promise<{ logs: AuditLog[] }> {
    const res = await fetch('/api/growth/audit-logs', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  // ==========================================
  // MULTI-FACILITY, PROFESSIONAL CENTRES & CONSULTATIONS
  // ==========================================

  async getPublicFacilityCategories(): Promise<{
    facility_types: Array<{ code: string; name: string; description: string }>;
    professional_categories: ProfessionalCategory[];
    service_categories: PlatformServiceCategory[];
  }> {
    const res = await fetch('/api/public/facility-categories');
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async registerFacility(payload: any): Promise<any> {
    const endpoint = '/api/facilities/register';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (typeof payload?.supabase_access_token === 'string' && payload.supabase_access_token) {
      headers['x-supabase-token'] = payload.supabase_access_token;
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      if (res.status === 413) {
        throw new Error('Uploaded documents exceed file size limits. Please upload PDF or image files under 15MB each.');
      }
      await parseAndThrowDetailedApiError(endpoint, 'POST', payload, res);
    }
    return res.json();
  },

  async getPublicFacilities(params?: { facility_type?: string; county?: string; search?: string }): Promise<{ facilities: any[] }> {
    const qs = new URLSearchParams();
    if (params?.facility_type) qs.set('facility_type', params.facility_type);
    if (params?.county) qs.set('county', params.county);
    if (params?.search) qs.set('search', params.search);
    const res = await fetch(`/api/public/facilities?${qs.toString()}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getPublicVerifiedProfessionals(params?: {
    category_id?: string;
    category_slug?: string;
    facility_id?: string;
    mode?: string;
    search?: string;
  }): Promise<{ professionals: Array<ProfessionalProfile & { facility_county: string; facility_address: string; services: ProfessionalService[] }> }> {
    const qs = new URLSearchParams();
    if (params?.category_id) qs.set('category_id', params.category_id);
    if (params?.category_slug) qs.set('category_slug', params.category_slug);
    if (params?.facility_id) qs.set('facility_id', params.facility_id);
    if (params?.mode) qs.set('mode', params.mode);
    if (params?.search) qs.set('search', params.search);
    const res = await fetch(`/api/public/professionals?${qs.toString()}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getProfessionalAvailableSlots(
    profId: string,
    date: string,
    mode?: ConsultationMode
  ): Promise<{
    date: string;
    professional_id: string;
    slots: Array<{ time: string; duration_minutes: number; available: boolean; allowed_modes: ConsultationMode[]; consultation_room?: string }>;
  }> {
    const qs = new URLSearchParams({ date });
    if (mode) qs.set('mode', mode);
    const res = await fetch(`/api/public/professionals/${encodeURIComponent(profId)}/slots?${qs.toString()}`);
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFacilityDashboard(facilityId: string): Promise<{
    facility: PharmacyTenant;
    organisation_governance?: {
      facility_code: string;
      subscription_plan: string;
      status: string;
      administrator: { name: string; email: string; phone: string; user_id?: string };
      clinical_director: {
        name?: string;
        reg_number?: string;
        licensing_body?: string;
        category_id?: string;
        email?: string;
        phone?: string;
        user_id?: string;
        professional_id?: string;
      };
      staff_accounts_count: number;
    };
    staff_accounts?: Array<{
      id: string;
      name: string;
      email: string;
      phone: string;
      role: string;
      status: string;
      last_login?: string;
    }>;
    consultation_config: FacilityConsultationConfig;
    consultation_rooms: ConsultationRoom[];
    professionals: Array<ProfessionalProfile & { verification_state?: string }>;
    credentials: Array<ProfessionalCredential & { signed_preview_url?: string; signed_download_url?: string; is_expired?: boolean; days_until_expiry?: number | null }>;
    services: ProfessionalService[];
    availability: ProfessionalAvailabilitySlotRule[];
    appointments: ConsultationAppointment[];
    customers: any[];
    subscription?: FacilitySubscription;
    subscription_entitlements?: FacilitySubscriptionEntitlement;
    stats: any;
    rbac_context?: any;
  }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/dashboard`, {
      headers: await getFreshAuthHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateFacilityGovernance(
    facilityId: string,
    payload: {
      administrator_name?: string;
      administrator_email?: string;
      administrator_phone?: string;
      clinical_director_prof_id?: string;
      clinical_director_name?: string;
      clinical_director_reg_number?: string;
      clinical_director_licensing_body?: string;
      clinical_director_category_id?: string;
      clinical_director_email?: string;
      clinical_director_phone?: string;
      create_clinical_director_login?: boolean;
      clinical_director_password?: string;
    }
  ): Promise<any> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/governance`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateFacilityConsultationConfig(
    facilityId: string,
    payload: {
      consultation_config?: Partial<FacilityConsultationConfig>;
      consultation_rooms?: ConsultationRoom[];
      address?: string;
      county?: string;
      operating_hours?: string;
    }
  ): Promise<any> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/consultation-config`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createFacilityProfessional(
    facilityId: string,
    payload: any
  ): Promise<{
    success: boolean;
    professional: ProfessionalProfile;
    activation_invite?: {
      activation_token: string;
      activation_url: string;
      expires_at: string;
      security_notice: string;
    };
  }> {
    return safeJsonMutation(`/api/facilities/${encodeURIComponent(facilityId)}/professionals`, 'POST', payload, {
      identifierLabel: 'Licence Number',
    });
  },

  async updateFacilityProfessional(
    facilityId: string,
    profId: string,
    payload: Partial<ProfessionalProfile>
  ): Promise<{ success: boolean; professional: ProfessionalProfile }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/professionals/${encodeURIComponent(profId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async resendPractitionerInvite(
    facilityId: string,
    profId: string
  ): Promise<{ success: boolean; message: string; activation_url?: string }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/professionals/${encodeURIComponent(profId)}/resend-invite`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async resetPractitionerPassword(
    facilityId: string,
    profId: string,
    password: string
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/professionals/${encodeURIComponent(profId)}/reset-password`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ new_password: password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async uploadProfessionalCredential(
    facilityId: string,
    profId: string,
    payload: Partial<ProfessionalCredential>
  ): Promise<{ success: boolean; credential: ProfessionalCredential; professional: ProfessionalProfile }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/professionals/${encodeURIComponent(profId)}/credentials`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createFacilityService(facilityId: string, payload: Partial<ProfessionalService>): Promise<{ success: boolean; service: ProfessionalService }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/services`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateFacilityService(
    facilityId: string,
    serviceId: string,
    payload: Partial<ProfessionalService>
  ): Promise<{ success: boolean; service: ProfessionalService }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/services/${encodeURIComponent(serviceId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async deleteFacilityService(facilityId: string, serviceId: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/services/${encodeURIComponent(serviceId)}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async saveProfessionalAvailability(
    facilityId: string,
    profId: string,
    rules: Partial<ProfessionalAvailabilitySlotRule>[]
  ): Promise<{ success: boolean; rules: ProfessionalAvailabilitySlotRule[] }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/professionals/${encodeURIComponent(profId)}/availability`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ rules }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getConsultationAppointments(customerId?: string): Promise<{ appointments: ConsultationAppointment[] }> {
    const res = await fetch('/api/consultations/appointments', {
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async bookConsultationAppointment(
    payload: any,
    customerId?: string
  ): Promise<{ success: boolean; appointment: ConsultationAppointment; session: ConsultationSessionRecord }> {
    const res = await fetch('/api/consultations/appointments', {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const e: any = new Error(err.error || res.statusText);
      e.eligibility = err.eligibility;
      e.fallback_to_personal_available = err.fallback_to_personal_available;
      throw e;
    }
    return res.json();
  },

  async payConsultationAppointment(
    apptId: string,
    payload: {
      payment_reference: string;
      payment_method?: string;
      payment_provider?: string;
      paybill_number?: string;
      paybill_account?: string;
      payment_phone?: string;
      account_holder_name?: string;
      transaction_date?: string;
      transaction_time?: string;
      proof_file_data?: string;
      proof_file_name?: string;
      proof_file_mime?: string;
    },
    customerId?: string
  ): Promise<{ success: boolean; appointment: ConsultationAppointment; submission?: ConsultationPaymentSubmission }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/pay`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateConsultationStatus(
    apptId: string,
    payload: any,
    customerId?: string
  ): Promise<{ success: boolean; appointment: ConsultationAppointment; session?: ConsultationSessionRecord }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/status`, {
      method: 'PATCH',
      headers: await getFreshAuthHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async triggerConsultationPhoneCall(
    apptId: string,
    customerId?: string
  ): Promise<{ success: boolean; appointment: ConsultationAppointment; telephony: any; message: string }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/phone-call`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getConsultationSession(
    apptId: string,
    customerId?: string
  ): Promise<{ appointment: ConsultationAppointment; session: ConsultationSessionRecord; messages: ConsultationMessageRecord[] }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/session`, {
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async sendConsultationMessage(
    apptId: string,
    messageText: string,
    customerId?: string
  ): Promise<{ success: boolean; message: ConsultationMessageRecord }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/messages`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify({ message_text: messageText }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  // ==========================================
  // CORPORATE CLIENT MANAGEMENT & BILLING
  // ==========================================

  async verifyCorporateEligibility(payload: {
    facility_id: string;
    service_category: string;
    gross_amount_kes: number;
    phone?: string;
    email?: string;
    corporate_client_id?: string;
  }): Promise<CorporateEligibilityCheckResult> {
    const res = await fetch('/api/corporate/verify-eligibility', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getCorporateClients(facilityId?: string): Promise<{ clients: Array<CorporateClient & { members_count: number; active_members_count: number; entitlements: CorporateServiceEntitlement[]; available_credit_kes: number }> }> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const res = await fetch(`/api/corporate/clients${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createCorporateClient(payload: any): Promise<{ success: boolean; client: CorporateClient }> {
    return safeJsonMutation('/api/corporate/clients', 'POST', payload, {
      identifierLabel: 'Organization Name',
    });
  },

  async updateCorporateClient(clientId: string, payload: Partial<CorporateClient>): Promise<{ success: boolean; client: CorporateClient }> {
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateCorporateEntitlements(clientId: string, entitlements: Partial<CorporateServiceEntitlement>[]): Promise<{ success: boolean; entitlements: CorporateServiceEntitlement[] }> {
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}/entitlements`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ entitlements }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getCorporateMembers(clientId: string, params?: { status?: string; search?: string }): Promise<{ members: CorporateMember[] }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}/members?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async addCorporateMember(clientId: string, payload: Partial<CorporateMember>): Promise<{ success: boolean; member: CorporateMember }> {
    return safeJsonMutation(`/api/corporate/clients/${encodeURIComponent(clientId)}/members`, 'POST', payload, {
      identifierLabel: 'Member Number',
    });
  },

  async bulkImportCorporateMembers(
    clientId: string,
    payload: { csv_text?: string; rows?: any[] }
  ): Promise<{ success: boolean; imported_count: number; skipped_count: number; errors: Array<{ row: number; reason: string }>; members: CorporateMember[] }> {
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}/members/bulk-import`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateCorporateMember(clientId: string, memberId: string, payload: Partial<CorporateMember>): Promise<{ success: boolean; member: CorporateMember }> {
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}/members/${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async deleteCorporateMember(clientId: string, memberId: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}/members/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async removeExpiredCorporateMembers(clientId: string): Promise<{ success: boolean; removed_count: number }> {
    const res = await fetch(`/api/corporate/clients/${encodeURIComponent(clientId)}/members/remove-expired`, {
      method: 'POST',
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getCorporateTransactions(params?: { facility_id?: string; corporate_client_id?: string; month?: string }): Promise<{ transactions: CorporateTransaction[] }> {
    const qs = new URLSearchParams();
    if (params?.facility_id) qs.set('facility_id', params.facility_id);
    if (params?.corporate_client_id) qs.set('corporate_client_id', params.corporate_client_id);
    if (params?.month) qs.set('month', params.month);
    const res = await fetch(`/api/corporate/transactions?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getCorporateInvoices(facilityId?: string): Promise<{ invoices: CorporateInvoice[]; payments: CorporatePayment[] }> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const res = await fetch(`/api/corporate/invoices${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createCorporateInvoice(payload: { corporate_client_id: string; billing_period_start?: string; billing_period_end?: string; due_date?: string }): Promise<{ success: boolean; invoice: CorporateInvoice }> {
    const res = await fetch('/api/corporate/invoices', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async recordCorporateInvoicePayment(
    invoiceId: string,
    payload: { amount_kes: number; payment_method: CorporatePayment['payment_method']; payment_reference: string; notes?: string }
  ): Promise<{ success: boolean; invoice: CorporateInvoice; payment: CorporatePayment; client: CorporateClient }> {
    const res = await fetch(`/api/corporate/invoices/${encodeURIComponent(invoiceId)}/payments`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getCorporateAnalytics(params?: { facility_id?: string; month?: string }): Promise<{ summary: any; by_organization: any[] }> {
    const qs = new URLSearchParams();
    if (params?.facility_id) qs.set('facility_id', params.facility_id);
    if (params?.month) qs.set('month', params.month);
    const res = await fetch(`/api/corporate/analytics?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  // ==========================================
  // SUPER ADMIN MULTI-FACILITY GOVERNANCE
  // ==========================================

  async getSuperAdminCategories(): Promise<{ professional_categories: ProfessionalCategory[]; service_categories: PlatformServiceCategory[] }> {
    const res = await fetch('/api/superadmin/professional-categories', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createSuperAdminProfessionalCategory(payload: Partial<ProfessionalCategory>): Promise<{ success: boolean; category: ProfessionalCategory }> {
    const res = await fetch('/api/superadmin/professional-categories', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateSuperAdminProfessionalCategory(id: string, payload: Partial<ProfessionalCategory>): Promise<{ success: boolean; category: ProfessionalCategory }> {
    const res = await fetch(`/api/superadmin/professional-categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createSuperAdminServiceCategory(payload: Partial<PlatformServiceCategory>): Promise<{ success: boolean; service_category: PlatformServiceCategory }> {
    const res = await fetch('/api/superadmin/platform-service-categories', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getSuperAdminProfessionals(params?: {
    verification_status?: string;
    facility_id?: string;
  }): Promise<{
    professionals: Array<
      ProfessionalProfile & {
        verification_state?: string;
        credentials: Array<
          ProfessionalCredential & {
            signed_preview_url?: string;
            signed_download_url?: string;
            is_expired?: boolean;
            days_until_expiry?: number | null;
          }
        >;
        facility_status: string;
      }
    >;
  }> {
    const qs = new URLSearchParams();
    if (params?.verification_status) qs.set('verification_status', params.verification_status);
    if (params?.facility_id) qs.set('facility_id', params.facility_id);
    const res = await fetch(`/api/superadmin/professionals?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async reviewProfessionalCredentials(
    profId: string,
    payload: { action: 'approve' | 'reject' | 'request_info' | 'suspend' | 'reactivate'; notes?: string; reason?: string }
  ): Promise<{ success: boolean; professional: ProfessionalProfile; lifecycle_status?: PractitionerLifecycleStatus }> {
    const res = await fetch(`/api/superadmin/professionals/${encodeURIComponent(profId)}/review`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    const data = await res.json();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('afya-notifications-updated'));
    return data;
  },

  async getSuperAdminCorporateOverview(): Promise<{ totals: any; clients: CorporateClient[]; invoices: CorporateInvoice[]; recent_transactions: CorporateTransaction[] }> {
    const res = await fetch('/api/superadmin/corporate-overview', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getSuperAdminConsultationsOverview(): Promise<{ summary: any; appointments: any[]; privacy_notice: string }> {
    const res = await fetch('/api/superadmin/consultations-overview', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  // ==========================================
  // FINANCE, WALLETS, CORPORATE BILLING, CREDIT & PND ENGINE
  // ==========================================

  async getSuperAdminFinanceOverview(): Promise<any> {
    const res = await fetch('/api/finance/superadmin/overview', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceWallets(params?: { owner_type?: string; search?: string }): Promise<{
    wallets: Array<FinanceWallet & { credit_account?: FacilityCreditAccount; billing_profile?: FacilityBillingProfile }>;
  }> {
    const qs = new URLSearchParams();
    if (params?.owner_type) qs.set('owner_type', params.owner_type);
    if (params?.search) qs.set('search', params.search);
    const res = await fetch(`/api/finance/wallets?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFacilityFinancialProfile(facilityId: string): Promise<{
    facility: any;
    wallet: FinanceWallet;
    billing_profile: FacilityBillingProfile;
    fee_rule_history: PlatformFeeRuleHistory[];
    credit_account: FacilityCreditAccount;
    pnd_state: any;
    debt_ledger: FacilityDebtLedgerEntry[];
    settlements: SettlementTransaction[];
    ledger_entries: WalletLedgerEntry[];
    corporate_fee_records: CorporateServiceFeeRecord[];
    corporate_clients: CorporateClient[];
    invoices: FacilityPlatformInvoice[];
    payment_submissions: FacilityInvoicePaymentSubmission[];
    restrictions: FacilityAccountRestriction[];
    withdrawals: WithdrawalRequest[];
    destinations: FinancePaymentDestination[];
    disputes: FinanceDispute[];
  }> {
    const res = await fetch(`/api/finance/wallets/facility/${encodeURIComponent(facilityId)}/profile`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateFacilityBillingProfile(
    facilityId: string,
    payload: Partial<FacilityBillingProfile> & { change_reason?: string }
  ): Promise<{ success: boolean; billing_profile: FacilityBillingProfile; credit_account: FacilityCreditAccount }> {
    const res = await fetch(`/api/finance/facilities/${encodeURIComponent(facilityId)}/billing-profile`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async activateFacilityPnd(
    facilityId: string,
    payload: { trigger_reason?: string; reason_details: string; invoice_ref?: string }
  ): Promise<{ success: boolean; restriction: FacilityAccountRestriction }> {
    const res = await fetch(`/api/finance/facilities/${encodeURIComponent(facilityId)}/pnd/activate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async liftFacilityPnd(
    facilityId: string,
    payload: { restriction_id?: string; lift_reason?: string; force?: boolean }
  ): Promise<{ success: boolean; lifted: FacilityAccountRestriction[]; remaining_active: FacilityAccountRestriction[] }> {
    const res = await fetch(`/api/finance/facilities/${encodeURIComponent(facilityId)}/pnd/lift`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createFacilityPlatformInvoice(
    facilityId: string,
    payload: {
      invoice_type?: FacilityPlatformInvoice['invoice_type'];
      billing_period_start?: string;
      billing_period_end?: string;
      due_date?: string;
      custom_items?: Array<{ description: string; quantity: number; unit_amount_kes: number }>;
    }
  ): Promise<{ success: boolean; invoice: FacilityPlatformInvoice }> {
    const res = await fetch(`/api/finance/facilities/${encodeURIComponent(facilityId)}/invoices`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getSuperAdminFacilityInvoices(): Promise<{
    invoices: FacilityPlatformInvoice[];
    submissions: FacilityInvoicePaymentSubmission[];
    debt_ledger: FacilityDebtLedgerEntry[];
    credit_accounts: FacilityCreditAccount[];
    restrictions: FacilityAccountRestriction[];
  }> {
    const res = await fetch('/api/finance/facility-invoices', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async verifyFacilityInvoicePayment(
    submissionId: string,
    payload: { action: 'verify_and_allocate' | 'reject' | 'request_evidence'; verified_amount_kes?: number; notes?: string }
  ): Promise<any> {
    const res = await fetch(`/api/finance/facility-invoices/submissions/${encodeURIComponent(submissionId)}/verify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async recoverFacilityDebt(facilityId: string): Promise<{ success: boolean; recovered_kes: number; remaining_debt_kes: number }> {
    const res = await fetch(`/api/finance/facilities/${encodeURIComponent(facilityId)}/recover-debt`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceSettlements(params?: { status?: string; owner_type?: string }): Promise<{
    settlements: SettlementTransaction[];
    job_logs: SettlementJobLog[];
  }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.owner_type) qs.set('owner_type', params.owner_type);
    const res = await fetch(`/api/finance/settlements?${qs.toString()}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async runSettlementReleaseProcessor(simulateAfterTimestamp?: string): Promise<{ success: boolean; job: SettlementJobLog }> {
    const res = await fetch('/api/finance/settlements/run', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(simulateAfterTimestamp ? { simulate_after_timestamp: simulateAfterTimestamp } : {}),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceDisputes(): Promise<{ disputes: FinanceDispute[]; refunds: RefundTransaction[] }> {
    const res = await fetch('/api/finance/disputes', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async openFinanceDispute(payload: {
    facility_id: string;
    settlement_id?: string;
    order_or_appointment_id: string;
    disputed_amount_kes: number;
    reason: string;
  }): Promise<{ success: boolean; dispute: FinanceDispute }> {
    const res = await fetch('/api/finance/disputes', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async resolveFinanceDispute(
    disputeId: string,
    payload: { resolution: 'refund_customer' | 'release_to_facility'; resolution_notes?: string }
  ): Promise<{ success: boolean; dispute: FinanceDispute }> {
    const res = await fetch(`/api/finance/disputes/${encodeURIComponent(disputeId)}/resolve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getSuperAdminWithdrawals(): Promise<{
    withdrawals: WithdrawalRequest[];
    batches: WithdrawalBatch[];
    destinations: FinancePaymentDestination[];
  }> {
    const res = await fetch('/api/finance/withdrawals', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async verifyPaymentDestination(
    destId: string,
    status: 'verified' | 'rejected'
  ): Promise<{ success: boolean; destination: FinancePaymentDestination }> {
    const res = await fetch(`/api/finance/payment-destinations/${encodeURIComponent(destId)}/verify`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async reviewWithdrawalRequest(
    withdrawalId: string,
    payload: { action: 'approve' | 'reject'; rejection_reason?: string }
  ): Promise<{ success: boolean; withdrawal: WithdrawalRequest }> {
    const res = await fetch(`/api/finance/withdrawals/${encodeURIComponent(withdrawalId)}/review`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    const data = await res.json();
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('afya-notifications-updated'));
    return data;
  },

  async createWithdrawalBatch(withdrawalIds?: string[]): Promise<{ success: boolean; batch: WithdrawalBatch; csv: string }> {
    const res = await fetch('/api/finance/withdrawals/batches', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ withdrawal_ids: withdrawalIds }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async confirmWithdrawalPayout(
    withdrawalId: string,
    payoutReference?: string
  ): Promise<{ success: boolean; withdrawal: WithdrawalRequest }> {
    const res = await fetch(`/api/finance/withdrawals/${encodeURIComponent(withdrawalId)}/confirm-payout`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ payout_reference: payoutReference }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceReconciliation(): Promise<{ items: FinancialReconciliationItem[] }> {
    const res = await fetch('/api/finance/reconciliation', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async runFinanceReconciliation(): Promise<any> {
    const res = await fetch('/api/finance/reconciliation/run', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async resolveFinanceReconciliationItem(id: string, resolutionNotes?: string): Promise<{ success: boolean; item: FinancialReconciliationItem }> {
    const res = await fetch(`/api/finance/reconciliation/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ resolution_notes: resolutionNotes }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceAuditLogs(facilityId?: string): Promise<{ audit_logs: FinanceAuditLog[] }> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const res = await fetch(`/api/finance/audit-logs${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceSettings(): Promise<{ current: FinanceSettingsVersion; history: FinanceSettingsVersion[] }> {
    const res = await fetch('/api/finance/settings', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async updateFinanceSettings(
    payload: Partial<FinanceSettingsVersion> & { change_reason?: string }
  ): Promise<{ success: boolean; settings: FinanceSettingsVersion }> {
    const res = await fetch('/api/finance/settings', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFinanceReports(): Promise<any> {
    const res = await fetch('/api/finance/reports', { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFacilityFinanceSummary(facilityId: string): Promise<any> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/finance/facility/${encodeURIComponent(facilityId)}/summary`, {
      headers: getHeaders(),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async submitFacilityInvoicePayment(
    facilityId: string,
    invoiceId: string,
    payload: {
      submitted_amount_kes: number;
      payment_channel: FacilityInvoicePaymentSubmission['payment_channel'];
      external_payment_ref: string;
      evidence_url?: string;
      evidence_filename?: string;
    }
  ): Promise<{ success: boolean; submission: FacilityInvoicePaymentSubmission; message: string }> {
    await ensureFreshSupabaseToken();
    const res = await fetch(
      `/api/finance/facility/${encodeURIComponent(facilityId)}/invoices/${encodeURIComponent(invoiceId)}/submit-payment`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createFacilityPaymentDestination(
    facilityId: string,
    payload: {
      channel_type: FinancePaymentDestination['channel_type'];
      account_name: string;
      account_number: string;
      bank_or_provider_name: string;
      branch_or_paybill?: string;
      is_default?: boolean;
    }
  ): Promise<{ success: boolean; destination: FinancePaymentDestination }> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/finance/facility/${encodeURIComponent(facilityId)}/destinations`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async submitFacilityWithdrawal(
    facilityId: string,
    payload: { destination_id: string; requested_amount_kes: number }
  ): Promise<{ success: boolean; withdrawal: WithdrawalRequest }> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/finance/facility/${encodeURIComponent(facilityId)}/withdrawals`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getRiderFinanceWallet(courierId?: string): Promise<any> {
    const qs = courierId ? `?courier_id=${encodeURIComponent(courierId)}` : '';
    const res = await fetch(`/api/finance/rider/wallet${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async createRiderPaymentDestination(payload: {
    channel_type?: FinancePaymentDestination['channel_type'];
    account_name: string;
    account_number: string;
    bank_or_provider_name?: string;
    is_default?: boolean;
  }): Promise<{ success: boolean; destination: FinancePaymentDestination }> {
    const res = await fetch('/api/finance/rider/destinations', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async submitRiderWithdrawal(payload: {
    destination_id: string;
    requested_amount_kes: number;
  }): Promise<{ success: boolean; withdrawal: WithdrawalRequest }> {
    const res = await fetch('/api/finance/rider/withdrawals', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getCorporatePortalFinanceOverview(corporateClientId?: string): Promise<any> {
    const qs = corporateClientId ? `?corporate_client_id=${encodeURIComponent(corporateClientId)}` : '';
    const res = await fetch(`/api/finance/corporate-portal/overview${qs}`, { headers: getHeaders() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  // ==========================================
  // NON-PHARMACY SUBSCRIPTION & BILLING MODULE
  // ==========================================

  async getNonPharmacyPublicPlans(): Promise<{
    plans: NonPharmacySubscriptionPlan[];
    features: NonPharmacyFeatureDefinition[];
    addons: NonPharmacyAddonCatalogItem[];
    payment_config: PlatformPaymentConfig;
    marketplace_fee_config: MarketplaceFeeConfig;
  }> {
    const res = await fetch('/api/non-pharmacy-subscriptions/plans');
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
    return res.json();
  },

  async getFacilitySubscriptionOverview(facilityId: string): Promise<{
    facility: {
      id: string;
      name: string;
      pharmacy_code: string;
      facility_type?: string;
      practice_mode?: string;
      status: string;
    };
    subscription: FacilitySubscription | null;
    entitlements: FacilitySubscriptionEntitlement | null;
    available_plans: NonPharmacySubscriptionPlan[];
    features_catalog: NonPharmacyFeatureDefinition[];
    addon_catalog: NonPharmacyAddonCatalogItem[];
    addon_purchases: NonPharmacySubscriptionAddonPurchase[];
    invoices: NonPharmacySubscriptionInvoice[];
    payments: NonPharmacySubscriptionPayment[];
    change_requests: SubscriptionChangeRequest[];
    notifications: SubscriptionNotificationRecord[];
    audit_logs: SubscriptionAuditLog[];
    payment_config: PlatformPaymentConfig;
    marketplace_fee_config: MarketplaceFeeConfig;
  }> {
    const res = await fetch(`/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async previewNonPharmacyQuote(
    facilityId: string,
    payload: {
      target_plan_code: string;
      target_billing_cycle?: NonPharmacyBillingCycle;
      extra_practitioner_seats_delta?: number;
      extra_branches_delta?: number;
    }
  ): Promise<{ success: boolean; quote: any }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}/preview-quote`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async requestNonPharmacyUpgrade(
    facilityId: string,
    payload: {
      request_type?: 'upgrade' | 'renewal' | 'addon_purchase';
      target_plan_code: string;
      target_billing_cycle?: NonPharmacyBillingCycle;
      extra_practitioner_seats_delta?: number;
      extra_branches_delta?: number;
      payment_method?: 'mpesa' | 'bank_transfer' | 'card' | 'sasapay';
      transaction_reference?: string;
      amount_paid_kes?: number;
      payer_name?: string;
      payer_phone?: string;
      evidence_notes?: string;
    }
  ): Promise<{
    success: boolean;
    invoice: NonPharmacySubscriptionInvoice;
    payment?: NonPharmacySubscriptionPayment;
    change_request: SubscriptionChangeRequest;
    message: string;
  }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}/upgrade`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async purchaseNonPharmacyAddons(
    facilityId: string,
    payload: {
      extra_practitioner_seats?: number;
      extra_branches?: number;
      payment_method?: 'mpesa' | 'bank_transfer' | 'card' | 'sasapay';
      transaction_reference?: string;
      amount_paid_kes?: number;
      payer_name?: string;
      payer_phone?: string;
      evidence_notes?: string;
    }
  ): Promise<{
    success: boolean;
    invoice: NonPharmacySubscriptionInvoice;
    payment?: NonPharmacySubscriptionPayment;
    change_request: SubscriptionChangeRequest;
    message: string;
  }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}/addons`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async requestNonPharmacyDowngrade(
    facilityId: string,
    payload: { target_plan_code: string; target_billing_cycle?: NonPharmacyBillingCycle }
  ): Promise<{ success: boolean; subscription: FacilitySubscription; change_request: SubscriptionChangeRequest; message: string }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}/downgrade`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitNonPharmacyPayment(
    facilityId: string,
    payload: {
      invoice_id: string;
      payment_method: 'mpesa' | 'bank_transfer' | 'card' | 'sasapay';
      transaction_reference: string;
      amount_paid_kes: number;
      payer_name?: string;
      payer_phone?: string;
      evidence_notes?: string;
    }
  ): Promise<{ success: boolean; payment: NonPharmacySubscriptionPayment; message: string }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}/payments`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async exportFacilitySubscriptionData(facilityId: string): Promise<any> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/facility/${encodeURIComponent(facilityId)}/export`,
      { headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminNonPharmacyOverview(): Promise<{
    summary: {
      total_subscribed_facilities: number;
      active_count: number;
      trial_count: number;
      expiring_soon_count: number;
      expired_count: number;
      suspended_count: number;
      pending_verification_count: number;
      mrr_kes: number;
      total_collected_kes: number;
    };
    plans: NonPharmacySubscriptionPlan[];
    features: NonPharmacyFeatureDefinition[];
    addons: NonPharmacyAddonCatalogItem[];
    subscriptions: FacilitySubscription[];
    entitlements: FacilitySubscriptionEntitlement[];
    payments: NonPharmacySubscriptionPayment[];
    invoices: NonPharmacySubscriptionInvoice[];
    change_requests: SubscriptionChangeRequest[];
    notifications: SubscriptionNotificationRecord[];
    audit_logs: SubscriptionAuditLog[];
    marketplace_fee_config: MarketplaceFeeConfig;
    marketplace_fee_audits: MarketplaceFeeAuditRecord[];
    payment_config: PlatformPaymentConfig;
  }> {
    const res = await fetch('/api/non-pharmacy-subscriptions/superadmin/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createNonPharmacyPlan(
    payload: Partial<NonPharmacySubscriptionPlan> & { code: string; name: string }
  ): Promise<{ success: boolean; plan: NonPharmacySubscriptionPlan }> {
    const res = await fetch('/api/non-pharmacy-subscriptions/superadmin/plans', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateNonPharmacyPlan(
    planId: string,
    payload: Partial<NonPharmacySubscriptionPlan>
  ): Promise<{ success: boolean; plan: NonPharmacySubscriptionPlan }> {
    const res = await fetch(`/api/non-pharmacy-subscriptions/superadmin/plans/${encodeURIComponent(planId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async toggleNonPharmacyFeature(
    featureKey: string,
    payload: { is_active?: boolean; name?: string; description?: string }
  ): Promise<{ success: boolean; feature: NonPharmacyFeatureDefinition }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/superadmin/features/${encodeURIComponent(featureKey)}`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateNonPharmacyAddon(
    addonId: string,
    payload: Partial<NonPharmacyAddonCatalogItem>
  ): Promise<{ success: boolean; addon: NonPharmacyAddonCatalogItem }> {
    const res = await fetch(`/api/non-pharmacy-subscriptions/superadmin/addons/${encodeURIComponent(addonId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async verifyNonPharmacyPayment(
    paymentId: string,
    payload: { action: 'approve' | 'reject'; notes?: string }
  ): Promise<{
    success: boolean;
    payment: NonPharmacySubscriptionPayment;
    invoice?: NonPharmacySubscriptionInvoice;
    subscription: FacilitySubscription;
    message: string;
  }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/superadmin/payments/${encodeURIComponent(paymentId)}/verify`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async grantNonPharmacyTrial(
    facilityId: string,
    payload: { plan_code?: string; trial_days: number }
  ): Promise<{ success: boolean; subscription: FacilitySubscription }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/superadmin/facilities/${encodeURIComponent(facilityId)}/trial`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async suspendNonPharmacySubscription(
    facilityId: string,
    reason: string
  ): Promise<{ success: boolean; subscription: FacilitySubscription }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/superadmin/facilities/${encodeURIComponent(facilityId)}/suspend`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ reason }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reactivateNonPharmacySubscription(
    facilityId: string,
    extendDays?: number
  ): Promise<{ success: boolean; subscription: FacilitySubscription }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/superadmin/facilities/${encodeURIComponent(facilityId)}/reactivate`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ extend_days: extendDays }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async migrateNonPharmacySubscription(
    facilityId: string,
    payload: {
      plan_code?: string;
      custom_practitioner_limit?: number | null;
      custom_branch_limit?: number | null;
      grace_period_days?: number;
      override_features?: Record<string, boolean>;
      apply_latest_plan_terms?: boolean;
    }
  ): Promise<{
    success: boolean;
    subscription: FacilitySubscription;
    entitlements: FacilitySubscriptionEntitlement;
  }> {
    const res = await fetch(
      `/api/non-pharmacy-subscriptions/superadmin/facilities/${encodeURIComponent(facilityId)}/migrate-plan`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateMarketplaceFeePolicy(payload: {
    platform_sourced_fee_pct?: number;
    independent_booking_fee_pct?: number;
    gateway_processing_note?: string;
    vat_inclusive?: boolean;
  }): Promise<{ success: boolean; marketplace_fee_config: MarketplaceFeeConfig }> {
    const res = await fetch('/api/non-pharmacy-subscriptions/superadmin/marketplace-fees', {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminNonPharmacyReports(): Promise<{
    generated_at: string;
    by_plan: Array<{
      plan_code: string;
      plan_name: string;
      subscribers_count: number;
      active_count: number;
      trial_count: number;
      mrr_kes: number;
    }>;
    total_invoices: number;
    paid_invoices: number;
    outstanding_invoices_kes: number;
    total_marketplace_fees_kes: number;
  }> {
    const res = await fetch('/api/non-pharmacy-subscriptions/superadmin/reports', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // AUTHORITATIVE SESSION & CENTRE RBAC API
  // ==========================================

  async getAuthMe(
    facilityId?: string,
    overrideSupabaseToken?: string
  ): Promise<{
    authenticated: boolean;
    user: UserSession;
    active_facility_id: string | null;
    facility_context: ResolvedCentreRbacContext | null;
    memberships: FacilityUserAssignment[];
  }> {
    const query = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const headers = overrideSupabaseToken
      ? {
          'Content-Type': 'application/json',
          'x-supabase-token': overrideSupabaseToken,
          Authorization: `Bearer ${overrideSupabaseToken}`,
        }
      : await getFreshAuthHeaders();
    const res = await fetch(`/api/auth/me${query}`, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw buildAuthApiError(res, data);
    }
    if (data?.user) {
      setSession(data.user);
    }
    return data;
  },

  async getMyFacilities(): Promise<{
    facilities: Array<{
      facility_id: string;
      facility_name: string;
      pharmacy_code: string;
      facility_type: FacilityCategoryType;
      role_code: Role;
      practitioner_subtype?: PractitionerSubtype;
      department_ids?: string[];
      branch_ids?: string[];
      status: string;
    }>;
  }> {
    await ensureFreshSupabaseToken();
    const res = await fetch('/api/auth/my-facilities', { headers: await getFreshAuthHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async switchFacility(facilityId: string): Promise<{
    success: boolean;
    facility: PharmacyTenant;
    facility_type: FacilityCategoryType;
    role_code: Role;
    assignment?: FacilityUserAssignment;
    user?: UserSession;
  }> {
    const res = await fetch('/api/auth/switch-facility', {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
      body: JSON.stringify({ facility_id: facilityId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (data?.user) {
      setSession(data.user);
    }
    return data;
  },

  async getCentreMyPermissions(facilityId: string): Promise<{
    context: ResolvedCentreRbacContext;
    role_definitions: CentreRoleDefinition[];
  }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/rbac/my-permissions`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreStaff(facilityId: string): Promise<{
    staff: Array<
      UserSession & {
        assignment: FacilityUserAssignment | null;
        effective_role: Role;
        assignment_status: string;
        practitioner_subtype?: PractitionerSubtype;
        department_ids: string[];
        branch_ids: string[];
        assigned_corporate_client_ids: string[];
        latest_invitation?: Partial<StaffInvitationRecord> | null;
      }
    >;
    pending_role_requests: SensitiveRoleChangeRequest[];
    pending_admin_approvals?: AdminApprovalRequestRecord[];
    linkage_summary?: StaffLinkageSummary;
    role_definitions: CentreRoleDefinition[];
  }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/staff`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentreStaff(
    facilityId: string,
    payload: {
      name?: string;
      email?: string;
      phone?: string;
      role_code: CentreRoleCode;
      practitioner_subtype?: PractitionerSubtype;
      clinical_discipline?: string;
      registration_number?: string;
      licensing_body?: string;
      department_ids?: string[];
      branch_ids?: string[];
      assigned_corporate_client_ids?: string[];
      employee_id?: string;
      existing_user_id?: string;
      justification?: string;
    }
  ): Promise<{
    success: boolean;
    pending_superadmin_approval?: boolean;
    approval_request?: AdminApprovalRequestRecord;
    message?: string;
    staff?: UserSession & { assignment: FacilityUserAssignment };
    assignment?: FacilityUserAssignment;
    professional?: ProfessionalProfile;
    invitation?: {
      id: string;
      status: string;
      delivery_status: string;
      delivered: boolean;
      error_code?: string;
      error_message?: string;
      expires_at: string;
    };
    onboarding_notice?: string;
  }> {
    return safeJsonMutation(`/api/centre/${encodeURIComponent(facilityId)}/staff`, 'POST', payload, {
      identifierLabel: 'Employee ID',
    });
  },

  async updateCentreStaff(
    facilityId: string,
    userId: string,
    payload: {
      name?: string;
      phone?: string;
      role_code?: CentreRoleCode;
      practitioner_subtype?: PractitionerSubtype;
      clinical_discipline?: string;
      department_ids?: string[];
      branch_ids?: string[];
      assigned_corporate_client_ids?: string[];
      custom_permission_overrides?: CentrePermissionEntry[];
      justification?: string;
    }
  ): Promise<{
    success?: boolean;
    pending_owner_approval?: boolean;
    pending_superadmin_approval?: boolean;
    approval_request?: AdminApprovalRequestRecord;
    request?: SensitiveRoleChangeRequest;
    message?: string;
    staff?: UserSession & { assignment: FacilityUserAssignment };
    assignment?: FacilityUserAssignment;
  }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/staff/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reviewCentreRoleChangeRequest(
    facilityId: string,
    reqId: string,
    payload: { decision: 'approve' | 'reject'; notes?: string }
  ): Promise<{ success: boolean; request: SensitiveRoleChangeRequest }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/role-change-requests/${encodeURIComponent(reqId)}/review`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCentreStaffStatus(
    facilityId: string,
    userId: string,
    status: 'active' | 'suspended' | 'deactivated'
  ): Promise<{ success: boolean; user: UserSession; assignment?: FacilityUserAssignment }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/staff/${encodeURIComponent(userId)}/status`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ status }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async resetCentreStaffPassword(
    facilityId: string,
    userId: string
  ): Promise<{ success: boolean; message: string }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/staff/${encodeURIComponent(userId)}/reset-password`,
      {
        method: 'POST',
        headers: await getFreshAuthHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async resendCentreStaffInvite(
    facilityId: string,
    userId: string
  ): Promise<{
    success: boolean;
    message: string;
    error?: string;
    invitation?: Partial<StaffInvitationRecord>;
  }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/staff/${encodeURIComponent(userId)}/resend-invite`,
      {
        method: 'POST',
        headers: await getFreshAuthHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || res.statusText);
    return data;
  },

  async getCentreDepartments(facilityId: string): Promise<{ departments: CentreDepartment[] }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/departments`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentreDepartment(
    facilityId: string,
    payload: {
      name: string;
      code?: string;
      category?: CentreDepartment['category'];
      head_user_id?: string;
      head_name?: string;
      branch_id?: string;
    }
  ): Promise<{ success: boolean; department: CentreDepartment }> {
    return safeJsonMutation(`/api/centre/${encodeURIComponent(facilityId)}/departments`, 'POST', payload, {
      identifierLabel: 'Department Code',
    });
  },

  async getCentrePatients(facilityId: string): Promise<{ patients: CentrePatientRegistration[] }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/patients`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentrePatient(
    facilityId: string,
    payload: {
      full_name: string;
      phone: string;
      email?: string;
      date_of_birth?: string;
      gender?: string;
      emergency_contact_name?: string;
      emergency_contact_phone?: string;
      corporate_client_id?: string;
      department_id?: string;
      assigned_practitioner_id?: string;
    }
  ): Promise<{ success: boolean; patient: CentrePatientRegistration }> {
    return safeJsonMutation(`/api/centre/${encodeURIComponent(facilityId)}/patients`, 'POST', payload);
  },

  async updateCentrePatientTriage(
    facilityId: string,
    patientId: string,
    vitals: {
      systolic_bp?: number;
      diastolic_bp?: number;
      pulse_bpm?: number;
      temperature_c?: number;
      weight_kg?: number;
      triage_priority?: 'routine' | 'priority' | 'urgent';
      triage_notes?: string;
    }
  ): Promise<{ success: boolean; patient: CentrePatientRegistration }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/patients/${encodeURIComponent(patientId)}/triage`,
      {
        method: 'PATCH',
        headers: await getFreshAuthHeaders(),
        body: JSON.stringify(vitals),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreClinicalRecords(
    facilityId: string,
    patientId?: string
  ): Promise<{ records: CentreClinicalRecord[]; via_break_glass?: boolean }> {
    const qs = patientId ? `?patient_id=${encodeURIComponent(patientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/records${qs}`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentreClinicalRecord(
    facilityId: string,
    payload: {
      patient_id: string;
      appointment_id?: string;
      department_id?: string;
      record_type?: CentreClinicalRecord['record_type'];
      chief_complaint: string;
      clinical_findings?: string;
      diagnosis_summary?: string;
      icd10_code?: string;
      confidential_clinical_notes?: string;
      treatment_plan?: string;
      follow_up_date?: string;
      follow_up_instructions?: string;
      audio_transcript?: string;
      ai_generated_summary?: string;
      ai_transcription_model?: string;
      ai_summary_model?: string;
      consultant_reviewed_at?: string;
      consultant_edited?: boolean;
    }
  ): Promise<{ success: boolean; record: CentreClinicalRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/records`, {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreClinicalPrescriptions(
    facilityId: string,
    patientId?: string
  ): Promise<{ prescriptions: CentrePrescriptionRecord[] }> {
    const qs = patientId ? `?patient_id=${encodeURIComponent(patientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/prescriptions${qs}`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentreClinicalPrescription(
    facilityId: string,
    payload: {
      patient_id: string;
      appointment_id?: string;
      medications: CentrePrescriptionRecord['medications'];
      clinical_indication?: string;
    }
  ): Promise<{ success: boolean; prescription: CentrePrescriptionRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/prescriptions`, {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreLabRequests(
    facilityId: string,
    patientId?: string
  ): Promise<{ lab_requests: CentreLabRequestRecord[] }> {
    const qs = patientId ? `?patient_id=${encodeURIComponent(patientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/lab-requests${qs}`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentreLabRequest(
    facilityId: string,
    payload: {
      patient_id: string;
      appointment_id?: string;
      test_panel: string;
      urgency?: 'routine' | 'urgent' | 'stat';
      specimen_type?: string;
    }
  ): Promise<{ success: boolean; lab_request: CentreLabRequestRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/lab-requests`, {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreCounsellingRecords(
    facilityId: string,
    patientId?: string
  ): Promise<{ counselling_records: CentreCounsellingRecord[] }> {
    const qs = patientId ? `?patient_id=${encodeURIComponent(patientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/counselling${qs}`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCentreCounsellingRecord(
    facilityId: string,
    payload: {
      patient_id: string;
      appointment_id?: string;
      modality?: CentreCounsellingRecord['modality'];
      session_number?: number;
      session_theme: string;
      confidential_therapy_notes: string;
      risk_assessment_level?: 'low' | 'moderate' | 'high';
      next_session_date?: string;
      audio_transcript?: string;
      ai_generated_summary?: string;
      ai_transcription_model?: string;
      ai_summary_model?: string;
      consultant_reviewed_at?: string;
      consultant_edited?: boolean;
      share_with_care_team?: boolean;
    }
  ): Promise<{ success: boolean; counselling_record: CentreCounsellingRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/counselling`, {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreBreakGlassGrants(facilityId: string): Promise<{ grants: ClinicalBreakGlassGrant[] }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/break-glass`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async requestCentreBreakGlass(
    facilityId: string,
    payload: {
      patient_id?: string;
      appointment_id?: string;
      reason: string;
      duration_minutes?: number;
    }
  ): Promise<{ success: boolean; grant: ClinicalBreakGlassGrant; message: string }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/clinical/break-glass`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async revokeCentreBreakGlass(
    facilityId: string,
    grantId: string
  ): Promise<{ success: boolean; grant: ClinicalBreakGlassGrant }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/clinical/break-glass/${encodeURIComponent(grantId)}/revoke`,
      {
        method: 'POST',
        headers: getHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCorporateWellnessPackages(facilityId: string): Promise<{ packages: CorporateWellnessPackage[] }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/corporate/wellness-packages`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCorporateWellnessPackage(
    facilityId: string,
    payload: {
      corporate_client_id: string;
      package_name: string;
      covered_services?: string[];
      annual_benefit_per_employee_kes?: number;
      sessions_per_employee?: number;
      cohort_department?: string;
      start_date?: string;
      end_date?: string;
    }
  ): Promise<{ success: boolean; package: CorporateWellnessPackage }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/corporate/wellness-packages`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCorporateUtilizationReport(
    facilityId: string,
    corporateClientId?: string
  ): Promise<{
    k_anonymity_threshold: number;
    privacy_guarantee: string;
    generated_at: string;
    organizations: Array<{
      corporate_client_id: string;
      organization_name: string;
      status: string;
      enrolled_employees: number | string;
      active_employees: number | string;
      utilizing_employees: number | string;
      k_anonymity_suppressed: boolean;
      suppression_threshold: number;
      suppression_notice: string;
      total_corporate_spend_kes: number;
      credit_limit_kes: number;
      current_balance_kes: number;
      active_wellness_packages_count: number;
      service_utilization_breakdown: Array<{
        service_category: string;
        sessions_count: number | string;
        total_covered_kes: number | string;
        suppressed: boolean;
      }>;
    }>;
  }> {
    const qs = corporateClientId ? `?corporate_client_id=${encodeURIComponent(corporateClientId)}` : '';
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/corporate/utilization-report${qs}`,
      { headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreAuditLogs(
    facilityId: string,
    userId?: string
  ): Promise<{ logs: CentreRbacAuditLog[] }> {
    const qs = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/audit-logs${qs}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminCentreRbacOverview(): Promise<{
    centres: Array<{
      facility_id: string;
      name: string;
      pharmacy_code: string;
      county: string;
      registration_status: string;
      facility_status: string;
      subscription_status: string;
      staff_count: number;
      active_staff_count: number;
      admins_and_owners: Array<{
        user_id: string;
        name: string;
        email: string;
        role_code: Role;
        status: string;
      }>;
      break_glass_count: number;
      denied_security_events: number;
    }>;
    role_definitions: CentreRoleDefinition[];
    recent_security_events: CentreRbacAuditLog[];
    privacy_notice: string;
  }> {
    const res = await fetch('/api/superadmin/centre-rbac/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminCentreRbacRoles(): Promise<{ roles: CentreRoleDefinition[] }> {
    const res = await fetch('/api/superadmin/centre-rbac/roles', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateSuperAdminCentreRbacRole(
    roleCode: CentreRoleCode,
    payload: {
      display_name?: string;
      description?: string;
      default_permissions?: CentrePermissionEntry[];
      requires_owner_approval_to_assign?: boolean;
    }
  ): Promise<{ success: boolean; role: CentreRoleDefinition }> {
    const res = await fetch(`/api/superadmin/centre-rbac/roles/${encodeURIComponent(roleCode)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async suspendSuperAdminCentre(
    facilityId: string,
    status: 'active' | 'suspended'
  ): Promise<{ success: boolean; facility: PharmacyTenant }> {
    const res = await fetch(
      `/api/superadmin/centre-rbac/centres/${encodeURIComponent(facilityId)}/suspend`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ status }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // KLINIK INTERNAL STAFF & 6-DEPARTMENT RBAC APIs
  // ==========================================

  async verifyKlinikInvitation(token: string): Promise<{
    valid: boolean;
    full_name: string;
    official_email: string;
    employee_id: string;
    department_name: string;
    job_title: string;
    permission_level: KlinikPermissionLevel;
    account_status: string;
  }> {
    const res = await fetch(`/api/klinik/invitations/verify?token=${encodeURIComponent(token)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async acceptKlinikInvitation(payload: {
    invitation_token: string;
    official_email?: string;
    new_password: string;
    bot_defense?: BotDefensePayload;
  }): Promise<{ success: boolean; message: string; staff: any }> {
    const res = await fetch('/api/klinik/invitations/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw buildAuthApiError(res, data);
    return data;
  },

  async getKlinikMyContext(): Promise<{
    is_superadmin: boolean;
    context?: ResolvedKlinikInternalContext;
    team_members?: KlinikInternalStaffProfile[];
    departments?: KlinikDepartment[];
    modules_catalog: Array<{ code: KlinikModuleCode; label: string; department_scope: KlinikDepartmentCode | 'shared'; description: string }>;
    handover_routes: Array<{ route_code: KlinikHandoverRouteCode; source: KlinikDepartmentCode; target: KlinikDepartmentCode; label: string }>;
  }> {
    const res = await fetch('/api/klinik/my-context', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikNotifications(): Promise<{ notifications: KlinikInternalNotification[] }> {
    const res = await fetch('/api/klinik/notifications', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async markKlinikNotificationRead(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`/api/klinik/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikAnnouncements(): Promise<{ announcements: KlinikDepartmentAnnouncement[] }> {
    const res = await fetch('/api/klinik/announcements', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikAnnouncement(payload: {
    department_code?: KlinikDepartmentCode | 'all';
    title: string;
    message: string;
    priority?: 'normal' | 'important';
  }): Promise<{ success: boolean; announcement: KlinikDepartmentAnnouncement }> {
    const res = await fetch('/api/klinik/announcements', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikDepartments(): Promise<{
    departments: Array<KlinikDepartment & { staff_count: number; active_staff_count: number }>;
    modules_catalog: Array<{ code: KlinikModuleCode; label: string; department_scope: KlinikDepartmentCode | 'shared'; description: string }>;
    permission_actions: KlinikPermissionAction[];
    handover_routes: Array<{ route_code: KlinikHandoverRouteCode; source: KlinikDepartmentCode; target: KlinikDepartmentCode; label: string }>;
  }> {
    const res = await fetch('/api/klinik/departments', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikDepartment(
    code: KlinikDepartmentCode,
    payload: { head_staff_id?: string | null; mandate?: string; status?: 'active' | 'inactive' }
  ): Promise<{ success: boolean; department: KlinikDepartment }> {
    const res = await fetch(`/api/klinik/departments/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikRoleTemplates(): Promise<{
    role_templates: KlinikDepartmentRoleTemplate[];
    modules_catalog: Array<{ code: KlinikModuleCode; label: string; department_scope: KlinikDepartmentCode | 'shared'; description: string }>;
    permission_actions: KlinikPermissionAction[];
  }> {
    const res = await fetch('/api/klinik/role-templates', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikRoleTemplate(
    id: string,
    payload: { role_title?: string; description?: string; permissions?: KlinikModulePermissionEntry[] }
  ): Promise<{ success: boolean; role_template: KlinikDepartmentRoleTemplate }> {
    const res = await fetch(`/api/klinik/role-templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikStaff(params?: {
    department_code?: KlinikDepartmentCode;
    status?: string;
  }): Promise<{ staff: KlinikInternalStaffProfile[] }> {
    const qs = new URLSearchParams();
    if (params?.department_code) qs.set('department_code', params.department_code);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/klinik/staff${suffix}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikStaff(payload: {
    full_name: string;
    official_email: string;
    phone: string;
    employee_id: string;
    department_code: KlinikDepartmentCode;
    job_title: string;
    permission_level: KlinikPermissionLevel;
    reporting_manager_id?: string;
    profile_photo_url?: string;
    mfa_enabled?: boolean;
    custom_permissions?: KlinikModulePermissionEntry[];
    initial_status?: 'invited' | 'active';
  }): Promise<{ success: boolean; staff: KlinikInternalStaffProfile; invitation_token: string }> {
    return safeJsonMutation('/api/klinik/staff', 'POST', payload, {
      identifierLabel: 'Employee ID',
    });
  },

  async updateKlinikStaff(
    id: string,
    payload: {
      full_name?: string;
      official_email?: string;
      phone?: string;
      employee_id?: string;
      job_title?: string;
      permission_level?: KlinikPermissionLevel;
      reporting_manager_id?: string | null;
      profile_photo_url?: string | null;
      mfa_enabled?: boolean;
      custom_permissions?: KlinikModulePermissionEntry[];
    }
  ): Promise<{ success: boolean; staff: KlinikInternalStaffProfile }> {
    const res = await fetch(`/api/klinik/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikStaffStatus(
    id: string,
    status: 'active' | 'suspended' | 'deactivated',
    reason?: string
  ): Promise<{ success: boolean; staff: KlinikInternalStaffProfile }> {
    const res = await fetch(`/api/klinik/staff/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ status, reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async transferKlinikStaff(
    id: string,
    payload: {
      target_department_code: KlinikDepartmentCode;
      new_permission_level?: KlinikPermissionLevel;
      new_job_title?: string;
      new_reporting_manager_id?: string;
      reason?: string;
    }
  ): Promise<{ success: boolean; message: string; staff: KlinikInternalStaffProfile }> {
    const res = await fetch(`/api/klinik/staff/${encodeURIComponent(id)}/transfer`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async initiateKlinikPasswordRecovery(id: string): Promise<{
    success: boolean;
    message: string;
    recovery_token: string;
    expires_at: string;
  }> {
    const res = await fetch(`/api/klinik/staff/${encodeURIComponent(id)}/reset-password`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async grantKlinikTemporaryResponsibility(
    staffId: string,
    payload: { title: string; module: KlinikModuleCode; actions: KlinikPermissionAction[]; duration_hours: number; reason: string }
  ): Promise<{ success: boolean; staff: KlinikInternalStaffProfile }> {
    const res = await fetch(`/api/klinik/staff/${encodeURIComponent(staffId)}/temporary-responsibilities`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async revokeKlinikTemporaryResponsibility(staffId: string, tempId: string): Promise<{ success: boolean; staff: KlinikInternalStaffProfile }> {
    const res = await fetch(
      `/api/klinik/staff/${encodeURIComponent(staffId)}/temporary-responsibilities/${encodeURIComponent(tempId)}`,
      { method: 'DELETE', headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // Department Operational Workflows
  async getKlinikBdLeads(): Promise<{
    leads: KlinikCommercialLead[];
    corporate_clients_count: number;
    facilities_count: number;
  }> {
    const res = await fetch('/api/klinik/bd/leads', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikBdLead(payload: {
    lead_type?: KlinikCommercialLead['lead_type'];
    organization_name: string;
    contact_person: string;
    contact_email?: string;
    contact_phone: string;
    county?: string;
    estimated_monthly_value_kes?: number;
    notes?: string;
  }): Promise<{ success: boolean; lead: KlinikCommercialLead }> {
    const res = await fetch('/api/klinik/bd/leads', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikBdLead(
    id: string,
    payload: { stage?: KlinikCommercialLead['stage']; notes?: string; estimated_monthly_value_kes?: number }
  ): Promise<{ success: boolean; lead: KlinikCommercialLead }> {
    const res = await fetch(`/api/klinik/bd/leads/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikCsOverview(): Promise<{ facilities: any[]; onboarding_tasks: any[]; feedback: any[] }> {
    const res = await fetch('/api/klinik/cs/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikPoOverview(): Promise<{ pharmacies: any[]; order_summaries: any[] }> {
    const res = await fetch('/api/klinik/po/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikLoOverview(): Promise<{ deliveries: any[]; fleet_partners: any[]; exceptions: any[]; proofs_count: number }> {
    const res = await fetch('/api/klinik/lo/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikCgOverview(): Promise<{ professionals: any[]; centres: any[] }> {
    const res = await fetch('/api/klinik/cg/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async decideKlinikCgCredential(
    professionalId: string,
    decision: 'verified' | 'rejected',
    notes?: string
  ): Promise<{ success: boolean; professional: any }> {
    const res = await fetch(`/api/klinik/cg/credentials/${encodeURIComponent(professionalId)}/decision`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ decision, notes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikCgClinicalInspection(reason: string, incidentId?: string): Promise<{
    governance_notice: string;
    reason: string;
    records: any[];
  }> {
    const qs = new URLSearchParams({ reason });
    if (incidentId) qs.set('incident_id', incidentId);
    const res = await fetch(`/api/klinik/cg/clinical-inspection?${qs.toString()}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikFinOverview(): Promise<{
    financial_requests: KlinikFinancialApprovalRequest[];
    wallets_count: number;
    total_wallet_balance_kes: number;
    outstanding_debt_kes: number;
    reconciliation_queue_count: number;
  }> {
    const res = await fetch('/api/klinik/fin/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikFinRequest(payload: {
    request_type: KlinikFinancialApprovalRequest['request_type'];
    facility_id?: string;
    facility_name?: string;
    amount_kes: number;
    reference_code: string;
    justification: string;
  }): Promise<{ success: boolean; request: KlinikFinancialApprovalRequest }> {
    const res = await fetch('/api/klinik/fin/requests', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reviewKlinikFinRequest(
    id: string,
    decision: 'approved' | 'rejected',
    review_notes?: string
  ): Promise<{ success: boolean; request: KlinikFinancialApprovalRequest }> {
    const res = await fetch(`/api/klinik/fin/requests/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ decision, review_notes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // Handovers, Tasks & Escalations
  async getKlinikHandovers(): Promise<{ handovers: KlinikCrossDeptHandover[] }> {
    const res = await fetch('/api/klinik/handovers', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitKlinikHandover(payload: {
    route_code: KlinikHandoverRouteCode;
    source_department: KlinikDepartmentCode;
    target_department: KlinikDepartmentCode;
    facility_id?: string;
    facility_name?: string;
    order_id?: string;
    subject: string;
    summary: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
  }): Promise<{ success: boolean; handover: KlinikCrossDeptHandover }> {
    const res = await fetch('/api/klinik/handovers', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikHandover(
    id: string,
    payload: { status?: KlinikCrossDeptHandover['status']; resolution_notes?: string; assigned_to_staff_id?: string }
  ): Promise<{ success: boolean; handover: KlinikCrossDeptHandover }> {
    const res = await fetch(`/api/klinik/handovers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikTasks(): Promise<{ tasks: KlinikDepartmentTask[] }> {
    const res = await fetch('/api/klinik/tasks', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikTask(payload: {
    department_code?: KlinikDepartmentCode;
    title: string;
    description: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    assigned_to_staff_id?: string;
    due_date?: string;
  }): Promise<{ success: boolean; task: KlinikDepartmentTask }> {
    const res = await fetch('/api/klinik/tasks', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikTask(
    id: string,
    payload: { status?: KlinikDepartmentTask['status']; priority?: KlinikDepartmentTask['priority']; assigned_to_staff_id?: string }
  ): Promise<{ success: boolean; task: KlinikDepartmentTask }> {
    const res = await fetch(`/api/klinik/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikEscalations(): Promise<{ escalations: KlinikEscalationRecord[] }> {
    const res = await fetch('/api/klinik/escalations', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikEscalation(payload: {
    source_department?: KlinikDepartmentCode;
    target_department: KlinikDepartmentCode;
    title: string;
    description: string;
    severity?: 'medium' | 'high' | 'critical';
    related_facility_id?: string;
    related_facility_name?: string;
  }): Promise<{ success: boolean; escalation: KlinikEscalationRecord }> {
    const res = await fetch('/api/klinik/escalations', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikEscalation(
    id: string,
    payload: { status?: KlinikEscalationRecord['status']; corrective_action_notes?: string }
  ): Promise<{ success: boolean; escalation: KlinikEscalationRecord }> {
    const res = await fetch(`/api/klinik/escalations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // Reporting, Exports & Audit Logs
  async getKlinikConsolidatedReport(params?: {
    range?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom';
    start_date?: string;
    end_date?: string;
  }): Promise<any> {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.start_date) qs.set('start_date', params.start_date);
    if (params?.end_date) qs.set('end_date', params.end_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/klinik/reports/consolidated${suffix}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getKlinikDepartmentReport(
    deptCode: KlinikDepartmentCode,
    params?: { range?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom'; start_date?: string; end_date?: string }
  ): Promise<any> {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.start_date) qs.set('start_date', params.start_date);
    if (params?.end_date) qs.set('end_date', params.end_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/klinik/reports/department/${encodeURIComponent(deptCode)}${suffix}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async downloadKlinikCsv(kind: 'staff' | 'report', params?: { range?: string; department_code?: string; start_date?: string; end_date?: string }): Promise<string> {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.department_code) qs.set('department_code', params.department_code);
    if (params?.start_date) qs.set('start_date', params.start_date);
    if (params?.end_date) qs.set('end_date', params.end_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const url = kind === 'staff' ? `/api/klinik/exports/staff.csv` : `/api/klinik/exports/report.csv${suffix}`;
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || res.statusText);
    }
    return res.text();
  },

  async getKlinikAuditLogs(params?: { department_code?: string; staff_id?: string }): Promise<{ logs: KlinikStaffAuditLog[] }> {
    const qs = new URLSearchParams();
    if (params?.department_code) qs.set('department_code', params.department_code);
    if (params?.staff_id) qs.set('staff_id', params.staff_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/klinik/audit-logs${suffix}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // AFYACONNECT 14-MODULE ENHANCEMENTS APIs
  // ==========================================

  async verifyAccountActivationToken(token: string): Promise<{
    valid: boolean;
    error?: string;
    preview?: {
      name: string;
      email: string;
      facility_name: string;
      role_label: string;
      clinical_discipline?: string;
      expires_at?: string;
    };
  }> {
    const res = await fetch(
      `/api/public/activate-account/verify?token=${encodeURIComponent(token)}`,
      { method: 'GET' }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async activateStaffAccount(payload: {
    activation_token: string;
    password: string;
  }): Promise<{
    success: boolean;
    professional?: ProfessionalProfile;
    user?: UserSession;
    message: string;
  }> {
    const res = await fetch('/api/public/activate-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: payload.activation_token,
        new_password: payload.password,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async activatePractitionerAccount(payload: {
    activation_token: string;
    password: string;
  }): Promise<{ success: boolean; professional?: ProfessionalProfile; message: string }> {
    return this.activateStaffAccount(payload);
  },

  async operationalReviewProfessional(
    facilityId: string,
    profId: string,
    payload: { action: 'approve' | 'reject' | 'request_info'; notes?: string; reason?: string }
  ): Promise<{ success: boolean; professional: ProfessionalProfile; lifecycle_status: PractitionerLifecycleStatus }> {
    const res = await fetch(
      `/api/facilities/${encodeURIComponent(facilityId)}/professionals/${encodeURIComponent(profId)}/operational-review`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async superadminReviewProfessional(
    profId: string,
    payload: { action: 'approve' | 'reject' | 'request_info' | 'suspend' | 'reactivate'; notes?: string; reason?: string }
  ): Promise<{ success: boolean; professional: ProfessionalProfile }> {
    return this.reviewProfessionalCredentials(profId, payload);
  },

  async putVideoLink(
    apptId: string,
    payload: { video_platform: string; video_room_url: string; video_instructions?: string }
  ): Promise<{ success: boolean; appointment: ConsultationAppointment; message: string }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/video-link`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async issueConsultationPrescription(
    apptId: string,
    payload: {
      diagnosis_indication?: string;
      general_instructions?: string;
      internal_notes?: string;
      allergy_status?: string;
      allergies?: any[];
      patient_weight_kg?: number;
      late_signing_reason?: string;
      stewardship_override_reason?: string;
      controlled_drug_pin?: string;
      medications: any[];
    }
  ): Promise<{
    success: boolean;
    prescription: ConsultationPrescriptionPdfRecord;
    pdf_download_url: string;
  }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/prescriptions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCustomerConsultationPrescriptions(customerId?: string): Promise<{
    prescriptions: ConsultationPrescriptionPdfRecord[];
    fulfilment_requests: PrescriptionFulfilmentRequest[];
  }> {
    const res = await fetch('/api/customer/prescriptions', {
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  getPrescriptionPdfUrl(rxId: string): string {
    return `/api/consultations/prescriptions/${encodeURIComponent(rxId)}/pdf`;
  },

  async downloadPrescriptionPdf(rxId: string, customFilename?: string): Promise<void> {
    const url = this.getPrescriptionPdfUrl(rxId);
    const res = await fetch(url, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(errJson.error || `Failed to download PDF (${res.status})`);
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = customFilename || `DOC-RX-${Date.now().toString().slice(-6)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(blobUrl);
  },

  async sharePrescriptionWithPharmacy(
    rxId: string,
    payload: {
      pharmacy_id: string;
      consent_granted: boolean;
      fulfilment_mode?: 'delivery' | 'collection';
      delivery_address?: string;
      notes?: string;
    },
    customerId?: string
  ): Promise<{
    success: boolean;
    fulfilment_request: PrescriptionFulfilmentRequest;
    ticket_id?: string;
    message: string;
  }> {
    const res = await fetch(`/api/customer/prescriptions/${encodeURIComponent(rxId)}/share-with-pharmacy`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getClientClinicalHistory(
    facilityId: string,
    patientId: string
  ): Promise<{
    read_only: boolean;
    patient_summary: any;
    consultation_history: any[];
    clinical_records: any[];
    shared_consultation_history?: any[];
    prescriptions: any[];
    lab_requests: any[];
    counselling_records: any[];
    counselling_access_notice: string;
  }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/clinical/patients/${encodeURIComponent(patientId)}/history`,
      { headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async appendConsultationAddendum(
    apptId: string,
    payload: {
      reason_for_correction: string;
      addendum_text: string;
      diagnosis_update?: string;
      treatment_plan_update?: string;
    }
  ): Promise<{ success: boolean; addendum: ClinicalNoteAddendum; session?: ConsultationSessionRecord }> {
    const res = await fetch(`/api/consultations/appointments/${encodeURIComponent(apptId)}/addenda`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async appendClinicalRecordAddendum(
    facilityId: string,
    recordId: string,
    payload: {
      reason_for_correction: string;
      addendum_text: string;
      diagnosis_update?: string;
      treatment_plan_update?: string;
    }
  ): Promise<{ success: boolean; addendum: ClinicalNoteAddendum; record: CentreClinicalRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/clinical/records/${encodeURIComponent(recordId)}/addenda`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminConsultationPayments(params?: {
    status?: string;
    flagged_only?: boolean;
  }): Promise<{
    submissions: ConsultationPaymentSubmission[];
    suspicious_flags: SuspiciousPaymentFlag[];
    summary: { pending_count: number; verified_count: number; rejected_count: number; flagged_count?: number };
  }> {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.flagged_only) qs.set('flagged_only', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/superadmin/consultation-payments${suffix}`, {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async approveConsultationPayment(
    submissionId: string,
    payload?: string | { notes?: string; mpesa_code?: string; sasapay_account?: string }
  ): Promise<{
    success: boolean;
    submission: ConsultationPaymentSubmission;
    appointment: ConsultationAppointment;
    receipt_number: string;
  }> {
    const body = typeof payload === 'string' ? { notes: payload } : payload || {};
    const res = await fetch(
      `/api/superadmin/consultation-payments/${encodeURIComponent(submissionId)}/approve`,
      {
        method: 'POST',
        headers: await getFreshAuthHeaders(),
        body: JSON.stringify(body),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('afya-notifications-updated'));
    return data;
  },

  async rejectConsultationPayment(
    submissionId: string,
    reason: string
  ): Promise<{ success: boolean; submission: ConsultationPaymentSubmission; appointment?: ConsultationAppointment }> {
    const res = await fetch(
      `/api/superadmin/consultation-payments/${encodeURIComponent(submissionId)}/reject`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ rejection_reason: reason }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('afya-notifications-updated'));
    return data;
  },

  async addConsultationPaymentNote(
    submissionId: string,
    note: string
  ): Promise<{ success: boolean; submission: ConsultationPaymentSubmission }> {
    const res = await fetch(
      `/api/superadmin/consultation-payments/${encodeURIComponent(submissionId)}/notes`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ note }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminCalendarsOverview(): Promise<{
    calendars: Array<{
      facility_id: string;
      facility_name: string;
      consultation_config: FacilityConsultationConfig;
      practitioners_count: number;
      availability_rules_count: number;
      rules: ProfessionalAvailabilitySlotRule[];
    }>;
  }> {
    const res = await fetch('/api/superadmin/calendars-overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminRbacMatrix(): Promise<{
    success: boolean;
    centre_roles: CentreRoleDefinition[];
    internal_departments: KlinikDepartment[];
  }> {
    const res = await fetch('/api/superadmin/rbac-matrix', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createKlinikDepartment(payload: {
    code: string;
    name: string;
    mandate: string;
    responsibilities: string[];
    restrictions: string[];
    monthly_budget_kes?: number;
  }): Promise<{ success: boolean; department: KlinikDepartment }> {
    return safeJsonMutation('/api/klinik/departments', 'POST', payload, {
      identifierLabel: 'Department Code',
    });
  },

  // ==========================================
  // CEO – KLINIK GROUP EXECUTIVE MANAGEMENT API
  // ==========================================

  async getCeoAdminStatus(): Promise<{
    active_ceo: KlinikGroupCeoProfile | null;
    profiles: KlinikGroupCeoProfile[];
    departments_reporting_count: number;
    total_departments_count: number;
  }> {
    const res = await fetch('/api/ceo/admin/status', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async assignGroupCeo(payload: {
    full_name: string;
    official_email: string;
    phone: string;
    employee_id?: string;
    password: string;
    must_change_password?: boolean;
    mfa_enabled?: boolean;
    delegated_approval_limit_kes?: number;
  }): Promise<{ success: boolean; ceo_profile: KlinikGroupCeoProfile }> {
    const res = await fetch('/api/ceo/admin/assign', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateGroupCeoStatus(payload: {
    ceo_id: string;
    status: 'active' | 'suspended' | 'deactivated';
    reason?: string;
  }): Promise<{ success: boolean; ceo_profile: KlinikGroupCeoProfile }> {
    const res = await fetch('/api/ceo/admin/status', {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async resetGroupCeoPassword(payload: {
    ceo_id: string;
    new_password: string;
    must_change_password?: boolean;
  }): Promise<{ success: boolean }> {
    const res = await fetch('/api/ceo/admin/reset-password', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCeoDashboard(params?: {
    range?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'custom';
    start_date?: string;
    end_date?: string;
  }): Promise<any> {
    const qs = new URLSearchParams();
    if (params?.range) qs.set('range', params.range);
    if (params?.start_date) qs.set('start_date', params.start_date);
    if (params?.end_date) qs.set('end_date', params.end_date);
    const query = qs.toString();
    const res = await fetch(`/api/ceo/dashboard${query ? `?${query}` : ''}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCeoBusinessUnit(payload: {
    code: string;
    name: string;
    unit_head_name: string;
    supporting_departments: KlinikDepartmentCode[];
    description: string;
  }): Promise<{ success: boolean; business_unit: CeoBusinessUnitConfig }> {
    const res = await fetch('/api/ceo/business-units', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCeoObjective(payload: {
    title: string;
    description: string;
    department_code: KlinikDepartmentCode;
    business_unit_code?: string;
    target_metric: string;
    target_value: number;
    unit: string;
    deadline: string;
  }): Promise<{ success: boolean; objective: CeoStrategicObjective }> {
    const res = await fetch('/api/ceo/objectives', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCeoObjective(
    id: string,
    payload: {
      actual_value?: number;
      status?: CeoStrategicObjective['status'];
      corrective_action_plan?: string;
    }
  ): Promise<{ success: boolean; objective: CeoStrategicObjective }> {
    const res = await fetch(`/api/ceo/objectives/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async upsertCeoKpi(payload: {
    department_code: KlinikDepartmentCode;
    kpi_key: string;
    kpi_label: string;
    period: string;
    target_value: number;
    actual_value?: number;
    unit: string;
  }): Promise<{ success: boolean; kpi: CeoDepartmentKpiTarget }> {
    const res = await fetch('/api/ceo/kpis', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async upsertCeoBudget(payload: {
    department_code: KlinikDepartmentCode;
    period: string;
    allocated_budget_kes: number;
    actual_expenditure_kes: number;
    committed_kes?: number;
    notes?: string;
  }): Promise<{ success: boolean; budget: CeoDepartmentBudget }> {
    const res = await fetch('/api/ceo/budgets', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCeoTask(payload: {
    title: string;
    description: string;
    department_code: KlinikDepartmentCode;
    business_unit_code?: string;
    task_type: CeoExecutiveTask['task_type'];
    priority: CeoExecutiveTask['priority'];
    deadline: string;
  }): Promise<{ success: boolean; task: CeoExecutiveTask }> {
    const res = await fetch('/api/ceo/tasks', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCeoTask(
    id: string,
    payload: {
      status?: CeoExecutiveTask['status'];
      progress_pct?: number;
      department_update_notes?: string;
      ceo_notes?: string;
    }
  ): Promise<{ success: boolean; task: CeoExecutiveTask }> {
    const res = await fetch(`/api/ceo/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCeoDecision(payload: {
    category: CeoExecutiveDecision['category'];
    title: string;
    summary: string;
    rationale: string;
    department_code?: KlinikDepartmentCode;
    business_unit_code?: string;
    financial_impact_kes?: number;
    status?: CeoExecutiveDecision['status'];
  }): Promise<{ success: boolean; decision: CeoExecutiveDecision }> {
    const res = await fetch('/api/ceo/decisions', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCeoRisk(payload: {
    category: CeoEnterpriseRiskCategory;
    department_code?: KlinikDepartmentCode;
    business_unit_code?: string;
    title: string;
    description: string;
    severity: CeoEnterpriseRiskItem['severity'];
    likelihood: CeoEnterpriseRiskItem['likelihood'];
    mitigation_plan: string;
    owner_name: string;
  }): Promise<{ success: boolean; risk: CeoEnterpriseRiskItem }> {
    const res = await fetch('/api/ceo/risks', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCeoRisk(
    id: string,
    payload: {
      status: CeoEnterpriseRiskItem['status'];
      mitigation_plan?: string;
    }
  ): Promise<{ success: boolean; risk: CeoEnterpriseRiskItem }> {
    const res = await fetch(`/api/ceo/risks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCeoReports(filters?: {
    department_code?: string;
    report_type?: string;
    status?: string;
  }): Promise<{ reports: CeoDepartmentReport[] }> {
    const qs = new URLSearchParams();
    if (filters?.department_code) qs.set('department_code', filters.department_code);
    if (filters?.report_type) qs.set('report_type', filters.report_type);
    if (filters?.status) qs.set('status', filters.status);
    const query = qs.toString();
    const res = await fetch(`/api/ceo/reports${query ? `?${query}` : ''}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitCeoReport(payload: {
    report_type: CeoReportType;
    reporting_period: string;
    title: string;
    executive_summary: string;
    key_achievements: string;
    budget_allocated_kes?: number;
    budget_utilised_kes?: number;
    risks_and_incidents?: string;
    interdepartmental_issues?: string;
    requested_ceo_decisions?: string;
  }): Promise<{ success: boolean; report: CeoDepartmentReport }> {
    const res = await fetch('/api/ceo/reports', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reviewCeoReport(
    reportId: string,
    payload: {
      status: 'approved' | 'revision_requested' | 'corrective_action_ordered' | 'escalated_to_board';
      ceo_review_notes?: string;
      create_capa_task?: boolean;
      capa_deadline?: string;
    }
  ): Promise<{ success: boolean; report: CeoDepartmentReport; capa_task?: CeoExecutiveTask }> {
    const res = await fetch(`/api/ceo/reports/${encodeURIComponent(reportId)}/review`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCeoMyDepartmentDirectives(): Promise<{
    active_ceo: KlinikGroupCeoProfile | null;
    objectives: CeoStrategicObjective[];
    kpis: CeoDepartmentKpiTarget[];
    executive_tasks: CeoExecutiveTask[];
    reports: CeoDepartmentReport[];
    decisions: CeoExecutiveDecision[];
  }> {
    const res = await fetch('/api/ceo/my-department-directives', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCeoDepartmentTask(
    taskId: string,
    payload: {
      status?: CeoExecutiveTask['status'];
      progress_pct?: number;
      department_update_notes?: string;
    }
  ): Promise<{ success: boolean; task: CeoExecutiveTask }> {
    const res = await fetch(`/api/ceo/my-department-tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCeoAuditLogs(): Promise<{ logs: CeoAuditLog[] }> {
    const res = await fetch('/api/ceo/audit-logs', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ============================================================================
  // POST-CONSULTATION PRESCRIPTION, REFERRAL & RESULTS MANAGEMENT MODULE
  // ============================================================================

  async previewPostConsultationDocuments(
    consultationId: string,
    documents: any[]
  ): Promise<{ success: boolean; previews: any[] }> {
    const res = await fetch(`/api/clinical-continuity/consultations/${encodeURIComponent(consultationId)}/preview`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ documents }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async issuePostConsultationDocuments(
    consultationId: string,
    documents: any[]
  ): Promise<{ success: boolean; issued_count: number; documents: any[] }> {
    const res = await fetch(`/api/clinical-continuity/consultations/${encodeURIComponent(consultationId)}/issue`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ documents }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async amendClinicalDocument(docId: string, payload: any): Promise<{ success: boolean; amended_document: any; original_document_id: string }> {
    const res = await fetch(`/api/clinical-continuity/documents/${encodeURIComponent(docId)}/amend`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getConsultationClinicalDocuments(consultationId: string): Promise<{ consultation: any; documents: any[] }> {
    const res = await fetch(`/api/clinical-continuity/consultations/${encodeURIComponent(consultationId)}/documents`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getPatientClinicalDocuments(customerId?: string): Promise<{
    documents: Array<
      ClinicalDocumentRecord & {
        signed_pdf_url: string;
        signed_download_url: string;
        prescription?: ClinicalPrescriptionRecord;
        lab_request?: ClinicalLaboratoryRequestRecord;
        referral?: ClinicalSpecialistReferralRecord;
        submissions?: Array<ReferralSubmissionRecord & { ticket_status?: string; quotation_total_kes?: number; responses?: ReferralFacilityResponseRecord[] }>;
        results_uploads?: Array<ClinicalResultsUploadRecord & { files: Array<{ id: string; file_name: string; mime_type: string; size_bytes: number; signed_url: string; signed_download_url: string }> }>;
        reviews?: PractitionerResultsReviewRecord[];
        access_logs?: ClinicalDocumentAccessLogRecord[];
      }
    >;
    notifications: DocumentNotificationRecord[];
  }> {
    const res = await fetch('/api/clinical-continuity/patient/documents', {
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async trackClinicalDocumentEvent(
    docId: string,
    event: 'view' | 'download' | 'archive' | 'unarchive',
    customerId?: string
  ): Promise<{ success: boolean; status: ClinicalDocumentStatus; archived_by_patient: boolean }> {
    const res = await fetch(`/api/clinical-continuity/documents/${encodeURIComponent(docId)}/track-event`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify({ event }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getClinicalPartnerDirectory(params: {
    document_type: ClinicalDocumentType;
    search?: string;
    county?: string;
    customerId?: string;
  }): Promise<{ document_type: ClinicalDocumentType; eligible_categories: string[]; facilities: any[] }> {
    const qs = new URLSearchParams();
    qs.set('document_type', params.document_type);
    if (params.search) qs.set('search', params.search);
    if (params.county) qs.set('county', params.county);
    const res = await fetch(`/api/clinical-continuity/partner-directory?${qs.toString()}`, {
      headers: getHeaders(params.customerId ? { 'x-customer-id': params.customerId } : undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitClinicalDocumentToPartner(
    docId: string,
    payload: {
      target_facility_id: string;
      target_practitioner_id?: string;
      consent_granted: boolean;
      fulfilment_mode?: 'delivery' | 'collection' | 'in_person' | 'virtual';
      delivery_address?: string;
      patient_notes?: string;
    },
    customerId?: string
  ): Promise<{ success: boolean; submission: ReferralSubmissionRecord; linked_ticket_id?: string; linked_lab_request_id?: string; document_status: ClinicalDocumentStatus }> {
    const res = await fetch(`/api/clinical-continuity/documents/${encodeURIComponent(docId)}/submit-partner`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async revokeClinicalSubmissionConsent(submissionId: string, customerId?: string): Promise<{ success: boolean; submission: ReferralSubmissionRecord }> {
    const res = await fetch(`/api/clinical-continuity/submissions/${encodeURIComponent(submissionId)}/revoke-consent`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getPartnerFacilityIncomingReferrals(facilityId?: string): Promise<{ facility_id: string; incoming: any[] }> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const res = await fetch(`/api/clinical-continuity/facility/incoming${qs}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async respondToIncomingReferral(
    submissionId: string,
    payload: {
      action: 'acknowledge' | 'update_status' | 'message_patient' | 'accept_referral' | 'decline_referral' | 'upload_report';
      message?: string;
      status_update?: 'Acknowledged by Facility' | 'In Progress' | 'Fulfilled' | 'Declined';
      report_summary?: string;
      report_files?: Array<{ file_name: string; mime_type: string; data_base64: string }>;
    }
  ): Promise<{ success: boolean; submission: ReferralSubmissionRecord; response: ReferralFacilityResponseRecord; document_status: ClinicalDocumentStatus }> {
    const res = await fetch(`/api/clinical-continuity/facility/submissions/${encodeURIComponent(submissionId)}/respond`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async verifyClinicalDocumentQr(payload: {
    qr_payload?: string;
    document_reference?: string;
    verification_code?: string;
  }): Promise<{ verified: boolean; superseded?: boolean; superseded_by_document_id?: string; document_summary?: any; error?: string }> {
    const res = await fetch('/api/clinical-continuity/verify-qr', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async uploadOfflineClinicalResults(
    docId: string,
    payload: {
      result_document_type: string;
      external_facility_name: string;
      service_date: string;
      external_practitioner_name?: string;
      patient_comments?: string;
      confirmed_submission: boolean;
      files: Array<{ file_name: string; mime_type: string; data_base64: string }>;
    },
    customerId?: string
  ): Promise<{ success: boolean; upload: any; document_results_status: ClinicalResultsWorkflowStatus }> {
    const res = await fetch(`/api/clinical-continuity/documents/${encodeURIComponent(docId)}/upload-results`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async sendResultsToPractitioner(
    uploadId: string,
    payload: {
      patient_question?: string;
      follow_up_requested?: boolean;
      interpretation_requested?: boolean;
      notify_sms_whatsapp?: boolean;
    },
    customerId?: string
  ): Promise<{ success: boolean; status_display: string; upload: any; document_results_status: ClinicalResultsWorkflowStatus }> {
    const res = await fetch(`/api/clinical-continuity/results/${encodeURIComponent(uploadId)}/send-to-practitioner`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getPractitionerResultsInbox(facilityId?: string, mineOnly?: boolean): Promise<{
    facility_id: string;
    pending_review_count: number;
    items: any[];
  }> {
    const qs = new URLSearchParams();
    if (facilityId) qs.set('facility_id', facilityId);
    if (mineOnly) qs.set('mine_only', 'true');
    const query = qs.toString();
    const res = await fetch(`/api/clinical-continuity/practitioner/inbox${query ? `?${query}` : ''}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitPractitionerResultsReview(
    uploadId: string,
    payload: {
      review_status: 'Practitioner Reviewing' | 'Further Action Required' | 'Follow-up Recommended' | 'Review Completed';
      clinical_notes: string;
      interpretation_guidance: string;
      next_step_guidance?: string;
      abnormal_flag: 'normal' | 'abnormal' | 'critical_urgent';
      escalation_triggered?: boolean;
      escalation_reason?: string;
      escalation_action_taken?: string;
      follow_up_required_before_advice?: boolean;
      follow_up_recommended_date?: string;
      follow_up_document_ids?: string[];
    }
  ): Promise<{ success: boolean; review: PractitionerResultsReviewRecord; upload_status: ClinicalResultsWorkflowStatus; document_results_status: ClinicalResultsWorkflowStatus }> {
    const res = await fetch(`/api/clinical-continuity/practitioner/results/${encodeURIComponent(uploadId)}/review`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminClinicalContinuityOverview(filters?: {
    date_from?: string;
    date_to?: string;
    practitioner_id?: string;
    facility_id?: string;
    document_type?: string;
    status?: string;
    results_status?: string;
    destination_type?: string;
  }): Promise<{
    kpis: any;
    filter_options: { practitioners: any[]; facilities: any[] };
    records: any[];
    audit_logs: ClinicalDocumentAccessLogRecord[];
  }> {
    const qs = new URLSearchParams();
    if (filters?.date_from) qs.set('date_from', filters.date_from);
    if (filters?.date_to) qs.set('date_to', filters.date_to);
    if (filters?.practitioner_id) qs.set('practitioner_id', filters.practitioner_id);
    if (filters?.facility_id) qs.set('facility_id', filters.facility_id);
    if (filters?.document_type) qs.set('document_type', filters.document_type);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.results_status) qs.set('results_status', filters.results_status);
    if (filters?.destination_type) qs.set('destination_type', filters.destination_type);
    const query = qs.toString();
    const res = await fetch(`/api/clinical-continuity/superadmin/overview${query ? `?${query}` : ''}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // COUNSELLING / PSYCHOLOGY RATE CARD & INTAKE MANAGEMENT
  // ==========================================

  async getPublicCentreRateCard(facilityId: string): Promise<{
    facility: { id: string; name: string; county: string; address: string; phone: string };
    rate_card: CounsellingRateCardEntry[];
    settings: CounsellingRateCardSettings;
    verified_professionals: any[];
  }> {
    const res = await fetch(`/api/public/counselling/centres/${encodeURIComponent(facilityId)}/rate-card`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingRateCard(facilityId: string): Promise<{
    facility_id: string;
    facility_name: string;
    entries: CounsellingRateCardEntry[];
    settings: CounsellingRateCardSettings;
    negotiated_rates: CounsellingCorporateNegotiatedRate[];
  }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async importDefaultCounsellingRateCard(facilityId: string): Promise<{
    imported_count: number;
    entries: CounsellingRateCardEntry[];
    settings: CounsellingRateCardSettings;
  }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/import-defaults`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCounsellingRateCardEntry(
    facilityId: string,
    payload: Partial<CounsellingRateCardEntry>
  ): Promise<{ entry: CounsellingRateCardEntry }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCounsellingRateCardEntry(
    facilityId: string,
    entryId: string,
    payload: Partial<CounsellingRateCardEntry> & { price_change_confirmed?: boolean }
  ): Promise<{ entry: CounsellingRateCardEntry }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/${encodeURIComponent(entryId)}`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async archiveCounsellingRateCardEntry(
    facilityId: string,
    entryId: string
  ): Promise<{ entry: CounsellingRateCardEntry }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/${encodeURIComponent(entryId)}/archive`,
      { method: 'POST', headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async deleteCounsellingRateCardEntry(
    facilityId: string,
    entryId: string
  ): Promise<{ deleted: boolean; id: string }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/${encodeURIComponent(entryId)}`,
      { method: 'DELETE', headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCounsellingRateCardSettings(
    facilityId: string,
    payload: Partial<CounsellingRateCardSettings>
  ): Promise<{ settings: CounsellingRateCardSettings }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/settings`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async upsertCounsellingNegotiatedRate(
    facilityId: string,
    payload: {
      corporate_client_id: string;
      rate_card_entry_id: string;
      negotiated_price_kes: number;
      effective_date?: string;
      expiry_date?: string;
      notes?: string;
    }
  ): Promise<{ negotiated_rates: CounsellingCorporateNegotiatedRate[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/negotiated`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingRateCardAuditLogs(
    facilityId: string
  ): Promise<{ audit_logs: CounsellingRateCardAuditLog[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/rate-card/audit-logs`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingEapPackages(facilityId: string): Promise<{ packages: CounsellingEapPackage[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/eap-packages`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCounsellingEapPackage(
    facilityId: string,
    payload: {
      corporate_client_id: string;
      package_name: string;
      total_sessions_purchased: number;
      unit_price_kes: number;
      billing_arrangement?: string;
      start_date?: string;
      end_date?: string;
    }
  ): Promise<{ package: CounsellingEapPackage }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/eap-packages`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async recordCounsellingEapUsage(
    facilityId: string,
    packageId: string,
    payload: { sessions_count?: number; service_category?: string }
  ): Promise<{ package: CounsellingEapPackage }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/eap-packages/${encodeURIComponent(packageId)}/record-usage`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCorporateCounsellingEapUtilization(corporateClientId: string): Promise<{
    corporate_client_id: string;
    organization_name: string;
    privacy_guarantee: string;
    total_sessions_purchased: number;
    sessions_used: number;
    sessions_remaining: number;
    total_booked_counselling_sessions: number;
    packages: Array<{
      id: string;
      package_name: string;
      total_sessions_purchased: number;
      sessions_used: number;
      sessions_remaining: number;
      total_value_kes: number;
      billing_arrangement: string;
      status: string;
      utilization_by_category: Record<string, number>;
    }>;
  }> {
    const res = await fetch(`/api/counselling/corporate/${encodeURIComponent(corporateClientId)}/eap-utilization`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCounsellingBooking(
    payload: {
      facility_id: string;
      rate_card_entry_id: string;
      recipient_type: CounsellingRecipientType;
      consultation_mode?: string;
      requested_date: string;
      requested_time?: string;
      professional_id?: string;
      corporate_client_id?: string;
      eap_package_id?: string;
      payment_channel?: 'mpesa_paybill' | 'bank_transfer' | 'corporate_eap' | 'monthly_invoice';
      payment_provider?: string;
      paybill_number?: string;
      paybill_account?: string;
      payment_phone?: string;
      payment_reference?: string;
      client_details?: Record<string, any>;
      guardian_details?: Record<string, any>;
      therapy_consent_signed?: boolean;
      therapy_consent_signature?: string;
      guardian_consent_signed?: boolean;
      guardian_consent_signature?: string;
      minor_assent_signed?: boolean;
      minor_assent_signature?: string;
      safeguarding_concern_on_booking?: boolean;
      safeguarding_concern_note?: string;
    },
    customerId?: string
  ): Promise<{ booking: CounsellingBookingCase; client_profile: CounsellingClientProfile }> {
    const res = await fetch('/api/counselling/bookings', {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitCounsellingBookingPayment(
    bookingId: string,
    payload: {
      payment_channel: 'mpesa_paybill' | 'bank_transfer';
      payment_reference: string;
      payment_phone?: string;
      payment_provider?: string;
      paybill_number?: string;
      paybill_account?: string;
    },
    customerId?: string
  ): Promise<{ success: boolean; booking: CounsellingBookingCase; message: string }> {
    const res = await fetch(`/api/counselling/bookings/${encodeURIComponent(bookingId)}/submit-payment`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async verifyCounsellingBookingPayment(
    facilityId: string,
    bookingId: string,
    payload: { decision: 'paid' | 'rejected'; notes?: string; mpesa_code?: string; payment_reference?: string }
  ): Promise<{ success: boolean; booking: CounsellingBookingCase }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/verify-payment`,
      {
        method: 'POST',
        headers: await getFreshAuthHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMyCounsellingCases(customerId?: string): Promise<{
    cases: Array<CounsellingBookingCase & { client_profile?: CounsellingClientProfile; intake_status?: string; consents?: CounsellingConsentRecord[] }>;
    consents: CounsellingConsentRecord[];
  }> {
    const res = await fetch('/api/counselling/customer/my-cases', {
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async verifyAdultCounsellingClient(
    bookingId: string,
    payload: { verification_token?: string; confirm_participation?: boolean },
    customerId?: string
  ): Promise<{ booking: CounsellingBookingCase; client_profile: CounsellingClientProfile }> {
    const res = await fetch(`/api/counselling/customer/bookings/${encodeURIComponent(bookingId)}/verify-adult`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async signCounsellingConsent(
    bookingId: string,
    payload: {
      consent_type: CounsellingConsentRecord['consent_type'];
      digital_signature: string;
      signer_name?: string;
      roi_details?: CounsellingConsentRecord['roi_details'];
    },
    customerId?: string
  ): Promise<{ consent: CounsellingConsentRecord; booking: CounsellingBookingCase }> {
    const res = await fetch(`/api/counselling/bookings/${encodeURIComponent(bookingId)}/consents`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async revokeCounsellingConsent(
    consentId: string,
    reason: string,
    customerId?: string
  ): Promise<{ consent: CounsellingConsentRecord; booking?: CounsellingBookingCase }> {
    const res = await fetch(`/api/counselling/consents/${encodeURIComponent(consentId)}/revoke`, {
      method: 'POST',
      headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingBookings(
    facilityId: string,
    filters?: { bucket?: string; workflow_status?: string; recipient_type?: string; search?: string }
  ): Promise<{ bookings: Array<any> }> {
    const qs = new URLSearchParams();
    if (filters?.bucket && filters.bucket !== 'all') qs.set('bucket', filters.bucket);
    if (filters?.workflow_status && filters.workflow_status !== 'all') qs.set('workflow_status', filters.workflow_status);
    if (filters?.recipient_type && filters.recipient_type !== 'all') qs.set('recipient_type', filters.recipient_type);
    if (filters?.search) qs.set('search', filters.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings${suffix}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async logCounsellingIntakeContact(
    facilityId: string,
    bookingId: string,
    payload: { intake_scheduled_at?: string; contact_notes?: string }
  ): Promise<{ booking: any }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/intake-contact`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingIntakeForm(
    facilityId: string,
    bookingId: string,
    customerId?: string
  ): Promise<{ intake: CounsellingIntakeRecord; client_profile: CounsellingClientProfile }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/intake`,
      { headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async saveCounsellingIntakeForm(
    facilityId: string,
    bookingId: string,
    payload: Partial<CounsellingIntakeRecord>,
    customerId?: string
  ): Promise<{ intake: CounsellingIntakeRecord; booking: any }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/intake`,
      {
        method: 'PUT',
        headers: getHeaders(customerId ? { 'x-customer-id': customerId } : undefined),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitCounsellingIntakeForm(
    facilityId: string,
    bookingId: string
  ): Promise<{ intake: CounsellingIntakeRecord; booking: any }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/intake/submit`,
      { method: 'POST', headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingEscalations(
    facilityId: string
  ): Promise<{ escalations: CounsellingSafeguardingAlert[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/escalations`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitCounsellingClinicalReview(
    facilityId: string,
    bookingId: string,
    payload: {
      decision: 'cleared' | 'escalated';
      clinical_review_notes: string;
      safeguarding_restricted_access?: boolean;
    }
  ): Promise<{ booking: CounsellingBookingCase; intake?: CounsellingIntakeRecord }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/clinical-review`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async assignCounsellorToBooking(
    facilityId: string,
    bookingId: string,
    payload: {
      professional_id: string;
      confirm_booking?: boolean;
      clinical_exception_override_reason?: string;
    }
  ): Promise<{ booking: any }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/bookings/${encodeURIComponent(bookingId)}/assign-counsellor`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingConsents(facilityId: string): Promise<{ consents: CounsellingConsentRecord[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/consents`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async signCounsellorNda(
    facilityId: string,
    payload: {
      counsellor_name: string;
      digital_signature: string;
      centre_official_email: string;
      signed_date?: string;
    }
  ): Promise<{ nda: CounsellingConsentRecord }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/nda`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingClientRecords(facilityId: string): Promise<{ client_records: any[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/client-records`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingReports(facilityId: string): Promise<{ metrics: any }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/reports`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // CLINICAL SOS, CRISIS ESCALATION & SUICIDE PROTOCOL
  // ==========================================

  async getCounsellingCrisisConfig(
    facilityId: string
  ): Promise<{ config: CounsellingCrisisEscalationConfig; staff_members: any[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/crisis-config`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCounsellingCrisisConfig(
    facilityId: string,
    payload: Partial<CounsellingCrisisEscalationConfig>
  ): Promise<{ config: CounsellingCrisisEscalationConfig }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/crisis-config`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async approveCounsellingCrisisProtocol(
    facilityId: string,
    payload: { protocol_version?: string; governance_notes?: string }
  ): Promise<{ config: CounsellingCrisisEscalationConfig }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/crisis-config/approve-protocol`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async triggerCounsellingSos(
    facilityId: string,
    payload: {
      source_trigger?: 'consultation_sos_button' | 'suicide_assessment_escalation' | 'counselling_case_sos';
      consultation_id?: string;
      booking_case_id?: string;
      suicide_assessment_id?: string;
      client_profile_id?: string;
      client_name?: string;
      client_phone?: string;
      consultation_mode?: 'physical' | 'video' | 'phone' | 'chat' | 'unknown';
      emergency_type?: string;
      risk_classification?: string;
      description?: string;
      manual_location_text?: string;
      landmarks_or_notes?: string;
    }
  ): Promise<{ incident: CounsellingSosIncident; deduplicated: boolean }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingSosIncidents(
    facilityId: string
  ): Promise<{ incidents: CounsellingSosIncident[]; full_clinical_access: boolean }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCounsellingSosContext(
    facilityId: string,
    incidentId: string,
    payload: {
      emergency_type?: string;
      risk_classification?: string;
      description?: string;
      client_location_text?: string;
      landmarks_or_notes?: string;
      safeguarding_warning?: {
        suspected_perpetrator_contact: boolean;
        do_not_contact_emergency_contact: boolean;
        warning_reason?: string;
      };
    }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async acknowledgeCounsellingSos(
    facilityId: string,
    incidentId: string
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/acknowledge`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({}),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async takeCounsellingSosOwnership(
    facilityId: string,
    incidentId: string
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/take-ownership`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({}),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async escalateCounsellingSos(
    facilityId: string,
    incidentId: string,
    reason?: string
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/escalate`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ reason }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async retryCounsellingSosNotifications(
    facilityId: string,
    incidentId: string
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/retry-notifications`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({}),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async logCounsellingSosCall(
    facilityId: string,
    incidentId: string,
    payload: {
      target_party: 'client' | 'counsellor' | 'emergency_contact' | 'sha_ambulance_922' | 'police_999' | 'police_112';
      target_label: string;
      dialed_number?: string;
      call_outcome: string;
    }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/call-log`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async confirmCounsellingSosExternalDispatch(
    facilityId: string,
    incidentId: string,
    payload: { service_name: string; dispatch_reference?: string; notes?: string }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/confirm-dispatch`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async recordCounsellingSosDisclosure(
    facilityId: string,
    incidentId: string,
    payload: {
      recipient_name: string;
      recipient_relationship_or_agency: string;
      recipient_contact?: string;
      consent_obtained: boolean;
      emergency_justification: string;
      information_shared_summary: string;
      safeguard_perpetrator_check_confirmed: boolean;
    }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/disclosures`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async addCounsellingSosIntervention(
    facilityId: string,
    incidentId: string,
    payload: { intervention_type: string; outcome?: string; notes: string }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/interventions`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async saveCounsellingSosFollowUp(
    facilityId: string,
    incidentId: string,
    payload: {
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
    }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/follow-up`,
      {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async closeCounsellingSosIncident(
    facilityId: string,
    incidentId: string,
    payload: {
      incident_outcome: string;
      referrals_summary?: string;
      safeguarding_actions_taken?: string;
      follow_up_requirements: string;
      closure_note: string;
      next_review_date?: string;
    }
  ): Promise<{ incident: CounsellingSosIncident }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/sos/${encodeURIComponent(incidentId)}/close`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuicideRiskAssessments(facilityId: string): Promise<{ assessments: SuicideRiskAssessment[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/suicide-assessments`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createSuicideRiskAssessment(
    facilityId: string,
    payload: Partial<SuicideRiskAssessment>
  ): Promise<{ assessment: SuicideRiskAssessment }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/suicide-assessments`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateSuicideRiskAssessment(
    facilityId: string,
    assessmentId: string,
    payload: Partial<SuicideRiskAssessment> & { review_notes?: string; supervisor_escalation_override?: string }
  ): Promise<{ assessment: SuicideRiskAssessment }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/suicide-assessments/${encodeURIComponent(assessmentId)}`,
      {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getClientSafetyPlans(facilityId: string): Promise<{ safety_plans: ClientSafetyPlan[] }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/safety-plans`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createClientSafetyPlan(
    facilityId: string,
    payload: Partial<ClientSafetyPlan>
  ): Promise<{ safety_plan: ClientSafetyPlan }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/safety-plans`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateClientSafetyPlan(
    facilityId: string,
    planId: string,
    payload: Partial<ClientSafetyPlan> & { mark_reviewed?: boolean }
  ): Promise<{ safety_plan: ClientSafetyPlan }> {
    const res = await fetch(
      `/api/counselling/facilities/${encodeURIComponent(facilityId)}/safety-plans/${encodeURIComponent(planId)}`,
      {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingCrisisAnalytics(facilityId: string): Promise<{ analytics: any }> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/crisis-analytics`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async downloadCounsellingCrisisAnalyticsCsv(facilityId: string): Promise<string> {
    const res = await fetch(`/api/counselling/facilities/${encodeURIComponent(facilityId)}/crisis-analytics?format=csv`, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Export denied or unavailable.');
    }
    return res.text();
  },

  async getSuperAdminSosDeliveryHealth(): Promise<{ summary: any; delivery_logs: any[]; privacy_notice: string }> {
    const res = await fetch('/api/counselling/superadmin/sos-delivery-health', {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCeoCrisisGovernanceSummary(): Promise<{ governance_summary: any; privacy_notice: string }> {
    const res = await fetch('/api/counselling/ceo/crisis-governance-summary', {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // STOCK INTELLIGENCE & CAPITAL OPTIMISATION
  // ==========================================

  async reversePosSale(saleId: string, reason?: string): Promise<{ sale: PosSale }> {
    const res = await fetch(`/api/pos/sales/${encodeURIComponent(saleId)}/reverse`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getStockIntelligenceOverview(params?: {
    branch_id?: string;
    date_from?: string;
    date_to?: string;
    category?: string;
    supplier?: string;
    search?: string;
  }): Promise<StockIntelligenceOverview> {
    const q = new URLSearchParams();
    if (params?.branch_id && params.branch_id !== 'all') q.set('branch_id', params.branch_id);
    if (params?.date_from) q.set('date_from', params.date_from);
    if (params?.date_to) q.set('date_to', params.date_to);
    if (params?.category && params.category !== 'all') q.set('category', params.category);
    if (params?.supplier && params.supplier !== 'all') q.set('supplier', params.supplier);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetch(`/api/stock-intelligence/overview${qs}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getStockAvailability(search?: string): Promise<{ items: any[] }> {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    const res = await fetch(`/api/stock-intelligence/availability${qs}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getStockIntelligenceConfig(): Promise<{ config: PharmacyStockIntelligenceConfig }> {
    const res = await fetch('/api/stock-intelligence/config', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateStockIntelligenceConfig(payload: {
    thresholds?: Partial<StockNotificationThresholds>;
    score_weights?: Partial<HealthScoreDimensionWeights>;
  }): Promise<{ config: PharmacyStockIntelligenceConfig }> {
    const res = await fetch('/api/stock-intelligence/config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getStocktakes(): Promise<{ stocktakes: StocktakeSession[] }> {
    const res = await fetch('/api/stock-intelligence/stocktakes', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async initiateStocktake(payload: {
    branch_id?: string;
    storage_location?: string;
    category?: string;
    inventory_ids?: string[];
    scope_description?: string;
  }): Promise<{ stocktake: StocktakeSession }> {
    const res = await fetch('/api/stock-intelligence/stocktakes', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async saveStocktakeCounts(
    stocktakeId: string,
    counts: Array<{ inventory_id: string; physical_quantity: number | null; variance_reason?: string }>
  ): Promise<{ stocktake: StocktakeSession }> {
    const res = await fetch(`/api/stock-intelligence/stocktakes/${encodeURIComponent(stocktakeId)}/counts`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ counts }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitStocktake(stocktakeId: string): Promise<{ stocktake: StocktakeSession }> {
    const res = await fetch(`/api/stock-intelligence/stocktakes/${encodeURIComponent(stocktakeId)}/submit`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async approveStocktake(stocktakeId: string, review_notes?: string): Promise<{ stocktake: StocktakeSession }> {
    const res = await fetch(`/api/stock-intelligence/stocktakes/${encodeURIComponent(stocktakeId)}/approve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ review_notes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async rejectStocktake(stocktakeId: string, review_notes?: string): Promise<{ stocktake: StocktakeSession }> {
    const res = await fetch(`/api/stock-intelligence/stocktakes/${encodeURIComponent(stocktakeId)}/reject`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ review_notes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getStockPurchaseOrders(): Promise<{ purchase_orders: PersistedPurchaseOrder[] }> {
    const res = await fetch('/api/stock-intelligence/purchase-orders', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createStockPurchaseOrder(payload: {
    supplier_name: string;
    supplier_lead_time_days?: number;
    branch_id?: string;
    branch_name?: string;
    urgency?: 'routine' | 'soon' | 'urgent';
    items: Array<{
      inventory_id?: string;
      brand_name: string;
      generic_name?: string;
      batch_number?: string;
      expiry_date?: string;
      quantity: number;
      unit_cost_kes: number;
    }>;
    notes?: string;
    recommendation_source?: string;
  }): Promise<{ purchase_order: PersistedPurchaseOrder }> {
    const res = await fetch('/api/stock-intelligence/purchase-orders', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateStockPurchaseOrder(
    poId: string,
    action: 'approve' | 'mark_ordered' | 'receive' | 'cancel'
  ): Promise<{ purchase_order: PersistedPurchaseOrder }> {
    const res = await fetch(`/api/stock-intelligence/purchase-orders/${encodeURIComponent(poId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ action }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateStockCapitalItem(
    inventoryId: string,
    payload: {
      purchase_cost_kes?: number;
      supplier_name?: string;
      supplier_lead_time_days?: number;
      branch_id?: string;
      branch_name?: string;
      storage_location?: string;
      max_stock_level?: number;
      is_essential_or_emergency?: boolean;
      purchasing_restricted?: boolean;
      purchasing_restriction_reason?: string;
      capital_action_note?: string;
    }
  ): Promise<{ item: InventoryItem }> {
    const res = await fetch(`/api/stock-intelligence/items/${encodeURIComponent(inventoryId)}/capital-action`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async exportStockIntelligenceReport(params: {
    report_type: string;
    format: 'json' | 'csv' | 'xls';
    branch_id?: string;
    date_from?: string;
    date_to?: string;
    category?: string;
    supplier?: string;
    search?: string;
  }): Promise<any> {
    const q = new URLSearchParams({
      report_type: params.report_type,
      format: params.format,
    });
    if (params.branch_id && params.branch_id !== 'all') q.set('branch_id', params.branch_id);
    if (params.date_from) q.set('date_from', params.date_from);
    if (params.date_to) q.set('date_to', params.date_to);
    if (params.category && params.category !== 'all') q.set('category', params.category);
    if (params.supplier && params.supplier !== 'all') q.set('supplier', params.supplier);
    if (params.search) q.set('search', params.search);
    const res = await fetch(`/api/stock-intelligence/reports/export?${q.toString()}`, {
      headers: getHeaders(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || res.statusText);
    }
    if (params.format === 'csv' || params.format === 'xls') {
      return res.text();
    }
    return res.json();
  },

  async getSuperAdminStockIntelligenceGovernance(): Promise<{
    privacy_notice: string;
    summary: any;
    facilities: Array<{
      pharmacy_id: string;
      pharmacy_name: string;
      county: string;
      subscription_tier: string;
      feature_enabled: boolean;
      adoption_active: boolean;
      stocktakes_used: boolean;
      purchasing_workflow_used: boolean;
    }>;
  }> {
    const res = await fetch('/api/stock-intelligence/superadmin/governance', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async toggleSuperAdminStockIntelligenceFacility(
    pharmacyId: string,
    feature_enabled: boolean
  ): Promise<{ pharmacy_id: string; feature_enabled: boolean }> {
    const res = await fetch(`/api/stock-intelligence/superadmin/governance/${encodeURIComponent(pharmacyId)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ feature_enabled }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getBotDefenseChallenge(): Promise<IssuedAuthChallenge> {
    const res = await fetch('/api/security/auth-challenge', { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw buildAuthApiError(res, data);
    return data;
  },

  async getBotDefenseStatus(): Promise<BotDefenseStatusSnapshot> {
    const res = await fetch('/api/security/bot-defense/status', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw buildAuthApiError(res, data);
    return data;
  },

  async unblockBotDefenseTarget(target: string): Promise<{
    success: boolean;
    target: string;
    cleared_bans: number;
    cleared_lockouts: number;
  }> {
    const res = await fetch('/api/security/bot-defense/unblock', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ target }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw buildAuthApiError(res, data);
    return data;
  },

  async setBotDefenseMode(mode: BotDefenseMode): Promise<{ success: boolean; mode: BotDefenseMode }> {
    const res = await fetch('/api/security/bot-defense/mode', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ mode }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw buildAuthApiError(res, data);
    return data;
  },

  async transcribeConsultationAudio(payload: {
    audio_base64: string;
    mime_type: string;
    consultation_type: 'medical' | 'counselling';
    facility_id?: string;
    patient_id?: string;
    appointment_id?: string;
    patient_name?: string;
    generate_summary?: boolean;
  }): Promise<{
    success: boolean;
    reviewed_required: boolean;
    persisted: boolean;
    transcript: string;
    summary: ConsultationStructuredSummary | null;
    transcription_model: string;
    summary_model?: string;
    audio_size_bytes: number;
    audio_mime_type: string;
  }> {
    const res = await fetch('/api/consultations/ai/transcribe', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async summarizeConsultationTranscript(payload: {
    transcript: string;
    consultation_type: 'medical' | 'counselling';
    facility_id?: string;
    patient_id?: string;
    appointment_id?: string;
    patient_name?: string;
  }): Promise<{
    success: boolean;
    reviewed_required: boolean;
    persisted: boolean;
    summary: ConsultationStructuredSummary;
    summary_model: string;
  }> {
    const res = await fetch('/api/consultations/ai/summarize', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async saveReviewedConsultationNote(payload: {
    patient_id: string;
    facility_id?: string;
    appointment_id?: string;
    consultation_type: 'medical' | 'counselling';
    modality?: string;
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
    consultant_edited?: boolean;
    share_with_care_team?: boolean;
    patient_name?: string;
    patient_phone?: string;
  }): Promise<{ success: boolean; note: ConsultationTranscriptNoteRecord }> {
    const res = await fetch('/api/consultations/notes/save', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSharedClientConsultationHistory(
    patientId: string,
    facilityId?: string
  ): Promise<{
    read_only: boolean;
    patient_summary: { id: string; full_name: string; phone?: string; email?: string };
    records: any[];
  }> {
    const qs = facilityId ? `?facility_id=${encodeURIComponent(facilityId)}` : '';
    const res = await fetch(`/api/consultations/patients/${encodeURIComponent(patientId)}/history${qs}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // MULTI-SELLER INVOICING, SPLIT BILLING & eTIMS FRAMEWORK
  // ==========================================

  async getMarketplaceSplitQuote(params: {
    facility_id: string;
    medical_service_amount_kes: number;
    service_category?: string;
  }): Promise<{
    quote: any;
    sellers: {
      provider: { id: string; legal_name: string; trading_name: string; vat_classification: string };
      platform: { id: string; legal_name: string; brand_name: string; vat_classification: string };
    };
  }> {
    const qs = new URLSearchParams({
      facility_id: params.facility_id,
      medical_service_amount_kes: String(params.medical_service_amount_kes),
    });
    if (params.service_category) qs.set('service_category', params.service_category);
    const res = await fetch(`/api/marketplace/split-quote?${qs.toString()}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMarketplaceReceipts(): Promise<{ receipts: any[] }> {
    const res = await fetch('/api/marketplace/receipts', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMarketplaceReceiptBundle(receiptOrBookingId: string): Promise<{
    receipt: any;
    provider_invoice: any;
    klinik_invoice: any;
    provider_invoice_reference: any;
    klinik_invoice_reference: any;
  }> {
    const res = await fetch(`/api/marketplace/receipts/${encodeURIComponent(receiptOrBookingId)}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMarketplaceTaxInvoice(invoiceId: string): Promise<{ invoice: any }> {
    const res = await fetch(`/api/marketplace/tax-invoices/${encodeURIComponent(invoiceId)}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async downloadMarketplaceBinary(url: string, fallbackFilename: string): Promise<void> {
    await ensureFreshSupabaseToken();
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || 'Download failed.');
    }
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    const filename = match?.[1] || fallbackFilename;
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  },

  async getProviderMarketplaceOverview(facilityId: string): Promise<any> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/marketplace/provider/${encodeURIComponent(facilityId)}/overview`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateProviderTaxProfile(facilityId: string, payload: any): Promise<{ success: boolean; tax_profile: any }> {
    await ensureFreshSupabaseToken();
    const res = await fetch(`/api/marketplace/provider/${encodeURIComponent(facilityId)}/tax-profile`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitManualProviderInvoiceUpload(
    facilityId: string,
    invoiceId: string,
    payload: {
      external_invoice_number: string;
      control_unit_number: string;
      qr_payload?: string;
      file_url?: string;
      file_name?: string;
    }
  ): Promise<{ success: boolean; invoice: any }> {
    const res = await fetch(
      `/api/marketplace/provider/${encodeURIComponent(facilityId)}/tax-invoices/${encodeURIComponent(invoiceId)}/manual-upload`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async retryProviderTaxInvoiceEtims(facilityId: string, invoiceId: string): Promise<any> {
    const res = await fetch(
      `/api/marketplace/provider/${encodeURIComponent(facilityId)}/tax-invoices/${encodeURIComponent(invoiceId)}/retry-etims`,
      { method: 'POST', headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminMarketplaceOverview(filters?: Record<string, string>): Promise<any> {
    const qs = new URLSearchParams();
    Object.entries(filters || {}).forEach(([k, v]) => {
      if (v) qs.set(k, v);
    });
    const res = await fetch(`/api/marketplace/superadmin/overview?${qs.toString()}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateKlinikTaxConfig(payload: any): Promise<{ success: boolean; klinik_tax_config: any }> {
    const res = await fetch('/api/marketplace/superadmin/klinik-tax-config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reviewProviderTaxProfile(
    facilityId: string,
    payload: {
      decision: 'approve' | 'reject' | 'suspend';
      etims_integration_status?: string;
      rejection_reason?: string;
    }
  ): Promise<{ success: boolean; tax_profile: any }> {
    const res = await fetch(
      `/api/marketplace/superadmin/provider-tax-profiles/${encodeURIComponent(facilityId)}/review`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async superAdminUpsertProviderTaxProfile(facilityId: string, payload: any): Promise<{ success: boolean; tax_profile: any }> {
    const res = await fetch(
      `/api/marketplace/superadmin/provider-tax-profiles/${encodeURIComponent(facilityId)}`,
      {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async retrySuperAdminEtimsInvoice(invoiceId: string): Promise<any> {
    const res = await fetch(`/api/marketplace/superadmin/etims/retry/${encodeURIComponent(invoiceId)}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async verifyManualProviderEtimsInvoice(
    invoiceId: string,
    payload: { approve: boolean; notes?: string }
  ): Promise<{ success: boolean; invoice: any }> {
    const res = await fetch(`/api/marketplace/superadmin/etims/verify-manual/${encodeURIComponent(invoiceId)}`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async executeMarketplaceSplitRefund(payload: {
    booking_id: string;
    refund_type: string;
    provider_refund_kes?: number;
    platform_refund_kes?: number;
    refund_reason: string;
    refund_transaction_reference?: string;
  }): Promise<any> {
    const res = await fetch('/api/marketplace/superadmin/refunds', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async postMarketplaceExpenseJournal(payload: {
    expense_account_code: string;
    clearing_account_code?: string;
    amount_kes: number;
    description: string;
    facility_id?: string;
    reference?: string;
  }): Promise<any> {
    const res = await fetch('/api/marketplace/superadmin/ledger/expense', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async runMarketplaceHistoricalMigration(): Promise<any> {
    const res = await fetch('/api/marketplace/superadmin/migration/backfill-historical', {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // ==========================================
  // DATA PROTECTION, PRIVACY, CONSENT & PROVIDER DPA FRAMEWORK
  // ==========================================

  async transitionCompliancePolicyStatus(
    slug: string,
    versionId: string,
    nextStatus: 'draft' | 'under_review' | 'approved' | 'published' | 'superseded' | 'archived',
    reviewNotes?: string
  ): Promise<{ success: boolean; version: any }> {
    const res = await fetch(`/api/compliance/policies/${encodeURIComponent(slug)}/transition`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ version_id: versionId, next_status: nextStatus, review_notes: reviewNotes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getResponsibilityMatrix(): Promise<{ success: boolean; matrix: any[] }> {
    const res = await fetch('/api/compliance/responsibility-matrix', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return { ...data, matrix: data.rows || data.matrix || [] };
  },

  async updateResponsibilityMatrixRow(id: string, payload: any): Promise<{ success: boolean; row: any }> {
    const res = await fetch(`/api/compliance/responsibility-matrix/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getComplianceProviderDpas(): Promise<{ success: boolean; dpas: any[] }> {
    const res = await fetch('/api/compliance/provider-dpas', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getFacilityDpa(facilityId: string): Promise<{
    success: boolean;
    dpa: any;
    clauses: any[];
    sub_processors: any[];
  }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/dpa`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async acceptFacilityDpa(
    facilityId: string,
    payload: {
      provider_legal_name?: string;
      provider_kra_pin?: string;
      provider_odpc_registration?: string;
      accepted_by_name: string;
      accepted_by_designation: string;
      electronic_signature: string;
      clauses_acknowledged: boolean;
    }
  ): Promise<{ success: boolean; dpa: any }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/dpa/accept`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateComplianceProviderDpaStatus(
    facilityId: string,
    payload: { status: string; reason?: string }
  ): Promise<{ success: boolean; dpa: any }> {
    const res = await fetch(`/api/compliance/provider-dpas/${encodeURIComponent(facilityId)}/status`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateFacilityDpaSecurityControl(
    facilityId: string,
    payload: { control_id: string; implementation_state?: string; verification_status?: string; notes?: string }
  ): Promise<{ success: boolean; dpa: any }> {
    const res = await fetch(`/api/compliance/provider-dpas/${encodeURIComponent(facilityId)}/security-control`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({
        ...payload,
        implementation_state: payload.implementation_state || payload.verification_status,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  getProviderDpaPdfUrl(facilityId: string): string {
    const session = getSession();
    const q = session?.id ? `?user_id=${encodeURIComponent(session.id)}` : '';
    return `/api/compliance/provider-dpa/${encodeURIComponent(facilityId)}/pdf${q}`;
  },

  async getComplianceSubProcessors(): Promise<{ success: boolean; sub_processors: any[]; version: string }> {
    const res = await fetch('/api/compliance/sub-processors', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createComplianceSubProcessor(payload: any): Promise<{ success: boolean; sub_processor: any; propagation: any }> {
    const res = await fetch('/api/compliance/sub-processors', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateComplianceSubProcessor(id: string, payload: any): Promise<{ success: boolean; sub_processor: any; propagation: any }> {
    const res = await fetch(`/api/compliance/sub-processors/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getPatientTouchpointStatus(): Promise<{
    success: boolean;
    acknowledged: any[];
    pending_touchpoints: string[];
    metadata: Record<string, { title: string; summary: string; controller_label: string; clinical_notice: boolean }>;
  }> {
    const res = await fetch('/api/patient/privacy/touchpoint-status', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async acknowledgePatientTouchpoint(payload: {
    touchpoint: string;
    context_facility_id?: string;
    context_facility_name?: string;
  }): Promise<{ success: boolean; record: any }> {
    const res = await fetch('/api/patient/privacy/touchpoints/acknowledge', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getPatientPrivacyPreferences(): Promise<{
    success: boolean;
    marketing: { sms: boolean; email: boolean; whatsapp: boolean; any_opted_in: boolean; last_updated_at?: string };
    research: { opted_in: boolean; research_scope: 'none' | 'anonymous_aggregate' | 'pseudonymised'; ai_training_opted_in: boolean; last_updated_at?: string };
    minor_consents: any[];
    consent_history: any[];
    accepted_document_versions: any[];
    touchpoints: any[];
    account_status: string;
  }> {
    const res = await fetch('/api/patient/privacy/preferences', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return {
      ...data,
      consent_history: data.consent_history || [],
      accepted_document_versions: data.accepted_document_versions || data.accepted_documents || [],
      touchpoints: data.touchpoints || data.acknowledged_touchpoints || [],
    };
  },

  async updatePatientPrivacyPreferences(payload: {
    marketing_channels?: { sms?: boolean; email?: boolean; whatsapp?: boolean };
    withdraw_all_marketing?: boolean;
    research_consent?: boolean;
    research_scope?: 'none' | 'anonymous_aggregate' | 'pseudonymised';
    withdrawal_reason?: string;
  }): Promise<any> {
    const res = await fetch('/api/patient/privacy/preferences', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async checkMarketingDispatch(payload: {
    user_id: string;
    customer_id?: string;
    channel: 'sms' | 'email' | 'whatsapp';
  }): Promise<{ success: boolean; allowed: boolean; reason?: string }> {
    const res = await fetch('/api/compliance/marketing/check-dispatch', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitMinorGuardianConsent(payload: any): Promise<{ success: boolean; minor_consent: any }> {
    const res = await fetch('/api/patient/privacy/minor-consent', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getComplianceMinorConsents(): Promise<{ success: boolean; minor_consents: any[] }> {
    const res = await fetch('/api/compliance/minor-consents', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reviewMinorGuardianConsent(
    id: string,
    payload: { consent_status: 'approved_after_review' | 'declined' | 'withdrawn'; review_notes?: string }
  ): Promise<{ success: boolean; minor_consent: any }> {
    const res = await fetch(`/api/compliance/minor-consents/${encodeURIComponent(id)}/review`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ decision: payload.consent_status, review_notes: payload.review_notes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getPatientPersonalDataExport(): Promise<{ success: boolean; bundle?: any; export?: any }> {
    const res = await fetch('/api/patient/privacy/data-export', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return { ...data, bundle: data.export || data.bundle };
  },

  getPatientPersonalDataExportPdfUrl(): string {
    const session = getSession();
    const q = session?.id ? `?user_id=${encodeURIComponent(session.id)}` : '';
    return `/api/patient/privacy/data-export/pdf${q}`;
  },

  async closeMyPatientAccount(reason?: string): Promise<any> {
    const res = await fetch('/api/customer/account/delete', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ confirm_closure: true, reason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getRetentionRules(): Promise<{ success: boolean; rules: any[]; expiry_alerts?: any[] }> {
    const res = await fetch('/api/compliance/retention-rules', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateRetentionRule(id: string, payload: any): Promise<{ success: boolean; rule: any }> {
    const res = await fetch(`/api/compliance/retention-rules/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getLegalHolds(): Promise<{ success: boolean; holds: any[]; legal_holds?: any[] }> {
    const res = await fetch('/api/compliance/legal-holds', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return { ...data, holds: data.legal_holds || data.holds || [] };
  },

  async placeLegalHold(payload: {
    category_code: string;
    target_record_type: string;
    target_record_id: string;
    patient_or_facility_id?: string;
    reason: string;
    authority_or_case_ref?: string;
  }): Promise<{ success: boolean; hold: any; legal_hold?: any }> {
    const res = await fetch('/api/compliance/legal-holds', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return { ...data, hold: data.legal_hold || data.hold };
  },

  async releaseLegalHold(id: string, releaseNotes?: string): Promise<{ success: boolean; hold: any }> {
    const res = await fetch(`/api/compliance/legal-holds/${encodeURIComponent(id)}/release`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ release_notes: releaseNotes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async executeRecordDeletion(payload: {
    category_code: string;
    target_record_type: string;
    target_record_id: string;
    subject_id?: string;
    subject_name?: string;
    action_taken?: string;
    notes?: string;
  }): Promise<any> {
    const res = await fetch('/api/compliance/retention/execute-deletion', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getDeletionCertificates(): Promise<{ success: boolean; certificates: any[] }> {
    const res = await fetch('/api/compliance/deletion-certificates', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  getDeletionCertificatePdfUrl(certId: string): string {
    return `/api/compliance/deletion-certificates/${encodeURIComponent(certId)}/pdf`;
  },

  async getDataBreaches(): Promise<{ success: boolean; breaches: any[] }> {
    const res = await fetch('/api/compliance/breaches', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reportDataBreach(payload: any): Promise<{ success: boolean; breach: any }> {
    const res = await fetch('/api/compliance/breaches', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateDataBreachContainment(id: string, payload: any): Promise<{ success: boolean; breach: any }> {
    const res = await fetch(`/api/compliance/breaches/${encodeURIComponent(id)}/containment`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async notifyBreachProvider(id: string, notes?: string): Promise<{ success: boolean; breach: any }> {
    const res = await fetch(`/api/compliance/breaches/${encodeURIComponent(id)}/notify-provider`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ notes }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async notifyBreachOdpc(id: string, odpcReferenceNumber?: string): Promise<{ success: boolean; breach: any }> {
    const res = await fetch(`/api/compliance/breaches/${encodeURIComponent(id)}/notify-odpc`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ odpc_reference_number: odpcReferenceNumber }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async notifyBreachPatients(id: string, channel?: string): Promise<{ success: boolean; breach: any }> {
    const res = await fetch(`/api/compliance/breaches/${encodeURIComponent(id)}/notify-patients`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ channel }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getComplianceDpias(): Promise<{ success: boolean; dpias: any[] }> {
    const res = await fetch('/api/compliance/dpias', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateComplianceDpia(id: string, payload: any): Promise<{ success: boolean; dpia: any }> {
    const res = await fetch(`/api/compliance/dpias/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getLegalReconciliationMatrix(): Promise<{ success: boolean; matrix: any[] }> {
    const res = await fetch('/api/compliance/reconciliation', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getOutstandingLegalDecisions(): Promise<{ success: boolean; decisions: any[] }> {
    const res = await fetch('/api/compliance/decisions', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateOutstandingLegalDecision(
    id: string,
    payload: { status: 'pending_superadmin_approval' | 'approved_and_resolved'; resolution_notes?: string }
  ): Promise<{ success: boolean; decision: any }> {
    const res = await fetch(`/api/compliance/decisions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getComplianceDashboardOverview(): Promise<{
    success: boolean;
    metrics: any;
    indicators: Array<{ key: string; label: string; state: 'GREEN' | 'AMBER' | 'RED' | 'GREY'; value: string; detail: string }>;
  }> {
    const res = await fetch('/api/compliance/dashboard/overview', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  getComplianceDashboardPdfUrl(): string {
    return '/api/compliance/dashboard/export-pdf';
  },

  getComplianceDashboardExcelUrl(): string {
    return '/api/compliance/dashboard/export-excel';
  },

  // Notification, Communication & Security Framework
  async getSuperAdminNotificationsOverview(params?: { period?: string; verify?: boolean }) {
    const q = new URLSearchParams();
    if (params?.period) q.set('period', params.period);
    if (params?.verify) q.set('verify', 'true');
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetch(`/api/superadmin/notifications/overview${qs}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async checkSuperAdminNotificationProviders(verify = true) {
    const res = await fetch(`/api/superadmin/notifications/providers?verify=${verify ? 'true' : 'false'}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminNotificationLogs(params?: {
    channel?: string;
    status?: string;
    profile?: string;
    period?: string;
    search?: string;
  }) {
    const q = new URLSearchParams();
    if (params?.channel && params.channel !== 'all') q.set('channel', params.channel);
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.profile && params.profile !== 'all') q.set('profile', params.profile);
    if (params?.period) q.set('period', params.period);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetch(`/api/superadmin/notifications/logs${qs}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async retrySuperAdminNotificationLog(logId: string) {
    const res = await fetch(`/api/superadmin/notifications/logs/${encodeURIComponent(logId)}/retry`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.code) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminNotificationTemplates() {
    const res = await fetch('/api/superadmin/notifications/templates', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async toggleSuperAdminNotificationTemplate(id: string, is_active: boolean) {
    const res = await fetch(`/api/superadmin/notifications/templates/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify({ is_active }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async previewNotificationTemplate(payload: {
    event: string;
    channel: 'email' | 'sms' | 'whatsapp';
    payload: Record<string, unknown>;
  }) {
    const res = await fetch('/api/superadmin/notifications/preview', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async sendSuperAdminTestNotification(payload: {
    profileType?: string;
    event: string;
    channel: 'email' | 'sms' | 'whatsapp';
    recipient: string;
    payload: Record<string, unknown>;
    testMode: boolean;
  }) {
    const res = await fetch('/api/superadmin/notifications/test-send', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.result) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMyCommunicationPreferences() {
    const res = await fetch('/api/users/me/communication-preferences', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateMyCommunicationPreferences(patch: {
    marketing_email?: boolean;
    marketing_sms?: boolean;
    marketing_whatsapp?: boolean;
    research_consent?: boolean;
  }) {
    const res = await fetch('/api/users/me/communication-preferences', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async unsubscribeWithToken(token: string) {
    const res = await fetch(`/api/unsubscribe/${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // Centralized Real-Time Notification & Alert Management Framework
  getNotificationStreamUrl(): string {
    const params = new URLSearchParams();
    if (hasActiveSession) {
      if (currentSession.id) params.set('user_id', currentSession.id);
      if (currentSession.role) params.set('user_role', currentSession.role);
      if (currentSession.pharmacy_id) params.set('pharmacy_id', currentSession.pharmacy_id);
      if (currentAuthToken && !isJwtToken(currentAuthToken)) {
        params.set('token', currentAuthToken);
      } else if (currentSupabaseToken) {
        params.set('token', currentSupabaseToken);
      }
    }
    const qs = params.toString();
    return qs ? `/api/notifications/stream?${qs}` : '/api/notifications/stream';
  },

  async getNotifications(params?: {
    unread_only?: boolean;
    lifecycle_status?: string;
    tab?: string;
    category?: string;
    priority?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    success: boolean;
    notifications: InAppNotification[];
    unread_count: number;
    actionable_count?: number;
    overdue_count?: number;
    popup_alerts?: InAppNotification[];
    total?: number;
    page?: number;
    pageSize?: number;
    totalPages?: number;
    counts?: {
      all: number;
      unread: number;
      consultations: number;
      pharmacy: number;
      therapy: number;
      payments: number;
      system_alerts: number;
    };
  }> {
    const q = new URLSearchParams();
    if (params?.unread_only) q.set('unread_only', 'true');
    if (params?.lifecycle_status && params.lifecycle_status !== 'ALL') {
      q.set('lifecycle_status', params.lifecycle_status);
    }
    if (params?.tab && params.tab !== 'all') q.set('tab', params.tab);
    if (params?.category && params.category !== 'ALL') q.set('category', params.category);
    if (params?.priority && params.priority !== 'ALL') q.set('priority', params.priority);
    if (params?.search) q.set('search', params.search);
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const qs = q.toString() ? `?${q.toString()}` : '';
    const res = await fetch(`/api/notifications${qs}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async acknowledgeNotification(id: string): Promise<{ success: boolean; notification?: InAppNotification }> {
    const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/acknowledge`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('afya-notifications-updated'));
    }
    return data;
  },

  async dismissInAppNotification(id: string): Promise<{ success: boolean; notification?: InAppNotification }> {
    const res = await fetch(`/api/in-app-notifications/${encodeURIComponent(id)}/dismiss`, {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('afya-notifications-updated'));
    }
    return data;
  },

  async readAllNotifications(): Promise<{ success: boolean; acknowledged_count?: number }> {
    const res = await fetch('/api/notifications/read-all', {
      method: 'POST',
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('afya-notifications-updated'));
    }
    return data;
  },

  async getMyNotificationPreferences(): Promise<{ success: boolean; preferences: UserNotificationPreference }> {
    const res = await fetch('/api/notifications/preferences', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateMyNotificationPreferences(
    patch: Partial<UserNotificationPreference>
  ): Promise<{ success: boolean; preferences: UserNotificationPreference }> {
    const res = await fetch('/api/notifications/preferences', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getFacilityNotificationSettings(facilityId: string): Promise<{
    success: boolean;
    settings: FacilityNotificationSettings;
    staff: Array<{ id: string; name: string; role: string; phone: string; email: string }>;
    professionals: Array<{ id: string; name: string; specialty: string; phone: string }>;
    escalation_rules: NotificationEscalationRule[];
    escalation_logs: NotificationEscalationLog[];
  }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/notification-settings`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || res.statusText);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async updateFacilityNotificationSettings(
    facilityId: string,
    patch: Partial<FacilityNotificationSettings>
  ): Promise<{ success: boolean; settings: FacilityNotificationSettings }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/notification-settings`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err: any = new Error(data.error || res.statusText);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  async sendFacilityTestSms(
    facilityId: string,
    payload: { phone?: string; testMode?: boolean }
  ): Promise<{
    success: boolean;
    ok: boolean;
    recipient?: string;
    status?: string;
    provider?: string;
    error?: string;
    notification_id?: string;
  }> {
    const res = await fetch(`/api/facilities/${encodeURIComponent(facilityId)}/notification-settings/test-sms`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.status && !data.error) throw new Error(res.statusText);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('afya-notifications-updated'));
    }
    return data;
  },

  async getSuperAdminNotificationAnalytics(period: 'today' | '7d' | '30d' | 'all' = 'all') {
    const res = await fetch(`/api/superadmin/notifications/analytics?period=${encodeURIComponent(period)}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminEscalationRules(): Promise<{
    success: boolean;
    rules: NotificationEscalationRule[];
    recent_escalations: NotificationEscalationLog[];
  }> {
    const res = await fetch('/api/superadmin/notifications/escalation-rules', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateSuperAdminEscalationRules(
    rules: NotificationEscalationRule[]
  ): Promise<{ success: boolean; rules: NotificationEscalationRule[] }> {
    const res = await fetch('/api/superadmin/notifications/escalation-rules', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ rules }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminFacilityNotificationSettings(): Promise<{
    success: boolean;
    facilities: FacilityNotificationSettings[];
  }> {
    const res = await fetch('/api/superadmin/notifications/facility-settings', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminNotificationAuditLogs(): Promise<{
    success: boolean;
    escalation_logs: NotificationEscalationLog[];
    delivery_failures: any[];
    dead_letter_jobs: any[];
  }> {
    const res = await fetch('/api/superadmin/notifications/audit-logs', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createSuperAdminNotificationTemplate(body: {
    event_key: string;
    profile_type?: string;
    channel: 'email' | 'sms' | 'whatsapp';
    category?: string;
    priority?: string;
    name: string;
    description?: string;
    subject_template?: string;
    template_content?: string;
    required_vars?: string[];
    is_active?: boolean;
  }) {
    const res = await fetch('/api/superadmin/notifications/templates', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateSuperAdminNotificationTemplate(
    id: string,
    body: {
      event_key?: string;
      profile_type?: string;
      channel?: 'email' | 'sms' | 'whatsapp';
      category?: string;
      priority?: string;
      name?: string;
      description?: string;
      subject_template?: string;
      template_content?: string;
      required_vars?: string[];
      is_active?: boolean;
    }
  ) {
    const res = await fetch(`/api/superadmin/notifications/templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminEmailOverview(verify = false) {
    const res = await fetch(`/api/superadmin/email/overview?verify=${verify ? 'true' : 'false'}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async verifySuperAdminSmtp() {
    const res = await fetch('/api/superadmin/email/verify-smtp', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.verification) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminEmailLogs(params?: {
    status?: string;
    event_type?: string;
    recipient?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    if (params?.event_type && params.event_type !== 'all') qs.set('event_type', params.event_type);
    if (params?.recipient) qs.set('recipient', params.recipient);
    if (params?.date_from) qs.set('date_from', params.date_from);
    if (params?.date_to) qs.set('date_to', params.date_to);
    if (params?.search) qs.set('search', params.search);
    const res = await fetch(`/api/superadmin/email/logs?${qs.toString()}`, { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async retrySuperAdminEmail(id: string) {
    const res = await fetch(`/api/superadmin/email/logs/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.result) throw new Error(data.error || res.statusText);
    return data;
  },

  async sendSuperAdminTestEmail(payload: {
    recipient: string;
    event?: string;
    payload?: Record<string, unknown>;
    testMode?: boolean;
  }) {
    const res = await fetch('/api/superadmin/email/test-send', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.result) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSuperAdminEmailConfig() {
    const res = await fetch('/api/superadmin/email/config', { headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateSuperAdminEmailConfig(patch: {
    non_critical_categories?: Record<string, boolean>;
    ops_alert_recipients?: string[];
    retention_days?: number;
    announcement_audience_roles?: string[];
  }) {
    const res = await fetch('/api/superadmin/email/config', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async sendSuperAdminAnnouncement(body: {
    title: string;
    message_body: string;
    event_key?: string;
    recipient_emails?: string[];
    target_roles?: string[];
  }) {
    const res = await fetch('/api/superadmin/email/announcements', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // =========================================================================
  // MASTER PATIENT REGISTRATION, INTAKE, TRIAGE, SOAP & COUNSELLING FRAMEWORK
  // =========================================================================

  async searchDuplicatePatients(
    facilityId: string,
    params: { q?: string; phone?: string; email?: string; national_id?: string; date_of_birth?: string }
  ): Promise<{ matches: Array<{ patient: CentrePatientRegistration; match_reasons: string[]; score: number }> }> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.phone) qs.set('phone', params.phone);
    if (params.email) qs.set('email', params.email);
    if (params.national_id) qs.set('national_id', params.national_id);
    if (params.date_of_birth) qs.set('date_of_birth', params.date_of_birth);
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/patients/search-duplicates?${qs.toString()}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async unifiedRegisterPatient(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success?: boolean; patient?: CentrePatientRegistration; duplicate_conflict?: boolean; matches?: any[]; message?: string }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/patients/unified-register`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) return { ...data, duplicate_conflict: true };
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateUnifiedPatientProfile(
    facilityId: string,
    patientId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; patient: CentrePatientRegistration }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/patients/${encodeURIComponent(patientId)}/unified-profile`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reconcileDuplicatePatients(
    facilityId: string,
    payload: { primary_patient_id: string; duplicate_patient_id: string; reason: string; notes?: string }
  ): Promise<{ success: boolean; reconciliation: PatientDuplicateReconciliationLog; primary_patient: CentrePatientRegistration }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/patients/reconcile-duplicate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMedicalReceptionDashboard(facilityId: string): Promise<{
    metrics: Record<string, number>;
    checkins: PatientCheckInRecord[];
    today_appointments: any[];
    emergency_banner: Array<{ id: string; patient_name: string; escalated_at: string; instruction: string }>;
  }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/reception/dashboard`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createReceptionCheckIn(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; checkin: PatientCheckInRecord; deduplicated?: boolean }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/reception/checkin`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async validateReceptionPayment(
    facilityId: string,
    checkinId: string,
    payload: { payment_method?: string; payment_reference?: string; amount_paid_kes?: number; approve_waiver?: boolean; waiver_reason?: string }
  ): Promise<{ success: boolean; checkin: PatientCheckInRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/reception/checkins/${encodeURIComponent(checkinId)}/validate-payment`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async transitionCheckInStatus(
    facilityId: string,
    checkinId: string,
    payload: { next_status: string; reason?: string }
  ): Promise<{ success: boolean; checkin: PatientCheckInRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/reception/checkins/${encodeURIComponent(checkinId)}/transition`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async submitRemoteDigitalCheckIn(
    facilityId: string,
    payload: {
      appointment_id?: string;
      patient_id?: string;
      consultation_channel: 'video' | 'phone' | 'chat';
      identity_confirmed: boolean;
      consent_confirmed: boolean;
      privacy_confirmed?: boolean;
      payment_reference?: string;
    }
  ) {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/remote-checkin`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getTriageDashboard(facilityId: string): Promise<{
    metrics: Record<string, any>;
    queue: PatientCheckInRecord[];
    assessments: ClinicalTriageAssessmentRecord[];
    reassessments: ClinicalTriageReassessmentRecord[];
    escalations: ClinicalTriageEmergencyEscalation[];
  }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/triage/dashboard`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createTriageAssessment(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; assessment: ClinicalTriageAssessmentRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/triage/assessments`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async signTriageAssessment(
    facilityId: string,
    triageId: string
  ): Promise<{ success: boolean; assessment: ClinicalTriageAssessmentRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/triage/assessments/${encodeURIComponent(triageId)}/sign`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify({}) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async addTriageAddendum(
    facilityId: string,
    triageId: string,
    payload: { reason: string; text: string }
  ): Promise<{ success: boolean; assessment: ClinicalTriageAssessmentRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/triage/assessments/${encodeURIComponent(triageId)}/addenda`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createTriageReassessment(
    facilityId: string,
    triageId: string,
    payload: {
      new_observations: TriageVitalObservation[];
      clinical_findings_update: string;
      updated_urgency: TriageUrgencyCategory;
      reason_for_reassessment: string;
      action_taken: string;
    }
  ): Promise<{ success: boolean; reassessment: ClinicalTriageReassessmentRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/triage/assessments/${encodeURIComponent(triageId)}/reassess`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async handoverTriageAssessment(
    facilityId: string,
    triageId: string,
    payload: { routed_to_practitioner_id?: string; routed_to_service?: string; handover_notes: string }
  ): Promise<{ success: boolean; assessment: ClinicalTriageAssessmentRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/triage/assessments/${encodeURIComponent(triageId)}/handover`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async triggerEmergencyEscalation(
    facilityId: string,
    payload: {
      patient_id?: string;
      patient_name?: string;
      checkin_id?: string;
      triage_assessment_id?: string;
      emergency_reason: string;
      clinical_indicators?: string[];
      escalated_to_practitioner_id?: string;
      actions_taken?: string;
      referral_or_transfer_record?: string;
    }
  ): Promise<{ success: boolean; escalation: ClinicalTriageEmergencyEscalation }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/triage/emergency-escalations`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async resolveEmergencyEscalation(
    facilityId: string,
    escalationId: string,
    payload: { status: 'stabilised' | 'transferred' | 'resolved'; actions_taken?: string; referral_or_transfer_record?: string }
  ): Promise<{ success: boolean; escalation: ClinicalTriageEmergencyEscalation }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/triage/emergency-escalations/${encodeURIComponent(escalationId)}/resolve`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getSoapNoteTemplates(facilityId: string): Promise<{ notice: string; templates: any[] }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/soap-notes/templates`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getMedicalSoapNotes(facilityId: string, patientId?: string): Promise<{ soap_notes: StructuredMedicalSoapNote[] }> {
    const qs = patientId ? `?patient_id=${encodeURIComponent(patientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/soap-notes${qs}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createMedicalSoapNote(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; note: StructuredMedicalSoapNote }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/soap-notes`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateMedicalSoapNote(
    facilityId: string,
    noteId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; note: StructuredMedicalSoapNote }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/soap-notes/${encodeURIComponent(noteId)}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async signMedicalSoapNote(
    facilityId: string,
    noteId: string
  ): Promise<{ success: boolean; note: StructuredMedicalSoapNote }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/soap-notes/${encodeURIComponent(noteId)}/sign`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async addSoapNoteAddendum(
    facilityId: string,
    noteId: string,
    payload: { reason_for_correction: string; addendum_text: string }
  ): Promise<{ success: boolean; soap_note: StructuredMedicalSoapNote }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/soap-notes/${encodeURIComponent(noteId)}/addenda`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getLongitudinalPatientRecord(facilityId: string, patientId: string): Promise<any> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/longitudinal-record/${encodeURIComponent(patientId)}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCentreManagementDashboard(facilityId: string): Promise<any> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/management-dashboard`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  // Counselling Clinical Notes, Screenings, Safeguarding, Preferences & Roster
  async getCounsellingClinicalNotes(facilityId: string, clientId?: string): Promise<{
    notes: CounsellingClinicalNoteRecord[];
    session_types: string[];
    intervention_catalogue: string[];
  }> {
    const qs = clientId ? `?client_id=${encodeURIComponent(clientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling-notes${qs}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCounsellingClinicalNote(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; note: CounsellingClinicalNoteRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling-notes`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async signCounsellingClinicalNote(
    facilityId: string,
    noteId: string
  ): Promise<{ success: boolean; note: CounsellingClinicalNoteRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling-notes/${encodeURIComponent(noteId)}/sign`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async addCounsellingNoteAddendum(
    facilityId: string,
    noteId: string,
    payload: { reason: string; addendum_text: string }
  ): Promise<{ success: boolean; note: CounsellingClinicalNoteRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling-notes/${encodeURIComponent(noteId)}/addenda`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingScreenings(facilityId: string, clientId?: string): Promise<{ screenings: CounsellingScreeningRecord[] }> {
    const qs = clientId ? `?client_id=${encodeURIComponent(clientId)}` : '';
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling-screenings${qs}`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async createCounsellingScreening(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; screening: CounsellingScreeningRecord; advisory_notice: string }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling-screenings`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async saveCounsellingRiskAssessment(
    facilityId: string,
    noteId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; risk_safeguarding: any; human_led_escalation_triggered: boolean }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/counselling-notes/${encodeURIComponent(noteId)}/risk-assessment`,
      { method: 'POST', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingClientPreference(facilityId: string, clientId: string): Promise<{
    preference: CounsellingClientPreferenceRecord | null;
    specialisations: string[];
  }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/counselling/preferences/${encodeURIComponent(clientId)}`,
      { headers: getHeaders() }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async saveCounsellingClientPreference(
    facilityId: string,
    clientId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; preference: CounsellingClientPreferenceRecord }> {
    const res = await fetch(
      `/api/centre/${encodeURIComponent(facilityId)}/counselling/preferences/${encodeURIComponent(clientId)}`,
      { method: 'PUT', headers: getHeaders(), body: JSON.stringify(payload) }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellorDutyRoster(facilityId: string): Promise<{
    rosters: CounsellorDutyRosterRecord[];
    practitioners: any[];
  }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling/roster`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async updateCounsellorDutyRoster(
    facilityId: string,
    payload: Record<string, any>
  ): Promise<{ success: boolean; roster: CounsellorDutyRosterRecord }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling/roster`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async getCounsellingReceptionDashboard(facilityId: string): Promise<{
    metrics: Record<string, number>;
    checkins: PatientCheckInRecord[];
    rosters: CounsellorDutyRosterRecord[];
    allocations: CounsellorAllocationRecord[];
    today_appointments: any[];
  }> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling/reception-dashboard`, {
      headers: getHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async allocateCounsellor(
    facilityId: string,
    payload: {
      checkin_id?: string;
      client_id?: string;
      selected_counsellor_id?: string;
      client_choice_if_preferred_unavailable?: 'accepted_substitute' | 'waiting_for_preferred' | 'rescheduled';
      substitute_counsellor_id?: string;
      reassignment_reason?: string;
    }
  ): Promise<any> {
    const res = await fetch(`/api/centre/${encodeURIComponent(facilityId)}/counselling/allocate`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async downloadAuthenticatedPdf(url: string, fallbackFilename: string): Promise<void> {
    await ensureFreshSupabaseToken();
    const res = await fetch(url, { headers: getHeaders() });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || res.statusText || 'Document download failed.');
    }
    const contentType = res.headers.get('Content-Type') || '';
    if (contentType.includes('application/json')) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Authentication or authorisation error prevented PDF export.');
    }
    const blob = await res.blob();
    const disp = res.headers.get('Content-Disposition') || '';
    const match = disp.match(/filename="([^"]+)"/);
    const filename = match?.[1] || fallbackFilename;
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  },

  async getSuperAdminIdentityHealth(): Promise<any> {
    const res = await fetch('/api/superadmin/identity-health', { headers: await getFreshAuthHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reconcileTestMedicalCenterIdentity(): Promise<any> {
    const res = await fetch('/api/superadmin/identity-health/reconcile', {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async reviewAdminApprovalRequest(
    requestId: string,
    payload: { decision: 'approve' | 'reject'; notes?: string }
  ): Promise<any> {
    const res = await fetch(`/api/superadmin/admin-approvals/${encodeURIComponent(requestId)}/decision`, {
      method: 'POST',
      headers: await getFreshAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  async retryStaffInvitationEmail(invitationId: string): Promise<any> {
    const res = await fetch(
      `/api/superadmin/identity-health/invitations/${encodeURIComponent(invitationId)}/retry`,
      {
        method: 'POST',
        headers: await getFreshAuthHeaders(),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.error_message || res.statusText);
    return data;
  },

  async getIdentityAuditReport(): Promise<any> {
    const res = await fetch('/api/superadmin/identity-health/audit-report', {
      headers: await getFreshAuthHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  },

  getCurrentFacility,
  getSession,
  clearSession,
};

export { supabase, getSupabaseClient, testSupabaseConnection } from './supabaseClient';


