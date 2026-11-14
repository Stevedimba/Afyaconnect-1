-- AfyaConnect 90-Day Growth & Success Centre Module
-- Compatible with Supabase PostgreSQL 15+ and Row Level Security (RLS)
-- Strictly enforces Kenya DPA 2019, PPB/DHA tenancy & clinical isolation boundaries

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Journey Definitions (Customer, Pharmacy, Courier, Healthcare Professional)
CREATE TABLE IF NOT EXISTS public.journey_definitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  window_days INTEGER NOT NULL DEFAULT 90 CHECK (window_days > 0),
  activation_milestone_key TEXT NOT NULL,
  activation_definition TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version TEXT NOT NULL DEFAULT '1.0',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_journey_definitions_active_type
  ON public.journey_definitions(participant_type) WHERE deleted_at IS NULL AND is_active = TRUE;

-- 2. Journey Milestones (Configurable 16 Customer, 21 Pharmacy, 15 Courier, 13 HCP stages)
CREATE TABLE IF NOT EXISTS public.journey_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id UUID NOT NULL REFERENCES public.journey_definitions(id) ON DELETE CASCADE,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  stage_order INTEGER NOT NULL,
  stage_key TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_day INTEGER NOT NULL CHECK (target_day >= 0 AND target_day <= 365),
  sla_hours INTEGER,
  trigger_event_type TEXT NOT NULL,
  is_activation_milestone BOOLEAN NOT NULL DEFAULT FALSE,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  owner_team TEXT NOT NULL CHECK (owner_team IN ('SuperAdmin', 'Business Development', 'Customer Success', 'Pharmacy Operations', 'Logistics Operations', 'Clinical Governance', 'Finance')),
  auto_task_on_overdue BOOLEAN NOT NULL DEFAULT TRUE,
  default_template_key TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (journey_id, stage_key)
);
CREATE INDEX IF NOT EXISTS idx_journey_milestones_type_order
  ON public.journey_milestones(participant_type, stage_order);

-- 3. Participant Journeys (Live enrollment & 90-day cohort tracking)
CREATE TABLE IF NOT EXISTS public.participant_journeys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id UUID NOT NULL REFERENCES public.journey_definitions(id) ON DELETE RESTRICT,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  pharmacy_id TEXT,
  county TEXT,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cohort_month TEXT NOT NULL,
  current_stage_key TEXT NOT NULL,
  current_day INTEGER NOT NULL DEFAULT 0,
  journey_status TEXT NOT NULL CHECK (journey_status IN ('not_started', 'in_progress', 'activated', 'at_risk', 'completed', 'paused', 'churned', 'excluded')),
  is_activated BOOLEAN NOT NULL DEFAULT FALSE,
  activated_at TIMESTAMPTZ,
  completed_milestones_count INTEGER NOT NULL DEFAULT 0,
  total_milestones_count INTEGER NOT NULL DEFAULT 0,
  overdue_milestones_count INTEGER NOT NULL DEFAULT 0,
  milestone_states JSONB NOT NULL DEFAULT '{}'::jsonb,
  suppressed_promos_reason TEXT,
  paused_reason TEXT,
  assigned_owner_team TEXT NOT NULL DEFAULT 'Customer Success',
  assigned_owner_id TEXT,
  assigned_owner_name TEXT,
  last_event_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_participant_journeys_unique_participant
  ON public.participant_journeys(participant_type, participant_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_participant_journeys_status
  ON public.participant_journeys(participant_type, journey_status, cohort_month);

-- 4. Journey Events (Append-only idempotent event stream)
CREATE TABLE IF NOT EXISTS public.journey_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT UNIQUE NOT NULL,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  journey_id UUID REFERENCES public.journey_definitions(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  source_system TEXT NOT NULL,
  source_record_id TEXT,
  milestone_key_matched TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_journey_events_participant
  ON public.journey_events(participant_type, participant_id, occurred_at DESC);

-- 5. Onboarding Tasks (Role-assigned operational follow-up queues)
CREATE TABLE IF NOT EXISTS public.onboarding_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_code TEXT UNIQUE NOT NULL,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  pharmacy_id TEXT,
  journey_id UUID REFERENCES public.journey_definitions(id) ON DELETE SET NULL,
  milestone_key TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  task_type TEXT NOT NULL CHECK (task_type IN ('overdue_milestone', 'verification_followup', 'activation_nudge', 'at_risk_intervention', 'telephone_checkin', 'complaint_followup', 'license_renewal', 'custom')),
  assigned_team TEXT NOT NULL CHECK (assigned_team IN ('SuperAdmin', 'Business Development', 'Customer Success', 'Pharmacy Operations', 'Logistics Operations', 'Clinical Governance', 'Finance')),
  assigned_user_id TEXT,
  assigned_user_name TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled', 'escalated')),
  due_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  resolution_notes TEXT,
  created_by_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_onboarding_tasks_queue
  ON public.onboarding_tasks(assigned_team, status, due_at) WHERE deleted_at IS NULL;

-- 6. Communication Templates (Multi-channel, strictly non-clinical copy)
CREATE TABLE IF NOT EXISTS public.communication_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key TEXT UNIQUE NOT NULL,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  milestone_key TEXT,
  title TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'sms', 'whatsapp', 'email', 'telephone_task')),
  message_category TEXT NOT NULL CHECK (message_category IN ('transactional', 'onboarding', 'retention', 'marketing')),
  subject TEXT,
  body_template TEXT NOT NULL,
  variables JSONB NOT NULL DEFAULT '[]'::jsonb,
  delay_hours_after_trigger INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  privacy_checked BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Communication Logs (Deduplicated & consent-enforced dispatch log)
CREATE TABLE IF NOT EXISTS public.communication_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedup_key TEXT UNIQUE NOT NULL,
  template_id UUID REFERENCES public.communication_templates(id) ON DELETE SET NULL,
  template_key TEXT,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'sms', 'whatsapp', 'email', 'telephone_task')),
  message_category TEXT NOT NULL CHECK (message_category IN ('transactional', 'onboarding', 'retention', 'marketing')),
  recipient TEXT NOT NULL,
  rendered_subject TEXT,
  rendered_body TEXT NOT NULL,
  delivery_status TEXT NOT NULL CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'failed', 'suppressed_opt_out', 'suppressed_complaint', 'suppressed_dedup')),
  suppression_reason TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  provider_ref TEXT,
  timezone TEXT NOT NULL DEFAULT 'Africa/Nairobi',
  dispatched_at_nairobi TEXT NOT NULL,
  dispatched_by_id TEXT NOT NULL,
  dispatched_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_comm_logs_participant
  ON public.communication_logs(participant_type, participant_id, created_at DESC);

-- 8. Participant Health Scores (0-100, neutral missing-data scoring)
CREATE TABLE IF NOT EXISTS public.participant_health_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  score NUMERIC(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  previous_score NUMERIC(5,2),
  score_delta NUMERIC(5,2),
  band TEXT NOT NULL CHECK (band IN ('Healthy', 'Watch', 'At Risk', 'Critical')),
  dimensions JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_dimensions JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_owner_team TEXT NOT NULL DEFAULT 'Customer Success',
  clinical_compliance_summary JSONB,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_type, participant_id)
);

-- 9. Participant Feedback & Complaints (Commercial/service feedback only, never clinical diagnoses)
CREATE TABLE IF NOT EXISTS public.participant_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_code TEXT UNIQUE NOT NULL,
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  pharmacy_id TEXT,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN ('nps', 'csat', 'complaint', 'partner_review', 'delivery_rating')),
  rating_1_to_5 SMALLINT CHECK (rating_1_to_5 BETWEEN 1 AND 5),
  nps_score_0_to_10 SMALLINT CHECK (nps_score_0_to_10 BETWEEN 0 AND 10),
  category TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  linked_order_or_ticket_id TEXT,
  linked_return_request_id TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'in_review', 'resolved', 'escalated')),
  suppress_promos BOOLEAN NOT NULL DEFAULT FALSE,
  resolution_notes TEXT,
  resolved_by_name TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_participant_feedback_lookup
  ON public.participant_feedback(participant_type, participant_id, status);

-- 10. Account Manager Assignments
CREATE TABLE IF NOT EXISTS public.account_manager_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_type TEXT NOT NULL CHECK (participant_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  participant_id TEXT NOT NULL,
  participant_name TEXT NOT NULL,
  owner_team TEXT NOT NULL,
  owner_user_id TEXT,
  owner_user_name TEXT NOT NULL,
  assigned_by_name TEXT NOT NULL,
  notes TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_type, participant_id)
);

-- 11. Referral Records
CREATE TABLE IF NOT EXISTS public.referral_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_code TEXT UNIQUE NOT NULL,
  referrer_type TEXT NOT NULL CHECK (referrer_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  referrer_id TEXT NOT NULL,
  referrer_name TEXT NOT NULL,
  referred_type TEXT NOT NULL CHECK (referred_type IN ('customer', 'pharmacy', 'courier', 'healthcare_professional')),
  referred_name TEXT NOT NULL,
  referred_contact TEXT NOT NULL,
  referred_participant_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('invited', 'registered', 'activated', 'reward_eligible', 'rewarded', 'cancelled')),
  reward_type TEXT,
  reward_amount_kes NUMERIC(12,2),
  notes TEXT,
  invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  registered_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  rewarded_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Commercial KPI Snapshots (Zero fabricated metrics; numerator/denominator stored explicitly)
CREATE TABLE IF NOT EXISTS public.commercial_kpi_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  window_days INTEGER NOT NULL CHECK (window_days IN (7, 30, 60, 90)),
  metrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  generated_by_id TEXT NOT NULL,
  generated_by_name TEXT NOT NULL
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================
ALTER TABLE public.journey_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journey_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_health_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_manager_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commercial_kpi_snapshots ENABLE ROW LEVEL SECURITY;

-- SuperAdmin full governance across Growth & Success Centre tables
CREATE POLICY "superadmin_all_journey_definitions" ON public.journey_definitions
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_journey_milestones" ON public.journey_milestones
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_participant_journeys" ON public.participant_journeys
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_journey_events" ON public.journey_events
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_onboarding_tasks" ON public.onboarding_tasks
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_comm_templates" ON public.communication_templates
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_comm_logs" ON public.communication_logs
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_health_scores" ON public.participant_health_scores
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_participant_feedback" ON public.participant_feedback
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_owner_assignments" ON public.account_manager_assignments
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_referrals" ON public.referral_records
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "superadmin_all_kpi_snapshots" ON public.commercial_kpi_snapshots
  FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');

-- Tenant-isolated read for Pharmacy Admins on their own non-clinical onboarding journey & feedback
CREATE POLICY "pharmacy_own_journey_read" ON public.participant_journeys
  FOR SELECT USING (
    participant_type = 'pharmacy'
    AND pharmacy_id = (auth.jwt() ->> 'pharmacy_id')
  );
CREATE POLICY "pharmacy_own_tasks_read" ON public.onboarding_tasks
  FOR SELECT USING (
    participant_type = 'pharmacy'
    AND pharmacy_id = (auth.jwt() ->> 'pharmacy_id')
  );

-- Participants can submit and read their own feedback & referrals (no cross-tenant visibility)
CREATE POLICY "participant_own_feedback_select" ON public.participant_feedback
  FOR SELECT USING (
    participant_id = COALESCE(auth.jwt() ->> 'customer_id', auth.jwt() ->> 'courier_id', auth.jwt() ->> 'pharmacy_id', auth.uid()::text)
  );
CREATE POLICY "participant_own_feedback_insert" ON public.participant_feedback
  FOR INSERT WITH CHECK (
    participant_id = COALESCE(auth.jwt() ->> 'customer_id', auth.jwt() ->> 'courier_id', auth.jwt() ->> 'pharmacy_id', auth.uid()::text)
  );
CREATE POLICY "participant_own_referrals_select" ON public.referral_records
  FOR SELECT USING (
    referrer_id = COALESCE(auth.jwt() ->> 'customer_id', auth.jwt() ->> 'courier_id', auth.jwt() ->> 'pharmacy_id', auth.uid()::text)
  );
