import React, { useState, useEffect } from 'react';
import {
  Volume2,
  Play,
  Pause,
  Plus,
  Users,
  CheckSquare,
  Square,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Send,
  Calendar,
  Radio,
  FileText,
  ShieldCheck,
  RefreshCw,
  Search,
  ChevronRight,
  Info,
} from 'lucide-react';
import {
  VoiceCampaign,
  VoicePrompt,
  PatientRecord,
  PharmacyTelephonyConfig,
  UserSession,
} from '../../types';
import { api } from '../../services/api';

interface VoiceCampaignsViewProps {
  pharmacyId?: string;
  config: (PharmacyTelephonyConfig & { authcode_masked?: string }) | null;
  patients: PatientRecord[];
  currentUser: UserSession;
}

export const VoiceCampaignsView: React.FC<VoiceCampaignsViewProps> = ({
  pharmacyId,
  config,
  patients,
  currentUser,
}) => {
  const [campaigns, setCampaigns] = useState<VoiceCampaign[]>([]);
  const [prompts, setPrompts] = useState<VoicePrompt[]>([]);
  const [loading, setLoading] = useState(false);
  const [showWizard, setShowWizard] = useState(false);

  // Wizard state
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [campaignName, setCampaignName] = useState('');
  const [campaignType, setCampaignType] = useState<
    'refill_reminder' | 'collection_notice' | 'appointment_reminder' | 'wellness_followup'
  >('refill_reminder');
  const [selectedPromptId, setSelectedPromptId] = useState<string>('');
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>([]);
  const [maxRetries, setMaxRetries] = useState<number>(2); // Default max 2 per RP Digital documentation
  const [retryIntervalMinutes, setRetryIntervalMinutes] = useState<number>(15);
  const [consentVerified, setConsentVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);
  const [successFeedback, setSuccessFeedback] = useState<string | null>(null);

  // Patient search in wizard
  const [patientSearch, setPatientSearch] = useState('');

  // Audio preview state
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    loadData();
  }, [pharmacyId]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [cmpList, pmtList] = await Promise.all([
        api.getVoiceCampaigns(pharmacyId),
        api.getVoicePrompts(pharmacyId),
      ]);
      setCampaigns(cmpList || []);
      setPrompts(pmtList || []);
      if (pmtList && pmtList.length > 0 && !selectedPromptId) {
        setSelectedPromptId(pmtList[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load campaigns or prompts', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAudio = (url: string) => {
    if (activeAudioUrl === url && isPlayingAudio) {
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    } else {
      setActiveAudioUrl(url);
      setIsPlayingAudio(true);
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play().catch((err) => console.warn('Audio play error:', err));
      }
    }
  };

  const filteredPatients = patients.filter((p) => {
    if (!patientSearch.trim()) return true;
    const q = patientSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.phone.includes(q) ||
      p.patient_number.toLowerCase().includes(q)
    );
  });

  const handleSelectAllPatients = () => {
    if (selectedPatientIds.length === filteredPatients.length) {
      setSelectedPatientIds([]);
    } else {
      setSelectedPatientIds(filteredPatients.map((p) => p.id));
    }
  };

  const handleTogglePatient = (id: string) => {
    if (selectedPatientIds.includes(id)) {
      setSelectedPatientIds(selectedPatientIds.filter((p) => p !== id));
    } else {
      setSelectedPatientIds([...selectedPatientIds, id]);
    }
  };

  const handleLaunchCampaign = async () => {
    if (!campaignName.trim()) {
      setErrorFeedback('Campaign name is required.');
      return;
    }
    if (!selectedPromptId) {
      setErrorFeedback('Please select an approved voice prompt.');
      return;
    }
    if (selectedPatientIds.length === 0) {
      setErrorFeedback('Please select at least one recipient patient.');
      return;
    }
    if (!consentVerified) {
      setErrorFeedback('You must certify patient consent under the Kenya Data Protection Act.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorFeedback(null);
      const res = await api.createVoiceCampaign({
        name: campaignName.trim(),
        campaign_type: campaignType,
        voice_prompt_id: selectedPromptId,
        recipient_patient_ids: selectedPatientIds,
        consent_verified: true,
        maximum_retries: maxRetries,
        retry_interval_minutes: retryIntervalMinutes,
        pharmacy_id: pharmacyId,
      });

      setSuccessFeedback(res.message);
      setShowWizard(false);
      setStep(1);
      setCampaignName('');
      setSelectedPatientIds([]);
      setConsentVerified(false);
      await loadData();
    } catch (err: any) {
      setErrorFeedback(err.message || 'Campaign launch failed');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPrompt = prompts.find((p) => p.id === selectedPromptId);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <audio
        ref={audioRef}
        onEnded={() => setIsPlayingAudio(false)}
        onError={() => setIsPlayingAudio(false)}
      />

      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Automated Voice Campaigns (RP Digital Broadcast)
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              auto_survey_v2
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Compliant outbound voice reminders with mono 8kHz 16-bit WAV prompts, auto-retries, and real-time outcome tracking.
          </p>
        </div>

        <button
          onClick={() => {
            setShowWizard(true);
            setStep(1);
            setCampaignName(`Refill Reminder Broadcast - ${new Date().toLocaleDateString()}`);
          }}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-xs shadow-md flex items-center gap-2 transition-all active:scale-[0.99]"
        >
          <Plus className="w-4 h-4" />
          <span>New Voice Campaign</span>
        </button>
      </div>

      {/* Feedback alerts */}
      {successFeedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{successFeedback}</span>
          </div>
          <button
            onClick={() => setSuccessFeedback(null)}
            className="text-xs text-emerald-700 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorFeedback && !showWizard && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-900 rounded-xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{errorFeedback}</span>
          </div>
          <button
            onClick={() => setErrorFeedback(null)}
            className="text-xs text-rose-700 hover:underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Approved Voice Prompts Catalog */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-indigo-600" />
              <span>Approved Voice Prompts Catalog (WAV Mono 8,000 Hz, 16-bit PCM)</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Strictly non-diagnostic reminders compliant with patient privacy standards.
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
            {prompts.length} Verified Prompts
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {prompts.map((prompt) => (
            <div
              key={prompt.id}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl hover:border-blue-300 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">{prompt.title}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200 font-semibold">
                  {prompt.duration_seconds}s • {prompt.filename}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 italic">
                "{prompt.transcript}"
              </p>
              <div className="flex items-center justify-between pt-1 text-[10px] text-slate-500">
                <span>Format: Mono 16-bit 8kHz WAV</span>
                <button
                  onClick={() => handleToggleAudio(prompt.audio_url)}
                  className="px-2.5 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-blue-700 font-semibold flex items-center gap-1 transition-colors"
                >
                  {activeAudioUrl === prompt.audio_url && isPlayingAudio ? (
                    <>
                      <Pause className="w-3 h-3 text-blue-600" />
                      <span>Pause Preview</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-blue-600" />
                      <span>Listen Preview</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Campaigns History */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Campaign History & Delivery Outcomes</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Auditable records of automated broadcasts initiated for this pharmacy.
            </p>
          </div>
          <button
            onClick={loadData}
            className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading campaigns...</div>
        ) : campaigns.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            <Radio className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="font-semibold text-slate-700">No automated campaigns created yet</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Click "New Voice Campaign" above to launch automated refill notifications.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold">
                <tr>
                  <th className="py-3 px-4">Campaign Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Voice Prompt</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Recipients</th>
                  <th className="py-3 px-4">Answered Rate</th>
                  <th className="py-3 px-4">Retries</th>
                  <th className="py-3 px-4">Created By</th>
                  <th className="py-3 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {campaigns.map((cmp) => {
                  const rate =
                    cmp.recipients_count > 0
                      ? Math.round((cmp.answered_count / cmp.recipients_count) * 100)
                      : 0;

                  return (
                    <tr key={cmp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{cmp.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">ID: {cmp.id}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="capitalize text-slate-700 font-medium">
                          {cmp.campaign_type.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-700">
                        <div className="font-medium text-slate-800">{cmp.voice_prompt_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{cmp.welcome_prompt_file}</div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            cmp.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : cmp.status === 'running'
                              ? 'bg-blue-100 text-blue-800 animate-pulse'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {cmp.status.toUpperCase()}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {cmp.recipients_count} Patients
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <span className="font-mono font-semibold text-slate-700 text-[11px]">
                            {rate}% ({cmp.answered_count}/{cmp.recipients_count})
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-600 font-medium">
                        Max {cmp.maximum_retries} ({cmp.retry_interval_minutes}m)
                      </td>

                      <td className="py-3 px-4 text-slate-700">
                        {cmp.created_by_user_name || 'Staff User'}
                      </td>

                      <td className="py-3 px-4 text-right text-slate-500">
                        {new Date(cmp.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Campaign Creation Wizard Modal */}
      {showWizard && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white shadow-2xl border border-slate-200 w-full flex flex-col animate-in fade-in zoom-in-95 duration-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            {/* Header */}
            <div className="p-5 bg-gradient-to-r from-blue-700 to-indigo-800 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Create Outbound Voice Campaign</h3>
                <p className="text-xs text-blue-100 mt-0.5">
                  Step {step} of 4 • RP Digital auto_survey_v2 Engine
                </p>
              </div>
              <button
                onClick={() => setShowWizard(false)}
                className="text-white/80 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            {/* Error in modal */}
            {errorFeedback && (
              <div className="p-3 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{errorFeedback}</span>
              </div>
            )}

            {/* Step Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-4">
              {/* STEP 1: Metadata */}
              {step === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Campaign Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                      placeholder="e.g., Weekly Chronic Refill Notification - Oct Week 3"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Campaign Purpose
                    </label>
                    <select
                      value={campaignType}
                      onChange={(e) => setCampaignType(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="refill_reminder">Prescription Refill Reminder</option>
                      <option value="collection_notice">Medication Package Collection Notice</option>
                      <option value="appointment_reminder">Clinical Consultation & Appointment Reminder</option>
                      <option value="wellness_followup">Cardiovascular & Diabetes Wellness Follow-up</option>
                    </select>
                  </div>

                  <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 space-y-1">
                    <span className="font-bold block">Patient Privacy Protection Rule</span>
                    <p className="text-[11px] leading-relaxed">
                      AfyaConnect prohibits diagnosis-specific or sensitive medication details in automated telephone voice broadcasts. All prompts are standard adherence and collection notifications.
                    </p>
                  </div>
                </div>
              )}

              {/* STEP 2: Voice Prompt Selection */}
              {step === 2 && (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-700 mb-1">
                    Select Pre-Approved Audio Prompt (WAV Mono 8kHz 16-bit):
                  </div>

                  <div className="space-y-2.5">
                    {prompts.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPromptId(p.id)}
                        className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                          selectedPromptId === p.id
                            ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900">{p.title}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleAudio(p.audio_url);
                            }}
                            className="px-2 py-0.5 rounded text-[10px] bg-slate-100 hover:bg-slate-200 text-blue-700 font-semibold flex items-center gap-1"
                          >
                            {activeAudioUrl === p.audio_url && isPlayingAudio ? 'Pause' : 'Listen'}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 italic">"{p.transcript}"</p>
                        <div className="mt-2 text-[10px] text-slate-400 font-mono">
                          File: {p.filename} • {p.duration_seconds}s
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 3: Patient Selection */}
              {step === 3 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Select Eligible Patients ({selectedPatientIds.length} of {patients.length} selected)
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAllPatients}
                      className="text-xs text-blue-600 hover:underline font-semibold"
                    >
                      {selectedPatientIds.length === filteredPatients.length
                        ? 'Deselect All'
                        : 'Select All Filtered'}
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      placeholder="Search patient name, phone, or chart number..."
                      className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none"
                    />
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {filteredPatients.map((pt) => {
                      const isSelected = selectedPatientIds.includes(pt.id);
                      return (
                        <div
                          key={pt.id}
                          onClick={() => handleTogglePatient(pt.id)}
                          className="p-2.5 flex items-center justify-between hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-blue-600" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-300" />
                            )}
                            <div>
                              <span className="text-xs font-bold text-slate-900 block">{pt.name}</span>
                              <span className="text-[10px] text-slate-400 font-mono">{pt.phone}</span>
                            </div>
                          </div>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 font-semibold text-slate-600">
                            Adherence: {pt.adherence_rate || 90}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* STEP 4: Retries, Legal Consent & Preview */}
              {step === 4 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Max Retries (Provider Limit 2)
                      </label>
                      <select
                        value={maxRetries}
                        onChange={(e) => setMaxRetries(Number(e.target.value))}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-medium bg-white"
                      >
                        <option value={1}>1 Retry</option>
                        <option value={2}>2 Retries (Recommended by RP Digital)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Retry Interval (Minutes)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="60"
                        value={retryIntervalMinutes}
                        onChange={(e) => setRetryIntervalMinutes(Number(e.target.value))}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono"
                      />
                    </div>
                  </div>

                  {/* Summary Card */}
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                    <h5 className="font-bold text-slate-900">Campaign Dispatch Summary</h5>
                    <div className="grid grid-cols-2 gap-2 text-slate-600">
                      <div>Recipients: <strong>{selectedPatientIds.length} patients</strong></div>
                      <div>Assigned DID: <strong className="font-mono">{config?.deskphone}</strong></div>
                      <div>Voice Prompt: <strong>{selectedPrompt?.title}</strong></div>
                      <div>Duration: <strong>{selectedPrompt?.duration_seconds}s</strong></div>
                    </div>
                  </div>

                  {/* Anti-Duplicate Warning */}
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                    <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <span>
                      <strong>Duplicate Prevention Guard:</strong> Re-submitting the same campaign name within 60 minutes will be blocked by the server to prevent accidental double-billing or spamming patients.
                    </span>
                  </div>

                  {/* Kenya Data Protection Act Certification */}
                  <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="consent_cert"
                      checked={consentVerified}
                      onChange={(e) => setConsentVerified(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded border-slate-300 mt-0.5 cursor-pointer"
                    />
                    <label htmlFor="consent_cert" className="text-xs text-blue-950 font-medium leading-relaxed cursor-pointer">
                      I confirm that selected patients have active medication therapy records at this facility and have provided communication consent pursuant to the <strong>Kenya Data Protection Act 2019</strong>.
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s - 1) as any)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100"
                >
                  Back
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1 && !campaignName.trim()) {
                      setErrorFeedback('Campaign name is required.');
                      return;
                    }
                    if (step === 3 && selectedPatientIds.length === 0) {
                      setErrorFeedback('Please select at least one patient.');
                      return;
                    }
                    setErrorFeedback(null);
                    setStep((s) => (s + 1) as any);
                  }}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 shadow-sm"
                >
                  Next Step
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLaunchCampaign}
                  disabled={submitting || !consentVerified}
                  className="px-6 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl shadow-md transition-all active:scale-[0.99] disabled:opacity-50 flex items-center gap-2"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting to RP Digital...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Launch Broadcast Campaign</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
