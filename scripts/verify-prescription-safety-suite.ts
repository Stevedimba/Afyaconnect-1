/**
 * AfyaConnect Prescription Safety, Validation, PDF, Supabase Dual-Write & Verification Suite
 * Tests A through J - executes real HTTP handlers against isolated temp storage and reports PASS / FAIL.
 */

import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import express from 'express';
import {
  validatePrescriptionSafety,
  calculateMedicationQuantity,
  validateDispensingEligibility,
  PrescribingPatientContext,
  PrescribingPractitionerContext,
  PrescribingEncounterContext,
  StructuredMedicationLine,
} from '../src/server/clinical/prescriptionSafetyEngine.ts';
import { generateRedesignedPrescriptionPdf } from '../src/server/clinical/prescriptionPdfRedesign.ts';

interface TestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  evidence: string;
}

const results: TestResult[] = [];

function runTest(id: string, name: string, fn: () => string) {
  try {
    const evidence = fn();
    results.push({ id, name, status: 'PASS', evidence });
    console.log(`[PASS] ${id}: ${name} -> ${evidence}`);
  } catch (err: any) {
    results.push({ id, name, status: 'FAIL', evidence: err?.message || String(err) });
    console.error(`[FAIL] ${id}: ${name} -> ${err?.message || String(err)}`);
  }
}

async function runAsyncTest(id: string, name: string, fn: () => Promise<string>) {
  try {
    const evidence = await fn();
    results.push({ id, name, status: 'PASS', evidence });
    console.log(`[PASS] ${id}: ${name} -> ${evidence}`);
  } catch (err: any) {
    results.push({ id, name, status: 'FAIL', evidence: err?.message || String(err) });
    console.error(`[FAIL] ${id}: ${name} -> ${err?.message || String(err)}`);
  }
}

const basePatient = (overrides: Partial<PrescribingPatientContext> = {}): PrescribingPatientContext => ({
  id: 'pat-test-001',
  patient_number: 'AFYA-P-2026-0042',
  full_name: 'Jane Wanjiku Kamau',
  dob: '1992-04-12',
  sex: 'Female',
  weight_kg: 64,
  phone: '+254712345678',
  address: 'Westlands, Nairobi',
  allergy_status: 'NKDA',
  allergy_verified_by: 'Dr. Grace Mwangi',
  allergy_verified_at: new Date().toISOString(),
  ...overrides,
});

const basePractitioner: PrescribingPractitionerContext = {
  id: 'prof-test-001',
  user_id: 'usr-test-001',
  full_name: 'Dr. Grace Mwangi',
  designation: 'Medical Officer',
  qualifications: 'MBChB (UoN)',
  registration_number: 'KMPDC-A12345',
  regulator: 'KMPDC',
  facility_id: 'fac-westlands-001',
  facility_name: 'AfyaConnect Westlands Medical Centre',
  facility_license_number: 'KMPDC-FAC-9901',
  facility_phone: '+254700111222',
  facility_email: 'desk@westlands-med.example',
  facility_address: '3rd Floor, Ring Road Parklands, Westlands, Nairobi, Kenya',
};

const baseEncounter = (overrides: Partial<PrescribingEncounterContext> = {}): PrescribingEncounterContext => ({
  consultation_id: 'appt-test-0102',
  appointment_number: 'AC-2026-0102',
  consultation_date: new Date().toISOString().slice(0, 10),
  issued_at: new Date().toISOString(),
  diagnosis_summary: 'Acute bacterial pharyngitis',
  ...overrides,
});

const baseAmoxicillin = (overrides: Partial<StructuredMedicationLine> = {}): StructuredMedicationLine => ({
  medicine_name: 'Amoxicillin',
  strength: '500 mg',
  dosage_form: 'capsule',
  dose_amount: 2,
  dose_unit: 'capsules',
  route: 'Oral',
  frequency: 'three_times_daily',
  timing: 'After meals',
  duration_value: 7,
  duration_unit: 'days',
  indication: 'Acute bacterial pharyngitis',
  quantity: 42,
  refills_count: 0,
  ...overrides,
});

async function main() {
  // TEST A: Quantity calculation & mismatch blocking
  runTest('Test A', '2 caps x 3/day x 7 days calculates 42; Qty 21 blocked', () => {
    const calc = calculateMedicationQuantity(baseAmoxicillin({ quantity: 21 }));
    assert.strictEqual(calc.quantity, 42, `Expected 42, got ${calc.quantity}`);

    const blocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin({ quantity: 21 })],
    });
    assert.strictEqual(blocked.valid, false, 'Signing with Qty 21 should be blocked');

    const allowed = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin({ quantity: 42 })],
    });
    assert.strictEqual(allowed.valid, true, `Expected valid with Qty 42, errors: ${allowed.errors.join('; ')}`);
    const dirs = allowed.sanitized_medications[0].plain_language_directions || '';
    assert.ok(dirs.includes('42'), `Plain language directions should mention 42: ${dirs}`);
    return `calc=${calc.quantity}, Qty21_blocked=true, Qty42_valid=true, directions="${dirs}"`;
  });

  // TEST B: Antibiotic stewardship indication mismatch
  runTest('Test B', 'Amoxicillin + mild migraine requires stewardship justification', () => {
    const blocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({ diagnosis_summary: 'Mild migraine' }),
      medications: [baseAmoxicillin({ indication: 'Mild migraine' })],
    });
    assert.strictEqual(blocked.valid, false, 'Amoxicillin for mild migraine without override must be blocked');

    const allowedWithReason = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({ diagnosis_summary: 'Mild migraine' }),
      medications: [baseAmoxicillin({ indication: 'Suspected secondary bacterial sinusitis' })],
      stewardship_override_reason: 'Concurrent purulent sinus tenderness & fever > 38.5C; bacterial sinusitis suspected.',
    });
    assert.strictEqual(
      allowedWithReason.valid,
      true,
      `Expected override to pass, errors: ${allowedWithReason.errors.join('; ')}`
    );
    return `without_override_blocked=true (${blocked.blocked_codes.join(',')}), with_override_valid=true`;
  });

  // TEST C: Allergy cross-check & blank allergy block
  runTest('Test C', 'Penicillin allergy + amoxicillin hard stop; UNVERIFIED allergy blocked', () => {
    const allergyBlocked = validatePrescriptionSafety({
      patient: basePatient({
        allergy_status: 'ALLERGIES_RECORDED',
        allergies: [{ allergen: 'Penicillin', reaction: 'Anaphylaxis', severity: 'life_threatening' }],
      }),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin()],
    });
    assert.strictEqual(allergyBlocked.valid, false, 'Penicillin allergy + amoxicillin must be hard stopped');

    const blankAllergyBlocked = validatePrescriptionSafety({
      patient: basePatient({ allergy_status: 'UNVERIFIED' }),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin()],
    });
    assert.strictEqual(blankAllergyBlocked.valid, false, 'UNVERIFIED/blank allergy status must block signing');

    return `penicillin_conflict_blocked=true (${allergyBlocked.blocked_codes.join(',')}), blank_allergy_blocked=true (${blankAllergyBlocked.blocked_codes.join(',')})`;
  });

  // TEST D: Antibiotic refills & PRN max dose
  runTest('Test D', 'Antibiotic refill blocked; PRN without max 24h dose blocked', () => {
    const refillNumBlocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin({ refills_count: 2 })],
    });
    assert.strictEqual(refillNumBlocked.valid, false, 'Antibiotic with refills_count=2 must be blocked');

    const refillWeeklyBlocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin({ refill_instructions: 'weekly' })],
    });
    assert.strictEqual(refillWeeklyBlocked.valid, false, 'Antibiotic with free-text weekly refill must be blocked');

    const prnBlocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({ diagnosis_summary: 'Tension headache' }),
      medications: [
        {
          medicine_name: 'Paracetamol',
          strength: '500 mg',
          dosage_form: 'tablet',
          dose_amount: 1,
          dose_unit: 'tablets',
          route: 'Oral',
          frequency: 'prn',
          duration_value: 5,
          duration_unit: 'days',
          indication: 'Headache relief',
          quantity: 5,
          refills_count: 0,
        },
      ],
    });
    assert.strictEqual(prnBlocked.valid, false, 'PRN without prn_max_doses_24h must be blocked');
    return `refill_count_blocked=true, weekly_text_blocked=true, prn_missing_max_blocked=true`;
  });

  // TEST E: Pediatric weight & formulary bounds & controlled drug PIN
  runTest('Test E', 'Child <18y without weight blocked; Tramadol 500 ml blocked; Controlled drug PIN enforced', () => {
    const minorBlocked = validatePrescriptionSafety({
      patient: basePatient({ dob: '2018-06-01', weight_kg: undefined }),
      practitioner: basePractitioner,
      encounter: baseEncounter(),
      medications: [baseAmoxicillin()],
    });
    assert.strictEqual(minorBlocked.valid, false, 'Minor without weight_kg must be blocked');

    const tramadolBlocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({ diagnosis_summary: 'Severe acute back pain' }),
      medications: [
        {
          medicine_name: 'Tramadol',
          strength: '50 mg',
          dosage_form: 'syrup',
          dose_amount: 500,
          dose_unit: 'ml',
          route: 'Oral',
          frequency: 'twice_daily',
          duration_value: 3,
          duration_unit: 'days',
          quantity: 3000,
          refills_count: 0,
        },
      ],
      controlled_drug_pin: '1234',
    });
    assert.strictEqual(tramadolBlocked.valid, false, 'Tramadol 500 ml impossible/excessive dose must be blocked');

    const noPinBlocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({ diagnosis_summary: 'Severe acute back pain' }),
      medications: [
        {
          medicine_name: 'Tramadol',
          strength: '50 mg',
          dosage_form: 'capsule',
          dose_amount: 1,
          dose_unit: 'capsules',
          route: 'Oral',
          frequency: 'twice_daily',
          duration_value: 3,
          duration_unit: 'days',
          quantity: 6,
          refills_count: 0,
        },
      ],
    });
    assert.strictEqual(noPinBlocked.valid, false, 'Controlled drug without PIN re-auth must be blocked');

    return `minor_no_weight_blocked=true, tramadol_500ml_blocked=true, controlled_no_pin_blocked=true`;
  });

  // TEST F: PDF redesign (multi-page, clickable URL, QR, no truncation, CANCELLED watermark)
  runTest('Test F', 'PDF renders multi-page, footer URL link annotation, QR, CANCELLED watermark', () => {
    const prevAppUrl = process.env.PUBLIC_APP_URL;
    process.env.PUBLIC_APP_URL = 'https://afyaconnect.co.ke';
    try {
      const manyMeds = Array.from({ length: 12 }, (_, i) =>
        baseAmoxicillin({
          medicine_name: `MedicineLine${i + 1}`,
          indication: 'Test multi-page clinical indication rendering without text overlap',
          plain_language_directions: 'Take 2 capsules (1000 mg) by mouth every 8 hours for 7 days. Total quantity: 42 capsules.',
        })
      );
      const pdfBuf = generateRedesignedPrescriptionPdf({
        prescription_reference: 'RX-2026-9999',
        verification_code: 'AFYA-RX-TEST99',
        status: 'cancelled',
        patient: basePatient({
          allergy_status: 'ALLERGIES_RECORDED',
          allergies: [{ allergen: 'Penicillin', reaction: 'Rash', severity: 'severe' }],
        }),
        practitioner: basePractitioner,
        encounter: baseEncounter(),
        medications: manyMeds,
        general_instructions: 'Do not dispense - revoked by practitioner.',
      });

      const pdfStr = pdfBuf.toString('latin1');
      assert.ok(pdfStr.startsWith('%PDF-1.4'), 'Output must be valid PDF 1.4 header');
      assert.ok(pdfStr.includes('https://afyaconnect.co.ke/verify/AFYA-RX-TEST99'), 'Footer must contain full verification URL');
      assert.ok(pdfStr.includes('/Subtype /Link'), 'PDF must contain clickable Link annotation');
      assert.ok(pdfStr.includes('CANCELLED'), 'PDF must contain CANCELLED watermark');
      assert.ok(pdfStr.includes('Page 1 of '), 'PDF must include Page X of Y numbering');
      assert.ok(pdfStr.includes('Page 2 of '), '12 medications should trigger multi-page PDF');
      assert.ok(!pdfStr.includes('Registered Practitione)'), 'Should not truncate Registered Practitioner');
      return `bytes=${pdfBuf.length}, multipage=true, link_annotation=true, cancelled_watermark=true`;
    } finally {
      if (prevAppUrl === undefined) delete process.env.PUBLIC_APP_URL;
      else process.env.PUBLIC_APP_URL = prevAppUrl;
    }
  });

  // TEST H: Dispensing eligibility & partial dispensing balance + late signing check
  runTest('Test H', 'Partial dispensing balance tracked; expired/cancelled/over-dispense blocked; late signing enforced', () => {
    const futureExp = new Date(Date.now() + 14 * 86400000).toISOString();
    const pastExp = new Date(Date.now() - 2 * 86400000).toISOString();
    const rx = {
      status: 'issued',
      valid_until: futureExp,
      medications: [{ medicine_name: 'Amoxicillin', quantity: 42 }],
      quantity_dispensed_total: 0,
    };
    const partial = validateDispensingEligibility(rx, {
      quantity_dispensed: 20,
      batch_number: 'BCH-2026-01',
      expiry_date: futureExp.slice(0, 10),
    });
    assert.strictEqual(partial.allowed, true);
    assert.strictEqual(partial.remainingBalance, 22);

    const overDispense = validateDispensingEligibility(
      { ...rx, status: 'partially_dispensed', quantity_dispensed_total: 20 },
      { quantity_dispensed: 30, expiry_date: futureExp.slice(0, 10) }
    );
    assert.strictEqual(overDispense.allowed, false, 'Over-dispensing beyond balance must be blocked');

    const cancelled = validateDispensingEligibility({ ...rx, status: 'cancelled' }, { quantity_dispensed: 10 });
    assert.strictEqual(cancelled.allowed, false, 'Cancelled prescription dispensing must be blocked');

    const expired = validateDispensingEligibility({ ...rx, valid_until: pastExp }, { quantity_dispensed: 10 });
    assert.strictEqual(expired.allowed, false, 'Expired prescription dispensing must be blocked');

    const oldConsult = new Date(Date.now() - 72 * 3600000).toISOString();
    const lateBlocked = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({ consultation_date: oldConsult }),
      medications: [baseAmoxicillin()],
    });
    assert.strictEqual(lateBlocked.valid, false, 'Signing >24h late without reason must be blocked');

    const lateAllowed = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: basePractitioner,
      encounter: baseEncounter({
        consultation_date: oldConsult,
        late_signing_reason: 'Awaiting throat swab confirmation prior to finalizing therapy.',
      }),
      medications: [baseAmoxicillin()],
    });
    assert.strictEqual(lateAllowed.valid, true, 'Late signing with documented reason should pass');

    return `partial_remaining=${partial.remainingBalance}, over_dispense_blocked=true, cancelled_blocked=true, expired_blocked=true, late_signing_enforced=true`;
  });

  // TEST I: Missing facility legal/contact fields blocked (no fake fallbacks)
  runTest('Test I', 'Missing facility license/phone/email/address blocks signing with explicit list', () => {
    const res = validatePrescriptionSafety({
      patient: basePatient(),
      practitioner: {
        ...basePractitioner,
        facility_license_number: '',
        facility_phone: '',
        facility_email: '',
        facility_address: '',
      },
      encounter: baseEncounter(),
      medications: [baseAmoxicillin()],
    });
    assert.strictEqual(res.valid, false, 'Incomplete facility record must block signing');
    const joined = res.errors.join(' ');
    assert.ok(joined.includes('license number'), `Error must list license number: ${joined}`);
    assert.ok(joined.includes('phone'), `Error must list phone: ${joined}`);
    assert.ok(joined.includes('email'), `Error must list email: ${joined}`);
    assert.ok(joined.includes('physical address'), `Error must list physical address: ${joined}`);
    return `blocked_codes=${res.blocked_codes.join(',')}`;
  });

  // TEST G & J: Real HTTP integration against isolated temp storage + mocked Supabase table
  const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'afya-rx-test-'));
  const prevDataDir = process.env.AFYACONNECT_DATA_DIR;
  const prevAppUrl = process.env.PUBLIC_APP_URL;
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.AFYACONNECT_DATA_DIR = tmpDataDir;
  process.env.PUBLIC_APP_URL = 'https://afyaconnect.co.ke';

  const { storageManager } = await import('../src/server/storage.ts');
  const { facilityRouter } = await import('../src/server/facilityRouter.ts');
  const { supabaseRepository } = await import('../src/server/supabaseRepository.ts');

  const fakeRxRows = new Map<string, Record<string, any>>();
  const fakeAuditRows: Array<Record<string, any>> = [];
  let forceUpsertFailure = false;

  const origHasServiceRole = supabaseRepository.hasServiceRole.bind(supabaseRepository);
  const origIsConfigured = supabaseRepository.isConfigured.bind(supabaseRepository);
  const origGetAdminClient = supabaseRepository.getAdminClient.bind(supabaseRepository);

  const fakeClient: any = {
    from(table: string) {
      if (table === 'consultation_prescriptions') {
        return {
          upsert(row: Record<string, any>) {
            return {
              select() {
                return {
                  async single() {
                    if (forceUpsertFailure) {
                      return { data: null, error: { message: 'simulated db failure', code: 'ECONNREFUSED' } };
                    }
                    fakeRxRows.set(row.id, JSON.parse(JSON.stringify(row)));
                    return { data: row, error: null };
                  },
                };
              },
            };
          },
          select() {
            const filters: Array<{ col: string; val: any }> = [];
            const builder: any = {
              eq(col: string, val: any) {
                filters.push({ col, val });
                return builder;
              },
              async maybeSingle() {
                for (const row of fakeRxRows.values()) {
                  if (filters.every((f) => String(row[f.col] ?? '') === String(f.val ?? ''))) {
                    return { data: JSON.parse(JSON.stringify(row)), error: null };
                  }
                }
                return { data: null, error: null };
              },
            };
            return builder;
          },
          update(patch: Record<string, any>) {
            return {
              eq(col: string, val: any) {
                return {
                  select() {
                    return {
                      async maybeSingle() {
                        for (const [k, row] of fakeRxRows.entries()) {
                          if (String(row[col] ?? '') === String(val ?? '')) {
                            const updated = { ...row, ...patch };
                            fakeRxRows.set(k, updated);
                            return { data: updated, error: null };
                          }
                        }
                        return { data: null, error: null };
                      },
                    };
                  },
                };
              },
            };
          },
        };
      }
      if (table === 'prescription_safety_audit_logs') {
        return {
          async insert(entry: Record<string, any>) {
            fakeAuditRows.push(entry);
            return { data: entry, error: null };
          },
        };
      }
      throw new Error(`Unexpected fake Supabase table: ${table}`);
    },
  };

  supabaseRepository.hasServiceRole = () => true;
  supabaseRepository.isConfigured = () => true;
  supabaseRepository.getAdminClient = () => fakeClient;

  // Seed isolated temp DB state for real HTTP route execution
  const db = storageManager.getState() as any;
  const nowIso = new Date().toISOString();
  const facId = 'fac-http-test-01';
  const docUserId = 'usr-http-doc-01';
  const profId = 'prof-http-01';
  const custId = 'cust-http-01';
  const apptId = 'appt-http-01';

  db.pharmacies.push({
    id: facId,
    pharmacy_code: 'AFPC-TEST-01',
    facility_type: 'professional_centre',
    name: 'Westlands Test Medical Centre',
    registration_number: 'KMPDC-LIC-88421',
    phone: '+254711222333',
    email: 'clinical@westlands-test.example',
    county: 'Nairobi County',
    address: 'Plot 14, Parklands Road, Westlands, Nairobi',
    status: 'active',
    approval_status: 'approved',
    subscription_plan: 'standard',
    created_at: nowIso,
    updated_at: nowIso,
  });
  db.users.push({
    id: docUserId,
    pharmacy_id: facId,
    name: 'Dr. Grace Mwangi',
    email: 'grace@westlands-test.example',
    role: 'professional',
    phone: '+254711222444',
    status: 'active',
    mfa_enabled: true,
    assigned_facility_id: facId,
    practitioner_subtype: 'Doctor',
  });
  db.providerDpaAgreements = [
    {
      id: 'dpa-http-01',
      facility_id: facId,
      facility_name: 'Westlands Test Medical Centre',
      status: 'active',
      executed_at: nowIso,
      expires_at: new Date(Date.now() + 365 * 86400000).toISOString(),
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
  db.professionals = [
    {
      id: profId,
      user_id: docUserId,
      facility_id: facId,
      full_name: 'Dr. Grace Mwangi',
      category_name: 'Doctor',
      qualifications: ['MBChB (UoN)'],
      registration_number: 'KMPDC-A12345',
      licensing_body: 'KMPDC',
      status: 'active',
    },
  ];
  db.customerProfiles = [
    {
      id: custId,
      name: 'Jane Wanjiku Kamau',
      phone: '+254712345678',
      dob: '1992-04-12',
      gender: 'Female',
      physical_address: '12 Riverside Drive, Nairobi',
      allergies: [],
    },
  ];
  db.consultationAppointments = [
    {
      id: apptId,
      appointment_number: 'AC-2026-0777',
      facility_id: facId,
      facility_name: 'Westlands Test Medical Centre',
      professional_id: profId,
      professional_name: 'Dr. Grace Mwangi',
      professional_category: 'Doctor',
      professional_reg_number: 'KMPDC-A12345',
      customer_id: custId,
      customer_name: 'Jane Wanjiku Kamau',
      customer_phone: '+254712345678',
      scheduled_date: nowIso.slice(0, 10),
      scheduled_time: '09:00',
      status: 'in_progress',
      is_clinical_record_locked: false,
      prescription_ids: [],
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
  db.consultationPrescriptions = [];
  db.clinicalDocuments = [];
  db.customerNotifications = [];
  db.consultationSessions = [];

  const app = express();
  app.use(express.json());
  app.use(facilityRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    let issuedRxRef = '';
    let issuedVerCode = '';
    let issuedId = '';

    await runAsyncTest(
      'Test G',
      'HTTP issue -> Supabase row (no pdf_base64) + audit log -> empty local -> HTTP /verify/:code works & masks PHI',
      async () => {
        const issueResp = await fetch(`${baseUrl}/api/consultations/appointments/${apptId}/prescriptions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': docUserId,
          },
          body: JSON.stringify({
            diagnosis_indication: 'Mild migraine',
            allergy_status: 'NKDA',
            stewardship_override_reason: 'Concurrent acute bacterial sinusitis with fever 38.8C.',
            medications: [baseAmoxicillin({ indication: 'Suspected secondary bacterial sinusitis' })],
          }),
        });
        const issueBody: any = await issueResp.json();
        assert.strictEqual(issueResp.status, 201, `Expected 201 from issue, got ${issueResp.status}: ${JSON.stringify(issueBody)}`);
        issuedId = issueBody.prescription.id;
        issuedRxRef = issueBody.prescription.prescription_reference;
        issuedVerCode = issueBody.prescription.verification_code;

        // Verify Supabase row shape & NO pdf_base64 stored anywhere
        assert.strictEqual(fakeRxRows.size, 1, 'Expected 1 row in Supabase consultation_prescriptions');
        const supaRow = fakeRxRows.get(issuedId)!;
        assert.strictEqual('pdf_base64' in supaRow, false, 'Top-level pdf_base64 must NOT exist in DB row');
        assert.strictEqual('pdf_base64' in (supaRow.payload || {}), false, 'payload.pdf_base64 must NOT exist in DB row');
        assert.strictEqual(supaRow.facility_license_number, 'KMPDC-LIC-88421');
        assert.strictEqual(supaRow.allergy_status, 'NKDA');
        assert.ok(supaRow.valid_until, 'valid_until must be persisted');
        assert.ok(
          fakeAuditRows.some((a) => a.event_type === 'STEWARDSHIP_OVERRIDE' && a.prescription_reference === issuedRxRef),
          'Expected STEWARDSHIP_OVERRIDE row in prescription_safety_audit_logs'
        );

        // Simulate server restart with empty local collections
        db.consultationPrescriptions = [];
        db.clinicalDocuments = [];

        // Hit real HTTP /api/prescriptions/verify/:code endpoint by verification_code, ref, and id
        for (const lookup of [issuedVerCode, issuedRxRef, issuedId]) {
          const vResp = await fetch(`${baseUrl}/api/prescriptions/verify/${encodeURIComponent(lookup)}`);
          const vBody: any = await vResp.json();
          assert.strictEqual(vResp.status, 200, `Expected 200 verifying ${lookup}, got ${vResp.status}`);
          assert.strictEqual(vBody.verified, true);
          assert.strictEqual(vBody.patient_name_masked, 'J*** W****** K****');
          assert.strictEqual(vBody.facility_license_number, 'KMPDC-LIC-88421');
          const serialized = JSON.stringify(vBody);
          assert.ok(!serialized.includes('Jane Wanjiku'), 'Full name must not appear in verify response');
          assert.ok(!serialized.includes('migraine'), 'Diagnosis must not appear in verify response');
          assert.ok(!serialized.includes('Amoxicillin'), 'Medications must not appear in verify response');
          assert.ok(!serialized.includes('+254'), 'Phone number must not appear in verify response');
        }

        return `ref=${issuedRxRef}, db_rows=${fakeRxRows.size}, no_pdf_base64=true, audit_rows=${fakeAuditRows.length}, verify_after_local_wipe=200`;
      }
    );

    await runAsyncTest(
      'Test J',
      'Supabase insert failure in production returns 500, rolls back local, issues NO PDF/QR',
      async () => {
        db.consultationAppointments[0].prescription_ids = [];
        db.consultationPrescriptions = [];
        forceUpsertFailure = true;
        process.env.NODE_ENV = 'production';
        try {
          const failResp = await fetch(`${baseUrl}/api/consultations/appointments/${apptId}/prescriptions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-user-id': docUserId,
            },
            body: JSON.stringify({
              diagnosis_indication: 'Acute bacterial pharyngitis',
              allergy_status: 'NKDA',
              medications: [baseAmoxicillin()],
            }),
          });
          const failBody: any = await failResp.json();
          assert.strictEqual(failResp.status, 500, `Expected 500 on DB failure, got ${failResp.status}`);
          assert.strictEqual(failBody.code, 'PRESCRIPTION_PERSISTENCE_FAILED');
          assert.strictEqual(failBody.prescription, undefined, 'Must NOT return prescription object on failure');
          assert.strictEqual(failBody.pdf_download_url, undefined, 'Must NOT return pdf_download_url on failure');
          assert.strictEqual(db.consultationPrescriptions.length, 0, 'Local collection must be rolled back');
          assert.strictEqual(db.consultationAppointments[0].prescription_ids.length, 0, 'Appointment must not link failed Rx');
          return `status=500, rolled_back_local=true, pdf_issued=false`;
        } finally {
          forceUpsertFailure = false;
          if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
          else process.env.NODE_ENV = prevNodeEnv;
        }
      }
    );
  } finally {
    supabaseRepository.hasServiceRole = origHasServiceRole;
    supabaseRepository.isConfigured = origIsConfigured;
    supabaseRepository.getAdminClient = origGetAdminClient;
    server.close();
    if (prevDataDir === undefined) delete process.env.AFYACONNECT_DATA_DIR;
    else process.env.AFYACONNECT_DATA_DIR = prevDataDir;
    if (prevAppUrl === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = prevAppUrl;
    fs.rmSync(tmpDataDir, { recursive: true, force: true });
  }

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\n=== SUMMARY: ${results.length - failed.length}/${results.length} PASSED ===`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal test suite error:', err);
  process.exit(1);
});
