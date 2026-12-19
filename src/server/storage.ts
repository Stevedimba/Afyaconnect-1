import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { PurchaseOrder } from '../types/purchaseOrder';
import { computeInventoryStockStatus } from './supabaseRepository.ts';
import {
  PharmacyTenant,
  UserSession,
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
  AuditLog,
  RefillRequest,
  VitalAlert,
  StructuredMessage,
  DoseEvent,
  PosSale,
  RegulatoryPostureControl,
  ActionRequiredItem,
  OnboardingStage,
  IntegrationHealthMetric,
  DataFlowMapItem,
  DataSubjectRequest,
  PrivilegedExportLog,
  SupportModeSession,
  PharmacyTelephonyConfig,
  TelephonyCallRecord,
  VoiceCampaign,
  VoicePrompt,
  TelephonyWebhookEvent,
  PharmacyInvoice,
  SasaPayConfig,
  PaymentTransaction,
  CallbackProcessingRecord,
  ReconciliationException,
  PaymentSubmissionRecord,
  PlatformPaymentConfig,
  SubscriptionExpiryReminder,
  PackageDefinition,
  InAppNotification,
  CourierPartner,
  OperatingExpense,
  ScheduledReportConfig,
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
  ProfessionalCategory,
  PlatformServiceCategory,
  ProfessionalProfile,
  ProfessionalCredential,
  ProfessionalService,
  ProfessionalAvailabilitySlotRule,
  ConsultationAppointment,
  ConsultationSessionRecord,
  ConsultationMessageRecord,
  ConsultationTranscriptNoteRecord,
  ConsultationPaymentSubmission,
  SuspiciousPaymentFlag,
  ConsultationPrescriptionPdfRecord,
  PrescriptionFulfilmentRequest,
  CorporateClient,
  CorporateMember,
  CorporateServiceEntitlement,
  CorporateTransaction,
  CorporateInvoice,
  CorporatePayment,
  FinanceWallet,
  WalletLedgerEntry,
  WalletHold,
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
  NonPharmacySubscriptionPlan,
  NonPharmacyFeatureDefinition,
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
  CentreRoleDefinition,
  CentreDepartment,
  FacilityUserAssignment,
  SensitiveRoleChangeRequest,
  StaffInvitationRecord,
  AdminApprovalRequestRecord,
  IdentityAuditLogRecord,
  ClinicalBreakGlassGrant,
  CentrePatientRegistration,
  CentreClinicalRecord,
  CentrePrescriptionRecord,
  CentreLabRequestRecord,
  CentreCounsellingRecord,
  CorporateWellnessPackage,
  CentreRbacAuditLog,
  KlinikDepartment,
  KlinikDepartmentRoleTemplate,
  KlinikInternalStaffProfile,
  KlinikInternalSession,
  KlinikCrossDeptHandover,
  KlinikDepartmentTask,
  KlinikEscalationRecord,
  KlinikDepartmentAnnouncement,
  KlinikInternalNotification,
  KlinikFinancialApprovalRequest,
  KlinikCommercialLead,
  KlinikStaffAuditLog,
  KlinikGroupCeoProfile,
  KlinikCeoSession,
  CeoBusinessUnitConfig,
  CeoStrategicObjective,
  CeoDepartmentKpiTarget,
  CeoExecutiveTask,
  CeoExecutiveDecision,
  CeoDepartmentReport,
  CeoDepartmentBudget,
  CeoEnterpriseRiskItem,
  CeoAuditLog,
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
  CounsellingClientProfile,
  CounsellingBookingCase,
  CounsellingIntakeRecord,
  CounsellingConsentRecord,
  CounsellingSafeguardingAlert,
  CounsellingCrisisEscalationConfig,
  CounsellingSosIncident,
  SuicideRiskAssessment,
  ClientSafetyPlan,
  StockMovementLedgerEntry,
  StocktakeSession,
  PersistedPurchaseOrder,
  PharmacyStockIntelligenceConfig,
  MonthlyHealthScoreSnapshot,
  KlinikTaxConfig,
  ProviderTaxInvoicingProfile,
  TaxProfileAuditLog,
  SellerAllocationRecord,
  ConsolidatedBookingReceipt,
  SellerTaxInvoiceRecord,
  ETIMSTransmissionRecord,
  GLAccount,
  GLJournalEntry,
  SplitRefundRecord,
  TaxCreditNoteRecord,
  DataProcessingRoleMatrixRow,
  ProviderDPAAgreement,
  SubProcessorRecord,
  PatientTouchpointAcknowledgement,
  MinorGuardianConsentRecord,
  DataRetentionPolicyRule,
  LegalHoldRecord,
  DeletionCertificationRecord,
  DataBreachIncident,
  DPIARecord,
  LegalReconciliationItem,
  OutstandingLegalDecision,
  FacilityNotificationSettings,
  NotificationEscalationRule,
  NotificationEscalationLog,
  UserNotificationPreference,
  PatientDuplicateReconciliationLog,
  PatientCheckInRecord,
  ClinicalTriageAssessmentRecord,
  ClinicalTriageReassessmentRecord,
  ClinicalTriageEmergencyEscalation,
  StructuredMedicalSoapNote,
  CounsellingScreeningRecord,
  CounsellingClinicalNoteRecord,
  CounsellingClientPreferenceRecord,
  CounsellorDutyRosterRecord,
  CounsellorAllocationRecord,
} from '../types';
import {
  DEFAULT_COMPLIANCE_SETTINGS,
  DEFAULT_LEGAL_DOCUMENT_SUMMARIES,
  DEFAULT_LEGAL_DOCUMENT_VERSIONS,
} from '../data/defaultLegalPolicies';
import {
  DEFAULT_DATA_RETENTION_RULES,
  DEFAULT_DPIA_RECORDS,
  DEFAULT_LEGAL_RECONCILIATION_MATRIX,
  DEFAULT_OUTSTANDING_LEGAL_DECISIONS,
  DEFAULT_PROCESSING_RESPONSIBILITY_MATRIX,
  DEFAULT_SUB_PROCESSORS,
} from '../data/defaultDataProtectionConfig';
import {
  DEFAULT_JOURNEY_DEFINITIONS,
  DEFAULT_JOURNEY_MILESTONES,
  DEFAULT_GROWTH_COMMUNICATION_TEMPLATES,
  DEFAULT_HEALTH_WEIGHT_CONFIGS,
} from '../data/defaultGrowthConfig';
import {
  DEFAULT_PLATFORM_SERVICE_CATEGORIES,
  DEFAULT_PROFESSIONAL_CATEGORIES,
} from '../data/defaultFacilityConfig';
import {
  DEFAULT_MARKETPLACE_FEE_CONFIG,
  DEFAULT_NON_PHARMACY_ADDONS,
  DEFAULT_NON_PHARMACY_FEATURES,
  DEFAULT_NON_PHARMACY_PLANS,
} from '../data/defaultNonPharmacySubscriptions';
import { DEFAULT_CENTRE_ROLE_DEFINITIONS } from '../data/defaultCentreRbac';
import {
  DEFAULT_KLINIK_DEPARTMENTS,
  DEFAULT_KLINIK_ROLE_TEMPLATES,
  buildRoleTemplatesForDepartment,
} from '../data/defaultKlinikInternal';
import {
  INITIAL_REGULATORY_POSTURE,
  INITIAL_ACTION_REQUIRED,
  INITIAL_ONBOARDING_STAGES,
  INITIAL_INTEGRATION_METRICS,
  INITIAL_DATA_FLOW_MAP,
  INITIAL_DATA_SUBJECT_REQUESTS,
  INITIAL_PRIVILEGED_EXPORTS,
  ACTIVE_SUPPORT_SESSIONS,
} from './platformOperationsData';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../');
export const DATA_DIR = process.env.AFYACONNECT_DATA_DIR
  ? path.resolve(process.env.AFYACONNECT_DATA_DIR)
  : path.resolve(ROOT_DIR, 'data');
export const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');

export type EnvironmentMode = 'production' | 'demonstration';

export interface DatabaseState {
  environment: EnvironmentMode;
  initialized_at: string;
  last_updated_at: string;
  pharmacies: PharmacyTenant[];
  users: UserSession[];
  patients: PatientRecord[];
  vitals: VitalSign[];
  inventory: InventoryItem[];
  prescriptions: Prescription[];
  dispensingRecords: DispensingRecord[];
  renewalAlerts: RenewalAlert[];
  communications: CommunicationEvent[];
  sponsors: Sponsor[];
  payers: Payer[];
  caregivers: Caregiver[];
  careCircles: PatientCareCircle[];
  deliveryTasks: DeliveryTask[];
  auditLogs: AuditLog[];
  refillRequests: RefillRequest[];
  vitalAlerts: VitalAlert[];
  structuredMessages: StructuredMessage[];
  doseEvents: DoseEvent[];
  posSales: PosSale[];
  regulatoryPosture: RegulatoryPostureControl[];
  actionRequiredItems: ActionRequiredItem[];
  onboardingStages: OnboardingStage[];
  integrationMetrics: IntegrationHealthMetric[];
  dataFlowMapItems: DataFlowMapItem[];
  dataSubjectRequests: DataSubjectRequest[];
  privilegedExportLogs: PrivilegedExportLog[];
  activeSupportSessions: Record<string, SupportModeSession>;
  telephonyConfigs: PharmacyTelephonyConfig[];
  callRecords: TelephonyCallRecord[];
  voiceCampaigns: VoiceCampaign[];
  voicePrompts: VoicePrompt[];
  telephonyWebhookEvents: TelephonyWebhookEvent[];
  invoices: PharmacyInvoice[];
  sasapayConfigs: SasaPayConfig[];
  paymentTransactions: PaymentTransaction[];
  callbackProcessingRecords: CallbackProcessingRecord[];
  reconciliationExceptions: ReconciliationException[];
  paymentSubmissions: PaymentSubmissionRecord[];
  platformPaymentConfig: PlatformPaymentConfig;
  subscriptionNotificationLogs: SubscriptionExpiryReminder[];
  subscriptionPackages?: Record<string, PackageDefinition>;
  inAppNotifications?: InAppNotification[];
  couriers?: CourierPartner[];
  operatingExpenses?: OperatingExpense[];
  scheduledReports?: ScheduledReportConfig[];
  customerProfiles?: CustomerProfile[];
  customerDependants?: CustomerDependant[];
  prescriptionUploads?: PrescriptionUploadSubmission[];
  customerOrders?: CustomerOrder[];
  healthcareProfessionals?: HealthcareProfessional[];
  customerConsultations?: CustomerConsultation[];
  clinicalRecordShares?: ClinicalRecordShare[];
  customerReminders?: CustomerMedicationReminder[];
  customerNotifications?: CustomerNotificationItem[];
  prescriptionTickets?: PrescriptionTicket[];
  defaultDeliveryPricing?: DeliveryPricingConfig;
  fleetPartners?: FleetPartner[];
  courierProfiles?: CourierProfile[];
  deliveryProofs?: DeliveryProof[];
  deliveryExceptions?: DeliveryException[];
  courierEarnings?: CourierEarning[];
  courierNotifications?: CourierNotification[];
  legalDocuments?: LegalDocumentSummary[];
  legalDocumentVersions?: LegalDocumentVersion[];
  userConsents?: UserConsentRecord[];
  pharmacyComplianceProfiles?: PharmacyComplianceProfile[];
  complianceDocuments?: ComplianceSupportingDocument[];
  returnRequests?: ReturnRequest[];
  refundTransactions?: RefundTransaction[];
  deliveryIncidents?: DeliveryIncident[];
  privacyRequests?: PrivacyRequest[];
  complianceSettings?: ComplianceSettings;
  complianceNotifications?: ComplianceNotification[];
  journeyDefinitions?: JourneyDefinition[];
  journeyMilestones?: JourneyMilestoneDefinition[];
  participantJourneys?: ParticipantJourney[];
  journeyEvents?: JourneyEvent[];
  onboardingTasks?: OnboardingTask[];
  growthCommunicationTemplates?: GrowthCommunicationTemplate[];
  growthCommunicationLogs?: GrowthCommunicationLog[];
  participantHealthScores?: ParticipantHealthScore[];
  growthHealthWeightConfigs?: GrowthHealthWeightConfig[];
  participantFeedback?: ParticipantFeedback[];
  accountManagerAssignments?: AccountManagerAssignment[];
  referralRecords?: ReferralRecord[];
  commercialKpiSnapshots?: CommercialKpiSnapshot[];
  professionalCategories?: ProfessionalCategory[];
  platformServiceCategories?: PlatformServiceCategory[];
  professionals?: ProfessionalProfile[];
  professionalCredentials?: ProfessionalCredential[];
  professionalServices?: ProfessionalService[];
  professionalAvailability?: ProfessionalAvailabilitySlotRule[];
  consultationAppointments?: ConsultationAppointment[];
  consultationSessions?: ConsultationSessionRecord[];
  consultationMessages?: ConsultationMessageRecord[];
  consultationTranscriptNotes?: ConsultationTranscriptNoteRecord[];
  consultationPaymentSubmissions?: ConsultationPaymentSubmission[];
  suspiciousPaymentFlags?: SuspiciousPaymentFlag[];
  consultationPrescriptions?: ConsultationPrescriptionPdfRecord[];
  prescriptionFulfilmentRequests?: PrescriptionFulfilmentRequest[];
  corporateClients?: CorporateClient[];
  corporateMembers?: CorporateMember[];
  corporateEntitlements?: CorporateServiceEntitlement[];
  corporateTransactions?: CorporateTransaction[];
  corporateInvoices?: CorporateInvoice[];
  corporatePayments?: CorporatePayment[];
  financeWallets?: FinanceWallet[];
  walletLedgerEntries?: WalletLedgerEntry[];
  walletHolds?: WalletHold[];
  settlementTransactions?: SettlementTransaction[];
  financeDisputes?: FinanceDispute[];
  financePaymentDestinations?: FinancePaymentDestination[];
  withdrawalRequests?: WithdrawalRequest[];
  withdrawalBatches?: WithdrawalBatch[];
  facilityBillingProfiles?: FacilityBillingProfile[];
  platformFeeRuleHistory?: PlatformFeeRuleHistory[];
  facilityCreditAccounts?: FacilityCreditAccount[];
  facilityDebtLedger?: FacilityDebtLedgerEntry[];
  corporateServiceFeeRecords?: CorporateServiceFeeRecord[];
  facilityPlatformInvoices?: FacilityPlatformInvoice[];
  facilityInvoicePaymentSubmissions?: FacilityInvoicePaymentSubmission[];
  facilityAccountRestrictions?: FacilityAccountRestriction[];
  financialReconciliationItems?: FinancialReconciliationItem[];
  financeAuditLogs?: FinanceAuditLog[];
  settlementJobLogs?: SettlementJobLog[];
  financeSettingsHistory?: FinanceSettingsVersion[];
  nonPharmacySubscriptionPlans?: NonPharmacySubscriptionPlan[];
  nonPharmacySubscriptionFeatures?: NonPharmacyFeatureDefinition[];
  nonPharmacyAddonCatalog?: NonPharmacyAddonCatalogItem[];
  facilitySubscriptions?: FacilitySubscription[];
  facilitySubscriptionEntitlements?: FacilitySubscriptionEntitlement[];
  nonPharmacySubscriptionAddons?: NonPharmacySubscriptionAddonPurchase[];
  nonPharmacySubscriptionPayments?: NonPharmacySubscriptionPayment[];
  nonPharmacySubscriptionInvoices?: NonPharmacySubscriptionInvoice[];
  subscriptionChangeRequests?: SubscriptionChangeRequest[];
  subscriptionAuditLogs?: SubscriptionAuditLog[];
  subscriptionNotifications?: SubscriptionNotificationRecord[];
  marketplaceFeeConfig?: MarketplaceFeeConfig;
  marketplaceFeeAudits?: MarketplaceFeeAuditRecord[];
  centreRoleDefinitions?: CentreRoleDefinition[];
  centreDepartments?: CentreDepartment[];
  facilityUserAssignments?: FacilityUserAssignment[];
  sensitiveRoleChangeRequests?: SensitiveRoleChangeRequest[];
  staffInvitations?: StaffInvitationRecord[];
  adminApprovalRequests?: AdminApprovalRequestRecord[];
  identityAuditLogs?: IdentityAuditLogRecord[];
  clinicalBreakGlassGrants?: ClinicalBreakGlassGrant[];
  centrePatientRegistrations?: CentrePatientRegistration[];
  centreClinicalRecords?: CentreClinicalRecord[];
  centrePrescriptions?: CentrePrescriptionRecord[];
  centreLabRequests?: CentreLabRequestRecord[];
  centreCounsellingRecords?: CentreCounsellingRecord[];
  corporateWellnessPackages?: CorporateWellnessPackage[];
  centreRbacAuditLogs?: CentreRbacAuditLog[];
  klinikDepartments?: KlinikDepartment[];
  klinikRoleTemplates?: KlinikDepartmentRoleTemplate[];
  klinikInternalStaff?: KlinikInternalStaffProfile[];
  klinikInternalSessions?: KlinikInternalSession[];
  klinikCrossDeptHandovers?: KlinikCrossDeptHandover[];
  klinikDepartmentTasks?: KlinikDepartmentTask[];
  klinikEscalations?: KlinikEscalationRecord[];
  klinikDepartmentAnnouncements?: KlinikDepartmentAnnouncement[];
  klinikInternalNotifications?: KlinikInternalNotification[];
  klinikFinancialRequests?: KlinikFinancialApprovalRequest[];
  klinikCommercialLeads?: KlinikCommercialLead[];
  klinikStaffAuditLogs?: KlinikStaffAuditLog[];
  klinikGroupCeoProfiles?: KlinikGroupCeoProfile[];
  klinikCeoSessions?: KlinikCeoSession[];
  ceoBusinessUnits?: CeoBusinessUnitConfig[];
  ceoObjectives?: CeoStrategicObjective[];
  ceoDepartmentKpis?: CeoDepartmentKpiTarget[];
  ceoExecutiveTasks?: CeoExecutiveTask[];
  ceoDecisions?: CeoExecutiveDecision[];
  ceoDepartmentReports?: CeoDepartmentReport[];
  ceoDepartmentBudgets?: CeoDepartmentBudget[];
  ceoEnterpriseRisks?: CeoEnterpriseRiskItem[];
  ceoAuditLogs?: CeoAuditLog[];
  clinicalDocuments?: ClinicalDocumentRecord[];
  clinicalPrescriptions?: ClinicalPrescriptionRecord[];
  clinicalLaboratoryRequests?: ClinicalLaboratoryRequestRecord[];
  clinicalSpecialistReferrals?: ClinicalSpecialistReferralRecord[];
  referralSubmissions?: ReferralSubmissionRecord[];
  referralFacilityResponses?: ReferralFacilityResponseRecord[];
  clinicalResultsUploads?: ClinicalResultsUploadRecord[];
  practitionerResultsReviews?: PractitionerResultsReviewRecord[];
  clinicalDocumentAccessLogs?: ClinicalDocumentAccessLogRecord[];
  documentNotifications?: DocumentNotificationRecord[];
  counsellingRateCards?: CounsellingRateCardEntry[];
  klinikTaxConfig?: KlinikTaxConfig;
  providerTaxProfiles?: ProviderTaxInvoicingProfile[];
  taxProfileAuditLogs?: TaxProfileAuditLog[];
  sellerAllocations?: SellerAllocationRecord[];
  bookingReceipts?: ConsolidatedBookingReceipt[];
  sellerTaxInvoices?: SellerTaxInvoiceRecord[];
  etimsTransmissions?: ETIMSTransmissionRecord[];
  glAccounts?: GLAccount[];
  glJournalEntries?: GLJournalEntry[];
  splitRefunds?: SplitRefundRecord[];
  taxCreditNotes?: TaxCreditNoteRecord[];
  counsellingRateCardSettings?: CounsellingRateCardSettings[];
  counsellingNegotiatedRates?: CounsellingCorporateNegotiatedRate[];
  counsellingRateCardAuditLogs?: CounsellingRateCardAuditLog[];
  counsellingEapPackages?: CounsellingEapPackage[];
  counsellingClientProfiles?: CounsellingClientProfile[];
  counsellingBookingCases?: CounsellingBookingCase[];
  counsellingIntakeRecords?: CounsellingIntakeRecord[];
  counsellingConsentRecords?: CounsellingConsentRecord[];
  counsellingSafeguardingAlerts?: CounsellingSafeguardingAlert[];
  counsellingCrisisConfigs?: CounsellingCrisisEscalationConfig[];
  counsellingSosIncidents?: CounsellingSosIncident[];
  suicideRiskAssessments?: SuicideRiskAssessment[];
  clientSafetyPlans?: ClientSafetyPlan[];
  stockMovementLedger?: StockMovementLedgerEntry[];
  stocktakes?: StocktakeSession[];
  stockPurchaseOrders?: PersistedPurchaseOrder[];
  stockIntelligenceConfigs?: PharmacyStockIntelligenceConfig[];
  monthlyHealthSnapshots?: MonthlyHealthScoreSnapshot[];
  processingResponsibilityMatrix?: DataProcessingRoleMatrixRow[];
  providerDpaAgreements?: ProviderDPAAgreement[];
  subProcessors?: SubProcessorRecord[];
  consentTouchpoints?: PatientTouchpointAcknowledgement[];
  minorGuardianConsents?: MinorGuardianConsentRecord[];
  dataRetentionRules?: DataRetentionPolicyRule[];
  legalHolds?: LegalHoldRecord[];
  deletionCertificates?: DeletionCertificationRecord[];
  dataBreachIncidents?: DataBreachIncident[];
  dpiaRecords?: DPIARecord[];
  legalReconciliationMatrix?: LegalReconciliationItem[];
  outstandingLegalDecisions?: OutstandingLegalDecision[];
  purchaseOrders?: PurchaseOrder[];
  facilityNotificationSettings?: FacilityNotificationSettings[];
  notificationEscalationRules?: NotificationEscalationRule[];
  notificationEscalationLogs?: NotificationEscalationLog[];
  userNotificationPreferences?: UserNotificationPreference[];
  patientDuplicateReconciliationLogs?: PatientDuplicateReconciliationLog[];
  patientCheckIns?: PatientCheckInRecord[];
  clinicalTriageAssessments?: ClinicalTriageAssessmentRecord[];
  clinicalTriageReassessments?: ClinicalTriageReassessmentRecord[];
  clinicalTriageEscalations?: ClinicalTriageEmergencyEscalation[];
  structuredMedicalSoapNotes?: StructuredMedicalSoapNote[];
  counsellingScreenings?: CounsellingScreeningRecord[];
  counsellingClinicalNotes?: CounsellingClinicalNoteRecord[];
  counsellingClientPreferences?: CounsellingClientPreferenceRecord[];
  counsellorDutyRosters?: CounsellorDutyRosterRecord[];
  counsellorAllocations?: CounsellorAllocationRecord[];
}

export const DEFAULT_PLATFORM_PAYMENT_CONFIG: PlatformPaymentConfig = {
  mpesa_paybill: {
    enabled: true,
    business_name: 'Klinik Telehealth Limited',
    paybill_number: '756756',
    account_number: '500467',
    provider: 'Powered by SasaPay',
    account_reference_instructions: 'Enter Account No: 500467',
  },
  bank_transfer: {
    enabled: true,
    bank_name: 'Diamond Trust Bank (DTB)',
    account_name: 'Klinik Telehealth Limited',
    account_number: '0982834001',
    branch_name: 'Greenspan',
    branch_code: '098',
    swift_code: 'DTBKENA',
    reference_instructions: 'Account Name: Klinik Telehealth Limited | Account No: 0982834001 | Branch: Greenspan',
  },
};

// Initial Production SuperAdmin (Required for initial system bootstrapping & pharmacy onboarding)
export const PRODUCTION_BOOTSTRAP_SUPERADMIN: UserSession = {
  id: 'user-superadmin-prod',
  pharmacy_id: 'klinik_platform',
  name: 'Platform SuperAdmin',
  email: 'superadmin@afyaconnect.co.ke',
  role: 'superadmin',
  phone: '+254 700 000 000',
  status: 'active',
  mfa_enabled: true,
  avatar_url: '/assets/images/afyacare_brand_mark_1790238513603.webp',
  employee_id: 'AFYA-HQ-001',
};

class StorageManager {
  private activeEnv: EnvironmentMode = 'production';
  private state!: DatabaseState;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor() {
    this.ensureDirectories();
    this.activeEnv = 'production';
    this.loadOrCreateDatabase('production');
  }

  private ensureDirectories() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
  }

  private getDatabaseFilePath(env: EnvironmentMode): string {
    return path.resolve(DATA_DIR, `${env}.json`);
  }

  /**
   * Create an unadulterated, pristine production database state.
   * RETAINS:
   * - System Reference Data: Kenya regulatory frameworks, ODPC baseline controls, DHA interoperability rules.
   * - Single Initial SuperAdmin account for legitimate tenant onboarding.
   * EXCLUDES:
   * - All demo pharmacies, sample patients, fake prescriptions, dummy transactions, placeholder metrics.
   */
  public createPristineProductionState(): DatabaseState {
    const now = new Date().toISOString();
    return {
      environment: 'production',
      initialized_at: now,
      last_updated_at: now,
      pharmacies: [], // 0 demo pharmacies
      users: [PRODUCTION_BOOTSTRAP_SUPERADMIN], // 1 authenticated SuperAdmin for setup
      patients: [], // 0 sample patients
      vitals: [], // 0 dummy vitals
      inventory: [], // 0 dummy stock items
      prescriptions: [], // 0 fake prescriptions
      dispensingRecords: [], // 0 dummy dispensations
      renewalAlerts: [], // 0 dummy alerts
      communications: [], // 0 mock communication logs
      sponsors: [], // 0 dummy sponsors
      payers: [], // 0 dummy insurance payers
      caregivers: [], // 0 dummy caregivers
      careCircles: [], // 0 dummy care circles
      deliveryTasks: [], // 0 dummy deliveries
      couriers: [], // 0 dummy couriers in production
      auditLogs: [
        {
          id: `audit-bootstrap-${Date.now()}`,
          pharmacy_id: 'klinik_platform',
          pharmacy_name: 'AfyaConnect Production Platform',
          user_id: PRODUCTION_BOOTSTRAP_SUPERADMIN.id,
          user_name: PRODUCTION_BOOTSTRAP_SUPERADMIN.name,
          user_role: 'superadmin',
          event: 'DATA_ISOLATION_VERIFIED',
          severity: 'info',
          details: 'Production database initialized with clean state and tenant isolation active. Zero test records loaded.',
          timestamp: now,
          ip_address: '127.0.0.1',
        },
      ],
      refillRequests: [], // 0 dummy refills
      vitalAlerts: [], // 0 dummy vital alerts
      structuredMessages: [], // 0 dummy messages
      doseEvents: [], // 0 dummy dose logs
      posSales: [], // 0 dummy transactions
      // Legitimate Kenya statutory and regulatory frameworks retained as reference configuration
      regulatoryPosture: JSON.parse(JSON.stringify(INITIAL_REGULATORY_POSTURE)),
      actionRequiredItems: [], // 0 dummy actions
      onboardingStages: [], // Clean tenant onboarding pipeline
      integrationMetrics: JSON.parse(JSON.stringify(INITIAL_INTEGRATION_METRICS)),
      dataFlowMapItems: JSON.parse(JSON.stringify(INITIAL_DATA_FLOW_MAP)),
      dataSubjectRequests: [], // 0 dummy DSRs
      privilegedExportLogs: [], // Clean export logs
      activeSupportSessions: {},
      telephonyConfigs: [],
      callRecords: [],
      voiceCampaigns: [],
      voicePrompts: [],
      telephonyWebhookEvents: [],
      invoices: [],
      sasapayConfigs: [],
      paymentTransactions: [],
      callbackProcessingRecords: [],
      reconciliationExceptions: [],
      paymentSubmissions: [],
      platformPaymentConfig: { ...DEFAULT_PLATFORM_PAYMENT_CONFIG },
      subscriptionNotificationLogs: [],
      inAppNotifications: [],
      operatingExpenses: [],
      scheduledReports: [],
      customerProfiles: [],
      customerDependants: [],
      prescriptionUploads: [],
      customerOrders: [],
      healthcareProfessionals: [],
      customerConsultations: [],
      clinicalRecordShares: [],
      customerReminders: [],
      customerNotifications: [],
      legalDocuments: JSON.parse(JSON.stringify(DEFAULT_LEGAL_DOCUMENT_SUMMARIES)),
      legalDocumentVersions: JSON.parse(JSON.stringify(DEFAULT_LEGAL_DOCUMENT_VERSIONS)),
      userConsents: [],
      pharmacyComplianceProfiles: [],
      complianceDocuments: [],
      returnRequests: [],
      refundTransactions: [],
      deliveryIncidents: [],
      privacyRequests: [],
      complianceSettings: { ...DEFAULT_COMPLIANCE_SETTINGS },
      complianceNotifications: [],
      journeyDefinitions: JSON.parse(JSON.stringify(DEFAULT_JOURNEY_DEFINITIONS)),
      journeyMilestones: JSON.parse(JSON.stringify(DEFAULT_JOURNEY_MILESTONES)),
      participantJourneys: [],
      journeyEvents: [],
      onboardingTasks: [],
      growthCommunicationTemplates: JSON.parse(JSON.stringify(DEFAULT_GROWTH_COMMUNICATION_TEMPLATES)),
      growthCommunicationLogs: [],
      participantHealthScores: [],
      growthHealthWeightConfigs: JSON.parse(JSON.stringify(DEFAULT_HEALTH_WEIGHT_CONFIGS)),
      participantFeedback: [],
      accountManagerAssignments: [],
      referralRecords: [],
      commercialKpiSnapshots: [],
      professionalCategories: JSON.parse(JSON.stringify(DEFAULT_PROFESSIONAL_CATEGORIES)),
      platformServiceCategories: JSON.parse(JSON.stringify(DEFAULT_PLATFORM_SERVICE_CATEGORIES)),
      professionals: [],
      professionalCredentials: [],
      professionalServices: [],
      professionalAvailability: [],
      consultationAppointments: [],
      consultationSessions: [],
      consultationMessages: [],
      consultationTranscriptNotes: [],
      consultationPaymentSubmissions: [],
      suspiciousPaymentFlags: [],
      consultationPrescriptions: [],
      prescriptionFulfilmentRequests: [],
      corporateClients: [],
      corporateMembers: [],
      corporateEntitlements: [],
      corporateTransactions: [],
      corporateInvoices: [],
      corporatePayments: [],
      financeWallets: [],
      walletLedgerEntries: [],
      walletHolds: [],
      settlementTransactions: [],
      financeDisputes: [],
      financePaymentDestinations: [],
      withdrawalRequests: [],
      withdrawalBatches: [],
      facilityBillingProfiles: [],
      platformFeeRuleHistory: [],
      facilityCreditAccounts: [],
      facilityDebtLedger: [],
      corporateServiceFeeRecords: [],
      facilityPlatformInvoices: [],
      facilityInvoicePaymentSubmissions: [],
      facilityAccountRestrictions: [],
      financialReconciliationItems: [],
      financeAuditLogs: [],
      settlementJobLogs: [],
      financeSettingsHistory: [],
      nonPharmacySubscriptionPlans: JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_PLANS)),
      nonPharmacySubscriptionFeatures: JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_FEATURES)),
      nonPharmacyAddonCatalog: JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_ADDONS)),
      facilitySubscriptions: [],
      facilitySubscriptionEntitlements: [],
      nonPharmacySubscriptionAddons: [],
      nonPharmacySubscriptionPayments: [],
      nonPharmacySubscriptionInvoices: [],
      subscriptionChangeRequests: [],
      subscriptionAuditLogs: [],
      subscriptionNotifications: [],
      providerTaxProfiles: [],
      taxProfileAuditLogs: [],
      sellerAllocations: [],
      bookingReceipts: [],
      sellerTaxInvoices: [],
      etimsTransmissions: [],
      glAccounts: [],
      glJournalEntries: [],
      splitRefunds: [],
      taxCreditNotes: [],
      marketplaceFeeConfig: JSON.parse(JSON.stringify(DEFAULT_MARKETPLACE_FEE_CONFIG)),
      marketplaceFeeAudits: [],
      centreRoleDefinitions: JSON.parse(JSON.stringify(DEFAULT_CENTRE_ROLE_DEFINITIONS)),
      centreDepartments: [],
      facilityUserAssignments: [],
      sensitiveRoleChangeRequests: [],
      staffInvitations: [],
      adminApprovalRequests: [],
      identityAuditLogs: [],
      clinicalBreakGlassGrants: [],
      centrePatientRegistrations: [],
      centreClinicalRecords: [],
      centrePrescriptions: [],
      centreLabRequests: [],
      centreCounsellingRecords: [],
      corporateWellnessPackages: [],
      centreRbacAuditLogs: [],
      klinikDepartments: JSON.parse(JSON.stringify(DEFAULT_KLINIK_DEPARTMENTS)),
      klinikRoleTemplates: JSON.parse(JSON.stringify(DEFAULT_KLINIK_ROLE_TEMPLATES)),
      klinikInternalStaff: [],
      klinikInternalSessions: [],
      klinikCrossDeptHandovers: [],
      klinikDepartmentTasks: [],
      klinikEscalations: [],
      klinikDepartmentAnnouncements: [],
      klinikInternalNotifications: [],
      klinikFinancialRequests: [],
      klinikCommercialLeads: [],
      klinikStaffAuditLogs: [],
      klinikGroupCeoProfiles: [],
      klinikCeoSessions: [],
      ceoBusinessUnits: [],
      ceoObjectives: [],
      ceoDepartmentKpis: [],
      ceoExecutiveTasks: [],
      ceoDecisions: [],
      ceoDepartmentReports: [],
      ceoDepartmentBudgets: [],
      ceoEnterpriseRisks: [],
      ceoAuditLogs: [],
      clinicalDocuments: [],
      clinicalPrescriptions: [],
      clinicalLaboratoryRequests: [],
      clinicalSpecialistReferrals: [],
      referralSubmissions: [],
      referralFacilityResponses: [],
      clinicalResultsUploads: [],
      practitionerResultsReviews: [],
      clinicalDocumentAccessLogs: [],
      documentNotifications: [],
      counsellingRateCards: [],
      counsellingRateCardSettings: [],
      counsellingNegotiatedRates: [],
      counsellingRateCardAuditLogs: [],
      counsellingEapPackages: [],
      counsellingClientProfiles: [],
      counsellingBookingCases: [],
      counsellingIntakeRecords: [],
      counsellingConsentRecords: [],
      counsellingSafeguardingAlerts: [],
      counsellingCrisisConfigs: [],
      counsellingSosIncidents: [],
      suicideRiskAssessments: [],
      clientSafetyPlans: [],
      stockMovementLedger: [],
      stocktakes: [],
      stockPurchaseOrders: [],
      stockIntelligenceConfigs: [],
      monthlyHealthSnapshots: [],
      processingResponsibilityMatrix: JSON.parse(JSON.stringify(DEFAULT_PROCESSING_RESPONSIBILITY_MATRIX)),
      providerDpaAgreements: [],
      subProcessors: JSON.parse(JSON.stringify(DEFAULT_SUB_PROCESSORS)),
      consentTouchpoints: [],
      minorGuardianConsents: [],
      dataRetentionRules: JSON.parse(JSON.stringify(DEFAULT_DATA_RETENTION_RULES)),
      legalHolds: [],
      deletionCertificates: [],
      dataBreachIncidents: [],
      dpiaRecords: JSON.parse(JSON.stringify(DEFAULT_DPIA_RECORDS)),
      legalReconciliationMatrix: JSON.parse(JSON.stringify(DEFAULT_LEGAL_RECONCILIATION_MATRIX)),
      outstandingLegalDecisions: JSON.parse(JSON.stringify(DEFAULT_OUTSTANDING_LEGAL_DECISIONS)),
      purchaseOrders: [],
      patientDuplicateReconciliationLogs: [],
      patientCheckIns: [],
      clinicalTriageAssessments: [],
      clinicalTriageReassessments: [],
      clinicalTriageEscalations: [],
      structuredMedicalSoapNotes: [],
      counsellingScreenings: [],
      counsellingClinicalNotes: [],
      counsellingClientPreferences: [],
      counsellorDutyRosters: [],
      counsellorAllocations: [],
    };
  }

  private getLastGoodFilePath(env: EnvironmentMode): string {
    return path.resolve(DATA_DIR, `${env}.last-good.json`);
  }

  private writeFileAtomic(targetPath: string, content: string): void {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmpPath, content, 'utf-8');
    fs.renameSync(tmpPath, targetPath);
  }

  private tryParseDatabaseCandidate(candidatePath: string): DatabaseState | null {
    if (!fs.existsSync(candidatePath)) return null;
    const raw = fs.readFileSync(candidatePath, 'utf-8');
    if (!raw || !raw.trim()) {
      throw new Error(`Empty database file at ${candidatePath}`);
    }
    const parsed = JSON.parse(raw);
    const extracted = parsed?.state && Array.isArray(parsed.state.pharmacies) ? parsed.state : parsed;
    if (!extracted || typeof extracted !== 'object' || !Array.isArray(extracted.pharmacies) || !Array.isArray(extracted.users)) {
      throw new Error(`Invalid database root structure at ${candidatePath}`);
    }
    return extracted as DatabaseState;
  }

  private loadOrCreateDatabase(env: EnvironmentMode): void {
    this.ensureDirectories();
    const filePath = this.getDatabaseFilePath(env);
    const lastGoodPath = this.getLastGoodFilePath(env);
    let recoveredFromFallback = false;
    let loadedState: DatabaseState | null = null;

    // 1. Primary database file
    if (fs.existsSync(filePath)) {
      try {
        loadedState = this.tryParseDatabaseCandidate(filePath);
      } catch (err) {
        console.error(`[AfyaConnect DB] Error reading ${filePath}, preserving corrupt copy and attempting recovery:`, err);
        try {
          const corruptBackupPath = path.resolve(BACKUPS_DIR, `corrupt-${env}-${Date.now()}.json`);
          fs.copyFileSync(filePath, corruptBackupPath);
          console.warn(`[AfyaConnect DB] Corrupted database snapshot preserved at ${corruptBackupPath}`);
        } catch (copyErr) {
          console.error('[AfyaConnect DB] Failed to copy corrupted database file:', copyErr);
        }
      }
    }

    // 2. Fallback to verified .last-good.json mirror
    if (!loadedState && fs.existsSync(lastGoodPath)) {
      try {
        loadedState = this.tryParseDatabaseCandidate(lastGoodPath);
        if (loadedState) {
          recoveredFromFallback = true;
          console.warn(`[AfyaConnect DB] Recovered ${env.toUpperCase()} database from verified mirror: ${lastGoodPath}`);
        }
      } catch (err) {
        console.error(`[AfyaConnect DB] Failed reading mirror ${lastGoodPath}:`, err);
      }
    }

    // 3. Fallback to newest valid backup snapshot in BACKUPS_DIR
    if (!loadedState && fs.existsSync(BACKUPS_DIR)) {
      try {
        const candidates = fs
          .readdirSync(BACKUPS_DIR)
          .filter((f) => f.endsWith('.json') && !f.startsWith('corrupt-') && f.includes(`-${env}-`))
          .map((f) => {
            const p = path.resolve(BACKUPS_DIR, f);
            return { path: p, mtimeMs: fs.statSync(p).mtimeMs };
          })
          .sort((a, b) => b.mtimeMs - a.mtimeMs);

        for (const cand of candidates) {
          try {
            loadedState = this.tryParseDatabaseCandidate(cand.path);
            if (loadedState) {
              recoveredFromFallback = true;
              console.warn(`[AfyaConnect DB] Recovered ${env.toUpperCase()} database from backup snapshot: ${cand.path}`);
              break;
            }
          } catch {
            // Try older backup
          }
        }
      } catch (dirErr) {
        console.error('[AfyaConnect DB] Error scanning backup directory for recovery:', dirErr);
      }
    }

    // 4. Fallback to seed directory copies (e.g. when fresh persistent volume /app/data is mounted in Coolify)
    if (!loadedState) {
      const candidateSeedPaths = [
        path.resolve(ROOT_DIR, 'seed_data', `${env}.json`),
        path.resolve(ROOT_DIR, 'data', `${env}.json`),
        '/app/seed_data/production.json',
      ];
      for (const seedPath of candidateSeedPaths) {
        if (filePath !== seedPath && fs.existsSync(seedPath)) {
          try {
            loadedState = this.tryParseDatabaseCandidate(seedPath);
            if (loadedState) {
              recoveredFromFallback = true;
              console.warn(`[AfyaConnect DB] Initialized ${env.toUpperCase()} database from seed baseline: ${seedPath}`);
              break;
            }
          } catch (seedErr) {
            console.error(`[AfyaConnect DB] Failed reading seed candidate ${seedPath}:`, seedErr);
          }
        }
      }
    }

    if (loadedState) {
      this.state = loadedState;
      this.state.environment = env;
      {
        if (!this.state.telephonyConfigs) this.state.telephonyConfigs = [];
        if (!this.state.callRecords) this.state.callRecords = [];
        if (!this.state.voiceCampaigns) this.state.voiceCampaigns = [];
        if (!this.state.voicePrompts) this.state.voicePrompts = [];
        if (!this.state.telephonyWebhookEvents) this.state.telephonyWebhookEvents = [];
        if (!this.state.invoices) this.state.invoices = [];
        if (!this.state.sasapayConfigs) this.state.sasapayConfigs = [];
        if (!this.state.paymentTransactions) this.state.paymentTransactions = [];
        if (!this.state.callbackProcessingRecords) this.state.callbackProcessingRecords = [];
        if (!this.state.reconciliationExceptions) this.state.reconciliationExceptions = [];
        if (!this.state.paymentSubmissions) this.state.paymentSubmissions = [];
        if (!this.state.platformPaymentConfig) {
          this.state.platformPaymentConfig = { ...DEFAULT_PLATFORM_PAYMENT_CONFIG };
        } else {
          this.state.platformPaymentConfig.mpesa_paybill = {
            ...DEFAULT_PLATFORM_PAYMENT_CONFIG.mpesa_paybill,
            ...this.state.platformPaymentConfig.mpesa_paybill,
            paybill_number: this.state.platformPaymentConfig.mpesa_paybill?.paybill_number || '756756',
            account_number: this.state.platformPaymentConfig.mpesa_paybill?.account_number || '500467',
            provider: this.state.platformPaymentConfig.mpesa_paybill?.provider || 'Powered by SasaPay',
          };
        }
        if (!this.state.subscriptionNotificationLogs) this.state.subscriptionNotificationLogs = [];
        if (!this.state.inAppNotifications) this.state.inAppNotifications = [];
        if (!this.state.couriers) this.state.couriers = [];
        if (!this.state.operatingExpenses) this.state.operatingExpenses = [];
        if (!this.state.scheduledReports) this.state.scheduledReports = [];
        if (!this.state.customerProfiles) this.state.customerProfiles = [];
        if (!this.state.customerDependants) this.state.customerDependants = [];
        if (!this.state.prescriptionUploads) this.state.prescriptionUploads = [];
        if (!this.state.customerOrders) this.state.customerOrders = [];
        if (!this.state.healthcareProfessionals) this.state.healthcareProfessionals = [];
        if (!this.state.customerConsultations) this.state.customerConsultations = [];
        if (!this.state.clinicalRecordShares) this.state.clinicalRecordShares = [];
        if (!this.state.customerReminders) this.state.customerReminders = [];
        if (!this.state.customerNotifications) this.state.customerNotifications = [];
        if (!this.state.prescriptionTickets) this.state.prescriptionTickets = [];
        if (!this.state.fleetPartners) this.state.fleetPartners = [];
        if (!this.state.courierProfiles) this.state.courierProfiles = [];
        if (!this.state.deliveryProofs) this.state.deliveryProofs = [];
        if (!this.state.deliveryExceptions) this.state.deliveryExceptions = [];
        if (!this.state.courierEarnings) this.state.courierEarnings = [];
        if (!this.state.courierNotifications) this.state.courierNotifications = [];
        if (!this.state.legalDocuments || this.state.legalDocuments.length === 0) {
          this.state.legalDocuments = JSON.parse(JSON.stringify(DEFAULT_LEGAL_DOCUMENT_SUMMARIES));
        } else {
          for (const defDoc of DEFAULT_LEGAL_DOCUMENT_SUMMARIES) {
            if (!this.state.legalDocuments.some((d) => d.slug === defDoc.slug)) {
              this.state.legalDocuments.push(JSON.parse(JSON.stringify(defDoc)));
            }
          }
        }
        if (!this.state.legalDocumentVersions || this.state.legalDocumentVersions.length === 0) {
          this.state.legalDocumentVersions = JSON.parse(JSON.stringify(DEFAULT_LEGAL_DOCUMENT_VERSIONS));
        } else {
          for (const defVer of DEFAULT_LEGAL_DOCUMENT_VERSIONS) {
            if (!this.state.legalDocumentVersions.some((v) => v.slug === defVer.slug && v.version === defVer.version)) {
              this.state.legalDocumentVersions.push(JSON.parse(JSON.stringify(defVer)));
            }
          }
        }
        if (!this.state.userConsents) this.state.userConsents = [];
        if (!this.state.pharmacyComplianceProfiles) this.state.pharmacyComplianceProfiles = [];
        if (!this.state.complianceDocuments) this.state.complianceDocuments = [];
        if (!this.state.returnRequests) this.state.returnRequests = [];
        if (!this.state.refundTransactions) this.state.refundTransactions = [];
        if (!this.state.deliveryIncidents) this.state.deliveryIncidents = [];
        if (!this.state.privacyRequests) this.state.privacyRequests = [];
        if (!this.state.complianceSettings) {
          this.state.complianceSettings = { ...DEFAULT_COMPLIANCE_SETTINGS };
        }
        if (!this.state.complianceNotifications) this.state.complianceNotifications = [];
        if (!this.state.journeyDefinitions || this.state.journeyDefinitions.length === 0) {
          this.state.journeyDefinitions = JSON.parse(JSON.stringify(DEFAULT_JOURNEY_DEFINITIONS));
        }
        if (!this.state.journeyMilestones || this.state.journeyMilestones.length === 0) {
          this.state.journeyMilestones = JSON.parse(JSON.stringify(DEFAULT_JOURNEY_MILESTONES));
        }
        if (!this.state.participantJourneys) this.state.participantJourneys = [];
        if (!this.state.journeyEvents) this.state.journeyEvents = [];
        if (!this.state.onboardingTasks) this.state.onboardingTasks = [];
        if (!this.state.growthCommunicationTemplates || this.state.growthCommunicationTemplates.length === 0) {
          this.state.growthCommunicationTemplates = JSON.parse(JSON.stringify(DEFAULT_GROWTH_COMMUNICATION_TEMPLATES));
        }
        if (!this.state.growthCommunicationLogs) this.state.growthCommunicationLogs = [];
        if (!this.state.participantHealthScores) this.state.participantHealthScores = [];
        if (!this.state.growthHealthWeightConfigs || this.state.growthHealthWeightConfigs.length === 0) {
          this.state.growthHealthWeightConfigs = JSON.parse(JSON.stringify(DEFAULT_HEALTH_WEIGHT_CONFIGS));
        }
        if (!this.state.participantFeedback) this.state.participantFeedback = [];
        if (!this.state.accountManagerAssignments) this.state.accountManagerAssignments = [];
        if (!this.state.referralRecords) this.state.referralRecords = [];
        if (!this.state.commercialKpiSnapshots) this.state.commercialKpiSnapshots = [];
        if (!this.state.professionalCategories || this.state.professionalCategories.length === 0) {
          this.state.professionalCategories = JSON.parse(JSON.stringify(DEFAULT_PROFESSIONAL_CATEGORIES));
        }
        if (!this.state.platformServiceCategories || this.state.platformServiceCategories.length === 0) {
          this.state.platformServiceCategories = JSON.parse(JSON.stringify(DEFAULT_PLATFORM_SERVICE_CATEGORIES));
        }
        if (!this.state.professionals) this.state.professionals = [];
        if (!this.state.professionalCredentials) this.state.professionalCredentials = [];
        if (!this.state.professionalServices) this.state.professionalServices = [];
        if (!this.state.professionalAvailability) this.state.professionalAvailability = [];
        if (!this.state.consultationAppointments) this.state.consultationAppointments = [];
        if (!this.state.consultationSessions) this.state.consultationSessions = [];
        if (!this.state.consultationMessages) this.state.consultationMessages = [];
        if (!this.state.consultationTranscriptNotes) this.state.consultationTranscriptNotes = [];
        if (!this.state.consultationPaymentSubmissions) this.state.consultationPaymentSubmissions = [];
        if (!this.state.suspiciousPaymentFlags) this.state.suspiciousPaymentFlags = [];
        if (!this.state.consultationPrescriptions) this.state.consultationPrescriptions = [];
        if (!this.state.prescriptionFulfilmentRequests) this.state.prescriptionFulfilmentRequests = [];
        if (!this.state.corporateClients) this.state.corporateClients = [];
        if (!this.state.corporateMembers) this.state.corporateMembers = [];
        if (!this.state.corporateEntitlements) this.state.corporateEntitlements = [];
        if (!this.state.corporateTransactions) this.state.corporateTransactions = [];
        if (!this.state.corporateInvoices) this.state.corporateInvoices = [];
        if (!this.state.corporatePayments) this.state.corporatePayments = [];
        if (!this.state.financeWallets) this.state.financeWallets = [];
        if (!this.state.walletLedgerEntries) this.state.walletLedgerEntries = [];
        if (!this.state.walletHolds) this.state.walletHolds = [];
        if (!this.state.settlementTransactions) this.state.settlementTransactions = [];
        if (!this.state.financeDisputes) this.state.financeDisputes = [];
        if (!this.state.financePaymentDestinations) this.state.financePaymentDestinations = [];
        if (!this.state.withdrawalRequests) this.state.withdrawalRequests = [];
        if (!this.state.withdrawalBatches) this.state.withdrawalBatches = [];
        if (!this.state.facilityBillingProfiles) this.state.facilityBillingProfiles = [];
        if (!this.state.platformFeeRuleHistory) this.state.platformFeeRuleHistory = [];
        if (!this.state.facilityCreditAccounts) this.state.facilityCreditAccounts = [];
        if (!this.state.facilityDebtLedger) this.state.facilityDebtLedger = [];
        if (!this.state.corporateServiceFeeRecords) this.state.corporateServiceFeeRecords = [];
        if (!this.state.facilityPlatformInvoices) this.state.facilityPlatformInvoices = [];
        if (!this.state.facilityInvoicePaymentSubmissions) this.state.facilityInvoicePaymentSubmissions = [];
        if (!this.state.facilityAccountRestrictions) this.state.facilityAccountRestrictions = [];
        if (!this.state.financialReconciliationItems) this.state.financialReconciliationItems = [];
        if (!this.state.financeAuditLogs) this.state.financeAuditLogs = [];
        if (!this.state.settlementJobLogs) this.state.settlementJobLogs = [];
        if (!this.state.financeSettingsHistory) this.state.financeSettingsHistory = [];
        if (!this.state.nonPharmacySubscriptionPlans || this.state.nonPharmacySubscriptionPlans.length === 0) {
          this.state.nonPharmacySubscriptionPlans = JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_PLANS));
        }
        if (!this.state.nonPharmacySubscriptionFeatures || this.state.nonPharmacySubscriptionFeatures.length === 0) {
          this.state.nonPharmacySubscriptionFeatures = JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_FEATURES));
        }
        if (!this.state.nonPharmacyAddonCatalog || this.state.nonPharmacyAddonCatalog.length === 0) {
          this.state.nonPharmacyAddonCatalog = JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_ADDONS));
        }
        if (!this.state.facilitySubscriptions) this.state.facilitySubscriptions = [];
        if (!this.state.facilitySubscriptionEntitlements) this.state.facilitySubscriptionEntitlements = [];
        if (!this.state.nonPharmacySubscriptionAddons) this.state.nonPharmacySubscriptionAddons = [];
        if (!this.state.nonPharmacySubscriptionPayments) this.state.nonPharmacySubscriptionPayments = [];
        if (!this.state.nonPharmacySubscriptionInvoices) this.state.nonPharmacySubscriptionInvoices = [];
        if (!this.state.subscriptionChangeRequests) this.state.subscriptionChangeRequests = [];
        if (!this.state.subscriptionAuditLogs) this.state.subscriptionAuditLogs = [];
        if (!this.state.subscriptionNotifications) this.state.subscriptionNotifications = [];
        if (!this.state.marketplaceFeeConfig) {
          this.state.marketplaceFeeConfig = JSON.parse(JSON.stringify(DEFAULT_MARKETPLACE_FEE_CONFIG));
        }
        if (!this.state.marketplaceFeeAudits) this.state.marketplaceFeeAudits = [];
        if (!this.state.providerTaxProfiles) this.state.providerTaxProfiles = [];
        if (!this.state.taxProfileAuditLogs) this.state.taxProfileAuditLogs = [];
        if (!this.state.sellerAllocations) this.state.sellerAllocations = [];
        if (!this.state.bookingReceipts) this.state.bookingReceipts = [];
        if (!this.state.sellerTaxInvoices) this.state.sellerTaxInvoices = [];
        if (!this.state.etimsTransmissions) this.state.etimsTransmissions = [];
        if (!this.state.glAccounts) this.state.glAccounts = [];
        if (!this.state.glJournalEntries) this.state.glJournalEntries = [];
        if (!this.state.splitRefunds) this.state.splitRefunds = [];
        if (!this.state.taxCreditNotes) this.state.taxCreditNotes = [];
        if (!this.state.centreRoleDefinitions || this.state.centreRoleDefinitions.length === 0) {
          this.state.centreRoleDefinitions = JSON.parse(JSON.stringify(DEFAULT_CENTRE_ROLE_DEFINITIONS));
        }
        if (!this.state.centreDepartments) this.state.centreDepartments = [];
        if (!this.state.facilityUserAssignments) this.state.facilityUserAssignments = [];
        if (!this.state.sensitiveRoleChangeRequests) this.state.sensitiveRoleChangeRequests = [];
        if (!this.state.staffInvitations) this.state.staffInvitations = [];
        if (!this.state.adminApprovalRequests) this.state.adminApprovalRequests = [];
        if (!this.state.identityAuditLogs) this.state.identityAuditLogs = [];
        if (!this.state.clinicalBreakGlassGrants) this.state.clinicalBreakGlassGrants = [];
        if (!this.state.centrePatientRegistrations) this.state.centrePatientRegistrations = [];
        if (!this.state.centreClinicalRecords) this.state.centreClinicalRecords = [];
        if (!this.state.centrePrescriptions) this.state.centrePrescriptions = [];
        if (!this.state.centreLabRequests) this.state.centreLabRequests = [];
        if (!this.state.centreCounsellingRecords) this.state.centreCounsellingRecords = [];
        if (!this.state.corporateWellnessPackages) this.state.corporateWellnessPackages = [];
        if (!this.state.centreRbacAuditLogs) this.state.centreRbacAuditLogs = [];
        if (!this.state.klinikDepartments || this.state.klinikDepartments.length === 0) {
          this.state.klinikDepartments = JSON.parse(JSON.stringify(DEFAULT_KLINIK_DEPARTMENTS));
        }
        if (!this.state.klinikRoleTemplates || this.state.klinikRoleTemplates.length === 0) {
          this.state.klinikRoleTemplates = JSON.parse(JSON.stringify(DEFAULT_KLINIK_ROLE_TEMPLATES));
        }
        if (!this.state.klinikInternalStaff) this.state.klinikInternalStaff = [];
        if (!this.state.klinikInternalSessions) this.state.klinikInternalSessions = [];
        if (!this.state.klinikCrossDeptHandovers) this.state.klinikCrossDeptHandovers = [];
        if (!this.state.klinikDepartmentTasks) this.state.klinikDepartmentTasks = [];
        if (!this.state.klinikEscalations) this.state.klinikEscalations = [];
        if (!this.state.klinikDepartmentAnnouncements) this.state.klinikDepartmentAnnouncements = [];
        if (!this.state.klinikInternalNotifications) this.state.klinikInternalNotifications = [];
        if (!this.state.klinikFinancialRequests) this.state.klinikFinancialRequests = [];
        if (!this.state.klinikCommercialLeads) this.state.klinikCommercialLeads = [];
        if (!this.state.klinikStaffAuditLogs) this.state.klinikStaffAuditLogs = [];
        if (!this.state.klinikGroupCeoProfiles) this.state.klinikGroupCeoProfiles = [];
        if (!this.state.klinikCeoSessions) this.state.klinikCeoSessions = [];
        if (!this.state.ceoBusinessUnits) this.state.ceoBusinessUnits = [];
        if (!this.state.ceoObjectives) this.state.ceoObjectives = [];
        if (!this.state.ceoDepartmentKpis) this.state.ceoDepartmentKpis = [];
        if (!this.state.ceoExecutiveTasks) this.state.ceoExecutiveTasks = [];
        if (!this.state.ceoDecisions) this.state.ceoDecisions = [];
        if (!this.state.ceoDepartmentReports) this.state.ceoDepartmentReports = [];
        if (!this.state.ceoDepartmentBudgets) this.state.ceoDepartmentBudgets = [];
        if (!this.state.ceoEnterpriseRisks) this.state.ceoEnterpriseRisks = [];
        if (!this.state.ceoAuditLogs) this.state.ceoAuditLogs = [];
        if (!this.state.clinicalDocuments) this.state.clinicalDocuments = [];
        if (!this.state.clinicalPrescriptions) this.state.clinicalPrescriptions = [];
        if (!this.state.clinicalLaboratoryRequests) this.state.clinicalLaboratoryRequests = [];
        if (!this.state.clinicalSpecialistReferrals) this.state.clinicalSpecialistReferrals = [];
        if (!this.state.referralSubmissions) this.state.referralSubmissions = [];
        if (!this.state.referralFacilityResponses) this.state.referralFacilityResponses = [];
        if (!this.state.clinicalResultsUploads) this.state.clinicalResultsUploads = [];
        if (!this.state.practitionerResultsReviews) this.state.practitionerResultsReviews = [];
        if (!this.state.clinicalDocumentAccessLogs) this.state.clinicalDocumentAccessLogs = [];
        if (!this.state.documentNotifications) this.state.documentNotifications = [];
        if (!this.state.counsellingRateCards) this.state.counsellingRateCards = [];
        if (!this.state.counsellingRateCardSettings) this.state.counsellingRateCardSettings = [];
        if (!this.state.counsellingNegotiatedRates) this.state.counsellingNegotiatedRates = [];
        if (!this.state.counsellingRateCardAuditLogs) this.state.counsellingRateCardAuditLogs = [];
        if (!this.state.counsellingEapPackages) this.state.counsellingEapPackages = [];
        if (!this.state.counsellingClientProfiles) this.state.counsellingClientProfiles = [];
        if (!this.state.counsellingBookingCases) this.state.counsellingBookingCases = [];
        if (!this.state.counsellingIntakeRecords) this.state.counsellingIntakeRecords = [];
        if (!this.state.counsellingConsentRecords) this.state.counsellingConsentRecords = [];
        if (!this.state.counsellingSafeguardingAlerts) this.state.counsellingSafeguardingAlerts = [];
        if (!this.state.counsellingCrisisConfigs) this.state.counsellingCrisisConfigs = [];
        if (!this.state.counsellingSosIncidents) this.state.counsellingSosIncidents = [];
        if (!this.state.suicideRiskAssessments) this.state.suicideRiskAssessments = [];
        if (!this.state.clientSafetyPlans) this.state.clientSafetyPlans = [];
        if (!this.state.stockMovementLedger) this.state.stockMovementLedger = [];
        if (!this.state.stocktakes) this.state.stocktakes = [];
        if (!this.state.stockPurchaseOrders) this.state.stockPurchaseOrders = [];
        if (!this.state.stockIntelligenceConfigs) this.state.stockIntelligenceConfigs = [];
        if (!this.state.monthlyHealthSnapshots) this.state.monthlyHealthSnapshots = [];
        if (!this.state.processingResponsibilityMatrix || this.state.processingResponsibilityMatrix.length === 0) {
          this.state.processingResponsibilityMatrix = JSON.parse(JSON.stringify(DEFAULT_PROCESSING_RESPONSIBILITY_MATRIX));
        }
        if (!this.state.providerDpaAgreements) this.state.providerDpaAgreements = [];
        if (!this.state.subProcessors || this.state.subProcessors.length === 0) {
          this.state.subProcessors = JSON.parse(JSON.stringify(DEFAULT_SUB_PROCESSORS));
        }
        if (!this.state.consentTouchpoints) this.state.consentTouchpoints = [];
        if (!this.state.minorGuardianConsents) this.state.minorGuardianConsents = [];
        if (!this.state.dataRetentionRules || this.state.dataRetentionRules.length === 0) {
          this.state.dataRetentionRules = JSON.parse(JSON.stringify(DEFAULT_DATA_RETENTION_RULES));
        }
        if (!this.state.legalHolds) this.state.legalHolds = [];
        if (!this.state.deletionCertificates) this.state.deletionCertificates = [];
        if (!this.state.dataBreachIncidents) this.state.dataBreachIncidents = [];
        if (!this.state.dpiaRecords || this.state.dpiaRecords.length === 0) {
          this.state.dpiaRecords = JSON.parse(JSON.stringify(DEFAULT_DPIA_RECORDS));
        }
        if (!this.state.legalReconciliationMatrix || this.state.legalReconciliationMatrix.length === 0) {
          this.state.legalReconciliationMatrix = JSON.parse(JSON.stringify(DEFAULT_LEGAL_RECONCILIATION_MATRIX));
        }
        if (!this.state.outstandingLegalDecisions || this.state.outstandingLegalDecisions.length === 0) {
          this.state.outstandingLegalDecisions = JSON.parse(JSON.stringify(DEFAULT_OUTSTANDING_LEGAL_DECISIONS));
        }

        // Idempotent migration: preserve existing departments and add missing defaults (Technology & Product, HR & Admin)
        const depts = (this.state.klinikDepartments ??= []);
        const templates = (this.state.klinikRoleTemplates ??= []);
        for (const defDept of DEFAULT_KLINIK_DEPARTMENTS) {
          if (!depts.some((d) => d.code === defDept.code)) {
            depts.push(JSON.parse(JSON.stringify(defDept)));
          }
        }
        for (const dept of depts) {
          if (dept.reports_to_ceo === undefined) {
            dept.reports_to_ceo = true;
          }
          const hasTemplates = templates.some((t) => t.department_code === dept.code);
          if (!hasTemplates) {
            templates.push(...buildRoleTemplatesForDepartment(dept));
          }
        }

        if (!this.state.purchaseOrders) this.state.purchaseOrders = [];
        if (!this.state.patientDuplicateReconciliationLogs) this.state.patientDuplicateReconciliationLogs = [];
        if (!this.state.patientCheckIns) this.state.patientCheckIns = [];
        if (!this.state.clinicalTriageAssessments) this.state.clinicalTriageAssessments = [];
        if (!this.state.clinicalTriageReassessments) this.state.clinicalTriageReassessments = [];
        if (!this.state.clinicalTriageEscalations) this.state.clinicalTriageEscalations = [];
        if (!this.state.structuredMedicalSoapNotes) this.state.structuredMedicalSoapNotes = [];
        if (!this.state.counsellingScreenings) this.state.counsellingScreenings = [];
        if (!this.state.counsellingClinicalNotes) this.state.counsellingClinicalNotes = [];
        if (!this.state.counsellingClientPreferences) this.state.counsellingClientPreferences = [];
        if (!this.state.counsellorDutyRosters) this.state.counsellorDutyRosters = [];
        if (!this.state.counsellorAllocations) this.state.counsellorAllocations = [];

        if (!this.state.defaultDeliveryPricing) {
          this.state.defaultDeliveryPricing = {
            base_fee_kes: 100,
            per_km_rate_kes: 25,
            minimum_fee_kes: 100,
            maximum_fee_kes: 1200,
            maximum_radius_km: 30,
            free_delivery_threshold_kes: 5000,
            is_enabled: true,
            updated_at: new Date().toISOString(),
            updated_by: 'SuperAdmin System Default',
          };
        }
        if (!this.state.subscriptionPackages) {
          try {
            const pkgFile = path.resolve(DATA_DIR, 'subscription_packages.json');
            if (fs.existsSync(pkgFile)) {
              this.state.subscriptionPackages = JSON.parse(fs.readFileSync(pkgFile, 'utf-8'));
            }
          } catch (e) {
            // ignore
          }
        }
        // Strict Production Data Isolation: Never auto-seed sample records in production
        // Invoices, transactions, patients, couriers, and inventory must only be created through authorized workflows.

        // Migrate any early records saved under stale Westlands ID to live Westlands ID before deduping
        const staleMigRes = migrateStaleFacilityState(
          this.state,
          STALE_WESTLANDS_FACILITY_ID,
          LIVE_WESTLANDS_FACILITY_ID
        );
        if (staleMigRes.changed) {
          recoveredFromFallback = true;
          console.log(
            `[AfyaConnect DB] Migrated stale facility ${STALE_WESTLANDS_FACILITY_ID} -> ${LIVE_WESTLANDS_FACILITY_ID}:`,
            staleMigRes
          );
        }

        // One-time startup deduplication of inventory across all facilities by (facility_id/pharmacy_id + batch_number), keeping the oldest row
        if (Array.isArray(this.state.inventory) && this.state.inventory.length > 0) {
          const deduped = dedupeInventoryCollection(this.state.inventory);
          if (deduped.removedCount > 0) {
            this.state.inventory = deduped.items;
            recoveredFromFallback = true;
            console.log(
              `[AfyaConnect DB] Deduplicated inventory on load: removed ${deduped.removedCount} duplicate row(s), kept ${deduped.items.length} unique batch row(s).`
            );
          }
        }

        if (recoveredFromFallback) {
          this.saveImmediate();
        }
        console.log(`[AfyaConnect DB] Loaded database for environment: ${env.toUpperCase()} (${this.state.pharmacies.length} facilities, ${this.state.users.length} users)`);
        return;
      }
    }

    // Initialize pristine state when no primary, mirror, or valid backup exists
    this.state = this.createPristineProductionState();
    this.saveImmediate();
    console.log(`[AfyaConnect DB] Initialized fresh ${env.toUpperCase()} database at ${filePath}`);
  }

  public getEnvironment(): EnvironmentMode {
    return this.activeEnv;
  }

  public isProduction(): boolean {
    return this.activeEnv === 'production';
  }

  public assertNotProduction(actionDescription: string): void {
    if (this.isProduction()) {
      throw new Error(`Safety Violation: Prohibited in Production environment (${actionDescription}).`);
    }
  }

  public getState(): DatabaseState {
    return this.state;
  }

  /**
   * Automatically persist changes to disk. Debounced to 200ms to avoid I/O bottlenecks.
   */
  public scheduleSave(): void {
    this.state.last_updated_at = new Date().toISOString();
    if (this.saveTimeout) clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => {
      this.saveTimeout = null;
      this.saveImmediate();
    }, 200);
  }

  public flushPendingSave(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    this.saveImmediate();
  }

  public saveImmediate(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
      this.saveTimeout = null;
    }
    try {
      this.ensureDirectories();
      this.state.last_updated_at = new Date().toISOString();
      const filePath = this.getDatabaseFilePath(this.activeEnv);
      const serialized = JSON.stringify(this.state, null, 2);
      this.writeFileAtomic(filePath, serialized);

      // Maintain verified mirror when state has persisted records
      if (
        Array.isArray(this.state.pharmacies) &&
        (this.state.pharmacies.length > 0 || this.state.users.length > 1 || this.state.patients.length > 0)
      ) {
        const lastGoodPath = this.getLastGoodFilePath(this.activeEnv);
        this.writeFileAtomic(lastGoodPath, serialized);
      }
    } catch (err) {
      console.error(`[AfyaConnect DB] Failed to save database to disk:`, err);
    }
  }

  /**
   * Create an immutable, timestamped backup file before any database alteration or environment switch.
   */
  public createBackup(reason = 'routine'): { backup_file: string; timestamp: string; total_records: number } {
    this.ensureDirectories();
    const now = new Date().toISOString();
    const timestampStr = now.replace(/[:.]/g, '-');
    const backupFileName = `backup-${this.activeEnv}-${timestampStr}-${reason}.json`;
    const backupPath = path.resolve(BACKUPS_DIR, backupFileName);

    const backupPayload = {
      backup_timestamp: now,
      environment: this.activeEnv,
      reason,
      state: this.state,
    };

    this.writeFileAtomic(backupPath, JSON.stringify(backupPayload, null, 2));

    const totalRecords =
      this.state.pharmacies.length +
      this.state.users.length +
      this.state.patients.length +
      this.state.prescriptions.length +
      this.state.inventory.length +
      this.state.posSales.length;

    console.log(`[AfyaConnect DB] Backup successfully created at: ${backupPath} (${totalRecords} records)`);
    return {
      backup_file: backupFileName,
      timestamp: now,
      total_records: totalRecords,
    };
  }

  public listBackups(): Array<{ file: string; created_at: string; size_bytes: number }> {
    this.ensureDirectories();
    const files = fs.readdirSync(BACKUPS_DIR);
    return files
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const fullPath = path.resolve(BACKUPS_DIR, f);
        const stats = fs.statSync(fullPath);
        return {
          file: f,
          created_at: stats.birthtime.toISOString(),
          size_bytes: stats.size,
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  /**
   * Switching to demonstration mode is permanently disabled in production.
   */
  public switchEnvironment(targetEnv: EnvironmentMode): { previous: EnvironmentMode; current: EnvironmentMode; backup: string } {
    if (targetEnv !== 'production') {
      throw new Error('Safety violation: Switching to demonstration mode is permanently disabled in production.');
    }
    return { previous: this.activeEnv, current: 'production', backup: 'none' };
  }

  /**
   * Reset demonstration data. Permanently forbidden in production.
   */
  public resetDemonstrationData(): { success: boolean; message: string } {
    throw new Error('Safety violation: Demo reset is forbidden in Production mode.');
  }

  /**
   * Restore database state from a verified snapshot payload.
   */
  public restoreSnapshot(targetState: DatabaseState): void {
    this.createBackup('pre-disaster-recovery-restore');
    this.state = targetState;
    this.saveImmediate();
  }

  public migrateStaleFacilityRecords(
    staleId: string = STALE_WESTLANDS_FACILITY_ID,
    liveId: string = LIVE_WESTLANDS_FACILITY_ID
  ): {
    changed: boolean;
    migratedCounts: Record<string, number>;
    mergedInventoryCount: number;
    removedInventoryCount: number;
  } {
    const res = migrateStaleFacilityState(this.state, staleId, liveId);
    if (res.changed) {
      this.saveImmediate();
    }
    return res;
  }
}

export function dedupeInventoryCollection(
  items: InventoryItem[]
): { items: InventoryItem[]; removedCount: number } {
  if (!Array.isArray(items) || items.length === 0) {
    return { items: [], removedCount: 0 };
  }

  // Sort deterministically by oldest created_at first so duplicates retain the oldest row
  const indexed = items.map((item, idx) => {
    const parsedTime = item.created_at ? Date.parse(item.created_at) : NaN;
    return {
      item,
      idx,
      ts: Number.isFinite(parsedTime) ? parsedTime : Number.MAX_SAFE_INTEGER,
    };
  });
  indexed.sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.idx - b.idx));

  const seenByKey = new Set<string>();
  const kept: InventoryItem[] = [];
  let removedCount = 0;

  for (const entry of indexed) {
    const item = entry.item;
    const facilityId = String(item.pharmacy_id || (item as any).facility_id || '').trim();
    const batch = String(item.batch_number || '').trim().toLowerCase();
    const key = batch ? `${facilityId}::${batch}` : `id::${item.id || entry.idx}`;
    if (seenByKey.has(key)) {
      removedCount += 1;
      continue;
    }
    seenByKey.add(key);
    kept.push(item);
  }

  return { items: kept, removedCount };
}

export const STALE_WESTLANDS_FACILITY_ID = '00feb823-b7c8-4482-a498-9293d885986a';
export const LIVE_WESTLANDS_FACILITY_ID = '00feb823-b7c8-44b2-a496-b293ddd58b0a';

export function migrateStaleFacilityState(
  state: DatabaseState,
  staleId: string = STALE_WESTLANDS_FACILITY_ID,
  liveId: string = LIVE_WESTLANDS_FACILITY_ID
): {
  changed: boolean;
  migratedCounts: Record<string, number>;
  mergedInventoryCount: number;
  removedInventoryCount: number;
} {
  const migratedCounts: Record<string, number> = {};
  let mergedInventoryCount = 0;
  let removedInventoryCount = 0;
  let changed = false;

  if (!staleId || !liveId || staleId === liveId) {
    return { changed: false, migratedCounts, mergedInventoryCount, removedInventoryCount };
  }

  const now = new Date().toISOString();
  const bumpCount = (key: string, by = 1) => {
    migratedCounts[key] = (migratedCounts[key] || 0) + by;
    changed = true;
  };

  // 1. Migrate & merge Inventory (sum current_stock if brand_name + batch_number or batch_number already exists under liveId)
  if (Array.isArray(state.inventory) && state.inventory.length > 0) {
    const staleRows = state.inventory.filter(
      (item) => item.pharmacy_id === staleId || (item as any).facility_id === staleId
    );
    if (staleRows.length > 0) {
      staleRows.sort((a, b) => {
        const ta = a.created_at ? Date.parse(a.created_at) : Number.MAX_SAFE_INTEGER;
        const tb = b.created_at ? Date.parse(b.created_at) : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });

      const removeIds = new Set<string>();
      for (const sItem of staleRows) {
        console.log('[Facility Migration] Found stale inventory item:', {
          id: sItem.id,
          stale_facility_id: staleId,
          brand_name: sItem.brand_name,
          batch_number: sItem.batch_number,
          current_stock: sItem.current_stock,
          unit_price_kes: sItem.unit_price_kes,
        });

        const sBatch = String(sItem.batch_number || '').trim().toLowerCase();
        const sBrand = String(sItem.brand_name || '').trim().toLowerCase();

        const liveMatch = state.inventory.find((lItem) => {
          if (removeIds.has(lItem.id) || lItem.id === sItem.id) return false;
          const lFac = String(lItem.pharmacy_id || (lItem as any).facility_id || '').trim();
          if (lFac !== liveId) return false;
          const lBatch = String(lItem.batch_number || '').trim().toLowerCase();
          if (sBatch && lBatch) {
            return lBatch === sBatch;
          }
          const lBrand = String(lItem.brand_name || '').trim().toLowerCase();
          return Boolean(sBrand && lBrand === sBrand && lBatch === sBatch);
        });

        if (liveMatch) {
          const mergedQty = (Number(liveMatch.current_stock) || 0) + (Number(sItem.current_stock) || 0);
          liveMatch.current_stock = mergedQty;
          liveMatch.pharmacy_id = liveId;
          (liveMatch as any).facility_id = liveId;
          liveMatch.status = computeInventoryStockStatus(mergedQty, liveMatch.reorder_level, liveMatch.status);
          liveMatch.updated_at = now;
          removeIds.add(sItem.id);
          mergedInventoryCount += 1;
          bumpCount('inventory');
        } else {
          sItem.pharmacy_id = liveId;
          (sItem as any).facility_id = liveId;
          sItem.updated_at = now;
          bumpCount('inventory');
        }
      }

      if (removeIds.size > 0) {
        state.inventory = state.inventory.filter((item) => !removeIds.has(item.id));
        removedInventoryCount += removeIds.size;
      }

      // Final sweep: ensure zero stale references remain
      const beforeCleanup = state.inventory.length;
      state.inventory = state.inventory.filter(
        (item) => item.pharmacy_id !== staleId && (item as any).facility_id !== staleId
      );
      if (state.inventory.length < beforeCleanup) {
        removedInventoryCount += beforeCleanup - state.inventory.length;
        changed = true;
      }
    }
  }

  // 2. Migrate simple facility/pharmacy-scoped collections
  const rebindCollection = (collectionName: keyof DatabaseState, fields: string[] = ['pharmacy_id', 'facility_id']) => {
    const arr = state[collectionName] as any;
    if (!Array.isArray(arr) || arr.length === 0) return;
    for (const row of arr) {
      if (!row || typeof row !== 'object') continue;
      let rowUpdated = false;
      for (const field of fields) {
        if (row[field] === staleId) {
          row[field] = liveId;
          rowUpdated = true;
        }
      }
      if (rowUpdated) {
        if ('updated_at' in row || fieldHasTimestamp(row)) {
          row.updated_at = now;
        }
        bumpCount(String(collectionName));
      }
    }
  };

  const fieldHasTimestamp = (row: any) => typeof row?.updated_at === 'string';

  rebindCollection('prescriptions');
  rebindCollection('prescriptionUploads');
  rebindCollection('customerOrders');
  rebindCollection('prescriptionTickets');
  rebindCollection('purchaseOrders');
  rebindCollection('stockPurchaseOrders');
  rebindCollection('posSales');
  rebindCollection('patients');
  rebindCollection('deliveryTasks');
  rebindCollection('stockMovementLedger');
  rebindCollection('stocktakes');
  rebindCollection('stockIntelligenceConfigs');
  rebindCollection('users');
  rebindCollection('auditLogs');
  rebindCollection('communications');
  rebindCollection('dispensingRecords');
  rebindCollection('renewalAlerts');
  rebindCollection('refillRequests');
  rebindCollection('vitalAlerts');
  rebindCollection('operatingExpenses');
  rebindCollection('invoices');
  rebindCollection('inAppNotifications');
  rebindCollection('telephonyConfigs');
  rebindCollection('callRecords');
  rebindCollection('voiceCampaigns');
  rebindCollection('voicePrompts');
  rebindCollection('telephonyWebhookEvents');
  rebindCollection('sasapayConfigs');
  rebindCollection('returnRequests');
  rebindCollection('refundTransactions');
  rebindCollection('deliveryIncidents');
  rebindCollection('pharmacyComplianceProfiles');
  rebindCollection('complianceDocuments');
  rebindCollection('customerConsultations', ['pharmacy_id', 'facility_id']);
  rebindCollection('prescriptionFulfilmentRequests', ['pharmacy_id', 'facility_id']);

  // 3. Migrate & Merge Finance Wallets and Ledger collections
  if (Array.isArray(state.financeWallets) && state.financeWallets.length > 0) {
    const staleWallet = state.financeWallets.find(
      (w) => w.owner_type === 'facility' && w.owner_id === staleId
    );
    if (staleWallet) {
      const liveWallet = state.financeWallets.find(
        (w) => w.owner_type === 'facility' && w.owner_id === liveId
      );
      if (liveWallet) {
        if (Array.isArray(state.walletLedgerEntries)) {
          for (const entry of state.walletLedgerEntries) {
            if (entry.wallet_id === staleWallet.id || (entry.owner_type === 'facility' && entry.owner_id === staleId)) {
              entry.wallet_id = liveWallet.id;
              entry.owner_id = liveId;
              bumpCount('walletLedgerEntries');
            }
          }
        }
        if (Array.isArray(state.walletHolds)) {
          for (const hold of state.walletHolds) {
            if (hold.wallet_id === staleWallet.id) {
              hold.wallet_id = liveWallet.id;
              bumpCount('walletHolds');
            }
          }
        }
        if (Array.isArray(state.settlementTransactions)) {
          for (const st of state.settlementTransactions) {
            if (st.wallet_id === staleWallet.id || (st.owner_type === 'facility' && st.owner_id === staleId)) {
              st.wallet_id = liveWallet.id;
              st.owner_id = liveId;
              bumpCount('settlementTransactions');
            }
          }
        }
        if (Array.isArray(state.financeDisputes)) {
          for (const d of state.financeDisputes) {
            if (d.wallet_id === staleWallet.id || (d as any).facility_id === staleId) {
              d.wallet_id = liveWallet.id;
              if ((d as any).facility_id === staleId) (d as any).facility_id = liveId;
              bumpCount('financeDisputes');
            }
          }
        }
        if (Array.isArray(state.withdrawalRequests)) {
          for (const wr of state.withdrawalRequests) {
            if (wr.wallet_id === staleWallet.id || (wr.owner_type === 'facility' && wr.owner_id === staleId)) {
              wr.wallet_id = liveWallet.id;
              wr.owner_id = liveId;
              bumpCount('withdrawalRequests');
            }
          }
        }

        liveWallet.pending_settlement_kes =
          (Number(liveWallet.pending_settlement_kes) || 0) + (Number(staleWallet.pending_settlement_kes) || 0);
        liveWallet.available_balance_kes =
          (Number(liveWallet.available_balance_kes) || 0) + (Number(staleWallet.available_balance_kes) || 0);
        liveWallet.disputed_amount_kes =
          (Number(liveWallet.disputed_amount_kes) || 0) + (Number(staleWallet.disputed_amount_kes) || 0);
        liveWallet.reserved_withdrawal_kes =
          (Number(liveWallet.reserved_withdrawal_kes) || 0) + (Number(staleWallet.reserved_withdrawal_kes) || 0);
        liveWallet.total_balance_kes =
          liveWallet.pending_settlement_kes + liveWallet.available_balance_kes + liveWallet.disputed_amount_kes;
        liveWallet.withdrawable_balance_kes = Math.max(
          0,
          liveWallet.available_balance_kes - liveWallet.reserved_withdrawal_kes
        );
        liveWallet.updated_at = now;

        state.financeWallets = state.financeWallets.filter((w) => w.id !== staleWallet.id);
        bumpCount('financeWallets');
      } else {
        staleWallet.owner_id = liveId;
        staleWallet.updated_at = now;
        bumpCount('financeWallets');
      }
    }
  }

  // Remaining finance collections keyed by owner_id or facility_id
  const rebindFinanceOwnerOrFacility = (collectionName: keyof DatabaseState) => {
    const arr = state[collectionName] as any;
    if (!Array.isArray(arr) || arr.length === 0) return;
    for (const row of arr) {
      if (!row || typeof row !== 'object') continue;
      let rowUpdated = false;
      if (row.owner_type === 'facility' && row.owner_id === staleId) {
        row.owner_id = liveId;
        rowUpdated = true;
      }
      if (row.facility_id === staleId) {
        row.facility_id = liveId;
        rowUpdated = true;
      }
      if (rowUpdated) bumpCount(String(collectionName));
    }
  };

  rebindFinanceOwnerOrFacility('walletLedgerEntries');
  rebindFinanceOwnerOrFacility('settlementTransactions');
  rebindFinanceOwnerOrFacility('financeDisputes');
  rebindFinanceOwnerOrFacility('financePaymentDestinations');
  rebindFinanceOwnerOrFacility('withdrawalRequests');
  rebindFinanceOwnerOrFacility('facilityBillingProfiles');
  rebindFinanceOwnerOrFacility('facilityCreditAccounts');
  rebindFinanceOwnerOrFacility('facilityDebtLedger');
  rebindFinanceOwnerOrFacility('corporateServiceFeeRecords');
  rebindFinanceOwnerOrFacility('facilityPlatformInvoices');
  rebindFinanceOwnerOrFacility('facilityInvoicePaymentSubmissions');
  rebindFinanceOwnerOrFacility('facilityAccountRestrictions');
  rebindFinanceOwnerOrFacility('financialReconciliationItems');
  rebindFinanceOwnerOrFacility('financeAuditLogs');

  // Remove any duplicate singleton facility finance config profiles created for both IDs
  if (Array.isArray(state.facilityBillingProfiles)) {
    const seen = new Set<string>();
    state.facilityBillingProfiles = state.facilityBillingProfiles.filter((p) => {
      if (seen.has(p.facility_id)) return false;
      seen.add(p.facility_id);
      return true;
    });
  }
  if (Array.isArray(state.facilityCreditAccounts)) {
    const seen = new Set<string>();
    state.facilityCreditAccounts = state.facilityCreditAccounts.filter((c) => {
      if (seen.has(c.facility_id)) return false;
      seen.add(c.facility_id);
      return true;
    });
  }

  return { changed, migratedCounts, mergedInventoryCount, removedInventoryCount };
}

export const storageManager = new StorageManager();
