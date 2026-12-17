import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  Download,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  CentrePatientRegistration,
  ConsultationMode,
  CounsellingClinicalNoteRecord,
  CounsellingRiskLevel,
  CounsellingScreeningRecord,
  CounsellingScreeningToolName,
  CounsellingSessionType,
  PharmacyTenant,
} from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface CounsellingClinicalNotesPanelProps {
  facility: PharmacyTenant;
  clients?: CentrePatientRegistration[];
}

const PHQ9_QUESTIONS = [
  'Little interest or pleasure in doing things',
  'Feeling down, depressed, or hopeless',
  'Trouble falling or staying asleep, or sleeping too much',
  'Feeling tired or having little energy',
  'Poor appetite or overeating',
  'Feeling bad about yourself — or that you are a failure',
  'Trouble concentrating on things',
  'Moving or speaking slowly / being fidgety or restless',
  'Thoughts that you would be better off dead or hurting yourself',
];

const GAD7_QUESTIONS = [
  'Feeling nervous, anxious, or on edge',
  'Not being able to stop or control worrying',
  'Worrying too much about different things',
  'Trouble relaxing',
  'Being so restless that it is hard to sit still',
  'Becoming easily annoyed or irritable',
  'Feeling afraid as if something awful might happen',
];

const WHO5_QUESTIONS = [
  'I have felt cheerful and in good spirits',
  'I have felt calm and relaxed',
  'I have felt active and vigorous',
  'I woke up feeling fresh and rested',
  'My daily life has been filled with things that interest me',
];

export const CounsellingClinicalNotesPanel: React.FC<CounsellingClinicalNotesPanelProps> = ({
  facility,
  clients: propClients = [],
}) => {
  const [facilityClients, setFacilityClients] = useState<CentrePatientRegistration[]>(propClients);
  const clients = facilityClients.length > 0 ? facilityClients : propClients;
  const [notes, setNotes] = useState<CounsellingClinicalNoteRecord[]>([]);
  const [screenings, setScreenings] = useState<CounsellingScreeningRecord[]>([]);
  const [sessionTypes, setSessionTypes] = useState<string[]>([]);
  const [interventions, setInterventions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);

  // Create session note modal
  const [showNewNote, setShowNewNote] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [noteForm, setNoteForm] = useState({
    client_id: propClients[0]?.id || '',
    consultation_channel: 'physical' as ConsultationMode,
    session_type: 'Initial counselling assessment' as CounsellingSessionType,
    session_number: '1',
    session_duration_minutes: '50',
    note_category: 'initial_assessment' as 'initial_assessment' | 'progress_note' | 'closure_discharge',
    main_reason: '',
    client_description: '',
    strengths_coping: '',
    mse_appearance: '',
    mse_mood: '',
    mse_affect: '',
    mse_speech: '',
    mse_engagement: '',
    formulation_problems: '',
    formulation_summary: '',
    selected_interventions: [] as string[],
    goal_description: '',
    goal_desired_outcome: '',
    progress_summary: '',
    agreed_actions: '',
    closure_reason: '',
    relapse_plan: '',
    private_process_notes: '',
    approved_client_facing_plan: '',
    submit_status: 'draft' as 'draft' | 'signed',
  });

  // Screening Modal (§6.4)
  const [showScreeningModal, setShowScreeningModal] = useState(false);
  const [scrForm, setScrForm] = useState({
    client_id: clients[0]?.id || '',
    tool_name: 'PHQ-9' as CounsellingScreeningToolName,
    scores: Array(9).fill(0) as number[],
    practitioner_comments: '',
    recommended_action: '',
  });

  // Risk & Safeguarding Assessment modal (§6.5)
  const [riskTarget, setRiskTarget] = useState<CounsellingClinicalNoteRecord | null>(null);
  const [riskForm, setRiskForm] = useState({
    risk_classification: 'No immediate risk identified' as CounsellingRiskLevel,
    suicidal_thoughts: '',
    self_harm_thoughts_or_behaviours: '',
    gbv_concerns: '',
    protective_factors: '',
    escalation_actions: '',
    safety_plan_created: false,
    follow_up_arrangements: '',
  });

  const loadAll = async () => {
    setLoading(true);
    setAccessDenied(null);
    try {
      const [notesRes, scrRes, ptsRes] = await Promise.all([
        api.getCounsellingClinicalNotes(facility.id),
        api.getCounsellingScreenings(facility.id),
        api.getCentrePatients(facility.id).catch(() => ({ patients: [] as CentrePatientRegistration[] })),
      ]);
      setNotes(notesRes.notes || []);
      setSessionTypes(notesRes.session_types || []);
      setInterventions(notesRes.intervention_catalogue || []);
      setScreenings(scrRes.screenings || []);
      const loadedPts = ptsRes.patients || [];
      if (loadedPts.length > 0) {
        setFacilityClients(loadedPts);
        setNoteForm((prev) => (prev.client_id ? prev : { ...prev, client_id: loadedPts[0].id }));
        setScrForm((prev) => (prev.client_id ? prev : { ...prev, client_id: loadedPts[0].id }));
      }
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('denied') || String(err?.message || '').toLowerCase().includes('receptionist') || String(err?.message || '').toLowerCase().includes('confidential')) {
        setAccessDenied(err.message);
      } else {
        emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [facility.id]);

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNote(true);
    try {
      await api.createCounsellingClinicalNote(facility.id, {
        client_id: noteForm.client_id,
        consultation_channel: noteForm.consultation_channel,
        session_type: noteForm.session_type,
        session_number: Number(noteForm.session_number || 1),
        session_duration_minutes: Number(noteForm.session_duration_minutes || 50),
        note_category: noteForm.note_category,
        initial_assessment:
          noteForm.note_category === 'initial_assessment'
            ? {
                presenting_concerns: {
                  main_reason: noteForm.main_reason,
                  client_description: noteForm.client_description,
                },
                strengths_and_protective_factors: {
                  coping_strategies: noteForm.strengths_coping || undefined,
                },
              }
            : undefined,
        mental_status_observations: {
          // Strictly omit appearance when consultation_channel === 'phone' (§6.3)
          ...(noteForm.consultation_channel !== 'phone' && noteForm.mse_appearance.trim() ? { appearance: noteForm.mse_appearance.trim() } : {}),
          mood_as_reported: noteForm.mse_mood || undefined,
          affect_as_observed: noteForm.mse_affect || undefined,
          speech_and_communication: noteForm.mse_speech || undefined,
          engagement: noteForm.mse_engagement || undefined,
        },
        formulation: noteForm.formulation_summary
          ? {
              presenting_problems: noteForm.formulation_problems || noteForm.main_reason,
              professional_formulation: noteForm.formulation_summary,
            }
          : undefined,
        interventions_applied: noteForm.selected_interventions,
        smart_goals: noteForm.goal_description.trim()
          ? [
              {
                id: `sg-${Date.now()}`,
                goal_description: noteForm.goal_description,
                desired_outcome: noteForm.goal_desired_outcome || 'Improved coping',
                agreed_actions: noteForm.agreed_actions || 'Follow agreed plan',
                progress_status: 'in_progress',
              },
            ]
          : [],
        progress_note:
          noteForm.progress_summary || noteForm.agreed_actions
            ? {
                progress_since_previous_session: noteForm.progress_summary || undefined,
                agreed_actions: noteForm.agreed_actions || undefined,
              }
            : undefined,
        closure_discharge:
          noteForm.note_category === 'closure_discharge'
            ? {
                reason_for_closure: noteForm.closure_reason || 'Planned therapy completion',
                total_sessions_completed: Number(noteForm.session_number || 1),
                coping_or_relapse_prevention_plan: noteForm.relapse_plan || noteForm.approved_client_facing_plan,
                closure_date: new Date().toISOString().slice(0, 10),
              }
            : undefined,
        private_process_notes: noteForm.private_process_notes || undefined,
        approved_client_facing_plan: noteForm.approved_client_facing_plan || undefined,
        submit_status: noteForm.submit_status,
      });

      emitAppToast('Confidential counselling clinical record saved.', 'success');
      setShowNewNote(false);
      loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setSavingNote(false);
    }
  };

  const activeQuestions =
    scrForm.tool_name === 'PHQ-9' ? PHQ9_QUESTIONS : scrForm.tool_name === 'GAD-7' ? GAD7_QUESTIONS : WHO5_QUESTIONS;

  const handleSaveScreening = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const responses = activeQuestions.map((q, idx) => ({
        item_index: idx + 1,
        question: q,
        score: Number(scrForm.scores[idx] || 0),
      }));
      const res = await api.createCounsellingScreening(facility.id, {
        client_id: scrForm.client_id,
        tool_name: scrForm.tool_name,
        responses,
        practitioner_comments: scrForm.practitioner_comments,
        recommended_action: scrForm.recommended_action,
      });
      emitAppToast(`${scrForm.tool_name} recorded (${res.screening.total_score}). ${res.advisory_notice}`, 'success');
      setShowScreeningModal(false);
      loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    }
  };

  if (accessDenied) {
    return (
      <div className="bg-white border border-rose-200 rounded-xl p-6 text-xs space-y-2">
        <h3 className="text-sm font-bold text-rose-800 flex items-center gap-2">
          <Lock className="w-4 h-4" />
          <span>Strict Counselling Confidentiality Enforcement (§13)</span>
        </h3>
        <p className="text-slate-600">{accessDenied}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Confidential Counselling &amp; Mental Health Clinical Documentation (§6)
          </h2>
          <p className="text-[11px] text-slate-500">
            Isolated from reception &amp; general medical records. Private process notes never export in general or client-facing PDFs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setScrForm({
                client_id: clients[0]?.id || '',
                tool_name: 'PHQ-9',
                scores: Array(9).fill(0),
                practitioner_comments: '',
                recommended_action: '',
              });
              setShowScreeningModal(true);
            }}
            className="px-3 py-1.5 border border-teal-300 bg-teal-50 text-teal-900 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Administer Screening (PHQ-9 / GAD-7 / WHO-5)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNoteForm((prev) => ({ ...prev, client_id: clients[0]?.id || '' }));
              setShowNewNote(true);
            }}
            className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Counselling Note</span>
          </button>
          <button type="button" onClick={loadAll} className="px-2.5 py-1.5 border border-slate-200 rounded-lg cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Screenings Summary Strip */}
      {screenings.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <p className="font-bold text-slate-900">Recent Validated Screenings (Advisory Only — Never Automated Psychiatric Diagnoses)</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {screenings.slice(0, 6).map((s) => (
              <div key={s.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>{s.client_name} · {s.tool_name}</span>
                  <span className="font-mono text-teal-800">Score: {s.total_score}</span>
                </div>
                <p className="text-slate-600 mt-0.5">{s.interpretation_band}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Counselling Clinical Notes List */}
      <div className="space-y-3">
        {notes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
            No confidential counselling notes recorded in your clinical scope yet.
          </div>
        ) : (
          notes.map((n) => {
            const isSigned = n.document_status === 'signed' || n.document_status === 'amended_addendum';
            return (
              <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{n.encounter_reference}</span>
                      <span className="font-bold text-slate-900 text-sm">{n.client_name}</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-bold text-[10px]">
                        {n.session_type} (#{n.session_number} · {n.consultation_channel.toUpperCase()})
                      </span>
                      {n.risk_safeguarding && (
                        <span
                          className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                            ['High', 'Imminent'].includes(n.risk_safeguarding.risk_classification)
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          Risk: {n.risk_safeguarding.risk_classification}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {n.counsellor_name} ({n.professional_designation}) · {new Date(n.session_date_time).toLocaleString('en-KE')} · Status: {n.document_status.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRiskTarget(n);
                        setRiskForm({
                          risk_classification: n.risk_safeguarding?.risk_classification || 'No immediate risk identified',
                          suicidal_thoughts: n.risk_safeguarding?.suicidal_thoughts || '',
                          self_harm_thoughts_or_behaviours: n.risk_safeguarding?.self_harm_thoughts_or_behaviours || '',
                          gbv_concerns: n.risk_safeguarding?.gbv_concerns || '',
                          protective_factors: n.risk_safeguarding?.protective_factors || '',
                          escalation_actions: n.risk_safeguarding?.escalation_actions || '',
                          safety_plan_created: Boolean(n.risk_safeguarding?.safety_plan_created),
                          follow_up_arrangements: n.risk_safeguarding?.follow_up_arrangements || '',
                        });
                      }}
                      className="px-2.5 py-1 border border-rose-300 bg-rose-50 text-rose-800 rounded font-semibold cursor-pointer"
                    >
                      Risk &amp; Safeguarding
                    </button>
                    {!isSigned && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.signCounsellingClinicalNote(facility.id, n.id);
                          emitAppToast('Counselling session note signed & locked.', 'success');
                          loadAll();
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                      >
                        Sign &amp; Lock
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .downloadAuthenticatedPdf(
                            `/api/centre/${encodeURIComponent(facility.id)}/exports/counselling-session/${encodeURIComponent(n.id)}/pdf`,
                            `${n.encounter_reference}-session-summary.pdf`
                          )
                          .catch((err) => emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error'))
                      }
                      className="px-2.5 py-1 border border-slate-300 rounded font-semibold cursor-pointer"
                    >
                      <Download className="w-3 h-3 inline mr-1" />
                      Session PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .downloadAuthenticatedPdf(
                            `/api/centre/${encodeURIComponent(facility.id)}/exports/counselling-client-plan/${encodeURIComponent(n.id)}/pdf`,
                            `${n.encounter_reference}-client-plan.pdf`
                          )
                          .catch((err) => emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error'))
                      }
                      className="px-2.5 py-1 border border-emerald-300 bg-emerald-50 text-emerald-900 rounded font-semibold cursor-pointer"
                    >
                      Client Plan PDF
                    </button>
                  </div>
                </div>
                {n.formulation && <p className="text-[11px] text-slate-700"><strong>Formulation:</strong> {n.formulation.professional_formulation}</p>}
                {n.private_process_notes && (
                  <p className="text-[11px] bg-slate-50 border border-slate-200 p-2 rounded text-slate-700">
                    <Lock className="w-3 h-3 inline mr-1 text-slate-500" />
                    <strong>Private Process Notes (Clinician Only):</strong> {n.private_process_notes}
                  </p>
                )}
                {n.approved_client_facing_plan && (
                  <p className="text-[11px] bg-emerald-50 border border-emerald-200 p-2 rounded text-emerald-900">
                    <strong>Approved Client-Facing Plan:</strong> {n.approved_client_facing_plan}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* MODAL: NEW COUNSELLING SESSION NOTE (§6.1 - §6.10) */}
      {showNewNote && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Structured Counselling Clinical Record</h3>
              <button type="button" onClick={() => setShowNewNote(false)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleSaveNote} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select required value={noteForm.client_id} onChange={(e) => setNoteForm({ ...noteForm, client_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Select Client *</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.patient_number})</option>)}
                </select>
                <select value={noteForm.consultation_channel} onChange={(e) => setNoteForm({ ...noteForm, consultation_channel: e.target.value as any })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
                  <option value="physical">Physical (Face-to-Face)</option>
                  <option value="video">Video Counselling</option>
                  <option value="phone">Phone Counselling (No Appearance MSE)</option>
                  <option value="chat">Chat / Text Counselling</option>
                </select>
                <select value={noteForm.note_category} onChange={(e) => setNoteForm({ ...noteForm, note_category: e.target.value as any })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="initial_assessment">Initial Counselling Assessment</option>
                  <option value="progress_note">Session Progress Note</option>
                  <option value="closure_discharge">Closure &amp; Discharge Summary</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select value={noteForm.session_type} onChange={(e) => setNoteForm({ ...noteForm, session_type: e.target.value as any })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white sm:col-span-2">
                  {(sessionTypes.length ? sessionTypes : ['Individual counselling', 'Initial counselling assessment']).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <input type="number" min="1" value={noteForm.session_number} onChange={(e) => setNoteForm({ ...noteForm, session_number: e.target.value })} placeholder="Session #" className="px-3 py-2 border border-slate-300 rounded-lg font-mono" />
              </div>

              {noteForm.note_category === 'initial_assessment' && (
                <div className="space-y-2 border-t border-slate-200 pt-2.5">
                  <p className="font-bold text-slate-900">Presenting Concerns &amp; Strengths (Sensitive trauma disclosure is never forced)</p>
                  <input required value={noteForm.main_reason} onChange={(e) => setNoteForm({ ...noteForm, main_reason: e.target.value })} placeholder="Main reason for seeking counselling *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  <textarea rows={2} value={noteForm.client_description} onChange={(e) => setNoteForm({ ...noteForm, client_description: e.target.value })} placeholder="Client description of problem, impact on daily functioning, coping strengths..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-2.5">
                <p className="font-bold text-slate-900">Channel-Adapted MSE ({noteForm.consultation_channel.toUpperCase()})</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {noteForm.consultation_channel !== 'phone' && (
                    <input value={noteForm.mse_appearance} onChange={(e) => setNoteForm({ ...noteForm, mse_appearance: e.target.value })} placeholder="Appearance (observable in physical/video only)" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  )}
                  <input value={noteForm.mse_mood} onChange={(e) => setNoteForm({ ...noteForm, mse_mood: e.target.value })} placeholder="Mood as reported" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={noteForm.mse_speech} onChange={(e) => setNoteForm({ ...noteForm, mse_speech: e.target.value })} placeholder="Speech / Audible communication" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={noteForm.mse_engagement} onChange={(e) => setNoteForm({ ...noteForm, mse_engagement: e.target.value })} placeholder="Engagement & orientation" className="px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-2.5">
                <p className="font-bold text-slate-900">Formulation, SMART Goal &amp; Interventions (No forced psychiatric diagnosis)</p>
                <textarea rows={2} value={noteForm.formulation_summary} onChange={(e) => setNoteForm({ ...noteForm, formulation_summary: e.target.value })} placeholder="Counsellor professional formulation..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={noteForm.goal_description} onChange={(e) => setNoteForm({ ...noteForm, goal_description: e.target.value })} placeholder="SMART Goal description" className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={noteForm.agreed_actions} onChange={(e) => setNoteForm({ ...noteForm, agreed_actions: e.target.value })} placeholder="Agreed actions / next session objectives" className="px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-28 overflow-y-auto p-2 border border-slate-200 rounded-lg text-[11px]">
                  {(interventions.length ? interventions : ['Supportive counselling', 'Cognitive Behavioural Therapy', 'Psychoeducation', 'Coping skills']).map((iv) => (
                    <label key={iv} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={noteForm.selected_interventions.includes(iv)}
                        onChange={(e) =>
                          setNoteForm((prev) => ({
                            ...prev,
                            selected_interventions: e.target.checked ? [...prev.selected_interventions, iv] : prev.selected_interventions.filter((x) => x !== iv),
                          }))
                        }
                      />
                      <span>{iv}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-2.5">
                <p className="font-bold text-slate-900">Confidentiality Separation (§13)</p>
                <textarea rows={2} value={noteForm.private_process_notes} onChange={(e) => setNoteForm({ ...noteForm, private_process_notes: e.target.value })} placeholder="Private Counsellor Process Notes (NEVER exposed to receptionists, facility admins, general medical record, or client PDF)..." className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50" />
                <textarea rows={2} value={noteForm.approved_client_facing_plan} onChange={(e) => setNoteForm({ ...noteForm, approved_client_facing_plan: e.target.value })} placeholder="Approved Client-Facing Support Plan (Safe to share with client & general summaries)..." className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-emerald-50/40" />
              </div>

              <div className="sticky bottom-0 bg-white border-t pt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewNote(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" disabled={savingNote} className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  {savingNote ? 'Saving...' : 'Save Counselling Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VALIDATED SCREENING TOOLS (PHQ-9 / GAD-7 / WHO-5) (§6.4) */}
      {showScreeningModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">Administer Mental Health Screening ({scrForm.tool_name})</h3>
              <button type="button" onClick={() => setShowScreeningModal(false)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <p className="text-[11px] bg-amber-50 border border-amber-200 text-amber-900 p-2 rounded">
              Screening scores are advisory clinical decision aids only and never generate an automated psychiatric diagnosis.
            </p>
            <form onSubmit={handleSaveScreening} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <select required value={scrForm.client_id} onChange={(e) => setScrForm({ ...scrForm, client_id: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="">Select Client *</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                </select>
                <select
                  value={scrForm.tool_name}
                  onChange={(e) => {
                    const tool = e.target.value as CounsellingScreeningToolName;
                    const len = tool === 'PHQ-9' ? 9 : tool === 'GAD-7' ? 7 : 5;
                    setScrForm({ ...scrForm, tool_name: tool, scores: Array(len).fill(0) });
                  }}
                  className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="PHQ-9">PHQ-9 (0–27)</option>
                  <option value="GAD-7">GAD-7 (0–21)</option>
                  <option value="WHO-5">WHO-5 Well-Being</option>
                </select>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto border border-slate-200 rounded-lg p-3">
                {activeQuestions.map((q, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="flex-1">{idx + 1}. {q}</span>
                    <select
                      value={scrForm.scores[idx] ?? 0}
                      onChange={(e) => {
                        const next = [...scrForm.scores];
                        next[idx] = Number(e.target.value);
                        setScrForm({ ...scrForm, scores: next });
                      }}
                      className="px-2 py-1 border border-slate-300 rounded bg-white font-mono"
                    >
                      {(scrForm.tool_name === 'WHO-5' ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3]).map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <input value={scrForm.practitioner_comments} onChange={(e) => setScrForm({ ...scrForm, practitioner_comments: e.target.value })} placeholder="Clinician clinical discussion & next steps" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowScreeningModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-teal-700 text-white rounded-lg font-semibold cursor-pointer">Score &amp; Save Screening</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: HUMAN-LED MENTAL HEALTH RISK & SAFEGUARDING ASSESSMENT (§6.5) */}
      {riskTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border-2 border-rose-400 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-rose-900">Restricted Risk &amp; Safeguarding Assessment · {riskTarget.client_name}</h3>
            <p className="text-[11px] bg-rose-50 p-2 rounded text-rose-900 border border-rose-200">
              High or Imminent classifications trigger human-led supervisor notification and display ONLY a minimal operational alert to reception (no risk details exposed).
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await api.saveCounsellingRiskAssessment(facility.id, riskTarget.id, riskForm);
                emitAppToast(
                  res.human_led_escalation_triggered
                    ? 'HIGH/IMMINENT RISK SAVED: Clinical supervisor escalated.'
                    : 'Risk & safeguarding assessment saved.',
                  res.human_led_escalation_triggered ? 'error' : 'success'
                );
                setRiskTarget(null);
                loadAll();
              }}
              className="space-y-3"
            >
              <select value={riskForm.risk_classification} onChange={(e) => setRiskForm({ ...riskForm, risk_classification: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-bold">
                <option value="No immediate risk identified">No immediate risk identified</option>
                <option value="Low">Low</option>
                <option value="Moderate">Moderate</option>
                <option value="High">High (Triggers Supervisor Escalation)</option>
                <option value="Imminent">Imminent (Triggers Supervisor Escalation)</option>
                <option value="Further assessment required">Further assessment required</option>
              </select>
              <input value={riskForm.suicidal_thoughts} onChange={(e) => setRiskForm({ ...riskForm, suicidal_thoughts: e.target.value })} placeholder="Suicidal / self-harm thoughts, intent or plan" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <input value={riskForm.gbv_concerns} onChange={(e) => setRiskForm({ ...riskForm, gbv_concerns: e.target.value })} placeholder="GBV / abuse / safeguarding concerns (strictly restricted)" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <textarea rows={2} value={riskForm.escalation_actions} onChange={(e) => setRiskForm({ ...riskForm, escalation_actions: e.target.value })} placeholder="Safety planning actions, referral & follow-up arrangements" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRiskTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-rose-700 text-white rounded-lg font-bold cursor-pointer">Save Human Risk Assessment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
