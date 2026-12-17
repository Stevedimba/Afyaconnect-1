-- AfyaConnect Unified Patient Registration, Reception, Triage, SOAP Notes, Counselling & Roster Schema + RLS
-- Idempotent, backward-compatible migration preserving all existing production data.
-- Addresses Part A–M (§2–§21) of the AfyaConnect Clinical & Practitioner Specification.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. EXTEND EXISTING PATIENT REGISTRY COLUMNS SAFELY
-- ============================================================================
ALTER TABLE IF EXISTS public.patients
  ADD COLUMN IF NOT EXISTS gender_identity TEXT,
  ADD COLUMN IF NOT EXISTS id_document_type TEXT,
  ADD COLUMN IF NOT EXISTS national_id_number TEXT,
  ADD COLUMN IF NOT EXISTS nationality TEXT,
  ADD COLUMN IF NOT EXISTS alternative_phone TEXT,
  ADD COLUMN IF NOT EXISTS residential_location TEXT,
  ADD COLUMN IF NOT EXISTS sub_county_or_town TEXT,
  ADD COLUMN IF NOT EXISTS preferred_communication_channel TEXT DEFAULT 'sms',
  ADD COLUMN IF NOT EXISTS registration_source TEXT DEFAULT 'facility_reception',
  ADD COLUMN IF NOT EXISTS preferred_facility_id TEXT,
  ADD COLUMN IF NOT EXISTS is_minor_or_vulnerable BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS guardian_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS patient_reported_medical_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS identity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS merged_into_patient_id TEXT;

-- Granular multi-purpose patient consents & identity documents (§2.1, §2.4, §14)
CREATE TABLE IF NOT EXISTS public.patient_consents (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  purpose TEXT NOT NULL, -- patient_registration | personal_info_processing | clinical_consultation | professional_sharing | telehealth_consultation | communications_reminders | guardian_consent
  granted BOOLEAN NOT NULL DEFAULT FALSE,
  consent_version TEXT NOT NULL DEFAULT '2026.1',
  signatory_name TEXT NOT NULL,
  signatory_capacity TEXT NOT NULL DEFAULT 'patient', -- patient | guardian | authorised_representative
  capture_method TEXT NOT NULL DEFAULT 'digital_signature',
  captured_by_id TEXT,
  captured_by_name TEXT,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_patient_consents_patient ON public.patient_consents(patient_id, purpose);
CREATE INDEX IF NOT EXISTS idx_patient_consents_facility ON public.patient_consents(facility_id);

CREATE TABLE IF NOT EXISTS public.patient_identifiers (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  facility_id TEXT NOT NULL,
  identifier_type TEXT NOT NULL, -- national_id | passport | alien_id | birth_certificate | patient_number
  identifier_value_hash TEXT NOT NULL,
  masked_display TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by_id TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_patient_identifiers_hash ON public.patient_identifiers(identifier_value_hash);

-- ============================================================================
-- 2. PHYSICAL RECEPTION & SEPARATE OPERATIONAL QUEUES (§3, §7, §9)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.patient_checkins (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  service_track TEXT NOT NULL CHECK (service_track IN ('medical', 'counselling')),
  consultation_channel TEXT NOT NULL DEFAULT 'physical',
  queue_type TEXT NOT NULL CHECK (queue_type IN ('medical_reception', 'medical_triage', 'medical_consultation', 'counselling_reception', 'counselling_allocation')),
  patient_id TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  patient_number TEXT NOT NULL DEFAULT '',
  appointment_id TEXT,
  appointment_reference TEXT,
  is_walk_in BOOLEAN NOT NULL DEFAULT FALSE,
  is_returning_patient BOOLEAN NOT NULL DEFAULT FALSE,
  requested_service TEXT NOT NULL,
  preferred_practitioner_id TEXT,
  assigned_practitioner_id TEXT,
  identity_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
  payment_method TEXT NOT NULL DEFAULT 'mpesa',
  payment_status TEXT NOT NULL DEFAULT 'Pending',
  payment_reference TEXT,
  payment_verified_source TEXT,
  amount_due_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_paid_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  operational_status TEXT NOT NULL,
  emergency_override_active BOOLEAN NOT NULL DEFAULT FALSE,
  minimal_reception_instruction TEXT,
  checked_in_by_id TEXT NOT NULL,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  triage_id TEXT,
  encounter_id TEXT,
  status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_patient_checkins_facility_queue ON public.patient_checkins(facility_id, queue_type, operational_status);
CREATE INDEX IF NOT EXISTS idx_patient_checkins_patient ON public.patient_checkins(patient_id);

-- ============================================================================
-- 3. CLINICAL INTAKE TRIAGE, REASSESSMENTS & EMERGENCY ESCALATION (§4)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.clinical_triage_assessments (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  checkin_id TEXT REFERENCES public.patient_checkins(id) ON DELETE SET NULL,
  appointment_id TEXT,
  encounter_reference TEXT UNIQUE NOT NULL,
  arrival_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  triage_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  triage_officer_id TEXT NOT NULL,
  triage_officer_name TEXT NOT NULL,
  professional_designation TEXT NOT NULL,
  consultation_type TEXT NOT NULL DEFAULT 'Medical Consultation',
  visit_origin TEXT NOT NULL DEFAULT 'scheduled_appointment',
  presenting_complaint JSONB NOT NULL DEFAULT '{}'::jsonb,
  vital_observations JSONB NOT NULL DEFAULT '[]'::jsonb,
  calculated_bmi NUMERIC(6, 2),
  initial_clinical_assessment JSONB NOT NULL DEFAULT '{}'::jsonb,
  decision_support_alerts JSONB NOT NULL DEFAULT '[]'::jsonb,
  urgency_category TEXT NOT NULL CHECK (urgency_category IN ('Emergency', 'Very Urgent', 'Urgent', 'Routine', 'Reassessment Required')),
  handover JSONB,
  document_status TEXT NOT NULL DEFAULT 'draft' CHECK (document_status IN ('draft', 'pending_signoff', 'signed', 'amended_addendum')),
  signed_at TIMESTAMPTZ,
  signed_by_id TEXT,
  addenda JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NOT NULL,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_triage_facility_urgency ON public.clinical_triage_assessments(facility_id, urgency_category);
CREATE INDEX IF NOT EXISTS idx_triage_patient ON public.clinical_triage_assessments(patient_id);

CREATE TABLE IF NOT EXISTS public.clinical_triage_reassessments (
  id TEXT PRIMARY KEY,
  triage_assessment_id TEXT NOT NULL REFERENCES public.clinical_triage_assessments(id) ON DELETE RESTRICT,
  facility_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  reassessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  new_observations JSONB NOT NULL DEFAULT '[]'::jsonb,
  clinical_findings_update TEXT NOT NULL DEFAULT '',
  previous_urgency TEXT NOT NULL,
  updated_urgency TEXT NOT NULL CHECK (updated_urgency IN ('Emergency', 'Very Urgent', 'Urgent', 'Routine', 'Reassessment Required')),
  reason_for_reassessment TEXT NOT NULL,
  action_taken TEXT NOT NULL,
  responsible_professional_id TEXT NOT NULL,
  responsible_professional_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_triage_reassessments_parent ON public.clinical_triage_reassessments(triage_assessment_id);

CREATE TABLE IF NOT EXISTS public.clinical_triage_escalations (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  checkin_id TEXT,
  triage_assessment_id TEXT,
  appointment_id TEXT,
  bypassed_registration BOOLEAN NOT NULL DEFAULT FALSE,
  bypassed_payment BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_reason TEXT NOT NULL,
  clinical_indicators JSONB NOT NULL DEFAULT '[]'::jsonb,
  escalated_to_practitioner_id TEXT,
  response_team_notified_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  actions_taken TEXT NOT NULL,
  referral_or_transfer_record TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  triggered_by_id TEXT NOT NULL,
  escalated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_triage_escalations_facility ON public.clinical_triage_escalations(facility_id, status);

-- ============================================================================
-- 4. STRUCTURED MEDICAL SOAP NOTES (§5, §12)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.clinical_soap_notes (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  practitioner_id TEXT NOT NULL,
  practitioner_name TEXT NOT NULL,
  practitioner_designation TEXT NOT NULL,
  appointment_id TEXT,
  encounter_reference TEXT UNIQUE NOT NULL,
  triage_assessment_id TEXT,
  consultation_date_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consultation_type TEXT NOT NULL DEFAULT 'Outpatient Consultation',
  consultation_channel TEXT NOT NULL CHECK (consultation_channel IN ('physical', 'video', 'phone', 'chat')),
  template_used TEXT,
  subjective JSONB NOT NULL DEFAULT '{}'::jsonb,
  objective JSONB NOT NULL DEFAULT '{}'::jsonb,
  channel_specific JSONB NOT NULL DEFAULT '{}'::jsonb,
  assessment JSONB NOT NULL DEFAULT '{}'::jsonb,
  plan JSONB NOT NULL DEFAULT '{}'::jsonb,
  document_status TEXT NOT NULL DEFAULT 'draft' CHECK (document_status IN ('draft', 'pending_signoff', 'signed', 'amended_addendum')),
  signed_at TIMESTAMPTZ,
  signed_by_id TEXT,
  addenda JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT NOT NULL,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_soap_notes_facility_patient ON public.clinical_soap_notes(facility_id, patient_id);
CREATE INDEX IF NOT EXISTS idx_soap_notes_practitioner ON public.clinical_soap_notes(practitioner_id);

-- ============================================================================
-- 5. DISTINCT COUNSELLING SESSIONS, SCREENINGS, PREFERENCES & DUTY ROSTERS (§6, §7)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.counselling_clinical_notes (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  counsellor_id TEXT NOT NULL,
  counsellor_name TEXT NOT NULL,
  professional_designation TEXT NOT NULL,
  appointment_id TEXT,
  encounter_reference TEXT UNIQUE NOT NULL,
  session_date_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  session_number INTEGER NOT NULL DEFAULT 1,
  consultation_channel TEXT NOT NULL CHECK (consultation_channel IN ('physical', 'video', 'phone', 'chat')),
  session_duration_minutes INTEGER NOT NULL DEFAULT 50,
  referral_source TEXT,
  session_type TEXT NOT NULL,
  note_category TEXT NOT NULL CHECK (note_category IN ('initial_assessment', 'progress_note', 'closure_discharge')),
  initial_assessment JSONB,
  mental_status_observations JSONB,
  screening_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_safeguarding JSONB,
  formulation JSONB,
  smart_goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  interventions_applied JSONB NOT NULL DEFAULT '[]'::jsonb,
  progress_note JSONB,
  closure_discharge JSONB,
  channel_adaptation JSONB,
  private_process_notes TEXT,
  approved_client_facing_plan TEXT,
  document_status TEXT NOT NULL DEFAULT 'draft' CHECK (document_status IN ('draft', 'pending_signoff', 'signed', 'amended_addendum')),
  signed_at TIMESTAMPTZ,
  signed_by_id TEXT,
  addenda JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_counselling_notes_facility_client ON public.counselling_clinical_notes(facility_id, client_id);
CREATE INDEX IF NOT EXISTS idx_counselling_notes_counsellor ON public.counselling_clinical_notes(counsellor_id);

CREATE TABLE IF NOT EXISTS public.counselling_screenings (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  session_note_id TEXT,
  appointment_id TEXT,
  tool_name TEXT NOT NULL CHECK (tool_name IN ('PHQ-9', 'GAD-7', 'WHO-5', 'PCL-5')),
  tool_version TEXT NOT NULL,
  administration_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responses JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_score NUMERIC(8, 2) NOT NULL DEFAULT 0,
  interpretation_band TEXT NOT NULL,
  practitioner_comments TEXT,
  recommended_action TEXT,
  follow_up_assessment_date TEXT,
  administered_by_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_counselling_screenings_client ON public.counselling_screenings(facility_id, client_id);

CREATE TABLE IF NOT EXISTS public.counselling_client_preferences (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  selection_mode TEXT NOT NULL DEFAULT 'no_preference',
  preferred_counsellor_id TEXT,
  previous_counsellor_id TEXT,
  preferred_gender TEXT NOT NULL DEFAULT 'No preference',
  preferred_age_bracket TEXT NOT NULL DEFAULT 'No preference',
  preferred_languages JSONB NOT NULL DEFAULT '["English"]'::jsonb,
  specialisations JSONB NOT NULL DEFAULT '[]'::jsonb,
  optional_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by_id TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, client_id)
);

CREATE TABLE IF NOT EXISTS public.counselling_duty_rosters (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  counsellor_id TEXT NOT NULL,
  counsellor_name TEXT NOT NULL,
  professional_designation TEXT NOT NULL,
  gender TEXT,
  age_bracket TEXT,
  languages JSONB NOT NULL DEFAULT '["English"]'::jsonb,
  specialisations JSONB NOT NULL DEFAULT '[]'::jsonb,
  working_days JSONB NOT NULL DEFAULT '[1,2,3,4,5]'::jsonb,
  working_hours_start TEXT NOT NULL DEFAULT '08:00',
  working_hours_end TEXT NOT NULL DEFAULT '17:00',
  break_windows JSONB NOT NULL DEFAULT '[]'::jsonb,
  leave_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  max_daily_sessions INTEGER NOT NULL DEFAULT 6,
  channel_availability JSONB NOT NULL DEFAULT '{"physical":true,"video":true,"phone":true,"chat":true}'::jsonb,
  duty_status TEXT NOT NULL DEFAULT 'On Duty',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, counsellor_id)
);

-- ============================================================================
-- 6. LEAST-PRIVILEGE ROW LEVEL SECURITY POLICIES (§15)
-- ============================================================================
ALTER TABLE public.patient_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_identifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_triage_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_triage_reassessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_triage_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_soap_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counselling_clinical_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counselling_screenings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counselling_client_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counselling_duty_rosters ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Receptionists, Intake & Clinical roles scoped strictly by facility_id
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'patient_consents' AND policyname = 'patient_consents_isolation') THEN
    CREATE POLICY patient_consents_isolation ON public.patient_consents
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
        OR patient_id = public.afyaconnect_current_user_id()
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'patient_checkins' AND policyname = 'patient_checkins_facility_isolation') THEN
    CREATE POLICY patient_checkins_facility_isolation ON public.patient_checkins
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
        OR patient_id = public.afyaconnect_current_user_id()
      );
  END IF;

  -- Triage: BLOCK receptionists & non-clinical admins from creating/modifying clinical triage
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'clinical_triage_assessments' AND policyname = 'triage_clinical_only') THEN
    CREATE POLICY triage_clinical_only ON public.clinical_triage_assessments
      FOR ALL TO authenticated
      USING (
        (
          facility_id = public.afyaconnect_current_facility_id()
          AND public.afyaconnect_current_role() IN ('clinical_director', 'intake_officer', 'professional', 'clinical_support_assistant')
        )
        OR public.afyaconnect_current_role() = 'superadmin'
        OR patient_id = public.afyaconnect_current_user_id()
      )
      WITH CHECK (
        facility_id = public.afyaconnect_current_facility_id()
        AND public.afyaconnect_current_role() IN ('clinical_director', 'intake_officer', 'professional', 'clinical_support_assistant')
      );
  END IF;

  -- Medical SOAP Notes: Clinical roles ONLY (never receptionists or non-clinical centre admins)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'clinical_soap_notes' AND policyname = 'soap_notes_clinical_isolation') THEN
    CREATE POLICY soap_notes_clinical_isolation ON public.clinical_soap_notes
      FOR ALL TO authenticated
      USING (
        (
          facility_id = public.afyaconnect_current_facility_id()
          AND public.afyaconnect_current_role() IN ('clinical_director', 'professional')
        )
        OR public.afyaconnect_current_role() = 'superadmin'
      )
      WITH CHECK (
        facility_id = public.afyaconnect_current_facility_id()
        AND public.afyaconnect_current_role() IN ('clinical_director', 'professional')
      );
  END IF;

  -- Counselling Notes: Strict isolation to assigned counsellor / clinical counselling manager (never receptionist, admin, or unrelated staff)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'counselling_clinical_notes' AND policyname = 'counselling_notes_strict_confidentiality') THEN
    CREATE POLICY counselling_notes_strict_confidentiality ON public.counselling_clinical_notes
      FOR ALL TO authenticated
      USING (
        facility_id = public.afyaconnect_current_facility_id()
        AND (
          public.afyaconnect_current_role() IN ('clinical_counselling_manager', 'clinical_director')
          OR (public.afyaconnect_current_role() = 'professional' AND counsellor_id = public.afyaconnect_current_user_id())
        )
      )
      WITH CHECK (
        facility_id = public.afyaconnect_current_facility_id()
        AND public.afyaconnect_current_role() IN ('clinical_counselling_manager', 'professional')
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'counselling_duty_rosters' AND policyname = 'counselling_roster_facility_read') THEN
    CREATE POLICY counselling_roster_facility_read ON public.counselling_duty_rosters
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      );
  END IF;
END $$;
