import express, { Request, Response } from 'express';
import {
  NonPharmacyBillingCycle,
  NonPharmacySubscriptionPlan,
  UserSession,
} from '../../types';
import { DEFAULT_PLATFORM_PAYMENT_CONFIG, storageManager } from '../storage.ts';
import {
  isNonPharmacyFacility,
  professionalSubscriptionEngine,
} from './ProfessionalSubscriptionEngine.ts';

export const nonPharmacySubscriptionRouter = express.Router();

interface AuthedReq extends Request {
  user?: UserSession;
}

function resolveUser(req: AuthedReq): UserSession | undefined {
  if (req.user) return req.user;
  const db = storageManager.getState();
  const auth = req.headers['authorization'] as string | undefined;
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    const u = db.users.find((usr) => token.includes(usr.id) || (usr as any).session_token === token);
    if (u) return u;
  }
  const uid = req.headers['x-user-id'] as string | undefined;
  if (uid) return db.users.find((usr) => usr.id === uid);
  return undefined;
}

function requireSuperAdmin(req: AuthedReq, res: Response): UserSession | null {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role !== 'superadmin') {
    res.status(403).json({ error: 'SuperAdmin privileges required for platform subscription administration.' });
    return null;
  }
  return user;
}

function requireFacilityAccess(req: AuthedReq, res: Response, facilityId: string): UserSession | null {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  if (user.role === 'superadmin') return user;
  if (user.role === 'patient' || user.role === 'courier') {
    res.status(403).json({ error: 'Facility staff role required.' });
    return null;
  }
  if (user.pharmacy_id !== facilityId) {
    res.status(403).json({ error: 'Cross-facility subscription access denied.' });
    return null;
  }
  return user;
}

// 1. Public Catalog for Onboarding & Pricing Preview
nonPharmacySubscriptionRouter.get('/api/non-pharmacy-subscriptions/plans', (_req: Request, res: Response) => {
  const db = professionalSubscriptionEngine.ensureCollections();
  res.json({
    plans: professionalSubscriptionEngine.getPlans(false).filter((p) => p.status === 'active'),
    features: professionalSubscriptionEngine.getFeatures().filter((f) => f.is_active),
    addons: professionalSubscriptionEngine.getAddonCatalog().filter((a) => a.is_active),
    payment_config: db.platformPaymentConfig || DEFAULT_PLATFORM_PAYMENT_CONFIG,
    marketplace_fee_config: professionalSubscriptionEngine.getMarketplaceFeeConfig(),
  });
});

// 2. Facility Admin Subscription & Billing Overview
nonPharmacySubscriptionRouter.get('/api/non-pharmacy-subscriptions/facility/:facilityId', (req: AuthedReq, res: Response) => {
  const { facilityId } = req.params;
  const user = requireFacilityAccess(req, res, facilityId);
  if (!user) return;

  const db = professionalSubscriptionEngine.ensureCollections();
  const facility = db.pharmacies.find((p) => p.id === facilityId);
  if (!facility) return res.status(404).json({ error: 'Facility not found.' });
  if (!isNonPharmacyFacility(facility)) {
    return res.status(400).json({ error: 'This endpoint is strictly for non-pharmacy healthcare facilities.' });
  }

  professionalSubscriptionEngine.migrateExistingNonPharmacyFacilities();
  professionalSubscriptionEngine.evaluateLifecycle(facilityId);

  const subscription = professionalSubscriptionEngine.getSubscription(facilityId);
  const entitlements = professionalSubscriptionEngine.getEntitlements(facilityId);

  res.json({
    facility: {
      id: facility.id,
      name: facility.name,
      pharmacy_code: facility.pharmacy_code,
      facility_type: facility.facility_type,
      practice_mode: facility.practice_mode,
      status: facility.status,
    },
    subscription,
    entitlements,
    available_plans: professionalSubscriptionEngine.getPlans(false).filter((p) => p.status === 'active'),
    features_catalog: professionalSubscriptionEngine.getFeatures(),
    addon_catalog: professionalSubscriptionEngine.getAddonCatalog().filter((a) => a.is_active),
    addon_purchases: db.nonPharmacySubscriptionAddons!.filter((a) => a.facility_id === facilityId),
    invoices: db.nonPharmacySubscriptionInvoices!.filter((i) => i.facility_id === facilityId),
    payments: db.nonPharmacySubscriptionPayments!.filter((p) => p.facility_id === facilityId),
    change_requests: db.subscriptionChangeRequests!.filter((r) => r.facility_id === facilityId),
    notifications: db.subscriptionNotifications!.filter(
      (n) => n.facility_id === facilityId && n.recipient_role === 'facility_admin'
    ),
    audit_logs: db.subscriptionAuditLogs!.filter((a) => a.facility_id === facilityId).slice(0, 40),
    payment_config: db.platformPaymentConfig || DEFAULT_PLATFORM_PAYMENT_CONFIG,
    marketplace_fee_config: professionalSubscriptionEngine.getMarketplaceFeeConfig(),
  });
});

// 3. Preview Upgrade / Add-on / Renewal Quote (Clear Itemized Costs Before Confirmation)
nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/facility/:facilityId/preview-quote',
  (req: AuthedReq, res: Response) => {
    const { facilityId } = req.params;
    const user = requireFacilityAccess(req, res, facilityId);
    if (!user) return;

    const { target_plan_code, target_billing_cycle, extra_practitioner_seats_delta, extra_branches_delta } =
      req.body || {};
    if (!target_plan_code) {
      return res.status(400).json({ error: 'target_plan_code is required.' });
    }

    try {
      const quote = professionalSubscriptionEngine.previewUpgradeQuote({
        facility_id: facilityId,
        target_plan_code,
        target_billing_cycle,
        extra_practitioner_seats_delta: Number(extra_practitioner_seats_delta || 0),
        extra_branches_delta: Number(extra_branches_delta || 0),
      });
      res.json({ success: true, quote });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 4. Request Upgrade, Renewal, or Add-on Package Change (Never Auto-Activates Paid Plans!)
nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/facility/:facilityId/upgrade',
  (req: AuthedReq, res: Response) => {
    const { facilityId } = req.params;
    const user = requireFacilityAccess(req, res, facilityId);
    if (!user) return;

    const {
      request_type = 'upgrade',
      target_plan_code,
      target_billing_cycle = 'monthly',
      extra_practitioner_seats_delta = 0,
      extra_branches_delta = 0,
      payment_method,
      transaction_reference,
      amount_paid_kes,
      payer_name,
      payer_phone,
      evidence_notes,
    } = req.body || {};

    if (!target_plan_code) {
      return res.status(400).json({ error: 'target_plan_code is required.' });
    }

    try {
      const result = professionalSubscriptionEngine.createChangeAndPaymentRequest({
        facility_id: facilityId,
        request_type,
        target_plan_code,
        target_billing_cycle: target_billing_cycle as NonPharmacyBillingCycle,
        extra_practitioner_seats_delta: Number(extra_practitioner_seats_delta || 0),
        extra_branches_delta: Number(extra_branches_delta || 0),
        payment_method,
        transaction_reference,
        amount_paid_kes: amount_paid_kes !== undefined ? Number(amount_paid_kes) : undefined,
        payer_name: payer_name || user.name,
        payer_phone: payer_phone || user.phone,
        evidence_notes,
        actor: { id: user.id, name: user.name, role: user.role },
      });

      res.status(201).json({
        success: true,
        ...result,
        message: result.payment
          ? `Upgrade request & payment reference ${result.payment.transaction_reference} submitted. Awaiting SuperAdmin verification before activation.`
          : `Invoice ${result.invoice.invoice_number} generated. Submit M-Pesa/Bank payment reference to complete verification.`,
      });
    } catch (err: any) {
      const msg = err.message || 'Failed to submit upgrade request.';
      const status = msg.includes('DUPLICATE_TRANSACTION_REFERENCE') ? 409 : 400;
      res.status(status).json({ error: msg });
    }
  }
);

// 5. Purchase Additional Practitioner Seats (KES 500/mo) or Extra Branches (KES 1,000/mo)
nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/facility/:facilityId/addons',
  (req: AuthedReq, res: Response) => {
    const { facilityId } = req.params;
    const user = requireFacilityAccess(req, res, facilityId);
    if (!user) return;

    const sub = professionalSubscriptionEngine.getSubscription(facilityId);
    if (!sub) return res.status(404).json({ error: 'Subscription not found.' });

    const {
      extra_practitioner_seats = 0,
      extra_branches = 0,
      payment_method,
      transaction_reference,
      amount_paid_kes,
      payer_name,
      payer_phone,
      evidence_notes,
    } = req.body || {};

    if (Number(extra_practitioner_seats) <= 0 && Number(extra_branches) <= 0) {
      return res.status(400).json({ error: 'Specify at least 1 additional practitioner seat or branch.' });
    }

    try {
      const result = professionalSubscriptionEngine.createChangeAndPaymentRequest({
        facility_id: facilityId,
        request_type: 'addon_purchase',
        target_plan_code: sub.plan_code,
        target_billing_cycle: sub.billing_cycle,
        extra_practitioner_seats_delta: Number(extra_practitioner_seats || 0),
        extra_branches_delta: Number(extra_branches || 0),
        payment_method,
        transaction_reference,
        amount_paid_kes: amount_paid_kes !== undefined ? Number(amount_paid_kes) : undefined,
        payer_name: payer_name || user.name,
        payer_phone: payer_phone || user.phone,
        evidence_notes,
        actor: { id: user.id, name: user.name, role: user.role },
      });
      res.status(201).json({
        success: true,
        ...result,
        message: result.payment
          ? `Add-on purchase submitted with reference ${result.payment.transaction_reference}. Awaiting SuperAdmin confirmation.`
          : `Add-on invoice ${result.invoice.invoice_number} created.`,
      });
    } catch (err: any) {
      const msg = err.message || 'Add-on request failed.';
      res.status(msg.includes('DUPLICATE_TRANSACTION_REFERENCE') ? 409 : 400).json({ error: msg });
    }
  }
);

// 6. Request Downgrade (Applies at End of Current Billing Cycle)
nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/facility/:facilityId/downgrade',
  (req: AuthedReq, res: Response) => {
    const { facilityId } = req.params;
    const user = requireFacilityAccess(req, res, facilityId);
    if (!user) return;

    const { target_plan_code, target_billing_cycle } = req.body || {};
    if (!target_plan_code) return res.status(400).json({ error: 'target_plan_code is required.' });

    try {
      const result = professionalSubscriptionEngine.scheduleDowngrade({
        facility_id: facilityId,
        target_plan_code,
        target_billing_cycle,
        actor: { id: user.id, name: user.name, role: user.role },
      });
      res.json({
        success: true,
        ...result,
        message: `Downgrade scheduled for ${result.subscription.scheduled_downgrade?.effective_date}. Current plan remains active until end of cycle.`,
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

// 7. Submit Manual Payment Reference for Existing Invoice
nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/facility/:facilityId/payments',
  (req: AuthedReq, res: Response) => {
    const { facilityId } = req.params;
    const user = requireFacilityAccess(req, res, facilityId);
    if (!user) return;

    const {
      invoice_id,
      payment_method = 'mpesa',
      transaction_reference,
      amount_paid_kes,
      payer_name,
      payer_phone,
      evidence_notes,
    } = req.body || {};

    if (!invoice_id || !transaction_reference) {
      return res.status(400).json({ error: 'invoice_id and transaction_reference are required.' });
    }

    try {
      const payment = professionalSubscriptionEngine.submitPaymentForInvoice({
        facility_id: facilityId,
        invoice_id,
        payment_method,
        transaction_reference,
        amount_paid_kes: Number(amount_paid_kes || 0),
        payer_name: payer_name || user.name,
        payer_phone: payer_phone || user.phone,
        evidence_notes,
        actor: { id: user.id, name: user.name, role: user.role },
      });
      res.status(201).json({
        success: true,
        payment,
        message: `Payment reference ${payment.transaction_reference} submitted for SuperAdmin verification.`,
      });
    } catch (err: any) {
      const msg = err.message || 'Payment submission failed.';
      res.status(msg.includes('DUPLICATE_TRANSACTION_REFERENCE') ? 409 : 400).json({ error: msg });
    }
  }
);

// 8. Export Facility Subscription & Billing Data (Allowed Even in Post-Grace Read-Only Mode)
nonPharmacySubscriptionRouter.get(
  '/api/non-pharmacy-subscriptions/facility/:facilityId/export',
  (req: AuthedReq, res: Response) => {
    const { facilityId } = req.params;
    const user = requireFacilityAccess(req, res, facilityId);
    if (!user) return;

    const db = professionalSubscriptionEngine.ensureCollections();
    const facility = db.pharmacies.find((p) => p.id === facilityId);
    if (!facility) return res.status(404).json({ error: 'Facility not found.' });

    const subscription = professionalSubscriptionEngine.getSubscription(facilityId);
    const invoices = db.nonPharmacySubscriptionInvoices!.filter((i) => i.facility_id === facilityId);
    const payments = db.nonPharmacySubscriptionPayments!.filter((p) => p.facility_id === facilityId);
    const practitioners = db.professionals!.filter((p) => p.facility_id === facilityId);
    const appointments = db.consultationAppointments!.filter((a) => a.facility_id === facilityId);

    res.json({
      exported_at: new Date().toISOString(),
      facility: {
        id: facility.id,
        name: facility.name,
        code: facility.pharmacy_code,
        county: facility.county,
        status: facility.status,
      },
      subscription,
      invoices,
      payments,
      practitioners_count: practitioners.length,
      practitioners: practitioners.map((p) => ({
        id: p.id,
        full_name: p.full_name,
        category_name: p.category_name,
        registration_number: p.registration_number,
        verification_status: p.verification_status,
      })),
      appointments_count: appointments.length,
    });
  }
);

// =============================================================================
// SUPERADMIN CONSOLE ROUTES (SUPER ADMIN -> SUBSCRIPTIONS -> PROFESSIONAL FACILITIES)
// =============================================================================

nonPharmacySubscriptionRouter.get('/api/non-pharmacy-subscriptions/superadmin/overview', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = professionalSubscriptionEngine.ensureCollections();
  professionalSubscriptionEngine.migrateExistingNonPharmacyFacilities();
  professionalSubscriptionEngine.evaluateLifecycle();

  const plans = professionalSubscriptionEngine.getPlans(true);
  const subscriptions = db.facilitySubscriptions!;
  const entitlements = db.facilitySubscriptionEntitlements!;
  const payments = db.nonPharmacySubscriptionPayments!;
  const invoices = db.nonPharmacySubscriptionInvoices!;
  const changeRequests = db.subscriptionChangeRequests!;

  const activeSubs = subscriptions.filter((s) => ['ACTIVE', 'FREE TRIAL', 'EXPIRING SOON'].includes(s.status));
  const mrrKes = activeSubs
    .filter((s) => s.status !== 'FREE TRIAL')
    .reduce((sum, s) => {
      const divisor = s.billing_cycle === 'annual' ? 12 : s.billing_cycle === 'quarterly' ? 3 : 1;
      return sum + Math.round(s.total_recurring_kes / divisor);
    }, 0);
  const totalCollectedKes = payments
    .filter((p) => p.status === 'verified')
    .reduce((sum, p) => sum + p.amount_paid_kes, 0);

  res.json({
    summary: {
      total_subscribed_facilities: subscriptions.length,
      active_count: subscriptions.filter((s) => s.status === 'ACTIVE').length,
      trial_count: subscriptions.filter((s) => s.status === 'FREE TRIAL').length,
      expiring_soon_count: subscriptions.filter((s) => s.status === 'EXPIRING SOON').length,
      expired_count: subscriptions.filter((s) => s.status === 'EXPIRED').length,
      suspended_count: subscriptions.filter((s) => s.status === 'SUSPENDED').length,
      pending_verification_count: payments.filter((p) => p.status === 'pending_verification').length,
      mrr_kes: mrrKes,
      total_collected_kes: totalCollectedKes,
    },
    plans,
    features: professionalSubscriptionEngine.getFeatures(),
    addons: professionalSubscriptionEngine.getAddonCatalog(),
    subscriptions,
    entitlements,
    payments,
    invoices,
    change_requests: changeRequests,
    notifications: db.subscriptionNotifications!.slice(0, 60),
    audit_logs: db.subscriptionAuditLogs!.slice(0, 80),
    marketplace_fee_config: professionalSubscriptionEngine.getMarketplaceFeeConfig(),
    marketplace_fee_audits: db.marketplaceFeeAudits!.slice(0, 60),
    payment_config: db.platformPaymentConfig || DEFAULT_PLATFORM_PAYMENT_CONFIG,
  });
});

nonPharmacySubscriptionRouter.post('/api/non-pharmacy-subscriptions/superadmin/plans', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = professionalSubscriptionEngine.ensureCollections();
  const body = req.body || {};
  if (!body.name || !body.code) {
    return res.status(400).json({ error: 'Plan code and name are required.' });
  }
  const cleanCode = String(body.code).trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  if (db.nonPharmacySubscriptionPlans!.some((p) => p.code === cleanCode)) {
    return res.status(409).json({ error: `Package code "${cleanCode}" already exists.` });
  }

  const now = new Date().toISOString();
  const newPlan: NonPharmacySubscriptionPlan = {
    id: `plan-np-${Date.now()}`,
    code: cleanCode,
    name: String(body.name).trim(),
    tagline: String(body.tagline || '').trim(),
    supported_categories: Array.isArray(body.supported_categories)
      ? body.supported_categories
      : ['individual', 'professional_centre', 'enterprise'],
    monthly_price_kes: Number(body.monthly_price_kes || 0),
    quarterly_price_kes: Number(body.quarterly_price_kes || Number(body.monthly_price_kes || 0) * 3),
    annual_price_kes: Number(body.annual_price_kes || Number(body.monthly_price_kes || 0) * 10),
    is_custom_quoted: Boolean(body.is_custom_quoted),
    flagship_recommended: Boolean(body.flagship_recommended),
    included_practitioners: Math.max(1, Number(body.included_practitioners || 1)),
    included_branches: Math.max(1, Number(body.included_branches || 1)),
    extra_practitioner_fee_kes: Number(body.extra_practitioner_fee_kes ?? 500),
    extra_branch_fee_kes: Number(body.extra_branch_fee_kes ?? 1000),
    trial_days_default:
      cleanCode === 'individual_professional' ? Math.max(0, Number(body.trial_days_default ?? 14)) : 0,
    grace_period_days_default: Math.max(0, Number(body.grace_period_days_default ?? 7)),
    sms_monthly_credits: Number(body.sms_monthly_credits || 100),
    whatsapp_monthly_credits: Number(body.whatsapp_monthly_credits || 100),
    promo_discount_pct: Number(body.promo_discount_pct || 0),
    promo_label: body.promo_label,
    features: body.features || {},
    feature_highlights: Array.isArray(body.feature_highlights) ? body.feature_highlights : [],
    status: body.status || 'active',
    sort_order: Number(body.sort_order || db.nonPharmacySubscriptionPlans!.length + 1),
    created_at: now,
    updated_at: now,
  };

  db.nonPharmacySubscriptionPlans!.push(newPlan);
  professionalSubscriptionEngine.appendAudit({
    facility_id: 'platform',
    facility_name: 'AfyaConnect Platform',
    actor: user,
    action: 'NON_PHARMACY_PLAN_CREATED',
    details: `Created package ${newPlan.name} (${newPlan.code}) at KES ${newPlan.monthly_price_kes}/month.`,
  });
  storageManager.saveImmediate();
  res.status(201).json({ success: true, plan: newPlan });
});

nonPharmacySubscriptionRouter.patch(
  '/api/non-pharmacy-subscriptions/superadmin/plans/:planId',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const db = professionalSubscriptionEngine.ensureCollections();
    const plan = db.nonPharmacySubscriptionPlans!.find(
      (p) => p.id === req.params.planId || p.code === req.params.planId
    );
    if (!plan) return res.status(404).json({ error: 'Package not found.' });

    const before = {
      monthly_price_kes: plan.monthly_price_kes,
      included_practitioners: plan.included_practitioners,
      status: plan.status,
    };

    const updatable = [
      'name',
      'tagline',
      'supported_categories',
      'monthly_price_kes',
      'quarterly_price_kes',
      'annual_price_kes',
      'is_custom_quoted',
      'flagship_recommended',
      'included_practitioners',
      'included_branches',
      'extra_practitioner_fee_kes',
      'extra_branch_fee_kes',
      'trial_days_default',
      'grace_period_days_default',
      'sms_monthly_credits',
      'whatsapp_monthly_credits',
      'promo_discount_pct',
      'promo_label',
      'features',
      'feature_highlights',
      'status',
      'sort_order',
    ] as const;

    if (
      req.body.trial_days_default !== undefined &&
      plan.code !== 'individual_professional' &&
      Number(req.body.trial_days_default) > 0
    ) {
      return res.status(400).json({
        error: 'Free trial applies only to the Individual Professional plan.',
      });
    }

    updatable.forEach((k) => {
      if (req.body[k] !== undefined) {
        (plan as any)[k] = req.body[k];
      }
    });
    if (plan.code !== 'individual_professional') {
      plan.trial_days_default = 0;
    }
    plan.updated_at = new Date().toISOString();

    // Grandfathering Rule: existing active subscribers retain their grandfathered_snapshot terms until next renewal or explicit migration!
    professionalSubscriptionEngine.appendAudit({
      facility_id: 'platform',
      facility_name: 'AfyaConnect Platform',
      actor: user,
      action: 'NON_PHARMACY_PLAN_UPDATED',
      details: `Updated package ${plan.name} (${plan.code}). Existing subscribers remain grandfathered until next renewal.`,
      before_state: before,
      after_state: {
        monthly_price_kes: plan.monthly_price_kes,
        included_practitioners: plan.included_practitioners,
        status: plan.status,
      },
    });

    storageManager.saveImmediate();
    res.json({ success: true, plan });
  }
);

nonPharmacySubscriptionRouter.patch(
  '/api/non-pharmacy-subscriptions/superadmin/features/:featureKey',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const db = professionalSubscriptionEngine.ensureCollections();
    const feat = db.nonPharmacySubscriptionFeatures!.find((f) => f.key === req.params.featureKey);
    if (!feat) return res.status(404).json({ error: 'Feature definition not found.' });

    if (req.body.is_active !== undefined) feat.is_active = Boolean(req.body.is_active);
    if (req.body.name !== undefined) feat.name = String(req.body.name);
    if (req.body.description !== undefined) feat.description = String(req.body.description);

    db.facilitySubscriptions!.forEach((s) => professionalSubscriptionEngine.syncEntitlementSnapshot(s.facility_id));
    storageManager.saveImmediate();
    res.json({ success: true, feature: feat });
  }
);

nonPharmacySubscriptionRouter.patch(
  '/api/non-pharmacy-subscriptions/superadmin/addons/:addonId',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const db = professionalSubscriptionEngine.ensureCollections();
    const addon = db.nonPharmacyAddonCatalog!.find((a) => a.id === req.params.addonId || a.code === req.params.addonId);
    if (!addon) return res.status(404).json({ error: 'Add-on not found.' });

    if (req.body.unit_price_kes !== undefined) addon.unit_price_kes = Number(req.body.unit_price_kes);
    if (req.body.unit_label !== undefined) addon.unit_label = String(req.body.unit_label);
    if (req.body.is_active !== undefined) addon.is_active = Boolean(req.body.is_active);
    if (req.body.description !== undefined) addon.description = String(req.body.description);

    storageManager.saveImmediate();
    res.json({ success: true, addon });
  }
);

nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/superadmin/payments/:paymentId/verify',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const { action, notes } = req.body || {};
    if (action !== 'approve' && action !== 'reject') {
      return res.status(400).json({ error: 'action must be "approve" or "reject".' });
    }

    try {
      const result = professionalSubscriptionEngine.verifyPayment({
        payment_id: req.params.paymentId,
        action,
        notes,
        actor: user,
      });
      res.json({
        success: true,
        ...result,
        message:
          action === 'approve'
            ? `Payment verified. ${result.subscription.facility_name} subscription activated on ${result.subscription.plan_name}.`
            : `Payment rejected and facility notified.`,
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/superadmin/facilities/:facilityId/trial',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const { plan_code, trial_days = 14 } = req.body || {};
    try {
      const subscription = professionalSubscriptionEngine.startTrial({
        facility_id: req.params.facilityId,
        plan_code,
        trial_days: Number(trial_days),
        actor: user,
      });
      res.json({ success: true, subscription });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/superadmin/facilities/:facilityId/suspend',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    try {
      const subscription = professionalSubscriptionEngine.suspendSubscription({
        facility_id: req.params.facilityId,
        reason: req.body?.reason || 'Administrative suspension',
        actor: user,
      });
      res.json({ success: true, subscription });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/superadmin/facilities/:facilityId/reactivate',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    try {
      const subscription = professionalSubscriptionEngine.reactivateSubscription({
        facility_id: req.params.facilityId,
        extend_days: req.body?.extend_days !== undefined ? Number(req.body.extend_days) : undefined,
        actor: user,
      });
      res.json({ success: true, subscription });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  }
);

nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/superadmin/facilities/:facilityId/migrate-plan',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const sub = professionalSubscriptionEngine.getSubscription(req.params.facilityId);
    if (!sub) return res.status(404).json({ error: 'Subscription not found.' });

    const {
      plan_code,
      custom_practitioner_limit,
      custom_branch_limit,
      grace_period_days,
      renewal_date,
      override_features,
      apply_latest_plan_terms,
    } = req.body || {};

    const plan = professionalSubscriptionEngine.getPlanByCodeOrId(plan_code || sub.plan_code);
    const now = new Date().toISOString();

    if (plan_code || apply_latest_plan_terms) {
      sub.plan_id = plan.id;
      sub.plan_code = plan.code;
      sub.plan_name = plan.name;
      sub.included_practitioners = plan.included_practitioners;
      sub.included_branches = plan.included_branches;
      sub.base_price_kes = professionalSubscriptionEngine.computeCyclePrice(plan, sub.billing_cycle).net_kes;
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
    }

    if (custom_practitioner_limit !== undefined) {
      sub.custom_practitioner_limit =
        custom_practitioner_limit === null || custom_practitioner_limit === ''
          ? null
          : Math.max(1, Number(custom_practitioner_limit));
    }
    if (custom_branch_limit !== undefined) {
      sub.custom_branch_limit =
        custom_branch_limit === null || custom_branch_limit === ''
          ? null
          : Math.max(1, Number(custom_branch_limit));
    }
    if (renewal_date && !Number.isNaN(new Date(renewal_date).getTime())) {
      sub.renewal_date = new Date(renewal_date).toISOString();
      sub.status = 'ACTIVE';
      sub.grace_ends_at = new Date(
        new Date(sub.renewal_date).getTime() + (sub.grace_period_days ?? 7) * 86400000
      ).toISOString();
    }
    if (grace_period_days !== undefined) {
      sub.grace_period_days = Math.max(0, Number(grace_period_days));
      sub.grace_ends_at = new Date(
        new Date(sub.renewal_date).getTime() + sub.grace_period_days * 86400000
      ).toISOString();
    }
    if (override_features && typeof override_features === 'object') {
      sub.override_features = { ...(sub.override_features || {}), ...override_features };
    }

    sub.total_recurring_kes = professionalSubscriptionEngine.calculateRecurringTotal(sub);
    sub.updated_at = now;

    const db = professionalSubscriptionEngine.ensureCollections();
    const fac = db.pharmacies.find((p) => p.id === sub.facility_id);
    if (fac) fac.subscription_plan = sub.plan_code as any;

    professionalSubscriptionEngine.appendAudit({
      facility_id: sub.facility_id,
      facility_name: sub.facility_name,
      subscription_id: sub.id,
      actor: user,
      action: 'AUTHORIZED_SUBSCRIPTION_MIGRATION',
      details: `SuperAdmin updated subscription configuration for ${sub.facility_name} (${sub.plan_name}).`,
    });

    professionalSubscriptionEngine.evaluateLifecycle(sub.facility_id);
    storageManager.saveImmediate();
    res.json({
      success: true,
      subscription: sub,
      entitlements: professionalSubscriptionEngine.getEntitlements(sub.facility_id),
    });
  }
);

nonPharmacySubscriptionRouter.patch(
  '/api/non-pharmacy-subscriptions/superadmin/marketplace-fees',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;

    const db = professionalSubscriptionEngine.ensureCollections();
    const cfg = db.marketplaceFeeConfig!;
    const { platform_sourced_fee_pct, independent_booking_fee_pct, gateway_processing_note, vat_inclusive } =
      req.body || {};

    if (platform_sourced_fee_pct !== undefined) {
      const pct = Number(platform_sourced_fee_pct);
      if (pct < 0 || pct > 25) {
        return res.status(400).json({ error: 'Platform fee percentage must be between 0% and 25%.' });
      }
      cfg.platform_sourced_fee_pct = pct;
    }
    if (independent_booking_fee_pct !== undefined) {
      const pct = Number(independent_booking_fee_pct);
      if (pct < 0 || pct > 25) {
        return res.status(400).json({ error: 'Independent booking fee percentage must be between 0% and 25%.' });
      }
      cfg.independent_booking_fee_pct = pct;
    }
    if (gateway_processing_note !== undefined) cfg.gateway_processing_note = String(gateway_processing_note);
    if (vat_inclusive !== undefined) cfg.vat_inclusive = Boolean(vat_inclusive);

    cfg.updated_by_id = user.id;
    cfg.updated_by_name = user.name;
    cfg.updated_at = new Date().toISOString();

    professionalSubscriptionEngine.appendAudit({
      facility_id: 'platform',
      facility_name: 'AfyaConnect Marketplace',
      actor: user,
      action: 'MARKETPLACE_FEE_POLICY_UPDATED',
      details: `Updated Marketplace Fee Policy: AfyaConnect bookings ${cfg.platform_sourced_fee_pct}%, Independent bookings ${cfg.independent_booking_fee_pct}%.`,
    });

    storageManager.saveImmediate();
    res.json({ success: true, marketplace_fee_config: cfg });
  }
);

nonPharmacySubscriptionRouter.post(
  '/api/non-pharmacy-subscriptions/superadmin/evaluate-lifecycle',
  (req: AuthedReq, res: Response) => {
    const user = requireSuperAdmin(req, res);
    if (!user) return;
    const result = professionalSubscriptionEngine.evaluateLifecycle(req.body?.facility_id);
    storageManager.saveImmediate();
    res.json({ success: true, ...result });
  }
);

nonPharmacySubscriptionRouter.get('/api/non-pharmacy-subscriptions/superadmin/reports', (req: AuthedReq, res: Response) => {
  const user = requireSuperAdmin(req, res);
  if (!user) return;

  const db = professionalSubscriptionEngine.ensureCollections();
  const subs = db.facilitySubscriptions!;
  const plans = professionalSubscriptionEngine.getPlans(true);

  const byPlan = plans.map((p) => {
    const matching = subs.filter((s) => s.plan_code === p.code);
    return {
      plan_code: p.code,
      plan_name: p.name,
      subscribers_count: matching.length,
      active_count: matching.filter((s) => s.status === 'ACTIVE').length,
      trial_count: matching.filter((s) => s.status === 'FREE TRIAL').length,
      mrr_kes: matching
        .filter((s) => ['ACTIVE', 'EXPIRING SOON'].includes(s.status))
        .reduce((sum, s) => {
          const div = s.billing_cycle === 'annual' ? 12 : s.billing_cycle === 'quarterly' ? 3 : 1;
          return sum + Math.round(s.total_recurring_kes / div);
        }, 0),
    };
  });

  res.json({
    generated_at: new Date().toISOString(),
    by_plan: byPlan,
    total_invoices: db.nonPharmacySubscriptionInvoices!.length,
    paid_invoices: db.nonPharmacySubscriptionInvoices!.filter((i) => i.status === 'PAID').length,
    outstanding_invoices_kes: db.nonPharmacySubscriptionInvoices!
      .filter((i) => i.status === 'ISSUED' || i.status === 'PENDING_VERIFICATION' || i.status === 'OVERDUE')
      .reduce((s, i) => s + i.balance_due_kes, 0),
    total_marketplace_fees_kes: db.marketplaceFeeAudits!.reduce((s, a) => s + a.platform_fee_kes, 0),
  });
});
