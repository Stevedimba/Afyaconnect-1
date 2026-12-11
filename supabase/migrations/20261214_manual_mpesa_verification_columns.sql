-- =============================================================================
-- AfyaConnect Migration: Manual M-Pesa Transaction Code Verification Columns
-- Date: 2026-12-14
-- SAFE & IDEMPOTENT: Adds mpesa_code, mpesa_phone, payment_method,
-- payment_status, mpesa_verified_at, and mpesa_amount_received to existing
-- orders/payments tables without dropping or overwriting existing rows.
-- Enforces unique mpesa_code reuse prevention at the database level.
-- =============================================================================

-- 1. public.payment_transactions (created in 20261116_finance_wallet_pnd_engine.sql)
ALTER TABLE IF EXISTS public.payment_transactions
  ADD COLUMN IF NOT EXISTS mpesa_code TEXT,
  ADD COLUMN IF NOT EXISTS mpesa_phone TEXT,
  ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'mpesa',
  ADD COLUMN IF NOT EXISTS mpesa_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS mpesa_amount_received NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS mpesa_verification_notes TEXT;

-- Expand payment_status CHECK constraint on payment_transactions if present
DO $$
DECLARE
  v_conname text;
BEGIN
  IF to_regclass('public.payment_transactions') IS NOT NULL THEN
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
          'pending_verification', 'amount_mismatch', 'rejected', 'paid', 'unpaid'
        )
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_transactions_mpesa_code
  ON public.payment_transactions (UPPER(TRIM(mpesa_code)))
  WHERE mpesa_code IS NOT NULL AND TRIM(mpesa_code) <> '' AND payment_status NOT IN ('FAILED', 'CANCELLED', 'rejected');

-- 2. Apply safely to public.orders and public.customer_orders if they exist in Supabase
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['orders', 'customer_orders', 'marketplace_orders']
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('
        ALTER TABLE public.%I
          ADD COLUMN IF NOT EXISTS mpesa_code TEXT,
          ADD COLUMN IF NOT EXISTS mpesa_phone TEXT,
          ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT ''mpesa'',
          ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT ''unpaid'',
          ADD COLUMN IF NOT EXISTS mpesa_verified_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS mpesa_amount_received NUMERIC(12,2),
          ADD COLUMN IF NOT EXISTS mpesa_verification_notes TEXT
      ', tbl);

      EXECUTE format('
        CREATE UNIQUE INDEX IF NOT EXISTS %I
          ON public.%I (UPPER(TRIM(mpesa_code)))
          WHERE mpesa_code IS NOT NULL AND TRIM(mpesa_code) <> '''' AND COALESCE(payment_status, '''') <> ''rejected''
      ', 'uq_' || tbl || '_mpesa_code', tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Create public.customer_orders if not yet provisioned in Supabase so SQL queries work cleanly
CREATE TABLE IF NOT EXISTS public.customer_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT UNIQUE,
  customer_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'awaiting_payment',
  payment_method TEXT NOT NULL DEFAULT 'mpesa',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  mpesa_code TEXT,
  mpesa_phone TEXT,
  mpesa_verified_at TIMESTAMPTZ,
  mpesa_amount_received NUMERIC(12,2),
  mpesa_verification_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_orders_mpesa_code
  ON public.customer_orders (UPPER(TRIM(mpesa_code)))
  WHERE mpesa_code IS NOT NULL AND TRIM(mpesa_code) <> '' AND COALESCE(payment_status, '') <> 'rejected';
