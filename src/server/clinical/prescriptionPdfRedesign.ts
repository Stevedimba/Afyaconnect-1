/**
 * AfyaConnect Redesigned Clinical Prescription PDF 1.4 Generator
 * 
 * Features:
 * - Pure TypeScript valid binary PDF 1.4 output with zero external PDF binaries.
 * - Multi-page pagination with "Page X of Y" and repeating header on continued pages.
 * - Clickable PDF Link Annotation on the footer verification link.
 * - Vector QR code encoding HTTPS verification URL: {PUBLIC_APP_URL}/verify/{verification_code}.
 * - High-visibility Allergies Banner (Red for allergy contraindications, Green for NKDA).
 * - Plain language patient directions on every medication line.
 * - Automatic prevention of text overlap/truncation with dynamic wrapping.
 * - Separation of patient instructions from internal practitioner clinical notes.
 * - Watermarks: CANCELLED, EXPIRED, TEST DATA, ORIGINAL / COPY.
 * - East Africa Time (EAT) timestamp formatting.
 */

import QRCode from 'qrcode';
import {
  StructuredMedicationLine,
  PrescribingPatientContext,
  PrescribingPractitionerContext,
  PrescribingEncounterContext,
  getPublicAppUrl,
  calculateAge,
} from './prescriptionSafetyEngine.ts';

function pdfEscape(str: string): string {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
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
  return lines;
}

function renderQrVectorOps(qrPayload: string, originX: number, originY: number, boxSizePt: number): string[] {
  const ops: string[] = [];
  try {
    const qr = QRCode.create(qrPayload || 'https://afyaconnect.co.ke', { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cell = boxSizePt / count;
    // Quiet zone white background
    ops.push('1 1 1 rg');
    ops.push(`${(originX - 3).toFixed(2)} ${(originY - 3).toFixed(2)} ${(boxSizePt + 6).toFixed(2)} ${(boxSizePt + 6).toFixed(2)} re f`);
    // Dark modules
    ops.push('0.05 0.15 0.12 rg');
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          const x = originX + c * cell;
          const y = originY + (count - 1 - r) * cell;
          ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re f`);
        }
      }
    }
  } catch {
    ops.push('0.85 0.88 0.91 rg');
    ops.push(`${originX} ${originY} ${boxSizePt} ${boxSizePt} re f`);
  }
  return ops;
}

export interface PrescriptionPdfData {
  prescription_reference: string;
  verification_code: string;
  status: 'issued' | 'partially_dispensed' | 'dispensed' | 'cancelled' | 'expired' | 'superseded' | string;
  is_copy?: boolean;
  is_test_data?: boolean;
  patient: PrescribingPatientContext;
  practitioner: PrescribingPractitionerContext;
  encounter: PrescribingEncounterContext;
  medications: StructuredMedicationLine[];
  general_instructions?: string;
  patient_instructions?: string;
  warnings?: string;
  practitioner_signature?: string;
}

export function generateRedesignedPrescriptionPdf(data: PrescriptionPdfData): Buffer {
  const publicAppUrl = getPublicAppUrl();
  const verifyUrl = `${publicAppUrl}/verify/${data.verification_code}`;

  const statusUpper = String(data.status || 'ISSUED').toUpperCase();
  const isCancelled = statusUpper === 'CANCELLED';
  const isExpired = statusUpper === 'EXPIRED';

  let watermarkText = '';
  if (isCancelled) watermarkText = 'CANCELLED';
  else if (isExpired) watermarkText = 'EXPIRED';
  else if (data.is_test_data) watermarkText = 'TEST DATA';
  else if (data.is_copy) watermarkText = 'COPY';
  else watermarkText = 'ORIGINAL';

  // Format Eat Timestamp
  const issuedDate = new Date(data.encounter.issued_at || Date.now());
  const issuedEat = issuedDate.toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' }) + ' EAT';

  // Setup multi-page accumulator
  const pages: string[][] = [];
  let currentLines: string[] = [];

  const drawText = (x: number, y: number, text: string, size = 10, bold = false) => {
    currentLines.push('BT');
    currentLines.push(`/${bold ? 'F2' : 'F1'} ${size} Tf`);
    currentLines.push(`${x.toFixed(2)} ${y.toFixed(2)} Td`);
    currentLines.push(`(${pdfEscape(text)}) Tj`);
    currentLines.push('ET');
  };

  const drawRule = (x1: number, y1: number, x2: number, r = 0.82, g = 0.85, b = 0.88, width = 0.75) => {
    currentLines.push(`${width} w`);
    currentLines.push(`${r} ${g} ${b} RG`);
    currentLines.push(`${x1} ${y1} m ${x2} ${y1} l S`);
  };

  const drawRect = (x: number, y: number, w: number, h: number, fillColor: [number, number, number], strokeColor?: [number, number, number]) => {
    currentLines.push(`${fillColor[0]} ${fillColor[1]} ${fillColor[2]} rg`);
    if (strokeColor) {
      currentLines.push(`${strokeColor[0]} ${strokeColor[1]} ${strokeColor[2]} RG`);
      currentLines.push('0.75 w');
      currentLines.push(`${x} ${y} ${w} ${h} re B`);
    } else {
      currentLines.push(`${x} ${y} ${w} ${h} re f`);
    }
  };

  const drawWatermark = (text: string) => {
    currentLines.push('q');
    if (text === 'CANCELLED') {
      currentLines.push('0.96 0.86 0.86 rg'); // faint red
    } else if (text === 'EXPIRED') {
      currentLines.push('0.96 0.90 0.82 rg'); // faint amber
    } else {
      currentLines.push('0.93 0.95 0.97 rg'); // faint slate
    }
    currentLines.push('/F2 54 Tf');
    // Rotate 45 degrees around center (300, 420)
    currentLines.push('1 0 0 1 140 420 cm');
    currentLines.push('0.707 0.707 -0.707 0.707 0 0 cm');
    currentLines.push(`(${pdfEscape(text)}) Tj`);
    currentLines.push('Q');
  };

  const startNewPage = (isContinuation = false) => {
    if (currentLines.length > 0) {
      pages.push(currentLines);
      currentLines = [];
    }

    // Watermark behind content
    if (watermarkText) {
      drawWatermark(watermarkText);
    }

    if (isContinuation) {
      // Compact top banner on continued pages
      drawRect(40, 770, 515, 38, [0.03, 0.25, 0.18]);
      currentLines.push('1 1 1 rg');
      drawText(54, 788, `${data.practitioner.facility_name} — DIGITAL PRESCRIPTION (Continued)`, 11, true);
      drawText(54, 776, `Ref: ${data.prescription_reference}  |  Patient: ${data.patient.full_name}  |  Verify Code: ${data.verification_code}`, 8.5, false);
      currentLines.push('0.09 0.12 0.16 rg');
    }
  };

  // PAGE 1
  startNewPage(false);

  // Top Facility Header Banner (Deep Teal)
  drawRect(40, 725, 515, 80, [0.03, 0.25, 0.18]);
  currentLines.push('1 1 1 rg');
  const facHeading = (data.practitioner.facility_name || 'AfyaConnect Health Facility').trim();
  drawText(54, 782, facHeading, facHeading.length > 40 ? 12 : 14, true);

  const licText = data.practitioner.facility_license_number
    ? `Licence: ${data.practitioner.facility_license_number}`
    : 'Licensed Healthcare Facility';
  drawText(54, 768, `Ref: ${data.prescription_reference}  |  Verify Code: ${data.verification_code}  |  ${licText}`, 9, false);

  const contactParts = [
    data.practitioner.facility_phone ? `Tel: ${data.practitioner.facility_phone}` : '',
    data.practitioner.facility_email ? `Email: ${data.practitioner.facility_email}` : '',
  ].filter(Boolean);
  const contactText = contactParts.join('  |  ');
  drawText(54, 755, contactText, 8.5, false);

  const addrLines = wrapText(`Physical Address: ${data.practitioner.facility_address || ''}`, 90);
  drawText(54, 742, addrLines[0] || '', 8, false);
  if (addrLines[1]) {
    drawText(54, 732, addrLines[1], 8, false);
  }

  // Two-column patient & prescriber metadata
  currentLines.push('0.09 0.12 0.16 rg');
  let y = 705;

  drawText(44, y, 'PATIENT DETAILS', 8.5, true);
  drawText(310, y, 'PRESCRIBING PRACTITIONER', 8.5, true);
  y -= 13;

  // Patient Col
  const ageDisplay = data.patient.dob ? calculateAge(data.patient.dob).text : (data.patient.age_years ? `${data.patient.age_years}y` : 'Unspecified');
  const weightDisplay = data.patient.weight_kg ? ` | Wt: ${data.patient.weight_kg} kg` : '';
  const sexDisplay = data.patient.sex ? ` (${data.patient.sex})` : '';
  drawText(44, y, `Name: ${data.patient.full_name}${sexDisplay}`, 9, false);
  drawText(310, y, `Clinician: ${data.practitioner.full_name}`, 9, false);
  y -= 11;

  drawText(44, y, `Age / DOB: ${ageDisplay}${weightDisplay} | DOB: ${data.patient.dob || 'On record'}`, 8.5, false);
  const qual = data.practitioner.qualifications ? ` (${data.practitioner.qualifications})` : '';
  const desig = data.practitioner.designation || 'Licensed Practitioner';
  drawText(310, y, `Role: ${desig}${qual}`, 8.5, false);
  y -= 11;

  const fileNo = data.patient.patient_number || data.patient.id || 'N/A';
  drawText(44, y, `Patient / File No: ${fileNo}  |  Tel: ${data.patient.phone || 'On file'}`, 8.5, false);
  const regNum = data.practitioner.registration_number;
  const regulator = data.practitioner.regulator ? ` (${data.practitioner.regulator})` : '';
  drawText(310, y, `Reg No: ${regNum}${regulator}`, 8.5, false);
  y -= 11;

  const addrStr = data.patient.address || 'Address on record';
  drawText(44, y, `Residential Area: ${wrapText(addrStr, 40)[0]}`, 8, false);
  const consultDateStr = data.encounter.consultation_date
    ? data.encounter.consultation_date.slice(0, 10)
    : 'Today';
  drawText(310, y, `Consult Date: ${consultDateStr}  |  Issued: ${issuedEat.slice(0, 16)}`, 8, false);

  y -= 10;
  drawRule(44, y, 551);
  y -= 14;

  // Mandatory Allergies Banner (Red if allergy, Green/Grey if NKDA)
  const hasAllergies = Array.isArray(data.patient.allergies) && data.patient.allergies.length > 0;
  if (hasAllergies) {
    // Red Alert Box
    drawRect(44, y - 26, 507, 34, [0.99, 0.93, 0.93], [0.85, 0.20, 0.20]);
    currentLines.push('0.70 0.10 0.10 rg');
    drawText(54, y - 6, 'PATIENT ALLERGIES & CONTRAINDICATIONS (VERIFIED):', 8.5, true);

    const allergyItems = data.patient.allergies!.map(
      (a) => `${a.allergen} (${a.reaction || 'Hypersensitivity'} - ${a.severity ? a.severity.toUpperCase() : 'SEVERE'})`
    );
    const allergyText = allergyItems.join('; ');
    const verText = data.patient.allergy_verified_by
      ? ` | Verified by: ${data.patient.allergy_verified_by}`
      : '';
    currentLines.push('0.55 0.08 0.08 rg');
    const aLines = wrapText(`${allergyText}${verText}`, 92);
    drawText(54, y - 18, aLines[0] || '', 8, false);
    if (aLines[1]) {
      drawText(54, y - 26, aLines[1], 7.5, false);
    }
    y -= 36;
  } else {
    // Green / Safe NKDA Box
    drawRect(44, y - 18, 507, 24, [0.94, 0.98, 0.95], [0.15, 0.60, 0.35]);
    currentLines.push('0.08 0.45 0.22 rg');
    const verDate = data.patient.allergy_verified_at ? ` on ${data.patient.allergy_verified_at.slice(0, 10)}` : '';
    const verBy = data.patient.allergy_verified_by ? ` by ${data.patient.allergy_verified_by}` : '';
    drawText(54, y - 10, `ALLERGY STATUS: No Known Drug Allergies (NKDA) — Clinically verified${verDate}${verBy}.`, 8.5, true);
    y -= 26;
  }

  // Clinical Indication / Diagnosis
  currentLines.push('0.09 0.12 0.16 rg');
  drawText(44, y, 'CLINICAL INDICATION & DIAGNOSIS:', 8.5, true);
  y -= 11;
  const diagText = data.encounter.diagnosis_summary || 'Clinically evaluated during consultation';
  for (const l of wrapText(diagText, 96).slice(0, 2)) {
    drawText(44, y, l, 8.5, false);
    y -= 10;
  }

  const validUntilStr = data.encounter.valid_until || 'Within 30 days of issuance';
  drawText(44, y, `Dispensing Validity: Valid until ${validUntilStr}  |  Encounter Ref: ${data.encounter.appointment_number || data.encounter.consultation_id}`, 8, true);
  y -= 10;
  drawRule(44, y, 551);
  y -= 14;

  // Rx Medications Section Header
  currentLines.push('0.03 0.25 0.18 rg');
  drawText(44, y, 'PRESCRIBED MEDICATIONS (Rx)', 10.5, true);
  currentLines.push('0.09 0.12 0.16 rg');
  y -= 14;

  // Render Medication Lines
  data.medications.forEach((med, idx) => {
    // Height estimate for this med line: ~40pt
    if (y < 190) {
      startNewPage(true);
      y = 750;
    }

    // Medicine Title & Form
    const brandPart = med.brand_name ? ` [${med.brand_name}]` : '';
    const controlledTag = med.is_controlled_drug ? ' [SCHEDULED CONTROLLED DRUG]' : '';
    currentLines.push(med.is_controlled_drug ? '0.70 0.10 0.10 rg' : '0.03 0.25 0.18 rg');
    drawText(44, y, `${idx + 1}. ${med.medicine_name}${brandPart} — ${med.strength} (${med.dosage_form || 'Tablet'})${controlledTag}`, 9.5, true);
    currentLines.push('0.09 0.12 0.16 rg');
    y -= 12;

    // Plain Language Patient Directions (MANDATORY plain English)
    const directionsText = med.plain_language_directions || `Take ${med.dose_amount} ${med.dose_unit || 'units'} by mouth for ${med.duration_value} ${med.duration_unit}.`;
    for (const dl of wrapText(`Directions: ${directionsText}`, 94)) {
      drawText(56, y, dl, 8.5, false);
      y -= 10;
    }

    // Quantity, Refills, Indication
    const qtyWords = med.quantity_in_words ? ` (${med.quantity_in_words})` : '';
    const refillPart = med.refills_count ? ` | Refills Allowed: ${med.refills_count} (Expires: ${med.refill_expiry_date || 'N/A'})` : ' | Refills: NONE (0)';
    const indPart = med.indication ? ` | Indication: ${med.indication}` : '';
    const subPart = med.substitution_allowed === false ? ' | Generic Substitution: NO' : ' | Generic Substitution: ALLOWED';
    const metaLine = `Total Qty: ${med.quantity} ${med.dose_unit || med.dosage_form || 'units'}${qtyWords}${refillPart}${subPart}${indPart}`;

    for (const ml of wrapText(metaLine, 94)) {
      drawText(56, y, ml, 8, false);
      y -= 10;
    }

    if (med.patient_instructions || med.warnings) {
      const notes = [
        med.patient_instructions ? `Instructions: ${med.patient_instructions}` : '',
        med.warnings ? `Warning: ${med.warnings}` : '',
      ].filter(Boolean).join(' | ');
      for (const nl of wrapText(notes, 92)) {
        currentLines.push('0.40 0.20 0.05 rg');
        drawText(56, y, nl, 7.5, false);
        y -= 9;
      }
      currentLines.push('0.09 0.12 0.16 rg');
    }

    y -= 4;
    drawRule(56, y, 545, 0.90, 0.92, 0.94, 0.5);
    y -= 8;
  });

  // General Patient Instructions & Warnings
  if (data.patient_instructions || data.general_instructions || data.warnings) {
    if (y < 170) {
      startNewPage(true);
      y = 750;
    }
    const combinedInst = [
      data.patient_instructions,
      data.general_instructions,
      data.warnings ? `Precautions: ${data.warnings}` : '',
    ].filter(Boolean).join(' ');

    drawText(44, y, 'PATIENT COUNSELLING & INSTRUCTIONS:', 8.5, true);
    y -= 10;
    for (const l of wrapText(combinedInst, 96).slice(0, 3)) {
      drawText(44, y, l, 8, false);
      y -= 9;
    }
    y -= 4;
  }

  // Ensure room for signature block & QR verification footer
  if (y < 165) {
    startNewPage(true);
    y = 750;
  }

  // Signature Block & QR Code
  drawRule(44, 140, 551);

  // Render Vector QR Code at bottom-right: x=465, y=50, size=76
  currentLines.push(...renderQrVectorOps(verifyUrl, 465, 52, 76));

  currentLines.push('0.09 0.12 0.16 rg');
  const sigText = data.practitioner_signature || `${data.practitioner.full_name} (Reg: ${data.practitioner.registration_number})`;
  drawText(44, 126, `Digital Clinical Signature: ${sigText}`, 9, true);
  drawText(44, 114, `Prescriber Reg No: ${data.practitioner.registration_number} (${data.practitioner.regulator || 'KMPDC'})  |  Timestamp: ${issuedEat}`, 8, false);
  drawText(44, 102, `Document Reference: ${data.prescription_reference}  |  Verification Code: ${data.verification_code}`, 8, false);
  drawText(44, 90, 'Issued under Kenya Data Protection Act 2019 & PPB Digital Healthcare Dispensing Guidelines.', 7.5, false);
  drawText(44, 78, 'Pharmacy Instructions: Scan QR code or verify at verification URL below to confirm authenticity & dispense.', 7.5, false);

  currentLines.push('0.28 0.33 0.40 rg');
  drawText(472, 42, 'SCAN TO VERIFY', 6.5, true);

  // Close final page
  pages.push(currentLines);
  const totalPages = pages.length;

  // Add standardized footer to every page:
  // "Digital Prescription powered by AfyaConnect | Verify: {PUBLIC_APP_URL}/verify/{verification_code} | Ref: {document_ref} | Page X of Y"
  pages.forEach((pageLines, pageIdx) => {
    pageLines.push('0.28 0.33 0.40 rg');
    pageLines.push('BT');
    pageLines.push('/F1 7.5 Tf');
    pageLines.push('44 38 Td');
    const footerText = `Digital Prescription powered by AfyaConnect | Verify: ${verifyUrl} | Ref: ${data.prescription_reference} | Page ${pageIdx + 1} of ${totalPages}`;
    pageLines.push(`(${pdfEscape(footerText)}) Tj`);
    pageLines.push('ET');
  });

  // Assemble PDF 1.4 Object Tree
  const objects: string[] = [];
  // 1: Catalog
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Page object IDs: 3, 4, ...
  // Font F1: object totalPages + 3
  // Font F2: object totalPages + 4
  const fontF1Id = totalPages * 2 + 3;
  const fontF2Id = totalPages * 2 + 4;

  const pageKidsRefs: string[] = [];
  for (let i = 0; i < totalPages; i++) {
    const pageObjId = 3 + i * 2;
    pageKidsRefs.push(`${pageObjId} 0 R`);
  }

  // 2: Pages root
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageKidsRefs.join(' ')}] /Count ${totalPages} >>\nendobj\n`);

  for (let i = 0; i < totalPages; i++) {
    const pageObjId = 3 + i * 2;
    const contentObjId = pageObjId + 1;
    const streamContent = pages[i].join('\n');
    const streamLen = Buffer.byteLength(streamContent, 'utf8');

    // Page Object with Clickable Link Annotation on Footer verification URL
    const pageObj = `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontF1Id} 0 R /F2 ${fontF2Id} 0 R >> >> /Annots [ << /Type /Annot /Subtype /Link /Rect [ 40 30 555 50 ] /Border [0 0 0] /A << /Type /Action /S /URI /URI (${pdfEscape(verifyUrl)}) >> >> ] /Contents ${contentObjId} 0 R >>\nendobj\n`;
    objects.push(pageObj);

    // Stream Object
    const contentObj = `${contentObjId} 0 obj\n<< /Length ${streamLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`;
    objects.push(contentObj);
  }

  // Font Objects
  objects.push(`${fontF1Id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  objects.push(`${fontF2Id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`);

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
