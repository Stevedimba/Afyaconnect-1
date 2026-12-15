-- ==============================================================================
-- AfyaConnect Transactional Email Notification Framework (Truehost SMTP)
-- ==============================================================================
-- SAFE & ADDITIVE: Preserves all existing tables, auth users, and integrations.
-- ==============================================================================

-- 1. Central Transactional Email Audit & Delivery Table
CREATE TABLE IF NOT EXISTS public.email_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  recipient_user_id TEXT,
  facility_id TEXT,
  subject TEXT NOT NULL,
  template_name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'truehost_smtp',
  status TEXT NOT NULL DEFAULT 'Queued' CHECK (
    status IN ('Queued', 'Processing', 'Sent', 'Failed', 'Retrying', 'Permanently Failed')
  ),
  provider_message_id TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  last_error_code TEXT,
  last_error_message TEXT,
  idempotency_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_email_notifications_idempotency
  ON public.email_notifications(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_notifications_status_created
  ON public.email_notifications(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_notifications_facility_created
  ON public.email_notifications(facility_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_notifications_event_created
  ON public.email_notifications(event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_notifications_recipient_user
  ON public.email_notifications(recipient_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_notifications_created_desc
  ON public.email_notifications(created_at DESC);

-- 2. Platform & Facility Email Notification Configuration
CREATE TABLE IF NOT EXISTS public.email_notification_settings (
  scope_key TEXT PRIMARY KEY,
  facility_id TEXT,
  critical_auth_security_locked BOOLEAN NOT NULL DEFAULT TRUE,
  transactional_facility_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  transactional_practitioner_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  transactional_pharmacy_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  transactional_patient_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  appointment_reminders_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  billing_notices_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  platform_announcements_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  marketing_campaigns_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ops_alert_recipients JSONB NOT NULL DEFAULT '["support@klinik.co.ke"]'::jsonb,
  announcement_audience_roles JSONB NOT NULL DEFAULT '["admin","centre_admin","centre_owner","clinical_director"]'::jsonb,
  retention_days INTEGER NOT NULL DEFAULT 365,
  updated_by_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default platform configuration row safely
INSERT INTO public.email_notification_settings (
  scope_key,
  critical_auth_security_locked,
  ops_alert_recipients
)
VALUES (
  'platform_default',
  TRUE,
  '["support@klinik.co.ke"]'::jsonb
)
ON CONFLICT (scope_key) DO NOTHING;

-- 3. Safely allow 'truehost_smtp' in notification_provider_health if table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'notification_provider_health'
  ) THEN
    ALTER TABLE public.notification_provider_health
      DROP CONSTRAINT IF EXISTS notification_provider_health_provider_check;
    ALTER TABLE public.notification_provider_health
      ADD CONSTRAINT notification_provider_health_provider_check
      CHECK (provider IN ('truehost_smtp', 'resend', 'mobilesasa', 'whatsapp_cloud'));
  END IF;
END $$;

-- 4. Strict Row Level Security (RLS) & Tenant Isolation
ALTER TABLE public.email_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_notification_settings ENABLE ROW LEVEL SECURITY;

-- Only SuperAdmin can view all email logs; Facility Admins can view ONLY their facility's records;
-- Users can view their own non-sensitive notification records; NO public/anonymous access or client-side delivery-status updates.
DROP POLICY IF EXISTS p_email_notifications_select ON public.email_notifications;
CREATE POLICY p_email_notifications_select ON public.email_notifications
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR (
      facility_id IS NOT NULL
      AND facility_id = COALESCE(
        NULLIF((auth.jwt() -> 'app_metadata' ->> 'facility_id'), ''),
        NULLIF((auth.jwt() -> 'app_metadata' ->> 'pharmacy_id'), ''),
        ''
      )
      AND COALESCE((auth.jwt() -> 'app_metadata' ->> 'facility_role'), (auth.jwt() -> 'app_metadata' ->> 'role'), '')
        IN ('admin', 'centre_owner', 'centre_admin', 'clinical_director', 'pharmacy_admin', 'superadmin')
    )
    OR (
      recipient_user_id IS NOT NULL
      AND recipient_user_id = auth.uid()::text
    )
  );

DROP POLICY IF EXISTS p_email_settings_select ON public.email_notification_settings;
CREATE POLICY p_email_settings_select ON public.email_notification_settings
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR (
      facility_id IS NOT NULL
      AND facility_id = COALESCE(
        NULLIF((auth.jwt() -> 'app_metadata' ->> 'facility_id'), ''),
        NULLIF((auth.jwt() -> 'app_metadata' ->> 'pharmacy_id'), ''),
        ''
      )
    )
  );

DROP POLICY IF EXISTS p_email_settings_superadmin_write ON public.email_notification_settings;
CREATE POLICY p_email_settings_superadmin_write ON public.email_notification_settings
  FOR ALL USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
  )
  WITH CHECK (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
  );

-- 5. Retention Cleanup Helper Function (Archive/Purge records older than retention_days, preserving audit count)
CREATE OR REPLACE FUNCTION public.cleanup_expired_email_notifications(p_retention_days INTEGER DEFAULT 365)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_deleted INTEGER := 0;
BEGIN
  DELETE FROM public.email_notifications
  WHERE created_at < NOW() - make_interval(days => GREATEST(30, COALESCE(p_retention_days, 365)));
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;
