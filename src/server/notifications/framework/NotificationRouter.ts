import crypto from 'node:crypto';
import type {
  CommunicationPreferencesRecord,
  ConsentAuditRecord,
  DeliveryStatus,
  NotificationChannelType,
  NotificationLogEntry,
  NotificationPriority,
  NotificationQueueJob,
  ProviderHealthSnapshot,
  SendNotificationParams,
  SendNotificationResult,
  TemplateDefinition,
} from './types';
import {
  buildDefaultTemplateDefinitions,
  getNotificationConfig,
  renderEmailTemplate,
  renderSmsTemplate,
  renderWhatsAppTemplate,
} from './templates';
import {
  checkAndConsumeRateLimit,
  issueSignedToken,
  maskRecipient,
  redactSensitiveMetadata,
  validateCourierPayload,
  validateNonClinicalEmailPayload,
  verifySignedToken,
} from './security';
import {
  checkMobileSasaHealth,
  checkResendHealth,
  checkWhatsAppHealth,
  dispatchViaMobileSasa,
  dispatchViaResend,
  dispatchViaWhatsAppCloud,
  type ProviderDispatchResponse,
} from './providers';
import { supabaseRepository } from '../../supabaseRepository';

export interface DeliveryAssignmentWindow {
  delivery_id: string;
  courier_id: string;
  order_id: string;
  facility_id?: string | null;
  status: 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REASSIGNED';
  assigned_at: number;
  expires_at: number;
  accepted_at?: number | null;
  reassigned_at?: number | null;
}

class CentralNotificationRouter {
  private templates = new Map<string, TemplateDefinition>();
  private logs: NotificationLogEntry[] = [];
  private queue: NotificationQueueJob[] = [];
  private deadLetterQueue: NotificationQueueJob[] = [];
  private idempotencyResults = new Map<string, SendNotificationResult>();
  private preferences = new Map<string, CommunicationPreferencesRecord>();
  private consentLogs: ConsentAuditRecord[] = [];
  private deliveryWindows = new Map<string, DeliveryAssignmentWindow>();
  private workerTimer: ReturnType<typeof setInterval> | null = null;
  private isProcessingWorker = false;
  private workerTickHooks: Array<() => Promise<void> | void> = [];
  private lastProviderHealth: Record<'resend' | 'mobilesasa' | 'whatsapp', ProviderHealthSnapshot> | null = null;

  constructor() {
    for (const tpl of buildDefaultTemplateDefinitions()) {
      this.templates.set(`${tpl.channel}:${tpl.event_key}`, tpl);
    }
  }

  public registerWorkerTickHook(hook: () => Promise<void> | void): void {
    if (!this.workerTickHooks.includes(hook)) {
      this.workerTickHooks.push(hook);
    }
  }

  private getPriorityOrder(priority: NotificationPriority): number {
    if (priority === 'CRITICAL') return 0;
    if (priority === 'HIGH') return 1;
    if (priority === 'NORMAL') return 2;
    return 3;
  }

  private async syncLogToSupabase(entry: NotificationLogEntry): Promise<void> {
    if (!supabaseRepository.isConfigured()) return;
    const client = supabaseRepository.getAdminClient();
    if (!client) return;
    try {
      await client.from('notification_logs').upsert(
        {
          id: entry.id,
          facility_id: entry.facility_id || null,
          corporate_id: entry.corporate_id || null,
          user_id: entry.user_id || null,
          profile_type: entry.profile_type,
          event_key: entry.event_key,
          channel: entry.channel,
          category: entry.category,
          provider: entry.provider,
          provider_message_id: entry.provider_message_id || null,
          recipient_masked: entry.recipient_masked,
          status: entry.status,
          priority: entry.priority,
          attempt_count: entry.attempt_count,
          error_code: entry.error_code || null,
          error_message: entry.error_message || null,
          metadata: entry.metadata || {},
          is_test: entry.is_test,
          created_at: entry.created_at,
          updated_at: entry.updated_at,
          delivered_at: entry.delivered_at || null,
        },
        { onConflict: 'id' }
      );
    } catch (err: any) {
      console.warn('[NotificationRouter] Supabase log sync skipped:', err?.message || err);
    }
  }

  private async syncConsentToSupabase(
    pref: CommunicationPreferencesRecord,
    audit?: ConsentAuditRecord
  ): Promise<void> {
    if (!supabaseRepository.isConfigured()) return;
    const client = supabaseRepository.getAdminClient();
    if (!client) return;
    try {
      await client.from('user_communication_preferences').upsert(pref, { onConflict: 'user_id' });
      if (audit) {
        await client.from('consent_logs').insert(audit);
      }
    } catch (err: any) {
      console.warn('[NotificationRouter] Supabase consent sync skipped:', err?.message || err);
    }
  }

  public getTemplate(channel: NotificationChannelType, eventKey: string): TemplateDefinition | undefined {
    return this.templates.get(`${channel}:${eventKey}`);
  }

  public listTemplates(): TemplateDefinition[] {
    return Array.from(this.templates.values());
  }

  public toggleTemplate(
    id: string,
    isActive: boolean
  ): { ok: boolean; template?: TemplateDefinition; error?: string; statusCode?: number } {
    const found = Array.from(this.templates.values()).find((t) => t.id === id);
    if (!found) {
      return { ok: false, error: 'Template not found', statusCode: 404 };
    }
    if (found.is_mandatory && !isActive) {
      return {
        ok: false,
        error: `Mandatory ${found.category} template "${found.event_key}" cannot be disabled.`,
        statusCode: 403,
      };
    }
    found.is_active = isActive;
    found.updated_at = new Date().toISOString();
    this.templates.set(`${found.channel}:${found.event_key}`, found);
    return { ok: true, template: found };
  }

  public upsertTemplate(params: {
    id?: string;
    event_key: string;
    profile_type?: TemplateDefinition['profile_type'];
    channel: NotificationChannelType;
    category?: TemplateDefinition['category'];
    priority?: NotificationPriority;
    name: string;
    description?: string;
    subject_template?: string;
    template_content?: string;
    required_vars?: string[];
    is_active?: boolean;
  }): { ok: boolean; template?: TemplateDefinition; error?: string; statusCode?: number } {
    const cleanKey = String(params.event_key || '').trim();
    if (!cleanKey) {
      return { ok: false, error: 'event_key is required.', statusCode: 400 };
    }
    if (params.channel === 'sms' && params.template_content) {
      const trimmed = params.template_content.trim();
      if (!trimmed.startsWith('AfyaConnect:')) {
        return { ok: false, error: 'SMS template content must begin with "AfyaConnect:".', statusCode: 400 };
      }
      if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(trimmed)) {
        return { ok: false, error: 'Emojis are not allowed in SMS templates.', statusCode: 400 };
      }
    }

    const existing =
      (params.id ? Array.from(this.templates.values()).find((t) => t.id === params.id) : undefined) ||
      this.templates.get(`${params.channel}:${cleanKey}`);
    const now = new Date().toISOString();

    if (existing) {
      existing.name = params.name || existing.name;
      if (params.description !== undefined) existing.description = params.description;
      if (params.subject_template !== undefined) existing.subject_template = params.subject_template;
      if (params.template_content !== undefined) existing.template_content = params.template_content;
      if (params.priority) existing.priority = params.priority;
      if (params.category) existing.category = params.category;
      if (Array.isArray(params.required_vars)) existing.required_vars = params.required_vars;
      if (typeof params.is_active === 'boolean' && (!existing.is_mandatory || params.is_active)) {
        existing.is_active = params.is_active;
      }
      existing.updated_at = now;
      this.templates.set(`${existing.channel}:${existing.event_key}`, existing);
      return { ok: true, template: existing };
    }

    const created: TemplateDefinition = {
      id: params.id || `tpl-${params.channel}-${cleanKey}`,
      event_key: cleanKey,
      profile_type: params.profile_type || 'facility',
      channel: params.channel,
      category: params.category || 'transactional',
      priority: params.priority || 'NORMAL',
      name: params.name,
      description: params.description || `Custom ${params.channel.toUpperCase()} template for ${cleanKey}`,
      subject_template: params.subject_template,
      template_content: params.template_content,
      required_vars: Array.isArray(params.required_vars) ? params.required_vars : [],
      is_mandatory: false,
      is_active: params.is_active !== false,
      is_editable: true,
      updated_at: now,
    };
    this.templates.set(`${created.channel}:${created.event_key}`, created);
    return { ok: true, template: created };
  }

  public getUserPreferences(userId: string): CommunicationPreferencesRecord {
    const existing = this.preferences.get(userId);
    if (existing) return existing;
    const defaults: CommunicationPreferencesRecord = {
      user_id: userId,
      marketing_email: false,
      marketing_sms: false,
      marketing_whatsapp: false,
      research_consent: false,
      updated_at: new Date().toISOString(),
    };
    this.preferences.set(userId, defaults);
    return defaults;
  }

  public async updateUserPreferences(params: {
    userId: string;
    patch: Partial<Pick<CommunicationPreferencesRecord, 'marketing_email' | 'marketing_sms' | 'marketing_whatsapp' | 'research_consent'>>;
    source: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ preferences: CommunicationPreferencesRecord; logs: ConsentAuditRecord[] }> {
    const current = { ...this.getUserPreferences(params.userId) };
    const createdLogs: ConsentAuditRecord[] = [];
    const now = new Date().toISOString();

    const keys: Array<
      ['marketing_email' | 'marketing_sms' | 'marketing_whatsapp' | 'research_consent', string]
    > = [
      ['marketing_email', 'email'],
      ['marketing_sms', 'sms'],
      ['marketing_whatsapp', 'whatsapp'],
      ['research_consent', 'research'],
    ];

    for (const [field, channelName] of keys) {
      if (typeof params.patch[field] === 'boolean' && params.patch[field] !== current[field]) {
        const audit: ConsentAuditRecord = {
          id: crypto.randomUUID(),
          user_id: params.userId,
          channel: channelName,
          consent_type: field,
          previous_value: current[field],
          new_value: Boolean(params.patch[field]),
          source: params.source,
          ip_address: params.ipAddress,
          user_agent: params.userAgent,
          created_at: now,
        };
        current[field] = Boolean(params.patch[field]);
        this.consentLogs.unshift(audit);
        createdLogs.push(audit);
      }
    }

    current.updated_at = now;
    this.preferences.set(params.userId, current);
    await this.syncConsentToSupabase(current, createdLogs[0]);
    for (let i = 1; i < createdLogs.length; i++) {
      await this.syncConsentToSupabase(current, createdLogs[i]);
    }
    return { preferences: current, logs: createdLogs };
  }

  public getUserConsentLogs(userId: string): ConsentAuditRecord[] {
    return this.consentLogs.filter((c) => c.user_id === userId);
  }

  public async processUnsubscribeToken(
    token: string,
    context?: { ipAddress?: string; userAgent?: string }
  ): Promise<{ ok: boolean; error?: string; statusCode?: number; emailMasked?: string }> {
    const check = verifySignedToken(token, 'unsubscribe');
    if (!check.valid || !check.record) {
      return {
        ok: false,
        statusCode: 400,
        error: check.reason || 'Unsubscribe link is invalid or expired.',
      };
    }

    const userId = check.record.user_id || check.record.recipient;
    const channelHint = String(check.record.metadata?.channel || 'email');
    const patch: Partial<CommunicationPreferencesRecord> =
      channelHint === 'sms'
        ? { marketing_sms: false }
        : channelHint === 'whatsapp'
        ? { marketing_whatsapp: false }
        : { marketing_email: false };

    await this.updateUserPreferences({
      userId,
      patch,
      source: 'one_click_unsubscribe_link',
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return {
      ok: true,
      emailMasked: maskRecipient('email', check.record.recipient),
    };
  }

  private checkConsentAllowed(params: SendNotificationParams, resolvedCategory: string): boolean {
    if (resolvedCategory !== 'marketing') {
      return true;
    }
    if (!params.userId) {
      return false;
    }
    const pref = this.getUserPreferences(params.userId);
    if (params.channel === 'email') return pref.marketing_email === true;
    if (params.channel === 'sms') return pref.marketing_sms === true;
    if (params.channel === 'whatsapp') return pref.marketing_whatsapp === true;
    return false;
  }

  public registerDeliveryAssignmentWindow(params: {
    deliveryId: string;
    courierId: string;
    orderId: string;
    facilityId?: string | null;
    nowMs?: number;
  }): DeliveryAssignmentWindow {
    const now = params.nowMs ?? Date.now();
    const record: DeliveryAssignmentWindow = {
      delivery_id: params.deliveryId,
      courier_id: params.courierId,
      order_id: params.orderId,
      facility_id: params.facilityId ?? null,
      status: 'PENDING',
      assigned_at: now,
      expires_at: now + 5 * 60_000,
    };
    this.deliveryWindows.set(params.deliveryId, record);
    return record;
  }

  public acceptDeliveryAssignmentWindow(
    deliveryId: string,
    courierId: string,
    nowMs?: number
  ): { ok: boolean; window?: DeliveryAssignmentWindow; error?: string } {
    const now = nowMs ?? Date.now();
    const win = this.deliveryWindows.get(deliveryId);
    if (!win) {
      return { ok: false, error: 'Delivery assignment window not found.' };
    }
    if (win.courier_id !== courierId) {
      return { ok: false, error: 'Courier ID does not match active assignment.' };
    }
    if (win.status === 'EXPIRED' || win.status === 'REASSIGNED' || now > win.expires_at) {
      win.status = 'EXPIRED';
      this.deliveryWindows.set(deliveryId, win);
      return {
        ok: false,
        error: '5-minute acceptance window has expired. Assignment queued for reassignment.',
      };
    }
    win.status = 'ACCEPTED';
    win.accepted_at = now;
    this.deliveryWindows.set(deliveryId, win);
    return { ok: true, window: win };
  }

  public sweepExpiredDeliveryWindows(nowMs?: number): DeliveryAssignmentWindow[] {
    const now = nowMs ?? Date.now();
    const expired: DeliveryAssignmentWindow[] = [];
    for (const [id, win] of this.deliveryWindows.entries()) {
      if (win.status === 'PENDING' && now > win.expires_at) {
        win.status = 'REASSIGNED';
        win.reassigned_at = now;
        this.deliveryWindows.set(id, win);
        expired.push(win);
      }
    }
    return expired;
  }

  public async previewRenderedNotification(params: {
    event: string;
    channel: NotificationChannelType;
    payload: Record<string, unknown>;
  }): Promise<{
    ok: boolean;
    rendered?: unknown;
    error?: string;
  }> {
    try {
      if (params.channel === 'email') {
        return {
          ok: true,
          rendered: renderEmailTemplate(params.event, params.payload),
        };
      }
      if (params.channel === 'sms') {
        const tpl = this.getTemplate('sms', params.event);
        return {
          ok: true,
          rendered: renderSmsTemplate(params.event, params.payload, tpl?.template_content),
        };
      }
      if (params.channel === 'whatsapp') {
        return {
          ok: true,
          rendered: renderWhatsAppTemplate(params.event, params.payload),
        };
      }
      return { ok: false, error: `Unsupported preview channel "${params.channel}"` };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Template preview render error' };
    }
  }

  /**
   * Central notification entry point enforcing all 13 routing, security, consent,
   * privacy, rate-limit, idempotency, queue, and safe-fallback rules.
   */
  public async sendNotification(params: SendNotificationParams): Promise<SendNotificationResult> {
    const nowIso = new Date().toISOString();

    // 1. Idempotency deduplication
    if (params.idempotencyKey && this.idempotencyResults.has(params.idempotencyKey)) {
      return this.idempotencyResults.get(params.idempotencyKey)!;
    }

    // 2. Account status check (suspended / deactivated blocks marketing & non-essential)
    const template = this.getTemplate(params.channel, params.event);
    const resolvedCategory = params.category || template?.category || 'transactional';
    const resolvedPriority: NotificationPriority = params.priority || template?.priority || 'NORMAL';

    if (
      params.accountStatus &&
      ['suspended', 'deactivated', 'deleted'].includes(params.accountStatus.toLowerCase()) &&
      resolvedCategory !== 'security'
    ) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'BLOCKED',
        provider: 'security_guard',
        errorCode: 'ACCOUNT_STATUS_BLOCKED',
        errorMessage: `Notification blocked because recipient account is ${params.accountStatus}.`,
      });
    }

    // 3. Tenant facility isolation guard for facility-scoped events
    if (
      params.profileType === 'facility' &&
      params.role &&
      params.role !== 'superadmin' &&
      params.payload?.target_facility_id &&
      params.facilityId &&
      String(params.payload.target_facility_id) !== String(params.facilityId)
    ) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'BLOCKED',
        provider: 'tenant_guard',
        errorCode: 'TENANT_ISOLATION_VIOLATION',
        errorMessage: 'Cross-facility notification dispatch blocked by tenant isolation.',
      });
    }

    // 4. Template active check (mandatory templates are always active)
    if (template && !template.is_active && !template.is_mandatory) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'BLOCKED',
        provider: 'template_manager',
        errorCode: 'TEMPLATE_DISABLED',
        errorMessage: `Template "${params.event}" is currently disabled.`,
      });
    }

    // 5. Consent check for optional/marketing communications (default strictly FALSE)
    if (!this.checkConsentAllowed(params, resolvedCategory)) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'SKIPPED_CONSENT',
        provider: 'consent_guard',
        errorCode: 'MARKETING_CONSENT_REQUIRED',
        errorMessage: `Recipient has not opted in to ${params.channel} marketing notifications.`,
      });
    }

    // 6. WhatsApp channel opt-in check
    if (params.channel === 'whatsapp' && params.whatsappOptedIn === false) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'SKIPPED_CONSENT',
        provider: 'whatsapp_optin_guard',
        errorCode: 'WHATSAPP_NOT_OPTED_IN',
        errorMessage: 'WhatsApp dispatch skipped: user has not opted in to WhatsApp updates.',
      });
    }

    // 7. Strict Courier Privacy & Clinical PHI checks
    if (params.profileType === 'courier' || params.role === 'courier') {
      const privacyCheck = validateCourierPayload(params.event, params.payload || {});
      if (!privacyCheck.allowed) {
        return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
          status: 'BLOCKED',
          provider: 'courier_privacy_guard',
          errorCode: 'COURIER_PHI_VIOLATION',
          errorMessage: privacyCheck.reason || 'Courier privacy policy blocked dispatch.',
        });
      }
    }

    const emailPhiCheck = validateNonClinicalEmailPayload(params.event, params.payload || {});
    if (!emailPhiCheck.allowed) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'BLOCKED',
        provider: 'phi_email_guard',
        errorCode: 'EMAIL_PHI_VIOLATION',
        errorMessage: emailPhiCheck.reason || 'Clinical PHI blocked from email notification.',
      });
    }

    // 8. Rate-limit check for security/OTP/verification/invite events
    if (!params.skipRateLimit && !params.testMode && resolvedCategory === 'security') {
      const rateCheck = checkAndConsumeRateLimit({
        recipient: params.recipient,
        profileType: params.profileType,
        eventKey: params.event,
      });
      if (!rateCheck.allowed) {
        return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
          status: 'RATE_LIMITED',
          provider: 'security_shield',
          errorCode: 'RATE_LIMIT_COOLDOWN',
          errorMessage: rateCheck.message || 'Security Shield Active',
          retryAfterSeconds: rateCheck.retryAfterSeconds,
        });
      }
    }

    // 9. Async Queue mode if requested (for non-immediate worker processing)
    if (params.queueMode === 'async') {
      const job: NotificationQueueJob = {
        id: crypto.randomUUID(),
        idempotency_key: params.idempotencyKey || null,
        priority: resolvedPriority,
        status: 'PENDING',
        attempts: 0,
        max_attempts: 3,
        next_attempt_at: Date.now(),
        params: { ...params, queueMode: 'immediate' },
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.queue.push(job);
      this.queue.sort((a, b) => this.getPriorityOrder(a.priority) - this.getPriorityOrder(b.priority));
      return {
        ok: true,
        jobId: job.id,
        status: 'QUEUED',
        channel: params.channel,
        event: params.event,
      };
    }

    // 10. Render template + dispatch to real provider (or safe testMode simulation)
    const dispatchOutcome = await this.executeRenderAndDispatch(params, resolvedCategory);
    const logId = crypto.randomUUID();
    const status: DeliveryStatus = dispatchOutcome.ok
      ? params.testMode
        ? 'SIMULATED_TEST'
        : dispatchOutcome.status === 'DELIVERED'
        ? 'DELIVERED'
        : 'SENT'
      : 'FAILED';

    const deliveryStatus = params.testMode
      ? 'SIMULATED_TEST'
      : dispatchOutcome.deliveryStatus || (dispatchOutcome.ok ? 'SENT' : 'FAILED');
    const costKes = params.testMode ? 0 : Number(dispatchOutcome.costKes || 0);

    const logEntry: NotificationLogEntry = {
      id: logId,
      facility_id: params.facilityId ?? null,
      corporate_id: params.corporateId ?? null,
      user_id: params.userId ?? null,
      profile_type: params.profileType,
      event_key: params.event,
      channel: params.channel,
      category: resolvedCategory,
      provider: dispatchOutcome.provider,
      provider_message_id: dispatchOutcome.providerMessageId || null,
      recipient_masked: maskRecipient(params.channel, params.recipient),
      status,
      delivery_status: deliveryStatus,
      priority: resolvedPriority,
      attempt_count: params.attemptNumber ?? 1,
      cost_kes: costKes,
      notification_id: params.notificationId ?? null,
      error_code: dispatchOutcome.errorCode || null,
      error_message: dispatchOutcome.errorMessage || null,
      metadata: redactSensitiveMetadata(params.payload || {}),
      is_test: Boolean(params.testMode),
      created_at: nowIso,
      updated_at: nowIso,
      delivered_at: status === 'DELIVERED' ? nowIso : null,
    };

    this.logs.unshift(logEntry);
    await this.syncLogToSupabase(logEntry);

    let queuedJobId: string | undefined;
    // Automatically enqueue exponential backoff retry if operational dispatch failed and queueRetryOnFailure is enabled
    if (
      !dispatchOutcome.ok &&
      params.queueRetryOnFailure &&
      !params.testMode &&
      (params.attemptNumber ?? 1) === 1
    ) {
      const retryJob: NotificationQueueJob = {
        id: crypto.randomUUID(),
        idempotency_key: params.idempotencyKey ? `${params.idempotencyKey}:retry` : null,
        priority: resolvedPriority,
        status: 'FAILED',
        attempts: 1,
        max_attempts: 3,
        next_attempt_at: Date.now() + 20_000,
        params: { ...params, queueMode: 'immediate', queueRetryOnFailure: false, idempotencyKey: undefined },
        last_error: dispatchOutcome.errorMessage || dispatchOutcome.errorCode || 'Dispatch failed',
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.queue.push(retryJob);
      queuedJobId = retryJob.id;
    }

    let result: SendNotificationResult = {
      ok: dispatchOutcome.ok,
      id: logId,
      jobId: queuedJobId,
      status,
      deliveryStatus,
      provider: dispatchOutcome.provider,
      providerMessageId: dispatchOutcome.providerMessageId,
      costKes,
      channel: params.channel,
      event: params.event,
      error: dispatchOutcome.errorMessage,
      code: dispatchOutcome.errorCode,
      simulated: Boolean(params.testMode),
    };

    // 11. Safe fallback rule:
    // NEVER send SMS/email duplicate fallback if primary delivery outcome is TIMEOUT_UNKNOWN!
    if (
      !dispatchOutcome.ok &&
      params.fallbackChannel &&
      params.fallbackChannel !== params.channel &&
      dispatchOutcome.deliveryOutcome === 'CONFIRMED_FAILED' &&
      !params.testMode
    ) {
      const fallbackRecipient =
        String(params.payload?.fallback_recipient || params.recipient || '').trim();
      const fbEvent =
        params.fallbackChannel === 'sms' && params.event === 'patient_prescription_ready'
          ? 'prescription_approved'
          : params.event;
      if (fallbackRecipient && this.getTemplate(params.fallbackChannel, fbEvent)) {
        const fbRes = await this.sendNotification({
          ...params,
          idempotencyKey: params.idempotencyKey ? `${params.idempotencyKey}:fb:${params.fallbackChannel}` : undefined,
          channel: params.fallbackChannel,
          event: fbEvent,
          recipient: fallbackRecipient,
          fallbackChannel: null,
          skipRateLimit: true,
        });
        result.fallbackAttempted = true;
        result.fallbackResult = fbRes;
      }
    }

    if (params.idempotencyKey) {
      this.idempotencyResults.set(params.idempotencyKey, result);
    }

    return result;
  }

  private async executeRenderAndDispatch(
    params: SendNotificationParams,
    resolvedCategory: string
  ): Promise<ProviderDispatchResponse> {
    const cfg = getNotificationConfig();

    try {
      if (params.channel === 'email') {
        let unsubscribeUrl: string | undefined;
        if (resolvedCategory === 'marketing') {
          const issued = issueSignedToken({
            userId: params.userId,
            facilityId: params.facilityId,
            recipient: params.recipient,
            profileType: params.profileType,
            purpose: 'unsubscribe',
            metadata: { channel: 'email' },
          });
          unsubscribeUrl = `${cfg.appBaseUrl}/unsubscribe/${issued.token}`;
        }
        const rendered = renderEmailTemplate(params.event, params.payload || {}, { unsubscribeUrl });
        if (params.testMode) {
          return {
            ok: true,
            provider: 'resend',
            status: 'SENT',
            deliveryOutcome: 'CONFIRMED_SENT',
            providerMessageId: `TEST-SIM-EMAIL-${Date.now()}`,
          };
        }
        return await dispatchViaResend(params.recipient, rendered, [
          { name: 'profile', value: params.profileType },
          { name: 'event', value: params.event },
        ]);
      }

      if (params.channel === 'sms') {
        const tpl = this.getTemplate('sms', params.event);
        const rendered = renderSmsTemplate(params.event, params.payload || {}, tpl?.template_content);
        if (params.testMode) {
          return {
            ok: true,
            provider: 'mobilesasa',
            status: 'SENT',
            deliveryStatus: 'SENT',
            costKes: 0,
            deliveryOutcome: 'CONFIRMED_SENT',
            providerMessageId: `TEST-SIM-SMS-${Date.now()}`,
          };
        }
        return await dispatchViaMobileSasa(params.recipient, rendered);
      }

      if (params.channel === 'whatsapp') {
        const rendered = renderWhatsAppTemplate(params.event, params.payload || {});
        if (params.testMode) {
          return {
            ok: true,
            provider: 'whatsapp',
            status: 'SENT',
            deliveryOutcome: 'CONFIRMED_SENT',
            providerMessageId: `TEST-SIM-WA-${Date.now()}`,
          };
        }
        return await dispatchViaWhatsAppCloud(params.recipient, rendered);
      }

      return {
        ok: false,
        provider: 'resend',
        status: 'FAILED',
        deliveryOutcome: 'CONFIRMED_FAILED',
        errorCode: 'UNSUPPORTED_CHANNEL',
        errorMessage: `Channel "${params.channel}" not supported.`,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider:
          params.channel === 'sms'
            ? 'mobilesasa'
            : params.channel === 'whatsapp'
            ? 'whatsapp'
            : 'resend',
        status: 'FAILED',
        deliveryOutcome: 'CONFIRMED_FAILED',
        errorCode: 'TEMPLATE_RENDER_ERROR',
        errorMessage: err?.message || 'Failed to render notification template.',
      };
    }
  }

  private async recordTerminalLog(
    params: SendNotificationParams,
    category: SendNotificationParams['category'] & string,
    priority: NotificationPriority,
    meta: {
      status: DeliveryStatus;
      provider: string;
      errorCode: string;
      errorMessage: string;
      retryAfterSeconds?: number;
    }
  ): Promise<SendNotificationResult> {
    const nowIso = new Date().toISOString();
    const id = crypto.randomUUID();
    const entry: NotificationLogEntry = {
      id,
      facility_id: params.facilityId ?? null,
      corporate_id: params.corporateId ?? null,
      user_id: params.userId ?? null,
      profile_type: params.profileType,
      event_key: params.event,
      channel: params.channel,
      category: category as any,
      provider: meta.provider,
      recipient_masked: maskRecipient(params.channel, params.recipient),
      status: meta.status,
      priority,
      attempt_count: 1,
      error_code: meta.errorCode,
      error_message: meta.errorMessage,
      metadata: redactSensitiveMetadata(params.payload || {}),
      is_test: Boolean(params.testMode),
      created_at: nowIso,
      updated_at: nowIso,
    };
    this.logs.unshift(entry);
    await this.syncLogToSupabase(entry);

    return {
      ok: false,
      id,
      status: meta.status,
      provider: meta.provider,
      channel: params.channel,
      event: params.event,
      error: meta.errorMessage,
      code: meta.errorCode,
      retryAfterSeconds: meta.retryAfterSeconds,
    };
  }

  public async processQueueTick(workerId = 'worker-main'): Promise<number> {
    if (this.isProcessingWorker) return 0;
    this.isProcessingWorker = true;
    let processed = 0;

    try {
      const now = Date.now();
      this.sweepExpiredDeliveryWindows(now);

      const candidates = this.queue
        .filter((j) => (j.status === 'PENDING' || j.status === 'FAILED') && j.next_attempt_at <= now)
        .sort((a, b) => this.getPriorityOrder(a.priority) - this.getPriorityOrder(b.priority));

      for (const job of candidates.slice(0, 10)) {
        // Atomic job claim
        if (job.locked_at && now - job.locked_at < 30_000) continue;
        job.locked_at = now;
        job.locked_by = workerId;
        job.status = 'PROCESSING';
        job.attempts += 1;

        const res = await this.sendNotification({
          ...job.params,
          attemptNumber: job.attempts,
          queueRetryOnFailure: false,
        });
        processed += 1;

        if (res.ok) {
          job.status = 'COMPLETED';
          job.locked_at = null;
          job.updated_at = new Date().toISOString();
        } else {
          job.last_error = res.error || res.code || 'Unknown error';
          job.locked_at = null;
          job.updated_at = new Date().toISOString();
          if (job.attempts >= job.max_attempts) {
            job.status = 'DEAD_LETTER';
            this.deadLetterQueue.unshift({ ...job });
            // Mark last log entry as DEAD_LETTER
            const matchedLog = res.id ? this.logs.find((l) => l.id === res.id) : undefined;
            if (matchedLog) {
              matchedLog.status = 'DEAD_LETTER';
              matchedLog.delivery_status = 'DEAD_LETTER';
              matchedLog.updated_at = job.updated_at;
            }
          } else {
            job.status = 'FAILED';
            // Exponential backoff: 20s, 80s, 320s
            const backoffMs = Math.pow(4, job.attempts) * 5_000;
            job.next_attempt_at = Date.now() + backoffMs;
          }
        }
      }

      for (const hook of this.workerTickHooks) {
        try {
          await hook();
        } catch (err) {
          console.error('[NotificationWorker] Tick hook error:', err);
        }
      }
    } finally {
      this.isProcessingWorker = false;
    }

    return processed;
  }

  public startWorker(intervalMs = 15_000): void {
    if (this.workerTimer) return;
    this.workerTimer = setInterval(() => {
      this.processQueueTick().catch((err) => {
        console.error('[NotificationWorker] Tick error:', err);
      });
    }, intervalMs);
    this.workerTimer.unref();
  }

  public stopWorker(): void {
    if (this.workerTimer) {
      clearInterval(this.workerTimer);
      this.workerTimer = null;
    }
  }

  public applyWebhookDeliveryUpdate(params: {
    provider: 'resend' | 'mobilesasa' | 'whatsapp';
    providerMessageId?: string;
    status: 'DELIVERED' | 'FAILED' | 'SENT';
    errorCode?: string;
    errorMessage?: string;
  }): boolean {
    if (!params.providerMessageId) return false;
    const match = this.logs.find(
      (l) => l.provider === params.provider && l.provider_message_id === params.providerMessageId
    );
    if (!match) return false;
    match.status = params.status;
    match.delivery_status = params.status;
    match.updated_at = new Date().toISOString();
    if (params.status === 'DELIVERED') {
      match.delivered_at = match.updated_at;
    }
    if (params.errorCode) match.error_code = params.errorCode;
    if (params.errorMessage) match.error_message = params.errorMessage;
    void this.syncLogToSupabase(match);
    return true;
  }

  public async retryLogEntry(logId: string): Promise<SendNotificationResult> {
    const entry = this.logs.find((l) => l.id === logId);
    if (!entry) {
      return {
        ok: false,
        status: 'FAILED',
        channel: 'email',
        event: 'unknown',
        error: 'Notification log entry not found.',
        code: 'LOG_NOT_FOUND',
      };
    }
    entry.attempt_count += 1;
    entry.updated_at = new Date().toISOString();
    return {
      ok: false,
      id: entry.id,
      status: 'FAILED',
      channel: entry.channel,
      event: entry.event_key,
      error:
        'Manual retry cannot replay sensitive recipient addresses because raw PII recipients are not stored in redacted logs; trigger a fresh dispatch from the operational workflow.',
      code: 'RETRY_REQUIRES_SOURCE_TRIGGER',
    };
  }

  public getLogs(filters?: {
    channel?: string;
    status?: string;
    profile_type?: string;
    event_key?: string;
    search?: string;
    period?: 'today' | '7d' | '30d' | 'all';
    facility_id?: string;
  }): NotificationLogEntry[] {
    let items = [...this.logs];

    if (filters?.period && filters.period !== 'all') {
      const now = Date.now();
      const cutoff =
        filters.period === 'today'
          ? now - 24 * 60 * 60_000
          : filters.period === '7d'
          ? now - 7 * 24 * 60 * 60_000
          : now - 30 * 24 * 60 * 60_000;
      items = items.filter((i) => new Date(i.created_at).getTime() >= cutoff);
    }
    if (filters?.channel && filters.channel !== 'all') {
      items = items.filter((i) => i.channel === filters.channel);
    }
    if (filters?.status && filters.status !== 'all') {
      items = items.filter((i) => i.status === filters.status);
    }
    if (filters?.profile_type && filters.profile_type !== 'all') {
      items = items.filter((i) => i.profile_type === filters.profile_type);
    }
    if (filters?.event_key && filters.event_key !== 'all') {
      items = items.filter((i) => i.event_key === filters.event_key);
    }
    if (filters?.facility_id) {
      items = items.filter((i) => i.facility_id === filters.facility_id);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      items = items.filter(
        (i) =>
          i.event_key.toLowerCase().includes(q) ||
          i.recipient_masked.toLowerCase().includes(q) ||
          (i.error_message || '').toLowerCase().includes(q) ||
          (i.provider_message_id || '').toLowerCase().includes(q)
      );
    }
    return items;
  }

  public getMetrics(period: 'today' | '7d' | '30d' | 'all' = 'all'): {
    total_sent: number;
    delivered: number;
    failed: number;
    blocked_or_rate_limited: number;
    delivery_rate_pct: number;
    queued_count: number;
    dead_letter_count: number;
    sms_sent: number;
    sms_delivered: number;
    sms_failed: number;
    sms_success_rate_pct: number;
    sms_expenditure_kes: number;
    by_channel: Record<string, { sent: number; delivered: number; failed: number; cost_kes?: number }>;
  } {
    const items = this.getLogs({ period });
    let totalSent = 0;
    let delivered = 0;
    let failed = 0;
    let blockedOrRateLimited = 0;
    let smsExpenditureKes = 0;
    const byChannel: Record<string, { sent: number; delivered: number; failed: number; cost_kes: number }> = {
      email: { sent: 0, delivered: 0, failed: 0, cost_kes: 0 },
      sms: { sent: 0, delivered: 0, failed: 0, cost_kes: 0 },
      whatsapp: { sent: 0, delivered: 0, failed: 0, cost_kes: 0 },
    };

    for (const l of items) {
      const bucket = byChannel[l.channel] || (byChannel[l.channel] = { sent: 0, delivered: 0, failed: 0, cost_kes: 0 });
      if (l.status === 'SENT' || l.status === 'DELIVERED' || l.status === 'SIMULATED_TEST') {
        totalSent += 1;
        bucket.sent += 1;
      }
      if (l.status === 'DELIVERED' || l.status === 'SENT') {
        delivered += 1;
        bucket.delivered += 1;
      }
      if (l.status === 'FAILED' || l.status === 'DEAD_LETTER') {
        failed += 1;
        bucket.failed += 1;
      }
      if (l.status === 'BLOCKED' || l.status === 'RATE_LIMITED') {
        blockedOrRateLimited += 1;
      }
      const c = Number(l.cost_kes || 0);
      if (c > 0 && !l.is_test) {
        bucket.cost_kes = Math.round((bucket.cost_kes + c) * 100) / 100;
        if (l.channel === 'sms') {
          smsExpenditureKes = Math.round((smsExpenditureKes + c) * 100) / 100;
        }
      }
    }

    const totalAttempted = totalSent + failed;
    const deliveryRatePct = totalAttempted > 0 ? Math.round((delivered / totalAttempted) * 1000) / 10 : 0;
    const smsBucket = byChannel.sms;
    const smsAttempted = smsBucket.sent + smsBucket.failed;
    const smsSuccessRatePct = smsAttempted > 0 ? Math.round((smsBucket.delivered / smsAttempted) * 1000) / 10 : 0;

    return {
      total_sent: totalSent,
      delivered,
      failed,
      blocked_or_rate_limited: blockedOrRateLimited,
      delivery_rate_pct: deliveryRatePct,
      queued_count: this.queue.filter((q) => q.status === 'PENDING' || q.status === 'FAILED').length,
      dead_letter_count: this.deadLetterQueue.length,
      sms_sent: smsBucket.sent,
      sms_delivered: smsBucket.delivered,
      sms_failed: smsBucket.failed,
      sms_success_rate_pct: smsSuccessRatePct,
      sms_expenditure_kes: smsExpenditureKes,
      by_channel: byChannel,
    };
  }

  public getQueueJobsSnapshot(): NotificationQueueJob[] {
    return [...this.queue];
  }

  public async getProviderHealth(activeVerify = false): Promise<ProviderHealthSnapshot[]> {
    const [resend, mobilesasa, whatsapp] = await Promise.all([
      checkResendHealth(activeVerify),
      checkMobileSasaHealth(activeVerify),
      checkWhatsAppHealth(activeVerify),
    ]);
    this.lastProviderHealth = { resend, mobilesasa, whatsapp };
    return [resend, mobilesasa, whatsapp];
  }

  public getCachedProviderHealth(): ProviderHealthSnapshot[] | null {
    return this.lastProviderHealth ? Object.values(this.lastProviderHealth) : null;
  }

  public getDeadLetterJobs(): NotificationQueueJob[] {
    return [...this.deadLetterQueue];
  }

  public resetStateForTests(): void {
    this.logs = [];
    this.queue = [];
    this.deadLetterQueue = [];
    this.idempotencyResults.clear();
    this.preferences.clear();
    this.consentLogs = [];
    this.deliveryWindows.clear();
    for (const tpl of buildDefaultTemplateDefinitions()) {
      this.templates.set(`${tpl.channel}:${tpl.event_key}`, tpl);
    }
  }
}

export const notificationRouter = new CentralNotificationRouter();

export async function sendNotification(params: SendNotificationParams): Promise<SendNotificationResult> {
  return notificationRouter.sendNotification(params);
}
