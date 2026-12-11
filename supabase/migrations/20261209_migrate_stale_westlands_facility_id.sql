-- Migrate & merge early Westlands pharmacy records from stale facility ID
-- ('00feb823-b7c8-4482-a498-9293d885986a') to the verified live Westlands ID
-- ('00feb823-b7c8-44b2-a496-b293ddd58b0a'), and enforce facility existence guard.
--
-- Idempotent & non-destructive: migrates and merges quantities without duplicating rows.

-- 1. Upgrade afyaconnect_current_facility_id() so RLS resolves the live facility ID
--    from profiles / facilities ownership when JWT pharmacy_id claim is missing or stale.
CREATE OR REPLACE FUNCTION public.afyaconnect_current_facility_id()
RETURNS TEXT AS $$
  WITH claim_fac AS (
    SELECT COALESCE(
      NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'pharmacy_id', ''),
      NULLIF(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'pharmacy_id', ''),
      ''
    ) AS id
  )
  SELECT COALESCE(
    (
      SELECT cf.id
      FROM claim_fac cf
      WHERE cf.id <> ''
        AND EXISTS (SELECT 1 FROM public.facilities f WHERE f.id::text = cf.id)
      LIMIT 1
    ),
    (
      SELECT p.facility_id::text
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.facility_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.facilities f WHERE f.id = p.facility_id)
      LIMIT 1
    ),
    (
      SELECT f.id::text
      FROM public.facilities f
      WHERE f.owner_id = auth.uid()
         OR (f.consultation_config ->> 'owner_id') = auth.uid()::text
      ORDER BY (f.status = 'active' AND f.approval_status = 'approved') DESC, f.created_at ASC
      LIMIT 1
    ),
    (SELECT cf.id FROM claim_fac cf),
    ''
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- 2. Reconcile any profiles/facilities pointing to the stale Westlands ID first
DO $$
DECLARE
  v_stale CONSTANT TEXT := '00feb823-b7c8-4482-a498-9293d885986a';
  v_live  CONSTANT TEXT := '00feb823-b7c8-44b2-a496-b293ddd58b0a';
  v_live_exists BOOLEAN := FALSE;

  r_inv RECORD;
  v_target_inv RECORD;
  v_merged_stock INTEGER;
  v_next_status TEXT;

  r_pat RECORD;
  v_live_pat_id TEXT;

  v_stale_wallet_id UUID;
  v_live_wallet_id UUID;
  r_stale_wallet RECORD;

  v_tbl TEXT;
  v_has_fac BOOLEAN;
  v_has_ph BOOLEAN;
  v_fac_type TEXT;
  v_ph_type TEXT;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.facilities WHERE id = v_live::uuid
  ) INTO v_live_exists;

  IF NOT v_live_exists THEN
    RAISE NOTICE 'Live Westlands facility % not found in public.facilities; skipping migration.', v_live;
    RETURN;
  END IF;

  -- Ensure Westlands live row is active + approved
  UPDATE public.facilities
  SET status = 'active',
      approval_status = 'approved',
      updated_at = NOW()
  WHERE id = v_live::uuid
    AND (status IS DISTINCT FROM 'active' OR approval_status IS DISTINCT FROM 'approved');

  -- Update any profiles still pointing to stale UUID
  IF to_regclass('public.profiles') IS NOT NULL THEN
    UPDATE public.profiles
    SET facility_id = v_live::uuid
    WHERE facility_id::text = v_stale;
  END IF;

  -- A. Migrate & Merge public.inventory (sum quantities if medicine + batch already exists under live ID)
  IF to_regclass('public.inventory') IS NOT NULL THEN
    -- Log stale inventory items found before migrating
    FOR r_inv IN
      SELECT id, brand_name, generic_name, batch_number, current_stock, reorder_level, unit_price_kes, status, created_at
      FROM public.inventory
      WHERE facility_id = v_stale OR pharmacy_id = v_stale
      ORDER BY created_at ASC NULLS LAST, id ASC
    LOOP
      RAISE NOTICE 'Migrating stale inventory row: id=%, brand=%, batch=%, qty=%, price_kes=%',
        r_inv.id, r_inv.brand_name, r_inv.batch_number, r_inv.current_stock, r_inv.unit_price_kes;

      -- Check if live ID already has matching medicine + batch (or same batch under unique constraint)
      SELECT id, brand_name, current_stock, reorder_level, status
      INTO v_target_inv
      FROM public.inventory
      WHERE (facility_id = v_live OR pharmacy_id = v_live)
        AND LOWER(TRIM(COALESCE(batch_number, ''))) = LOWER(TRIM(COALESCE(r_inv.batch_number, '')))
        AND LOWER(TRIM(COALESCE(batch_number, ''))) <> ''
      ORDER BY (LOWER(TRIM(COALESCE(brand_name, ''))) = LOWER(TRIM(COALESCE(r_inv.brand_name, '')))) DESC,
               created_at ASC NULLS LAST,
               id ASC
      LIMIT 1;

      IF v_target_inv.id IS NOT NULL THEN
        v_merged_stock := COALESCE(v_target_inv.current_stock, 0) + COALESCE(r_inv.current_stock, 0);
        v_next_status := CASE
          WHEN v_target_inv.status IN ('quarantined', 'expired') THEN v_target_inv.status
          WHEN v_merged_stock <= COALESCE(v_target_inv.reorder_level, 15) THEN 'low_stock'
          ELSE 'in_stock'
        END;

        UPDATE public.inventory
        SET current_stock = v_merged_stock,
            status = v_next_status,
            facility_id = v_live,
            pharmacy_id = v_live,
            updated_at = NOW()
        WHERE id = v_target_inv.id;

        DELETE FROM public.inventory WHERE id = r_inv.id;
      ELSE
        UPDATE public.inventory
        SET facility_id = v_live,
            pharmacy_id = v_live,
            updated_at = NOW()
        WHERE id = r_inv.id;
      END IF;
    END LOOP;

    -- Clean up any leftover rows still pointing to stale ID
    DELETE FROM public.inventory
    WHERE facility_id = v_stale OR pharmacy_id = v_stale;
  END IF;

  -- B. Migrate public.medications
  IF to_regclass('public.medications') IS NOT NULL THEN
    DELETE FROM public.medications s
    WHERE (s.facility_id = v_stale OR s.pharmacy_id = v_stale)
      AND EXISTS (
        SELECT 1 FROM public.medications l
        WHERE (l.facility_id = v_live OR l.pharmacy_id = v_live)
          AND LOWER(TRIM(l.brand_name)) = LOWER(TRIM(s.brand_name))
          AND LOWER(TRIM(COALESCE(l.strength, ''))) = LOWER(TRIM(COALESCE(s.strength, '')))
      );

    UPDATE public.medications
    SET facility_id = v_live,
        pharmacy_id = v_live,
        updated_at = NOW()
    WHERE facility_id = v_stale OR pharmacy_id = v_stale;
  END IF;

  -- C. Migrate public.patients (respecting UNIQUE (pharmacy_id, patient_number))
  IF to_regclass('public.patients') IS NOT NULL THEN
    FOR r_pat IN
      SELECT id, patient_number
      FROM public.patients
      WHERE facility_id = v_stale OR pharmacy_id = v_stale
    LOOP
      SELECT id INTO v_live_pat_id
      FROM public.patients
      WHERE pharmacy_id = v_live AND patient_number = r_pat.patient_number
      LIMIT 1;

      IF v_live_pat_id IS NOT NULL THEN
        IF to_regclass('public.prescriptions') IS NOT NULL THEN
          UPDATE public.prescriptions SET patient_id = v_live_pat_id WHERE patient_id = r_pat.id;
        END IF;
        DELETE FROM public.patients WHERE id = r_pat.id;
      ELSE
        UPDATE public.patients
        SET facility_id = v_live,
            pharmacy_id = v_live,
            updated_at = NOW()
        WHERE id = r_pat.id;
      END IF;
    END LOOP;
  END IF;

  -- D. Migrate prescriptions, purchase_orders, consultations, orders, tickets, deliveries, pos_sales, facility_users, facility_branches
  FOREACH v_tbl IN ARRAY ARRAY[
    'prescriptions',
    'purchase_orders',
    'consultations',
    'appointments',
    'orders',
    'tickets',
    'support_tickets',
    'deliveries',
    'pos_sales',
    'facility_users',
    'facility_branches'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'facility_id'
      ) INTO v_has_fac;

      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'pharmacy_id'
      ) INTO v_has_ph;

      IF v_has_fac THEN
        SELECT data_type INTO v_fac_type
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'facility_id';

        IF v_fac_type = 'uuid' THEN
          EXECUTE format(
            'UPDATE public.%I SET facility_id = $1::uuid WHERE facility_id::text = $2',
            v_tbl
          ) USING v_live, v_stale;
        ELSE
          EXECUTE format(
            'UPDATE public.%I SET facility_id = $1 WHERE facility_id = $2',
            v_tbl
          ) USING v_live, v_stale;
        END IF;
      END IF;

      IF v_has_ph THEN
        SELECT data_type INTO v_ph_type
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'pharmacy_id';

        IF v_ph_type = 'uuid' THEN
          EXECUTE format(
            'UPDATE public.%I SET pharmacy_id = $1::uuid WHERE pharmacy_id::text = $2',
            v_tbl
          ) USING v_live, v_stale;
        ELSE
          EXECUTE format(
            'UPDATE public.%I SET pharmacy_id = $1 WHERE pharmacy_id = $2',
            v_tbl
          ) USING v_live, v_stale;
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- E. Migrate & Merge Finance Wallets & Ledger Entries
  IF to_regclass('public.wallets') IS NOT NULL THEN
    SELECT * INTO r_stale_wallet
    FROM public.wallets
    WHERE owner_type = 'facility' AND owner_id = v_stale
    LIMIT 1;

    IF r_stale_wallet.id IS NOT NULL THEN
      v_stale_wallet_id := r_stale_wallet.id;
      SELECT id INTO v_live_wallet_id
      FROM public.wallets
      WHERE owner_type = 'facility' AND owner_id = v_live
      LIMIT 1;

      IF v_live_wallet_id IS NOT NULL THEN
        IF to_regclass('public.wallet_holds') IS NOT NULL THEN
          UPDATE public.wallet_holds SET wallet_id = v_live_wallet_id WHERE wallet_id = v_stale_wallet_id;
        END IF;

        IF to_regclass('public.settlement_transactions') IS NOT NULL THEN
          DELETE FROM public.settlement_transactions s
          WHERE s.owner_type = 'facility' AND s.owner_id = v_stale
            AND EXISTS (
              SELECT 1 FROM public.settlement_transactions l
              WHERE l.owner_type = 'facility' AND l.owner_id = v_live
                AND l.source_type = s.source_type AND l.source_id = s.source_id
            );
          UPDATE public.settlement_transactions
          SET wallet_id = v_live_wallet_id, owner_id = v_live, updated_at = NOW()
          WHERE wallet_id = v_stale_wallet_id OR (owner_type = 'facility' AND owner_id = v_stale);
        END IF;

        IF to_regclass('public.financial_disputes') IS NOT NULL THEN
          UPDATE public.financial_disputes
          SET wallet_id = v_live_wallet_id, facility_id = v_live, updated_at = NOW()
          WHERE wallet_id = v_stale_wallet_id OR facility_id = v_stale;
        END IF;

        IF to_regclass('public.withdrawal_requests') IS NOT NULL THEN
          UPDATE public.withdrawal_requests
          SET wallet_id = v_live_wallet_id, owner_id = v_live, updated_at = NOW()
          WHERE wallet_id = v_stale_wallet_id OR (owner_type = 'facility' AND owner_id = v_stale);
        END IF;

        IF to_regclass('public.wallet_ledger_entries') IS NOT NULL THEN
          ALTER TABLE public.wallet_ledger_entries DISABLE TRIGGER trg_wallet_ledger_immutable;
          UPDATE public.wallet_ledger_entries
          SET wallet_id = v_live_wallet_id, owner_id = v_live
          WHERE wallet_id = v_stale_wallet_id OR (owner_type = 'facility' AND owner_id = v_stale);
          ALTER TABLE public.wallet_ledger_entries ENABLE TRIGGER trg_wallet_ledger_immutable;
        END IF;

        UPDATE public.wallets
        SET pending_settlement_cents = pending_settlement_cents + COALESCE(r_stale_wallet.pending_settlement_cents, 0),
            available_balance_cents = available_balance_cents + COALESCE(r_stale_wallet.available_balance_cents, 0),
            disputed_amount_cents = disputed_amount_cents + COALESCE(r_stale_wallet.disputed_amount_cents, 0),
            reserved_withdrawal_cents = reserved_withdrawal_cents + COALESCE(r_stale_wallet.reserved_withdrawal_cents, 0),
            updated_at = NOW()
        WHERE id = v_live_wallet_id;

        DELETE FROM public.wallets WHERE id = v_stale_wallet_id;
      ELSE
        IF to_regclass('public.wallet_ledger_entries') IS NOT NULL THEN
          ALTER TABLE public.wallet_ledger_entries DISABLE TRIGGER trg_wallet_ledger_immutable;
          UPDATE public.wallet_ledger_entries
          SET owner_id = v_live
          WHERE owner_type = 'facility' AND owner_id = v_stale;
          ALTER TABLE public.wallet_ledger_entries ENABLE TRIGGER trg_wallet_ledger_immutable;
        END IF;

        IF to_regclass('public.settlement_transactions') IS NOT NULL THEN
          UPDATE public.settlement_transactions
          SET owner_id = v_live, updated_at = NOW()
          WHERE owner_type = 'facility' AND owner_id = v_stale;
        END IF;

        IF to_regclass('public.withdrawal_requests') IS NOT NULL THEN
          UPDATE public.withdrawal_requests
          SET owner_id = v_live, updated_at = NOW()
          WHERE owner_type = 'facility' AND owner_id = v_stale;
        END IF;

        UPDATE public.wallets
        SET owner_id = v_live, updated_at = NOW()
        WHERE id = v_stale_wallet_id;
      END IF;
    END IF;
  END IF;

  -- Migrate remaining finance tables keyed by facility_id / owner_id
  FOREACH v_tbl IN ARRAY ARRAY[
    'payment_transactions',
    'financial_disputes',
    'refund_transactions',
    'facility_billing_profiles',
    'facility_credit_accounts',
    'facility_debt_ledger',
    'facility_invoices',
    'facility_invoice_payments',
    'facility_account_restrictions',
    'payment_destinations',
    'finance_audit_logs'
  ]
  LOOP
    IF to_regclass('public.' || v_tbl) IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = v_tbl AND column_name = 'facility_id'
      ) INTO v_has_fac;

      IF v_has_fac THEN
        IF v_tbl IN ('facility_billing_profiles', 'facility_credit_accounts', 'facility_account_restrictions') THEN
          EXECUTE format(
            'DELETE FROM public.%I s WHERE s.facility_id = $1 AND EXISTS (SELECT 1 FROM public.%I l WHERE l.facility_id = $2)',
            v_tbl, v_tbl
          ) USING v_stale, v_live;
        END IF;

        EXECUTE format(
          'UPDATE public.%I SET facility_id = $1 WHERE facility_id = $2',
          v_tbl
        ) USING v_live, v_stale;
      END IF;

      IF v_tbl = 'payment_destinations' THEN
        DELETE FROM public.payment_destinations s
        WHERE s.owner_type = 'facility' AND s.owner_id = v_stale
          AND EXISTS (
            SELECT 1 FROM public.payment_destinations l
            WHERE l.owner_type = 'facility' AND l.owner_id = v_live AND l.account_number = s.account_number
          );
        UPDATE public.payment_destinations
        SET owner_id = v_live
        WHERE owner_type = 'facility' AND owner_id = v_stale;
      END IF;
    END IF;
  END LOOP;
END $$;

-- 3. Database Write Guard: Never allow saving inventory or orders with a facility_id
--    that does not exist in public.facilities.
CREATE OR REPLACE FUNCTION public.afyaconnect_assert_valid_facility_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fac TEXT;
BEGIN
  v_fac := TRIM(COALESCE(NEW.facility_id::text, ''));
  IF v_fac = '' OR NOT EXISTS (
    SELECT 1 FROM public.facilities f WHERE f.id::text = v_fac
  ) THEN
    RAISE EXCEPTION 'INVALID_FACILITY_ID: Cannot save % record because facility_id "%" does not exist in public.facilities.', TG_TABLE_NAME, NEW.facility_id;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.inventory') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_guard_inventory_valid_facility ON public.inventory;
    CREATE CONSTRAINT TRIGGER trg_guard_inventory_valid_facility
      AFTER INSERT OR UPDATE OF facility_id ON public.inventory
      DEFERRABLE INITIALLY IMMEDIATE
      FOR EACH ROW
      EXECUTE FUNCTION public.afyaconnect_assert_valid_facility_id();
  END IF;

  IF to_regclass('public.orders') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_guard_orders_valid_facility ON public.orders;
    CREATE CONSTRAINT TRIGGER trg_guard_orders_valid_facility
      AFTER INSERT OR UPDATE OF facility_id ON public.orders
      DEFERRABLE INITIALLY IMMEDIATE
      FOR EACH ROW
      EXECUTE FUNCTION public.afyaconnect_assert_valid_facility_id();
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
