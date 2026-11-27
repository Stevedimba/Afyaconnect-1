import {
  FacilitySubscription,
  FacilitySubscriptionEntitlement,
  MarketplaceFeeAuditRecord,
  MarketplaceFeeConfig,
  NonPharmacyAddonCatalogItem,
  NonPharmacyBillingCycle,
  NonPharmacyFacilityCategory,
  NonPharmacyFeatureDefinition,
  NonPharmacyFeatureKey,
  NonPharmacySubscriptionAddonPurchase,
  NonPharmacySubscriptionInvoice,
  NonPharmacySubscriptionPayment,
  NonPharmacySubscriptionPlan,
  PharmacyTenant,
  SubscriptionAuditLog,
  SubscriptionChangeRequest,
  SubscriptionNotificationRecord,
} from '../../types';
import {
  DEFAULT_MARKETPLACE_FEE_CONFIG,
  DEFAULT_NON_PHARMACY_ADDONS,
  DEFAULT_NON_PHARMACY_FEATURES,
  DEFAULT_NON_PHARMACY_PLANS,
} from '../../data/defaultNonPharmacySubscriptions';
import { DatabaseState, storageManager } from '../storage.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function addDaysIso(fromIso: string, days: number): string {
  const base = new Date(fromIso).getTime();
  return new Date(base + days * 86400000).toISOString();
}

function daysBetween(fromMs: number, toMs: number): number {
  return Math.ceil((toMs - fromMs) / 86400000);
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
}

export function isNonPharmacyFacility(facility?: Partial<PharmacyTenant> | null): boolean {
  if (!facility) return false;
  const ft = facility.facility_type as string | undefined;
  return ft === 'professional_centre' || ft === 'individual' || ft === 'enterprise';
}

export function resolveFacilityCategory(facility?: Partial<PharmacyTenant> | null): NonPharmacyFacilityCategory {
  if (!facility) return 'professional_centre';
  if ((facility.facility_type as string) === 'enterprise') return 'enterprise';
  if (facility.practice_mode === 'individual' || (facility.facility_type as string) === 'individual') {
    return 'individual';
  }
  return 'professional_centre';
}

function cycleDurationDays(cycle: NonPharmacyBillingCycle): number {
  if (cycle === 'annual') return 365;
  if (cycle === 'quarterly') return 90;
  return 30;
}

function cycleMonthsMultiplier(cycle: NonPharmacyBillingCycle): number {
  if (cycle === 'annual') return 12;
  if (cycle === 'quarterly') return 3;
  return 1;
}

export class ProfessionalSubscriptionEngine {
  public ensureCollections(): DatabaseState {
    const db = storageManager.getState();
    if (!db.nonPharmacySubscriptionPlans || db.nonPharmacySubscriptionPlans.length === 0) {
      db.nonPharmacySubscriptionPlans = JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_PLANS));
    } else {
      // Enforce policy: free trial applies exclusively to the Individual Professional plan
      db.nonPharmacySubscriptionPlans.forEach((plan) => {
        if (plan.code === 'individual_professional') {
          if (!plan.trial_days_default || plan.trial_days_default <= 0) {
            plan.trial_days_default = 14;
          }
        } else if (plan.trial_days_default !== 0) {
          plan.trial_days_default = 0;
        }
      });
    }
    if (!db.nonPharmacySubscriptionFeatures || db.nonPharmacySubscriptionFeatures.length === 0) {
      db.nonPharmacySubscriptionFeatures = JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_FEATURES));
    }
    if (!db.nonPharmacyAddonCatalog || db.nonPharmacyAddonCatalog.length === 0) {
      db.nonPharmacyAddonCatalog = JSON.parse(JSON.stringify(DEFAULT_NON_PHARMACY_ADDONS));
    }
    if (!db.facilitySubscriptions) db.facilitySubscriptions = [];
    if (!db.facilitySubscriptionEntitlements) db.facilitySubscriptionEntitlements = [];
    if (!db.nonPharmacySubscriptionAddons) db.nonPharmacySubscriptionAddons = [];
    if (!db.nonPharmacySubscriptionPayments) db.nonPharmacySubscriptionPayments = [];
    if (!db.nonPharmacySubscriptionInvoices) db.nonPharmacySubscriptionInvoices = [];
    if (!db.subscriptionChangeRequests) db.subscriptionChangeRequests = [];
    if (!db.subscriptionAuditLogs) db.subscriptionAuditLogs = [];
    if (!db.subscriptionNotifications) db.subscriptionNotifications = [];
    if (!db.marketplaceFeeConfig) {
      db.marketplaceFeeConfig = JSON.parse(JSON.stringify(DEFAULT_MARKETPLACE_FEE_CONFIG));
    }
    if (!db.marketplaceFeeAudits) db.marketplaceFeeAudits = [];
    return db;
  }

  public getPlans(includeArchived = false): NonPharmacySubscriptionPlan[] {
    const db = this.ensureCollections();
    return db
      .nonPharmacySubscriptionPlans!.filter((p) => (includeArchived ? true : p.status !== 'archived'))
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  public getPlanByCodeOrId(codeOrId?: string, category?: NonPharmacyFacilityCategory): NonPharmacySubscriptionPlan {
    const plans = this.getPlans(true);
    if (codeOrId) {
      const direct = plans.find((p) => p.code === codeOrId || p.id === codeOrId);
      if (direct) return direct;
      // Map legacy registration tiers cleanly
      if (codeOrId === 'basic') {
        return plans.find((p) => p.code === 'individual_professional') || plans[0];
      }
      if (codeOrId === 'standard') {
        return (
          plans.find((p) =>
            category === 'individual' ? p.code === 'individual_professional' : p.code === 'professional_centre'
          ) || plans[0]
        );
      }
      if (codeOrId === 'premium') {
        return plans.find((p) => p.code === 'professional_centre_plus') || plans[0];
      }
    }
    if (category === 'individual') {
      return plans.find((p) => p.code === 'individual_professional') || plans[0];
    }
    if (category === 'enterprise') {
      return plans.find((p) => p.code === 'enterprise_network') || plans[0];
    }
    return plans.find((p) => p.code === 'professional_centre') || plans[0];
  }

  public getFeatures(): NonPharmacyFeatureDefinition[] {
    return this.ensureCollections().nonPharmacySubscriptionFeatures!;
  }

  public getAddonCatalog(): NonPharmacyAddonCatalogItem[] {
    return this.ensureCollections().nonPharmacyAddonCatalog!;
  }

  public getMarketplaceFeeConfig(): MarketplaceFeeConfig {
    return this.ensureCollections().marketplaceFeeConfig!;
  }

  public computeCyclePrice(plan: NonPharmacySubscriptionPlan, cycle: NonPharmacyBillingCycle, promoPct = 0): {
    gross_kes: number;
    discount_kes: number;
    net_kes: number;
  } {
    const base =
      cycle === 'annual'
        ? plan.annual_price_kes
        : cycle === 'quarterly'
          ? plan.quarterly_price_kes
          : plan.monthly_price_kes;
    const effectivePromo = Math.min(90, Math.max(0, promoPct || plan.promo_discount_pct || 0));
    const discount = Math.round((base * effectivePromo) / 100);
    return {
      gross_kes: base,
      discount_kes: discount,
      net_kes: Math.max(0, base - discount),
    };
  }

  public calculateRecurringTotal(sub: FacilitySubscription): number {
    const months = cycleMonthsMultiplier(sub.billing_cycle);
    const addonCost =
      sub.extra_practitioner_seats * sub.extra_practitioner_unit_fee_kes * months +
      sub.extra_branches * sub.extra_branch_unit_fee_kes * months;
    return Math.max(0, Math.round(sub.base_price_kes + addonCost));
  }

  public appendAudit(params: {
    facility_id: string;
    facility_name: string;
    subscription_id?: string;
    actor: { id: string; name: string; role: string };
    action: string;
    details: string;
    before_state?: Record<string, any>;
    after_state?: Record<string, any>;
  }): SubscriptionAuditLog {
    const db = this.ensureCollections();
    const entry: SubscriptionAuditLog = {
      id: genId('sub-audit'),
      facility_id: params.facility_id,
      facility_name: params.facility_name,
      subscription_id: params.subscription_id,
      actor_id: params.actor.id,
      actor_name: params.actor.name,
      actor_role: params.actor.role,
      action: params.action,
      details: params.details,
      before_state: params.before_state,
      after_state: params.after_state,
      created_at: nowIso(),
    };
    db.subscriptionAuditLogs!.unshift(entry);
    return entry;
  }

  private emitNotification(params: {
    facility_id: string;
    facility_name: string;
    subscription_id: string;
    recipient_role: 'facility_admin' | 'superadmin';
    notification_type: SubscriptionNotificationRecord['notification_type'];
    title: string;
    message: string;
    dedupeKey?: string;
  }) {
    const db = this.ensureCollections();
    if (params.dedupeKey) {
      const exists = db.subscriptionNotifications!.some(
        (n) =>
          n.subscription_id === params.subscription_id &&
          n.recipient_role === params.recipient_role &&
          n.notification_type === params.notification_type &&
          n.message.includes(params.dedupeKey!)
      );
      if (exists) return;
    }
    const ts = nowIso();
    const notif: SubscriptionNotificationRecord = {
      id: genId('sub-notif'),
      facility_id: params.facility_id,
      facility_name: params.facility_name,
      subscription_id: params.subscription_id,
      recipient_role: params.recipient_role,
      notification_type: params.notification_type,
      title: params.title,
      message: params.message,
      is_read: false,
      created_at: ts,
    };
    db.subscriptionNotifications!.unshift(notif);

    // Also surface inside main inAppNotifications for UI bell compatibility
    db.inAppNotifications = db.inAppNotifications || [];
    db.inAppNotifications.unshift({
      id: notif.id,
      recipient_role: params.recipient_role === 'superadmin' ? 'superadmin' : 'admin',
      pharmacy_id: params.recipient_role === 'superadmin' ? undefined : params.facility_id,
      category:
        params.notification_type === 'restricted_readonly' ||
        params.notification_type === 'suspended' ||
        params.notification_type === 'payment_rejected'
          ? 'urgent'
          : params.notification_type === 'expiry_7d' ||
              params.notification_type === 'expiry_final' ||
              params.notification_type === 'payment_submitted'
            ? 'action_required'
            : 'info',
      workflow_type: params.notification_type === 'payment_submitted' ? 'payment_verification' : 'governance_info',
      action_label: params.recipient_role === 'superadmin' ? 'Review Subscription Billing →' : 'View Subscription →',
      title: params.title,
      message: params.message,
      target_tab: params.recipient_role === 'superadmin' ? 'subscriptions' : 'settings',
      reference_id: params.subscription_id,
      timestamp: ts,
      read: false,
    });
  }

  /**
   * Idempotent migration/backfill for pre-existing non-pharmacy facilities.
   */
  public migrateExistingNonPharmacyFacilities(): { migratedCount: number; migratedIds: string[] } {
    const db = this.ensureCollections();
    const migratedIds: string[] = [];

    db.pharmacies.forEach((fac) => {
      if (!isNonPharmacyFacility(fac)) return;
      const existing = db.facilitySubscriptions!.find((s) => s.facility_id === fac.id);
      if (existing) {
        this.syncEntitlementSnapshot(fac.id);
        return;
      }

      const category = resolveFacilityCategory(fac);
      const plan = this.getPlanByCodeOrId(fac.subscription_plan, category);
      const now = nowIso();
      const isPendingApproval = fac.status === 'pending_approval' || fac.approval_status === 'pending_approval';
      const trialDays = plan.trial_days_default || 14;
      const renewalIso = addDaysIso(now, isPendingApproval ? trialDays : 30);

      const sub: FacilitySubscription = {
        id: genId('npsub'),
        facility_id: fac.id,
        facility_name: fac.name,
        facility_code: fac.pharmacy_code,
        facility_category: category,
        plan_id: plan.id,
        plan_code: plan.code,
        plan_name: plan.name,
        status: isPendingApproval ? 'PAYMENT VERIFICATION PENDING' : 'ACTIVE',
        billing_cycle: 'monthly',
        currency: 'KES',
        base_price_kes: plan.monthly_price_kes,
        grandfathered_price_locked: true,
        grandfathered_snapshot: {
          plan_code: plan.code,
          plan_name: plan.name,
          monthly_price_kes: plan.monthly_price_kes,
          quarterly_price_kes: plan.quarterly_price_kes,
          annual_price_kes: plan.annual_price_kes,
          included_practitioners: plan.included_practitioners,
          included_branches: plan.included_branches,
          extra_practitioner_fee_kes: plan.extra_practitioner_fee_kes,
          extra_branch_fee_kes: plan.extra_branch_fee_kes,
          features: { ...plan.features },
          locked_at: now,
        },
        promo_discount_pct: 0,
        included_practitioners: plan.included_practitioners,
        extra_practitioner_seats: 0,
        extra_practitioner_unit_fee_kes: plan.extra_practitioner_fee_kes,
        included_branches: plan.included_branches,
        extra_branches: 0,
        extra_branch_unit_fee_kes: plan.extra_branch_fee_kes,
        total_recurring_kes: plan.monthly_price_kes,
        has_ever_activated: !isPendingApproval,
        start_date: fac.created_at || now,
        renewal_date: renewalIso,
        grace_period_days: plan.grace_period_days_default || 7,
        grace_ends_at: addDaysIso(renewalIso, plan.grace_period_days_default || 7),
        is_read_only_restricted: isPendingApproval,
        marketplace_visible: !isPendingApproval && fac.status === 'active',
        created_at: now,
        updated_at: now,
      };

      db.facilitySubscriptions!.push(sub);
      this.syncEntitlementSnapshot(fac.id);
      migratedIds.push(fac.id);
    });

    if (migratedIds.length > 0) {
      storageManager.scheduleSave();
    }
    return { migratedCount: migratedIds.length, migratedIds };
  }

  public getSubscription(facilityId: string): FacilitySubscription | undefined {
    const db = this.ensureCollections();
    let sub = db.facilitySubscriptions!.find((s) => s.facility_id === facilityId);
    if (!sub) {
      const fac = db.pharmacies.find((p) => p.id === facilityId);
      if (fac && isNonPharmacyFacility(fac)) {
        this.migrateExistingNonPharmacyFacilities();
        sub = db.facilitySubscriptions!.find((s) => s.facility_id === facilityId);
      }
    }
    return sub;
  }

  public createSubscriptionForNewFacility(params: {
    facility: PharmacyTenant;
    plan_code?: string;
    billing_cycle?: NonPharmacyBillingCycle;
    start_free_trial?: boolean;
    trial_days?: number;
    payment_method?: 'mpesa' | 'bank_transfer' | 'card' | 'enterprise_invoice';
    transaction_reference?: string;
    amount_paid_kes?: number;
    payer_name?: string;
    payer_phone?: string;
    evidence_notes?: string;
    suppress_superadmin_popup?: boolean;
    actor: { id: string; name: string; role: string };
  }): {
    subscription: FacilitySubscription;
    invoice?: NonPharmacySubscriptionInvoice;
    payment?: NonPharmacySubscriptionPayment;
  } {
    const db = this.ensureCollections();
    const { facility } = params;
    const category = resolveFacilityCategory(facility);
    const plan = this.getPlanByCodeOrId(params.plan_code || facility.subscription_plan, category);
    const cycle: NonPharmacyBillingCycle = params.billing_cycle || 'monthly';
    const now = nowIso();

    if (params.transaction_reference && this.isDuplicateTransactionReference(params.transaction_reference)) {
      throw new Error(`DUPLICATE_TRANSACTION_REFERENCE: Transaction reference "${params.transaction_reference}" has already been submitted.`);
    }

    const pricing = this.computeCyclePrice(plan, cycle);
    const isTrial = Boolean(params.start_free_trial);
    if (isTrial && plan.code !== 'individual_professional') {
      throw new Error(
        'FREE_TRIAL_INDIVIDUAL_PLAN_ONLY: Free trial is only available for the Individual Professional plan.'
      );
    }
    const trialDays = params.trial_days || plan.trial_days_default || 14;
    const periodDays = isTrial ? trialDays : cycleDurationDays(cycle);
    const renewalIso = addDaysIso(now, periodDays);
    const graceDays = plan.grace_period_days_default || 7;
    const graceEndsIso = addDaysIso(renewalIso, graceDays);

    const status: FacilitySubscription['status'] = isTrial
      ? 'FREE TRIAL'
      : params.transaction_reference
        ? 'PAYMENT VERIFICATION PENDING'
        : 'PAYMENT PENDING';

    const sub: FacilitySubscription = {
      id: genId('npsub'),
      facility_id: facility.id,
      facility_name: facility.name,
      facility_code: facility.pharmacy_code,
      facility_category: category,
      plan_id: plan.id,
      plan_code: plan.code,
      plan_name: plan.name,
      status,
      billing_cycle: cycle,
      currency: 'KES',
      base_price_kes: pricing.net_kes,
      grandfathered_price_locked: true,
      grandfathered_snapshot: {
        plan_code: plan.code,
        plan_name: plan.name,
        monthly_price_kes: plan.monthly_price_kes,
        quarterly_price_kes: plan.quarterly_price_kes,
        annual_price_kes: plan.annual_price_kes,
        included_practitioners: plan.included_practitioners,
        included_branches: plan.included_branches,
        extra_practitioner_fee_kes: plan.extra_practitioner_fee_kes,
        extra_branch_fee_kes: plan.extra_branch_fee_kes,
        features: { ...plan.features },
        locked_at: now,
      },
      promo_discount_pct: plan.promo_discount_pct || 0,
      included_practitioners: plan.included_practitioners,
      extra_practitioner_seats: 0,
      extra_practitioner_unit_fee_kes: plan.extra_practitioner_fee_kes,
      included_branches: plan.included_branches,
      extra_branches: 0,
      extra_branch_unit_fee_kes: plan.extra_branch_fee_kes,
      total_recurring_kes: pricing.net_kes,
      has_ever_activated: isTrial,
      start_date: now,
      renewal_date: renewalIso,
      trial_ends_at: isTrial ? renewalIso : undefined,
      grace_period_days: graceDays,
      grace_ends_at: graceEndsIso,
      is_read_only_restricted: !isTrial,
      marketplace_visible: isTrial && facility.status === 'active',
      created_at: now,
      updated_at: now,
    };

    db.facilitySubscriptions!.push(sub);

    let invoice: NonPharmacySubscriptionInvoice | undefined;
    let payment: NonPharmacySubscriptionPayment | undefined;

    if (!isTrial) {
      invoice = this.createInvoiceRecord({
        subscription: sub,
        items: [
          {
            description: `${plan.name} (${cycle}) — Initial Subscription`,
            quantity: 1,
            unit_price_kes: pricing.gross_kes,
            total_kes: pricing.gross_kes,
          },
        ],
        discount_kes: pricing.discount_kes,
        status: params.transaction_reference ? 'PENDING_VERIFICATION' : 'ISSUED',
        notes: params.transaction_reference
          ? `Manual onboarding reference submitted: ${params.transaction_reference}`
          : 'Awaiting onboarding payment.',
      });

      if (params.transaction_reference) {
        payment = {
          id: genId('nppay'),
          subscription_id: sub.id,
          facility_id: facility.id,
          facility_name: facility.name,
          invoice_id: invoice.id,
          payment_method: params.payment_method || 'mpesa',
          transaction_reference: params.transaction_reference.trim().toUpperCase(),
          amount_expected_kes: invoice.total_kes,
          amount_paid_kes: Number(params.amount_paid_kes) || invoice.total_kes,
          currency: 'KES',
          payer_name: params.payer_name || facility.administrator_name || facility.name,
          payer_phone: params.payer_phone || facility.phone,
          evidence_notes: params.evidence_notes || `Onboarding payment ref ${params.transaction_reference}`,
          status: 'pending_verification',
          submitted_by_id: params.actor.id,
          submitted_by_name: params.actor.name,
          submitted_at: now,
        };
        db.nonPharmacySubscriptionPayments!.unshift(payment);

        if (!params.suppress_superadmin_popup) {
          this.emitNotification({
            facility_id: facility.id,
            facility_name: facility.name,
            subscription_id: sub.id,
            recipient_role: 'superadmin',
            notification_type: 'payment_submitted',
            title: `New Facility Subscription Payment: ${facility.name}`,
            message: `${facility.name} submitted ${payment.payment_method.toUpperCase()} ref ${payment.transaction_reference} (KES ${payment.amount_paid_kes.toLocaleString()}) for ${plan.name}.`,
          });
        }
      }
    } else {
      this.emitNotification({
        facility_id: facility.id,
        facility_name: facility.name,
        subscription_id: sub.id,
        recipient_role: 'facility_admin',
        notification_type: 'trial_started',
        title: `Free Trial Active (${trialDays} Days)`,
        message: `Your ${plan.name} free trial is active until ${renewalIso.slice(0, 10)}.`,
      });
    }

    this.appendAudit({
      facility_id: facility.id,
      facility_name: facility.name,
      subscription_id: sub.id,
      actor: params.actor,
      action: isTrial ? 'TRIAL_SUBSCRIPTION_CREATED' : 'SUBSCRIPTION_INITIALIZED',
      details: `Initialized ${plan.name} (${cycle}) in status ${sub.status}.`,
      after_state: { plan_code: plan.code, status: sub.status, renewal_date: sub.renewal_date },
    });

    this.syncEntitlementSnapshot(facility.id);
    storageManager.scheduleSave();
    return { subscription: sub, invoice, payment };
  }

  public isDuplicateTransactionReference(reference: string): boolean {
    const db = this.ensureCollections();
    const norm = reference.trim().toUpperCase();
    if (!norm) return false;
    const dupNonPharm = db.nonPharmacySubscriptionPayments!.some(
      (p) => p.transaction_reference.trim().toUpperCase() === norm
    );
    return dupNonPharm;
  }

  public createInvoiceRecord(params: {
    subscription: FacilitySubscription;
    items: Array<{ description: string; quantity: number; unit_price_kes: number; total_kes: number }>;
    discount_kes?: number;
    status?: NonPharmacySubscriptionInvoice['status'];
    notes?: string;
    payment_reference?: string;
    paid_at?: string;
  }): NonPharmacySubscriptionInvoice {
    const db = this.ensureCollections();
    const now = nowIso();
    const subtotal = params.items.reduce((s, item) => s + item.total_kes, 0);
    const discount = Math.max(0, Math.min(subtotal, params.discount_kes || 0));
    const total = Math.max(0, subtotal - discount);
    const isPaid = params.status === 'PAID';
    const invNum = `NP-INV-${new Date().getFullYear()}-${String(db.nonPharmacySubscriptionInvoices!.length + 1001).padStart(4, '0')}`;

    const invoice: NonPharmacySubscriptionInvoice = {
      id: genId('npinv'),
      invoice_number: invNum,
      subscription_id: params.subscription.id,
      facility_id: params.subscription.facility_id,
      facility_name: params.subscription.facility_name,
      facility_code: params.subscription.facility_code,
      billing_cycle: params.subscription.billing_cycle,
      period_start: now.slice(0, 10),
      period_end: params.subscription.renewal_date.slice(0, 10),
      due_date: addDaysIso(now, 7).slice(0, 10),
      items: params.items,
      subtotal_kes: subtotal,
      discount_kes: discount,
      tax_kes: 0,
      total_kes: total,
      amount_paid_kes: isPaid ? total : 0,
      balance_due_kes: isPaid ? 0 : total,
      currency: 'KES',
      status: params.status || 'ISSUED',
      payment_reference: params.payment_reference,
      paid_at: params.paid_at,
      notes: params.notes,
      created_at: now,
      updated_at: now,
    };

    db.nonPharmacySubscriptionInvoices!.unshift(invoice);
    return invoice;
  }

  /**
   * Evaluates lifecycle transitions, expiry reminders (7-day & final), grace period & post-grace restrictions.
   */
  public evaluateLifecycle(targetFacilityId?: string): { evaluated: number; updated: number } {
    const db = this.ensureCollections();
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const today = now.slice(0, 10);
    let evaluated = 0;
    let updated = 0;

    const list = targetFacilityId
      ? db.facilitySubscriptions!.filter((s) => s.facility_id === targetFacilityId)
      : db.facilitySubscriptions!;

    list.forEach((sub) => {
      evaluated += 1;
      const facility = db.pharmacies.find((p) => p.id === sub.facility_id);
      const prevStatus = sub.status;
      const prevRestricted = sub.is_read_only_restricted;
      const prevVisible = sub.marketplace_visible;

      // 1. Apply scheduled downgrade on or after effective_date
      if (
        sub.scheduled_downgrade &&
        sub.scheduled_downgrade.effective_date.slice(0, 10) <= today &&
        sub.status !== 'SUSPENDED' &&
        sub.status !== 'CANCELLED'
      ) {
        const targetPlan = this.getPlanByCodeOrId(sub.scheduled_downgrade.target_plan_code);
        const cycle = sub.scheduled_downgrade.target_billing_cycle || sub.billing_cycle;
        const pricing = this.computeCyclePrice(targetPlan, cycle);

        sub.plan_id = targetPlan.id;
        sub.plan_code = targetPlan.code;
        sub.plan_name = targetPlan.name;
        sub.billing_cycle = cycle;
        sub.base_price_kes = pricing.net_kes;
        sub.included_practitioners = targetPlan.included_practitioners;
        sub.included_branches = targetPlan.included_branches;
        sub.extra_practitioner_unit_fee_kes = targetPlan.extra_practitioner_fee_kes;
        sub.extra_branch_unit_fee_kes = targetPlan.extra_branch_fee_kes;
        sub.grandfathered_snapshot = {
          plan_code: targetPlan.code,
          plan_name: targetPlan.name,
          monthly_price_kes: targetPlan.monthly_price_kes,
          quarterly_price_kes: targetPlan.quarterly_price_kes,
          annual_price_kes: targetPlan.annual_price_kes,
          included_practitioners: targetPlan.included_practitioners,
          included_branches: targetPlan.included_branches,
          extra_practitioner_fee_kes: targetPlan.extra_practitioner_fee_kes,
          extra_branch_fee_kes: targetPlan.extra_branch_fee_kes,
          features: { ...targetPlan.features },
          locked_at: now,
        };
        sub.total_recurring_kes = this.calculateRecurringTotal(sub);
        sub.status = 'PAYMENT PENDING';
        sub.scheduled_downgrade = undefined;

        if (facility) {
          facility.subscription_plan = targetPlan.code as any;
        }

        // Mark scheduled change request completed
        db.subscriptionChangeRequests!
          .filter((r) => r.subscription_id === sub.id && r.status === 'scheduled')
          .forEach((r) => {
            r.status = 'approved';
            r.reviewed_at = now;
            r.review_notes = 'Applied automatically at end of billing period.';
          });

        this.createInvoiceRecord({
          subscription: sub,
          items: [
            {
              description: `${targetPlan.name} (${cycle}) Renewal — Scheduled Downgrade`,
              quantity: 1,
              unit_price_kes: sub.total_recurring_kes,
              total_kes: sub.total_recurring_kes,
            },
          ],
          status: 'ISSUED',
          notes: `Scheduled downgrade to ${targetPlan.name} effective ${today}.`,
        });

        this.appendAudit({
          facility_id: sub.facility_id,
          facility_name: sub.facility_name,
          subscription_id: sub.id,
          actor: { id: 'system', name: 'Subscription Scheduler', role: 'system' },
          action: 'SCHEDULED_DOWNGRADE_APPLIED',
          details: `Applied scheduled downgrade to ${targetPlan.name} (${cycle}).`,
        });
        updated += 1;
      }

      // 2. Suspended / Cancelled
      if (sub.status === 'SUSPENDED' || sub.status === 'CANCELLED') {
        sub.is_read_only_restricted = true;
        sub.marketplace_visible = false;
      } else if (!sub.has_ever_activated) {
        // Initial registration payment not yet verified
        sub.is_read_only_restricted = true;
        sub.marketplace_visible = false;
      } else {
        const renewalMs = new Date(sub.renewal_date).getTime();
        const graceDays = Math.max(0, sub.grace_period_days || 7);
        const graceEndsIso = sub.grace_ends_at || addDaysIso(sub.renewal_date, graceDays);
        sub.grace_ends_at = graceEndsIso;
        const graceEndsMs = new Date(graceEndsIso).getTime();
        const daysLeft = daysBetween(nowMs, renewalMs);

        if (nowMs > renewalMs) {
          sub.status = 'EXPIRED';
          if (nowMs <= graceEndsMs) {
            // Within grace period: read/write still allowed + marketplace bookable, urgent warnings
            sub.is_read_only_restricted = false;
            sub.marketplace_visible = facility ? facility.status === 'active' : true;
            this.emitNotification({
              facility_id: sub.facility_id,
              facility_name: sub.facility_name,
              subscription_id: sub.id,
              recipient_role: 'facility_admin',
              notification_type: 'grace_started',
              title: `Subscription Expired — Grace Period Active`,
              message: `Your ${sub.plan_name} subscription expired on ${sub.renewal_date.slice(0, 10)}. Renew before ${graceEndsIso.slice(0, 10)} to avoid read-only restriction. [${sub.renewal_date.slice(0, 10)}]`,
              dedupeKey: sub.renewal_date.slice(0, 10),
            });
            this.emitNotification({
              facility_id: sub.facility_id,
              facility_name: sub.facility_name,
              subscription_id: sub.id,
              recipient_role: 'superadmin',
              notification_type: 'grace_started',
              title: `Facility In Grace Period: ${sub.facility_name}`,
              message: `${sub.facility_name} subscription expired on ${sub.renewal_date.slice(0, 10)} and is within its ${graceDays}-day grace window. [${sub.renewal_date.slice(0, 10)}]`,
              dedupeKey: sub.renewal_date.slice(0, 10),
            });
          } else {
            // Past grace period: Read-only restriction + hidden from marketplace
            sub.is_read_only_restricted = true;
            sub.marketplace_visible = false;
            this.emitNotification({
              facility_id: sub.facility_id,
              facility_name: sub.facility_name,
              subscription_id: sub.id,
              recipient_role: 'facility_admin',
              notification_type: 'restricted_readonly',
              title: `Account Restricted (Read-Only) — Grace Period Ended`,
              message: `Grace period ended on ${graceEndsIso.slice(0, 10)}. Historical records and exports remain intact, while new bookings and staff additions are paused until renewal. [${graceEndsIso.slice(0, 10)}]`,
              dedupeKey: graceEndsIso.slice(0, 10),
            });
          }
        } else {
          // Not yet expired
          sub.is_read_only_restricted = false;
          sub.marketplace_visible = facility ? facility.status === 'active' : true;

          if (sub.status === 'ACTIVE' || sub.status === 'EXPIRING SOON' || sub.status === 'FREE TRIAL') {
            if (daysLeft <= 7) {
              if (sub.status === 'ACTIVE') {
                sub.status = 'EXPIRING SOON';
              }
              if (daysLeft <= 1) {
                this.emitNotification({
                  facility_id: sub.facility_id,
                  facility_name: sub.facility_name,
                  subscription_id: sub.id,
                  recipient_role: 'facility_admin',
                  notification_type: 'expiry_final',
                  title: `Final Renewal Notice (${sub.plan_name})`,
                  message: `Your ${sub.plan_name} subscription renews/expires within 24 hours (${sub.renewal_date.slice(0, 10)}). Renewal due: KES ${sub.total_recurring_kes.toLocaleString()}. [${sub.renewal_date.slice(0, 10)}]`,
                  dedupeKey: sub.renewal_date.slice(0, 10),
                });
              } else {
                this.emitNotification({
                  facility_id: sub.facility_id,
                  facility_name: sub.facility_name,
                  subscription_id: sub.id,
                  recipient_role: 'facility_admin',
                  notification_type: 'expiry_7d',
                  title: `7-Day Renewal Reminder (${sub.plan_name})`,
                  message: `Your ${sub.plan_name} subscription renews in ${daysLeft} days (${sub.renewal_date.slice(0, 10)}). Amount due: KES ${sub.total_recurring_kes.toLocaleString()}. [${sub.renewal_date.slice(0, 10)}]`,
                  dedupeKey: sub.renewal_date.slice(0, 10),
                });
              }
            }
          }
        }
      }

      if (
        sub.status !== prevStatus ||
        sub.is_read_only_restricted !== prevRestricted ||
        sub.marketplace_visible !== prevVisible
      ) {
        sub.updated_at = now;
        updated += 1;
      }

      this.syncEntitlementSnapshot(sub.facility_id);
    });

    if (updated > 0) {
      storageManager.scheduleSave();
    }
    return { evaluated, updated };
  }

  public syncEntitlementSnapshot(facilityId: string): FacilitySubscriptionEntitlement | undefined {
    const db = this.ensureCollections();
    const sub = db.facilitySubscriptions!.find((s) => s.facility_id === facilityId);
    if (!sub) return undefined;

    const plan = this.getPlanByCodeOrId(sub.plan_code);
    const fac = db.pharmacies.find((p) => p.id === facilityId);
    const globalFeatures = db.nonPharmacySubscriptionFeatures!;

    const baseFeatureSource = sub.grandfathered_snapshot?.features || plan.features;
    const resolvedFeatures: Record<string, boolean> = {};
    globalFeatures.forEach((fDef) => {
      if (!fDef.is_active) {
        resolvedFeatures[fDef.key] = false;
        return;
      }
      const planAllowed = Boolean(baseFeatureSource[fDef.key]);
      const overrideVal = sub.override_features?.[fDef.key];
      resolvedFeatures[fDef.key] = overrideVal !== undefined ? Boolean(overrideVal) : planAllowed;
    });

    const practitionersUsed = db.professionals!.filter(
      (p) => p.facility_id === facilityId && p.status === 'active'
    ).length;
    const practitionersLimit =
      typeof sub.custom_practitioner_limit === 'number'
        ? sub.custom_practitioner_limit
        : sub.included_practitioners + sub.extra_practitioner_seats;

    const branchesUsed = Math.max(1, (fac?.branches || []).filter((b) => b.status !== 'closed').length);
    const branchesLimit =
      typeof sub.custom_branch_limit === 'number'
        ? sub.custom_branch_limit
        : sub.included_branches + sub.extra_branches;

    const nowMs = Date.now();
    const graceEndsMs = sub.grace_ends_at ? new Date(sub.grace_ends_at).getTime() : 0;
    const inGrace = sub.status === 'EXPIRED' && graceEndsMs > nowMs && !sub.is_read_only_restricted;
    const graceDaysRemaining = inGrace ? Math.max(0, daysBetween(nowMs, graceEndsMs)) : 0;

    const snapshot: FacilitySubscriptionEntitlement = {
      facility_id: facilityId,
      subscription_id: sub.id,
      plan_code: sub.plan_code,
      plan_name: sub.plan_name,
      status: sub.status,
      is_read_only_restricted: sub.is_read_only_restricted,
      in_grace_period: inGrace,
      grace_days_remaining: graceDaysRemaining,
      marketplace_visible: sub.marketplace_visible && Boolean(resolvedFeatures.marketplace_listing),
      practitioners_used: practitionersUsed,
      practitioners_limit: practitionersLimit,
      practitioners_remaining: Math.max(0, practitionersLimit - practitionersUsed),
      branches_used: branchesUsed,
      branches_limit: branchesLimit,
      branches_remaining: Math.max(0, branchesLimit - branchesUsed),
      features: resolvedFeatures,
      updated_at: nowIso(),
    };

    const idx = db.facilitySubscriptionEntitlements!.findIndex((e) => e.facility_id === facilityId);
    if (idx >= 0) {
      db.facilitySubscriptionEntitlements![idx] = snapshot;
    } else {
      db.facilitySubscriptionEntitlements!.push(snapshot);
    }
    return snapshot;
  }

  public getEntitlements(facilityId: string): FacilitySubscriptionEntitlement | undefined {
    const sub = this.getSubscription(facilityId);
    if (!sub) return undefined;
    this.evaluateLifecycle(facilityId);
    const db = this.ensureCollections();
    return db.facilitySubscriptionEntitlements!.find((e) => e.facility_id === facilityId);
  }

  public checkOperationalWriteAllowed(facilityId: string): {
    allowed: boolean;
    code?: string;
    message?: string;
    status?: string;
  } {
    const fac = this.ensureCollections().pharmacies.find((p) => p.id === facilityId);
    if (!fac || !isNonPharmacyFacility(fac)) {
      return { allowed: true };
    }
    const ent = this.getEntitlements(facilityId);
    if (!ent) return { allowed: true };

    if (ent.status === 'SUSPENDED') {
      return {
        allowed: false,
        code: 'SUBSCRIPTION_SUSPENDED',
        status: ent.status,
        message: 'Facility subscription is suspended. Historical data remains readable; contact SuperAdmin or renew to restore operations.',
      };
    }
    if (ent.status === 'CANCELLED') {
      return {
        allowed: false,
        code: 'SUBSCRIPTION_CANCELLED',
        status: ent.status,
        message: 'Facility subscription is cancelled. Account is in read-only archival mode.',
      };
    }
    if (ent.is_read_only_restricted) {
      return {
        allowed: false,
        code: 'SUBSCRIPTION_READ_ONLY_RESTRICTED',
        status: ent.status,
        message:
          ent.status === 'EXPIRED'
            ? 'Subscription grace period has ended. Historical records & exports remain accessible, while new operational transactions are paused until renewal.'
            : 'Subscription activation payment is pending SuperAdmin verification.',
      };
    }
    return { allowed: true, status: ent.status };
  }

  public checkPractitionerSeatQuota(facilityId: string): {
    allowed: boolean;
    seats_used: number;
    seats_limit: number;
    extra_practitioner_fee_kes: number;
    plan_name: string;
    message?: string;
  } {
    const fac = this.ensureCollections().pharmacies.find((p) => p.id === facilityId);
    if (!fac || !isNonPharmacyFacility(fac)) {
      return { allowed: true, seats_used: 0, seats_limit: 999, extra_practitioner_fee_kes: 500, plan_name: 'Pharmacy' };
    }
    const sub = this.getSubscription(facilityId);
    const ent = this.getEntitlements(facilityId);
    if (!sub || !ent) {
      return { allowed: true, seats_used: 0, seats_limit: 999, extra_practitioner_fee_kes: 500, plan_name: 'Default' };
    }
    const allowed = ent.practitioners_used < ent.practitioners_limit;
    return {
      allowed,
      seats_used: ent.practitioners_used,
      seats_limit: ent.practitioners_limit,
      extra_practitioner_fee_kes: sub.extra_practitioner_unit_fee_kes || 500,
      plan_name: ent.plan_name,
      message: allowed
        ? undefined
        : `Practitioner seat limit reached (${ent.practitioners_used}/${ent.practitioners_limit}) on ${ent.plan_name}. Upgrade your package or add an extra practitioner seat (KES ${sub.extra_practitioner_unit_fee_kes}/month).`,
    };
  }

  public checkFeatureAccess(
    facilityId: string,
    featureKey: NonPharmacyFeatureKey
  ): {
    allowed: boolean;
    feature: NonPharmacyFeatureKey;
    plan_code?: string;
    plan_name?: string;
    required_plan?: string;
    message?: string;
  } {
    const fac = this.ensureCollections().pharmacies.find((p) => p.id === facilityId);
    if (!fac || !isNonPharmacyFacility(fac)) {
      return { allowed: true, feature: featureKey };
    }
    const ent = this.getEntitlements(facilityId);
    if (!ent) return { allowed: true, feature: featureKey };

    const op = this.checkOperationalWriteAllowed(facilityId);
    if (!op.allowed) {
      return {
        allowed: false,
        feature: featureKey,
        plan_code: ent.plan_code,
        plan_name: ent.plan_name,
        message: op.message,
      };
    }

    const enabled = Boolean(ent.features[featureKey]);
    if (enabled) {
      return { allowed: true, feature: featureKey, plan_code: ent.plan_code, plan_name: ent.plan_name };
    }

    const fDef = this.getFeatures().find((f) => f.key === featureKey);
    const minPlan = this.getPlanByCodeOrId(fDef?.minimum_plan_code || 'professional_centre_plus');
    return {
      allowed: false,
      feature: featureKey,
      plan_code: ent.plan_code,
      plan_name: ent.plan_name,
      required_plan: minPlan.name,
      message: `${fDef?.name || featureKey} requires ${minPlan.name} or higher. Current plan: ${ent.plan_name}.`,
    };
  }

  public checkBranchQuota(facilityId: string): {
    allowed: boolean;
    branches_used: number;
    branches_limit: number;
    extra_branch_fee_kes: number;
    message?: string;
  } {
    const featCheck = this.checkFeatureAccess(facilityId, 'multi_branch_management');
    const sub = this.getSubscription(facilityId);
    const ent = this.getEntitlements(facilityId);
    if (!sub || !ent) {
      return { allowed: true, branches_used: 1, branches_limit: 10, extra_branch_fee_kes: 1000 };
    }
    if (!featCheck.allowed) {
      return {
        allowed: false,
        branches_used: ent.branches_used,
        branches_limit: ent.branches_limit,
        extra_branch_fee_kes: sub.extra_branch_unit_fee_kes || 1000,
        message: featCheck.message,
      };
    }
    const allowed = ent.branches_used < ent.branches_limit;
    return {
      allowed,
      branches_used: ent.branches_used,
      branches_limit: ent.branches_limit,
      extra_branch_fee_kes: sub.extra_branch_unit_fee_kes || 1000,
      message: allowed
        ? undefined
        : `Branch allocation limit reached (${ent.branches_used}/${ent.branches_limit}). Purchase an extra branch add-on (KES ${sub.extra_branch_unit_fee_kes}/month) or upgrade.`,
    };
  }

  public isMarketplaceVisible(facilityId: string): { visible: boolean; reason?: string; status?: string } {
    const fac = this.ensureCollections().pharmacies.find((p) => p.id === facilityId);
    if (!fac) return { visible: false, reason: 'Facility not found.' };
    if (!isNonPharmacyFacility(fac)) {
      return { visible: fac.status === 'active' };
    }
    const ent = this.getEntitlements(facilityId);
    if (!ent) {
      return { visible: fac.status === 'active' };
    }
    if (fac.status !== 'active') {
      return { visible: false, reason: 'Facility registration is not active.', status: ent.status };
    }
    if (!ent.marketplace_visible) {
      return {
        visible: false,
        status: ent.status,
        reason:
          ent.status === 'SUSPENDED'
            ? 'Facility subscription is suspended.'
            : ent.status === 'EXPIRED'
              ? 'Facility subscription expired beyond grace period.'
              : 'Facility does not have active marketplace visibility.',
      };
    }
    return { visible: true, status: ent.status };
  }

  /**
   * Computes itemized upgrade / add-on / renewal quote before confirmation.
   */
  public previewUpgradeQuote(params: {
    facility_id: string;
    target_plan_code: string;
    target_billing_cycle?: NonPharmacyBillingCycle;
    extra_practitioner_seats_delta?: number;
    extra_branches_delta?: number;
  }) {
    const sub = this.getSubscription(params.facility_id);
    if (!sub) throw new Error('Subscription not found for facility.');

    const targetPlan = this.getPlanByCodeOrId(params.target_plan_code);
    const cycle: NonPharmacyBillingCycle = params.target_billing_cycle || sub.billing_cycle || 'monthly';
    const months = cycleMonthsMultiplier(cycle);
    const seatDelta = Math.max(0, Number(params.extra_practitioner_seats_delta || 0));
    const branchDelta = Math.max(0, Number(params.extra_branches_delta || 0));

    const pricing = this.computeCyclePrice(targetPlan, cycle);
    const itemized: Array<{ label: string; quantity?: number; unit_price_kes?: number; amount_kes: number }> = [];

    const isPlanChange = targetPlan.code !== sub.plan_code || cycle !== sub.billing_cycle;
    const isRenewal = sub.status === 'EXPIRED' || sub.status === 'EXPIRING SOON' || sub.status === 'PAYMENT PENDING';

    let planCharge = 0;
    if (isPlanChange || isRenewal || (seatDelta === 0 && branchDelta === 0)) {
      planCharge = pricing.net_kes;
      itemized.push({
        label: `${targetPlan.name} (${cycle}) base package`,
        quantity: 1,
        unit_price_kes: pricing.gross_kes,
        amount_kes: pricing.gross_kes,
      });
      if (pricing.discount_kes > 0) {
        itemized.push({
          label: `Promotional discount (${targetPlan.promo_discount_pct || 0}%)`,
          amount_kes: -pricing.discount_kes,
        });
      }
    }

    // Carry existing add-ons if renewing or changing plans; otherwise charge delta add-ons
    const existingSeatFee = isPlanChange || isRenewal ? sub.extra_practitioner_seats * targetPlan.extra_practitioner_fee_kes * months : 0;
    if (existingSeatFee > 0) {
      itemized.push({
        label: `Existing extra practitioner seats (${sub.extra_practitioner_seats} × ${months} mo)`,
        quantity: sub.extra_practitioner_seats,
        unit_price_kes: targetPlan.extra_practitioner_fee_kes * months,
        amount_kes: existingSeatFee,
      });
    }

    const deltaSeatFee = seatDelta * targetPlan.extra_practitioner_fee_kes * months;
    if (deltaSeatFee > 0) {
      itemized.push({
        label: `New extra practitioner seat add-on (${seatDelta} × KES ${targetPlan.extra_practitioner_fee_kes}/mo × ${months} mo)`,
        quantity: seatDelta,
        unit_price_kes: targetPlan.extra_practitioner_fee_kes * months,
        amount_kes: deltaSeatFee,
      });
    }

    const existingBranchFee = isPlanChange || isRenewal ? sub.extra_branches * targetPlan.extra_branch_fee_kes * months : 0;
    if (existingBranchFee > 0) {
      itemized.push({
        label: `Existing extra clinic branches (${sub.extra_branches} × ${months} mo)`,
        quantity: sub.extra_branches,
        unit_price_kes: targetPlan.extra_branch_fee_kes * months,
        amount_kes: existingBranchFee,
      });
    }

    const deltaBranchFee = branchDelta * targetPlan.extra_branch_fee_kes * months;
    if (deltaBranchFee > 0) {
      itemized.push({
        label: `New extra clinic branch add-on (${branchDelta} × KES ${targetPlan.extra_branch_fee_kes}/mo × ${months} mo)`,
        quantity: branchDelta,
        unit_price_kes: targetPlan.extra_branch_fee_kes * months,
        amount_kes: deltaBranchFee,
      });
    }

    // Prorated credit for unused days when upgrading an active paid plan mid-cycle
    let proratedCredit = 0;
    if (
      isPlanChange &&
      targetPlan.code !== sub.plan_code &&
      sub.status === 'ACTIVE' &&
      sub.has_ever_activated &&
      sub.base_price_kes > 0
    ) {
      const totalDays = cycleDurationDays(sub.billing_cycle);
      const daysLeft = Math.min(totalDays, Math.max(0, daysBetween(Date.now(), new Date(sub.renewal_date).getTime())));
      if (daysLeft > 0 && daysLeft <= totalDays) {
        proratedCredit = Math.min(planCharge, Math.round((sub.base_price_kes * daysLeft) / totalDays));
        if (proratedCredit > 0) {
          itemized.push({
            label: `Prorated unused balance credit (${daysLeft} days remaining on ${sub.plan_name})`,
            amount_kes: -proratedCredit,
          });
        }
      }
    }

    const subtotalPositive = itemized.filter((i) => i.amount_kes > 0).reduce((s, i) => s + i.amount_kes, 0);
    const totalDiscounts = itemized.filter((i) => i.amount_kes < 0).reduce((s, i) => s + Math.abs(i.amount_kes), 0);
    const totalDue = Math.max(0, subtotalPositive - totalDiscounts);

    return {
      current_plan_code: sub.plan_code,
      current_plan_name: sub.plan_name,
      target_plan_code: targetPlan.code,
      target_plan_name: targetPlan.name,
      target_billing_cycle: cycle,
      extra_practitioner_seats_delta: seatDelta,
      extra_branches_delta: branchDelta,
      itemized_charges: itemized,
      prorated_credit_kes: proratedCredit,
      total_due_kes: totalDue,
    };
  }

  public createChangeAndPaymentRequest(params: {
    facility_id: string;
    request_type: SubscriptionChangeRequest['request_type'];
    target_plan_code: string;
    target_billing_cycle?: NonPharmacyBillingCycle;
    extra_practitioner_seats_delta?: number;
    extra_branches_delta?: number;
    payment_method?: 'mpesa' | 'bank_transfer' | 'card' | 'enterprise_invoice';
    transaction_reference?: string;
    amount_paid_kes?: number;
    payer_name?: string;
    payer_phone?: string;
    evidence_notes?: string;
    actor: { id: string; name: string; role: string };
  }): {
    change_request: SubscriptionChangeRequest;
    invoice: NonPharmacySubscriptionInvoice;
    payment?: NonPharmacySubscriptionPayment;
  } {
    const db = this.ensureCollections();
    const sub = this.getSubscription(params.facility_id);
    if (!sub) throw new Error('Subscription not found for facility.');

    if (params.transaction_reference && this.isDuplicateTransactionReference(params.transaction_reference)) {
      throw new Error(
        `DUPLICATE_TRANSACTION_REFERENCE: Transaction reference "${params.transaction_reference}" has already been submitted.`
      );
    }

    const quote = this.previewUpgradeQuote({
      facility_id: params.facility_id,
      target_plan_code: params.target_plan_code,
      target_billing_cycle: params.target_billing_cycle,
      extra_practitioner_seats_delta: params.extra_practitioner_seats_delta,
      extra_branches_delta: params.extra_branches_delta,
    });

    const now = nowIso();
    const invoice = this.createInvoiceRecord({
      subscription: sub,
      items: quote.itemized_charges
        .filter((i) => i.amount_kes > 0)
        .map((i) => ({
          description: i.label,
          quantity: i.quantity || 1,
          unit_price_kes: i.unit_price_kes || i.amount_kes,
          total_kes: i.amount_kes,
        })),
      discount_kes: quote.itemized_charges
        .filter((i) => i.amount_kes < 0)
        .reduce((s, i) => s + Math.abs(i.amount_kes), 0),
      status: params.transaction_reference ? 'PENDING_VERIFICATION' : 'ISSUED',
      notes: `${params.request_type.toUpperCase()} request to ${quote.target_plan_name} (${quote.target_billing_cycle})`,
    });

    const reqId = genId('npcreq');
    let payment: NonPharmacySubscriptionPayment | undefined;

    if (params.transaction_reference) {
      payment = {
        id: genId('nppay'),
        subscription_id: sub.id,
        facility_id: sub.facility_id,
        facility_name: sub.facility_name,
        invoice_id: invoice.id,
        change_request_id: reqId,
        payment_method: params.payment_method || 'mpesa',
        transaction_reference: params.transaction_reference.trim().toUpperCase(),
        amount_expected_kes: invoice.total_kes,
        amount_paid_kes: Number(params.amount_paid_kes) || invoice.total_kes,
        currency: 'KES',
        payer_name: params.payer_name || params.actor.name,
        payer_phone: params.payer_phone || '',
        evidence_notes: params.evidence_notes || '',
        status: 'pending_verification',
        submitted_by_id: params.actor.id,
        submitted_by_name: params.actor.name,
        submitted_at: now,
      };
      db.nonPharmacySubscriptionPayments!.unshift(payment);

      // Update status to PAYMENT VERIFICATION PENDING only if not already ACTIVE/FREE TRIAL
      if (!sub.has_ever_activated || sub.status === 'EXPIRED' || sub.status === 'PAYMENT PENDING') {
        sub.status = 'PAYMENT VERIFICATION PENDING';
        sub.updated_at = now;
      }

      this.emitNotification({
        facility_id: sub.facility_id,
        facility_name: sub.facility_name,
        subscription_id: sub.id,
        recipient_role: 'superadmin',
        notification_type: 'payment_submitted',
        title: `Subscription Verification Needed: ${sub.facility_name}`,
        message: `${sub.facility_name} submitted ${payment.payment_method.toUpperCase()} ref ${payment.transaction_reference} (KES ${payment.amount_paid_kes.toLocaleString()}) for ${quote.target_plan_name}.`,
      });
    }

    const changeReq: SubscriptionChangeRequest = {
      id: reqId,
      subscription_id: sub.id,
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      request_type: params.request_type,
      current_plan_code: quote.current_plan_code,
      current_plan_name: quote.current_plan_name,
      target_plan_code: quote.target_plan_code,
      target_plan_name: quote.target_plan_name,
      target_billing_cycle: quote.target_billing_cycle,
      extra_practitioner_seats_delta: quote.extra_practitioner_seats_delta,
      extra_branches_delta: quote.extra_branches_delta,
      itemized_charges: quote.itemized_charges,
      prorated_credit_kes: quote.prorated_credit_kes,
      total_due_kes: quote.total_due_kes,
      effective_mode: 'on_payment_verification',
      effective_date: now.slice(0, 10),
      payment_id: payment?.id,
      invoice_id: invoice.id,
      status: payment ? 'pending_verification' : 'pending_payment',
      requested_by_id: params.actor.id,
      requested_by_name: params.actor.name,
      requested_at: now,
    };

    db.subscriptionChangeRequests!.unshift(changeReq);

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'SUBSCRIPTION_CHANGE_REQUESTED',
      details: `${params.request_type.toUpperCase()} to ${quote.target_plan_name} (+${quote.extra_practitioner_seats_delta} seats, +${quote.extra_branches_delta} branches). Total due KES ${quote.total_due_kes.toLocaleString()}.`,
      after_state: { change_request_id: reqId, payment_id: payment?.id, invoice_id: invoice.id },
    });

    storageManager.saveImmediate();
    return { change_request: changeReq, invoice, payment };
  }

  public submitPaymentForInvoice(params: {
    facility_id: string;
    invoice_id: string;
    payment_method: 'mpesa' | 'bank_transfer' | 'card' | 'enterprise_invoice';
    transaction_reference: string;
    amount_paid_kes: number;
    payer_name: string;
    payer_phone: string;
    evidence_notes?: string;
    actor: { id: string; name: string; role: string };
  }): NonPharmacySubscriptionPayment {
    const db = this.ensureCollections();
    const sub = this.getSubscription(params.facility_id);
    if (!sub) throw new Error('Subscription not found for facility.');

    const invoice = db.nonPharmacySubscriptionInvoices!.find(
      (i) => i.id === params.invoice_id && i.facility_id === params.facility_id
    );
    if (!invoice) throw new Error('Subscription invoice not found.');
    if (invoice.status === 'PAID') throw new Error('Invoice is already marked as PAID.');

    if (this.isDuplicateTransactionReference(params.transaction_reference)) {
      throw new Error(
        `DUPLICATE_TRANSACTION_REFERENCE: Reference "${params.transaction_reference}" has already been submitted.`
      );
    }

    const now = nowIso();
    const changeReq = db.subscriptionChangeRequests!.find((r) => r.invoice_id === invoice.id);
    const payment: NonPharmacySubscriptionPayment = {
      id: genId('nppay'),
      subscription_id: sub.id,
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      invoice_id: invoice.id,
      change_request_id: changeReq?.id,
      payment_method: params.payment_method,
      transaction_reference: params.transaction_reference.trim().toUpperCase(),
      amount_expected_kes: invoice.total_kes,
      amount_paid_kes: Number(params.amount_paid_kes) || invoice.total_kes,
      currency: 'KES',
      payer_name: params.payer_name.trim(),
      payer_phone: params.payer_phone.trim(),
      evidence_notes: params.evidence_notes?.trim(),
      status: 'pending_verification',
      submitted_by_id: params.actor.id,
      submitted_by_name: params.actor.name,
      submitted_at: now,
    };

    db.nonPharmacySubscriptionPayments!.unshift(payment);
    invoice.status = 'PENDING_VERIFICATION';
    invoice.payment_reference = payment.transaction_reference;
    invoice.updated_at = now;

    if (changeReq) {
      changeReq.payment_id = payment.id;
      changeReq.status = 'pending_verification';
    }
    if (!sub.has_ever_activated || sub.status === 'EXPIRED' || sub.status === 'PAYMENT PENDING') {
      sub.status = 'PAYMENT VERIFICATION PENDING';
      sub.updated_at = now;
    }

    this.emitNotification({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      recipient_role: 'superadmin',
      notification_type: 'payment_submitted',
      title: `Payment Submitted for Verification: ${sub.facility_name}`,
      message: `${sub.facility_name} submitted ${payment.payment_method.toUpperCase()} reference ${payment.transaction_reference} (KES ${payment.amount_paid_kes.toLocaleString()}) for invoice ${invoice.invoice_number}.`,
    });

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'SUBSCRIPTION_PAYMENT_SUBMITTED',
      details: `Submitted ${payment.payment_method} ref ${payment.transaction_reference} for invoice ${invoice.invoice_number}.`,
    });

    storageManager.saveImmediate();
    return payment;
  }

  public verifyPayment(params: {
    payment_id: string;
    action: 'approve' | 'reject';
    notes?: string;
    actor: { id: string; name: string; role: string };
  }): {
    payment: NonPharmacySubscriptionPayment;
    subscription: FacilitySubscription;
    invoice?: NonPharmacySubscriptionInvoice;
  } {
    const db = this.ensureCollections();
    const payment = db.nonPharmacySubscriptionPayments!.find((p) => p.id === params.payment_id);
    if (!payment) throw new Error('Payment submission not found.');
    if (payment.status !== 'pending_verification') {
      throw new Error(`Payment ${payment.transaction_reference} has already been ${payment.status}.`);
    }

    const sub = db.facilitySubscriptions!.find((s) => s.id === payment.subscription_id);
    if (!sub) throw new Error('Subscription record not found.');

    const invoice = db.nonPharmacySubscriptionInvoices!.find((i) => i.id === payment.invoice_id);
    const changeReq = payment.change_request_id
      ? db.subscriptionChangeRequests!.find((r) => r.id === payment.change_request_id)
      : db.subscriptionChangeRequests!.find((r) => r.invoice_id === payment.invoice_id);
    const now = nowIso();

    if (params.action === 'reject') {
      payment.status = 'rejected';
      payment.verified_by_id = params.actor.id;
      payment.verified_by_name = params.actor.name;
      payment.verified_at = now;
      payment.rejection_reason = params.notes || 'Payment reference could not be matched to treasury statement.';

      if (invoice) {
        invoice.status = 'ISSUED';
        invoice.updated_at = now;
      }
      if (changeReq) {
        changeReq.status = 'rejected';
        changeReq.reviewed_by_id = params.actor.id;
        changeReq.reviewed_by_name = params.actor.name;
        changeReq.reviewed_at = now;
        changeReq.review_notes = payment.rejection_reason;
      }

      if (!sub.has_ever_activated) {
        sub.status = 'PAYMENT PENDING';
      } else if (new Date(sub.renewal_date).getTime() < Date.now()) {
        sub.status = 'EXPIRED';
      } else {
        sub.status = 'ACTIVE';
      }
      sub.updated_at = now;

      this.emitNotification({
        facility_id: sub.facility_id,
        facility_name: sub.facility_name,
        subscription_id: sub.id,
        recipient_role: 'facility_admin',
        notification_type: 'payment_rejected',
        title: `Subscription Payment Rejected (${payment.transaction_reference})`,
        message: `Payment verification failed: ${payment.rejection_reason}. Please verify your transaction reference and resubmit.`,
      });

      this.appendAudit({
        facility_id: sub.facility_id,
        facility_name: sub.facility_name,
        subscription_id: sub.id,
        actor: params.actor,
        action: 'SUBSCRIPTION_PAYMENT_REJECTED',
        details: `Rejected payment ${payment.transaction_reference}: ${payment.rejection_reason}`,
      });

      this.evaluateLifecycle(sub.facility_id);
      storageManager.saveImmediate();
      return { payment, subscription: sub, invoice };
    }

    // APPROVE & ACTIVATE SUBSCRIPTION / UPGRADE / ADD-ONS
    if (payment.amount_paid_kes < payment.amount_expected_kes && payment.amount_expected_kes > 0) {
      throw new Error(
        `Paid amount KES ${payment.amount_paid_kes} is below expected invoice total KES ${payment.amount_expected_kes}.`
      );
    }

    payment.status = 'verified';
    payment.verified_by_id = params.actor.id;
    payment.verified_by_name = params.actor.name;
    payment.verified_at = now;

    if (invoice) {
      invoice.status = 'PAID';
      invoice.amount_paid_kes = invoice.total_kes;
      invoice.balance_due_kes = 0;
      invoice.payment_reference = payment.transaction_reference;
      invoice.paid_at = now;
      invoice.updated_at = now;
    }

    const beforeState = {
      plan_code: sub.plan_code,
      status: sub.status,
      extra_practitioner_seats: sub.extra_practitioner_seats,
      extra_branches: sub.extra_branches,
    };

    if (changeReq) {
      const targetPlan = this.getPlanByCodeOrId(changeReq.target_plan_code);
      const isPlanSwitch = targetPlan.code !== sub.plan_code || changeReq.request_type === 'renewal';

      if (isPlanSwitch || changeReq.request_type === 'upgrade') {
        sub.plan_id = targetPlan.id;
        sub.plan_code = targetPlan.code;
        sub.plan_name = targetPlan.name;
        sub.billing_cycle = changeReq.target_billing_cycle;
        const pricing = this.computeCyclePrice(targetPlan, sub.billing_cycle);
        sub.base_price_kes = pricing.net_kes;
        sub.included_practitioners = targetPlan.included_practitioners;
        sub.included_branches = targetPlan.included_branches;
        sub.extra_practitioner_unit_fee_kes = targetPlan.extra_practitioner_fee_kes;
        sub.extra_branch_unit_fee_kes = targetPlan.extra_branch_fee_kes;
        sub.grandfathered_snapshot = {
          plan_code: targetPlan.code,
          plan_name: targetPlan.name,
          monthly_price_kes: targetPlan.monthly_price_kes,
          quarterly_price_kes: targetPlan.quarterly_price_kes,
          annual_price_kes: targetPlan.annual_price_kes,
          included_practitioners: targetPlan.included_practitioners,
          included_branches: targetPlan.included_branches,
          extra_practitioner_fee_kes: targetPlan.extra_practitioner_fee_kes,
          extra_branch_fee_kes: targetPlan.extra_branch_fee_kes,
          features: { ...targetPlan.features },
          locked_at: now,
        };
        sub.start_date = now;
        sub.renewal_date = addDaysIso(now, cycleDurationDays(sub.billing_cycle));
        sub.grace_ends_at = addDaysIso(sub.renewal_date, sub.grace_period_days || 7);
      } else if (
        sub.status === 'EXPIRED' ||
        sub.status === 'EXPIRING SOON' ||
        !sub.has_ever_activated
      ) {
        sub.start_date = now;
        sub.renewal_date = addDaysIso(now, cycleDurationDays(sub.billing_cycle));
        sub.grace_ends_at = addDaysIso(sub.renewal_date, sub.grace_period_days || 7);
      }

      if (changeReq.extra_practitioner_seats_delta > 0) {
        sub.extra_practitioner_seats += changeReq.extra_practitioner_seats_delta;
        const addonPurchase: NonPharmacySubscriptionAddonPurchase = {
          id: genId('npaddon'),
          subscription_id: sub.id,
          facility_id: sub.facility_id,
          addon_code: 'extra_practitioner',
          name: 'Additional Practitioner Seat',
          quantity: changeReq.extra_practitioner_seats_delta,
          unit_price_kes: sub.extra_practitioner_unit_fee_kes,
          total_kes: changeReq.extra_practitioner_seats_delta * sub.extra_practitioner_unit_fee_kes,
          billing_cycle: sub.billing_cycle,
          status: 'active',
          activated_at: now,
          created_at: now,
        };
        db.nonPharmacySubscriptionAddons!.unshift(addonPurchase);
      }

      if (changeReq.extra_branches_delta > 0) {
        sub.extra_branches += changeReq.extra_branches_delta;
        const addonPurchase: NonPharmacySubscriptionAddonPurchase = {
          id: genId('npaddon'),
          subscription_id: sub.id,
          facility_id: sub.facility_id,
          addon_code: 'extra_branch',
          name: 'Additional Clinic Branch',
          quantity: changeReq.extra_branches_delta,
          unit_price_kes: sub.extra_branch_unit_fee_kes,
          total_kes: changeReq.extra_branches_delta * sub.extra_branch_unit_fee_kes,
          billing_cycle: sub.billing_cycle,
          status: 'active',
          activated_at: now,
          created_at: now,
        };
        db.nonPharmacySubscriptionAddons!.unshift(addonPurchase);
      }

      changeReq.status = 'approved';
      changeReq.reviewed_by_id = params.actor.id;
      changeReq.reviewed_by_name = params.actor.name;
      changeReq.reviewed_at = now;
      changeReq.review_notes = params.notes || 'Payment verified and activated.';
    } else {
      // Direct renewal / initial invoice verification
      const baseAnchor =
        sub.has_ever_activated && new Date(sub.renewal_date).getTime() > Date.now()
          ? sub.renewal_date
          : now;
      if (!sub.has_ever_activated || new Date(sub.renewal_date).getTime() <= Date.now()) {
        sub.start_date = now;
      }
      sub.renewal_date = addDaysIso(baseAnchor, cycleDurationDays(sub.billing_cycle));
      sub.grace_ends_at = addDaysIso(sub.renewal_date, sub.grace_period_days || 7);
    }

    sub.status = 'ACTIVE';
    sub.has_ever_activated = true;
    sub.is_read_only_restricted = false;
    sub.trial_ends_at = undefined;
    sub.total_recurring_kes = this.calculateRecurringTotal(sub);
    sub.updated_at = now;

    const fac = db.pharmacies.find((p) => p.id === sub.facility_id);
    if (fac) {
      fac.subscription_plan = sub.plan_code as any;
      sub.marketplace_visible = fac.status === 'active';
    }

    this.emitNotification({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      recipient_role: 'facility_admin',
      notification_type: changeReq?.request_type === 'upgrade' ? 'upgrade_approved' : 'payment_verified',
      title: `Subscription Activated: ${sub.plan_name}`,
      message: `Payment ${payment.transaction_reference} verified (KES ${payment.amount_paid_kes.toLocaleString()}). Your ${sub.plan_name} plan is ACTIVE until ${sub.renewal_date.slice(0, 10)}.`,
    });

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'SUBSCRIPTION_PAYMENT_VERIFIED',
      details: `Verified ${payment.transaction_reference} (KES ${payment.amount_paid_kes.toLocaleString()}). Activated ${sub.plan_name} until ${sub.renewal_date.slice(0, 10)}.`,
      before_state: beforeState,
      after_state: {
        plan_code: sub.plan_code,
        status: sub.status,
        extra_practitioner_seats: sub.extra_practitioner_seats,
        extra_branches: sub.extra_branches,
        renewal_date: sub.renewal_date,
      },
    });

    this.syncEntitlementSnapshot(sub.facility_id);
    storageManager.saveImmediate();
    return { payment, subscription: sub, invoice };
  }

  public scheduleDowngrade(params: {
    facility_id: string;
    target_plan_code: string;
    target_billing_cycle?: NonPharmacyBillingCycle;
    actor: { id: string; name: string; role: string };
  }): { subscription: FacilitySubscription; change_request: SubscriptionChangeRequest } {
    const db = this.ensureCollections();
    const sub = this.getSubscription(params.facility_id);
    if (!sub) throw new Error('Subscription not found.');

    const targetPlan = this.getPlanByCodeOrId(params.target_plan_code);
    if (targetPlan.code === sub.plan_code) {
      throw new Error('Facility is already on this package.');
    }

    const now = nowIso();
    const cycle = params.target_billing_cycle || sub.billing_cycle;
    const effectiveDate = sub.renewal_date.slice(0, 10);

    sub.scheduled_downgrade = {
      target_plan_id: targetPlan.id,
      target_plan_code: targetPlan.code,
      target_plan_name: targetPlan.name,
      target_billing_cycle: cycle,
      effective_date: effectiveDate,
      requested_at: now,
      requested_by_id: params.actor.id,
      requested_by_name: params.actor.name,
    };
    sub.updated_at = now;

    const reqRecord: SubscriptionChangeRequest = {
      id: genId('npcreq'),
      subscription_id: sub.id,
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      request_type: 'downgrade',
      current_plan_code: sub.plan_code,
      current_plan_name: sub.plan_name,
      target_plan_code: targetPlan.code,
      target_plan_name: targetPlan.name,
      target_billing_cycle: cycle,
      extra_practitioner_seats_delta: 0,
      extra_branches_delta: 0,
      itemized_charges: [
        {
          label: `${targetPlan.name} (${cycle}) starting on next renewal (${effectiveDate})`,
          amount_kes: this.computeCyclePrice(targetPlan, cycle).net_kes,
        },
      ],
      prorated_credit_kes: 0,
      total_due_kes: 0,
      effective_mode: 'end_of_cycle',
      effective_date: effectiveDate,
      status: 'scheduled',
      requested_by_id: params.actor.id,
      requested_by_name: params.actor.name,
      requested_at: now,
    };

    db.subscriptionChangeRequests!.unshift(reqRecord);

    this.emitNotification({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      recipient_role: 'facility_admin',
      notification_type: 'downgrade_scheduled',
      title: `Downgrade Scheduled for ${effectiveDate}`,
      message: `Your downgrade from ${sub.plan_name} to ${targetPlan.name} will take effect at the end of your current billing cycle (${effectiveDate}). Current features remain active until then.`,
    });

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'SUBSCRIPTION_DOWNGRADE_SCHEDULED',
      details: `Scheduled downgrade from ${sub.plan_name} to ${targetPlan.name} effective ${effectiveDate}.`,
    });

    storageManager.saveImmediate();
    return { subscription: sub, change_request: reqRecord };
  }

  public startTrial(params: {
    facility_id: string;
    plan_code?: string;
    trial_days: number;
    actor: { id: string; name: string; role: string };
  }): FacilitySubscription {
    const db = this.ensureCollections();
    let sub = this.getSubscription(params.facility_id);
    const fac = db.pharmacies.find((p) => p.id === params.facility_id);
    if (!fac || !isNonPharmacyFacility(fac)) {
      throw new Error('Non-pharmacy facility not found.');
    }

    const plan = this.getPlanByCodeOrId(params.plan_code || sub?.plan_code || 'individual_professional');
    if (plan.code !== 'individual_professional') {
      throw new Error(
        'FREE_TRIAL_INDIVIDUAL_PLAN_ONLY: Free trial is only available for the Individual Professional plan.'
      );
    }
    const days = Math.max(1, Math.min(90, Number(params.trial_days) || 14));
    const now = nowIso();
    const trialEnds = addDaysIso(now, days);
    const graceEnds = addDaysIso(trialEnds, plan.grace_period_days_default || 7);

    if (!sub) {
      const created = this.createSubscriptionForNewFacility({
        facility: fac,
        plan_code: plan.code,
        start_free_trial: true,
        trial_days: days,
        actor: params.actor,
      });
      return created.subscription;
    }

    sub.plan_id = plan.id;
    sub.plan_code = plan.code;
    sub.plan_name = plan.name;
    sub.status = 'FREE TRIAL';
    sub.start_date = now;
    sub.renewal_date = trialEnds;
    sub.trial_ends_at = trialEnds;
    sub.grace_ends_at = graceEnds;
    sub.has_ever_activated = true;
    sub.is_read_only_restricted = false;
    sub.marketplace_visible = fac.status === 'active';
    sub.included_practitioners = plan.included_practitioners;
    sub.included_branches = plan.included_branches;
    sub.grandfathered_snapshot = {
      plan_code: plan.code,
      plan_name: plan.name,
      monthly_price_kes: plan.monthly_price_kes,
      quarterly_price_kes: plan.quarterly_price_kes,
      annual_price_kes: plan.annual_price_kes,
      included_practitioners: plan.included_practitioners,
      included_branches: plan.included_branches,
      extra_practitioner_fee_kes: plan.extra_practitioner_fee_kes,
      extra_branch_fee_kes: plan.extra_branch_fee_kes,
      features: { ...plan.features },
      locked_at: now,
    };
    sub.updated_at = now;
    fac.subscription_plan = plan.code as any;

    this.emitNotification({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      recipient_role: 'facility_admin',
      notification_type: 'trial_started',
      title: `Free Trial Granted (${days} Days)`,
      message: `SuperAdmin granted a ${days}-day free trial on ${plan.name} expiring ${trialEnds.slice(0, 10)}.`,
    });

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'FREE_TRIAL_GRANTED',
      details: `Started ${days}-day free trial on ${plan.name} until ${trialEnds.slice(0, 10)}.`,
    });

    this.syncEntitlementSnapshot(sub.facility_id);
    storageManager.saveImmediate();
    return sub;
  }

  public suspendSubscription(params: {
    facility_id: string;
    reason: string;
    actor: { id: string; name: string; role: string };
  }): FacilitySubscription {
    const sub = this.getSubscription(params.facility_id);
    if (!sub) throw new Error('Subscription not found.');

    const now = nowIso();
    const prevStatus = sub.status;
    sub.status = 'SUSPENDED';
    sub.suspended_reason = params.reason || 'Suspended by SuperAdmin';
    sub.suspended_at = now;
    sub.is_read_only_restricted = true;
    sub.marketplace_visible = false;
    sub.updated_at = now;

    this.emitNotification({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      recipient_role: 'facility_admin',
      notification_type: 'suspended',
      title: `Subscription Suspended`,
      message: `Your subscription was suspended: ${sub.suspended_reason}. Existing records remain readable; contact SuperAdmin to reactivate.`,
    });

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'SUBSCRIPTION_SUSPENDED',
      details: `Suspended subscription (previous status: ${prevStatus}). Reason: ${sub.suspended_reason}`,
    });

    this.syncEntitlementSnapshot(sub.facility_id);
    storageManager.saveImmediate();
    return sub;
  }

  public reactivateSubscription(params: {
    facility_id: string;
    extend_days?: number;
    actor: { id: string; name: string; role: string };
  }): FacilitySubscription {
    const db = this.ensureCollections();
    const sub = this.getSubscription(params.facility_id);
    if (!sub) throw new Error('Subscription not found.');
    const fac = db.pharmacies.find((p) => p.id === sub.facility_id);

    const now = nowIso();
    const extendDays = Number(params.extend_days || 0);
    if (extendDays > 0 || new Date(sub.renewal_date).getTime() <= Date.now()) {
      const days = extendDays > 0 ? extendDays : cycleDurationDays(sub.billing_cycle);
      sub.renewal_date = addDaysIso(now, days);
      sub.grace_ends_at = addDaysIso(sub.renewal_date, sub.grace_period_days || 7);
    }

    sub.status = 'ACTIVE';
    sub.has_ever_activated = true;
    sub.suspended_reason = undefined;
    sub.suspended_at = undefined;
    sub.is_read_only_restricted = false;
    sub.marketplace_visible = fac ? fac.status === 'active' : true;
    sub.updated_at = now;

    this.emitNotification({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      recipient_role: 'facility_admin',
      notification_type: 'reactivated',
      title: `Subscription Reactivated`,
      message: `Your ${sub.plan_name} subscription has been reactivated by SuperAdmin through ${sub.renewal_date.slice(0, 10)}.`,
    });

    this.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: params.actor,
      action: 'SUBSCRIPTION_REACTIVATED',
      details: `Reactivated subscription through ${sub.renewal_date.slice(0, 10)}.`,
    });

    this.syncEntitlementSnapshot(sub.facility_id);
    storageManager.saveImmediate();
    return sub;
  }

  public calculateAndAuditMarketplaceFee(params: {
    facility_id: string;
    appointment_id: string;
    booking_source?: 'afyaconnect_marketplace' | 'independent_direct';
    gross_amount_kes: number;
  }): {
    fee_pct: number;
    platform_fee_kes: number;
    net_facility_kes: number;
    audit_record: MarketplaceFeeAuditRecord;
  } {
    const db = this.ensureCollections();
    const cfg = this.getMarketplaceFeeConfig();
    const fac = db.pharmacies.find((p) => p.id === params.facility_id);
    const source = params.booking_source === 'independent_direct' ? 'independent_direct' : 'afyaconnect_marketplace';
    const feePct =
      source === 'afyaconnect_marketplace'
        ? cfg.platform_sourced_fee_pct
        : cfg.independent_booking_fee_pct;
    const gross = Math.max(0, Number(params.gross_amount_kes) || 0);
    const platformFee = Math.round((gross * feePct) / 100);
    const netFacility = Math.max(0, gross - platformFee);

    const record: MarketplaceFeeAuditRecord = {
      id: genId('mpfee'),
      appointment_id: params.appointment_id,
      facility_id: params.facility_id,
      facility_name: fac?.name || 'Facility',
      booking_source: source,
      gross_amount_kes: gross,
      fee_pct_applied: feePct,
      platform_fee_kes: platformFee,
      net_facility_kes: netFacility,
      gateway_note: cfg.gateway_processing_note,
      created_at: nowIso(),
    };
    db.marketplaceFeeAudits!.unshift(record);
    storageManager.scheduleSave();

    return {
      fee_pct: feePct,
      platform_fee_kes: platformFee,
      net_facility_kes: netFacility,
      audit_record: record,
    };
  }
}

export const professionalSubscriptionEngine = new ProfessionalSubscriptionEngine();
