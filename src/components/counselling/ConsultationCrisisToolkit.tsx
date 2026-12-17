import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  HeartHandshake,
  MapPin,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ClientSafetyPlan,
  CounsellingSosIncident,
  SafetyPlanSupportContact,
  SosEmergencyType,
  SosRiskClassification,
  SuicideRiskAssessment,
  SuicideRiskLevel,
} from '../../types';
import { api } from '../../services/api';
import {
  emitAppToast,
  isValidKenyanPhone,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

const QUICK_TIPS_TEN: string[] = [
  'Remain calm, steady, and non-judgmental — your tone helps regulate acute distress.',
  'Maintain active consultation engagement; NEVER abruptly end the call or abandon the client.',
  'Ask directly and compassionately about thoughts, intent, plan, and timeframe without stigma.',
  'Never minimize distress, argue, lecture, or promise absolute secrecy when life safety is at risk.',
  'Confirm the client’s exact current physical location and nearby landmarks immediately.',
  'Check immediate safety and encourage stepping away from hazardous items or lethal means.',
  'Never leave a client in imminent danger unsupported without activating clinical escalation.',
  'Identify at least two trusted personal support contacts and verify consent / safeguarding safety first.',
  'Activate SOS or involve Emergency Services (SHA 922, Police 999 / 112) when immediate safety requires it.',
  'Document clinical observations, safety actions, emergency disclosures, and follow-up objectively.',
];

const EMERGENCY_TYPES: SosEmergencyType[] = [
  'Risk of self-harm or suicide',
  'Threat of harm from another person',
  'Physical violence or assault',
  'Abuse or safeguarding emergency',
  'Serious medical emergency',
  'Other urgent clinical emergency',
];

const RISK_LEVELS: SuicideRiskLevel[] = [
  'Low concern',
  'Moderate concern',
  'High concern',
  'Imminent danger / emergency',
];

interface ConsultationCrisisToolkitProps {
  facilityId: string;
  facilityName: string;
  consultationId?: string;
  bookingCaseId?: string;
  clientProfileId?: string;
  clientName: string;
  clientPhone?: string;
  consultationMode?: 'physical' | 'video' | 'phone' | 'chat' | 'unknown';
  compact?: boolean;
  onIncidentUpdated?: (incident: CounsellingSosIncident) => void;
}

export const ConsultationCrisisToolkit: React.FC<ConsultationCrisisToolkitProps> = ({
  facilityId,
  facilityName,
  consultationId,
  bookingCaseId,
  clientProfileId,
  clientName,
  clientPhone,
  consultationMode = 'video',
  compact = false,
  onIncidentUpdated,
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [triggeringSos, setTriggeringSos] = useState(false);
  const [sosOfflineError, setSosOfflineError] = useState<string | null>(null);
  const [activeIncident, setActiveIncident] = useState<CounsellingSosIncident | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  // Post-SOS quick context update form
  const [showContextForm, setShowContextForm] = useState(false);
  const [contextForm, setContextForm] = useState({
    emergency_type: 'Risk of self-harm or suicide' as SosEmergencyType,
    risk_classification: 'Critical – Immediate danger' as SosRiskClassification,
    description: '',
    client_location_text: '',
    landmarks_or_notes: '',
    suspected_perpetrator_contact: false,
    do_not_contact_emergency_contact: false,
    warning_reason: '',
  });
  const [savingContext, setSavingContext] = useState(false);

  // Quick call log state
  const [callLogTarget, setCallLogTarget] = useState<{
    target_party: 'client' | 'counsellor' | 'emergency_contact' | 'sha_ambulance_922' | 'police_999' | 'police_112';
    target_label: string;
    dialed_number?: string;
  } | null>(null);
  const [callOutcomeNote, setCallOutcomeNote] = useState('');

  // Suicide Risk Assessment & Collaborative Safety Plan Modal
  const [showSuicideModal, setShowSuicideModal] = useState(false);
  const [modalStep, setModalStep] = useState<'assessment' | 'safety_plan' | 'print_plan'>('assessment');
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);
  const [savedAssessment, setSavedAssessment] = useState<SuicideRiskAssessment | null>(null);
  const [savedPlan, setSavedPlan] = useState<ClientSafetyPlan | null>(null);

  const callLogFormHook = useCreateForm<'call_outcome'>();
  const contextFormHook = useCreateForm<'client_location_text' | 'description'>();
  const assessmentFormHook = useCreateForm<
    'presenting_concern' | 'protective_factors_and_support' | 'clinical_notes'
  >();
  const safetyPlanFormHook = useCreateForm<
    | 'contacts'
    | 'people_to_contact_in_distress'
    | 'professional_services_to_contact'
    | 'safe_environments_or_actions'
    | 'steps_to_reduce_access_to_means'
    | 'follow_up_arrangements'
  >();

  const [assessmentForm, setAssessmentForm] = useState({
    presenting_concern: '',
    clinical_observations: '',
    thoughts_of_self_harm_or_suicide: 'yes' as 'yes' | 'no',
    thoughts_timing: 'current' as 'current' | 'historical' | 'both' | 'not_applicable',
    suicidal_intent: 'no' as 'yes' | 'no',
    suicidal_intent_details: '',
    plan_made: 'no' as 'yes' | 'no',
    plan_summary: '',
    access_to_means_summary: '',
    previous_history_summary: '',
    distress_level: 'high' as 'low' | 'moderate' | 'high' | 'severe',
    protective_factors_and_support: '',
    substance_or_contributing_concerns: '',
    overall_risk_assessment: '',
    immediate_intervention_required: false,
    clinical_notes: '',
    clinician_risk_classification: 'High concern' as SuicideRiskLevel,
    quick_tips_acknowledged: true,
  });

  const [safetyPlanForm, setSafetyPlanForm] = useState({
    section_a_support_commitment_accepted: true,
    personal_support_contacts: [
      {
        id: 'spc-init-1',
        full_name: '',
        phone: '',
        relationship: '',
        consent_status: 'consent_given' as SafetyPlanSupportContact['consent_status'],
        emergency_contact: true,
        preferred_contact_method: 'call' as SafetyPlanSupportContact['preferred_contact_method'],
        verification_status: 'Pending' as SafetyPlanSupportContact['verification_status'],
      },
      {
        id: 'spc-init-2',
        full_name: '',
        phone: '',
        relationship: '',
        consent_status: 'emergency_only' as SafetyPlanSupportContact['consent_status'],
        emergency_contact: true,
        preferred_contact_method: 'call' as SafetyPlanSupportContact['preferred_contact_method'],
        verification_status: 'Pending' as SafetyPlanSupportContact['verification_status'],
      },
    ] as SafetyPlanSupportContact[],
    section_d_safety_actions: {
      people_to_contact_in_distress: '',
      professional_services_to_contact: `${facilityName} Crisis Desk · SHA Ambulance 922 · Police 999 / 112`,
      safe_environments_or_actions: '',
      steps_to_reduce_access_to_means: '',
      follow_up_arrangements: '',
      additional_clinical_interventions: '',
    },
    section_e_acknowledgement: {
      client_signed: false,
      client_signature_name: clientName,
      client_declined_to_sign: false,
      client_decline_reason: '',
    },
  });

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Load existing active SOS incident for this session or booking (non-blocking)
  useEffect(() => {
    if (!facilityId || (!consultationId && !bookingCaseId)) return;
    api
      .getCounsellingSosIncidents(facilityId)
      .then((res) => {
        const match = (res.incidents || []).find(
          (inc) =>
            inc.status !== 'closed' &&
            ((consultationId && inc.consultation_id === consultationId) ||
              (bookingCaseId && inc.booking_case_id === bookingCaseId))
        );
        if (match) {
          setActiveIncident(match);
          setContextForm({
            emergency_type: match.emergency_type || 'Risk of self-harm or suicide',
            risk_classification: match.risk_classification,
            description: match.description || '',
            client_location_text: match.session_location.client_location_text || '',
            landmarks_or_notes: match.session_location.landmarks_or_notes || '',
            suspected_perpetrator_contact: Boolean(match.safeguarding_warning?.suspected_perpetrator_contact),
            do_not_contact_emergency_contact: Boolean(match.safeguarding_warning?.do_not_contact_emergency_contact),
            warning_reason: match.safeguarding_warning?.warning_reason || '',
          });
        }
      })
      .catch(() => {});
  }, [facilityId, consultationId, bookingCaseId]);

  const handleSingleClickSos = async (
    sourceTrigger: 'consultation_sos_button' | 'suicide_assessment_escalation' | 'counselling_case_sos' = 'consultation_sos_button'
  ) => {
    setSosOfflineError(null);
    setBannerNotice(null);

    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setSosOfflineError(
        'DEVICE OFFLINE: SOS alert could NOT be transmitted digitally. Call SHA Ambulance 922, Police 999 / 112, or emergency contacts immediately.'
      );
      return;
    }

    setTriggeringSos(true);
    try {
      const res = await api.triggerCounsellingSos(facilityId, {
        source_trigger: sourceTrigger,
        consultation_id: consultationId,
        booking_case_id: bookingCaseId,
        suicide_assessment_id: savedAssessment?.id,
        client_profile_id: clientProfileId,
        client_name: clientName,
        client_phone: clientPhone,
        consultation_mode: consultationMode,
        emergency_type:
          sourceTrigger === 'suicide_assessment_escalation'
            ? 'Risk of self-harm or suicide'
            : undefined,
        risk_classification: 'Critical – Immediate danger',
      });
      setActiveIncident(res.incident);
      setContextForm({
        emergency_type: res.incident.emergency_type || 'Risk of self-harm or suicide',
        risk_classification: res.incident.risk_classification,
        description: res.incident.description || '',
        client_location_text: res.incident.session_location.client_location_text || '',
        landmarks_or_notes: res.incident.session_location.landmarks_or_notes || '',
        suspected_perpetrator_contact: Boolean(res.incident.safeguarding_warning?.suspected_perpetrator_contact),
        do_not_contact_emergency_contact: Boolean(res.incident.safeguarding_warning?.do_not_contact_emergency_contact),
        warning_reason: res.incident.safeguarding_warning?.warning_reason || '',
      });
      const msg = res.deduplicated
        ? `Active SOS ${res.incident.incident_reference} preserved — repeated alert timestamp recorded without overwriting prior history.`
        : `SOS ${res.incident.incident_reference} triggered. Consultation remains open — continue supporting the client.`;
      setBannerNotice(msg);
      emitAppToast(msg, 'success');
      onIncidentUpdated?.(res.incident);
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setSosOfflineError(
        `SOS alert could not be transmitted (${friendly}). Use direct telephone numbers (922 / 999 / 112) immediately.`
      );
      emitAppToast('SOS transmission failed. Call 922, 999, or 112 immediately.', 'error');
    } finally {
      setTriggeringSos(false);
    }
  };

  const handleSaveSosContext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIncident) return;
    setSavingContext(true);
    const res = await contextFormHook.runSubmit(async () => {
      const updated = await api.updateCounsellingSosContext(facilityId, activeIncident.id, {
        emergency_type: contextForm.emergency_type,
        risk_classification: contextForm.risk_classification,
        description: contextForm.description,
        client_location_text: contextForm.client_location_text,
        landmarks_or_notes: contextForm.landmarks_or_notes,
        safeguarding_warning: {
          suspected_perpetrator_contact: contextForm.suspected_perpetrator_contact,
          do_not_contact_emergency_contact: contextForm.do_not_contact_emergency_contact,
          warning_reason: contextForm.warning_reason,
        },
      });
      setActiveIncident(updated.incident);
      setShowContextForm(false);
      const msg = `Emergency classification & location saved for ${updated.incident.incident_reference}.`;
      setBannerNotice(msg);
      emitAppToast(msg, 'success');
      onIncidentUpdated?.(updated.incident);
      return updated;
    });
    setSavingContext(false);
    return res;
  };

  const handleRetryAlerts = async () => {
    if (!activeIncident) return;
    setTriggeringSos(true);
    try {
      const res = await api.retryCounsellingSosNotifications(facilityId, activeIncident.id);
      setActiveIncident(res.incident);
      const msg = res.incident.has_delivery_failures
        ? 'Retry completed with channel failures — inspect delivery status or dial directly.'
        : `Alert retry delivered for ${res.incident.incident_reference}.`;
      setBannerNotice(msg);
      emitAppToast(msg, res.incident.has_delivery_failures ? 'error' : 'success');
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setSosOfflineError(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setTriggeringSos(false);
    }
  };

  const handleLogCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeIncident || !callLogTarget) return;
    const valid = callLogFormHook.validateFields([
      { field: 'call_outcome', value: callOutcomeNote, required: true },
    ]);
    if (!valid) return;

    await callLogFormHook.runSubmit(async () => {
      const res = await api.logCounsellingSosCall(facilityId, activeIncident.id, {
        target_party: callLogTarget.target_party,
        target_label: callLogTarget.target_label,
        dialed_number: callLogTarget.dialed_number,
        call_outcome: callOutcomeNote.trim(),
      });
      setActiveIncident(res.incident);
      setCallLogTarget(null);
      setCallOutcomeNote('');
      callLogFormHook.resetFormState();
      emitAppToast('Emergency call log recorded.', 'success');
      onIncidentUpdated?.(res.incident);
    });
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setModalSuccess(null);
    const valid = assessmentFormHook.validateFields([
      { field: 'presenting_concern', value: assessmentForm.presenting_concern, required: true },
      { field: 'protective_factors_and_support', value: assessmentForm.protective_factors_and_support, required: true },
      { field: 'clinical_notes', value: assessmentForm.clinical_notes, required: true },
    ]);
    if (!valid) return;

    await assessmentFormHook.runSubmit(async () => {
      const res = await api.createSuicideRiskAssessment(facilityId, {
        ...assessmentForm,
        consultation_id: consultationId,
        booking_case_id: bookingCaseId,
        client_profile_id: clientProfileId,
        client_name: clientName,
        client_phone: clientPhone,
        linked_sos_incident_id: activeIncident?.id,
      });
      setSavedAssessment(res.assessment);
      const msg = `Suicide Risk Assessment ${res.assessment.assessment_reference} recorded (${res.assessment.clinician_risk_classification}). Proceed to Collaborative Safety Plan.`;
      setModalSuccess(msg);
      emitAppToast('Suicide risk assessment saved.', 'success');
      assessmentFormHook.resetFormState();
      setModalStep('safety_plan');
    });
  };

  const handleSaveSafetyPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setModalSuccess(null);

    const validContacts = safetyPlanForm.personal_support_contacts.filter(
      (c) => c.full_name.trim() && c.phone.trim() && c.relationship.trim()
    );
    if (validContacts.length < 2) {
      const msg =
        'Minimum 2 personal support / emergency contacts (Full Name, Phone, Relationship) are required before saving this Safety Plan.';
      safetyPlanFormHook.failField('contacts', msg);
      setModalError(msg);
      return;
    }

    const badPhone = validContacts.find((c) => !isValidKenyanPhone(c.phone));
    if (badPhone) {
      const msg = 'Enter a valid Kenyan phone number, e.g. 0712 345 678';
      safetyPlanFormHook.failField('contacts', msg);
      setModalError(msg);
      return;
    }

    const valid = safetyPlanFormHook.validateFields([
      {
        field: 'people_to_contact_in_distress',
        value: safetyPlanForm.section_d_safety_actions.people_to_contact_in_distress,
        required: true,
      },
      {
        field: 'professional_services_to_contact',
        value: safetyPlanForm.section_d_safety_actions.professional_services_to_contact,
        required: true,
      },
      {
        field: 'safe_environments_or_actions',
        value: safetyPlanForm.section_d_safety_actions.safe_environments_or_actions,
        required: true,
      },
      {
        field: 'steps_to_reduce_access_to_means',
        value: safetyPlanForm.section_d_safety_actions.steps_to_reduce_access_to_means,
        required: true,
      },
      {
        field: 'follow_up_arrangements',
        value: safetyPlanForm.section_d_safety_actions.follow_up_arrangements,
        required: true,
      },
    ]);
    if (!valid) return;

    await safetyPlanFormHook.runSubmit(async () => {
      const res = await api.createClientSafetyPlan(facilityId, {
        assessment_id: savedAssessment?.id,
        consultation_id: consultationId,
        booking_case_id: bookingCaseId,
        client_profile_id: clientProfileId,
        client_name: clientName,
        section_a_support_commitment_accepted: safetyPlanForm.section_a_support_commitment_accepted,
        personal_support_contacts: validContacts,
        section_d_safety_actions: safetyPlanForm.section_d_safety_actions,
        section_e_acknowledgement: {
          ...safetyPlanForm.section_e_acknowledgement,
          counsellor_confirmed: true,
        },
      });
      setSavedPlan(res.safety_plan);
      const msg = `Collaborative Safety Plan ${res.safety_plan.plan_reference} saved cleanly (${res.safety_plan.personal_support_contacts.length} verified/registered support contacts).`;
      setModalSuccess(msg);
      emitAppToast('Collaborative safety plan saved.', 'success');
      safetyPlanFormHook.resetFormState();
    });
  };

  const addSupportContactRow = () => {
    setSafetyPlanForm((prev) => ({
      ...prev,
      personal_support_contacts: [
        ...prev.personal_support_contacts,
        {
          id: `spc-${Date.now()}-${prev.personal_support_contacts.length}`,
          full_name: '',
          phone: '',
          relationship: '',
          consent_status: 'consent_given',
          emergency_contact: true,
          preferred_contact_method: 'call',
          verification_status: 'Pending',
        },
      ],
    }));
  };

  const updateSupportContact = (idx: number, patch: Partial<SafetyPlanSupportContact>) => {
    setSafetyPlanForm((prev) => ({
      ...prev,
      personal_support_contacts: prev.personal_support_contacts.map((c, i) =>
        i === idx ? { ...c, ...patch } : c
      ),
    }));
  };

  const removeSupportContactRow = (idx: number) => {
    if (safetyPlanForm.personal_support_contacts.length <= 2) return;
    setSafetyPlanForm((prev) => ({
      ...prev,
      personal_support_contacts: prev.personal_support_contacts.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Persistent Clinical Crisis Bar */}
      <div
        className={`rounded-xl border ${
          activeIncident
            ? 'bg-rose-50 border-rose-300'
            : 'bg-slate-50 border-slate-200'
        } ${compact ? 'p-2.5' : 'p-3.5'} flex flex-wrap items-center justify-between gap-2.5`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ShieldAlert className={`w-4 h-4 shrink-0 ${activeIncident ? 'text-rose-700' : 'text-rose-600'}`} />
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">
              {activeIncident
                ? `ACTIVE SOS: ${activeIncident.incident_reference} · ${activeIncident.status.replace(/_/g, ' ').toUpperCase()}`
                : 'Clinical Safety & Emergency Crisis Controls'}
            </p>
            <p className="text-[11px] text-slate-600 truncate">
              Client: {clientName} · Mode: {consultationMode.toUpperCase()}
              {!isOnline && ' · OFFLINE DETECTED'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={triggeringSos}
            onClick={() => handleSingleClickSos('consultation_sos_button')}
            className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white rounded-lg font-bold tracking-wide flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{triggeringSos ? 'Sending SOS...' : 'SOS – EMERGENCY ALERT'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setModalSuccess(null);
              setShowSuicideModal(true);
            }}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            <span>Suicide Risk Assessment</span>
          </button>
        </div>
      </div>

      {/* Offline or Delivery Failure Critical Notice (NEVER claim sent when offline/failed) */}
      {(!isOnline || sosOfflineError || activeIncident?.has_delivery_failures) && (
        <div className="p-3 bg-rose-100 border border-rose-400 rounded-xl text-rose-950 space-y-2">
          <div className="flex items-start gap-2 font-bold">
            <WifiOff className="w-4 h-4 text-rose-800 shrink-0 mt-0.5" />
            <div>
              {sosOfflineError ||
                (!isOnline
                  ? 'NETWORK OFFLINE: Real-time digital SOS notifications cannot be sent while offline.'
                  : 'DELIVERY FAILURE DETECTED: One or more SOS notification channels failed to deliver.')}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="tel:922" className="px-2.5 py-1 bg-rose-800 text-white rounded font-bold inline-flex items-center gap-1">
              <Phone className="w-3 h-3" /> Call 922 (SHA Ambulance)
            </a>
            <a href="tel:999" className="px-2.5 py-1 bg-rose-800 text-white rounded font-bold inline-flex items-center gap-1">
              <Phone className="w-3 h-3" /> Call 999 (Police)
            </a>
            <a href="tel:112" className="px-2.5 py-1 bg-rose-800 text-white rounded font-bold inline-flex items-center gap-1">
              <Phone className="w-3 h-3" /> Call 112 (Emergency)
            </a>
            {activeIncident && (
              <button
                type="button"
                onClick={handleRetryAlerts}
                className="px-2.5 py-1 bg-white border border-rose-400 text-rose-900 rounded font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Retry Digital Alerts
              </button>
            )}
          </div>
        </div>
      )}

      {bannerNotice && (
        <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 font-medium flex items-center justify-between gap-2">
          <span>{bannerNotice}</span>
          <button type="button" onClick={() => setBannerNotice(null)} className="text-emerald-700 font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Active Incident Live Panel inside Consultation */}
      {activeIncident && !compact && (
        <div className="border border-rose-300 bg-white rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-rose-100 pb-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-bold text-rose-800">{activeIncident.incident_reference}</span>
                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-bold uppercase text-[10px]">
                  {activeIncident.status.replace(/_/g, ' ')}
                </span>
                {activeIncident.acknowledged_at ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold text-[10px]">
                    Acknowledged by {activeIncident.acknowledged_by_name}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold text-[10px]">
                    Awaiting Clinical Manager Acknowledgement
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10px]">
                  {activeIncident.alert_sent ? 'Internal Alert Sent' : 'Alert Pending/Failed'}
                </span>
                {activeIncident.emergency_services_contacted && (
                  <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold text-[10px]">
                    Emergency Services Called
                  </span>
                )}
                {activeIncident.response_confirmed && (
                  <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-semibold text-[10px]">
                    External Response Confirmed
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  {activeIncident.session_location.location_type === 'facility_premises'
                    ? `On-site: ${activeIncident.session_location.facility_address}`
                    : activeIncident.session_location.client_location_text || 'Location not yet confirmed'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowContextForm((v) => !v)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              {showContextForm ? 'Hide Context Form' : 'Update Classification / Location'}
            </button>
          </div>

          {activeIncident.missing_emergency_contact && (
            <div className="p-2.5 bg-rose-50 border border-rose-300 rounded-lg text-rose-900 font-semibold">
              NO EMERGENCY CONTACT ON FILE — Do not delay emergency response. Call SHA Ambulance 922 or Police 999 / 112 directly if immediate danger exists.
            </div>
          )}

          {activeIncident.safeguarding_warning?.do_not_contact_emergency_contact && (
            <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-lg text-amber-950 font-semibold">
              SAFEGUARDING ALERT: Next-of-Kin / Emergency contact flagged as possible source of harm — contact disabled ({activeIncident.safeguarding_warning.warning_reason || 'Abuse / safeguarding precaution'}).
            </div>
          )}

          {/* Direct Call Buttons (Separate from external dispatch confirmation) */}
          <div className="flex flex-wrap gap-2">
            {activeIncident.client_phone && (
              <a
                href={`tel:${activeIncident.client_phone}`}
                onClick={() =>
                  setCallLogTarget({
                    target_party: 'client',
                    target_label: `Client (${activeIncident.client_name})`,
                    dialed_number: activeIncident.client_phone,
                  })
                }
                className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1"
              >
                <Phone className="w-3 h-3" /> Call Client ({activeIncident.client_phone})
              </a>
            )}
            {!activeIncident.safeguarding_warning?.do_not_contact_emergency_contact &&
              activeIncident.emergency_contacts_snapshot.map((ec, idx) => (
                <a
                  key={`${ec.phone}-${idx}`}
                  href={`tel:${ec.phone}`}
                  onClick={() =>
                    setCallLogTarget({
                      target_party: 'emergency_contact',
                      target_label: `${ec.name} (${ec.relationship})`,
                      dialed_number: ec.phone,
                    })
                  }
                  className="px-2.5 py-1.5 border border-slate-300 bg-slate-50 text-slate-900 rounded-lg font-semibold inline-flex items-center gap-1"
                >
                  <Phone className="w-3 h-3" /> Call {ec.name} ({ec.phone})
                </a>
              ))}
            <a
              href="tel:922"
              onClick={() =>
                setCallLogTarget({
                  target_party: 'sha_ambulance_922',
                  target_label: 'SHA Ambulance 922',
                  dialed_number: '922',
                })
              }
              className="px-2.5 py-1.5 bg-rose-700 text-white rounded-lg font-bold inline-flex items-center gap-1"
            >
              <Phone className="w-3 h-3" /> CALL 922 (SHA Ambulance)
            </a>
            <a
              href="tel:999"
              onClick={() =>
                setCallLogTarget({
                  target_party: 'police_999',
                  target_label: 'Police 999',
                  dialed_number: '999',
                })
              }
              className="px-2.5 py-1.5 bg-rose-700 text-white rounded-lg font-bold inline-flex items-center gap-1"
            >
              <Phone className="w-3 h-3" /> CALL 999
            </a>
            <a
              href="tel:112"
              onClick={() =>
                setCallLogTarget({
                  target_party: 'police_112',
                  target_label: 'Emergency 112',
                  dialed_number: '112',
                })
              }
              className="px-2.5 py-1.5 bg-rose-700 text-white rounded-lg font-bold inline-flex items-center gap-1"
            >
              <Phone className="w-3 h-3" /> CALL 112
            </a>
          </div>

          {callLogTarget && (
            <form
              ref={callLogFormHook.formRef}
              noValidate
              onSubmit={handleLogCall}
              className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
            >
              <FormBannerError
                message={callLogFormHook.fieldErrors.form}
                onDismiss={() => callLogFormHook.clearFieldError('form')}
              />
              <div className="flex flex-wrap items-start gap-2">
                <span className="font-semibold text-slate-800 pt-1.5">Log call to {callLogTarget.target_label}:</span>
                <div className="flex-1 min-w-[220px]">
                  <input
                    name="call_outcome"
                    value={callOutcomeNote}
                    onChange={(e) => {
                      setCallOutcomeNote(e.target.value);
                      callLogFormHook.clearFieldError('call_outcome');
                    }}
                    placeholder="Call outcome (e.g., Answered, ambulance team alerted, awaiting callback)"
                    className={getInputErrorClass(
                      Boolean(callLogFormHook.fieldErrors.call_outcome),
                      'w-full px-2.5 py-1.5 border rounded bg-white'
                    )}
                  />
                  <FormFieldError message={callLogFormHook.fieldErrors.call_outcome} />
                </div>
                <FormSubmitButton
                  isSubmitting={callLogFormHook.isSubmitting}
                  isSlow={callLogFormHook.isSlow}
                  label="Save Call Log"
                  loadingLabel="Saving..."
                  className="px-3 py-1.5 bg-slate-900 text-white rounded font-semibold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCallLogTarget(null);
                    callLogFormHook.resetFormState();
                  }}
                  className="px-2 py-1.5 text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {showContextForm && (
            <form
              ref={contextFormHook.formRef}
              noValidate
              onSubmit={handleSaveSosContext}
              className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5"
            >
              <FormBannerError
                message={contextFormHook.fieldErrors.form}
                onDismiss={() => contextFormHook.clearFieldError('form')}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Emergency Type</label>
                  <select
                    value={contextForm.emergency_type}
                    onChange={(e) => setContextForm({ ...contextForm, emergency_type: e.target.value as SosEmergencyType })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    {EMERGENCY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Risk Classification</label>
                  <select
                    value={contextForm.risk_classification}
                    onChange={(e) => setContextForm({ ...contextForm, risk_classification: e.target.value as SosRiskClassification })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    <option value="Critical – Immediate danger">Critical – Immediate danger</option>
                    <option value="High – Urgent intervention required">High – Urgent intervention required</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Confirmed Physical Location (for Remote Sessions)</label>
                  <input
                    name="client_location_text"
                    value={contextForm.client_location_text}
                    onChange={(e) => setContextForm({ ...contextForm, client_location_text: e.target.value })}
                    placeholder="Street, Estate, House No, Town..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nearby Landmarks / Access Notes</label>
                  <input
                    value={contextForm.landmarks_or_notes}
                    onChange={(e) => setContextForm({ ...contextForm, landmarks_or_notes: e.target.value })}
                    placeholder="Gate colour, floor, nearest stage..."
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Brief Situation Summary (Clinical Restricted)</label>
                <textarea
                  name="description"
                  rows={2}
                  value={contextForm.description}
                  onChange={(e) => setContextForm({ ...contextForm, description: e.target.value })}
                  placeholder="Immediate clinical risk summary..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-amber-900">
                <input
                  type="checkbox"
                  checked={contextForm.do_not_contact_emergency_contact}
                  onChange={(e) =>
                    setContextForm({
                      ...contextForm,
                      suspected_perpetrator_contact: e.target.checked,
                      do_not_contact_emergency_contact: e.target.checked,
                    })
                  }
                />
                <span>Safeguarding Alert: Emergency contact may be a source of harm / alleged perpetrator (block outreach)</span>
              </label>
              <FormSubmitButton
                isSubmitting={contextFormHook.isSubmitting || savingContext}
                isSlow={contextFormHook.isSlow}
                label="Save SOS Details"
                loadingLabel="Saving..."
                className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
              />
            </form>
          )}
        </div>
      )}

      {/* MODAL: SUICIDE RISK ASSESSMENT, 10 QUICK TIPS & COLLABORATIVE SAFETY PLAN */}
      {showSuicideModal && (
        <div className="fixed inset-0 z-[60] bg-slate-950/80 flex justify-center items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full p-5 space-y-4 text-xs max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-5xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                  AfyaConnect Clinical Governance · Suicide Risk &amp; Safety Protocol
                </p>
                <h3 className="text-base font-bold text-slate-900">
                  Structured Suicide Risk Assessment &amp; Collaborative Safety Plan · {clientName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={triggeringSos}
                  onClick={() => handleSingleClickSos('suicide_assessment_escalation')}
                  className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>SOS – IMMEDIATE CLINICAL ESCALATION</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSuicideModal(false)}
                  className="p-1.5 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Step Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setModalStep('assessment')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  modalStep === 'assessment' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                1. Structured Suicide Risk Assessment
              </button>
              <button
                type="button"
                onClick={() => setModalStep('safety_plan')}
                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                  modalStep === 'safety_plan' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                2. Collaborative Client Safety Plan (Sections A–E)
              </button>
              {savedPlan && (
                <button
                  type="button"
                  onClick={() => setModalStep('print_plan')}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1 ${
                    modalStep === 'print_plan' ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" /> 3. Printable Safety Plan
                </button>
              )}
            </div>

            <FormBannerError
              message={modalError || assessmentFormHook.fieldErrors.form || safetyPlanFormHook.fieldErrors.form}
              onDismiss={() => {
                setModalError(null);
                assessmentFormHook.clearFieldError('form');
                safetyPlanFormHook.clearFieldError('form');
              }}
            />
            {modalSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{modalSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Left 2 Columns: Assessment / Safety Plan / Printable Plan */}
              <div className="lg:col-span-2 space-y-4">
                {modalStep === 'assessment' && (
                  <form
                    ref={assessmentFormHook.formRef}
                    noValidate
                    onSubmit={handleSaveAssessment}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Presenting Concern *</label>
                        <textarea
                          name="presenting_concern"
                          rows={2}
                          value={assessmentForm.presenting_concern}
                          onChange={(e) => {
                            setAssessmentForm({ ...assessmentForm, presenting_concern: e.target.value });
                            assessmentFormHook.clearFieldError('presenting_concern');
                          }}
                          placeholder="Reason for assessment and immediate concern disclosed..."
                          className={getInputErrorClass(
                            Boolean(assessmentFormHook.fieldErrors.presenting_concern),
                            'w-full px-2.5 py-1.5 border rounded-lg'
                          )}
                        />
                        <FormFieldError message={assessmentFormHook.fieldErrors.presenting_concern} />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Clinical Observations</label>
                        <textarea
                          rows={2}
                          value={assessmentForm.clinical_observations}
                          onChange={(e) => setAssessmentForm({ ...assessmentForm, clinical_observations: e.target.value })}
                          placeholder="Affect, agitation, tearfulness, hopelessness, coherence..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Thoughts of Self-Harm / Suicide?</label>
                        <select
                          value={assessmentForm.thoughts_of_self_harm_or_suicide}
                          onChange={(e) =>
                            setAssessmentForm({
                              ...assessmentForm,
                              thoughts_of_self_harm_or_suicide: e.target.value as 'yes' | 'no',
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Current vs Historical</label>
                        <select
                          value={assessmentForm.thoughts_timing}
                          onChange={(e) =>
                            setAssessmentForm({
                              ...assessmentForm,
                              thoughts_timing: e.target.value as any,
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="current">Current / Active</option>
                          <option value="historical">Historical Only</option>
                          <option value="both">Both Current &amp; Historical</option>
                          <option value="not_applicable">Not Applicable</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Distress Level</label>
                        <select
                          value={assessmentForm.distress_level}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, distress_level: e.target.value as any })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="low">Low</option>
                          <option value="moderate">Moderate</option>
                          <option value="high">High</option>
                          <option value="severe">Severe</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Suicidal Intent Present?</label>
                        <select
                          value={assessmentForm.suicidal_intent}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, suicidal_intent: e.target.value as 'yes' | 'no' })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white mb-1.5"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </select>
                        <input
                          value={assessmentForm.suicidal_intent_details}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, suicidal_intent_details: e.target.value })
                          }
                          placeholder="Clinical intent summary / timeframe..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Plan Made?</label>
                        <select
                          value={assessmentForm.plan_made}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, plan_made: e.target.value as 'yes' | 'no' })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white mb-1.5"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </select>
                        <input
                          value={assessmentForm.plan_summary}
                          onChange={(e) => setAssessmentForm({ ...assessmentForm, plan_summary: e.target.value })}
                          placeholder="Clinical summary only (do not record instructional detail)..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Access to Means (Clinical Summary)</label>
                        <input
                          value={assessmentForm.access_to_means_summary}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, access_to_means_summary: e.target.value })
                          }
                          placeholder="Means safety status & mitigation discussed..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Previous History of Self-Harm / Attempts</label>
                        <input
                          value={assessmentForm.previous_history_summary}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, previous_history_summary: e.target.value })
                          }
                          placeholder="Prior episodes or crisis care history..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">Protective Factors &amp; Social Support *</label>
                        <textarea
                          name="protective_factors_and_support"
                          rows={2}
                          value={assessmentForm.protective_factors_and_support}
                          onChange={(e) => {
                            setAssessmentForm({ ...assessmentForm, protective_factors_and_support: e.target.value });
                            assessmentFormHook.clearFieldError('protective_factors_and_support');
                          }}
                          placeholder="Family, faith, goals, supportive relationships..."
                          className={getInputErrorClass(
                            Boolean(assessmentFormHook.fieldErrors.protective_factors_and_support),
                            'w-full px-2.5 py-1.5 border rounded-lg'
                          )}
                        />
                        <FormFieldError message={assessmentFormHook.fieldErrors.protective_factors_and_support} />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Substance Use / Other Contributing Concerns</label>
                        <textarea
                          rows={2}
                          value={assessmentForm.substance_or_contributing_concerns}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, substance_or_contributing_concerns: e.target.value })
                          }
                          placeholder="Alcohol/substance use, bereavement, GBV, acute stressor..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold mb-1">
                          Clinician-Confirmed Risk Classification (Human Judgment Only) *
                        </label>
                        <select
                          value={assessmentForm.clinician_risk_classification}
                          onChange={(e) =>
                            setAssessmentForm({
                              ...assessmentForm,
                              clinician_risk_classification: e.target.value as SuicideRiskLevel,
                            })
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-bold"
                        >
                          {RISK_LEVELS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end pb-1.5">
                        <label className="flex items-center gap-2 font-bold text-rose-800">
                          <input
                            type="checkbox"
                            checked={assessmentForm.immediate_intervention_required}
                            onChange={(e) =>
                              setAssessmentForm({
                                ...assessmentForm,
                                immediate_intervention_required: e.target.checked,
                              })
                            }
                          />
                          <span>Immediate Clinical / Emergency Intervention Required</span>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Overall Risk Assessment &amp; Clinical Notes *</label>
                      <textarea
                        name="clinical_notes"
                        rows={3}
                        value={assessmentForm.clinical_notes}
                        onChange={(e) => {
                          setAssessmentForm({
                            ...assessmentForm,
                            clinical_notes: e.target.value,
                            overall_risk_assessment: e.target.value,
                          });
                          assessmentFormHook.clearFieldError('clinical_notes');
                        }}
                        placeholder="Objective clinical synthesis and immediate safety decision..."
                        className={getInputErrorClass(
                          Boolean(assessmentFormHook.fieldErrors.clinical_notes),
                          'w-full px-2.5 py-1.5 border rounded-lg'
                        )}
                      />
                      <FormFieldError message={assessmentFormHook.fieldErrors.clinical_notes} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={assessmentForm.quick_tips_acknowledged}
                          onChange={(e) =>
                            setAssessmentForm({ ...assessmentForm, quick_tips_acknowledged: e.target.checked })
                          }
                        />
                        <span>10 Suicide Response Quick Tips reviewed during consultation</span>
                      </label>
                      <FormSubmitButton
                        isSubmitting={assessmentFormHook.isSubmitting}
                        isSlow={assessmentFormHook.isSlow}
                        label="Save Assessment & Continue to Safety Plan"
                        loadingLabel="Saving Assessment..."
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
                      />
                    </div>
                  </form>
                )}

                {modalStep === 'safety_plan' && (
                  <form
                    ref={safetyPlanFormHook.formRef}
                    noValidate
                    onSubmit={handleSaveSafetyPlan}
                    className="space-y-4"
                  >
                    {/* Section A */}
                    <div className="p-3.5 bg-sky-50 border border-sky-200 rounded-xl space-y-2">
                      <h4 className="font-bold text-sky-950">Section A — My Support Plan</h4>
                      <p className="text-slate-800 leading-relaxed">
                        &ldquo;When things feel overwhelming or unsafe, reaching out early helps keep me supported. I do not have to face distress alone. I commit to using the steps and people listed below when I need support.&rdquo;
                      </p>
                      <p className="text-[11px] font-semibold text-amber-900">
                        Clinical Notice: A collaborative safety plan supports early help-seeking and crisis navigation; it does not replace emergency clinical care or guarantee safety.
                      </p>
                      <label className="flex items-center gap-2 font-semibold text-sky-950">
                        <input
                          type="checkbox"
                          checked={safetyPlanForm.section_a_support_commitment_accepted}
                          onChange={(e) =>
                            setSafetyPlanForm({
                              ...safetyPlanForm,
                              section_a_support_commitment_accepted: e.target.checked,
                            })
                          }
                        />
                        <span>Reviewed collaboratively with client</span>
                      </label>
                    </div>

                    {/* Section B */}
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <h4 className="font-bold text-slate-900">Section B — Professional &amp; Emergency Support</h4>
                      <p className="text-slate-700">
                        Counselling Centre: <strong>{facilityName}</strong> · Emergency Escalation: <strong>SHA Ambulance 922 · Police 999 / 112</strong> or nearest hospital emergency department.
                      </p>
                    </div>

                    {/* Section C */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-slate-900">
                          Section C — Personal Support Contacts (Minimum 2 Required)
                        </h4>
                        <button
                          type="button"
                          onClick={addSupportContactRow}
                          className="px-2.5 py-1 border border-slate-300 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-slate-50"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Contact
                        </button>
                      </div>

                      {safetyPlanForm.personal_support_contacts.map((c, idx) => (
                        <div key={c.id} className="p-3 border border-slate-200 rounded-xl space-y-2 bg-white">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">Support Contact #{idx + 1}</span>
                            {safetyPlanForm.personal_support_contacts.length > 2 && (
                              <button
                                type="button"
                                onClick={() => removeSupportContactRow(idx)}
                                className="text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" /> Remove
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              value={c.full_name}
                              onChange={(e) => {
                                updateSupportContact(idx, { full_name: e.target.value });
                                safetyPlanFormHook.clearFieldError('contacts');
                              }}
                              placeholder="Full Name *"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                            <input
                              value={c.phone}
                              onChange={(e) => {
                                updateSupportContact(idx, { phone: e.target.value });
                                safetyPlanFormHook.clearFieldError('contacts');
                              }}
                              placeholder="Phone Number (07... or +254...)*"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                            <input
                              value={c.relationship}
                              onChange={(e) => {
                                updateSupportContact(idx, { relationship: e.target.value });
                                safetyPlanFormHook.clearFieldError('contacts');
                              }}
                              placeholder="Relationship (e.g., Sister, Partner) *"
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={c.consent_status}
                              onChange={(e) => updateSupportContact(idx, { consent_status: e.target.value as any })}
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="consent_given">Consent Given to Contact</option>
                              <option value="emergency_only">Emergency Exception Only</option>
                              <option value="declined">Client Declined Contact</option>
                            </select>
                            <select
                              value={c.preferred_contact_method}
                              onChange={(e) =>
                                updateSupportContact(idx, { preferred_contact_method: e.target.value as any })
                              }
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                            >
                              <option value="call">Preferred: Phone Call</option>
                              <option value="sms">Preferred: SMS</option>
                              <option value="whatsapp">Preferred: WhatsApp</option>
                            </select>
                            <select
                              value={c.verification_status}
                              onChange={(e) =>
                                updateSupportContact(idx, { verification_status: e.target.value as any })
                              }
                              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                            >
                              <option value="Pending">Verification: Pending</option>
                              <option value="Verified">Verification: Verified</option>
                            </select>
                          </div>
                        </div>
                      ))}
                      <FormFieldError message={safetyPlanFormHook.fieldErrors.contacts} />
                    </div>

                    {/* Section D */}
                    <div className="space-y-2.5">
                      <h4 className="font-bold text-slate-900">Section D — Safety &amp; Support Actions</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold mb-1">People to Contact When Distressed *</label>
                          <input
                            name="people_to_contact_in_distress"
                            value={safetyPlanForm.section_d_safety_actions.people_to_contact_in_distress}
                            onChange={(e) => {
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_d_safety_actions: {
                                  ...safetyPlanForm.section_d_safety_actions,
                                  people_to_contact_in_distress: e.target.value,
                                },
                              });
                              safetyPlanFormHook.clearFieldError('people_to_contact_in_distress');
                            }}
                            className={getInputErrorClass(
                              Boolean(safetyPlanFormHook.fieldErrors.people_to_contact_in_distress),
                              'w-full px-2.5 py-1.5 border rounded-lg'
                            )}
                          />
                          <FormFieldError message={safetyPlanFormHook.fieldErrors.people_to_contact_in_distress} />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Professional Services to Contact *</label>
                          <input
                            name="professional_services_to_contact"
                            value={safetyPlanForm.section_d_safety_actions.professional_services_to_contact}
                            onChange={(e) => {
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_d_safety_actions: {
                                  ...safetyPlanForm.section_d_safety_actions,
                                  professional_services_to_contact: e.target.value,
                                },
                              });
                              safetyPlanFormHook.clearFieldError('professional_services_to_contact');
                            }}
                            className={getInputErrorClass(
                              Boolean(safetyPlanFormHook.fieldErrors.professional_services_to_contact),
                              'w-full px-2.5 py-1.5 border rounded-lg'
                            )}
                          />
                          <FormFieldError message={safetyPlanFormHook.fieldErrors.professional_services_to_contact} />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Safe Environments or Grounding Actions *</label>
                          <input
                            name="safe_environments_or_actions"
                            value={safetyPlanForm.section_d_safety_actions.safe_environments_or_actions}
                            onChange={(e) => {
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_d_safety_actions: {
                                  ...safetyPlanForm.section_d_safety_actions,
                                  safe_environments_or_actions: e.target.value,
                                },
                              });
                              safetyPlanFormHook.clearFieldError('safe_environments_or_actions');
                            }}
                            className={getInputErrorClass(
                              Boolean(safetyPlanFormHook.fieldErrors.safe_environments_or_actions),
                              'w-full px-2.5 py-1.5 border rounded-lg'
                            )}
                          />
                          <FormFieldError message={safetyPlanFormHook.fieldErrors.safe_environments_or_actions} />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Steps to Reduce Access to Means *</label>
                          <input
                            name="steps_to_reduce_access_to_means"
                            value={safetyPlanForm.section_d_safety_actions.steps_to_reduce_access_to_means}
                            onChange={(e) => {
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_d_safety_actions: {
                                  ...safetyPlanForm.section_d_safety_actions,
                                  steps_to_reduce_access_to_means: e.target.value,
                                },
                              });
                              safetyPlanFormHook.clearFieldError('steps_to_reduce_access_to_means');
                            }}
                            className={getInputErrorClass(
                              Boolean(safetyPlanFormHook.fieldErrors.steps_to_reduce_access_to_means),
                              'w-full px-2.5 py-1.5 border rounded-lg'
                            )}
                          />
                          <FormFieldError message={safetyPlanFormHook.fieldErrors.steps_to_reduce_access_to_means} />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Follow-Up Arrangements *</label>
                          <input
                            name="follow_up_arrangements"
                            value={safetyPlanForm.section_d_safety_actions.follow_up_arrangements}
                            onChange={(e) => {
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_d_safety_actions: {
                                  ...safetyPlanForm.section_d_safety_actions,
                                  follow_up_arrangements: e.target.value,
                                },
                              });
                              safetyPlanFormHook.clearFieldError('follow_up_arrangements');
                            }}
                            placeholder="e.g., Check-in call within 24 hours..."
                            className={getInputErrorClass(
                              Boolean(safetyPlanFormHook.fieldErrors.follow_up_arrangements),
                              'w-full px-2.5 py-1.5 border rounded-lg'
                            )}
                          />
                          <FormFieldError message={safetyPlanFormHook.fieldErrors.follow_up_arrangements} />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Additional Clinical Interventions</label>
                          <input
                            value={safetyPlanForm.section_d_safety_actions.additional_clinical_interventions}
                            onChange={(e) =>
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_d_safety_actions: {
                                  ...safetyPlanForm.section_d_safety_actions,
                                  additional_clinical_interventions: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Section E: Client Sign OR Decline (Non-blocking!) */}
                    <div className="p-3.5 border border-slate-200 rounded-xl space-y-2.5 bg-slate-50">
                      <h4 className="font-bold text-slate-900">Section E — Client &amp; Counsellor Acknowledgement</h4>
                      <div className="flex flex-wrap gap-4">
                        <label className="flex items-center gap-2 font-semibold">
                          <input
                            type="checkbox"
                            checked={safetyPlanForm.section_e_acknowledgement.client_signed}
                            onChange={(e) =>
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_e_acknowledgement: {
                                  ...safetyPlanForm.section_e_acknowledgement,
                                  client_signed: e.target.checked,
                                  client_declined_to_sign: e.target.checked
                                    ? false
                                    : safetyPlanForm.section_e_acknowledgement.client_declined_to_sign,
                                },
                              })
                            }
                          />
                          <span>Client Digitally Signed / Confirmed Support Plan</span>
                        </label>
                        <label className="flex items-center gap-2 font-semibold text-amber-900">
                          <input
                            type="checkbox"
                            checked={safetyPlanForm.section_e_acknowledgement.client_declined_to_sign}
                            onChange={(e) =>
                              setSafetyPlanForm({
                                ...safetyPlanForm,
                                section_e_acknowledgement: {
                                  ...safetyPlanForm.section_e_acknowledgement,
                                  client_declined_to_sign: e.target.checked,
                                  client_signed: e.target.checked
                                    ? false
                                    : safetyPlanForm.section_e_acknowledgement.client_signed,
                                },
                              })
                            }
                          />
                          <span>Client Declined to Sign (Non-blocking — care &amp; SOS continue uninterrupted)</span>
                        </label>
                      </div>
                      {safetyPlanForm.section_e_acknowledgement.client_signed && (
                        <input
                          value={safetyPlanForm.section_e_acknowledgement.client_signature_name}
                          onChange={(e) =>
                            setSafetyPlanForm({
                              ...safetyPlanForm,
                              section_e_acknowledgement: {
                                ...safetyPlanForm.section_e_acknowledgement,
                                client_signature_name: e.target.value,
                              },
                            })
                          }
                          placeholder="Client typed confirmation / signature"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        />
                      )}
                      {safetyPlanForm.section_e_acknowledgement.client_declined_to_sign && (
                        <input
                          value={safetyPlanForm.section_e_acknowledgement.client_decline_reason}
                          onChange={(e) =>
                            setSafetyPlanForm({
                              ...safetyPlanForm,
                              section_e_acknowledgement: {
                                ...safetyPlanForm.section_e_acknowledgement,
                                client_decline_reason: e.target.value,
                              },
                            })
                          }
                          placeholder="Optional clinical context for client declining to sign (does not block support)"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        />
                      )}
                    </div>

                    <div className="flex justify-end gap-2">
                      <FormSubmitButton
                        isSubmitting={safetyPlanFormHook.isSubmitting}
                        isSlow={safetyPlanFormHook.isSlow}
                        label="Save Collaborative Safety Plan"
                        loadingLabel="Saving Safety Plan..."
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
                      />
                    </div>
                  </form>
                )}

                {modalStep === 'print_plan' && savedPlan && (
                  <div className="border border-slate-300 rounded-xl p-5 space-y-3 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                      <div>
                        <p className="font-bold text-sm text-slate-900">{savedPlan.section_b_professional_support.centre_name}</p>
                        <p className="text-[11px] text-slate-500">Client Support &amp; Safety Plan · {savedPlan.plan_reference}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                      </button>
                    </div>
                    <p><strong>Client:</strong> {savedPlan.client_name} · <strong>Counsellor:</strong> {savedPlan.counsellor_name}</p>
                    <p className="p-2.5 bg-slate-50 rounded border border-slate-200">
                      When things feel overwhelming or unsafe, reaching out early helps keep me supported. I do not have to face distress alone.
                    </p>
                    <div>
                      <strong>Emergency Numbers:</strong> SHA Ambulance 922 · Police 999 / 112 · {savedPlan.section_b_professional_support.centre_phone}
                    </div>
                    <div>
                      <strong>Personal Support Contacts:</strong>
                      <ul className="list-disc pl-5 mt-1">
                        {savedPlan.personal_support_contacts.map((c) => (
                          <li key={c.id}>
                            {c.full_name} ({c.relationship}) — {c.phone} [{c.verification_status}]
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1">
                      <p><strong>People to Contact:</strong> {savedPlan.section_d_safety_actions.people_to_contact_in_distress}</p>
                      <p><strong>Safe Environments / Actions:</strong> {savedPlan.section_d_safety_actions.safe_environments_or_actions}</p>
                      <p><strong>Means Safety Steps:</strong> {savedPlan.section_d_safety_actions.steps_to_reduce_access_to_means}</p>
                      <p><strong>Follow-Up Plan:</strong> {savedPlan.section_d_safety_actions.follow_up_arrangements}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Sticky 10 Suicide Response Quick Tips */}
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2.5 h-fit">
                <div className="flex items-center gap-2 text-amber-950 font-bold">
                  <ClipboardCheck className="w-4 h-4 text-amber-800 shrink-0" />
                  <span>10 Suicide Response Quick Tips</span>
                </div>
                <ol className="space-y-1.5 text-[11px] text-amber-950 list-decimal pl-4 leading-relaxed">
                  {QUICK_TIPS_TEN.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
