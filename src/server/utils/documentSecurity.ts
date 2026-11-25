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

/**
 * Pure TypeScript PDF 1.4 Generator for AfyaConnect Digital Prescriptions.
 * Produces a verified, compliant, valid binary PDF buffer with zero external dependencies.
 */
export function generatePrescriptionPdfBuffer(rx: ConsultationPrescriptionPdfRecord): Buffer {
  const lines: string[] = [];
  const drawText = (x: number, y: number, text: string, size = 10, bold = false) => {
    lines.push('BT');
    lines.push(`/${bold ? 'F2' : 'F1'} ${size} Tf`);
    lines.push(`${x} ${y} Td`);
    lines.push(`(${pdfEscape(text)}) Tj`);
    lines.push('ET');
  };
  const drawStyledSegments = (
    x: number,
    y: number,
    segments: Array<{ text: string; size?: number; bold?: boolean }>
  ) => {
    lines.push('BT');
    lines.push(`${x} ${y} Td`);
    for (const seg of segments) {
      lines.push(`/${seg.bold ? 'F2' : 'F1'} ${seg.size ?? 8} Tf`);
      lines.push(`(${pdfEscape(seg.text)}) Tj`);
    }
    lines.push('ET');
  };
  const drawRule = (x1: number, y1: number, x2: number) => {
    lines.push('0.75 w');
    lines.push('0.82 0.85 0.88 RG');
    lines.push(`${x1} ${y1} m ${x2} ${y1} l S`);
  };

  // Header band
  const facilityHeading = (rx.facility_name || 'Issuing Healthcare Facility').trim();
  const headingSize = facilityHeading.length > 46 ? 13 : 15;
  lines.push('0.03 0.25 0.18 rg');
  lines.push('40 740 515 62 re f');
  lines.push('1 1 1 rg');
  drawText(54, 778, facilityHeading, headingSize, true);
  drawText(54, 761, `Ref: ${rx.prescription_reference}  |  Code: ${rx.verification_code}`, 9.5, false);
  drawText(54, 747, `Facility Contact: ${rx.facility_phone || 'AfyaConnect Clinical Desk'}  |  ${rx.facility_address || 'Kenya Healthcare Network'}`, 8.5, false);

  // Dark text for body
  lines.push('0.09 0.12 0.16 rg');

  let y = 716;
  drawText(44, y, 'PATIENT INFORMATION', 9, true);
  drawText(315, y, 'PRESCRIBING PRACTITIONER', 9, true);
  y -= 15;
  drawText(44, y, `Name: ${rx.patient_name}`, 10, false);
  drawText(315, y, `${rx.practitioner_name} (${rx.practitioner_category})`, 10, false);
  y -= 13;
  drawText(44, y, `Phone: ${rx.patient_phone || 'On record'}`, 9, false);
  drawText(315, y, `Reg No: ${rx.practitioner_reg_number} | Qual: ${rx.practitioner_qualifications || 'Licensed'}`, 9, false);
  y -= 13;
  drawText(44, y, `Consultation Ref: ${rx.appointment_number}`, 9, false);
  drawText(315, y, `Issued: ${new Date(rx.issued_at).toLocaleString('en-KE')}`, 9, false);

  y -= 14;
  drawRule(44, y, 551);
  y -= 16;
  lines.push('0.09 0.12 0.16 rg');
  drawText(44, y, 'CLINICAL INDICATION / DIAGNOSIS SUMMARY:', 9, true);
  y -= 13;
  for (const l of wrapText(rx.diagnosis_indication || 'As clinically evaluated during consultation', 92).slice(0, 2)) {
    drawText(44, y, l, 9, false);
    y -= 12;
  }
  if (rx.general_instructions) {
    for (const l of wrapText(`General Instructions: ${rx.general_instructions}`, 92).slice(0, 2)) {
      drawText(44, y, l, 9, false);
      y -= 12;
    }
  }

  y -= 6;
  drawRule(44, y, 551);
  y -= 18;
  lines.push('0.03 0.25 0.18 rg');
  drawText(44, y, 'PRESCRIBED MEDICATIONS (Rx)', 11, true);
  lines.push('0.09 0.12 0.16 rg');
  y -= 16;

  rx.medications.forEach((med, idx) => {
    if (y < 142) return; // keep cleanly above footer on A4 page
    drawText(44, y, `${idx + 1}. ${med.medicine_name} (${med.strength}) - ${med.dosage}`, 10, true);
    y -= 13;
    drawText(
      58,
      y,
      `Route: ${med.route}  |  Freq: ${med.frequency}  |  Duration: ${med.duration}  |  Qty: ${med.quantity}`,
      9,
      false
    );
    y -= 12;
    if (med.refill_instructions || med.additional_instructions) {
      const instr = [
        med.refill_instructions ? `Refills: ${med.refill_instructions}` : '',
        med.additional_instructions ? `Notes: ${med.additional_instructions}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      for (const l of wrapText(instr, 88).slice(0, 2)) {
        drawText(58, y, l, 8.5, false);
        y -= 11;
      }
    }
    y -= 6;
  });

  // Electronic signature & verification footer
  drawRule(44, 122, 551);
  lines.push('0.09 0.12 0.16 rg');
  drawText(44, 106, `Practitioner Digital Authorisation: ${rx.practitioner_signature}`, 9.5, true);
  drawText(44, 92, `Verification ID: ${rx.verification_code}  |  Document ID: ${rx.id}`, 8.5, false);
  drawText(44, 78, 'Generated securely by AfyaConnect Healthcare Platform. Verify authenticity via Pharmacy Portal using Verification ID.', 8, false);
  drawText(44, 65, 'Comply with Kenya Pharmacy & Poisons Board (PPB) & Kenya Data Protection Act 2019 dispensing guidelines.', 8, false);
  lines.push('0.28 0.33 0.40 rg');
  drawStyledSegments(44, 42, [
    { text: 'DIGITAL PRESCRIPTION ', size: 8, bold: true },
    { text: 'powered by Afyaconnect', size: 8, bold: false },
  ]);

  const streamContent = lines.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
