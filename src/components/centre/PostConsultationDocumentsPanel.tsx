import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  Eye,
  FileCheck2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  FileText,
  FlaskConical,
  Stethoscope,
  Pill,
  Send,
  Upload,
  Building2,
  UserCheck,
  MessageSquare,
  Edit3,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { ClinicalDocumentType } from '../../types';
import { ClinicalDocumentViewModal } from '../clinical/ClinicalDocumentViewModal';
import { PartnerDocumentQrVerifierCard } from '../clinical/ClinicalDocumentQrBadge';
import {
  useCreateForm,
  emitAppToast,
  sanitizeFriendlyErrorMessage,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

interface DraftDocItem {
  id: string;
  document_type: ClinicalDocumentType;
  diagnosis_indication?: string;
  general_instructions?: string;
  practitioner_notes?: string;
  allergy_status?: 'NKDA' | 'ALLERGIES_RECORDED';
  allergens?: string;
  patient_weight_kg?: number;
  stewardship_override_reason?: string;
  late_signing_reason?: string;
  controlled_drug_pin?: string;
  medications?: Array<{
    medicine_name: string;
    strength: string;
    dosage: string;
    route: string;
    frequency: string;
    duration: string;
    quantity: string;
    refill_instructions?: string;
    clinical_instructions?: string;
  }>;
  investigations?: Array<{ test_name: string; specimen_or_modality?: string; notes?: string }>;
  clinical_indication?: string;
  relevant_clinical_notes?: string;
  priority?: 'Routine' | 'Urgent';
  additional_instructions?: string;
  specialty_required?: string;
  preferred_facility_or_specialist?: string;
  reason_for_referral?: string;
  relevant_clinical_history?: string;
  working_diagnosis?: string;
  requested_assessment_or_intervention?: string;
  attachments?: Array<{ file_name: string; mime_type: string; data_base64: string }>;
}

const emptyMedication = () => ({
  medicine_name: '',
  strength: '',
  dosage: '1 capsule',
  route: 'Oral',
  frequency: 'Every 8 hours (3x/day)',
  duration: '7 days',
  quantity: '21 capsules',
  refill_instructions: '',
  clinical_instructions: '',
});

const calculateMedQty = (dosage: string, freq: string, dur: string): string => {
  const doseNum = parseFloat(dosage.match(/\d+(\.\d+)?/)?.[0] || '1');
  let mult = 1;
  const f = freq.toLowerCase();
  if (f.includes('four') || f.includes('qid') || f.includes('qds') || f.includes('q6h') || f.includes('4x')) mult = 4;
  else if (f.includes('three') || f.includes('tid') || f.includes('tds') || f.includes('q8h') || f.includes('3x') || f.includes('8 hours')) mult = 3;
  else if (f.includes('twice') || f.includes('bid') || f.includes('bd') || f.includes('q12h') || f.includes('2x') || f.includes('12 hours')) mult = 2;
  else if (f.includes('once') || f.includes('od') || f.includes('daily') || f.includes('1x')) mult = 1;

  let days = parseFloat(dur.match(/\d+/)?.[0] || '7');
  if (dur.toLowerCase().includes('week')) days *= 7;
  if (dur.toLowerCase().includes('month')) days *= 30;

  const total = Math.max(1, Math.round(doseNum * mult * days));
  const unit = dosage.replace(/^[\d.]+\s*/, '') || 'units';
  return `${total} ${unit}`;
};

const createBlankDraft = (docType: ClinicalDocumentType): DraftDocItem => ({
  id: `draft-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
  document_type: docType,
  priority: 'Routine',
  allergy_status: docType === 'medication_prescription' ? 'NKDA' : undefined,
  medications: docType === 'medication_prescription' ? [emptyMedication()] : undefined,
  investigations:
    docType === 'laboratory_request' || docType === 'imaging_request'
      ? [{ test_name: '', specimen_or_modality: '', notes: '' }]
      : undefined,
});

// ============================================================================
// 1. MULTI-DOCUMENT POST-CONSULTATION ISSUANCE + PREVIEW + AUDITED AMENDMENT
// ============================================================================
export const ConsultationPostIssuanceBuilder: React.FC<{
  consultationId: string;
  appointmentNumber?: string;
  patientName?: string;
  defaultDiagnosis?: string;
  sourceContext?: 'consultation' | 'results_review';
  onIssued?: (docs: any[]) => void;
}> = ({
  consultationId,
  appointmentNumber,
  patientName,
  defaultDiagnosis = '',
  sourceContext = 'consultation',
  onIssued,
}) => {
  const amendHook = useCreateForm<'amend_reason'>();
  const [drafts, setDrafts] = useState<DraftDocItem[]>([]);
  const [issuedDocs, setIssuedDocs] = useState<any[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [previews, setPreviews] = useState<any[] | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<any | null>(null);
  const [amendingDoc, setAmendingDoc] = useState<any | null>(null);
  const [amendReason, setAmendReason] = useState('');
  const [amendNotes, setAmendNotes] = useState('');

  const loadExistingDocs = async () => {
    setLoadingExisting(true);
    try {
      const res = await api.getConsultationClinicalDocuments(consultationId);
      setIssuedDocs(res.documents || []);
    } catch {
      // ignore if consultation not yet opened
    } finally {
      setLoadingExisting(false);
    }
  };

  useEffect(() => {
    loadExistingDocs();
  }, [consultationId]);

  const addDraft = (type: ClinicalDocumentType) => {
    const item = createBlankDraft(type);
    if (defaultDiagnosis) {
      if (type === 'medication_prescription') item.diagnosis_indication = defaultDiagnosis;
      if (type === 'laboratory_request' || type === 'imaging_request') item.clinical_indication = defaultDiagnosis;
      if (type === 'specialist_referral' || type === 'other_clinical_referral') item.working_diagnosis = defaultDiagnosis;
    }
    setDrafts((prev) => [...prev, item]);
    setError(null);
  };

  const updateDraft = (id: string, patch: Partial<DraftDocItem>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handlePreviewBeforeSigning = async () => {
    if (drafts.length === 0) return;
    setLoadingPreview(true);
    setError(null);
    try {
      const payload = drafts.map((d) => ({
        ...d,
        source_context: sourceContext,
        allergies:
          d.allergy_status === 'ALLERGIES_RECORDED' && d.allergens
            ? [{ allergen: d.allergens.trim(), severity: 'MODERATE', reaction: 'Documented reaction' }]
            : undefined,
      }));
      const res = await api.previewPostConsultationDocuments(consultationId, payload);
      setPreviews(res.previews || []);
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleSignAndIssueAll = async () => {
    if (drafts.length === 0) return;
    setIssuing(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const payload = drafts.map((d) => ({
        ...d,
        source_context: sourceContext,
        allergies:
          d.allergy_status === 'ALLERGIES_RECORDED' && d.allergens
            ? [{ allergen: d.allergens.trim(), severity: 'MODERATE', reaction: 'Documented reaction' }]
            : undefined,
      }));
      const res = await api.issuePostConsultationDocuments(consultationId, payload);
      setDrafts([]);
      setPreviews(null);
      const msg = `Signed & issued ${res.issued_count} official PDF clinical document(s) to ${patientName || 'patient'}.`;
      setSuccessMsg(msg);
      emitAppToast(msg, 'success');
      await loadExistingDocs();
      onIssued?.(res.documents || []);
    } catch (err: any) {
      const msg = sanitizeFriendlyErrorMessage(err?.message);
      setError(msg);
      emitAppToast(msg, 'error');
    } finally {
      setIssuing(false);
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendingDoc) return;
    const ok = amendHook.validateFields([
      { field: 'amend_reason', value: amendReason, required: true },
    ]);
    if (!ok) return;

    setError(null);
    await amendHook.runSubmit(async () => {
      const basePayload: any = {
        amendment_reason: amendReason.trim(),
      };
      if (amendingDoc.document_type === 'medication_prescription' && amendingDoc.prescription) {
        basePayload.diagnosis_indication = amendingDoc.prescription.diagnosis_indication;
        basePayload.general_instructions = amendNotes || amendingDoc.prescription.general_instructions;
        basePayload.medications = amendingDoc.prescription.medications;
      } else if ((amendingDoc.document_type === 'laboratory_request' || amendingDoc.document_type === 'imaging_request') && amendingDoc.lab_request) {
        basePayload.investigations = amendingDoc.lab_request.investigations;
        basePayload.clinical_indication = amendingDoc.lab_request.clinical_indication;
        basePayload.additional_instructions = amendNotes || amendingDoc.lab_request.additional_instructions;
        basePayload.priority = amendingDoc.lab_request.priority;
      } else if (amendingDoc.referral) {
        basePayload.specialty_required = amendingDoc.referral.specialty_required;
        basePayload.reason_for_referral = amendingDoc.referral.reason_for_referral;
        basePayload.relevant_clinical_history = amendingDoc.referral.relevant_clinical_history;
        basePayload.requested_assessment_or_intervention = amendNotes || amendingDoc.referral.requested_assessment_or_intervention;
        basePayload.priority = amendingDoc.referral.priority;
      }
      await api.amendClinicalDocument(amendingDoc.id, basePayload);
      const msg = `Issued audited amendment preserving ${amendingDoc.document_reference} in Document History.`;
      setSuccessMsg(msg);
      emitAppToast(msg, 'success');
      setAmendingDoc(null);
      setAmendReason('');
      setAmendNotes('');
      amendHook.resetFormState();
      await loadExistingDocs();
    });
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-900">
            Post-Consultation Prescriptions, Lab Requests & Specialist Referrals
          </h4>
          <p className="text-xs text-slate-600">
            Issue multiple PDF clinical documents for {patientName || 'patient'} ({appointmentNumber || consultationId}) with electronic authentication & embedded QR code.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => addDraft('medication_prescription')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-700 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            <Pill className="h-3.5 w-3.5" /> + Medication Rx
          </button>
          <button
            type="button"
            onClick={() => addDraft('laboratory_request')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <FlaskConical className="h-3.5 w-3.5" /> + Lab Request
          </button>
          <button
            type="button"
            onClick={() => addDraft('imaging_request')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <FileText className="h-3.5 w-3.5" /> + Imaging Request
          </button>
          <button
            type="button"
            onClick={() => addDraft('specialist_referral')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Stethoscope className="h-3.5 w-3.5" /> + Specialist Referral
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">{error}</div>
      )}
      {successMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
          {successMsg}
        </div>
      )}

      {/* Draft Builders */}
      {drafts.map((draft, idx) => (
        <div key={draft.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-bold uppercase tracking-wide text-emerald-800">
              Document #{idx + 1}: {draft.document_type.replace(/_/g, ' ')}
            </span>
            <button
              type="button"
              onClick={() => removeDraft(draft.id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          </div>

          {draft.document_type === 'medication_prescription' && (
            <div className="space-y-3 text-xs">
              {/* Allergy Status & Patient Weight Banner */}
              <div className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">Allergy Status *:</span>
                    <button
                      type="button"
                      onClick={() => updateDraft(draft.id, { allergy_status: 'NKDA', allergens: '' })}
                      className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                        draft.allergy_status !== 'ALLERGIES_RECORDED'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      NKDA (No Known Allergies)
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraft(draft.id, { allergy_status: 'ALLERGIES_RECORDED' })}
                      className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${
                        draft.allergy_status === 'ALLERGIES_RECORDED'
                          ? 'bg-rose-700 text-white border-rose-800'
                          : 'bg-slate-100 text-slate-700 border-slate-300'
                      }`}
                    >
                      Allergies Recorded
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-slate-700">Weight (kg):</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="e.g. 65"
                      value={draft.patient_weight_kg || ''}
                      onChange={(e) =>
                        updateDraft(draft.id, {
                          patient_weight_kg: e.target.value ? parseFloat(e.target.value) : undefined,
                        })
                      }
                      className="w-20 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>

                {draft.allergy_status === 'ALLERGIES_RECORDED' && (
                  <div className="p-2 bg-rose-50 border border-rose-200 rounded text-rose-900 space-y-1">
                    <span className="font-bold block">Document Known Drug Allergens *:</span>
                    <input
                      type="text"
                      placeholder="e.g. Penicillin, Sulphonamides"
                      value={draft.allergens || ''}
                      onChange={(e) => updateDraft(draft.id, { allergens: e.target.value })}
                      className="w-full px-2.5 py-1 text-xs bg-white border border-rose-300 rounded"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Diagnosis / Clinical Indication *"
                  value={draft.diagnosis_indication || ''}
                  onChange={(e) => updateDraft(draft.id, { diagnosis_indication: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                />
                <input
                  type="text"
                  placeholder="General Clinical Instructions"
                  value={draft.general_instructions || ''}
                  onChange={(e) => updateDraft(draft.id, { general_instructions: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                />
              </div>

              {/* Antibiotic stewardship override prompt */}
              {(draft.medications || []).some((m) =>
                /amox|augmentin|cipro|azith|doxy|ceft|metronid|penicillin/i.test(m.medicine_name)
              ) &&
                /migraine|headache|hypertension|asthma|diabetes|sprain|insomnia|back pain/i.test(
                  draft.diagnosis_indication || ''
                ) && (
                  <div className="p-2.5 bg-amber-50 border border-amber-400 rounded-lg space-y-1.5 text-amber-950">
                    <span className="font-bold block text-xs">
                      Antimicrobial Stewardship: Antibiotic with Non-Infective Diagnosis
                    </span>
                    <p className="text-[11px] text-amber-900">
                      Document the clinical justification for prescribing an antibiotic for "{draft.diagnosis_indication}":
                    </p>
                    <input
                      type="text"
                      placeholder="Clinical justification for antibiotic (required for audit)..."
                      value={draft.stewardship_override_reason || ''}
                      onChange={(e) => updateDraft(draft.id, { stewardship_override_reason: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-300 rounded-lg text-slate-900"
                    />
                  </div>
                )}

              <input
                type="text"
                placeholder="Practitioner Notes (internal notes, separated from patient copy)"
                value={draft.practitioner_notes || ''}
                onChange={(e) => updateDraft(draft.id, { practitioner_notes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
              />

              {(draft.medications || []).map((med, mIdx) => (
                <div key={mIdx} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-4">
                  <input
                    type="text"
                    placeholder="Medication Name *"
                    value={med.medicine_name}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      meds[mIdx] = { ...meds[mIdx], medicine_name: e.target.value };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Strength (e.g. 500 mg) *"
                    value={med.strength}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      meds[mIdx] = { ...meds[mIdx], strength: e.target.value };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Dosage (e.g. 2 capsules) *"
                    value={med.dosage}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      const newDosage = e.target.value;
                      const newQty = calculateMedQty(newDosage, meds[mIdx].frequency, meds[mIdx].duration);
                      meds[mIdx] = { ...meds[mIdx], dosage: newDosage, quantity: newQty };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Route (Oral, IV...)"
                    value={med.route}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      meds[mIdx] = { ...meds[mIdx], route: e.target.value };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Frequency (e.g. Every 8 hours / TDS) *"
                    value={med.frequency}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      const newFreq = e.target.value;
                      const newQty = calculateMedQty(meds[mIdx].dosage, newFreq, meds[mIdx].duration);
                      meds[mIdx] = { ...meds[mIdx], frequency: newFreq, quantity: newQty };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Duration (e.g. 7 days) *"
                    value={med.duration}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      const newDur = e.target.value;
                      const newQty = calculateMedQty(meds[mIdx].dosage, meds[mIdx].frequency, newDur);
                      meds[mIdx] = { ...meds[mIdx], duration: newDur, quantity: newQty };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      placeholder="Quantity (Auto-calculated) *"
                      value={med.quantity}
                      onChange={(e) => {
                        const meds = [...(draft.medications || [])];
                        meds[mIdx] = { ...meds[mIdx], quantity: e.target.value };
                        updateDraft(draft.id, { medications: meds });
                      }}
                      className="w-full rounded border border-emerald-300 bg-emerald-50/50 px-2.5 py-1.5 font-bold text-emerald-950"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Refill instructions (0 for Antibiotics)"
                    value={med.refill_instructions || ''}
                    onChange={(e) => {
                      const meds = [...(draft.medications || [])];
                      meds[mIdx] = { ...meds[mIdx], refill_instructions: e.target.value };
                      updateDraft(draft.id, { medications: meds });
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => updateDraft(draft.id, { medications: [...(draft.medications || []), emptyMedication()] })}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add Another Medication Line
              </button>
            </div>
          )}

          {(draft.document_type === 'laboratory_request' || draft.document_type === 'imaging_request') && (
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Clinical Indication *"
                  value={draft.clinical_indication || ''}
                  onChange={(e) => updateDraft(draft.id, { clinical_indication: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 sm:col-span-2"
                />
                <select
                  value={draft.priority || 'Routine'}
                  onChange={(e) => updateDraft(draft.id, { priority: e.target.value as 'Routine' | 'Urgent' })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5"
                >
                  <option value="Routine">Priority: Routine</option>
                  <option value="Urgent">Priority: Urgent</option>
                </select>
              </div>
              {(draft.investigations || []).map((inv, iIdx) => (
                <div key={iIdx} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder={draft.document_type === 'imaging_request' ? 'Imaging / Scan Requested *' : 'Investigation / Test Requested *'}
                    value={inv.test_name}
                    onChange={(e) => {
                      const list = [...(draft.investigations || [])];
                      list[iIdx] = { ...list[iIdx], test_name: e.target.value };
                      updateDraft(draft.id, { investigations: list });
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Specimen / Modality (e.g. Whole Blood)"
                    value={inv.specimen_or_modality || ''}
                    onChange={(e) => {
                      const list = [...(draft.investigations || [])];
                      list[iIdx] = { ...list[iIdx], specimen_or_modality: e.target.value };
                      updateDraft(draft.id, { investigations: list });
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Specific test notes"
                    value={inv.notes || ''}
                    onChange={(e) => {
                      const list = [...(draft.investigations || [])];
                      list[iIdx] = { ...list[iIdx], notes: e.target.value };
                      updateDraft(draft.id, { investigations: list });
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1.5"
                  />
                </div>
              ))}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Relevant clinical notes"
                  value={draft.relevant_clinical_notes || ''}
                  onChange={(e) => updateDraft(draft.id, { relevant_clinical_notes: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5"
                />
                <input
                  type="text"
                  placeholder="Patient prep / additional instructions (e.g. 8-hour fast)"
                  value={draft.additional_instructions || ''}
                  onChange={(e) => updateDraft(draft.id, { additional_instructions: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  updateDraft(draft.id, {
                    investigations: [...(draft.investigations || []), { test_name: '', specimen_or_modality: '', notes: '' }],
                  })
                }
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add Another Investigation
              </button>
            </div>
          )}

          {(draft.document_type === 'specialist_referral' || draft.document_type === 'other_clinical_referral') && (
            <div className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              <input
                type="text"
                placeholder="Specialty Required (e.g. Cardiology, Endocrinology) *"
                value={draft.specialty_required || ''}
                onChange={(e) => updateDraft(draft.id, { specialty_required: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                placeholder="Preferred Referral Facility or Specialist (if known)"
                value={draft.preferred_facility_or_specialist || ''}
                onChange={(e) => updateDraft(draft.id, { preferred_facility_or_specialist: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <input
                type="text"
                placeholder="Working Diagnosis"
                value={draft.working_diagnosis || ''}
                onChange={(e) => updateDraft(draft.id, { working_diagnosis: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <select
                value={draft.priority || 'Routine'}
                onChange={(e) => updateDraft(draft.id, { priority: e.target.value as 'Routine' | 'Urgent' })}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              >
                <option value="Routine">Priority: Routine</option>
                <option value="Urgent">Priority: Urgent</option>
              </select>
              <textarea
                rows={2}
                placeholder="Reason for Referral *"
                value={draft.reason_for_referral || ''}
                onChange={(e) => updateDraft(draft.id, { reason_for_referral: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <textarea
                rows={2}
                placeholder="Relevant Clinical History"
                value={draft.relevant_clinical_history || ''}
                onChange={(e) => updateDraft(draft.id, { relevant_clinical_history: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              />
              <textarea
                rows={2}
                placeholder="Requested Assessment or Intervention *"
                value={draft.requested_assessment_or_intervention || ''}
                onChange={(e) => updateDraft(draft.id, { requested_assessment_or_intervention: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 sm:col-span-2"
              />
            </div>
          )}
        </div>
      ))}

      {drafts.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handlePreviewBeforeSigning}
            disabled={loadingPreview}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
          >
            {loadingPreview ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Preview Before Signing ({drafts.length})
          </button>
          <button
            type="button"
            onClick={handleSignAndIssueAll}
            disabled={issuing}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {issuing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck2 className="h-4 w-4" />}
            Sign & Issue Official PDF(s)
          </button>
        </div>
      )}

      {/* Issued Documents for this Consultation */}
      {!loadingExisting && issuedDocs.length > 0 && (
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Issued Clinical Documents ({issuedDocs.length})
          </p>
          <div className="space-y-2">
            {issuedDocs.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-semibold text-emerald-800">{doc.document_reference}</span>
                  <span className="ml-2 font-semibold text-slate-900">{doc.title}</span>
                  <p className="text-slate-500">
                    v{doc.version} · Status: {doc.status} · Results: {doc.results_status}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingDoc(doc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      amendHook.resetFormState();
                      setAmendingDoc(doc);
                      setAmendReason('');
                      setAmendNotes('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Amend (Audit)
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Modal Before Signing */}
      {previews && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="flex w-full flex-col rounded-xl border border-slate-200 bg-white shadow-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
              <h3 className="text-sm font-bold text-slate-900">Pre-Signature Clinical Document Preview ({previews.length})</h3>
              <button type="button" onClick={() => setPreviews(null)} className="rounded p-1 text-slate-500 hover:bg-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs">
              {previews.map((p, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                  <p className="font-mono font-semibold text-emerald-800">
                    DRAFT · {p.document.document_reference} · Verify Code {p.document.verification_code}
                  </p>
                  <p className="text-sm font-bold text-slate-900">{p.document.title}</p>
                  <p className="text-slate-600">
                    Patient: {p.document.patient_name} · Practitioner: {p.document.practitioner_signature}
                  </p>
                  {p.prescription && (
                    <p className="text-slate-700">
                      Medications: {p.prescription.medications.map((m: any) => `${m.medicine_name} ${m.strength} (${m.dosage} ${m.frequency})`).join('; ')}
                    </p>
                  )}
                  {p.lab_request && (
                    <p className="text-slate-700">
                      Investigations ({p.lab_request.priority}): {p.lab_request.investigations.map((i: any) => i.test_name).join(', ')}
                    </p>
                  )}
                  {p.referral && (
                    <p className="text-slate-700">
                      Referral to {p.referral.specialty_required}: {p.referral.reason_for_referral}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setPreviews(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Edit Drafts
              </button>
              <button
                type="button"
                onClick={handleSignAndIssueAll}
                disabled={issuing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <FileCheck2 className="h-4 w-4" /> Confirm Sign & Issue PDF(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Audited Amendment Modal */}
      {amendingDoc && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="w-full rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4 max-w-[calc(100vw-1rem)] sm:max-w-lg max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <h3 className="text-sm font-bold text-slate-900">Issue Audited Amendment ({amendingDoc.document_reference})</h3>
            <p className="text-xs text-slate-600">
              Original v{amendingDoc.version} remains permanently preserved in Document History for Kenya DPA audit compliance.
            </p>
            <form ref={amendHook.formRef} onSubmit={handleAmendSubmit} noValidate className="space-y-3 text-xs">
              <FormBannerError message={amendHook.fieldErrors.form} />
              <div>
                <label className="block font-semibold text-slate-700">Clinical Amendment Reason *</label>
                <input
                  type="text"
                  name="amend_reason"
                  value={amendReason}
                  onChange={(e) => {
                    amendHook.clearFieldError('amend_reason');
                    setAmendReason(e.target.value);
                  }}
                  placeholder="e.g. Adjusted dosage frequency based on allergy check"
                  className={getInputErrorClass(amendHook.fieldErrors.amend_reason, 'mt-1 w-full rounded-lg border px-3 py-2 text-sm')}
                />
                <FormFieldError message={amendHook.fieldErrors.amend_reason} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700">Updated Clinical / Instructions Note</label>
                <textarea
                  rows={2}
                  value={amendNotes}
                  onChange={(e) => setAmendNotes(e.target.value)}
                  placeholder="Updated instructions for the new version..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAmendingDoc(null)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={amendHook.isSubmitting}
                  isSlow={amendHook.isSlow}
                  label="Issue Amended Version"
                  loadingLabel="Saving..."
                  className="rounded-lg bg-amber-700 px-3.5 py-2 font-semibold text-white hover:bg-amber-800"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingDoc && <ClinicalDocumentViewModal doc={viewingDoc} onClose={() => setViewingDoc(null)} />}
    </div>
  );
};

// ============================================================================
// 2. CONSOLIDATED PRACTITIONER CLINICAL RESULTS INBOX & ESCALATION WORKFLOW
// ============================================================================
export const PractitionerClinicalResultsInbox: React.FC<{ facilityId: string }> = ({ facilityId }) => {
  const reviewHook = useCreateForm<'escalation_reason' | 'clinical_notes' | 'interpretation_guidance'>();
  const [items, setItems] = useState<any[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [mineOnly, setMineOnly] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'Practitioner Reviewing' | 'Further Action Required' | 'Follow-up Recommended' | 'Review Completed'>('Review Completed');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [interpretationGuidance, setInterpretationGuidance] = useState('');
  const [nextStepGuidance, setNextStepGuidance] = useState('');
  const [abnormalFlag, setAbnormalFlag] = useState<'normal' | 'abnormal' | 'critical_urgent'>('normal');
  const [escalationReason, setEscalationReason] = useState('');
  const [followUpRequired, setFollowUpRequired] = useState(false);
  const [followUpDate, setFollowUpDate] = useState('');
  const [showFollowUpIssuer, setShowFollowUpIssuer] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInbox = async () => {
    setLoading(true);
    try {
      const res = await api.getPractitionerResultsInbox(facilityId, mineOnly);
      setItems(res.items || []);
      setPendingCount(res.pending_review_count || 0);
    } catch (err: any) {
      setError(sanitizeFriendlyErrorMessage(err?.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (facilityId) loadInbox();
  }, [facilityId, mineOnly]);

  const openReviewModal = (item: any) => {
    reviewHook.resetFormState();
    setSelectedItem(item);
    setReviewStatus('Review Completed');
    setClinicalNotes('');
    setInterpretationGuidance('');
    setNextStepGuidance('');
    setAbnormalFlag('normal');
    setEscalationReason('');
    setFollowUpRequired(false);
    setFollowUpDate('');
    setShowFollowUpIssuer(null);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const ok = reviewHook.validateFields([
      ...(abnormalFlag === 'critical_urgent'
        ? [{ field: 'escalation_reason' as const, value: escalationReason, required: true }]
        : []),
      { field: 'clinical_notes', value: clinicalNotes, required: true },
      { field: 'interpretation_guidance', value: interpretationGuidance, required: true },
    ]);
    if (!ok) return;

    setError(null);
    await reviewHook.runSubmit(async () => {
      const escalated = abnormalFlag === 'critical_urgent' || (abnormalFlag === 'abnormal' && escalationReason.trim().length > 0);
      await api.submitPractitionerResultsReview(selectedItem.upload.id, {
        review_status: escalated ? 'Further Action Required' : reviewStatus,
        clinical_notes: clinicalNotes,
        interpretation_guidance: interpretationGuidance,
        next_step_guidance: nextStepGuidance || undefined,
        abnormal_flag: abnormalFlag,
        escalation_triggered: escalated,
        escalation_reason: escalationReason || undefined,
        follow_up_required_before_advice: followUpRequired,
        follow_up_recommended_date: followUpDate || undefined,
      });
      const msg = escalated
        ? `Urgent escalation review recorded for ${selectedItem.document?.document_reference}. Patient notified immediately.`
        : `Clinical results review saved for ${selectedItem.document?.document_reference}.`;
      setFeedback(msg);
      emitAppToast(msg, 'success');
      setSelectedItem(null);
      reviewHook.resetFormState();
      loadInbox();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">Clinical Results Inbox</h3>
            {pendingCount > 0 && (
              <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                NEW CLINICAL RESULTS AWAITING REVIEW ({pendingCount})
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Review patient-submitted external lab/imaging reports and partner facility reports linked back to original consultations.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} className="rounded border-slate-300" />
            Assigned to Me Only
          </label>
          <button
            type="button"
            onClick={loadInbox}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-900">{feedback}</div>
      )}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-900">{error}</div>}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-700" /> Loading clinical results queue...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          No patient-submitted or partner facility clinical results in this queue yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const u = item.upload;
            const doc = item.document;
            const appt = item.original_consultation;
            const isPending = u.sent_to_practitioner && u.status === 'Awaiting Practitioner Review';

            return (
              <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-emerald-800">{doc?.document_reference || u.document_reference}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-900">{u.patient_name}</span>
                      <span>·</span>
                      <span className="font-semibold text-amber-800">{u.classification_label}</span>
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">
                      {u.result_document_type} — {u.external_facility_name} ({u.service_date})
                    </h4>
                    <p className="text-xs text-slate-600">
                      Original Consultation: {appt?.appointment_number || u.consultation_id} ({appt?.scheduled_date || ''}) · Referring Clinician: {u.practitioner_name}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`text-xs font-bold ${isPending ? 'text-amber-700' : 'text-emerald-800'}`}>
                      {isPending ? 'NEW CLINICAL RESULTS AWAITING REVIEW' : u.status}
                    </span>
                  </div>
                </div>

                {u.patient_question && (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <span className="font-semibold">Patient Question:</span> "{u.patient_question}"
                    {u.follow_up_requested ? ' · (Follow-up consultation requested)' : ''}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                  <div className="flex flex-wrap gap-2">
                    {(u.files || []).map((f: any) => (
                      <a
                        key={f.id}
                        href={f.signed_download_url}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50"
                      >
                        <FileText className="h-3.5 w-3.5" /> {f.file_name}
                      </a>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openReviewModal(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 font-semibold text-white hover:bg-emerald-800"
                    >
                      <UserCheck className="h-3.5 w-3.5" /> Review & Send Interpretation
                    </button>
                    {appt?.id && (
                      <button
                        type="button"
                        onClick={() => setShowFollowUpIssuer(showFollowUpIssuer === appt.id ? null : appt.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" /> Issue Follow-up Rx / Lab / Referral
                      </button>
                    )}
                  </div>
                </div>

                {showFollowUpIssuer === appt?.id && (
                  <div className="pt-2">
                    <ConsultationPostIssuanceBuilder
                      consultationId={appt.id}
                      appointmentNumber={appt.appointment_number}
                      patientName={u.patient_name}
                      sourceContext="results_review"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Practitioner Review & Escalation Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-slate-900/60 items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
          <div className="flex w-full flex-col rounded-xl border border-slate-200 bg-white shadow-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
            <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Clinical Results Review — {selectedItem.upload.patient_name}
                </h3>
                <p className="text-xs text-slate-600">
                  Document {selectedItem.document?.document_reference} · Consultation {selectedItem.original_consultation?.appointment_number}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedItem(null)} className="rounded p-1.5 text-slate-500 hover:bg-slate-200">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form ref={reviewHook.formRef} onSubmit={handleReviewSubmit} noValidate className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <FormBannerError message={reviewHook.fieldErrors.form} />
              {selectedItem.original_consultation && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                  <p className="font-bold text-slate-900">Original Consultation Context</p>
                  <p className="text-slate-700">Complaint: {selectedItem.original_consultation.chief_complaint || 'Consult evaluated'}</p>
                  {selectedItem.original_consultation.customer_summary && (
                    <p className="text-slate-700">Summary: {selectedItem.original_consultation.customer_summary}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-700">Clinical Finding Severity / Flag *</label>
                  <select
                    value={abnormalFlag}
                    onChange={(e) => {
                      reviewHook.clearFieldError('escalation_reason');
                      setAbnormalFlag(e.target.value as any);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="normal">Normal / Expected Findings</option>
                    <option value="abnormal">Abnormal (Needs Clinical Attention)</option>
                    <option value="critical_urgent">CRITICAL / URGENT ESCALATION</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700">Review Outcome Status *</label>
                  <select
                    value={reviewStatus}
                    onChange={(e) => setReviewStatus(e.target.value as any)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Practitioner Reviewing">Practitioner Reviewing</option>
                    <option value="Follow-up Recommended">Follow-up Recommended</option>
                    <option value="Further Action Required">Further Action Required</option>
                    <option value="Review Completed">Review Completed</option>
                  </select>
                </div>
              </div>

              {(abnormalFlag === 'abnormal' || abnormalFlag === 'critical_urgent') && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-2">
                  <p className="inline-flex items-center gap-1.5 font-bold text-red-900">
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                    Abnormal / Critical Results Escalation Workflow
                  </p>
                  <input
                    type="text"
                    name="escalation_reason"
                    value={escalationReason}
                    onChange={(e) => {
                      reviewHook.clearFieldError('escalation_reason');
                      setEscalationReason(e.target.value);
                    }}
                    placeholder="Document abnormal finding & escalation reason (triggers urgent patient notification + SMS alert)"
                    className={getInputErrorClass(reviewHook.fieldErrors.escalation_reason, 'w-full rounded-lg border bg-white px-3 py-2 text-xs text-slate-900')}
                  />
                  <FormFieldError message={reviewHook.fieldErrors.escalation_reason} />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700">Practitioner Clinical Review Notes *</label>
                <textarea
                  rows={2}
                  name="clinical_notes"
                  value={clinicalNotes}
                  onChange={(e) => {
                    reviewHook.clearFieldError('clinical_notes');
                    setClinicalNotes(e.target.value);
                  }}
                  placeholder="Record clinical findings observed in uploaded report..."
                  className={getInputErrorClass(reviewHook.fieldErrors.clinical_notes, 'mt-1 w-full rounded-lg border px-3 py-2 text-sm')}
                />
                <FormFieldError message={reviewHook.fieldErrors.clinical_notes} />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Patient-Friendly Interpretation & Guidance *</label>
                <textarea
                  rows={2}
                  name="interpretation_guidance"
                  value={interpretationGuidance}
                  onChange={(e) => {
                    reviewHook.clearFieldError('interpretation_guidance');
                    setInterpretationGuidance(e.target.value);
                  }}
                  placeholder="Clear explanation and guidance the patient will see in their dashboard..."
                  className={getInputErrorClass(reviewHook.fieldErrors.interpretation_guidance, 'mt-1 w-full rounded-lg border px-3 py-2 text-sm')}
                />
                <FormFieldError message={reviewHook.fieldErrors.interpretation_guidance} />
              </div>

              <div>
                <label className="block font-semibold text-slate-700">Next Step Guidance (Optional)</label>
                <input
                  type="text"
                  value={nextStepGuidance}
                  onChange={(e) => setNextStepGuidance(e.target.value)}
                  placeholder="e.g. Continue therapy for 5 days, repeat FBC in 2 weeks"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={followUpRequired}
                    onChange={(e) => setFollowUpRequired(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  Require follow-up consultation before definitive advice
                </label>
                {followUpRequired && (
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <FormSubmitButton
                  isSubmitting={reviewHook.isSubmitting}
                  isSlow={reviewHook.isSlow}
                  label="Submit Clinical Review & Notify Patient"
                  loadingLabel="Saving..."
                  icon={<CheckCircle2 className="h-4 w-4" />}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. PARTNER FACILITY RECEIVING DESK (LABS, IMAGING, SPECIALISTS & PHARMACIES)
// ============================================================================
export const PartnerReferralReceivingDesk: React.FC<{ facilityId: string }> = ({ facilityId }) => {
  const [incoming, setIncoming] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messageTargetId, setMessageTargetId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportSummary, setReportSummary] = useState('');
  const [reportFiles, setReportFiles] = useState<Array<{ file_name: string; mime_type: string; data_base64: string }>>([]);

  const loadIncoming = async () => {
    setLoading(true);
    try {
      const res = await api.getPartnerFacilityIncomingReferrals(facilityId);
      setIncoming(res.incoming || []);
    } catch (err: any) {
      setError(err.message || 'Unable to load partner facility receiving queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (facilityId) loadIncoming();
  }, [facilityId]);

  const handleAction = async (
    subId: string,
    action: 'acknowledge' | 'accept_referral' | 'decline_referral' | 'update_status',
    statusUpdate?: 'In Progress' | 'Fulfilled'
  ) => {
    setError(null);
    try {
      const res = await api.respondToIncomingReferral(subId, {
        action,
        status_update: statusUpdate,
        message:
          action === 'acknowledge'
            ? 'Facility acknowledged receipt of clinical document.'
            : action === 'accept_referral'
              ? 'Specialist accepted referral for evaluation.'
              : action === 'decline_referral'
                ? 'Specialist unable to accept referral at this time.'
                : `Status updated to ${statusUpdate}.`,
      });
      setFeedback(`Updated tracking ${res.submission.tracking_id} to ${res.submission.status}.`);
      loadIncoming();
    } catch (err: any) {
      setError(err.message || 'Failed to respond.');
    }
  };

  const handleSendMessage = async (subId: string) => {
    if (!messageText.trim()) return;
    try {
      await api.respondToIncomingReferral(subId, { action: 'message_patient', message: messageText.trim() });
      setMessageTargetId(null);
      setMessageText('');
      setFeedback('Message sent securely to patient.');
      loadIncoming();
    } catch (err: any) {
      setError(err.message || 'Could not send message.');
    }
  };

  const handleReportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const out: Array<{ file_name: string; mime_type: string; data_base64: string }> = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(f);
      });
      out.push({ file_name: f.name, mime_type: f.type || 'application/pdf', data_base64: dataUrl });
    }
    setReportFiles(out);
  };

  const handleUploadReport = async (subId: string) => {
    if (reportFiles.length === 0) return;
    try {
      await api.respondToIncomingReferral(subId, {
        action: 'upload_report',
        report_summary: reportSummary || 'Completed diagnostic / specialist report uploaded.',
        report_files: reportFiles,
      });
      setReportTargetId(null);
      setReportSummary('');
      setReportFiles([]);
      setFeedback('Service report uploaded and shared with patient.');
      loadIncoming();
    } catch (err: any) {
      setError(err.message || 'Could not upload report.');
    }
  };

  return (
    <div className="space-y-4">
      <PartnerDocumentQrVerifierCard />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Incoming Clinical Referrals, Lab & Imaging Desk</h3>
          <p className="text-xs text-slate-600">
            Acknowledge patient-shared referrals, communicate updates, accept/decline specialist referrals, and upload completed reports.
          </p>
        </div>
        <button
          type="button"
          onClick={loadIncoming}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Refresh Queue
        </button>
      </div>

      {feedback && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">{feedback}</div>}
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">{error}</div>}

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">Loading incoming submissions...</div>
      ) : incoming.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          No active patient-shared prescriptions, lab requests, or specialist referrals assigned to this facility.
        </div>
      ) : (
        <div className="space-y-3">
          {incoming.map((row) => {
            const { submission: sub, document: doc, lab_request: labReq, referral } = row;
            return (
              <div key={sub.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-emerald-800">{sub.tracking_id}</span>
                      <span>·</span>
                      <span className="font-mono text-slate-600">{doc.document_reference}</span>
                      <span>·</span>
                      <span className="font-semibold text-slate-900">{doc.patient_name}</span>
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-slate-900">{doc.title}</h4>
                    <p className="text-slate-600">
                      Issued by {doc.practitioner_name} ({doc.practitioner_reg_number}) · {doc.issuing_facility_name}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-800">{sub.status}</span>
                </div>

                {labReq && (
                  <p className="rounded-lg bg-slate-50 p-2.5 text-slate-700">
                    <strong>Requested Tests ({labReq.priority}):</strong> {labReq.investigations.map((i: any) => i.test_name).join(', ')} · Indication: {labReq.clinical_indication}
                  </p>
                )}
                {referral && (
                  <p className="rounded-lg bg-slate-50 p-2.5 text-slate-700">
                    <strong>Referral ({referral.specialty_required}):</strong> {referral.reason_for_referral} · Requested: {referral.requested_assessment_or_intervention}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-2.5">
                  <a
                    href={doc.signed_download_url}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Download Official PDF
                  </a>
                  {sub.status === 'Submitted to Partner Facility' && (
                    <button
                      type="button"
                      onClick={() => handleAction(sub.id, 'acknowledge')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Acknowledge Receipt
                    </button>
                  )}
                  {doc.document_type === 'specialist_referral' && sub.status !== 'Fulfilled' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAction(sub.id, 'accept_referral')}
                        className="rounded-lg border border-emerald-700 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        Accept Referral
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAction(sub.id, 'decline_referral')}
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-semibold text-red-800 hover:bg-red-100"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {sub.status !== 'Fulfilled' && (
                    <button
                      type="button"
                      onClick={() => handleAction(sub.id, 'update_status', 'In Progress')}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Mark In Progress
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMessageTargetId(messageTargetId === sub.id ? null : sub.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Message Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTargetId(reportTargetId === sub.id ? null : sub.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload Service Report
                  </button>
                </div>

                {messageTargetId === sub.id && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={messageText}
                      onChange={(e) => setMessageText(e.target.value)}
                      placeholder="Write instructions or schedule options to patient..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendMessage(sub.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white"
                    >
                      <Send className="h-3.5 w-3.5" /> Send
                    </button>
                  </div>
                )}

                {reportTargetId === sub.id && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <input
                      type="text"
                      value={reportSummary}
                      onChange={(e) => setReportSummary(e.target.value)}
                      placeholder="Service report summary..."
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                    />
                    <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" onChange={handleReportFileSelect} className="block text-xs" />
                    <button
                      type="button"
                      onClick={() => handleUploadReport(sub.id)}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white"
                    >
                      Submit Facility Report & Fulfil
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
