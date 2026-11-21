import crypto from 'crypto';
import {
  CeoAuditLog,
  CeoBusinessUnitConfig,
  CeoDepartmentBudget,
  CeoDepartmentKpiTarget,
  CeoDepartmentReport,
  CeoEnterpriseRiskCategory,
  CeoEnterpriseRiskItem,
  CeoExecutiveDecision,
  CeoExecutiveTask,
  CeoReportType,
  CeoStrategicObjective,
  KlinikCeoSession,
  KlinikDepartmentCode,
  KlinikGroupCeoProfile,
  Role,
  UserSession,
} from '../../types';
import { validateStrongPassword } from '../../data/defaultKlinikInternal';
import { storageManager } from '../storage';
import { klinikInternalEngine, ReportRangeType } from './KlinikInternalEngine';
import { dispatchNotification } from '../notifications/notificationEngine';

const DEFAULT_BUSINESS_UNITS: CeoBusinessUnitConfig[] = [
  {
    id: 'bu-afyaconnect',
    code: 'afyaconnect',
    name: 'AfyaConnect',
    unit_head_name: 'Pharmacy Operations & Customer Success',
    supporting_departments: ['business_development', 'customer_success', 'pharmacy_operations', 'logistics_operations'],
    description: 'B2C medicine ordering, prescription ticketing, pharmacy network & last-mile courier fulfilment.',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'bu-telehealth',
    code: 'klinik_telehealth',
    name: 'Klinik Telehealth',
    unit_head_name: 'Clinical Governance & Telehealth Operations',
    supporting_departments: ['clinical_governance', 'customer_success', 'technology_product'],
    description: 'Licensed practitioner consultations, multidisciplinary professional centres & clinical governance.',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'bu-access',
    code: 'klinik_access',
    name: 'Klinik Access',
    unit_head_name: 'Business Development & Corporate Health',
    supporting_departments: ['business_development', 'customer_success', 'finance'],
    description: 'Corporate health programmes, institutional wellness plans & employer member benefits.',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'bu-wallet',
    code: 'klinik_wallet',
    name: 'Klinik Wallet',
    unit_head_name: 'Finance & Settlement Infrastructure',
    supporting_departments: ['finance', 'technology_product'],
    description: 'Facility settlement wallets, split payments, SasaPay/M-Pesa collections & credit accounts.',
    status: 'active',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

export class GroupCeoEngine {
  public ensureCollections() {
    const db = klinikInternalEngine.ensureCollections();
    if (!db.klinikGroupCeoProfiles) db.klinikGroupCeoProfiles = [];
    if (!db.klinikCeoSessions) db.klinikCeoSessions = [];
    if (!db.ceoBusinessUnits || db.ceoBusinessUnits.length === 0) {
      db.ceoBusinessUnits = JSON.parse(JSON.stringify(DEFAULT_BUSINESS_UNITS));
    }
    if (!db.ceoObjectives) db.ceoObjectives = [];
    if (!db.ceoDepartmentKpis) db.ceoDepartmentKpis = [];
    if (!db.ceoExecutiveTasks) db.ceoExecutiveTasks = [];
    if (!db.ceoDecisions) db.ceoDecisions = [];
    if (!db.ceoDepartmentReports) db.ceoDepartmentReports = [];
    if (!db.ceoDepartmentBudgets) db.ceoDepartmentBudgets = [];
    if (!db.ceoEnterpriseRisks) db.ceoEnterpriseRisks = [];
    if (!db.ceoAuditLogs) db.ceoAuditLogs = [];
    return db;
  }

  public recordCeoAudit(params: {
    user_id: string;
    user_name: string;
    role: Role;
    action: string;
    resource: string;
    resource_id?: string;
    details: string;
    outcome: 'allowed' | 'denied';
    ip_address?: string;
  }): CeoAuditLog {
    const db = this.ensureCollections();
    const now = new Date().toISOString();
    const prevHash = db.ceoAuditLogs![0]?.integrity_hash || 'KLINIK_CEO_GENESIS_HASH';
    const safeDetails = params.details.replace(/password|secret|token/gi, '[REDACTED]');
    const integrity_hash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          prevHash,
          user_id: params.user_id,
          role: params.role,
          action: params.action,
          resource: params.resource,
          resource_id: params.resource_id,
          outcome: params.outcome,
          timestamp: now,
        })
      )
      .digest('hex');

    const entry: CeoAuditLog = {
      id: `ceolog-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      user_id: params.user_id,
      user_name: params.user_name,
      role: params.role,
      action: params.action,
      resource: params.resource,
      resource_id: params.resource_id,
      details: safeDetails,
      outcome: params.outcome,
      date: now.slice(0, 10),
      timestamp: now,
      ip_address: params.ip_address || '127.0.0.1',
      integrity_hash,
    };

    db.ceoAuditLogs!.unshift(entry);
    if (db.ceoAuditLogs!.length > 5000) {
      db.ceoAuditLogs!.length = 5000;
    }

    if (!db.auditLogs) db.auditLogs = [];
    db.auditLogs.unshift({
      id: `audit-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      pharmacy_id: 'klinik_platform',
      pharmacy_name: 'Klinik Group HQ',
      user_id: params.user_id,
      user_name: params.user_name,
      user_role: params.role as any,
      event: (params.outcome === 'denied' ? 'ACCESS_BLOCKED' : 'SETTINGS_UPDATED') as any,
      severity: params.outcome === 'denied' ? 'warning' : 'info',
      details: `[${params.action}] (${params.resource}${params.resource_id ? ':' + params.resource_id : ''}) ${safeDetails}`,
      timestamp: now,
      ip_address: params.ip_address || '127.0.0.1',
    });

    storageManager.scheduleSave();
    return entry;
  }

  public getActiveCeoProfile(): KlinikGroupCeoProfile | null {
    const db = this.ensureCollections();
    return db.klinikGroupCeoProfiles!.find((c) => c.status === 'active') || null;
  }

  public getLatestCeoProfile(): KlinikGroupCeoProfile | null {
    const db = this.ensureCollections();
    return db.klinikGroupCeoProfiles!.find((c) => c.status === 'active') || db.klinikGroupCeoProfiles![0] || null;
  }

  public syncDepartmentHeadsToCeo(ceo: KlinikGroupCeoProfile | null) {
    const db = this.ensureCollections();
    const now = new Date().toISOString();
    for (const dept of db.klinikDepartments!) {
      dept.reports_to_ceo = true;
      dept.executive_manager_user_id = ceo?.user_id;
      dept.executive_manager_name = ceo?.full_name || 'CEO – Klinik Group';
      dept.updated_at = now;
    }
    for (const staff of db.klinikInternalStaff!) {
      if (staff.permission_level === 'department_head') {
        staff.reporting_manager_id = ceo?.user_id;
        staff.reporting_manager_name = ceo?.full_name || 'CEO – Klinik Group';
        staff.reporting_manager_role = 'klinik_group_ceo';
        staff.updated_at = now;
      }
    }
  }

  public assignGroupCeo(params: {
    actor: UserSession;
    full_name: string;
    official_email: string;
    phone: string;
    employee_id?: string;
    password: string;
    delegated_approval_limit_kes?: number;
    mfa_enabled?: boolean;
    must_change_password?: boolean;
    ip_address?: string;
  }): KlinikGroupCeoProfile {
    const db = this.ensureCollections();
    const email = params.official_email.trim().toLowerCase();
    const fullName = params.full_name.trim();
    const phone = params.phone.trim();
    const empId = (params.employee_id || `KLK-CEO-${Date.now().toString().slice(-4)}`).trim();

    if (!fullName || !email || !phone || !params.password) {
      throw new Error('full_name, official_email, phone, and password are required.');
    }

    const strength = validateStrongPassword(params.password);
    if (!strength.valid) {
      throw new Error(`Password policy failed: ${strength.errors.join('; ')}.`);
    }

    const existingEmailUser = db.users.find(
      (u) => u.email.toLowerCase() === email && u.role !== 'klinik_group_ceo'
    );
    if (existingEmailUser) {
      const err: any = new Error(`Email '${email}' is already assigned to another non-CEO account.`);
      err.status = 409;
      throw err;
    }

    const now = new Date().toISOString();

    // Suspend/deactivate any prior active CEO profile so a single Group CEO holds executive office
    for (const prev of db.klinikGroupCeoProfiles!) {
      if (prev.status === 'active' && prev.official_email.toLowerCase() !== email) {
        prev.status = 'deactivated';
        prev.updated_at = now;
        this.revokeCeoSessions(prev.user_id, 'Superseded by newly appointed CEO – Klinik Group');
        const prevUser = db.users.find((u) => u.id === prev.user_id);
        if (prevUser) prevUser.status = 'deactivated';
      }
    }

    const existingCeoProfile = db.klinikGroupCeoProfiles!.find(
      (c) => c.official_email.toLowerCase() === email
    );

    let ceoProfile: KlinikGroupCeoProfile;
    if (existingCeoProfile) {
      existingCeoProfile.full_name = fullName;
      existingCeoProfile.phone = phone;
      existingCeoProfile.employee_id = empId;
      existingCeoProfile.status = 'active';
      existingCeoProfile.mfa_enabled = Boolean(params.mfa_enabled);
      existingCeoProfile.delegated_approval_limit_kes = Number(
        params.delegated_approval_limit_kes ?? existingCeoProfile.delegated_approval_limit_kes ?? 2500000
      );
      existingCeoProfile.appointed_by_user_id = params.actor.id;
      existingCeoProfile.appointed_by_name = params.actor.name;
      existingCeoProfile.appointed_at = now;
      existingCeoProfile.updated_at = now;
      ceoProfile = existingCeoProfile;

      const user = db.users.find((u) => u.id === existingCeoProfile.user_id);
      if (user) {
        user.name = fullName;
        user.phone = phone;
        user.employee_id = empId;
        user.status = 'active';
        user.mfa_enabled = Boolean(params.mfa_enabled);
        user.temp_password = params.password;
        (user as any).password = params.password;
        user.must_change_password = Boolean(params.must_change_password);
      }
    } else {
      const userId = `user-klinik-ceo-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const profileId = `kceo-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

      const ceoUser: UserSession = {
        id: userId,
        pharmacy_id: 'klinik_platform',
        name: fullName,
        email,
        role: 'klinik_group_ceo',
        phone,
        status: 'active',
        mfa_enabled: Boolean(params.mfa_enabled),
        temp_password: params.password,
        must_change_password: Boolean(params.must_change_password),
        employee_id: empId,
        created_at: now,
      };
      (ceoUser as any).password = params.password;
      db.users.push(ceoUser);

      ceoProfile = {
        id: profileId,
        user_id: userId,
        employee_id: empId,
        full_name: fullName,
        official_email: email,
        phone,
        title: 'CEO – Klinik Group',
        status: 'active',
        mfa_enabled: Boolean(params.mfa_enabled),
        delegated_approval_limit_kes: Number(params.delegated_approval_limit_kes ?? 2500000),
        appointed_by_user_id: params.actor.id,
        appointed_by_name: params.actor.name,
        appointed_at: now,
        updated_at: now,
      };
      db.klinikGroupCeoProfiles!.unshift(ceoProfile);
    }

    this.syncDepartmentHeadsToCeo(ceoProfile);

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'APPOINT_GROUP_CEO',
      resource: 'klinik_group_ceo_profile',
      resource_id: ceoProfile.id,
      details: `SuperAdmin appointed ${ceoProfile.full_name} (${ceoProfile.official_email}) as CEO – Klinik Group; all department heads linked to CEO reporting line.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });

    storageManager.saveImmediate();
    return ceoProfile;
  }

  public updateCeoStatus(params: {
    actor: UserSession;
    ceoId: string;
    status: 'active' | 'suspended' | 'deactivated';
    reason?: string;
    ip_address?: string;
  }): KlinikGroupCeoProfile {
    const db = this.ensureCollections();
    const ceo = db.klinikGroupCeoProfiles!.find((c) => c.id === params.ceoId);
    if (!ceo) throw new Error('CEO profile not found.');

    ceo.status = params.status;
    ceo.updated_at = new Date().toISOString();
    const user = db.users.find((u) => u.id === ceo.user_id);
    if (user) user.status = params.status;

    if (params.status !== 'active') {
      this.revokeCeoSessions(ceo.user_id, `CEO account ${params.status}: ${params.reason || 'SuperAdmin action'}`);
    } else {
      this.syncDepartmentHeadsToCeo(ceo);
    }

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: `CEO_STATUS_${params.status.toUpperCase()}`,
      resource: 'klinik_group_ceo_profile',
      resource_id: ceo.id,
      details: `CEO account status set to '${params.status}'${params.reason ? ` (${params.reason})` : ''}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });

    storageManager.saveImmediate();
    return ceo;
  }

  public resetCeoPassword(params: {
    actor: UserSession;
    ceoId: string;
    new_password: string;
    must_change_password?: boolean;
    ip_address?: string;
  }) {
    const db = this.ensureCollections();
    const ceo = db.klinikGroupCeoProfiles!.find((c) => c.id === params.ceoId);
    if (!ceo) throw new Error('CEO profile not found.');

    const strength = validateStrongPassword(params.new_password);
    if (!strength.valid) {
      throw new Error(`Password policy failed: ${strength.errors.join('; ')}.`);
    }

    const user = db.users.find((u) => u.id === ceo.user_id);
    if (!user) throw new Error('CEO user record missing.');
    user.temp_password = params.new_password;
    (user as any).password = params.new_password;
    user.must_change_password = params.must_change_password ?? true;
    ceo.updated_at = new Date().toISOString();

    this.revokeCeoSessions(ceo.user_id, 'Password reset by SuperAdmin');

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'CEO_PASSWORD_RESET',
      resource: 'klinik_group_ceo_profile',
      resource_id: ceo.id,
      details: 'SuperAdmin reset CEO credentials and revoked active executive sessions.',
      outcome: 'allowed',
      ip_address: params.ip_address,
    });

    storageManager.saveImmediate();
    return { success: true };
  }

  public createCeoSession(params: {
    user: UserSession;
    ceo: KlinikGroupCeoProfile;
    ipAddress?: string;
  }): KlinikCeoSession {
    const db = this.ensureCollections();
    const now = Date.now();
    const token = `klinik-ceo-${crypto.randomBytes(10).toString('hex')}-${params.user.id}`;
    const session: KlinikCeoSession = {
      id: `ceosess-${now}-${Math.floor(100 + Math.random() * 900)}`,
      token,
      user_id: params.user.id,
      ceo_profile_id: params.ceo.id,
      revoked: false,
      ip_address: params.ipAddress || '127.0.0.1',
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + 8 * 60 * 60 * 1000).toISOString(),
      last_activity_at: new Date(now).toISOString(),
    };
    db.klinikCeoSessions!.unshift(session);
    if (db.klinikCeoSessions!.length > 200) db.klinikCeoSessions!.length = 200;
    (params.user as any).session_token = token;
    params.ceo.last_login = session.created_at;
    params.user.last_login = session.created_at;
    storageManager.saveImmediate();
    return session;
  }

  public revokeCeoSessions(userId: string, reason: string) {
    const db = this.ensureCollections();
    const now = new Date().toISOString();
    for (const s of db.klinikCeoSessions!) {
      if (s.user_id === userId && !s.revoked) {
        s.revoked = true;
        s.revoked_reason = reason;
        s.last_activity_at = now;
      }
    }
    const u = db.users.find((x) => x.id === userId);
    if (u && (u as any).session_token) {
      delete (u as any).session_token;
    }
    storageManager.saveImmediate();
  }

  public validateCeoSessionToken(token: string): { valid: boolean; reason?: string; session?: KlinikCeoSession } {
    const db = this.ensureCollections();
    const sess = db.klinikCeoSessions!.find((s) => s.token === token);
    if (!sess) return { valid: false, reason: 'CEO session token not recognized.' };
    if (sess.revoked) return { valid: false, reason: sess.revoked_reason || 'CEO session revoked.' };
    if (new Date(sess.expires_at).getTime() <= Date.now()) {
      sess.revoked = true;
      sess.revoked_reason = 'Session expired';
      storageManager.scheduleSave();
      return { valid: false, reason: 'Executive session expired. Please sign in again.' };
    }
    const ceo = db.klinikGroupCeoProfiles!.find((c) => c.id === sess.ceo_profile_id);
    if (!ceo || ceo.status !== 'active') {
      sess.revoked = true;
      sess.revoked_reason = `CEO account is ${ceo?.status || 'missing'}`;
      storageManager.saveImmediate();
      return { valid: false, reason: 'CEO account is no longer active.' };
    }
    sess.last_activity_at = new Date().toISOString();
    return { valid: true, session: sess };
  }

  public computeDashboard(range: ReportRangeType = 'monthly', customStart?: string, customEnd?: string) {
    const db = this.ensureCollections();
    const { start, end, label } = klinikInternalEngine.computeDateWindow(range, customStart, customEnd);
    const prevSpanMs = end.getTime() - start.getTime();
    const prevStart = new Date(start.getTime() - prevSpanMs);
    const prevEnd = new Date(start.getTime());

    const inPeriod = (iso?: string, sDate = start, eDate = end) => {
      if (!iso) return false;
      const t = new Date(iso).getTime();
      return !Number.isNaN(t) && t >= sDate.getTime() && t <= eDate.getTime();
    };

    const activeCeo = this.getLatestCeoProfile();
    const pharmacies = db.pharmacies || [];
    const activeFacilities = pharmacies.filter((p) => p.status === 'active');
    const customerProfiles = db.customerProfiles || [];
    const customerOrders = db.customerOrders || [];
    const subPayments = db.paymentSubmissions || [];
    const nonPharmSubPayments = db.nonPharmacySubscriptionPayments || [];
    const consultationSubs = db.consultationPaymentSubmissions || [];
    const consultationAppointments = db.consultationAppointments || [];
    const corpClients = db.corporateClients || [];
    const corpTx = db.corporateTransactions || [];
    const corpFeeRecords = db.corporateServiceFeeRecords || [];
    const walletEntries = db.walletLedgerEntries || [];
    const wallets = db.financeWallets || [];
    const creditAccounts = db.facilityCreditAccounts || [];
    const operatingExpenses = db.operatingExpenses || [];
    const courierEarnings = db.courierEarnings || [];
    const withdrawalRequests = db.withdrawalRequests || [];
    const budgets = db.ceoDepartmentBudgets || [];

    // 1. REAL PRODUCTION REVENUE & COLLECTIONS BY STREAM / BUSINESS UNIT
    const orderRevenuePeriod = customerOrders
      .filter((o) => o.payment_status === 'paid' && inPeriod(o.paid_at || o.created_at))
      .reduce((sum, o) => sum + (o.total_kes || o.total_amount || 0), 0);

    const pharmacySubRevenuePeriod = subPayments
      .filter((p) => p.status === 'APPROVED' && inPeriod(p.reviewed_at || p.submitted_at))
      .reduce((sum, p) => sum + (p.amount_paid || 0), 0);

    const nonPharmSubRevenuePeriod = nonPharmSubPayments
      .filter((p) => p.status === 'verified' && inPeriod(p.verified_at || p.submitted_at))
      .reduce((sum, p) => sum + (p.amount_paid_kes || 0), 0);

    const consultationRevenuePeriod = consultationSubs
      .filter((p) => p.status === 'VERIFIED' && inPeriod(p.reviewed_at || p.submitted_at))
      .reduce((sum, p) => sum + (p.amount_kes || 0), 0);

    const corporateRevenuePeriod = corpTx
      .filter((t) => t.status !== 'reversed' && inPeriod(t.created_at))
      .reduce((sum, t) => sum + (t.gross_amount_kes || 0), 0);

    const walletPlatformFeesPeriod = walletEntries
      .filter((w) => String(w.category || '').includes('fee') && inPeriod(w.created_at))
      .reduce((sum, w) => sum + Math.abs(w.amount_kes || 0), 0) +
      corpFeeRecords
        .filter((f) => inPeriod(f.created_at))
        .reduce((sum, f) => sum + (f.platform_fee_kes || 0), 0);

    const afyaConnectRevenue = orderRevenuePeriod + pharmacySubRevenuePeriod;
    const telehealthRevenue = consultationRevenuePeriod + nonPharmSubRevenuePeriod;
    const accessRevenue = corporateRevenuePeriod;
    const walletRevenue = walletPlatformFeesPeriod;

    const totalGroupRevenue = afyaConnectRevenue + telehealthRevenue + accessRevenue + walletRevenue;

    // Previous window revenue for overall business growth calculation
    const prevOrderRev = customerOrders
      .filter((o) => o.payment_status === 'paid' && inPeriod(o.paid_at || o.created_at, prevStart, prevEnd))
      .reduce((sum, o) => sum + (o.total_kes || o.total_amount || 0), 0);
    const prevPharmSub = subPayments
      .filter((p) => p.status === 'APPROVED' && inPeriod(p.reviewed_at || p.submitted_at, prevStart, prevEnd))
      .reduce((sum, p) => sum + (p.amount_paid || 0), 0);
    const prevNonPharmSub = nonPharmSubPayments
      .filter((p) => p.status === 'verified' && inPeriod(p.verified_at || p.submitted_at, prevStart, prevEnd))
      .reduce((sum, p) => sum + (p.amount_paid_kes || 0), 0);
    const prevConsultRev = consultationSubs
      .filter((p) => p.status === 'VERIFIED' && inPeriod(p.reviewed_at || p.submitted_at, prevStart, prevEnd))
      .reduce((sum, p) => sum + (p.amount_kes || 0), 0);
    const prevCorpRev = corpTx
      .filter((t) => t.status !== 'reversed' && inPeriod(t.created_at, prevStart, prevEnd))
      .reduce((sum, t) => sum + (t.gross_amount_kes || 0), 0);
    const prevTotalRevenue = prevOrderRev + prevPharmSub + prevNonPharmSub + prevConsultRev + prevCorpRev;

    const businessGrowthPct =
      prevTotalRevenue > 0
        ? Math.round(((totalGroupRevenue - prevTotalRevenue) / prevTotalRevenue) * 1000) / 10
        : totalGroupRevenue > 0
        ? 100
        : 0;

    // Operating expenditure from real DB collections (operatingExpenses + departmental actual spend + paid courier settlements)
    const opsExpensePeriod = operatingExpenses
      .filter((e) => inPeriod(e.date || e.created_at))
      .reduce((sum, e) => sum + (e.amount_kes || 0), 0);
    const deptActualSpendTotal = budgets.reduce((sum, b) => sum + (b.actual_expenditure_kes || 0), 0);
    const courierPayoutsPeriod = courierEarnings
      .filter((c) => c.payment_status === 'paid' && inPeriod(c.settled_at || c.earned_at))
      .reduce((sum, c) => sum + (c.net_courier_earnings_kes || 0), 0);
    const totalOperatingExpenditure = opsExpensePeriod + deptActualSpendTotal + courierPayoutsPeriod;

    const groupProfitabilityKes = totalGroupRevenue - totalOperatingExpenditure;
    const totalWithdrawalsPaid = withdrawalRequests
      .filter((w) => w.status === 'paid' || w.status === 'approved_queued_for_batch')
      .reduce((sum, w) => sum + (w.net_payout_kes || w.requested_amount_kes || 0), 0);
    const totalWalletLiquidityKes = wallets.reduce((sum, w) => sum + (w.available_balance_kes || 0), 0);
    const netCashFlowKes = totalGroupRevenue - totalOperatingExpenditure - totalWithdrawalsPaid;

    // Monthly Recurring Revenue (MRR) from active subscriptions & packages
    const activeNonPharmMrr = (db.facilitySubscriptions || [])
      .filter((s) => s.status === 'ACTIVE' || s.status === 'FREE TRIAL' || s.status === 'EXPIRING SOON')
      .reduce((sum, s) => {
        if (s.billing_cycle === 'annual') return sum + Math.round((s.base_price_kes || 0) / 12);
        if (s.billing_cycle === 'quarterly') return sum + Math.round((s.base_price_kes || 0) / 3);
        return sum + (s.base_price_kes || 0);
      }, 0);
    const packagesMap = db.subscriptionPackages || {};
    const activePharmMrr = pharmacies
      .filter((p) => p.status === 'active' && p.facility_type !== 'professional_centre')
      .reduce((sum, p) => {
        const tierKey = p.subscription_plan;
        const pkg = (packagesMap as any)[tierKey];
        return sum + Number(pkg?.monthly_price_kes || 0);
      }, 0);
    const mrrKes = activeNonPharmMrr + activePharmMrr;

    // Receivables & Collections
    const outstandingReceivablesKes =
      creditAccounts.reduce((sum, a) => sum + (a.current_debt_kes || 0), 0) +
      (db.facilityPlatformInvoices || [])
        .filter((inv) => inv.status !== 'paid' && inv.status !== 'cancelled')
        .reduce((sum, inv) => sum + (inv.total_amount_kes || inv.subtotal_kes || 0), 0) +
      (db.corporateInvoices || [])
        .filter((inv) => inv.status !== 'paid')
        .reduce((sum, inv) => sum + (inv.total_amount_kes || 0), 0);

    const pendingPaymentSubmissionsKes =
      subPayments.filter((p) => p.status === 'PENDING_REVIEW').reduce((s, p) => s + (p.amount_paid || 0), 0) +
      nonPharmSubPayments.filter((p) => p.status === 'pending_verification').reduce((s, p) => s + (p.amount_paid_kes || 0), 0);

    // 2. BUSINESS UNIT PERFORMANCE COMPARISON
    const newCustomersPeriod = customerProfiles.filter((c) => inPeriod(c.created_at)).length;
    const activeBusinessUnits = db.ceoBusinessUnits!.map((bu) => {
      let revenue = 0;
      let expenditure = 0;
      let customersAcquired = 0;
      let operationalMetricLabel = '';
      let operationalMetricValue = '';

      if (bu.code === 'afyaconnect') {
        revenue = afyaConnectRevenue;
        expenditure = courierPayoutsPeriod;
        customersAcquired = newCustomersPeriod;
        const ordersCount = customerOrders.length;
        const deliveredOrders = customerOrders.filter((o) => o.status === 'delivered' || o.status === 'completed').length;
        operationalMetricLabel = 'Orders Fulfilled';
        operationalMetricValue = `${deliveredOrders}/${ordersCount}`;
      } else if (bu.code === 'klinik_telehealth') {
        revenue = telehealthRevenue;
        expenditure = budgets
          .filter((b) => b.department_code === 'clinical_governance')
          .reduce((s, b) => s + (b.actual_expenditure_kes || 0), 0);
        customersAcquired = consultationAppointments.filter((a) => inPeriod(a.created_at)).length;
        const completedCons = consultationAppointments.filter((a) => a.status === 'completed').length;
        operationalMetricLabel = 'Consultations Completed';
        operationalMetricValue = `${completedCons}/${consultationAppointments.length}`;
      } else if (bu.code === 'klinik_access') {
        revenue = accessRevenue;
        expenditure = budgets
          .filter((b) => b.department_code === 'business_development')
          .reduce((s, b) => s + (b.actual_expenditure_kes || 0), 0);
        customersAcquired = (db.corporateMembers || []).filter((m) => inPeriod(m.created_at)).length;
        operationalMetricLabel = 'Corporate Clients';
        operationalMetricValue = `${corpClients.length} orgs`;
      } else if (bu.code === 'klinik_wallet') {
        revenue = walletRevenue;
        expenditure = budgets
          .filter((b) => b.department_code === 'finance')
          .reduce((s, b) => s + (b.actual_expenditure_kes || 0), 0);
        customersAcquired = wallets.filter((w) => inPeriod(w.created_at)).length;
        operationalMetricLabel = 'Active Wallets / Liquidity';
        operationalMetricValue = `${wallets.length} · KES ${totalWalletLiquidityKes.toLocaleString()}`;
      } else {
        const linkedDepts = new Set(bu.supporting_departments || []);
        expenditure = budgets
          .filter((b) => linkedDepts.has(b.department_code))
          .reduce((s, b) => s + (b.actual_expenditure_kes || 0), 0);
        operationalMetricLabel = 'Supporting Departments';
        operationalMetricValue = `${bu.supporting_departments.length} depts`;
      }

      const growthPct = revenue > 0 ? businessGrowthPct : 0;
      const opTasksOpen = db.klinikDepartmentTasks!.filter(
        (t) => bu.supporting_departments.includes(t.department_code) && t.status !== 'completed'
      ).length;

      return {
        ...bu,
        revenue_kes: revenue,
        expenditure_kes: expenditure,
        net_contribution_kes: revenue - expenditure,
        growth_pct: growthPct,
        customer_acquisition_count: customersAcquired,
        open_tasks_count: opTasksOpen,
        operational_metric_label: operationalMetricLabel,
        operational_metric_value: operationalMetricValue,
      };
    });

    // 3. DEPARTMENT PERFORMANCE (ALL 8+ DEPARTMENTS)
    const consolidated = klinikInternalEngine.computeConsolidatedReport(range, customStart, customEnd);
    const departmentPerformance = db.klinikDepartments!.map((dept) => {
      const deptMetric = consolidated.departments.find((d) => d.department_code === dept.code);
      const staffList = db.klinikInternalStaff!.filter((s) => s.department_code === dept.code);
      const head = dept.head_staff_id
        ? staffList.find((s) => s.id === dept.head_staff_id)
        : staffList.find((s) => s.permission_level === 'department_head');

      const kpiTargets = db.ceoDepartmentKpis!.filter((k) => k.department_code === dept.code);
      const liveKpis = deptMetric?.kpis || [];
      let avgAchievementPct = 0;
      if (kpiTargets.length > 0) {
        avgAchievementPct = Math.round(
          kpiTargets.reduce((sum, k) => sum + (k.achievement_pct || 0), 0) / kpiTargets.length
        );
      } else if (liveKpis.length > 0) {
        const pctKpis = liveKpis.filter((k) => k.unit === '%');
        if (pctKpis.length > 0) {
          avgAchievementPct = Math.round(
            pctKpis.reduce((sum, k) => sum + Math.min(100, Number(k.numeric) || 0), 0) / pctKpis.length
          );
        } else {
          const totalTasks = deptMetric?.tasks_summary.total || 0;
          const doneTasks = deptMetric?.tasks_summary.completed || 0;
          avgAchievementPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 100;
        }
      }

      const deptBudgetRecords = budgets.filter((b) => b.department_code === dept.code);
      const allocatedBudgetKes =
        deptBudgetRecords.length > 0
          ? deptBudgetRecords.reduce((s, b) => s + (b.allocated_budget_kes || 0), 0)
          : Number(dept.monthly_budget_kes || 0);
      const utilisedBudgetKes = deptBudgetRecords.reduce((s, b) => s + (b.actual_expenditure_kes || 0), 0);
      const budgetUtilisationPct =
        allocatedBudgetKes > 0 ? Math.round((utilisedBudgetKes / allocatedBudgetKes) * 100) : 0;

      const outstandingTasksCount =
        (deptMetric?.tasks_summary.open || 0) +
        db.ceoExecutiveTasks!.filter((t) => t.department_code === dept.code && t.status !== 'completed').length;

      const pendingReportsCount = db.ceoDepartmentReports!.filter(
        (r) =>
          r.department_code === dept.code &&
          (r.status === 'submitted' || r.status === 'under_review' || r.status === 'corrective_action_ordered')
      ).length;

      const riskAlertsCount =
        (deptMetric?.open_escalations_count || 0) +
        db.ceoEnterpriseRisks!.filter((r) => r.department_code === dept.code && r.status !== 'closed').length;

      let directRevenueKes = 0;
      if (dept.code === 'pharmacy_operations') directRevenueKes = orderRevenuePeriod;
      else if (dept.code === 'business_development') directRevenueKes = corporateRevenuePeriod;
      else if (dept.code === 'finance') directRevenueKes = pharmacySubRevenuePeriod + nonPharmSubRevenuePeriod + walletPlatformFeesPeriod;
      else if (dept.code === 'clinical_governance') directRevenueKes = consultationRevenuePeriod;

      return {
        department_id: dept.id,
        department_code: dept.code,
        department_name: dept.name,
        mandate: dept.mandate,
        status: dept.status,
        is_custom: Boolean(dept.is_custom),
        reports_to_ceo: dept.reports_to_ceo !== false,
        head_staff_id: head?.id || dept.head_staff_id || null,
        head_name: head?.full_name || dept.head_staff_name || 'Unassigned',
        head_email: head?.official_email || null,
        assigned_staff_count: staffList.length,
        active_staff_count: staffList.filter((s) => s.account_status === 'active').length,
        kpi_targets_count: kpiTargets.length,
        live_kpis: liveKpis,
        kpi_achievement_pct: avgAchievementPct,
        budget_allocated_kes: allocatedBudgetKes,
        budget_utilised_kes: utilisedBudgetKes,
        budget_utilisation_pct: budgetUtilisationPct,
        direct_revenue_kes: directRevenueKes,
        outstanding_tasks_count: outstandingTasksCount,
        pending_executive_decisions: pendingReportsCount,
        risk_alerts_count: riskAlertsCount,
      };
    });

    // 4. FINANCIAL OVERSIGHT & P&L SUMMARY
    const totalBudgetAllocatedKes = departmentPerformance.reduce((s, d) => s + d.budget_allocated_kes, 0);
    const totalBudgetActualKes = departmentPerformance.reduce((s, d) => s + d.budget_utilised_kes, 0);
    const budgetVarianceKes = totalBudgetAllocatedKes - totalBudgetActualKes;

    const financialOversight = {
      period_label: label,
      revenue_by_business_unit: activeBusinessUnits.map((b) => ({
        code: b.code,
        name: b.name,
        revenue_kes: b.revenue_kes,
      })),
      revenue_by_department: departmentPerformance
        .filter((d) => d.direct_revenue_kes > 0)
        .map((d) => ({
          department_code: d.department_code,
          department_name: d.department_name,
          revenue_kes: d.direct_revenue_kes,
        })),
      mrr_kes: mrrKes,
      operating_expenses_kes: totalOperatingExpenditure,
      outstanding_receivables_kes: outstandingReceivablesKes,
      collections_kes: totalGroupRevenue,
      pending_collections_verification_kes: pendingPaymentSubmissionsKes,
      wallet_liquidity_kes: totalWalletLiquidityKes,
      budget_vs_actual: {
        allocated_kes: totalBudgetAllocatedKes,
        actual_kes: totalBudgetActualKes,
        variance_kes: budgetVarianceKes,
        utilisation_pct: totalBudgetAllocatedKes > 0 ? Math.round((totalBudgetActualKes / totalBudgetAllocatedKes) * 100) : 0,
      },
      pnl_summary: {
        gross_revenue_kes: totalGroupRevenue,
        direct_payouts_kes: courierPayoutsPeriod,
        operating_expenses_kes: opsExpensePeriod + deptActualSpendTotal,
        net_ebitda_kes: groupProfitabilityKes,
        profit_margin_pct:
          totalGroupRevenue > 0 ? Math.round((groupProfitabilityKes / totalGroupRevenue) * 1000) / 10 : 0,
      },
    };

    // 5. ENTERPRISE RISK (ALL 7 CATEGORIES FROM LIVE SIGNALS + EXECUTIVE REGISTER)
    const manualRisks = db.ceoEnterpriseRisks!;
    const openEscalations = db.klinikEscalations!.filter((e) => e.status !== 'resolved' && e.status !== 'closed');
    const flaggedPayments = db.suspiciousPaymentFlags || [];
    const expiredProfs = (db.professionals || []).filter(
      (p) =>
        p.verification_status !== 'verified' ||
        p.status === 'suspended' ||
        p.regulatory_verification_status === 'suspended'
    );
    const openPrivacyRequests = (db.dataSubjectRequests || []).filter((r) => r.status !== 'fulfilled');
    const securityDeniedEvents = (db.auditLogs || []).filter(
      (a) => a.event === 'ACCESS_BLOCKED' || a.event === 'IDOR_ATTEMPT_BLOCKED'
    ).length + db.ceoAuditLogs!.filter((a) => a.outcome === 'denied').length;
    const openDeliveryExceptions = (db.deliveryExceptions || []).filter((e) => e.status !== 'resolved');
    const openReturns = (db.returnRequests || []).filter(
      (r) => r.status !== 'CLOSED' && r.status !== 'RESOLVED' && r.status !== 'REJECTED'
    );

    const riskCategories: Array<{
      category: CeoEnterpriseRiskCategory;
      label: string;
      live_signals_count: number;
      registered_risks_count: number;
      highest_severity: 'low' | 'medium' | 'high' | 'critical';
      summary: string;
    }> = [
      {
        category: 'clinical_governance',
        label: 'Clinical Governance Risks',
        live_signals_count: openEscalations.filter(
          (e) => e.source_department === 'clinical_governance' || e.target_department === 'clinical_governance'
        ).length + expiredProfs.length,
        registered_risks_count: manualRisks.filter((r) => r.category === 'clinical_governance' && r.status !== 'closed').length,
        highest_severity: expiredProfs.length > 0 ? 'high' : 'low',
        summary: `${expiredProfs.length} practitioner compliance flags · ${openEscalations.filter((e) => e.clinical_oversight_retained).length} clinical escalations`,
      },
      {
        category: 'financial',
        label: 'Financial Risks',
        live_signals_count: flaggedPayments.filter((f) => f.status === 'open').length + (outstandingReceivablesKes > 0 ? 1 : 0),
        registered_risks_count: manualRisks.filter((r) => r.category === 'financial' && r.status !== 'closed').length,
        highest_severity: flaggedPayments.length > 0 ? 'high' : outstandingReceivablesKes > 0 ? 'medium' : 'low',
        summary: `KES ${outstandingReceivablesKes.toLocaleString()} receivables · ${flaggedPayments.length} flagged payment checks`,
      },
      {
        category: 'regulatory_compliance',
        label: 'Regulatory & Compliance Risks',
        live_signals_count: pharmacies.filter((p) => p.status !== 'active').length + (db.complianceNotifications || []).filter((n) => n.severity === 'urgent').length,
        registered_risks_count: manualRisks.filter((r) => r.category === 'regulatory_compliance' && r.status !== 'closed').length,
        highest_severity: pharmacies.some((p) => p.status === 'suspended') ? 'high' : 'low',
        summary: `${pharmacies.filter((p) => p.status !== 'active').length} facilities pending/suspended compliance review`,
      },
      {
        category: 'data_protection',
        label: 'Data Protection Risks',
        live_signals_count: openPrivacyRequests.length + (db.privacyRequests || []).filter((p) => p.status !== 'COMPLETED').length,
        registered_risks_count: manualRisks.filter((r) => r.category === 'data_protection' && r.status !== 'closed').length,
        highest_severity: openPrivacyRequests.length > 0 ? 'medium' : 'low',
        summary: `${openPrivacyRequests.length} open data subject requests under ODPC governance`,
      },
      {
        category: 'cybersecurity',
        label: 'Cybersecurity Risks',
        live_signals_count: securityDeniedEvents,
        registered_risks_count: manualRisks.filter((r) => r.category === 'cybersecurity' && r.status !== 'closed').length,
        highest_severity: securityDeniedEvents > 10 ? 'high' : securityDeniedEvents > 0 ? 'medium' : 'low',
        summary: `${securityDeniedEvents} unauthorized/cross-tenant access blocks audited`,
      },
      {
        category: 'operational',
        label: 'Operational Risks',
        live_signals_count: openDeliveryExceptions.length + db.klinikDepartmentTasks!.filter((t) => t.status === 'blocked').length,
        registered_risks_count: manualRisks.filter((r) => r.category === 'operational' && r.status !== 'closed').length,
        highest_severity: openDeliveryExceptions.length > 0 ? 'medium' : 'low',
        summary: `${openDeliveryExceptions.length} delivery exceptions · ${db.klinikDepartmentTasks!.filter((t) => t.status === 'blocked').length} blocked internal tasks`,
      },
      {
        category: 'reputational',
        label: 'Reputational Risks',
        live_signals_count: openReturns.length + (db.participantFeedback || []).filter((f) => (f.rating_1_to_5 || 5) <= 2).length,
        registered_risks_count: manualRisks.filter((r) => r.category === 'reputational' && r.status !== 'closed').length,
        highest_severity: openReturns.length > 0 ? 'medium' : 'low',
        summary: `${openReturns.length} open customer complaints/returns · ${(db.participantFeedback || []).filter((f) => (f.rating_1_to_5 || 5) <= 2).length} low CSAT alerts`,
      },
    ];

    // 6. ORGANISATIONAL REPORTING HIERARCHY TREE
    const reportingHierarchy = {
      ceo: activeCeo
        ? {
            id: activeCeo.id,
            user_id: activeCeo.user_id,
            full_name: activeCeo.full_name,
            title: activeCeo.title,
            official_email: activeCeo.official_email,
            status: activeCeo.status,
            delegated_approval_limit_kes: activeCeo.delegated_approval_limit_kes,
          }
        : null,
      departments: departmentPerformance.map((d) => ({
        department_code: d.department_code,
        department_name: d.department_name,
        head_name: d.head_name,
        head_staff_id: d.head_staff_id,
        head_email: d.head_email,
        staff_count: d.assigned_staff_count,
        active_staff_count: d.active_staff_count,
        reports_to_ceo: d.reports_to_ceo,
      })),
      business_units_count: activeBusinessUnits.length,
    };

    return {
      generated_at: new Date().toISOString(),
      period_label: label,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
      ceo_profile: activeCeo,
      group_overview: {
        total_group_revenue_kes: totalGroupRevenue,
        total_operating_expenditure_kes: totalOperatingExpenditure,
        group_profitability_kes: groupProfitabilityKes,
        cash_flow_kes: netCashFlowKes,
        active_business_units_count: activeBusinessUnits.filter((b) => b.status === 'active').length,
        total_customers: customerProfiles.length,
        total_facilities: pharmacies.length,
        active_facilities: activeFacilities.length,
        overall_business_growth_pct: businessGrowthPct,
        active_departments_count: db.klinikDepartments!.filter((d) => d.status === 'active').length,
        total_internal_staff: db.klinikInternalStaff!.length,
      },
      business_units: activeBusinessUnits,
      department_performance: departmentPerformance,
      financial_oversight: financialOversight,
      enterprise_risk: {
        categories: riskCategories,
        registered_items: manualRisks,
        unresolved_interdepartmental_issues: [
          ...openEscalations.map((e) => ({
            id: e.id,
            source: 'department_escalation' as const,
            title: e.title,
            departments: `${e.source_department.replace(/_/g, ' ')} -> ${e.target_department.replace(/_/g, ' ')}`,
            severity: e.severity,
            status: e.status,
            created_at: e.created_at,
          })),
          ...db.ceoDepartmentReports!
            .filter((r) => Boolean(r.interdepartmental_issues?.trim()) && r.status !== 'approved')
            .map((r) => ({
              id: r.id,
              source: 'ceo_report' as const,
              title: `${r.department_name}: ${r.interdepartmental_issues}`,
              departments: r.department_name,
              severity: r.report_type === 'incident_risk_escalation' ? ('critical' as const) : ('medium' as const),
              status: r.status,
              created_at: r.submitted_at,
            })),
        ],
      },
      reporting_hierarchy: reportingHierarchy,
      objectives: db.ceoObjectives!,
      kpis: db.ceoDepartmentKpis!,
      executive_tasks: db.ceoExecutiveTasks!,
      decisions: db.ceoDecisions!,
      reports: db.ceoDepartmentReports!,
      budgets: db.ceoDepartmentBudgets!,
    };
  }

  public createBusinessUnit(params: {
    actor: UserSession;
    code: string;
    name: string;
    unit_head_name: string;
    supporting_departments: KlinikDepartmentCode[];
    description: string;
    ip_address?: string;
  }): CeoBusinessUnitConfig {
    const db = this.ensureCollections();
    const slug = params.code.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
    if (!slug || !params.name.trim()) throw new Error('Business unit code and name are required.');
    if (db.ceoBusinessUnits!.some((b) => b.code === slug)) {
      const err: any = new Error(`Business unit '${slug}' already exists.`);
      err.status = 409;
      throw err;
    }
    const now = new Date().toISOString();
    const unit: CeoBusinessUnitConfig = {
      id: `bu-${slug}-${Date.now()}`,
      code: slug,
      name: params.name.trim(),
      unit_head_name: params.unit_head_name.trim() || 'Executive Unit Lead',
      supporting_departments: Array.isArray(params.supporting_departments) ? params.supporting_departments : [],
      description: params.description.trim(),
      status: 'active',
      created_at: now,
      updated_at: now,
    };
    db.ceoBusinessUnits!.push(unit);
    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'CREATE_BUSINESS_UNIT',
      resource: 'ceo_business_unit',
      resource_id: unit.id,
      details: `Added Klinik business unit '${unit.name}' (${unit.code}).`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return unit;
  }

  public createObjective(params: {
    actor: UserSession;
    title: string;
    description: string;
    department_code: KlinikDepartmentCode;
    business_unit_code?: string;
    target_metric: string;
    target_value: number;
    unit: string;
    deadline: string;
    ip_address?: string;
  }): CeoStrategicObjective {
    const db = this.ensureCollections();
    const dept = db.klinikDepartments!.find((d) => d.code === params.department_code);
    if (!dept) throw new Error(`Department '${params.department_code}' not found.`);
    if (!params.title.trim() || !params.deadline) throw new Error('Objective title and deadline are required.');

    const now = new Date().toISOString();
    const obj: CeoStrategicObjective = {
      id: `cobj-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      title: params.title.trim(),
      description: params.description?.trim() || '',
      department_code: dept.code,
      department_name: dept.name,
      business_unit_code: params.business_unit_code || 'afyaconnect',
      target_metric: params.target_metric.trim() || 'Completion',
      target_value: Number(params.target_value) || 100,
      actual_value: 0,
      unit: params.unit?.trim() || '%',
      progress_pct: 0,
      deadline: params.deadline,
      status: 'on_track',
      assigned_by_user_id: params.actor.id,
      assigned_by_name: params.actor.name,
      created_at: now,
      updated_at: now,
    };
    db.ceoObjectives!.unshift(obj);

    klinikInternalEngine.notifyDepartment(dept.code, {
      title: `New CEO Strategic Objective: ${obj.title}`,
      message: `${params.actor.name} assigned objective targeting ${obj.target_value} ${obj.unit} by ${obj.deadline}.`,
      category: 'task',
      reference_id: obj.id,
    });

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'ASSIGN_STRATEGIC_OBJECTIVE',
      resource: 'ceo_objective',
      resource_id: obj.id,
      details: `Assigned strategic objective '${obj.title}' to ${dept.name} (target ${obj.target_value} ${obj.unit}).`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return obj;
  }

  public updateObjective(params: {
    actor: UserSession;
    id: string;
    actual_value?: number;
    status?: CeoStrategicObjective['status'];
    corrective_action_plan?: string;
    ip_address?: string;
  }): CeoStrategicObjective {
    const db = this.ensureCollections();
    const obj = db.ceoObjectives!.find((o) => o.id === params.id);
    if (!obj) throw new Error('Objective not found.');
    if (params.actual_value !== undefined) {
      obj.actual_value = Number(params.actual_value);
      obj.progress_pct = obj.target_value > 0 ? Math.min(100, Math.round((obj.actual_value / obj.target_value) * 100)) : 0;
    }
    if (params.status) obj.status = params.status;
    if (params.corrective_action_plan !== undefined) obj.corrective_action_plan = params.corrective_action_plan;
    obj.updated_at = new Date().toISOString();

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'UPDATE_STRATEGIC_OBJECTIVE',
      resource: 'ceo_objective',
      resource_id: obj.id,
      details: `Updated objective '${obj.title}' -> status ${obj.status}, progress ${obj.progress_pct}%.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return obj;
  }

  public upsertKpiTarget(params: {
    actor: UserSession;
    department_code: KlinikDepartmentCode;
    kpi_key: string;
    kpi_label: string;
    period: string;
    target_value: number;
    actual_value?: number;
    unit: string;
    ip_address?: string;
  }): CeoDepartmentKpiTarget {
    const db = this.ensureCollections();
    const dept = db.klinikDepartments!.find((d) => d.code === params.department_code);
    if (!dept) throw new Error(`Department '${params.department_code}' not found.`);

    const targetVal = Number(params.target_value) || 0;
    const actualVal = Number(params.actual_value ?? 0);
    const achPct = targetVal > 0 ? Math.round((actualVal / targetVal) * 100) : 0;
    const status: CeoDepartmentKpiTarget['status'] =
      achPct >= 100 ? 'exceeding' : achPct >= 80 ? 'on_track' : achPct >= 50 ? 'below_target' : 'critical';

    const existing = db.ceoDepartmentKpis!.find(
      (k) =>
        k.department_code === dept.code &&
        k.kpi_key === params.kpi_key.trim() &&
        k.period === params.period.trim()
    );
    const now = new Date().toISOString();

    if (existing) {
      existing.kpi_label = params.kpi_label.trim() || existing.kpi_label;
      existing.target_value = targetVal;
      if (params.actual_value !== undefined) existing.actual_value = actualVal;
      const effActual = existing.actual_value;
      existing.achievement_pct = targetVal > 0 ? Math.round((effActual / targetVal) * 100) : 0;
      existing.status =
        existing.achievement_pct >= 100
          ? 'exceeding'
          : existing.achievement_pct >= 80
          ? 'on_track'
          : existing.achievement_pct >= 50
          ? 'below_target'
          : 'critical';
      existing.unit = params.unit || existing.unit;
      existing.set_by_user_id = params.actor.id;
      existing.set_by_name = params.actor.name;
      existing.updated_at = now;

      this.recordCeoAudit({
        user_id: params.actor.id,
        user_name: params.actor.name,
        role: params.actor.role,
        action: 'UPDATE_DEPARTMENT_KPI_TARGET',
        resource: 'ceo_department_kpi',
        resource_id: existing.id,
        details: `Updated KPI '${existing.kpi_label}' for ${dept.name} (${existing.period}): target ${targetVal} ${existing.unit}.`,
        outcome: 'allowed',
        ip_address: params.ip_address,
      });
      storageManager.saveImmediate();
      return existing;
    }

    const kpi: CeoDepartmentKpiTarget = {
      id: `ckpi-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      department_code: dept.code,
      department_name: dept.name,
      kpi_key: params.kpi_key.trim(),
      kpi_label: params.kpi_label.trim(),
      period: params.period.trim() || new Date().toISOString().slice(0, 7),
      target_value: targetVal,
      actual_value: actualVal,
      unit: params.unit?.trim() || '%',
      achievement_pct: achPct,
      status,
      set_by_user_id: params.actor.id,
      set_by_name: params.actor.name,
      updated_at: now,
    };
    db.ceoDepartmentKpis!.unshift(kpi);

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'SET_DEPARTMENT_KPI_TARGET',
      resource: 'ceo_department_kpi',
      resource_id: kpi.id,
      details: `Set KPI target '${kpi.kpi_label}' for ${dept.name} (${kpi.period}): target ${kpi.target_value} ${kpi.unit}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return kpi;
  }

  public upsertBudget(params: {
    actor: UserSession;
    department_code: KlinikDepartmentCode;
    period: string;
    allocated_budget_kes: number;
    actual_expenditure_kes: number;
    committed_kes?: number;
    notes?: string;
    ip_address?: string;
  }): CeoDepartmentBudget {
    const db = this.ensureCollections();
    const dept = db.klinikDepartments!.find((d) => d.code === params.department_code);
    if (!dept) throw new Error(`Department '${params.department_code}' not found.`);

    const now = new Date().toISOString();
    const period = params.period.trim() || now.slice(0, 7);
    const existing = db.ceoDepartmentBudgets!.find(
      (b) => b.department_code === dept.code && b.period === period
    );

    if (existing) {
      existing.allocated_budget_kes = Number(params.allocated_budget_kes) || 0;
      existing.actual_expenditure_kes = Number(params.actual_expenditure_kes) || 0;
      existing.committed_kes = Number(params.committed_kes ?? existing.committed_kes ?? 0);
      existing.notes = params.notes?.trim() || existing.notes;
      existing.approved_by_user_id = params.actor.id;
      existing.approved_by_name = params.actor.name;
      existing.updated_at = now;
      dept.monthly_budget_kes = existing.allocated_budget_kes;

      this.recordCeoAudit({
        user_id: params.actor.id,
        user_name: params.actor.name,
        role: params.actor.role,
        action: 'UPDATE_DEPARTMENT_BUDGET',
        resource: 'ceo_department_budget',
        resource_id: existing.id,
        details: `Updated ${dept.name} budget (${period}): allocated KES ${existing.allocated_budget_kes.toLocaleString()}, actual KES ${existing.actual_expenditure_kes.toLocaleString()}.`,
        outcome: 'allowed',
        ip_address: params.ip_address,
      });
      storageManager.saveImmediate();
      return existing;
    }

    const budget: CeoDepartmentBudget = {
      id: `cbud-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      department_code: dept.code,
      department_name: dept.name,
      period,
      allocated_budget_kes: Number(params.allocated_budget_kes) || 0,
      actual_expenditure_kes: Number(params.actual_expenditure_kes) || 0,
      committed_kes: Number(params.committed_kes || 0),
      notes: params.notes?.trim(),
      approved_by_user_id: params.actor.id,
      approved_by_name: params.actor.name,
      updated_at: now,
    };
    dept.monthly_budget_kes = budget.allocated_budget_kes;
    db.ceoDepartmentBudgets!.unshift(budget);

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'APPROVE_DEPARTMENT_BUDGET',
      resource: 'ceo_department_budget',
      resource_id: budget.id,
      details: `Approved ${dept.name} budget (${period}): allocated KES ${budget.allocated_budget_kes.toLocaleString()}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return budget;
  }

  public createExecutiveTask(params: {
    actor: UserSession;
    title: string;
    description: string;
    department_code: KlinikDepartmentCode;
    business_unit_code?: string;
    task_type: CeoExecutiveTask['task_type'];
    priority: CeoExecutiveTask['priority'];
    deadline: string;
    ip_address?: string;
  }): CeoExecutiveTask {
    const db = this.ensureCollections();
    const dept = db.klinikDepartments!.find((d) => d.code === params.department_code);
    if (!dept) throw new Error(`Department '${params.department_code}' not found.`);
    if (!params.title.trim() || !params.deadline) throw new Error('Task title and deadline are required.');

    const head =
      db.klinikInternalStaff!.find((s) => s.id === dept.head_staff_id) ||
      db.klinikInternalStaff!.find((s) => s.department_code === dept.code && s.permission_level === 'department_head');

    const now = new Date().toISOString();
    const task: CeoExecutiveTask = {
      id: `ctask-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      title: params.title.trim(),
      description: params.description?.trim() || '',
      department_code: dept.code,
      department_name: dept.name,
      assigned_head_staff_id: head?.id,
      assigned_head_name: head?.full_name || dept.head_staff_name || 'Department Head',
      business_unit_code: params.business_unit_code,
      task_type: params.task_type || 'executive_action',
      priority: params.priority || 'high',
      deadline: params.deadline,
      progress_pct: 0,
      status: 'assigned',
      assigned_by_user_id: params.actor.id,
      assigned_by_name: params.actor.name,
      created_at: now,
      updated_at: now,
    };
    db.ceoExecutiveTasks!.unshift(task);

    klinikInternalEngine.notifyDepartment(dept.code, {
      title: `CEO Directive [${task.priority.toUpperCase()}]: ${task.title}`,
      message: `${params.actor.name} assigned a ${task.task_type.replace(/_/g, ' ')} due ${task.deadline}.`,
      category: task.priority === 'critical' ? 'escalation' : 'task',
      reference_id: task.id,
    });

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'ASSIGN_EXECUTIVE_TASK',
      resource: 'ceo_executive_task',
      resource_id: task.id,
      details: `Assigned executive task '${task.title}' to ${dept.name} (Head: ${task.assigned_head_name}, due ${task.deadline}).`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return task;
  }

  public updateExecutiveTask(params: {
    actor: UserSession;
    taskId: string;
    status?: CeoExecutiveTask['status'];
    progress_pct?: number;
    department_update_notes?: string;
    ceo_notes?: string;
    ip_address?: string;
  }): CeoExecutiveTask {
    const db = this.ensureCollections();
    const task = db.ceoExecutiveTasks!.find((t) => t.id === params.taskId);
    if (!task) throw new Error('Executive task not found.');

    if (params.status) {
      task.status = params.status;
      if (params.status === 'completed') {
        task.completed_at = new Date().toISOString();
        task.progress_pct = 100;
      }
    }
    if (params.progress_pct !== undefined) {
      task.progress_pct = Math.max(0, Math.min(100, Number(params.progress_pct)));
    }
    if (params.department_update_notes !== undefined) task.department_update_notes = params.department_update_notes;
    if (params.ceo_notes !== undefined) task.ceo_notes = params.ceo_notes;
    task.updated_at = new Date().toISOString();

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'UPDATE_EXECUTIVE_TASK',
      resource: 'ceo_executive_task',
      resource_id: task.id,
      details: `Updated executive task '${task.title}': status=${task.status}, progress=${task.progress_pct}%.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return task;
  }

  public recordDecision(params: {
    actor: UserSession;
    category: CeoExecutiveDecision['category'];
    title: string;
    summary: string;
    rationale: string;
    department_code?: KlinikDepartmentCode;
    business_unit_code?: string;
    related_report_id?: string;
    financial_impact_kes?: number;
    status?: CeoExecutiveDecision['status'];
    ip_address?: string;
  }): CeoExecutiveDecision {
    const db = this.ensureCollections();
    if (!params.title.trim() || !params.summary.trim()) {
      throw new Error('Decision title and summary are required.');
    }

    const ceo = this.getActiveCeoProfile();
    const limitKes = ceo?.delegated_approval_limit_kes ?? 2500000;
    const impact = Number(params.financial_impact_kes || 0);
    const withinDelegated = impact <= limitKes;

    const dept = params.department_code
      ? db.klinikDepartments!.find((d) => d.code === params.department_code)
      : undefined;

    const finalStatus: CeoExecutiveDecision['status'] =
      params.category === 'board_escalation' || !withinDelegated
        ? 'escalated_to_board'
        : params.status || 'approved';

    const now = new Date().toISOString();
    const decision: CeoExecutiveDecision = {
      id: `cdec-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      decision_number: `DEC-CEO-${new Date().getFullYear()}-${String((db.ceoDecisions?.length || 0) + 1).padStart(4, '0')}`,
      category: params.category,
      title: params.title.trim(),
      summary: params.summary.trim(),
      rationale: params.rationale?.trim() || '',
      department_code: dept?.code,
      department_name: dept?.name,
      business_unit_code: params.business_unit_code,
      related_report_id: params.related_report_id,
      financial_impact_kes: impact || undefined,
      within_delegated_authority: withinDelegated,
      status: finalStatus,
      board_packet_ref: finalStatus === 'escalated_to_board' ? `BRD-${Date.now().toString().slice(-6)}` : undefined,
      decided_by_user_id: params.actor.id,
      decided_by_name: params.actor.name,
      decided_at: now,
    };
    db.ceoDecisions!.unshift(decision);

    if (dept) {
      klinikInternalEngine.notifyDepartment(dept.code, {
        title: `Executive Decision (${decision.decision_number}): ${decision.title}`,
        message: `${params.actor.name} recorded decision [${decision.status.replace(/_/g, ' ')}]: ${decision.summary}`,
        category: decision.status === 'escalated_to_board' ? 'escalation' : 'approval',
        reference_id: decision.id,
      });
    }

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: finalStatus === 'escalated_to_board' ? 'BOARD_ESCALATION_RECORDED' : 'EXECUTIVE_DECISION_RECORDED',
      resource: 'ceo_executive_decision',
      resource_id: decision.id,
      details: `${decision.decision_number}: '${decision.title}' [${finalStatus}]${impact ? ` · Financial impact KES ${impact.toLocaleString()}` : ''}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });

    storageManager.saveImmediate();
    return decision;
  }

  public submitDepartmentReport(params: {
    actor: UserSession;
    report_type: CeoReportType;
    reporting_period: string;
    title: string;
    executive_summary: string;
    key_achievements?: string;
    kpi_summary?: Array<{ label: string; target: string; actual: string; unit?: string }>;
    budget_allocated_kes?: number;
    budget_utilised_kes?: number;
    risks_and_incidents?: string;
    interdepartmental_issues?: string;
    requested_ceo_decisions?: string;
    ip_address?: string;
  }): CeoDepartmentReport {
    const db = this.ensureCollections();
    const ctx = klinikInternalEngine.resolveContext(params.actor);
    if (!ctx) throw new Error('Active Klinik internal staff profile required.');
    if (ctx.staff.permission_level !== 'department_head') {
      const err: any = new Error('Only Department Heads may submit formal executive reports directly to the CEO – Klinik Group.');
      err.status = 403;
      throw err;
    }
    if (!params.title.trim() || !params.executive_summary.trim()) {
      throw new Error('Report title and executive_summary are required.');
    }

    const now = new Date().toISOString();
    const report: CeoDepartmentReport = {
      id: `crep-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      report_number: `RPT-${ctx.department.code.toUpperCase().slice(0, 4)}-${String((db.ceoDepartmentReports?.length || 0) + 1).padStart(4, '0')}`,
      department_code: ctx.department.code,
      department_name: ctx.department.name,
      report_type: params.report_type,
      reporting_period: params.reporting_period?.trim() || now.slice(0, 7),
      title: params.title.trim(),
      executive_summary: params.executive_summary.trim(),
      key_achievements: params.key_achievements?.trim() || '',
      kpi_summary: Array.isArray(params.kpi_summary) ? params.kpi_summary : [],
      budget_allocated_kes: Number(params.budget_allocated_kes || ctx.department.monthly_budget_kes || 0),
      budget_utilised_kes: Number(params.budget_utilised_kes || 0),
      risks_and_incidents: params.risks_and_incidents?.trim() || '',
      interdepartmental_issues: params.interdepartmental_issues?.trim() || '',
      requested_ceo_decisions: params.requested_ceo_decisions?.trim() || '',
      submitted_by_staff_id: ctx.staff.id,
      submitted_by_user_id: params.actor.id,
      submitted_by_name: ctx.staff.full_name,
      submitted_by_title: ctx.staff.job_title,
      status: 'submitted',
      submitted_at: now,
      updated_at: now,
    };
    db.ceoDepartmentReports!.unshift(report);

    const activeCeo = this.getActiveCeoProfile();
    dispatchNotification({
      event_key: `ceo_report:${report.id}`,
      recipient_role: 'klinik_group_ceo',
      recipient_roles: ['klinik_group_ceo'],
      recipient_user_id: activeCeo?.user_id,
      category: report.report_type === 'incident_risk_escalation' ? 'urgent' : 'action_required',
      title: `${ctx.department.name}: ${report.title}`,
      message: `${ctx.staff.full_name} submitted ${report.report_type.replace(/_/g, ' ')} (${report.reporting_period}) directly to CEO – Klinik Group.`,
      action_label: 'Review Report',
      target_tab: 'ceo:reports',
      reference_id: report.id,
      reference_number: report.report_number,
      entity_name: ctx.department.name,
      notification_type: report.report_type === 'incident_risk_escalation' ? 'executive_escalation' : 'ceo_report_submitted',
      workflow_type: 'executive_reporting',
      required_action: 'Review and approve, request revision, or issue corrective action plan',
      actor: { id: params.actor.id, name: params.actor.name, role: params.actor.role },
    });

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'SUBMIT_DEPARTMENT_REPORT_TO_CEO',
      resource: 'ceo_department_report',
      resource_id: report.id,
      details: `${ctx.department.name} Head submitted ${report.report_number} (${report.report_type}) to Group CEO.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });

    storageManager.saveImmediate();
    return report;
  }

  public reviewDepartmentReport(params: {
    actor: UserSession;
    reportId: string;
    status: 'approved' | 'revision_requested' | 'corrective_action_ordered' | 'escalated_to_board';
    ceo_review_notes: string;
    create_capa_task?: boolean;
    capa_deadline?: string;
    ip_address?: string;
  }) {
    const db = this.ensureCollections();
    const report = db.ceoDepartmentReports!.find((r) => r.id === params.reportId);
    if (!report) throw new Error('Department report not found.');

    const now = new Date().toISOString();
    report.status = params.status;
    report.ceo_review_notes = params.ceo_review_notes?.trim() || '';
    report.reviewed_by_user_id = params.actor.id;
    report.reviewed_by_name = params.actor.name;
    report.reviewed_at = now;
    report.updated_at = now;

    let createdCapaTask: CeoExecutiveTask | undefined;
    if (params.status === 'corrective_action_ordered' || params.create_capa_task) {
      createdCapaTask = this.createExecutiveTask({
        actor: params.actor,
        title: `CAPA: ${report.title}`,
        description: params.ceo_review_notes || `Corrective Action Plan ordered on ${report.report_number}.`,
        department_code: report.department_code,
        task_type: 'corrective_action_plan',
        priority: 'critical',
        deadline: params.capa_deadline || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        ip_address: params.ip_address,
      });
    }

    if (params.status === 'escalated_to_board') {
      this.recordDecision({
        actor: params.actor,
        category: 'board_escalation',
        title: `Board Escalation: ${report.department_name} (${report.report_number})`,
        summary: params.ceo_review_notes || report.executive_summary,
        rationale: `Escalated from ${report.report_type} review`,
        department_code: report.department_code,
        related_report_id: report.id,
        status: 'escalated_to_board',
        ip_address: params.ip_address,
      });
    }

    klinikInternalEngine.notifyDepartment(report.department_code, {
      title: `CEO Review [${params.status.replace(/_/g, ' ').toUpperCase()}]: ${report.report_number}`,
      message: `${params.actor.name} reviewed your report: ${report.ceo_review_notes || params.status}`,
      category: params.status === 'corrective_action_ordered' ? 'escalation' : 'approval',
      reference_id: report.id,
    });

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: `CEO_REPORT_REVIEW_${params.status.toUpperCase()}`,
      resource: 'ceo_department_report',
      resource_id: report.id,
      details: `CEO reviewed ${report.report_number} (${report.department_name}) -> ${params.status}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });

    storageManager.saveImmediate();
    return { report, capa_task: createdCapaTask };
  }

  public createRiskItem(params: {
    actor: UserSession;
    category: CeoEnterpriseRiskCategory;
    title: string;
    description: string;
    department_code?: KlinikDepartmentCode;
    business_unit_code?: string;
    severity: CeoEnterpriseRiskItem['severity'];
    likelihood: CeoEnterpriseRiskItem['likelihood'];
    mitigation_plan: string;
    owner_name: string;
    ip_address?: string;
  }): CeoEnterpriseRiskItem {
    const db = this.ensureCollections();
    if (!params.title.trim() || !params.description.trim()) {
      throw new Error('Risk title and description are required.');
    }
    const now = new Date().toISOString();
    const item: CeoEnterpriseRiskItem = {
      id: `crisk-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      category: params.category,
      title: params.title.trim(),
      description: params.description.trim(),
      department_code: params.department_code,
      business_unit_code: params.business_unit_code,
      severity: params.severity || 'high',
      likelihood: params.likelihood || 'medium',
      mitigation_plan: params.mitigation_plan?.trim() || '',
      owner_name: params.owner_name?.trim() || params.actor.name,
      status: 'open',
      logged_by_user_id: params.actor.id,
      logged_by_name: params.actor.name,
      created_at: now,
      updated_at: now,
    };
    db.ceoEnterpriseRisks!.unshift(item);
    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'LOG_ENTERPRISE_RISK',
      resource: 'ceo_enterprise_risk',
      resource_id: item.id,
      details: `Logged ${item.severity} enterprise risk [${item.category}]: ${item.title}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return item;
  }

  public updateRiskItem(params: {
    actor: UserSession;
    id: string;
    status?: CeoEnterpriseRiskItem['status'];
    mitigation_plan?: string;
    ip_address?: string;
  }): CeoEnterpriseRiskItem {
    const db = this.ensureCollections();
    const item = db.ceoEnterpriseRisks!.find((r) => r.id === params.id);
    if (!item) throw new Error('Enterprise risk item not found.');
    if (params.status) item.status = params.status;
    if (params.mitigation_plan !== undefined) item.mitigation_plan = params.mitigation_plan;
    item.updated_at = new Date().toISOString();

    this.recordCeoAudit({
      user_id: params.actor.id,
      user_name: params.actor.name,
      role: params.actor.role,
      action: 'UPDATE_ENTERPRISE_RISK',
      resource: 'ceo_enterprise_risk',
      resource_id: item.id,
      details: `Updated enterprise risk '${item.title}' -> status ${item.status}.`,
      outcome: 'allowed',
      ip_address: params.ip_address,
    });
    storageManager.saveImmediate();
    return item;
  }
}

export const groupCeoEngine = new GroupCeoEngine();
