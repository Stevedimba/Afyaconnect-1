-- Ensure optional ownership and linkage columns exist on public.facilities and public.profiles
-- Safe & idempotent: adds columns only if missing without recreating existing tables.

ALTER TABLE public.facilities
  ADD COLUMN IF NOT EXISTS owner_id UUID;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS facility_id UUID;

CREATE INDEX IF NOT EXISTS idx_facilities_owner_id ON public.facilities(owner_id);
CREATE INDEX IF NOT EXISTS idx_profiles_facility_id ON public.profiles(facility_id);

NOTIFY pgrst, 'reload schema';
