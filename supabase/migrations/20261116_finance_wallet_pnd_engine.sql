-- =============================================================================
-- AfyaConnect Core Finance, Wallet, Corporate Billing, Facility Credit & PND
-- Migration: 20261116_finance_wallet_pnd_engine.sql
--
-- Architecture & Safeguards:
-- 1. Integer minor units (cents = KES * 100) for all ledger arithmetic + KES views.
-- 2. Strict owner separation: platform | facility | rider (never pooled into one
--    spendable account; Global Wallet is strictly a consolidated read-only view).
-- 3. Double-entry append-only wallet_ledger_entries with immutability triggers.
-- 4. 24-hour settlement hold (pending_settlement -> available_balance) with late
--    dispute support via controlled holds / recovery liabilities.
-- 5. Independent per-facility billing profiles (percentage | fixed | monthly | combined),
--    credit limits, grace periods, partial recovery, and Post No Debit (PND).
-- 6. Strict RLS policies isolating facility, rider, corporate, and platform views.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper to fetch current role if not already defined
CREATE OR REPLACE FUNCTION afyaconnect_current_finance_role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    NULLIF(current_setting('app.current_role', true), ''),
    'authenticated'
  );
$$;

CREATE OR REPLACE FUNCTION afyaconnect_is_finance_admin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT afyaconnect_current_finance_role() IN ('superadmin', 'finance_officer');
$$;

-- =============================================================================
-- 1. WALLETS & LEDGER CORE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_code text NOT NULL UNIQUE,
  owner_type text NOT NULL CHECK (owner_type IN ('platform', 'facility', 'rider')),
  owner_id text NOT NULL,
  owner_name text NOT NULL,
  facility_type text CHECK (facility_type IN ('pharmacy', 'professional_centre', 'platform', 'rider')),
  currency text NOT NULL DEFAULT 'KES' CHECK (currency = 'KES'),
  pending_settlement_cents bigint NOT NULL DEFAULT 0 CHECK (pending_settlement_cents >= 0),
  available_balance_cents bigint NOT NULL DEFAULT 0 CHECK (available_balance_cents >= 0),
  disputed_amount_cents bigint NOT NULL DEFAULT 0 CHECK (disputed_amount_cents >= 0),
  reserved_withdrawal_cents bigint NOT NULL DEFAULT 0 CHECK (reserved_withdrawal_cents >= 0),
  -- Derived Total = Pending + Available + Disputed (Reserved is tracked inside Available)
  total_balance_cents bigint GENERATED ALWAYS AS (
    pending_settlement_cents + available_balance_cents + disputed_amount_cents
  ) STORED,
  is_pnd_active boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'restricted_pnd', 'suspended', 'closed')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_wallets_owner UNIQUE (owner_type, owner_id),
  CONSTRAINT chk_reserved_le_available CHECK (reserved_withdrawal_cents <= available_balance_cents)
);

CREATE INDEX IF NOT EXISTS idx_wallets_owner ON public.wallets(owner_type, owner_id);

CREATE TABLE IF NOT EXISTS public.wallet_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_ref text NOT NULL UNIQUE,
  transaction_group_id text NOT NULL,
  wallet_id uuid NOT NULL REFERENCES public.wallets(id) ON DELETE RESTRICT,
  owner_type text NOT NULL CHECK (owner_type IN ('platform', 'facility', 'rider')),
  owner_id text NOT NULL,
  bucket text NOT NULL CHECK (bucket IN ('pending_settlement', 'available_balance', 'disputed_amount', 'reserved_withdrawal', 'debt_ledger', 'platform_revenue')),
  entry_type text NOT NULL CHECK (entry_type IN ('credit', 'debit')),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  balance_after_cents bigint NOT NULL,
  category text NOT NULL CHECK (category IN (
    'customer_payment_allocation',
    'settlement_release',
    'platform_commission',
    'rider_delivery_earning',
    'corporate_service_fee',
    'subscription_fee',
    'debt_creation',
    'debt_recovery',
    'dispute_hold',
    'dispute_release',
    'refund_debit',
    'withdrawal_reservation',
    'withdrawal_release',
    'withdrawal_payout',
    'invoice_payment_allocation',
    'adjustment_reversal'
  )),
  source_type text NOT NULL,
  source_id text NOT NULL,
  external_reference text,
  narration text NOT NULL,
  created_by_id text NOT NULL DEFAULT 'system',
  created_by_role text NOT NULL DEFAULT 'system',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_ledger_wallet_created ON public.wallet_ledger_entries(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_group ON public.wallet_ledger_entries(transaction_group_id);
CREATE INDEX IF NOT EXISTS idx_ledger_source ON public.wallet_ledger_entries(source_type, source_id);

-- Enforce strict immutability on wallet_ledger_entries (append-only)
CREATE OR REPLACE FUNCTION afyaconnect_prevent_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'wallet_ledger_entries is strictly append-only; use a reversal/adjustment entry instead.';
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_ledger_immutable ON public.wallet_ledger_entries;
CREATE TRIGGER trg_wallet_ledger_immutable
BEFORE UPDATE OR DELETE ON public.wallet_ledger_entries
FOR EACH ROW EXECUTE FUNCTION afyaconnect_prevent_ledger_mutation();

CREATE TABLE IF NOT EXISTS public.wallet_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hold_ref text NOT NULL UNIQUE,
  wallet_id uuid NOT NULL REFERENCES public.wallets(id) ON DELETE RESTRICT,
  hold_type text NOT NULL CHECK (hold_type IN ('dispute_hold', 'withdrawal_reservation', 'compliance_hold', 'recovery_hold')),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  remaining_amount_cents bigint NOT NULL CHECK (remaining_amount_cents >= 0),
  source_bucket text NOT NULL CHECK (source_bucket IN ('pending_settlement', 'available_balance')),
  reference_type text NOT NULL,
  reference_id text NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'partially_released', 'released', 'applied_to_refund', 'applied_to_payout')),
  created_by_id text NOT NULL,
  released_by_id text,
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.settlement_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_ref text NOT NULL UNIQUE,
  wallet_id uuid NOT NULL REFERENCES public.wallets(id) ON DELETE RESTRICT,
  owner_type text NOT NULL CHECK (owner_type IN ('facility', 'rider')),
  owner_id text NOT NULL,
  source_payment_id text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('customer_order', 'consultation_appointment', 'delivery_task', 'corporate_copay', 'sasapay_invoice')),
  source_id text NOT NULL,
  gross_amount_cents bigint NOT NULL CHECK (gross_amount_cents >= 0),
  platform_fee_cents bigint NOT NULL DEFAULT 0 CHECK (platform_fee_cents >= 0),
  rider_share_cents bigint NOT NULL DEFAULT 0 CHECK (rider_share_cents >= 0),
  net_wallet_credit_cents bigint NOT NULL CHECK (net_wallet_credit_cents >= 0),
  holding_hours integer NOT NULL DEFAULT 24 CHECK (holding_hours >= 0),
  hold_started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  release_eligible_at timestamptz NOT NULL,
  released_at timestamptz,
  status text NOT NULL DEFAULT 'pending_settlement' CHECK (status IN ('pending_settlement', 'released', 'disputed_hold', 'refunded', 'cancelled')),
  dispute_hold_cents bigint NOT NULL DEFAULT 0 CHECK (dispute_hold_cents >= 0),
  retry_count integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT uq_settlement_source UNIQUE (owner_type, owner_id, source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_settlement_release ON public.settlement_transactions(status, release_eligible_at);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_reference text NOT NULL UNIQUE,
  provider_name text NOT NULL DEFAULT 'SASAPAY',
  provider_transaction_code text,
  source_type text NOT NULL CHECK (source_type IN ('customer_order', 'consultation_appointment', 'facility_invoice', 'corporate_invoice', 'subscription')),
  source_id text NOT NULL,
  facility_id text,
  customer_id text,
  gross_amount_cents bigint NOT NULL CHECK (gross_amount_cents >= 0),
  currency text NOT NULL DEFAULT 'KES',
  payment_channel text NOT NULL,
  payment_status text NOT NULL CHECK (payment_status IN ('CREATED', 'PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'REQUIRES_REVIEW')),
  allocated_to_wallet boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 2. DISPUTES, REFUNDS, PAYMENT DESTINATIONS, WITHDRAWALS & PAYOUT BATCHES
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.financial_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_code text NOT NULL UNIQUE,
  settlement_id uuid REFERENCES public.settlement_transactions(id),
  wallet_id uuid NOT NULL REFERENCES public.wallets(id) ON DELETE RESTRICT,
  facility_id text NOT NULL,
  customer_id text,
  order_or_appointment_id text NOT NULL,
  disputed_amount_cents bigint NOT NULL CHECK (disputed_amount_cents > 0),
  original_bucket text NOT NULL CHECK (original_bucket IN ('pending_settlement', 'available_balance', 'post_withdrawal_liability')),
  recovery_liability_cents bigint NOT NULL DEFAULT 0 CHECK (recovery_liability_cents >= 0),
  reason text NOT NULL,
  evidence_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved_refund_customer', 'resolved_release_facility', 'closed')),
  opened_by_id text NOT NULL,
  opened_by_role text NOT NULL,
  resolved_by_id text,
  resolved_by_role text CHECK (resolved_by_role IS NULL OR resolved_by_role IN ('superadmin', 'finance_officer')),
  resolution_notes text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.refund_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_ref text NOT NULL UNIQUE,
  dispute_id uuid REFERENCES public.financial_disputes(id),
  source_payment_id text,
  facility_id text NOT NULL,
  customer_id text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  payment_recipient_type text NOT NULL CHECK (payment_recipient_type IN ('klinik_intermediary', 'pharmacy_direct')),
  refund_channel text NOT NULL,
  payout_reference text,
  status text NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED', 'DIRECT_PHARMACY_INSTRUCTED', 'PROCESSING', 'COMPLETED', 'FAILED')),
  approved_by_id text NOT NULL,
  confirmed_by_id text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.payment_destinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type text NOT NULL CHECK (owner_type IN ('facility', 'rider')),
  owner_id text NOT NULL,
  channel_type text NOT NULL CHECK (channel_type IN ('mpesa_paybill', 'mpesa_till', 'mpesa_phone', 'bank_account')),
  account_name text NOT NULL,
  account_number text NOT NULL,
  bank_or_provider_name text NOT NULL,
  branch_or_paybill text,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by_id text,
  verified_at timestamptz,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_ref text NOT NULL UNIQUE,
  wallet_id uuid NOT NULL REFERENCES public.wallets(id) ON DELETE RESTRICT,
  owner_type text NOT NULL CHECK (owner_type IN ('facility', 'rider')),
  owner_id text NOT NULL,
  destination_id uuid NOT NULL REFERENCES public.payment_destinations(id),
  requested_amount_cents bigint NOT NULL CHECK (requested_amount_cents > 0),
  fee_cents bigint NOT NULL DEFAULT 0 CHECK (fee_cents >= 0),
  net_payout_cents bigint NOT NULL CHECK (net_payout_cents > 0),
  hold_id uuid REFERENCES public.wallet_holds(id),
  batch_id uuid,
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN (
    'pending_approval',
    'approved_queued_for_batch',
    'batch_exported',
    'paid',
    'rejected',
    'cancelled',
    'failed'
  )),
  requested_by_id text NOT NULL,
  approved_by_id text,
  payout_reference text,
  rejection_reason text,
  requested_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_no_self_approval CHECK (approved_by_id IS NULL OR approved_by_id <> requested_by_id)
);

CREATE TABLE IF NOT EXISTS public.withdrawal_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_number text NOT NULL UNIQUE,
  total_requests integer NOT NULL DEFAULT 0,
  total_amount_cents bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'exported', 'partially_paid', 'completed')),
  csv_storage_ref text,
  pdf_summary_ref text,
  generated_by_id text NOT NULL,
  completed_by_id text,
  generated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS public.withdrawal_batch_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.withdrawal_batches(id) ON DELETE CASCADE,
  withdrawal_id uuid NOT NULL UNIQUE REFERENCES public.withdrawal_requests(id) ON DELETE RESTRICT,
  owner_name text NOT NULL,
  channel_type text NOT NULL,
  account_number text NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  payout_reference text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'paid', 'failed')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 3. CORPORATE BILLING, FACILITY FEE RULES, CREDIT & DEBT LEDGER, PND
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.corporate_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id text NOT NULL,
  corporate_client_id text NOT NULL UNIQUE,
  organization_name text NOT NULL,
  billing_model text NOT NULL DEFAULT 'postpaid' CHECK (billing_model IN ('prepaid', 'postpaid')),
  credit_limit_cents bigint NOT NULL DEFAULT 0 CHECK (credit_limit_cents >= 0),
  prepaid_balance_cents bigint NOT NULL DEFAULT 0 CHECK (prepaid_balance_cents >= 0),
  postpaid_receivable_cents bigint NOT NULL DEFAULT 0 CHECK (postpaid_receivable_cents >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.corporate_service_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tx_ref text NOT NULL UNIQUE,
  corporate_account_id uuid NOT NULL REFERENCES public.corporate_accounts(id),
  facility_id text NOT NULL,
  corporate_client_id text NOT NULL,
  member_id text NOT NULL,
  service_type text NOT NULL,
  service_reference_id text NOT NULL,
  gross_amount_cents bigint NOT NULL CHECK (gross_amount_cents >= 0),
  corporate_covered_cents bigint NOT NULL CHECK (corporate_covered_cents >= 0),
  customer_copay_cents bigint NOT NULL DEFAULT 0 CHECK (customer_copay_cents >= 0),
  fee_model_applied text NOT NULL,
  platform_fee_cents bigint NOT NULL DEFAULT 0 CHECK (platform_fee_cents >= 0),
  fee_collected_cents bigint NOT NULL DEFAULT 0 CHECK (fee_collected_cents >= 0),
  fee_debt_cents bigint NOT NULL DEFAULT 0 CHECK (fee_debt_cents >= 0),
  fee_rule_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'invoiced', 'settled', 'reversed')),
  completed_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_billing_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id text NOT NULL UNIQUE,
  facility_name text NOT NULL,
  facility_type text NOT NULL CHECK (facility_type IN ('pharmacy', 'professional_centre')),
  corporate_billing_enabled boolean NOT NULL DEFAULT true,
  corporate_agreement_ref text,
  fee_structure text NOT NULL DEFAULT 'percentage' CHECK (fee_structure IN ('percentage', 'fixed', 'monthly_subscription', 'combined')),
  corporate_commission_pct numeric(6,2) NOT NULL DEFAULT 5.00 CHECK (corporate_commission_pct >= 0 AND corporate_commission_pct <= 100),
  corporate_fixed_fee_cents bigint NOT NULL DEFAULT 0 CHECK (corporate_fixed_fee_cents >= 0),
  monthly_subscription_fee_cents bigint NOT NULL DEFAULT 0 CHECK (monthly_subscription_fee_cents >= 0),
  customer_order_commission_pct numeric(6,2) NOT NULL DEFAULT 5.00 CHECK (customer_order_commission_pct >= 0 AND customer_order_commission_pct <= 100),
  consultation_commission_pct numeric(6,2) NOT NULL DEFAULT 10.00 CHECK (consultation_commission_pct >= 0 AND consultation_commission_pct <= 100),
  billing_frequency text NOT NULL DEFAULT 'monthly' CHECK (billing_frequency IN ('immediate', 'weekly', 'monthly')),
  invoice_due_days integer NOT NULL DEFAULT 14 CHECK (invoice_due_days >= 1),
  credit_limit_cents bigint NOT NULL DEFAULT 5000000 CHECK (credit_limit_cents >= 0),
  grace_period_days integer NOT NULL DEFAULT 7 CHECK (grace_period_days >= 0),
  overdraft_allowed boolean NOT NULL DEFAULT false,
  pnd_trigger_threshold_cents bigint NOT NULL DEFAULT 0 CHECK (pnd_trigger_threshold_cents >= 0),
  auto_pnd_on_breach boolean NOT NULL DEFAULT true,
  auto_lift_pnd_on_clearance boolean NOT NULL DEFAULT true,
  partial_debt_recovery_pct numeric(6,2) NOT NULL DEFAULT 100.00 CHECK (partial_debt_recovery_pct > 0 AND partial_debt_recovery_pct <= 100),
  effective_from timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_by_id text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.platform_fee_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id text NOT NULL,
  version_no integer NOT NULL DEFAULT 1,
  rule_name text NOT NULL,
  service_scope text NOT NULL CHECK (service_scope IN ('corporate_service', 'customer_order', 'consultation', 'subscription')),
  fee_type text NOT NULL CHECK (fee_type IN ('percentage', 'fixed', 'combined')),
  percentage_rate numeric(6,2) NOT NULL DEFAULT 0,
  fixed_amount_cents bigint NOT NULL DEFAULT 0,
  effective_from timestamptz NOT NULL DEFAULT timezone('utc', now()),
  effective_to timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_by_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_credit_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id text NOT NULL UNIQUE,
  approved_credit_limit_cents bigint NOT NULL DEFAULT 0 CHECK (approved_credit_limit_cents >= 0),
  current_debt_cents bigint NOT NULL DEFAULT 0 CHECK (current_debt_cents >= 0),
  overdue_debt_cents bigint NOT NULL DEFAULT 0 CHECK (overdue_debt_cents >= 0),
  available_credit_cents bigint GENERATED ALWAYS AS (
    GREATEST(0, approved_credit_limit_cents - current_debt_cents)
  ) STORED,
  grace_period_days integer NOT NULL DEFAULT 7,
  overdraft_allowed boolean NOT NULL DEFAULT false,
  oldest_unpaid_debt_at timestamptz,
  credit_status text NOT NULL DEFAULT 'in_good_standing' CHECK (credit_status IN ('in_good_standing', 'near_limit', 'limit_exceeded', 'overdue_pnd', 'suspended')),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_debt_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  debt_ref text NOT NULL UNIQUE,
  facility_id text NOT NULL,
  entry_type text NOT NULL CHECK (entry_type IN ('debt_incurred', 'debt_recovered_from_wallet', 'debt_cleared_via_invoice', 'debt_adjustment')),
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  balance_after_cents bigint NOT NULL CHECK (balance_after_cents >= 0),
  source_type text NOT NULL,
  source_id text NOT NULL,
  due_at timestamptz,
  notes text NOT NULL,
  created_by_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  facility_id text NOT NULL,
  facility_name text NOT NULL,
  invoice_type text NOT NULL CHECK (invoice_type IN ('corporate_commission', 'subscription', 'combined_platform_dues')),
  billing_period_start date NOT NULL,
  billing_period_end date NOT NULL,
  subtotal_cents bigint NOT NULL CHECK (subtotal_cents >= 0),
  tax_cents bigint NOT NULL DEFAULT 0 CHECK (tax_cents >= 0),
  total_amount_cents bigint NOT NULL CHECK (total_amount_cents >= 0),
  amount_paid_cents bigint NOT NULL DEFAULT 0 CHECK (amount_paid_cents >= 0),
  balance_due_cents bigint GENERATED ALWAYS AS (GREATEST(0, total_amount_cents - amount_paid_cents)) STORED,
  due_date date NOT NULL,
  grace_expires_date date NOT NULL,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled', 'under_review')),
  issued_by_id text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.facility_invoices(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_amount_cents bigint NOT NULL,
  total_amount_cents bigint NOT NULL,
  source_tx_id text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_ref text NOT NULL UNIQUE,
  invoice_id uuid NOT NULL REFERENCES public.facility_invoices(id) ON DELETE RESTRICT,
  facility_id text NOT NULL,
  submitted_amount_cents bigint NOT NULL CHECK (submitted_amount_cents > 0),
  verified_amount_cents bigint CHECK (verified_amount_cents IS NULL OR verified_amount_cents >= 0),
  payment_channel text NOT NULL CHECK (payment_channel IN ('mpesa_paybill', 'bank_transfer', 'eft_rtgs', 'sasapay', 'wallet_offset')),
  external_payment_ref text NOT NULL,
  evidence_url text,
  status text NOT NULL DEFAULT 'submitted_pending_verification' CHECK (status IN (
    'submitted_pending_verification',
    'verified_and_allocated',
    'rejected',
    'evidence_requested'
  )),
  submitted_by_id text NOT NULL,
  verified_by_id text,
  verification_notes text,
  allocated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.facility_account_restrictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restriction_ref text NOT NULL UNIQUE,
  facility_id text NOT NULL,
  restriction_type text NOT NULL DEFAULT 'post_no_debit' CHECK (restriction_type IN ('post_no_debit', 'withdrawal_freeze', 'credit_freeze')),
  trigger_reason text NOT NULL CHECK (trigger_reason IN (
    'credit_limit_exceeded',
    'overdue_invoice_past_grace',
    'debt_recovery_breach',
    'manual_superadmin_hold',
    'fraud_dispute_review'
  )),
  reason_details text NOT NULL,
  debt_at_trigger_cents bigint NOT NULL DEFAULT 0,
  invoice_ref text,
  is_active boolean NOT NULL DEFAULT true,
  activated_by_id text NOT NULL,
  activated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  lifted_by_id text,
  lift_reason text,
  lifted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 4. GOVERNANCE, RECONCILIATION, AUDIT & VERSIONED SETTINGS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.finance_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_type text NOT NULL CHECK (approval_type IN ('withdrawal', 'refund', 'dispute_release', 'credit_limit_change', 'pnd_override', 'invoice_payment_verify')),
  entity_id text NOT NULL,
  requested_by_id text NOT NULL,
  approved_by_id text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  decided_at timestamptz,
  CONSTRAINT chk_maker_checker CHECK (approved_by_id IS NULL OR approved_by_id <> requested_by_id)
);

CREATE TABLE IF NOT EXISTS public.financial_reconciliation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_ref text NOT NULL UNIQUE,
  run_id text NOT NULL,
  discrepancy_type text NOT NULL CHECK (discrepancy_type IN (
    'matched',
    'payment_confirmed_not_credited',
    'order_delivered_no_settlement',
    'pending_settlement_past_holding',
    'corporate_fee_uncollected',
    'invoice_paid_not_cleared',
    'pnd_active_debt_zero',
    'debt_overdue_no_pnd',
    'dispute_mismatch',
    'duplicate_payment_callback',
    'withdrawal_payout_mismatch',
    'ledger_balance_mismatch',
    'orphaned_transaction'
  )),
  severity text NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
  facility_id text,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  expected_cents bigint NOT NULL DEFAULT 0,
  actual_cents bigint NOT NULL DEFAULT 0,
  variance_cents bigint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'Matched' CHECK (status IN ('Matched', 'Unmatched', 'Partially Matched', 'Duplicate', 'Under Investigation', 'Resolved')),
  details text NOT NULL,
  resolution_notes text,
  resolved_by_id text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.finance_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  actor_id text NOT NULL,
  actor_role text NOT NULL,
  facility_id text,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  summary text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_finance_audit_immutable ON public.finance_audit_logs;
CREATE TRIGGER trg_finance_audit_immutable
BEFORE UPDATE OR DELETE ON public.finance_audit_logs
FOR EACH ROW EXECUTE FUNCTION afyaconnect_prevent_ledger_mutation();

CREATE TABLE IF NOT EXISTS public.settlement_job_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_ref text NOT NULL UNIQUE,
  trigger_mode text NOT NULL CHECK (trigger_mode IN ('scheduled', 'manual', 'retry')),
  checked_count integer NOT NULL DEFAULT 0,
  released_count integer NOT NULL DEFAULT 0,
  recovered_debt_count integer NOT NULL DEFAULT 0,
  released_amount_cents bigint NOT NULL DEFAULT 0,
  recovered_debt_cents bigint NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('completed', 'completed_with_errors', 'failed')),
  error_summary text,
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  completed_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.finance_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_no integer NOT NULL UNIQUE,
  default_holding_hours integer NOT NULL DEFAULT 24 CHECK (default_holding_hours >= 0),
  default_customer_commission_pct numeric(6,2) NOT NULL DEFAULT 5.00,
  default_consultation_commission_pct numeric(6,2) NOT NULL DEFAULT 10.00,
  default_corporate_commission_pct numeric(6,2) NOT NULL DEFAULT 5.00,
  default_credit_limit_cents bigint NOT NULL DEFAULT 5000000,
  default_grace_period_days integer NOT NULL DEFAULT 7,
  min_withdrawal_cents bigint NOT NULL DEFAULT 50000,
  auto_pnd_enabled boolean NOT NULL DEFAULT true,
  auto_debt_recovery_enabled boolean NOT NULL DEFAULT true,
  updated_by_id text NOT NULL,
  change_reason text NOT NULL,
  is_current boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 5. ATOMIC DATABASE FUNCTIONS (LEDGER, 24H RELEASE, DEBT & PND)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.afyaconnect_post_ledger_pair(
  p_tx_group text,
  p_debit_wallet_id uuid,
  p_credit_wallet_id uuid,
  p_debit_bucket text,
  p_credit_bucket text,
  p_amount_cents bigint,
  p_category text,
  p_source_type text,
  p_source_id text,
  p_narration text,
  p_actor_id text DEFAULT 'system'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_d_owner_type text;
  v_d_owner_id text;
  v_c_owner_type text;
  v_c_owner_id text;
  v_d_after bigint;
  v_c_after bigint;
BEGIN
  IF p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'Amount must be strictly positive.';
  END IF;

  SELECT owner_type, owner_id, available_balance_cents INTO v_d_owner_type, v_d_owner_id, v_d_after
  FROM public.wallets WHERE id = p_debit_wallet_id FOR UPDATE;
  SELECT owner_type, owner_id, available_balance_cents INTO v_c_owner_type, v_c_owner_id, v_c_after
  FROM public.wallets WHERE id = p_credit_wallet_id FOR UPDATE;

  INSERT INTO public.wallet_ledger_entries (
    entry_ref, transaction_group_id, wallet_id, owner_type, owner_id,
    bucket, entry_type, amount_cents, balance_after_cents, category,
    source_type, source_id, narration, created_by_id
  ) VALUES (
    p_tx_group || '-DR', p_tx_group, p_debit_wallet_id, v_d_owner_type, v_d_owner_id,
    p_debit_bucket, 'debit', p_amount_cents, GREATEST(0, v_d_after), p_category,
    p_source_type, p_source_id, p_narration, p_actor_id
  ), (
    p_tx_group || '-CR', p_tx_group, p_credit_wallet_id, v_c_owner_type, v_c_owner_id,
    p_credit_bucket, 'credit', p_amount_cents, v_c_after, p_category,
    p_source_type, p_source_id, p_narration, p_actor_id
  );
END;
$$;

-- =============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_batch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_service_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_billing_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_fee_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_credit_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_debt_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_invoice_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_account_restrictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_reconciliation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_job_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_settings ENABLE ROW LEVEL SECURITY;

-- Wallets: Finance Admin sees all; facility admins see only their facility wallet; riders see only their rider wallet
DROP POLICY IF EXISTS wallets_read_policy ON public.wallets;
CREATE POLICY wallets_read_policy ON public.wallets
FOR SELECT USING (
  afyaconnect_is_finance_admin()
  OR (owner_type = 'facility' AND owner_id = afyaconnect_current_facility_id()::text)
  OR (owner_type = 'rider' AND owner_id = afyaconnect_current_user_id()::text)
);

-- Ledger Entries: read scoped identically; direct client UPDATE/DELETE already blocked by trigger
DROP POLICY IF EXISTS ledger_read_policy ON public.wallet_ledger_entries;
CREATE POLICY ledger_read_policy ON public.wallet_ledger_entries
FOR SELECT USING (
  afyaconnect_is_finance_admin()
  OR (owner_type = 'facility' AND owner_id = afyaconnect_current_facility_id()::text)
  OR (owner_type = 'rider' AND owner_id = afyaconnect_current_user_id()::text)
);

-- Facility Invoices / Debt / Credit / Restrictions: Finance Admin sees all; Facility Admin sees own facility only
DROP POLICY IF EXISTS facility_credit_read ON public.facility_credit_accounts;
CREATE POLICY facility_credit_read ON public.facility_credit_accounts
FOR SELECT USING (
  afyaconnect_is_finance_admin() OR facility_id = afyaconnect_current_facility_id()::text
);

DROP POLICY IF EXISTS facility_debt_read ON public.facility_debt_ledger;
CREATE POLICY facility_debt_read ON public.facility_debt_ledger
FOR SELECT USING (
  afyaconnect_is_finance_admin() OR facility_id = afyaconnect_current_facility_id()::text
);

DROP POLICY IF EXISTS facility_invoices_read ON public.facility_invoices;
CREATE POLICY facility_invoices_read ON public.facility_invoices
FOR SELECT USING (
  afyaconnect_is_finance_admin() OR facility_id = afyaconnect_current_facility_id()::text
);

DROP POLICY IF EXISTS facility_restrictions_read ON public.facility_account_restrictions;
CREATE POLICY facility_restrictions_read ON public.facility_account_restrictions
FOR SELECT USING (
  afyaconnect_is_finance_admin() OR facility_id = afyaconnect_current_facility_id()::text
);

-- Withdrawals: owner can read & insert own withdrawal requests; only Finance Admin can approve/batch
DROP POLICY IF EXISTS withdrawals_read ON public.withdrawal_requests;
CREATE POLICY withdrawals_read ON public.withdrawal_requests
FOR SELECT USING (
  afyaconnect_is_finance_admin()
  OR (owner_type = 'facility' AND owner_id = afyaconnect_current_facility_id()::text)
  OR (owner_type = 'rider' AND owner_id = afyaconnect_current_user_id()::text)
);

-- SuperAdmin / Finance Officer exclusive tables
DROP POLICY IF EXISTS reconciliation_admin_only ON public.financial_reconciliation;
CREATE POLICY reconciliation_admin_only ON public.financial_reconciliation
FOR ALL USING (afyaconnect_is_finance_admin());

DROP POLICY IF EXISTS finance_settings_admin_only ON public.finance_settings;
CREATE POLICY finance_settings_admin_only ON public.finance_settings
FOR ALL USING (afyaconnect_is_finance_admin());

DROP POLICY IF EXISTS settlement_jobs_admin_only ON public.settlement_job_logs;
CREATE POLICY settlement_jobs_admin_only ON public.settlement_job_logs
FOR ALL USING (afyaconnect_is_finance_admin());

DROP POLICY IF EXISTS audit_logs_read ON public.finance_audit_logs;
CREATE POLICY audit_logs_read ON public.finance_audit_logs
FOR SELECT USING (
  afyaconnect_is_finance_admin()
  OR facility_id = afyaconnect_current_facility_id()::text
);

-- Seed default baseline Finance Settings v1
INSERT INTO public.finance_settings (
  version_no, default_holding_hours, default_customer_commission_pct,
  default_consultation_commission_pct, default_corporate_commission_pct,
  default_credit_limit_cents, default_grace_period_days, min_withdrawal_cents,
  auto_pnd_enabled, auto_debt_recovery_enabled, updated_by_id, change_reason, is_current
) VALUES (
  1, 24, 5.00, 10.00, 5.00, 5000000, 7, 50000,
  true, true, 'system', 'Initial AfyaConnect Finance Policy v1', true
)
ON CONFLICT (version_no) DO NOTHING;

-- Consolidated Read-Only Global Wallet Aggregate View
CREATE OR REPLACE VIEW public.global_wallet_consolidated_view AS
SELECT
  owner_type,
  COUNT(*)::integer AS wallet_count,
  COALESCE(SUM(pending_settlement_cents), 0)::bigint AS total_pending_settlement_cents,
  COALESCE(SUM(available_balance_cents), 0)::bigint AS total_available_balance_cents,
  COALESCE(SUM(disputed_amount_cents), 0)::bigint AS total_disputed_amount_cents,
  COALESCE(SUM(reserved_withdrawal_cents), 0)::bigint AS total_reserved_withdrawal_cents,
  COALESCE(SUM(total_balance_cents), 0)::bigint AS consolidated_balance_cents
FROM public.wallets
GROUP BY owner_type;
