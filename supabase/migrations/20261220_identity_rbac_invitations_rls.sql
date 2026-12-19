-- ==============================================================================
-- AfyaConnect Production Identity, RBAC, Staff Invitations & SuperAdmin Approval Migration
-- File: supabase/migrations/20261220_identity_rbac_invitations_rls.sql
-- Safe, Additive & Idempotent: Preserves all existing auth users, profiles, facilities & clinical records.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. ADDITIVE COLUMNS ON EXISTING TABLES
-- ==============================================================================
ALTER TABLE IF EXISTS public.facility_users
  ADD COLUMN IF NOT EXISTS application_role TEXT,
  ADD COLUMN IF NOT EXISTS role_display TEXT,
  ADD COLUMN IF NOT EXISTS clinical_discipline TEXT,
  ADD COLUMN IF NOT EXISTS account_status TEXT DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS registration_number TEXT,
  ADD COLUMN IF NOT EXISTS licensing_body TEXT;

ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS clinical_discipline TEXT,
  ADD COLUMN IF NOT EXISTS account_status TEXT DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS role_display TEXT;

ALTER TABLE IF EXISTS public.professionals
  ADD COLUMN IF NOT EXISTS clinical_discipline TEXT,
  ADD COLUMN IF NOT EXISTS account_status TEXT DEFAULT 'ACTIVE';

-- ==============================================================================
-- 2. AUTHORITATIVE FACILITY MEMBERSHIPS, INVITATIONS, ADMIN APPROVALS & AUDIT
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.facility_memberships (
  id TEXT PRIMARY KEY DEFAULT ('mem-' || gen_random_uuid()::text),
  facility_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  auth_user_id UUID,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  application_role TEXT NOT NULL,
  clinical_discipline TEXT,
  account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    account_status IN ('ACTIVE', 'PENDING_INVITATION', 'SUSPENDED', 'DEACTIVATED')
  ),
  is_primary BOOLEAN NOT NULL DEFAULT TRUE,
  invited_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_facility_memberships_facility ON public.facility_memberships(facility_id, account_status);
CREATE INDEX IF NOT EXISTS idx_facility_memberships_email ON public.facility_memberships(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_facility_memberships_auth_uid ON public.facility_memberships(auth_user_id);

CREATE TABLE IF NOT EXISTS public.staff_invitations (
  id TEXT PRIMARY KEY DEFAULT ('inv-' || gen_random_uuid()::text),
  facility_id TEXT NOT NULL,
  facility_name TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  invited_role TEXT NOT NULL,
  clinical_discipline TEXT,
  token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED')
  ),
  delivery_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    delivery_status IN ('PENDING', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'EXPIRED', 'ACCEPTED')
  ),
  delivery_error TEXT,
  last_error_code TEXT,
  provider TEXT NOT NULL DEFAULT 'truehost_smtp',
  expires_at TIMESTAMPTZ NOT NULL,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  invited_by TEXT NOT NULL,
  invited_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_token_hash ON public.staff_invitations(token_hash);
CREATE INDEX IF NOT EXISTS idx_staff_invitations_facility_status ON public.staff_invitations(facility_id, status, delivery_status);
CREATE INDEX IF NOT EXISTS idx_staff_invitations_email ON public.staff_invitations(LOWER(email), created_at DESC);

CREATE TABLE IF NOT EXISTS public.admin_approval_requests (
  id TEXT PRIMARY KEY DEFAULT ('admreq-' || gen_random_uuid()::text),
  facility_id TEXT NOT NULL,
  facility_name TEXT NOT NULL,
  request_type TEXT NOT NULL CHECK (
    request_type IN ('CREATE_FACILITY_ADMIN', 'PROMOTE_FACILITY_ADMIN', 'NEW_FACILITY_ADMIN')
  ),
  target_user_id TEXT,
  target_email TEXT NOT NULL,
  target_name TEXT NOT NULL,
  target_phone TEXT,
  requested_role TEXT NOT NULL DEFAULT 'centre_admin',
  justification TEXT,
  requested_by TEXT NOT NULL,
  requested_by_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_SUPERADMIN_APPROVAL' CHECK (
    status IN ('PENDING_SUPERADMIN_APPROVAL', 'APPROVED', 'REJECTED')
  ),
  reviewed_by TEXT,
  reviewed_by_name TEXT,
  review_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_approvals_status ON public.admin_approval_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_approvals_facility ON public.admin_approval_requests(facility_id, status);

CREATE TABLE IF NOT EXISTS public.identity_audit_logs (
  id TEXT PRIMARY KEY DEFAULT ('idaud-' || gen_random_uuid()::text),
  facility_id TEXT NOT NULL,
  actor_user_id TEXT,
  actor_name TEXT NOT NULL,
  target_user_id TEXT,
  target_email TEXT,
  event_type TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'failed', 'blocked')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_identity_audit_facility ON public.identity_audit_logs(facility_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_identity_audit_event ON public.identity_audit_logs(event_type, created_at DESC);

-- ==============================================================================
-- 3. LEAST-PRIVILEGE RLS HELPER FUNCTIONS & POLICIES
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.afya_is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'superadmin', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.afya_has_facility_membership(p_facility_id TEXT, p_allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.afya_is_superadmin()
  OR EXISTS (
    SELECT 1
    FROM public.facility_memberships m
    WHERE m.facility_id = p_facility_id
      AND m.account_status = 'ACTIVE'
      AND (m.auth_user_id = auth.uid() OR LOWER(m.email) = LOWER(COALESCE(auth.jwt() ->> 'email', '')))
      AND (
        UPPER(m.application_role) = ANY(p_allowed_roles)
        OR LOWER(m.role) = ANY(p_allowed_roles)
      )
  );
$$;

ALTER TABLE public.facility_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identity_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS afya_memberships_select ON public.facility_memberships;
CREATE POLICY afya_memberships_select ON public.facility_memberships
  FOR SELECT
  USING (
    public.afya_is_superadmin()
    OR auth_user_id = auth.uid()
    OR LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR public.afya_has_facility_membership(facility_id, ARRAY['FACILITY_ADMIN','FACILITY_OWNER','CLINICAL_DIRECTOR','centre_admin','centre_owner','admin','clinical_director'])
  );

DROP POLICY IF EXISTS afya_memberships_manage ON public.facility_memberships;
CREATE POLICY afya_memberships_manage ON public.facility_memberships
  FOR ALL
  USING (
    public.afya_is_superadmin()
    OR public.afya_has_facility_membership(facility_id, ARRAY['FACILITY_ADMIN','FACILITY_OWNER','centre_admin','centre_owner','admin'])
  )
  WITH CHECK (
    public.afya_is_superadmin()
    OR (
      UPPER(application_role) NOT IN ('FACILITY_ADMIN', 'FACILITY_OWNER', 'SUPERADMIN')
      AND public.afya_has_facility_membership(facility_id, ARRAY['FACILITY_ADMIN','FACILITY_OWNER','centre_admin','centre_owner','admin'])
    )
  );

DROP POLICY IF EXISTS afya_staff_invitations_policy ON public.staff_invitations;
CREATE POLICY afya_staff_invitations_policy ON public.staff_invitations
  FOR SELECT
  USING (
    public.afya_is_superadmin()
    OR public.afya_has_facility_membership(facility_id, ARRAY['FACILITY_ADMIN','FACILITY_OWNER','centre_admin','centre_owner','admin'])
  );

DROP POLICY IF EXISTS afya_admin_approvals_select ON public.admin_approval_requests;
CREATE POLICY afya_admin_approvals_select ON public.admin_approval_requests
  FOR SELECT
  USING (
    public.afya_is_superadmin()
    OR public.afya_has_facility_membership(facility_id, ARRAY['FACILITY_ADMIN','FACILITY_OWNER','centre_admin','centre_owner','admin'])
  );

DROP POLICY IF EXISTS afya_admin_approvals_review ON public.admin_approval_requests;
CREATE POLICY afya_admin_approvals_review ON public.admin_approval_requests
  FOR UPDATE
  USING (public.afya_is_superadmin())
  WITH CHECK (public.afya_is_superadmin());

DROP POLICY IF EXISTS afya_identity_audit_select ON public.identity_audit_logs;
CREATE POLICY afya_identity_audit_select ON public.identity_audit_logs
  FOR SELECT
  USING (
    public.afya_is_superadmin()
    OR public.afya_has_facility_membership(facility_id, ARRAY['FACILITY_ADMIN','FACILITY_OWNER','REPORTS_COMPLIANCE_OFFICER','centre_admin','centre_owner','admin'])
  );

-- Enforce strict clinical record separation in SQL for non-clinical roles if clinical tables exist
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'clinical_notes') THEN
    ALTER TABLE public.clinical_notes ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS afya_clinical_notes_practitioner_only ON public.clinical_notes;
    CREATE POLICY afya_clinical_notes_practitioner_only ON public.clinical_notes
      FOR SELECT
      USING (
        public.afya_has_facility_membership(facility_id, ARRAY['PRACTITIONER','CLINICAL_DIRECTOR','CLINICAL_COUNSELLING_MANAGER','professional','clinical_director'])
      );
  END IF;
END $$;

-- ==============================================================================
-- 4. TEST MEDICAL CENTER (e332394b-09bf-462d-8089-b192c096a4dc) IDEMPOTENT RECONCILIATION
--    Matches strictly by lowercase email — NEVER merges duplicate display names ("Dr. John Test").
-- ==============================================================================
DO $$
DECLARE
  v_facility_id CONSTANT TEXT := 'e332394b-09bf-462d-8089-b192c096a4dc';
  v_rec RECORD;
  v_auth_uid UUID;
BEGIN
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('prof-tmc-jane-test-2026', 'Dr. Jane Test', 'stevedimba+test2@gmail.com', '+254700000102', 'professional', 'PRACTITIONER', 'General Practitioner', 'A-88102', 'KMPDC'),
      ('user-tmc-admin-2026', 'Dr. John Test', 'stevedimba+testmed@gmail.com', '+254700000101', 'centre_admin', 'FACILITY_ADMIN', NULL, NULL, NULL),
      ('prof-tmc-john-doc-2026', 'Dr. John Test', 'stevedimba+doc@gmail.com', '+254700000106', 'professional', 'PRACTITIONER', 'General Practitioner', 'A-88103', 'KMPDC'),
      ('user-tmc-alice-2026', 'Alice Test', 'stevedimba+test3@gmail.com', '+254700000103', 'receptionist', 'RECEPTIONIST', NULL, NULL, NULL),
      ('user-tmc-bob-2026', 'Bob Test', 'stevedimba+test4@gmail.com', '+254700000104', 'receptionist', 'RECEPTIONIST', NULL, NULL, NULL),
      ('user-tmc-grace-2026', 'Grace TEST', 'stevedimba+test5@gmail.com', '+254700000105', 'intake_officer', 'INTAKE_OFFICER', NULL, NULL, NULL)
    ) AS t(default_user_id, full_name, email, phone, role_code, app_role, discipline, reg_no, licensing_body)
  LOOP
    SELECT id INTO v_auth_uid
    FROM auth.users
    WHERE LOWER(email) = LOWER(v_rec.email)
    LIMIT 1;

    -- Keep auth.users app_metadata synchronized strictly by exact email (no fallback to admin)
    IF v_auth_uid IS NOT NULL THEN
      UPDATE auth.users
      SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
        'role', 'facility',
        'facility_id', v_facility_id,
        'pharmacy_id', v_facility_id,
        'facility_role', v_rec.role_code,
        'application_role', v_rec.app_role
      )
      WHERE id = v_auth_uid;
    ELSE
      RAISE NOTICE 'Auth user not yet present in auth.users for email %, membership still pre-registered.', v_rec.email;
    END IF;

    INSERT INTO public.facility_memberships (
      facility_id, user_id, auth_user_id, email, full_name, role, application_role, clinical_discipline, account_status, is_primary
    )
    VALUES (
      v_facility_id,
      COALESCE(v_auth_uid::text, v_rec.default_user_id),
      v_auth_uid,
      LOWER(v_rec.email),
      v_rec.full_name,
      v_rec.role_code,
      v_rec.app_role,
      v_rec.discipline,
      'ACTIVE',
      TRUE
    )
    ON CONFLICT (facility_id, user_id) DO UPDATE SET
      auth_user_id = COALESCE(EXCLUDED.auth_user_id, public.facility_memberships.auth_user_id),
      email = EXCLUDED.email,
      full_name = EXCLUDED.full_name,
      role = EXCLUDED.role,
      application_role = EXCLUDED.application_role,
      clinical_discipline = EXCLUDED.clinical_discipline,
      account_status = 'ACTIVE',
      updated_at = NOW();
  END LOOP;
END $$;
