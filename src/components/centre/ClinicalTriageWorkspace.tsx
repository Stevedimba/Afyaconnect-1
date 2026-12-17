import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import {
  ClinicalTriageAssessmentRecord,
  ClinicalTriageEmergencyEscalation,
  ClinicalTriageReassessmentRecord,
  PatientCheckInRecord,
  PharmacyTenant,
  ProfessionalProfile,
  TriageUrgencyCategory,
  TriageVitalObservation,
} from '../../types';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface ClinicalTriageWorkspaceProps {
  facility: PharmacyTenant;
  professionals: ProfessionalProfile[];
}

export const ClinicalTriageWorkspace: React.FC<ClinicalTriageWorkspaceProps> = ({
  facility,
  professionals,
}) => {
  const { context: rbacContext, can } = useCentreRbac();
  const hasTriagePermission = can('clinical_triage', 'READ') && !['receptionist', 'centre_admin', 'centre_owner'].includes(rbacContext?.role_code || '');

  const [loading, setLoading] = useState(true);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<Record<string, any>>({});
  const [queue, setQueue] = useState<PatientCheckInRecord[]>([]);
  const [assessments, setAssessments] = useState<ClinicalTriageAssessmentRecord[]>([]);
  const [reassessments, setReassessments] = useState<ClinicalTriageReassessmentRecord[]>([]);
  const [escalations, setEscalations] = useState<ClinicalTriageEmergencyEscalation[]>([]);

  // Active Triage Form modal (§4.2 — NEVER defaults vitals to normal)
  const [activeCheckin, setActiveCheckin] = useState<PatientCheckInRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    main_reason: '',
    symptom_description: '',
    onset: '',
    duration: '',
    severity: '',
    progression: '',
    associated_symptoms: '',
    relevant_history: '',
    immediate_patient_concern: '',
    source_of_information: 'Patient' as 'Patient' | 'Parent/Guardian' | 'Third-Party / Companion' | 'Clinical Observation',
    bp: '',
    bp_source: 'measured_directly' as 'measured_directly' | 'patient_reported',
    pulse: '',
    pulse_source: 'measured_directly' as 'measured_directly' | 'patient_reported',
    respiratory_rate: '',
    temperature: '',
    spo2: '',
    weight: '',
    height: '',
    blood_glucose: '',
    pain_score: '',
    general_appearance: '',
    level_of_consciousness: '',
    breathing_difficulty: '',
    visible_distress: '',
    mobility: '',
    pain_or_discomfort: '',
    bleeding_or_injury: '',
    neurological_symptoms: '',
    other_warning_signs: '',
    actions_taken: '',
    urgency_category: 'Routine' as TriageUrgencyCategory,
    sign_off_now: false,
  });

  // Reassessment modal (§4.5)
  const [reassessTarget, setReassessTarget] = useState<ClinicalTriageAssessmentRecord | null>(null);
  const [reassessForm, setReassessForm] = useState({
    bp: '',
    pulse: '',
    temperature: '',
    spo2: '',
    clinical_findings_update: '',
    updated_urgency: 'Urgent' as TriageUrgencyCategory,
    reason_for_reassessment: '',
    action_taken: '',
  });

  // Handover modal (§4.6)
  const [handoverTarget, setHandoverTarget] = useState<ClinicalTriageAssessmentRecord | null>(null);
  const [handoverForm, setHandoverForm] = useState({
    routed_to_practitioner_id: '',
    routed_to_service: 'Medical Consultation',
    handover_notes: '',
  });

  // Addendum modal (§12)
  const [addendumTarget, setAddendumTarget] = useState<ClinicalTriageAssessmentRecord | null>(null);
  const [addendumForm, setAddendumForm] = useState({ reason: '', text: '' });

  // Emergency escalation modal (§4.4)
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [emergForm, setEmergForm] = useState({
    patient_name: '',
    emergency_reason: '',
    escalated_to_practitioner_id: '',
    actions_taken: '',
  });

  const loadTriage = async () => {
    setLoading(true);
    setAccessDeniedMessage(null);
    try {
      const res = await api.getTriageDashboard(facility.id);
      setMetrics(res.metrics || {});
      setQueue(res.queue || []);
      setAssessments(res.assessments || []);
      setReassessments(res.reassessments || []);
      setEscalations(res.escalations || []);
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('denied') || String(err?.message || '').toLowerCase().includes('receptionist')) {
        setAccessDeniedMessage(err.message);
      } else {
        emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTriage();
  }, [facility.id]);

  const computedBmi = (() => {
    const w = Number(form.weight);
    const h = Number(form.height);
    if (w > 0 && h > 0) {
      const hm = h > 3 ? h / 100 : h;
      return Number((w / (hm * hm)).toFixed(1));
    }
    return null;
  })();

  const openTriageModalForCheckin = (chk: PatientCheckInRecord) => {
    setActiveCheckin(chk);
    setForm({
      main_reason: '',
      symptom_description: '',
      onset: '',
      duration: '',
      severity: '',
      progression: '',
      associated_symptoms: '',
      relevant_history: '',
      immediate_patient_concern: '',
      source_of_information: 'Patient',
      bp: '',
      bp_source: 'measured_directly',
      pulse: '',
      pulse_source: 'measured_directly',
      respiratory_rate: '',
      temperature: '',
      spo2: '',
      weight: '',
      height: '',
      blood_glucose: '',
      pain_score: '',
      general_appearance: '',
      level_of_consciousness: '',
      breathing_difficulty: '',
      visible_distress: '',
      mobility: '',
      pain_or_discomfort: '',
      bleeding_or_injury: '',
      neurological_symptoms: '',
      other_warning_signs: '',
      actions_taken: '',
      urgency_category: chk.emergency_override_active ? 'Emergency' : 'Routine',
      sign_off_now: false,
    });
  };

  const handleCreateTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCheckin) return;
    setSaving(true);
    try {
      const obs: Array<Partial<TriageVitalObservation>> = [];
      if (form.bp.trim()) obs.push({ vital_type: 'blood_pressure_combined', label: 'Blood Pressure', value: form.bp.trim(), unit: 'mmHg', source: form.bp_source });
      if (form.pulse.trim()) obs.push({ vital_type: 'pulse_rate', label: 'Pulse Rate', value: Number(form.pulse), unit: 'bpm', source: form.pulse_source });
      if (form.respiratory_rate.trim()) obs.push({ vital_type: 'respiratory_rate', label: 'Respiratory Rate', value: Number(form.respiratory_rate), unit: 'breaths/min', source: 'measured_directly' });
      if (form.temperature.trim()) obs.push({ vital_type: 'temperature', label: 'Temperature', value: Number(form.temperature), unit: '°C', source: 'measured_directly' });
      if (form.spo2.trim()) obs.push({ vital_type: 'spo2', label: 'Oxygen Saturation (SpO2)', value: Number(form.spo2), unit: '%', source: 'measured_directly' });
      if (form.weight.trim()) obs.push({ vital_type: 'weight', label: 'Weight', value: Number(form.weight), unit: 'kg', source: 'measured_directly' });
      if (form.height.trim()) obs.push({ vital_type: 'height', label: 'Height', value: Number(form.height), unit: 'cm', source: 'measured_directly' });
      if (form.blood_glucose.trim()) obs.push({ vital_type: 'blood_glucose', label: 'Blood Glucose', value: Number(form.blood_glucose), unit: 'mmol/L', source: 'measured_directly' });
      if (form.pain_score.trim()) obs.push({ vital_type: 'pain_score', label: 'Pain Score', value: form.pain_score.trim(), unit: '/10', source: 'patient_reported' });

      await api.createTriageAssessment(facility.id, {
        patient_id: activeCheckin.patient_id,
        checkin_id: activeCheckin.id,
        appointment_id: activeCheckin.appointment_id,
        presenting_complaint: {
          main_reason: form.main_reason,
          symptom_description: form.symptom_description,
          onset: form.onset,
          duration: form.duration,
          severity: form.severity,
          progression: form.progression,
          associated_symptoms: form.associated_symptoms,
          relevant_history: form.relevant_history,
          immediate_patient_concern: form.immediate_patient_concern,
          source_of_information: form.source_of_information,
        },
        vital_observations: obs,
        initial_clinical_assessment: {
          general_appearance: form.general_appearance || undefined,
          level_of_consciousness: form.level_of_consciousness || undefined,
          breathing_difficulty: form.breathing_difficulty || undefined,
          visible_distress: form.visible_distress || undefined,
          mobility: form.mobility || undefined,
          pain_or_discomfort: form.pain_or_discomfort || undefined,
          bleeding_or_injury: form.bleeding_or_injury || undefined,
          neurological_symptoms: form.neurological_symptoms || undefined,
          other_warning_signs: form.other_warning_signs || undefined,
          actions_taken: form.actions_taken || undefined,
        },
        urgency_category: form.urgency_category,
        sign_off_now: form.sign_off_now,
      });

      emitAppToast('Clinical triage assessment recorded.', 'success');
      setActiveCheckin(null);
      await loadTriage();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitReassessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassessTarget) return;
    try {
      const obs: TriageVitalObservation[] = [];
      if (reassessForm.bp.trim()) obs.push({ vital_type: 'blood_pressure_combined', label: 'Blood Pressure', value: reassessForm.bp.trim(), unit: 'mmHg', measured_at: new Date().toISOString(), source: 'measured_directly', recorded_by_id: '', recorded_by_name: '' });
      if (reassessForm.pulse.trim()) obs.push({ vital_type: 'pulse_rate', label: 'Pulse Rate', value: Number(reassessForm.pulse), unit: 'bpm', measured_at: new Date().toISOString(), source: 'measured_directly', recorded_by_id: '', recorded_by_name: '' });
      if (reassessForm.temperature.trim()) obs.push({ vital_type: 'temperature', label: 'Temperature', value: Number(reassessForm.temperature), unit: '°C', measured_at: new Date().toISOString(), source: 'measured_directly', recorded_by_id: '', recorded_by_name: '' });
      if (reassessForm.spo2.trim()) obs.push({ vital_type: 'spo2', label: 'SpO2', value: Number(reassessForm.spo2), unit: '%', measured_at: new Date().toISOString(), source: 'measured_directly', recorded_by_id: '', recorded_by_name: '' });

      await api.createTriageReassessment(facility.id, reassessTarget.id, {
        new_observations: obs,
        clinical_findings_update: reassessForm.clinical_findings_update,
        updated_urgency: reassessForm.updated_urgency,
        reason_for_reassessment: reassessForm.reason_for_reassessment,
        action_taken: reassessForm.action_taken,
      });
      emitAppToast('Separate triage reassessment recorded (original triage history preserved).', 'success');
      setReassessTarget(null);
      await loadTriage();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  const handleSubmitHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverTarget) return;
    try {
      await api.handoverTriageAssessment(facility.id, handoverTarget.id, handoverForm);
      emitAppToast('Triage handed over to receiving practitioner.', 'success');
      setHandoverTarget(null);
      await loadTriage();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  if (accessDeniedMessage || !hasTriagePermission) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-xs space-y-2">
        <h3 className="text-sm font-bold text-rose-800 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          <span>Clinical Triage Authorisation Required</span>
        </h3>
        <p className="text-slate-600">
          {accessDeniedMessage || 'Clinical triage assessments, vitals recording, and clinical urgency classification are restricted to authorised clinical staff (Triage Nurse, Clinical Officer, Doctor). Receptionists and non-clinical administrators must use the Reception Intake Desk.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {/* Active Emergency Escalations Banner */}
      {escalations.filter((e) => e.status === 'active').length > 0 && (
        <div className="bg-rose-50 border-2 border-rose-600 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-rose-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600" />
              <span>ACTIVE EMERGENCY CLINICAL ESCALATIONS ({escalations.filter((e) => e.status === 'active').length})</span>
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {escalations
              .filter((e) => e.status === 'active')
              .map((esc) => (
                <div key={esc.id} className="bg-white border border-rose-300 rounded-lg p-3 flex flex-col justify-between gap-2">
                  <div>
                    <p className="font-bold text-rose-900">{esc.patient_name}</p>
                    <p className="text-[11px] text-slate-700 mt-0.5">{esc.emergency_reason}</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Escalated at {new Date(esc.escalated_at).toLocaleTimeString('en-KE')} by {esc.triggered_by_name}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.resolveEmergencyEscalation(facility.id, esc.id, { status: 'stabilised' });
                        emitAppToast(`${esc.patient_name} marked Stabilised.`, 'success');
                        loadTriage();
                      }}
                      className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold cursor-pointer"
                    >
                      Mark Stabilised
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.resolveEmergencyEscalation(facility.id, esc.id, { status: 'transferred', referral_or_transfer_record: 'Emergency hospital referral' });
                        emitAppToast(`${esc.patient_name} marked Transferred.`, 'success');
                        loadTriage();
                      }}
                      className="px-2.5 py-1 bg-slate-800 text-white rounded font-semibold cursor-pointer"
                    >
                      Mark Transferred
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
            Clinical Intake Triage Workspace · {facility.name}
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            Structured Clinical Triage, Reassessment &amp; Practitioner Handover
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Unassessed observations never default to normal values. Automated alerts are decision support only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowEmergencyModal(true)}
            className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Emergency Bypass Escalation</span>
          </button>
          <button
            type="button"
            onClick={loadTriage}
            className="px-3 py-2 border border-slate-200 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync Triage</span>
          </button>
        </div>
      </div>

      {/* Metrics (§4.7) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Awaiting Triage', value: metrics.awaiting_triage ?? 0 },
          { label: 'Emergency Cases', value: metrics.urgency_counts?.Emergency ?? 0 },
          { label: 'Very Urgent / Urgent', value: `${metrics.urgency_counts?.['Very Urgent'] ?? 0} / ${metrics.urgency_counts?.Urgent ?? 0}` },
          { label: 'Reassessments', value: metrics.reassessments_count ?? 0 },
          { label: 'Handed Over', value: metrics.handed_over ?? 0 },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{card.label}</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Triage Waiting Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-slate-900 flex items-center gap-2">
          <Activity className="w-4 h-4 text-teal-700" />
          <span>Checked-In Physical Patients Requiring Triage ({queue.filter((q) => ['Awaiting Triage', 'Triage in Progress', 'Emergency Escalation', 'Reassessment Required'].includes(q.operational_status)).length})</span>
        </div>
        <div className="divide-y divide-slate-100">
          {queue.filter((q) => ['Awaiting Triage', 'Triage in Progress', 'Emergency Escalation', 'Reassessment Required'].includes(q.operational_status)).length === 0 ? (
            <div className="p-6 text-center text-slate-500">No patients currently waiting in the clinical triage queue.</div>
          ) : (
            queue
              .filter((q) => ['Awaiting Triage', 'Triage in Progress', 'Emergency Escalation', 'Reassessment Required'].includes(q.operational_status))
              .map((chk) => (
                <div key={chk.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{chk.patient_name}</span>
                      <span className="font-mono text-[11px] text-slate-500">({chk.patient_number})</span>
                      {chk.emergency_override_active && (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded font-bold text-[10px]">EMERGENCY</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {chk.requested_service} · Status: <strong>{chk.operational_status}</strong> · Checked in at {new Date(chk.checked_in_at).toLocaleTimeString('en-KE')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openTriageModalForCheckin(chk)}
                    className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Perform Triage Assessment</span>
                  </button>
                </div>
              ))
          )}
        </div>
      </div>

      {/* Recorded Triage Assessments History (Immutability, Reassessment & Handover) */}
      <div className="space-y-3">
        <h3 className="font-bold text-slate-900 text-sm">Recorded Clinical Triage Assessments ({assessments.length})</h3>
        {assessments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">No triage assessments documented yet.</div>
        ) : (
          assessments.map((t) => {
            const childReass = reassessments.filter((r) => r.triage_assessment_id === t.id);
            const isSigned = t.document_status === 'signed' || t.document_status === 'amended_addendum';
            return (
              <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{t.encounter_reference}</span>
                      <span className="font-bold text-slate-900 text-sm">{t.patient_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          t.urgency_category === 'Emergency'
                            ? 'bg-rose-100 text-rose-800'
                            : t.urgency_category === 'Very Urgent'
                            ? 'bg-orange-100 text-orange-800'
                            : t.urgency_category === 'Urgent'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {t.urgency_category}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px] uppercase">
                        {t.document_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Triage Officer: {t.triage_officer_name} ({t.professional_designation}) · {new Date(t.triage_at).toLocaleString('en-KE')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!isSigned && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.signTriageAssessment(facility.id, t.id);
                          emitAppToast('Triage record signed & locked.', 'success');
                          loadTriage();
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                      >
                        Sign &amp; Lock
                      </button>
                    )}
                    {isSigned && (
                      <button
                        type="button"
                        onClick={() => {
                          setAddendumTarget(t);
                          setAddendumForm({ reason: '', text: '' });
                        }}
                        className="px-2.5 py-1 border border-slate-300 rounded font-semibold text-slate-800 cursor-pointer"
                      >
                        Add Addendum
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReassessTarget(t);
                        setReassessForm({ bp: '', pulse: '', temperature: '', spo2: '', clinical_findings_update: '', updated_urgency: t.urgency_category, reason_for_reassessment: '', action_taken: '' });
                      }}
                      className="px-2.5 py-1 border border-teal-300 bg-teal-50 text-teal-900 rounded font-semibold cursor-pointer"
                    >
                      Reassess
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHandoverTarget(t);
                        setHandoverForm({ routed_to_practitioner_id: '', routed_to_service: 'Medical Consultation', handover_notes: '' });
                      }}
                      className="px-2.5 py-1 border border-slate-300 rounded font-semibold text-slate-800 cursor-pointer flex items-center gap-1"
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      <span>Handover</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .downloadAuthenticatedPdf(
                            `/api/centre/${encodeURIComponent(facility.id)}/exports/triage/${encodeURIComponent(t.id)}/pdf`,
                            `${t.encounter_reference}-triage.pdf`
                          )
                          .catch((err) => emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error'))
                      }
                      className="px-2.5 py-1 border border-slate-300 rounded font-semibold text-slate-800 cursor-pointer flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>

                <p className="text-slate-800">
                  <strong>Presenting Complaint:</strong> {t.presenting_complaint.main_reason}
                  {t.presenting_complaint.symptom_description ? ` — ${t.presenting_complaint.symptom_description}` : ''}
                </p>

                <div className="flex flex-wrap gap-2">
                  {t.vital_observations.length === 0 ? (
                    <span className="text-[11px] text-slate-500 italic">No vital signs measured (unassessed observations not defaulted to normal).</span>
                  ) : (
                    t.vital_observations.map((v, idx) => (
                      <span key={idx} className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-[11px]">
                        {v.label}: <strong>{v.value} {v.unit}</strong> ({v.source === 'patient_reported' ? 'Reported' : 'Measured'})
                      </span>
                    ))
                  )}
                  {t.calculated_bmi && (
                    <span className="px-2.5 py-1 bg-teal-50 border border-teal-200 text-teal-900 rounded font-mono text-[11px]">
                      BMI: <strong>{t.calculated_bmi} kg/m²</strong>
                    </span>
                  )}
                </div>

                {t.decision_support_alerts && t.decision_support_alerts.length > 0 && (
                  <div className="p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
                    {t.decision_support_alerts.map((al, idx) => (
                      <p key={idx}><strong>Decision Support:</strong> {al.advisory_message}</p>
                    ))}
                  </div>
                )}

                {t.handover && (
                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1.5">
                    <strong>Handed Over To:</strong> {t.handover.routed_to_practitioner_name || t.handover.routed_to_service} — {t.handover.handover_notes}
                  </p>
                )}

                {childReass.length > 0 && (
                  <div className="pl-3 border-l-2 border-teal-300 space-y-1 text-[11px]">
                    <p className="font-bold text-slate-700">Separate Reassessment History ({childReass.length}):</p>
                    {childReass.map((r) => (
                      <div key={r.id} className="bg-slate-50 p-2 rounded border border-slate-200">
                        <strong>{new Date(r.reassessed_at).toLocaleTimeString('en-KE')}</strong> · {r.previous_urgency} → <strong>{r.updated_urgency}</strong> · Reason: {r.reason_for_reassessment} · Action: {r.action_taken}
                      </div>
                    ))}
                  </div>
                )}

                {t.addenda && t.addenda.length > 0 && (
                  <div className="pl-3 border-l-2 border-amber-400 space-y-1 text-[11px]">
                    {t.addenda.map((a) => (
                      <div key={a.id} className="bg-amber-50/70 p-2 rounded border border-amber-200">
                        <strong>Addendum ({a.author_name}):</strong> [{a.reason}] {a.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: STRUCTURED TRIAGE FORM (§4.2) */}
      {activeCheckin && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Clinical Triage Assessment · {activeCheckin.patient_name}</h3>
                <p className="text-[11px] text-slate-500">Leave unassessed observations blank — never auto-populate normal values.</p>
              </div>
              <button type="button" onClick={() => setActiveCheckin(null)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleCreateTriage} className="p-5 space-y-4">
              <div className="space-y-2.5">
                <p className="font-bold text-slate-900">Presenting Complaint</p>
                <input required value={form.main_reason} onChange={(e) => setForm({ ...form, main_reason: e.target.value })} placeholder="Main reason for attending *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                <textarea rows={2} value={form.symptom_description} onChange={(e) => setForm({ ...form, symptom_description: e.target.value })} placeholder="Patient description of symptoms, onset, duration, severity, associated symptoms..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={form.onset} onChange={(e) => setForm({ ...form, onset: e.target.value })} placeholder="Onset & Duration" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} placeholder="Severity / Progression" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <select value={form.source_of_information} onChange={(e) => setForm({ ...form, source_of_information: e.target.value as any })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="Patient">Source: Patient</option>
                    <option value="Parent/Guardian">Source: Parent/Guardian</option>
                    <option value="Third-Party / Companion">Source: Companion</option>
                    <option value="Clinical Observation">Source: Clinical Observation</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <p className="font-bold text-slate-900">Vital Signs (Optional per clinical protocol — blank means Not Assessed)</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">BP (mmHg)</label>
                    <input value={form.bp} onChange={(e) => setForm({ ...form, bp: e.target.value })} placeholder="e.g. 120/80" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">Pulse (bpm)</label>
                    <input type="number" value={form.pulse} onChange={(e) => setForm({ ...form, pulse: e.target.value })} placeholder="Not assessed" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">Resp. Rate (/min)</label>
                    <input type="number" value={form.respiratory_rate} onChange={(e) => setForm({ ...form, respiratory_rate: e.target.value })} placeholder="Not assessed" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">Temp (°C)</label>
                    <input type="number" step="0.1" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} placeholder="Not assessed" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">SpO2 (%)</label>
                    <input type="number" value={form.spo2} onChange={(e) => setForm({ ...form, spo2: e.target.value })} placeholder="Not assessed" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">Weight (kg)</label>
                    <input type="number" step="0.1" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} placeholder="Not assessed" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">Height (cm)</label>
                    <input type="number" step="0.1" value={form.height} onChange={(e) => setForm({ ...form, height: e.target.value })} placeholder="Not assessed" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold mb-1">Blood Glucose (mmol/L)</label>
                    <input type="number" step="0.1" value={form.blood_glucose} onChange={(e) => setForm({ ...form, blood_glucose: e.target.value })} placeholder="If indicated" className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono" />
                  </div>
                </div>
                {computedBmi && (
                  <p className="text-[11px] font-mono text-teal-800">Calculated BMI: <strong>{computedBmi} kg/m²</strong></p>
                )}
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <p className="font-bold text-slate-900">Initial Clinical Assessment &amp; Urgency Classification</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input value={form.level_of_consciousness} onChange={(e) => setForm({ ...form, level_of_consciousness: e.target.value })} placeholder="Level of consciousness (e.g. Alert)" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={form.breathing_difficulty} onChange={(e) => setForm({ ...form, breathing_difficulty: e.target.value })} placeholder="Breathing / Visible distress observations" className="px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Clinical Urgency Classification *</label>
                    <select value={form.urgency_category} onChange={(e) => setForm({ ...form, urgency_category: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
                      <option value="Emergency">1. Emergency — Immediate attention</option>
                      <option value="Very Urgent">2. Very Urgent — Immediate clinical escalation</option>
                      <option value="Urgent">3. Urgent — Priority assessment</option>
                      <option value="Routine">4. Routine — Standard queue</option>
                      <option value="Reassessment Required">5. Reassessment Required</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Initial Actions Taken</label>
                    <input value={form.actions_taken} onChange={(e) => setForm({ ...form, actions_taken: e.target.value })} placeholder="Stabilisation / routed to consultation" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                </div>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
                  <input type="checkbox" checked={form.sign_off_now} onChange={(e) => setForm({ ...form, sign_off_now: e.target.checked })} />
                  <span>Sign &amp; Lock Triage Assessment immediately (addenda only afterwards)</span>
                </label>
              </div>

              <div className="sticky bottom-0 bg-white border-t pt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setActiveCheckin(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-semibold cursor-pointer">
                  {saving ? 'Saving...' : 'Save Clinical Triage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REASSESSMENT (§4.5) */}
      {reassessTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Triage Reassessment · {reassessTarget.patient_name}</h3>
              <button type="button" onClick={() => setReassessTarget(null)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleSubmitReassessment} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input value={reassessForm.bp} onChange={(e) => setReassessForm({ ...reassessForm, bp: e.target.value })} placeholder="Repeat BP (mmHg)" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                <input type="number" value={reassessForm.pulse} onChange={(e) => setReassessForm({ ...reassessForm, pulse: e.target.value })} placeholder="Repeat Pulse" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                <input type="number" step="0.1" value={reassessForm.temperature} onChange={(e) => setReassessForm({ ...reassessForm, temperature: e.target.value })} placeholder="Repeat Temp °C" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                <input type="number" value={reassessForm.spo2} onChange={(e) => setReassessForm({ ...reassessForm, spo2: e.target.value })} placeholder="Repeat SpO2 %" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>
              <select value={reassessForm.updated_urgency} onChange={(e) => setReassessForm({ ...reassessForm, updated_urgency: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
                <option value="Emergency">Emergency</option>
                <option value="Very Urgent">Very Urgent</option>
                <option value="Urgent">Urgent</option>
                <option value="Routine">Routine</option>
                <option value="Reassessment Required">Reassessment Required</option>
              </select>
              <input required value={reassessForm.reason_for_reassessment} onChange={(e) => setReassessForm({ ...reassessForm, reason_for_reassessment: e.target.value })} placeholder="Reason for reassessment *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <textarea required rows={2} value={reassessForm.action_taken} onChange={(e) => setReassessForm({ ...reassessForm, action_taken: e.target.value })} placeholder="Action taken *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReassessTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-teal-700 text-white rounded-lg font-semibold cursor-pointer">Save Separate Reassessment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: PRACTITIONER HANDOVER (§4.6) */}
      {handoverTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Handover to Consultation Practitioner</h3>
              <button type="button" onClick={() => setHandoverTarget(null)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleSubmitHandover} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Route To Practitioner</label>
                <select value={handoverForm.routed_to_practitioner_id} onChange={(e) => setHandoverForm({ ...handoverForm, routed_to_practitioner_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Any Practitioner in Consultation Queue</option>
                  {professionals.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.category_name})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Handover Notes *</label>
                <textarea required rows={3} value={handoverForm.handover_notes} onChange={(e) => setHandoverForm({ ...handoverForm, handover_notes: e.target.value })} placeholder="Concise clinical handover summary..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setHandoverTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Confirm Handover</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADDENDUM */}
      {addendumTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Append Signed Triage Addendum</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.addTriageAddendum(facility.id, addendumTarget.id, addendumForm);
                emitAppToast('Addendum appended.', 'success');
                setAddendumTarget(null);
                loadTriage();
              }}
              className="space-y-3"
            >
              <input required value={addendumForm.reason} onChange={(e) => setAddendumForm({ ...addendumForm, reason: e.target.value })} placeholder="Amendment reason *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <textarea required rows={3} value={addendumForm.text} onChange={(e) => setAddendumForm({ ...addendumForm, text: e.target.value })} placeholder="Addendum narrative *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAddendumTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Append</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EMERGENCY BYPASS */}
      {showEmergencyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border-2 border-rose-500 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-rose-800">Immediate Clinical Emergency Escalation</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.triggerEmergencyEscalation(facility.id, emergForm);
                emitAppToast('Emergency clinical team escalated.', 'success');
                setShowEmergencyModal(false);
                loadTriage();
              }}
              className="space-y-3"
            >
              <input required value={emergForm.patient_name} onChange={(e) => setEmergForm({ ...emergForm, patient_name: e.target.value })} placeholder="Patient name or Unidentified Emergency" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <textarea required rows={2} value={emergForm.emergency_reason} onChange={(e) => setEmergForm({ ...emergForm, emergency_reason: e.target.value })} placeholder="Critical warning signs *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowEmergencyModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-rose-700 text-white rounded-lg font-bold cursor-pointer">Trigger Emergency Alert</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
