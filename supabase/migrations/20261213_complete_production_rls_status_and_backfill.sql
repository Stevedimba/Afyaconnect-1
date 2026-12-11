-- ==============================================================================
-- 20261213_complete_production_rls_status_and_backfill.sql
-- 1. Fixes public.inventory status calculation trigger & default threshold (10):
--      stock <= 0         -> 'out_of_stock'
--      stock <= threshold -> 'low_stock' (default threshold 10)
--      else               -> 'in_stock'
--    (Preserves 'quarantined' and 'expired' statuses.)
-- 2. Updates inventory_patient_read SELECT-only policy to:
--      current_stock > 0 AND status IN ('in_stock', 'low_stock')
--    while keeping inventory_facility_isolation intact for writes & cross-facility isolation.
-- 3. Backfills raw_app_meta_data on ALL existing auth.users (courier1, test,
--    pharmacy1, superadmin, patients) so none hit RLS failures.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- PART 1: Inventory status trigger + default threshold = 10
-- ------------------------------------------------------------------------------
ALTER TABLE public.inventory
  ALTER COLUMN reorder_level SET DEFAULT 10;

CREATE OR REPLACE FUNCTION public.afyaconnect_sync_inventory_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_stock INTEGER;
  v_threshold INTEGER;
  v_status TEXT;
BEGIN
  v_status := LOWER(TRIM(COALESCE(NEW.status, '')));
  v_stock := COALESCE(NEW.current_stock, 0);
  v_threshold := CASE
    WHEN NEW.reorder_level IS NOT NULL AND NEW.reorder_level > 0 THEN NEW.reorder_level
    ELSE 10
  END;
  NEW.reorder_level := v_threshold;

  IF v_status IN ('quarantined', 'expired') THEN
    RETURN NEW;
  END IF;

  IF v_stock <= 0 THEN
    NEW.status := 'out_of_stock';
  ELSIF v_stock <= v_threshold THEN
    NEW.status := 'low_stock';
  ELSE
    NEW.status := 'in_stock';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_afyaconnect_sync_inventory_status ON public.inventory;
CREATE TRIGGER trg_afyaconnect_sync_inventory_status
  BEFORE INSERT OR UPDATE ON public.inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.afyaconnect_sync_inventory_status();

-- Fix Westlands Amoxil BATCH-2026-888 if threshold was mis-entered as 130 (1 + 30 input bug)
UPDATE public.inventory
SET reorder_level = 10,
    status = 'in_stock',
    updated_at = NOW()
WHERE facility_id = '00feb823-b7c8-44b2-a496-b293ddd58b0a'
  AND batch_number = 'BATCH-2026-888'
  AND current_stock = 100
  AND reorder_level = 130;

-- Normalize status on any existing inventory rows
UPDATE public.inventory
SET status = CASE
      WHEN LOWER(TRIM(COALESCE(status, ''))) IN ('quarantined', 'expired') THEN LOWER(TRIM(status))
      WHEN COALESCE(current_stock, 0) <= 0 THEN 'out_of_stock'
      WHEN COALESCE(current_stock, 0) <= COALESCE(NULLIF(reorder_level, 0), 10) THEN 'low_stock'
      ELSE 'in_stock'
    END,
    updated_at = NOW()
WHERE LOWER(TRIM(COALESCE(status, ''))) NOT IN ('quarantined', 'expired')
  AND COALESCE(status, '') IS DISTINCT FROM (
    CASE
      WHEN COALESCE(current_stock, 0) <= 0 THEN 'out_of_stock'
      WHEN COALESCE(current_stock, 0) <= COALESCE(NULLIF(reorder_level, 0), 10) THEN 'low_stock'
      ELSE 'in_stock'
    END
  );

-- ------------------------------------------------------------------------------
-- PART 2: Backfill app_metadata for ALL existing auth.users (courier1, test, etc.)
-- ------------------------------------------------------------------------------
ALTER TABLE public.facilities
  ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS facility_id UUID;

UPDATE public.facilities
SET owner_id = (consultation_config ->> 'owner_id')::uuid,
    updated_at = NOW()
WHERE owner_id IS NULL
  AND consultation_config ? 'owner_id'
  AND (consultation_config ->> 'owner_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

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

    -- B. Facility accounts
    v_fac_id := NULL;

    IF v_profile.facility_id IS NOT NULL THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.id = v_profile.facility_id
      LIMIT 1;
    END IF;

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

    IF v_fac_id IS NULL
       AND NULLIF(TRIM(COALESCE(v_user.app_meta ->> 'pharmacy_id', v_user.user_meta ->> 'pharmacy_id', '')), '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN
      SELECT f.id INTO v_fac_id
      FROM public.facilities f
      WHERE f.id = (COALESCE(NULLIF(v_user.app_meta ->> 'pharmacy_id', ''), v_user.user_meta ->> 'pharmacy_id'))::uuid
      LIMIT 1;
    END IF;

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

-- ------------------------------------------------------------------------------
-- PART 3: Split public.inventory RLS (status IN ('in_stock','low_stock') & current_stock > 0)
-- ------------------------------------------------------------------------------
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

ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_facility_isolation ON public.inventory;
CREATE POLICY inventory_facility_isolation
  ON public.inventory
  FOR ALL
  TO authenticated
  USING (
    public.afyaconnect_current_role() = 'superadmin'
    OR facility_id = public.afyaconnect_current_facility_id()
  )
  WITH CHECK (
    public.afyaconnect_current_role() = 'superadmin'
    OR facility_id = public.afyaconnect_current_facility_id()
  );

DROP POLICY IF EXISTS inventory_patient_read ON public.inventory;
CREATE POLICY inventory_patient_read
  ON public.inventory
  FOR SELECT
  TO authenticated, anon
  USING (
    (
      auth.role() = 'anon'
      OR COALESCE(
        NULLIF(LOWER(TRIM(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'role')), ''),
        NULLIF(LOWER(TRIM(current_setting('request.jwt.claims', true)::jsonb -> 'user_metadata' ->> 'role')), ''),
        (
          SELECT COALESCE(NULLIF(LOWER(TRIM(p.role)), ''), NULLIF(LOWER(TRIM(p.profile_type)), ''))
          FROM public.profiles p
          WHERE p.id = auth.uid()
          LIMIT 1
        ),
        ''
      ) IN ('patient', 'courier', '')
    )
    AND COALESCE(current_stock, 0) > 0
    AND LOWER(TRIM(COALESCE(status, 'in_stock'))) IN ('in_stock', 'low_stock')
    AND EXISTS (
      SELECT 1
      FROM public.facilities f
      WHERE f.id::text = public.inventory.facility_id
        AND f.status = 'active'
        AND f.approval_status = 'approved'
    )
  );

NOTIFY pgrst, 'reload schema';

-- Verify updated users and inventory statuses
SELECT id, email, raw_app_meta_data
FROM auth.users
ORDER BY created_at;

SELECT id, facility_id, brand_name, batch_number, current_stock, reorder_level, status
FROM public.inventory
ORDER BY created_at;
