import crypto from 'crypto';
import QRCode from 'qrcode';
import {
  ConsolidatedBookingReceipt,
  EtimsTaxClassification,
  KlinikTaxConfig,
  ProviderTaxInvoicingProfile,
  SellerTaxInvoiceRecord,
  TaxCreditNoteRecord,
} from '../../types/index.ts';
import { fromCents, toCents } from '../financeEngine.ts';

let ephemeralDevKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const raw =
    process.env.ETIMS_CREDENTIALS_ENCRYPTION_KEY ||
    process.env.ENCRYPTION_KEY_AES256 ||
    '';
  if (raw.trim().length > 0) {
    return crypto.createHash('sha256').update(raw.trim()).digest();
  }
  if (!ephemeralDevKey) {
    // Stable within process lifecycle without embedding any hardcoded credential
    const seed = `${process.pid}:${process.cwd()}:afyaconnect-etims-vault`;
    ephemeralDevKey = crypto.createHash('sha256').update(seed).digest();
  }
  return ephemeralDevKey;
}

export function encryptEtimsCredentials(payload: Record<string, any>): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(payload || {});
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptEtimsCredentials(ciphertext?: string): Record<string, any> | null {
  if (!ciphertext || typeof ciphertext !== 'string') return null;
  const parts = ciphertext.split(':');
  if (parts.length !== 3) return null;
  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const enc = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted);
  } catch {
    return null;
  }
}

export function redactKlinikTaxConfig(cfg: KlinikTaxConfig): KlinikTaxConfig {
  const hasEnvCreds = Boolean(
    process.env.KLINIK_ETIMS_CLIENT_ID && process.env.KLINIK_ETIMS_CLIENT_SECRET
  );
  const { etims_encrypted_credentials, ...safe } = cfg;
  return {
    ...safe,
    has_credentials: Boolean(etims_encrypted_credentials || hasEnvCreds),
  };
}

export function redactProviderTaxProfile(profile: ProviderTaxInvoicingProfile): ProviderTaxInvoicingProfile {
  const { etims_encrypted_credentials, ...safe } = profile;
  return {
    ...safe,
    has_credentials: Boolean(etims_encrypted_credentials),
  };
}

export function validateEtimsEndpointUrl(rawUrl?: string): { valid: boolean; reason?: string; parsed?: URL } {
  if (!rawUrl || !rawUrl.trim()) {
    return { valid: false, reason: 'eTIMS API base URL is not configured.' };
  }
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') {
      return { valid: false, reason: 'eTIMS endpoint must use HTTPS.' };
    }
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return { valid: false, reason: 'Private or loopback eTIMS endpoint hosts are blocked for SSRF protection.' };
    }
    return { valid: true, parsed: u };
  } catch {
    return { valid: false, reason: 'Invalid eTIMS endpoint URL syntax.' };
  }
}

export function getVatClassificationLabel(code: EtimsTaxClassification, ratePct?: number): string {
  switch (code) {
    case 'EX':
      return 'EX – Exempt Supply, subject to applicable Kenyan tax classification.';
    case 'ZR':
      return 'ZR – Zero-Rated Supply (0%), subject to applicable Kenyan tax classification.';
    case 'B_16':
      return `Standard Rated – ${Number(ratePct ?? 16)}%, subject to applicable tax treatment.`;
    case 'NON_VAT':
      return 'Non-VAT Registered / Below Statutory Threshold, subject to applicable Kenyan tax classification.';
    default:
      return `Other Approved Kenyan Tax Classification (${Number(ratePct ?? 0)}%).`;
  }
}

export function getDefaultVatRateForCode(code: EtimsTaxClassification, vatRegistered: boolean): number {
  if (!vatRegistered) return 0;
  if (code === 'B_16') return 16;
  return 0;
}

export function computeVatFromGross(
  grossKes: number,
  vatCode: EtimsTaxClassification,
  vatRatePct: number,
  vatRegistered: boolean
): { gross_kes: number; net_ex_vat_kes: number; vat_kes: number; effective_rate_pct: number } {
  const grossCents = Math.max(0, toCents(grossKes));
  const effectiveRate = vatRegistered && vatCode === 'B_16' ? Math.max(0, Number(vatRatePct || 16)) : vatRegistered && vatCode === 'OTHER' ? Math.max(0, Number(vatRatePct || 0)) : 0;
  if (effectiveRate <= 0) {
    return {
      gross_kes: fromCents(grossCents),
      net_ex_vat_kes: fromCents(grossCents),
      vat_kes: 0,
      effective_rate_pct: 0,
    };
  }
  const divisor = 1 + effectiveRate / 100;
  const netCents = Math.round(grossCents / divisor);
  const vatCents = grossCents - netCents;
  return {
    gross_kes: fromCents(grossCents),
    net_ex_vat_kes: fromCents(netCents),
    vat_kes: fromCents(vatCents),
    effective_rate_pct: effectiveRate,
  };
}

export function computeGrossFromExVat(
  netExVatKes: number,
  vatCode: EtimsTaxClassification,
  vatRatePct: number,
  vatRegistered: boolean
): { gross_kes: number; net_ex_vat_kes: number; vat_kes: number; effective_rate_pct: number } {
  const netCents = Math.max(0, toCents(netExVatKes));
  const effectiveRate = vatRegistered && vatCode === 'B_16' ? Math.max(0, Number(vatRatePct || 16)) : vatRegistered && vatCode === 'OTHER' ? Math.max(0, Number(vatRatePct || 0)) : 0;
  if (effectiveRate <= 0) {
    return {
      gross_kes: fromCents(netCents),
      net_ex_vat_kes: fromCents(netCents),
      vat_kes: 0,
      effective_rate_pct: 0,
    };
  }
  const vatCents = Math.round((netCents * effectiveRate) / 100);
  return {
    gross_kes: fromCents(netCents + vatCents),
    net_ex_vat_kes: fromCents(netCents),
    vat_kes: fromCents(vatCents),
    effective_rate_pct: effectiveRate,
  };
}

export function normalizeMpesaReference(ref?: string): string {
  return String(ref || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

// =============================================================================
// PDF 1.4 GENERATION WITH EMBEDDED VECTOR QR CODE (NO EXTERNAL BINARY DEPS)
// =============================================================================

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

function fmtKesStr(val: number): string {
  return `KES ${Number(val || 0).toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function renderQrVectorOps(qrPayload: string, originX: number, originY: number, boxSizePt: number): string[] {
  const ops: string[] = [];
  if (!qrPayload) return ops;
  try {
    const qr = QRCode.create(qrPayload, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const cell = boxSizePt / count;
    ops.push('1 1 1 rg');
    ops.push(`${(originX - 4).toFixed(2)} ${(originY - 4).toFixed(2)} ${(boxSizePt + 8).toFixed(2)} ${(boxSizePt + 8).toFixed(2)} re f`);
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
    // Ignore failed QR vector op cleanly
  }
  return ops;
}

function compilePdf14(streamOps: string[]): Buffer {
  const streamContent = streamOps.join('\n');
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

function pdfText(ops: string[], x: number, y: number, text: string, size = 10, bold = false) {
  ops.push('BT');
  ops.push(`/${bold ? 'F2' : 'F1'} ${size} Tf`);
  ops.push(`${x} ${y} Td`);
  ops.push(`(${pdfEscape(text)}) Tj`);
  ops.push('ET');
}

function pdfRule(ops: string[], x1: number, y1: number, x2: number) {
  ops.push('0.75 w');
  ops.push('0.82 0.85 0.88 RG');
  ops.push(`${x1} ${y1} m ${x2} ${y1} l S`);
}

export function generateConsolidatedReceiptPdfBuffer(
  receipt: ConsolidatedBookingReceipt,
  providerInv?: SellerTaxInvoiceRecord,
  klinikInv?: SellerTaxInvoiceRecord
): Buffer {
  const ops: string[] = [];
  // Header banner
  ops.push('0.03 0.25 0.18 rg');
  ops.push('40 738 515 64 re f');
  ops.push('1 1 1 rg');
  pdfText(ops, 54, 778, 'AFYACONNECT - BOOKING RECEIPT', 14, true);
  pdfText(ops, 54, 761, 'afyaconnect.co.ke  |  Operated by Klinik Telehealth Ltd', 9.5, false);
  pdfText(ops, 54, 747, 'CONSOLIDATED PAYMENT RECEIPT (NOT AN eTIMS TAX INVOICE)', 8.5, true);

  ops.push('0.09 0.12 0.16 rg');
  let y = 716;
  pdfText(ops, 44, y, `Receipt No: ${receipt.receipt_number}`, 10, true);
  pdfText(ops, 320, y, `Date: ${new Date(receipt.issued_at).toLocaleString('en-KE')}`, 9.5, false);
  y -= 16;
  pdfText(ops, 44, y, `Patient: ${receipt.patient_name}`, 9.5, false);
  pdfText(ops, 320, y, `Phone: ${receipt.patient_phone || 'On file'}`, 9.5, false);
  y -= 15;
  pdfText(ops, 44, y, `Provider: ${receipt.provider_display_name}`, 9.5, true);
  pdfText(ops, 320, y, `Booking Ref: ${receipt.booking_reference}`, 9.5, false);
  y -= 15;
  pdfText(ops, 44, y, `Service: ${receipt.service_description}`, 9.5, false);
  y -= 14;
  pdfText(ops, 44, y, `Appointment: ${receipt.appointment_datetime_label}`, 9.5, false);

  y -= 14;
  pdfRule(ops, 44, y, 551);
  y -= 18;

  // Table header
  ops.push('0.94 0.96 0.97 rg');
  ops.push(`44 ${y - 6} 507 20 re f`);
  ops.push('0.09 0.12 0.16 rg');
  pdfText(ops, 50, y, 'Description', 9, true);
  pdfText(ops, 310, y, 'Seller', 9, true);
  pdfText(ops, 465, y, 'Amount', 9, true);
  y -= 22;

  for (const item of receipt.line_items) {
    pdfText(ops, 50, y, item.description.slice(0, 48), 9, false);
    pdfText(ops, 310, y, item.seller_name.slice(0, 28), 9, false);
    pdfText(ops, 465, y, fmtKesStr(item.amount_kes), 9, true);
    y -= 16;
  }

  pdfRule(ops, 44, y + 6, 551);
  y -= 10;
  pdfText(ops, 50, y, 'TOTAL PAID', 10, true);
  pdfText(ops, 465, y, fmtKesStr(receipt.total_paid_kes), 10, true);
  y -= 20;

  pdfText(ops, 44, y, `Payment Method: ${receipt.payment_method}   |   Transaction Code: ${receipt.mpesa_transaction_code}`, 9, false);
  y -= 14;
  pdfText(ops, 44, y, `Payment Status: ${receipt.payment_status}`, 9, true);
  y -= 18;

  pdfRule(ops, 44, y, 551);
  y -= 16;
  pdfText(ops, 44, y, 'PAYMENT ALLOCATION', 9.5, true);
  y -= 14;
  pdfText(ops, 52, y, `- Medical service amount: ${fmtKesStr(receipt.medical_service_amount_kes)}`, 9, false);
  pdfText(ops, 320, y, `Provider payable: ${fmtKesStr(receipt.provider_payable_kes)}`, 9, true);
  y -= 13;
  pdfText(ops, 52, y, `- Platform fee: ${fmtKesStr(receipt.platform_fee_kes)}`, 9, false);
  pdfText(
    ops,
    320,
    y,
    `Klinik platform revenue: ${fmtKesStr(receipt.klinik_platform_revenue_kes)} (${receipt.klinik_vat_inclusive ? 'VAT-inclusive' : 'Ex-VAT'})`,
    9,
    true
  );
  y -= 13;
  pdfText(ops, 52, y, `- Total collected: ${fmtKesStr(receipt.total_paid_kes)}`, 9, false);
  y -= 20;

  pdfRule(ops, 44, y, 551);
  y -= 16;
  pdfText(ops, 44, y, 'TAX INVOICE REFERENCES', 9.5, true);
  y -= 14;
  const provLabel =
    providerInv && providerInv.status === 'ISSUED' && providerInv.invoice_number
      ? `Issued: ${providerInv.invoice_number} (CU: ${providerInv.etims_control_unit_number || 'Recorded'})`
      : 'Pending eTIMS Issuance';
  const klinikLabel =
    klinikInv && klinikInv.status === 'ISSUED' && klinikInv.invoice_number
      ? `Issued: ${klinikInv.invoice_number} (CU: ${klinikInv.etims_control_unit_number || 'Recorded'})`
      : 'Pending eTIMS Issuance';

  pdfText(ops, 52, y, `1. Provider Medical Service Tax Invoice: ${provLabel}`, 9, false);
  y -= 13;
  pdfText(ops, 52, y, `2. Klinik Platform Fee Tax Invoice: ${klinikLabel}`, 9, false);
  y -= 20;

  pdfRule(ops, 44, y, 551);
  y -= 16;
  pdfText(ops, 44, y, 'IMPORTANT TERMS', 9, true);
  y -= 13;
  for (const l of wrapText(receipt.terms_notice, 94)) {
    pdfText(ops, 44, y, l, 8.3, false);
    y -= 11;
  }

  return compilePdf14(ops);
}

export function generateSellerTaxInvoicePdfBuffer(invoice: SellerTaxInvoiceRecord): Buffer {
  const ops: string[] = [];
  const isProvider = invoice.issuer_type === 'provider';

  // Header
  ops.push(isProvider ? '0.09 0.18 0.32 rg' : '0.03 0.25 0.18 rg');
  ops.push('40 738 515 64 re f');
  ops.push('1 1 1 rg');
  pdfText(ops, 54, 778, invoice.seller_legal_name.toUpperCase().slice(0, 52), 13.5, true);
  if (isProvider) {
    pdfText(
      ops,
      54,
      761,
      `${invoice.seller_licence_label || 'Registered Healthcare Provider'}  |  KRA PIN: ${invoice.seller_kra_pin || 'Pending Verification'}`,
      9,
      false
    );
  } else {
    pdfText(
      ops,
      54,
      761,
      `AfyaConnect Marketplace  |  KRA PIN: ${invoice.seller_kra_pin}${invoice.seller_vat_number ? `  |  VAT Reg: ${invoice.seller_vat_number}` : ''}`,
      9,
      false
    );
  }
  pdfText(ops, 54, 747, invoice.seller_address || 'Nairobi, Kenya', 8.5, false);

  ops.push('0.09 0.12 0.16 rg');
  let y = 716;
  const invDisplay =
    invoice.status === 'ISSUED' && invoice.invoice_number
      ? invoice.invoice_number
      : 'Pending eTIMS Issuance';
  const cuDisplay =
    invoice.status === 'ISSUED' && invoice.etims_control_unit_number
      ? invoice.etims_control_unit_number
      : 'Pending eTIMS Issuance';

  pdfText(ops, 44, y, `TAX INVOICE NO: ${invDisplay}`, 11, true);
  pdfText(ops, 340, y, `Date: ${invoice.issue_date}`, 9.5, false);
  y -= 15;
  pdfText(ops, 44, y, `eTIMS Control Unit: ${cuDisplay}`, 9.5, false);
  pdfText(ops, 340, y, `Status: ${invoice.status}`, 9.5, true);
  y -= 15;
  pdfText(ops, 44, y, `Bill To: ${invoice.bill_to_name}`, 9.5, false);
  pdfText(ops, 340, y, `Booking Ref: ${invoice.booking_reference}`, 9.5, false);
  y -= 14;
  pdfText(ops, 44, y, `Receipt Ref: ${invoice.receipt_number}`, 9, false);
  pdfText(ops, 340, y, `M-Pesa Reference: ${invoice.mpesa_reference}`, 9, false);

  y -= 14;
  pdfRule(ops, 44, y, 551);
  y -= 18;

  ops.push('0.94 0.96 0.97 rg');
  ops.push(`44 ${y - 6} 507 20 re f`);
  ops.push('0.09 0.12 0.16 rg');
  pdfText(ops, 50, y, 'Description', 9, true);
  pdfText(ops, 355, y, 'Qty', 9, true);
  pdfText(ops, 405, y, 'Ex-VAT', 9, true);
  pdfText(ops, 475, y, 'Amount', 9, true);
  y -= 22;

  for (const li of invoice.line_items) {
    pdfText(ops, 50, y, li.description.slice(0, 52), 9, false);
    pdfText(ops, 360, y, String(li.quantity), 9, false);
    pdfText(ops, 405, y, fmtKesStr(li.subtotal_ex_vat_kes), 9, false);
    pdfText(ops, 475, y, fmtKesStr(li.total_kes), 9, true);
    y -= 16;
  }

  pdfRule(ops, 44, y + 6, 551);
  y -= 12;
  pdfText(ops, 360, y, `Subtotal: ${fmtKesStr(invoice.subtotal_ex_vat_kes)}`, 9.5, false);
  y -= 14;
  pdfText(ops, 360, y, `VAT: ${fmtKesStr(invoice.vat_amount_kes)}`, 9.5, false);
  y -= 15;
  pdfText(ops, 360, y, `TOTAL: ${fmtKesStr(invoice.total_kes)}`, 10.5, true);
  y -= 24;

  pdfRule(ops, 44, y, 551);
  y -= 16;
  pdfText(ops, 44, y, `VAT Classification: ${invoice.vat_classification_label}`, 9, true);
  y -= 15;
  for (const l of wrapText(invoice.seller_note, 90)) {
    pdfText(ops, 44, y, l, 8.8, false);
    y -= 12;
  }

  if (invoice.status === 'ISSUED' && invoice.etims_qr_payload) {
    pdfRule(ops, 44, 145, 551);
    ops.push(...renderQrVectorOps(invoice.etims_qr_payload, 468, 48, 78));
    ops.push('0.09 0.12 0.16 rg');
    pdfText(ops, 44, 118, 'KRA eTIMS Verification Details', 9.5, true);
    pdfText(ops, 44, 104, `Control Unit: ${invoice.etims_control_unit_number || 'N/A'}`, 8.5, false);
    pdfText(ops, 44, 90, `Acknowledgement Ref: ${invoice.etims_acknowledgement_ref || 'Confirmed'}`, 8.5, false);
    pdfText(ops, 468, 36, 'eTIMS QR CODE', 7, true);
  } else {
    pdfRule(ops, 44, 115, 551);
    pdfText(ops, 44, 92, 'eTIMS Status: Pending eTIMS Issuance - No tax invoice number or QR code has been fabricated.', 8.5, true);
  }

  return compilePdf14(ops);
}

export function generateCreditNotePdfBuffer(cn: TaxCreditNoteRecord): Buffer {
  const ops: string[] = [];
  ops.push('0.45 0.12 0.12 rg');
  ops.push('40 738 515 64 re f');
  ops.push('1 1 1 rg');
  pdfText(ops, 54, 778, `TAX CREDIT NOTE - ${cn.seller_legal_name.toUpperCase().slice(0, 36)}`, 13, true);
  pdfText(ops, 54, 761, `Credit Note No: ${cn.credit_note_number}  |  KRA PIN: ${cn.seller_kra_pin}`, 9, false);
  pdfText(ops, 54, 747, `Original Invoice: ${cn.original_invoice_number || 'Pending Reference'}  |  Booking: ${cn.booking_reference}`, 8.5, false);

  ops.push('0.09 0.12 0.16 rg');
  let y = 710;
  pdfText(ops, 44, y, `Seller Type: ${cn.seller_type === 'provider' ? 'Healthcare Provider' : 'Klinik Telehealth Ltd'}`, 10, true);
  pdfText(ops, 340, y, `Status: ${cn.status}`, 9.5, true);
  y -= 16;
  pdfText(ops, 44, y, `Receipt Reference: ${cn.receipt_number}`, 9.5, false);
  pdfText(ops, 340, y, `Issued: ${new Date(cn.created_at).toLocaleString('en-KE')}`, 9.5, false);
  y -= 18;
  pdfRule(ops, 44, y, 551);
  y -= 18;
  pdfText(ops, 44, y, `Amount Ex-VAT Credited: ${fmtKesStr(cn.amount_ex_vat_kes)}`, 10, false);
  y -= 15;
  pdfText(ops, 44, y, `VAT Adjustment: ${fmtKesStr(cn.vat_adjustment_kes)}`, 10, false);
  y -= 15;
  pdfText(ops, 44, y, `Total Credit Amount: ${fmtKesStr(cn.total_credit_kes)}`, 11, true);
  y -= 22;
  pdfText(ops, 44, y, 'Reason / Compliance Note:', 9.5, true);
  y -= 14;
  for (const l of wrapText(cn.reason, 90)) {
    pdfText(ops, 44, y, l, 9, false);
    y -= 12;
  }
  y -= 12;
  pdfText(ops, 44, y, `Approved By: ${cn.approved_by_name}`, 8.5, false);
  return compilePdf14(ops);
}

export function generateFinancialReportPdfBuffer(
  title: string,
  subtitle: string,
  kpis: Array<{ label: string; value: string }>,
  headers: string[],
  rows: string[][]
): Buffer {
  const ops: string[] = [];
  ops.push('0.03 0.25 0.18 rg');
  ops.push('40 742 515 60 re f');
  ops.push('1 1 1 rg');
  pdfText(ops, 54, 778, title.slice(0, 62), 13, true);
  pdfText(ops, 54, 758, `${subtitle.slice(0, 74)}  |  Generated: ${new Date().toISOString().slice(0, 16)}Z`, 8.5, false);

  ops.push('0.09 0.12 0.16 rg');
  let y = 716;
  kpis.slice(0, 6).forEach((k, idx) => {
    const col = idx % 2 === 0 ? 44 : 305;
    pdfText(ops, col, y, `${k.label}: ${k.value}`, 9.5, true);
    if (idx % 2 === 1) y -= 16;
  });
  if (kpis.length % 2 === 1) y -= 16;

  y -= 8;
  pdfRule(ops, 44, y, 551);
  y -= 16;

  const colCount = Math.min(headers.length, 5);
  const colWidth = Math.floor(500 / Math.max(1, colCount));
  ops.push('0.94 0.96 0.97 rg');
  ops.push(`44 ${y - 5} 507 18 re f`);
  ops.push('0.09 0.12 0.16 rg');
  for (let i = 0; i < colCount; i++) {
    pdfText(ops, 48 + i * colWidth, y, String(headers[i] || '').slice(0, 18), 8, true);
  }
  y -= 18;

  for (const row of rows.slice(0, 32)) {
    if (y < 60) break;
    for (let i = 0; i < colCount; i++) {
      pdfText(ops, 48 + i * colWidth, y, String(row[i] ?? '').slice(0, 20), 7.5, false);
    }
    y -= 14;
  }

  return compilePdf14(ops);
}
