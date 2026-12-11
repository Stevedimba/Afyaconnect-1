import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Eye,
  Lock,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';

type SubTab = 'overview' | 'providers' | 'logs' | 'templates';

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
  const [providers, setProviders] = useState<ProviderSnapshot[]>([]);
  const [catalogCounts, setCatalogCounts] = useState<{ email: number; sms: number; whatsapp: number }>({
    email: 27,
    sms: 13,
    whatsapp: 13,
  });
  const [senderConfig, setSenderConfig] = useState<any>(null);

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

  const loadOverview = async (verifyProviders = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ov, logsRes, tplRes] = await Promise.all([
        api.getSuperAdminNotificationsOverview({ period, verify: verifyProviders }),
        api.getSuperAdminNotificationLogs({
          period,
          channel: logChannel,
          status: logStatus,
          profile: logProfile,
          search: logSearch,
        }),
        api.getSuperAdminNotificationTemplates(),
      ]);
      setMetrics(ov.metrics);
      setProviders(ov.providers || []);
      if (ov.catalog_counts) setCatalogCounts(ov.catalog_counts);
      setSenderConfig(ov.sender_config || null);
      setLogs(logsRes.logs || []);
      setDeadLetterCount((logsRes.dead_letter_jobs || []).length);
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
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'overview', label: 'Overview KPIs' },
                { id: 'providers', label: 'Provider Health' },
                { id: 'logs', label: 'Delivery Logs' },
                { id: 'templates', label: 'Templates & Test' },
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
              <div className="text-xs text-slate-500 font-medium">Total Dispatched</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {metrics?.total_sent ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500">Email · SMS · WhatsApp</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Delivery Rate</div>
              <div className="mt-1.5 text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {metrics?.delivery_rate_pct ?? 0}%
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                {metrics?.delivered ?? 0} confirmed · {metrics?.failed ?? 0} failed
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Security Shield Blocks</div>
              <div className="mt-1.5 text-2xl font-bold text-amber-700 font-mono tabular-nums">
                {metrics?.blocked_or_rate_limited ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500">Rate limits · PHI guards · Consent</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500 font-medium">Queue &amp; Dead-Letter</div>
              <div className="mt-1.5 text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {metrics?.queued_count ?? 0} / {metrics?.dead_letter_count ?? 0}
              </div>
              <div className="mt-1 text-xs text-slate-500">Pending retries / Dead-letter</div>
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
              <div className="flex items-center gap-1.5">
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
                    <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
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
    </div>
  );
};
