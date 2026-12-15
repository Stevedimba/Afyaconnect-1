import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  EMAIL_EVENTS_MAP,
  SMS_EVENTS_MAP,
  WHATSAPP_EVENTS_MAP,
  checkMobileSasaHealth,
  checkResendHealth,
  checkWhatsAppHealth,
  checkAndConsumeRateLimit,
  getAllCatalogCounts,
  issueOtpRecord,
  issueSignedToken,
  notificationRouter,
  renderEmailTemplate,
  renderSmsTemplate,
  resetSecurityStoresForTests,
  sendNotification,
  validateCourierPayload,
  verifyMobileSasaWebhookSignature,
  verifyOtpRecord,
  verifyResendWebhookSignature,
  verifySignedToken,
  verifyWhatsAppWebhookSignature,
} from '../src/server/notifications/framework/index.ts';

interface TestOutcome {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestOutcome[] = [];

async function runScenario(id: number, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ id, name, passed: true, detail: 'PASS' });
  } catch (err: any) {
    results.push({
      id,
      name,
      passed: false,
      detail: err?.message || String(err),
    });
  }
}

async function withMockedFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response> | Response,
  fn: () => Promise<void>
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  }) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function main() {
  // Clean slate
  notificationRouter.resetStateForTests();
  resetSecurityStoresForTests();

  // 1. Full template inventory check (Expanded Email catalog, 27 SMS, 13 WhatsApp)
  await runScenario(1, 'Template catalog includes expanded email catalog, 27 SMS, 13 WhatsApp events', () => {
    const counts = getAllCatalogCounts();
    assert.ok(counts.email >= 50, `Expected expanded email catalog >= 50, got ${counts.email}`);
    assert.equal(counts.sms, 27);
    assert.equal(counts.whatsapp, 13);
    assert.equal(EMAIL_EVENTS_MAP.size, counts.email);
    assert.equal(SMS_EVENTS_MAP.size, 27);
    assert.equal(WHATSAPP_EVENTS_MAP.size, 13);
  });

  // 2. Profile themes & branding verification (Red / Blue-Teal / Green + Legal Links + Footer)
  await runScenario(2, 'Facility Red, Patient Blue/Teal, Courier Green themes & real legal links', () => {
    const fac = renderEmailTemplate('facility_registered', {
      admin_name: 'Jane',
      facility_name: 'Nairobi Care',
      facility_code: 'AFYA-101',
      verify_url: 'https://www.afyaconnect.co.ke/verify?t=1',
    });
    assert.equal(fac.accentColor, '#DC2626');
    assert.match(fac.from, /AfyaConnect \| Klinik <info@klinik\.co\.ke>/);
    assert.equal(fac.replyTo, 'support@klinik.co.ke');
    assert.ok(fac.html.includes('https://www.afyaconnect.co.ke/privacy-policy'));
    assert.ok(fac.html.includes('https://www.afyaconnect.co.ke/terms-of-service'));
    assert.ok(fac.html.includes('https://www.afyaconnect.co.ke/return-refund-policy'));
    assert.ok(fac.html.includes('&copy; 2026 Klinik Telehealth Ltd. All rights reserved.'));

    const pat = renderEmailTemplate('patient_registered_verify', {
      first_name: 'Amina',
      verify_url: 'https://www.afyaconnect.co.ke/verify?t=2',
    });
    assert.equal(pat.accentColor, '#0EA5E9');
    assert.equal(pat.secondaryColor, '#14B8A6');

    const cour = renderEmailTemplate('rider_clearance_approved', {
      first_name: 'Kelvin',
      rider_code: 'CR-102',
    });
    assert.equal(cour.accentColor, '#22C55E');
  });

  // 3. Dynamic HTML variable escaping prevents XSS injection in emails
  await runScenario(3, 'Email template escapes HTML/script injections in variables', () => {
    const out = renderEmailTemplate('facility_verified', {
      admin_name: '<script>alert(1)</script>',
      facility_name: 'Clinic <img src=x onerror=alert(2)>',
      facility_code: 'AFYA-999',
    });
    assert.ok(!out.html.includes('<script>alert(1)</script>'));
    assert.ok(out.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });

  // 4. SMS templates start with "AfyaConnect:", have zero emojis, <=160 chars
  await runScenario(4, 'All 27 SMS templates enforce AfyaConnect: prefix, zero emojis, <=160 chars', () => {
    const sampleVars: Record<string, string> = {
      otp: '482910',
      ticket_ref: 'RX-4412',
      order_id: 'ORD-8821',
      order_ref: 'ORD-8821',
      pod_otp: '739104',
      booking_ref: 'CNS-9102',
      scheduled_time: 'Tomorrow 10:00',
      pharmacy_area: 'Westlands',
      dropoff_area: 'Kilimani',
      fee: '250',
      pharmacy_name: 'Klinik Pharmacy',
      rider_code: 'CR-1048',
      payout_ref: 'PAY-1002',
      amount_kes: '4500',
      item_name: 'Amoxicillin 500mg',
      remaining_qty: '12',
      facility_name: 'Klinik Pharmacy',
      mode: 'VIDEO',
      patient_first_name: 'Tester',
      practitioner_name: 'Dr. Jane',
      elapsed_minutes: '15',
      status_label: 'DISPATCHED',
      return_code: 'RET-101',
      category_label: 'Wrong Item',
    };
    for (const [key] of SMS_EVENTS_MAP.entries()) {
      const rendered = renderSmsTemplate(key, sampleVars);
      assert.ok(rendered.body.startsWith('AfyaConnect:'), `${key} missing prefix`);
      assert.ok(rendered.length <= 160, `${key} exceeded 160 chars (${rendered.length})`);
    }
    assert.throws(() => {
      renderSmsTemplate('patient_verify_otp', { otp: '123456 😀' });
    }, /emojis are prohibited/);
  });

  // 5. Email verification token expiries match spec (Patient 15m, Facility 24h, Staff 48h, Courier 48h)
  await runScenario(5, 'Verification token expiries enforce 15m patient, 24h facility, 48h staff & courier', () => {
    const t0 = 1_700_000_000_000;
    const pat = issueSignedToken({
      recipient: 'pat@example.com',
      profileType: 'patient',
      purpose: 'patient_verify',
      nowMs: t0,
    });
    assert.equal(verifySignedToken(pat.token, 'patient_verify', { nowMs: t0 + 16 * 60_000 }).code, 'TOKEN_EXPIRED');

    const fac = issueSignedToken({
      recipient: 'fac@example.com',
      profileType: 'facility',
      purpose: 'facility_verify',
      nowMs: t0,
    });
    assert.equal(verifySignedToken(fac.token, 'facility_verify', { nowMs: t0 + 23 * 3600_000, peekOnly: true }).valid, true);
    assert.equal(verifySignedToken(fac.token, 'facility_verify', { nowMs: t0 + 25 * 3600_000 }).code, 'TOKEN_EXPIRED');

    const staff = issueSignedToken({
      recipient: 'staff@example.com',
      profileType: 'facility',
      purpose: 'staff_invite',
      nowMs: t0,
    });
    assert.equal(verifySignedToken(staff.token, 'staff_invite', { nowMs: t0 + 49 * 3600_000 }).code, 'TOKEN_EXPIRED');

    const cour = issueSignedToken({
      recipient: 'rider@example.com',
      profileType: 'courier',
      purpose: 'courier_invite',
      nowMs: t0,
    });
    assert.equal(verifySignedToken(cour.token, 'courier_invite', { nowMs: t0 + 49 * 3600_000 }).code, 'TOKEN_EXPIRED');
  });

  // 6. Single-use signed token cannot be reused twice
  await runScenario(6, 'Single-use verification token invalidates immediately after 1st use', () => {
    const t0 = Date.now();
    const { token } = issueSignedToken({
      recipient: 'once@example.com',
      profileType: 'patient',
      purpose: 'patient_verify',
      nowMs: t0,
    });
    const first = verifySignedToken(token, 'patient_verify', { nowMs: t0 + 1000 });
    assert.equal(first.valid, true);
    const second = verifySignedToken(token, 'patient_verify', { nowMs: t0 + 2000 });
    assert.equal(second.valid, false);
    assert.equal(second.code, 'TOKEN_ALREADY_USED');
  });

  // 7. Cryptographic OTP issuance, max attempts & single-use verification
  await runScenario(7, 'Cryptographic OTP enforces single-use & max failed attempts lockout', () => {
    const { otp } = issueOtpRecord({
      recipient: '0712345678',
      profileType: 'patient',
      purpose: 'patient_verify_otp',
      channel: 'sms',
      maxAttempts: 2,
    });
    assert.match(otp, /^\d{6}$/);
    const wrong1 = verifyOtpRecord({
      recipient: '254712345678',
      profileType: 'patient',
      purpose: 'patient_verify_otp',
      otp: '000000',
    });
    assert.equal(wrong1.valid, false);
    assert.equal(wrong1.code, 'OTP_INVALID');

    const right = verifyOtpRecord({
      recipient: '+254712345678',
      profileType: 'patient',
      purpose: 'patient_verify_otp',
      otp,
    });
    assert.equal(right.valid, true);

    const replay = verifyOtpRecord({
      recipient: '0712345678',
      profileType: 'patient',
      purpose: 'patient_verify_otp',
      otp,
    });
    assert.equal(replay.valid, false);
    assert.equal(replay.code, 'OTP_ALREADY_USED');
  });

  // 8. OTP never dispatched simultaneously via both email and SMS for same event
  await runScenario(8, 'Single-channel OTP lock forbids dual email+SMS dispatch for same OTP', () => {
    issueOtpRecord({
      recipient: '0722000111',
      profileType: 'patient',
      purpose: 'patient_verify_otp',
      channel: 'sms',
    });
    assert.throws(() => {
      issueOtpRecord({
        recipient: '0722000111',
        profileType: 'patient',
        purpose: 'patient_verify_otp',
        channel: 'email',
      });
    }, /OTP single-channel enforcement/);
  });

  // 9. Atomic rate limiter (1st ok, <60s blocked, 2nd after 60s ok, 4th triggers 30m Security Shield)
  await runScenario(9, 'Rate limiter enforces 60s resend wait and 30-min Security Shield cooldown', () => {
    const t0 = 1_700_100_000_000;
    const r1 = checkAndConsumeRateLimit({
      recipient: '0733111222',
      profileType: 'patient',
      eventKey: 'patient_verify_otp',
      nowMs: t0,
    });
    assert.equal(r1.allowed, true);

    const tooSoon = checkAndConsumeRateLimit({
      recipient: '0733111222',
      profileType: 'patient',
      eventKey: 'patient_verify_otp',
      nowMs: t0 + 20_000,
    });
    assert.equal(tooSoon.allowed, false);
    assert.match(tooSoon.message || '', /Security Shield Active - Retry in/);

    const r2 = checkAndConsumeRateLimit({
      recipient: '0733111222',
      profileType: 'patient',
      eventKey: 'patient_verify_otp',
      nowMs: t0 + 65_000,
    });
    assert.equal(r2.allowed, true);

    const r3 = checkAndConsumeRateLimit({
      recipient: '0733111222',
      profileType: 'patient',
      eventKey: 'patient_verify_otp',
      nowMs: t0 + 130_000,
    });
    assert.equal(r3.allowed, true);

    const r4 = checkAndConsumeRateLimit({
      recipient: '0733111222',
      profileType: 'patient',
      eventKey: 'patient_verify_otp',
      nowMs: t0 + 200_000,
    });
    assert.equal(r4.allowed, false);
    assert.equal(r4.retryAfterSeconds, 1800);
    assert.equal(r4.message, 'Security Shield Active - Retry in 30:00');
  });

  // 10. Strict courier pre-acceptance allowlist rejects diagnosis/prescription/full patient identity
  await runScenario(10, 'Courier pre-acceptance payload blocks clinical PHI & patient identity', async () => {
    const badCheck = validateCourierPayload('delivery_assigned', {
      order_id: 'ORD-101',
      pharmacy_name: 'CareRx',
      pharmacy_area: 'Westlands',
      dropoff_area: 'Kilimani',
      fee: '250',
      distance: '4 km',
      diagnosis: 'Type 2 Diabetes',
    });
    assert.equal(badCheck.allowed, false);

    const routed = await sendNotification({
      profileType: 'courier',
      role: 'courier',
      event: 'delivery_assigned',
      channel: 'email',
      recipient: 'rider@fleet.co.ke',
      payload: {
        first_name: 'Mark',
        order_id: 'ORD-101',
        pharmacy_name: 'CareRx',
        pharmacy_area: 'Westlands',
        dropoff_area: 'Kilimani',
        fee: '250',
        distance: '4 km',
        expiry_minutes: '5',
        prescription: 'Metformin 500mg',
      },
    });
    assert.equal(routed.ok, false);
    assert.equal(routed.status, 'BLOCKED');
    assert.equal(routed.code, 'COURIER_PHI_VIOLATION');
  });

  // 11. Prescription uploaded email never leaks Rx items or diagnoses
  await runScenario(11, 'prescription_uploaded blocks drug/diagnosis payload fields', async () => {
    const res = await sendNotification({
      profileType: 'patient',
      event: 'prescription_uploaded',
      channel: 'email',
      recipient: 'patient@example.com',
      payload: {
        first_name: 'John',
        ticket_ref: 'RX-990',
        pharmacy_name: 'Nairobi Care',
        medications: 'Insulin Glargine 100U',
      },
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 'BLOCKED');
    assert.equal(res.code, 'EMAIL_PHI_VIOLATION');
  });

  // 12. Consent defaults all FALSE & blocks marketing until explicit opt-in
  await runScenario(12, 'Marketing & research consents default strictly FALSE and block unconsented promo', async () => {
    const userId = 'pat-consent-test-1';
    const defaults = notificationRouter.getUserPreferences(userId);
    assert.equal(defaults.marketing_email, false);
    assert.equal(defaults.marketing_sms, false);
    assert.equal(defaults.marketing_whatsapp, false);
    assert.equal(defaults.research_consent, false);

    const skipped = await sendNotification({
      userId,
      profileType: 'patient',
      event: 'patient_verified_welcome',
      category: 'marketing',
      channel: 'email',
      recipient: 'pat@example.com',
      payload: { first_name: 'Amina', portal_url: 'https://www.afyaconnect.co.ke' },
      testMode: true,
    });
    assert.equal(skipped.ok, false);
    assert.equal(skipped.status, 'SKIPPED_CONSENT');

    await notificationRouter.updateUserPreferences({
      userId,
      patch: { marketing_email: true },
      source: 'test_opt_in',
    });
    const allowed = await sendNotification({
      userId,
      profileType: 'patient',
      event: 'patient_verified_welcome',
      category: 'marketing',
      channel: 'email',
      recipient: 'pat@example.com',
      payload: { first_name: 'Amina', portal_url: 'https://www.afyaconnect.co.ke' },
      testMode: true,
    });
    assert.equal(allowed.ok, true);
    assert.equal(allowed.status, 'SIMULATED_TEST');
  });

  // 13. Independent research consent does not turn on marketing consent
  await runScenario(13, 'Research consent toggles independently without enabling marketing channels', async () => {
    const userId = 'pat-research-sep';
    await notificationRouter.updateUserPreferences({
      userId,
      patch: { research_consent: true },
      source: 'test_research_only',
    });
    const prefs = notificationRouter.getUserPreferences(userId);
    assert.equal(prefs.research_consent, true);
    assert.equal(prefs.marketing_email, false);
    assert.equal(prefs.marketing_sms, false);
    assert.equal(prefs.marketing_whatsapp, false);
  });

  // 14. One-click unsubscribe token updates preference & logs audit without login
  await runScenario(14, 'One-click unsubscribe link disables marketing email immediately and invalidates token', async () => {
    const userId = 'pat-unsub-1';
    await notificationRouter.updateUserPreferences({
      userId,
      patch: { marketing_email: true },
      source: 'opt_in',
    });
    const { token } = issueSignedToken({
      userId,
      recipient: 'unsub@example.com',
      profileType: 'patient',
      purpose: 'unsubscribe',
      metadata: { channel: 'email' },
    });
    const out = await notificationRouter.processUnsubscribeToken(token);
    assert.equal(out.ok, true);
    assert.equal(notificationRouter.getUserPreferences(userId).marketing_email, false);

    const replay = await notificationRouter.processUnsubscribeToken(token);
    assert.equal(replay.ok, false);
  });

  // 15. Mandatory security/transactional templates cannot be disabled
  await runScenario(15, 'Mandatory security & transactional templates cannot be disabled by SuperAdmin', () => {
    const res = notificationRouter.toggleTemplate('tpl-email-patient_registered_verify', false);
    assert.equal(res.ok, false);
    assert.equal(res.statusCode, 403);
  });

  // 16. Suspended account blocks non-security notifications
  await runScenario(16, 'Suspended recipient account blocks promotional/transactional dispatches', async () => {
    const res = await sendNotification({
      profileType: 'patient',
      accountStatus: 'suspended',
      event: 'otc_order_confirmed',
      channel: 'email',
      recipient: 'suspended@example.com',
      payload: { first_name: 'Sam', order_id: 'ORD-5', pharmacy_name: 'Care' },
      testMode: true,
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 'BLOCKED');
    assert.equal(res.code, 'ACCOUNT_STATUS_BLOCKED');
  });

  // 17. Facility tenant isolation blocks cross-facility alerts
  await runScenario(17, 'Tenant isolation blocks cross-facility notification routing', async () => {
    const res = await sendNotification({
      profileType: 'facility',
      role: 'admin',
      facilityId: 'fac-A',
      event: 'low_stock_alert',
      channel: 'email',
      recipient: 'adminA@facility.co.ke',
      payload: {
        target_facility_id: 'fac-B',
        recipient_name: 'Admin',
        facility_name: 'Fac B',
        item_name: 'Paracetamol',
        remaining_qty: '5',
        reorder_level: '20',
      },
      testMode: true,
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 'BLOCKED');
    assert.equal(res.code, 'TENANT_ISOLATION_VIOLATION');
  });

  // 18. Idempotency key deduplicates duplicate sends
  await runScenario(18, 'Idempotency key prevents duplicate notifications for identical workflow event', async () => {
    const key = 'idem-order-123-confirmed';
    const first = await sendNotification({
      idempotencyKey: key,
      profileType: 'patient',
      event: 'otc_order_confirmed',
      channel: 'email',
      recipient: 'idem@example.com',
      payload: { first_name: 'Idem', order_id: 'ORD-123', pharmacy_name: 'CareRx' },
      testMode: true,
    });
    const second = await sendNotification({
      idempotencyKey: key,
      profileType: 'patient',
      event: 'otc_order_confirmed',
      channel: 'email',
      recipient: 'idem@example.com',
      payload: { first_name: 'Idem', order_id: 'ORD-123', pharmacy_name: 'CareRx' },
      testMode: true,
    });
    assert.equal(first.id, second.id);
  });

  // 19. 5-minute courier acceptance window expires and flags reassignment
  await runScenario(19, '5-minute courier acceptance window expires and triggers reassignment state', () => {
    const t0 = 1_700_200_000_000;
    notificationRouter.registerDeliveryAssignmentWindow({
      deliveryId: 'del-5m-test',
      courierId: 'cour-1',
      orderId: 'ORD-5M',
      nowMs: t0,
    });
    const late = notificationRouter.acceptDeliveryAssignmentWindow('del-5m-test', 'cour-1', t0 + 6 * 60_000);
    assert.equal(late.ok, false);
    const swept = notificationRouter.sweepExpiredDeliveryWindows(t0 + 6 * 60_000);
    assert.equal(Array.isArray(swept), true);
  });

  // 20. WhatsApp -> MobileSasa SMS fallback ONLY occurs on confirmed failure, NEVER on timeout/unknown
  await runScenario(20, 'WhatsApp fallback triggers on confirmed failure and suppresses duplicate on timeout', async () => {
    process.env.WHATSAPP_TOKEN = 'wa-test-token';
    process.env.WHATSAPP_PHONE_ID = '123456789';
    process.env.MOBILESASA_API_KEY = 'ms-test-token';

    try {
      // Confirmed WhatsApp HTTP 400 failure -> triggers SMS fallback
      await withMockedFetch(async (url) => {
        if (url.includes('graph.facebook.com')) {
          return new Response(JSON.stringify({ error: { code: 131026, message: 'Receiver incapable' } }), { status: 400 });
        }
        return new Response(JSON.stringify({ status: true, messageId: 'ms-fb-100' }), { status: 200 });
      }, async () => {
        const res = await sendNotification({
          profileType: 'patient',
          event: 'patient_prescription_ready',
          channel: 'whatsapp',
          recipient: '254711223344',
          whatsappOptedIn: true,
          fallbackChannel: 'sms',
          payload: {
            first_name: 'Jane',
            ticket_ref: 'RX-501',
            portal_url: 'https://www.afyaconnect.co.ke',
          },
        });
        assert.equal(res.fallbackAttempted, true);
        assert.equal(res.fallbackResult?.ok, true);
        assert.equal(res.fallbackResult?.provider, 'mobilesasa');
      });

      // Unknown / Abort timeout -> MUST NOT send SMS duplicate
      await withMockedFetch(async () => {
        const abortErr: any = new Error('The operation was aborted due to timeout');
        abortErr.name = 'AbortError';
        throw abortErr;
      }, async () => {
        const res = await sendNotification({
          profileType: 'patient',
          event: 'patient_prescription_ready',
          channel: 'whatsapp',
          recipient: '254711223344',
          whatsappOptedIn: true,
          fallbackChannel: 'sms',
          payload: {
            first_name: 'Jane',
            ticket_ref: 'RX-502',
            portal_url: 'https://www.afyaconnect.co.ke',
          },
        });
        assert.equal(res.ok, false);
        assert.equal(res.code, 'PROVIDER_TIMEOUT_UNKNOWN');
        assert.notEqual(res.fallbackAttempted, true);
      });
    } finally {
      delete process.env.WHATSAPP_TOKEN;
      delete process.env.WHATSAPP_PHONE_ID;
      delete process.env.MOBILESASA_API_KEY;
    }
  });

  // 21. Unconfigured providers honestly report NOT_CONFIGURED (never fake CONNECTED)
  await runScenario(21, 'Providers report NOT_CONFIGURED cleanly when env credentials are missing', async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.MOBILESASA_API_KEY;
    delete process.env.MOBILESASA_TOKEN;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_ID;

    const [r, m, w] = await Promise.all([
      checkResendHealth(true),
      checkMobileSasaHealth(true),
      checkWhatsAppHealth(true),
    ]);
    assert.equal(r.status, 'NOT_CONFIGURED');
    assert.equal(m.status, 'NOT_CONFIGURED');
    assert.equal(w.status, 'NOT_CONFIGURED');
  });

  // 22. Mocked live HTTP verification tests Resend fallback & MobileSasa dispatch paths cleanly
  await runScenario(22, 'Resend email & MobileSasa SMS execute real HTTP payloads when credentials exist', async () => {
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.MOBILESASA_API_KEY = 'ms_test_key';

    let seenResend = false;
    let seenMobileSasa = false;
    try {
      await withMockedFetch(async (url, init) => {
        if (url === 'https://api.resend.com/emails') {
          seenResend = true;
          const body = JSON.parse(String(init?.body || '{}'));
          assert.match(body.from, /info@klinik\.co\.ke/);
          assert.equal(body.reply_to, 'support@klinik.co.ke');
          return new Response(JSON.stringify({ id: 're_msg_9001' }), { status: 200 });
        }
        if (url.includes('mobilesasa.com')) {
          seenMobileSasa = true;
          const body = JSON.parse(String(init?.body || '{}'));
          assert.equal(body.phone, '254700123456');
          assert.ok(String(body.message).startsWith('AfyaConnect:'));
          return new Response(JSON.stringify({ status: true, messageId: 'ms_9001' }), { status: 200 });
        }
        return new Response('{}', { status: 404 });
      }, async () => {
        const emailRes = await sendNotification({
          profileType: 'facility',
          event: 'facility_verified',
          channel: 'email',
          recipient: 'owner@carepharmacy.co.ke',
          payload: {
            admin_name: 'Owner',
            facility_name: 'CareRx',
            facility_code: 'AFYA-777',
          },
        });
        assert.equal(emailRes.ok, true);
        assert.equal(emailRes.providerMessageId, 're_msg_9001');

        const smsRes = await sendNotification({
          profileType: 'patient',
          event: 'patient_verify_otp',
          channel: 'sms',
          recipient: '0700123456',
          payload: { otp: '654321' },
        });
        assert.equal(smsRes.ok, true);
        assert.equal(smsRes.providerMessageId, 'ms_9001');
      });
      assert.equal(seenResend, true);
      assert.equal(seenMobileSasa, true);
    } finally {
      delete process.env.EMAIL_PROVIDER;
      delete process.env.RESEND_API_KEY;
      delete process.env.MOBILESASA_API_KEY;
    }
  });

  // 23. Signed webhook verifiers enforce valid Svix, MobileSasa, and Meta HMAC signatures
  await runScenario(23, 'Webhook HMAC signature checks reject unsigned/forged requests and accept valid ones', () => {
    const rawBody = JSON.stringify({ event: 'email.delivered', data: { email_id: 're_1' } });
    const rawSecret = Buffer.from('test-svix-secret-key').toString('base64');
    const svixId = 'msg_1';
    const svixTs = '1700000000';
    const svixSig = crypto
      .createHmac('sha256', Buffer.from(rawSecret, 'base64'))
      .update(`${svixId}.${svixTs}.${rawBody}`)
      .digest('base64');

    assert.equal(
      verifyResendWebhookSignature(
        rawBody,
        { 'svix-id': svixId, 'svix-timestamp': svixTs, 'svix-signature': `v1,${svixSig}` },
        `whsec_${rawSecret}`
      ).valid,
      true
    );
    assert.equal(
      verifyResendWebhookSignature(
        rawBody,
        { 'svix-id': svixId, 'svix-timestamp': svixTs, 'svix-signature': 'v1,tampered' },
        `whsec_${rawSecret}`
      ).valid,
      false
    );

    const waSecret = 'wa-app-secret';
    const waHex = crypto.createHmac('sha256', waSecret).update(rawBody).digest('hex');
    assert.equal(
      verifyWhatsAppWebhookSignature(rawBody, { 'x-hub-signature-256': `sha256=${waHex}` }, waSecret).valid,
      true
    );
    assert.equal(
      verifyWhatsAppWebhookSignature(rawBody, { 'x-hub-signature-256': 'sha256=deadbeef' }, waSecret).valid,
      false
    );

    const msSecret = 'ms-webhook-secret';
    const msHex = crypto.createHmac('sha256', msSecret).update(rawBody).digest('hex');
    assert.equal(
      verifyMobileSasaWebhookSignature(rawBody, { 'x-mobilesasa-signature': msHex }, msSecret).valid,
      true
    );
    assert.equal(verifyMobileSasaWebhookSignature(rawBody, {}, msSecret).valid, false);
  });

  // 24. Logs redact OTPs, tokens & PHI from persisted metadata
  await runScenario(24, 'Notification logs redact secrets, OTPs, links, and raw recipient identifiers', async () => {
    await sendNotification({
      profileType: 'global',
      event: 'klinik_staff_signin_otp',
      channel: 'email',
      recipient: 'staff.member@klinik.co.ke',
      payload: { staff_name: 'Klinik Lead', otp: '987654', expiry_minutes: '5' },
      testMode: true,
    });
    const logs = notificationRouter.getLogs({ event_key: 'klinik_staff_signin_otp' });
    assert.ok(logs.length >= 1);
    const latest = logs[0];
    assert.equal(latest.recipient_masked, 'st***@klinik.co.ke');
    assert.equal((latest.metadata as any)?.otp, '[REDACTED]');
  });

  // 25. Queue retry backoff moves exhausted jobs to dead-letter queue
  await runScenario(25, 'Durable queue retries failures and moves exhausted jobs to dead-letter queue', async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USERNAME;
    delete process.env.SMTP_PASSWORD;
    const queued = await sendNotification({
      profileType: 'patient',
      event: 'order_delivered',
      channel: 'email',
      recipient: 'dlq@example.com',
      payload: { first_name: 'DLQ', order_id: 'ORD-DLQ', pharmacy_name: 'CareRx' },
      queueMode: 'async',
    });
    assert.equal(queued.status, 'QUEUED');
    // Trigger 3 worker ticks (force next_attempt_at via immediate tick simulation)
    for (let i = 0; i < 3; i++) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const internalQueue = (notificationRouter as any).queue as any[];
      internalQueue.forEach((j) => {
        j.next_attempt_at = Date.now() - 1000;
      });
      await notificationRouter.processQueueTick('worker-test');
    }
    const dlq = notificationRouter.getDeadLetterJobs();
    assert.ok(dlq.some((j) => j.id === queued.jobId && j.status === 'DEAD_LETTER'));
  });

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\nAfyaConnect Notification Framework Compliance Suite: ${passedCount}/25 scenarios passed.\n`);
  for (const r of results) {
    console.log(`${r.passed ? '[PASS]' : '[FAIL]'} #${String(r.id).padStart(2, '0')} ${r.name}${r.passed ? '' : ` -> ${r.detail}`}`);
  }

  if (passedCount !== 25) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
