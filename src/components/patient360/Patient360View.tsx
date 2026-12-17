import React, { useState } from 'react';
import {
  User,
  HeartPulse,
  Activity,
  AlertTriangle,
  Pill,
  Clock,
  MessageSquare,
  ShieldCheck,
  FileText,
  Calendar,
  PhoneCall,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  Send,
  Plus,
  RefreshCw,
  FolderOpen,
  History,
  Lock,
  ExternalLink,
  Sliders,
  Sparkles,
  HeartHandshake,
  Shield,
  Truck,
  Edit3,
  UserCheck,
  Users,
  Stethoscope,
} from 'lucide-react';
import {
  PatientRecord,
  VitalSign,
  Prescription,
  DispensingRecord,
  RenewalAlert,
  CommunicationEvent,
  AuditLog,
  UserSession,
  PatientCommunicationPreferences,
} from '../../types';
import { api } from '../../services/api';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  getInputErrorClass,
  FormFieldError,
  FormBannerError,
  FormSubmitButton,
} from '../common/FormError';
import { PatientCallManagerModal } from '../telephony/PatientCallManagerModal';
import { UpgradePromptModal } from '../subscription/UpgradePromptModal';
import { PatientFormModal } from '../patient/PatientFormModal';
import { PatientAssignmentModal } from '../patient/PatientAssignmentModal';
import {
  ConsultationAudioScribePanel,
  ReviewedConsultationDraft,
} from '../clinical/ConsultationAudioScribePanel';
import { SharedClientHistoryList } from '../clinical/SharedClientHistoryList';

interface Patient360ViewProps {
  patient: PatientRecord;
  currentUser: UserSession;
  vitals: VitalSign[];
  prescriptions: Prescription[];
  dispensingRecords: DispensingRecord[];
  renewalAlerts: RenewalAlert[];
  communications: CommunicationEvent[];
  auditLogs: AuditLog[];
  onRefresh: () => void;
  onOpenDispenseModal?: (rx: Prescription) => void;
  onOpenSafetyModal?: (rx: Prescription) => void;
  onRecordVital?: () => void;
}

export const Patient360View: React.FC<Patient360ViewProps> = ({
  patient,
  currentUser,
  vitals,
  prescriptions,
  dispensingRecords,
  renewalAlerts,
  communications,
  auditLogs,
  onRefresh,
  onOpenDispenseModal,
  onOpenSafetyModal,
  onRecordVital,
}) => {
  const [activeTab, setActiveTab] = useState<
    'overview' | 'clinical' | 'medications' | 'chronic_care' | 'communications' | 'wellness' | 'documents' | 'audit'
  >('overview');

  const [newNoteSubject, setNewNoteSubject] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [newNotePlan, setNewNotePlan] = useState('');
  const [newNoteType, setNewNoteType] = useState<'mtm_review' | 'consultation' | 'adherence_counseling' | 'interaction_check' | 'follow_up'>('mtm_review');
  const [newNoteAudioMeta, setNewNoteAudioMeta] = useState<{
    audio_transcript?: string;
    ai_generated_summary?: string;
    ai_transcription_model?: string;
    ai_summary_model?: string;
    consultant_reviewed_at?: string;
    consultant_edited?: boolean;
    share_with_care_team?: boolean;
    consultation_discipline?: 'medical' | 'counselling';
  } | null>(null);
  const [showAddNoteModal, setShowAddNoteModal] = useState(false);

  // Follow-up scheduling
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('2026-10-15');
  const [followUpTitle, setFollowUpTitle] = useState('Routine 30-Day Refill & BP Review');
  const [followUpReason, setFollowUpReason] = useState('Monitor antihypertensive compliance and fasting sugar trends');

  // Rx verification / completion modal
  const [rxActionModal, setRxActionModal] = useState<{ rx: Prescription; mode: 'verify' | 'complete' } | null>(null);
  const [rxActionNote, setRxActionNote] = useState('');
  const [busyRxId, setBusyRxId] = useState<string | null>(null);
  const [busyRenewalId, setBusyRenewalId] = useState<string | null>(null);

  const soapFormHook = useCreateForm<'subject' | 'content'>();
  const followUpFormHook = useCreateForm<'followUpDate' | 'followUpTitle'>();
  const rxActionFormHook = useCreateForm<'note'>();
  const commPrefsFormHook = useCreateForm<never>();

  // Patient Communication Preferences State (Rule 20 & 24)
  const [commPrefs, setCommPrefs] = useState<PatientCommunicationPreferences>({
    patient_id: patient.id,
    sms_enabled: true,
    whatsapp_enabled: true,
    email_enabled: false,
    medication_reminders_enabled: true,
    refill_reminders_enabled: true,
    appointment_reminders_enabled: true,
    health_education_enabled: true,
    marketing_enabled: false,
    preferred_language: 'sw',
    preferred_reminder_time: 'morning',
    phone_verified: true,
    whatsapp_verified: true,
    consent_timestamp: '2026-09-01T10:00:00Z',
    consent_source: 'pharmacist_intake',
    opt_out_status: false,
  });
  const [showPrefsEditor, setShowPrefsEditor] = useState(false);
  const [showVoiceUpgradeModal, setShowVoiceUpgradeModal] = useState(false);
  const [showEditPatientModal, setShowEditPatientModal] = useState(false);
  const [showCareTeamAssignModal, setShowCareTeamAssignModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);

  const handleSaveCommPrefs = async (newPrefs: PatientCommunicationPreferences) => {
    await commPrefsFormHook.runSubmit(
      async () => {
        await api.updatePatientCommunicationPreferences(patient.id, newPrefs);
        setCommPrefs(newPrefs);
        emitAppToast('Patient communication consent & channel preferences updated.', 'success');
      },
      {
        fallbackMessage: 'Could not update communication preferences. Please try again.',
      }
    );
  };

  // RP Digital Telephony Call Patient
  const handleInitiateCall = () => {
    setShowCallModal(true);
  };

  const handleAddClinicalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !soapFormHook.validateFields([
        { field: 'subject', value: newNoteSubject, required: true },
        { field: 'content', value: newNoteContent, required: true },
      ])
    )
      return;

    await soapFormHook.runSubmit(
      async () => {
        await api.addClinicalNote(patient.id, {
          subject: newNoteSubject.trim(),
          content: newNoteContent.trim(),
          plan: newNotePlan.trim() || undefined,
          note_type: newNoteType,
          ...(newNoteAudioMeta || {}),
        });
        setNewNoteSubject('');
        setNewNoteContent('');
        setNewNotePlan('');
        setNewNoteAudioMeta(null);
        setShowAddNoteModal(false);
        soapFormHook.resetFormState();
        onRefresh();
        emitAppToast('Clinical consultation note saved to patient record.', 'success');
      },
      {
        fallbackMessage: 'Could not save clinical note. Please try again.',
      }
    );
  };

  const handleAddFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !followUpFormHook.validateFields([
        { field: 'followUpDate', value: followUpDate, required: true },
        { field: 'followUpTitle', value: followUpTitle, required: true },
      ])
    )
      return;

    await followUpFormHook.runSubmit(
      async () => {
        await api.addFollowUp(patient.id, {
          scheduled_date: followUpDate,
          title: followUpTitle.trim(),
          reason: followUpReason.trim(),
        });
        setShowFollowUpModal(false);
        followUpFormHook.resetFormState();
        onRefresh();
        emitAppToast('Follow-up scheduled in chronic care queue.', 'success');
      },
      {
        fallbackMessage: 'Could not schedule follow-up. Please try again.',
      }
    );
  };

  const handleSubmitRxAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxActionModal) return;

    if (!rxActionFormHook.validateFields([{ field: 'note', value: rxActionNote, required: true }])) return;

    await rxActionFormHook.runSubmit(
      async () => {
        if (rxActionModal.mode === 'verify') {
          await api.verifyPrescription(rxActionModal.rx.id, rxActionNote.trim());
          emitAppToast('Prescription verified clinically.', 'success');
        } else {
          await api.completePrescription(rxActionModal.rx.id, rxActionNote.trim());
          emitAppToast('Prescription lifecycle completed and archived.', 'success');
        }
        setRxActionModal(null);
        setRxActionNote('');
        rxActionFormHook.resetFormState();
        onRefresh();
      },
      {
        fallbackMessage: 'Could not update prescription status. Please try again.',
      }
    );
  };

  const patientAuditEvents = auditLogs.filter(
    (l) => l.details.includes(patient.id) || l.details.includes(patient.name) || l.details.includes(patient.patient_number)
  );

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Patient 360 Header Banner */}
      <div className="bg-slate-900 text-white p-4 sm:p-5 lg:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-emerald-600/30 border-2 border-emerald-400 text-emerald-300 flex items-center justify-center font-bold text-lg sm:text-xl shrink-0 shadow-inner">
              {patient.name[0]}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate max-w-full sm:max-w-none">
                  {patient.name}
                </h1>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-slate-700 shrink-0">
                  {patient.patient_number}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-medium border border-emerald-500/30 shrink-0">
                  {patient.adherence_rate}% PDC Adherence
                </span>
              </div>
              <div className="text-xs text-slate-300 mt-1.5 flex flex-wrap gap-x-3 sm:gap-x-4 gap-y-1">
                <span>
                  <strong className="text-slate-400">DOB:</strong> {patient.dob} ({patient.gender})
                </span>
                <span>
                  <strong className="text-slate-400">Phone:</strong>{' '}
                  <a href={`tel:${patient.phone}`} className="font-mono text-emerald-300 hover:underline">
                    {patient.phone}
                  </a>
                </span>
                <span>
                  <strong className="text-slate-400">County:</strong> Nairobi
                </span>
                <span>
                  <strong className="text-slate-400">Assigned Clinician:</strong>{' '}
                  <span className="text-emerald-300 font-medium">{patient.assigned_pharmacist_name || 'Unassigned'}</span>
                </span>
                <span>
                  <strong className="text-slate-400">Assigned Assistant:</strong>{' '}
                  <span className="text-cyan-300 font-medium">{patient.assigned_assistant_name || 'None assigned'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
            <button
              onClick={() => setShowCareTeamAssignModal(true)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors cursor-pointer shadow-xs min-h-[44px] text-center touch-manipulation"
              title={
                currentUser.role === 'admin' || currentUser.role === 'superadmin'
                  ? 'Assign or reassign clinician and assistant'
                  : 'Assign or reassign operational assistant'
              }
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {currentUser.role === 'admin' || currentUser.role === 'superadmin'
                  ? 'Assign Care Team'
                  : 'Assign Assistant'}
              </span>
            </button>
            <button
              onClick={() => setShowEditPatientModal(true)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer border border-slate-700 min-h-[44px] text-center touch-manipulation"
              title="Edit patient demographics, chronic conditions and allergies"
            >
              <Edit3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Edit Patient</span>
            </button>
            <button
              onClick={handleInitiateCall}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors cursor-pointer shadow-xs min-h-[44px] text-center touch-manipulation"
            >
              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
              <span>Click-to-Call (RP Digital)</span>
            </button>
            {onRecordVital && (
              <button
                onClick={onRecordVital}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer border border-slate-700 min-h-[44px] text-center touch-manipulation"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Record Vitals</span>
              </button>
            )}
            <button
              onClick={() => setShowAddNoteModal(true)}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer border border-slate-700 min-h-[44px] text-center touch-manipulation ${
                !onRecordVital ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Add SOAP Note</span>
            </button>
          </div>
        </div>

        {/* Quick Alert Bar: Allergies & Emergency Contact */}
        <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 font-medium shrink-0">Documented Allergies:</span>
            <div className="flex flex-wrap gap-1">
              {patient.allergies.length > 0 ? (
                patient.allergies.map((a, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40"
                  >
                    {a}
                  </span>
                ))
              ) : (
                <span className="text-slate-400">NKDA (No known drug allergies)</span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <span className="text-slate-400 font-medium shrink-0">Emergency Contact:</span>
            <span className="text-slate-200 break-words">
              {patient.emergency_contact.name} ({patient.emergency_contact.relationship}):{' '}
              <a href={`tel:${patient.emergency_contact.phone}`} className="font-mono text-emerald-300 hover:underline">
                {patient.emergency_contact.phone}
              </a>
            </span>
          </div>
        </div>
      </div>

      {/* Patient 360 Tabs Navigation */}
      <div className="border-b border-slate-200 bg-slate-50 px-2 sm:px-6">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar scroll-smooth py-2 text-xs touch-pan-x">
          {[
            { id: 'overview', label: 'Patient 360 Overview', icon: User },
            { id: 'clinical', label: 'Clinical & Vitals', icon: HeartPulse },
            { id: 'medications', label: 'Medications & Rx', icon: Pill },
            { id: 'chronic_care', label: 'Chronic Care Engine', icon: Clock },
            { id: 'communications', label: 'CRM & Comms', icon: MessageSquare },
            { id: 'wellness', label: 'Wellness & Goals', icon: Activity },
            { id: 'documents', label: 'Documents', icon: FolderOpen },
            { id: 'audit', label: 'Granular Audit Trail', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer shrink-0 min-h-[44px] touch-manipulation ${
                  isCurrent
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      <div className="p-4 sm:p-5 lg:p-6 space-y-6">
        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {/* Demographics Card */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <User className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Demographics & Profile</h3>
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">Full Legal Name</span>
                    <span className="font-semibold text-slate-900">{patient.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-400 block">Date of Birth</span>
                      <span className="text-slate-800">{patient.dob}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Gender</span>
                      <span className="text-slate-800">{patient.gender}</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Residential Address</span>
                    <span className="text-slate-800">{patient.address}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Primary Email</span>
                    <span className="text-slate-800 font-mono">{patient.email}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Sponsor / Insurance Provider</span>
                    <span className="text-slate-800 font-medium">AAR Health Care / Employer Co-Pay</span>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 block font-medium">Care Team Oversight</span>
                      <button
                        onClick={() => setShowCareTeamAssignModal(true)}
                        className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer flex items-center gap-1"
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>Reassign</span>
                      </button>
                    </div>
                    <div className="p-2 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Stethoscope className="w-3 h-3 text-emerald-600" />
                          <span>Clinician:</span>
                        </span>
                        <span className="font-semibold text-slate-800">
                          {patient.assigned_pharmacist_name || 'Unassigned'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Users className="w-3 h-3 text-cyan-600" />
                          <span>Assistant:</span>
                        </span>
                        <span className="font-semibold text-slate-800">
                          {patient.assigned_assistant_name || 'Unassigned'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Active Conditions & Allergies */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <HeartPulse className="w-4 h-4 text-rose-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Clinical Profile Summary</h3>
                </div>
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-slate-400 block mb-1">Diagnosed Chronic Conditions</span>
                    <div className="space-y-1.5">
                      {patient.chronic_conditions.map((c) => (
                        <div key={c.id} className="p-2 bg-slate-50 rounded border border-slate-200 flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-slate-900 block">{c.condition_name}</span>
                            <span className="text-[10px] text-slate-500 font-mono">ICD-10: {c.icd_code}</span>
                          </div>
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                            {c.status.replace('_', ' ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-400 block mb-1">Medication Allergies (Reaction Graded)</span>
                    <div className="space-y-1">
                      {patient.medication_allergies && patient.medication_allergies.length > 0 ? (
                        patient.medication_allergies.map((m) => (
                          <div key={m.id} className="p-2 bg-rose-50 text-rose-900 rounded border border-rose-200 text-[11px]">
                            <strong>{m.medication_name}:</strong> {m.reaction} ({m.severity})
                          </div>
                        ))
                      ) : (
                        <div className="text-slate-500 text-xs">No severe medication allergies recorded.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Chronic Care Plan Summary */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Chronic Care Plan & Goals</h3>
                </div>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400 block">Active Plan</span>
                    <span className="font-semibold text-slate-900">
                      {patient.care_plan?.title || 'Integrated Chronic Care Protocol'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Primary Target</span>
                    <span className="text-slate-700 bg-emerald-50 text-emerald-900 p-2 rounded block font-medium mt-1">
                      {patient.care_plan?.primary_goal || 'Blood Pressure < 130/80 mmHg; Fasting Glucose 90-125 mg/dL'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div>
                      <span className="text-slate-400 block">Review Cycle</span>
                      <span className="font-semibold text-slate-900">Every 30 Days</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Next Refill Due</span>
                      <span className="font-semibold font-mono text-emerald-700">2026-10-01</span>
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('chronic_care')}
                    className="w-full text-center py-1.5 text-xs text-emerald-700 font-semibold bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer mt-2"
                  >
                    Open Chronic Care Engine ➔
                  </button>
                </div>
              </div>
            </div>

            {/* Patient Care & Coverage Circle (Sponsor ├── Payer └── Caregiver) */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                    Patient Coverage &amp; Care Circle (Triad Architecture)
                  </h3>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Kenya DPA 2019 Segregated
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {/* 1. Sponsor */}
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-950 flex items-center gap-1">
                      <span>├── 💼</span> Sponsor (Paying for Care)
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-100 text-amber-900">
                      {patient.sponsor_id ? 'Active Sponsor' : 'Self-Pay / Direct'}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {patient.sponsor_id ? 'Corporate Health Benefit' : 'Patient Self-Financed'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {patient.sponsor_id ? 'Direct Co-Pay Billing Active' : 'No third-party corporate sponsor assigned'}
                  </div>
                  <div className="text-[10px] text-rose-700 font-semibold flex items-center gap-1 pt-1 bg-rose-50 p-1.5 rounded border border-rose-100">
                    <Lock className="w-3 h-3 text-rose-600 shrink-0" />
                    <span>Clinical Access BLOCKED: Receives billing invoices only per DPA Section 29.</span>
                  </div>
                </div>

                {/* 2. Payer */}
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-blue-950 flex items-center gap-1">
                      <span>├── 🏛️</span> Payer (Underwriter / Scheme)
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-100 text-blue-900">
                      Standard Scheme
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    National Health Scheme / Copay
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    ID: {patient.patient_number} · Copay Tracked
                  </div>
                  <div className="text-[10px] text-blue-700 font-semibold flex items-center gap-1 pt-1 bg-blue-50 p-1.5 rounded border border-blue-100">
                    <Shield className="w-3 h-3 text-blue-600 shrink-0" />
                    <span>Pre-authorization claims clearance for chronic formulary.</span>
                  </div>
                </div>

                {/* 3. Caregiver */}
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950 flex items-center gap-1">
                      <span>└── 🩺</span> Caregiver (Daily Care Partner)
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-900">
                      {patient.emergency_contact?.relationship || 'Primary Contact'}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {patient.emergency_contact?.name || 'No caregiver registered'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Phone: <span className="font-mono text-slate-800">{patient.emergency_contact?.phone || 'Not recorded'}</span>
                  </div>
                  <div className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 pt-1 bg-emerald-50 p-1.5 rounded border border-emerald-100">
                    <Truck className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>Authorized to receive medication and adherence reminders.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Vitals & Current Medications Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Telemetry Snapshot */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">Recent Vitals Telemetry</h3>
                  </div>
                  <button onClick={() => setActiveTab('clinical')} className="text-xs text-emerald-700 font-semibold">
                    View Full Telemetry
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 font-medium">
                      <tr>
                        <th className="px-2.5 py-1.5">Date</th>
                        <th className="px-2.5 py-1.5">Blood Pressure</th>
                        <th className="px-2.5 py-1.5">Glucose</th>
                        <th className="px-2.5 py-1.5">Pulse</th>
                        <th className="px-2.5 py-1.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {vitals.slice(0, 4).map((v) => (
                        <tr key={v.id}>
                          <td className="px-2.5 py-2 text-slate-500 text-[11px]">
                            {new Date(v.recorded_at).toLocaleDateString()}
                          </td>
                          <td className="px-2.5 py-2 font-semibold text-slate-900">
                            {v.systolic_bp && v.diastolic_bp ? `${v.systolic_bp}/${v.diastolic_bp} mmHg` : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">
                            {v.blood_glucose_mg_dl ? `${v.blood_glucose_mg_dl} mg/dL` : '—'}
                          </td>
                          <td className="px-2.5 py-2 text-slate-700">{v.pulse_bpm ? `${v.pulse_bpm} bpm` : '—'}</td>
                          <td className="px-2.5 py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                v.status === 'normal'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {v.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Active Prescriptions Snapshot */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-slate-700" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                      Active Medications & Prescriptions
                    </h3>
                  </div>
                  <button onClick={() => setActiveTab('medications')} className="text-xs text-emerald-700 font-semibold">
                    View Full Workflow
                  </button>
                </div>
                <div className="space-y-2">
                  {prescriptions.map((rx) => (
                    <div key={rx.id} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{rx.prescription_code}</span>
                          <span className="text-[10px] text-slate-500">by {rx.prescriber_name}</span>
                        </div>
                        <div className="text-[11px] text-slate-700 mt-0.5">
                          {rx.items.map((i) => `${i.medicine_name} (${i.dosage})`).join(', ')}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          rx.status === 'completed'
                            ? 'bg-slate-200 text-slate-800'
                            : rx.status === 'dispensed'
                            ? 'bg-blue-100 text-blue-800'
                            : rx.status === 'verified'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rx.status.replace('_', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CLINICAL & VITALS */}
        {activeTab === 'clinical' && (
          <div className="space-y-6">
            {/* Vitals Telemetry Header */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Longitudinal Clinical Telemetry & Vitals</h3>
                <p className="text-xs text-slate-500">Home monitoring telemetry & in-clinic vitals verification</p>
              </div>
              {onRecordVital && (
                <button
                  onClick={onRecordVital}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Clinical Vitals</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Source / Origin</th>
                    <th className="px-3 py-2.5">Blood Pressure</th>
                    <th className="px-3 py-2.5">Blood Glucose</th>
                    <th className="px-3 py-2.5">Pulse</th>
                    <th className="px-3 py-2.5">SpO2 Oxygen</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Clinical Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {vitals.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-slate-500 text-[11px]">
                        {new Date(v.recorded_at).toLocaleDateString()} {new Date(v.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="px-3 py-2 font-sans text-slate-700 capitalize">
                        {v.entered_by === 'patient' ? (
                          <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded text-[10px] font-medium border border-blue-200">
                            Patient Self-Log
                          </span>
                        ) : (
                          <span className="text-slate-800 text-[11px] font-medium">{v.entered_by}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900">
                        {v.systolic_bp && v.diastolic_bp ? `${v.systolic_bp}/${v.diastolic_bp} mmHg` : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-800">
                        {v.blood_glucose_mg_dl ? `${v.blood_glucose_mg_dl} mg/dL (${v.glucose_type})` : '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{v.pulse_bpm ? `${v.pulse_bpm} bpm` : '—'}</td>
                      <td className="px-3 py-2 text-slate-700">{v.spo2_percent ? `${v.spo2_percent}%` : '—'}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            v.status === 'normal'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-sans text-[11px] text-slate-600 max-w-[200px] truncate">
                        {v.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Clinical SOAP Notes */}
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Clinical Consultation Notes (SOAP)</h3>
                  <p className="text-xs text-slate-500">Documented pharmacist reviews, MTM interventions & physician correspondence</p>
                </div>
                <button
                  onClick={() => setShowAddNoteModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Consultation Note</span>
                </button>
              </div>

              <div className="space-y-3">
                {patient.clinical_notes && patient.clinical_notes.length > 0 ? (
                  patient.clinical_notes.map((note) => (
                    <div key={note.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 text-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{note.subject}</span>
                          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {note.note_type.replace('_', ' ')}
                          </span>
                          {note.consultant_reviewed_at && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" />
                              Reviewed{note.consultant_edited ? ' & Edited' : ''}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(note.created_at).toLocaleString()} by <strong>{note.author_name}</strong>
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed whitespace-pre-line">{note.content}</p>
                      {note.plan && (
                        <div className="mt-2 p-2 bg-emerald-50 rounded border border-emerald-200 text-emerald-900 text-[11px]">
                          <strong>Clinical Plan:</strong> {note.plan}
                        </div>
                      )}
                      {note.audio_transcript && (
                        <details className="mt-2 p-2.5 bg-slate-50 rounded border border-slate-200 text-[11px]">
                          <summary className="font-semibold text-slate-800 cursor-pointer">
                            View Consultation Audio Transcript
                          </summary>
                          <p className="mt-1.5 text-slate-700 whitespace-pre-line leading-relaxed">
                            {note.audio_transcript}
                          </p>
                        </details>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="p-6 text-center text-slate-400 border border-dashed rounded-lg text-xs">
                    No clinical consultation notes recorded yet.
                  </div>
                )}
              </div>
            </div>

            {/* Cross-Professional Consultation History */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Cross-Professional Consultation History &amp; Transcripts</h3>
                <p className="text-xs text-slate-500">
                  Consultant-reviewed doctor, counselling, and pharmacy consultation records shared across authorized care professionals.
                </p>
              </div>
              <SharedClientHistoryList
                records={(patient as any).shared_consultation_history || []}
                emptyMessage="No cross-professional consultation notes recorded for this client yet."
              />
            </div>
          </div>
        )}

        {/* TAB 3: MEDICATIONS & CONTROLLED WORKFLOW */}
        {activeTab === 'medications' && (
          <div className="space-y-6">
            {/* Controlled Workflow Banner */}
            <div className="p-4 rounded-xl bg-slate-900 text-white space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Controlled Prescription Lifecycle Engine
              </div>
              <div className="flex items-center justify-between text-xs overflow-x-auto pb-1 gap-2 touch-pan-x no-scrollbar min-w-full">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center font-bold text-[11px]">
                    1
                  </span>
                  <span className="font-semibold text-slate-300">Created</span>
                </div>
                <span className="text-slate-600">➔</span>
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-amber-900/60 text-amber-300 flex items-center justify-center font-bold text-[11px]">
                    2
                  </span>
                  <span className="font-semibold text-amber-300">Pending Verification</span>
                </div>
                <span className="text-slate-600">➔</span>
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-900/60 text-emerald-300 flex items-center justify-center font-bold text-[11px]">
                    3
                  </span>
                  <span className="font-semibold text-emerald-300">Verified</span>
                </div>
                <span className="text-slate-600">➔</span>
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-blue-900/60 text-blue-300 flex items-center justify-center font-bold text-[11px]">
                    4
                  </span>
                  <span className="font-semibold text-blue-300">Dispensed</span>
                </div>
                <span className="text-slate-600">➔</span>
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate-700 text-slate-200 flex items-center justify-center font-bold text-[11px]">
                    5
                  </span>
                  <span className="font-semibold text-slate-200">Completed</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Clinical safety gate: Assistants cannot clinically verify prescriptions without explicit delegated regulatory authorization.
              </p>
            </div>

            {/* Prescriptions List */}
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Prescription Orders & Lifecycle Management</h3>
              {prescriptions.map((rx) => (
                <div key={rx.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900">{rx.prescription_code}</span>
                      <span className="text-xs text-slate-500">by {rx.prescriber_name} ({rx.prescriber_reg_no})</span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded text-xs font-bold uppercase ${
                        rx.status === 'completed'
                          ? 'bg-slate-100 text-slate-800'
                          : rx.status === 'dispensed'
                          ? 'bg-blue-100 text-blue-800'
                          : rx.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {rx.status.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    {rx.items.map((item, i) => (
                      <div key={i} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-slate-900">{item.medicine_name}</div>
                          <div className="text-[11px] text-slate-500">
                            {item.dosage} · {item.frequency} · {item.duration_days} days · Instructions: {item.instructions}
                          </div>
                        </div>
                        <div className="font-mono font-bold text-slate-900 text-sm">
                          {item.quantity_prescribed} units
                        </div>
                      </div>
                    ))}
                  </div>

                  {rx.verification_notes && (
                    <div className="p-2.5 bg-emerald-50 rounded border border-emerald-200 text-xs text-emerald-900">
                      <strong>Clinical Sign-off:</strong> {rx.verification_notes} (Signed by {rx.verified_by_name} on{' '}
                      {rx.verified_at ? new Date(rx.verified_at).toLocaleDateString() : 'recent'})
                    </div>
                  )}

                  {/* Actions based on state */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    {rx.status === 'created' && (
                      <button
                        disabled={busyRxId === rx.id}
                        onClick={async () => {
                          if (busyRxId) return;
                          setBusyRxId(rx.id);
                          try {
                            await api.submitPrescriptionForVerification(rx.id);
                            onRefresh();
                            emitAppToast('Prescription submitted for Clinical Pharmacist verification.', 'success');
                          } catch (e: any) {
                            emitAppToast(sanitizeFriendlyErrorMessage(e?.message) || 'Could not submit prescription for verification.', 'error');
                          } finally {
                            setBusyRxId(null);
                          }
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {busyRxId === rx.id ? 'Submitting...' : 'Submit for Clinical Verification'}
                      </button>
                    )}
                    {rx.status === 'pending_verification' && (
                      <button
                        onClick={() => {
                          if (currentUser.role === 'assistant') {
                            emitAppToast('Regulatory restriction: Assistants cannot clinically verify prescriptions.', 'error');
                            return;
                          }
                          rxActionFormHook.resetFormState();
                          setRxActionNote('Dosage safety, organ function and interaction profile evaluated and approved.');
                          setRxActionModal({ rx, mode: 'verify' });
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                      >
                        Clinically Verify Prescription
                      </button>
                    )}
                    {rx.status === 'verified' && onOpenDispenseModal && (
                      <button
                        onClick={() => onOpenDispenseModal(rx)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        Proceed to Controlled Dispense
                      </button>
                    )}
                    {rx.status === 'dispensed' && (
                      <button
                        onClick={() => {
                          rxActionFormHook.resetFormState();
                          setRxActionNote('Medication dispensed and patient counselled on daily morning administration.');
                          setRxActionModal({ rx, mode: 'complete' });
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer"
                      >
                        Mark Completed & Counselled
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Dispensing History Table */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Dispensing History (Batch & FEFO Expiry Tracking)</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Dispensed Date</th>
                      <th className="px-3 py-2">Medication</th>
                      <th className="px-3 py-2">Batch Number</th>
                      <th className="px-3 py-2">Expiry Date</th>
                      <th className="px-3 py-2">Quantity</th>
                      <th className="px-3 py-2">Next Refill Due</th>
                      <th className="px-3 py-2">Dispensed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {dispensingRecords.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-slate-500">
                          {new Date(d.dispensing_date).toLocaleDateString()}
                        </td>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-900">
                          {d.medicine_name} {d.strength}
                        </td>
                        <td className="px-3 py-2 text-slate-700">{d.batch_number}</td>
                        <td className="px-3 py-2 text-slate-700">{d.expiry_date}</td>
                        <td className="px-3 py-2 font-bold text-slate-900">{d.quantity_dispensed} units</td>
                        <td className="px-3 py-2 text-emerald-700 font-semibold">{d.next_refill_date}</td>
                        <td className="px-3 py-2 font-sans text-slate-600">{d.dispensed_by_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CHRONIC CARE ENGINE */}
        {activeTab === 'chronic_care' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Chronic Care Engine & Care Cycle</h3>
                <p className="text-xs text-slate-500">Operating system for proactive chronic disease management</p>
              </div>
              <button
                onClick={() => setShowFollowUpModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule Next Follow-Up</span>
              </button>
            </div>

            {/* Care Plan Details */}
            <div className="p-5 rounded-xl border border-slate-200 bg-white space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{patient.care_plan?.title}</h4>
                  <p className="text-xs text-slate-500">Target Clinical Thresholds: {patient.care_plan?.primary_goal}</p>
                </div>
                <span className="px-2.5 py-1 rounded text-xs font-bold uppercase bg-emerald-100 text-emerald-800">
                  {patient.care_plan?.status}
                </span>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700">Prescribed Interventions:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {patient.care_plan?.interventions.map((item, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="text-slate-800">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Refill Alerts & Actions */}
            <div className="p-5 rounded-xl border border-slate-200 bg-white space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Refill Tracking & Predictive Adherence</h4>
              <div className="space-y-3">
                {renewalAlerts.map((rAlert) => (
                  <div key={rAlert.id} className="p-3.5 border border-slate-200 rounded-lg flex items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900 block">{rAlert.medicine_name}</span>
                      <span className="text-slate-500">
                        Next refill: <strong className="font-mono text-slate-800">{rAlert.next_refill_date}</strong> ({rAlert.days_remaining} days remaining)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={busyRenewalId === `${rAlert.id}-sms`}
                        onClick={async () => {
                          if (busyRenewalId) return;
                          setBusyRenewalId(`${rAlert.id}-sms`);
                          try {
                            await api.triggerRenewalAlert(rAlert.id, 'sms');
                            emitAppToast('Automated SMS dispatched via RP Digital.', 'success');
                            onRefresh();
                          } catch (e: any) {
                            emitAppToast(sanitizeFriendlyErrorMessage(e?.message) || 'Could not dispatch SMS alert.', 'error');
                          } finally {
                            setBusyRenewalId(null);
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-50"
                      >
                        {busyRenewalId === `${rAlert.id}-sms` ? 'Sending...' : 'Send SMS Alert'}
                      </button>
                      <button
                        disabled={busyRenewalId === `${rAlert.id}-whatsapp`}
                        onClick={async () => {
                          if (busyRenewalId) return;
                          setBusyRenewalId(`${rAlert.id}-whatsapp`);
                          try {
                            await api.triggerRenewalAlert(rAlert.id, 'whatsapp');
                            emitAppToast('Automated WhatsApp dispatched via RP Digital.', 'success');
                            onRefresh();
                          } catch (e: any) {
                            emitAppToast(sanitizeFriendlyErrorMessage(e?.message) || 'Could not dispatch WhatsApp alert.', 'error');
                          } finally {
                            setBusyRenewalId(null);
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md cursor-pointer font-medium disabled:opacity-50"
                      >
                        {busyRenewalId === `${rAlert.id}-whatsapp` ? 'Sending...' : 'Send WhatsApp'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: CRM & COMMUNICATIONS (Rule 20 & 24) */}
        {activeTab === 'communications' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Patient Communication Preferences & Outreach Ledger</h3>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${
                    commPrefs.opt_out_status ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {commPrefs.opt_out_status ? 'OPTED OUT' : 'CONSENTED'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Patient consent always overrides provider/bouquet configuration (Rule 20).
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowPrefsEditor(!showPrefsEditor)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>{showPrefsEditor ? 'Close Preferences' : 'Edit Consent & Preferences'}</span>
                </button>

                <button
                  onClick={handleInitiateCall}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call Patient</span>
                </button>
              </div>
            </div>

            {/* PREFERENCES EDITOR DRAWER (Rule 20) */}
            {showPrefsEditor && (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-4 text-xs animate-in fade-in duration-150">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Communication Channels & Clinical Notification Consent</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-600 font-medium">Opt Out of All Communications:</span>
                    <input
                      type="checkbox"
                      checked={commPrefs.opt_out_status}
                      onChange={(e) =>
                        setCommPrefs({
                          ...commPrefs,
                          opt_out_status: e.target.checked,
                          opt_out_timestamp: e.target.checked ? new Date().toISOString() : undefined,
                        })
                      }
                      className="w-4 h-4 text-red-600 rounded cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Channel Permissions */}
                  <div className="space-y-2 bg-white p-3 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-900 block text-[11px]">Authorized Channels</span>
                    <label className="flex items-center justify-between">
                      <span className="text-slate-700">SMS Notifications</span>
                      <input
                        type="checkbox"
                        checked={commPrefs.sms_enabled}
                        onChange={(e) => setCommPrefs({ ...commPrefs, sms_enabled: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between">
                      <span className="text-slate-700">WhatsApp Cloud</span>
                      <input
                        type="checkbox"
                        checked={commPrefs.whatsapp_enabled}
                        onChange={(e) => setCommPrefs({ ...commPrefs, whatsapp_enabled: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between">
                      <span className="text-slate-700">Email Alerts</span>
                      <input
                        type="checkbox"
                        checked={commPrefs.email_enabled}
                        onChange={(e) => setCommPrefs({ ...commPrefs, email_enabled: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Message Category Permissions */}
                  <div className="space-y-2 bg-white p-3 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-900 block text-[11px]">Message Categories</span>
                    <label className="flex items-center justify-between">
                      <span className="text-slate-700">Refill Reminders</span>
                      <input
                        type="checkbox"
                        checked={commPrefs.refill_reminders_enabled}
                        onChange={(e) => setCommPrefs({ ...commPrefs, refill_reminders_enabled: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between">
                      <span className="text-slate-700">Dose Adherence Prompts</span>
                      <input
                        type="checkbox"
                        checked={commPrefs.medication_reminders_enabled}
                        onChange={(e) => setCommPrefs({ ...commPrefs, medication_reminders_enabled: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between">
                      <span className="text-slate-700">Marketing & Promotions</span>
                      <input
                        type="checkbox"
                        checked={commPrefs.marketing_enabled}
                        onChange={(e) => setCommPrefs({ ...commPrefs, marketing_enabled: e.target.checked })}
                        className="w-4 h-4 text-emerald-600 rounded cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Language & Timing */}
                  <div className="space-y-2 bg-white p-3 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-900 block text-[11px]">Language & Preferred Time</span>
                    <div>
                      <label className="block text-slate-500 text-[10px] mb-0.5">Preferred Language</label>
                      <select
                        value={commPrefs.preferred_language}
                        onChange={(e) => setCommPrefs({ ...commPrefs, preferred_language: e.target.value as any })}
                        className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                      >
                        <option value="en">English</option>
                        <option value="sw">Kiswahili</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-500 text-[10px] mb-0.5">Preferred Reminder Window</label>
                      <select
                        value={commPrefs.preferred_reminder_time}
                        onChange={(e) => setCommPrefs({ ...commPrefs, preferred_reminder_time: e.target.value as any })}
                        className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                      >
                        <option value="morning">Morning (08:00 - 10:00)</option>
                        <option value="afternoon">Afternoon (13:00 - 15:00)</option>
                        <option value="evening">Evening (18:00 - 20:00)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <FormBannerError message={commPrefsFormHook.fieldErrors.form} />
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-[11px] text-slate-500">
                  <span>Consent Source: <strong>{commPrefs.consent_source}</strong> · Timestamp: {new Date(commPrefs.consent_timestamp).toLocaleDateString()}</span>
                  <FormSubmitButton
                    type="button"
                    onClick={() => handleSaveCommPrefs(commPrefs)}
                    isSubmitting={commPrefsFormHook.isSubmitting}
                    isSlow={commPrefsFormHook.isSlow}
                    label="Save Patient Consent"
                    loadingLabel="Saving..."
                    className="px-4 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer disabled:opacity-50"
                  />
                </div>
              </div>
            )}

            {/* ENRICHED COMMUNICATION HISTORY (Rule 24) */}
            <div className="space-y-3">
              {communications.length > 0 ? (
                communications.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs hover:border-slate-300 transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 uppercase font-mono text-[10px] px-2 py-0.5 bg-slate-100 rounded">
                          {c.channel}
                        </span>
                        <span className="text-slate-800 font-medium">{c.message_content}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {new Date(c.timestamp).toLocaleString()} · Route: <strong className="text-slate-700">{c.provider_name || 'Mobile Sasa'}</strong> ({c.bouquet || 'STANDARD'}) · Tracking: {c.tracking_id || c.provider_message_id || 'TRK-OK'}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase font-mono bg-emerald-100 text-emerald-800 shrink-0">
                      {c.status}
                    </span>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-slate-400 border border-dashed rounded-lg text-xs">
                  No communication records logged for this patient yet.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: WELLNESS & GOALS */}
        {activeTab === 'wellness' && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Preventative Wellness & Chronic Disease Goals</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <span className="font-bold text-slate-900 block">Screening Schedule (Kenya MOH Standards)</span>
                <ul className="space-y-1.5 text-slate-700">
                  <li className="flex items-center justify-between">
                    <span>Comprehensive Lipid Profile</span>
                    <span className="font-mono text-emerald-700">Due Nov 2026</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>HbA1c Glycemic Test</span>
                    <span className="font-mono text-emerald-700">Due Dec 2026</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Diabetic Retinopathy Screen</span>
                    <span className="font-mono text-slate-500">Completed (May 2026)</span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Renal Microalbuminuria Test</span>
                    <span className="font-mono text-emerald-700">Due Oct 2026</span>
                  </li>
                </ul>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <span className="font-bold text-slate-900 block">Patient Lifestyle Goals</span>
                <ul className="space-y-1.5 text-slate-700">
                  <li>• Daily dietary sodium intake restriction (&lt; 2,000 mg/day)</li>
                  <li>• 30-minute moderate aerobic walk 5 days per week</li>
                  <li>• Target BMI reduction of 1.5 kg/m² over 6 months</li>
                  <li>• Daily morning home BP log before breakfast</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: DOCUMENTS */}
        {activeTab === 'documents' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Clinical Documents, Slips & Prescriptions</h3>
              <button
                onClick={() => emitAppToast('Document upload started.', 'success')}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Upload Document
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-900 block">Prescription Slip RX-2026-8803.pdf</span>
                  <span className="text-[10px] text-slate-400">Dr. Andrew Kibet, MD · 240 KB</span>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 cursor-pointer" />
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-900 block">Renal Function Lab Results.pdf</span>
                  <span className="text-[10px] text-slate-400">Lancet Kenya · 1.2 MB</span>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 cursor-pointer" />
              </div>
              <div className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-900 block">ODPC Patient Consent Form v2.1.pdf</span>
                  <span className="text-[10px] text-slate-400">Digitally Signed · 180 KB</span>
                </div>
                <ExternalLink className="w-4 h-4 text-slate-400 cursor-pointer" />
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: AUDIT TRAIL */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Patient Data Access & Modification Audit Ledger</h3>
                <p className="text-xs text-slate-500">Cryptographically verifiable immutable log (Kenya ODPC Mandate)</p>
              </div>
              <span className="text-xs text-slate-500 font-mono">{patientAuditEvents.length} Recorded Entries</span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-medium border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Timestamp</th>
                    <th className="px-3 py-2">User / Clinician</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Action / Event</th>
                    <th className="px-3 py-2">Severity</th>
                    <th className="px-3 py-2">Event Details & Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {patientAuditEvents.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-slate-500 text-[11px]">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-sans font-medium text-slate-900">{log.user_name}</td>
                      <td className="px-3 py-2 capitalize text-slate-600">{log.user_role}</td>
                      <td className="px-3 py-2 font-bold text-slate-800">{log.event}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            log.severity === 'critical'
                              ? 'bg-rose-100 text-rose-800'
                              : log.severity === 'high'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {log.severity}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-sans text-[11px] text-slate-700 max-w-[320px]">
                        {log.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add SOAP Note Modal */}
      {showAddNoteModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={soapFormHook.formRef}
            noValidate
            onSubmit={handleAddClinicalNote}
            className="bg-white rounded-2xl shadow-2xl max-w-full sm:max-w-2xl w-full p-4 sm:p-5 space-y-4 border border-slate-200 max-h-[96dvh] overflow-y-auto my-auto"
          >
            <h3 className="text-sm font-bold text-slate-900">Add Clinical Consultation Note (SOAP)</h3>
            <ConsultationAudioScribePanel
              consultationType={newNoteType === 'adherence_counseling' ? 'counselling' : 'medical'}
              facilityId={patient.pharmacy_id}
              patientId={patient.id}
              patientName={patient.name}
              patientPhone={patient.phone}
              allowDirectSave={true}
              applyButtonLabel="Apply Reviewed Notes to SOAP Form"
              onApplyToForm={(draft: ReviewedConsultationDraft) => {
                setNewNoteSubject(draft.subjectOrTheme || draft.chiefComplaint || 'Clinical Consultation');
                setNewNoteContent(draft.summaryNotes);
                setNewNotePlan(draft.treatmentOrActionPlan || '');
                soapFormHook.clearFieldError('subject');
                soapFormHook.clearFieldError('content');
                setNewNoteAudioMeta({
                  audio_transcript: draft.transcript,
                  ai_generated_summary: draft.aiGeneratedSummary,
                  ai_transcription_model: draft.aiTranscriptionModel,
                  ai_summary_model: draft.aiSummaryModel,
                  consultant_reviewed_at: draft.consultantReviewedAt,
                  consultant_edited: draft.consultantEdited,
                  share_with_care_team: draft.shareWithCareTeam,
                  consultation_discipline: draft.consultationType,
                });
              }}
              onSavedToProfile={() => {
                setNewNoteSubject('');
                setNewNoteContent('');
                setNewNotePlan('');
                setNewNoteAudioMeta(null);
                setShowAddNoteModal(false);
                soapFormHook.resetFormState();
                onRefresh();
              }}
            />
            <FormBannerError message={soapFormHook.fieldErrors.form} />
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Consultation Type</label>
                <select
                  value={newNoteType}
                  onChange={(e) => setNewNoteType(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg min-h-[42px] bg-white"
                >
                  <option value="mtm_review">Medication Therapy Management (MTM)</option>
                  <option value="consultation">Pharmacist Consultation</option>
                  <option value="adherence_counseling">Adherence Counseling</option>
                  <option value="interaction_check">Drug Interaction Check</option>
                  <option value="follow_up">Clinical Follow-Up</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">
                  Subject / Header <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  name="subject"
                  value={newNoteSubject}
                  onChange={(e) => {
                    setNewNoteSubject(e.target.value);
                    soapFormHook.clearFieldError('subject');
                  }}
                  placeholder="e.g. 30-Day Hypertension & Glycemic Review"
                  className={getInputErrorClass(
                    !!soapFormHook.fieldErrors.subject,
                    'w-full px-3 py-2 border rounded-lg min-h-[42px] outline-none',
                    'border-slate-300'
                  )}
                />
                <FormFieldError message={soapFormHook.fieldErrors.subject} />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">
                  Clinical Notes (Subjective, Objective, Assessment, Plan) <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={4}
                  name="content"
                  value={newNoteContent}
                  onChange={(e) => {
                    setNewNoteContent(e.target.value);
                    soapFormHook.clearFieldError('content');
                  }}
                  placeholder="Subjective: Patient reports good adherence... Objective: BP 130/82 mmHg..."
                  className={getInputErrorClass(
                    !!soapFormHook.fieldErrors.content,
                    'w-full px-3 py-2 border rounded-lg text-xs min-h-[80px] outline-none',
                    'border-slate-300'
                  )}
                />
                <FormFieldError message={soapFormHook.fieldErrors.content} />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Clinical Plan / Follow-Up (Optional)</label>
                <input
                  type="text"
                  value={newNotePlan}
                  onChange={(e) => setNewNotePlan(e.target.value)}
                  placeholder="Follow-up instructions or therapy changes..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg min-h-[38px]"
                />
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowAddNoteModal(false);
                  setNewNoteAudioMeta(null);
                  soapFormHook.resetFormState();
                }}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg min-h-[42px] sm:min-h-0 text-center cursor-pointer"
              >
                Cancel
              </button>
              <div className="w-full sm:w-auto [&>div]:items-stretch sm:[&>div]:items-end">
                <FormSubmitButton
                  type="submit"
                  isSubmitting={soapFormHook.isSubmitting}
                  isSlow={soapFormHook.isSlow}
                  label="Save SOAP Note"
                  loadingLabel="Saving..."
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50 min-h-[44px] sm:min-h-0 text-center cursor-pointer shadow-xs"
                />
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Schedule Follow-up Modal */}
      {showFollowUpModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={followUpFormHook.formRef}
            noValidate
            onSubmit={handleAddFollowUp}
            className="bg-white rounded-2xl shadow-2xl max-w-full sm:max-w-md w-full p-4 sm:p-5 space-y-4 border border-slate-200 max-h-[96dvh] overflow-y-auto my-auto"
          >
            <h3 className="text-sm font-bold text-slate-900">Schedule Chronic Follow-Up Date</h3>
            <FormBannerError message={followUpFormHook.fieldErrors.form} />
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 mb-1 font-medium">
                  Scheduled Date <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  name="followUpDate"
                  value={followUpDate}
                  onChange={(e) => {
                    setFollowUpDate(e.target.value);
                    followUpFormHook.clearFieldError('followUpDate');
                  }}
                  className={getInputErrorClass(
                    !!followUpFormHook.fieldErrors.followUpDate,
                    'w-full px-3 py-2 border rounded-lg font-mono min-h-[42px] bg-white outline-none',
                    'border-slate-300'
                  )}
                />
                <FormFieldError message={followUpFormHook.fieldErrors.followUpDate} />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">
                  Follow-up Title <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  name="followUpTitle"
                  value={followUpTitle}
                  onChange={(e) => {
                    setFollowUpTitle(e.target.value);
                    followUpFormHook.clearFieldError('followUpTitle');
                  }}
                  className={getInputErrorClass(
                    !!followUpFormHook.fieldErrors.followUpTitle,
                    'w-full px-3 py-2 border rounded-lg min-h-[42px] outline-none',
                    'border-slate-300'
                  )}
                />
                <FormFieldError message={followUpFormHook.fieldErrors.followUpTitle} />
              </div>
              <div>
                <label className="block text-slate-600 mb-1 font-medium">Clinical Reason & Objectives</label>
                <textarea
                  rows={2}
                  value={followUpReason}
                  onChange={(e) => setFollowUpReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs min-h-[60px]"
                />
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowFollowUpModal(false);
                  followUpFormHook.resetFormState();
                }}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg min-h-[42px] sm:min-h-0 text-center cursor-pointer"
              >
                Cancel
              </button>
              <div className="w-full sm:w-auto [&>div]:items-stretch sm:[&>div]:items-end">
                <FormSubmitButton
                  type="submit"
                  isSubmitting={followUpFormHook.isSubmitting}
                  isSlow={followUpFormHook.isSlow}
                  label="Schedule Follow-Up"
                  loadingLabel="Scheduling..."
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg min-h-[44px] sm:min-h-0 text-center cursor-pointer shadow-xs"
                />
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Prescription Verification / Completion Note Modal */}
      {rxActionModal && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 backdrop-blur-xs items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <form
            ref={rxActionFormHook.formRef}
            noValidate
            onSubmit={handleSubmitRxAction}
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 border border-slate-200"
          >
            <h3 className="text-sm font-bold text-slate-900">
              {rxActionModal.mode === 'verify'
                ? 'Pharmacist Clinical Verification Note'
                : 'Prescription Completion & Counselling Note'}
            </h3>
            <p className="text-xs text-slate-500">
              Prescription <span className="font-mono font-semibold text-slate-800">{rxActionModal.rx.prescription_code}</span>
            </p>
            <FormBannerError message={rxActionFormHook.fieldErrors.form} />
            <div className="text-xs">
              <label className="block text-slate-600 mb-1 font-medium">
                {rxActionModal.mode === 'verify' ? 'Clinical Verification Note' : 'Patient Counselling Note'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                name="note"
                value={rxActionNote}
                onChange={(e) => {
                  setRxActionNote(e.target.value);
                  rxActionFormHook.clearFieldError('note');
                }}
                className={getInputErrorClass(
                  !!rxActionFormHook.fieldErrors.note,
                  'w-full px-3 py-2 border rounded-lg text-xs outline-none',
                  'border-slate-300'
                )}
              />
              <FormFieldError message={rxActionFormHook.fieldErrors.note} />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setRxActionModal(null);
                  rxActionFormHook.resetFormState();
                }}
                className="px-4 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <FormSubmitButton
                type="submit"
                isSubmitting={rxActionFormHook.isSubmitting}
                isSlow={rxActionFormHook.isSlow}
                label={rxActionModal.mode === 'verify' ? 'Confirm Verification' : 'Complete Prescription'}
                loadingLabel="Saving..."
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              />
            </div>
          </form>
        </div>
      )}

      {/* Voice Upgrade Prompt Modal */}
      <UpgradePromptModal
        isOpen={showVoiceUpgradeModal}
        onClose={() => setShowVoiceUpgradeModal(false)}
        featureId="voice_communication"
        featureName="Interactive Voice (IVR) & Outbound Clinical Consultation Bridge"
        requiredPlan="premium"
        currentPlan="standard"
        pharmacyId={currentUser.pharmacy_id}
        benefits={[
          'Direct Kenya carrier DID telephone number',
          'WebRTC click-to-call consultation recording & audit trail',
          'Automated outbound voice refill reminders in Swahili & English',
          'Reach elderly and low-literacy chronic disease patients reliably',
        ]}
      />

      {/* Edit Patient Modal (Restricted to patient's own pharmacy) */}
      <PatientFormModal
        isOpen={showEditPatientModal}
        onClose={() => setShowEditPatientModal(false)}
        mode="edit"
        patient={patient}
        pharmacyId={patient.pharmacy_id || currentUser.pharmacy_id}
        pharmacyName="Authorized Pharmacy"
        currentUserRole={currentUser.role}
        currentUserName={currentUser.name}
        currentUserId={currentUser.id}
        onSaved={() => {
          setShowEditPatientModal(false);
          onRefresh();
        }}
      />

      {/* Patient Care Team Assignment / Reassignment Modal */}
      <PatientAssignmentModal
        isOpen={showCareTeamAssignModal}
        onClose={() => setShowCareTeamAssignModal(false)}
        patient={patient}
        currentUser={currentUser}
        onAssigned={() => {
          setShowCareTeamAssignModal(false);
          onRefresh();
        }}
      />

      {/* RP Digital Telephony Call Manager Modal */}
      <PatientCallManagerModal
        isOpen={showCallModal}
        onClose={() => setShowCallModal(false)}
        patient={patient}
        currentUser={currentUser}
        pharmacyId={patient.pharmacy_id || currentUser.pharmacy_id}
        onCallLogged={onRefresh}
      />
    </div>
  );
};
