-- =============================================================================
-- AfyaConnect Migration: Manual M-Pesa on public.prescriptions & public.payment_transactions
-- Date: 2026-12-15
-- SAFE & IDEMPOTENT: Uses public.prescriptions (patient medicine orders) and
-- public.payment_transactions (payment ledger) without touching orders tables.
-- =============================================================================

-- 1. Ensure manual M-Pesa columns and unique index exist on public.prescriptions
ALTER TABLE IF EXISTS public.prescriptions
  ADD COLUMN IF NOT EXISTS mpesa_code TEXT,
  ADD COLUMN IF NOT EXISTS mpesa_phone TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'mpesa',
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS mpesa_verified_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_prescriptions_mpesa_code
  ON public.prescriptions (UPPER(TRIM(mpesa_code)))
  WHERE mpesa_code IS NOT NULL AND TRIM(mpesa_code) <> '' AND COALESCE(payment_status, '') <> 'rejected';

-- 2. Ensure public.payment_transactions supports prescription source_type & verification statuses
ALTER TABLE IF EXISTS public.payment_transactions
  ADD COLUMN IF NOT EXISTS provider_transaction_id TEXT;

DO $$
DECLARE
  v_conname text;
BEGIN
  IF to_regclass('public.payment_transactions') IS NOT NULL THEN
    -- Expand source_type check constraint to allow 'prescription'
    SELECT conname INTO v_conname
    FROM pg_constraint
    WHERE conrelid = 'public.payment_transactions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%source_type%';

    IF v_conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.payment_transactions DROP CONSTRAINT %I', v_conname);
    END IF;

    ALTER TABLE public.payment_transactions
      ADD CONSTRAINT chk_payment_transactions_source_type CHECK (
        source_type IN (
          'prescription', 'customer_order', 'consultation_appointment',
          'facility_invoice', 'corporate_invoice', 'subscription'
        )
      );

    -- Expand payment_status check constraint to allow 'pending_verification', 'verified', 'rejected', 'amount_mismatch'
    SELECT conname INTO v_conname
    FROM pg_constraint
    WHERE conrelid = 'public.payment_transactions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%payment_status%';

    IF v_conname IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.payment_transactions DROP CONSTRAINT %I', v_conname);
    END IF;

    ALTER TABLE public.payment_transactions
      ADD CONSTRAINT chk_payment_transactions_status CHECK (
        payment_status IN (
          'CREATED', 'PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'REQUIRES_REVIEW',
          'pending_verification', 'verified', 'amount_mismatch', 'rejected', 'paid', 'unpaid'
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_source_prescription
  ON public.payment_transactions (source_type, source_id);

-- 3. RLS policies so patients can create/submit manual M-Pesa on their own prescriptions & payment_transactions,
--    and facilities can read/join/verify prescriptions + payment_transactions for their facility_id.
DO $$
BEGIN
  IF to_regclass('public.prescriptions') IS NOT NULL THEN
    DROP POLICY IF EXISTS prescriptions_facility_isolation ON public.prescriptions;
    DROP POLICY IF EXISTS prescriptions_patient_rw ON public.prescriptions;
    DROP POLICY IF EXISTS prescriptions_facility_rw ON public.prescriptions;

    CREATE POLICY prescriptions_patient_rw ON public.prescriptions
      FOR ALL TO authenticated
      USING (patient_id = auth.uid()::text)
      WITH CHECK (patient_id = auth.uid()::text);

    CREATE POLICY prescriptions_facility_rw ON public.prescriptions
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      )
      WITH CHECK (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      );
  END IF;

  IF to_regclass('public.payment_transactions') IS NOT NULL THEN
    DROP POLICY IF EXISTS payment_transactions_patient_rw ON public.payment_transactions;
    DROP POLICY IF EXISTS payment_transactions_facility_rw ON public.payment_transactions;

    CREATE POLICY payment_transactions_patient_rw ON public.payment_transactions
      FOR ALL TO authenticated
      USING (customer_id = auth.uid()::text)
      WITH CHECK (customer_id = auth.uid()::text);

    CREATE POLICY payment_transactions_facility_rw ON public.payment_transactions
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      )
      WITH CHECK (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      );
  END IF;

  IF to_regclass('public.patients') IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'patients' AND policyname = 'patients_self_select') THEN
      CREATE POLICY patients_self_select ON public.patients
        FOR SELECT TO authenticated
        USING (id = auth.uid()::text);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'patients' AND policyname = 'patients_self_insert') THEN
      CREATE POLICY patients_self_insert ON public.patients
        FOR INSERT TO authenticated
        WITH CHECK (id = auth.uid()::text);
    END IF;
  END IF;
END $$;
