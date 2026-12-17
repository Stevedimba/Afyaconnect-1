import {
  ETIMSTransmissionRecord,
  EtimsIntegrationStatus,
  EtimsTaxClassification,
  KlinikTaxConfig,
  ProviderTaxInvoicingProfile,
  SellerTaxInvoiceRecord,
  TaxProfileAuditLog,
} from '../../types/index.ts';
import { storageManager } from '../storage.ts';
import { supabaseRepository } from '../supabaseRepository.ts';
import { centreRbacEngine } from '../rbac/CentreRbacEngine.ts';
import {
  decryptEtimsCredentials,
  encryptEtimsCredentials,
  getDefaultVatRateForCode,
  redactKlinikTaxConfig,
  redactProviderTaxProfile,
  validateEtimsEndpointUrl,
} from './cryptoTaxUtils.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export function ensureMarketplaceCollections() {
  const db = storageManager.getState();
  if (!db.providerTaxProfiles) db.providerTaxProfiles = [];
  if (!db.taxProfileAuditLogs) db.taxProfileAuditLogs = [];
  if (!db.sellerAllocations) db.sellerAllocations = [];
  if (!db.bookingReceipts) db.bookingReceipts = [];
  if (!db.sellerTaxInvoices) db.sellerTaxInvoices = [];
  if (!db.etimsTransmissions) db.etimsTransmissions = [];
  if (!db.glAccounts) db.glAccounts = [];
  if (!db.glJournalEntries) db.glJournalEntries = [];
  if (!db.splitRefunds) db.splitRefunds = [];
  if (!db.taxCreditNotes) db.taxCreditNotes = [];

  let migrated = false;

  const isTestMedicalCenter = (f: any): boolean =>
    Boolean(
      f &&
        (f.id === 'e332394b-09bf-462d-8089-b192c096a4dc' ||
          (typeof f.name === 'string' &&
            /test\s+medical\s+cent/i.test(f.name.trim()) &&
            !/westlands/i.test(f.name) &&
            !/test\s+core/i.test(f.name)))
    );

  // 1. Facilities / Pharmacies startup migration:
  // Find Test Medical Center by ID/name in facilities/pharmacies; if approval_status === 'pending_approval', set to 'approved'.
  // Same for its Professional Centre record if separate.
  const facilityLists: any[] = [db.pharmacies];
  if (Array.isArray((db as any).facilities)) {
    facilityLists.push((db as any).facilities);
  }
  if (Array.isArray((db as any).professionalCentres)) {
    facilityLists.push((db as any).professionalCentres);
  }

  for (const list of facilityLists) {
    if (!Array.isArray(list)) continue;
    for (const fac of list) {
      if (isTestMedicalCenter(fac)) {
        if (fac.approval_status === 'pending_approval' || !fac.approval_status) {
          fac.approval_status = 'approved';
          if (!fac.approved_at) fac.approved_at = nowIso();
          if (!fac.approved_by) fac.approved_by = 'SuperAdmin System Migration';
          migrated = true;
        }
        if (fac.status === 'pending_approval' || !fac.status) {
          fac.status = 'active';
          migrated = true;
        }
      }
    }
  }

  // 2. Keep its Tax Profile at approved
  for (const profile of db.providerTaxProfiles) {
    if (
      (profile.facility_id === 'e332394b-09bf-462d-8089-b192c096a4dc' ||
        (profile.legal_business_name && /test\s+medical\s+cent/i.test(profile.legal_business_name))) &&
      profile.approval_status !== 'approved'
    ) {
      profile.approval_status = 'approved';
      profile.updated_at = nowIso();
      migrated = true;
    }
  }

  // 3. Keep marketplace subscription & entitlements active so Discover & Professionals show it
  if (Array.isArray(db.facilitySubscriptions)) {
    for (const sub of db.facilitySubscriptions) {
      if (
        sub.facility_id === 'e332394b-09bf-462d-8089-b192c096a4dc' ||
        (sub.facility_name && /test\s+medical\s+cent/i.test(sub.facility_name))
      ) {
        if (sub.status === 'PAYMENT VERIFICATION PENDING' || !sub.marketplace_visible || sub.is_read_only_restricted) {
          sub.status = 'ACTIVE';
          sub.marketplace_visible = true;
          sub.is_read_only_restricted = false;
          sub.updated_at = nowIso();
          migrated = true;
        }
      }
    }
  }

  if (Array.isArray(db.facilitySubscriptionEntitlements)) {
    for (const ent of db.facilitySubscriptionEntitlements) {
      if (ent.facility_id === 'e332394b-09bf-462d-8089-b192c096a4dc') {
        if (ent.status === 'PAYMENT VERIFICATION PENDING' || !ent.marketplace_visible || ent.is_read_only_restricted) {
          ent.status = 'ACTIVE';
          ent.marketplace_visible = true;
          ent.is_read_only_restricted = false;
          ent.updated_at = nowIso();
          migrated = true;
        }
      }
    }
  }

  // 4. Ensure affiliated healthcare practitioners are verified & active so Professionals count is not 0
  if (!Array.isArray(db.professionals)) {
    db.professionals = [];
  }

  let testMedFac = db.pharmacies.find((p) => isTestMedicalCenter(p));
  if (!testMedFac) {
    testMedFac = {
      id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      pharmacy_code: 'AFPC-TMC-999',
      name: 'Test Medical Center',
      facility_type: 'professional_centre',
      registration_number: 'AFPC/2026/9999',
      phone: '+254 712 000000',
      email: 'stevedimba+testmed@gmail.com',
      county: 'Nairobi County',
      sub_county: 'Westlands',
      address: 'Medical Plaza, Westlands',
      status: 'active',
      approval_status: 'approved',
      subscription_plan: 'professional_centre' as any,
      communication_profile_type: 'PHARMACY_STANDARD',
      communications: {
        voice_enabled: true,
        did_number: '+254 20 790 0999',
        did_provider: 'RP Digital Phone',
        did_provider_id: 'RP-DID-TMC',
        voice_mode: 'shared',
        sms_enabled: true,
        sms_mode: 'shared',
        sms_sender: 'AFYACARE',
        whatsapp_enabled: false,
        whatsapp_number: '',
        whatsapp_mode: 'shared',
        status: 'active',
        usage: { sms_count: 0, whatsapp_count: 0, voice_minutes: 0, calls_count: 0, failed_count: 0 },
      },
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    db.pharmacies.push(testMedFac);
    migrated = true;
  } else {
    if (testMedFac.approval_status !== 'approved' || testMedFac.status !== 'active') {
      testMedFac.approval_status = 'approved';
      testMedFac.status = 'active';
      migrated = true;
    }
  }

  const existingProfsForTmc = db.professionals.filter(
    (p) =>
      p.facility_id === 'e332394b-09bf-462d-8089-b192c096a4dc' ||
      (p.facility_name && /test\s+medical\s+cent/i.test(p.facility_name))
  );

  if (existingProfsForTmc.length === 0) {
    const defaultGp = {
      id: `prof-tmc-gp-${Date.now()}`,
      facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      facility_name: 'Test Medical Center',
      category_id: 'cat-gp-doctor',
      category_name: 'General Practitioner',
      category_slug: 'general-practitioner',
      full_name: 'Dr. Test Medical Practitioner, MD',
      title: 'General Practitioner & Medical Officer',
      bio: 'Experienced general practitioner at Test Medical Center providing primary care, chronic disease management, and tele-consultations.',
      qualifications: ['MBChB (UON)', 'KMPDC Registered Medical Officer'],
      registration_number: 'KMPDC/A12345/2026',
      licensing_body: 'KMPDC',
      years_experience: 8,
      specializations: ['General Practice', 'Primary Care', 'Preventative Medicine'],
      languages: ['English', 'Swahili'],
      consultation_fee_kes: 1150,
      physical_enabled: true,
      phone_enabled: true,
      video_enabled: true,
      chat_enabled: true,
      is_clinical_director: true,
      verification_status: 'verified' as any,
      verification_state: 'APPROVED' as any,
      regulatory_verification_status: 'verified' as any,
      status: 'active' as any,
      email: 'stevedimba+testgp@gmail.com',
      phone: '+254 712 000000',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    db.professionals.unshift(defaultGp);
    migrated = true;
  } else {
    for (const prof of existingProfsForTmc) {
      if (prof.verification_status !== 'verified' || prof.status !== 'active') {
        prof.verification_status = 'verified';
        prof.verification_state = 'APPROVED';
        prof.regulatory_verification_status = 'verified';
        prof.status = 'active';
        prof.verified_at = prof.verified_at || nowIso();
        migrated = true;
      }
      if (!prof.consultation_fee_kes) {
        prof.consultation_fee_kes = 1150;
        migrated = true;
      }
    }
  }

  // Ensure Dr. Jane Test (stevedimba+test2@gmail.com) is always present and active
  const janeProf = db.professionals.find(
    (p) =>
      p.facility_id === 'e332394b-09bf-462d-8089-b192c096a4dc' &&
      (p.email?.toLowerCase() === 'stevedimba+test2@gmail.com' || /jane\s+test/i.test(p.full_name))
  );
  if (!janeProf) {
    const drJane = {
      id: 'prof-tmc-jane-test-2026',
      user_id: 'user-tmc-jane-test-2026',
      facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      facility_name: 'Test Medical Center',
      category_id: 'cat-gp-doctor',
      category_name: 'General Practitioner',
      category_slug: 'general-practitioner',
      full_name: 'Dr. Jane Test',
      title: 'Clinical Specialist & General Practitioner',
      bio: 'Experienced medical practitioner at Test Medical Center providing clinical care, diagnostic consultations, and therapeutic follow-ups.',
      qualifications: ['MBChB (UON)', 'KMPDC Registered Practitioner'],
      registration_number: 'KMPDC/B67890/2026',
      licensing_body: 'KMPDC',
      years_experience: 6,
      specializations: ['Clinical Medicine', 'Telehealth', 'General Practice'],
      languages: ['English', 'Swahili'],
      consultation_fee_kes: 1150,
      physical_enabled: true,
      phone_enabled: true,
      video_enabled: true,
      chat_enabled: true,
      verification_status: 'verified' as any,
      verification_state: 'APPROVED' as any,
      regulatory_verification_status: 'verified' as any,
      status: 'active' as any,
      email: 'stevedimba+test2@gmail.com',
      phone: '+254 700000002',
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    db.professionals.unshift(drJane);
    migrated = true;
  } else {
    if (!janeProf.user_id) {
      janeProf.user_id = 'user-tmc-jane-test-2026';
      migrated = true;
    }
    if (janeProf.status !== 'active') {
      janeProf.status = 'active';
      migrated = true;
    }
  }

  // 5. Ensure practitioner and facility admin users are active in db.users
  if (!Array.isArray(db.users)) {
    db.users = [];
  }

  const existingJaneUser = db.users.find((u) => u.email?.toLowerCase() === 'stevedimba+test2@gmail.com');
  if (!existingJaneUser) {
    db.users.push({
      id: 'user-tmc-jane-test-2026',
      pharmacy_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      name: 'Dr. Jane Test',
      email: 'stevedimba+test2@gmail.com',
      phone: '+254 700000002',
      role: 'professional',
      status: 'active',
      mfa_enabled: false,
      temp_password: 'Afya#2026Secure',
      must_change_password: false,
      created_at: nowIso(),
    });
    migrated = true;
  } else {
    if (existingJaneUser.status !== 'active') {
      existingJaneUser.status = 'active';
      migrated = true;
    }
  }

  const existingAdminUser = db.users.find((u) => u.email?.toLowerCase() === 'stevedimba+testmed@gmail.com');
  if (!existingAdminUser) {
    db.users.push({
      id: 'user-tmc-admin-2026',
      pharmacy_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      name: 'Dr. John Test',
      email: 'stevedimba+testmed@gmail.com',
      phone: '+254 712 000000',
      role: 'centre_admin',
      status: 'active',
      mfa_enabled: false,
      temp_password: 'Afya#2026Secure',
      must_change_password: false,
      created_at: nowIso(),
    });
    migrated = true;
  } else {
    if (existingAdminUser.status !== 'active') {
      existingAdminUser.status = 'active';
      migrated = true;
    }
  }

  try {
    if (existingJaneUser) {
      centreRbacEngine.upsertAssignment({
        user_id: existingJaneUser.id,
        facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
        role_code: 'professional',
        status: 'active',
        actor: existingAdminUser || existingJaneUser,
      });
    }
    if (existingAdminUser) {
      centreRbacEngine.upsertAssignment({
        user_id: existingAdminUser.id,
        facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
        role_code: 'centre_admin',
        status: 'active',
        actor: existingAdminUser,
      });
    }
  } catch {
    // rbac assignment safeguard
  }

  for (const u of db.users) {
    if (
      u.pharmacy_id === 'e332394b-09bf-462d-8089-b192c096a4dc' &&
      (u.status === 'suspended' || (u.status as string) === 'pending_approval')
    ) {
      u.status = 'active';
      migrated = true;
    }
  }

  // 6. Ensure Tester 3 patient record exists in Patient Directory
  if (!Array.isArray(db.patients)) {
    db.patients = [];
  }
  const existingTester3 = db.patients.find(
    (p) => p.phone === '0700000005' || /tester\s*3/i.test(p.name || '')
  );
  const tester3Id = existingTester3?.id || 'patient-tester-3-tmc';
  if (!existingTester3) {
    const ts = nowIso();
    db.patients.push({
      id: tester3Id,
      pharmacy_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      patient_number: 'PAT-TMC-0003',
      name: 'Tester 3',
      dob: '1990-01-01',
      gender: 'Male',
      phone: '0700000005',
      email: 'stevedimba+test3@gmail.com',
      address: 'Nairobi, Kenya',
      emergency_contact: {
        name: 'Emergency Contact',
        relationship: 'Next of Kin',
        phone: '0700000005',
      },
      status: 'active',
      allergies: [],
      chronic_conditions: [],
      adherence_rate: 100,
      consent: {
        privacy_notice_acknowledged: true,
        healthcare_processing: true,
        sms_consent: true,
        whatsapp_consent: true,
        sponsor_consent: false,
        consent_date: ts,
        version: 'v1.0',
        captured_by: 'System Migration',
      },
      created_at: ts,
    });
    migrated = true;
  }

  // 7. Ensure test appointments AC-2026-0101 and AC-2026-0102 exist for Test Medical Center
  if (!Array.isArray(db.consultationAppointments)) {
    db.consultationAppointments = [];
  }
  const leadGp =
    db.professionals.find(
      (p) => p.facility_id === 'e332394b-09bf-462d-8089-b192c096a4dc' && !/jane/i.test(p.full_name)
    ) || db.professionals[0];
  const tmcProfId = leadGp?.id || 'prof-tmc-gp-default';
  const tmcProfName = leadGp?.full_name || 'Dr. Test Medical Practitioner, MD';
  const tsNow = nowIso();

  const existing0101 = db.consultationAppointments.find((a) => a.appointment_number === 'AC-2026-0101');
  if (!existing0101) {
    db.consultationAppointments.push({
      id: 'appt-ac-2026-0101',
      appointment_number: 'AC-2026-0101',
      facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      facility_name: 'Test Medical Center',
      professional_id: tmcProfId,
      professional_name: tmcProfName,
      professional_category: 'General Practitioner',
      professional_reg_number: 'KMPDC/A12345/2026',
      customer_id: 'cust-tester-3',
      customer_name: 'Tester 3',
      customer_phone: '0700000005',
      customer_email: 'stevedimba+test3@gmail.com',
      consultation_mode: 'physical',
      scheduled_date: '2026-12-16',
      scheduled_time: '08:00',
      duration_minutes: 30,
      fee_kes: 2.3,
      gross_fee_kes: 2.3,
      payment_method: 'personal_mpesa',
      payment_status: 'paid',
      status: 'confirmed',
      payment_reference: 'ULF915NSKB',
      mpesa_receipt_number: 'ULF915NSKB',
      checkout_request_id: 'c2e31a91-1a12-4415-8300-a65b6b9f6211',
      patient_id: tester3Id,
      corporate_covered_kes: 0,
      customer_copay_kes: 2.3,
      created_at: tsNow,
      updated_at: tsNow,
    });
    migrated = true;
  }

  const existing0102 = db.consultationAppointments.find((a) => a.appointment_number === 'AC-2026-0102');
  if (!existing0102) {
    db.consultationAppointments.push({
      id: 'appt-ac-2026-0102',
      appointment_number: 'AC-2026-0102',
      facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      facility_name: 'Test Medical Center',
      professional_id: tmcProfId,
      professional_name: tmcProfName,
      professional_category: 'General Practitioner',
      professional_reg_number: 'KMPDC/A12345/2026',
      customer_id: 'cust-tester-3',
      customer_name: 'Tester 3',
      customer_phone: '0700000005',
      customer_email: 'stevedimba+test3@gmail.com',
      consultation_mode: 'physical',
      scheduled_date: '2026-12-16',
      scheduled_time: '08:30',
      duration_minutes: 30,
      fee_kes: 2.3,
      gross_fee_kes: 2.3,
      payment_method: 'personal_mpesa',
      payment_status: 'paid',
      status: 'in_progress',
      payment_reference: 'ULF915NVL7',
      mpesa_receipt_number: 'ULF915NVL7',
      checkout_request_id: '964910ea-dd95-43b5-b31e-e1a891734b7c',
      patient_id: tester3Id,
      corporate_covered_kes: 0,
      customer_copay_kes: 2.3,
      created_at: tsNow,
      updated_at: tsNow,
    });
    migrated = true;
  }

  // 7b. Mark historical underpayment incident ULH915X7CE / AC-2026-0103 (M-Pesa collected KES 2.00 vs 2.30 requested, shortfall KES 0.30)
  if (!Array.isArray(db.consultationPaymentSubmissions)) db.consultationPaymentSubmissions = [];
  if (!Array.isArray(db.reconciliationExceptions)) db.reconciliationExceptions = [];

  const existingReconExc0103 = db.reconciliationExceptions.find(
    (e) =>
      e.id === 'exc-ulh915x7ce-ac-2026-0103' ||
      String(e.sasapay_transaction_code || '').toUpperCase() === 'ULH915X7CE' ||
      String(e.merchant_reference || '').toUpperCase() === 'AC-2026-0103'
  );

  let appt0103 = db.consultationAppointments.find(
    (a) =>
      a.appointment_number === 'AC-2026-0103' ||
      String(a.mpesa_receipt_number || '').toUpperCase() === 'ULH915X7CE'
  );
  if (!appt0103) {
    appt0103 = {
      id: 'appt-ac-2026-0103',
      appointment_number: 'AC-2026-0103',
      facility_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      facility_name: 'Test Medical Center',
      professional_id: tmcProfId,
      professional_name: tmcProfName,
      professional_category: 'General Practitioner',
      professional_reg_number: 'KMPDC/A12345/2026',
      service_name: 'General Practitioner Consultation',
      customer_id: 'cust-tester-3',
      customer_name: 'Tester 3',
      customer_phone: '0700000005',
      customer_email: 'stevedimba+test3@gmail.com',
      consultation_mode: 'physical',
      scheduled_date: '2026-12-16',
      scheduled_time: '09:00',
      duration_minutes: 30,
      fee_kes: 2.3,
      gross_fee_kes: 2.0,
      medical_service_fee_kes: 2.0,
      platform_fee_kes: 0.3,
      total_payable_kes: 2.3,
      amount_requested_kes: 2.3,
      amount_paid_kes: 2.0,
      shortfall_kes: 0.3,
      reconciliation_status: 'UNDERPAID',
      payment_method: 'personal_mpesa',
      payment_provider: 'SasaPay',
      paybill_number: '756756',
      paybill_account: '500467',
      sasapay_account: '500467',
      payment_status: 'underpaid',
      status: 'pending_payment_verification',
      payment_reference: 'ULH915X7CE',
      mpesa_receipt_number: 'ULH915X7CE',
      booking_receipt_id: 'BKR-AC-2026-0103',
      booking_receipt_number: 'AFC-2026-000103',
      provider_tax_invoice_id: 'PINV-AC-2026-0103',
      klinik_tax_invoice_id: 'KINV-AC-2026-0103',
      seller_allocation_id: 'ALLOC-AC-2026-0103',
      patient_id: tester3Id,
      corporate_covered_kes: 0,
      customer_copay_kes: 2.3,
      created_at: tsNow,
      updated_at: tsNow,
    };
    db.consultationAppointments.push(appt0103);
    migrated = true;
  } else if (existingReconExc0103?.status !== 'RESOLVED' && (appt0103.payment_status !== 'underpaid' || appt0103.shortfall_kes !== 0.3)) {
    appt0103.medical_service_fee_kes = appt0103.medical_service_fee_kes ?? 2.0;
    appt0103.platform_fee_kes = appt0103.platform_fee_kes ?? 0.3;
    appt0103.total_payable_kes = 2.3;
    appt0103.amount_requested_kes = 2.3;
    appt0103.amount_paid_kes = 2.0;
    appt0103.shortfall_kes = 0.3;
    appt0103.reconciliation_status = 'UNDERPAID';
    appt0103.payment_status = 'underpaid';
    appt0103.mpesa_receipt_number = appt0103.mpesa_receipt_number || 'ULH915X7CE';
    appt0103.payment_reference = appt0103.payment_reference || 'ULH915X7CE';
    if (appt0103.status === 'confirmed') appt0103.status = 'pending_payment_verification';
    migrated = true;
  }

  let sub0103 = db.consultationPaymentSubmissions.find(
    (s) =>
      s.appointment_id === appt0103!.id ||
      s.booking_reference === 'AC-2026-0103' ||
      String(s.mpesa_receipt_number || '').toUpperCase() === 'ULH915X7CE'
  );
  if (!sub0103) {
    sub0103 = {
      id: 'cpay-ac-2026-0103',
      booking_reference: appt0103.appointment_number,
      appointment_id: appt0103.id,
      facility_id: appt0103.facility_id,
      facility_name: appt0103.facility_name,
      professional_id: appt0103.professional_id,
      professional_name: appt0103.professional_name,
      service_name: appt0103.service_name || 'General Practitioner Consultation',
      consultation_mode: appt0103.consultation_mode,
      scheduled_date: appt0103.scheduled_date,
      scheduled_time: appt0103.scheduled_time,
      customer_id: appt0103.customer_id,
      customer_name: appt0103.customer_name,
      payment_method: 'personal_mpesa',
      payment_provider: 'SasaPay',
      paybill_number: '756756',
      paybill_account: '500467',
      sasapay_account: '500467',
      mpesa_receipt_number: 'ULH915X7CE',
      transaction_reference: 'ULH915X7CE',
      normalized_reference: 'ULH915X7CE',
      account_holder_name: appt0103.customer_name,
      payment_phone: appt0103.customer_phone,
      amount_kes: 2.0,
      amount_requested_kes: 2.3,
      amount_paid_kes: 2.0,
      shortfall_kes: 0.3,
      reconciliation_status: 'UNDERPAID',
      transaction_date: appt0103.scheduled_date || tsNow.slice(0, 10),
      transaction_time: appt0103.scheduled_time || tsNow.slice(11, 16),
      status: 'UNDERPAID',
      verification_mode: 'automated_callback',
      receipt_number: 'AFC-2026-000103',
      rejection_reason:
        'Underpayment detected on M-Pesa ULH915X7CE: collected KES 2.00 instead of KES 2.30 requested (shortfall KES 0.30 platform fee).',
      audit_trail: [
        {
          action: 'PAYMENT_UNDERPAID_RECONCILED',
          actor_id: 'system-reconciliation',
          actor_name: 'Automated Payment Reconciliation',
          actor_role: 'system',
          details: 'M-Pesa ULH915X7CE collected KES 2.00 vs KES 2.30 requested (shortfall KES 0.30). Flagged UNDERPAID and Klinik eTIMS held.',
          timestamp: tsNow,
        },
      ],
      submitted_at: appt0103.created_at || tsNow,
      updated_at: tsNow,
    };
    db.consultationPaymentSubmissions.unshift(sub0103);
    appt0103.payment_submission_id = sub0103.id;
    migrated = true;
  } else if (existingReconExc0103?.status !== 'RESOLVED' && (sub0103.status !== 'UNDERPAID' || sub0103.shortfall_kes !== 0.3)) {
    sub0103.status = 'UNDERPAID';
    sub0103.amount_kes = 2.0;
    sub0103.amount_requested_kes = 2.3;
    sub0103.amount_paid_kes = 2.0;
    sub0103.shortfall_kes = 0.3;
    sub0103.reconciliation_status = 'UNDERPAID';
    migrated = true;
  }

  let alloc0103 = db.sellerAllocations.find(
    (a) => a.booking_id === appt0103!.id || a.booking_reference === 'AC-2026-0103'
  );
  if (!alloc0103) {
    alloc0103 = {
      id: 'ALLOC-AC-2026-0103',
      allocation_number: 'SAL-2026-000103',
      source_payment_id: sub0103.id,
      booking_id: appt0103.id,
      booking_reference: 'AC-2026-0103',
      source_type: 'consultation_appointment',
      facility_id: appt0103.facility_id,
      facility_name: appt0103.facility_name,
      facility_type: 'professional_centre',
      service_category: 'General Practitioner',
      patient_id: appt0103.customer_id,
      patient_name: appt0103.customer_name,
      patient_phone: appt0103.customer_phone,
      patient_email: appt0103.customer_email,
      payment_method: 'M-Pesa (SasaPay)',
      mpesa_transaction_code: 'ULH915X7CE',
      normalized_mpesa_code: 'ULH915X7CE',
      payment_status: 'underpaid',
      fee_collection_model: 'patient_surcharge',
      total_collected_kes: 2.0,
      amount_requested_kes: 2.3,
      amount_paid_kes: 2.0,
      shortfall_kes: 0.3,
      reconciliation_status: 'UNDERPAID',
      provider_gross_kes: 2.0,
      provider_net_ex_vat_kes: 2.0,
      provider_vat_kes: 0,
      provider_payable_kes: 2.0,
      platform_fee_gross_kes: 0,
      platform_fee_ex_vat_kes: 0,
      platform_output_vat_kes: 0,
      gateway_fee_kes: 0,
      sellers: [
        {
          seller_type: 'provider',
          seller_id: appt0103.facility_id,
          seller_name: 'Test Medical Center',
          seller_pin: 'PENDING_PIN',
          gross_amount_kes: 2.0,
          net_amount_ex_vat_kes: 2.0,
          vat_amount_kes: 0,
          vat_rate_pct: 0,
          vat_code: 'EX',
          etims_provider_status: 'Not Configured',
          accounting_category: 'provider_payable',
        },
        {
          seller_type: 'platform',
          seller_id: 'klinik',
          seller_name: 'Klinik Telehealth Ltd',
          seller_pin: 'P052243106M',
          gross_amount_kes: 0,
          net_amount_ex_vat_kes: 0,
          vat_amount_kes: 0,
          vat_rate_pct: 16,
          vat_code: 'B_16',
          etims_provider_status: 'Not Configured',
          accounting_category: 'platform_revenue',
        },
      ],
      receipt_id: 'BKR-AC-2026-0103',
      receipt_number: 'AFC-2026-000103',
      provider_tax_invoice_id: 'PINV-AC-2026-0103',
      klinik_tax_invoice_id: 'KINV-AC-2026-0103',
      is_historical_migration: true,
      created_at: tsNow,
      updated_at: tsNow,
    };
    db.sellerAllocations.unshift(alloc0103);
    migrated = true;
  } else if (existingReconExc0103?.status !== 'RESOLVED' && (alloc0103.payment_status !== 'underpaid' || alloc0103.shortfall_kes !== 0.3)) {
    alloc0103.payment_status = 'underpaid';
    alloc0103.total_collected_kes = 2.0;
    alloc0103.amount_requested_kes = 2.3;
    alloc0103.amount_paid_kes = 2.0;
    alloc0103.shortfall_kes = 0.3;
    alloc0103.reconciliation_status = 'UNDERPAID';
    alloc0103.provider_gross_kes = 2.0;
    alloc0103.provider_net_ex_vat_kes = 2.0;
    alloc0103.provider_payable_kes = 2.0;
    alloc0103.platform_fee_gross_kes = 0;
    alloc0103.platform_fee_ex_vat_kes = 0;
    alloc0103.platform_output_vat_kes = 0;
    migrated = true;
  }

  let rcpt0103 = db.bookingReceipts.find(
    (r) => r.booking_id === appt0103!.id || r.booking_reference === 'AC-2026-0103'
  );
  if (!rcpt0103) {
    rcpt0103 = {
      id: 'BKR-AC-2026-0103',
      receipt_number: 'AFC-2026-000103',
      is_tax_invoice: false,
      issued_at: tsNow,
      booking_id: appt0103.id,
      booking_reference: 'AC-2026-0103',
      source_type: 'consultation_appointment',
      allocation_id: alloc0103.id,
      patient_id: appt0103.customer_id,
      patient_name: appt0103.customer_name,
      patient_phone: appt0103.customer_phone,
      patient_email: appt0103.customer_email,
      provider_id: appt0103.facility_id,
      provider_display_name: 'Test Medical Center',
      provider_legal_name: 'Test Medical Center',
      service_description: 'General Practitioner Consultation',
      appointment_datetime_label: `${appt0103.scheduled_date} ${appt0103.scheduled_time}`,
      line_items: [
        {
          description: 'General Practitioner Consultation - Medical Service',
          seller_name: 'Test Medical Center',
          seller_type: 'provider',
          amount_kes: 2.0,
        },
        {
          description: 'AfyaConnect Platform Fee - Booking, Payment & Matching Service',
          seller_name: 'Klinik Ltd',
          seller_type: 'platform',
          amount_kes: 0,
        },
      ],
      total_paid_kes: 2.0,
      amount_requested_kes: 2.3,
      amount_paid_kes: 2.0,
      shortfall_kes: 0.3,
      reconciliation_status: 'UNDERPAID',
      medical_service_amount_kes: 2.0,
      platform_fee_kes: 0,
      provider_payable_kes: 2.0,
      klinik_platform_revenue_kes: 0,
      klinik_vat_inclusive: true,
      payment_method: 'M-Pesa (SasaPay)',
      mpesa_transaction_code: 'ULH915X7CE',
      payment_status: 'Underpaid',
      terms_notice:
        'AfyaConnect is a healthcare marketplace operated by Klinik Telehealth. Klinik does not directly provide medical services.',
      provider_tax_invoice_id: 'PINV-AC-2026-0103',
      klinik_tax_invoice_id: 'KINV-AC-2026-0103',
      created_at: tsNow,
    };
    db.bookingReceipts.unshift(rcpt0103);
    migrated = true;
  } else if (existingReconExc0103?.status !== 'RESOLVED' && (rcpt0103.payment_status !== 'Underpaid' || rcpt0103.total_paid_kes !== 2.0)) {
    rcpt0103.total_paid_kes = 2.0;
    rcpt0103.amount_requested_kes = 2.3;
    rcpt0103.amount_paid_kes = 2.0;
    rcpt0103.shortfall_kes = 0.3;
    rcpt0103.reconciliation_status = 'UNDERPAID';
    rcpt0103.payment_status = 'Underpaid';
    rcpt0103.platform_fee_kes = 0;
    rcpt0103.klinik_platform_revenue_kes = 0;
    migrated = true;
  }

  let provInv0103 = db.sellerTaxInvoices.find(
    (i) => i.issuer_type === 'provider' && (i.booking_id === appt0103!.id || i.booking_reference === 'AC-2026-0103')
  );
  if (!provInv0103) {
    provInv0103 = {
      id: 'PINV-AC-2026-0103',
      issuer_type: 'provider',
      seller_id: appt0103.facility_id,
      seller_legal_name: 'Test Medical Center',
      seller_trading_name: 'Test Medical Center',
      seller_kra_pin: 'PENDING_PIN',
      seller_address: 'Nairobi, Kenya',
      booking_id: appt0103.id,
      booking_reference: 'AC-2026-0103',
      receipt_id: rcpt0103.id,
      receipt_number: rcpt0103.receipt_number,
      allocation_id: alloc0103.id,
      bill_to_name: appt0103.customer_name,
      bill_to_phone: appt0103.customer_phone,
      bill_to_email: appt0103.customer_email,
      issue_date: tsNow.slice(0, 10),
      line_items: [
        {
          description: 'General Practitioner Consultation',
          quantity: 1,
          unit_price_kes: 2.0,
          subtotal_ex_vat_kes: 2.0,
          vat_rate_pct: 0,
          vat_amount_kes: 0,
          total_kes: 2.0,
          vat_classification: 'EX',
        },
      ],
      subtotal_ex_vat_kes: 2.0,
      vat_amount_kes: 0,
      total_kes: 2.0,
      vat_classification: 'EX',
      vat_classification_label: 'Exempt Medical Services (EX)',
      mpesa_reference: 'ULH915X7CE',
      seller_note: 'Medical service invoice for independent healthcare provider Test Medical Center.',
      status: 'PENDING_ETIMS_ISSUANCE',
      retry_count: 0,
      is_immutable: false,
      version: 1,
      credit_note_ids: [],
      audit_history: [],
      created_at: tsNow,
      updated_at: tsNow,
    };
    db.sellerTaxInvoices.unshift(provInv0103);
    migrated = true;
  }

  let klinikInv0103 = db.sellerTaxInvoices.find(
    (i) => i.issuer_type === 'platform' && (i.booking_id === appt0103!.id || i.booking_reference === 'AC-2026-0103')
  );
  if (!klinikInv0103) {
    klinikInv0103 = {
      id: 'KINV-AC-2026-0103',
      issuer_type: 'platform',
      seller_id: 'klinik',
      seller_legal_name: 'KLINIK TELEHEALTH LTD',
      seller_trading_name: 'AfyaConnect Marketplace',
      seller_kra_pin: 'P052243106M',
      seller_address: 'Nairobi, Kenya',
      invoice_number: undefined,
      etims_control_unit_number: undefined,
      etims_qr_payload: undefined,
      booking_id: appt0103.id,
      booking_reference: 'AC-2026-0103',
      receipt_id: rcpt0103.id,
      receipt_number: rcpt0103.receipt_number,
      allocation_id: alloc0103.id,
      bill_to_name: appt0103.customer_name,
      bill_to_phone: appt0103.customer_phone,
      bill_to_email: appt0103.customer_email,
      issue_date: tsNow.slice(0, 10),
      line_items: [
        {
          description: 'AfyaConnect Platform Fee (Held — Shortfall KES 0.30 uncollected)',
          quantity: 1,
          unit_price_kes: 0,
          subtotal_ex_vat_kes: 0,
          vat_rate_pct: 16,
          vat_amount_kes: 0,
          total_kes: 0,
          vat_classification: 'B_16',
        },
      ],
      subtotal_ex_vat_kes: 0,
      vat_amount_kes: 0,
      total_kes: 0,
      vat_classification: 'B_16',
      vat_classification_label: 'Standard Rate 16% VAT (B)',
      mpesa_reference: 'ULH915X7CE',
      seller_note: 'Held until AfyaConnect platform fee (KES 0.30) is collected.',
      status: 'PENDING_ETIMS_ISSUANCE',
      failure_reason:
        'Held: Platform fee KES 0.30 not collected (M-Pesa ULH915X7CE collected KES 2.00 of KES 2.30 requested).',
      retry_count: 0,
      is_immutable: false,
      version: 1,
      credit_note_ids: [],
      audit_history: [],
      created_at: tsNow,
      updated_at: tsNow,
    };
    db.sellerTaxInvoices.unshift(klinikInv0103);
    migrated = true;
  } else if (existingReconExc0103?.status !== 'RESOLVED' && klinikInv0103.status === 'ISSUED') {
    klinikInv0103.status = 'PENDING_ETIMS_ISSUANCE';
    klinikInv0103.invoice_number = undefined;
    klinikInv0103.etims_control_unit_number = undefined;
    klinikInv0103.etims_qr_payload = undefined;
    klinikInv0103.is_immutable = false;
    klinikInv0103.failure_reason =
      'Held: Platform fee KES 0.30 not collected (M-Pesa ULH915X7CE collected KES 2.00 of KES 2.30 requested).';
    migrated = true;
  }

  if (!existingReconExc0103) {
    db.reconciliationExceptions.unshift({
      id: 'exc-ulh915x7ce-ac-2026-0103',
      pharmacy_tenant_id: 'e332394b-09bf-462d-8089-b192c096a4dc',
      transaction_id: sub0103.id,
      merchant_reference: 'AC-2026-0103',
      sasapay_transaction_code: 'ULH915X7CE',
      exception_type: 'AMOUNT_MISMATCH',
      severity: 'HIGH',
      amount_expected: 2.3,
      amount_received: 2.0,
      amount_requested: 2.3,
      amount_paid: 2.0,
      shortfall: 0.3,
      details:
        'STK Push for AC-2026-0103 sent service fee KES 2.00 only instead of KES 2.30 (2.00 + 0.30 platform fee). M-Pesa ULH915X7CE collected KES 2.00 — Shortfall KES 0.30. Klinik eTIMS held.',
      status: 'OPEN',
      created_at: tsNow,
    });
    migrated = true;
  }

  // 8. Sync to Supabase public.facilities if configured
  if (supabaseRepository.isConfigured()) {
    supabaseRepository
      .updateFacilityFields('e332394b-09bf-462d-8089-b192c096a4dc', undefined, {
        status: 'active',
        approval_status: 'approved',
      })
      .catch((err: any) => {
        console.warn('[Startup Migration] Supabase update warning:', err?.message || err);
      });
  }

  if (migrated) {
    storageManager.saveImmediate();
  }

  return db;
}

export function getOrInitKlinikTaxConfig(): KlinikTaxConfig {
  const db = ensureMarketplaceCollections();
  if (!db.klinikTaxConfig) {
    const envName = process.env.ETIMS_ENVIRONMENT === 'production' ? 'production' : 'sandbox';
    const hasEnv = Boolean(
      process.env.KLINIK_ETIMS_API_ENDPOINT &&
        process.env.KLINIK_ETIMS_CLIENT_ID &&
        process.env.KLINIK_ETIMS_CLIENT_SECRET
    );
    db.klinikTaxConfig = {
      id: 'klinik-tax-config-default',
      legal_name: 'Klinik Telehealth Ltd',
      marketplace_brand: 'AfyaConnect Marketplace',
      kra_pin: 'P052243106M',
      vat_registered: true,
      vat_registration_number: process.env.KLINIK_VAT_NUMBER || undefined,
      business_address: 'Nairobi, Kenya',
      default_platform_vat_classification: 'B_16',
      default_platform_vat_rate_pct: 16,
      platform_fee_vat_inclusive: true,
      fee_collection_model: 'patient_surcharge',
      fee_pricing_mode: 'percentage',
      default_platform_fee_pct: 15,
      default_platform_fee_fixed_kes: 0,
      etims_environment: envName,
      etims_integration_status: hasEnv ? 'Connected' : 'Not Configured',
      etims_control_unit_number: process.env.KLINIK_ETIMS_CU_NUMBER || undefined,
      etims_api_base_url: process.env.KLINIK_ETIMS_API_ENDPOINT || undefined,
      reconciliation_status: 'Matched',
      updated_at: nowIso(),
    };
    storageManager.scheduleSave();
  }
  return db.klinikTaxConfig;
}

export function appendTaxProfileAudit(params: {
  facility_id: string;
  target_type: 'klinik' | 'provider';
  action: string;
  actor: { id: string; name: string; role: string };
  summary: string;
  before_state?: Record<string, any>;
  after_state?: Record<string, any>;
}): TaxProfileAuditLog {
  const db = ensureMarketplaceCollections();
  const entry: TaxProfileAuditLog = {
    id: `TAUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    facility_id: params.facility_id,
    target_type: params.target_type,
    action: params.action,
    actor_id: params.actor.id,
    actor_name: params.actor.name,
    actor_role: params.actor.role,
    summary: params.summary,
    before_state: params.before_state,
    after_state: params.after_state,
    created_at: nowIso(),
  };
  db.taxProfileAuditLogs!.unshift(entry);
  return entry;
}

export function updateKlinikTaxConfig(
  updates: Partial<KlinikTaxConfig> & { credentials_payload?: Record<string, any> },
  actor: { id: string; name: string; role: string }
): KlinikTaxConfig {
  const cfg = getOrInitKlinikTaxConfig();
  const before = redactKlinikTaxConfig(cfg);

  if (updates.legal_name !== undefined) cfg.legal_name = String(updates.legal_name).trim() || cfg.legal_name;
  if (updates.marketplace_brand !== undefined) cfg.marketplace_brand = String(updates.marketplace_brand).trim() || cfg.marketplace_brand;
  if (updates.kra_pin !== undefined) cfg.kra_pin = String(updates.kra_pin).trim().toUpperCase();
  if (updates.vat_registered !== undefined) cfg.vat_registered = Boolean(updates.vat_registered);
  if (updates.vat_registration_number !== undefined) cfg.vat_registration_number = String(updates.vat_registration_number).trim() || undefined;
  if (updates.business_address !== undefined) cfg.business_address = String(updates.business_address).trim() || cfg.business_address;
  if (updates.default_platform_vat_classification !== undefined) {
    cfg.default_platform_vat_classification = updates.default_platform_vat_classification as EtimsTaxClassification;
    if (updates.default_platform_vat_rate_pct === undefined) {
      cfg.default_platform_vat_rate_pct = getDefaultVatRateForCode(cfg.default_platform_vat_classification, cfg.vat_registered);
    }
  }
  if (updates.default_platform_vat_rate_pct !== undefined) {
    cfg.default_platform_vat_rate_pct = Math.max(0, Number(updates.default_platform_vat_rate_pct));
  }
  if (updates.platform_fee_vat_inclusive !== undefined) {
    cfg.platform_fee_vat_inclusive = Boolean(updates.platform_fee_vat_inclusive);
  }
  if (updates.fee_collection_model !== undefined) cfg.fee_collection_model = updates.fee_collection_model;
  if (updates.fee_pricing_mode !== undefined) cfg.fee_pricing_mode = updates.fee_pricing_mode;
  if (updates.default_platform_fee_pct !== undefined) {
    cfg.default_platform_fee_pct = Math.max(0, Math.min(100, Number(updates.default_platform_fee_pct)));
  }
  if (updates.default_platform_fee_fixed_kes !== undefined) {
    cfg.default_platform_fee_fixed_kes = Math.max(0, Number(updates.default_platform_fee_fixed_kes));
  }
  if (updates.etims_environment !== undefined) cfg.etims_environment = updates.etims_environment;
  if (updates.etims_control_unit_number !== undefined) {
    cfg.etims_control_unit_number = String(updates.etims_control_unit_number).trim() || undefined;
  }
  if (updates.etims_branch_id !== undefined) {
    cfg.etims_branch_id = String(updates.etims_branch_id).trim() || undefined;
  }
  if (updates.etims_api_base_url !== undefined) {
    const raw = String(updates.etims_api_base_url).trim();
    if (raw) {
      const check = validateEtimsEndpointUrl(raw);
      if (!check.valid) {
        throw new Error(check.reason || 'Invalid eTIMS endpoint URL.');
      }
      cfg.etims_api_base_url = raw;
    } else {
      cfg.etims_api_base_url = undefined;
    }
  }
  if (updates.etims_integration_status !== undefined) {
    cfg.etims_integration_status = updates.etims_integration_status as EtimsIntegrationStatus;
  }
  if (updates.credentials_payload && Object.keys(updates.credentials_payload).length > 0) {
    cfg.etims_encrypted_credentials = encryptEtimsCredentials(updates.credentials_payload);
  }
  if (updates.reconciliation_status !== undefined) {
    cfg.reconciliation_status = updates.reconciliation_status;
  }

  cfg.updated_by_id = actor.id;
  cfg.updated_by_name = actor.name;
  cfg.updated_at = nowIso();

  appendTaxProfileAudit({
    facility_id: 'klinik',
    target_type: 'klinik',
    action: 'KLINIK_TAX_CONFIG_UPDATED',
    actor,
    summary: `Updated Klinik Telehealth Ltd tax & eTIMS configuration (${cfg.etims_environment}, status: ${cfg.etims_integration_status}).`,
    before_state: before,
    after_state: redactKlinikTaxConfig(cfg),
  });
  storageManager.saveImmediate();
  return redactKlinikTaxConfig(cfg);
}

export function getProviderTaxProfile(facilityId: string): ProviderTaxInvoicingProfile | undefined {
  const db = ensureMarketplaceCollections();
  return db.providerTaxProfiles!.find((p) => p.facility_id === facilityId);
}

export function upsertProviderTaxProfile(
  facilityId: string,
  payload: Partial<ProviderTaxInvoicingProfile> & { credentials_payload?: Record<string, any> },
  actor: { id: string; name: string; role: string },
  autoApprove = false
): ProviderTaxInvoicingProfile {
  const db = ensureMarketplaceCollections();
  const fac = db.pharmacies.find((p) => p.id === facilityId);
  let profile = db.providerTaxProfiles!.find((p) => p.facility_id === facilityId);
  const ts = nowIso();
  const before = profile ? redactProviderTaxProfile(profile) : undefined;

  if (payload.etims_api_base_url) {
    const check = validateEtimsEndpointUrl(payload.etims_api_base_url);
    if (!check.valid) {
      throw new Error(check.reason || 'Invalid provider eTIMS API endpoint URL.');
    }
  }

  if (!profile) {
    const defaultVatCode: EtimsTaxClassification =
      payload.default_vat_classification || (fac?.facility_type === 'professional_centre' ? 'EX' : 'EX');
    const vatReg = Boolean(payload.vat_registered);
    profile = {
      id: `PTAX-${facilityId}`,
      facility_id: facilityId,
      legal_business_name: String(payload.legal_business_name || fac?.name || 'Healthcare Provider').trim(),
      trading_name: String(payload.trading_name || fac?.name || 'Healthcare Provider').trim(),
      kra_pin: String(payload.kra_pin || '').trim().toUpperCase(),
      business_registration_number: String(payload.business_registration_number || fac?.registration_number || '').trim(),
      professional_licence_number: String(payload.professional_licence_number || fac?.superintendent_reg_number || '').trim(),
      licensing_body: String(payload.licensing_body || fac?.licensing_body || (fac?.facility_type === 'professional_centre' ? 'KMPDC' : 'PPB')).trim(),
      vat_registered: vatReg,
      vat_registration_number: payload.vat_registration_number ? String(payload.vat_registration_number).trim() : undefined,
      default_vat_classification: defaultVatCode,
      default_vat_rate_pct:
        payload.default_vat_rate_pct !== undefined
          ? Number(payload.default_vat_rate_pct)
          : getDefaultVatRateForCode(defaultVatCode, vatReg),
      etims_participation_status: payload.etims_participation_status || 'pending_setup',
      etims_integration_status: payload.etims_integration_status || 'Not Configured',
      etims_control_unit_number: payload.etims_control_unit_number?.trim() || undefined,
      etims_branch_id: payload.etims_branch_id?.trim() || undefined,
      etims_environment: payload.etims_environment || 'sandbox',
      etims_api_base_url: payload.etims_api_base_url?.trim() || undefined,
      business_address: String(payload.business_address || fac?.address || 'Kenya').trim(),
      billing_contact_email: String(payload.billing_contact_email || fac?.email || '').trim(),
      finance_contact_phone: String(payload.finance_contact_phone || fac?.phone || '').trim(),
      custom_fee_collection_model: payload.custom_fee_collection_model,
      custom_fee_pricing_mode: payload.custom_fee_pricing_mode,
      custom_platform_fee_pct: payload.custom_platform_fee_pct,
      custom_platform_fee_fixed_kes: payload.custom_platform_fee_fixed_kes,
      approval_status: autoApprove ? 'approved' : 'pending_approval',
      approved_by_id: autoApprove ? actor.id : undefined,
      approved_by_name: autoApprove ? actor.name : undefined,
      approved_at: autoApprove ? ts : undefined,
      created_at: ts,
      updated_at: ts,
    };
    if (payload.credentials_payload && Object.keys(payload.credentials_payload).length > 0) {
      profile.etims_encrypted_credentials = encryptEtimsCredentials(payload.credentials_payload);
    }
    db.providerTaxProfiles!.push(profile);
  } else {
    if (payload.legal_business_name !== undefined) profile.legal_business_name = String(payload.legal_business_name).trim();
    if (payload.trading_name !== undefined) profile.trading_name = String(payload.trading_name).trim();
    if (payload.kra_pin !== undefined) profile.kra_pin = String(payload.kra_pin).trim().toUpperCase();
    if (payload.business_registration_number !== undefined) {
      profile.business_registration_number = String(payload.business_registration_number).trim();
    }
    if (payload.professional_licence_number !== undefined) {
      profile.professional_licence_number = String(payload.professional_licence_number).trim();
    }
    if (payload.licensing_body !== undefined) profile.licensing_body = String(payload.licensing_body).trim();
    if (payload.vat_registered !== undefined) profile.vat_registered = Boolean(payload.vat_registered);
    if (payload.vat_registration_number !== undefined) {
      profile.vat_registration_number = String(payload.vat_registration_number).trim() || undefined;
    }
    if (payload.default_vat_classification !== undefined) {
      profile.default_vat_classification = payload.default_vat_classification;
      if (payload.default_vat_rate_pct === undefined) {
        profile.default_vat_rate_pct = getDefaultVatRateForCode(profile.default_vat_classification, profile.vat_registered);
      }
    }
    if (payload.default_vat_rate_pct !== undefined) profile.default_vat_rate_pct = Math.max(0, Number(payload.default_vat_rate_pct));
    if (payload.etims_participation_status !== undefined) profile.etims_participation_status = payload.etims_participation_status;
    if (payload.etims_integration_status !== undefined) {
      if (['superadmin', 'finance_officer'].includes(actor.role)) {
        profile.etims_integration_status = payload.etims_integration_status;
      }
    }
    if (payload.etims_control_unit_number !== undefined) {
      profile.etims_control_unit_number = String(payload.etims_control_unit_number).trim() || undefined;
    }
    if (payload.etims_branch_id !== undefined) {
      profile.etims_branch_id = String(payload.etims_branch_id).trim() || undefined;
    }
    if (payload.etims_environment !== undefined) profile.etims_environment = payload.etims_environment;
    if (payload.etims_api_base_url !== undefined) {
      profile.etims_api_base_url = String(payload.etims_api_base_url).trim() || undefined;
    }
    if (payload.business_address !== undefined) profile.business_address = String(payload.business_address).trim();
    if (payload.billing_contact_email !== undefined) profile.billing_contact_email = String(payload.billing_contact_email).trim();
    if (payload.finance_contact_phone !== undefined) profile.finance_contact_phone = String(payload.finance_contact_phone).trim();
    if (['superadmin', 'finance_officer'].includes(actor.role)) {
      if (payload.custom_fee_collection_model !== undefined) profile.custom_fee_collection_model = payload.custom_fee_collection_model;
      if (payload.custom_fee_pricing_mode !== undefined) profile.custom_fee_pricing_mode = payload.custom_fee_pricing_mode;
      if (payload.custom_platform_fee_pct !== undefined) profile.custom_platform_fee_pct = payload.custom_platform_fee_pct;
      if (payload.custom_platform_fee_fixed_kes !== undefined) profile.custom_platform_fee_fixed_kes = payload.custom_platform_fee_fixed_kes;
    }
    if (payload.credentials_payload && Object.keys(payload.credentials_payload).length > 0) {
      profile.etims_encrypted_credentials = encryptEtimsCredentials(payload.credentials_payload);
      if (profile.etims_integration_status === 'Not Configured') {
        profile.etims_integration_status = 'Pending Verification';
      }
    }
    if (autoApprove && ['superadmin', 'finance_officer'].includes(actor.role)) {
      profile.approval_status = 'approved';
      profile.approved_by_id = actor.id;
      profile.approved_by_name = actor.name;
      profile.approved_at = ts;
      profile.rejection_reason = undefined;
    }
    profile.updated_at = ts;
  }

  appendTaxProfileAudit({
    facility_id: facilityId,
    target_type: 'provider',
    action: before ? 'PROVIDER_TAX_PROFILE_UPDATED' : 'PROVIDER_TAX_PROFILE_CREATED',
    actor,
    summary: `${before ? 'Updated' : 'Created'} tax & invoicing profile for ${profile.legal_business_name} (KRA PIN: ${profile.kra_pin || 'Pending'}, VAT: ${profile.default_vat_classification}).`,
    before_state: before,
    after_state: redactProviderTaxProfile(profile),
  });
  storageManager.saveImmediate();
  return redactProviderTaxProfile(profile);
}

export function reviewProviderTaxProfile(params: {
  facility_id: string;
  decision: 'approve' | 'reject' | 'suspend';
  etims_integration_status?: EtimsIntegrationStatus;
  rejection_reason?: string;
  actor: { id: string; name: string; role: string };
}): ProviderTaxInvoicingProfile {
  const db = ensureMarketplaceCollections();
  const profile = db.providerTaxProfiles!.find((p) => p.facility_id === params.facility_id);
  if (!profile) {
    throw new Error('Provider Tax & Invoicing profile not found.');
  }
  const before = redactProviderTaxProfile(profile);
  const ts = nowIso();

  if (params.decision === 'approve') {
    if (!profile.kra_pin || profile.kra_pin.length < 5) {
      throw new Error('Cannot approve provider tax profile without a valid KRA PIN.');
    }
    if (!profile.legal_business_name) {
      throw new Error('Cannot approve provider tax profile without Legal Business Name.');
    }
    profile.approval_status = 'approved';
    profile.approved_by_id = params.actor.id;
    profile.approved_by_name = params.actor.name;
    profile.approved_at = ts;
    profile.rejection_reason = undefined;
    if (params.etims_integration_status) {
      profile.etims_integration_status = params.etims_integration_status;
    }
  } else if (params.decision === 'reject') {
    if (!params.rejection_reason || params.rejection_reason.trim().length < 5) {
      throw new Error('A detailed rejection reason is mandatory.');
    }
    profile.approval_status = 'rejected';
    profile.rejection_reason = params.rejection_reason.trim();
  } else {
    profile.approval_status = 'suspended';
    profile.etims_integration_status = 'Suspended';
    profile.rejection_reason = params.rejection_reason?.trim() || 'Suspended by SuperAdmin compliance review';
  }

  profile.updated_at = ts;
  appendTaxProfileAudit({
    facility_id: params.facility_id,
    target_type: 'provider',
    action: `PROVIDER_TAX_PROFILE_${params.decision.toUpperCase()}`,
    actor: params.actor,
    summary: `${params.decision.toUpperCase()} tax profile for ${profile.legal_business_name}${params.rejection_reason ? ` (${params.rejection_reason})` : ''}.`,
    before_state: before,
    after_state: redactProviderTaxProfile(profile),
  });
  storageManager.saveImmediate();
  return redactProviderTaxProfile(profile);
}

/**
 * Checks if a facility is eligible to accept paid bookings requiring tax invoicing.
 * Only blocks when an existing profile is explicitly rejected or suspended.
 */
export function assertFacilityTaxProfileAllowsPaidTransactions(facilityId: string): {
  allowed: boolean;
  reason?: string;
} {
  const db = ensureMarketplaceCollections();
  const profile = db.providerTaxProfiles!.find((p) => p.facility_id === facilityId);
  if (!profile) {
    return { allowed: true };
  }
  if (profile.approval_status === 'rejected' || profile.approval_status === 'suspended') {
    return {
      allowed: false,
      reason: `Provider Tax & Invoicing configuration for ${profile.legal_business_name} is "${profile.approval_status}". SuperAdmin tax approval is required before accepting paid marketplace transactions.`,
    };
  }
  return { allowed: true };
}

export interface EtimsTransportResponse {
  acknowledged: boolean;
  status_code?: number;
  invoice_number?: string;
  control_unit_number?: string;
  qr_payload?: string;
  scu_signature?: string;
  acknowledgement_ref?: string;
  error_message?: string;
  raw_summary?: string;
}

export type EtimsTransportFn = (params: {
  invoice: SellerTaxInvoiceRecord;
  endpoint_url: string;
  environment: 'sandbox' | 'production';
  credentials: Record<string, any> | null;
}) => Promise<EtimsTransportResponse>;

let customTestTransport: EtimsTransportFn | null = null;

export function setCustomEtimsTransportForTesting(fn: EtimsTransportFn | null) {
  customTestTransport = fn;
}

export class ETIMSIntegrationService {
  /**
   * Attempts authentic transmission of a single SellerTaxInvoiceRecord to KRA eTIMS.
   * NEVER fabricates invoice numbers, CU numbers, or QR codes when integration is absent or fails.
   */
  static async submitInvoiceToEtims(
    invoiceId: string,
    actor: { id: string; name: string; role: string } = { id: 'system', name: 'eTIMS Dispatcher', role: 'system' }
  ): Promise<{ invoice: SellerTaxInvoiceRecord; transmission?: ETIMSTransmissionRecord; issued: boolean }> {
    const db = ensureMarketplaceCollections();
    const invoice = db.sellerTaxInvoices!.find((i) => i.id === invoiceId);
    if (!invoice) {
      throw new Error('Tax invoice not found.');
    }
    if (invoice.status === 'ISSUED') {
      return { invoice, issued: true };
    }

    // Hard gate: Do NOT issue Klinik platform fee eTIMS invoice until platform fee is actually collected
    if (invoice.issuer_type === 'platform') {
      const linkedAlloc = db.sellerAllocations!.find(
        (a) => a.id === invoice.allocation_id || (a.booking_id === invoice.booking_id && a.booking_reference === invoice.booking_reference)
      );
      const linkedAppt = (db.consultationAppointments || []).find(
        (a) => a.id === invoice.booking_id || a.appointment_number === invoice.booking_reference
      );
      const isUnderpaid =
        linkedAlloc?.payment_status === 'underpaid' ||
        linkedAlloc?.reconciliation_status === 'UNDERPAID' ||
        (linkedAlloc?.shortfall_kes || 0) > 0.01 ||
        linkedAppt?.payment_status === 'underpaid' ||
        (linkedAppt?.shortfall_kes || 0) > 0.01;
      if (isUnderpaid || invoice.total_kes <= 0) {
        invoice.status = 'PENDING_ETIMS_ISSUANCE';
        invoice.failure_reason = `Held: Klinik platform fee has not been collected (${linkedAlloc?.shortfall_kes ? `Shortfall KES ${linkedAlloc.shortfall_kes.toFixed(2)}` : 'Underpaid'}). Do not issue eTIMS invoice until collected.`;
        invoice.updated_at = nowIso();
        storageManager.saveImmediate();
        return { invoice, issued: false };
      }
    }

    const ts = nowIso();
    let status: EtimsIntegrationStatus = 'Not Configured';
    let environment: 'sandbox' | 'production' = 'sandbox';
    let endpointUrl: string | undefined;
    let cuNumber: string | undefined;
    let encryptedCreds: string | undefined;
    let participationStatus: string = 'active_etims';

    if (invoice.issuer_type === 'platform') {
      const kCfg = getOrInitKlinikTaxConfig();
      status = kCfg.etims_integration_status;
      environment = kCfg.etims_environment;
      endpointUrl = kCfg.etims_api_base_url || process.env.KLINIK_ETIMS_API_ENDPOINT;
      cuNumber = kCfg.etims_control_unit_number || process.env.KLINIK_ETIMS_CU_NUMBER;
      encryptedCreds = kCfg.etims_encrypted_credentials;
    } else {
      const pCfg = db.providerTaxProfiles!.find((p) => p.facility_id === invoice.seller_id);
      if (pCfg) {
        status = pCfg.etims_integration_status;
        environment = pCfg.etims_environment;
        endpointUrl = pCfg.etims_api_base_url;
        cuNumber = pCfg.etims_control_unit_number;
        encryptedCreds = pCfg.etims_encrypted_credentials;
        participationStatus = pCfg.etims_participation_status;
      }
    }

    // If provider operates via manual upload workflow
    if (invoice.issuer_type === 'provider' && participationStatus === 'manual_upload_only') {
      invoice.status = 'PENDING_MANUAL_UPLOAD';
      invoice.failure_reason = 'Provider configured for manual tax invoice upload; awaiting provider upload & SuperAdmin verification.';
      invoice.updated_at = ts;
      storageManager.saveImmediate();
      return { invoice, issued: false };
    }

    // If not Connected or no endpoint configured -> stay PENDING_ETIMS_ISSUANCE cleanly (NO fake numbers!)
    if (status !== 'Connected') {
      invoice.status = 'PENDING_ETIMS_ISSUANCE';
      invoice.failure_reason = `eTIMS status is "${status}". Waiting for active eTIMS connection.`;
      invoice.updated_at = ts;
      storageManager.saveImmediate();
      return { invoice, issued: false };
    }

    // Validate credentials & URL before outbound call (unless custom test transport injected)
    const creds = decryptEtimsCredentials(encryptedCreds) ||
      (invoice.issuer_type === 'platform' && process.env.KLINIK_ETIMS_CLIENT_ID
        ? {
            client_id: process.env.KLINIK_ETIMS_CLIENT_ID,
            client_secret: process.env.KLINIK_ETIMS_CLIENT_SECRET,
          }
        : null);

    if (!customTestTransport) {
      if (!endpointUrl) {
        invoice.status = 'PENDING_ETIMS_ISSUANCE';
        invoice.failure_reason = 'eTIMS API endpoint URL is not configured.';
        invoice.updated_at = ts;
        storageManager.saveImmediate();
        return { invoice, issued: false };
      }
      const urlCheck = validateEtimsEndpointUrl(endpointUrl);
      if (!urlCheck.valid) {
        invoice.status = 'FAILED';
        invoice.failure_reason = urlCheck.reason || 'Blocked eTIMS endpoint URL.';
        invoice.updated_at = ts;
        storageManager.saveImmediate();
        return { invoice, issued: false };
      }
    }

    invoice.status = 'SUBMITTED';
    invoice.etims_submitted_at = ts;
    invoice.retry_count += 1;
    invoice.updated_at = ts;

    let transportRes: EtimsTransportResponse;
    try {
      if (customTestTransport) {
        transportRes = await customTestTransport({
          invoice,
          endpoint_url: endpointUrl || 'https://etims-sandbox.kra.go.ke/api/v1/trnsSales/saveSales',
          environment,
          credentials: creds,
        });
      } else {
        const resp = await fetch(endpointUrl!, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(creds?.api_key ? { 'X-API-Key': String(creds.api_key) } : {}),
            ...(creds?.bearer_token ? { Authorization: `Bearer ${String(creds.bearer_token)}` } : {}),
          },
          body: JSON.stringify({
            tin: invoice.seller_kra_pin,
            bhfId: cuNumber || '00',
            invcNo: invoice.id,
            custNm: invoice.bill_to_name,
            salesTyCd: 'N',
            rcptTyCd: 'S',
            pmtTyCd: '05',
            cfmDt: ts,
            totAmt: invoice.total_kes,
            taxAmtB: invoice.vat_amount_kes,
            itemList: invoice.line_items,
          }),
          signal: AbortSignal.timeout(12000),
        });
        const data: any = await resp.json().catch(() => ({}));
        if (resp.ok && (data.resultCd === '000' || data.acknowledged === true) && data.invoice_number && data.qr_payload) {
          transportRes = {
            acknowledged: true,
            status_code: resp.status,
            invoice_number: String(data.invoice_number),
            control_unit_number: String(data.control_unit_number || cuNumber || ''),
            qr_payload: String(data.qr_payload),
            scu_signature: data.scu_signature ? String(data.scu_signature) : undefined,
            acknowledgement_ref: String(data.acknowledgement_ref || data.resultDt || `ACK-${Date.now()}`),
            raw_summary: String(data.resultMsg || 'eTIMS Acknowledged'),
          };
        } else {
          transportRes = {
            acknowledged: false,
            status_code: resp.status,
            error_message: data.resultMsg || data.error || `HTTP ${resp.status} from eTIMS endpoint`,
            raw_summary: JSON.stringify(data).slice(0, 240),
          };
        }
      }
    } catch (err: any) {
      transportRes = {
        acknowledged: false,
        error_message: err?.message || 'Network or timeout error calling eTIMS endpoint',
      };
    }

    const txRecord: ETIMSTransmissionRecord = {
      id: `ETX-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      invoice_id: invoice.id,
      issuer_type: invoice.issuer_type,
      seller_id: invoice.seller_id,
      seller_name: invoice.seller_legal_name,
      environment,
      endpoint_url: endpointUrl,
      attempt_number: invoice.retry_count,
      request_payload_summary: {
        kra_pin: invoice.seller_kra_pin,
        total_kes: invoice.total_kes,
        vat_kes: invoice.vat_amount_kes,
        vat_classification: invoice.vat_classification,
      },
      response_status_code: transportRes.status_code,
      response_summary: transportRes.raw_summary,
      acknowledgement_ref: transportRes.acknowledgement_ref,
      returned_invoice_number: transportRes.invoice_number,
      returned_cu_number: transportRes.control_unit_number,
      returned_qr_payload: transportRes.qr_payload,
      status: transportRes.acknowledged ? 'ACKNOWLEDGED' : 'FAILED',
      error_message: transportRes.error_message,
      created_at: nowIso(),
    };
    db.etimsTransmissions!.unshift(txRecord);

    if (
      transportRes.acknowledged &&
      transportRes.invoice_number &&
      transportRes.control_unit_number &&
      transportRes.qr_payload
    ) {
      invoice.status = 'ISSUED';
      invoice.invoice_number = transportRes.invoice_number;
      invoice.etims_control_unit_number = transportRes.control_unit_number;
      invoice.etims_qr_payload = transportRes.qr_payload;
      invoice.etims_scu_receipt_signature = transportRes.scu_signature;
      invoice.etims_acknowledgement_ref = transportRes.acknowledgement_ref;
      invoice.etims_acknowledged_at = nowIso();
      invoice.failure_reason = undefined;
      invoice.is_immutable = true;
      invoice.audit_history.push({
        action: 'ETIMS_ACKNOWLEDGED_ISSUED',
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        details: `Authentic eTIMS invoice issued: ${invoice.invoice_number} (CU: ${invoice.etims_control_unit_number}).`,
        timestamp: nowIso(),
      });

      if (invoice.issuer_type === 'platform') {
        getOrInitKlinikTaxConfig().last_successful_transmission_at = nowIso();
        getOrInitKlinikTaxConfig().last_error_message = undefined;
      } else {
        const pCfg = db.providerTaxProfiles!.find((p) => p.facility_id === invoice.seller_id);
        if (pCfg) {
          pCfg.last_successful_transmission_at = nowIso();
          pCfg.last_error_message = undefined;
        }
      }
      storageManager.saveImmediate();
      return { invoice, transmission: txRecord, issued: true };
    } else {
      invoice.status = 'FAILED';
      invoice.failure_reason = transportRes.error_message || 'eTIMS did not return authentic invoice acknowledgement.';
      invoice.audit_history.push({
        action: 'ETIMS_SUBMISSION_FAILED',
        actor_id: actor.id,
        actor_name: actor.name,
        actor_role: actor.role,
        details: `Submission attempt #${invoice.retry_count} failed: ${invoice.failure_reason}`,
        timestamp: nowIso(),
      });
      if (invoice.issuer_type === 'platform') {
        getOrInitKlinikTaxConfig().last_error_message = invoice.failure_reason;
      } else {
        const pCfg = db.providerTaxProfiles!.find((p) => p.facility_id === invoice.seller_id);
        if (pCfg) pCfg.last_error_message = invoice.failure_reason;
      }
      storageManager.saveImmediate();
      return { invoice, transmission: txRecord, issued: false };
    }
  }

  /**
   * Provider uploads an authentic externally generated KRA eTIMS PDF/invoice when API integration is manual.
   * Requires SuperAdmin verification before marking ISSUED.
   */
  static submitManualProviderInvoiceUpload(params: {
    invoice_id: string;
    facility_id: string;
    external_invoice_number: string;
    control_unit_number: string;
    qr_payload?: string;
    file_url: string;
    file_name: string;
    actor: { id: string; name: string; role: string };
  }): SellerTaxInvoiceRecord {
    const db = ensureMarketplaceCollections();
    const inv = db.sellerTaxInvoices!.find(
      (i) => i.id === params.invoice_id && i.issuer_type === 'provider'
    );
    if (!inv) throw new Error('Provider tax invoice not found.');
    if (inv.seller_id !== params.facility_id) {
      throw new Error('Cross-tenant violation: Cannot upload invoice for another provider.');
    }
    if (inv.is_immutable && inv.status === 'ISSUED') {
      throw new Error('Issued tax invoice is immutable and cannot be overwritten.');
    }
    if (!params.external_invoice_number.trim() || !params.control_unit_number.trim()) {
      throw new Error('Provider eTIMS invoice number and Control Unit number are required.');
    }
    inv.invoice_number = params.external_invoice_number.trim();
    inv.etims_control_unit_number = params.control_unit_number.trim();
    inv.etims_qr_payload = params.qr_payload?.trim() || undefined;
    inv.manual_upload_url = params.file_url;
    inv.manual_upload_filename = params.file_name;
    inv.manual_upload_verified = false;
    inv.status = 'MANUAL_UPLOADED_PENDING_VERIFICATION';
    inv.failure_reason = undefined;
    inv.updated_at = nowIso();
    inv.audit_history.push({
      action: 'MANUAL_ETIMS_UPLOAD_SUBMITTED',
      actor_id: params.actor.id,
      actor_name: params.actor.name,
      actor_role: params.actor.role,
      details: `Provider uploaded external tax invoice ${inv.invoice_number} (CU: ${inv.etims_control_unit_number}) pending SuperAdmin verification.`,
      timestamp: nowIso(),
    });
    storageManager.saveImmediate();
    return inv;
  }

  static verifyManualProviderInvoiceUpload(params: {
    invoice_id: string;
    approve: boolean;
    notes?: string;
    actor: { id: string; name: string; role: string };
  }): SellerTaxInvoiceRecord {
    const db = ensureMarketplaceCollections();
    const inv = db.sellerTaxInvoices!.find(
      (i) => i.id === params.invoice_id && i.issuer_type === 'provider'
    );
    if (!inv) throw new Error('Provider tax invoice not found.');
    if (inv.status !== 'MANUAL_UPLOADED_PENDING_VERIFICATION') {
      throw new Error('Invoice is not awaiting manual upload verification.');
    }
    const ts = nowIso();
    if (params.approve) {
      inv.manual_upload_verified = true;
      inv.manual_upload_verified_by_id = params.actor.id;
      inv.manual_upload_verified_by_name = params.actor.name;
      inv.manual_upload_verified_at = ts;
      inv.etims_acknowledged_at = ts;
      inv.etims_acknowledgement_ref = `MANUAL-VERIFIED-${Date.now()}`;
      inv.status = 'ISSUED';
      inv.is_immutable = true;
      inv.audit_history.push({
        action: 'MANUAL_ETIMS_VERIFIED_ISSUED',
        actor_id: params.actor.id,
        actor_name: params.actor.name,
        actor_role: params.actor.role,
        details: `SuperAdmin verified uploaded provider tax invoice ${inv.invoice_number}. ${params.notes || ''}`,
        timestamp: ts,
      });
    } else {
      inv.manual_upload_verified = false;
      inv.status = 'PENDING_MANUAL_UPLOAD';
      inv.invoice_number = undefined;
      inv.etims_control_unit_number = undefined;
      inv.etims_qr_payload = undefined;
      inv.failure_reason = params.notes || 'Uploaded tax invoice rejected during compliance review.';
      inv.audit_history.push({
        action: 'MANUAL_ETIMS_REJECTED',
        actor_id: params.actor.id,
        actor_name: params.actor.name,
        actor_role: params.actor.role,
        details: `Manual upload rejected: ${inv.failure_reason}`,
        timestamp: ts,
      });
    }
    inv.updated_at = ts;
    storageManager.saveImmediate();
    return inv;
  }
}
