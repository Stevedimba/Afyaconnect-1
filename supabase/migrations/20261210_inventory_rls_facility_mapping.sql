-- Fix public.inventory RLS policies (SELECT, INSERT, UPDATE, DELETE)
-- Uses the exact same facility account mapping as getCurrentFacility()
-- (profiles.facility_id, facility_users membership, facilities.owner_id / consultation_config.owner_id / email),
-- NEVER raw auth.uid() = facility_id and NEVER disables RLS.
-- Idempotent and non-destructive.

ALTER TABLE public.facilities
  ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS facility_id UUID;

-- Backfill facilities.owner_id from consultation_config->>'owner_id' when present
UPDATE public.facilities
SET owner_id = (consultation_config ->> 'owner_id')::uuid,
    updated_at = NOW()
WHERE owner_id IS NULL
  AND consultation_config ? 'owner_id'
  AND (consultation_config ->> 'owner_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- Set Option A Supabase Auth app_metadata for Westlands facility account (pharmacy1)
-- so request.jwt.claims -> 'app_metadata' includes role='facility' and pharmacy_id='00feb823-b7c8-44b2-a496-b293ddd58b0a'.
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
  'role', 'facility',
  'pharmacy_id', '00feb823-b7c8-44b2-a496-b293ddd58b0a'
)
WHERE LOWER(COALESCE(email, '')) = 'stevedimba+pharmacy1@gmail.com'
   OR id = 'fcb2c20b-5845-49b2-b8fe-8a5fa8cd3b37'::uuid;

-- Reconcile profiles.facility_id if missing or pointing to a stale/non-existent facility UUID
UPDATE public.profiles p
SET facility_id = f.id
FROM public.facilities f
WHERE f.status = 'active'
  AND f.approval_status = 'approved'
  AND (
    f.owner_id = p.id
    OR (f.consultation_config ->> 'owner_id') = p.id::text
    OR (p.email IS NOT NULL AND LOWER(TRIM(f.email)) = LOWER(TRIM(p.email)))
    OR (p.email IS NOT NULL AND LOWER(TRIM(f.consultation_config ->> 'admin_email')) = LOWER(TRIM(p.email)))
  )
  AND (
    p.facility_id IS NULL
    OR NOT EXISTS (SELECT 1 FROM public.facilities existing WHERE existing.id = p.facility_id)
  );

-- 1. Fix afyaconnect_current_role() so Supabase JWT top-level 'authenticated' does not shadow app_metadata / profiles role
CREATE OR REPLACE FUNCTION public.afyaconnect_current_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(LOWER(TRIM(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'role')), ''),
    NULLIF(LOWER(TRIM(current_setting('request.jwt.claims', true)::jsonb -> 'user_metadata' ->> 'role')), ''),
    (
      SELECT COALESCE(NULLIF(LOWER(TRIM(p.role)), ''), NULLIF(LOWER(TRIM(p.profile_type)), ''))
      FROM public.profiles p
      WHERE p.id = auth.uid()
      LIMIT 1
    ),
    NULLIF(LOWER(TRIM(current_setting('request.jwt.claims', true)::jsonb ->> 'role')), ''),
    ''
  );
$$;

-- 2. Upgrade afyaconnect_current_facility_id() to resolve via getCurrentFacility()-equivalent mapping
CREATE OR REPLACE FUNCTION public.afyaconnect_current_facility_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH actor AS (
    SELECT
      auth.uid() AS uid,
      LOWER(TRIM(COALESCE(
        NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'email', ''),
        NULLIF((SELECT p.email FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1), ''),
        ''
      ))) AS email,
      NULLIF(TRIM(COALESCE(
        NULLIF(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'pharmacy_id', ''),
        NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'pharmacy_id', ''),
        ''
      )), '') AS claim_fac_id
  )
  SELECT COALESCE(
    (
      SELECT f.id::text
      FROM public.profiles p
      JOIN public.facilities f ON f.id = p.facility_id
      CROSS JOIN actor a
      WHERE p.id = a.uid
      ORDER BY (f.status = 'active' AND f.approval_status = 'approved') DESC, f.created_at ASC
      LIMIT 1
    ),
    (
      SELECT f.id::text
      FROM public.facility_users fu
      JOIN public.facilities f ON f.id = fu.facility_id
      CROSS JOIN actor a
      WHERE fu.status = 'active'
        AND (
          fu.user_id = a.uid::text
          OR (a.email <> '' AND LOWER(TRIM(fu.email)) = a.email)
        )
      ORDER BY (f.status = 'active' AND f.approval_status = 'approved') DESC, f.created_at ASC
      LIMIT 1
    ),
    (
      SELECT f.id::text
      FROM public.facilities f
      CROSS JOIN actor a
      WHERE f.owner_id = a.uid
         OR (f.consultation_config ->> 'owner_id') = a.uid::text
         OR (a.email <> '' AND LOWER(TRIM(f.email)) = a.email)
         OR (a.email <> '' AND LOWER(TRIM(f.consultation_config ->> 'admin_email')) = a.email)
      ORDER BY (f.status = 'active' AND f.approval_status = 'approved') DESC, f.created_at ASC
      LIMIT 1
    ),
    (
      SELECT f.id::text
      FROM public.facilities f
      CROSS JOIN actor a
      WHERE a.claim_fac_id IS NOT NULL
        AND f.id::text = a.claim_fac_id
      LIMIT 1
    ),
    ''
  );
$$;

-- 3. Strict facility-membership predicate matching getCurrentFacility() for RLS policies
CREATE OR REPLACE FUNCTION public.afyaconnect_user_can_manage_facility(p_facility_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH actor AS (
    SELECT
      auth.uid() AS uid,
      LOWER(TRIM(COALESCE(
        NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'email', ''),
        NULLIF((SELECT p.email FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1), ''),
        ''
      ))) AS email,
      NULLIF(TRIM(COALESCE(
        NULLIF(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'pharmacy_id', ''),
        NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'pharmacy_id', ''),
        ''
      )), '') AS claim_fac_id
  )
  SELECT
    TRIM(COALESCE(p_facility_id, '')) <> ''
    AND (
      public.afyaconnect_current_role() = 'superadmin'
      OR EXISTS (
        SELECT 1
        FROM public.facilities f
        CROSS JOIN actor a
        WHERE f.id::text = TRIM(p_facility_id)
          AND (
            -- 1. Profile facility_id mapping
            EXISTS (
              SELECT 1
              FROM public.profiles p
              WHERE p.id = a.uid
                AND p.facility_id = f.id
            )
            -- 2. Facility user assignment mapping
            OR EXISTS (
              SELECT 1
              FROM public.facility_users fu
              WHERE fu.facility_id = f.id
                AND fu.status = 'active'
                AND (
                  fu.user_id = a.uid::text
                  OR (a.email <> '' AND LOWER(TRIM(fu.email)) = a.email)
                )
            )
            -- 3. Facility ownership / admin email mapping on public.facilities
            OR f.owner_id = a.uid
            OR (f.consultation_config ->> 'owner_id') = a.uid::text
            OR (a.email <> '' AND LOWER(TRIM(f.email)) = a.email)
            OR (a.email <> '' AND LOWER(TRIM(f.consultation_config ->> 'admin_email')) = a.email)
            -- 4. Valid JWT claim facility_id matching existing facility row
            OR (a.claim_fac_id IS NOT NULL AND a.claim_fac_id = f.id::text)
          )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.afyaconnect_current_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.afyaconnect_current_facility_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.afyaconnect_user_can_manage_facility(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.afyaconnect_current_role() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.afyaconnect_current_facility_id() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.afyaconnect_user_can_manage_facility(TEXT) TO authenticated;

-- 4. Replace public.inventory RLS policies cleanly (SELECT, INSERT, UPDATE, DELETE)
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_pol RECORD;
BEGIN
  FOR v_pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'inventory'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.inventory', v_pol.policyname);
  END LOOP;
END $$;

-- Facility staff/owners read all inventory ONLY for their own facility_id (plus superadmin);
-- authenticated patients read only active in-stock items from active approved facilities;
-- other facility accounts CANNOT read another facility's inventory.
CREATE POLICY inventory_select_facility
  ON public.inventory
  FOR SELECT
  TO authenticated
  USING (
    public.afyaconnect_user_can_manage_facility(facility_id)
    OR (
      public.afyaconnect_current_role() = 'patient'
      AND current_stock > 0
      AND status IN ('in_stock', 'low_stock')
      AND EXISTS (
        SELECT 1
        FROM public.facilities f
        WHERE f.id::text = public.inventory.facility_id
          AND f.status = 'active'
          AND f.approval_status = 'approved'
      )
    )
  );

-- Public marketplace read for active in-stock items of active approved facilities
CREATE POLICY inventory_select_marketplace_anon
  ON public.inventory
  FOR SELECT
  TO anon
  USING (
    current_stock > 0
    AND status IN ('in_stock', 'low_stock')
    AND EXISTS (
      SELECT 1
      FROM public.facilities f
      WHERE f.id::text = public.inventory.facility_id
        AND f.status = 'active'
        AND f.approval_status = 'approved'
    )
  );

-- Facility users can INSERT ONLY into their own resolved facility_id
CREATE POLICY inventory_insert_facility
  ON public.inventory
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.afyaconnect_user_can_manage_facility(facility_id)
    AND (pharmacy_id IS NULL OR TRIM(pharmacy_id) = TRIM(facility_id))
  );

-- Facility users can UPDATE ONLY rows belonging to their own resolved facility_id
CREATE POLICY inventory_update_facility
  ON public.inventory
  FOR UPDATE
  TO authenticated
  USING (public.afyaconnect_user_can_manage_facility(facility_id))
  WITH CHECK (
    public.afyaconnect_user_can_manage_facility(facility_id)
    AND (pharmacy_id IS NULL OR TRIM(pharmacy_id) = TRIM(facility_id))
  );

-- Facility users can DELETE ONLY rows belonging to their own resolved facility_id
CREATE POLICY inventory_delete_facility
  ON public.inventory
  FOR DELETE
  TO authenticated
  USING (public.afyaconnect_user_can_manage_facility(facility_id));

NOTIFY pgrst, 'reload schema';
