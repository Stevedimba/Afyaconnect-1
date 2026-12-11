-- Add missing patient profile columns to public.profiles (idempotent)
-- Safe to run in Supabase SQL Editor on existing public.profiles table.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS county TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS town TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS national_id TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT;

-- Refresh PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
