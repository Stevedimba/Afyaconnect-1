import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Pill,
  Plus,
  Trash2,
  ShieldAlert,
  Calculator,
  Lock,
} from 'lucide-react';

export interface StructuredMedicationRow {
  medicine_name: string;
  brand_name?: string;
  strength: string;
  dosage_form: string;
  dose_amount: number;
  dose_unit: string;
  route: string;
  frequency: string;
  timing?: string;
  duration_value: number;
  duration_unit: 'days' | 'weeks' | 'months';
  indication?: string;
  patient_instructions?: string;
  warnings?: string;
  prn_max_doses_24h?: number;
  substitution_allowed: boolean;
  quantity: number;
  refills_count: number;
  refill_expiry_date?: string;
}

export interface PrescriptionSafetyFormData {
  allergy_status: 'NKDA' | 'ALLERGIES_RECORDED' | '';
  allergens: string;
  allergy_severity?: 'MILD' | 'MODERATE' | 'SEVERE' | 'LIFE_THREATENING';
  patient_weight_kg?: number;
  diagnosis_indication: string;
  general_instructions: string;
  internal_notes?: string;
  late_signing_reason?: string;
  stewardship_override_reason?: string;
  controlled_drug_pin?: string;
  medications: StructuredMedicationRow[];
}

interface Props {
  initialData?: Partial<PrescriptionSafetyFormData>;
  patientAge?: number;
  patientDob?: string;
  consultationDate?: string;
  isSubmitting?: boolean;
  submitButtonLabel?: string;
  onSubmit: (data: PrescriptionSafetyFormData) => void;
  onCancel?: () => void;
}

const DOSAGE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Suspension',
  'Injection',
  'Ointment',
  'Cream',
  'Inhaler',
  'Eye Drops',
  'Ear Drops',
  'Suppository',
  'Solution',
];

const ROUTES = [
  'Oral',
  'Intravenous (IV)',
  'Intramuscular (IM)',
  'Subcutaneous (SC)',
  'Inhalation',
  'Topical',
  'Ophthalmic',
  'Otic',
  'Rectal',
  'Sublingual',
];

const FREQUENCIES = [
  { value: 'once_daily', label: 'Once daily (OD) - 1x/day', multiplier: 1 },
  { value: 'twice_daily', label: 'Twice daily (BD / BID) - 2x/day', multiplier: 2 },
  { value: 'three_times_daily', label: 'Three times daily (TDS / TID) - 3x/day', multiplier: 3 },
  { value: 'four_times_daily', label: 'Four times daily (QDS / QID) - 4x/day', multiplier: 4 },
  { value: 'every_8_hours', label: 'Every 8 hours (q8h) - 3x/day', multiplier: 3 },
  { value: 'every_6_hours', label: 'Every 6 hours (q6h) - 4x/day', multiplier: 4 },
  { value: 'every_12_hours', label: 'Every 12 hours (q12h) - 2x/day', multiplier: 2 },
  { value: 'at_bedtime', label: 'At bedtime (nocte) - 1x/day', multiplier: 1 },
  { value: 'as_needed', label: 'As needed (PRN)', multiplier: 1 },
];

export const createBlankMedicationRow = (): StructuredMedicationRow => ({
  medicine_name: '',
  brand_name: '',
  strength: '500 mg',
  dosage_form: 'Capsule',
  dose_amount: 1,
  dose_unit: 'capsules',
  route: 'Oral',
  frequency: 'three_times_daily',
  timing: 'After food',
  duration_value: 7,
  duration_unit: 'days',
  indication: '',
  patient_instructions: '',
  warnings: '',
  prn_max_doses_24h: undefined,
  substitution_allowed: true,
  quantity: 21,
  refills_count: 0,
});

export const StructuredPrescriptionForm: React.FC<Props> = ({
  initialData,
  patientAge,
  patientDob,
  consultationDate,
  isSubmitting = false,
  submitButtonLabel = 'Sign & Issue Official Prescription',
  onSubmit,
  onCancel,
}) => {
  const [formData, setFormData] = useState<PrescriptionSafetyFormData>({
    allergy_status: initialData?.allergy_status || '',
    allergens: initialData?.allergens || '',
    allergy_severity: initialData?.allergy_severity || 'MODERATE',
    patient_weight_kg: initialData?.patient_weight_kg,
    diagnosis_indication: initialData?.diagnosis_indication || '',
    general_instructions: initialData?.general_instructions || '',
    internal_notes: initialData?.internal_notes || '',
    late_signing_reason: initialData?.late_signing_reason || '',
    stewardship_override_reason: initialData?.stewardship_override_reason || '',
    controlled_drug_pin: initialData?.controlled_drug_pin || '',
    medications:
      initialData?.medications && initialData.medications.length > 0
        ? initialData.medications
        : [createBlankMedicationRow()],
  });

  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Calculate age if DOB provided
  const computedAge = patientAge ?? (patientDob ? Math.floor((Date.now() - new Date(patientDob).getTime()) / (365.25 * 24 * 3600 * 1000)) : undefined);
  const isMinor = computedAge !== undefined && computedAge < 18;

  // Check if late signing (> 24 hours)
  const isLateSigning = (() => {
    if (!consultationDate) return false;
    const cTime = new Date(consultationDate).getTime();
    if (isNaN(cTime)) return false;
    return (Date.now() - cTime) > 24 * 3600 * 1000;
  })();

  // Antibiotic stewardship detection
  const hasAntibiotic = formData.medications.some((m) =>
    /amox|augmentin|cipro|azith|doxy|ceft|metronid|penicillin|erythro|clarith/i.test(m.medicine_name)
  );
  const isNonInfectiveDiagnosis = /migraine|headache|hypertension|asthma|diabetes|sprain|insomnia|gerd|reflux|back pain|anxiety|depression/i.test(
    formData.diagnosis_indication
  );
  const requiresStewardshipOverride = hasAntibiotic && isNonInfectiveDiagnosis;

  // Controlled drug detection
  const hasControlledDrug = formData.medications.some((m) =>
    /tramadol|morphine|fentanyl|diazepam|lorazepam|codeine|oxycodone|pethidine|ketamine/i.test(m.medicine_name)
  );

  // Penicillin allergy cross-check
  const hasPenicillinAllergy =
    formData.allergy_status === 'ALLERGIES_RECORDED' &&
    /penicillin|amox|ampicillin|beta-lactam/i.test(formData.allergens);
  const prescribesPenicillin = formData.medications.some((m) =>
    /amox|ampicillin|augmentin|penicillin|cloxacillin|piperacillin/i.test(m.medicine_name)
  );
  const allergyConflict = hasPenicillinAllergy && prescribesPenicillin;

  const calculateRowQuantity = (row: StructuredMedicationRow): number => {
    const freq = FREQUENCIES.find((f) => f.value === row.frequency);
    const dailyDoses = freq ? freq.multiplier : 1;
    let days = row.duration_value;
    if (row.duration_unit === 'weeks') days *= 7;
    if (row.duration_unit === 'months') days *= 30;
    return Math.max(1, row.dose_amount * dailyDoses * days);
  };

  const updateMedication = (index: number, patch: Partial<StructuredMedicationRow>) => {
    setFormData((prev) => {
      const nextMeds = [...prev.medications];
      const updated = { ...nextMeds[index], ...patch };
      // Auto-recalculate quantity when dose, frequency, or duration changes
      if (
        patch.dose_amount !== undefined ||
        patch.frequency !== undefined ||
        patch.duration_value !== undefined ||
        patch.duration_unit !== undefined
      ) {
        updated.quantity = calculateRowQuantity(updated);
      }
      nextMeds[index] = updated;
      return { ...prev, medications: nextMeds };
    });
  };

  const addMedicationRow = () => {
    setFormData((prev) => ({
      ...prev,
      medications: [...prev.medications, createBlankMedicationRow()],
    }));
  };

  const removeMedicationRow = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      medications: prev.medications.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: string[] = [];

    if (!formData.diagnosis_indication.trim()) {
      errors.push('Diagnosis / Clinical Indication is mandatory.');
    }

    if (!formData.allergy_status) {
      errors.push('Allergy status verification is mandatory (Select NKDA or Record Allergies).');
    } else if (formData.allergy_status === 'ALLERGIES_RECORDED' && !formData.allergens.trim()) {
      errors.push('Allergen details are required when allergies are recorded.');
    }

    if (allergyConflict) {
      errors.push(
        'CONTRAINDICATION: Patient has a recorded Penicillin allergy and cannot be prescribed Penicillin/Amoxicillin.'
      );
    }

    if (isMinor && (!formData.patient_weight_kg || formData.patient_weight_kg <= 0)) {
      errors.push('Patient weight in kg is mandatory for pediatric patients (< 18 years).');
    }

    if (isLateSigning && !formData.late_signing_reason?.trim()) {
      errors.push('Consultation took place > 24 hours ago; documented late-signing reason is mandatory.');
    }

    if (requiresStewardshipOverride && !formData.stewardship_override_reason?.trim()) {
      errors.push('Documented clinical justification is required to prescribe an antibiotic for a non-infective diagnosis.');
    }

    if (hasControlledDrug && !formData.controlled_drug_pin?.trim()) {
      errors.push('Controlled drug prescribers must enter their 4-digit security PIN for secondary authentication.');
    }

    formData.medications.forEach((med, idx) => {
      const num = idx + 1;
      if (!med.medicine_name.trim()) errors.push(`Medication #${num}: Medicine name is required.`);
      if (!med.strength.trim()) errors.push(`Medication #${num}: Strength is required.`);
      if (med.dose_amount <= 0) errors.push(`Medication #${num}: Dose amount must be greater than zero.`);
      if (med.duration_value <= 0) errors.push(`Medication #${num}: Duration must be greater than zero.`);
      if (med.frequency === 'as_needed' && (!med.prn_max_doses_24h || med.prn_max_doses_24h <= 0)) {
        errors.push(`Medication #${num}: PRN (as needed) frequency requires maximum doses in 24 hours.`);
      }

      // Antibiotic refills check
      const isAnti = /amox|augmentin|cipro|azith|doxy|ceft|metronid|penicillin|erythro|clarith/i.test(med.medicine_name);
      if (isAnti && med.refills_count > 0) {
        errors.push(`Medication #${num}: Antibiotic refills are strictly prohibited under national antimicrobial stewardship.`);
      }

      // Quantity calculation verification
      const expectedQty = calculateRowQuantity(med);
      if (med.quantity !== expectedQty) {
        errors.push(
          `Medication #${num}: Quantity mismatch. Entered ${med.quantity}, but dose calculation requires ${expectedQty} ${med.dose_unit}.`
        );
      }
    });

    setValidationErrors(errors);

    if (errors.length > 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    onSubmit(formData);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Validation Errors Header */}
      {validationErrors.length > 0 && (
        <div className="p-4 bg-rose-50 border-2 border-rose-600 rounded-xl space-y-1.5 text-rose-950">
          <div className="flex items-center gap-2 font-bold text-rose-900 text-sm">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
            <span>Prescription Signing Blocked ({validationErrors.length} safety check{validationErrors.length > 1 ? 's' : ''} failed)</span>
          </div>
          <ul className="list-disc list-inside text-xs space-y-1 font-medium text-rose-900 pl-1">
            {validationErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* SECTION 1: Patient Safety & Allergy Status (MANDATORY) */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-slate-900">1. Mandatory Clinical Safety & Allergy Check</h4>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            KMPDC & Pharmacy Poisons Board Compliant
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Allergy Status Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              Patient Allergy Status <span className="text-rose-600">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormData((p) => ({ ...p, allergy_status: 'NKDA', allergens: '' }))}
                className={`py-2 px-3 text-xs font-bold rounded-lg border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  formData.allergy_status === 'NKDA'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                NKDA (No Known Allergies)
              </button>
              <button
                type="button"
                onClick={() => setFormData((p) => ({ ...p, allergy_status: 'ALLERGIES_RECORDED' }))}
                className={`py-2 px-3 text-xs font-bold rounded-lg border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  formData.allergy_status === 'ALLERGIES_RECORDED'
                    ? 'bg-rose-700 text-white border-rose-800 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                Allergies Recorded
              </button>
            </div>

            {formData.allergy_status === 'ALLERGIES_RECORDED' && (
              <div className="p-3 bg-rose-50 border border-rose-300 rounded-lg space-y-2">
                <div>
                  <label className="block text-[11px] font-bold text-rose-950 mb-1">
                    Known Drug Allergens <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.allergens}
                    onChange={(e) => setFormData((p) => ({ ...p, allergens: e.target.value }))}
                    placeholder="e.g. Penicillin, Sulphonamides, Aspirin"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-rose-300 rounded-lg text-slate-900 focus:outline-rose-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-rose-950 mb-1">Severity</label>
                  <select
                    value={formData.allergy_severity}
                    onChange={(e) => setFormData((p) => ({ ...p, allergy_severity: e.target.value as any }))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-rose-300 rounded-lg text-slate-900"
                  >
                    <option value="MILD">Mild (Rash, itching)</option>
                    <option value="MODERATE">Moderate (Urticaria, wheezing)</option>
                    <option value="SEVERE">Severe (Facial swelling, dyspnea)</option>
                    <option value="LIFE_THREATENING">Life-Threatening (Anaphylaxis)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Patient Weight & Minor Flag */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-800">
                Patient Weight (kg) {isMinor && <span className="text-rose-600">*</span>}
              </label>
              {isMinor && (
                <span className="text-[10px] font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded-full border border-rose-300">
                  Pediatric ({computedAge}y) - Weight Mandatory
                </span>
              )}
            </div>
            <input
              type="number"
              step="0.1"
              min="0.5"
              max="300"
              value={formData.patient_weight_kg || ''}
              onChange={(e) =>
                setFormData((p) => ({ ...p, patient_weight_kg: e.target.value ? parseFloat(e.target.value) : undefined }))
              }
              placeholder={isMinor ? 'Required for pediatric dose calculation (kg)' : 'e.g. 70 kg (optional for adult)'}
              className={`w-full px-3 py-2 text-xs border rounded-lg ${
                isMinor && !formData.patient_weight_kg
                  ? 'border-rose-400 bg-rose-50/50'
                  : 'border-slate-300 bg-white'
              }`}
            />
            <p className="text-[11px] text-slate-700">
              Required for all patients under 18 years, aminoglycosides, and weight-based regimens.
            </p>
          </div>
        </div>

        {/* Allergy Conflict Banner */}
        {allergyConflict && (
          <div className="p-3 bg-red-100 border-2 border-red-600 rounded-lg text-red-950 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-red-950">HARD STOP - ALLERGY CONTRAINDICATION</p>
              <p className="text-xs text-red-900">
                Patient has recorded Penicillin allergy: "{formData.allergens}". You have prescribed a penicillin-class antibiotic. This combination is strictly blocked.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2: Clinical Indication & Encounter Context */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
          <Pill className="w-4 h-4 text-emerald-700" />
          <h4 className="text-sm font-bold text-slate-900">2. Diagnosis & General Directions</h4>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">
              Diagnosis / Clinical Indication <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={formData.diagnosis_indication}
              onChange={(e) => setFormData((p) => ({ ...p, diagnosis_indication: e.target.value }))}
              placeholder="e.g. Acute bacterial sinusitis / Mild migraine"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800 mb-1">General Patient Instructions</label>
            <input
              type="text"
              value={formData.general_instructions}
              onChange={(e) => setFormData((p) => ({ ...p, general_instructions: e.target.value }))}
              placeholder="e.g. Drink plenty of water; complete full antibiotic course"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-emerald-600"
            />
          </div>
        </div>

        {/* Antibiotic Stewardship Override */}
        {requiresStewardshipOverride && (
          <div className="p-3.5 bg-amber-50 border-2 border-amber-500 rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-amber-950 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Antimicrobial Stewardship Alert: Antibiotic with Non-Infective Indication</span>
            </div>
            <p className="text-xs text-amber-900">
              Diagnosis is "{formData.diagnosis_indication}", but an antibiotic is being prescribed. Document the clinical justification (e.g. secondary bacterial infection suspicion):
            </p>
            <textarea
              rows={2}
              value={formData.stewardship_override_reason}
              onChange={(e) => setFormData((p) => ({ ...p, stewardship_override_reason: e.target.value }))}
              placeholder="Clinical justification for antibiotic (mandatory for audit trail)..."
              className="w-full px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg text-slate-900"
            />
          </div>
        )}

        {/* Late Signing Prompt */}
        {isLateSigning && (
          <div className="p-3.5 bg-amber-50 border-2 border-amber-500 rounded-lg space-y-2">
            <div className="flex items-center gap-2 text-amber-950 font-bold text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Late Issuance Notice: Consultation took place &gt; 24 hours ago</span>
            </div>
            <p className="text-xs text-amber-900">
              State the reason this digital prescription is being signed more than 24 hours after the consultation encounter:
            </p>
            <input
              type="text"
              value={formData.late_signing_reason}
              onChange={(e) => setFormData((p) => ({ ...p, late_signing_reason: e.target.value }))}
              placeholder="e.g. Awaiting culture results / delayed patient confirmation"
              className="w-full px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-lg text-slate-900"
            />
          </div>
        )}
      </div>

      {/* SECTION 3: Structured Medication Lines */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-700" />
            <h4 className="text-sm font-bold text-slate-900">3. Structured Medicines & Auto-Calculated Quantities</h4>
          </div>
          <span className="text-[11px] font-semibold text-slate-700">
            Total quantity = dose units × doses/day × duration
          </span>
        </div>

        <div className="space-y-4">
          {formData.medications.map((med, idx) => {
            const expectedQty = calculateRowQuantity(med);
            const isAntibiotic = /amox|augmentin|cipro|azith|doxy|ceft|metronid|penicillin|erythro|clarith/i.test(
              med.medicine_name
            );
            const isControlled = /tramadol|morphine|fentanyl|diazepam|lorazepam|codeine|oxycodone|pethidine/i.test(
              med.medicine_name
            );

            return (
              <div
                key={idx}
                className="p-3.5 border border-slate-200 rounded-xl bg-slate-50/70 space-y-3 relative"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    Medicine #{idx + 1}
                    {isAntibiotic && (
                      <span className="ml-2 text-[10px] bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded font-semibold border border-sky-300">
                        Antibiotic (Refills Disabled)
                      </span>
                    )}
                    {isControlled && (
                      <span className="ml-2 text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-semibold border border-purple-300">
                        Controlled Drug (PIN Required)
                      </span>
                    )}
                  </span>
                  {formData.medications.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeMedicationRow(idx)}
                      className="text-xs font-semibold text-rose-600 hover:text-rose-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>

                {/* Line 1: Generic Name, Strength, Form, Route */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Generic Name (Brand in brackets) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={med.medicine_name}
                      onChange={(e) => updateMedication(idx, { medicine_name: e.target.value })}
                      placeholder="e.g. Amoxicillin (Amoxil)"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Strength + Unit <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={med.strength}
                      onChange={(e) => updateMedication(idx, { strength: e.target.value })}
                      placeholder="e.g. 500 mg"
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Dosage Form</label>
                    <select
                      value={med.dosage_form}
                      onChange={(e) =>
                        updateMedication(idx, {
                          dosage_form: e.target.value,
                          dose_unit: e.target.value.toLowerCase().endsWith('s')
                            ? e.target.value.toLowerCase()
                            : `${e.target.value.toLowerCase()}s`,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      {DOSAGE_FORMS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Line 2: Dose Amount, Route, Frequency, Timing */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Dose Amount ({med.dose_unit || 'units'}) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="0.25"
                      step="0.25"
                      value={med.dose_amount}
                      onChange={(e) => updateMedication(idx, { dose_amount: parseFloat(e.target.value) || 1 })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Route</label>
                    <select
                      value={med.route}
                      onChange={(e) => updateMedication(idx, { route: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      {ROUTES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                      Frequency <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={med.frequency}
                      onChange={(e) => updateMedication(idx, { frequency: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                    >
                      {FREQUENCIES.map((freq) => (
                        <option key={freq.value} value={freq.value}>
                          {freq.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Timing</label>
                    <select
                      value={med.timing || 'After food'}
                      onChange={(e) => updateMedication(idx, { timing: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="After food">After food</option>
                      <option value="Before food">Before food</option>
                      <option value="With food">With food</option>
                      <option value="At bedtime">At bedtime</option>
                      <option value="Empty stomach">Empty stomach</option>
                      <option value="As needed">As needed (PRN)</option>
                    </select>
                  </div>
                </div>

                {/* Line 3: Duration, PRN Max Dose, Refills, Total Quantity */}
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                  <div className="flex gap-1.5">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        Duration <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={med.duration_value}
                        onChange={(e) => updateMedication(idx, { duration_value: parseInt(e.target.value) || 1 })}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="w-20">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">Unit</label>
                      <select
                        value={med.duration_unit}
                        onChange={(e) => updateMedication(idx, { duration_unit: e.target.value as any })}
                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="days">Days</option>
                        <option value="weeks">Weeks</option>
                        <option value="months">Months</option>
                      </select>
                    </div>
                  </div>

                  {med.frequency === 'as_needed' ? (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        PRN Max Doses in 24h <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="8"
                        value={med.prn_max_doses_24h || ''}
                        onChange={(e) =>
                          updateMedication(idx, { prn_max_doses_24h: parseInt(e.target.value) || undefined })
                        }
                        placeholder="e.g. 4 doses max"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-300 rounded-lg"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                        Refills Allowed (0 for Antibiotics)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={isAntibiotic ? 0 : 5}
                        disabled={isAntibiotic || isControlled}
                        value={isAntibiotic || isControlled ? 0 : med.refills_count}
                        onChange={(e) => updateMedication(idx, { refills_count: parseInt(e.target.value) || 0 })}
                        className={`w-full px-2.5 py-1.5 text-xs border rounded-lg ${
                          isAntibiotic || isControlled
                            ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed'
                            : 'bg-white text-slate-900 border-slate-300'
                        }`}
                      />
                    </div>
                  )}

                  {/* Calculated Quantity Card */}
                  <div className="sm:col-span-2 p-2 bg-emerald-50/80 border border-emerald-300 rounded-lg flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider block">
                        Auto-Calculated Total Quantity
                      </span>
                      <span className="text-xs font-extrabold text-emerald-950">
                        {expectedQty} {med.dose_unit || 'units'}
                      </span>
                      <span className="text-[10px] text-emerald-900 block">
                        ({med.dose_amount} × {FREQUENCIES.find((f) => f.value === med.frequency)?.multiplier || 1}/day × {med.duration_value} {med.duration_unit})
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] font-bold text-emerald-950 px-2 py-0.5 bg-emerald-200/70 rounded">
                        Qty: {med.quantity}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Plain-Language Directions Live Preview */}
                <div className="p-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800">
                  <span className="font-bold text-slate-900">Patient Directions Preview on PDF: </span>
                  <span className="italic text-slate-800">
                    "Take {med.dose_amount} {med.dose_unit || 'units'} ({med.strength}) by mouth {med.frequency.replace(/_/g, ' ')} {med.timing ? `(${med.timing.toLowerCase()}) ` : ''}for {med.duration_value} {med.duration_unit}. Total quantity: {med.quantity} {med.dose_unit || 'units'}."
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addMedicationRow}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-emerald-700" /> Add Another Medication
        </button>
      </div>

      {/* SECTION 4: Controlled Drug Secondary PIN Authentication */}
      {hasControlledDrug && (
        <div className="p-4 bg-purple-50 border-2 border-purple-400 rounded-xl space-y-3">
          <div className="flex items-center gap-2 text-purple-950 font-bold text-xs">
            <Lock className="w-4 h-4 text-purple-700" />
            <span>Controlled Substances Register: Prescriber Security PIN Required</span>
          </div>
          <p className="text-xs text-purple-900">
            A Schedule II/III controlled medication has been added. Under Dangerous Drugs regulations, quantities will be rendered in words and figures. Enter your clinical security PIN to authorise:
          </p>
          <div className="max-w-xs">
            <input
              type="password"
              maxLength={6}
              value={formData.controlled_drug_pin}
              onChange={(e) => setFormData((p) => ({ ...p, controlled_drug_pin: e.target.value }))}
              placeholder="Enter 4-6 digit Prescriber PIN"
              className="w-full px-3 py-1.5 text-xs bg-white border border-purple-300 rounded-lg tracking-widest text-center font-bold"
            />
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-3 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting || allergyConflict}
          className={`px-5 py-2.5 text-xs font-bold rounded-lg text-white transition-colors cursor-pointer flex items-center gap-2 shadow-sm ${
            allergyConflict
              ? 'bg-slate-400 cursor-not-allowed'
              : 'bg-emerald-700 hover:bg-emerald-800'
          }`}
        >
          <Pill className="w-4 h-4" />
          {isSubmitting ? 'Signing & Generating PDF...' : submitButtonLabel}
        </button>
      </div>
    </form>
  );
};
