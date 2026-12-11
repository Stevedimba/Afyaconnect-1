-- ==============================================================================
-- 20261212_inventory_patient_read_split_rls.sql
-- Fixes Patient / Marketplace READ on public.inventory WITHOUT weakening
-- facility write/cross-facility isolation.
--
-- Keeps facility isolation (inventory_facility_isolation) for writes and
-- facility-scoped reads, and adds a SEPARATE SELECT-only policy
-- (inventory_patient_read) for patients, couriers, and marketplace viewers.
-- ==============================================================================

-- 1. Ensure afyaconnect_current_role() inspects app_metadata BEFORE top-level JWT role
--    (Supabase JWTs always have top-level role = 'authenticated', so checking
--     app_metadata->>'role' first ensures facilities stay 'facility' and patients stay 'patient'.)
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

-- 2. Keep facility isolation intact for ALL facility operations (SELECT/INSERT/UPDATE/DELETE)
--    Facility writes remain strictly restricted to superadmin or own facility_id.
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS inventory_select_facility ON public.inventory;
DROP POLICY IF EXISTS inventory_select_marketplace_anon ON public.inventory;
DROP POLICY IF EXISTS inventory_insert_facility ON public.inventory;
DROP POLICY IF EXISTS inventory_update_facility ON public.inventory;
DROP POLICY IF EXISTS inventory_delete_facility ON public.inventory;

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

-- 3. Add a SEPARATE SELECT-only policy for patients & marketplace viewers
--    Allows reading in-stock, non-quarantined items (e.g. Amoxil BATCH-2026-888 in Westlands)
--    while keeping facility-to-facility isolation AND blocking all patient writes.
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

-- 4. Verify policies & Westlands Amoxil row
SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'inventory'
ORDER BY policyname;

SELECT id, facility_id, brand_name, generic_name, batch_number, current_stock, unit_price_kes, status
FROM public.inventory
WHERE facility_id = '00feb823-b7c8-44b2-a496-b293ddd58b0a';
