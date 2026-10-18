import React, { useState, useEffect } from 'react';
import {
  Sliders,
  ShieldCheck,
  Radio,
  Copy,
  Check,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
  Server,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Terminal,
  Activity,
  Layers,
} from 'lucide-react';
import {
  PharmacyTelephonyConfig,
  TelephonyWebhookEvent,
  UserSession,
} from '../../types';
import { api } from '../../services/api';

interface TelephonyConfigViewProps {
  pharmacyId?: string;
  currentUser: UserSession;
  config: (PharmacyTelephonyConfig & { authcode_masked?: string; is_configured?: boolean }) | null;
  onConfigUpdated: () => void;
}

export const TelephonyConfigView: React.FC<TelephonyConfigViewProps> = ({
  pharmacyId,
  currentUser,
  config,
  onConfigUpdated,
}) => {
  const [deskphone, setDeskphone] = useState(config?.deskphone || '+254 20 790 0000');
  const [authcode, setAuthcode] = useState('');
  const [showAuthcode, setShowAuthcode] = useState(false);
  const [clickToCallEndpoint, setClickToCallEndpoint] = useState(
    config?.click_to_call_endpoint || 'https://indiavoice.rpdigitalphone.com/api/click_to_call_v2'
  );
  const [surveyEndpoint, setSurveyEndpoint] = useState(
    config?.survey_broadcast_endpoint || 'https://indiavoice.rpdigitalphone.com/api/auto_survey_v2'
  );
  const [liveCallEndpoint, setLiveCallEndpoint] = useState(
    config?.live_call_endpoint || 'https://indiavoice.rpdigitphone.com/api/live_call'
  );
  const [callListEndpoint, setCallListEndpoint] = useState(
    config?.call_list_endpoint || 'https://indiavoice.rpdigitalphone.com/api/call_list'
  );
  const [browserPhoneBase, setBrowserPhoneBase] = useState(
    config?.browser_phone_base_url || 'https://kenyavoice.rpdigitalphone.com/Browser-Phone/Phone/indexNew.php'
  );
  const [defaultWaitTime, setDefaultWaitTime] = useState(config?.default_wait_time || 30);
  const [defaultCallLimit, setDefaultCallLimit] = useState(config?.default_call_limit || 1800);
  const [allowlistDomains, setAllowlistDomains] = useState<string>(
    config?.recording_allowlist_domains?.join(', ') ||
      'indiavoice.rpdigitalphone.com, kenyavoice.rpdigitalphone.com, rpdigitalphone.com, afyaconnect.co.ke'
  );

  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Webhook events state
  const [webhookEvents, setWebhookEvents] = useState<TelephonyWebhookEvent[]>([]);
  const [loadingWebhooks, setLoadingWebhooks] = useState(false);
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);

  // Webhook simulation state
  const [simStatus, setSimStatus] = useState<'ANSWER' | 'BUSY' | 'ABANDONMENT' | 'COMPLETED'>('ANSWER');
  const [simDuration, setSimDuration] = useState(145);
  const [simDestination, setSimDestination] = useState('+254 712 345 678');
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<any>(null);

  const effectivePharmacyId = pharmacyId || currentUser.pharmacy_id;
  const webhookUrl = `${window.location.origin}/api/telephony/webhook?pharmacy_id=${effectivePharmacyId}`;

  useEffect(() => {
    if (config) {
      setDeskphone(config.deskphone);
      setClickToCallEndpoint(config.click_to_call_endpoint);
      setSurveyEndpoint(config.survey_broadcast_endpoint);
      setLiveCallEndpoint(config.live_call_endpoint);
      setCallListEndpoint(config.call_list_endpoint);
      setBrowserPhoneBase(config.browser_phone_base_url);
      setDefaultWaitTime(config.default_wait_time);
      setDefaultCallLimit(config.default_call_limit);
      if (config.recording_allowlist_domains) {
        setAllowlistDomains(config.recording_allowlist_domains.join(', '));
      }
    }
    loadWebhookEvents();
  }, [config, effectivePharmacyId]);

  const loadWebhookEvents = async () => {
    try {
      setLoadingWebhooks(true);
      const evs = await api.getTelephonyWebhookEvents(effectivePharmacyId);
      setWebhookEvents(evs || []);
    } catch (err: any) {
      console.warn('Could not load webhook events', err);
    } finally {
      setLoadingWebhooks(false);
    }
  };

  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      setSaveFeedback(null);

      const parsedDomains = allowlistDomains
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);

      const updatePayload: any = {
        pharmacy_id: effectivePharmacyId,
        deskphone: deskphone.trim(),
        click_to_call_endpoint: clickToCallEndpoint.trim(),
        survey_broadcast_endpoint: surveyEndpoint.trim(),
        live_call_endpoint: liveCallEndpoint.trim(),
        call_list_endpoint: callListEndpoint.trim(),
        browser_phone_base_url: browserPhoneBase.trim(),
        default_wait_time: Number(defaultWaitTime),
        default_call_limit: Number(defaultCallLimit),
        recording_allowlist_domains: parsedDomains,
      };

      if (authcode.trim()) {
        updatePayload.authcode = authcode.trim();
      }

      await api.updateTelephonyConfig(updatePayload);
      setSaveFeedback({ type: 'success', message: 'Telephony configuration saved & tenant-isolated.' });
      setAuthcode('');
      setShowAuthcode(false);
      onConfigUpdated();
    } catch (err: any) {
      setSaveFeedback({ type: 'error', message: err.message || 'Failed to save configuration' });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyWebhookUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhookUrl(true);
    setTimeout(() => setCopiedWebhookUrl(false), 2000);
  };

  const handleSimulateWebhook = async () => {
    try {
      setSimulating(true);
      setSimResult(null);

      const callSid = `SID-SIM-${Date.now()}`;
      const payload = {
        SourceNumber: config?.deskphone || '+254207900000',
        Destination_Number: simDestination.replace(/[\s\-\(\)]/g, ''),
        'Dial Whom Number': simDestination.replace(/[\s\-\(\)]/g, ''),
        Call_Duration: simStatus === 'ANSWER' || simStatus === 'COMPLETED' ? simDuration : 0,
        coins: 1,
        Status: simStatus,
        StartTime: new Date(Date.now() - simDuration * 1000).toISOString(),
        End_Time: new Date().toISOString(),
        Call_Sid: callSid,
        CallRecordingUrl:
          simStatus === 'ANSWER' || simStatus === 'COMPLETED'
            ? `https://kenyavoice.rpdigitalphone.com/recordings/rec_sim_${Date.now()}.wav`
            : undefined,
        Direction: 'outbound',
        pharmacy_id: effectivePharmacyId,
      };

      const res = await api.simulateTelephonyWebhook(payload, {
        'x-webhook-secret': config?.webhook_secret || 'test_secret',
      });

      setSimResult({
        success: true,
        message: `Webhook simulated! Event ID: ${res.event_id}. Call record synchronized into history.`,
      });

      await loadWebhookEvents();
      onConfigUpdated();
    } catch (err: any) {
      setSimResult({ success: false, message: `Simulation failed: ${err.message}` });
    } finally {
      setSimulating(false);
    }
  };

  const isSuperAdmin = currentUser.role === 'superadmin';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <span>RP Digital Cloud Telephony Architecture & Webhooks</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Tenant Isolated
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure assigned DIDs, secure endpoint routing, recording domain allowlists, and webhook receivers.
          </p>
        </div>

        <button
          onClick={handleSaveConfig}
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md transition-all active:scale-[0.99] disabled:opacity-50 flex items-center gap-2"
        >
          {saving ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Save Telephony Configuration</span>
            </>
          )}
        </button>
      </div>

      {saveFeedback && (
        <div
          className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
            saveFeedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {saveFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          )}
          <span>{saveFeedback.message}</span>
        </div>
      )}

      {/* Main Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Account Credentials & DID */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Radio className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Assigned DID & Account Credentials
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assigned Facility Deskphone / DID <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={deskphone}
                onChange={(e) => setDeskphone(e.target.value)}
                placeholder="+254 20 790 0000"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-medium outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[10px] text-slate-400 mt-1">E.164 compliant virtual DID number provisioned with RP Digital.</p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Account Authcode Key
                </label>
                <span className="text-[10px] text-slate-400 font-mono">
                  {config?.authcode_masked ? `Masked: ${config.authcode_masked}` : 'Not configured'}
                </span>
              </div>
              <div className="relative">
                <input
                  type={showAuthcode ? 'text' : 'password'}
                  value={authcode}
                  onChange={(e) => setAuthcode(e.target.value)}
                  placeholder={config?.authcode_masked || 'Enter new RP Digital authcode'}
                  disabled={!isSuperAdmin}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowAuthcode(!showAuthcode)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showAuthcode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {isSuperAdmin
                  ? 'SuperAdmin privilege: Submit new plaintext key to update provider credentials.'
                  : 'Masked for security. Contact platform SuperAdmin to rotate credentials.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Ring Timeout (s)
                </label>
                <input
                  type="number"
                  min="10"
                  max="60"
                  value={defaultWaitTime}
                  onChange={(e) => setDefaultWaitTime(Number(e.target.value))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Call Limit (s)
                </label>
                <input
                  type="number"
                  min="60"
                  max="3600"
                  value={defaultCallLimit}
                  onChange={(e) => setDefaultCallLimit(Number(e.target.value))}
                  className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Security & Recording Allowlist */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Security & Recording Domain Allowlist
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Approved Recording Domains (Comma Separated)
              </label>
              <textarea
                rows={2}
                value={allowlistDomains}
                onChange={(e) => setAllowlistDomains(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Zero-trust policy: Audio recordings outside these domains are strictly blocked from playback.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200">
              <span className="font-bold text-slate-800 block">Outbound IP & Peering Checklist</span>
              <ul className="text-[11px] text-slate-600 space-y-1">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span>Outbound Static IP: 52.59.50.79 whitelisted at carrier interconnect</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span>SIP Port 5060 / 5061 allowed for voice signaling</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  <span>RTP Audio Media UDP range (10000-20000) peering confirmed</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* API Endpoints Configuration */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <Server className="w-4 h-4 text-purple-600" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            RP Digital Documented API Endpoints
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Click-to-Call Endpoint (v2)</label>
            <input
              type="text"
              value={clickToCallEndpoint}
              onChange={(e) => setClickToCallEndpoint(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Automated Voice Broadcast (auto_survey_v2)</label>
            <input
              type="text"
              value={surveyEndpoint}
              onChange={(e) => setSurveyEndpoint(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Live Call Monitoring Endpoint</label>
            <input
              type="text"
              value={liveCallEndpoint}
              onChange={(e) => setLiveCallEndpoint(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Call List Log Retrieval Endpoint</label>
            <input
              type="text"
              value={callListEndpoint}
              onChange={(e) => setCallListEndpoint(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">Browser-Phone WebRTC Base URL</label>
            <input
              type="text"
              value={browserPhoneBase}
              onChange={(e) => setBrowserPhoneBase(e.target.value)}
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg font-mono text-[11px]"
            />
          </div>
        </div>
      </div>

      {/* Webhook Configuration & Testing Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Provider Webhook Receiver & Status Synchronization
            </h3>
          </div>
          <span className="text-[10px] text-slate-500 font-mono">Deduplication Hash Active</span>
        </div>

        {/* Webhook URL Display */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Account Webhook Callback URL:</span>
            <button
              onClick={handleCopyWebhookUrl}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1"
            >
              {copiedWebhookUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedWebhookUrl ? 'Copied' : 'Copy Webhook URL'}</span>
            </button>
          </div>
          <div className="p-2 bg-white border border-slate-200 rounded-lg font-mono text-xs text-slate-800 break-all select-all">
            {webhookUrl}
          </div>
          <p className="text-[10px] text-slate-500">
            Configure this URL in your RP Digital admin account to receive real-time call disposition events.
          </p>
        </div>

        {/* Interactive Webhook Simulator */}
        <div className="p-4 bg-gradient-to-r from-amber-50/50 to-orange-50/50 border border-amber-200 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-amber-700" />
              <span>Simulate Inbound RP Digital Webhook Event</span>
            </h4>
            <span className="text-[10px] text-amber-800">Test Real-time Status Sync</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Incoming Status</label>
              <select
                value={simStatus}
                onChange={(e) => setSimStatus(e.target.value as any)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ANSWER">ANSWER (Successful bridge)</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="BUSY">BUSY (Line engaged)</option>
                <option value="ABANDONMENT">ABANDONMENT (Caller hung up)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Destination Number</label>
              <input
                type="text"
                value={simDestination}
                onChange={(e) => setSimDestination(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Duration (Seconds)</label>
              <input
                type="number"
                value={simDuration}
                onChange={(e) => setSimDuration(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[10px] text-slate-500">
              Validates signature, deduplicates event hash, and updates call record.
            </span>
            <button
              onClick={handleSimulateWebhook}
              disabled={simulating}
              className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{simulating ? 'Processing Webhook...' : 'Simulate Webhook Dispatch'}</span>
            </button>
          </div>

          {simResult && (
            <div
              className={`p-2.5 rounded-lg text-xs font-medium border ${
                simResult.success
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {simResult.message}
            </div>
          )}
        </div>

        {/* Webhook Events Stream */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Incoming Webhook Audit Trail ({webhookEvents.length} events logged)</span>
            <button
              onClick={loadWebhookEvents}
              className="text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Refresh Events</span>
            </button>
          </div>

          {webhookEvents.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
              No webhook events received yet. Use the simulator above to test incoming events.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {webhookEvents.slice(0, 10).map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono space-y-1"
                >
                  <div className="flex items-center justify-between font-sans">
                    <span className="font-bold text-slate-900">{ev.event_id}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(ev.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600">
                    <div>Status: <strong className="text-slate-800">{ev.status}</strong></div>
                    <div>Duration: <strong>{ev.call_duration || 0}s</strong></div>
                    <div>Destination: <strong>{ev.destination_number}</strong></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
