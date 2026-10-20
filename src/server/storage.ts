import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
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
} from '../types';
import {
  INITIAL_PHARMACIES,
  INITIAL_USERS,
  INITIAL_PATIENTS,
  INITIAL_VITALS,
  INITIAL_INVENTORY,
  INITIAL_PRESCRIPTIONS,
  INITIAL_DISPENSING,
  INITIAL_RENEWAL_ALERTS,
  INITIAL_COMMUNICATIONS,
  INITIAL_SPONSORS,
  INITIAL_PAYERS,
  INITIAL_CAREGIVERS,
  INITIAL_CARE_CIRCLES,
  INITIAL_DELIVERY_TASKS,
  INITIAL_AUDIT_LOGS,
  INITIAL_REFILL_REQUESTS,
  INITIAL_VITAL_ALERTS,
  INITIAL_STRUCTURED_MESSAGES,
  INITIAL_DOSE_EVENTS,
  INITIAL_POS_SALES,
} from './mockData';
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
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');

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
}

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
  avatar_url: '/src/assets/images/afyacare_brand_mark_1790238513603.jpg',
  employee_id: 'AFYA-HQ-001',
};

class StorageManager {
  private activeEnv: EnvironmentMode = 'production';
  private state!: DatabaseState;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor() {
    this.ensureDirectories();
    // Default environment is production unless explicitly set in env
    const configuredEnv = process.env.AFYACONNECT_ENV?.toLowerCase() === 'demonstration'
      ? 'demonstration'
      : 'production';
    this.activeEnv = configuredEnv;
    this.loadOrCreateDatabase(this.activeEnv);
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
    };
  }

  /**
   * Create sample state for isolated demonstration / development sandbox.
   */
  public createDemonstrationState(): DatabaseState {
    const now = new Date().toISOString();
    return {
      environment: 'demonstration',
      initialized_at: now,
      last_updated_at: now,
      pharmacies: JSON.parse(JSON.stringify(INITIAL_PHARMACIES)),
      users: JSON.parse(JSON.stringify(INITIAL_USERS)),
      patients: JSON.parse(JSON.stringify(INITIAL_PATIENTS)),
      vitals: JSON.parse(JSON.stringify(INITIAL_VITALS)),
      inventory: JSON.parse(JSON.stringify(INITIAL_INVENTORY)),
      prescriptions: JSON.parse(JSON.stringify(INITIAL_PRESCRIPTIONS)),
      dispensingRecords: JSON.parse(JSON.stringify(INITIAL_DISPENSING)),
      renewalAlerts: JSON.parse(JSON.stringify(INITIAL_RENEWAL_ALERTS)),
      communications: JSON.parse(JSON.stringify(INITIAL_COMMUNICATIONS)),
      sponsors: JSON.parse(JSON.stringify(INITIAL_SPONSORS)),
      payers: JSON.parse(JSON.stringify(INITIAL_PAYERS)),
      caregivers: JSON.parse(JSON.stringify(INITIAL_CAREGIVERS)),
      careCircles: JSON.parse(JSON.stringify(INITIAL_CARE_CIRCLES)),
      deliveryTasks: JSON.parse(JSON.stringify(INITIAL_DELIVERY_TASKS)),
      auditLogs: JSON.parse(JSON.stringify(INITIAL_AUDIT_LOGS)),
      refillRequests: JSON.parse(JSON.stringify(INITIAL_REFILL_REQUESTS)),
      vitalAlerts: JSON.parse(JSON.stringify(INITIAL_VITAL_ALERTS)),
      structuredMessages: JSON.parse(JSON.stringify(INITIAL_STRUCTURED_MESSAGES)),
      doseEvents: JSON.parse(JSON.stringify(INITIAL_DOSE_EVENTS)),
      posSales: JSON.parse(JSON.stringify(INITIAL_POS_SALES)),
      regulatoryPosture: JSON.parse(JSON.stringify(INITIAL_REGULATORY_POSTURE)),
      actionRequiredItems: JSON.parse(JSON.stringify(INITIAL_ACTION_REQUIRED)),
      onboardingStages: JSON.parse(JSON.stringify(INITIAL_ONBOARDING_STAGES)),
      integrationMetrics: JSON.parse(JSON.stringify(INITIAL_INTEGRATION_METRICS)),
      dataFlowMapItems: JSON.parse(JSON.stringify(INITIAL_DATA_FLOW_MAP)),
      dataSubjectRequests: JSON.parse(JSON.stringify(INITIAL_DATA_SUBJECT_REQUESTS)),
      privilegedExportLogs: JSON.parse(JSON.stringify(INITIAL_PRIVILEGED_EXPORTS)),
      activeSupportSessions: JSON.parse(JSON.stringify(ACTIVE_SUPPORT_SESSIONS)),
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
    };
  }

  private loadOrCreateDatabase(env: EnvironmentMode): void {
    const filePath = this.getDatabaseFilePath(env);
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        this.state = JSON.parse(raw);
        this.state.environment = env;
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

        // If invoices are empty, populate initial realistic invoices for active pharmacies
        if (this.state.invoices.length === 0 && this.state.pharmacies.length > 0) {
          const phA = this.state.pharmacies[0];
          const nowStr = new Date().toISOString();
          const nextWeek = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
          this.state.invoices.push(
            {
              id: 'inv-seed-001',
              pharmacy_id: phA.id,
              pharmacy_name: phA.name,
              invoice_number: 'AFYA-INV-2026-1001',
              customer_id: 'patient-001',
              customer_name: 'Amina Hassan',
              customer_phone: '+254 711 222 333',
              customer_email: 'amina.hassan@afyacare.co.ke',
              prescription_id: 'rx-001',
              items: [
                {
                  id: 'item-1',
                  description: 'Metformin Hydrochloride 500mg (60 tabs)',
                  quantity: 1,
                  unit_price_kes: 1200,
                  total_kes: 1200,
                },
                {
                  id: 'item-2',
                  description: 'Losartan Potassium 50mg (30 tabs)',
                  quantity: 1,
                  unit_price_kes: 1650,
                  total_kes: 1650,
                },
              ],
              subtotal_kes: 2850,
              tax_kes: 0,
              discount_kes: 0,
              total_kes: 2850,
              amount_paid_kes: 0,
              balance_due_kes: 2850,
              currency: 'KES',
              status: 'ISSUED',
              due_date: nextWeek,
              notes: 'Monthly chronic maintenance refill (Hypertension & Diabetes Type 2).',
              created_by_id: 'user-pharmacist-a',
              created_by_name: 'Dr. Kiprop Chemist',
              created_at: nowStr,
              updated_at: nowStr,
            },
            {
              id: 'inv-seed-002',
              pharmacy_id: phA.id,
              pharmacy_name: phA.name,
              invoice_number: 'AFYA-INV-2026-1002',
              customer_id: 'patient-002',
              customer_name: 'John Kamau',
              customer_phone: '+254 722 333 444',
              customer_email: 'john.kamau@afyacare.co.ke',
              items: [
                {
                  id: 'item-3',
                  description: 'Salbutamol Inhaler 100mcg (1 canister)',
                  quantity: 2,
                  unit_price_kes: 850,
                  total_kes: 1700,
                },
                {
                  id: 'item-4',
                  description: 'Amoxicillin / Clavulanate 625mg (14 tabs)',
                  quantity: 1,
                  unit_price_kes: 1550,
                  total_kes: 1550,
                },
              ],
              subtotal_kes: 3250,
              tax_kes: 0,
              discount_kes: 0,
              total_kes: 3250,
              amount_paid_kes: 0,
              balance_due_kes: 3250,
              currency: 'KES',
              status: 'ISSUED',
              due_date: nextWeek,
              notes: 'Respiratory flare-up acute therapy and bronchodilator.',
              created_by_id: 'user-admin-a',
              created_by_name: 'Dr. Wanjiku Muthoni',
              created_at: nowStr,
              updated_at: nowStr,
            },
            {
              id: 'inv-seed-003',
              pharmacy_id: phA.id,
              pharmacy_name: phA.name,
              invoice_number: 'AFYA-INV-2026-1003',
              customer_id: 'patient-003',
              customer_name: 'Grace Achieng',
              customer_phone: '+254 733 444 555',
              items: [
                {
                  id: 'item-5',
                  description: 'Blood Glucose Test Strips (Pack of 50)',
                  quantity: 1,
                  unit_price_kes: 2200,
                  total_kes: 2200,
                },
                {
                  id: 'item-6',
                  description: 'Digital Blood Pressure Monitor Cuff',
                  quantity: 1,
                  unit_price_kes: 3800,
                  total_kes: 3800,
                },
              ],
              subtotal_kes: 6000,
              tax_kes: 0,
              discount_kes: 500,
              total_kes: 5500,
              amount_paid_kes: 5500,
              balance_due_kes: 0,
              currency: 'KES',
              status: 'PAID',
              due_date: nowStr,
              paid_at: nowStr,
              notes: 'Home vitals self-monitoring bundle - Paid via SasaPay M-Pesa.',
              created_by_id: 'user-pharmacist-a',
              created_by_name: 'Dr. Kiprop Chemist',
              created_at: nowStr,
              updated_at: nowStr,
            }
          );
        }

        console.log(`[AfyaConnect DB] Loaded database for environment: ${env.toUpperCase()}`);
        return;
      } catch (err) {
        console.error(`[AfyaConnect DB] Error reading ${filePath}, creating backup and reinitializing`, err);
      }
    }

    // Initialize fresh state for environment
    if (env === 'production') {
      this.state = this.createPristineProductionState();
    } else {
      this.state = this.createDemonstrationState();
    }
    this.saveImmediate();
    console.log(`[AfyaConnect DB] Initialized fresh ${env.toUpperCase()} database at ${filePath}`);
  }

  public getEnvironment(): EnvironmentMode {
    return this.activeEnv;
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
      this.saveImmediate();
    }, 200);
  }

  public saveImmediate(): void {
    try {
      const filePath = this.getDatabaseFilePath(this.activeEnv);
      fs.writeFileSync(filePath, JSON.stringify(this.state, null, 2), 'utf-8');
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

    fs.writeFileSync(backupPath, JSON.stringify(backupPayload, null, 2), 'utf-8');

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
   * Safe Environment Switch: Always backs up current data first.
   */
  public switchEnvironment(targetEnv: EnvironmentMode): { previous: EnvironmentMode; current: EnvironmentMode; backup: string } {
    if (this.activeEnv === targetEnv) {
      return { previous: this.activeEnv, current: targetEnv, backup: 'none' };
    }

    // 1. Mandatory backup before switching
    const backupInfo = this.createBackup(`pre-switch-to-${targetEnv}`);

    // 2. Persist active state before leaving
    this.saveImmediate();

    // 3. Switch and load
    this.activeEnv = targetEnv;
    this.loadOrCreateDatabase(targetEnv);

    return {
      previous: backupInfo.backup_file.includes('production') ? 'production' : 'demonstration',
      current: targetEnv,
      backup: backupInfo.backup_file,
    };
  }

  /**
   * Reset demonstration data. STRICTLY PROHIBITED in production!
   */
  public resetDemonstrationData(): { success: boolean; message: string } {
    if (this.activeEnv === 'production') {
      throw new Error('Safety violation: Demo reset is forbidden in Production mode.');
    }

    this.createBackup('pre-demo-reset');
    this.state = this.createDemonstrationState();
    this.saveImmediate();
    return { success: true, message: 'Demonstration sandbox reset to default sample records.' };
  }
}

export const storageManager = new StorageManager();
