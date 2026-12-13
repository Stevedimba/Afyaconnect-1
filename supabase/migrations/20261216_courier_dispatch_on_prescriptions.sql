-- ==============================================================================
-- 20261216_courier_dispatch_on_prescriptions.sql
-- Real Courier Dispatch on public.prescriptions & public.profiles (role = 'courier')
-- Safe & Idempotent:
--   1. Adds courier dispatch & lifecycle columns on public.prescriptions.
--   2. Expands public.prescriptions status check constraint for assigned /
--      accepted / picked_up / out_for_delivery / delivered / completed.
--   3. Allows facility staff & superadmin to SELECT couriers from public.profiles.
--   4. Allows assigned couriers to SELECT & UPDATE their own prescriptions rows.
-- ==============================================================================

-- 1. Add courier dispatch & lifecycle columns on public.prescriptions
ALTER TABLE IF EXISTS public.prescriptions
  ADD COLUMN IF NOT EXISTS courier_id TEXT,
  ADD COLUMN IF NOT EXISTS courier_name TEXT,
  ADD COLUMN IF NOT EXISTS courier_phone TEXT,
  ADD COLUMN IF NOT EXISTS delivery_status TEXT,
  ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS picked_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispatch_pickup_code TEXT,
  ADD COLUMN IF NOT EXISTS delivery_otp TEXT;

CREATE INDEX IF NOT EXISTS idx_prescriptions_courier_status
  ON public.prescriptions (courier_id, status);

-- 2. Expand public.prescriptions status CHECK constraint (if present) so
--    dispatch & courier lifecycle statuses ('assigned', 'accepted', 'picked_up',
--    'delivered', etc.) are always permitted.
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  IF to_regclass('public.prescriptions') IS NOT NULL THEN
    FOR v_conname IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.prescriptions'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ~* '\mstatus\M'
        AND pg_get_constraintdef(oid) NOT ILIKE '%payment_status%'
        AND pg_get_constraintdef(oid) NOT ILIKE '%delivery_status%'
    LOOP
      EXECUTE format('ALTER TABLE public.prescriptions DROP CONSTRAINT %I', v_conname);
    END LOOP;

    ALTER TABLE public.prescriptions
      ADD CONSTRAINT chk_prescriptions_status CHECK (
        status IN (
          'pending_verification',
          'awaiting_payment',
          'awaiting_verification',
          'paid',
          'processing',
          'ready_for_collection',
          'assigned',
          'accepted',
          'arrived_at_pickup',
          'picked_up',
          'out_for_delivery',
          'arrived_at_customer',
          'dispatched',
          'delivered',
          'completed',
          'rejected',
          'cancelled',
          'active',
          'pending',
          'dispensed'
        )
      );
  END IF;
END $$;

-- 3. Allow facility staff & superadmin to list real couriers from public.profiles
--    AND allow assigned couriers to view/progress their own prescriptions orders.
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DROP POLICY IF EXISTS profiles_facility_read_couriers ON public.profiles;
    CREATE POLICY profiles_facility_read_couriers
      ON public.profiles
      FOR SELECT
      TO authenticated
      USING (
        LOWER(TRIM(COALESCE(role, profile_type, ''))) = 'courier'
        AND public.afyaconnect_current_role() IN (
          'superadmin',
          'facility',
          'admin',
          'pharmacy_admin',
          'facility_admin',
          'owner',
          'pharmacy_owner',
          'pharmacist',
          'pharmtech',
          'assistant',
          'centre_admin',
          'doctor',
          'clinician'
        )
      );
  END IF;

  IF to_regclass('public.prescriptions') IS NOT NULL THEN
    DROP POLICY IF EXISTS prescriptions_courier_select ON public.prescriptions;
    CREATE POLICY prescriptions_courier_select
      ON public.prescriptions
      FOR SELECT
      TO authenticated
      USING (
        public.afyaconnect_current_role() = 'courier'
        AND courier_id = auth.uid()::text
      );

    DROP POLICY IF EXISTS prescriptions_courier_update ON public.prescriptions;
    CREATE POLICY prescriptions_courier_update
      ON public.prescriptions
      FOR UPDATE
      TO authenticated
      USING (
        public.afyaconnect_current_role() = 'courier'
        AND courier_id = auth.uid()::text
      )
      WITH CHECK (
        public.afyaconnect_current_role() = 'courier'
        AND (courier_id = auth.uid()::text OR courier_id IS NULL)
      );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
