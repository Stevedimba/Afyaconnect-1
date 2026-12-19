-- =============================================================================
-- AfyaConnect Migration: Consultation Prescriptions, Safety Audit & Dispensing
-- Date: 2026-12-21
-- Purpose:
--   Additive, idempotent migration creating public.consultation_prescriptions
--   as the authoritative Supabase store for signed clinical prescriptions
--   (never storing pdf_base64 in Postgres), plus immutable dispensing events
--   and prescription safety audit logs.
--
-- Security Model:
--   - Row Level Security (RLS) is ENABLED on all tables below.
--   - ZERO anon policies exist on any table.
--   - public.consultation_prescriptions has NO anon or authenticated write
--     policies: all inserts, updates, and public verification lookups are
--     performed strictly server-side using SUPABASE_SERVICE_ROLE_KEY
--     (service_role bypasses RLS). Public /api/prescriptions/verify/:code
--     returns a masked, privacy-shielded summary (KDPA 2019).
--   - public.prescription_safety_audit_logs inserts are SERVICE_ROLE-ONLY.
--     Authenticated facility staff / superadmin may SELECT logs for their
--     own facility. No anon access.
--   - public.prescription_dispensing_events permits facility-scoped SELECT
--     and INSERT for authorised pharmacy roles (or service_role on server).
-- =============================================================================

-- 1. Consultation Prescriptions (authoritative signed clinical Rx table)
CREATE TABLE IF NOT EXISTS public.consultation_prescriptions (
  id TEXT PRIMARY KEY,
  prescription_reference TEXT UNIQUE NOT NULL,
  verification_code TEXT UNIQUE NOT NULL,
  appointment_id TEXT,
  appointment_number TEXT,
  facility_id TEXT,
  facility_name TEXT,
  facility_phone TEXT,
  facility_address TEXT,
  facility_license_number TEXT,
  facility_email TEXT,
  patient_id TEXT,
  patient_number TEXT,
  patient_name TEXT,
  patient_phone TEXT,
  patient_dob DATE,
  patient_sex TEXT,
  patient_weight_kg NUMERIC(6,2),
  patient_address TEXT,
  allergy_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
  patient_allergies JSONB NOT NULL DEFAULT '[]'::jsonb,
  allergy_verified_by TEXT,
  allergy_verified_at TIMESTAMPTZ,
  practitioner_id TEXT,
  practitioner_name TEXT,
  practitioner_qualifications TEXT,
  practitioner_category TEXT,
  practitioner_reg_number TEXT,
  practitioner_regulator TEXT,
  diagnosis_indication TEXT,
  general_instructions TEXT,
  patient_instructions TEXT,
  internal_notes TEXT,
  stewardship_override_reason TEXT,
  late_signing_reason TEXT,
  valid_until TIMESTAMPTZ,
  consultation_date DATE,
  medications JSONB NOT NULL DEFAULT '[]'::jsonb,
  practitioner_signature TEXT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  pdf_file_name TEXT,
  status TEXT NOT NULL DEFAULT 'issued',
  quantity_dispensed_total NUMERIC(10,2) NOT NULL DEFAULT 0,
  dispensing_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  shared_pharmacy_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  fulfilment_request_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  audit_flags JSONB NOT NULL DEFAULT '{}'::jsonb,
  cancellation_reason TEXT,
  cancelled_by TEXT,
  cancelled_at TIMESTAMPTZ,
  superseded_by_ref TEXT,
  supersedes_ref TEXT,
  safety_compliance_flag TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Safe additive column guarantees if table existed from an earlier draft
ALTER TABLE public.consultation_prescriptions
  ADD COLUMN IF NOT EXISTS appointment_id TEXT,
  ADD COLUMN IF NOT EXISTS appointment_number TEXT,
  ADD COLUMN IF NOT EXISTS facility_id TEXT,
  ADD COLUMN IF NOT EXISTS facility_name TEXT,
  ADD COLUMN IF NOT EXISTS facility_phone TEXT,
  ADD COLUMN IF NOT EXISTS facility_address TEXT,
  ADD COLUMN IF NOT EXISTS facility_license_number TEXT,
  ADD COLUMN IF NOT EXISTS facility_email TEXT,
  ADD COLUMN IF NOT EXISTS patient_id TEXT,
  ADD COLUMN IF NOT EXISTS patient_number TEXT,
  ADD COLUMN IF NOT EXISTS patient_name TEXT,
  ADD COLUMN IF NOT EXISTS patient_phone TEXT,
  ADD COLUMN IF NOT EXISTS patient_dob DATE,
  ADD COLUMN IF NOT EXISTS patient_sex TEXT,
  ADD COLUMN IF NOT EXISTS patient_weight_kg NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS patient_address TEXT,
  ADD COLUMN IF NOT EXISTS allergy_status TEXT DEFAULT 'UNVERIFIED',
  ADD COLUMN IF NOT EXISTS patient_allergies JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allergy_verified_by TEXT,
  ADD COLUMN IF NOT EXISTS allergy_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS practitioner_id TEXT,
  ADD COLUMN IF NOT EXISTS practitioner_name TEXT,
  ADD COLUMN IF NOT EXISTS practitioner_qualifications TEXT,
  ADD COLUMN IF NOT EXISTS practitioner_category TEXT,
  ADD COLUMN IF NOT EXISTS practitioner_reg_number TEXT,
  ADD COLUMN IF NOT EXISTS practitioner_regulator TEXT,
  ADD COLUMN IF NOT EXISTS diagnosis_indication TEXT,
  ADD COLUMN IF NOT EXISTS general_instructions TEXT,
  ADD COLUMN IF NOT EXISTS patient_instructions TEXT,
  ADD COLUMN IF NOT EXISTS internal_notes TEXT,
  ADD COLUMN IF NOT EXISTS stewardship_override_reason TEXT,
  ADD COLUMN IF NOT EXISTS late_signing_reason TEXT,
  ADD COLUMN IF NOT EXISTS valid_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS consultation_date DATE,
  ADD COLUMN IF NOT EXISTS medications JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS practitioner_signature TEXT,
  ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS pdf_file_name TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'issued',
  ADD COLUMN IF NOT EXISTS quantity_dispensed_total NUMERIC(10,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dispensing_history JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS shared_pharmacy_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS fulfilment_request_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS audit_flags JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_by TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS superseded_by_ref TEXT,
  ADD COLUMN IF NOT EXISTS supersedes_ref TEXT,
  ADD COLUMN IF NOT EXISTS safety_compliance_flag TEXT,
  ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- Explicitly flag any pre-safety legacy records without fabricating clinical data
UPDATE public.consultation_prescriptions
SET safety_compliance_flag = 'LEGACY-INCOMPLETE'
WHERE safety_compliance_flag IS NULL
  AND (
    allergy_status IS NULL
    OR allergy_status = 'UNVERIFIED'
    OR valid_until IS NULL
    OR patient_dob IS NULL
  );

-- Required lookup & filtering indexes
CREATE INDEX IF NOT EXISTS idx_consult_rx_verify_code
  ON public.consultation_prescriptions (verification_code);

CREATE INDEX IF NOT EXISTS idx_consult_rx_reference
  ON public.consultation_prescriptions (prescription_reference);

CREATE INDEX IF NOT EXISTS idx_consult_rx_facility_id
  ON public.consultation_prescriptions (facility_id);

CREATE INDEX IF NOT EXISTS idx_consult_rx_patient_id
  ON public.consultation_prescriptions (patient_id);

CREATE INDEX IF NOT EXISTS idx_consult_rx_status
  ON public.consultation_prescriptions (status);

-- RLS enabled, ZERO anon policies. All server access uses service_role only.
ALTER TABLE public.consultation_prescriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "consultation_prescriptions_anon_read" ON public.consultation_prescriptions;
DROP POLICY IF EXISTS "consultation_prescriptions_anon_write" ON public.consultation_prescriptions;
DROP POLICY IF EXISTS "consultation_prescriptions_staff_read" ON public.consultation_prescriptions;
CREATE POLICY "consultation_prescriptions_staff_read"
  ON public.consultation_prescriptions
  FOR SELECT
  TO authenticated
  USING (
    auth.jwt() -> 'app_metadata' ->> 'facility_id' = facility_id
    OR auth.jwt() -> 'app_metadata' ->> 'role' = 'superadmin'
  );

-- Ensure authenticated/anon roles cannot mutate directly; writes are service_role-only
REVOKE INSERT, UPDATE, DELETE ON public.consultation_prescriptions FROM anon, authenticated;
REVOKE SELECT ON public.consultation_prescriptions FROM anon;

-- 2. Immutable Dispensing Ledger Table
CREATE TABLE IF NOT EXISTS public.prescription_dispensing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id TEXT NOT NULL,
  prescription_reference TEXT NOT NULL,
  facility_id TEXT NOT NULL,
  dispensed_by_user_id TEXT NOT NULL,
  dispensed_by_name TEXT NOT NULL,
  pharmacist_reg_number TEXT,
  medication_name TEXT NOT NULL,
  quantity_dispensed NUMERIC(10,2) NOT NULL CHECK (quantity_dispensed > 0),
  remaining_balance NUMERIC(10,2) NOT NULL CHECK (remaining_balance >= 0),
  batch_number TEXT NOT NULL,
  expiry_date DATE NOT NULL,
  notes TEXT,
  dispensed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rx_dispensing_prescription_ref
  ON public.prescription_dispensing_events (prescription_reference);

CREATE INDEX IF NOT EXISTS idx_rx_dispensing_prescription_id
  ON public.prescription_dispensing_events (prescription_id);

ALTER TABLE public.prescription_dispensing_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "prescription_dispensing_staff_read" ON public.prescription_dispensing_events;
CREATE POLICY "prescription_dispensing_staff_read"
  ON public.prescription_dispensing_events
  FOR SELECT
  TO authenticated
  USING (
    auth.jwt() -> 'app_metadata' ->> 'facility_id' = facility_id
    OR auth.jwt() -> 'app_metadata' ->> 'role' = 'superadmin'
  );

DROP POLICY IF EXISTS "prescription_dispensing_staff_insert" ON public.prescription_dispensing_events;
CREATE POLICY "prescription_dispensing_staff_insert"
  ON public.prescription_dispensing_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.jwt() -> 'app_metadata' ->> 'facility_id' = facility_id
    AND (auth.jwt() -> 'app_metadata' ->> 'role') IN ('pharmacist', 'admin', 'superadmin', 'clinical_director')
  );

REVOKE ALL ON public.prescription_dispensing_events FROM anon;

-- 3. Prescription Safety Override Audit Table
--    Writes are SERVICE_ROLE-ONLY (server enforces validation and logs overrides,
--    late signing justifications, controlled drug PIN auth, cancellations, and
--    superseding amendments). No anon access and no client-side INSERT policy.
CREATE TABLE IF NOT EXISTS public.prescription_safety_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id TEXT NOT NULL,
  prescription_reference TEXT NOT NULL,
  facility_id TEXT NOT NULL,
  prescriber_id TEXT NOT NULL,
  prescriber_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'STEWARDSHIP_OVERRIDE',
    'LATE_SIGNING_JUSTIFICATION',
    'CONTROLLED_DRUG_PIN_AUTH',
    'PRESCRIPTION_CANCELLED',
    'PRESCRIPTION_SUPERSEDED',
    'ALLERGY_BLOCKED_ATTEMPT'
  )),
  reason TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rx_safety_audit_prescription_ref
  ON public.prescription_safety_audit_logs (prescription_reference);

CREATE INDEX IF NOT EXISTS idx_rx_safety_audit_facility_created
  ON public.prescription_safety_audit_logs (facility_id, created_at DESC);

ALTER TABLE public.prescription_safety_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rx_safety_audit_staff_read" ON public.prescription_safety_audit_logs;
CREATE POLICY "rx_safety_audit_staff_read"
  ON public.prescription_safety_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    auth.jwt() -> 'app_metadata' ->> 'facility_id' = facility_id
    OR auth.jwt() -> 'app_metadata' ->> 'role' = 'superadmin'
  );

-- Explicit service_role-only write posture for audit integrity
DROP POLICY IF EXISTS "rx_safety_audit_service_insert" ON public.prescription_safety_audit_logs;
CREATE POLICY "rx_safety_audit_service_insert"
  ON public.prescription_safety_audit_logs
  FOR INSERT
  TO service_role
  WITH CHECK (true);

REVOKE INSERT, UPDATE, DELETE ON public.prescription_safety_audit_logs FROM anon, authenticated;
REVOKE SELECT ON public.prescription_safety_audit_logs FROM anon;
