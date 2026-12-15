import crypto from 'node:crypto';
import type {
  CommunicationPreferencesRecord,
  ConsentAuditRecord,
  DeliveryStatus,
  EmailDeliveryStatus,
  EmailNotificationRecord,
  EmailNotificationSettingsRecord,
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
  dispatchViaTruehostSmtp,
  dispatchViaWhatsAppCloud,
  getCentralEmailIdentity,
  getTruehostSmtpConfig,
  stripHeaderInjection,
  verifyTruehostSmtpConnection,
  type ProviderDispatchResponse,
} from './providers';
import type { SmtpVerificationDetail } from './emailSmtpService';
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
  private emailNotifications: EmailNotificationRecord[] = [];
  private emailRetryPayloads = new Map<string, SendNotificationParams>();
  private emailSettings: EmailNotificationSettingsRecord = {
    scope_key: 'platform_default',
    facility_id: null,
    critical_auth_security_locked: true,
    transactional_facility_enabled: true,
    transactional_practitioner_enabled: true,
    transactional_pharmacy_enabled: true,
    transactional_patient_enabled: true,
    appointment_reminders_enabled: true,
    billing_notices_enabled: true,
    platform_announcements_enabled: true,
    marketing_campaigns_enabled: false,
    ops_alert_recipients: [
      stripHeaderInjection(process.env.SUPERADMIN_ALERT_EMAIL || 'support@klinik.co.ke') || 'support@klinik.co.ke',
    ],
    announcement_audience_roles: ['admin', 'centre_admin', 'centre_owner', 'clinical_director'],
    retention_days: Math.max(30, Number(process.env.EMAIL_RETENTION_DAYS || 365) || 365),
    updated_at: new Date().toISOString(),
  };
  private queue: NotificationQueueJob[] = [];
  private deadLetterQueue: NotificationQueueJob[] = [];
  private idempotencyResults = new Map<string, SendNotificationResult>();
  private preferences = new Map<string, CommunicationPreferencesRecord>();
  private consentLogs: ConsentAuditRecord[] = [];
  private deliveryWindows = new Map<string, DeliveryAssignmentWindow>();
  private workerTimer: ReturnType<typeof setInterval> | null = null;
  private isProcessingWorker = false;
  private workerTickHooks: Array<() => Promise<void> | void> = [];
  private lastProviderHealth: Record<'truehost_smtp' | 'resend' | 'mobilesasa' | 'whatsapp', ProviderHealthSnapshot> | null = null;
  private lastSmtpVerification: SmtpVerificationDetail | null = null;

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

  private async syncEmailRecordToSupabase(entry: EmailNotificationRecord): Promise<void> {
    if (!supabaseRepository.isConfigured()) return;
    const client = supabaseRepository.getAdminClient();
    if (!client) return;
    try {
      await client.from('email_notifications').upsert(
        {
          id: entry.id,
          event_type: entry.event_type,
          recipient_email: entry.recipient_email,
          recipient_user_id: entry.recipient_user_id || null,
          facility_id: entry.facility_id || null,
          subject: entry.subject,
          template_name: entry.template_name,
          provider: entry.provider,
          status: entry.status,
          provider_message_id: entry.provider_message_id || null,
          attempt_count: entry.attempt_count,
          queued_at: entry.queued_at,
          sent_at: entry.sent_at || null,
          failed_at: entry.failed_at || null,
          last_error_code: entry.last_error_code || null,
          last_error_message: entry.last_error_message || null,
          idempotency_key: entry.idempotency_key || null,
          metadata: entry.metadata || {},
          created_at: entry.created_at,
          updated_at: entry.updated_at,
        },
        { onConflict: 'id' }
      );
    } catch (err: any) {
      console.warn('[NotificationRouter] Supabase email_notifications sync skipped:', err?.message || err);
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
      if (params.channel === 'email') {
        const previewSubject = this.safeResolveSubject(params.event, params.payload || {});
        const queuedEmail: EmailNotificationRecord = {
          id: job.id,
          event_type: params.event,
          recipient_email: stripHeaderInjection(params.recipient),
          recipient_masked: maskRecipient('email', params.recipient),
          recipient_user_id: params.userId ?? null,
          facility_id: params.facilityId ?? null,
          subject: previewSubject,
          template_name: template?.name || params.event,
          provider: getTruehostSmtpConfig().emailProvider,
          status: 'Queued',
          attempt_count: 0,
          queued_at: nowIso,
          idempotency_key: params.idempotencyKey ?? null,
          is_test: Boolean(params.testMode),
          metadata: redactSensitiveMetadata(params.payload || {}),
          created_at: nowIso,
          updated_at: nowIso,
        };
        this.emailNotifications.unshift(queuedEmail);
        this.emailRetryPayloads.set(job.id, { ...params, queueMode: 'immediate' });
        void this.syncEmailRecordToSupabase(queuedEmail);
      }
      return {
        ok: true,
        jobId: job.id,
        status: 'QUEUED',
        channel: params.channel,
        event: params.event,
      };
    }

    // Check non-critical email category toggles (critical auth/security alerts are ALWAYS locked ON)
    if (
      params.channel === 'email' &&
      !params.testMode &&
      resolvedCategory !== 'security' &&
      !this.isEmailCategoryEnabled(params.event, params.profileType)
    ) {
      return this.recordTerminalLog(params, resolvedCategory, resolvedPriority, {
        status: 'BLOCKED',
        provider: 'email_policy_guard',
        errorCode: 'EMAIL_CATEGORY_DISABLED',
        errorMessage: `Non-critical email category for "${params.event}" is currently disabled in notification settings.`,
      });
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

    const shouldQueueRetry =
      !dispatchOutcome.ok &&
      !dispatchOutcome.permanentFailure &&
      params.queueRetryOnFailure &&
      !params.testMode &&
      (params.attemptNumber ?? 1) === 1;

    let queuedJobId: string | undefined;
    // Automatically enqueue exponential backoff retry for transient failures only
    if (shouldQueueRetry) {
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

    if (params.channel === 'email') {
      const emailStatus: EmailDeliveryStatus = dispatchOutcome.ok
        ? 'Sent'
        : dispatchOutcome.permanentFailure
        ? 'Permanently Failed'
        : shouldQueueRetry
        ? 'Retrying'
        : 'Failed';
      const emailRec: EmailNotificationRecord = {
        id: logId,
        event_type: params.event,
        recipient_email: stripHeaderInjection(params.recipient),
        recipient_masked: maskRecipient('email', params.recipient),
        recipient_user_id: params.userId ?? null,
        facility_id: params.facilityId ?? null,
        subject: this.safeResolveSubject(params.event, params.payload || {}),
        template_name: template?.name || params.event,
        provider: dispatchOutcome.provider,
        status: emailStatus,
        provider_message_id: dispatchOutcome.providerMessageId || null,
        attempt_count: params.attemptNumber ?? 1,
        queued_at: nowIso,
        sent_at: dispatchOutcome.ok ? nowIso : null,
        failed_at: dispatchOutcome.ok ? null : nowIso,
        last_error_code: dispatchOutcome.errorCode || null,
        last_error_message: dispatchOutcome.errorMessage || null,
        idempotency_key: params.idempotencyKey ?? null,
        is_test: Boolean(params.testMode),
        metadata: {
          ...redactSensitiveMetadata(params.payload || {}),
          email_record_id: logId,
          permanent_failure: Boolean(dispatchOutcome.permanentFailure),
        },
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.emailNotifications.unshift(emailRec);
      if (!dispatchOutcome.ok && !dispatchOutcome.permanentFailure) {
        this.emailRetryPayloads.set(logId, {
          ...params,
          queueMode: 'immediate',
          queueRetryOnFailure: false,
          idempotencyKey: undefined,
        });
      }
      void this.syncEmailRecordToSupabase(emailRec);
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
        const smtpCfg = getTruehostSmtpConfig();
        if (params.testMode) {
          return {
            ok: true,
            provider: smtpCfg.emailProvider,
            status: 'SENT',
            deliveryOutcome: 'CONFIRMED_SENT',
            providerMessageId: `TEST-SIM-EMAIL-${Date.now()}`,
          };
        }
        if (smtpCfg.emailProvider === 'resend') {
          return await dispatchViaResend(params.recipient, rendered, [
            { name: 'profile', value: params.profileType },
            { name: 'event', value: params.event },
          ]);
        }
        return await dispatchViaTruehostSmtp(params.recipient, rendered, {
          eventKey: params.event,
          facilityId: params.facilityId,
          idempotencyKey: params.idempotencyKey,
        });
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
    const emailRec = this.emailNotifications.find((e) => e.id === logId);
    if (emailRec) {
      return this.retryEmailNotification(logId);
    }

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

  public async retryEmailNotification(emailId: string): Promise<SendNotificationResult> {
    const rec = this.emailNotifications.find((e) => e.id === emailId);
    if (!rec) {
      return {
        ok: false,
        status: 'FAILED',
        channel: 'email',
        event: 'unknown',
        error: 'Email notification record not found.',
        code: 'EMAIL_LOG_NOT_FOUND',
      };
    }
    if (rec.status === 'Permanently Failed') {
      return {
        ok: false,
        id: rec.id,
        status: 'FAILED',
        channel: 'email',
        event: rec.event_type,
        error: 'Permanently failed email cannot be retried (invalid recipient or 5xx SMTP rejection).',
        code: 'PERMANENT_FAILURE_NO_RETRY',
      };
    }
    const storedParams = this.emailRetryPayloads.get(emailId);
    if (!storedParams) {
      return {
        ok: false,
        id: rec.id,
        status: 'FAILED',
        channel: 'email',
        event: rec.event_type,
        error:
          'Original email payload is no longer buffered in memory for retry; trigger a fresh event or send a test notification.',
        code: 'RETRY_PAYLOAD_EXPIRED',
      };
    }

    rec.status = 'Processing';
    rec.attempt_count += 1;
    rec.updated_at = new Date().toISOString();
    void this.syncEmailRecordToSupabase(rec);

    const result = await this.sendNotification({
      ...storedParams,
      attemptNumber: rec.attempt_count,
      queueMode: 'immediate',
      queueRetryOnFailure: false,
      skipRateLimit: true,
    });

    const nowIso = new Date().toISOString();
    if (result.ok) {
      rec.status = 'Sent';
      rec.sent_at = nowIso;
      rec.provider_message_id = result.providerMessageId || rec.provider_message_id || null;
      rec.last_error_code = null;
      rec.last_error_message = null;
      this.emailRetryPayloads.delete(emailId);
    } else {
      rec.status = result.code === 'INVALID_RECIPIENT_EMAIL' ? 'Permanently Failed' : 'Failed';
      rec.failed_at = nowIso;
      rec.last_error_code = result.code || 'RETRY_FAILED';
      rec.last_error_message = result.error || 'Retry dispatch failed.';
    }
    rec.updated_at = nowIso;
    void this.syncEmailRecordToSupabase(rec);
    return result;
  }

  private safeResolveSubject(eventKey: string, payload: Record<string, unknown>): string {
    try {
      const rendered = renderEmailTemplate(eventKey, payload);
      return rendered.subject;
    } catch {
      return `AfyaConnect Notification (${eventKey})`;
    }
  }

  private isEmailCategoryEnabled(eventKey: string, profileType: string): boolean {
    const s = this.emailSettings;
    if (eventKey.startsWith('auth_') || eventKey === 'password_reset' || eventKey === 'klinik_staff_signin_otp') {
      return true;
    }
    if (eventKey.includes('reminder')) return s.appointment_reminders_enabled;
    if (eventKey.includes('billing') || eventKey.includes('subscription') || eventKey.includes('invoice')) {
      return s.billing_notices_enabled;
    }
    if (eventKey === 'platform_announcement' || eventKey.startsWith('platform_')) {
      return s.platform_announcements_enabled;
    }
    if (eventKey.startsWith('practitioner_')) return s.transactional_practitioner_enabled;
    if (eventKey.startsWith('pharmacy_') || eventKey.startsWith('prescription_') || eventKey.startsWith('order_')) {
      return s.transactional_pharmacy_enabled;
    }
    if (profileType === 'facility') return s.transactional_facility_enabled;
    if (profileType === 'patient') return s.transactional_patient_enabled;
    return true;
  }

  public getEmailNotifications(filters?: {
    status?: string;
    event_type?: string;
    facility_id?: string;
    recipient?: string;
    date_from?: string;
    date_to?: string;
    search?: string;
  }): EmailNotificationRecord[] {
    let items = [...this.emailNotifications];
    if (filters?.status && filters.status !== 'all') {
      items = items.filter((e) => e.status.toLowerCase() === filters.status!.toLowerCase());
    }
    if (filters?.event_type && filters.event_type !== 'all') {
      items = items.filter((e) => e.event_type === filters.event_type);
    }
    if (filters?.facility_id) {
      items = items.filter((e) => e.facility_id === filters.facility_id);
    }
    if (filters?.recipient) {
      const r = filters.recipient.toLowerCase();
      items = items.filter(
        (e) => e.recipient_email.toLowerCase().includes(r) || e.recipient_masked.toLowerCase().includes(r)
      );
    }
    if (filters?.date_from) {
      const fromTs = new Date(filters.date_from).getTime();
      if (Number.isFinite(fromTs)) {
        items = items.filter((e) => new Date(e.created_at).getTime() >= fromTs);
      }
    }
    if (filters?.date_to) {
      const toTs = new Date(filters.date_to).getTime() + 86_400_000;
      if (Number.isFinite(toTs)) {
        items = items.filter((e) => new Date(e.created_at).getTime() <= toTs);
      }
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      items = items.filter(
        (e) =>
          e.event_type.toLowerCase().includes(q) ||
          e.subject.toLowerCase().includes(q) ||
          e.recipient_masked.toLowerCase().includes(q) ||
          e.recipient_email.toLowerCase().includes(q) ||
          (e.last_error_message || '').toLowerCase().includes(q) ||
          (e.provider_message_id || '').toLowerCase().includes(q)
      );
    }
    return items;
  }

  public getEmailDeliveryStats(): {
    queued: number;
    processing: number;
    sent: number;
    failed: number;
    retrying: number;
    permanently_failed: number;
    total: number;
    success_rate_pct: number;
    daily_count: number;
    monthly_count: number;
    last_successful_email: { id: string; event_type: string; sent_at: string; recipient_masked: string } | null;
    last_failed_email: {
      id: string;
      event_type: string;
      failed_at: string;
      recipient_masked: string;
      error_code: string | null;
      error_message: string | null;
    } | null;
  } {
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60_000;
    const monthAgo = now - 30 * 24 * 60 * 60_000;

    let queued = 0;
    let processing = 0;
    let sent = 0;
    let failed = 0;
    let retrying = 0;
    let permanentlyFailed = 0;
    let dailyCount = 0;
    let monthlyCount = 0;

    for (const e of this.emailNotifications) {
      const ts = new Date(e.created_at).getTime();
      if (ts >= dayAgo) dailyCount += 1;
      if (ts >= monthAgo) monthlyCount += 1;
      if (e.status === 'Queued') queued += 1;
      else if (e.status === 'Processing') processing += 1;
      else if (e.status === 'Sent') sent += 1;
      else if (e.status === 'Retrying') retrying += 1;
      else if (e.status === 'Permanently Failed') permanentlyFailed += 1;
      else failed += 1;
    }

    const totalCompletedOrFailed = sent + failed + retrying + permanentlyFailed;
    const successRatePct =
      totalCompletedOrFailed > 0 ? Math.round((sent / totalCompletedOrFailed) * 1000) / 10 : 0;

    const lastSuccess = this.emailNotifications.find((e) => e.status === 'Sent' && e.sent_at);
    const lastFail = this.emailNotifications.find(
      (e) => e.status === 'Failed' || e.status === 'Retrying' || e.status === 'Permanently Failed'
    );

    return {
      queued,
      processing,
      sent,
      failed,
      retrying,
      permanently_failed: permanentlyFailed,
      total: this.emailNotifications.length,
      success_rate_pct: successRatePct,
      daily_count: dailyCount,
      monthly_count: monthlyCount,
      last_successful_email: lastSuccess
        ? {
            id: lastSuccess.id,
            event_type: lastSuccess.event_type,
            sent_at: lastSuccess.sent_at || lastSuccess.created_at,
            recipient_masked: lastSuccess.recipient_masked,
          }
        : null,
      last_failed_email: lastFail
        ? {
            id: lastFail.id,
            event_type: lastFail.event_type,
            failed_at: lastFail.failed_at || lastFail.created_at,
            recipient_masked: lastFail.recipient_masked,
            error_code: lastFail.last_error_code || null,
            error_message: lastFail.last_error_message || null,
          }
        : null,
    };
  }

  public getEmailSettings(): EmailNotificationSettingsRecord {
    return { ...this.emailSettings, critical_auth_security_locked: true };
  }

  public async updateEmailSettings(
    patch: Partial<EmailNotificationSettingsRecord>,
    actorId?: string
  ): Promise<EmailNotificationSettingsRecord> {
    const nextOpsRecipients = Array.isArray(patch.ops_alert_recipients)
      ? patch.ops_alert_recipients.map((e) => stripHeaderInjection(e)).filter(Boolean)
      : this.emailSettings.ops_alert_recipients;

    this.emailSettings = {
      ...this.emailSettings,
      ...(typeof patch.transactional_facility_enabled === 'boolean'
        ? { transactional_facility_enabled: patch.transactional_facility_enabled }
        : {}),
      ...(typeof patch.transactional_practitioner_enabled === 'boolean'
        ? { transactional_practitioner_enabled: patch.transactional_practitioner_enabled }
        : {}),
      ...(typeof patch.transactional_pharmacy_enabled === 'boolean'
        ? { transactional_pharmacy_enabled: patch.transactional_pharmacy_enabled }
        : {}),
      ...(typeof patch.transactional_patient_enabled === 'boolean'
        ? { transactional_patient_enabled: patch.transactional_patient_enabled }
        : {}),
      ...(typeof patch.appointment_reminders_enabled === 'boolean'
        ? { appointment_reminders_enabled: patch.appointment_reminders_enabled }
        : {}),
      ...(typeof patch.billing_notices_enabled === 'boolean'
        ? { billing_notices_enabled: patch.billing_notices_enabled }
        : {}),
      ...(typeof patch.platform_announcements_enabled === 'boolean'
        ? { platform_announcements_enabled: patch.platform_announcements_enabled }
        : {}),
      ...(typeof patch.marketing_campaigns_enabled === 'boolean'
        ? { marketing_campaigns_enabled: patch.marketing_campaigns_enabled }
        : {}),
      ops_alert_recipients: nextOpsRecipients.length > 0 ? nextOpsRecipients : ['support@klinik.co.ke'],
      ...(Array.isArray(patch.announcement_audience_roles)
        ? { announcement_audience_roles: patch.announcement_audience_roles.map(String) }
        : {}),
      ...(typeof patch.retention_days === 'number' && Number.isFinite(patch.retention_days)
        ? { retention_days: Math.max(30, Math.round(patch.retention_days)) }
        : {}),
      critical_auth_security_locked: true, // Always locked ON
      updated_by_id: actorId || null,
      updated_at: new Date().toISOString(),
    };

    if (supabaseRepository.isConfigured()) {
      const client = supabaseRepository.getAdminClient();
      if (client) {
        try {
          await client.from('email_notification_settings').upsert(this.emailSettings, { onConflict: 'scope_key' });
        } catch (err: any) {
          console.warn('[NotificationRouter] Supabase email settings sync skipped:', err?.message || err);
        }
      }
    }
    return this.getEmailSettings();
  }

  public async verifySmtpHealth(activeVerify = false): Promise<SmtpVerificationDetail> {
    const { snapshot, verification } = await verifyTruehostSmtpConnection(activeVerify);
    this.lastSmtpVerification = verification;
    if (this.lastProviderHealth) {
      this.lastProviderHealth.truehost_smtp = snapshot;
    }
    return verification;
  }

  public getLastSmtpVerification(): SmtpVerificationDetail | null {
    return this.lastSmtpVerification;
  }

  public cleanupExpiredEmailNotifications(retentionDays?: number): number {
    const days = Math.max(30, retentionDays ?? this.emailSettings.retention_days ?? 365);
    const cutoff = Date.now() - days * 86_400_000;
    const before = this.emailNotifications.length;
    this.emailNotifications = this.emailNotifications.filter((e) => {
      const keep = new Date(e.created_at).getTime() >= cutoff;
      if (!keep) this.emailRetryPayloads.delete(e.id);
      return keep;
    });
    return before - this.emailNotifications.length;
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
    const [smtpCheck, resend, mobilesasa, whatsapp] = await Promise.all([
      verifyTruehostSmtpConnection(activeVerify),
      checkResendHealth(false),
      checkMobileSasaHealth(activeVerify),
      checkWhatsAppHealth(activeVerify),
    ]);
    this.lastSmtpVerification = smtpCheck.verification;
    this.lastProviderHealth = {
      truehost_smtp: smtpCheck.snapshot,
      resend,
      mobilesasa,
      whatsapp,
    };
    return [smtpCheck.snapshot, mobilesasa, whatsapp, resend];
  }

  public getCachedProviderHealth(): ProviderHealthSnapshot[] | null {
    return this.lastProviderHealth ? Object.values(this.lastProviderHealth) : null;
  }

  public getDeadLetterJobs(): NotificationQueueJob[] {
    return [...this.deadLetterQueue];
  }

  public getSenderIdentitySummary() {
    const identity = getCentralEmailIdentity();
    const smtp = getTruehostSmtpConfig();
    return {
      email_provider: smtp.emailProvider,
      from_email: identity.fromEmail,
      from_name: identity.fromName,
      reply_to: identity.replyTo,
      from_header: identity.fromHeader,
      smtp_configured: smtp.configured,
      smtp_host: smtp.host || null,
      smtp_port: smtp.port,
      smtp_encryption: smtp.encryption,
    };
  }

  public resetStateForTests(): void {
    this.logs = [];
    this.emailNotifications = [];
    this.emailRetryPayloads.clear();
    this.queue = [];
    this.deadLetterQueue = [];
    this.idempotencyResults.clear();
    this.preferences.clear();
    this.consentLogs = [];
    this.deliveryWindows.clear();
    this.lastSmtpVerification = null;
    for (const tpl of buildDefaultTemplateDefinitions()) {
      this.templates.set(`${tpl.channel}:${tpl.event_key}`, tpl);
    }
  }
}

export const notificationRouter = new CentralNotificationRouter();

export async function sendNotification(params: SendNotificationParams): Promise<SendNotificationResult> {
  return notificationRouter.sendNotification(params);
}

/**
 * Non-blocking centralised transactional email dispatcher.
 * Enforces central AfyaConnect | Klinik <info@klinik.co.ke> identity & Reply-To: support@klinik.co.ke,
 * supports idempotency + exponential-backoff queue retries, and guarantees business transactions
 * never fail if email transport is unavailable or unconfigured.
 */
export function sendTransactionalEmail(params: {
  event: string;
  recipient: string;
  profileType?: SendNotificationParams['profileType'];
  category?: SendNotificationParams['category'];
  priority?: NotificationPriority;
  userId?: string;
  facilityId?: string | null;
  idempotencyKey?: string;
  payload: Record<string, unknown>;
  skipRateLimit?: boolean;
  queueMode?: 'immediate' | 'async';
}): Promise<SendNotificationResult> {
  const cleanRecipient = stripHeaderInjection(params.recipient);
  if (!cleanRecipient) {
    return Promise.resolve({
      ok: false,
      status: 'FAILED',
      channel: 'email',
      event: params.event,
      code: 'MISSING_RECIPIENT',
      error: 'No recipient email supplied.',
    });
  }
  return notificationRouter
    .sendNotification({
      channel: 'email',
      event: params.event,
      recipient: cleanRecipient,
      profileType: params.profileType || 'global',
      category: params.category,
      priority: params.priority || 'HIGH',
      userId: params.userId,
      facilityId: params.facilityId ?? null,
      idempotencyKey: params.idempotencyKey,
      payload: params.payload,
      skipRateLimit: params.skipRateLimit,
      queueMode: params.queueMode,
      queueRetryOnFailure: true,
    })
    .catch((err: any) => {
      console.error('[TransactionalEmail Non-Blocking Catch]', params.event, err?.message || err);
      return {
        ok: false,
        status: 'FAILED',
        channel: 'email',
        event: params.event,
        code: 'DISPATCH_EXCEPTION',
        error: err?.message || 'Unexpected email dispatch error',
      };
    });
}
