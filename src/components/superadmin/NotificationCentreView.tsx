import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  Lock,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import type {
  FacilityNotificationSettings,
  NotificationEscalationLog,
  NotificationEscalationRule,
} from '../../types';

type SubTab =
  | 'overview'
  | 'email_smtp'
  | 'providers'
  | 'logs'
  | 'templates'
  | 'escalation'
  | 'facilities'
  | 'audit';

interface ProviderSnapshot {
  provider: 'truehost_smtp' | 'resend' | 'mobilesasa' | 'whatsapp';
  label: string;
  channel: string;
  status: 'CONNECTED' | 'NOT_CONFIGURED' | 'FAILED' | 'PENDING_VERIFICATION';
  configured: boolean;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  details: Record<string, unknown>;
}

interface NotificationLogRow {
  id: string;
  facility_id?: string | null;
  profile_type: string;
  event_key: string;
  channel: string;
  category: string;
  provider: string;
  provider_message_id?: string | null;
  recipient_masked: string;
  status: string;
  priority: string;
  attempt_count: number;
  error_code?: string | null;
  error_message?: string | null;
  is_test: boolean;
  created_at: string;
}

interface TemplateRow {
  id: string;
  event_key: string;
  profile_type: string;
  channel: 'email' | 'sms' | 'whatsapp';
  category: string;
  priority: string;
  name: string;
  description: string;
  subject_template?: string;
  template_content?: string;
  whatsapp_template_name?: string;
  required_vars: string[];
  is_mandatory: boolean;
  is_active: boolean;
}

const SAMPLE_VARIABLES: Record<string, string> = {
  admin_name: 'Dr. Grace Njeri',
  first_name: 'Amina',
  staff_name: 'Samuel Kiprop',
  recipient_name: 'Pharmacy Lead',
  facility_name: 'Nairobi Care Pharmacy',
  facility_code: 'AFYA-104',
  role_label: 'Clinical Pharmacist',
  item_name: 'Amoxicillin 500mg Caps',
  remaining_qty: '14',
  reorder_level: '30',
  receipt_number: 'POS-2026-8821',
  amount_kes: '4,250',
  payment_method: 'M-Pesa Paybill',
  report_title: 'Monthly PPB Narcotics Register',
  period_label: 'December 2026',
  corporate_name: 'East Africa Insurers Ltd',
  scheme_code: 'EAI-CORP-09',
  ticket_ref: 'RX-2026-4412',
  pharmacy_name: 'Nairobi Care Pharmacy',
  pharmacy_area: 'Westlands',
  pharmacy_address: 'Mpaka Road, Suite 12, Westlands',
  dropoff_area: 'Kilimani',
  order_id: 'ORD-78241',
  total_kes: '1,850',
  booking_ref: 'CNS-9102',
  practitioner_name: 'Dr. Peter Otieno',
  scheduled_time: 'Tomorrow, 10:30 EAT',
  pod_otp_hint: 'check SMS',
  pod_otp: '482910',
  otp: '482910',
  expiry_minutes: '5',
  fleet_name: 'AfyaConnect Nairobi Dispatch',
  rider_code: 'CR-1048',
  review_note: 'Please re-upload valid NTSA PSV badge with visible expiry date.',
  fee: '280',
  distance: '4.2 km',
  payout_ref: 'PAY-2026-1204',
  verify_url: 'https://www.afyaconnect.co.ke/verify?token=preview',
  invite_url: 'https://www.afyaconnect.co.ke/invite?token=preview',
  reset_url: 'https://www.afyaconnect.co.ke/reset?token=preview',
  portal_url: 'https://www.afyaconnect.co.ke',
  action_url: 'https://www.afyaconnect.co.ke',
  inventory_url: 'https://www.afyaconnect.co.ke',
  report_url: 'https://www.afyaconnect.co.ke',
};

function buildDefaultSamplePayload(requiredVars: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of requiredVars) {
    out[key] = SAMPLE_VARIABLES[key] || `sample_${key}`;
  }
  return out;
}

export const NotificationCentreView: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('overview');
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [checkingProviders, setCheckingProviders] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<any>(null);
  const [kpis, setKpis] = useState<any>(null);
  const [providers, setProviders] = useState<ProviderSnapshot[]>([]);
  const [catalogCounts, setCatalogCounts] = useState<{ email: number; sms: number; whatsapp: number }>({
    email: 58,
    sms: 13,
    whatsapp: 13,
  });
  const [senderConfig, setSenderConfig] = useState<any>(null);

  // Email & Truehost SMTP state
  const [emailOverview, setEmailOverview] = useState<any>(null);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [emailStatusFilter, setEmailStatusFilter] = useState('all');
  const [emailEventFilter, setEmailEventFilter] = useState('all');
  const [emailSearch, setEmailSearch] = useState('');
  const [emailDateFrom, setEmailDateFrom] = useState('');
  const [emailDateTo, setEmailDateTo] = useState('');
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);
  const [retryingEmailId, setRetryingEmailId] = useState<string | null>(null);
  const [liveTestEmail, setLiveTestEmail] = useState('support@klinik.co.ke');
  const [liveTestEvent, setLiveTestEvent] = useState('platform_announcement');
  const [sendingLiveEmail, setSendingLiveEmail] = useState(false);
  const [emailConfigSaving, setEmailConfigSaving] = useState(false);
  const [opsAlertEmailsCsv, setOpsAlertEmailsCsv] = useState('support@klinik.co.ke');
  const [retentionDays, setRetentionDays] = useState(90);
  const [nonCriticalCats, setNonCriticalCats] = useState<Record<string, boolean>>({
    practitioner_reminders: true,
    platform_announcements: true,
    facility_subscription_notices: true,
    marketing_updates: true,
  });
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceBody, setAnnounceBody] = useState('');
  const [announceEventKey, setAnnounceEventKey] = useState('platform_announcement');
  const [announceEmailsCsv, setAnnounceEmailsCsv] = useState('');
  const [sendingAnnouncement, setSendingAnnouncement] = useState(false);

  // Escalation rules, facility settings & audit logs
  const [escalationRules, setEscalationRules] = useState<NotificationEscalationRule[]>([]);
  const [savingRules, setSavingRules] = useState(false);
  const [facilitySettingsList, setFacilitySettingsList] = useState<FacilityNotificationSettings[]>([]);
  const [escalationLogs, setEscalationLogs] = useState<NotificationEscalationLog[]>([]);
  const [deliveryFailures, setDeliveryFailures] = useState<NotificationLogRow[]>([]);
  const [deadLetterJobs, setDeadLetterJobs] = useState<any[]>([]);

  // Logs state
  const [logs, setLogs] = useState<NotificationLogRow[]>([]);
  const [deadLetterCount, setDeadLetterCount] = useState(0);
  const [logChannel, setLogChannel] = useState('all');
  const [logStatus, setLogStatus] = useState('all');
  const [logProfile, setLogProfile] = useState('all');
  const [logSearch, setLogSearch] = useState('');

  // Templates & preview state
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [tplFilterChannel, setTplFilterChannel] = useState<'all' | 'email' | 'sms' | 'whatsapp'>('all');
  const [tplFilterProfile, setTplFilterProfile] = useState<'all' | 'facility' | 'patient' | 'courier' | 'global'>('all');
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateRow | null>(null);
  const [varsJson, setVarsJson] = useState('{}');
  const [previewResult, setPreviewResult] = useState<any>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [testRecipient, setTestRecipient] = useState('');
  const [testMode, setTestMode] = useState(true);
  const [sendingTest, setSendingTest] = useState(false);

  // Create/Edit Template Modal state
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplForm, setTplForm] = useState<{
    event_key: string;
    profile_type: string;
    channel: 'email' | 'sms' | 'whatsapp';
    category: string;
    priority: string;
    name: string;
    description: string;
    subject_template: string;
    template_content: string;
    required_vars_csv: string;
    is_active: boolean;
  }>({
    event_key: '',
    profile_type: 'facility',
    channel: 'sms',
    category: 'transactional',
    priority: 'HIGH',
    name: '',
    description: '',
    subject_template: '',
    template_content: '',
    required_vars_csv: 'booking_ref, service_name',
    is_active: true,
  });

  const loadOverview = async (verifyProviders = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, logsRes, tplRes, rulesRes, facRes, auditRes, emailOv] = await Promise.all([
        api.getSuperAdminNotificationsOverview({ period, verify: verifyProviders }),
        api.getSuperAdminNotificationLogs({
          period,
          channel: logChannel,
          status: logStatus,
          profile: logProfile,
          search: logSearch,
        }),
        api.getSuperAdminNotificationTemplates(),
        api.getSuperAdminEscalationRules().catch(() => ({ rules: [] })),
        api.getSuperAdminFacilityNotificationSettings().catch(() => ({ facilities: [] })),
        api.getSuperAdminNotificationAuditLogs().catch(() => ({
          escalation_logs: [],
          delivery_failures: [],
          dead_letter_jobs: [],
        })),
        api.getSuperAdminEmailOverview(verifyProviders).catch(() => null),
      ]);
      setMetrics(ov.metrics);
      setKpis(ov.kpis || null);
      setProviders(ov.providers || []);
      if (ov.catalog_counts) setCatalogCounts(ov.catalog_counts);
      setSenderConfig(ov.sender_config || null);
      setLogs(logsRes.logs || []);
      setDeadLetterCount((logsRes.dead_letter_jobs || []).length);
      setEscalationRules(rulesRes.rules || []);
      setFacilitySettingsList(facRes.facilities || []);
      setEscalationLogs(auditRes.escalation_logs || []);
      setDeliveryFailures(auditRes.delivery_failures || []);
      setDeadLetterJobs(auditRes.dead_letter_jobs || []);
      if (emailOv) {
        setEmailOverview(emailOv);
        setEmailLogs(emailOv.recent_emails || []);
        if (emailOv.settings) {
          setNonCriticalCats(emailOv.settings.non_critical_categories || {});
          setOpsAlertEmailsCsv((emailOv.settings.ops_alert_recipients || ['support@klinik.co.ke']).join(', '));
          setRetentionDays(Number(emailOv.settings.retention_days || 90));
        }
      }
      const tList: TemplateRow[] = tplRes.templates || [];
      setTemplates(tList);
      if (!selectedTemplate && tList.length > 0) {
        setSelectedTemplate(tList[0]);
        setVarsJson(JSON.stringify(buildDefaultSamplePayload(tList[0].required_vars), null, 2));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Notification Centre data.');
    } finally {
      setLoading(false);
    }
  };

  const refreshEmailLogs = async () => {
    try {
      const res = await api.getSuperAdminEmailLogs({
        status: emailStatusFilter,
        event_type: emailEventFilter,
        search: emailSearch,
        date_from: emailDateFrom || undefined,
        date_to: emailDateTo || undefined,
      });
      setEmailLogs(res.logs || []);
      if (res.stats) {
        setEmailOverview((prev: any) => (prev ? { ...prev, stats: res.stats } : prev));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to filter email delivery logs.');
    }
  };

  const handleVerifySmtp = async () => {
    setVerifyingSmtp(true);
    setErrorMsg(null);
    setActionBanner(null);
    try {
      const res = await api.verifySuperAdminSmtp();
      const ver = res.verification;
      setEmailOverview((prev: any) => (prev ? { ...prev, smtp_verification: ver } : prev));
      if (ver?.status === 'CONNECTED') {
        setActionBanner(`Truehost SMTP verified & connected (${ver.host}:${ver.port} ${ver.encryption}).`);
      } else {
        setErrorMsg(ver?.details || `SMTP status: ${ver?.status || 'FAILED'}`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'SMTP connection verification failed.');
    } finally {
      setVerifyingSmtp(false);
    }
  };

  const handleSendLiveTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTestEmail.trim()) {
      setErrorMsg('Enter a valid recipient email address for live SMTP test.');
      return;
    }
    setSendingLiveEmail(true);
    setErrorMsg(null);
    setActionBanner(null);
    try {
      const res = await api.sendSuperAdminTestEmail({
        recipient: liveTestEmail.trim(),
        event: liveTestEvent,
        testMode: false,
      });
      if (res.result?.ok) {
        setActionBanner(
          `Test email sent to ${liveTestEmail.trim()} via ${res.result.provider} (Reply-To: support@klinik.co.ke).`
        );
      } else {
        setErrorMsg(res.result?.error || 'Live SMTP test dispatch failed.');
      }
      await refreshEmailLogs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to send test email.');
    } finally {
      setSendingLiveEmail(false);
    }
  };

  const handleSaveEmailConfig = async () => {
    setEmailConfigSaving(true);
    setErrorMsg(null);
    setActionBanner(null);
    try {
      const opsList = opsAlertEmailsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.updateSuperAdminEmailConfig({
        non_critical_categories: nonCriticalCats,
        ops_alert_recipients: opsList,
        retention_days: retentionDays,
      });
      setEmailOverview((prev: any) => (prev ? { ...prev, settings: res.settings } : prev));
      setActionBanner('Email notification settings saved. Security & authentication alerts remain locked ON.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save email settings.');
    } finally {
      setEmailConfigSaving(false);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announceTitle.trim() || !announceBody.trim()) {
      setErrorMsg('Announcement title and message body are required.');
      return;
    }
    setSendingAnnouncement(true);
    setErrorMsg(null);
    setActionBanner(null);
    try {
      const explicitList = announceEmailsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.sendSuperAdminAnnouncement({
        title: announceTitle.trim(),
        message_body: announceBody.trim(),
        event_key: announceEventKey,
        recipient_emails: explicitList.length > 0 ? explicitList : undefined,
      });
      setActionBanner(
        `Platform notice processed: ${res.sent} sent, ${res.failed} failed out of ${res.attempted} recipients.`
      );
      setAnnounceTitle('');
      setAnnounceBody('');
      await refreshEmailLogs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Announcement dispatch failed.');
    } finally {
      setSendingAnnouncement(false);
    }
  };

  useEffect(() => {
    loadOverview(false);
  }, [period]);

  const refreshLogs = async () => {
    try {
      const logsRes = await api.getSuperAdminNotificationLogs({
        period,
        channel: logChannel,
        status: logStatus,
        profile: logProfile,
        search: logSearch,
      });
      setLogs(logsRes.logs || []);
      setDeadLetterCount((logsRes.dead_letter_jobs || []).length);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to filter logs.');
    }
  };

  const handleRunLiveProviderChecks = async () => {
    setCheckingProviders(true);
    setActionBanner(null);
    try {
      const res = await api.checkSuperAdminNotificationProviders(true);
      setProviders(res.providers || []);
      setActionBanner('Live provider verification completed using configured server credentials.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Live provider health check failed.');
    } finally {
      setCheckingProviders(false);
    }
  };

  const handleToggleTemplate = async (tpl: TemplateRow) => {
    setErrorMsg(null);
    setActionBanner(null);
    try {
      const res = await api.toggleSuperAdminNotificationTemplate(tpl.id, !tpl.is_active);
      setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? res.template : t)));
      if (selectedTemplate?.id === tpl.id) {
        setSelectedTemplate(res.template);
      }
      setActionBanner(
        `Template "${tpl.event_key}" updated to ${res.template.is_active ? 'Active' : 'Disabled'}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to change template state.');
    }
  };

  const handleSelectTemplate = (tpl: TemplateRow) => {
    setSelectedTemplate(tpl);
    setVarsJson(JSON.stringify(buildDefaultSamplePayload(tpl.required_vars), null, 2));
    setPreviewResult(null);
    setPreviewError(null);
    setTestRecipient(
      tpl.channel === 'email' ? 'test@klinik.co.ke' : '254700000001'
    );
  };

  const handlePreviewTemplate = async () => {
    if (!selectedTemplate) return;
    setPreviewError(null);
    try {
      const parsedVars = JSON.parse(varsJson || '{}');
      const res = await api.previewNotificationTemplate({
        event: selectedTemplate.event_key,
        channel: selectedTemplate.channel,
        payload: parsedVars,
      });
      setPreviewResult(res.rendered);
    } catch (err: any) {
      setPreviewError(err?.message || 'Invalid JSON or missing required template variable.');
    }
  };

  const handleSendTest = async () => {
    if (!selectedTemplate) return;
    setSendingTest(true);
    setPreviewError(null);
    setActionBanner(null);
    try {
      const parsedVars = JSON.parse(varsJson || '{}');
      const res = await api.sendSuperAdminTestNotification({
        profileType: selectedTemplate.profile_type,
        event: selectedTemplate.event_key,
        channel: selectedTemplate.channel,
        recipient: testRecipient.trim(),
        payload: parsedVars,
        testMode,
      });
      if (!res.success && !res.result?.ok) {
        setPreviewError(
          res.result?.error || res.error || 'Dispatch did not succeed — check provider credentials.'
        );
      } else {
        setActionBanner(
          testMode
            ? `Safe simulation recorded for ${selectedTemplate.event_key} (${selectedTemplate.channel.toUpperCase()})`
            : `Live test dispatched via ${res.result?.provider || selectedTemplate.channel}`
        );
      }
      await refreshLogs();
    } catch (err: any) {
      setPreviewError(err?.message || 'Test dispatch failed.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleExportLogsCsv = () => {
    const header = [
      'Timestamp',
      'Event',
      'Profile',
      'Channel',
      'Provider',
      'Recipient (Masked)',
      'Status',
      'Priority',
      'Test',
      'Error Code',
    ];
    const rows = logs.map((l) => [
      l.created_at,
      l.event_key,
      l.profile_type,
      l.channel,
      l.provider,
      l.recipient_masked,
      l.status,
      l.priority,
      l.is_test ? 'yes' : 'no',
      l.error_code || '',
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `afyaconnect-notification-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (tplFilterChannel !== 'all' && t.channel !== tplFilterChannel) return false;
      if (tplFilterProfile !== 'all' && t.profile_type !== tplFilterProfile) return false;
      return true;
    });
  }, [templates, tplFilterChannel, tplFilterProfile]);

  const statusTextColor = (status: string) => {
    if (status === 'CONNECTED' || status === 'DELIVERED' || status === 'SENT') {
      return 'text-emerald-700 font-semibold';
    }
    if (status === 'SIMULATED_TEST') return 'text-sky-700 font-semibold';
    if (status === 'PENDING_VERIFICATION' || status === 'QUEUED') return 'text-amber-700 font-semibold';
    if (status === 'NOT_CONFIGURED' || status === 'SKIPPED_CONSENT') return 'text-slate-600 font-semibold';
    return 'text-rose-700 font-semibold';
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Notification, Communication &amp; Security Centre
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            Central routing governance · Truehost SMTP ({catalogCounts.email} emails) · MobileSasa Primary SMS ({catalogCounts.sms}) · WhatsApp Cloud ({catalogCounts.whatsapp})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'overview', label: 'Overview KPIs' },
                { id: 'email_smtp', label: 'Email & Truehost SMTP' },
                { id: 'providers', label: 'Provider Health' },
                { id: 'logs', label: 'Delivery Logs' },
                { id: 'templates', label: 'Templates' },
                { id: 'escalation', label: 'Escalation Rules' },
                { id: 'facilities', label: 'Facility Settings' },
                { id: 'audit', label: 'Escalation & Audit' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  subTab === t.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadOverview(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {actionBanner && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionBanner}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW KPIs */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Timeframe filter for routing metrics and delivery rate calculation
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7 Days' },
                  { id: '30d', label: 'Last 30 Days' },
                  { id: 'all', label: 'All Recorded' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPeriod(p.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
                    period === p.id ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Total Notifications</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {kpis?.total_notifications ?? metrics?.total_sent ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Sent today: {kpis?.sent_today ?? 0}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">In-App Delivered</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {kpis?.in_app_delivered ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Unread: {kpis?.unread_notifications ?? 0}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">MobileSasa SMS Sent</div>
              <div className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {kpis?.sms_sent ?? metrics?.by_channel?.sms?.sent ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Success: {kpis?.sms_success_rate_pct ?? 100}% · Failed: {kpis?.sms_failed ?? 0}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">SMS Expenditure (KES)</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                KES {Number(kpis?.sms_expenditure_kes ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="mt-1 text-xs text-slate-500">Tracked MobileSasa SMS spend</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Unacknowledged Consultations</div>
              <div className="mt-1.5 text-2xl font-bold text-amber-700 font-mono tabular-nums">
                {kpis?.unacknowledged_consultations ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500">Pending practitioner/facility ack</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Escalated Notifications</div>
              <div className="mt-1.5 text-2xl font-bold text-rose-700 font-mono tabular-nums">
                {kpis?.escalated_notifications ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500">SLA reminder / secondary / admin</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Avg Acknowledgement Time</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {kpis?.avg_acknowledgement_minutes ?? 0} min
              </div>
              <div className="mt-1 text-xs text-slate-500">Created → Acknowledged latency</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Queue &amp; Dead-Letter</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {metrics?.queued_count ?? 0} / {metrics?.dead_letter_count ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Shield blocks: {metrics?.blocked_or_rate_limited ?? 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Channel Breakdown</h3>
              <div className="divide-y divide-slate-100 text-xs">
                {(['email', 'sms', 'whatsapp'] as const).map((ch) => {
                  const row = metrics?.by_channel?.[ch] || { sent: 0, delivered: 0, failed: 0 };
                  return (
                    <div key={ch} className="py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-slate-800">
                        {ch === 'email' && <Mail className="w-4 h-4 text-slate-500" />}
                        {ch === 'sms' && <Smartphone className="w-4 h-4 text-slate-500" />}
                        {ch === 'whatsapp' && <MessageSquare className="w-4 h-4 text-slate-500" />}
                        <span>
                          {ch === 'email'
                            ? 'Email (Truehost SMTP Primary)'
                            : ch === 'sms'
                            ? 'SMS (MobileSasa Primary)'
                            : 'WhatsApp Business Cloud'}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-700">
                        {row.sent} sent · {row.delivered} ok · {row.failed} failed
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Authoritative Sender Identity</h3>
              <div className="space-y-2 text-xs text-slate-700">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">App Base URL</span>
                  <span className="font-mono text-slate-900">{senderConfig?.app_base_url || 'https://www.afyaconnect.co.ke'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">From Address</span>
                  <span className="font-mono text-slate-900">
                    {senderConfig?.mail_from_name || 'AfyaConnect | Klinik'} &lt;{senderConfig?.mail_from_address || 'info@klinik.co.ke'}&gt;
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Reply-To Support</span>
                  <span className="font-mono text-slate-900">{senderConfig?.mail_reply_to || 'support@klinik.co.ke'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Primary SMS Gateway</span>
                  <span className="font-mono text-slate-900">
                    {senderConfig?.sms_primary_provider || 'MobileSasa'} · Sender {senderConfig?.sms_sender_id || 'AFYACONNECT'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1B: EMAIL & TRUEHOST SMTP GOVERNANCE */}
      {subTab === 'email_smtp' && (
        <div className="space-y-5">
          {/* 1. Email Integration Health & Sender Identity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Truehost SMTP Integration Health</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Authenticated SMTP gateway &amp; real-time handshake status
                  </p>
                </div>
                <button
                  type="button"
                  disabled={verifyingSmtp}
                  onClick={handleVerifySmtp}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Activity className={`w-3.5 h-3.5 ${verifyingSmtp ? 'animate-spin' : ''}`} />
                  <span>{verifyingSmtp ? 'Verifying SMTP...' : 'Verify SMTP Connection'}</span>
                </button>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">SMTP Connection</span>
                  <span className={`font-mono ${statusTextColor(emailOverview?.smtp_verification?.status || 'NOT_CONFIGURED')}`}>
                    {emailOverview?.smtp_verification?.status || 'NOT_CONFIGURED'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">SMTP Authentication</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.smtp_verification?.auth_status || 'UNCONFIGURED'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">SMTP Host &amp; Port</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.smtp_verification?.host || 'NOT_CONFIGURED'} ·{' '}
                    {emailOverview?.smtp_verification?.port || '—'} ({emailOverview?.smtp_verification?.encryption || '—'})
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Verified Auth Account</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.smtp_verification?.username_masked || 'NOT_CONFIGURED'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Last Successful Email</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {emailOverview?.stats?.last_successful_email_at
                      ? new Date(emailOverview.stats.last_successful_email_at).toLocaleString()
                      : 'None recorded'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-500">Last Failed Email</span>
                  <span className="font-mono tabular-nums text-rose-700">
                    {emailOverview?.stats?.last_failed_email_at
                      ? new Date(emailOverview.stats.last_failed_email_at).toLocaleString()
                      : 'None'}
                  </span>
                </div>
              </div>

              {emailOverview?.smtp_verification?.details && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                  {emailOverview.smtp_verification.details}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Central Identity &amp; Supabase Auth SMTP</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Platform-wide sender header lock and recovery redirect configuration
                </p>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Sender Identity (Locked)</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.sender_identity?.formatted_from || 'AfyaConnect | Klinik <info@klinik.co.ke>'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Reply-To Header</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.sender_identity?.reply_to || 'support@klinik.co.ke'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Transport Provider Mode</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.supabase_auth_integration?.smtp_provider_mode || 'truehost_smtp'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Supabase Auth Hook</span>
                  <span className="font-mono text-slate-900">
                    {emailOverview?.supabase_auth_integration?.send_email_hook_configured
                      ? 'HMAC Secret Configured'
                      : 'Hook Secret Not Set'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Hook Endpoint</span>
                  <span className="font-mono text-[11px] text-slate-700 truncate max-w-[260px]">
                    {emailOverview?.supabase_auth_integration?.send_email_hook_endpoint || '/api/auth/supabase-send-email-hook'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-500">Password Reset Redirect URL</span>
                  <span className="font-mono text-[11px] text-slate-700 truncate max-w-[260px]">
                    {emailOverview?.supabase_auth_integration?.password_reset_redirect_url || 'https://www.afyaconnect.co.ke/reset-password'}
                  </span>
                </div>
              </div>
              {Array.isArray(emailOverview?.supabase_auth_integration?.warnings) &&
                emailOverview.supabase_auth_integration.warnings.length > 0 && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                    {emailOverview.supabase_auth_integration.warnings.map((w: string, idx: number) => (
                      <div key={idx}>{w}</div>
                    ))}
                  </div>
                )}
            </div>
          </div>

          {/* 2. Delivery Statistics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { label: 'Queued', val: emailOverview?.stats?.queued ?? 0, color: 'text-amber-700' },
              { label: 'Sent', val: emailOverview?.stats?.sent ?? 0, color: 'text-emerald-700' },
              { label: 'Failed', val: emailOverview?.stats?.failed ?? 0, color: 'text-rose-700' },
              { label: 'Retrying', val: emailOverview?.stats?.retrying ?? 0, color: 'text-amber-700' },
              { label: 'Perm. Failed', val: emailOverview?.stats?.permanently_failed ?? 0, color: 'text-rose-800' },
              {
                label: 'Success Rate',
                val: `${emailOverview?.stats?.delivery_success_rate_pct ?? 100}%`,
                color: 'text-slate-900',
              },
              { label: 'Daily Count', val: emailOverview?.stats?.daily_count ?? 0, color: 'text-slate-900' },
              { label: 'Monthly Count', val: emailOverview?.stats?.monthly_count ?? 0, color: 'text-slate-900' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="text-[11px] text-slate-500 font-medium">{stat.label}</div>
                <div className={`mt-1 text-lg font-bold font-mono tabular-nums ${stat.color}`}>
                  {stat.val}
                </div>
              </div>
            ))}
          </div>

          {/* 3. Live Test Email & Platform Announcements */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onSubmit={handleSendLiveTestEmail} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Send Live SMTP Test Email</h3>
                <p className="text-slate-500 mt-0.5">
                  Dispatches an actual email through Truehost SMTP with Reply-To: support@klinik.co.ke
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Recipient Email *</label>
                  <input
                    type="email"
                    value={liveTestEmail}
                    onChange={(e) => setLiveTestEmail(e.target.value)}
                    placeholder="support@klinik.co.ke"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Template Event</label>
                  <select
                    value={liveTestEvent}
                    onChange={(e) => setLiveTestEvent(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="platform_announcement">platform_announcement</option>
                    <option value="auth_password_changed">auth_password_changed</option>
                    <option value="facility_verified">facility_verified</option>
                    <option value="payment_confirmed">payment_confirmed</option>
                    <option value="practitioner_approved">practitioner_approved</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={sendingLiveEmail}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingLiveEmail ? 'Sending via SMTP...' : 'Send Live Test Email'}</span>
              </button>
            </form>

            <form onSubmit={handleSendAnnouncement} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Send Platform Notice / Announcement</h3>
                <p className="text-slate-500 mt-0.5">
                  Maintenance, incident, policy, or general platform email to active facility administrators
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notice Type</label>
                  <select
                    value={announceEventKey}
                    onChange={(e) => setAnnounceEventKey(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="platform_announcement">Platform Announcement</option>
                    <option value="platform_maintenance_notice">Scheduled Maintenance Notice</option>
                    <option value="platform_service_interruption">Service Interruption Notice</option>
                    <option value="platform_service_restored">Service Restored Notice</option>
                    <option value="platform_policy_update">Terms &amp; Privacy Policy Update</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Notice Title *</label>
                  <input
                    type="text"
                    value={announceTitle}
                    onChange={(e) => setAnnounceTitle(e.target.value)}
                    placeholder="e.g. Scheduled Maintenance Window"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Override Recipients (optional CSV)</label>
                <input
                  type="text"
                  value={announceEmailsCsv}
                  onChange={(e) => setAnnounceEmailsCsv(e.target.value)}
                  placeholder="Leave blank to target active facility admins, or enter comma-separated emails"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Message Body *</label>
                <textarea
                  rows={2}
                  value={announceBody}
                  onChange={(e) => setAnnounceBody(e.target.value)}
                  placeholder="Enter clear operational details..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={sendingAnnouncement}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-700 text-white rounded-lg font-semibold hover:bg-sky-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{sendingAnnouncement ? 'Dispatching...' : 'Dispatch Platform Notice'}</span>
              </button>
            </form>
          </div>

          {/* 4. Email Management Logs */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Email Delivery Log (email_notifications)</h3>
                <p className="text-xs text-slate-500">
                  Filter outgoing SMTP notifications, inspect errors, and retry transient failures
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={emailSearch}
                  onChange={(e) => setEmailSearch(e.target.value)}
                  placeholder="Recipient, event, error..."
                  className="px-3 py-1.5 border border-slate-200 rounded-lg w-44"
                />
                <select
                  value={emailStatusFilter}
                  onChange={(e) => setEmailStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="sent">Sent</option>
                  <option value="queued">Queued</option>
                  <option value="retrying">Retrying</option>
                  <option value="failed">Failed</option>
                  <option value="permanently_failed">Permanently Failed</option>
                </select>
                <select
                  value={emailEventFilter}
                  onChange={(e) => setEmailEventFilter(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="all">All Events</option>
                  <option value="auth_password_reset">auth_password_reset</option>
                  <option value="auth_password_changed">auth_password_changed</option>
                  <option value="facility_verified">facility_verified</option>
                  <option value="facility_registration_received">facility_registration_received</option>
                  <option value="practitioner_approved">practitioner_approved</option>
                  <option value="consultation_confirmed">consultation_confirmed</option>
                  <option value="payment_confirmed">payment_confirmed</option>
                  <option value="platform_announcement">platform_announcement</option>
                </select>
                <input
                  type="date"
                  value={emailDateFrom}
                  onChange={(e) => setEmailDateFrom(e.target.value)}
                  aria-label="From date"
                  className="px-2 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
                <input
                  type="date"
                  value={emailDateTo}
                  onChange={(e) => setEmailDateTo(e.target.value)}
                  aria-label="To date"
                  className="px-2 py-1.5 border border-slate-200 rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={refreshEmailLogs}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Filter Emails
                </button>
              </div>
            </div>

            {emailLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No email notification records match the current filters yet.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                      <th className="py-2.5 px-3 font-semibold">Recipient</th>
                      <th className="py-2.5 px-3 font-semibold">Event &amp; Subject</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Retries</th>
                      <th className="py-2.5 px-3 font-semibold">Last Error</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {emailLogs.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {new Date(row.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-800">{row.recipient_masked || row.recipient_email}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-mono text-slate-900">{row.event_type}</div>
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">{row.subject}</div>
                        </td>
                        <td className={`py-2.5 px-3 font-mono uppercase ${statusTextColor(String(row.status || '').toUpperCase())}`}>
                          {row.status}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">{row.retry_count ?? 0}</td>
                        <td className="py-2.5 px-3 text-rose-700 max-w-xs truncate">{row.last_error || '—'}</td>
                        <td className="py-2.5 px-3 text-right">
                          {['failed', 'retrying'].includes(row.status) ? (
                            <button
                              type="button"
                              disabled={retryingEmailId === row.id}
                              onClick={async () => {
                                setRetryingEmailId(row.id);
                                setErrorMsg(null);
                                try {
                                  const r = await api.retrySuperAdminEmail(row.id);
                                  setActionBanner(
                                    r.result?.ok ? 'Email retry succeeded.' : `Retry attempt failed: ${r.result?.error || 'Error'}`
                                  );
                                  await refreshEmailLogs();
                                } catch (err: any) {
                                  setErrorMsg(err?.message || 'Retry failed');
                                } finally {
                                  setRetryingEmailId(null);
                                }
                              }}
                              className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                            >
                              {retryingEmailId === row.id ? 'Retrying...' : 'Retry'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {row.status === 'permanently_failed' ? 'Locked' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 5. Notification Configuration */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Notification Governance &amp; Policy Settings</h3>
                <p className="text-slate-500 mt-0.5">
                  Configure non-critical categories, ops alert recipients, and log retention. Security alerts cannot be disabled.
                </p>
              </div>
              <button
                type="button"
                disabled={emailConfigSaving}
                onClick={handleSaveEmailConfig}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{emailConfigSaving ? 'Saving...' : 'Save Configuration'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2.5">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-slate-900">
                    <Lock className="w-3.5 h-3.5 text-slate-600" />
                    <span>Critical Security &amp; Auth Alerts (Password Reset, Suspensions)</span>
                  </div>
                  <span className="font-mono text-emerald-700 font-semibold">LOCKED ON</span>
                </div>
                {Object.entries(nonCriticalCats).map(([catKey, enabled]) => (
                  <label
                    key={catKey}
                    className="p-3 border border-slate-200 rounded-lg flex items-center justify-between cursor-pointer hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-800">{catKey.replace(/_/g, ' ')}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(enabled)}
                      onChange={(e) =>
                        setNonCriticalCats((prev) => ({ ...prev, [catKey]: e.target.checked }))
                      }
                      className="w-4 h-4 rounded"
                    />
                  </label>
                ))}
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    SuperAdmin Operations Alert Emails (CSV)
                  </label>
                  <input
                    type="text"
                    value={opsAlertEmailsCsv}
                    onChange={(e) => setOpsAlertEmailsCsv(e.target.value)}
                    placeholder="support@klinik.co.ke"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Email Audit Log Retention Window (Days)
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(Math.max(7, Number(e.target.value) || 90))}
                    className="w-32 px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GENUINE PROVIDER HEALTH */}
      {subTab === 'providers' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Server-Side Provider Verification</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Credentials remain encrypted on server environment variables. Status only marks Connected when live API verification succeeds.
              </p>
            </div>
            <button
              type="button"
              disabled={checkingProviders}
              onClick={handleRunLiveProviderChecks}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Activity className={`w-3.5 h-3.5 ${checkingProviders ? 'animate-spin' : ''}`} />
              <span>{checkingProviders ? 'Verifying APIs...' : 'Run Live Health Check'}</span>
            </button>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {providers.map((p) => (
              <div key={p.provider} className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900">{p.label}</div>
                  <div className="text-xs text-slate-500">
                    Channel: {p.channel.toUpperCase()} · Last checked:{' '}
                    <span className="font-mono tabular-nums">
                      {p.last_checked_at ? new Date(p.last_checked_at).toLocaleString() : 'Never'}
                    </span>
                  </div>
                  {p.last_error && (
                    <div className="text-xs text-rose-700">{p.last_error}</div>
                  )}
                </div>
                <div className="text-left md:text-right space-y-1 shrink-0">
                  <div className={`text-xs font-mono ${statusTextColor(p.status)}`}>{p.status}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {p.configured ? 'Env key detected' : 'Missing server credentials'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: REDACTED DELIVERY LOGS */}
      {subTab === 'logs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search event, masked recipient, error..."
                  className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-56"
                />
              </div>
              <select
                value={logChannel}
                onChange={(e) => setLogChannel(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="all">All Channels</option>
                <option value="email">Email (Truehost SMTP)</option>
                <option value="sms">SMS (MobileSasa)</option>
                <option value="whatsapp">WhatsApp Cloud</option>
              </select>
              <select
                value={logProfile}
                onChange={(e) => setLogProfile(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="all">All Profiles</option>
                <option value="facility">Facility</option>
                <option value="patient">Patient</option>
                <option value="courier">Courier</option>
                <option value="global">Global</option>
              </select>
              <select
                value={logStatus}
                onChange={(e) => setLogStatus(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="SENT">SENT</option>
                <option value="DELIVERED">DELIVERED</option>
                <option value="FAILED">FAILED</option>
                <option value="RATE_LIMITED">RATE_LIMITED</option>
                <option value="BLOCKED">BLOCKED</option>
                <option value="SKIPPED_CONSENT">SKIPPED_CONSENT</option>
                <option value="SIMULATED_TEST">SIMULATED_TEST</option>
              </select>
              <button
                type="button"
                onClick={refreshLogs}
                className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Apply Filters
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                Dead-letter: {deadLetterCount}
              </span>
              <button
                type="button"
                onClick={handleExportLogsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV</span>
              </button>
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No notification dispatch records match the current filters yet.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                    <th className="py-2.5 px-3 font-semibold">Event</th>
                    <th className="py-2.5 px-3 font-semibold">Profile · Channel</th>
                    <th className="py-2.5 px-3 font-semibold">Recipient (Redacted)</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold">Diagnostic</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {new Date(row.created_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-900">
                        {row.event_key}
                        {row.is_test && <span className="ml-2 text-sky-700 font-sans">[TEST]</span>}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {row.profile_type} · {row.channel.toUpperCase()} ({row.provider})
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">{row.recipient_masked}</td>
                      <td className={`py-2.5 px-3 font-mono ${statusTextColor(row.status)}`}>{row.status}</td>
                      <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                        {row.error_message || row.provider_message_id || 'OK'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TEMPLATES & AUTHORIZED PREVIEW / TEST SEND CONSOLE */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Template Catalog */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Templates ({filteredTemplates.length})
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTplId(null);
                    setTplForm({
                      event_key: '',
                      profile_type: 'facility',
                      channel: 'sms',
                      category: 'transactional',
                      priority: 'HIGH',
                      name: '',
                      description: '',
                      subject_template: '',
                      template_content: 'AfyaConnect: Ticket {{booking_ref}} ({{service_name}}) requires attention.',
                      required_vars_csv: 'booking_ref, service_name',
                      is_active: true,
                    });
                    setTplModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Template</span>
                </button>
                <select
                  value={tplFilterChannel}
                  onChange={(e) => setTplFilterChannel(e.target.value as any)}
                  className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                >
                  <option value="all">All Channels</option>
                  <option value="email">Email (27)</option>
                  <option value="sms">SMS (13)</option>
                  <option value="whatsapp">WhatsApp (13)</option>
                </select>
                <select
                  value={tplFilterProfile}
                  onChange={(e) => setTplFilterProfile(e.target.value as any)}
                  className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                >
                  <option value="all">All Profiles</option>
                  <option value="facility">Facility (Red)</option>
                  <option value="patient">Patient (Blue/Teal)</option>
                  <option value="courier">Courier (Green)</option>
                  <option value="global">Global</option>
                </select>
              </div>
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {filteredTemplates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`p-3 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                    onClick={() => handleSelectTemplate(tpl)}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{tpl.name}</div>
                      <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                        {tpl.channel.toUpperCase()} · {tpl.profile_type} · {tpl.event_key}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTplId(tpl.id);
                          setTplForm({
                            event_key: tpl.event_key,
                            profile_type: tpl.profile_type,
                            channel: tpl.channel,
                            category: tpl.category,
                            priority: tpl.priority,
                            name: tpl.name,
                            description: tpl.description || '',
                            subject_template: tpl.subject_template || '',
                            template_content: tpl.template_content || '',
                            required_vars_csv: (tpl.required_vars || []).join(', '),
                            is_active: tpl.is_active,
                          });
                          setTplModalOpen(true);
                        }}
                        className="p-1.5 border border-slate-200 rounded bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
                        title="Edit template"
                        aria-label={`Edit ${tpl.name}`}
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      {tpl.is_mandatory ? (
                        <span
                          title="Mandatory security/transactional template cannot be disabled"
                          className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium"
                        >
                          <Lock className="w-3 h-3" />
                          <span>Mandatory</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleTemplate(tpl)}
                          className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                            tpl.is_active
                              ? 'border-emerald-300 text-emerald-700 bg-emerald-50'
                              : 'border-slate-300 text-slate-600 bg-white'
                          }`}
                        >
                          {tpl.is_active ? 'Active' : 'Disabled'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Preview & Test Console */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            {selectedTemplate ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{selectedTemplate.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{selectedTemplate.description}</p>
                    <div className="text-[11px] text-slate-500 font-mono mt-1">
                      Channel: {selectedTemplate.channel.toUpperCase()} · Profile: {selectedTemplate.profile_type} · Category: {selectedTemplate.category} · Priority: {selectedTemplate.priority}
                    </div>
                  </div>
                  {selectedTemplate.is_mandatory && (
                    <button
                      type="button"
                      onClick={() => handleToggleTemplate(selectedTemplate)}
                      className="px-2.5 py-1 border border-slate-200 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
                    >
                      Test Mandatory Lock
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sample Template Variables (JSON)
                  </label>
                  <textarea
                    rows={5}
                    value={varsJson}
                    onChange={(e) => setVarsJson(e.target.value)}
                    className="w-full p-2.5 border border-slate-200 rounded-lg font-mono text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Designated Test Recipient
                    </label>
                    <input
                      type="text"
                      value={testRecipient}
                      onChange={(e) => setTestRecipient(e.target.value)}
                      placeholder={selectedTemplate.channel === 'email' ? 'you@klinik.co.ke' : '254700000001'}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center gap-2 py-2">
                    <input
                      id="nf-safe-test-mode"
                      type="checkbox"
                      checked={testMode}
                      onChange={(e) => setTestMode(e.target.checked)}
                      className="w-4 h-4 rounded"
                    />
                    <label htmlFor="nf-safe-test-mode" className="text-xs text-slate-700 cursor-pointer">
                      Safe Simulation
                    </label>
                  </div>
                  <div className="sm:col-span-4 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handlePreviewTemplate}
                      className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      disabled={sendingTest || !testRecipient.trim()}
                      onClick={handleSendTest}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingTest ? 'Dispatching...' : testMode ? 'Simulate Send' : 'Send Live Test'}</span>
                    </button>
                  </div>
                </div>

                {previewError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{previewError}</span>
                  </div>
                )}

                {previewResult && (
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-between">
                      <span>Rendered Output Preview</span>
                      {selectedTemplate.channel === 'sms' && (
                        <span className="font-mono tabular-nums text-slate-600">
                          {previewResult.length}/160 chars
                        </span>
                      )}
                    </div>
                    {selectedTemplate.channel === 'email' && previewResult.html ? (
                      <div className="p-3 bg-slate-100 space-y-2">
                        <div className="text-xs text-slate-700 bg-white border border-slate-200 rounded px-3 py-2">
                          <span className="font-semibold">Subject:</span> {previewResult.subject} ·{' '}
                          <span className="font-semibold">From:</span> {previewResult.from}
                        </div>
                        <iframe
                          title="AfyaConnect Email Preview"
                          sandbox=""
                          srcDoc={previewResult.html}
                          className="w-full h-96 bg-white border border-slate-200 rounded"
                        />
                      </div>
                    ) : selectedTemplate.channel === 'sms' ? (
                      <div className="p-4 bg-white font-mono text-xs text-slate-900">
                        {previewResult.body}
                      </div>
                    ) : (
                      <div className="p-4 bg-white space-y-2 text-xs">
                        <div className="font-mono text-slate-600">
                          Template: {previewResult.templateName} ({previewResult.languageCode})
                        </div>
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-slate-900">
                          {previewResult.bodyText}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="py-12 text-center text-xs text-slate-500">
                Select a template on the left to inspect variables, preview layout, or send a safe test.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: GLOBAL ESCALATION RULES */}
      {subTab === 'escalation' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-700" />
                Platform SLA &amp; Unacknowledged Alert Escalation Rules
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Controls automatic 15-second background checks for unacknowledged consultations and urgent alerts.
              </p>
            </div>
            <button
              type="button"
              disabled={savingRules}
              onClick={async () => {
                setSavingRules(true);
                setErrorMsg(null);
                setActionBanner(null);
                try {
                  const res = await api.updateSuperAdminEscalationRules(escalationRules);
                  setEscalationRules(res.rules || escalationRules);
                  setActionBanner('Platform escalation rules saved and applied immediately.');
                } catch (err: any) {
                  setErrorMsg(err?.message || 'Failed to save escalation rules.');
                } finally {
                  setSavingRules(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingRules ? 'Saving...' : 'Save Escalation Rules'}</span>
            </button>
          </div>

          <div className="space-y-3">
            {escalationRules.map((rule, idx) => (
              <div key={rule.id} className="p-4 border border-slate-200 rounded-xl space-y-3 text-xs bg-slate-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{rule.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      Category: {rule.event_category} · Priority Filter: {rule.priority_filter}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={rule.sms_on_escalation}
                        onChange={(e) => {
                          const copy = [...escalationRules];
                          copy[idx] = { ...rule, sms_on_escalation: e.target.checked };
                          setEscalationRules(copy);
                        }}
                        className="w-4 h-4 rounded"
                      />
                      <span>Send SMS on L2/L3 Escalation</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={rule.is_active}
                        onChange={(e) => {
                          const copy = [...escalationRules];
                          copy[idx] = { ...rule, is_active: e.target.checked };
                          setEscalationRules(copy);
                        }}
                        className="w-4 h-4 rounded"
                      />
                      <span>Active</span>
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      L1 Reminder (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={rule.reminder_minutes}
                      onChange={(e) => {
                        const copy = [...escalationRules];
                        copy[idx] = { ...rule, reminder_minutes: Math.max(1, Number(e.target.value) || 5) };
                        setEscalationRules(copy);
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      L2 Secondary Contact (min)
                    </label>
                    <input
                      type="number"
                      min={2}
                      value={rule.secondary_minutes}
                      onChange={(e) => {
                        const copy = [...escalationRules];
                        copy[idx] = { ...rule, secondary_minutes: Math.max(2, Number(e.target.value) || 10) };
                        setEscalationRules(copy);
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      L3 Facility Admin (min)
                    </label>
                    <input
                      type="number"
                      min={3}
                      value={rule.admin_escalation_minutes}
                      onChange={(e) => {
                        const copy = [...escalationRules];
                        copy[idx] = { ...rule, admin_escalation_minutes: Math.max(3, Number(e.target.value) || 15) };
                        setEscalationRules(copy);
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Max Escalation Levels
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={3}
                      value={rule.max_escalations}
                      onChange={(e) => {
                        const copy = [...escalationRules];
                        copy[idx] = { ...rule, max_escalations: Math.min(3, Math.max(1, Number(e.target.value) || 3)) };
                        setEscalationRules(copy);
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 6: FACILITY NOTIFICATION SETTINGS INSPECTOR */}
      {subTab === 'facilities' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-slate-700" />
                Facility Notification &amp; MobileSasa SMS Configuration ({facilitySettingsList.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Cross-tenant governance snapshot of facility SMS opt-ins, escalation contacts, and scoped recipients.
              </p>
            </div>
          </div>

          {facilitySettingsList.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
              No facility notification settings configured yet.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">Facility</th>
                    <th className="py-2.5 px-3 font-semibold">In-App / SMS</th>
                    <th className="py-2.5 px-3 font-semibold">Primary Contact</th>
                    <th className="py-2.5 px-3 font-semibold">Secondary Contact</th>
                    <th className="py-2.5 px-3 font-semibold">Extra SMS Phones</th>
                    <th className="py-2.5 px-3 font-semibold">SLA Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {facilitySettingsList.map((f) => (
                    <tr key={f.facility_id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{f.facility_name || f.facility_id}</div>
                        <div className="text-[11px] font-mono text-slate-400">{f.facility_id}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono">
                        {f.in_app_enabled ? 'In-App ON' : 'In-App OFF'} ·{' '}
                        {f.sms_enabled ? 'SMS ON' : 'SMS OFF'}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800">{f.primary_contact_name || 'Auto-Facility'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{f.primary_contact_phone || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800">{f.secondary_contact_name || '—'}</div>
                        <div className="text-[11px] font-mono text-slate-500">{f.secondary_contact_phone || '—'}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                        {(f.sms_recipient_phones || []).length} phone(s)
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">
                        {f.escalation_override?.enabled
                          ? `${f.escalation_override.reminder_minutes}m/${f.escalation_override.secondary_minutes}m/${f.escalation_override.admin_escalation_minutes}m`
                          : 'Platform Default'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: ESCALATION & DELIVERY AUDIT LOGS */}
      {subTab === 'audit' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-rose-600" />
              Escalation Trail ({escalationLogs.length})
            </h3>
            {escalationLogs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                No SLA escalations triggered yet.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Time</th>
                      <th className="py-2 px-3 font-semibold">Facility</th>
                      <th className="py-2 px-3 font-semibold">Ref</th>
                      <th className="py-2 px-3 font-semibold">Level</th>
                      <th className="py-2 px-3 font-semibold">Target</th>
                      <th className="py-2 px-3 font-semibold">Channel</th>
                      <th className="py-2 px-3 font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {escalationLogs.map((el) => (
                      <tr key={el.id}>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {new Date(el.created_at).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-700">{el.facility_id || 'platform'}</td>
                        <td className="py-2 px-3 font-mono text-slate-900">{el.reference_number || el.notification_id}</td>
                        <td className="py-2 px-3 font-mono font-bold text-rose-700">L{el.escalation_level}</td>
                        <td className="py-2 px-3 text-slate-700">
                          {el.target_role} {el.target_phone_masked ? `· ${el.target_phone_masked}` : ''}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600">{el.channel}</td>
                        <td className="py-2 px-3 text-slate-600">{el.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Failed Deliveries &amp; Retry Queue ({deliveryFailures.length} failed · {deadLetterJobs.length} dead-letter)
            </h3>
            {deliveryFailures.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                Zero failed dispatches in the last 30 days.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Timestamp</th>
                      <th className="py-2 px-3 font-semibold">Event · Channel</th>
                      <th className="py-2 px-3 font-semibold">Recipient</th>
                      <th className="py-2 px-3 font-semibold">Error</th>
                      <th className="py-2 px-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {deliveryFailures.map((df) => (
                      <tr key={df.id}>
                        <td className="py-2 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {new Date(df.created_at).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-800">
                          {df.event_key} · {df.channel.toUpperCase()}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-700">{df.recipient_masked}</td>
                        <td className="py-2 px-3 text-rose-700">{df.error_message || df.error_code || 'FAILED'}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const r = await api.retrySuperAdminNotificationLog(df.id);
                                setActionBanner(r.ok ? 'Retry dispatched.' : `Retry failed: ${r.error || 'Error'}`);
                                await loadOverview(false);
                              } catch (err: any) {
                                setErrorMsg(err?.message || 'Retry failed');
                              }
                            }}
                            className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Retry
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE / EDIT TEMPLATE MODAL */}
      {tplModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editingTplId ? 'Edit Notification Template' : 'Create Notification Template'}
              </h3>
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Template Name *</label>
                <input
                  type="text"
                  value={tplForm.name}
                  onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })}
                  placeholder="e.g. Urgent Consultation SMS"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Event Key *</label>
                <input
                  type="text"
                  value={tplForm.event_key}
                  disabled={Boolean(editingTplId)}
                  onChange={(e) => setTplForm({ ...tplForm, event_key: e.target.value })}
                  placeholder="e.g. consultation_urgent"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Channel</label>
                <select
                  value={tplForm.channel}
                  disabled={Boolean(editingTplId)}
                  onChange={(e) => setTplForm({ ...tplForm, channel: e.target.value as any })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
                >
                  <option value="sms">SMS (MobileSasa)</option>
                  <option value="email">Email (Truehost SMTP)</option>
                  <option value="whatsapp">WhatsApp Cloud</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Profile Type</label>
                <select
                  value={tplForm.profile_type}
                  onChange={(e) => setTplForm({ ...tplForm, profile_type: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="facility">Facility</option>
                  <option value="patient">Patient</option>
                  <option value="courier">Courier</option>
                  <option value="global">Global</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={tplForm.priority}
                  onChange={(e) => setTplForm({ ...tplForm, priority: e.target.value })}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="LOW">LOW</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Required Variables (CSV)</label>
                <input
                  type="text"
                  value={tplForm.required_vars_csv}
                  onChange={(e) => setTplForm({ ...tplForm, required_vars_csv: e.target.value })}
                  placeholder="booking_ref, service_name"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            {tplForm.channel === 'email' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Subject Template</label>
                <input
                  type="text"
                  value={tplForm.subject_template}
                  onChange={(e) => setTplForm({ ...tplForm, subject_template: e.target.value })}
                  placeholder="AfyaConnect Alert: {{booking_ref}}"
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Template Body ({'{{variable}}'} placeholders supported · Zero PHI in SMS)
              </label>
              <textarea
                rows={4}
                value={tplForm.template_content}
                onChange={(e) => setTplForm({ ...tplForm, template_content: e.target.value })}
                className="w-full p-2.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Description</label>
              <input
                type="text"
                value={tplForm.description}
                onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })}
                className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplForm.is_active}
                  onChange={(e) => setTplForm({ ...tplForm, is_active: e.target.checked })}
                  className="w-4 h-4 rounded"
                />
                <span>Template Active</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTplModalOpen(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingTpl || !tplForm.event_key.trim() || !tplForm.name.trim()}
                  onClick={async () => {
                    setSavingTpl(true);
                    setErrorMsg(null);
                    try {
                      const reqVars = tplForm.required_vars_csv
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const payload = {
                        event_key: tplForm.event_key.trim(),
                        profile_type: tplForm.profile_type,
                        channel: tplForm.channel,
                        category: tplForm.category,
                        priority: tplForm.priority,
                        name: tplForm.name.trim(),
                        description: tplForm.description.trim(),
                        subject_template: tplForm.subject_template.trim() || undefined,
                        template_content: tplForm.template_content.trim() || undefined,
                        required_vars: reqVars,
                        is_active: tplForm.is_active,
                      };
                      const res = editingTplId
                        ? await api.updateSuperAdminNotificationTemplate(editingTplId, payload)
                        : await api.createSuperAdminNotificationTemplate(payload);
                      setActionBanner(
                        editingTplId
                          ? `Template "${res.template?.name || payload.name}" updated.`
                          : `Template "${res.template?.name || payload.name}" created.`
                      );
                      setTplModalOpen(false);
                      await loadOverview(false);
                    } catch (err: any) {
                      setErrorMsg(err?.message || 'Unable to save template.');
                    } finally {
                      setSavingTpl(false);
                    }
                  }}
                  className="px-4 py-1.5 bg-slate-900 text-white rounded-lg font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingTpl ? 'Saving...' : editingTplId ? 'Save Changes' : 'Create Template'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
