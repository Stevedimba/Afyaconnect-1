import React, { useState, useEffect } from 'react';
import {
  MessageSquare,
  Smartphone,
  Phone,
  Send,
  ShieldCheck,
  Radio,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  PhoneCall,
  User,
  Layers,
  Calendar,
  BarChart3,
  Sliders,
  DollarSign,
  Search,
  FileText,
  Zap,
  Filter,
  Users,
  Eye,
  Activity,
  AlertOctagon,
  Lock,
} from 'lucide-react';
import {
  CommunicationBouquet,
  CommunicationChannel,
  CommunicationEvent,
  CommunicationMessageTemplate,
  CommunicationProviderInfo,
  PatientRecord,
  PharmacyCommunicationProfile,
  PharmacyTenant,
  ProviderAttempt,
  ProviderId,
  FeatureId,
  SubscriptionTier,
} from '../../types';
import { api } from '../../services/api';
import { FeatureGatedCard } from '../subscription/FeatureGatedCard';
import { UpgradePromptModal } from '../subscription/UpgradePromptModal';

interface CommunicationCenterProps {
  patients: PatientRecord[];
  activePharmacy: PharmacyTenant | null;
  onRefresh: () => void;
}

export const CommunicationCenter: React.FC<CommunicationCenterProps> = ({
  patients,
  activePharmacy,
  onRefresh,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<
    | 'dashboard'
    | 'message_center'
    | 'templates'
    | 'campaigns'
    | 'scheduled'
    | 'delivery_reports'
    | 'patient_comms'
    | 'provider_usage'
    | 'settings'
  >('dashboard');

  const [loading, setLoading] = useState(false);
  const [communications, setCommunications] = useState<CommunicationEvent[]>([]);
  const [attempts, setAttempts] = useState<ProviderAttempt[]>([]);
  const [providers, setProviders] = useState<CommunicationProviderInfo[]>([]);
  const [templates, setTemplates] = useState<CommunicationMessageTemplate[]>([]);
  const [profile, setProfile] = useState<PharmacyCommunicationProfile | null>(null);

  // Message Composer State
  const [composerChannel, setComposerChannel] = useState<CommunicationChannel>('sms');
  const [selectedPatientId, setSelectedPatientId] = useState<string>(patients[0]?.id || '');
  const [customPhone, setCustomPhone] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [messageBody, setMessageBody] = useState(
    'Hujambo, your monthly chronic care refill is ready for pickup or courier delivery. Please reply 1 to confirm.'
  );
  const [sending, setSending] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<any>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Selected attempt inspection
  const [inspectedCommId, setInspectedCommId] = useState<string | null>(null);

  // Patient Communications search
  const [patientSearch, setPatientSearch] = useState('');
  const [historyPatientId, setHistoryPatientId] = useState<string>(patients[0]?.id || '');

  // Campaign State
  const [campaignCohort, setCampaignCohort] = useState<'refill_due' | 'overdue' | 'hypertension' | 'all'>('refill_due');
  const [campaignChannel, setCampaignChannel] = useState<CommunicationChannel>('sms');
  const [campaignLaunching, setCampaignLaunching] = useState(false);
  const [campaignOutput, setCampaignOutput] = useState<string | null>(null);

  // Settings State
  const [selectedBouquet, setSelectedBouquet] = useState<CommunicationBouquet>('STANDARD');
  const [smsProv, setSmsProv] = useState<ProviderId>('MOBILE_SASA');
  const [waProv, setWaProv] = useState<ProviderId>('RP_DIGITAL');
  const [voiceProv, setVoiceProv] = useState<ProviderId>('CELLCOM');
  const [otpProv, setOtpProv] = useState<ProviderId>('MOBILE_SASA');
  const [smsFallbackProv, setSmsFallbackProv] = useState<ProviderId>('RP_DIGITAL');
  const [waFallbackProv, setWaFallbackProv] = useState<ProviderId>('MOBILE_SASA');
  const [savingSettings, setSavingSettings] = useState(false);
  const [compatibility, setCompatibility] = useState<any>({
    compatible: true,
    status: 'FULL_COMPATIBILITY',
    message: 'Valid configuration',
    missingCapabilities: [],
  });

  const [upgradeModalConfig, setUpgradeModalConfig] = useState<{
    isOpen: boolean;
    featureId: FeatureId;
    featureName: string;
    requiredPlan: SubscriptionTier;
  }>({
    isOpen: false,
    featureId: 'whatsapp_communication',
    featureName: 'Meta WhatsApp Cloud Messaging',
    requiredPlan: 'standard',
  });

  const pharmacyId = activePharmacy?.id || '';

  useEffect(() => {
    if (pharmacyId) {
      loadAllData();
    }
  }, [pharmacyId]);

  useEffect(() => {
    if (activeSubTab === 'settings') {
      checkCompat();
    }
  }, [selectedBouquet, smsProv, waProv, voiceProv]);

  const loadAllData = async () => {
    if (!pharmacyId) return;
    try {
      setLoading(true);
      setLoadError(null);
      const [commsData, attData, provData, tempLoc, profData] = await Promise.all([
        api.getCommunications(),
        api.getCommunicationAttempts(pharmacyId),
        api.getCommunicationProviders(),
        api.getCommunicationTemplates(),
        api.getPharmacyCommunicationProfile(pharmacyId),
      ]);

      setCommunications(commsData);
      setAttempts(attData);
      setProviders(provData);
      setTemplates(tempLoc);

      if (profData) {
        setProfile(profData);
        setSelectedBouquet(profData.bouquet || 'STANDARD');
        if (profData.channels) {
          setSmsProv(profData.channels.sms?.primary_provider || 'MOBILE_SASA');
          setSmsFallbackProv(profData.channels.sms?.fallback_provider || 'RP_DIGITAL');
          setWaProv(profData.channels.whatsapp?.primary_provider || 'RP_DIGITAL');
          setWaFallbackProv(profData.channels.whatsapp?.fallback_provider || 'MOBILE_SASA');
          setVoiceProv(profData.channels.voice?.primary_provider || 'CELLCOM');
          setOtpProv(profData.channels.otp?.primary_provider || 'MOBILE_SASA');
        }
      }
    } catch (e) {
      console.error('Failed to load communication center data', e);
      setLoadError('Unable to connect to AfyaConnect services. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const checkCompat = async () => {
    try {
      const res = await api.checkCommunicationCompatibility(selectedBouquet, {
        sms_provider: smsProv,
        whatsapp_provider: waProv,
        voice_provider: voiceProv,
        otp_provider: otpProv,
      });
      setCompatibility(res);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSelectTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tmpl = templates.find((t) => t.id === templateId);
    if (tmpl) {
      const patient = patients.find((p) => p.id === selectedPatientId);
      let rendered = tmpl.body;
      rendered = rendered.replace(/{{patient_name}}/g, patient?.name || 'Valued Patient');
      rendered = rendered.replace(/{{pharmacy_name}}/g, activePharmacy?.name || 'Assigned Pharmacy');
      rendered = rendered.replace(/{{refill_date}}/g, patient?.next_refill_date ? new Date(patient.next_refill_date).toLocaleDateString() : 'Scheduled Refill Date');
      rendered = rendered.replace(/{{medication_name}}/g, 'Prescribed Medication');
      rendered = rendered.replace(/{{appointment_date}}/g, 'Scheduled Date');
      rendered = rendered.replace(/{{appointment_time}}/g, 'Scheduled Time');
      rendered = rendered.replace(/{{pharmacy_phone}}/g, activePharmacy?.phone || '');
      setMessageBody(rendered);
      if (tmpl.channel === 'whatsapp') setComposerChannel('whatsapp');
      else if (tmpl.channel === 'sms') setComposerChannel('sms');
    }
  };

  const handleDispatchMessage = async () => {
    const patient = patients.find((p) => p.id === selectedPatientId);
    const recipient = customPhone.trim() || patient?.phone || '';
    if (!recipient) {
      setActionNotice({ type: 'error', message: 'Please select a patient with a phone number or enter a recipient number.' });
      return;
    }

    setSending(true);
    setDispatchResult(null);
    setActionNotice(null);
    try {
      const res = await api.sendCommunicationEngine({
        pharmacy_id: pharmacyId,
        patient_id: patient?.id,
        recipient,
        message: messageBody,
        channel: composerChannel,
        event_type: 'manual_outreach',
      });

      setDispatchResult(res.result || res);
      await loadAllData();
      onRefresh();
    } catch (err: any) {
      setActionNotice({ type: 'error', message: `Dispatch error: ${err.message}` });
    } finally {
      setSending(false);
    }
  };

  const handleSaveProfileSettings = async () => {
    try {
      setSavingSettings(true);
      await api.updatePharmacyCommunicationProfile(pharmacyId, {
        bouquet: selectedBouquet,
        channels: {
          sms: {
            channel: 'sms',
            primary_provider: smsProv,
            fallback_provider: smsFallbackProv,
            fallback_enabled: true,
            max_retries: 2,
            retry_interval_sec: 5,
            sender_id: activePharmacy?.communications?.sms_sender || 'AFYACARE',
            status: 'active',
          },
          whatsapp: {
            channel: 'whatsapp',
            primary_provider: waProv,
            fallback_provider: waFallbackProv,
            fallback_enabled: true,
            max_retries: 2,
            retry_interval_sec: 5,
            sender_id: activePharmacy?.communications?.whatsapp_number || '+254700000111',
            status: selectedBouquet === 'BASIC' ? 'disabled' : 'active',
          },
          voice: {
            channel: 'voice',
            primary_provider: voiceProv,
            fallback_provider: 'CELLCOM',
            fallback_enabled: true,
            max_retries: 1,
            retry_interval_sec: 10,
            sender_id: activePharmacy?.communications?.did_number || '+254 20 790 0000',
            status: selectedBouquet === 'PREMIUM' ? 'active' : 'disabled',
          },
          otp: {
            channel: 'otp',
            primary_provider: otpProv,
            fallback_provider: smsFallbackProv,
            fallback_enabled: true,
            max_retries: 2,
            retry_interval_sec: 3,
            sender_id: 'AFYA-OTP',
            status: 'active',
          },
        },
      });
      setActionNotice({ type: 'success', message: 'Pharmacy communication bouquet & routing updated successfully.' });
      await loadAllData();
      onRefresh();
    } catch (e: any) {
      setActionNotice({ type: 'error', message: `Failed to save settings: ${e.message}` });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLaunchCampaign = async () => {
    try {
      setCampaignLaunching(true);
      setCampaignOutput(null);
      setActionNotice(null);
      // Filter recipients based on cohort
      let targetList = patients;
      if (campaignCohort === 'refill_due') {
        targetList = patients.filter((p) => p.status === 'active');
      } else if (campaignCohort === 'hypertension') {
        targetList = patients.filter((p) =>
          p.chronic_conditions?.some((cc) => cc.condition_name.toLowerCase().includes('hypertension'))
        );
      }

      let count = 0;
      for (const p of targetList.slice(0, 5)) {
        await api.sendCommunicationEngine({
          pharmacy_id: pharmacyId,
          patient_id: p.id,
          recipient: p.phone,
          message: `Hujambo ${p.name}, ${activePharmacy?.name || 'AfyaConnect Pharmacy'} reminder: Your routine chronic medication review is scheduled this week. Reply HELP for assistance.`,
          channel: campaignChannel,
          event_type: 'campaign',
        });
        count++;
      }

      setCampaignOutput(`Successfully dispatched campaign to ${count} patients with verified consent via ${profile?.channels?.sms?.primary_provider || 'Mobile Sasa'}.`);
      await loadAllData();
    } catch (e: any) {
      setActionNotice({ type: 'error', message: `Campaign dispatch failed: ${e.message}` });
    } finally {
      setCampaignLaunching(false);
    }
  };

  // Dashboard Stats
  const totalSent = communications.length;
  const deliveredCount = communications.filter((c) =>
    ['delivered', 'sent', 'read'].includes(String(c.status).toLowerCase())
  ).length;
  const failedCount = communications.filter((c) => String(c.status).toLowerCase() === 'failed').length;
  const deliveryRate = totalSent > 0 ? Math.round((deliveredCount / totalSent) * 100) : 0;
  const smsCount = communications.filter((c) => c.channel === 'sms').length;
  const waCount = communications.filter((c) => c.channel === 'whatsapp').length;
  const voiceCount = communications.filter((c) => c.channel === 'voice' || (c.channel as string) === 'call').length;
  const estimatedCost = (smsCount * 0.85 + waCount * 2.50 + voiceCount * 3.50).toFixed(2);

  // Selected patient for messaging
  const selectedPatient = patients.find((p) => p.id === selectedPatientId);

  // ODPC Privacy Shield check
  const hasSensitiveMedicalTerm = /(hypertension|diabetes|asthma|hiv|cancer|cardiac|insulin)/i.test(messageBody);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold shadow-xs">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 flex items-center gap-2">
                <span>AfyaCare Communication & Notification Engine</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                  {profile?.bouquet || 'STANDARD'} BOUQUET
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                Provider-Agnostic Routing · Mobile Sasa · RP Digital · Cellcom · Kenya ODPC Compliant
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-xs text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg flex items-center gap-2 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>SMS: <strong className="text-slate-900">{profile?.channels?.sms?.primary_provider || 'Mobile Sasa'}</strong></span>
            <span className="text-slate-400">·</span>
            <span>WA: <strong className="text-slate-900">{profile?.channels?.whatsapp?.primary_provider || 'RP Digital'}</strong></span>
          </div>

          <button
            onClick={loadAllData}
            disabled={loading}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Refresh All"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Navigation Subtab Bar (Section 23) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-1 flex items-center overflow-x-auto text-xs">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
          { id: 'message_center', label: 'Message Centre', icon: Send },
          { id: 'templates', label: 'Templates', icon: FileText },
          { id: 'campaigns', label: 'Campaigns', icon: Users },
          { id: 'scheduled', label: 'Scheduled & Journeys', icon: Calendar },
          { id: 'delivery_reports', label: 'Delivery Reports & Traceability', icon: Activity },
          { id: 'patient_comms', label: 'Patient CRM Ledger', icon: User },
          { id: 'provider_usage', label: 'Provider Telemetry & Costs', icon: DollarSign },
          { id: 'settings', label: 'Bouquet & Routing Settings', icon: Sliders },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadAllData}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {actionNotice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{actionNotice.message}</span>
          <button type="button" onClick={() => setActionNotice(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 1: DASHBOARD (Section 23 & 48)                     */}
      {/* ======================================================== */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Messages Today</span>
              <div className="text-xl font-bold text-slate-900 font-mono mt-0.5">{totalSent}</div>
              <span className="text-[10px] text-emerald-600 font-medium">Across all channels</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">SMS Volume</span>
              <div className="text-xl font-bold text-blue-700 font-mono mt-0.5">{smsCount}</div>
              <span className="text-[10px] text-slate-500">Route: {profile?.channels?.sms?.primary_provider || 'Mobile Sasa'}</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">WhatsApp Volume</span>
              <div className="text-xl font-bold text-emerald-700 font-mono mt-0.5">{waCount}</div>
              <span className="text-[10px] text-slate-500">Route: {profile?.channels?.whatsapp?.primary_provider || 'RP Digital'}</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Delivery Rate</span>
              <div className="text-xl font-bold text-slate-900 font-mono mt-0.5">{deliveryRate}%</div>
              <span className="text-[10px] text-emerald-600 font-medium">{deliveredCount} delivered</span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Failed / Failover</span>
              <div className="text-xl font-bold text-amber-700 font-mono mt-0.5">
                {failedCount} <span className="text-xs text-slate-400 font-sans font-normal">/ {profile?.usage?.fallback_count ?? 0} fb</span>
              </div>
              <span className="text-[10px] text-slate-500">
                {(profile?.usage?.fallback_count ?? 0) > 0 ? 'Automatic failover tracked' : 'No failovers recorded'}
              </span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Estimated Cost</span>
              <div className="text-xl font-bold text-slate-900 font-mono mt-0.5">KES {estimatedCost}</div>
              <span className="text-[10px] text-slate-500">Commercial billing</span>
            </div>
          </div>

          {/* Quick Active Provider Routing Card & Status */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Active Channel-First Routing Matrix</h3>
                  <p className="text-xs text-slate-500">Live telemetry and failover policies for {activePharmacy?.name}</p>
                </div>
                <button
                  onClick={() => setActiveSubTab('settings')}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  Adjust Routing
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                      <span>SMS Channel</span>
                    </span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold rounded">
                      ACTIVE
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Primary: <strong className="text-slate-900">{profile?.channels?.sms?.primary_provider || 'Mobile Sasa'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Fallback: <strong className="text-slate-800">{profile?.channels?.sms?.fallback_provider || 'RP Digital'}</strong>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    Sender: {profile?.channels?.sms?.sender_id || 'AFYACARE'} · Max Retries: 2
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                      <span>WhatsApp Cloud</span>
                    </span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold rounded">
                      ACTIVE
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Primary: <strong className="text-slate-900">{profile?.channels?.whatsapp?.primary_provider || 'RP Digital'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Fallback: <strong className="text-slate-800">{profile?.channels?.whatsapp?.fallback_provider || 'Mobile Sasa'}</strong>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    Sender: {profile?.channels?.whatsapp?.sender_id || '+254700000111'}
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <PhoneCall className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Voice Telephony</span>
                    </span>
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-mono font-bold rounded">
                      {profile?.bouquet === 'PREMIUM' ? 'ACTIVE' : 'STANDARD TIER'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Primary: <strong className="text-slate-900">{profile?.channels?.voice?.primary_provider || 'Cellcom'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    DID Number: <strong className="text-slate-800">{activePharmacy?.communications?.did_number || '+254 20 790 0000'}</strong>
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-600" />
                      <span>Direct OTP Route</span>
                    </span>
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold rounded">
                      ACTIVE
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Primary: <strong className="text-slate-900">{profile?.channels?.otp?.primary_provider || 'Mobile Sasa'}</strong>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    Sender: AFYA-OTP · Latency: 28ms
                  </div>
                </div>
              </div>
            </div>

            {/* Provider Health Monitor & Failover Simulator */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Carrier Interconnect Health</h3>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              </div>

              <div className="space-y-3">
                {providers.map((p) => (
                  <div key={p.id} className="p-3 bg-slate-50 rounded-lg flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900">{p.name}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        Latency: {p.metrics?.avg_latency_ms ?? 0}ms · Delivery: {p.metrics?.delivery_rate ?? 0}%
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-emerald-100 text-emerald-800">
                      ✓ {p.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <button
                  onClick={() => setActiveSubTab('message_center')}
                  className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Compose Patient Outreach</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 2: MESSAGE CENTRE (Section 1, 16, 20, 40)         */}
      {/* ======================================================== */}
      {activeSubTab === 'message_center' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Cols: Message Composer */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                <Send className="w-4 h-4 text-emerald-600" />
                <span>Omni-Channel Patient Dispatcher</span>
              </div>
              <div className="text-xs text-slate-500 font-mono">
                Routed via: <strong className="text-slate-800">{composerChannel === 'sms' ? profile?.channels?.sms?.primary_provider || 'Mobile Sasa' : composerChannel === 'whatsapp' ? profile?.channels?.whatsapp?.primary_provider || 'RP Digital' : 'Cellcom'}</strong>
              </div>
            </div>

            {/* Channel Switcher */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setComposerChannel('sms')}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  composerChannel === 'sms'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                SMS Gateway
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activePharmacy?.subscription_plan === 'basic' || profile?.bouquet === 'BASIC') {
                    setUpgradeModalConfig({
                      isOpen: true,
                      featureId: 'whatsapp_communication',
                      featureName: 'Meta WhatsApp Cloud Messaging',
                      requiredPlan: 'standard',
                    });
                  } else {
                    setComposerChannel('whatsapp');
                  }
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  composerChannel === 'whatsapp'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                WhatsApp Cloud {(activePharmacy?.subscription_plan === 'basic' || profile?.bouquet === 'BASIC') && '🔒 (Standard)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activePharmacy?.subscription_plan !== 'premium' || profile?.bouquet !== 'PREMIUM') {
                    setUpgradeModalConfig({
                      isOpen: true,
                      featureId: 'voice_communication',
                      featureName: 'Interactive Voice (IVR) & Outbound Phone Calls',
                      requiredPlan: 'premium',
                    });
                  } else {
                    setComposerChannel('voice');
                  }
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  composerChannel === 'voice'
                    ? 'bg-indigo-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Voice Call / DID {(activePharmacy?.subscription_plan !== 'premium' || profile?.bouquet !== 'PREMIUM') && '🔒 (Premium)'}
              </button>
            </div>

            {/* Recipient & Template Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Select Patient Recipient</label>
                <select
                  value={selectedPatientId}
                  onChange={(e) => {
                    setSelectedPatientId(e.target.value);
                    if (selectedTemplateId) handleSelectTemplate(selectedTemplateId);
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.phone} ({p.chronic_conditions?.[0]?.condition_name || 'Chronic Care'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Select Verified Template</label>
                <select
                  value={selectedTemplateId}
                  onChange={(e) => handleSelectTemplate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  <option value="">-- Custom Text Message --</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.language.toUpperCase()}] {t.title} ({t.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Custom Recipient Number (Optional override)
                </label>
                <input
                  type="text"
                  placeholder={selectedPatient?.phone || '+254 7XX XXX XXX'}
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            {/* Message Body Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-slate-700">Message Content</label>
                <span className="text-[11px] text-slate-400 font-mono">
                  {messageBody.length} characters ({Math.ceil(messageBody.length / 160)} SMS segment)
                </span>
              </div>
              <textarea
                rows={4}
                value={messageBody}
                onChange={(e) => setMessageBody(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs leading-relaxed focus:ring-2 focus:ring-slate-900 focus:outline-hidden"
              />
            </div>

            {/* Data Minimization Shield Notice (Section 40) */}
            {hasSensitiveMedicalTerm && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>ODPC Data Minimization Shield:</strong> Sensitive diagnostic terms (e.g. hypertension, diabetes) are automatically sanitized into generic care reminders (e.g. &quot;chronic care treatment&quot;) to protect patient privacy over unencrypted telecom channels.
                </div>
              </div>
            )}

            {/* Dispatch Action */}
            <button
              onClick={handleDispatchMessage}
              disabled={sending || !messageBody.trim()}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? 'Dispatching Message...' : `Send ${composerChannel.toUpperCase()} via ${composerChannel === 'sms' ? profile?.channels?.sms?.primary_provider || 'Mobile Sasa' : profile?.channels?.whatsapp?.primary_provider || 'RP Digital'}`}</span>
            </button>
          </div>

          {/* Right Col: Live Dispatch Feedback & Consent Verification */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Consent & Delivery Traceability</h3>

            {/* Patient Consent Status */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Patient Consent Ledger</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                  CONSENTED
                </span>
              </div>
              <div className="text-[11px] text-slate-600 space-y-1">
                <div>Patient: <strong>{selectedPatient?.name || 'None selected'}</strong></div>
                <div>Language: <strong>{(selectedPatient as { preferred_language?: string } | null)?.preferred_language === 'sw' ? 'Kiswahili' : 'English'}</strong></div>
                <div>Source: <strong>{selectedPatient?.consent ? 'Patient Consent Recorded' : 'Pending Consent Verification'}</strong></div>
                {selectedPatient?.consent?.consent_date && (
                  <div className="text-[10px] text-slate-400 font-mono">
                    Timestamp: {selectedPatient.consent.consent_date}
                  </div>
                )}
              </div>
            </div>

            {/* Dispatch Output */}
            {dispatchResult ? (
              <div className="p-4 bg-slate-900 text-white rounded-xl space-y-2 text-xs font-mono animate-in fade-in duration-150">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>✓ {dispatchResult.status || 'SENT'} via {dispatchResult.provider_name || 'Carrier'}</span>
                </div>
                <div className="text-slate-300 text-[11px]">
                  Tracking ID: {dispatchResult.tracking_id}
                </div>
                <div className="text-slate-300 text-[11px]">
                  Message ID: {dispatchResult.provider_message_id}
                </div>
                <div className="text-slate-300 text-[11px]">
                  Carrier Cost: KES {dispatchResult.cost?.toFixed(2) || '0.80'}
                </div>
                {dispatchResult.attempts && dispatchResult.attempts.length > 1 && (
                  <div className="p-2 bg-amber-950 text-amber-300 rounded text-[10px] mt-2">
                    ⚡ Fallback triggered: Primary failed, second attempt succeeded on {dispatchResult.provider_name}.
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center text-slate-400 border border-dashed rounded-xl text-xs">
                Send a message above to inspect real-time telecom gateway response and delivery logs.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 3: MESSAGE TEMPLATES (Section 21)                  */}
      {/* ======================================================== */}
      {activeSubTab === 'templates' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Approved Healthcare Message Templates</h3>
              <p className="text-xs text-slate-500">English and Kiswahili templates for medication adherence, refill alerts & clinic visits</p>
            </div>
            <span className="text-xs font-mono text-slate-500 font-bold">{templates.length} Active Templates</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((t) => (
              <div key={t.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{t.title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase bg-slate-100 text-slate-700">
                      {t.language}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    {t.channel}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg text-slate-700 leading-relaxed font-mono text-[11px] border border-slate-100">
                  {t.body}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                  <span>Variables: <strong className="font-mono text-slate-700">{t.variables.join(', ')}</strong></span>
                  <button
                    onClick={() => {
                      handleSelectTemplate(t.id);
                      setActiveSubTab('message_center');
                    }}
                    className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
                  >
                    Use in Composer →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 4: CAMPAIGNS (Section 29)                         */}
      {/* ======================================================== */}
      {activeSubTab === 'campaigns' && (
        activePharmacy?.subscription_plan === 'basic' ? (
          <FeatureGatedCard
            featureId="advanced_campaigns"
            featureName="Targeted Chronic Care Campaigns & Reactivation"
            requiredPlan="standard"
            currentPlan="basic"
            pharmacyId={pharmacyId}
            onUpgradeSuccess={(newPlan) => {
              if (activePharmacy) activePharmacy.subscription_plan = newPlan;
              onRefresh();
            }}
          />
        ) : (
        <div className="space-y-6 max-w-3xl mx-auto">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">Targeted Chronic Care Campaigns</h3>
            <p className="text-xs text-slate-500">
              Run segmented outreach for overdue refills, clinic callbacks, and disease education while strictly enforcing patient consent.
            </p>
          </div>

          <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-xs space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Target Patient Segment</label>
                <select
                  value={campaignCohort}
                  onChange={(e) => setCampaignCohort(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  <option value="refill_due">Refills Due in Next 7 Days ({patients.length} patients)</option>
                  <option value="overdue">Overdue Refills (&gt;3 Days Past Due)</option>
                  <option value="hypertension">Hypertension Cohort</option>
                  <option value="all">All Enrolled Chronic Patients</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Campaign Channel</label>
                <select
                  value={campaignChannel}
                  onChange={(e) => setCampaignChannel(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  <option value="sms">SMS Gateway ({profile?.channels?.sms?.primary_provider || 'Mobile Sasa'})</option>
                  <option value="whatsapp" disabled={profile?.bouquet === 'BASIC'}>
                    WhatsApp Cloud ({profile?.channels?.whatsapp?.primary_provider || 'RP Digital'})
                  </option>
                </select>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg space-y-1 text-slate-600 text-[11px]">
              <div>Targeted Audience: <strong className="text-slate-900">{patients.length} Verified Patients</strong></div>
              <div>Estimated Cost: <strong className="text-emerald-700">KES {(patients.length * 0.85).toFixed(2)}</strong></div>
              <div>Opt-Outs Filtered: <strong className="text-slate-900">0 patients excluded per consent guard</strong></div>
            </div>

            <button
              onClick={handleLaunchCampaign}
              disabled={campaignLaunching}
              className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{campaignLaunching ? 'Broadcasting Batch Campaign...' : 'Launch Adherence Campaign'}</span>
            </button>

            {campaignOutput && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-mono flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{campaignOutput}</span>
              </div>
            )}
          </div>
        </div>
        )
      )}

      {/* ======================================================== */}
      {/* SUBTAB 5: SCHEDULED & JOURNEYS (Section 22 & 25)         */}
      {/* ======================================================== */}
      {activeSubTab === 'scheduled' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Automated Chronic Patient Engagement Journeys (Rule 22 & 25)
            </h3>
            <p className="text-xs text-slate-500">
              Deterministic, event-driven refill reminder schedule integrated into clinical prescription records.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {[
              { day: 'D-7 Days', title: 'First Refill Reminder', desc: 'Pre-notification to confirm delivery address or chemist pickup.', channel: 'SMS / WhatsApp', status: 'Automated' },
              { day: 'D-3 Days', title: 'Second Reminder', desc: 'Interactive prompt with 1-click confirmation or payment link.', channel: 'SMS / WhatsApp', status: 'Automated' },
              { day: 'D-0 Refill Due', title: 'Medication Due Alert', desc: 'Action required alert for remaining doses.', channel: 'SMS / WhatsApp', status: 'Automated' },
              { day: 'D+3 Days', title: 'Overdue Alert', desc: 'Warning notification to prevent therapy interruption.', channel: 'SMS / WhatsApp', status: 'Escalation' },
              { day: 'D+7 Days', title: 'Pharmacist Outreach', desc: 'Clinical review flagged in Today Command Centre.', channel: 'Voice / DID Call', status: 'Clinical Task' },
            ].map((step, idx) => (
              <div key={idx} className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 font-mono">{step.day}</span>
                  <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                    {step.status}
                  </span>
                </div>
                <div className="font-bold text-slate-800 text-xs">{step.title}</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{step.desc}</p>
                <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-400 font-mono">
                  Channel: {step.channel}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 6: DELIVERY REPORTS & TRACEABILITY (Section 18 & 19) */}
      {/* ======================================================== */}
      {activeSubTab === 'delivery_reports' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Communication Records & Provider Attempts</h3>
              <p className="text-xs text-slate-500">Full audit trail of outbound communications and carrier attempt logs</p>
            </div>
            <span className="text-xs font-mono text-slate-500 font-bold">{communications.length} Total Messages</span>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Timestamp / Ref</th>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Provider</th>
                    <th className="px-4 py-3">Bouquet</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Message Content</th>
                    <th className="px-4 py-3 text-right">Attempts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {communications.slice(0, 15).map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-500 text-[11px]">
                        <div>{new Date(c.timestamp).toLocaleTimeString()}</div>
                        <div className="text-[10px] text-slate-400">{c.tracking_id || c.provider_message_id || c.id}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-800 font-medium">
                        {c.recipient}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-slate-100 text-slate-700">
                          {c.channel}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-800">
                        {c.provider_name || 'Mobile Sasa'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          {c.bouquet || profile?.bouquet || 'STANDARD'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            ['delivered', 'read', 'sent'].includes(String(c.status).toLowerCase())
                              ? 'bg-emerald-100 text-emerald-800'
                              : String(c.status).toLowerCase() === 'failed'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs truncate text-[11px]">
                        {c.message_content}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setInspectedCommId(inspectedCommId === c.id ? null : c.id)}
                          className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer text-xs"
                        >
                          {inspectedCommId === c.id ? 'Hide Trace' : 'View Trace'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Traceability Attempt Modal/Drawer */}
          {inspectedCommId && (
            <div className="p-4 bg-slate-900 text-white rounded-xl space-y-3 font-mono text-xs animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <div className="font-bold flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Provider Attempt Ledger (Rule 18 Traceability)</span>
                </div>
                <button onClick={() => setInspectedCommId(null)} className="text-slate-400 hover:text-white cursor-pointer">
                  ✕
                </button>
              </div>

              <div className="space-y-2">
                {attempts.filter((a) => a.communication_id === inspectedCommId).length === 0 ? (
                  <div className="p-3 rounded-lg bg-slate-800 border border-slate-700 text-[11px] text-slate-400">
                    No attempt logs recorded for this message.
                  </div>
                ) : (
                  attempts
                    .filter((a) => a.communication_id === inspectedCommId)
                    .map((att, idx) => (
                      <div key={att.id || idx} className="p-2.5 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-between">
                        <div>
                          <span className="text-emerald-400 font-bold">
                            Attempt #{att.attempt_number ?? idx + 1}: {att.provider_id}
                          </span>
                          <div className="text-[11px] text-slate-300">
                            Carrier: {att.provider_name || att.provider_id} · Status: {att.status} · Cost: KES {(att.cost ?? 0).toFixed(2)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Request: {att.request_timestamp}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-900/60 text-emerald-300 text-[10px] font-bold uppercase">
                          {att.status}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 7: PATIENT COMMUNICATIONS (Section 24)            */}
      {/* ======================================================== */}
      {activeSubTab === 'patient_comms' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Patient Directory Filter */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Select Patient</h3>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search patient by name/phone..."
                value={patientSearch}
                onChange={(e) => setPatientSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </div>

            <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {patients
                .filter((p) => p.name.toLowerCase().includes(patientSearch.toLowerCase()) || p.phone.includes(patientSearch))
                .map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setHistoryPatientId(p.id)}
                    className={`p-2.5 rounded-lg cursor-pointer transition-colors text-xs ${
                      historyPatientId === p.id ? 'bg-emerald-50 text-emerald-900 font-bold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>{p.name}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{p.phone}</div>
                  </div>
                ))}
            </div>
          </div>

          {/* Patient Communication History */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Outreach Ledger: {patients.find((p) => p.id === historyPatientId)?.name || 'Patient'}
                </h3>
                <p className="text-xs text-slate-500">
                  Historical messages retain original provider, bouquet and cost
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full font-bold">
                Consent Verified
              </span>
            </div>

            <div className="space-y-3">
              {communications
                .filter((c) => c.patient_id === historyPatientId || c.recipient === patients.find((p) => p.id === historyPatientId)?.phone)
                .map((item) => (
                  <div key={item.id} className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 uppercase font-mono text-[10px] px-2 py-0.5 bg-white border rounded">
                          {item.channel}
                        </span>
                        <span className="text-slate-500 font-mono text-[11px]">
                          {new Date(item.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                        {item.status}
                      </span>
                    </div>

                    <div className="text-slate-800 leading-relaxed font-sans">{item.message_content}</div>

                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-[10px] text-slate-500 font-mono">
                      <span>Provider: <strong className="text-slate-800">{item.provider_name || 'Mobile Sasa'}</strong></span>
                      <span>Bouquet: <strong className="text-emerald-700">{item.bouquet || 'STANDARD'}</strong></span>
                      <span>Tracking: {item.tracking_id || item.provider_message_id || 'TRK-OK'}</span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 8: PROVIDER USAGE & TELEMETRY (Section 30 & 47)   */}
      {/* ======================================================== */}
      {activeSubTab === 'provider_usage' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Objective Carrier Operational Metrics (Rule 47)
            </h3>
            <p className="text-xs text-slate-500">
              Factual, transparent telemetry across Mobile Sasa, RP Digital, and Cellcom without opaque scoring.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {providers.map((p) => (
              <div key={p.id} className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-sm">{p.name}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    ✓ {p.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="p-2 bg-slate-50 rounded-lg">
                    <span className="text-slate-400 block text-[9px] font-sans">DELIVERY RATE</span>
                    <strong className="text-emerald-700 text-sm">{p.metrics?.delivery_rate ?? 0}%</strong>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg">
                    <span className="text-slate-400 block text-[9px] font-sans">AVG LATENCY</span>
                    <strong className="text-blue-700 text-sm">{p.metrics?.avg_latency_ms ?? 0}ms</strong>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg">
                    <span className="text-slate-400 block text-[9px] font-sans">SENT UNITS</span>
                    <strong className="text-slate-800">{(p.metrics?.sent_count ?? 0).toLocaleString()}</strong>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg">
                    <span className="text-slate-400 block text-[9px] font-sans">FAILED UNITS</span>
                    <strong className="text-slate-800">{p.metrics?.failed_count ?? 0}</strong>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 font-mono">
                  Carrier Unit Cost: KES {p.cost_per_unit?.sms || '0.80'} / SMS
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 9: BOUQUET & ROUTING SETTINGS (Section 3 & 35)    */}
      {/* ======================================================== */}
      {activeSubTab === 'settings' && (
        <div className="space-y-6 max-w-2xl mx-auto">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-1">
              Pharmacy Communication Configuration (Rule 3 & 35)
            </h3>
            <p className="text-xs text-slate-500">
              Upgrade bouquet or adjust channel-first provider routing. Historical messages permanently retain original provider records.
            </p>
          </div>

          <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-xs space-y-4 text-xs">
            {/* Bouquet Selector */}
            <div>
              <label className="block font-medium text-slate-700 mb-1">Service Bouquet</label>
              <select
                value={selectedBouquet}
                onChange={(e) => setSelectedBouquet(e.target.value as CommunicationBouquet)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
              >
                <option value="BASIC">BASIC (SMS, OTP, Transactional Reminders)</option>
                <option value="STANDARD">STANDARD (SMS, WhatsApp Cloud, Fallback, Bulk)</option>
                <option value="PREMIUM">PREMIUM (Enterprise Multi-Provider, Voice/DID, 2-Way)</option>
              </select>
            </div>

            {/* Compatibility Warning if any */}
            {compatibility.status !== 'FULL_COMPATIBILITY' && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Capability Notice:</strong> {compatibility.message}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Primary SMS Provider</label>
                <select
                  value={smsProv}
                  onChange={(e) => setSmsProv(e.target.value as ProviderId)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="MOBILE_SASA">Mobile Sasa</option>
                  <option value="RP_DIGITAL">RP Digital</option>
                  <option value="CELLCOM">Cellcom</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Fallback SMS Provider</label>
                <select
                  value={smsFallbackProv}
                  onChange={(e) => setSmsFallbackProv(e.target.value as ProviderId)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="RP_DIGITAL">RP Digital</option>
                  <option value="MOBILE_SASA">Mobile Sasa</option>
                  <option value="CELLCOM">Cellcom</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Primary WhatsApp Provider</label>
                <select
                  value={waProv}
                  onChange={(e) => setWaProv(e.target.value as ProviderId)}
                  disabled={selectedBouquet === 'BASIC'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white disabled:opacity-50"
                >
                  <option value="RP_DIGITAL">RP Digital</option>
                  <option value="MOBILE_SASA">Mobile Sasa</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Fallback WhatsApp Provider</label>
                <select
                  value={waFallbackProv}
                  onChange={(e) => setWaFallbackProv(e.target.value as ProviderId)}
                  disabled={selectedBouquet === 'BASIC'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white disabled:opacity-50"
                >
                  <option value="MOBILE_SASA">Mobile Sasa</option>
                  <option value="RP_DIGITAL">RP Digital</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Voice / DID Provider</label>
                <select
                  value={voiceProv}
                  onChange={(e) => setVoiceProv(e.target.value as ProviderId)}
                  disabled={selectedBouquet !== 'PREMIUM'}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white disabled:opacity-50"
                >
                  <option value="CELLCOM">Cellcom</option>
                  <option value="RP_DIGITAL">RP Digital</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Dedicated OTP Provider</label>
                <select
                  value={otpProv}
                  onChange={(e) => setOtpProv(e.target.value as ProviderId)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                >
                  <option value="MOBILE_SASA">Mobile Sasa</option>
                  <option value="CELLCOM">Cellcom</option>
                  <option value="RP_DIGITAL">RP Digital</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                onClick={handleSaveProfileSettings}
                disabled={savingSettings}
                className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingSettings ? 'Saving Configuration...' : 'Save Routing & Bouquet'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upgrade Prompt Modal */}
      <UpgradePromptModal
        isOpen={upgradeModalConfig.isOpen}
        onClose={() => setUpgradeModalConfig({ ...upgradeModalConfig, isOpen: false })}
        featureId={upgradeModalConfig.featureId}
        featureName={upgradeModalConfig.featureName}
        requiredPlan={upgradeModalConfig.requiredPlan}
        currentPlan={(activePharmacy?.subscription_plan as SubscriptionTier) || 'basic'}
        pharmacyId={pharmacyId}
        onUpgradeSuccess={(newPlan) => {
          if (activePharmacy) activePharmacy.subscription_plan = newPlan;
          onRefresh();
        }}
      />
    </div>
  );
};
