import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileText,
  FlaskConical,
  HeartHandshake,
  Lock,
  Pill,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CentreClinicalRecord,
  CentreDepartment,
  CentreCounsellingRecord,
  CentreLabRequestRecord,
  CentrePatientRegistration,
  CentrePrescriptionRecord,
  ClinicalBreakGlassGrant,
  CorporateClient,
  ProfessionalProfile,
} from '../../types';
import { api } from '../../services/api';
import { useCentreRbac } from '../../context/CentreRbacContext';
import { ConsultationCrisisToolkit } from '../counselling/ConsultationCrisisToolkit';
import {
  ConsultationAudioScribePanel,
  ReviewedConsultationDraft,
} from '../clinical/ConsultationAudioScribePanel';
import { SharedClientHistoryList } from '../clinical/SharedClientHistoryList';

interface CentreClinicalWorkspaceProps {
  facilityId: string;
  facilityName: string;
  mode: 'patients' | 'clinical';
  professionals?: ProfessionalProfile[];
  corporateClients?: CorporateClient[];
}

const NON_PRESCRIBING_SUBTYPES = new Set([
  'Counsellor',
  'Psychologist',
  'Nutritionist & Dietitian',
]);

export const CentreClinicalWorkspace: React.FC<CentreClinicalWorkspaceProps> = ({
  facilityId,
  facilityName,
  mode,
  professionals = [],
  corporateClients = [],
}) => {
  const { context, can, canViewClinicalNotes, refreshPermissions } = useCentreRbac();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [patients, setPatients] = useState<CentrePatientRegistration[]>([]);
  const [departments, setDepartments] = useState<CentreDepartment[]>([]);
  const [clinicalRecords, setClinicalRecords] = useState<CentreClinicalRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<CentrePrescriptionRecord[]>([]);
  const [labRequests, setLabRequests] = useState<CentreLabRequestRecord[]>([]);
  const [counsellingRecords, setCounsellingRecords] = useState<CentreCounsellingRecord[]>([]);
  const [breakGlassGrants, setBreakGlassGrants] = useState<ClinicalBreakGlassGrant[]>([]);

  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [clinicalSubTab, setClinicalSubTab] = useState<
    'encounters' | 'prescriptions' | 'labs' | 'counselling' | 'break_glass'
  >('encounters');

  // Patient registration modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [patientForm, setPatientForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    date_of_birth: '',
    gender: 'Female',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    corporate_client_id: '',
    department_id: '',
    assigned_practitioner_id: '',
  });

  // Intake triage modal
  const [triageTarget, setTriageTarget] = useState<CentrePatientRegistration | null>(null);
  const [triageForm, setTriageForm] = useState({
    systolic_bp: '120',
    diastolic_bp: '80',
    pulse_bpm: '74',
    temperature_c: '36.7',
    weight_kg: '68',
    triage_priority: 'routine' as 'routine' | 'priority' | 'urgent',
    triage_notes: '',
  });

  // Clinical Encounter modal
  const [showEncounterModal, setShowEncounterModal] = useState(false);
  const [encounterForm, setEncounterForm] = useState({
    patient_id: '',
    record_type: 'consultation' as CentreClinicalRecord['record_type'],
    chief_complaint: '',
    clinical_findings: '',
    diagnosis_summary: '',
    icd10_code: '',
    confidential_clinical_notes: '',
    treatment_plan: '',
    follow_up_date: '',
  });

  // Prescription modal
  const [showRxModal, setShowRxModal] = useState(false);
  const [rxForm, setRxForm] = useState({
    patient_id: '',
    clinical_indication: '',
    drug_name: '',
    strength: '',
    dosage: '1 tablet twice daily',
    duration_days: '5',
    instructions: 'Take after meals',
  });

  // Lab request modal
  const [showLabModal, setShowLabModal] = useState(false);
  const [labForm, setLabForm] = useState({
    patient_id: '',
    test_panel: '',
    urgency: 'routine' as 'routine' | 'urgent' | 'stat',
    specimen_type: 'Venous Blood',
  });

  // Counselling modal
  const [showCounsellingModal, setShowCounsellingModal] = useState(false);
  const [counsellingForm, setCounsellingForm] = useState({
    patient_id: '',
    modality: 'individual_therapy' as CentreCounsellingRecord['modality'],
    session_number: '1',
    session_theme: '',
    confidential_therapy_notes: '',
    risk_assessment_level: 'low' as 'low' | 'moderate' | 'high',
    next_session_date: '',
  });

  // Break-Glass modal
  const [showBreakGlassModal, setShowBreakGlassModal] = useState(false);
  const [bgForm, setBgForm] = useState({
    patient_id: '',
    reason: '',
    duration_minutes: '30',
  });

  // Clinical Record Addendum modal (Module 9)
  const [addendumRecordTarget, setAddendumRecordTarget] = useState<CentreClinicalRecord | null>(null);
  const [addendumForm, setAddendumForm] = useState({
    reason_for_correction: '',
    addendum_text: '',
    diagnosis_update: '',
    treatment_plan_update: '',
  });
  const [addendumSubmitting, setAddendumSubmitting] = useState(false);

  // Audio Scribe metadata & Cross-Professional Shared History modal
  const [encounterAudioMeta, setEncounterAudioMeta] = useState<{
    audio_transcript?: string;
    ai_generated_summary?: string;
    ai_transcription_model?: string;
    ai_summary_model?: string;
    consultant_reviewed_at?: string;
    consultant_edited?: boolean;
  } | null>(null);
  const [counsellingAudioMeta, setCounsellingAudioMeta] = useState<{
    audio_transcript?: string;
    ai_generated_summary?: string;
    ai_transcription_model?: string;
    ai_summary_model?: string;
    consultant_reviewed_at?: string;
    consultant_edited?: boolean;
    share_with_care_team?: boolean;
  } | null>(null);
  const [sharedHistoryModal, setSharedHistoryModal] = useState<{
    patientId: string;
    patientName: string;
    loading: boolean;
    error?: string;
    records: any[];
  } | null>(null);

  const canReadPatients = can('patient_registration', 'READ') || can('patient_records', 'READ');
  const canCreatePatient = can('patient_registration', 'CREATE');
  const canUpdateTriage = can('patient_records', 'UPDATE') || can('patient_records', 'CREATE');
  const canReadTriage = can('patient_records', 'READ');

  const canReadEncounters = can('clinical_consultations', 'READ');
  const canCreateEncounters = can('clinical_consultations', 'CREATE');
  const canReadRx = can('prescriptions', 'READ');
  const canCreateRx = can('prescriptions', 'CREATE');
  const canReadLabs = can('laboratory_requests', 'READ');
  const canCreateLabs = can('laboratory_requests', 'CREATE');
  const canReadCounselling = can('counselling_therapy', 'READ');
  const canCreateCounselling = can('counselling_therapy', 'CREATE');

  const canInvokeBreakGlass =
    context?.role_code === 'professional' ||
    context?.role_code === 'clinical_director' ||
    context?.role_code === 'clinical_support_assistant';

  const practitionerSubtype = context?.practitioner_subtype;
  const isPrescribingRestricted = Boolean(
    practitionerSubtype && NON_PRESCRIBING_SUBTYPES.has(practitionerSubtype)
  );

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const openSharedClientHistory = async (patientId: string, patientName: string) => {
    if (!patientId) return;
    setSharedHistoryModal({ patientId, patientName, loading: true, records: [] });
    try {
      const res = await api.getSharedClientConsultationHistory(patientId, facilityId);
      setSharedHistoryModal({
        patientId,
        patientName: res.patient_summary?.full_name || patientName,
        loading: false,
        records: res.records || [],
      });
    } catch (err: any) {
      setSharedHistoryModal({
        patientId,
        patientName,
        loading: false,
        error: err?.message || 'Unable to load shared consultation history.',
        records: [],
      });
    }
  };

  useEffect(() => {
    if (mode === 'clinical') {
      if (canReadEncounters) setClinicalSubTab('encounters');
      else if (canReadLabs) setClinicalSubTab('labs');
      else if (canReadCounselling) setClinicalSubTab('counselling');
      else if (canReadRx) setClinicalSubTab('prescriptions');
      else if (canInvokeBreakGlass) setClinicalSubTab('break_glass');
    }
  }, [mode, canReadEncounters, canReadLabs, canReadCounselling, canReadRx, canInvokeBreakGlass]);

  const loadWorkspace = useCallback(async () => {
    if (!facilityId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const jobs: Promise<any>[] = [];

      if (canReadPatients) {
        jobs.push(
          api.getCentrePatients(facilityId).then((res) => setPatients(res.patients || []))
        );
      }
      jobs.push(
        api
          .getCentreDepartments(facilityId)
          .then((res) => setDepartments(res.departments || []))
      );

      if (mode === 'clinical') {
        if (canReadEncounters) {
          jobs.push(
            api
              .getCentreClinicalRecords(facilityId, selectedPatientId || undefined)
              .then((res) => setClinicalRecords(res.records || []))
          );
        }
        if (canReadRx) {
          jobs.push(
            api
              .getCentreClinicalPrescriptions(facilityId, selectedPatientId || undefined)
              .then((res) => setPrescriptions(res.prescriptions || []))
          );
        }
        if (canReadLabs) {
          jobs.push(
            api
              .getCentreLabRequests(facilityId, selectedPatientId || undefined)
              .then((res) => setLabRequests(res.lab_requests || []))
          );
        }
        if (canReadCounselling) {
          jobs.push(
            api
              .getCentreCounsellingRecords(facilityId, selectedPatientId || undefined)
              .then((res) => setCounsellingRecords(res.counselling_records || []))
          );
        }
        if (canInvokeBreakGlass || can('audit_logs', 'READ')) {
          jobs.push(
            api
              .getCentreBreakGlassGrants(facilityId)
              .then((res) => setBreakGlassGrants(res.grants || []))
          );
        }
      }

      await Promise.all(jobs);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to connect to AfyaConnect services. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [
    facilityId,
    mode,
    selectedPatientId,
    canReadPatients,
    canReadEncounters,
    canReadRx,
    canReadLabs,
    canReadCounselling,
    canInvokeBreakGlass,
    can,
  ]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await api.createCentrePatient(facilityId, {
        full_name: patientForm.full_name.trim(),
        phone: patientForm.phone.trim(),
        email: patientForm.email.trim() || undefined,
        date_of_birth: patientForm.date_of_birth || undefined,
        gender: patientForm.gender || undefined,
        emergency_contact_name: patientForm.emergency_contact_name.trim() || undefined,
        emergency_contact_phone: patientForm.emergency_contact_phone.trim() || undefined,
        corporate_client_id: patientForm.corporate_client_id || undefined,
        department_id: patientForm.department_id || undefined,
        assigned_practitioner_id: patientForm.assigned_practitioner_id || undefined,
      });
      setShowRegisterModal(false);
      setPatientForm({
        full_name: '',
        phone: '',
        email: '',
        date_of_birth: '',
        gender: 'Female',
        emergency_contact_name: '',
        emergency_contact_phone: '',
        corporate_client_id: '',
        department_id: '',
        assigned_practitioner_id: '',
      });
      notify(`Registered patient ${res.patient.full_name} (${res.patient.patient_number}).`);
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to register patient.');
    }
  };

  const handleSaveTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!triageTarget) return;
    setErrorMsg(null);
    try {
      await api.updateCentrePatientTriage(facilityId, triageTarget.id, {
        systolic_bp: triageForm.systolic_bp ? Number(triageForm.systolic_bp) : undefined,
        diastolic_bp: triageForm.diastolic_bp ? Number(triageForm.diastolic_bp) : undefined,
        pulse_bpm: triageForm.pulse_bpm ? Number(triageForm.pulse_bpm) : undefined,
        temperature_c: triageForm.temperature_c ? Number(triageForm.temperature_c) : undefined,
        weight_kg: triageForm.weight_kg ? Number(triageForm.weight_kg) : undefined,
        triage_priority: triageForm.triage_priority,
        triage_notes: triageForm.triage_notes.trim() || undefined,
      });
      notify(`Intake vitals recorded for ${triageTarget.full_name}.`);
      setTriageTarget(null);
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save triage vitals.');
    }
  };

  const handleCreateEncounter = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await api.createCentreClinicalRecord(facilityId, {
        patient_id: encounterForm.patient_id,
        record_type: encounterForm.record_type,
        chief_complaint: encounterForm.chief_complaint.trim(),
        clinical_findings: encounterForm.clinical_findings.trim(),
        diagnosis_summary: encounterForm.diagnosis_summary.trim(),
        icd10_code: encounterForm.icd10_code.trim() || undefined,
        confidential_clinical_notes: encounterForm.confidential_clinical_notes.trim(),
        treatment_plan: encounterForm.treatment_plan.trim(),
        follow_up_date: encounterForm.follow_up_date || undefined,
        ...(encounterAudioMeta || {}),
      });
      setShowEncounterModal(false);
      setEncounterAudioMeta(null);
      setEncounterForm({
        patient_id: '',
        record_type: 'consultation',
        chief_complaint: '',
        clinical_findings: '',
        diagnosis_summary: '',
        icd10_code: '',
        confidential_clinical_notes: '',
        treatment_plan: '',
        follow_up_date: '',
      });
      notify('Confidential clinical encounter recorded and encrypted in patient chart.');
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create clinical record.');
    }
  };

  const handleCreateRx = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await api.createCentreClinicalPrescription(facilityId, {
        patient_id: rxForm.patient_id,
        clinical_indication: rxForm.clinical_indication.trim() || undefined,
        medications: [
          {
            drug_name: rxForm.drug_name.trim(),
            strength: rxForm.strength.trim(),
            dosage: rxForm.dosage.trim(),
            duration_days: Math.max(1, Number(rxForm.duration_days) || 5),
            instructions: rxForm.instructions.trim(),
          },
        ],
      });
      setShowRxModal(false);
      setRxForm({
        patient_id: '',
        clinical_indication: '',
        drug_name: '',
        strength: '',
        dosage: '1 tablet twice daily',
        duration_days: '5',
        instructions: 'Take after meals',
      });
      notify('Clinical prescription issued.');
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to issue prescription.');
    }
  };

  const handleCreateLab = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await api.createCentreLabRequest(facilityId, {
        patient_id: labForm.patient_id,
        test_panel: labForm.test_panel.trim(),
        urgency: labForm.urgency,
        specimen_type: labForm.specimen_type.trim() || undefined,
      });
      setShowLabModal(false);
      setLabForm({
        patient_id: '',
        test_panel: '',
        urgency: 'routine',
        specimen_type: 'Venous Blood',
      });
      notify('Laboratory investigation ordered.');
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to create lab request.');
    }
  };

  const handleCreateCounselling = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await api.createCentreCounsellingRecord(facilityId, {
        patient_id: counsellingForm.patient_id,
        modality: counsellingForm.modality,
        session_number: Math.max(1, Number(counsellingForm.session_number) || 1),
        session_theme: counsellingForm.session_theme.trim(),
        confidential_therapy_notes: counsellingForm.confidential_therapy_notes.trim(),
        risk_assessment_level: counsellingForm.risk_assessment_level,
        next_session_date: counsellingForm.next_session_date || undefined,
        ...(counsellingAudioMeta || {}),
      });
      setShowCounsellingModal(false);
      setCounsellingAudioMeta(null);
      setCounsellingForm({
        patient_id: '',
        modality: 'individual_therapy',
        session_number: '1',
        session_theme: '',
        confidential_therapy_notes: '',
        risk_assessment_level: 'low',
        next_session_date: '',
      });
      notify('Confidential counselling & therapy session note saved.');
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save counselling session note.');
    }
  };

  const handleRequestBreakGlass = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await api.requestCentreBreakGlass(facilityId, {
        patient_id: bgForm.patient_id || undefined,
        reason: bgForm.reason.trim(),
        duration_minutes: Math.min(120, Math.max(5, Number(bgForm.duration_minutes) || 30)),
      });
      setShowBreakGlassModal(false);
      setBgForm({ patient_id: '', reason: '', duration_minutes: '30' });
      notify(res.message || 'Emergency Break-Glass access granted and logged.');
      await refreshPermissions();
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to invoke Break-Glass access.');
    }
  };

  const handleRevokeBreakGlass = async (grantId: string) => {
    setErrorMsg(null);
    try {
      await api.revokeCentreBreakGlass(facilityId, grantId);
      notify('Emergency Break-Glass grant revoked.');
      await refreshPermissions();
      loadWorkspace();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to revoke Break-Glass grant.');
    }
  };

  // Non-clinical isolation wall for clinical workspace
  const hasAnyClinicalModuleAccess =
    canViewClinicalNotes || canReadLabs || canReadCounselling || canReadRx || canReadEncounters;

  if (mode === 'clinical' && !hasAnyClinicalModuleAccess) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3 text-xs">
        <Lock className="w-8 h-8 text-rose-600 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">
          Clinical Confidentiality Boundary Enforced
        </h3>
        <p className="text-slate-600 max-w-lg mx-auto leading-relaxed">
          Under Kenya Data Protection Act (2019) confidentiality policies, non-clinical roles ({context?.role_display_name || 'Administrative / Front Desk'}) cannot access consultation notes, diagnoses, prescriptions, laboratory results, or counselling therapy records.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {mode === 'patients'
              ? 'Patient Registration & Intake Triage'
              : 'Clinical Workspace & Privacy Boundary'}{' '}
            · {facilityName}
          </p>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            {mode === 'patients'
              ? 'Patient Directory, Corporate Assignments & Baseline Vitals'
              : 'Confidential Consultations, Prescriptions, Labs & Therapy Notes'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active Role: <strong className="text-slate-800">{context?.role_display_name}</strong>
            {practitionerSubtype ? ` (${practitionerSubtype})` : ''}
            {mode === 'clinical' && context?.active_break_glass_grants && context.active_break_glass_grants.length > 0 && (
              <span className="text-amber-800 font-semibold">
                {' '}· {context.active_break_glass_grants.length} Active Break-Glass Override(s)
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadWorkspace}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          {mode === 'patients' && canCreatePatient && (
            <button
              type="button"
              onClick={() => setShowRegisterModal(true)}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Register Patient</span>
            </button>
          )}
          {mode === 'clinical' && canInvokeBreakGlass && (
            <button
              type="button"
              onClick={() => setShowBreakGlassModal(true)}
              className="px-3.5 py-2 border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
              <span>Emergency Break-Glass</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadWorkspace}
              className="px-2.5 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-md font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* MODE: PATIENTS & TRIAGE */}
      {mode === 'patients' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {!canReadPatients ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Your role does not permit viewing patient directory records.
            </div>
          ) : patients.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 space-y-3">
              <p className="font-semibold text-slate-700">No patients registered yet.</p>
              {canCreatePatient && (
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(true)}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register First Patient</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Patient # &amp; Identity</th>
                    <th className="py-3 px-4">Corporate / Dept</th>
                    <th className="py-3 px-4">Assigned Clinician</th>
                    <th className="py-3 px-4">Baseline Vitals &amp; Triage</th>
                    <th className="py-3 px-4">Intake Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {patients.map((pt) => (
                    <tr key={pt.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{pt.full_name}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {pt.patient_number} · {pt.phone}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600">
                        <p>{pt.corporate_client_name || 'Private / Self-Pay'}</p>
                        {pt.department_id && (
                          <p className="text-slate-500">
                            Dept: {departments.find((d) => d.id === pt.department_id)?.name || pt.department_id}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {pt.assigned_practitioner_name || 'Unassigned'}
                      </td>
                      <td className="py-3 px-4 text-[11px] font-mono">
                        {!canReadTriage ? (
                          <span className="text-slate-400">Restricted (Intake/Clinical only)</span>
                        ) : pt.intake_vitals ? (
                          <div>
                            <p className="text-slate-900 font-semibold">
                              BP {pt.intake_vitals.systolic_bp || '-'}/{pt.intake_vitals.diastolic_bp || '-'} · P {pt.intake_vitals.pulse_bpm || '-'} · {pt.intake_vitals.temperature_c || '-'}°C
                            </p>
                            <p className="text-slate-500 uppercase">
                              {pt.intake_vitals.triage_priority || 'routine'} priority
                            </p>
                          </div>
                        ) : (
                          <span className="text-amber-700">Vitals pending</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold uppercase text-[11px] text-slate-700">
                        {pt.intake_status.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {(canViewClinicalNotes || canReadEncounters || canReadCounselling) && (
                          <button
                            type="button"
                            onClick={() => openSharedClientHistory(pt.id, pt.full_name)}
                            className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 text-emerald-800 rounded text-[11px] font-semibold hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
                          >
                            Shared History
                          </button>
                        )}
                        {canUpdateTriage && (
                          <button
                            type="button"
                            onClick={() => {
                              setTriageTarget(pt);
                              setTriageForm({
                                systolic_bp: String(pt.intake_vitals?.systolic_bp ?? '120'),
                                diastolic_bp: String(pt.intake_vitals?.diastolic_bp ?? '80'),
                                pulse_bpm: String(pt.intake_vitals?.pulse_bpm ?? '74'),
                                temperature_c: String(pt.intake_vitals?.temperature_c ?? '36.7'),
                                weight_kg: String(pt.intake_vitals?.weight_kg ?? '68'),
                                triage_priority: pt.intake_vitals?.triage_priority || 'routine',
                                triage_notes: pt.intake_vitals?.triage_notes || '',
                              });
                            }}
                            className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                          >
                            Record Vitals / Triage
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODE: CLINICAL WORKSPACE */}
      {mode === 'clinical' && (
        <div className="space-y-4">
          {/* Patient filter & Clinical subtabs */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ...(canReadEncounters ? [{ id: 'encounters' as const, label: `Encounters (${clinicalRecords.length})`, icon: FileText }] : []),
                ...(canReadRx ? [{ id: 'prescriptions' as const, label: `Prescriptions (${prescriptions.length})`, icon: Pill }] : []),
                ...(canReadLabs ? [{ id: 'labs' as const, label: `Lab Requests (${labRequests.length})`, icon: FlaskConical }] : []),
                ...(canReadCounselling ? [{ id: 'counselling' as const, label: `Counselling & Therapy (${counsellingRecords.length})`, icon: HeartHandshake }] : []),
                ...(canInvokeBreakGlass || can('audit_logs', 'READ')
                  ? [{ id: 'break_glass' as const, label: `Break-Glass Grants (${breakGlassGrants.length})`, icon: ShieldAlert }]
                  : []),
              ].map((tab) => {
                const Icon = tab.icon;
                const active = clinicalSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setClinicalSubTab(tab.id)}
                    className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All Accessible Patients</option>
                {patients.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.full_name} ({pt.patient_number})
                  </option>
                ))}
              </select>
              {selectedPatientId && (
                <button
                  type="button"
                  onClick={() => {
                    const pt = patients.find((p) => p.id === selectedPatientId);
                    openSharedClientHistory(selectedPatientId, pt?.full_name || 'Client');
                  }}
                  className="px-3 py-1.5 border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-lg font-semibold whitespace-nowrap cursor-pointer"
                >
                  View Shared Client History
                </button>
              )}
            </div>
          </div>

          {/* 1. CLINICAL ENCOUNTERS */}
          {clinicalSubTab === 'encounters' && canReadEncounters && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-slate-600">
                  Strictly restricted to assigned clinicians &amp; Clinical Director.
                </p>
                {canCreateEncounters && (
                  <button
                    type="button"
                    onClick={() => {
                      setEncounterForm((prev) => ({
                        ...prev,
                        patient_id: selectedPatientId || patients[0]?.id || '',
                      }));
                      setShowEncounterModal(true);
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Encounter Note</span>
                  </button>
                )}
              </div>

              {clinicalRecords.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
                  {loading ? 'Loading clinical records...' : 'No consultations recorded yet.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {clinicalRecords.map((rec) => (
                    <div key={rec.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-900 text-sm">{rec.patient_name}</p>
                            <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-500" />
                              Immutable Clinical Record · Locked
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            By {rec.practitioner_name} {rec.practitioner_subtype ? `(${rec.practitioner_subtype})` : ''} · {rec.created_at.slice(0, 16).replace('T', ' ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-emerald-700">
                            {rec.icd10_code || 'No ICD-10'} · {rec.record_type.replace(/_/g, ' ')}
                          </span>
                          {canCreateEncounters && (
                            <button
                              type="button"
                              onClick={() => {
                                setAddendumRecordTarget(rec);
                                setAddendumForm({
                                  reason_for_correction: '',
                                  addendum_text: '',
                                  diagnosis_update: '',
                                  treatment_plan_update: '',
                                });
                              }}
                              className="px-2.5 py-1 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded font-semibold cursor-pointer whitespace-nowrap"
                            >
                              + Add Dated Addendum
                            </button>
                          )}
                        </div>
                      </div>
                      <p><strong className="text-slate-800">Chief Complaint:</strong> {rec.chief_complaint}</p>
                      <p><strong className="text-slate-800">Diagnosis Summary:</strong> {rec.diagnosis_summary}</p>
                      <p><strong className="text-slate-800">Clinical Notes:</strong> {rec.confidential_clinical_notes}</p>
                      <p><strong className="text-slate-800">Treatment Plan:</strong> {rec.treatment_plan}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {rec.consultant_reviewed_at && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Consultant Reviewed{rec.consultant_edited ? ' & Edited' : ''}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => openSharedClientHistory(rec.patient_id, rec.patient_name)}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          View Cross-Professional History
                        </button>
                      </div>
                      {rec.audio_transcript && (
                        <details className="border border-slate-200 rounded-lg p-2.5 bg-slate-50">
                          <summary className="font-semibold text-slate-800 cursor-pointer text-[11px]">
                            View Consultation Audio Transcript
                          </summary>
                          <p className="mt-1.5 text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                            {rec.audio_transcript}
                          </p>
                        </details>
                      )}
                      {rec.addenda && rec.addenda.length > 0 && (
                        <div className="border-t border-slate-200 pt-2.5 space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                            Signed Clinical Addenda ({rec.addenda.length})
                          </p>
                          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                            {rec.addenda.map((ad) => (
                              <div key={ad.id} className="p-2.5 space-y-1 text-[11px]">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 font-mono tabular-nums">
                                  <span>
                                    {ad.author_name} {ad.author_reg_number ? `(${ad.author_reg_number})` : ''}
                                  </span>
                                  <span>{ad.created_at.slice(0, 16).replace('T', ' ')}</span>
                                </div>
                                <p className="text-slate-700">
                                  <strong>Reason:</strong> {ad.reason_for_correction}
                                </p>
                                <p className="text-slate-900">{ad.addendum_text}</p>
                                {ad.diagnosis_update && (
                                  <p className="text-slate-700">
                                    <strong>Diagnosis Update:</strong> {ad.diagnosis_update}
                                  </p>
                                )}
                                {ad.treatment_plan_update && (
                                  <p className="text-slate-700">
                                    <strong>Treatment Update:</strong> {ad.treatment_plan_update}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. PRESCRIPTIONS */}
          {clinicalSubTab === 'prescriptions' && canReadRx && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-slate-600">
                  {isPrescribingRestricted
                    ? `Prescribing Scope Notice: ${practitionerSubtype} practitioners cannot issue medication prescriptions.`
                    : 'Authorized prescribing practitioners can issue and review clinical prescriptions.'}
                </p>
                {canCreateRx && !isPrescribingRestricted && (
                  <button
                    type="button"
                    onClick={() => {
                      setRxForm((prev) => ({
                        ...prev,
                        patient_id: selectedPatientId || patients[0]?.id || '',
                      }));
                      setShowRxModal(true);
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Issue Prescription</span>
                  </button>
                )}
              </div>

              {prescriptions.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 space-y-3">
                  <p className="font-semibold text-slate-700">No prescriptions found.</p>
                  {canCreateRx && !isPrescribingRestricted && (
                    <button
                      type="button"
                      onClick={() => {
                        setRxForm((prev) => ({
                          ...prev,
                          patient_id: selectedPatientId || patients[0]?.id || '',
                        }));
                        setShowRxModal(true);
                      }}
                      className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Prescription</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {prescriptions.map((rx) => (
                    <div key={rx.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <div>
                          <p className="font-bold text-slate-900">{rx.patient_name}</p>
                          <p className="text-[11px] text-slate-500">
                            Prescriber: {rx.prescriber_name} · {rx.created_at.slice(0, 16).replace('T', ' ')}
                          </p>
                        </div>
                        <span className="font-bold uppercase text-[11px] text-emerald-700">{rx.status}</span>
                      </div>
                      {rx.clinical_indication && (
                        <p className="text-slate-700">Indication: {rx.clinical_indication}</p>
                      )}
                      <div className="space-y-1">
                        {rx.medications.map((m, i) => (
                          <p key={i} className="font-mono text-[11px] text-slate-800">
                            • {m.drug_name} {m.strength} — {m.dosage} ({m.duration_days}d) · {m.instructions}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. LAB REQUESTS */}
          {clinicalSubTab === 'labs' && canReadLabs && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-slate-600">
                  {context?.role_code === 'clinical_support_assistant'
                    ? 'Specimen collection & lab logistics view (diagnostic findings redacted for support role).'
                    : 'Laboratory requests and diagnostic investigations.'}
                </p>
                {canCreateLabs && (
                  <button
                    type="button"
                    onClick={() => {
                      setLabForm((prev) => ({
                        ...prev,
                        patient_id: selectedPatientId || patients[0]?.id || '',
                      }));
                      setShowLabModal(true);
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Order Lab Test</span>
                  </button>
                )}
              </div>

              {labRequests.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
                  No laboratory requests recorded.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Patient</th>
                        <th className="py-3 px-4">Test Panel &amp; Specimen</th>
                        <th className="py-3 px-4">Requested By</th>
                        <th className="py-3 px-4">Urgency</th>
                        <th className="py-3 px-4">Findings</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {labRequests.map((lab) => (
                        <tr key={lab.id}>
                          <td className="py-3 px-4 font-bold text-slate-900">{lab.patient_name}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-800">{lab.test_panel}</p>
                            <p className="text-[11px] text-slate-500">{lab.specimen_type || 'Specimen'}</p>
                          </td>
                          <td className="py-3 px-4 text-slate-700">{lab.requested_by_name}</td>
                          <td className="py-3 px-4 font-bold uppercase text-[11px] text-amber-700">{lab.urgency}</td>
                          <td className="py-3 px-4 text-slate-600">{lab.clinical_findings || 'Pending / Redacted'}</td>
                          <td className="py-3 px-4 font-semibold uppercase text-[11px] text-emerald-700">
                            {lab.status.replace(/_/g, ' ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 4. COUNSELLING & THERAPY */}
          {clinicalSubTab === 'counselling' && canReadCounselling && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-slate-600">
                  Strictly isolated Mental Health &amp; Therapy Notes (blocked from administrative, corporate, and support staff).
                </p>
                {canCreateCounselling && (
                  <button
                    type="button"
                    onClick={() => {
                      setCounsellingForm((prev) => ({
                        ...prev,
                        patient_id: selectedPatientId || patients[0]?.id || '',
                      }));
                      setShowCounsellingModal(true);
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Therapy Session Note</span>
                  </button>
                )}
              </div>

              {(() => {
                const activePt = patients.find((pt) => pt.id === selectedPatientId) || patients[0];
                return (
                  <ConsultationCrisisToolkit
                    facilityId={facilityId}
                    facilityName={facilityName}
                    clientName={activePt?.full_name || 'Counselling Client'}
                    clientPhone={activePt?.phone}
                    consultationMode="physical"
                  />
                );
              })()}

              {counsellingRecords.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
                  No counselling or therapy session notes recorded in your scope.
                </div>
              ) : (
                <div className="space-y-3">
                  {counsellingRecords.map((rec) => (
                    <div key={rec.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-slate-900 text-sm">
                              {rec.patient_name} · Session #{rec.session_number}
                            </p>
                            <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                              <Lock className="w-3 h-3 text-slate-500" />
                              Immutable Therapy Record
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {rec.clinician_name} · {rec.modality.replace(/_/g, ' ')}
                          </p>
                        </div>
                        <span
                          className={`font-bold uppercase text-[11px] ${
                            rec.risk_assessment_level === 'high'
                              ? 'text-rose-700'
                              : rec.risk_assessment_level === 'moderate'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          Risk: {rec.risk_assessment_level}
                        </span>
                      </div>
                      <p><strong>Session Theme:</strong> {rec.session_theme}</p>
                      <p><strong>Confidential Therapy Notes:</strong> {rec.confidential_therapy_notes}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {rec.consultant_reviewed_at && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Consultant Reviewed{rec.consultant_edited ? ' & Edited' : ''}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => openSharedClientHistory(rec.patient_id, rec.patient_name)}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          View Cross-Professional History
                        </button>
                      </div>
                      {rec.audio_transcript && (
                        <details className="border border-slate-200 rounded-lg p-2.5 bg-slate-50">
                          <summary className="font-semibold text-slate-800 cursor-pointer text-[11px]">
                            View Therapy Audio Transcript
                          </summary>
                          <p className="mt-1.5 text-[11px] text-slate-700 whitespace-pre-line leading-relaxed">
                            {rec.audio_transcript}
                          </p>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. BREAK-GLASS GRANTS */}
          {clinicalSubTab === 'break_glass' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">Emergency Break-Glass Access Log</h3>
                  <p className="text-[11px] text-slate-500">
                    Time-limited emergency overrides dispatch mandatory alerts to the Clinical Director and Facility Owner.
                  </p>
                </div>
                {canInvokeBreakGlass && (
                  <button
                    type="button"
                    onClick={() => setShowBreakGlassModal(true)}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    + Invoke Break-Glass
                  </button>
                )}
              </div>
              {breakGlassGrants.length === 0 ? (
                <div className="p-8 text-center text-slate-500">No emergency Break-Glass events logged.</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {breakGlassGrants.map((g) => {
                    const isActive = !g.revoked_at && new Date(g.expires_at).getTime() > Date.now();
                    return (
                      <div key={g.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">
                            {g.user_name} ({g.user_role}) · Patient: {g.patient_id || 'Scope override'}
                          </p>
                          <p className="text-[11px] text-slate-600">Reason: {g.reason}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            Granted {g.granted_at.slice(0, 16).replace('T', ' ')} · Expires {g.expires_at.slice(0, 16).replace('T', ' ')}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`font-bold uppercase text-[11px] ${isActive ? 'text-amber-700' : 'text-slate-500'}`}>
                            {g.revoked_at ? 'Revoked' : isActive ? 'Active Override' : 'Expired'}
                          </span>
                          {isActive && (
                            <button
                              type="button"
                              onClick={() => handleRevokeBreakGlass(g.id)}
                              className="px-2.5 py-1 border border-rose-300 text-rose-700 rounded font-semibold cursor-pointer"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL: REGISTER PATIENT */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Register Centre Patient</h3>
              <button type="button" onClick={() => setShowRegisterModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleRegisterPatient} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Full Name *</label>
                  <input
                    required
                    value={patientForm.full_name}
                    onChange={(e) => setPatientForm({ ...patientForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Phone Number *</label>
                  <input
                    required
                    value={patientForm.phone}
                    onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                    placeholder="+254 712 000 000"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    value={patientForm.email}
                    onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Gender</label>
                  <select
                    value={patientForm.gender}
                    onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assign Department</label>
                  <select
                    value={patientForm.department_id}
                    onChange={(e) => setPatientForm({ ...patientForm, department_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">General Intake</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assign Practitioner</label>
                  <select
                    value={patientForm.assigned_practitioner_id}
                    onChange={(e) =>
                      setPatientForm({ ...patientForm, assigned_practitioner_id: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Assign Later</option>
                    {professionals.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.category_name})
                      </option>
                    ))}
                  </select>
                </div>
                {corporateClients.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Corporate Client Scheme (Optional)</label>
                    <select
                      value={patientForm.corporate_client_id}
                      onChange={(e) =>
                        setPatientForm({ ...patientForm, corporate_client_id: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">Private / Self-Pay</option>
                      {corporateClients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.organization_name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowRegisterModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Register Patient
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INTAKE TRIAGE VITALS */}
      {triageTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Intake Vitals · {triageTarget.full_name}</h3>
              <button type="button" onClick={() => setTriageTarget(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleSaveTriage} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Systolic BP (mmHg)</label>
                  <input
                    type="number"
                    value={triageForm.systolic_bp}
                    onChange={(e) => setTriageForm({ ...triageForm, systolic_bp: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Diastolic BP (mmHg)</label>
                  <input
                    type="number"
                    value={triageForm.diastolic_bp}
                    onChange={(e) => setTriageForm({ ...triageForm, diastolic_bp: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Pulse (BPM)</label>
                  <input
                    type="number"
                    value={triageForm.pulse_bpm}
                    onChange={(e) => setTriageForm({ ...triageForm, pulse_bpm: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Temp (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={triageForm.temperature_c}
                    onChange={(e) => setTriageForm({ ...triageForm, temperature_c: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={triageForm.weight_kg}
                    onChange={(e) => setTriageForm({ ...triageForm, weight_kg: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Triage Priority</label>
                  <select
                    value={triageForm.triage_priority}
                    onChange={(e) =>
                      setTriageForm({ ...triageForm, triage_priority: e.target.value as any })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="routine">Routine</option>
                    <option value="priority">Priority</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Intake Triage Note</label>
                <textarea
                  rows={2}
                  value={triageForm.triage_notes}
                  onChange={(e) => setTriageForm({ ...triageForm, triage_notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setTriageTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Save Vitals
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: NEW CLINICAL ENCOUNTER */}
      {showEncounterModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-3 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Record Confidential Clinical Encounter</h3>
              <button
                type="button"
                onClick={() => {
                  setShowEncounterModal(false);
                  setEncounterAudioMeta(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            {(() => {
              const selectedPt = patients.find((p) => p.id === encounterForm.patient_id);
              return (
                <ConsultationAudioScribePanel
                  consultationType="medical"
                  facilityId={facilityId}
                  patientId={encounterForm.patient_id || undefined}
                  patientName={selectedPt?.full_name}
                  patientPhone={selectedPt?.phone}
                  allowDirectSave={false}
                  applyButtonLabel="Apply Reviewed Notes to Encounter Form"
                  onApplyToForm={(draft: ReviewedConsultationDraft) => {
                    setEncounterForm((prev) => ({
                      ...prev,
                      chief_complaint: draft.chiefComplaint || draft.subjectOrTheme || prev.chief_complaint,
                      diagnosis_summary: draft.diagnosisOrFormulation || prev.diagnosis_summary,
                      clinical_findings: draft.patientFriendlySummary || prev.clinical_findings,
                      confidential_clinical_notes: draft.summaryNotes || prev.confidential_clinical_notes,
                      treatment_plan: draft.treatmentOrActionPlan || prev.treatment_plan,
                    }));
                    setEncounterAudioMeta({
                      audio_transcript: draft.transcript,
                      ai_generated_summary: draft.aiGeneratedSummary,
                      ai_transcription_model: draft.aiTranscriptionModel,
                      ai_summary_model: draft.aiSummaryModel,
                      consultant_reviewed_at: draft.consultantReviewedAt,
                      consultant_edited: draft.consultantEdited,
                    });
                  }}
                />
              );
            })()}
            <form onSubmit={handleCreateEncounter} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={encounterForm.patient_id}
                  onChange={(e) => setEncounterForm({ ...encounterForm, patient_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Patient --</option>
                  {patients.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.full_name} ({pt.patient_number})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Chief Complaint *</label>
                  <input
                    required
                    value={encounterForm.chief_complaint}
                    onChange={(e) => setEncounterForm({ ...encounterForm, chief_complaint: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ICD-10 Code</label>
                  <input
                    value={encounterForm.icd10_code}
                    onChange={(e) => setEncounterForm({ ...encounterForm, icd10_code: e.target.value })}
                    placeholder="e.g. J06.9"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Diagnosis Summary *</label>
                <input
                  required
                  value={encounterForm.diagnosis_summary}
                  onChange={(e) => setEncounterForm({ ...encounterForm, diagnosis_summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Confidential Clinical Notes *</label>
                <textarea
                  required
                  rows={2}
                  value={encounterForm.confidential_clinical_notes}
                  onChange={(e) =>
                    setEncounterForm({ ...encounterForm, confidential_clinical_notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Treatment Plan *</label>
                <textarea
                  required
                  rows={2}
                  value={encounterForm.treatment_plan}
                  onChange={(e) => setEncounterForm({ ...encounterForm, treatment_plan: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEncounterModal(false);
                    setEncounterAudioMeta(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Save Encounter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ISSUE PRESCRIPTION */}
      {showRxModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Issue Clinical Prescription</h3>
              <button type="button" onClick={() => setShowRxModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleCreateRx} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={rxForm.patient_id}
                  onChange={(e) => setRxForm({ ...rxForm, patient_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Patient --</option>
                  {patients.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Drug Name *</label>
                  <input
                    required
                    value={rxForm.drug_name}
                    onChange={(e) => setRxForm({ ...rxForm, drug_name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Strength *</label>
                  <input
                    required
                    value={rxForm.strength}
                    onChange={(e) => setRxForm({ ...rxForm, strength: e.target.value })}
                    placeholder="500mg"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Dosage *</label>
                  <input
                    required
                    value={rxForm.dosage}
                    onChange={(e) => setRxForm({ ...rxForm, dosage: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Days *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={rxForm.duration_days}
                    onChange={(e) => setRxForm({ ...rxForm, duration_days: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Clinical Indication</label>
                <input
                  value={rxForm.clinical_indication}
                  onChange={(e) => setRxForm({ ...rxForm, clinical_indication: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRxModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Issue Prescription
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ORDER LAB REQUEST */}
      {showLabModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Order Laboratory Test</h3>
              <button type="button" onClick={() => setShowLabModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleCreateLab} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={labForm.patient_id}
                  onChange={(e) => setLabForm({ ...labForm, patient_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Patient --</option>
                  {patients.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Test Panel *</label>
                <input
                  required
                  value={labForm.test_panel}
                  onChange={(e) => setLabForm({ ...labForm, test_panel: e.target.value })}
                  placeholder="e.g. Full Haemogram & CRP"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Urgency</label>
                  <select
                    value={labForm.urgency}
                    onChange={(e) => setLabForm({ ...labForm, urgency: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="routine">Routine</option>
                    <option value="urgent">Urgent</option>
                    <option value="stat">STAT</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Specimen</label>
                  <input
                    value={labForm.specimen_type}
                    onChange={(e) => setLabForm({ ...labForm, specimen_type: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowLabModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Submit Lab Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COUNSELLING RECORD */}
      {showCounsellingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-3 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Confidential Therapy Note</h3>
              <button
                type="button"
                onClick={() => {
                  setShowCounsellingModal(false);
                  setCounsellingAudioMeta(null);
                }}
                className="text-slate-500 cursor-pointer"
              >
                Close
              </button>
            </div>
            {(() => {
              const selectedPt = patients.find((p) => p.id === counsellingForm.patient_id);
              return (
                <ConsultationAudioScribePanel
                  consultationType="counselling"
                  facilityId={facilityId}
                  patientId={counsellingForm.patient_id || undefined}
                  patientName={selectedPt?.full_name}
                  patientPhone={selectedPt?.phone}
                  modality={counsellingForm.modality}
                  allowDirectSave={false}
                  applyButtonLabel="Apply Reviewed Notes to Therapy Form"
                  onApplyToForm={(draft: ReviewedConsultationDraft) => {
                    const therapyBody = [
                      draft.diagnosisOrFormulation ? `Formulation: ${draft.diagnosisOrFormulation}` : '',
                      draft.summaryNotes,
                      draft.treatmentOrActionPlan ? `Plan & Interventions: ${draft.treatmentOrActionPlan}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    setCounsellingForm((prev) => ({
                      ...prev,
                      session_theme: draft.subjectOrTheme || prev.session_theme,
                      confidential_therapy_notes: therapyBody || prev.confidential_therapy_notes,
                      risk_assessment_level: draft.riskLevel || prev.risk_assessment_level,
                    }));
                    setCounsellingAudioMeta({
                      audio_transcript: draft.transcript,
                      ai_generated_summary: draft.aiGeneratedSummary,
                      ai_transcription_model: draft.aiTranscriptionModel,
                      ai_summary_model: draft.aiSummaryModel,
                      consultant_reviewed_at: draft.consultantReviewedAt,
                      consultant_edited: draft.consultantEdited,
                      share_with_care_team: draft.shareWithCareTeam,
                    });
                  }}
                />
              );
            })()}
            <form onSubmit={handleCreateCounselling} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Patient *</label>
                <select
                  required
                  value={counsellingForm.patient_id}
                  onChange={(e) => setCounsellingForm({ ...counsellingForm, patient_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Patient --</option>
                  {patients.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Modality</label>
                  <select
                    value={counsellingForm.modality}
                    onChange={(e) => setCounsellingForm({ ...counsellingForm, modality: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="individual_therapy">Individual Therapy</option>
                    <option value="couples_therapy">Couples Therapy</option>
                    <option value="group_wellness">Group Wellness</option>
                    <option value="psychological_assessment">Psychological Assessment</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Risk Level</label>
                  <select
                    value={counsellingForm.risk_assessment_level}
                    onChange={(e) =>
                      setCounsellingForm({ ...counsellingForm, risk_assessment_level: e.target.value as any })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Session Theme *</label>
                <input
                  required
                  value={counsellingForm.session_theme}
                  onChange={(e) => setCounsellingForm({ ...counsellingForm, session_theme: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Confidential Therapy Notes *</label>
                <textarea
                  required
                  rows={3}
                  value={counsellingForm.confidential_therapy_notes}
                  onChange={(e) =>
                    setCounsellingForm({ ...counsellingForm, confidential_therapy_notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCounsellingModal(false);
                    setCounsellingAudioMeta(null);
                  }}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  Save Therapy Note
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EMERGENCY BREAK-GLASS */}
      {showBreakGlassModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900">Emergency Break-Glass Clinical Override</h3>
              </div>
              <button type="button" onClick={() => setShowBreakGlassModal(false)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950">
              All Break-Glass events are immutably hash-logged with IP/timestamp and immediately alert the Clinical Director and Facility Owner.
            </div>
            <form onSubmit={handleRequestBreakGlass} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Target Patient *</label>
                <select
                  required
                  value={bgForm.patient_id}
                  onChange={(e) => setBgForm({ ...bgForm, patient_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Select Patient --</option>
                  {patients.map((pt) => (
                    <option key={pt.id} value={pt.id}>
                      {pt.full_name} ({pt.patient_number})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Emergency Clinical Justification (min 10 chars) *</label>
                <textarea
                  required
                  minLength={10}
                  rows={2}
                  value={bgForm.reason}
                  onChange={(e) => setBgForm({ ...bgForm, reason: e.target.value })}
                  placeholder="Describe emergency clinical need requiring immediate access..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Time-Limited Duration (5–120 minutes)</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={bgForm.duration_minutes}
                  onChange={(e) => setBgForm({ ...bgForm, duration_minutes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBreakGlassModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg font-semibold cursor-pointer">
                  Grant Audited Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: APPEND DATED CLINICAL ADDENDUM (MODULE 9) */}
      {addendumRecordTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Append Dated Clinical Addendum · {addendumRecordTarget.patient_name}
                </h3>
                <p className="text-slate-500">
                  Original signed record remains permanently locked. Amendments are appended chronologically.
                </p>
              </div>
              <button type="button" onClick={() => setAddendumRecordTarget(null)} className="text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!addendumRecordTarget) return;
                setAddendumSubmitting(true);
                setErrorMsg(null);
                try {
                  await api.appendClinicalRecordAddendum(facilityId, addendumRecordTarget.id, {
                    reason_for_correction: addendumForm.reason_for_correction.trim(),
                    addendum_text: addendumForm.addendum_text.trim(),
                    diagnosis_update: addendumForm.diagnosis_update.trim() || undefined,
                    treatment_plan_update: addendumForm.treatment_plan_update.trim() || undefined,
                  });
                  setAddendumRecordTarget(null);
                  notify('Dated clinical addendum permanently appended.');
                  loadWorkspace();
                } catch (err: any) {
                  setErrorMsg(err?.message || 'Failed to append clinical addendum.');
                } finally {
                  setAddendumSubmitting(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Reason for Correction / Amendment *</label>
                <input
                  required
                  minLength={5}
                  value={addendumForm.reason_for_correction}
                  onChange={(e) => setAddendumForm({ ...addendumForm, reason_for_correction: e.target.value })}
                  placeholder="e.g. Updated lab culture sensitivity received..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Addendum Note *</label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={addendumForm.addendum_text}
                  onChange={(e) => setAddendumForm({ ...addendumForm, addendum_text: e.target.value })}
                  placeholder="Enter timestamped addendum findings..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Diagnosis Clarification (Optional)</label>
                  <input
                    value={addendumForm.diagnosis_update}
                    onChange={(e) => setAddendumForm({ ...addendumForm, diagnosis_update: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Treatment Plan Clarification (Optional)</label>
                  <input
                    value={addendumForm.treatment_plan_update}
                    onChange={(e) => setAddendumForm({ ...addendumForm, treatment_plan_update: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddendumRecordTarget(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addendumSubmitting}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer disabled:opacity-50"
                >
                  Append Signed Addendum
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CROSS-PROFESSIONAL SHARED CLIENT HISTORY */}
      {sharedHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Cross-Professional Consultation History · {sharedHistoryModal.patientName}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Consultant-reviewed doctor, counselling, and pharmacy clinical notes accessible across authorized care professionals.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSharedHistoryModal(null)}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
            {sharedHistoryModal.loading ? (
              <div className="py-10 text-center text-slate-500">Loading shared consultation history...</div>
            ) : sharedHistoryModal.error ? (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
                {sharedHistoryModal.error}
              </div>
            ) : (
              <SharedClientHistoryList records={sharedHistoryModal.records} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
