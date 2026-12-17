import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  History,
  Lock,
  Plus,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import {
  CentrePatientRegistration,
  ClinicalInformationSource,
  ConsultationMode,
  PharmacyTenant,
  StructuredMedicalSoapNote,
} from '../../types';
import { api } from '../../services/api';
import { emitAppToast, sanitizeFriendlyErrorMessage } from '../../hooks/useCreateForm';

interface StructuredSoapNotesPanelProps {
  facility: PharmacyTenant;
  patients: CentrePatientRegistration[];
  selectedPatientId?: string;
}

const INFO_SOURCES: ClinicalInformationSource[] = [
  'Practitioner Observed',
  'Patient Reported',
  'Third-Party Reported',
  'Device Measured',
  'Patient Submitted',
  'Not Assessed',
  'Not Applicable',
];

export const StructuredSoapNotesPanel: React.FC<StructuredSoapNotesPanelProps> = ({
  facility,
  patients,
  selectedPatientId,
}) => {
  const [notes, setNotes] = useState<StructuredMedicalSoapNote[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [templateNotice, setTemplateNotice] = useState('');
  const [loading, setLoading] = useState(true);

  const [showNewModal, setShowNewModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    patient_id: selectedPatientId || patients[0]?.id || '',
    consultation_channel: 'physical' as ConsultationMode,
    consultation_type: 'Outpatient Consultation',
    template_used: '',
    chief_complaint: '',
    history_of_presenting_complaint: '',
    allergies_and_adverse_reactions: '',
    medication_history: '',
    subjective_source: 'Patient Reported' as ClinicalInformationSource,
    physical_examination: '',
    relevant_clinical_observations: '',
    investigation_results: '',
    objective_source: 'Practitioner Observed' as ClinicalInformationSource,
    // Channel specifics
    video_limitations: '',
    phone_audible_observations: '',
    phone_in_person_recommended: false,
    chat_limitations: '',
    primary_diagnosis: '',
    differential_diagnosis: '',
    icd10_code: '',
    clinical_reasoning: '',
    treatment_plan: '',
    follow_up_date: '',
    follow_up_instructions: '',
    submit_status: 'draft' as 'draft' | 'signed',
  });

  // Longitudinal drawer
  const [longitudinalData, setLongitudinalData] = useState<any | null>(null);
  const [longitudinalLoading, setLongitudinalLoading] = useState(false);

  // Addendum modal
  const [addendumTarget, setAddendumTarget] = useState<StructuredMedicalSoapNote | null>(null);
  const [addendumForm, setAddendumForm] = useState({ reason: '', addendum_text: '' });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [notesRes, tplRes] = await Promise.all([
        api.getMedicalSoapNotes(facility.id, selectedPatientId || undefined),
        api.getSoapNoteTemplates(facility.id),
      ]);
      setNotes(notesRes.soap_notes || []);
      setTemplates(tplRes.templates || []);
      setTemplateNotice(tplRes.notice || '');
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [facility.id, selectedPatientId]);

  const applyTemplate = (tplId: string) => {
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) {
      setForm((prev) => ({ ...prev, template_used: '' }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      template_used: tpl.name,
      chief_complaint: prev.chief_complaint || tpl.chief_complaint_prompt || tpl.subjective_prompt || '',
      relevant_clinical_observations: prev.relevant_clinical_observations || tpl.ros_focus || tpl.objective_prompt || '',
      treatment_plan: prev.treatment_plan || tpl.plan_prompts || tpl.plan_prompt || '',
    }));
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const channelSpecific: any = {};
      if (form.consultation_channel === 'physical') {
        channelSpecific.physical = {
          physical_exam_findings: form.physical_examination || undefined,
          practitioner_observations: form.relevant_clinical_observations || undefined,
        };
      } else if (form.consultation_channel === 'video') {
        channelSpecific.video = {
          visual_observations: form.relevant_clinical_observations || undefined,
          visual_limitations: form.video_limitations || undefined,
          areas_not_physically_examined: 'Hands-on palpation/auscultation not performed over video.',
        };
      } else if (form.consultation_channel === 'phone') {
        channelSpecific.phone = {
          audible_observations: form.phone_audible_observations || undefined,
          in_person_exam_recommended: form.phone_in_person_recommended,
        };
      } else {
        channelSpecific.chat = {
          assessment_limitations: form.chat_limitations || 'Written chat consultation only — no physical inspection.',
          practitioner_observations: form.relevant_clinical_observations || undefined,
        };
      }

      await api.createMedicalSoapNote(facility.id, {
        patient_id: form.patient_id,
        consultation_channel: form.consultation_channel,
        consultation_type: form.consultation_type,
        template_used: form.template_used || undefined,
        subjective: {
          chief_complaint: form.chief_complaint,
          history_of_presenting_complaint: form.history_of_presenting_complaint,
          allergies_and_adverse_reactions: form.allergies_and_adverse_reactions || undefined,
          medication_history: form.medication_history || undefined,
          source_classification: form.subjective_source,
        },
        objective: {
          physical_examination: form.physical_examination || undefined,
          relevant_clinical_observations: form.relevant_clinical_observations || undefined,
          investigation_results: form.investigation_results || undefined,
          findings_sources: { objective_exam: form.objective_source },
        },
        channel_specific: channelSpecific,
        assessment: {
          primary_diagnosis: form.primary_diagnosis,
          differential_diagnosis: form.differential_diagnosis || undefined,
          icd10_code: form.icd10_code || undefined,
          clinical_reasoning: form.clinical_reasoning || undefined,
        },
        plan: {
          treatment_plan: form.treatment_plan,
          follow_up_date: form.follow_up_date || undefined,
          follow_up_instructions: form.follow_up_instructions || undefined,
        },
        document_status: form.submit_status,
      });

      emitAppToast('Structured SOAP consultation note saved.', 'success');
      setShowNewModal(false);
      await loadAll();
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openLongitudinalRecord = async (pid: string) => {
    setLongitudinalLoading(true);
    try {
      const res = await api.getLongitudinalPatientRecord(facility.id, pid);
      setLongitudinalData(res);
    } catch (err: any) {
      emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error');
    } finally {
      setLongitudinalLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-teal-700" />
            <span>Structured Medical SOAP Documentation (Physical · Video · Phone · Chat)</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Supports information source classification, channel limitations, starting-point templates, and signed immutability with addenda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(selectedPatientId || patients[0]?.id) && (
            <button
              type="button"
              onClick={() => openLongitudinalRecord(selectedPatientId || patients[0].id)}
              className="px-3 py-1.5 border border-emerald-300 bg-emerald-50 text-emerald-900 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span>Longitudinal Record</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({ ...prev, patient_id: selectedPatientId || patients[0]?.id || '' }));
              setShowNewModal(true);
            }}
            className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Structured SOAP Note</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
          No structured SOAP notes documented yet.
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((n) => {
            const isSigned = n.document_status === 'signed' || n.document_status === 'amended_addendum';
            return (
              <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-slate-500">{n.encounter_reference}</span>
                      <span className="font-bold text-slate-900 text-sm">{n.patient_name}</span>
                      <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold text-[10px] uppercase">
                        {n.consultation_channel}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px] uppercase">
                        {n.document_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {n.practitioner_name} ({n.practitioner_designation}) · {new Date(n.consultation_date_time).toLocaleString('en-KE')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openLongitudinalRecord(n.patient_id)}
                      className="px-2.5 py-1 border border-slate-200 rounded font-semibold text-slate-700 cursor-pointer"
                    >
                      Longitudinal View
                    </button>
                    {!isSigned ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.signMedicalSoapNote(facility.id, n.id);
                          emitAppToast('SOAP note signed and locked.', 'success');
                          loadAll();
                        }}
                        className="px-2.5 py-1 bg-slate-900 text-white rounded font-semibold cursor-pointer"
                      >
                        Sign &amp; Lock
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAddendumTarget(n);
                          setAddendumForm({ reason: '', addendum_text: '' });
                        }}
                        className="px-2.5 py-1 border border-slate-300 rounded font-semibold text-slate-800 cursor-pointer"
                      >
                        Append Addendum
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        api
                          .downloadAuthenticatedPdf(
                            `/api/centre/${encodeURIComponent(facility.id)}/exports/soap/${encodeURIComponent(n.id)}/pdf`,
                            `${n.encounter_reference}-soap.pdf`
                          )
                          .catch((err) => emitAppToast(sanitizeFriendlyErrorMessage(err?.message), 'error'))
                      }
                      className="px-2.5 py-1 border border-slate-300 rounded font-semibold text-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <p className="font-bold text-slate-800">S — Subjective ({n.subjective.source_classification || 'Patient Reported'})</p>
                    <p className="mt-0.5 text-slate-700">{n.subjective.chief_complaint}</p>
                    {n.subjective.history_of_presenting_complaint && <p className="text-slate-600 mt-0.5">{n.subjective.history_of_presenting_complaint}</p>}
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <p className="font-bold text-slate-800">O — Objective &amp; Channel Observations</p>
                    <p className="mt-0.5 text-slate-700">{n.objective.physical_examination || n.objective.relevant_clinical_observations || 'Recorded per channel (unassessed areas omitted).'}</p>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <p className="font-bold text-slate-800">A — Assessment</p>
                    <p className="mt-0.5 text-slate-700">
                      {n.assessment.primary_diagnosis || 'Pending'} {n.assessment.icd10_code ? `(${n.assessment.icd10_code})` : ''}
                    </p>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <p className="font-bold text-slate-800">P — Plan</p>
                    <p className="mt-0.5 text-slate-700">{n.plan.treatment_plan || 'N/A'}</p>
                  </div>
                </div>
                {n.addenda && n.addenda.length > 0 && (
                  <div className="pl-3 border-l-2 border-amber-400 space-y-1 text-[11px]">
                    {n.addenda.map((a) => (
                      <div key={a.id} className="bg-amber-50 p-2 rounded border border-amber-200">
                        <strong>Addendum ({a.author_name}):</strong> [{a.reason_for_correction}] {a.addendum_text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: NEW SOAP NOTE */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">New Structured Medical SOAP Note</h3>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            <form onSubmit={handleSaveNote} className="p-5 space-y-3.5">
              {templateNotice && (
                <p className="text-[11px] bg-teal-50 text-teal-900 border border-teal-200 p-2.5 rounded-lg">{templateNotice}</p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">Patient *</label>
                  <select required value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="">Select Patient...</option>
                    {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name} ({p.patient_number})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Consultation Channel *</label>
                  <select value={form.consultation_channel} onChange={(e) => setForm({ ...form, consultation_channel: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold">
                    <option value="physical">Physical</option>
                    <option value="video">Video</option>
                    <option value="phone">Phone / Call</option>
                    <option value="chat">Chat</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Clinical Starting Template</label>
                  <select onChange={(e) => applyTemplate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="">Blank SOAP Form</option>
                    {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-900">S — Subjective</p>
                  <select value={form.subjective_source} onChange={(e) => setForm({ ...form, subjective_source: e.target.value as any })} className="px-2 py-1 border border-slate-300 rounded bg-white text-[11px]">
                    {INFO_SOURCES.map((s) => <option key={s} value={s}>Source: {s}</option>)}
                  </select>
                </div>
                <input required value={form.chief_complaint} onChange={(e) => setForm({ ...form, chief_complaint: e.target.value })} placeholder="Chief Complaint *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                <textarea rows={2} value={form.history_of_presenting_complaint} onChange={(e) => setForm({ ...form, history_of_presenting_complaint: e.target.value })} placeholder="History of presenting complaint, onset, severity, relevant history..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-900">O — Objective &amp; Channel-Specific Fields ({form.consultation_channel.toUpperCase()})</p>
                  <select value={form.objective_source} onChange={(e) => setForm({ ...form, objective_source: e.target.value as any })} className="px-2 py-1 border border-slate-300 rounded bg-white text-[11px]">
                    {INFO_SOURCES.map((s) => <option key={s} value={s}>Source: {s}</option>)}
                  </select>
                </div>
                {form.consultation_channel === 'physical' && (
                  <textarea rows={2} value={form.physical_examination} onChange={(e) => setForm({ ...form, physical_examination: e.target.value })} placeholder="Physical examination findings (leave unassessed systems blank)..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                )}
                {form.consultation_channel === 'video' && (
                  <input value={form.video_limitations} onChange={(e) => setForm({ ...form, video_limitations: e.target.value })} placeholder="Video visual limitations / areas not physically examined" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                )}
                {form.consultation_channel === 'phone' && (
                  <div className="space-y-2">
                    <input value={form.phone_audible_observations} onChange={(e) => setForm({ ...form, phone_audible_observations: e.target.value })} placeholder="Verbal / audible observations & phone limitations" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                    <label className="flex items-center gap-2 text-[11px]">
                      <input type="checkbox" checked={form.phone_in_person_recommended} onChange={(e) => setForm({ ...form, phone_in_person_recommended: e.target.checked })} />
                      <span>Recommend in-person physical examination</span>
                    </label>
                  </div>
                )}
                {form.consultation_channel === 'chat' && (
                  <input value={form.chat_limitations} onChange={(e) => setForm({ ...form, chat_limitations: e.target.value })} placeholder="Chat assessment limitations / uploaded files reviewed" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                )}
                <textarea rows={2} value={form.relevant_clinical_observations} onChange={(e) => setForm({ ...form, relevant_clinical_observations: e.target.value })} placeholder="Relevant clinical observations & investigations reviewed..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>

              <div className="border-t border-slate-200 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">A — Primary Diagnosis *</label>
                  <input required value={form.primary_diagnosis} onChange={(e) => setForm({ ...form, primary_diagnosis: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ICD-10 Code (Optional)</label>
                  <input value={form.icd10_code} onChange={(e) => setForm({ ...form, icd10_code: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <label className="block font-bold text-slate-900">P — Treatment &amp; Follow-up Plan *</label>
                <textarea required rows={2} value={form.treatment_plan} onChange={(e) => setForm({ ...form, treatment_plan: e.target.value })} placeholder="Treatment plan, patient education, warning signs..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input type="date" value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg" />
                  <input value={form.follow_up_instructions} onChange={(e) => setForm({ ...form, follow_up_instructions: e.target.value })} placeholder="Follow-up instructions" className="px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
                  <input type="checkbox" checked={form.submit_status === 'signed'} onChange={(e) => setForm({ ...form, submit_status: e.target.checked ? 'signed' : 'draft' })} />
                  <span>Sign &amp; lock SOAP note immediately (immutable after sign-off)</span>
                </label>
              </div>

              <div className="sticky bottom-0 bg-white border-t pt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
                  {saving ? 'Saving...' : 'Save SOAP Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SOAP ADDENDUM */}
      {addendumTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-md max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Append Addendum · {addendumTarget.encounter_reference}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.addSoapNoteAddendum(facility.id, addendumTarget.id, {
                  reason_for_correction: addendumForm.reason,
                  addendum_text: addendumForm.addendum_text,
                });
                emitAppToast('SOAP addendum appended.', 'success');
                setAddendumTarget(null);
                loadAll();
              }}
              className="space-y-3"
            >
              <input required value={addendumForm.reason} onChange={(e) => setAddendumForm({ ...addendumForm, reason: e.target.value })} placeholder="Amendment reason *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <textarea required rows={3} value={addendumForm.addendum_text} onChange={(e) => setAddendumForm({ ...addendumForm, addendum_text: e.target.value })} placeholder="Addendum note (preserves original signed record) *" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAddendumTarget(null)} className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">Append Addendum</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LONGITUDINAL PATIENT RECORD (§11) */}
      {(longitudinalData || longitudinalLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 overflow-y-auto p-2 sm:p-4 flex items-start sm:items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-[calc(100vw-1rem)] sm:max-w-2xl lg:max-w-3xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Longitudinal Patient Record {longitudinalData?.patient ? `· ${longitudinalData.patient.full_name} (${longitudinalData.patient.patient_number})` : ''}
                </h3>
                <p className="text-[11px] text-slate-500">Private counselling process notes remain strictly isolated from general medical summaries.</p>
              </div>
              <button type="button" onClick={() => setLongitudinalData(null)} className="text-slate-500 font-semibold cursor-pointer">Close</button>
            </div>
            {longitudinalLoading ? (
              <p className="text-slate-500">Loading longitudinal patient record...</p>
            ) : longitudinalData ? (
              <div className="space-y-3 text-[11px]">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <p className="font-bold text-slate-900">Summary Counts Across Unified Record</p>
                  <p className="mt-1 text-slate-700">
                    Check-Ins: <strong>{longitudinalData.checkins?.length || 0}</strong> ·
                    Triage Assessments: <strong>{longitudinalData.triage_assessments?.length || 0}</strong> ·
                    Medical SOAP Notes: <strong>{longitudinalData.medical_soap_notes?.length || 0}</strong> ·
                    Prescriptions: <strong>{longitudinalData.prescriptions?.length || 0}</strong> ·
                    Investigations: <strong>{longitudinalData.investigations?.length || 0}</strong> ·
                    Approved Counselling Summaries: <strong>{longitudinalData.approved_counselling_summaries?.length || 0}</strong>
                  </p>
                </div>
                {(longitudinalData.triage_assessments || []).map((t: any) => (
                  <div key={t.id} className="p-3 border border-slate-200 rounded-lg">
                    <span className="font-bold text-teal-800">Triage ({t.urgency_category})</span> · {t.encounter_reference} — {t.presenting_complaint?.main_reason}
                  </div>
                ))}
                {(longitudinalData.medical_soap_notes || []).map((n: any) => (
                  <div key={n.id} className="p-3 border border-slate-200 rounded-lg">
                    <span className="font-bold text-slate-900">Medical SOAP ({n.consultation_channel})</span> · {n.encounter_reference} — Dx: {n.assessment?.primary_diagnosis}
                  </div>
                ))}
                {(longitudinalData.approved_counselling_summaries || []).map((c: any) => (
                  <div key={c.id} className="p-3 border border-indigo-200 bg-indigo-50/40 rounded-lg">
                    <span className="font-bold text-indigo-900">Approved Counselling Summary</span> · {c.encounter_reference} — {c.approved_client_facing_plan}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
