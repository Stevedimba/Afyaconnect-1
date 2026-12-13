import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Phone,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  ClientSafetyPlan,
  CounsellingCrisisEscalationConfig,
  CounsellingSosIncident,
  SosEmergencyOutcomeOption,
  SosInterventionOption,
  SuicideRiskAssessment,
  UserSession,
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

const INTERVENTIONS: SosInterventionOption[] = [
  'Contacted counsellor',
  'Contacted client',
  'Contacted emergency person',
  'Called SHA ambulance 922',
  'Called police 999/112',
  'Medical assistance requested',
  'Safeguarding intervention initiated',
  'Referral to emergency facility',
  'Other intervention',
];

const OUTCOMES: SosEmergencyOutcomeOption[] = [
  'Awaiting emergency assistance',
  'Client receiving immediate assistance',
  'Emergency contact notified',
  'Referred to emergency medical facility',
  'Police assistance requested',
  'Incident stabilised',
  'Further clinical intervention required',
];

interface EmergencySosCrisisCentreProps {
  facilityId: string;
  facilityName: string;
  currentUser: UserSession;
  roleCode: string;
}

export const EmergencySosCrisisCentre: React.FC<EmergencySosCrisisCentreProps> = ({
  facilityId,
  facilityName,
  currentUser,
  roleCode,
}) => {
  const isClinicalManager = ['clinical_counselling_manager', 'clinical_director'].includes(roleCode);
  const isAdminOnly = ['centre_owner', 'centre_admin', 'admin'].includes(roleCode) && !isClinicalManager;
  const isClinicalStaff = isClinicalManager || ['professional', 'intake_counsellor', 'intake_officer'].includes(roleCode);

  const [subTab, setSubTab] = useState<'sos' | 'assessments' | 'analytics' | 'settings'>(
    isAdminOnly ? 'settings' : 'sos'
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [incidents, setIncidents] = useState<any[]>([]);
  const [fullClinicalAccess, setFullClinicalAccess] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [assessments, setAssessments] = useState<SuicideRiskAssessment[]>([]);
  const [safetyPlans, setSafetyPlans] = useState<ClientSafetyPlan[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [config, setConfig] = useState<CounsellingCrisisEscalationConfig | null>(null);
  const [staffMembers, setStaffMembers] = useState<any[]>([]);

  // Forms for selected incident
  const [dispatchForm, setDispatchForm] = useState({
    service_name: 'SHA Ambulance 922',
    dispatch_reference: '',
    notes: '',
  });
  const [interventionForm, setInterventionForm] = useState({
    intervention_type: 'Contacted client' as SosInterventionOption,
    outcome: 'Client receiving immediate assistance' as SosEmergencyOutcomeOption,
    notes: '',
  });
  const [disclosureForm, setDisclosureForm] = useState({
    recipient_name: '',
    recipient_relationship_or_agency: '',
    recipient_contact: '',
    consent_obtained: false,
    emergency_justification: '',
    information_shared_summary: '',
    safeguard_perpetrator_check_confirmed: false,
  });
  const [followUpForm, setFollowUpForm] = useState({
    client_wellbeing_follow_up: '',
    clinical_review_summary: '',
    nok_engagement_status: 'pending' as 'not_required' | 'pending' | 'engaged' | 'declined_or_unsafe',
    nok_engagement_notes: '',
    referral_to_higher_care: '',
    follow_up_appointment_date: '',
    intervention_outcome: '',
  });
  const [closureForm, setClosureForm] = useState({
    incident_outcome: 'Incident stabilised' as SosEmergencyOutcomeOption,
    referrals_summary: '',
    safeguarding_actions_taken: '',
    follow_up_requirements: '',
    closure_note: '',
    next_review_date: '',
  });
  const [protocolSignForm, setProtocolSignForm] = useState({
    protocol_version: 'v1.0-Kenya-Crisis-SOP',
    governance_notes: '',
  });
  const [managerReviewNotes, setManagerReviewNotes] = useState<Record<string, string>>({});

  const dispatchFormHook = useCreateForm<'service_name'>();
  const interventionFormHook = useCreateForm<'notes'>();
  const disclosureFormHook = useCreateForm<
    | 'recipient_name'
    | 'recipient_relationship_or_agency'
    | 'emergency_justification'
    | 'information_shared_summary'
    | 'safeguard_perpetrator_check_confirmed'
  >();
  const followUpFormHook = useCreateForm<'client_wellbeing_follow_up' | 'clinical_review_summary'>();
  const closureFormHook = useCreateForm<'follow_up_requirements' | 'closure_note'>();
  const protocolFormHook = useCreateForm<'protocol_version'>();
  const configFormHook = useCreateForm<
    'primary_clinical_manager_phone' | 'secondary_clinical_manager_phone'
  >();

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const loadCrisisData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sosRes, cfgRes] = await Promise.all([
        api.getCounsellingSosIncidents(facilityId).catch(() => ({ incidents: [], full_clinical_access: false })),
        api.getCounsellingCrisisConfig(facilityId).catch(() => null),
      ]);
      const incList = sosRes.incidents || [];
      setIncidents(incList);
      setFullClinicalAccess(Boolean(sosRes.full_clinical_access));
      if (!selectedIncidentId && incList.length > 0) {
        setSelectedIncidentId(incList[0].id);
      }
      if (cfgRes) {
        setConfig(cfgRes.config);
        setStaffMembers(cfgRes.staff_members || []);
      }

      if (isClinicalStaff) {
        const [sraRes, spRes] = await Promise.all([
          api.getSuicideRiskAssessments(facilityId).catch(() => ({ assessments: [] })),
          api.getClientSafetyPlans(facilityId).catch(() => ({ safety_plans: [] })),
        ]);
        setAssessments(sraRes.assessments || []);
        setSafetyPlans(spRes.safety_plans || []);
      }
      if (isClinicalManager) {
        api
          .getCounsellingCrisisAnalytics(facilityId)
          .then((a) => setAnalytics(a.analytics))
          .catch(() => setAnalytics(null));
      }
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCrisisData();
  }, [facilityId, roleCode]);

  const selectedIncident: CounsellingSosIncident | any =
    incidents.find((i) => i.id === selectedIncidentId) || incidents[0] || null;

  const activeAlerts = incidents.filter(
    (i) => i.status === 'active_unacknowledged' || i.status === 'escalated'
  );

  const runIncidentAction = async (fn: () => Promise<any>, message: string) => {
    setErrorMsg(null);
    try {
      await fn();
      notify(message);
      await loadCrisisData();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    const valid = configFormHook.validateFields([
      {
        field: 'primary_clinical_manager_phone',
        value: config.primary_clinical_manager_phone || '',
        custom: (v) => (v.trim() && !isValidKenyanPhone(v) ? 'Enter a valid Kenyan phone number, e.g. 0712 345 678' : null),
      },
      {
        field: 'secondary_clinical_manager_phone',
        value: config.secondary_clinical_manager_phone || '',
        custom: (v) => (v.trim() && !isValidKenyanPhone(v) ? 'Enter a valid Kenyan phone number, e.g. 0712 345 678' : null),
      },
    ]);
    if (!valid) return;

    await configFormHook.runSubmit(async () => {
      await api.updateCounsellingCrisisConfig(facilityId, config);
      notify('Crisis escalation configuration saved.');
      await loadCrisisData();
    });
  };

  const handleApproveProtocol = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = protocolFormHook.validateFields([
      { field: 'protocol_version', value: protocolSignForm.protocol_version, required: true },
    ]);
    if (!valid) return;

    await protocolFormHook.runSubmit(async () => {
      await api.approveCounsellingCrisisProtocol(facilityId, protocolSignForm);
      notify('Clinical Governance Protocol approval recorded.');
      await loadCrisisData();
    });
  };

  const handleDownloadCsv = async () => {
    try {
      const text = await api.downloadCounsellingCrisisAnalyticsCsv(facilityId);
      const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `afyaconnect-crisis-governance-${facilityId}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Persistent Unacknowledged SOS Banner */}
      {activeAlerts.length > 0 && (
        <div className="bg-rose-700 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                {activeAlerts.length} ACTIVE UNACKNOWLEDGED / ESCALATED SOS ALERT{activeAlerts.length > 1 ? 'S' : ''}
              </p>
              <p className="text-rose-100">
                {activeAlerts.map((a) => `${a.incident_reference} (${a.risk_classification})`).join(' · ')}
              </p>
            </div>
          </div>
          {isClinicalManager && (
            <button
              type="button"
              onClick={() => {
                setSubTab('sos');
                setSelectedIncidentId(activeAlerts[0].id);
              }}
              className="px-3.5 py-2 bg-white text-rose-800 rounded-lg font-bold cursor-pointer"
            >
              Respond Immediately
            </button>
          )}
        </div>
      )}

      {/* Header & Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('sos')}
            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
              subTab === 'sos' ? 'bg-rose-700 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Live SOS Incidents ({incidents.length})
          </button>
          {isClinicalStaff && (
            <button
              type="button"
              onClick={() => setSubTab('assessments')}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                subTab === 'assessments' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              Suicide Assessments &amp; Safety Plans ({assessments.length})
            </button>
          )}
          {isClinicalManager && (
            <button
              type="button"
              onClick={() => setSubTab('analytics')}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1 ${
                subTab === 'analytics' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Governance Analytics &amp; Sign-Off
            </button>
          )}
          {(isClinicalManager || isAdminOnly) && (
            <button
              type="button"
              onClick={() => setSubTab('settings')}
              className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1 ${
                subTab === 'settings' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Settings className="w-3.5 h-3.5" /> Escalation &amp; Channel Settings
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={loadCrisisData}
          className="px-3 py-1.5 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      <FormBannerError message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-900 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB 1: LIVE SOS INCIDENTS */}
      {subTab === 'sos' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Incident List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-slate-900 flex items-center justify-between">
              <span>SOS Incident Queue</span>
              {!fullClinicalAccess && (
                <span className="text-[10px] font-semibold px-2 py-0.5 bg-slate-100 text-slate-700 rounded">
                  Admin Redacted Mode
                </span>
              )}
            </div>
            {incidents.length === 0 ? (
              <div className="p-6 text-center text-slate-500">No SOS emergency alerts logged for {facilityName}.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {incidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => setSelectedIncidentId(inc.id)}
                    className={`w-full text-left p-3.5 hover:bg-slate-50 cursor-pointer transition-colors ${
                      selectedIncident?.id === inc.id ? 'bg-rose-50/70 border-l-4 border-l-rose-700' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">{inc.incident_reference}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          inc.status === 'closed'
                            ? 'bg-emerald-100 text-emerald-900'
                            : inc.status === 'escalated' || inc.status === 'active_unacknowledged'
                              ? 'bg-rose-100 text-rose-900'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {String(inc.status).replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="font-semibold text-slate-800 mt-1">
                      {fullClinicalAccess ? inc.client_name : 'Client Identity & Clinical Notes Redacted'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {inc.risk_classification} · {new Date(inc.triggered_at).toLocaleString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Selected Incident Workspace */}
          <div className="lg:col-span-2 space-y-4">
            {!selectedIncident ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                Select an SOS incident to manage clinical response, disclosures, follow-up, and closure.
              </div>
            ) : !fullClinicalAccess ? (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-slate-900 font-bold">
                  <Lock className="w-4 h-4 text-slate-700" />
                  <span>{selectedIncident.incident_reference} — Operational Delivery View (Clinical Data Redacted)</span>
                </div>
                <p className="text-slate-600">{selectedIncident.redaction_notice}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-[10px] uppercase text-slate-500 font-semibold">Alert Sent</p>
                    <p className="font-bold text-slate-900 mt-0.5">{selectedIncident.alert_sent ? 'Yes' : 'Failed/Pending'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-[10px] uppercase text-slate-500 font-semibold">Escalated</p>
                    <p className="font-bold text-slate-900 mt-0.5">{selectedIncident.escalated_to_secondary ? 'Yes' : 'No'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-[10px] uppercase text-slate-500 font-semibold">Services Contacted</p>
                    <p className="font-bold text-slate-900 mt-0.5">{selectedIncident.emergency_services_contacted ? 'Yes' : 'No'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-[10px] uppercase text-slate-500 font-semibold">Response Confirmed</p>
                    <p className="font-bold text-slate-900 mt-0.5">{selectedIncident.response_confirmed ? 'Confirmed' : 'Pending'}</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-900">Channel Delivery Attempts</h4>
                  {(selectedIncident.notification_attempts || []).map((att: any) => (
                    <div key={att.id} className="p-2 border border-slate-200 rounded flex items-center justify-between">
                      <span>{att.channel.toUpperCase()} → {att.recipient_role}</span>
                      <span className={`font-bold uppercase ${att.status === 'delivered' ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {att.status}{att.fallback_triggered ? ' (SMS Fallback)' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Summary & Primary Manager Controls */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <p className="font-mono font-bold text-rose-800">{selectedIncident.incident_reference}</p>
                      <h3 className="text-base font-bold text-slate-900">
                        {selectedIncident.client_name} · Counsellor: {selectedIncident.counsellor_name}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Triggered {new Date(selectedIncident.triggered_at).toLocaleString()} · Mode:{' '}
                        {String(selectedIncident.consultation_mode).toUpperCase()}
                      </p>
                    </div>
                    {isClinicalManager && selectedIncident.status !== 'closed' && (
                      <div className="flex flex-wrap gap-2">
                        {!selectedIncident.acknowledged_at && (
                          <button
                            type="button"
                            onClick={() =>
                              runIncidentAction(
                                () => api.acknowledgeCounsellingSos(facilityId, selectedIncident.id),
                                `SOS ${selectedIncident.incident_reference} acknowledged.`
                              )
                            }
                            className="px-3 py-1.5 bg-rose-700 text-white rounded-lg font-bold cursor-pointer"
                          >
                            Acknowledge SOS
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            runIncidentAction(
                              () => api.takeCounsellingSosOwnership(facilityId, selectedIncident.id),
                              `Ownership assigned to ${currentUser.name}.`
                            )
                          }
                          className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                        >
                          Take Ownership
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runIncidentAction(
                              () => api.escalateCounsellingSos(facilityId, selectedIncident.id),
                              'Escalated to Secondary Manager & Governance Officer.'
                            )
                          }
                          className="px-3 py-1.5 border border-rose-300 text-rose-800 rounded-lg font-semibold cursor-pointer"
                        >
                          Escalate
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Truthful Separate Status Flags */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <p className="text-[10px] uppercase text-slate-500 font-semibold">Alert Sent</p>
                      <p className={`font-bold mt-0.5 ${selectedIncident.alert_sent ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {selectedIncident.alert_sent ? 'Delivered' : 'Failed / Pending'}
                      </p>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <p className="text-[10px] uppercase text-slate-500 font-semibold">Emergency Services</p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {selectedIncident.emergency_services_contacted ? 'Contacted (Call Logged)' : 'Not Yet Called'}
                      </p>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <p className="text-[10px] uppercase text-slate-500 font-semibold">Response Confirmed</p>
                      <p className={`font-bold mt-0.5 ${selectedIncident.response_confirmed ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {selectedIncident.response_confirmed
                          ? `Confirmed (${selectedIncident.external_dispatch_confirmation?.service_name})`
                          : 'Unconfirmed'}
                      </p>
                    </div>
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                      <p className="text-[10px] uppercase text-slate-500 font-semibold">Manager Owner</p>
                      <p className="font-bold text-slate-900 mt-0.5">
                        {selectedIncident.owner_manager_name || 'Unassigned'}
                      </p>
                    </div>
                  </div>

                  {/* Location & Emergency Contacts */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3 border border-slate-200 rounded-lg space-y-1">
                      <p className="font-bold text-slate-900">Client Location &amp; Context</p>
                      <p className="text-slate-700">
                        {selectedIncident.session_location?.facility_address ||
                          selectedIncident.session_location?.client_location_text ||
                          'Not provided'}
                      </p>
                      {selectedIncident.session_location?.landmarks_or_notes && (
                        <p className="text-slate-500">Landmarks: {selectedIncident.session_location.landmarks_or_notes}</p>
                      )}
                      {selectedIncident.description && (
                        <p className="text-slate-800 pt-1"><strong>Notes:</strong> {selectedIncident.description}</p>
                      )}
                    </div>
                    <div className="p-3 border border-slate-200 rounded-lg space-y-1.5">
                      <p className="font-bold text-slate-900">Emergency / Next-of-Kin Contacts</p>
                      {selectedIncident.missing_emergency_contact ? (
                        <p className="text-rose-700 font-bold">
                          NO EMERGENCY CONTACT ON FILE — Dial 922 / 999 / 112 directly if needed.
                        </p>
                      ) : (
                        (selectedIncident.emergency_contacts_snapshot || []).map((c: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between gap-2">
                            <span>{c.name} ({c.relationship})</span>
                            <a href={`tel:${c.phone}`} className="font-mono font-bold text-sky-700 inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" /> {c.phone}
                            </a>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* External Dispatch Confirmation (Separate from Calling!) */}
                {isClinicalManager && selectedIncident.status !== 'closed' && (
                  <form
                    ref={dispatchFormHook.formRef}
                    noValidate
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const valid = dispatchFormHook.validateFields([
                        { field: 'service_name', value: dispatchForm.service_name, required: true },
                      ]);
                      if (!valid) return;
                      await dispatchFormHook.runSubmit(async () => {
                        await api.confirmCounsellingSosExternalDispatch(facilityId, selectedIncident.id, dispatchForm);
                        notify('External emergency dispatch confirmed separately.');
                        await loadCrisisData();
                      });
                    }}
                    className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
                  >
                    <h4 className="font-bold text-slate-900">
                      Independent External Dispatch Confirmation (Distinct from Calling 922 / 999 / 112)
                    </h4>
                    <FormBannerError
                      message={dispatchFormHook.fieldErrors.form}
                      onDismiss={() => dispatchFormHook.clearFieldError('form')}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                      <div>
                        <input
                          name="service_name"
                          value={dispatchForm.service_name}
                          onChange={(e) => {
                            setDispatchForm({ ...dispatchForm, service_name: e.target.value });
                            dispatchFormHook.clearFieldError('service_name');
                          }}
                          placeholder="Service Name (e.g., SHA Ambulance 922)"
                          className={getInputErrorClass(
                            Boolean(dispatchFormHook.fieldErrors.service_name),
                            'w-full px-2.5 py-1.5 border rounded-lg'
                          )}
                        />
                        <FormFieldError message={dispatchFormHook.fieldErrors.service_name} />
                      </div>
                      <input
                        value={dispatchForm.dispatch_reference}
                        onChange={(e) => setDispatchForm({ ...dispatchForm, dispatch_reference: e.target.value })}
                        placeholder="Dispatch / OB Reference"
                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                      />
                      <FormSubmitButton
                        isSubmitting={dispatchFormHook.isSubmitting}
                        isSlow={dispatchFormHook.isSlow}
                        label="Confirm External Response"
                        loadingLabel="Confirming..."
                        className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                      />
                    </div>
                  </form>
                )}

                {/* Interventions & Outcomes */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <h4 className="font-bold text-slate-900">Recorded Interventions &amp; Outcomes ({selectedIncident.interventions?.length || 0})</h4>
                  {selectedIncident.status !== 'closed' && (
                    <form
                      ref={interventionFormHook.formRef}
                      noValidate
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const valid = interventionFormHook.validateFields([
                          { field: 'notes', value: interventionForm.notes, required: true },
                        ]);
                        if (!valid) return;
                        await interventionFormHook.runSubmit(async () => {
                          await api.addCounsellingSosIntervention(facilityId, selectedIncident.id, interventionForm);
                          notify('Clinical intervention recorded.');
                          setInterventionForm({ ...interventionForm, notes: '' });
                          interventionFormHook.resetFormState();
                          await loadCrisisData();
                        });
                      }}
                      className="space-y-2"
                    >
                      <FormBannerError
                        message={interventionFormHook.fieldErrors.form}
                        onDismiss={() => interventionFormHook.clearFieldError('form')}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                        <select
                          value={interventionForm.intervention_type}
                          onChange={(e) => setInterventionForm({ ...interventionForm, intervention_type: e.target.value as SosInterventionOption })}
                          className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          {INTERVENTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                        <select
                          value={interventionForm.outcome}
                          onChange={(e) => setInterventionForm({ ...interventionForm, outcome: e.target.value as SosEmergencyOutcomeOption })}
                          className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        >
                          {OUTCOMES.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                        <div className="flex gap-2 items-start">
                          <div className="flex-1">
                            <input
                              name="notes"
                              value={interventionForm.notes}
                              onChange={(e) => {
                                setInterventionForm({ ...interventionForm, notes: e.target.value });
                                interventionFormHook.clearFieldError('notes');
                              }}
                              placeholder="Action details..."
                              className={getInputErrorClass(
                                Boolean(interventionFormHook.fieldErrors.notes),
                                'w-full px-2.5 py-1.5 border rounded-lg'
                              )}
                            />
                            <FormFieldError message={interventionFormHook.fieldErrors.notes} />
                          </div>
                          <FormSubmitButton
                            isSubmitting={interventionFormHook.isSubmitting}
                            isSlow={interventionFormHook.isSlow}
                            label="Add"
                            loadingLabel="Adding..."
                            className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                          />
                        </div>
                      </div>
                    </form>
                  )}
                  <div className="space-y-1.5">
                    {(selectedIncident.interventions || []).map((it: any) => (
                      <div key={it.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>{it.intervention_type}{it.outcome ? ` · ${it.outcome}` : ''}</span>
                          <span className="font-normal text-slate-500">{it.actor_name} · {new Date(it.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-700 mt-0.5">{it.notes}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Emergency Disclosure Audit Log */}
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <h4 className="font-bold text-slate-900">
                    Emergency Confidentiality Disclosure Justification Log ({selectedIncident.emergency_disclosures?.length || 0})
                  </h4>
                  {selectedIncident.status !== 'closed' && (
                    <form
                      ref={disclosureFormHook.formRef}
                      noValidate
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const valid = disclosureFormHook.validateFields([
                          { field: 'recipient_name', value: disclosureForm.recipient_name, required: true },
                          {
                            field: 'recipient_relationship_or_agency',
                            value: disclosureForm.recipient_relationship_or_agency,
                            required: true,
                          },
                          {
                            field: 'emergency_justification',
                            value: disclosureForm.emergency_justification,
                            required: true,
                          },
                          {
                            field: 'information_shared_summary',
                            value: disclosureForm.information_shared_summary,
                            required: true,
                          },
                          {
                            field: 'safeguard_perpetrator_check_confirmed',
                            value: disclosureForm.safeguard_perpetrator_check_confirmed ? 'yes' : '',
                            custom: (v) =>
                              v !== 'yes' ? 'Confirm the safeguarding check before recording emergency disclosure.' : null,
                          },
                        ]);
                        if (!valid) return;
                        await disclosureFormHook.runSubmit(async () => {
                          await api.recordCounsellingSosDisclosure(facilityId, selectedIncident.id, disclosureForm);
                          notify('Emergency disclosure logged cleanly.');
                          setDisclosureForm({
                            recipient_name: '',
                            recipient_relationship_or_agency: '',
                            recipient_contact: '',
                            consent_obtained: false,
                            emergency_justification: '',
                            information_shared_summary: '',
                            safeguard_perpetrator_check_confirmed: false,
                          });
                          disclosureFormHook.resetFormState();
                          await loadCrisisData();
                        });
                      }}
                      className="space-y-2 p-3 bg-slate-50 rounded-lg border border-slate-200"
                    >
                      <FormBannerError
                        message={disclosureFormHook.fieldErrors.form}
                        onDismiss={() => disclosureFormHook.clearFieldError('form')}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <input
                            name="recipient_name"
                            value={disclosureForm.recipient_name}
                            onChange={(e) => {
                              setDisclosureForm({ ...disclosureForm, recipient_name: e.target.value });
                              disclosureFormHook.clearFieldError('recipient_name');
                            }}
                            placeholder="Recipient Name *"
                            className={getInputErrorClass(
                              Boolean(disclosureFormHook.fieldErrors.recipient_name),
                              'w-full px-2.5 py-1.5 border rounded bg-white'
                            )}
                          />
                          <FormFieldError message={disclosureFormHook.fieldErrors.recipient_name} />
                        </div>
                        <div>
                          <input
                            name="recipient_relationship_or_agency"
                            value={disclosureForm.recipient_relationship_or_agency}
                            onChange={(e) => {
                              setDisclosureForm({ ...disclosureForm, recipient_relationship_or_agency: e.target.value });
                              disclosureFormHook.clearFieldError('recipient_relationship_or_agency');
                            }}
                            placeholder="Relationship / Emergency Agency *"
                            className={getInputErrorClass(
                              Boolean(disclosureFormHook.fieldErrors.recipient_relationship_or_agency),
                              'w-full px-2.5 py-1.5 border rounded bg-white'
                            )}
                          />
                          <FormFieldError message={disclosureFormHook.fieldErrors.recipient_relationship_or_agency} />
                        </div>
                        <input
                          value={disclosureForm.recipient_contact}
                          onChange={(e) => setDisclosureForm({ ...disclosureForm, recipient_contact: e.target.value })}
                          placeholder="Contact Phone"
                          className="px-2.5 py-1.5 border border-slate-300 rounded bg-white h-fit"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <input
                            name="emergency_justification"
                            value={disclosureForm.emergency_justification}
                            onChange={(e) => {
                              setDisclosureForm({ ...disclosureForm, emergency_justification: e.target.value });
                              disclosureFormHook.clearFieldError('emergency_justification');
                            }}
                            placeholder="Emergency Justification (imminent life/safety exception) *"
                            className={getInputErrorClass(
                              Boolean(disclosureFormHook.fieldErrors.emergency_justification),
                              'w-full px-2.5 py-1.5 border rounded bg-white'
                            )}
                          />
                          <FormFieldError message={disclosureFormHook.fieldErrors.emergency_justification} />
                        </div>
                        <div>
                          <input
                            name="information_shared_summary"
                            value={disclosureForm.information_shared_summary}
                            onChange={(e) => {
                              setDisclosureForm({ ...disclosureForm, information_shared_summary: e.target.value });
                              disclosureFormHook.clearFieldError('information_shared_summary');
                            }}
                            placeholder="Minimum necessary info disclosed *"
                            className={getInputErrorClass(
                              Boolean(disclosureFormHook.fieldErrors.information_shared_summary),
                              'w-full px-2.5 py-1.5 border rounded bg-white'
                            )}
                          />
                          <FormFieldError message={disclosureFormHook.fieldErrors.information_shared_summary} />
                        </div>
                      </div>
                      <div>
                        <label className="flex items-center gap-2 font-semibold text-amber-900">
                          <input
                            name="safeguard_perpetrator_check_confirmed"
                            type="checkbox"
                            checked={disclosureForm.safeguard_perpetrator_check_confirmed}
                            onChange={(e) => {
                              setDisclosureForm({ ...disclosureForm, safeguard_perpetrator_check_confirmed: e.target.checked });
                              disclosureFormHook.clearFieldError('safeguard_perpetrator_check_confirmed');
                            }}
                          />
                          <span>Confirmed safeguarding check: recipient is NOT an alleged perpetrator or source of harm *</span>
                        </label>
                        <FormFieldError message={disclosureFormHook.fieldErrors.safeguard_perpetrator_check_confirmed} />
                      </div>
                      <FormSubmitButton
                        isSubmitting={disclosureFormHook.isSubmitting}
                        isSlow={disclosureFormHook.isSlow}
                        label="Record Emergency Disclosure"
                        loadingLabel="Recording..."
                        className="px-3 py-1.5 bg-slate-900 text-white rounded font-semibold cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                      />
                    </form>
                  )}
                  {(selectedIncident.emergency_disclosures || []).map((d: any) => (
                    <div key={d.id} className="p-2.5 border border-slate-200 rounded-lg bg-white">
                      <p className="font-bold text-slate-900">
                        {d.recipient_name} ({d.recipient_relationship_or_agency}) · {d.consent_obtained ? 'Consented' : 'Emergency Non-Consensual'}
                      </p>
                      <p className="text-slate-700">Justification: {d.emergency_justification}</p>
                      <p className="text-slate-500">Shared: {d.information_shared_summary} · Logged by {d.actor_name}</p>
                    </div>
                  ))}
                </div>

                {/* Post-Incident Follow-Up & Postvention */}
                <form
                  ref={followUpFormHook.formRef}
                  noValidate
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const valid = followUpFormHook.validateFields([
                      { field: 'client_wellbeing_follow_up', value: followUpForm.client_wellbeing_follow_up, required: true },
                      { field: 'clinical_review_summary', value: followUpForm.clinical_review_summary, required: true },
                    ]);
                    if (!valid) return;
                    await followUpFormHook.runSubmit(async () => {
                      await api.saveCounsellingSosFollowUp(facilityId, selectedIncident.id, followUpForm);
                      notify('Post-incident follow-up & reminder saved.');
                      await loadCrisisData();
                    });
                  }}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
                >
                  <h4 className="font-bold text-slate-900">Post-Incident Follow-Up &amp; Postvention Continuity</h4>
                  <FormBannerError
                    message={followUpFormHook.fieldErrors.form}
                    onDismiss={() => followUpFormHook.clearFieldError('form')}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <textarea
                        name="client_wellbeing_follow_up"
                        rows={2}
                        value={followUpForm.client_wellbeing_follow_up}
                        onChange={(e) => {
                          setFollowUpForm({ ...followUpForm, client_wellbeing_follow_up: e.target.value });
                          followUpFormHook.clearFieldError('client_wellbeing_follow_up');
                        }}
                        placeholder="Client wellbeing follow-up summary *"
                        className={getInputErrorClass(
                          Boolean(followUpFormHook.fieldErrors.client_wellbeing_follow_up),
                          'w-full px-2.5 py-1.5 border rounded-lg'
                        )}
                      />
                      <FormFieldError message={followUpFormHook.fieldErrors.client_wellbeing_follow_up} />
                    </div>
                    <div>
                      <textarea
                        name="clinical_review_summary"
                        rows={2}
                        value={followUpForm.clinical_review_summary}
                        onChange={(e) => {
                          setFollowUpForm({ ...followUpForm, clinical_review_summary: e.target.value });
                          followUpFormHook.clearFieldError('clinical_review_summary');
                        }}
                        placeholder="Clinical review & debrief summary *"
                        className={getInputErrorClass(
                          Boolean(followUpFormHook.fieldErrors.clinical_review_summary),
                          'w-full px-2.5 py-1.5 border rounded-lg'
                        )}
                      />
                      <FormFieldError message={followUpFormHook.fieldErrors.clinical_review_summary} />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={followUpForm.nok_engagement_status}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, nok_engagement_status: e.target.value as any })}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="pending">NOK Engagement: Pending</option>
                      <option value="engaged">NOK Engagement: Engaged</option>
                      <option value="not_required">NOK Engagement: Not Required</option>
                      <option value="declined_or_unsafe">NOK Engagement: Declined / Unsafe</option>
                    </select>
                    <input
                      type="date"
                      value={followUpForm.follow_up_appointment_date}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, follow_up_appointment_date: e.target.value })}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                    <input
                      value={followUpForm.referral_to_higher_care}
                      onChange={(e) => setFollowUpForm({ ...followUpForm, referral_to_higher_care: e.target.value })}
                      placeholder="Higher-care / psychiatric referral"
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <FormSubmitButton
                    isSubmitting={followUpFormHook.isSubmitting}
                    isSlow={followUpFormHook.isSlow}
                    label="Save Post-Incident Follow-Up"
                    loadingLabel="Saving..."
                    className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
                  />
                </form>

                {/* Clinical Manager Closure Gate */}
                {isClinicalManager && selectedIncident.status !== 'closed' && (
                  <form
                    ref={closureFormHook.formRef}
                    noValidate
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const valid = closureFormHook.validateFields([
                        { field: 'follow_up_requirements', value: closureForm.follow_up_requirements, required: true },
                        { field: 'closure_note', value: closureForm.closure_note, required: true },
                      ]);
                      if (!valid) return;
                      await closureFormHook.runSubmit(async () => {
                        await api.closeCounsellingSosIncident(facilityId, selectedIncident.id, closureForm);
                        notify(`SOS ${selectedIncident.incident_reference} formally closed.`);
                        closureFormHook.resetFormState();
                        await loadCrisisData();
                      });
                    }}
                    className="bg-slate-50 border border-slate-300 rounded-xl p-4 space-y-2.5"
                  >
                    <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Clinical Manager Closure Gate (Mandatory Fields Enforced)</span>
                    </h4>
                    <FormBannerError
                      message={closureFormHook.fieldErrors.form}
                      onDismiss={() => closureFormHook.clearFieldError('form')}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={closureForm.incident_outcome}
                        onChange={(e) => setClosureForm({ ...closureForm, incident_outcome: e.target.value as SosEmergencyOutcomeOption })}
                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                      >
                        {OUTCOMES.map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={closureForm.next_review_date}
                        onChange={(e) => setClosureForm({ ...closureForm, next_review_date: e.target.value })}
                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <input
                        name="follow_up_requirements"
                        value={closureForm.follow_up_requirements}
                        onChange={(e) => {
                          setClosureForm({ ...closureForm, follow_up_requirements: e.target.value });
                          closureFormHook.clearFieldError('follow_up_requirements');
                        }}
                        placeholder="Mandatory Follow-Up Requirements *"
                        className={getInputErrorClass(
                          Boolean(closureFormHook.fieldErrors.follow_up_requirements),
                          'w-full px-2.5 py-1.5 border rounded-lg bg-white'
                        )}
                      />
                      <FormFieldError message={closureFormHook.fieldErrors.follow_up_requirements} />
                    </div>
                    <div>
                      <textarea
                        name="closure_note"
                        rows={2}
                        value={closureForm.closure_note}
                        onChange={(e) => {
                          setClosureForm({ ...closureForm, closure_note: e.target.value });
                          closureFormHook.clearFieldError('closure_note');
                        }}
                        placeholder="Mandatory Formal Closure Justification & Clinical Sign-Off Note *"
                        className={getInputErrorClass(
                          Boolean(closureFormHook.fieldErrors.closure_note),
                          'w-full px-2.5 py-1.5 border rounded-lg bg-white'
                        )}
                      />
                      <FormFieldError message={closureFormHook.fieldErrors.closure_note} />
                    </div>
                    <FormSubmitButton
                      isSubmitting={closureFormHook.isSubmitting}
                      isSlow={closureFormHook.isSlow}
                      label="Formally Close SOS Incident"
                      loadingLabel="Closing..."
                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
                    />
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUICIDE ASSESSMENTS & SAFETY PLANS */}
      {subTab === 'assessments' && isClinicalStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-700" />
              <span>Suicide Risk Assessments ({assessments.length})</span>
            </h3>
            {assessments.length === 0 ? (
              <p className="text-slate-500">No suicide risk assessments recorded yet.</p>
            ) : (
              assessments.map((a) => (
                <div key={a.id} className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900">{a.assessment_reference} · {a.client_name}</span>
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-bold text-[10px]">
                      {a.clinician_risk_classification}
                    </span>
                  </div>
                  <p className="text-slate-700">{a.presenting_concern}</p>
                  <p className="text-[11px] text-slate-500">
                    Counsellor: {a.counsellor_name} · Status: {a.assessment_status.toUpperCase()}
                  </p>
                  {isClinicalManager && !a.clinical_manager_review && (
                    <div className="flex gap-2 pt-1">
                      <input
                        value={managerReviewNotes[a.id] || ''}
                        onChange={(e) => setManagerReviewNotes({ ...managerReviewNotes, [a.id]: e.target.value })}
                        placeholder="Manager supervisory review note..."
                        className="flex-1 px-2.5 py-1 border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          runIncidentAction(
                            () =>
                              api.updateSuicideRiskAssessment(facilityId, a.id, {
                                review_notes: managerReviewNotes[a.id] || 'Clinical manager supervisory review completed.',
                              }),
                            `Assessment ${a.assessment_reference} marked reviewed.`
                          )
                        }
                        className="px-3 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                      >
                        Approve Review
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-700" />
              <span>Collaborative Client Safety Plans ({safetyPlans.length})</span>
            </h3>
            {safetyPlans.length === 0 ? (
              <p className="text-slate-500">No client safety plans recorded yet.</p>
            ) : (
              safetyPlans.map((sp) => (
                <div key={sp.id} className="p-3 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-slate-900">{sp.plan_reference} · {sp.client_name}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px] uppercase">
                      {sp.status}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Contacts: {sp.personal_support_contacts.map((c) => `${c.full_name} (${c.relationship})`).join(', ')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Acknowledgement:{' '}
                    {sp.section_e_acknowledgement.client_signed
                      ? 'Client Signed'
                      : sp.section_e_acknowledgement.client_declined_to_sign
                        ? 'Client Declined (Non-blocking)'
                        : 'Counsellor Confirmed'}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: RESTRICTED CLINICAL GOVERNANCE ANALYTICS & PROTOCOL APPROVAL */}
      {subTab === 'analytics' && isClinicalManager && (
        <div className="space-y-4">
          {analytics && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Restricted Clinical &amp; Suicide Governance Analytics</h3>
                  <p className="text-slate-500">Accessible strictly to Clinical Manager, Clinical Director &amp; Clinical Governance Officer</p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export Governance CSV
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total Suicide Assessments', value: String(analytics.total_assessments) },
                  { label: 'High / Imminent Risk', value: String((analytics.risk_distribution?.high || 0) + (analytics.risk_distribution?.imminent || 0)) },
                  { label: 'Avg SOS Ack SLA (min)', value: String(analytics.average_acknowledgement_minutes) },
                  { label: 'Follow-Up Completion', value: `${analytics.follow_up_completion_rate_pct}%` },
                ].map((kpi) => (
                  <div key={kpi.label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <p className="text-[10px] font-semibold uppercase text-slate-500">{kpi.label}</p>
                    <p className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">{kpi.value}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form
            ref={protocolFormHook.formRef}
            noValidate
            onSubmit={handleApproveProtocol}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-700" />
              <span>Clinical Governance Officer — Suicide &amp; Crisis Protocol Sign-Off</span>
            </h4>
            <FormBannerError
              message={protocolFormHook.fieldErrors.form}
              onDismiss={() => protocolFormHook.clearFieldError('form')}
            />
            {config?.protocol_approval?.approved && (
              <p className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 font-semibold">
                Approved ({config.protocol_approval.protocol_version}) by {config.protocol_approval.approved_by_name} on{' '}
                {new Date(config.protocol_approval.approved_at).toLocaleString()}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <input
                  name="protocol_version"
                  value={protocolSignForm.protocol_version}
                  onChange={(e) => {
                    setProtocolSignForm({ ...protocolSignForm, protocol_version: e.target.value });
                    protocolFormHook.clearFieldError('protocol_version');
                  }}
                  placeholder="Protocol Version"
                  className={getInputErrorClass(
                    Boolean(protocolFormHook.fieldErrors.protocol_version),
                    'w-full px-2.5 py-1.5 border rounded-lg'
                  )}
                />
                <FormFieldError message={protocolFormHook.fieldErrors.protocol_version} />
              </div>
              <input
                value={protocolSignForm.governance_notes}
                onChange={(e) => setProtocolSignForm({ ...protocolSignForm, governance_notes: e.target.value })}
                placeholder="Governance sign-off notes"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg h-fit"
              />
            </div>
            <FormSubmitButton
              isSubmitting={protocolFormHook.isSubmitting}
              isSlow={protocolFormHook.isSlow}
              label="Approve & Sign Crisis Protocol"
              loadingLabel="Signing..."
              className="px-4 py-2 bg-emerald-700 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
            />
          </form>
        </div>
      )}

      {/* TAB 4: ESCALATION & CHANNEL SETTINGS (CENTRE ADMIN + CLINICAL MANAGER) */}
      {subTab === 'settings' && config && (
        <form
          ref={configFormHook.formRef}
          noValidate
          onSubmit={handleSaveConfig}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div>
            <h3 className="font-bold text-slate-900 text-sm">SOS Escalation Routing &amp; Channel Configuration</h3>
            <p className="text-slate-500">
              Configure Primary &amp; Secondary Clinical Managers, Clinical Governance Officer, SLA escalation timeout, and delivery channels.
            </p>
          </div>
          <FormBannerError
            message={configFormHook.fieldErrors.form}
            onDismiss={() => configFormHook.clearFieldError('form')}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Primary Clinical Manager</label>
              <select
                value={config.primary_clinical_manager_user_id || ''}
                onChange={(e) => {
                  const s = staffMembers.find((m) => m.user_id === e.target.value);
                  setConfig({
                    ...config,
                    primary_clinical_manager_user_id: e.target.value,
                    primary_clinical_manager_name: s?.full_name || config.primary_clinical_manager_name,
                    primary_clinical_manager_phone: s?.phone || config.primary_clinical_manager_phone,
                    primary_clinical_manager_email: s?.email || config.primary_clinical_manager_email,
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Staff...</option>
                {staffMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name} ({m.role_code})
                  </option>
                ))}
              </select>
              <input
                name="primary_clinical_manager_phone"
                value={config.primary_clinical_manager_phone || ''}
                onChange={(e) => {
                  setConfig({ ...config, primary_clinical_manager_phone: e.target.value });
                  configFormHook.clearFieldError('primary_clinical_manager_phone');
                }}
                placeholder="Primary Manager Phone"
                className={getInputErrorClass(
                  Boolean(configFormHook.fieldErrors.primary_clinical_manager_phone),
                  'w-full mt-1.5 px-2.5 py-1.5 border rounded-lg'
                )}
              />
              <FormFieldError message={configFormHook.fieldErrors.primary_clinical_manager_phone} />
            </div>

            <div>
              <label className="block font-semibold mb-1">Secondary Clinical Manager</label>
              <select
                value={config.secondary_clinical_manager_user_id || ''}
                onChange={(e) => {
                  const s = staffMembers.find((m) => m.user_id === e.target.value);
                  setConfig({
                    ...config,
                    secondary_clinical_manager_user_id: e.target.value,
                    secondary_clinical_manager_name: s?.full_name || config.secondary_clinical_manager_name,
                    secondary_clinical_manager_phone: s?.phone || config.secondary_clinical_manager_phone,
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Staff...</option>
                {staffMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name} ({m.role_code})
                  </option>
                ))}
              </select>
              <input
                name="secondary_clinical_manager_phone"
                value={config.secondary_clinical_manager_phone || ''}
                onChange={(e) => {
                  setConfig({ ...config, secondary_clinical_manager_phone: e.target.value });
                  configFormHook.clearFieldError('secondary_clinical_manager_phone');
                }}
                placeholder="Secondary Manager Phone"
                className={getInputErrorClass(
                  Boolean(configFormHook.fieldErrors.secondary_clinical_manager_phone),
                  'w-full mt-1.5 px-2.5 py-1.5 border rounded-lg'
                )}
              />
              <FormFieldError message={configFormHook.fieldErrors.secondary_clinical_manager_phone} />
            </div>

            <div>
              <label className="block font-semibold mb-1">Clinical Governance Officer</label>
              <select
                value={config.clinical_governance_officer_user_id || ''}
                onChange={(e) => {
                  const s = staffMembers.find((m) => m.user_id === e.target.value);
                  setConfig({
                    ...config,
                    clinical_governance_officer_user_id: e.target.value,
                    clinical_governance_officer_name: s?.full_name || config.clinical_governance_officer_name,
                    clinical_governance_officer_phone: s?.phone || config.clinical_governance_officer_phone,
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select Staff...</option>
                {staffMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name} ({m.role_code})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={60}
                value={config.escalation_timeout_minutes}
                onChange={(e) =>
                  setConfig({ ...config, escalation_timeout_minutes: Number(e.target.value || 5) })
                }
                placeholder="Timeout (minutes)"
                className="w-full mt-1.5 px-2.5 py-1.5 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            {(['in_app_enabled', 'sms_enabled', 'whatsapp_enabled', 'email_enabled'] as const).map((k) => (
              <label key={k} className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={Boolean(config.channels[k])}
                  onChange={(e) =>
                    setConfig({ ...config, channels: { ...config.channels, [k]: e.target.checked } })
                  }
                />
                <span className="uppercase">{k.replace(/_enabled/g, '').replace(/_/g, ' ')}</span>
              </label>
            ))}
          </div>

          <FormSubmitButton
            isSubmitting={configFormHook.isSubmitting}
            isSlow={configFormHook.isSlow}
            label="Save Escalation Configuration"
            loadingLabel="Saving..."
            className="px-4 py-2 bg-slate-900 text-white rounded-lg font-bold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
          />
        </form>
      )}
    </div>
  );
};
