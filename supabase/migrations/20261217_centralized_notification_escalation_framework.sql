-- ==============================================================================
-- AfyaConnect Centralized Notification, Alert & Escalation Framework Migration
-- ==============================================================================
-- SAFE & ADDITIVE ONLY: Preserves all existing tables, auth users, and data.
-- ==============================================================================

-- 1. Real-Time In-App Notifications Store (with SLA, Acknowledgement & Escalation)
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  facility_id TEXT,
  recipient_user_id TEXT,
  recipient_role TEXT NOT NULL DEFAULT 'all',
  recipient_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  recipient_professional_id TEXT,
  event_type TEXT NOT NULL DEFAULT 'system_info',
  category TEXT NOT NULL DEFAULT 'System Alerts' CHECK (
    category IN ('Consultations', 'Pharmacy', 'Therapy', 'Payments', 'System Alerts')
  ),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (
    priority IN ('CRITICAL', 'HIGH', 'NORMAL', 'LOW')
  ),
  related_entity_type TEXT,
  related_entity_id TEXT,
  reference_number TEXT,
  action_url TEXT,
  target_tab TEXT,
  lifecycle_status TEXT NOT NULL DEFAULT 'NEW',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by_id TEXT,
  acknowledged_by_name TEXT,
  dismissed_at TIMESTAMPTZ,
  dismissed_by_id TEXT,
  escalated_level INTEGER NOT NULL DEFAULT 0,
  escalated_at TIMESTAMPTZ,
  next_escalation_at TIMESTAMPTZ,
  sla_due_at TIMESTAMPTZ,
  idempotency_key TEXT UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_facility_created
  ON public.notifications(facility_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_user
  ON public.notifications(recipient_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unack_escalation
  ON public.notifications(acknowledged_at, next_escalation_at)
  WHERE acknowledged_at IS NULL;

-- 2. Granular Delivery & SMS DLR Logs (including cost_kes, retry attempts, ACCEPTED/SENT/DELIVERED/FAILED)
CREATE TABLE IF NOT EXISTS public.notification_delivery_logs (
  id TEXT PRIMARY KEY,
  notification_id TEXT,
  facility_id TEXT,
  event_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'sms', 'email', 'whatsapp')),
  provider TEXT NOT NULL DEFAULT 'mobilesasa',
  recipient TEXT NOT NULL,
  recipient_masked TEXT NOT NULL,
  delivery_status TEXT NOT NULL CHECK (
    delivery_status IN ('QUEUED', 'ACCEPTED', 'SENT', 'DELIVERED', 'FAILED', 'DEAD_LETTER', 'SIMULATED_TEST', 'BLOCKED', 'RATE_LIMITED', 'SKIPPED_CONSENT')
  ),
  provider_reference TEXT,
  attempt_number INTEGER NOT NULL DEFAULT 1,
  cost_kes NUMERIC(10, 4) NOT NULL DEFAULT 0,
  error_code TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_delivery_logs_created
  ON public.notification_delivery_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_delivery_logs_provider_ref
  ON public.notification_delivery_logs(provider_reference);
CREATE INDEX IF NOT EXISTS idx_notif_delivery_logs_facility
  ON public.notification_delivery_logs(facility_id, channel, delivery_status);

-- 3. Facility Notification & Escalation Settings
CREATE TABLE IF NOT EXISTS public.facility_notification_settings (
  facility_id TEXT PRIMARY KEY,
  facility_name TEXT,
  sms_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sound_alert_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  primary_contact_user_id TEXT,
  primary_contact_name TEXT,
  primary_contact_phone TEXT,
  primary_contact_email TEXT,
  secondary_contact_user_id TEXT,
  secondary_contact_name TEXT,
  secondary_contact_phone TEXT,
  secondary_contact_email TEXT,
  sms_recipient_phones JSONB NOT NULL DEFAULT '[]'::jsonb,
  in_app_recipient_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  category_toggles JSONB NOT NULL DEFAULT '{}'::jsonb,
  per_doctor_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  escalation_override JSONB,
  updated_by_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. SuperAdmin Configurable Escalation Rules
CREATE TABLE IF NOT EXISTS public.notification_escalation_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  event_category TEXT NOT NULL DEFAULT 'Consultations',
  priority_filter TEXT NOT NULL DEFAULT 'ALL' CHECK (priority_filter IN ('ALL', 'CRITICAL', 'HIGH')),
  reminder_minutes INTEGER NOT NULL DEFAULT 5,
  secondary_minutes INTEGER NOT NULL DEFAULT 10,
  admin_escalation_minutes INTEGER NOT NULL DEFAULT 15,
  max_escalations INTEGER NOT NULL DEFAULT 3,
  sms_on_escalation BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.notification_escalation_rules (
  id, name, event_category, priority_filter, reminder_minutes, secondary_minutes, admin_escalation_minutes, max_escalations, sms_on_escalation, is_active
)
VALUES
  ('esc-rule-consultations', 'Consultation Ticket SLA Escalation', 'Consultations', 'ALL', 5, 10, 15, 3, TRUE, TRUE),
  ('esc-rule-urgent', 'Urgent & Crisis Immediate Escalation', 'ALL', 'CRITICAL', 2, 5, 10, 3, TRUE, TRUE),
  ('esc-rule-pharmacy', 'Pharmacy Ticket SLA Escalation', 'Pharmacy', 'HIGH', 10, 20, 30, 3, TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 5. Escalation History Records
CREATE TABLE IF NOT EXISTS public.notification_escalations (
  id TEXT PRIMARY KEY,
  notification_id TEXT NOT NULL,
  facility_id TEXT,
  event_key TEXT,
  reference_number TEXT,
  escalation_level INTEGER NOT NULL,
  target_role TEXT NOT NULL,
  target_user_id TEXT,
  target_phone_masked TEXT,
  channel TEXT NOT NULL,
  reason TEXT NOT NULL,
  sms_log_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_escalations_notif
  ON public.notification_escalations(notification_id, escalation_level);

-- 6. User Personal Notification Preferences (Sound, Banner, Category toggles)
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id TEXT PRIMARY KEY,
  sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  banner_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  in_app_categories JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Additive columns on notification_templates if already created
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'notification_templates'
  ) THEN
    ALTER TABLE public.notification_templates
      ADD COLUMN IF NOT EXISTS template_name TEXT,
      ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'transactional',
      ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'NORMAL',
      ADD COLUMN IF NOT EXISTS is_editable BOOLEAN NOT NULL DEFAULT TRUE;
  END IF;
END $$;

-- 8. Row Level Security & Realtime Publication
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_delivery_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_notification_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_escalation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_notifications_tenant_isolation ON public.notifications;
CREATE POLICY p_notifications_tenant_isolation ON public.notifications
  FOR SELECT USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR (
      recipient_user_id IS NOT NULL
      AND recipient_user_id = auth.uid()::text
    )
    OR (
      facility_id IS NOT NULL
      AND facility_id = COALESCE((auth.jwt() -> 'app_metadata' ->> 'facility_id'), '')
    )
  );

DROP POLICY IF EXISTS p_facility_notif_settings_isolation ON public.facility_notification_settings;
CREATE POLICY p_facility_notif_settings_isolation ON public.facility_notification_settings
  FOR ALL USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR facility_id = COALESCE((auth.jwt() -> 'app_metadata' ->> 'facility_id'), '')
  );

DROP POLICY IF EXISTS p_notif_prefs_owner ON public.notification_preferences;
CREATE POLICY p_notif_prefs_owner ON public.notification_preferences
  FOR ALL USING (
    COALESCE((auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'superadmin'
    OR user_id = auth.uid()::text
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END IF;
END $$;
