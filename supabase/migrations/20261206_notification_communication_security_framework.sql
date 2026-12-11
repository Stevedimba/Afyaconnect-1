-- ==============================================================================
-- AfyaConnect Complete Notification, Communication & Security Framework Migration
-- ==============================================================================
-- SAFE & ADDITIVE: Uses CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS.
-- Preserves all existing Supabase Auth users, facilities, patients, and records.
-- ==============================================================================

-- 1. Notification Templates (27 Email, 13 SMS, 13 WhatsApp across 3 profile themes)
CREATE TABLE IF NOT EXISTS public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL,
  profile_type TEXT NOT NULL CHECK (profile_type IN ('facility', 'patient', 'courier', 'global')),
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
  subject TEXT,
  content TEXT NOT NULL,
  is_mandatory BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_key, profile_type, channel)
);

CREATE INDEX IF NOT EXISTS idx_notification_templates_lookup
  ON public.notification_templates(event_key, profile_type, channel);

-- 2. Notification Logs (Strictly redacted — never stores OTPs, passwords, secrets, or clinical PHI)
CREATE TABLE IF NOT EXISTS public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id TEXT UNIQUE NOT NULL,
  user_id TEXT,
  profile_type TEXT NOT NULL CHECK (profile_type IN ('facility', 'patient', 'courier', 'global')),
  role TEXT,
  facility_id TEXT,
  event_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
  recipient_reference TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_message_id TEXT,
  status TEXT NOT NULL CHECK (
    status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'blocked', 'test_simulated')
  ),
  error_message TEXT,
  cost NUMERIC(10, 4) NOT NULL DEFAULT 0,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_facility
  ON public.notification_logs(facility_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_logs_event_status
  ON public.notification_logs(event_key, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_logs_provider_msg
  ON public.notification_logs(provider_message_id);

-- 3. Durable Notification Queue (Atomic job claiming, retry backoff, dead-letter)
CREATE TABLE IF NOT EXISTS public.notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id TEXT UNIQUE NOT NULL,
  idempotency_key TEXT UNIQUE,
  event_key TEXT NOT NULL,
  profile_type TEXT NOT NULL CHECK (profile_type IN ('facility', 'patient', 'courier', 'global')),
  role TEXT,
  facility_id TEXT,
  corporate_id TEXT,
  recipient_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'whatsapp')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('HIGH', 'NORMAL', 'LOW')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'processing', 'sent', 'delivered', 'failed', 'dead_letter', 'blocked')
  ),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  scheduled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  locked_by TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_queue_claim
  ON public.notification_queue(status, priority, scheduled_at ASC);

-- 4. Consent Audit Logs (Immutable historical record of every consent change)
CREATE TABLE IF NOT EXISTS public.consent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  consent_type TEXT NOT NULL CHECK (
    consent_type IN ('marketing_email', 'marketing_sms', 'marketing_whatsapp', 'research_consent')
  ),
  consent_value BOOLEAN NOT NULL,
  consent_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consent_source TEXT NOT NULL DEFAULT 'account_settings',
  policy_version TEXT NOT NULL DEFAULT 'v2.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consent_logs_user
  ON public.consent_logs(user_id, consent_timestamp DESC);

-- 5. User Communication Preferences (All marketing & research defaults strictly FALSE)
CREATE TABLE IF NOT EXISTS public.user_communication_preferences (
  user_id TEXT PRIMARY KEY,
  email TEXT,
  phone TEXT,
  marketing_email BOOLEAN NOT NULL DEFAULT FALSE,
  marketing_sms BOOLEAN NOT NULL DEFAULT FALSE,
  marketing_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
  research_consent BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Extend existing patients table if present (non-destructive, additive only)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'patients'
  ) THEN
    ALTER TABLE public.patients
      ADD COLUMN IF NOT EXISTS marketing_email BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS marketing_sms BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS marketing_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS research_consent BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
END $$;

-- 6. Single-Use Signed Verification & Unsubscribe Tokens (Stores SHA-256 hash only)
CREATE TABLE IF NOT EXISTS public.notification_verification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT UNIQUE NOT NULL,
  token_type TEXT NOT NULL CHECK (
    token_type IN ('patient_verify', 'facility_verify', 'staff_invite', 'courier_invite', 'password_reset', 'unsubscribe')
  ),
  user_id TEXT,
  email TEXT,
  facility_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_tokens_hash
  ON public.notification_verification_tokens(token_hash);

-- 7. Hashed OTP Records (Never stores plaintext OTP; enforces single-channel lock & brute-force cap)
CREATE TABLE IF NOT EXISTS public.notification_otp_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'email', 'whatsapp')),
  purpose TEXT NOT NULL,
  profile_type TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_otp_identifier
  ON public.notification_otp_records(identifier, purpose, created_at DESC);

-- 8. Server-Side Rate Limiting Windows (Atomic per email/phone + profile + event)
CREATE TABLE IF NOT EXISTS public.notification_rate_limits (
  limit_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cooldown_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Provider Health & Telemetry Snapshots (No credentials stored)
CREATE TABLE IF NOT EXISTS public.notification_provider_health (
  provider TEXT PRIMARY KEY CHECK (provider IN ('resend', 'mobilesasa', 'whatsapp_cloud')),
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NOT_CONFIGURED' CHECK (
    status IN ('CONNECTED', 'NOT_CONFIGURED', 'FAILED', 'PENDING_VERIFICATION')
  ),
  last_health_check_at TIMESTAMPTZ,
  last_submission_at TIMESTAMPTZ,
  last_callback_at TIMESTAMPTZ,
  last_error TEXT,
  failed_count INTEGER NOT NULL DEFAULT 0,
  estimated_cost_kes NUMERIC(10, 4) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Delivery Assignment Acceptance Windows (Strict 5-minute courier acceptance expiry)
CREATE TABLE IF NOT EXISTS public.delivery_assignment_windows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL,
  courier_id TEXT NOT NULL,
  facility_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'rejected', 'expired', 'reassigned')
  ),
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, courier_id)
);

-- ==============================================================================
-- Row Level Security (RLS) & Tenant Isolation Policies
-- ==============================================================================
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_communication_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_verification_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_otp_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_provider_health ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignment_windows ENABLE ROW LEVEL SECURITY;

-- SuperAdmin / Service-role governance policies + Strict facility isolation
DROP POLICY IF EXISTS p_notification_logs_isolation ON public.notification_logs;
CREATE POLICY p_notification_logs_isolation ON public.notification_logs
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR (
      facility_id IS NOT NULL
      AND facility_id = COALESCE((auth.jwt() -> 'app_metadata' ->> 'facility_id'), '')
    )
    OR (
      user_id IS NOT NULL
      AND user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS p_consent_logs_owner ON public.consent_logs;
CREATE POLICY p_consent_logs_owner ON public.consent_logs
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR user_id = auth.uid()::text
  );

DROP POLICY IF EXISTS p_comm_prefs_owner ON public.user_communication_preferences;
CREATE POLICY p_comm_prefs_owner ON public.user_communication_preferences
  FOR ALL USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR user_id = auth.uid()::text
  )
  WITH CHECK (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR user_id = auth.uid()::text
  );

DROP POLICY IF EXISTS p_templates_read ON public.notification_templates;
CREATE POLICY p_templates_read ON public.notification_templates
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
  );

DROP POLICY IF EXISTS p_provider_health_superadmin ON public.notification_provider_health;
CREATE POLICY p_provider_health_superadmin ON public.notification_provider_health
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
  );
