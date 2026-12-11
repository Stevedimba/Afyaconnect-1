-- ==============================================================================
-- 20261211_app_metadata_backfill_and_inventory_rls.sql
-- 1. Backfills auth.users.raw_app_meta_data for ALL existing users:
--    - facility accounts (pharmacy1, test / AFYA-894, etc.) -> role='facility', pharmacy_id=<facility UUID>
--    - courier accounts (courier1, etc.)                   -> role='courier', courier_id=<CR-XXXX>
--    - superadmin accounts                                 -> role='superadmin'
--    - patient accounts                                    -> role='patient'
-- 2. Updates helper functions (afyaconnect_current_role, afyaconnect_current_facility_id,
--    afyaconnect_user_can_manage_facility) and public.inventory RLS policies so:
--    - Facility users manage ONLY their own facility_id
--    - Authenticated patients & public marketplace (anon) can SELECT active in-stock items
--      (such as Amoxil BATCH-2026-888 in Westlands pharmacy)
--    - Other facilities cannot read or modify Westlands stock
-- Idempotent and non-destructive.
-- ==============================================================================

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

-- Backfill facilities.owner_id from matching auth.users email when missing
UPDATE public.facilities f
SET owner_id = u.id,
    updated_at = NOW()
FROM auth.users u
WHERE f.owner_id IS NULL
  AND LOWER(TRIM(COALESCE(u.email, ''))) <> ''
  AND (
    LOWER(TRIM(COALESCE(f.email, ''))) = LOWER(TRIM(u.email))
    OR LOWER(TRIM(COALESCE(f.consultation_config ->> 'admin_email', ''))) = LOWER(TRIM(u.email))
  );

-- 1. Backfill raw_app_meta_data for ALL existing users cleanly
DO $$
DECLARE
  v_user RECORD;
  v_fac_id UUID;
  v_courier_id TEXT;
  v_invite_fac_id UUID;
  v_has_invites BOOLEAN;
  v_profile RECORD;
  v_lower_email TEXT;
  v_u_role TEXT;
  v_u_ptype TEXT;
  v_a_role TEXT;
BEGIN
  v_has_invites := (to_regclass('public.courier_invites') IS NOT NULL);

  FOR v_user IN
    SELECT
      u.id,
      u.email,
      COALESCE(u.raw_app_meta_data, '{}'::jsonb) AS app_meta,
      COALESCE(u.raw_user_meta_data, '{}'::jsonb) AS user_meta
    FROM auth.users u
  LOOP
    v_lower_email := LOWER(TRIM(COALESCE(v_user.email, '')));
    v_u_role := LOWER(TRIM(COALESCE(v_user.user_meta ->> 'role', '')));
    v_u_ptype := LOWER(TRIM(COALESCE(v_user.user_meta ->> 'profile_type', '')));
    v_a_role := LOWER(TRIM(COALESCE(v_user.app_meta ->> 'role', '')));

    SELECT *
    INTO v_profile
    FROM public.profiles p
    WHERE p.id = v_user.id
    LIMIT 1;

    -- A. SuperAdmin accounts
    IF v_lower_email IN ('superadmin@afyaconnect.co.ke', 'stevedimba@gmail.com', 'wodinga@gmail.com')
       OR v_a_role = 'superadmin'
       OR v_u_role = 'superadmin'
       OR v_u_ptype = 'superadmin'
       OR LOWER(TRIM(COALESCE(v_profile.role, ''))) = 'superadmin'
       OR LOWER(TRIM(COALESCE(v_profile.profile_type, ''))) = 'superadmin'
    THEN
      UPDATE auth.users
      SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'superadmin')
      WHERE id = v_user.id;

      UPDATE public.profiles
      SET role = 'superadmin', profile_type = 'superadmin'
      WHERE id = v_user.id
        AND (LOWER(COALESCE(role, '')) <> 'superadmin' OR LOWER(COALESCE(profile_type, '')) <> 'superadmin');
      CONTINUE;
    END IF;

    -- B. Facility accounts (resolve live facility UUID via profiles -> facility_users -> facilities -> email/app_meta)
    v_fac_id := NULL;

    -- B1: Existing valid facility_id on public.profiles
    IF v_profile.facility_id IS NOT NULL THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.id = v_profile.facility_id
      LIMIT 1;
    END IF;

    -- B2: Active membership in public.facility_users
    IF v_fac_id IS NULL THEN
      SELECT f.id INTO v_fac_id
      FROM public.facility_users fu
      JOIN public.facilities f ON f.id = fu.facility_id
      WHERE fu.status = 'active'
        AND (
          fu.user_id = v_user.id::text
          OR (v_lower_email <> '' AND LOWER(TRIM(COALESCE(fu.email, ''))) = v_lower_email)
        )
      ORDER BY (f.status = 'active' AND f.approval_status = 'approved') DESC, f.created_at ASC
      LIMIT 1;
    END IF;

    -- B3: Ownership / admin email on public.facilities
    IF v_fac_id IS NULL THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.owner_id = v_user.id
         OR (f.consultation_config ->> 'owner_id') = v_user.id::text
         OR (v_lower_email <> '' AND LOWER(TRIM(COALESCE(f.email, ''))) = v_lower_email)
         OR (v_lower_email <> '' AND LOWER(TRIM(COALESCE(f.consultation_config ->> 'admin_email', ''))) = v_lower_email)
      ORDER BY (f.status = 'active' AND f.approval_status = 'approved') DESC, f.created_at ASC
      LIMIT 1;
    END IF;

    -- B4: Existing valid pharmacy_id in app_metadata or user_metadata
    IF v_fac_id IS NULL
       AND NULLIF(TRIM(COALESCE(v_user.app_meta ->> 'pharmacy_id', v_user.user_meta ->> 'pharmacy_id', '')), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.id = (COALESCE(NULLIF(v_user.app_meta ->> 'pharmacy_id', ''), v_user.user_meta ->> 'pharmacy_id'))::uuid
      LIMIT 1;
    END IF;

    -- B5: Explicit fallback for known seeded accounts if email differs slightly (e.g. stevedimba+pharmacy1, test@...)
    IF v_fac_id IS NULL AND v_lower_email LIKE '%pharmacy1%' THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.id = '00feb823-b7c8-44b2-a496-b293ddd58b0a'::uuid
      LIMIT 1;
    END IF;

    IF v_fac_id IS NULL AND (v_lower_email ~* '^test(@|\+)' OR v_lower_email LIKE '%+test@%' OR v_lower_email = 'stevedimba@yahoo.com.com') THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.id = '364a71a7-88e1-4bbb-82ac-82028a78cba3'::uuid
      LIMIT 1;
    END IF;

    IF v_fac_id IS NOT NULL THEN
      UPDATE auth.users
      SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object(
        'role', 'facility',
        'pharmacy_id', v_fac_id::text
      )
      WHERE id = v_user.id;

      UPDATE public.profiles
      SET facility_id = v_fac_id,
          profile_type = COALESCE(NULLIF(profile_type, ''), 'facility'),
          role = COALESCE(NULLIF(role, ''), 'facility')
      WHERE id = v_user.id;
      CONTINUE;
    END IF;

    -- C. Courier accounts (courier1, rider@bodamed.co.ke, etc.)
    IF v_a_role = 'courier'
       OR v_u_role = 'courier'
       OR v_u_ptype = 'courier'
       OR LOWER(TRIM(COALESCE(v_profile.role, ''))) = 'courier'
       OR LOWER(TRIM(COALESCE(v_profile.profile_type, ''))) = 'courier'
       OR v_lower_email LIKE '%courier%'
       OR v_lower_email LIKE '%rider%'
    THEN
      v_courier_id := NULLIF(TRIM(COALESCE(
        v_user.app_meta ->> 'courier_id',
        v_user.user_meta ->> 'courier_id',
        v_user.user_meta ->> 'rider_code',
        ''
      )), '');
      v_invite_fac_id := NULL;

      IF v_has_invites AND v_lower_email <> '' THEN
        EXECUTE
          'SELECT NULLIF(TRIM(COALESCE(rider_code, courier_code, '''')), ''''), pharmacy_id
           FROM public.courier_invites
           WHERE LOWER(TRIM(COALESCE(email, courier_email, invited_email, ''''))) = $1
           ORDER BY created_at DESC NULLS LAST
           LIMIT 1'
        INTO v_courier_id, v_invite_fac_id
        USING v_lower_email;
      END IF;

      IF v_courier_id IS NULL OR v_courier_id = '' THEN
        v_courier_id := 'CR-' || UPPER(LEFT(REPLACE(v_user.id::text, '-', ''), 6));
      END IF;

      UPDATE auth.users
      SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
        || jsonb_build_object('role', 'courier', 'courier_id', v_courier_id)
        || CASE
             WHEN v_invite_fac_id IS NOT NULL THEN jsonb_build_object('pharmacy_id', v_invite_fac_id::text)
             ELSE '{}'::jsonb
           END
      WHERE id = v_user.id;

      UPDATE public.profiles
      SET profile_type = COALESCE(NULLIF(profile_type, ''), 'courier'),
          role = COALESCE(NULLIF(role, ''), 'courier')
      WHERE id = v_user.id;
      CONTINUE;
    END IF;

    -- D. Patient accounts
    IF v_a_role = 'patient'
       OR v_u_role = 'patient'
       OR v_u_ptype = 'patient'
       OR LOWER(TRIM(COALESCE(v_profile.role, ''))) = 'patient'
       OR LOWER(TRIM(COALESCE(v_profile.profile_type, ''))) = 'patient'
    THEN
      UPDATE auth.users
      SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', 'patient')
      WHERE id = v_user.id
        AND COALESCE(raw_app_meta_data ->> 'role', '') <> 'patient';
    END IF;
  END LOOP;
END $$;

-- 2. Helper functions for RLS (matching JWT app_metadata AND facility mapping)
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
            EXISTS (
              SELECT 1
              FROM public.profiles p
              WHERE p.id = a.uid
                AND p.facility_id = f.id
            )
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
            OR f.owner_id = a.uid
            OR (f.consultation_config ->> 'owner_id') = a.uid::text
            OR (a.email <> '' AND LOWER(TRIM(f.email)) = a.email)
            OR (a.email <> '' AND LOWER(TRIM(f.consultation_config ->> 'admin_email')) = a.email)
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

-- 3. Replace public.inventory RLS policies so facility isolation is preserved AND patients see active stock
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

CREATE POLICY inventory_select_facility
  ON public.inventory
  FOR SELECT
  TO authenticated
  USING (
    public.afyaconnect_user_can_manage_facility(facility_id)
    OR (
      public.afyaconnect_current_role() IN ('patient', 'courier')
      AND current_stock > 0
      AND COALESCE(NULLIF(LOWER(TRIM(status)), ''), 'in_stock') NOT IN ('quarantined', 'expired', 'out_of_stock')
      AND EXISTS (
        SELECT 1
        FROM public.facilities f
        WHERE f.id::text = COALESCE(NULLIF(public.inventory.facility_id, ''), public.inventory.pharmacy_id)
          AND f.status = 'active'
          AND f.approval_status = 'approved'
      )
    )
  );

CREATE POLICY inventory_select_marketplace_anon
  ON public.inventory
  FOR SELECT
  TO anon
  USING (
    current_stock > 0
    AND COALESCE(NULLIF(LOWER(TRIM(status)), ''), 'in_stock') NOT IN ('quarantined', 'expired', 'out_of_stock')
    AND EXISTS (
      SELECT 1
      FROM public.facilities f
      WHERE f.id::text = COALESCE(NULLIF(public.inventory.facility_id, ''), public.inventory.pharmacy_id)
        AND f.status = 'active'
        AND f.approval_status = 'approved'
    )
  );

CREATE POLICY inventory_insert_facility
  ON public.inventory
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.afyaconnect_user_can_manage_facility(facility_id)
    AND (pharmacy_id IS NULL OR TRIM(pharmacy_id) = TRIM(facility_id))
  );

CREATE POLICY inventory_update_facility
  ON public.inventory
  FOR UPDATE
  TO authenticated
  USING (public.afyaconnect_user_can_manage_facility(facility_id))
  WITH CHECK (
    public.afyaconnect_user_can_manage_facility(facility_id)
    AND (pharmacy_id IS NULL OR TRIM(pharmacy_id) = TRIM(facility_id))
  );

CREATE POLICY inventory_delete_facility
  ON public.inventory
  FOR DELETE
  TO authenticated
  USING (public.afyaconnect_user_can_manage_facility(facility_id));

NOTIFY pgrst, 'reload schema';

-- 4. Audit verification output in SQL Editor
SELECT
  u.id,
  u.email,
  u.raw_app_meta_data,
  u.raw_user_meta_data ->> 'role' AS user_meta_role,
  p.facility_id AS profile_facility_id
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
ORDER BY u.created_at;

SELECT
  id,
  facility_id,
  brand_name,
  batch_number,
  current_stock,
  unit_price_kes,
  status
FROM public.inventory
ORDER BY created_at;
