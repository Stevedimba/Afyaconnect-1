import fs from 'fs';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';

const TEST_PORT = Number(process.env.TEST_PORT || 3999);
const BASE_URL = process.env.TEST_BASE_URL || `http://127.0.0.1:${TEST_PORT}`;
const PROD_DB_PATH = path.resolve(process.cwd(), 'data', 'production.json');

const SUPERADMIN_ID = 'user-superadmin-prod';
const PHARM1_ID = 'pharmacy-1791962027266-876';
const PHARM1_ADMIN_ID = 'user-admin-1791962027267-464';
const PHARM1_PHARMACIST_ID = 'user-new-pharmacist';
const PHARM2_PHARMACIST_ID = 'user-pharmacist-1792052382244';
const CUSTOMER1_USER_ID = 'user-new-patient';
const CUSTOMER1_PATIENT_ID = 'patient-001';
const CUSTOMER2_USER_ID = 'user-cust-1793767847520';
const COURIER_USER_ID = 'user-courier-peter';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function record(id: string, name: string, passed: boolean, details: string) {
  results.push({ id, name, passed, details });
  const badge = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${badge}] ${id}: ${name} — ${details}`);
}

async function waitForServer(url: string, timeoutMs = 20000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${url}/api/legal/documents`);
      if (r.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error(`Test server at ${url} failed to respond within ${timeoutMs}ms`);
}

async function req(
  method: string,
  urlPath: string,
  opts?: { userId?: string; body?: any }
): Promise<{ status: number; data: any; text: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (opts?.userId) {
    headers['x-user-id'] = opts.userId;
  }
  const response = await fetch(`${BASE_URL}${urlPath}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await response.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data, text };
}

async function run() {
  if (!fs.existsSync(PROD_DB_PATH)) {
    throw new Error(`Missing production DB at ${PROD_DB_PATH}`);
  }
  const originalProdSnapshot = fs.readFileSync(PROD_DB_PATH, 'utf8');
  let serverProc: ChildProcess | null = null;
  console.log('=====================================================================');
  console.log(' AFYACONNECT LEGAL, PRIVACY, RISK & COMPLIANCE E2E VERIFICATION SUITE');
  console.log('=====================================================================');

  try {
    if (!process.env.TEST_BASE_URL) {
      serverProc = spawn('npx', ['tsx', 'server.ts'], {
        cwd: process.cwd(),
        env: { ...process.env, PORT: String(TEST_PORT) },
        detached: true,
        stdio: 'ignore',
      });
      await waitForServer(BASE_URL);
    }
    // TEST 1: Public legal pages accessible unauthenticated & drafts hidden
    {
      const docsRes = await req('GET', '/api/legal/documents');
      const ppRes = await req('GET', '/api/legal/documents/privacy-policy');
      const tosRes = await req('GET', '/api/legal/documents/terms-of-service');
      const retRes = await req('GET', '/api/legal/documents/return-refund-policy');
      const htmlPp = await req('GET', '/privacy-policy');
      const htmlTos = await req('GET', '/terms-of-service');
      const htmlRet = await req('GET', '/return-refund-policy');

      const allOk =
        docsRes.status === 200 &&
        docsRes.data?.documents?.length === 3 &&
        ppRes.status === 200 &&
        tosRes.status === 200 &&
        retRes.status === 200 &&
        htmlPp.status === 200 &&
        htmlTos.status === 200 &&
        htmlRet.status === 200 &&
        !String(ppRes.text).includes('ODPC-CERT-FAKE');

      record(
        'TEST 1',
        'Public Legal Pages Unauthenticated Access & Placeholder Integrity',
        allOk,
        `Docs=${docsRes.data?.documents?.length}, PP/ToS/Ret HTTP=${ppRes.status}/${tosRes.status}/${retRes.status}, HTML=${htmlPp.status}/${htmlTos.status}/${htmlRet.status}`
      );
    }

    // TEST 2: Customer Registration unbundled consents
    let registeredUserId = '';
    {
      const uniquePhone = `+254799${Math.floor(100000 + Math.random() * 899999)}`;
      const uniqueEmail = `e2e.compliance.${Date.now()}@patient.afyaconnect.co.ke`;
      const regRes = await req('POST', '/api/customer/auth/register', {
        body: {
          name: 'E2E Compliance Patient',
          email: uniqueEmail,
          phone: uniquePhone,
          password: 'SecurePassword!23',
          terms_accepted: true,
          privacy_accepted: true,
          marketing_consent: false,
          consent_version: '1.0',
        },
      });
      registeredUserId = regRes.data?.user?.id || '';
      const myConsents = registeredUserId
        ? await req('GET', '/api/consents/my', { userId: registeredUserId })
        : { status: 0, data: null };
      const policyTypes = (myConsents.data?.consents || []).map((c: any) => c.policy_type);
      const marketingRow = (myConsents.data?.consents || []).find(
        (c: any) => c.policy_type === 'marketing_communications'
      );
      const passed =
        (regRes.status === 200 || regRes.status === 201) &&
        Boolean(registeredUserId) &&
        policyTypes.includes('terms_of_service') &&
        policyTypes.includes('privacy_policy') &&
        policyTypes.includes('health_data_processing') &&
        (!marketingRow || marketingRow.marketing_consent === false);

      record(
        'TEST 2',
        'Registration Unbundled Consent Capture (Marketing Opt-Out Respected)',
        passed,
        `Status=${regRes.status}, User=${registeredUserId}, Consents=${policyTypes.join(',')}`
      );
    }

    // TEST 3: Checkout Consent Capture
    {
      const chkRes = await req('POST', '/api/consents', {
        userId: CUSTOMER1_USER_ID,
        body: {
          source: 'checkout',
          order_or_ticket_id: 'ORD-E2E-CHK-001',
          consents: [
            {
              policy_type: 'terms_of_service',
              policy_version: '1.0',
              consent_purpose: 'Checkout Terms Acceptance',
            },
            {
              policy_type: 'privacy_policy',
              policy_version: '1.0',
              consent_purpose: 'Checkout Privacy Acceptance',
            },
            {
              policy_type: 'return_refund_policy',
              policy_version: '1.0',
              consent_purpose: 'Checkout Return & Refund Acceptance',
            },
          ],
        },
      });
      const passed =
        chkRes.status === 201 &&
        Array.isArray(chkRes.data?.consents) &&
        chkRes.data.consents.length === 3 &&
        chkRes.data.consents.every((c: any) => c.source === 'checkout');
      record(
        'TEST 3',
        'Checkout Mandatory Legal Consent Recording',
        passed,
        `HTTP=${chkRes.status}, Recorded=${chkRes.data?.consents?.length || 0}`
      );
    }

    // TEST 4: Policy Draft Isolation, Publishing Workflow & Material Re-Consent Trigger
    {
      const liveBefore = await req('GET', '/api/legal/documents/privacy-policy');
      const existingSections = liveBefore.data?.document?.sections || [];
      const draftVersion = `9.${Math.floor(10 + Math.random() * 89)}.0`;
      const draftRes = await req('POST', '/api/compliance/policies/privacy-policy/draft', {
        userId: SUPERADMIN_ID,
        body: {
          version: draftVersion,
          document_title: 'AfyaConnect Privacy Policy',
          effective_date: '2026-11-15',
          last_updated_date: '2026-11-15',
          change_summary: 'E2E Material privacy notice update test',
          is_material_change: true,
          requires_reconsent: true,
          sections: existingSections,
        },
      });
      const publicWhileDraft = await req('GET', '/api/legal/documents/privacy-policy');
      const draftHiddenFromPublic = publicWhileDraft.data?.document?.version !== draftVersion;

      const pubNoConfirm = await req('POST', '/api/compliance/policies/privacy-policy/publish', {
        userId: SUPERADMIN_ID,
        body: { version_id: draftRes.data?.version?.id, confirm_publish: false },
      });
      const pubConfirm = await req('POST', '/api/compliance/policies/privacy-policy/publish', {
        userId: SUPERADMIN_ID,
        body: { version_id: draftRes.data?.version?.id, confirm_publish: true },
      });
      const publicAfterPublish = await req('GET', '/api/legal/documents/privacy-policy');
      const reconsentBefore = await req('GET', '/api/legal/reconsent-status', {
        userId: CUSTOMER1_USER_ID,
      });
      await req('POST', '/api/consents', {
        userId: CUSTOMER1_USER_ID,
        body: {
          source: 'reconsent',
          consents: [
            {
              policy_type: 'privacy_policy',
              policy_version: draftVersion,
              consent_purpose: 'Accepted updated Privacy Policy',
            },
          ],
        },
      });
      const reconsentAfter = await req('GET', '/api/legal/reconsent-status', {
        userId: CUSTOMER1_USER_ID,
      });

      const passed =
        draftRes.status === 201 &&
        draftHiddenFromPublic &&
        pubNoConfirm.status === 400 &&
        pubConfirm.status === 200 &&
        publicAfterPublish.data?.document?.version === draftVersion &&
        reconsentBefore.data?.requires_reconsent === true &&
        reconsentAfter.data?.requires_reconsent === false;

      record(
        'TEST 4',
        'Policy Draft Isolation, Confirm-Publish & Re-Consent Detection',
        passed,
        `Draft=${draftRes.status}, Hidden=${draftHiddenFromPublic}, ConfirmGate=${pubNoConfirm.status}->${pubConfirm.status}, Reconsent=${reconsentBefore.data?.requires_reconsent}->${reconsentAfter.data?.requires_reconsent}`
      );
    }

    // TEST 5: RBAC Guard on Policy & Compliance Settings
    {
      const rCust = await req('GET', '/api/compliance/policies', { userId: CUSTOMER1_USER_ID });
      const rPharm = await req('POST', '/api/compliance/policies/privacy-policy/draft', {
        userId: PHARM1_PHARMACIST_ID,
        body: { version: '2.0', sections: [] },
      });
      const rAdmin = await req('PUT', '/api/compliance/settings', {
        userId: PHARM1_ADMIN_ID,
        body: { registered_legal_entity: 'Unauthorized Hack Ltd' },
      });
      const rCourier = await req('GET', '/api/compliance/policies', { userId: COURIER_USER_ID });

      const passed =
        rCust.status === 403 &&
        rPharm.status === 403 &&
        rAdmin.status === 403 &&
        rCourier.status === 403;
      record(
        'TEST 5',
        'Non-SuperAdmin Blocked From Policy Authoring & Entity Settings (403)',
        passed,
        `Cust=${rCust.status}, Pharm=${rPharm.status}, Admin=${rAdmin.status}, Courier=${rCourier.status}`
      );
    }

    // TEST 6: Pharmacy Compliance Profile & Document Upload Validation
    let uploadedDocId = '';
    {
      const putProfile = await req('PUT', `/api/compliance/pharmacies/${PHARM1_ID}`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          legal_entity_name: 'Nairobi Central Care Pharmacy Ltd',
          ppb_premise_license_no: 'PPB-E2E-99881',
          ppb_license_expiry_date: '2027-12-31',
          superintendent_pharmacist_name: 'Dr. Beatrice Wanjiku',
          superintendent_reg_no: 'PPB-REG-4421',
          superintendent_license_expiry_date: '2027-12-31',
          physical_address: 'Kimathi Street, Nairobi',
          emergency_contact_phone: '+254712000111',
          submit_for_review: true,
        },
      });
      const badExt = await req('POST', `/api/compliance/pharmacies/${PHARM1_ID}/documents`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          doc_type: 'ppb_premise_license',
          doc_label: 'Malicious Script',
          file_name: 'exploit.exe',
          file_url: 'data:application/octet-stream;base64,AAAA',
          mime_type: 'application/x-msdownload',
          size_bytes: 512,
        },
      });
      const goodPdf = await req('POST', `/api/compliance/pharmacies/${PHARM1_ID}/documents`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          doc_type: 'ppb_premise_license',
          doc_label: 'PPB Annual Premise License 2026',
          file_name: 'ppb-premise-2026.pdf',
          file_url: 'data:application/pdf;base64,JVBERi0xLjQK',
          mime_type: 'application/pdf',
          size_bytes: 2048,
        },
      });
      uploadedDocId = goodPdf.data?.document?.id || '';
      const passed =
        putProfile.status === 200 &&
        putProfile.data?.profile?.compliance_status === 'SUBMITTED' &&
        badExt.status === 400 &&
        goodPdf.status === 201 &&
        Boolean(uploadedDocId);

      record(
        'TEST 6',
        'Pharmacy Compliance Submission & Secure Upload Validation',
        passed,
        `Profile=${putProfile.status}, BadExt=${badExt.status}, GoodPDF=${goodPdf.status}`
      );
    }

    // TEST 7: SuperAdmin Pharmacy Verification & Suspension Status Gate
    {
      const verRes = await req('POST', `/api/compliance/pharmacies/${PHARM1_ID}/verify`, {
        userId: SUPERADMIN_ID,
        body: { status: 'VERIFIED', review_notes: 'Verified PPB Premise License' },
      });
      const suspRes = await req('POST', `/api/compliance/pharmacies/${PHARM1_ID}/verify`, {
        userId: SUPERADMIN_ID,
        body: { status: 'SUSPENDED', review_notes: 'E2E Suspension verification check' },
      });
      // Re-activate pharmacy for remaining order tests
      const reactivateRes = await req('POST', `/api/compliance/pharmacies/${PHARM1_ID}/verify`, {
        userId: SUPERADMIN_ID,
        body: { status: 'VERIFIED', review_notes: 'Restored active after verification test' },
      });
      const passed =
        verRes.status === 200 &&
        verRes.data?.pharmacy_status === 'active' &&
        suspRes.status === 200 &&
        suspRes.data?.pharmacy_status === 'suspended' &&
        reactivateRes.status === 200 &&
        reactivateRes.data?.pharmacy_status === 'active';

      record(
        'TEST 7',
        'SuperAdmin Pharmacy Verification & Suspension Gate',
        passed,
        `Verified=${verRes.data?.pharmacy_status}, Suspended=${suspRes.data?.pharmacy_status}, Restored=${reactivateRes.data?.pharmacy_status}`
      );
    }

    // Create test inventory batch + OTC order for TEST 8, 9, 10, 11
    const invCreate = await req('POST', '/api/inventory', {
      userId: PHARM1_ADMIN_ID,
      body: {
        pharmacy_id: PHARM1_ID,
        item_type: 'medication',
        brand_name: 'Amoxil E2E Test Caps',
        generic_name: 'Amoxicillin',
        dosage_form: 'Capsule',
        strength: '500mg',
        category: 'Anti-Infective',
        current_stock: 100,
        reorder_level: 20,
        unit_price_kes: 350,
        batch_number: 'BATCH-E2E-Q1',
        expiry_date: '2027-10-10',
        storage_condition: 'Below 25C',
        is_prescription_required: false,
      },
    });
    const testInvId = invCreate.data?.id;

    const order1Create = await req('POST', '/api/customer/orders', {
      userId: CUSTOMER1_USER_ID,
      body: {
        customer_id: CUSTOMER1_PATIENT_ID,
        customer_name: 'Amina Hassan',
        customer_phone: '+254711000001',
        pharmacy_id: PHARM1_ID,
        items: [{ item_id: testInvId, quantity: 2, unit_price: 350 }],
        delivery_type: 'delivery',
        delivery_address: 'Westlands, Nairobi',
        contact_phone: '+254711000001',
      },
    });
    const order1Id = order1Create.data?.id || order1Create.data?.order?.id;

    const order2Create = await req('POST', '/api/customer/orders', {
      userId: CUSTOMER1_USER_ID,
      body: {
        customer_id: CUSTOMER1_PATIENT_ID,
        customer_name: 'Amina Hassan',
        customer_phone: '+254711000001',
        pharmacy_id: PHARM1_ID,
        items: [{ item_id: testInvId, quantity: 1, unit_price: 350 }],
        delivery_type: 'pickup',
        contact_phone: '+254711000001',
      },
    });
    const order2Id = order2Create.data?.id || order2Create.data?.order?.id;

    // TEST 8: Customer Return/Cancellation Request + Pharmacy Reply & Rejection Reason Requirement
    let return1Id = '';
    {
      const retRes = await req('POST', '/api/returns', {
        userId: CUSTOMER1_USER_ID,
        body: {
          order_id: order1Id,
          order_type: 'otc',
          category: 'incomplete_order',
          description: 'Missing 1 blister pack from delivered order.',
          requested_resolution: 'refund',
          requested_refund_kes: 350,
        },
      });
      return1Id = retRes.data?.returnRequest?.id || '';
      const replyRes = await req('POST', `/api/returns/${return1Id}/reply`, {
        userId: PHARM1_PHARMACIST_ID,
        body: { message: 'We are reviewing dispensary packing log.' },
      });
      const rejectNoReason = await req('POST', `/api/returns/${return1Id}/pharmacy-action`, {
        userId: PHARM1_ADMIN_ID,
        body: { status: 'REJECTED', rejection_reason: '' },
      });
      const approveReplacement = await req('POST', `/api/returns/${return1Id}/pharmacy-action`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          status: 'APPROVED_FOR_REFUND',
          pharmacy_response: 'Verified missing pack on CCTV; refund approved.',
        },
      });
      const passed =
        retRes.status === 201 &&
        replyRes.status === 200 &&
        rejectNoReason.status === 400 &&
        approveReplacement.status === 200;

      record(
        'TEST 8',
        'Return Request Workflow, Threading & Mandatory Rejection Reason Gate',
        passed,
        `Created=${retRes.status}, Reply=${replyRes.status}, EmptyRejectBlocked=${rejectNoReason.status}, Approved=${approveReplacement.status}`
      );
    }

    // TEST 9: Medicine Quality Incident -> Auto-Quarantine -> Catalog Exclusion -> OTC/POS Block -> Release
    let return2Id = '';
    {
      const qualRes = await req('POST', '/api/returns', {
        userId: CUSTOMER1_USER_ID,
        body: {
          order_id: order2Id,
          order_type: 'otc',
          category: 'expired_product',
          description: 'Dispensed medicine shows discolouration and expired print.',
          affected_items: [
            {
              item_id: testInvId,
              inventory_id: testInvId,
              item_name: 'Amoxil E2E Test Caps',
              batch_number: 'BATCH-E2E-Q1',
              quantity: 1,
              amount_kes: 350,
            },
          ],
          requested_resolution: 'investigation',
          requested_refund_kes: 350,
        },
      });
      return2Id = qualRes.data?.returnRequest?.id || '';
      const catCatalog = await req('GET', `/api/customer/pharmacies/${PHARM1_ID}/inventory`);
      const excludedFromCatalog = !(catCatalog.data?.items || catCatalog.data || []).some(
        (i: any) => i.id === testInvId
      );

      const otcBlocked = await req('POST', '/api/customer/orders', {
        userId: CUSTOMER1_USER_ID,
        body: {
          customer_id: CUSTOMER1_PATIENT_ID,
          pharmacy_id: PHARM1_ID,
          items: [{ item_id: testInvId, quantity: 1, unit_price: 350 }],
        },
      });

      const posBlocked = await req('POST', '/api/pos/sales', {
        userId: PHARM1_ADMIN_ID,
        body: {
          pharmacy_id: PHARM1_ID,
          cashier_id: PHARM1_ADMIN_ID,
          cashier_name: 'Admin',
          customer_type: 'walk_in',
          items: [
            {
              inventory_id: testInvId,
              brand_name: 'Amoxil E2E Test Caps',
              generic_name: 'Amoxicillin',
              dosage_form: 'Capsule',
              strength: '500mg',
              batch_number: 'BATCH-E2E-Q1',
              expiry_date: '2027-10-10',
              unit_price_kes: 350,
              quantity: 1,
              subtotal_kes: 350,
            },
          ],
          subtotal_kes: 350,
          discount_kes: 0,
          tax_kes: 0,
          total_kes: 350,
          payment_method: 'cash',
          payment_status: 'completed',
        },
      });

      const unquarRes = await req('POST', `/api/inventory/${testInvId}/unquarantine`, {
        userId: PHARM1_PHARMACIST_ID,
        body: { reason: 'Batch re-inspected & replaced with verified lot' },
      });

      const passed =
        qualRes.status === 201 &&
        qualRes.data?.returnRequest?.status === 'QUARANTINED' &&
        (qualRes.data?.returnRequest?.quarantined_inventory_ids || []).includes(testInvId) &&
        excludedFromCatalog &&
        otcBlocked.status === 409 &&
        posBlocked.status === 409 &&
        unquarRes.status === 200 &&
        unquarRes.data?.item?.status === 'in_stock';

      record(
        'TEST 9',
        'Medicine Quality Auto-Quarantine, Catalog/OTC/POS Enforcement & Clinical Release',
        passed,
        `Quarantine=${qualRes.data?.returnRequest?.status}, QIds=${JSON.stringify(qualRes.data?.returnRequest?.quarantined_inventory_ids)}, Inv=${testInvId}, Ord2=${order2Id}, CatalogExcluded=${excludedFromCatalog}, OTC=${otcBlocked.status}, POS=${posBlocked.status}, Released=${unquarRes.data?.item?.status}`
      );
    }

    // TEST 10 & 11: Dual-Payment Refund Separation, Idempotency & Mandatory Payout Ref
    {
      // Pharmacy Direct Refund on return1Id
      const dirInit = await req('POST', `/api/refunds/${return1Id}/initiate`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          payment_recipient_type: 'pharmacy_direct',
          payment_channel: 'mpesa_paybill_direct',
          refund_amount_kes: 350,
          original_tx_ref: 'MPESA-ORIG-111',
          idempotency_key: `IDEMP-DIR-${Date.now()}`,
        },
      });
      const dirRefundId = dirInit.data?.refund?.id;
      const dirNoRef = await req('POST', `/api/refunds/${dirRefundId}/confirm-payment`, {
        userId: PHARM1_ADMIN_ID,
        body: { refund_tx_ref: '' },
      });
      const dirConfirm = await req('POST', `/api/refunds/${dirRefundId}/confirm-payment`, {
        userId: PHARM1_ADMIN_ID,
        body: { refund_tx_ref: 'MPESA-REV-88221' },
      });

      // Klinik SasaPay Refund on return2Id
      const sasaKey = `IDEMP-SASA-${Date.now()}`;
      const sasaInit = await req('POST', `/api/refunds/${return2Id}/initiate`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          payment_recipient_type: 'klinik_sasapay',
          payment_channel: 'klinik_sasapay_stk',
          refund_amount_kes: 350,
          idempotency_key: sasaKey,
        },
      });
      const sasaDup = await req('POST', `/api/refunds/${return2Id}/initiate`, {
        userId: PHARM1_ADMIN_ID,
        body: {
          payment_recipient_type: 'klinik_sasapay',
          refund_amount_kes: 350,
          idempotency_key: sasaKey,
        },
      });
      const sasaRefundId = sasaInit.data?.refund?.id;
      const sasaAdminBlocked = await req('POST', `/api/refunds/${sasaRefundId}/confirm-payment`, {
        userId: PHARM1_ADMIN_ID,
        body: { refund_tx_ref: 'SASA-FAKE' },
      });
      const sasaSuperConfirm = await req('POST', `/api/refunds/${sasaRefundId}/confirm-payment`, {
        userId: SUPERADMIN_ID,
        body: { refund_tx_ref: 'SASA-REV-99002' },
      });

      const test10Passed =
        dirInit.status === 201 &&
        dirInit.data?.refund?.status === 'DIRECT_PHARMACY_INSTRUCTED' &&
        dirNoRef.status === 400 &&
        dirConfirm.status === 200 &&
        dirConfirm.data?.refund?.status === 'COMPLETED';

      const test11Passed =
        sasaInit.status === 201 &&
        sasaInit.data?.refund?.status === 'INITIATED' &&
        sasaDup.status === 409 &&
        sasaAdminBlocked.status === 403 &&
        sasaSuperConfirm.status === 200 &&
        sasaSuperConfirm.data?.refund?.status === 'COMPLETED';

      record(
        'TEST 10',
        'Direct Pharmacy M-Pesa Refund Separation & Mandatory Tx Ref',
        test10Passed,
        `Init=${dirInit.data?.refund?.status}, NoRef=${dirNoRef.status}, Confirmed=${dirConfirm.data?.refund?.status}`
      );
      record(
        'TEST 11',
        'Klinik SasaPay Refund Separation, Idempotency Deduplication & SuperAdmin Gate',
        test11Passed,
        `Init=${sasaInit.data?.refund?.status}, Dup=${sasaDup.status}, AdminConfirmBlocked=${sasaAdminBlocked.status}, SuperAdminConfirm=${sasaSuperConfirm.data?.refund?.status}`
      );
    }

    // TEST 12: Courier Delivery Incident Reporting & Zero Clinical Access Enforcement
    {
      const incRes = await req('POST', '/api/courier/incidents', {
        userId: COURIER_USER_ID,
        body: {
          order_id: order1Id,
          order_code: '#E2E-DEL-01',
          pharmacy_id: PHARM1_ID,
          incident_type: 'tampered_package',
          description: 'Outer tamper seal was broken before pickup handover.',
        },
      });
      const listRes = await req('GET', '/api/compliance/delivery-incidents', {
        userId: COURIER_USER_ID,
      });
      const firstInc = (listRes.data?.incidents || [])[0];
      const noClinicalFields =
        firstInc &&
        firstInc.prescription_details === undefined &&
        firstInc.clinical_notes === undefined &&
        firstInc.diagnosis === undefined;

      record(
        'TEST 12',
        'Courier Delivery Incident Reporting & Zero Clinical Record Exposure',
        incRes.status === 201 && listRes.status === 200 && Boolean(noClinicalFields),
        `Created=${incRes.status}, Code=${incRes.data?.incident?.incident_code}, ZeroClinical=${noClinicalFields}`
      );
    }

    // TEST 13: Privacy DSR Submission, Identity Verification & Statutory Retention Basis
    {
      const dsrRes = await req('POST', '/api/privacy-requests', {
        userId: CUSTOMER1_USER_ID,
        body: {
          request_type: 'delete_data',
          details: 'Please erase my non-essential customer marketing and profile data.',
        },
      });
      const dsrId = dsrRes.data?.privacyRequest?.id;
      const verifyRes = await req('PUT', `/api/compliance/privacy-requests/${dsrId}`, {
        userId: SUPERADMIN_ID,
        body: { identity_verified: true, status: 'IDENTITY_VERIFIED' },
      });
      const rejectNoBasis = await req('PUT', `/api/compliance/privacy-requests/${dsrId}`, {
        userId: SUPERADMIN_ID,
        body: { status: 'REJECTED_STATUTORY_RETENTION', lawful_retention_basis: '' },
      });
      const rejectWithBasis = await req('PUT', `/api/compliance/privacy-requests/${dsrId}`, {
        userId: SUPERADMIN_ID,
        body: {
          status: 'PARTIALLY_FULFILLED',
          lawful_retention_basis:
            'Pharmacy & Poisons Act Cap 244 & Kenya Revenue Authority tax retention rules require preserving dispensing and invoice ledgers.',
          response_summary: 'Non-essential profile tags cleared; statutory dispensing records retained securely.',
        },
      });
      const passed =
        dsrRes.status === 201 &&
        verifyRes.status === 200 &&
        verifyRes.data?.privacyRequest?.identity_verified === true &&
        rejectNoBasis.status === 400 &&
        rejectWithBasis.status === 200;

      record(
        'TEST 13',
        'ODPC Privacy DSR Lifecycle, Identity Check & Lawful Retention Gate',
        passed,
        `DSR=${dsrRes.status}, Verified=${verifyRes.data?.privacyRequest?.identity_verified}, NoBasisBlocked=${rejectNoBasis.status}, Partial=${rejectWithBasis.status}`
      );
    }

    // TEST 14: Compliance Audit Trail Completeness
    {
      const auditRes = await req('GET', '/api/compliance/audit-logs', { userId: SUPERADMIN_ID });
      const events = new Set((auditRes.data?.logs || []).map((l: any) => l.event));
      const expectedEvents = [
        'LEGAL_POLICY_PUBLISHED',
        'PHARMACY_COMPLIANCE_VERIFIED',
        'MEDICINE_BATCH_QUARANTINED',
        'MEDICINE_BATCH_RELEASED',
        'REFUND_INITIATED',
        'REFUND_COMPLETED',
        'DELIVERY_INCIDENT_REPORTED',
        'PRIVACY_REQUEST_SUBMITTED',
      ];
      const missing = expectedEvents.filter((ev) => !events.has(ev));
      record(
        'TEST 14',
        'Immutable Compliance Audit Trail Verification',
        auditRes.status === 200 && missing.length === 0,
        missing.length === 0 ? `All ${expectedEvents.length} compliance audit events logged` : `Missing: ${missing.join(', ')}`
      );
    }

    // TEST 15: Cross-Tenant Pharmacy Isolation
    {
      const crossView = await req('GET', `/api/compliance/pharmacies?pharmacy_id=${PHARM1_ID}`, {
        userId: PHARM2_PHARMACIST_ID,
      });
      const crossDownload = await req('GET', `/api/compliance/documents/${uploadedDocId}/download`, {
        userId: PHARM2_PHARMACIST_ID,
      });
      const crossReturnAction = await req('POST', `/api/returns/${return1Id}/pharmacy-action`, {
        userId: PHARM2_PHARMACIST_ID,
        body: { status: 'UNDER_PHARMACY_REVIEW' },
      });
      const passed =
        crossView.status === 403 &&
        crossDownload.status === 403 &&
        crossReturnAction.status === 403;
      record(
        'TEST 15',
        'Cross-Tenant Pharmacy Isolation (Compliance Docs & Returns)',
        passed,
        `View=${crossView.status}, Download=${crossDownload.status}, ReturnAction=${crossReturnAction.status}`
      );
    }

    // TEST 16: Customer-to-Customer IDOR Isolation
    {
      const cust2Reply = await req('POST', `/api/returns/${return1Id}/reply`, {
        userId: CUSTOMER2_USER_ID,
        body: { message: 'Cross-customer intrusion attempt' },
      });
      const cust2Escalate = await req('POST', `/api/returns/${return1Id}/escalate`, {
        userId: CUSTOMER2_USER_ID,
        body: { escalation_reason: 'Unauthorized escalate' },
      });
      const cust2SubmitOnCust1Order = await req('POST', '/api/returns', {
        userId: CUSTOMER2_USER_ID,
        body: {
          order_id: order1Id,
          category: 'refund_request',
          description: 'Unauthorized refund claim on someone else order',
        },
      });
      const passed =
        cust2Reply.status === 403 &&
        cust2Escalate.status === 403 &&
        cust2SubmitOnCust1Order.status === 403;
      record(
        'TEST 16',
        'Customer-to-Customer Return & Complaint IDOR Blocking',
        passed,
        `Reply=${cust2Reply.status}, Escalate=${cust2Escalate.status}, Submit=${cust2SubmitOnCust1Order.status}`
      );
    }

    // TEST 17: Consent Withdrawal Endpoint & Persistence
    {
      const withdrawRes = await req('POST', '/api/consents/withdraw', {
        userId: CUSTOMER1_USER_ID,
        body: {
          policy_type: 'marketing_communications',
          reason: 'E2E opt-out check',
        },
      });
      const historyRes = await req('GET', '/api/consents/my', { userId: CUSTOMER1_USER_ID });
      const hasWithdrawn = (historyRes.data?.consents || []).some(
        (c: any) => c.policy_type === 'marketing_communications' && c.consent_status === 'withdrawn'
      );
      record(
        'TEST 17',
        'Consent Withdrawal & Append-Only Timeline Verification',
        withdrawRes.status === 201 && hasWithdrawn,
        `WithdrawHTTP=${withdrawRes.status}, RecordedWithdrawn=${hasWithdrawn}`
      );
    }
  } finally {
    if (serverProc && serverProc.pid) {
      try {
        process.kill(-serverProc.pid, 'SIGTERM');
      } catch {
        // already exited
      }
      await new Promise((res) => setTimeout(res, 500));
    }
    // Always restore production.json to pristine pre-test snapshot
    fs.writeFileSync(PROD_DB_PATH, originalProdSnapshot, 'utf8');
    console.log('\n[CLEANUP] Restored data/production.json to pristine pre-test snapshot.');
  }

  const passedCount = results.filter((r) => r.passed).length;
  console.log('=====================================================================');
  console.log(` FINAL SUMMARY: ${passedCount}/${results.length} E2E TESTS PASSED`);
  console.log('=====================================================================');

  if (passedCount !== results.length) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Verification suite aborted with error:', err);
  process.exit(1);
});
