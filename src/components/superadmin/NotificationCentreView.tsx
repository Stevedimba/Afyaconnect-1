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
  | 'providers'
  | 'logs'
  | 'templates'
  | 'escalation'
  | 'facilities'
  | 'audit';

interface ProviderSnapshot {
  provider: 'resend' | 'mobilesasa' | 'whatsapp';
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
    email: 27,
    sms: 13,
    whatsapp: 13,
  });
  const [senderConfig, setSenderConfig] = useState<any>(null);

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
      const [ov, logsRes, tplRes, rulesRes, facRes, auditRes] = await Promise.all([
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
            Central routing governance · Resend ({catalogCounts.email} emails) · MobileSasa Primary SMS ({catalogCounts.sms}) · WhatsApp Cloud ({catalogCounts.whatsapp})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'overview', label: 'Overview KPIs' },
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
                            ? 'Email (Resend)'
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
                    {senderConfig?.mail_from_name || 'AfyaConnect by Klinik'} &lt;{senderConfig?.mail_from_address || 'noreply@klinik.co.ke'}&gt;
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
                <option value="email">Email (Resend)</option>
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
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-5 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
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
                  <option value="email">Email (Resend)</option>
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
