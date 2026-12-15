import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import net from 'node:net';
import http from 'node:http';
import express from 'express';
import {
  EMAIL_EVENTS_MAP,
  notificationFrameworkRouter,
  notificationRouter,
  renderEmailTemplate,
  resetSecurityStoresForTests,
  resetSmtpTransportCache,
  sendTransactionalEmail,
  setSmtpTransportFactoryForTests,
  verifyTruehostSmtpConnection,
} from '../src/server/notifications/framework/index.ts';
import { envConfigManager } from '../src/server/envValidator.ts';

interface CapturedSmtpMessage {
  mailFrom: string;
  rcptTo: string[];
  raw: string;
}

class EphemeralSmtpServer {
  private server: net.Server | null = null;
  public port = 0;
  public messages: CapturedSmtpMessage[] = [];
  public rejectRecipientPattern: RegExp | null = null;
  public temporaryErrorOnce = false;

  public async start(): Promise<number> {
    this.server = net.createServer((socket) => {
      socket.setEncoding('utf8');
      socket.write('220 localhost ESMTP Truehost-Test\r\n');

      let buffer = '';
      let inData = false;
      let dataLines: string[] = [];
      let currentMailFrom = '';
      let currentRcptTo: string[] = [];
      let authStep: 'none' | 'user' | 'pass' = 'none';

      const processLine = (line: string) => {
        if (inData) {
          if (line === '.') {
            inData = false;
            const raw = dataLines.join('\r\n');
            dataLines = [];
            this.messages.push({
              mailFrom: currentMailFrom,
              rcptTo: [...currentRcptTo],
              raw,
            });
            socket.write(`250 2.0.0 Ok: queued as msg-${this.messages.length}\r\n`);
          } else {
            dataLines.push(line.startsWith('..') ? line.slice(1) : line);
          }
          return;
        }

        if (authStep === 'user') {
          authStep = 'pass';
          socket.write('334 UGFzc3dvcmQ6\r\n');
          return;
        }
        if (authStep === 'pass') {
          authStep = 'none';
          socket.write('235 2.7.0 Authentication successful\r\n');
          return;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO ') || upper.startsWith('HELO ')) {
          socket.write('250-localhost Hello\r\n250-AUTH LOGIN PLAIN\r\n250 8BITMIME\r\n');
        } else if (upper.startsWith('AUTH PLAIN')) {
          socket.write('235 2.7.0 Authentication successful\r\n');
        } else if (upper.startsWith('AUTH LOGIN')) {
          const parts = line.split(' ');
          if (parts.length >= 3) {
            authStep = 'pass';
            socket.write('334 UGFzc3dvcmQ6\r\n');
          } else {
            authStep = 'user';
            socket.write('334 VXNlcm5hbWU6\r\n');
          }
        } else if (upper.startsWith('MAIL FROM:')) {
          if (this.temporaryErrorOnce) {
            this.temporaryErrorOnce = false;
            socket.write('421 4.4.2 Service temporarily busy, try again\r\n');
            socket.end();
            return;
          }
          currentMailFrom = line.slice(10).trim();
          currentRcptTo = [];
          socket.write('250 2.1.0 Ok\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          const rcpt = line.slice(8).trim();
          if (this.rejectRecipientPattern && this.rejectRecipientPattern.test(rcpt)) {
            socket.write('550 5.1.1 User unknown in virtual mailbox table\r\n');
            return;
          }
          currentRcptTo.push(rcpt);
          socket.write('250 2.1.5 Ok\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          dataLines = [];
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else if (upper === 'NOOP' || upper === 'RSET') {
          currentMailFrom = '';
          currentRcptTo = [];
          socket.write('250 2.0.0 Ok\r\n');
        } else {
          socket.write('250 Ok\r\n');
        }
      };

      socket.on('data', (chunk: string) => {
        buffer += chunk;
        while (true) {
          const idx = buffer.indexOf('\r\n');
          if (idx === -1) break;
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          processLine(line);
        }
      });
    });

    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', () => {
        const addr = this.server!.address() as net.AddressInfo;
        this.port = addr.port;
        resolve();
      });
    });
    return this.port;
  }

  public async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server!.close(() => resolve()));
    this.server = null;
  }
}

interface ScenarioOutcome {
  id: number;
  name: string;
  passed: boolean;
  detail: string;
}

const outcomes: ScenarioOutcome[] = [];

async function runCheck(id: number, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    outcomes.push({ id, name, passed: true, detail: 'PASS' });
  } catch (err: any) {
    outcomes.push({ id, name, passed: false, detail: err?.message || String(err) });
  }
}

function clearSmtpEnv() {
  delete process.env.EMAIL_PROVIDER;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_USERNAME;
  delete process.env.SMTP_PASSWORD;
  delete process.env.SMTP_ENCRYPTION;
  delete process.env.SMTP_ALLOW_LOCAL_TEST_TLS;
  delete process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET;
  delete process.env.SMTP_FROM_EMAIL;
  delete process.env.SMTP_FROM_NAME;
  delete process.env.SMTP_REPLY_TO;
}

async function main() {
  notificationRouter.resetStateForTests();
  resetSecurityStoresForTests();
  setSmtpTransportFactoryForTests(null);
  resetSmtpTransportCache();
  clearSmtpEnv();

  const smtpServer = new EphemeralSmtpServer();
  const port = await smtpServer.start();

  try {
    // 1. Missing SMTP configuration cleanly reports NOT_CONFIGURED and never crashes workflows
    await runCheck(1, 'Unconfigured SMTP reports NOT_CONFIGURED and fails gracefully without throwing', async () => {
      const check = await verifyTruehostSmtpConnection(true);
      assert.equal(check.snapshot.status, 'NOT_CONFIGURED');
      assert.equal(check.verification.smtp_connection, 'Not Configured');

      const out = await sendTransactionalEmail({
        event: 'auth_password_reset',
        recipient: 'patient@example.com',
        payload: {
          recipient_name: 'Tester',
          action_url: 'https://www.afyaconnect.co.ke/reset-password',
        },
      });
      assert.equal(out.ok, false);
      assert.equal(out.code, 'SMTP_NOT_CONFIGURED');
    });

    // 2. Startup env validator catches port/encryption mismatch without leaking SMTP_PASSWORD
    await runCheck(2, 'Startup validator warns on SMTP 465/STARTTLS mismatch and never exposes secrets', () => {
      process.env.EMAIL_PROVIDER = 'truehost_smtp';
      process.env.SMTP_HOST = 'mail.klinik.co.ke';
      process.env.SMTP_PORT = '465';
      process.env.SMTP_USERNAME = 'info@klinik.co.ke';
      process.env.SMTP_PASSWORD = 'super-secret-password-value';
      process.env.SMTP_ENCRYPTION = 'STARTTLS';

      const report = envConfigManager.validateStartupEnvironment();
      const serialized = JSON.stringify(report);
      assert.ok(!serialized.includes('super-secret-password-value'), 'Secret leaked in startup report');
      assert.ok(report.warnings.some((w) => w.includes('465') && w.includes('SSL/TLS')));
      clearSmtpEnv();
      resetSmtpTransportCache();
    });

    // Configure local ephemeral SMTP server for live nodemailer wire tests
    process.env.EMAIL_PROVIDER = 'truehost_smtp';
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = String(port);
    process.env.SMTP_USERNAME = 'info@klinik.co.ke';
    process.env.SMTP_PASSWORD = 'ephemeral-test-password';
    process.env.SMTP_ENCRYPTION = 'STARTTLS';
    process.env.SMTP_ALLOW_LOCAL_TEST_TLS = 'true';
    process.env.SMTP_FROM_EMAIL = 'info@klinik.co.ke';
    process.env.SMTP_FROM_NAME = 'AfyaConnect | Klinik';
    process.env.SMTP_REPLY_TO = 'support@klinik.co.ke';
    resetSmtpTransportCache();

    // 3. Real nodemailer SMTP AUTH verification succeeds against TCP server
    await runCheck(3, 'Truehost SMTP handshake + authentication succeeds over nodemailer transport', async () => {
      const verification = await notificationRouter.verifySmtpHealth(true);
      assert.equal(verification.status, 'CONNECTED');
      assert.equal(verification.smtp_connection, 'Connected');
      assert.equal(verification.smtp_authentication, 'Authenticated');
      assert.equal(verification.sender_identity, 'AfyaConnect | Klinik <info@klinik.co.ke>');
      assert.equal(verification.reply_to, 'support@klinik.co.ke');
    });

    // 4. MIME envelope/headers enforce central From, Reply-To, footer, XSS escaping, and CRLF stripping
    await runCheck(4, 'Outgoing MIME payload enforces From, Reply-To, footer, XSS escaping, and CRLF safety', async () => {
      smtpServer.messages = [];
      const res = await sendTransactionalEmail({
        event: 'facility_registration_received',
        profileType: 'facility',
        facilityId: 'fac-1',
        recipient: 'admin@testclinic.co.ke',
        payload: {
          admin_name: '<script>alert(1)</script>Dr. Jane',
          facility_name: 'Nairobi Care Clinic\r\nBcc: attacker@evil.test',
          facility_code: 'AFYA-808',
          portal_url: 'https://www.afyaconnect.co.ke',
        },
      });
      assert.equal(res.ok, true);
      assert.equal(smtpServer.messages.length, 1);

      const raw = smtpServer.messages[0].raw;
      const headerSection = raw.split(/\r?\n\r?\n/)[0] || '';
      const normalizedRaw = raw.replace(/=\r?\n/g, '').replace(/\r?\n\s+/g, ' ');
      assert.match(headerSection, /From:\s*"?AfyaConnect \| Klinik"?\s*<info@klinik\.co\.ke>/i);
      assert.match(headerSection, /Reply-To:\s*support@klinik\.co\.ke/i);
      assert.ok(!/^Bcc:\s*attacker@evil\.test/im.test(headerSection), 'Header injection created a Bcc header');
      assert.ok(!normalizedRaw.includes('<script>alert(1)</script>'), 'XSS script tag was not escaped');
      assert.ok(normalizedRaw.includes('Operated by Klinik Telehealth Ltd.'));
      assert.ok(normalizedRaw.includes('Replies are directed to our support team at support@klinik.co.ke.'));
    });

    // 5. All transactional/auth email templates render safely with zero clinical PHI in subjects
    await runCheck(5, 'All email templates render cleanly with official footer and zero medication/diagnosis PHI in subjects', () => {
      const sensitiveTerms = /metformin|insulin|amoxicillin|hiv|diabetes|hypertension|diagnosis/i;
      const samplePayload: Record<string, string> = {
        recipient_name: 'Tester User',
        admin_name: 'Facility Admin',
        first_name: 'Tester',
        staff_name: 'Staff Member',
        practitioner_name: 'Dr. Test',
        facility_name: 'Test Medical Center',
        facility_code: 'AFPC-101',
        role_label: 'Pharmacist',
        verify_url: 'https://www.afyaconnect.co.ke/verify',
        invite_url: 'https://www.afyaconnect.co.ke/invite',
        action_url: 'https://www.afyaconnect.co.ke/reset-password',
        portal_url: 'https://www.afyaconnect.co.ke',
        inventory_url: 'https://www.afyaconnect.co.ke/inventory',
        report_url: 'https://www.afyaconnect.co.ke/reports',
        reset_url: 'https://www.afyaconnect.co.ke/reset-password',
        tracking_url: 'https://www.afyaconnect.co.ke/track',
        new_email: 'new@klinik.co.ke',
        changed_at: '2026-12-15 10:00 EAT',
        occurred_at: '2026-12-15 10:00 EAT',
        detected_at: '2026-12-15 10:00 EAT',
        item_name: 'Paracetamol 500mg',
        remaining_qty: '5',
        reorder_level: '20',
        receipt_number: 'POS-100',
        amount_kes: '1500',
        payment_method: 'M-Pesa',
        expiry_date: '2027-01-01',
        report_title: 'Monthly Pharmacy Summary',
        report_period: 'Dec 2026',
        period_label: 'December 2026',
        corporate_name: 'Klinik Corporate Wellness',
        scheme_code: 'CORP-100',
        total_orders: '10',
        total_kes: '1500',
        revenue_kes: '45000',
        review_note: 'Documents verified cleanly',
        pharmacy_address: 'Westlands, Nairobi',
        stage_label: 'Under Review',
        customer_name: 'Tester User',
        customer_phone: '0700000005',
        payment_channel_label: 'M-Pesa Paybill',
        original_tx_ref: 'ULF915NSKB',
        within_48h_label: 'Yes',
        next_action: 'Follow up with pharmacy within 24h',
        audit_timestamp: '2026-12-15T10:00:00Z',
        requested_documents: 'PPB Superintendent License',
        registration_number: 'KMPDC-9988',
        mode: 'PHYSICAL',
        reference_number: 'REF-1001',
        entity_type: 'Professional Centre',
        renewal_date: '2027-01-15',
        invoice_number: 'INV-2026-009',
        subsystem_name: 'Truehost SMTP',
        order_id: 'ORD-100',
        order_ref: 'ORD-100',
        ticket_ref: 'RX-100',
        booking_ref: 'BK-100',
        service_name: 'General Consultation',
        scheduled_time: '2026-12-16 09:00',
        schedule_label: '2026-12-16 09:00',
        consultation_mode: 'PHYSICAL',
        reason: 'Incomplete documentation',
        summary: 'Submitted for verification',
        rider_name: 'John Rider',
        rider_code: 'CR-10',
        fleet_name: 'AfyaConnect Fleet',
        pharmacy_name: 'Test Pharmacy',
        pharmacy_area: 'Westlands',
        dropoff_area: 'Kilimani',
        fee: '250',
        distance: '3 km',
        expiry_minutes: '10',
        pickup_eta: '15 mins',
        payout_ref: 'PAY-1',
        delivery_count: '8',
        pod_otp_hint: '123456',
        pod_status: 'VERIFIED',
        otp: '654321',
        device_label: 'Chrome Linux',
        actor_label: 'SuperAdmin',
        target_summary: 'Facility AFPC-101',
        title: 'Platform Notice',
        message_body: 'Scheduled system maintenance completed.',
        window_label: '02:00 - 02:30 EAT',
        impact_summary: 'No downtime expected',
        incident_summary: 'Gateway latency resolved',
        resolution_summary: 'Service restored',
        policy_title: 'Telehealth Policy Update',
        effective_date: '2027-01-01',
        invoice_ref: 'INV-2026-01',
        plan_name: 'Professional Centre',
        status_label: 'ACTIVE',
        alert_summary: 'Sign-in verification event',
        case_code: 'RET-100',
        category_label: 'Damaged Seal',
        resolution_requested: 'Replacement',
        refund_amount_kes: '850',
        summary_notes: 'Outer carton seal broken',
        rejection_reason: 'Prescription image blurry',
        item_summary: 'Prescription RX-100',
        payment_ref: 'MPESA123',
        previous_status: 'PENDING',
        new_status: 'APPROVED',
        practitioner_role: 'Medical Officer',
        patient_label: 'Tester',
        change_reason: 'Schedule conflict',
        required_items: 'Valid KMPDC License',
        document_summary: 'Facility & Superintendent License',
        onboarding_type: 'Facility Registration',
        entity_name: 'Test Medical Center',
        entity_code: 'AFPC-101',
        submitted_by: 'admin@testclinic.co.ke',
        notes: 'Awaiting SuperAdmin review',
        minutes_waiting: '18',
        ticket_status: 'PENDING_REVIEW',
        error_summary: 'Transient SMTP 421',
        affected_service: 'Notification Gateway',
        failed_count: '2',
      };

      for (const [key] of EMAIL_EVENTS_MAP.entries()) {
        const rendered = renderEmailTemplate(key, samplePayload);
        assert.equal(rendered.from, 'AfyaConnect | Klinik <info@klinik.co.ke>');
        assert.equal(rendered.replyTo, 'support@klinik.co.ke');
        assert.ok(rendered.html.includes('Operated by Klinik Telehealth Ltd.'), `${key} missing footer`);
        if (key !== 'low_stock_alert') {
          assert.ok(!sensitiveTerms.test(rendered.subject), `${key} subject leaked sensitive term: ${rendered.subject}`);
        }
      }
    });

    // 6. Permanent 550 SMTP rejection marks Permanently Failed and blocks retry; transient 421 retries & succeeds
    await runCheck(6, 'Permanent 5xx marks Permanently Failed (no retry) while transient 421 retries and succeeds', async () => {
      smtpServer.rejectRecipientPattern = /unknown-box@/;
      const permRes = await sendTransactionalEmail({
        event: 'auth_password_changed',
        recipient: 'unknown-box@example.com',
        payload: { recipient_name: 'Missing User', changed_at: '2026-12-15 10:00 EAT' },
      });
      assert.equal(permRes.ok, false);
      assert.equal(permRes.code, 'SMTP_550');

      const permRec = notificationRouter.getEmailNotifications().find((e) => e.id === permRes.id);
      assert.equal(permRec?.status, 'Permanently Failed');

      const refusedRetry = await notificationRouter.retryEmailNotification(permRes.id!);
      assert.equal(refusedRetry.ok, false);
      assert.equal(refusedRetry.code, 'PERMANENT_FAILURE_NO_RETRY');
      smtpServer.rejectRecipientPattern = null;

      // Transient 421 -> Retrying -> manual retry succeeds
      smtpServer.temporaryErrorOnce = true;
      const transRes = await sendTransactionalEmail({
        event: 'patient_payment_confirmed',
        recipient: 'patient@example.com',
        payload: {
          first_name: 'Tester 3',
          recipient_name: 'Tester 3',
          amount_kes: '1200',
          reference_number: 'ULF915NSKB',
          payment_ref: 'ULF915NSKB',
          service_name: 'Consultation',
        },
      });
      assert.equal(transRes.ok, false);
      const retryRec = notificationRouter.getEmailNotifications().find((e) => e.id === transRes.id);
      assert.equal(retryRec?.status, 'Retrying');

      const retryOut = await notificationRouter.retryEmailNotification(transRes.id!);
      assert.equal(retryOut.ok, true);
      const updatedRec = notificationRouter.getEmailNotifications().find((e) => e.id === transRes.id);
      assert.equal(updatedRec?.status, 'Sent');
      assert.equal(updatedRec?.attempt_count, 2);
    });

    // 7. Idempotency deduplicates duplicate transactional email triggers
    await runCheck(7, 'Idempotency key prevents duplicate transactional SMTP sends', async () => {
      const beforeCount = smtpServer.messages.length;
      const key = 'smtp-idem-order-901';
      const first = await sendTransactionalEmail({
        idempotencyKey: key,
        event: 'payment_confirmed',
        recipient: 'buyer@example.com',
        payload: {
          recipient_name: 'Buyer',
          amount_kes: '2500',
          order_ref: 'ORD-901',
          reference_number: 'MPESA901',
          payment_method: 'M-Pesa',
          payment_ref: 'MPESA901',
        },
      });
      const second = await sendTransactionalEmail({
        idempotencyKey: key,
        event: 'payment_confirmed',
        recipient: 'buyer@example.com',
        payload: {
          recipient_name: 'Buyer',
          amount_kes: '2500',
          order_ref: 'ORD-901',
          reference_number: 'MPESA901',
          payment_method: 'M-Pesa',
          payment_ref: 'MPESA901',
        },
      });
      assert.equal(first.ok, true);
      assert.equal(first.id, second.id);
      assert.equal(smtpServer.messages.length, beforeCount + 1);
    });

    // 8. HTTP API routes: Supabase Auth Send Email Hook HMAC + SuperAdmin endpoints + Facility tenant isolation
    await runCheck(8, 'Supabase Send Email Hook HMAC, SuperAdmin controls, and facility isolation enforce rules', async () => {
      const hookSecretRaw = Buffer.from('afyaconnect-supabase-hook-secret').toString('base64');
      process.env.SUPABASE_SEND_EMAIL_HOOK_SECRET = `v1,whsec_${hookSecretRaw}`;

      let activeUser: any = null;
      const app = express();
      app.use(
        express.json({
          verify: (req: any, _res, buf) => {
            req.rawBody = buf;
          },
        })
      );
      app.use((req: any, _res, next) => {
        if (activeUser) req.user = activeUser;
        next();
      });
      app.use(notificationFrameworkRouter);

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const apiPort = (server.address() as net.AddressInfo).port;
      const baseUrl = `http://127.0.0.1:${apiPort}`;

      try {
        // Unsigned hook rejected 401
        const unsignedRes = await fetch(`${baseUrl}/api/auth/supabase-send-email-hook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: { email: 'user@example.com' }, email_data: { email_action_type: 'recovery' } }),
        });
        assert.equal(unsignedRes.status, 401);

        // Signed hook dispatches recovery email via Truehost SMTP
        const beforeHookMsgs = smtpServer.messages.length;
        const hookBody = JSON.stringify({
          user: { id: 'u-supa-1', email: 'realuser@example.com', user_metadata: { full_name: 'Real User' } },
          email_data: {
            token_hash: 'tok_hash_abc123',
            email_action_type: 'recovery',
            redirect_to: 'https://www.afyaconnect.co.ke/reset-password',
          },
        });
        const whId = 'msg_supa_1';
        const whTs = String(Math.floor(Date.now() / 1000));
        const whSig = crypto
          .createHmac('sha256', Buffer.from(hookSecretRaw, 'base64'))
          .update(`${whId}.${whTs}.${hookBody}`)
          .digest('base64');

        const signedRes = await fetch(`${baseUrl}/api/auth/supabase-send-email-hook`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'webhook-id': whId,
            'webhook-timestamp': whTs,
            'webhook-signature': `v1,${whSig}`,
          },
          body: hookBody,
        });
        assert.equal(signedRes.status, 200);
        assert.equal(smtpServer.messages.length, beforeHookMsgs + 1);
        assert.match(smtpServer.messages[smtpServer.messages.length - 1].raw, /Reply-To:\s*support@klinik\.co\.ke/i);

        // SuperAdmin endpoints & immutable critical_auth_security_locked
        activeUser = { id: 'sa-1', role: 'superadmin', name: 'Klinik SuperAdmin', email: 'sa@klinik.co.ke' };
        const overviewRes = await fetch(`${baseUrl}/api/superadmin/email/overview?verify=true`);
        const overviewData: any = await overviewRes.json();
        assert.equal(overviewRes.status, 200);
        assert.equal(overviewData.smtp_verification.status, 'CONNECTED');
        assert.equal(overviewData.sender_identity.from_email, 'info@klinik.co.ke');
        assert.equal(overviewData.sender_identity.reply_to, 'support@klinik.co.ke');

        const lockAttemptRes = await fetch(`${baseUrl}/api/superadmin/email/config`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ critical_auth_security_locked: false, appointment_reminders_enabled: false }),
        });
        const lockAttemptData: any = await lockAttemptRes.json();
        assert.equal(lockAttemptRes.status, 200);
        assert.equal(lockAttemptData.settings.critical_auth_security_locked, true);
        assert.equal(lockAttemptData.settings.appointment_reminders_enabled, false);

        // Facility tenant isolation
        activeUser = { id: 'adm-2', role: 'centre_admin', pharmacy_id: 'fac-2', email: 'adm2@fac2.co.ke' };
        const crossTenantRes = await fetch(`${baseUrl}/api/facilities/fac-1/email-logs`);
        assert.equal(crossTenantRes.status, 403);

        activeUser = { id: 'adm-1', role: 'centre_admin', pharmacy_id: 'fac-1', email: 'adm1@fac1.co.ke' };
        const ownTenantRes = await fetch(`${baseUrl}/api/facilities/fac-1/email-logs`);
        const ownTenantData: any = await ownTenantRes.json();
        assert.equal(ownTenantRes.status, 200);
        assert.ok(ownTenantData.logs.length >= 1);
        assert.ok(ownTenantData.logs[0].recipient_email.includes('***@'));
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  } finally {
    clearSmtpEnv();
    resetSmtpTransportCache();
    setSmtpTransportFactoryForTests(null);
    await smtpServer.stop();
  }

  const passedCount = outcomes.filter((o) => o.passed).length;
  console.log(`\nAfyaConnect Truehost SMTP Email Framework Suite: ${passedCount}/${outcomes.length} checks passed.\n`);
  for (const o of outcomes) {
    console.log(`${o.passed ? '[PASS]' : '[FAIL]'} #${String(o.id).padStart(2, '0')} ${o.name}${o.passed ? '' : ` -> ${o.detail}`}`);
  }
  if (passedCount !== outcomes.length) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal SMTP verification error:', err);
  process.exit(1);
});
