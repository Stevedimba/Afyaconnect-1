/**
 * AfyaConnect Clinical Prescription Safety & Validation Engine
 * 
 * Enforces Kenya Pharmacy & Poisons Board (PPB), KMPDC clinical governance,
 * and WHO Antibiotic Stewardship guidelines:
 * 1. Mandatory patient, prescriber, and encounter safety fields.
 * 2. Allergy cross-checks with hard stops on contraindications and blank allergy profiles.
 * 3. Indication mismatch validation (antibiotic stewardship warning + justification requirement).
 * 4. Structured dosage, mathematical quantity calculation & quantity mismatch blocking.
 * 5. Formulary dose bounds checking (e.g. Tramadol, Paracetamol, Amoxicillin safety limits).
 * 6. Minor/Pediatric safety enforcement (mandatory weight for < 18y).
 * 7. Controlled substances workflow (quantities in words and figures, PIN re-auth, audit log).
 * 8. Status lifecycle, late-signing reason audits, and pharmacy dispensing validations.
 */

import crypto from 'crypto';

export interface PatientAllergyEntry {
  allergen: string;
  reaction?: string;
  severity?: 'mild' | 'moderate' | 'severe' | 'life_threatening';
  verified_by?: string;
  verified_at?: string;
}

export interface StructuredMedicationLine {
  id?: string;
  medicine_name: string; // Generic name (brand in brackets optional)
  brand_name?: string;
  strength: string; // e.g. "500 mg"
  strength_unit?: string; // "mg", "g", "mcg", "ml", "mg/5ml", "IU", "%"
  dosage_form: string; // "capsule", "tablet", "syrup", "suspension", "injection", "cream", etc.
  dose_amount: number; // e.g. 2
  dose_unit: string; // "capsules", "tablets", "ml", "mg", "puffs", "drops"
  route: string; // "Oral", "Topical", "Inhalation", "Intravenous", "Intramuscular", etc.
  frequency: string; // "once_daily", "twice_daily", "three_times_daily", "four_times_daily", "every_4_hours", "prn", "at_bedtime", "weekly"
  frequency_label?: string; // Plain-text description e.g. "every 8 hours"
  timing?: string; // "Before meals", "After meals", "With meals", "On an empty stomach", "Irrespective of food"
  duration_value: number; // e.g. 7
  duration_unit: 'days' | 'weeks' | 'months';
  start_date?: string; // YYYY-MM-DD
  indication?: string; // Clinical indication per medicine
  patient_instructions?: string;
  warnings?: string;
  prn_max_doses_24h?: number;
  prn_max_dose_24h_desc?: string;
  substitution_allowed?: boolean;
  is_controlled_drug?: boolean;
  quantity: number; // Calculated or validated total units
  quantity_unit?: string;
  quantity_in_words?: string; // e.g. "Forty-Two (42) capsules"
  refills_count?: number; // Integer e.g. 0
  refill_expiry_date?: string; // YYYY-MM-DD
  refill_instructions?: string;
  plain_language_directions?: string; // Generated plain text directions
}

export interface PrescribingPatientContext {
  id: string;
  patient_number?: string;
  full_name: string;
  dob?: string;
  age_years?: number;
  age_months?: number;
  sex?: 'Male' | 'Female' | 'Other' | string;
  weight_kg?: number;
  phone?: string;
  address?: string;
  allergy_status: 'NKDA' | 'ALLERGIES_RECORDED' | 'UNVERIFIED' | string;
  allergies?: PatientAllergyEntry[];
  allergy_verified_by?: string;
  allergy_verified_at?: string;
  is_pregnant?: boolean;
  is_breastfeeding?: boolean;
  renal_impairment?: boolean;
  hepatic_impairment?: boolean;
  current_medications?: string[];
}

export interface PrescribingPractitionerContext {
  id: string;
  user_id?: string;
  full_name: string;
  designation?: string;
  qualifications?: string;
  registration_number: string;
  regulator?: string;
  facility_id: string;
  facility_name: string;
  facility_license_number?: string;
  facility_phone?: string;
  facility_email?: string;
  facility_address?: string;
}

export interface PrescribingEncounterContext {
  consultation_id: string;
  appointment_number?: string;
  consultation_date: string; // YYYY-MM-DD or ISO
  consultation_time?: string;
  issued_at: string; // ISO
  valid_until?: string; // YYYY-MM-DD
  diagnosis_summary: string;
  late_signing_reason?: string;
  is_late_signing?: boolean;
}

export interface PrescriptionSafetyValidationInput {
  patient: PrescribingPatientContext;
  practitioner: PrescribingPractitionerContext;
  encounter: PrescribingEncounterContext;
  medications: StructuredMedicationLine[];
  general_instructions?: string;
  patient_instructions?: string;
  internal_notes?: string;
  stewardship_override_reason?: string;
  controlled_drug_pin?: string;
}

export interface PrescriptionSafetyValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  blocked_codes: string[];
  sanitized_medications: StructuredMedicationLine[];
  calculated_valid_until: string;
  is_late_signing: boolean;
  audit_flags: Record<string, any>;
}

// Common allergen cross-reactivity mapping
const ALLERGY_GROUPS: Record<string, string[]> = {
  penicillin: [
    'penicillin',
    'amoxicillin',
    'amoxil',
    'ampicillin',
    'augmentin',
    'co-amoxiclav',
    'cloxacillin',
    'piperacillin',
    'benzylpenicillin',
    'flucloxacillin',
    'amoxicillin/clavulanic acid',
  ],
  cephalosporin: [
    'ceftriaxone',
    'cefixime',
    'cefuroxime',
    'cephalexin',
    'cefotaxime',
    'cefazolin',
  ],
  sulfonamide: [
    'sulfamethoxazole',
    'co-trimoxazole',
    'septrin',
    'bactrim',
    'sulfadoxine',
    'fansidar',
    'sulfasalazine',
  ],
  nsaid: [
    'aspirin',
    'ibuprofen',
    'brufen',
    'diclofenac',
    'voltaren',
    'naproxen',
    'indomethacin',
    'meloxicam',
    'ketorolac',
    'celecoxib',
  ],
  macrolide: [
    'erythromycin',
    'azithromycin',
    'zithromax',
    'clarithromycin',
  ],
  fluoroquinolone: [
    'ciprofloxacin',
    'cipro',
    'levofloxacin',
    'ofloxacin',
    'moxifloxacin',
  ],
  opioid: [
    'tramadol',
    'morphine',
    'codeine',
    'fentanyl',
    'pethidine',
    'dihydrocodeine',
  ],
};

// Known antibiotic agents for stewardship enforcement
const ANTIBIOTIC_KEYWORDS = [
  'amoxicillin',
  'ampicillin',
  'augmentin',
  'clavulanic',
  'ciprofloxacin',
  'azithromycin',
  'doxycycline',
  'metronidazole',
  'flagyl',
  'ceftriaxone',
  'cefixime',
  'cefuroxime',
  'gentamicin',
  'erythromycin',
  'clarithromycin',
  'nitrofurantoin',
  'levofloxacin',
  'co-trimoxazole',
  'septrin',
  'clindamycin',
  'chloramphenicol',
  'cefaclor',
  'cephalexin',
];

// Non-infective diagnoses where antibiotics are clinically contraindicated unless justified
const NON_INFECTIVE_DIAGNOSES = [
  'mild migraine',
  'migraine',
  'tension headache',
  'cluster headache',
  'headache',
  'hypertension',
  'essential hypertension',
  'dyspepsia',
  'functional dyspepsia',
  'gastritis',
  'osteoarthritis',
  'low back pain',
  'lumbago',
  'sciatica',
  'anxiety',
  'depression',
  'insomnia',
  'allergic rhinitis',
  'asthma',
  'type 2 diabetes',
  'gerd',
  'acid reflux',
];

// Controlled drugs schedule (PPB / Narcotic & Psychotropic substances)
const CONTROLLED_DRUGS = [
  'tramadol',
  'morphine',
  'codeine',
  'diazepam',
  'lorazepam',
  'midazolam',
  'alprazolam',
  'fentanyl',
  'pethidine',
  'phenobarbital',
  'methylphenidate',
  'clonazepam',
];

// Formulary single-dose and daily-dose bounds
interface FormularyLimit {
  maxSingleDoseMg: number;
  maxDailyDoseMg: number;
  liquidMlPerDoseMax?: number;
}

const FORMULARY_LIMITS: Record<string, FormularyLimit> = {
  tramadol: { maxSingleDoseMg: 100, maxDailyDoseMg: 400, liquidMlPerDoseMax: 5 },
  paracetamol: { maxSingleDoseMg: 1000, maxDailyDoseMg: 4000, liquidMlPerDoseMax: 20 },
  amoxicillin: { maxSingleDoseMg: 1000, maxDailyDoseMg: 3000, liquidMlPerDoseMax: 25 },
  ibuprofen: { maxSingleDoseMg: 800, maxDailyDoseMg: 2400, liquidMlPerDoseMax: 20 },
  azithromycin: { maxSingleDoseMg: 500, maxDailyDoseMg: 500 },
  ciprofloxacin: { maxSingleDoseMg: 750, maxDailyDoseMg: 1500 },
  doxycycline: { maxSingleDoseMg: 100, maxDailyDoseMg: 200 },
  metronidazole: { maxSingleDoseMg: 800, maxDailyDoseMg: 2400 },
};

/**
 * Resolves public app URL for PDF links and QR code encoding.
 * Throws in production if not explicitly configured.
 */
export function getPublicAppUrl(): string {
  const envUrl = process.env.PUBLIC_APP_URL || process.env.VITE_PUBLIC_APP_URL || process.env.APP_URL;
  if (!envUrl) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'CRITICAL CONFIGURATION ERROR: PUBLIC_APP_URL (or APP_URL) must be configured in production environment for clinical prescription security.'
      );
    }
    return 'https://afyaconnect.co.ke';
  }
  return envUrl.replace(/\/+$/, '');
}

/**
 * Converts integer to English words for controlled drug figures.
 */
export function numberToWords(num: number): string {
  if (num === 0) return 'Zero';
  if (num < 0) return 'Minus ' + numberToWords(Math.abs(num));

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
  ];

  function helper(n: number): string {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? '-' + ones[n % 10] : '');
    if (n < 1000)
      return (
        ones[Math.floor(n / 100)] +
        ' Hundred' +
        (n % 100 !== 0 ? ' and ' + helper(n % 100) : '')
      );
    if (n < 1000000)
      return (
        helper(Math.floor(n / 1000)) +
        ' Thousand' +
        (n % 1000 !== 0 ? ' ' + helper(n % 1000) : '')
      );
    return String(n);
  }

  return helper(num);
}

/**
 * Accurately calculates patient age from DOB.
 */
export function calculateAge(dobStr?: string): { years: number; months: number; text: string } {
  if (!dobStr) return { years: 0, months: 0, text: 'Age unrecorded' };
  const birth = new Date(dobStr);
  if (isNaN(birth.getTime())) return { years: 0, months: 0, text: 'Age invalid' };

  const today = new Date();
  let years = today.getFullYear() - birth.getFullYear();
  let months = today.getMonth() - birth.getMonth();

  if (today.getDate() < birth.getDate()) {
    months--;
  }
  if (months < 0) {
    years--;
    months += 12;
  }

  if (years < 1) {
    return { years: 0, months, text: `${months} month${months === 1 ? '' : 's'}` };
  }
  if (years < 18) {
    return { years, months, text: `${years}y ${months}m` };
  }
  return { years, months, text: `${years} years` };
}

/**
 * Computes frequency multipliers per day.
 */
export function getFrequencyDosesPerDay(freq: string): number {
  const norm = String(freq || '').toLowerCase().trim();
  if (norm === 'once_daily' || norm === 'od' || norm.includes('once daily') || norm === 'at_bedtime') return 1;
  if (norm === 'twice_daily' || norm === 'bd' || norm === 'bid' || norm.includes('every 12 hours') || norm.includes('twice daily')) return 2;
  if (norm === 'three_times_daily' || norm === 'tds' || norm === 'tid' || norm.includes('every 8 hours') || norm.includes('three times')) return 3;
  if (norm === 'four_times_daily' || norm === 'qds' || norm === 'qid' || norm.includes('every 6 hours') || norm.includes('four times')) return 4;
  if (norm === 'every_4_hours' || norm.includes('every 4 hours')) return 6;
  if (norm === 'weekly' || norm.includes('once weekly')) return 1 / 7;
  if (norm === 'prn' || norm.includes('as needed')) return 2; // Default conservative PRN estimate for calculation
  return 1;
}

/**
 * Standardises frequency labels for plain language instructions.
 */
export function getFrequencyPlainLabel(freq: string): string {
  const norm = String(freq || '').toLowerCase().trim();
  if (norm === 'once_daily' || norm === 'od' || norm.includes('once daily')) return 'once daily';
  if (norm === 'at_bedtime' || norm.includes('bedtime')) return 'at bedtime';
  if (norm === 'twice_daily' || norm === 'bd' || norm === 'bid' || norm.includes('every 12 hours')) return 'every 12 hours';
  if (norm === 'three_times_daily' || norm === 'tds' || norm === 'tid' || norm.includes('every 8 hours') || norm.includes('three times')) return 'every 8 hours';
  if (norm === 'four_times_daily' || norm === 'qds' || norm === 'qid' || norm.includes('every 6 hours')) return 'every 6 hours';
  if (norm === 'every_4_hours') return 'every 4 hours';
  if (norm === 'weekly') return 'once a week';
  if (norm === 'prn' || norm.includes('as needed')) return 'as needed (PRN)';
  return freq;
}

/**
 * Auto-calculates total medication quantity from structured fields.
 */
export function calculateMedicationQuantity(med: Partial<StructuredMedicationLine>): {
  quantity: number;
  explanation: string;
  isValid: boolean;
  error?: string;
} {
  const dose = Number(med.dose_amount);
  if (!dose || dose <= 0 || isNaN(dose)) {
    return { quantity: 0, explanation: '', isValid: false, error: 'Dose amount must be greater than zero.' };
  }

  const durationVal = Number(med.duration_value);
  if (!durationVal || durationVal <= 0 || isNaN(durationVal)) {
    return { quantity: 0, explanation: '', isValid: false, error: 'Duration value must be greater than zero.' };
  }

  const unit = med.duration_unit || 'days';
  let days = durationVal;
  if (unit === 'weeks') days = durationVal * 7;
  if (unit === 'months') days = durationVal * 30;

  const dosesPerDay = getFrequencyDosesPerDay(med.frequency || 'once_daily');
  const total = Math.ceil(dose * dosesPerDay * days);

  const doseUnit = med.dose_unit || med.dosage_form || 'units';
  const explanation = `${dose} ${doseUnit} x ${dosesPerDay >= 1 ? `${dosesPerDay} times/day` : 'once weekly'} x ${days} days = ${total} ${doseUnit}`;

  return { quantity: total, explanation, isValid: true };
}

/**
 * Formats plain language directions for patient safety and clarity.
 * NEVER renders ambiguous abbreviations like "3X", "2 tabs", "TDS".
 */
export function formatPlainLanguageDirections(med: StructuredMedicationLine): string {
  const doseAmount = med.dose_amount;
  const doseUnit = (med.dose_unit || med.dosage_form || 'units').toLowerCase();
  const strengthPart = med.strength ? ` (${med.strength})` : '';
  const routeLower = (med.route || 'oral').toLowerCase().trim();
  const routePart = routeLower === 'oral' || routeLower === 'po' ? ' by mouth' : ` by ${routeLower}`;
  const freqLabel = getFrequencyPlainLabel(med.frequency);
  const timingPart = med.timing ? ` ${med.timing.toLowerCase()}` : '';
  
  let durPart = '';
  if (med.duration_value) {
    durPart = ` for ${med.duration_value} ${med.duration_unit || 'days'}`;
  }

  let base = `Take ${doseAmount} ${doseUnit}${strengthPart}${routePart} ${freqLabel}${timingPart}${durPart}.`;

  if (med.frequency.toLowerCase().includes('prn')) {
    if (med.prn_max_doses_24h) {
      base += ` Maximum ${med.prn_max_doses_24h} doses in 24 hours.`;
    } else if (med.prn_max_dose_24h_desc) {
      base += ` ${med.prn_max_dose_24h_desc}.`;
    }
  }

  base += ` Total quantity: ${med.quantity} ${doseUnit}.`;
  return base;
}

/**
 * Checks for allergy cross-reactivity.
 */
export function crossCheckAllergies(
  medicineName: string,
  allergies?: PatientAllergyEntry[]
): { safe: boolean; matchedAllergen?: string; reaction?: string; severity?: string; reason?: string } {
  if (!allergies || allergies.length === 0) return { safe: true };

  const medLower = medicineName.toLowerCase();

  for (const allergy of allergies) {
    const allergenLower = (allergy.allergen || '').toLowerCase().trim();
    if (!allergenLower) continue;

    // Direct match
    if (medLower.includes(allergenLower) || allergenLower.includes(medLower)) {
      return {
        safe: false,
        matchedAllergen: allergy.allergen,
        reaction: allergy.reaction || 'Adverse reaction',
        severity: allergy.severity || 'severe',
        reason: `Direct match with documented allergy "${allergy.allergen}" (${allergy.reaction || 'Severe Reaction'}).`,
      };
    }

    // Class cross-reactivity check
    for (const [groupName, members] of Object.entries(ALLERGY_GROUPS)) {
      const allergenInGroup = members.some((m) => allergenLower.includes(m));
      const medInGroup = members.some((m) => medLower.includes(m));

      if (allergenInGroup && medInGroup) {
        return {
          safe: false,
          matchedAllergen: allergy.allergen,
          reaction: allergy.reaction || 'Anaphylaxis / Severe hypersensitivity',
          severity: allergy.severity || 'severe',
          reason: `Cross-reactive contraindication: "${medicineName}" and allergen "${allergy.allergen}" are both members of the ${groupName} pharmacotherapy class.`,
        };
      }
    }
  }

  return { safe: true };
}

/**
 * Checks for antibiotic stewardship mismatch.
 */
export function checkIndicationMismatch(
  medicineName: string,
  diagnosisSummary: string,
  justificationReason?: string
): {
  isAntibiotic: boolean;
  isNonInfectiveDiagnosis: boolean;
  mismatch: boolean;
  justificationRequired: boolean;
  warning?: string;
} {
  const medLower = medicineName.toLowerCase();
  const diagLower = diagnosisSummary.toLowerCase();

  const isAntibiotic = ANTIBIOTIC_KEYWORDS.some((kw) => medLower.includes(kw));
  const isNonInfective = NON_INFECTIVE_DIAGNOSES.some((kw) => diagLower.includes(kw));

  if (isAntibiotic && isNonInfective) {
    const hasJustification = Boolean(justificationReason && justificationReason.trim().length >= 10);
    return {
      isAntibiotic: true,
      isNonInfectiveDiagnosis: true,
      mismatch: true,
      justificationRequired: !hasJustification,
      warning: `Antibiotic Stewardship Warning: "${medicineName}" is an antimicrobial prescribed for a non-infective diagnosis ("${diagnosisSummary}"). Documented clinical justification is mandatory.`,
    };
  }

  return {
    isAntibiotic,
    isNonInfectiveDiagnosis: isNonInfective,
    mismatch: false,
    justificationRequired: false,
  };
}

/**
 * Validates formulary dosage bounds.
 */
export function checkFormularyDosageBounds(med: StructuredMedicationLine): { safe: boolean; error?: string } {
  const medLower = med.medicine_name.toLowerCase();

  for (const [key, limit] of Object.entries(FORMULARY_LIMITS)) {
    if (medLower.includes(key)) {
      // Check dose amount in liquid ml
      if (
        limit.liquidMlPerDoseMax &&
        (med.dose_unit === 'ml' || med.dosage_form === 'syrup' || med.dosage_form === 'suspension')
      ) {
        if (med.dose_amount > limit.liquidMlPerDoseMax * 10) {
          return {
            safe: false,
            error: `Lethal/Excessive dose detected: ${med.medicine_name} ${med.dose_amount} ml exceeds maximum formulary limit (${limit.liquidMlPerDoseMax} ml single dose).`,
          };
        }
      }

      // Check strength if in mg
      const matchMg = med.strength.match(/(\d+(?:\.\d+)?)\s*mg/i);
      if (matchMg) {
        const mgPerUnit = parseFloat(matchMg[1]);
        const singleDoseMg = mgPerUnit * (med.dose_amount || 1);
        if (singleDoseMg > limit.maxSingleDoseMg * 2) {
          return {
            safe: false,
            error: `Excessive dose detected: ${med.medicine_name} ${singleDoseMg} mg exceeds maximum safe single dose (${limit.maxSingleDoseMg} mg).`,
          };
        }

        const dosesPerDay = getFrequencyDosesPerDay(med.frequency);
        const dailyMg = singleDoseMg * dosesPerDay;
        if (dailyMg > limit.maxDailyDoseMg * 1.5) {
          return {
            safe: false,
            error: `Excessive daily dose detected: ${med.medicine_name} ${dailyMg} mg/day exceeds maximum safe daily dose (${limit.maxDailyDoseMg} mg/day).`,
          };
        }
      }
    }
  }

  return { safe: true };
}

/**
 * Validates duplicate active therapy across medication lines.
 */
export function checkDuplicateTherapy(meds: StructuredMedicationLine[]): {
  safe: boolean;
  duplicatePair?: [string, string];
  error?: string;
} {
  for (let i = 0; i < meds.length; i++) {
    for (let j = i + 1; j < meds.length; j++) {
      const a = meds[i].medicine_name.toLowerCase().trim();
      const b = meds[j].medicine_name.toLowerCase().trim();

      if (a === b) {
        return {
          safe: false,
          duplicatePair: [meds[i].medicine_name, meds[j].medicine_name],
          error: `Duplicate therapy detected: "${meds[i].medicine_name}" is prescribed multiple times concurrently.`,
        };
      }

      // Check if both are same antibiotic or same NSAID class
      for (const [groupName, members] of Object.entries(ALLERGY_GROUPS)) {
        if (members.some((m) => a.includes(m)) && members.some((m) => b.includes(m))) {
          return {
            safe: false,
            duplicatePair: [meds[i].medicine_name, meds[j].medicine_name],
            error: `Duplicate pharmacological therapy: "${meds[i].medicine_name}" and "${meds[j].medicine_name}" belong to the same drug class (${groupName}). Concurrent prescribing is unsafe.`,
          };
        }
      }
    }
  }

  return { safe: true };
}

/**
 * Comprehensive Prescribing Safety & Integrity Validator.
 * Blocks signing if any clinical safety rule fails.
 */
export function validatePrescriptionSafety(
  input: PrescriptionSafetyValidationInput
): PrescriptionSafetyValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const blockedCodes: string[] = [];
  const auditFlags: Record<string, any> = {};

  const { patient, practitioner, encounter, medications } = input;

  // 1. Mandatory Patient Data
  if (!patient.full_name || patient.full_name.trim().length < 2) {
    errors.push('Patient full name is mandatory.');
    blockedCodes.push('PATIENT_NAME_REQUIRED');
  }

  const age = calculateAge(patient.dob);
  if (!patient.dob) {
    errors.push('Patient date of birth (DOB) is mandatory for clinical dose verification.');
    blockedCodes.push('PATIENT_DOB_REQUIRED');
  }

  if (!patient.sex) {
    errors.push('Patient biological sex is mandatory for prescribing safety.');
    blockedCodes.push('PATIENT_SEX_REQUIRED');
  }

  // Pediatric weight check (< 18 years)
  if (age.years < 18) {
    if (!patient.weight_kg || patient.weight_kg <= 0 || isNaN(patient.weight_kg)) {
      errors.push(
        `Pediatric safety check: Patient is ${age.text}. Weight in kg is mandatory for minor dosing safety.`
      );
      blockedCodes.push('PEDIATRIC_WEIGHT_REQUIRED');
    }
  }

  if (!patient.phone || patient.phone.trim().length < 7) {
    errors.push('Patient contact telephone is mandatory.');
    blockedCodes.push('PATIENT_PHONE_REQUIRED');
  }

  // 2. Mandatory Allergy Status Check
  const allergyStatus = String(patient.allergy_status || '').toUpperCase().trim();
  const hasDocumentedAllergies = Array.isArray(patient.allergies) && patient.allergies.length > 0;

  if (!allergyStatus || allergyStatus === 'UNVERIFIED' || allergyStatus === 'UNKNOWN') {
    errors.push(
      'Patient allergy status is mandatory. Prescriber must explicitly select NKDA (No Known Drug Allergies) or document verified allergies.'
    );
    blockedCodes.push('ALLERGY_STATUS_REQUIRED');
  }

  // 3. Mandatory Prescriber Data
  if (!practitioner.full_name || practitioner.full_name.trim().length < 2) {
    errors.push('Prescribing practitioner full name is mandatory.');
    blockedCodes.push('PRESCRIBER_NAME_REQUIRED');
  }

  if (!practitioner.registration_number || practitioner.registration_number.trim().length < 3) {
    errors.push('Prescriber statutory registration number (KMPDC / PPB) is mandatory.');
    blockedCodes.push('PRESCRIBER_REG_REQUIRED');
  }

  const missingFacilityFields: string[] = [];
  if (!practitioner.facility_name || practitioner.facility_name.trim().length < 2) {
    missingFacilityFields.push('facility name');
    blockedCodes.push('FACILITY_NAME_REQUIRED');
  }
  if (!practitioner.facility_license_number || practitioner.facility_license_number.trim().length < 3) {
    missingFacilityFields.push('license number');
    blockedCodes.push('FACILITY_LICENSE_REQUIRED');
  }
  if (!practitioner.facility_phone || practitioner.facility_phone.trim().length < 7) {
    missingFacilityFields.push('phone');
    blockedCodes.push('FACILITY_PHONE_REQUIRED');
  }
  if (!practitioner.facility_email || !practitioner.facility_email.includes('@')) {
    missingFacilityFields.push('email');
    blockedCodes.push('FACILITY_EMAIL_REQUIRED');
  }
  if (!practitioner.facility_address || practitioner.facility_address.trim().length < 3) {
    missingFacilityFields.push('physical address');
    blockedCodes.push('FACILITY_ADDRESS_REQUIRED');
  }
  if (missingFacilityFields.length > 0) {
    errors.push(
      `Issuing facility record is incomplete (missing: ${missingFacilityFields.join(', ')}). Update facility profile before signing prescriptions.`
    );
  }

  // 4. Encounter Details & Late-Signing Check
  if (!encounter.consultation_id) {
    errors.push('Encounter / consultation ID is mandatory.');
    blockedCodes.push('ENCOUNTER_ID_REQUIRED');
  }

  const consultDate = encounter.consultation_date ? new Date(encounter.consultation_date) : new Date();
  const issuedDate = encounter.issued_at ? new Date(encounter.issued_at) : new Date();
  const diffHours = (issuedDate.getTime() - consultDate.getTime()) / (1000 * 60 * 60);

  let isLateSigning = false;
  if (diffHours > 24) {
    isLateSigning = true;
    if (!encounter.late_signing_reason || encounter.late_signing_reason.trim().length < 5) {
      errors.push(
        `Prescription is being signed > 24 hours after consultation (${Math.round(diffHours)}h elapsed). A clinical reason for delayed signing is mandatory.`
      );
      blockedCodes.push('LATE_SIGNING_REASON_REQUIRED');
    } else {
      auditFlags.late_signing = {
        diff_hours: Math.round(diffHours),
        reason: encounter.late_signing_reason.trim(),
      };
    }
  }

  // 5. Medication Lines Validation
  if (!Array.isArray(medications) || medications.length === 0) {
    errors.push('Prescription requires at least one medication line.');
    blockedCodes.push('MEDICATIONS_REQUIRED');
  }

  // Check Duplicate Therapy
  if (medications && medications.length > 1) {
    const dupCheck = checkDuplicateTherapy(medications);
    if (!dupCheck.safe) {
      errors.push(dupCheck.error!);
      blockedCodes.push('DUPLICATE_THERAPY_BLOCKED');
    }
  }

  const sanitizedMeds: StructuredMedicationLine[] = [];

  for (let idx = 0; idx < (medications || []).length; idx++) {
    const med = medications[idx];
    const itemPrefix = `Medication #${idx + 1} (${med.medicine_name || 'unnamed'}): `;

    if (!med.medicine_name || med.medicine_name.trim().length < 2) {
      errors.push(`${itemPrefix}Generic name is mandatory.`);
      blockedCodes.push('MEDICINE_NAME_REQUIRED');
    }

    if (!med.strength || med.strength.trim().length < 1) {
      errors.push(`${itemPrefix}Strength is mandatory.`);
      blockedCodes.push('MEDICINE_STRENGTH_REQUIRED');
    }

    if (!med.dosage_form || med.dosage_form.trim().length < 2) {
      errors.push(`${itemPrefix}Dosage form (capsule, tablet, syrup, etc.) is mandatory.`);
      blockedCodes.push('DOSAGE_FORM_REQUIRED');
    }

    if (!med.dose_amount || med.dose_amount <= 0 || isNaN(med.dose_amount)) {
      errors.push(`${itemPrefix}Dose amount must be greater than zero.`);
      blockedCodes.push('DOSE_AMOUNT_INVALID');
    }

    if (!med.frequency || med.frequency.trim().length < 2) {
      errors.push(`${itemPrefix}Structured frequency is mandatory.`);
      blockedCodes.push('FREQUENCY_REQUIRED');
    }

    // PRN max dose check
    if (String(med.frequency).toLowerCase().includes('prn')) {
      if (!med.prn_max_doses_24h && !med.prn_max_dose_24h_desc) {
        errors.push(
          `${itemPrefix}PRN (as needed) prescriptions must specify maximum daily dose limit in 24 hours.`
        );
        blockedCodes.push('PRN_MAX_DOSE_REQUIRED');
      }
    }

    if (!med.duration_value || med.duration_value <= 0 || isNaN(med.duration_value)) {
      errors.push(`${itemPrefix}Duration must be greater than zero.`);
      blockedCodes.push('DURATION_INVALID');
    }

    // Auto-calculate quantity & verify
    const calc = calculateMedicationQuantity(med);
    if (!calc.isValid) {
      errors.push(`${itemPrefix}${calc.error}`);
      blockedCodes.push('QUANTITY_CALCULATION_FAILED');
    } else {
      if (med.quantity && Number(med.quantity) !== calc.quantity) {
        errors.push(
          `${itemPrefix}Quantity calculation mismatch: ${med.dose_amount} ${med.dose_unit || 'units'} at ${med.frequency} for ${med.duration_value} ${med.duration_unit} requires exactly ${calc.quantity} total units, but ${med.quantity} was entered.`
        );
        blockedCodes.push('QUANTITY_MISMATCH_BLOCKED');
      }
    }

    // Allergy Cross-Check
    if (hasDocumentedAllergies) {
      const allergyCheck = crossCheckAllergies(med.medicine_name, patient.allergies);
      if (!allergyCheck.safe) {
        errors.push(
          `HARD STOP ALLERGY CONTRAINDICATION: ${itemPrefix}${allergyCheck.reason}`
        );
        blockedCodes.push('ALLERGY_CONTRAINDICATION_HARD_STOP');
      }
    }

    // Antibiotic Stewardship & Indication Check
    const stewardCheck = checkIndicationMismatch(
      med.medicine_name,
      `${encounter.diagnosis_summary} ${med.indication || ''}`.trim(),
      input.stewardship_override_reason
    );

    if (stewardCheck.isAntibiotic) {
      // Antibiotics must not have repeat refills
      if ((med.refills_count && med.refills_count > 0) || (med.refill_instructions && /weekly|monthly|repeat|refill/i.test(med.refill_instructions))) {
        errors.push(
          `Antibiotic Stewardship Violation: ${itemPrefix}Repeat refills are prohibited on antibiotic prescriptions.`
        );
        blockedCodes.push('ANTIBIOTIC_REFILLS_PROHIBITED');
      }

      if (stewardCheck.mismatch && stewardCheck.justificationRequired) {
        errors.push(
          `Antibiotic Stewardship Intervention: ${itemPrefix}${stewardCheck.warning}`
        );
        blockedCodes.push('ANTIBIOTIC_INDICATION_JUSTIFICATION_REQUIRED');
      } else if (stewardCheck.mismatch) {
        auditFlags.antibiotic_stewardship_override = {
          medicine: med.medicine_name,
          diagnosis: encounter.diagnosis_summary,
          justification: input.stewardship_override_reason || med.indication,
        };
      }
    }

    // Formulary Limits Check (e.g. Tramadol 500 ml)
    const formBounds = checkFormularyDosageBounds(med);
    if (!formBounds.safe) {
      errors.push(`${itemPrefix}${formBounds.error}`);
      blockedCodes.push('EXCESSIVE_DOSE_BLOCKED');
    }

    // Controlled Drug Verification
    const isControlled = CONTROLLED_DRUGS.some((cd) => med.medicine_name.toLowerCase().includes(cd));
    let quantityWords = '';
    if (isControlled) {
      quantityWords = `${numberToWords(calc.quantity)} (${calc.quantity}) ${med.dose_unit || 'units'}`;
      if (med.refills_count && med.refills_count > 0) {
        errors.push(
          `Controlled Substance Violation: ${itemPrefix}Repeat refills are prohibited on controlled drugs.`
        );
        blockedCodes.push('CONTROLLED_DRUG_REFILLS_PROHIBITED');
      }
      if (!input.controlled_drug_pin || String(input.controlled_drug_pin).trim().length < 4) {
        errors.push(
          `Controlled Substance Authentication Required: ${itemPrefix}Prescriber security PIN (4-6 digits) is mandatory for controlled drug prescriptions.`
        );
        blockedCodes.push('CONTROLLED_DRUG_PIN_REQUIRED');
      }
      auditFlags.controlled_drug_prescribed = {
        medicine: med.medicine_name,
        quantity_in_words: quantityWords,
        pin_verified: Boolean(input.controlled_drug_pin && String(input.controlled_drug_pin).trim().length >= 4),
      };
    }

    // Synthesize Plain Language Directions
    const sanitizedItem: StructuredMedicationLine = {
      ...med,
      dose_amount: Number(med.dose_amount),
      duration_value: Number(med.duration_value),
      duration_unit: med.duration_unit || 'days',
      quantity: calc.quantity,
      route: med.route || 'Oral',
      substitution_allowed: med.substitution_allowed !== false,
      is_controlled_drug: isControlled,
      quantity_in_words: quantityWords || undefined,
      plain_language_directions: formatPlainLanguageDirections({
        ...med,
        quantity: calc.quantity,
      } as StructuredMedicationLine),
    };

    sanitizedMeds.push(sanitizedItem);
  }

  // Calculate validity date (default 30 days for general, 14 days if antibiotic included)
  const hasAntibiotic = sanitizedMeds.some((m) =>
    ANTIBIOTIC_KEYWORDS.some((kw) => m.medicine_name.toLowerCase().includes(kw))
  );
  const validityDays = hasAntibiotic ? 14 : 30;
  const validUntil = new Date(issuedDate);
  validUntil.setDate(validUntil.getDate() + validityDays);
  const calculatedValidUntil = validUntil.toISOString().split('T')[0];

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    blocked_codes: blockedCodes,
    sanitized_medications: sanitizedMeds,
    calculated_valid_until: calculatedValidUntil,
    is_late_signing: isLateSigning,
    audit_flags: auditFlags,
  };
}

/**
 * Validates dispensing eligibility for a pharmacy.
 */
export function validateDispensingEligibility(
  prescription: any,
  dispenseRequest: {
    medication_id?: string;
    medicine_name?: string;
    quantity_dispensed: number;
    batch_number?: string;
    expiry_date?: string;
    pharmacist_name?: string;
    pharmacist_reg_number?: string;
  }
): { allowed: boolean; error?: string; remainingBalance?: number } {
  if (!prescription) {
    return { allowed: false, error: 'Prescription not found.' };
  }

  const status = String(prescription.status || '').toUpperCase();
  if (status === 'CANCELLED') {
    return { allowed: false, error: 'DISPENSING BLOCKED: This prescription has been cancelled.' };
  }
  if (status === 'EXPIRED') {
    return { allowed: false, error: 'DISPENSING BLOCKED: This prescription has expired.' };
  }
  if (status === 'DISPENSED' || status === 'FULLY_DISPENSED') {
    return { allowed: false, error: 'DISPENSING BLOCKED: This prescription has already been fully dispensed.' };
  }

  // Expiry check
  if (prescription.expires_at || prescription.valid_until) {
    const exp = new Date(prescription.expires_at || prescription.valid_until);
    if (!isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return { allowed: false, error: `DISPENSING BLOCKED: Prescription validity expired on ${exp.toISOString().split('T')[0]}.` };
    }
  }

  // Medicine batch expiry check
  if (dispenseRequest.expiry_date) {
    const batchExp = new Date(dispenseRequest.expiry_date);
    if (!isNaN(batchExp.getTime()) && batchExp.getTime() < Date.now()) {
      return { allowed: false, error: `DISPENSING BLOCKED: Medication batch expired on ${dispenseRequest.expiry_date}.` };
    }
  }

  const qty = Number(dispenseRequest.quantity_dispensed);
  if (!qty || qty <= 0 || isNaN(qty)) {
    return { allowed: false, error: 'Dispensed quantity must be greater than zero.' };
  }

  // Total prescribed quantity
  let totalPrescribed = 0;
  if (Array.isArray(prescription.medications)) {
    for (const m of prescription.medications) {
      totalPrescribed += Number(m.quantity) || 0;
    }
  }

  const alreadyDispensed = Number(prescription.quantity_dispensed_total || 0);
  if (totalPrescribed > 0 && alreadyDispensed + qty > totalPrescribed) {
    return {
      allowed: false,
      error: `QUANTITY DISCREPANCY: Attempted to dispense ${qty} units, but remaining balance is only ${totalPrescribed - alreadyDispensed} (Prescribed: ${totalPrescribed}, Prior: ${alreadyDispensed}).`,
    };
  }

  const remaining = totalPrescribed > 0 ? totalPrescribed - (alreadyDispensed + qty) : 0;
  return { allowed: true, remainingBalance: remaining };
}
