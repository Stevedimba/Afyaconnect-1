import React, { useState, useEffect } from 'react';
import {
  X,
  Phone,
  PhoneCall,
  PhoneOutgoing,
  ExternalLink,
  Clock,
  User,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  FileText,
  Volume2,
  Copy,
  Check,
  RefreshCw,
  Lock,
} from 'lucide-react';
import { PatientRecord, TelephonyCallRecord, PharmacyTelephonyConfig, UserSession } from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  sanitizeFriendlyErrorMessage,
  emitAppToast,
} from '../../hooks/useCreateForm';
import {
  getInputErrorClass,
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
} from '../common/FormError';

interface PatientCallManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient: PatientRecord;
  currentUser: UserSession;
  pharmacyId?: string;
  onCallLogged?: () => void;
}

export const PatientCallManagerModal: React.FC<PatientCallManagerModalProps> = ({
  isOpen,
  onClose,
  patient,
  currentUser,
  pharmacyId,
  onCallLogged,
}) => {
  const [activeTab, setActiveTab] = useState<'bridge' | 'browser_phone' | 'history'>('bridge');
  const [config, setConfig] = useState<PharmacyTelephonyConfig | null>(null);
  const [patientCalls, setPatientCalls] = useState<TelephonyCallRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [callFeedback, setCallFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Form states for Click-to-Call
  const [agentPhone, setAgentPhone] = useState(currentUser.phone || '+254 700 000 000');
  const [patientPhone, setPatientPhone] = useState(patient.phone || '');
  const [waitTimeSeconds, setWaitTimeSeconds] = useState(30);
  const [callLimitSeconds, setCallLimitSeconds] = useState(1800);
  const [consultationNotes, setConsultationNotes] = useState('');

  // Browser Phone launch state
  const [browserLaunchUrl, setBrowserLaunchUrl] = useState<string | null>(null);
  const [launchingBrowser, setLaunchingBrowser] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Follow-up notes state
  const [selectedCallForNote, setSelectedCallForNote] = useState<TelephonyCallRecord | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNextAction, setNewNextAction] = useState('');

  const bridgeFormHook = useCreateForm<'agentPhone' | 'patientPhone'>();
  const noteFormHook = useCreateForm<'newNoteText'>();

  // Audio playback state
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (isOpen && patient) {
      setPatientPhone(patient.phone || '');
      setAgentPhone(currentUser.phone || '+254 700 000 000');
      setConsultationNotes(`Clinical consultation with ${patient.name}`);
      bridgeFormHook.resetFormState();
      noteFormHook.resetFormState();
      setCallFeedback(null);
      loadTelephonyContext();
    }
  }, [isOpen, patient]);

  const loadTelephonyContext = async () => {
    try {
      setLoading(true);
      const targetPh = pharmacyId || currentUser.pharmacy_id;
      const [cfg, callsRes] = await Promise.all([
        api.getTelephonyConfig(targetPh),
        api.getTelephonyCalls({
          patient_id: patient.id,
          pharmacy_id: targetPh,
          limit: 20,
        }),
      ]);
      setConfig(cfg);
      setPatientCalls(callsRes.calls || []);
    } catch (err: any) {
      console.error('Failed to load telephony context', err);
    } finally {
      setLoading(false);
    }
  };

  // Handle Two-Stage Click-to-Call
  const handleInitiateClickToCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallFeedback(null);

    if (
      !bridgeFormHook.validateFields([
        { field: 'agentPhone', value: agentPhone, required: true, type: 'phone' },
        { field: 'patientPhone', value: patientPhone, required: true, type: 'phone' },
      ])
    )
      return;

    await bridgeFormHook.runSubmit(
      async () => {
        const targetPh = pharmacyId || currentUser.pharmacy_id;
        await api.triggerClickToCall({
          pharmacy_id: targetPh,
          patient_id: patient.id,
          patient_phone: patientPhone.trim(),
          agent_phone: agentPhone.trim(),
          deskphone: config?.deskphone,
          wait_time_seconds: waitTimeSeconds,
          call_limit_seconds: callLimitSeconds,
          notes: consultationNotes.trim(),
        });

        setCallFeedback({
          type: 'success',
          message: `Call bridge initiated via DID ${config?.deskphone || '+254 20 790 0000'}. Your phone (${agentPhone}) will ring first.`,
        });
        emitAppToast(`Call bridge initiated to ${patient.name}`, 'success');

        await loadTelephonyContext();
        if (onCallLogged) onCallLogged();
      },
      {
        fallbackMessage: 'Could not initiate call bridge. Please try again.',
      }
    );
  };

  // Handle Browser Phone Generation & Launch
  const handleGenerateBrowserPhone = async (autoOpen = false) => {
    try {
      setLaunchingBrowser(true);
      const targetPh = pharmacyId || currentUser.pharmacy_id;
      const res = await api.getBrowserDialerUrl({
        pharmacy_id: targetPh,
        patient_id: patient.id,
        patient_phone: patientPhone.trim(),
        patient_name: patient.name,
      });

      setBrowserLaunchUrl(res.launch_url);

      if (autoOpen) {
        const popup = window.open(res.launch_url, '_blank', 'width=420,height=680,scrollbars=yes,resizable=yes');
        if (!popup || popup.closed || typeof popup.closed === 'undefined') {
          setCallFeedback({
            type: 'error',
            message: 'Popup blocker prevented automatic dialer window. Please click the "Open Browser Phone" button below.',
          });
        } else {
          setCallFeedback({
            type: 'success',
            message: `RP Digital Browser Phone opened in a dedicated window for ${patient.name}.`,
          });
        }
      }
    } catch (err: any) {
      setCallFeedback({
        type: 'error',
        message: sanitizeFriendlyErrorMessage(err?.message) || 'Could not generate browser phone URL. Please try again.',
      });
    } finally {
      setLaunchingBrowser(false);
    }
  };

  const handleCopyUrl = () => {
    if (browserLaunchUrl) {
      navigator.clipboard.writeText(browserLaunchUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  const handleSaveFollowUpNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCallForNote) return;

    if (!noteFormHook.validateFields([{ field: 'newNoteText', value: newNoteText, required: true }])) return;

    await noteFormHook.runSubmit(
      async () => {
        await api.updateCallFollowUp(selectedCallForNote.id, {
          notes: newNoteText.trim(),
          next_action: newNextAction.trim(),
          patient_id: patient.id,
        });
        setSelectedCallForNote(null);
        setNewNoteText('');
        setNewNextAction('');
        noteFormHook.resetFormState();
        emitAppToast('Follow-up note saved successfully', 'success');
        await loadTelephonyContext();
        if (onCallLogged) onCallLogged();
      },
      {
        fallbackMessage: 'Could not save follow-up note. Please try again.',
      }
    );
  };

  const handlePlayAudio = (url: string) => {
    if (activeAudioUrl === url && isPlayingAudio) {
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    } else {
      setActiveAudioUrl(url);
      setIsPlayingAudio(true);
      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play().catch((e) => console.warn('Audio play error:', e));
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl border border-slate-200 w-full flex flex-col animate-in fade-in zoom-in-95 duration-200 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        
        {/* Hidden audio element for recording playback */}
        <audio
          ref={audioRef}
          onEnded={() => setIsPlayingAudio(false)}
          onError={() => setIsPlayingAudio(false)}
        />

        {/* Modal Header */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
              <PhoneCall className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold">RP Digital Cloud Telephony</h3>
                <span className="text-[10px] uppercase font-semibold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                  DID: {config?.deskphone || '+254 20 790 0000'}
                </span>
              </div>
              <p className="text-xs text-blue-100 flex items-center gap-2 mt-0.5">
                <span>Patient: <strong className="text-white">{patient.name}</strong> ({patient.patient_number})</span>
                <span>•</span>
                <span>Adherence: {patient.adherence_rate || 90}%</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Alert */}
        {callFeedback && (
          <div
            className={`p-3.5 px-5 text-xs font-medium flex items-center justify-between border-b ${
              callFeedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {callFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span>{callFeedback.message}</span>
            </div>
            <button
              onClick={() => setCallFeedback(null)}
              className="text-xs underline hover:no-underline ml-4 text-slate-500"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Tab Switcher */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-5 pt-3 gap-2">
          <button
            onClick={() => setActiveTab('bridge')}
            className={`px-4 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 ${
              activeTab === 'bridge'
                ? 'bg-white text-blue-700 border-t-2 border-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PhoneOutgoing className="w-3.5 h-3.5" />
            <span>Click-to-Call (Two-Stage Bridge)</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('browser_phone');
              if (!browserLaunchUrl) handleGenerateBrowserPhone(false);
            }}
            className={`px-4 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 ${
              activeTab === 'browser_phone'
                ? 'bg-white text-blue-700 border-t-2 border-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Browser Web Phone</span>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 ml-auto ${
              activeTab === 'history'
                ? 'bg-white text-blue-700 border-t-2 border-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Call History ({patientCalls.length})</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {/* TAB 1: Click-to-Call Bridge */}
          {activeTab === 'bridge' && (
            <form ref={bridgeFormHook.formRef} noValidate onSubmit={handleInitiateClickToCall} className="space-y-5">
              <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-3">
                <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center flex-shrink-0 text-[10px] font-bold mt-0.5">
                  RP
                </div>
                <div>
                  <h4 className="font-bold text-blue-950">Documented Two-Stage Call Flow</h4>
                  <p className="mt-0.5 text-blue-800 leading-relaxed">
                    When initiated, the RP Digital Telephony Engine calls <strong>Calling Party A</strong> (Agent) first via your assigned DID ({config?.deskphone || '+254 20 790 0000'}). Once the agent answers, the platform dials <strong>Calling Party B</strong> ({patient.name}) and bridges both parties into a secure, logged clinical consultation.
                  </p>
                </div>
              </div>

              <FormBannerError message={bridgeFormHook.fieldErrors.form} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Agent Phone */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Calling Party A (Your Agent Phone) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      name="agentPhone"
                      value={agentPhone}
                      onChange={(e) => {
                        setAgentPhone(e.target.value);
                        bridgeFormHook.clearFieldError('agentPhone');
                      }}
                      placeholder="+254 700 000 000"
                      className={getInputErrorClass(
                        !!bridgeFormHook.fieldErrors.agentPhone,
                        'w-full pl-9 pr-3 py-2 border rounded-lg text-xs font-mono outline-none',
                        'border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                      )}
                    />
                  </div>
                  <FormFieldError message={bridgeFormHook.fieldErrors.agentPhone} />
                  <p className="text-[10px] text-slate-500 mt-1">This phone rings first. Answer to connect to patient.</p>
                </div>

                {/* Patient Destination Phone */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Calling Party B (Patient Mobile) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      name="patientPhone"
                      value={patientPhone}
                      onChange={(e) => {
                        setPatientPhone(e.target.value);
                        bridgeFormHook.clearFieldError('patientPhone');
                      }}
                      placeholder="+254 712 345 678"
                      className={getInputErrorClass(
                        !!bridgeFormHook.fieldErrors.patientPhone,
                        'w-full pl-9 pr-3 py-2 border rounded-lg text-xs font-mono outline-none',
                        'border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                      )}
                    />
                  </div>
                  <FormFieldError message={bridgeFormHook.fieldErrors.patientPhone} />
                  <p className="text-[10px] text-slate-500 mt-1">E.164 verified mobile for {patient.name}.</p>
                </div>
              </div>

              {/* Call Parameters */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Assigned Facility DID
                  </label>
                  <input
                    type="text"
                    disabled
                    value={config?.deskphone || '+254 20 790 0000'}
                    className="w-full px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-mono text-slate-600 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Ringing Wait Time (Seconds)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="60"
                    value={waitTimeSeconds}
                    onChange={(e) => setWaitTimeSeconds(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Max Call Limit (Seconds)
                  </label>
                  <input
                    type="number"
                    min="60"
                    max="3600"
                    value={callLimitSeconds}
                    onChange={(e) => setCallLimitSeconds(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-mono focus:ring-1 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* Consultation Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Clinical Consultation Notes / Purpose
                </label>
                <textarea
                  rows={2}
                  value={consultationNotes}
                  onChange={(e) => setConsultationNotes(e.target.value)}
                  placeholder="e.g., Monthly chronic refill review, blood pressure medication adherence check..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div className="pt-3 flex items-center justify-between gap-3 border-t border-slate-200">
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Call is isolated to this pharmacy tenant & logged in patient chart.</span>
                </div>
                <FormSubmitButton
                  type="submit"
                  isSubmitting={bridgeFormHook.isSubmitting}
                  isSlow={bridgeFormHook.isSlow}
                  disabled={!config?.enabled}
                  label="Initiate Click-to-Call"
                  loadingLabel="Initiating Two-Stage Call..."
                  icon={<PhoneCall className="w-4 h-4" />}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold text-xs shadow-md hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] transition-all flex items-center gap-2 disabled:opacity-50"
                />
              </div>
            </form>
          )}

          {/* TAB 2: Browser Web Phone */}
          {activeTab === 'browser_phone' && (
            <div className="space-y-5">
              <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs text-indigo-900">
                <div className="flex items-center gap-2 font-bold text-indigo-950">
                  <ExternalLink className="w-4 h-4 text-indigo-600" />
                  <span>RP Digital Browser-Based Web Phone (WebRTC)</span>
                </div>
                <p className="mt-1 text-indigo-800 leading-relaxed">
                  AfyaConnect integrates the official RP Digital web dialer directly into the dispensary interface. Before launch, the destination number ({patient.phone}) is validated, staff credentials are verified, and an authorized session is initialized.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Validated Launch URL</span>
                  <button
                    onClick={handleCopyUrl}
                    className="text-[11px] text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1"
                  >
                    {copiedUrl ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
                <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-700 break-all select-all">
                  {browserLaunchUrl || 'Generating launch URL...'}
                </div>
                <div className="text-[10px] text-slate-500">
                  Documented URL: <code className="text-blue-600">https://kenyavoice.rpdigitalphone.com/Browser-Phone/Phone/indexNew.php?mobile={patient.phone?.replace(/[^0-9]/g, '')}</code>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Opens in an independent dialer window so you can navigate patient records while speaking.
                </span>
                <button
                  onClick={() => handleGenerateBrowserPhone(true)}
                  disabled={launchingBrowser || !browserLaunchUrl}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold text-xs shadow-md hover:from-indigo-700 hover:to-purple-700 active:scale-[0.99] transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Launch Web Phone Window</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Patient Call History */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Consultation Call History for {patient.name} ({patientCalls.length} records)
                </span>
                <button
                  onClick={loadTelephonyContext}
                  className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Refresh</span>
                </button>
              </div>

              {loading ? (
                <div className="py-8 text-center text-xs text-slate-400">Loading call records...</div>
              ) : patientCalls.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs">
                  <Phone className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No calls logged yet for this patient</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Calls initiated via Click-to-Call or inbound webhooks will be automatically correlated here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {patientCalls.map((call) => (
                    <div
                      key={call.id}
                      className="p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-300 transition-colors space-y-2.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              call.status === 'ANSWER' || call.status === 'COMPLETED'
                                ? 'bg-emerald-500'
                                : call.status === 'BUSY'
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          <span className="text-xs font-bold text-slate-900">
                            {call.direction === 'inbound' ? 'Inbound Call' : 'Outbound Call'}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 font-semibold text-slate-700 border border-slate-200">
                            {call.status}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(call.start_time).toLocaleString()}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Duration</span>
                          <span className="font-semibold text-slate-700">
                            {Math.floor(call.duration_seconds / 60)}m {call.duration_seconds % 60}s
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Staff / Agent</span>
                          <span className="font-medium text-slate-700">{call.staff_name || 'Staff Member'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Deskphone DID</span>
                          <span className="font-mono text-[11px] text-slate-600">{call.deskphone}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Call SID</span>
                          <span className="font-mono text-[10px] text-slate-500 truncate block">
                            {call.call_sid || call.uid}
                          </span>
                        </div>
                      </div>

                      {/* Follow-up Notes Display */}
                      {call.follow_up_notes && (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 font-semibold">
                            <span>Clinical Follow-up Note</span>
                            <span>By: {call.follow_up_by || call.staff_name}</span>
                          </div>
                          <p className="italic text-slate-800">"{call.follow_up_notes}"</p>
                          {call.follow_up_action && (
                            <div className="text-[11px] text-blue-700 font-medium">
                              Next Action: {call.follow_up_action}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Actions: Play Recording & Add Follow-up */}
                      <div className="flex items-center justify-between pt-1 text-xs">
                        {call.recording_url && call.recording_authorized ? (
                          <button
                            onClick={() => handlePlayAudio(call.recording_url!)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-medium flex items-center gap-1.5 transition-colors"
                          >
                            {activeAudioUrl === call.recording_url && isPlayingAudio ? (
                              <>
                                <Pause className="w-3 h-3 text-emerald-600" />
                                <span>Pause Recording</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 text-emerald-600" />
                                <span>Play Recording</span>
                              </>
                            )}
                          </button>
                        ) : call.recording_url && !call.recording_authorized ? (
                          <span className="text-[10px] text-amber-700 flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            <span>Recording Restricted (Domain Unverified)</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">No audio recording</span>
                        )}

                        <button
                          onClick={() => {
                            setSelectedCallForNote(call);
                            setNewNoteText(call.follow_up_notes || '');
                            setNewNextAction(call.follow_up_action || '');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium flex items-center gap-1.5 transition-colors"
                        >
                          <FileText className="w-3 h-3 text-slate-500" />
                          <span>{call.follow_up_notes ? 'Edit Follow-up' : 'Add Follow-up'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Follow-up Note Modal Overlay */}
        {selectedCallForNote && (
          <div className="fixed inset-0 z-60 flex justify-center bg-slate-900/40 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
            <form
              ref={noteFormHook.formRef}
              noValidate
              onSubmit={handleSaveFollowUpNote}
              className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">Clinical Consultation Follow-up</h4>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCallForNote(null);
                    noteFormHook.resetFormState();
                  }}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <FormBannerError message={noteFormHook.fieldErrors.form} />

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Follow-up Notes <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    name="newNoteText"
                    value={newNoteText}
                    onChange={(e) => {
                      setNewNoteText(e.target.value);
                      noteFormHook.clearFieldError('newNoteText');
                    }}
                    placeholder="Patient confirmed taking morning dose, reports slight dizziness, recommended reviewing hydration..."
                    className={getInputErrorClass(
                      !!noteFormHook.fieldErrors.newNoteText,
                      'w-full px-3 py-2 border rounded-lg text-xs outline-none',
                      'border-slate-300 focus:ring-2 focus:ring-blue-500'
                    )}
                  />
                  <FormFieldError message={noteFormHook.fieldErrors.newNoteText} />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Next Recommended Action
                  </label>
                  <input
                    type="text"
                    value={newNextAction}
                    onChange={(e) => setNewNextAction(e.target.value)}
                    placeholder="e.g. Adherence review call in 7 days, schedule BP check..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCallForNote(null);
                    noteFormHook.resetFormState();
                  }}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  type="submit"
                  isSubmitting={noteFormHook.isSubmitting}
                  isSlow={noteFormHook.isSlow}
                  label="Save Follow-up Note"
                  loadingLabel="Saving..."
                  className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
                />
              </div>
            </form>
          </div>
        )}

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>RP Digital Cloud Voice Gateway Online</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white font-medium text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
