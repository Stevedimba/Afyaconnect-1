import crypto from 'crypto';
import { ConsultationPrescriptionPdfRecord } from '../../types/index.ts';

const DOC_SIGNING_SECRET =
  process.env.AFYACONNECT_DOC_SIGNING_SECRET || 'afyaconnect-odpc-doc-hmac-2026-key';

export interface SignedDocClaims {
  docType:
    | 'credential'
    | 'prescription_pdf'
    | 'payment_attachment'
    | 'clinical_document_pdf'
    | 'clinical_result_file'
    | 'referral_attachment';
  docId: string;
  userId: string;
  subId?: string;
  exp: number;
}

export function createSignedDocToken(params: {
  docType: SignedDocClaims['docType'];
  docId: string;
  userId: string;
  subId?: string;
  ttlSeconds?: number;
}): string {
  const payload: SignedDocClaims = {
    docType: params.docType,
    docId: params.docId,
    userId: params.userId,
    ...(params.subId ? { subId: params.subId } : {}),
    exp: Math.floor(Date.now() / 1000) + (params.ttlSeconds || 900),
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', DOC_SIGNING_SECRET).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifySignedDocToken(
  token: string
): { valid: true; claims: SignedDocClaims } | { valid: false; reason: string } {
  if (!token || !token.includes('.')) {
    return { valid: false, reason: 'Malformed signed document token.' };
  }
  const [b64, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', DOC_SIGNING_SECRET).update(b64).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return { valid: false, reason: 'Invalid document signature.' };
  }
  try {
    const claims = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SignedDocClaims;
    if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) {
      return { valid: false, reason: 'Signed document link has expired.' };
    }
    return { valid: true, claims };
  } catch {
    return { valid: false, reason: 'Unreadable document claims.' };
  }
}

export function normalizePaymentReference(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function validateAttachmentPayload(params: {
  mime_type?: string;
  file_name?: string;
  data_url?: string;
  maxBytes?: number;
}): { valid: true; sizeBytes: number } | { valid: false; error: string } {
  const maxBytes = params.maxBytes || 10 * 1024 * 1024;
  const allowedMimes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];

  if (params.mime_type && !allowedMimes.includes(params.mime_type.toLowerCase())) {
    return {
      valid: false,
      error: `Unsupported file type "${params.mime_type}". Only PDF, PNG, JPEG, or WEBP attachments are permitted.`,
    };
  }
  if (params.file_name) {
    const lower = params.file_name.toLowerCase();
    if (!allowedExts.some((ext) => lower.endsWith(ext))) {
      return {
        valid: false,
        error: `Unsupported file extension for "${params.file_name}". Allowed extensions: .pdf, .png, .jpg, .jpeg, .webp.`,
      };
    }
  }
  let sizeBytes = 0;
  if (params.data_url && params.data_url.startsWith('data:')) {
    const commaIdx = params.data_url.indexOf(',');
    if (commaIdx > 0) {
      const b64 = params.data_url.slice(commaIdx + 1);
      sizeBytes = Math.ceil((b64.length * 3) / 4);
    }
  } else if (params.data_url) {
    sizeBytes = Buffer.byteLength(params.data_url, 'utf8');
  }
  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `Attachment exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))}MB.`,
    };
  }
  return { valid: true, sizeBytes };
}

/**
 * Strict validator for patient-submitted / partner clinical result uploads.
 * Enforces allowed types (PDF, JPG, JPEG, PNG), path-traversal hygiene, max 15MB,
 * valid base64 encoding, and genuine file magic-byte signatures so corrupted or
 * disguised files are cleanly rejected.
 */
export function validateClinicalResultFileUpload(params: {
  file_name?: string;
  mime_type?: string;
  data_base64?: string;
  maxBytes?: number;
}): { valid: true; normalizedMime: string; sizeBytes: number; cleanBase64: string } | { valid: false; error: string } {
  const maxBytes = params.maxBytes || 15 * 1024 * 1024;
  const fileName = String(params.file_name || '').trim();
  if (!fileName) {
    return { valid: false, error: 'File name is required.' };
  }
  if (fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
    return { valid: false, error: `Invalid filename "${fileName}".` };
  }

  const lower = fileName.toLowerCase();
  const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
  if (!allowedExts.some((ext) => lower.endsWith(ext))) {
    return {
      valid: false,
      error: `Unsupported file type for "${fileName}". Only PDF, JPG, JPEG, and PNG files are accepted.`,
    };
  }

  const allowedMimes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  const rawMime = String(params.mime_type || '').toLowerCase().trim();
  if (rawMime && !allowedMimes.includes(rawMime)) {
    return {
      valid: false,
      error: `Unsupported MIME type "${rawMime}". Only PDF, JPG, JPEG, and PNG files are accepted.`,
    };
  }

  let rawData = String(params.data_base64 || '').trim();
  if (!rawData) {
    return { valid: false, error: `Uploaded file "${fileName}" appears empty or unreadable.` };
  }

  let detectedMime = rawMime;
  if (rawData.startsWith('data:')) {
    const match = rawData.match(/^data:([^;]+);base64,(.+)$/s);
    if (!match) {
      return { valid: false, error: `Uploaded file "${fileName}" is corrupted (malformed data URI).` };
    }
    const headerMime = match[1].toLowerCase().trim();
    if (!allowedMimes.includes(headerMime)) {
      return { valid: false, error: `Unsupported embedded format "${headerMime}" for "${fileName}".` };
    }
    detectedMime = headerMime;
    rawData = match[2].trim();
  }

  // Validate strict base64 characters & decode
  const cleanedB64 = rawData.replace(/\s+/g, '');
  if (!cleanedB64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanedB64) || cleanedB64.length % 4 !== 0) {
    return { valid: false, error: `File "${fileName}" appears corrupted or is not valid binary data.` };
  }

  const buf = Buffer.from(cleanedB64, 'base64');
  if (buf.length < 8) {
    return { valid: false, error: `File "${fileName}" is too small or corrupted.` };
  }
  if (buf.length > maxBytes) {
    return {
      valid: false,
      error: `File "${fileName}" exceeds the maximum ${Math.round(maxBytes / (1024 * 1024))}MB limit.`,
    };
  }

  // Magic byte verification
  const isPdf = buf.subarray(0, 5).toString('ascii') === '%PDF-';
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;

  if (lower.endsWith('.pdf')) {
    if (!isPdf) {
      return { valid: false, error: `File "${fileName}" is not a valid or intact PDF document.` };
    }
    detectedMime = 'application/pdf';
  } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    if (!isJpg) {
      return { valid: false, error: `File "${fileName}" is not a valid or intact JPEG image.` };
    }
    detectedMime = 'image/jpeg';
  } else if (lower.endsWith('.png')) {
    if (!isPng) {
      return { valid: false, error: `File "${fileName}" is not a valid or intact PNG image.` };
    }
    detectedMime = 'image/png';
  }

  return {
    valid: true,
    normalizedMime: detectedMime || 'application/pdf',
    sizeBytes: buf.length,
    cleanBase64: cleanedB64,
  };
}

function pdfEscape(str: string): string {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let curr = '';
  for (const w of words) {
    if ((curr + ' ' + w).trim().length <= maxChars) {
      curr = (curr + ' ' + w).trim();
    } else {
      if (curr) lines.push(curr);
      curr = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (curr) lines.push(curr);
  return lines.length > 0 ? lines : [''];
}

import { generateRedesignedPrescriptionPdf } from '../clinical/prescriptionPdfRedesign.ts';
import { formatPlainLanguageDirections } from '../clinical/prescriptionSafetyEngine.ts';

/**
 * Pure TypeScript PDF 1.4 Generator for AfyaConnect Digital Prescriptions.
 * Produces a verified, compliant, valid binary PDF buffer with multi-page support,
 * clickable footer link annotation, scannable QR code, and plain-language directions.
 */
export function generatePrescriptionPdfBuffer(rx: ConsultationPrescriptionPdfRecord & any): Buffer {
  const structuredMeds = (rx.medications || []).map((m: any) => {
    const doseAmount = Number(
      m.dose_amount || m.quantity_per_dose || (typeof m.dosage === 'string' ? m.dosage.match(/\d+/)?.[0] || 1 : 1)
    );
    const durationVal = Number(
      m.duration_value || (typeof m.duration === 'string' ? m.duration.match(/\d+/)?.[0] || 7 : 7)
    );
    const qty = Number(m.quantity || doseAmount * 3 * durationVal);

    return {
      medicine_name: m.medicine_name || 'Prescribed Medicine',
      brand_name: m.brand_name,
      strength: m.strength || '',
      dosage_form: m.dosage_form || 'Tablet',
      dose_amount: doseAmount,
      dose_unit: m.dose_unit || m.dosage_form || 'tablets',
      route: m.route || 'Oral',
      frequency: m.frequency || 'three_times_daily',
      timing: m.timing || 'After meals',
      duration_value: durationVal,
      duration_unit: (m.duration_unit || 'days') as any,
      quantity: qty,
      quantity_in_words: m.quantity_in_words,
      is_controlled_drug: Boolean(m.is_controlled_drug),
      plain_language_directions:
        m.plain_language_directions ||
        formatPlainLanguageDirections({
          medicine_name: m.medicine_name,
          strength: m.strength,
          dosage_form: m.dosage_form || 'Tablet',
          dose_amount: doseAmount,
          dose_unit: m.dose_unit || m.dosage_form || 'tablets',
          route: m.route || 'Oral',
          frequency: m.frequency || 'three_times_daily',
          timing: m.timing || 'After meals',
          duration_value: durationVal,
          duration_unit: (m.duration_unit || 'days') as any,
          quantity: qty,
        } as any),
      refills_count: m.refills_count || 0,
      refill_expiry_date: m.refill_expiry_date,
      refill_instructions: m.refill_instructions,
      patient_instructions: m.patient_instructions || m.additional_instructions,
      warnings: m.warnings,
      indication: m.indication || rx.diagnosis_indication,
      substitution_allowed: m.substitution_allowed !== false,
    };
  });

  return generateRedesignedPrescriptionPdf({
    prescription_reference: rx.prescription_reference,
    verification_code: rx.verification_code,
    status: rx.status || 'issued',
    is_copy: Boolean(rx.is_copy),
    is_test_data: Boolean(rx.is_test_data || rx.facility_name?.includes('Test')),
    patient: {
      id: rx.patient_id,
      patient_number: rx.patient_number || rx.patient_id,
      full_name: rx.patient_name,
      dob: rx.patient_dob,
      phone: rx.patient_phone,
      address: rx.patient_address,
      sex: rx.patient_sex || 'Unspecified',
      weight_kg: rx.patient_weight_kg,
      allergy_status: rx.allergy_status || (rx.patient_allergies?.length ? 'ALLERGIES_RECORDED' : 'NKDA'),
      allergies: rx.patient_allergies || [],
      allergy_verified_by: rx.allergy_verified_by || rx.practitioner_name,
      allergy_verified_at: rx.allergy_verified_at || rx.issued_at,
    },
    practitioner: {
      id: rx.practitioner_id,
      full_name: rx.practitioner_name,
      designation: rx.practitioner_category,
      qualifications: rx.practitioner_qualifications,
      registration_number: rx.practitioner_reg_number,
      regulator: rx.practitioner_regulator || 'KMPDC',
      facility_id: rx.facility_id,
      facility_name: rx.facility_name,
      facility_license_number: rx.facility_license_number,
      facility_phone: rx.facility_phone,
      facility_email: rx.facility_email,
      facility_address: rx.facility_address,
    },
    encounter: {
      consultation_id: rx.appointment_id || rx.id,
      appointment_number: rx.appointment_number,
      consultation_date: rx.consultation_date || rx.issued_at,
      issued_at: rx.issued_at,
      valid_until: rx.valid_until || rx.expires_at,
      diagnosis_summary: rx.diagnosis_indication,
      late_signing_reason: rx.late_signing_reason,
    },
    medications: structuredMeds,
    general_instructions: rx.general_instructions,
    patient_instructions: rx.patient_instructions,
    warnings: rx.warnings,
    practitioner_signature: rx.practitioner_signature,
  });
}
