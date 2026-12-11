-- Ensure public.facilities & public.profiles support consistent Finance + Dashboard SELECT access
-- Idempotent migration: never drops data, never weakens auth/status checks.

ALTER TABLE public.facilities
  ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS facility_id UUID;

CREATE INDEX IF NOT EXISTS idx_facilities_owner_id ON public.facilities(owner_id);
CREATE INDEX IF NOT EXISTS idx_profiles_facility_id ON public.profiles(facility_id);

-- Backfill facilities.owner_id from consultation_config->>'owner_id' when missing
UPDATE public.facilities
SET owner_id = (consultation_config->>'owner_id')::uuid,
    updated_at = NOW()
WHERE owner_id IS NULL
  AND consultation_config ? 'owner_id'
  AND (consultation_config->>'owner_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- Ensure Westlands pharmacy (AFYA-356) has exact active + approved status
UPDATE public.facilities
SET status = 'active',
    approval_status = 'approved',
    updated_at = NOW()
WHERE facility_code = 'AFYA-356'
  AND (status IS DISTINCT FROM 'active' OR approval_status IS DISTINCT FROM 'approved');

-- Reconcile stale profiles.facility_id pointers when a user's profile points to a non-existent facility UUID
-- while their verified owner_id/email matches an active approved facility
UPDATE public.profiles p
SET facility_id = f.id
FROM public.facilities f
WHERE f.status = 'active'
  AND f.approval_status = 'approved'
  AND (
    f.owner_id = p.id
    OR (f.consultation_config->>'owner_id') = p.id::text
    OR (p.email IS NOT NULL AND LOWER(f.email) = LOWER(p.email))
  )
  AND (
    p.facility_id IS NULL
    OR NOT EXISTS (SELECT 1 FROM public.facilities existing WHERE existing.id = p.facility_id)
  );

-- Enable RLS on public.facilities and ensure consistent SELECT policies for Dashboard, Inventory & Finance
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'facilities' AND policyname = 'facilities_read_active_approved_anon'
  ) THEN
    CREATE POLICY facilities_read_active_approved_anon ON public.facilities
      FOR SELECT TO anon
      USING (status = 'active' AND approval_status = 'approved');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'facilities' AND policyname = 'facilities_read_active_approved_authenticated'
  ) THEN
    CREATE POLICY facilities_read_active_approved_authenticated ON public.facilities
      FOR SELECT TO authenticated
      USING (
        (status = 'active' AND approval_status = 'approved')
        OR owner_id = auth.uid()
        OR (consultation_config->>'owner_id') = auth.uid()::text
        OR EXISTS (
          SELECT 1 FROM public.profiles pr
          WHERE pr.id = auth.uid()
            AND (pr.facility_id = public.facilities.id OR LOWER(pr.role) = 'superadmin' OR LOWER(pr.profile_type) = 'superadmin')
        )
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
