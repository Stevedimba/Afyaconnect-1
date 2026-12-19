import QRCode from 'qrcode';
import {
  ClinicalDocumentRecord,
  ClinicalPrescriptionRecord,
  ClinicalLaboratoryRequestRecord,
  ClinicalSpecialistReferralRecord,
} from '../../types/index.ts';
import { generateRedesignedPrescriptionPdf } from '../clinical/prescriptionPdfRedesign.ts';
import { formatPlainLanguageDirections } from '../clinical/prescriptionSafetyEngine.ts';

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

function getDocumentHeading(doc: ClinicalDocumentRecord): string {
  switch (doc.document_type) {
    case 'medication_prescription':
      return (doc.facility_name || 'Issuing Healthcare Facility').trim();
    case 'laboratory_request':
      return 'AFYACONNECT LABORATORY INVESTIGATION REQUEST';
    case 'imaging_request':
      return 'AFYACONNECT DIAGNOSTIC & IMAGING REQUEST';
    case 'specialist_referral':
      return 'AFYACONNECT SPECIALIST CLINICAL REFERRAL';
    default:
      return 'AFYACONNECT CLINICAL REFERRAL & REQUEST';
  }
}

/**
 * Draws a real scannable QR code directly into the PDF 1.4 vector stream using `qrcode`.
 */
function renderQrVectorOps(qrPayload: string, originX: number, originY: number, boxSizePt: number): string[] {
  const ops: string[] = [];
  try {
    const qr = QRCode.create(qrPayload || 'AFYACONNECT', { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cell = boxSizePt / count;
    // White quiet zone background
    ops.push('1 1 1 rg');
    ops.push(`${(originX - 4).toFixed(2)} ${(originY - 4).toFixed(2)} ${(boxSizePt + 8).toFixed(2)} ${(boxSizePt + 8).toFixed(2)} re f`);
    // Black QR modules (PDF Y goes upwards, so invert row index)
    ops.push('0.05 0.08 0.12 rg');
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
    // Fallback frame if payload generation fails
    ops.push('0.85 0.88 0.91 rg');
    ops.push(`${originX} ${originY} ${boxSizePt} ${boxSizePt} re f`);
  }
  return ops;
}

export interface ClinicalPdfBuildInput {
  document: ClinicalDocumentRecord;
  prescription?: ClinicalPrescriptionRecord;
  labRequest?: ClinicalLaboratoryRequestRecord;
  referral?: ClinicalSpecialistReferralRecord;
}

/**
 * Generates an A4 PDF 1.4 buffer for Medication Prescriptions, Laboratory Requests,
 * Diagnostic/Imaging Requests, and Specialist Referrals, complete with embedded QR verification.
 */
export function generateClinicalDocumentPdfBuffer(input: ClinicalPdfBuildInput): Buffer {
  const { document: doc, prescription, labRequest, referral } = input;

  if (doc.document_type === 'medication_prescription' && prescription) {
    const structuredMeds = (prescription.medications || []).map((m: any) => {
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
        patient_instructions: m.clinical_instructions || m.additional_instructions,
        warnings: m.warnings,
        indication: m.indication || prescription.diagnosis_indication,
        substitution_allowed: m.substitution_allowed !== false,
      };
    });

    return generateRedesignedPrescriptionPdf({
      prescription_reference: doc.document_reference,
      verification_code: doc.verification_code,
      status: doc.status || 'issued',
      is_copy: Boolean((doc as any).is_copy),
      is_test_data: Boolean((doc as any).is_test_data || doc.facility_name?.includes('Test')),
      patient: {
        id: doc.patient_id,
        patient_number: (doc as any).patient_number || doc.patient_id,
        full_name: doc.patient_name,
        dob: doc.patient_dob,
        phone: doc.patient_phone,
        address: (doc as any).patient_address,
        sex: (doc as any).patient_sex || 'Unspecified',
        weight_kg: (doc as any).patient_weight_kg,
        allergy_status:
          (doc as any).allergy_status || ((doc as any).patient_allergies?.length ? 'ALLERGIES_RECORDED' : 'NKDA'),
        allergies: (doc as any).patient_allergies || [],
        allergy_verified_by: (doc as any).allergy_verified_by || doc.practitioner_name,
        allergy_verified_at: (doc as any).allergy_verified_at || doc.issued_at,
      },
      practitioner: {
        id: doc.practitioner_id,
        full_name: doc.practitioner_name,
        designation: doc.practitioner_category,
        qualifications: doc.practitioner_qualifications,
        registration_number: doc.practitioner_reg_number,
        regulator: (doc as any).practitioner_regulator || 'KMPDC',
        facility_id: doc.facility_id,
        facility_name: doc.facility_name,
        facility_license_number: (doc as any).facility_license_number,
        facility_phone: doc.facility_phone,
        facility_email: (doc as any).facility_email,
        facility_address: doc.facility_address,
      },
      encounter: {
        consultation_id: doc.consultation_id,
        appointment_number: doc.appointment_number,
        consultation_date: doc.consultation_date,
        issued_at: doc.issued_at,
        valid_until: doc.expires_at,
        diagnosis_summary: prescription.diagnosis_indication,
        late_signing_reason: (doc as any).late_signing_reason,
      },
      medications: structuredMeds,
      general_instructions: prescription.general_instructions,
      patient_instructions: undefined, // internal practitioner notes stripped from patient copy
      warnings: (prescription as any).warnings,
      practitioner_signature: doc.practitioner_signature,
    });
  }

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

  const isPrescription = doc.document_type === 'medication_prescription';

  // Top Header Banner (Deep Teal #073F2D)
  lines.push('0.03 0.25 0.18 rg');
  lines.push('40 732 515 70 re f');
  lines.push('1 1 1 rg');
  if (isPrescription) {
    const facilityHeading = (doc.facility_name || 'Issuing Healthcare Facility').trim();
    const headingSize = facilityHeading.length > 46 ? 13 : 15;
    drawText(54, 778, facilityHeading, headingSize, true);
    drawText(
      54,
      760,
      `Ref: ${doc.document_reference}  |  Verify Code: ${doc.verification_code}`,
      9.5,
      false
    );
    drawText(
      54,
      745,
      `Tel: ${doc.facility_phone || 'AfyaConnect Network'}  |  ${doc.facility_address || 'Kenya Healthcare Ecosystem'}  |  v${doc.version}`,
      8.5,
      false
    );
  } else {
    drawText(54, 778, getDocumentHeading(doc), 13.5, true);
    drawText(
      54,
      760,
      `${doc.facility_name}  |  Ref: ${doc.document_reference}  |  Verify Code: ${doc.verification_code}`,
      9,
      false
    );
    drawText(
      54,
      745,
      `Tel: ${doc.facility_phone || 'AfyaConnect Network'}  |  ${doc.facility_address || 'Kenya Healthcare Ecosystem'}  |  v${doc.version}`,
      8,
      false
    );
  }

  // Patient & Practitioner Metadata Grid
  lines.push('0.09 0.12 0.16 rg');
  let y = 710;
  drawText(44, y, 'PATIENT DETAILS', 9, true);
  drawText(305, y, 'ISSUING PRACTITIONER & CONSULTATION', 9, true);
  y -= 14;
  drawText(44, y, `Patient: ${doc.patient_name}`, 10, false);
  drawText(305, y, `${doc.practitioner_name} (${doc.practitioner_category})`, 10, false);
  y -= 13;
  drawText(44, y, `Phone: ${doc.patient_phone || 'On file'}`, 9, false);
  drawText(305, y, `Reg No: ${doc.practitioner_reg_number} | ${doc.practitioner_qualifications || 'Licensed'}`, 9, false);
  y -= 13;
  drawText(44, y, `Consultation ID: ${doc.appointment_number || doc.consultation_id}`, 9, false);
  drawText(305, y, `Issued: ${new Date(doc.issued_at).toLocaleString('en-KE')}`, 9, false);
  y -= 13;
  drawText(44, y, `Consultation Date: ${doc.consultation_date}`, 9, false);
  drawText(305, y, `Priority: ${doc.priority || 'Routine'}  |  Status: ${doc.status}`, 9, false);

  if (doc.amended_from_document_id) {
    y -= 13;
    lines.push('0.65 0.25 0.05 rg');
    drawText(44, y, `AMENDED VERSION v${doc.version} - Supersedes prior document (${doc.amendment_reason || 'Practitioner clinical amendment'})`, 8.5, true);
    lines.push('0.09 0.12 0.16 rg');
  }

  y -= 12;
  drawRule(44, y, 551);
  y -= 18;

  // Document-type specific body
  if (doc.document_type === 'medication_prescription' && prescription) {
    lines.push('0.09 0.12 0.16 rg');
    drawText(44, y, 'CLINICAL INDICATION / DIAGNOSIS SUMMARY:', 9, true);
    y -= 13;
    for (const l of wrapText(prescription.diagnosis_indication || 'As clinically evaluated during consultation', 90).slice(0, 2)) {
      drawText(44, y, l, 9, false);
      y -= 12;
    }
    if (prescription.general_instructions) {
      for (const l of wrapText(`General Instructions: ${prescription.general_instructions}`, 90).slice(0, 2)) {
        drawText(44, y, l, 9, false);
        y -= 12;
      }
    }
    if (prescription.practitioner_notes) {
      for (const l of wrapText(`Practitioner Notes: ${prescription.practitioner_notes}`, 90).slice(0, 2)) {
        drawText(44, y, l, 8.5, false);
        y -= 11;
      }
    }

    y -= 6;
    drawRule(44, y, 551);
    y -= 18;
    lines.push('0.03 0.25 0.18 rg');
    drawText(44, y, 'PRESCRIBED MEDICATIONS (Rx)', 11, true);
    lines.push('0.09 0.12 0.16 rg');
    y -= 16;

    prescription.medications.forEach((med, idx) => {
      if (y < 152) return;
      drawText(44, y, `${idx + 1}. ${med.medicine_name} (${med.strength}) - Dosage: ${med.dosage}`, 10, true);
      y -= 13;
      drawText(
        56,
        y,
        `Route: ${med.route}  |  Freq: ${med.frequency}  |  Duration: ${med.duration}  |  Qty: ${med.quantity}`,
        9,
        false
      );
      y -= 12;
      const extras = [
        med.refill_instructions ? `Refills: ${med.refill_instructions}` : '',
        med.clinical_instructions ? `Instructions: ${med.clinical_instructions}` : '',
        med.additional_instructions ? `Notes: ${med.additional_instructions}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      if (extras) {
        for (const l of wrapText(extras, 86).slice(0, 2)) {
          drawText(56, y, l, 8.5, false);
          y -= 11;
        }
      }
      y -= 5;
    });
  } else if ((doc.document_type === 'laboratory_request' || doc.document_type === 'imaging_request') && labRequest) {
    lines.push('0.03 0.25 0.18 rg');
    drawText(
      44,
      y,
      doc.document_type === 'imaging_request' ? 'REQUESTED IMAGING / DIAGNOSTIC STUDIES' : 'REQUESTED LABORATORY INVESTIGATIONS',
      11,
      true
    );
    lines.push('0.09 0.12 0.16 rg');
    y -= 16;

    labRequest.investigations.forEach((inv, idx) => {
      if (y < 230) return;
      drawText(44, y, `${idx + 1}. ${inv.test_name}${inv.specimen_or_modality ? ` (${inv.specimen_or_modality})` : ''}`, 10, true);
      y -= 13;
      if (inv.notes) {
        for (const l of wrapText(`Notes: ${inv.notes}`, 88).slice(0, 2)) {
          drawText(56, y, l, 8.5, false);
          y -= 11;
        }
      }
      y -= 4;
    });

    y -= 6;
    drawRule(44, y, 551);
    y -= 16;
    drawText(44, y, `PRIORITY LEVEL: ${labRequest.priority.toUpperCase()}`, 9.5, true);
    y -= 15;
    drawText(44, y, 'CLINICAL INDICATION:', 9, true);
    y -= 12;
    for (const l of wrapText(labRequest.clinical_indication, 90).slice(0, 3)) {
      drawText(44, y, l, 9, false);
      y -= 12;
    }
    if (labRequest.relevant_clinical_notes) {
      y -= 4;
      drawText(44, y, 'RELEVANT CLINICAL NOTES:', 9, true);
      y -= 12;
      for (const l of wrapText(labRequest.relevant_clinical_notes, 90).slice(0, 3)) {
        drawText(44, y, l, 9, false);
        y -= 12;
      }
    }
    if (labRequest.additional_instructions) {
      y -= 4;
      drawText(44, y, 'PATIENT PREPARATION / ADDITIONAL INSTRUCTIONS:', 9, true);
      y -= 12;
      for (const l of wrapText(labRequest.additional_instructions, 90).slice(0, 3)) {
        drawText(44, y, l, 9, false);
        y -= 12;
      }
    }
  } else if (referral) {
    lines.push('0.03 0.25 0.18 rg');
    drawText(44, y, `SPECIALIST REFERRAL DETAILS - ${referral.specialty_required.toUpperCase()}`, 11, true);
    lines.push('0.09 0.12 0.16 rg');
    y -= 16;
    drawText(
      44,
      y,
      `Target Specialty: ${referral.specialty_required}  |  Priority: ${referral.priority.toUpperCase()}`,
      9.5,
      true
    );
    y -= 14;
    if (referral.preferred_facility_or_specialist) {
      drawText(44, y, `Preferred Facility / Specialist: ${referral.preferred_facility_or_specialist}`, 9, false);
      y -= 14;
    }
    if (referral.working_diagnosis) {
      drawText(44, y, 'WORKING DIAGNOSIS:', 9, true);
      y -= 12;
      for (const l of wrapText(referral.working_diagnosis, 90).slice(0, 2)) {
        drawText(44, y, l, 9, false);
        y -= 12;
      }
      y -= 4;
    }
    drawText(44, y, 'REASON FOR REFERRAL:', 9, true);
    y -= 12;
    for (const l of wrapText(referral.reason_for_referral, 90).slice(0, 3)) {
      drawText(44, y, l, 9, false);
      y -= 12;
    }
    y -= 4;
    drawText(44, y, 'RELEVANT CLINICAL HISTORY:', 9, true);
    y -= 12;
    for (const l of wrapText(referral.relevant_clinical_history, 90).slice(0, 4)) {
      drawText(44, y, l, 9, false);
      y -= 12;
    }
    y -= 4;
    drawText(44, y, 'REQUESTED ASSESSMENT OR INTERVENTION:', 9, true);
    y -= 12;
    for (const l of wrapText(referral.requested_assessment_or_intervention, 90).slice(0, 3)) {
      drawText(44, y, l, 9, false);
      y -= 12;
    }
    if (referral.attachments && referral.attachments.length > 0) {
      y -= 4;
      drawText(44, y, `Attached Clinical Files (${referral.attachments.length}): ${referral.attachments.map((a) => a.file_name).join(', ')}`, 8.5, false);
    }
  }

  // Electronic Signature, QR Code Verification Block & Compliance Footer
  drawRule(44, 136, 551);
  // Render real vector QR Code on the bottom-right corner
  lines.push(...renderQrVectorOps(doc.qr_payload, 468, 46, 78));

  lines.push('0.09 0.12 0.16 rg');
  drawText(44, 120, `Electronic Signature: ${doc.practitioner_signature}`, 9.5, true);
  drawText(44, 106, `Document Ref: ${doc.document_reference}  |  Verification Code: ${doc.verification_code}`, 8.5, false);
  drawText(44, 93, `Signed At: ${new Date(doc.signed_at).toLocaleString('en-KE')}  |  Document ID: ${doc.id}`, 8, false);
  drawText(44, 80, 'Scan QR code or verify Verification Code inside AfyaConnect Partner Portal to confirm authenticity.', 8, false);
  drawText(44, 67, 'Issued under Kenya Data Protection Act 2019 & MOH Clinical Governance Standards. Non-editable patient copy.', 7.5, false);
  if (isPrescription) {
    lines.push('0.28 0.33 0.40 rg');
    drawStyledSegments(44, 38, [
      { text: 'DIGITAL PRESCRIPTION ', size: 8, bold: true },
      { text: 'powered by Afyaconnect', size: 8, bold: false },
    ]);
  }
  lines.push('0.28 0.33 0.40 rg');
  drawText(478, 36, 'SCAN QR TO VERIFY', 6.5, true);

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
