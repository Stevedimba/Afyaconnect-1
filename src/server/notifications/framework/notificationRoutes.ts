import { Router, Request, Response } from 'express';
import { notificationRouter, sendNotification } from './NotificationRouter';
import {
  issueOtpRecord,
  issueSignedToken,
  verifyOtpRecord,
  verifySignedToken,
  type VerificationTokenPurpose,
} from './security';
import { getAllCatalogCounts, getNotificationConfig } from './templates';
import {
  verifyMobileSasaWebhookSignature,
  verifyResendWebhookSignature,
  verifyWhatsAppWebhookSignature,
} from './providers';
import type { NotificationChannelType, NotificationProfileType } from './types';
import type { UserSession } from '../../../types';
import {
  getEscalationLogs,
  getEscalationRules,
  getNotificationKPIs,
  listAllFacilityNotificationSettings,
  updateEscalationRules,
} from '../notificationEngine';

function getActor(req: Request): UserSession | undefined {
  return (req as any).user as UserSession | undefined;
}

function getRawBodyForWebhook(req: Request): string {
  const rawBuf = (req as any).rawBody;
  if (Buffer.isBuffer(rawBuf)) return rawBuf.toString('utf8');
  if (typeof rawBuf === 'string') return rawBuf;
  return JSON.stringify(req.body || {});
}

export const notificationFrameworkRouter = Router();

// ================= SUPERADMIN NOTIFICATION CENTRE APIs =================

notificationFrameworkRouter.get('/api/superadmin/notifications/overview', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const period = (String(req.query.period || 'all') as 'today' | '7d' | '30d' | 'all');
  const activeVerify = req.query.verify === 'true';
  const [providers] = await Promise.all([notificationRouter.getProviderHealth(activeVerify)]);
  const metrics = notificationRouter.getMetrics(period);
  const kpis = getNotificationKPIs(period);
  const catalogCounts = getAllCatalogCounts();
  const cfg = getNotificationConfig();

  return res.json({
    success: true,
    metrics,
    kpis,
    providers,
    catalog_counts: catalogCounts,
    sender_config: {
      app_base_url: cfg.appBaseUrl,
      mail_from_address: cfg.mailFromAddress,
      mail_from_name: cfg.mailFromName,
      mail_reply_to: cfg.mailReplyTo,
      sms_primary_provider: 'MobileSasa',
      sms_sender_id: cfg.mobileSasaSenderId,
    },
  });
});

notificationFrameworkRouter.get('/api/superadmin/notifications/analytics', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const period = (String(req.query.period || 'all') as 'today' | '7d' | '30d' | 'all');
  const [providers] = await Promise.all([notificationRouter.getProviderHealth(false)]);
  const metrics = notificationRouter.getMetrics(period);
  const kpis = getNotificationKPIs(period);
  const escalationRules = getEscalationRules();
  const escalationLogs = getEscalationLogs({ limit: 50 });
  const queueJobs = notificationRouter.getQueueJobsSnapshot();
  return res.json({
    success: true,
    period,
    metrics,
    kpis,
    providers,
    escalation_rules: escalationRules,
    escalation_logs: escalationLogs,
    queue_jobs: queueJobs.slice(0, 50),
    dead_letter_jobs: notificationRouter.getDeadLetterJobs().slice(0, 50),
  });
});

notificationFrameworkRouter.get('/api/superadmin/notifications/escalation-rules', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  return res.json({
    success: true,
    rules: getEscalationRules(),
    recent_escalations: getEscalationLogs({ limit: 50 }),
  });
});

notificationFrameworkRouter.put('/api/superadmin/notifications/escalation-rules', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const rules = Array.isArray(req.body?.rules) ? req.body.rules : null;
  if (!rules) {
    return res.status(400).json({ error: 'Array "rules" is required.' });
  }
  const updated = updateEscalationRules(rules, actor);
  return res.json({ success: true, rules: updated });
});

notificationFrameworkRouter.get('/api/superadmin/notifications/facility-settings', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  return res.json({
    success: true,
    facilities: listAllFacilityNotificationSettings(),
  });
});

notificationFrameworkRouter.get('/api/superadmin/notifications/audit-logs', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const escalationLogs = getEscalationLogs({ limit: 100 });
  const deliveryFailures = notificationRouter
    .getLogs({ status: 'FAILED', period: '30d' })
    .slice(0, 100);
  const deadLetters = notificationRouter.getDeadLetterJobs().slice(0, 50);
  return res.json({
    success: true,
    escalation_logs: escalationLogs,
    delivery_failures: deliveryFailures,
    dead_letter_jobs: deadLetters,
  });
});

notificationFrameworkRouter.get('/api/superadmin/notifications/providers', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const verify = req.query.verify === 'true';
  const providers = await notificationRouter.getProviderHealth(verify);
  return res.json({ success: true, providers });
});

notificationFrameworkRouter.get('/api/superadmin/notifications/logs', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const logs = notificationRouter.getLogs({
    channel: typeof req.query.channel === 'string' ? req.query.channel : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    profile_type: typeof req.query.profile === 'string' ? req.query.profile : undefined,
    event_key: typeof req.query.event === 'string' ? req.query.event : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    period: (typeof req.query.period === 'string' ? req.query.period : 'all') as any,
    facility_id: typeof req.query.facility_id === 'string' ? req.query.facility_id : undefined,
  });
  return res.json({
    success: true,
    logs: logs.slice(0, 250),
    total: logs.length,
    dead_letter_jobs: notificationRouter.getDeadLetterJobs().slice(0, 50),
  });
});

notificationFrameworkRouter.post('/api/superadmin/notifications/logs/:id/retry', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const result = await notificationRouter.retryLogEntry(String(req.params.id || ''));
  return res.status(result.ok ? 200 : 400).json(result);
});

notificationFrameworkRouter.get('/api/superadmin/notifications/templates', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  return res.json({
    success: true,
    templates: notificationRouter.listTemplates(),
    catalog_counts: getAllCatalogCounts(),
  });
});

notificationFrameworkRouter.patch('/api/superadmin/notifications/templates/:id', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const { is_active } = req.body || {};
  if (typeof is_active !== 'boolean') {
    return res.status(400).json({ error: 'Boolean "is_active" field is required.' });
  }
  const out = notificationRouter.toggleTemplate(String(req.params.id || ''), is_active);
  if (!out.ok) {
    return res.status(out.statusCode || 400).json({ error: out.error });
  }
  return res.json({ success: true, template: out.template });
});

notificationFrameworkRouter.post('/api/superadmin/notifications/templates', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const body = req.body || {};
  if (!body.event_key || !body.channel || !body.name) {
    return res.status(400).json({ error: '"event_key", "channel", and "name" are required.' });
  }
  const out = notificationRouter.upsertTemplate({
    event_key: String(body.event_key),
    profile_type: body.profile_type,
    channel: body.channel,
    category: body.category,
    priority: body.priority,
    name: String(body.name),
    description: body.description ? String(body.description) : undefined,
    subject_template: body.subject_template ? String(body.subject_template) : undefined,
    template_content: body.template_content ? String(body.template_content) : undefined,
    required_vars: Array.isArray(body.required_vars) ? body.required_vars.map(String) : undefined,
    is_active: typeof body.is_active === 'boolean' ? body.is_active : true,
  });
  if (!out.ok) {
    return res.status(out.statusCode || 400).json({ error: out.error });
  }
  return res.status(201).json({ success: true, template: out.template });
});

notificationFrameworkRouter.put('/api/superadmin/notifications/templates/:id', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const body = req.body || {};
  const existing = notificationRouter.listTemplates().find((t) => t.id === String(req.params.id || ''));
  if (!existing && !body.event_key) {
    return res.status(404).json({ error: 'Template not found.' });
  }
  const out = notificationRouter.upsertTemplate({
    id: String(req.params.id || ''),
    event_key: String(body.event_key || existing?.event_key || ''),
    profile_type: body.profile_type || existing?.profile_type,
    channel: (body.channel || existing?.channel || 'sms') as NotificationChannelType,
    category: body.category || existing?.category,
    priority: body.priority || existing?.priority,
    name: String(body.name || existing?.name || 'Template'),
    description: body.description !== undefined ? String(body.description) : existing?.description,
    subject_template: body.subject_template !== undefined ? String(body.subject_template) : existing?.subject_template,
    template_content: body.template_content !== undefined ? String(body.template_content) : existing?.template_content,
    required_vars: Array.isArray(body.required_vars) ? body.required_vars.map(String) : existing?.required_vars,
    is_active: typeof body.is_active === 'boolean' ? body.is_active : existing?.is_active,
  });
  if (!out.ok) {
    return res.status(out.statusCode || 400).json({ error: out.error });
  }
  return res.json({ success: true, template: out.template });
});

notificationFrameworkRouter.post('/api/superadmin/notifications/preview', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const { event, channel, payload } = req.body || {};
  if (!event || !channel) {
    return res.status(400).json({ error: 'Both "event" and "channel" are required.' });
  }
  const preview = await notificationRouter.previewRenderedNotification({
    event: String(event),
    channel: channel as NotificationChannelType,
    payload: (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>,
  });
  return res.status(preview.ok ? 200 : 400).json(preview);
});

notificationFrameworkRouter.post('/api/superadmin/notifications/test-send', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || actor.role !== 'superadmin') {
    return res.status(403).json({ error: 'FORBIDDEN: SuperAdmin role required.' });
  }
  const { profileType, event, channel, recipient, payload, testMode } = req.body || {};
  if (!event || !channel || !recipient) {
    return res.status(400).json({ error: '"event", "channel", and designated "recipient" are required.' });
  }
  const tpl = notificationRouter.getTemplate(channel as NotificationChannelType, String(event));
  const resolvedProfile = (profileType || tpl?.profile_type || 'global') as NotificationProfileType;

  const result = await sendNotification({
    userId: actor.id,
    actorUserId: actor.id,
    role: actor.role,
    profileType: resolvedProfile,
    event: String(event),
    channel: channel as NotificationChannelType,
    recipient: String(recipient),
    payload: (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>,
    testMode: testMode !== false,
    skipRateLimit: testMode !== false,
  });

  return res.status(result.ok ? 200 : 400).json({
    success: result.ok,
    result,
  });
});

// ================= COMMUNICATION PREFERENCES & CONSENT LOGS =================

notificationFrameworkRouter.get('/api/users/me/communication-preferences', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
  return res.json({
    success: true,
    preferences: notificationRouter.getUserPreferences(actor.id),
    consent_logs: notificationRouter.getUserConsentLogs(actor.id),
  });
});

notificationFrameworkRouter.put('/api/users/me/communication-preferences', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
  const { marketing_email, marketing_sms, marketing_whatsapp, research_consent } = req.body || {};
  const out = await notificationRouter.updateUserPreferences({
    userId: actor.id,
    patch: {
      ...(typeof marketing_email === 'boolean' ? { marketing_email } : {}),
      ...(typeof marketing_sms === 'boolean' ? { marketing_sms } : {}),
      ...(typeof marketing_whatsapp === 'boolean' ? { marketing_whatsapp } : {}),
      ...(typeof research_consent === 'boolean' ? { research_consent } : {}),
    },
    source: 'user_preferences_ui',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  return res.json({
    success: true,
    preferences: out.preferences,
    consent_logs: notificationRouter.getUserConsentLogs(actor.id),
  });
});

notificationFrameworkRouter.get('/api/users/me/consent-logs', (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor) {
    return res.status(401).json({ error: 'UNAUTHORIZED' });
  }
  return res.json({
    success: true,
    logs: notificationRouter.getUserConsentLogs(actor.id),
  });
});

// Unauthenticated one-click unsubscribe endpoint for signed email links
notificationFrameworkRouter.post('/api/unsubscribe/:token', async (req: Request, res: Response) => {
  const out = await notificationRouter.processUnsubscribeToken(String(req.params.token || ''), {
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  if (!out.ok) {
    return res.status(out.statusCode || 400).json({ error: out.error });
  }
  return res.json({
    success: true,
    message: 'You have been unsubscribed from optional marketing emails immediately.',
    email_masked: out.emailMasked,
  });
});

// ================= OTP, SIGNED VERIFICATION LINKS & COURIER SELF-SIGNUP BLOCK =================

notificationFrameworkRouter.post('/api/notifications/otp/send', async (req: Request, res: Response) => {
  const { recipient, profileType, purpose, channel, testMode } = req.body || {};
  if (!recipient || !purpose) {
    return res.status(400).json({ error: '"recipient" and "purpose" are required.' });
  }

  const resolvedChannel: NotificationChannelType = (channel || 'sms') as NotificationChannelType;
  const resolvedProfile: NotificationProfileType = (profileType || 'patient') as NotificationProfileType;

  try {
    const { otp } = issueOtpRecord({
      recipient: String(recipient),
      profileType: resolvedProfile,
      purpose: String(purpose),
      channel: resolvedChannel,
    });

    const result = await sendNotification({
      profileType: resolvedProfile,
      event: String(purpose),
      category: 'security',
      channel: resolvedChannel,
      recipient: String(recipient),
      payload: {
        otp,
        staff_name: String(req.body?.staff_name || 'Klinik Staff'),
        first_name: String(req.body?.first_name || 'Patient'),
        expiry_minutes: resolvedProfile === 'global' ? '5' : '15',
      },
      testMode: Boolean(testMode),
    });

    if (result.status === 'RATE_LIMITED') {
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_COOLDOWN',
        error: result.error,
        retryAfterSeconds: result.retryAfterSeconds,
      });
    }

    return res.status(result.ok ? 200 : 502).json({
      success: result.ok,
      status: result.status,
      channel: resolvedChannel,
      error: result.error,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'OTP dispatch error' });
  }
});

notificationFrameworkRouter.post('/api/notifications/otp/verify', (req: Request, res: Response) => {
  const { recipient, profileType, purpose, otp } = req.body || {};
  if (!recipient || !purpose || !otp) {
    return res.status(400).json({ error: '"recipient", "purpose", and "otp" are required.' });
  }
  const check = verifyOtpRecord({
    recipient: String(recipient),
    profileType: (profileType || 'patient') as NotificationProfileType,
    purpose: String(purpose),
    otp: String(otp),
  });
  return res.status(check.valid ? 200 : 400).json({
    success: check.valid,
    code: check.code,
    error: check.reason,
  });
});

notificationFrameworkRouter.post('/api/notifications/verify-link', (req: Request, res: Response) => {
  const { token, purpose } = req.body || {};
  if (!token) {
    return res.status(400).json({ error: 'Verification token is required.' });
  }
  const check = verifySignedToken(String(token), purpose as VerificationTokenPurpose | undefined);
  return res.status(check.valid ? 200 : 400).json({
    success: check.valid,
    code: check.code,
    error: check.reason,
    purpose: check.record?.purpose,
  });
});

// Explicit Courier Public Self-Registration Block (invite-only policy)
notificationFrameworkRouter.post('/api/notifications/courier/self-register', (_req: Request, res: Response) => {
  return res.status(403).json({
    error: 'Invitation & Fleet Clearance Required. Public courier self-registration is disabled; valid courier invitation clearance is required.',
    code: 'COURIER_INVITE_REQUIRED',
  });
});

notificationFrameworkRouter.post('/api/notifications/courier/invite', async (req: Request, res: Response) => {
  const actor = getActor(req);
  if (!actor || !['superadmin', 'admin', 'fleet_admin'].includes(actor.role)) {
    return res.status(403).json({
      error: 'FORBIDDEN: Only authorized administrators can invite couriers.',
    });
  }
  const { email, first_name, fleet_name, rider_code, testMode } = req.body || {};
  if (!email || !first_name || !rider_code) {
    return res.status(400).json({ error: '"email", "first_name", and "rider_code" are required.' });
  }
  const cfg = getNotificationConfig();
  const { token } = issueSignedToken({
    recipient: String(email),
    profileType: 'courier',
    purpose: 'courier_invite',
    metadata: { rider_code: String(rider_code) },
  });
  const inviteUrl = `${cfg.appBaseUrl}/courier/activate?token=${encodeURIComponent(token)}`;
  const dispatch = await sendNotification({
    actorUserId: actor.id,
    role: actor.role,
    profileType: 'courier',
    event: 'rider_invited',
    category: 'security',
    channel: 'email',
    recipient: String(email),
    payload: {
      first_name: String(first_name),
      fleet_name: String(fleet_name || 'AfyaConnect Fleet Dispatch'),
      rider_code: String(rider_code),
      invite_url: inviteUrl,
    },
    testMode: Boolean(testMode),
  });

  return res.status(dispatch.ok ? 201 : 400).json({
    success: dispatch.ok,
    result: dispatch,
  });
});

// ================= SIGNED PROVIDER WEBHOOK ENDPOINTS =================

notificationFrameworkRouter.post('/api/webhooks/notifications/resend', (req: Request, res: Response) => {
  const rawBody = getRawBodyForWebhook(req);
  const sigCheck = verifyResendWebhookSignature(rawBody, req.headers);
  if (!sigCheck.valid) {
    return res.status(401).json({ error: sigCheck.reason || 'Invalid Resend webhook signature.' });
  }
  const evtType = String(req.body?.type || '');
  const emailId = String(req.body?.data?.email_id || req.body?.data?.id || '');
  const mappedStatus =
    evtType === 'email.delivered'
      ? 'DELIVERED'
      : evtType === 'email.bounced' || evtType === 'email.delivery_delayed' || evtType === 'email.complained'
      ? 'FAILED'
      : 'SENT';
  notificationRouter.applyWebhookDeliveryUpdate({
    provider: 'resend',
    providerMessageId: emailId,
    status: mappedStatus,
    errorCode: mappedStatus === 'FAILED' ? evtType.toUpperCase() : undefined,
  });
  return res.json({ received: true });
});

function handleMobileSasaWebhook(req: Request, res: Response) {
  const rawBody = getRawBodyForWebhook(req);
  const sigCheck = verifyMobileSasaWebhookSignature(rawBody, req.headers);
  if (!sigCheck.valid) {
    return res.status(401).json({ error: sigCheck.reason || 'Invalid MobileSasa DLR webhook signature.' });
  }
  const msgId = String(req.body?.messageId || req.body?.message_id || '');
  const rawStatus = String(req.body?.status || '').toUpperCase();
  const mappedStatus =
    rawStatus === 'DELIVERED' || rawStatus === 'DELIVRD'
      ? 'DELIVERED'
      : rawStatus === 'FAILED' || rawStatus === 'UNDELIV' || rawStatus === 'REJECTED'
      ? 'FAILED'
      : 'SENT';
  notificationRouter.applyWebhookDeliveryUpdate({
    provider: 'mobilesasa',
    providerMessageId: msgId,
    status: mappedStatus,
    errorCode: mappedStatus === 'FAILED' ? rawStatus : undefined,
    errorMessage: req.body?.failureReason || req.body?.reason,
  });
  return res.json({ received: true });
}

notificationFrameworkRouter.post('/api/webhooks/notifications/mobilesasa', handleMobileSasaWebhook);
notificationFrameworkRouter.post('/api/webhooks/mobilesasa', handleMobileSasaWebhook);

// Meta WhatsApp verification challenge + signed webhook handler
notificationFrameworkRouter.get('/api/webhooks/notifications/whatsapp', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
  if (mode === 'subscribe' && expected && token === expected) {
    return res.status(200).send(String(challenge || ''));
  }
  return res.status(403).json({ error: 'WhatsApp webhook verification failed.' });
});

notificationFrameworkRouter.post('/api/webhooks/notifications/whatsapp', (req: Request, res: Response) => {
  const rawBody = getRawBodyForWebhook(req);
  const sigCheck = verifyWhatsAppWebhookSignature(rawBody, req.headers);
  if (!sigCheck.valid) {
    return res.status(401).json({ error: sigCheck.reason || 'Invalid WhatsApp webhook signature.' });
  }
  const entries = Array.isArray(req.body?.entry) ? req.body.entry : [];
  for (const entry of entries) {
    for (const change of entry?.changes || []) {
      for (const st of change?.value?.statuses || []) {
        const msgId = String(st?.id || '');
        const s = String(st?.status || '').toLowerCase();
        const mappedStatus =
          s === 'delivered' || s === 'read' ? 'DELIVERED' : s === 'failed' ? 'FAILED' : 'SENT';
        notificationRouter.applyWebhookDeliveryUpdate({
          provider: 'whatsapp',
          providerMessageId: msgId,
          status: mappedStatus,
          errorCode: s === 'failed' ? String(st?.errors?.[0]?.code || 'WA_FAILED') : undefined,
          errorMessage: s === 'failed' ? st?.errors?.[0]?.title || st?.errors?.[0]?.message : undefined,
        });
      }
    }
  }
  return res.json({ received: true });
});
