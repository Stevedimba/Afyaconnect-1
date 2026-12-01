import {
  ComplianceSettings,
  DataBreachIncident,
  DataRetentionPolicyRule,
  DeletionCertificationRecord,
  DPIARecord,
  LegalPolicySection,
  MinorGuardianConsentRecord,
  OutstandingLegalDecision,
  PrivacyRequest,
  ProviderDPAAgreement,
  SubProcessorRecord,
} from '../../types/index.ts';
import { renderPolicyTextWithSettings } from '../../data/defaultLegalPolicies.ts';

function pdfEscape(str: string): string {
  return String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars = 92): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let curr = '';
  for (const w of words) {
    if ((curr + ' ' + w).trim().length <= maxChars) {
      curr = (curr + ' ' + w).trim();
    } else {
      if (curr) out.push(curr);
      curr = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (curr) out.push(curr);
  return out.length > 0 ? out : [''];
}

interface PdfLine {
  text: string;
  size?: number;
  bold?: boolean;
  indent?: number;
  color?: [number, number, number];
}

function buildMultiPagePdf(title: string, subtitle: string, rows: PdfLine[]): Buffer {
  const pageStreams: string[] = [];
  let ops: string[] = [];
  let y = 735;
  let pageNum = 1;

  const startPage = (isFirst: boolean) => {
    ops = [];
    // Header Banner
    ops.push('0.06 0.14 0.22 rg');
    ops.push('40 756 515 56 re f');
    ops.push('1 1 1 rg');
    ops.push('BT');
    ops.push('/F2 12 Tf');
    ops.push('52 788 Td');
    ops.push(`(${pdfEscape(title.slice(0, 76))}) Tj`);
    ops.push('ET');
    ops.push('BT');
    ops.push('/F1 8.5 Tf');
    ops.push('52 770 Td');
    ops.push(`(${pdfEscape(subtitle.slice(0, 96))}  |  Page ${pageNum}) Tj`);
    ops.push('ET');
    y = isFirst ? 736 : 736;
  };

  const finishPage = () => {
    ops.push('0.75 w');
    ops.push('0.85 0.88 0.91 RG');
    ops.push('40 46 m 555 46 l S');
    ops.push('0.35 0.40 0.48 rg');
    ops.push('BT');
    ops.push('/F1 7.5 Tf');
    ops.push('44 33 Td');
    ops.push('(AfyaConnect operated by Klinik Telehealth Limited - Kenya Data Protection Act 2019 Compliance Record) Tj');
    ops.push('ET');
    pageStreams.push(ops.join('\n'));
  };

  startPage(true);

  for (const row of rows) {
    const size = row.size || 9;
    const indent = row.indent || 44;
    const maxChars = Math.max(48, Math.floor((550 - indent) / (size * 0.52)));
    const wrapped = wrapLines(row.text, maxChars);
    const lineStep = size + 3.5;

    for (let i = 0; i < wrapped.length; i++) {
      if (y < 64) {
        finishPage();
        pageNum += 1;
        startPage(false);
      }
      const rgb = row.color || [0.1, 0.14, 0.2];
      ops.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} rg`);
      ops.push('BT');
      ops.push(`/${row.bold ? 'F2' : 'F1'} ${size} Tf`);
      ops.push(`${indent} ${y.toFixed(1)} Td`);
      ops.push(`(${pdfEscape(wrapped[i])}) Tj`);
      ops.push('ET');
      y -= lineStep;
    }
    if (row.bold) y -= 2;
  }

  finishPage();

  // Build PDF 1.4 objects cleanly
  const pageCount = pageStreams.length;
  // Obj 1: Catalog, Obj 2: Pages, Obj 3: F1, Obj 4: F2, then for each page: Page obj (5 + i*2) and Content obj (6 + i*2)
  const pageObjNums: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjNums.push(5 + i * 2);
  }
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`,
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 5 + i * 2;
    const contentObjId = 6 + i * 2;
    const stream = pageStreams[i];
    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export function generateSignedProviderDpaPdfBuffer(params: {
  dpa: ProviderDPAAgreement;
  clauses: LegalPolicySection[];
  subProcessors: SubProcessorRecord[];
  settings: ComplianceSettings;
}): Buffer {
  const { dpa, clauses, subProcessors, settings } = params;
  const rows: PdfLine[] = [
    { text: `DPA Reference: ${dpa.dpa_reference}   |   Version: v${dpa.dpa_version}   |   Status: ${dpa.status.toUpperCase()}`, size: 9.5, bold: true },
    { text: `Provider Legal Entity: ${dpa.provider_legal_name} (Facility ID: ${dpa.facility_id})`, size: 9 },
    { text: `Facility Licence / Reg: ${dpa.provider_licence_number || dpa.provider_registration_number || 'On File'}  |  KRA PIN: ${dpa.provider_kra_pin || 'Pending Verification'}  |  ODPC Ref: ${dpa.provider_odpc_registration || 'Pending Verification'}`, size: 8.5 },
    { text: `Platform Contracting Entity: ${dpa.klinik_entity_name}`, size: 9 },
    { text: `Signed By: ${dpa.accepted_by_name || 'Unsigned'} (${dpa.accepted_by_designation || 'Authorised Representative'})  |  E-Signature: ${dpa.electronic_signature || 'NOT EXECUTED'}`, size: 8.5, bold: true, color: [0.02, 0.35, 0.25] },
    { text: `Accepted At: ${dpa.accepted_at || 'Pending'}  |  IP: ${dpa.accepted_ip || 'N/A'}  |  SHA-256 Integrity Hash: ${dpa.integrity_hash || 'N/A'}`, size: 8 },
    { text: ' ', size: 6 },
    { text: 'MANDATORY DATA PROCESSING CLAUSES (22 CLAUSES)', size: 10.5, bold: true },
  ];

  for (const clause of clauses) {
    rows.push({ text: `${clause.number ? clause.number + '. ' : ''}${clause.title}`, size: 9.5, bold: true });
    rows.push({ text: renderPolicyTextWithSettings(clause.content, settings), size: 8.5, indent: 50 });
    if (clause.subsections) {
      for (const sub of clause.subsections) {
        rows.push({ text: `${sub.subtitle}: ${renderPolicyTextWithSettings(sub.content, settings)}`, size: 8.5, indent: 56 });
      }
    }
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: 'SECURITY & TECHNICAL CONTROLS REGISTER', size: 10, bold: true });
  for (const ctrl of dpa.security_controls_checklist || []) {
    rows.push({
      text: `[${ctrl.control_id}] ${ctrl.control_name} — Status: ${ctrl.implementation_state.toUpperCase()} (${ctrl.notes})`,
      size: 8.2,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: `SCHEDULE 1 — AUTHORISED SUB-PROCESSOR REGISTER (Snapshot ${dpa.sub_processor_snapshot_version})`, size: 10, bold: true });
  for (const sp of subProcessors.filter((s) => s.is_active)) {
    rows.push({
      text: `- ${sp.vendor_name} [${sp.processing_role}] | Region: ${sp.hosting_country_or_region} | Cross-Border: ${sp.cross_border_transfer ? 'YES (s.48)' : 'NO'} | DPA: ${sp.dpa_execution_status} | Purpose: ${sp.service_purpose}`,
      size: 8.2,
      indent: 50,
    });
  }

  return buildMultiPagePdf(
    'AFYACONNECT PROVIDER DATA PROCESSING AGREEMENT (DPA)',
    `Klinik Telehealth Limited & ${dpa.provider_legal_name}`,
    rows
  );
}

export function generatePatientDataExportPdfBuffer(exportBundle: any): Buffer {
  const profile = exportBundle.account_profile || {};
  const rows: PdfLine[] = [
    { text: `Export Generated At: ${exportBundle.exported_at}   |   Patient ID: ${profile.id || 'N/A'}`, size: 9, bold: true },
    { text: `Data Controllers: Klinik Telehealth Limited (Platform/Account) & Respective Healthcare Providers (Clinical Care)`, size: 8.5 },
    { text: ' ', size: 6 },
    { text: '1. PERSONAL & ACCOUNT DETAILS', size: 10, bold: true },
    { text: `Name: ${profile.name || 'N/A'}  |  Phone: ${profile.phone || 'N/A'}  |  Email: ${profile.email || 'N/A'}`, size: 8.8, indent: 50 },
    { text: `DOB: ${profile.dob || 'Not Recorded'}  |  Gender: ${profile.gender || 'N/A'}  |  County: ${profile.county || 'N/A'}  |  Status: ${profile.account_status || 'active'}`, size: 8.8, indent: 50 },
    { text: `Allergies: ${(profile.allergies || []).join(', ') || 'None recorded'}  |  Chronic Conditions: ${(profile.chronic_conditions || []).join(', ') || 'None recorded'}`, size: 8.5, indent: 50 },
    { text: ' ', size: 6 },
    { text: `2. DEPENDANTS & MINOR GUARDIAN RECORDS (${(exportBundle.dependants || []).length})`, size: 10, bold: true },
  ];

  for (const dep of exportBundle.dependants || []) {
    rows.push({
      text: `- ${dep.name} (${dep.relationship}, DOB: ${dep.dob || 'N/A'}) | Guardian Consent: ${dep.guardian_consent ? 'Verified' : 'Pending'}`,
      size: 8.5,
      indent: 50,
    });
  }
  for (const mg of exportBundle.minor_guardian_consents || []) {
    rows.push({
      text: `- Minor Record ${mg.minor_reference_code}: ${mg.minor_name} (Age ${mg.minor_age_years}) | Guardian: ${mg.guardian_name} | Status: ${mg.consent_status}`,
      size: 8.5,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: `3. CONSENT PREFERENCES & WITHDRAWAL HISTORY (${(exportBundle.consent_records || []).length})`, size: 10, bold: true });
  for (const c of (exportBundle.consent_records || []).slice(0, 40)) {
    rows.push({
      text: `- [${c.accepted_at}] ${c.policy_type} v${c.policy_version} -> ${c.consent_status.toUpperCase()} (Marketing: ${c.marketing_consent ? 'Yes' : 'No'}${c.marketing_channels ? ` [SMS:${c.marketing_channels.sms}, Email:${c.marketing_channels.email}, WA:${c.marketing_channels.whatsapp}]` : ''}${c.research_scope ? `, Research:${c.research_scope}` : ''})`,
      size: 8.2,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: `4. PRESCRIPTIONS, CONSULTATIONS & ORDERS SUMMARY`, size: 10, bold: true });
  rows.push({
    text: `Uploaded Scripts: ${(exportBundle.prescriptions_uploaded || []).length}  |  Consultation Prescriptions: ${(exportBundle.consultation_prescriptions || []).length}  |  Appointments: ${(exportBundle.consultations || []).length}  |  OTC Orders: ${(exportBundle.orders || []).length}  |  Booking Receipts: ${(exportBundle.booking_receipts || []).length}`,
    size: 8.8,
    indent: 50,
  });
  for (const ap of (exportBundle.consultations || []).slice(0, 20)) {
    rows.push({
      text: `- Consultation ${ap.appointment_number || ap.id} (${ap.appointment_date || ap.created_at}) with ${ap.professional_name || 'Practitioner'} at ${ap.facility_name || 'Facility'} | Status: ${ap.status}`,
      size: 8.2,
      indent: 50,
    });
  }
  for (const ord of (exportBundle.orders || []).slice(0, 20)) {
    rows.push({
      text: `- Order ${ord.id} (${ord.created_at}) at ${ord.pharmacy_name || ord.pharmacy_id} | Total KES ${ord.total_amount_kes ?? ord.total_kes ?? 0} | Status: ${ord.status}`,
      size: 8.2,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: `5. DATA SUBJECT RIGHTS REQUESTS (${(exportBundle.privacy_requests || []).length})`, size: 10, bold: true });
  for (const pr of exportBundle.privacy_requests || []) {
    rows.push({
      text: `- ${pr.request_code} [${pr.request_type}] Status: ${pr.status} (Created: ${pr.created_at})`,
      size: 8.2,
      indent: 50,
    });
  }

  return buildMultiPagePdf(
    'AFYACONNECT PERSONAL DATA EXPORT (DPA 2019 RIGHT OF ACCESS)',
    `Subject: ${profile.name || 'Patient'} (${profile.phone || ''})`,
    rows
  );
}

export function generateDeletionCertificatePdfBuffer(cert: DeletionCertificationRecord): Buffer {
  const rows: PdfLine[] = [
    { text: `Certificate Number: ${cert.certificate_number}`, size: 11, bold: true },
    { text: `Executed At: ${cert.executed_at}   |   Executed By: ${cert.executed_by_name}`, size: 9 },
    { text: `Retention Category: ${cert.category_code}`, size: 9 },
    { text: `Target Record Type: ${cert.target_record_type}   |   Target ID: ${cert.target_record_id}`, size: 9 },
    { text: `Action Taken: ${cert.action_taken.toUpperCase()}`, size: 9.5, bold: true, color: [0.02, 0.35, 0.25] },
    { text: `Retention Rule Applied: ${cert.retention_rule_applied}`, size: 9 },
    { text: `Backup Purge Scheduled By: ${cert.backup_purge_due_at}`, size: 9 },
    { text: `Integrity Hash (SHA-256): ${cert.integrity_hash}`, size: 8.2 },
    { text: `Notes: ${cert.notes || 'Executed in compliance with Kenya Data Protection Act, 2019.'}`, size: 8.8 },
  ];
  return buildMultiPagePdf(
    'AFYACONNECT DATA DELETION & ANONYMISATION CERTIFICATE',
    `Certificate ${cert.certificate_number}`,
    rows
  );
}

export function generateComplianceSummaryPdfBuffer(params: {
  settings: ComplianceSettings;
  metrics: Record<string, any>;
  rules: DataRetentionPolicyRule[];
  breaches: DataBreachIncident[];
  dpias: DPIARecord[];
  decisions: OutstandingLegalDecision[];
  minorConsents: MinorGuardianConsentRecord[];
  privacyRequests: PrivacyRequest[];
}): Buffer {
  const { settings, metrics, rules, breaches, dpias, decisions, minorConsents, privacyRequests } = params;
  const rows: PdfLine[] = [
    { text: `Contracting Entity: ${settings.registered_legal_entity}`, size: 9.5, bold: true },
    { text: `DPO Contact: ${settings.dpo_name_or_title} (${settings.dpo_email})  |  ODPC Status: ${settings.odpc_registration_status}`, size: 8.5 },
    { text: ' ', size: 6 },
    { text: 'EXECUTIVE COMPLIANCE SNAPSHOT', size: 10.5, bold: true },
    {
      text: `Active Provider DPAs: ${metrics.active_dpas} / ${metrics.total_facilities}  |  Unsigned/Restricted: ${metrics.restricted_dpas}  |  Pending DSRs: ${metrics.open_dsrs}  |  Open Breaches: ${metrics.open_breaches}`,
      size: 8.8,
      indent: 50,
    },
    {
      text: `Active Legal Holds: ${metrics.active_legal_holds}  |  Minor Consents Pending Review: ${metrics.pending_minor_reviews}  |  Outstanding SuperAdmin Legal Decisions: ${metrics.pending_legal_decisions}`,
      size: 8.8,
      indent: 50,
    },
    { text: ' ', size: 6 },
    { text: `12-CATEGORY CONFIGURABLE RETENTION SCHEDULE (${rules.length} Rules)`, size: 10, bold: true },
  ];

  for (const r of rules) {
    rows.push({
      text: `- ${r.category_code}: ${r.retention_period_value} ${r.retention_period_unit} (${r.deletion_action}) — ${r.legal_verification_status}`,
      size: 8,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: `DATA PROTECTION IMPACT ASSESSMENTS (${dpias.length})`, size: 10, bold: true });
  for (const d of dpias) {
    rows.push({
      text: `- ${d.dpia_reference}: ${d.processing_activity} | Risk: ${d.risk_level.toUpperCase()} | Status: ${d.status.toUpperCase()}`,
      size: 8.2,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: `BREACH REGISTER (${breaches.length}) & DSR QUEUE (${privacyRequests.length}) & MINOR SAFEGUARDS (${minorConsents.length})`, size: 10, bold: true });
  for (const b of breaches.slice(0, 10)) {
    rows.push({
      text: `- Breach ${b.incident_reference}: ${b.title} | Severity: ${b.severity} | Status: ${b.status} | ODPC Due: ${b.odpc_notification_due_at}`,
      size: 8.2,
      indent: 50,
    });
  }

  rows.push({ text: ' ', size: 6 });
  rows.push({ text: 'OUTSTANDING LEGAL DECISIONS REQUIRING SUPERADMIN SIGN-OFF', size: 10, bold: true });
  for (const dec of decisions) {
    rows.push({
      text: `- [${dec.status.toUpperCase()}] ${dec.decision_code}: ${dec.title} — ${dec.recommended_action}`,
      size: 8.2,
      indent: 50,
    });
  }

  return buildMultiPagePdf(
    'AFYACONNECT DATA PROTECTION & COMPLIANCE SUMMARY REPORT',
    `Generated ${new Date().toISOString()}`,
    rows
  );
}

export function generateLegalPolicyDocumentPdfBuffer(params: {
  title: string;
  slug: string;
  version: string;
  effective_date: string;
  last_updated_date: string;
  status: string;
  sections: LegalPolicySection[];
  settings: ComplianceSettings;
}): Buffer {
  const rows: PdfLine[] = [
    { text: `Document Slug: ${params.slug}  |  Version: ${params.version}  |  Status: ${params.status}`, bold: true, size: 9.5 },
    { text: `Effective Date: ${params.effective_date}  |  Last Updated: ${params.last_updated_date}`, size: 8.5, color: [0.35, 0.4, 0.48] },
    { text: `Controller / Operator: ${params.settings.registered_legal_entity} (${params.settings.website_url})`, size: 8.5 },
    { text: `DPO Contact: ${params.settings.dpo_name_or_title} <${params.settings.dpo_email}> | ${params.settings.dpo_phone}`, size: 8.5 },
    { text: '' },
  ];

  for (const sec of params.sections || []) {
    rows.push({ text: renderPolicyTextWithSettings(sec.title, params.settings), bold: true, size: 10 });
    if (sec.content) {
      rows.push({ text: renderPolicyTextWithSettings(sec.content, params.settings), size: 8.5 });
    }
    for (const b of sec.bullets || []) {
      rows.push({ text: `- ${renderPolicyTextWithSettings(b, params.settings)}`, size: 8.5, indent: 54 });
    }
    for (const sub of sec.subsections || []) {
      rows.push({ text: renderPolicyTextWithSettings(sub.subtitle, params.settings), bold: true, size: 9, indent: 50 });
      if (sub.content) rows.push({ text: renderPolicyTextWithSettings(sub.content, params.settings), size: 8.5, indent: 54 });
      for (const sb of sub.bullets || []) {
        rows.push({ text: `- ${renderPolicyTextWithSettings(sb, params.settings)}`, size: 8.5, indent: 62 });
      }
    }
    rows.push({ text: '' });
  }

  return buildMultiPagePdf(
    params.title,
    `AfyaConnect Legal Framework  |  v${params.version}`,
    rows
  );
}

export function generateComplianceExcelWorkbookXml(params: {
  rules: DataRetentionPolicyRule[];
  dpas: ProviderDPAAgreement[];
  subProcessors: SubProcessorRecord[];
  breaches: DataBreachIncident[];
  decisions: OutstandingLegalDecision[];
}): string {
  const esc = (v: any) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const buildSheet = (name: string, headers: string[], dataRows: any[][]) => {
    const rowXml = (cells: any[]) =>
      `<Row>${cells.map((c) => `<Cell><Data ss:Type="String">${esc(c)}</Data></Cell>`).join('')}</Row>`;
    return `<Worksheet ss:Name="${esc(name.slice(0, 31))}"><Table>${rowXml(headers)}${dataRows.map(rowXml).join('')}</Table></Worksheet>`;
  };

  const sheets = [
    buildSheet(
      'Provider DPAs',
      ['DPA Ref', 'Facility ID', 'Legal Name', 'Type', 'Version', 'Status', 'Signed By', 'Accepted At', 'Hash'],
      params.dpas.map((d) => [
        d.dpa_reference,
        d.facility_id,
        d.provider_legal_name,
        d.facility_type,
        d.dpa_version,
        d.status,
        d.accepted_by_name || '',
        d.accepted_at || '',
        d.integrity_hash || '',
      ])
    ),
    buildSheet(
      'Sub-processors',
      ['Vendor', 'Role', 'Region', 'Cross-Border', 'Health Data', 'DPA Status', 'Section 48 Safeguard'],
      params.subProcessors.map((s) => [
        s.vendor_name,
        s.processing_role,
        s.hosting_country_or_region,
        s.cross_border_transfer ? 'YES' : 'NO',
        s.identifiable_health_data_shared ? 'YES' : 'NO',
        s.dpa_execution_status,
        s.transfer_safeguard_s48,
      ])
    ),
    buildSheet(
      'Retention Matrix',
      ['Category Code', 'Name', 'Owner', 'Period', 'Action', 'Legal Verification', 'Statutory Basis'],
      params.rules.map((r) => [
        r.category_code,
        r.category_name,
        r.controller_owner,
        `${r.retention_period_value} ${r.retention_period_unit}`,
        r.deletion_action,
        r.legal_verification_status,
        r.statutory_basis,
      ])
    ),
    buildSheet(
      'Breaches',
      ['Ref', 'Title', 'Severity', 'Status', 'Controller', '24h Due', '48h Provider Due', '72h ODPC Due'],
      params.breaches.map((b) => [
        b.incident_reference,
        b.title,
        b.severity,
        b.status,
        b.affected_controller,
        b.internal_assessment_due_at,
        b.provider_notification_due_at,
        b.odpc_notification_due_at,
      ])
    ),
    buildSheet(
      'Legal Decisions',
      ['Code', 'Title', 'Category', 'Status', 'Recommended Action'],
      params.decisions.map((d) => [d.decision_code, d.title, d.category, d.status, d.recommended_action])
    ),
  ];

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${sheets.join('\n')}
</Workbook>`;
}
