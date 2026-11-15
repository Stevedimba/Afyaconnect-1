-- AfyaConnect Multi-Facility Healthcare Access & Corporate Whitelisting Module
-- Compatible with Supabase PostgreSQL 15+ and Row Level Security (RLS)
-- Strictly enforces Kenya DPA 2019, PPB/KMPDC/COC/KNDI/KCPA tenancy & clinical isolation boundaries

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper functions for RLS (safe idempotent creation)
CREATE OR REPLACE FUNCTION public.afyaconnect_current_user_id()
RETURNS TEXT AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', ''),
    NULLIF(auth.uid()::text, '')
  );
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION public.afyaconnect_current_role()
RETURNS TEXT AS $$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::jsonb ->> 'role',
    current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'role',
    ''
  );
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION public.afyaconnect_current_facility_id()
RETURNS TEXT AS $$
  SELECT COALESCE(
    current_setting('request.jwt.claims', true)::jsonb ->> 'pharmacy_id',
    current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'pharmacy_id',
    ''
  );
$$ LANGUAGE sql STABLE;

-- 1. Facility Types (Reference classification)
CREATE TABLE IF NOT EXISTS public.facility_types (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL CHECK (code IN ('pharmacy', 'professional_centre')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  supports_branches BOOLEAN NOT NULL DEFAULT TRUE,
  supports_corporate_billing BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.facility_types (id, code, name, description)
VALUES
  ('ft_pharmacy', 'pharmacy', 'Pharmacy Facility', 'For pharmacy owners, pharmacists and pharmacy assistants providing dispensary, Rx, OTC and delivery services.'),
  ('ft_professional_centre', 'professional_centre', 'Professional Centre', 'For individual or multiple healthcare professionals providing physical and virtual healthcare services.')
ON CONFLICT (code) DO NOTHING;

-- 2. Facilities (Pharmacy Facilities & Professional Centres)
CREATE TABLE IF NOT EXISTS public.facilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_code TEXT UNIQUE NOT NULL,
  facility_type TEXT NOT NULL REFERENCES public.facility_types(code),
  practice_mode TEXT CHECK (practice_mode IN ('individual', 'multi_professional')),
  name TEXT NOT NULL,
  registration_number TEXT,
  licensing_body TEXT,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  county TEXT NOT NULL DEFAULT 'Nairobi County',
  sub_county TEXT,
  address TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  operating_hours TEXT DEFAULT 'Mon-Sat 08:00-18:00',
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'active', 'suspended', 'deactivated')),
  approval_status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (approval_status IN ('pending_approval', 'approved', 'rejected')),
  subscription_plan TEXT NOT NULL DEFAULT 'standard',
  consultation_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_facilities_type_status ON public.facilities(facility_type, status);

-- 3. Facility Branches
CREATE TABLE IF NOT EXISTS public.facility_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  branch_code TEXT NOT NULL,
  name TEXT NOT NULL,
  premise_license_number TEXT,
  supervisor_name TEXT,
  county TEXT NOT NULL DEFAULT 'Nairobi County',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT,
  email TEXT,
  consultation_rooms JSONB NOT NULL DEFAULT '[]'::jsonb,
  operating_hours TEXT DEFAULT 'Mon-Sat 08:00-18:00',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending_inspection', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, branch_code)
);

-- 4. Facility Users (Staff & Practitioner Access Control)
CREATE TABLE IF NOT EXISTS public.facility_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('superadmin', 'admin', 'centre_admin', 'professional', 'pharmacist', 'pharmTech', 'assistant')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_facility_users_user ON public.facility_users(user_id);

-- 5. Dynamic Professional Categories (SuperAdmin Extensible)
CREATE TABLE IF NOT EXISTS public.professional_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  licensing_body TEXT NOT NULL DEFAULT 'Regulatory Council',
  description TEXT NOT NULL DEFAULT '',
  default_consultation_modes TEXT[] NOT NULL DEFAULT ARRAY['physical', 'phone', 'video', 'chat'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.professional_categories (slug, name, licensing_body, description, sort_order)
VALUES
  ('general_practitioner', 'General Practitioner (Doctor)', 'KMPDC', 'Registered medical doctors offering primary care, diagnostics and chronic disease consultations.', 1),
  ('clinical_pharmacist', 'Clinical Pharmacist', 'PPB', 'Registered pharmacists specializing in medication therapy management, polypharmacy review and adherence.', 2),
  ('clinical_officer', 'Clinical Officer', 'Clinical Officers Council (COC)', 'Licensed clinical officers providing acute outpatient consultations and primary health screening.', 3),
  ('nutritionist_dietitian', 'Nutritionist & Dietitian', 'KNDI', 'Clinical nutritionists providing therapeutic diet planning for metabolic, renal and wellness care.', 4),
  ('counsellor', 'Counsellor', 'KCPA', 'Certified counselling practitioners providing structured mental wellness and psychosocial support.', 5),
  ('psychologist', 'Psychologist', 'KCPA / Psychologists Board', 'Licensed psychologists providing behavioural therapy, trauma support and psychological assessments.', 6)
ON CONFLICT (slug) DO NOTHING;

-- 6. Healthcare Professionals (Linked to Parent Professional Centre)
CREATE TABLE IF NOT EXISTS public.professionals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  user_id TEXT,
  branch_id UUID REFERENCES public.facility_branches(id) ON DELETE SET NULL,
  category_id UUID NOT NULL REFERENCES public.professional_categories(id),
  full_name TEXT NOT NULL,
  title TEXT,
  photo_url TEXT,
  bio TEXT NOT NULL DEFAULT '',
  qualifications TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  registration_number TEXT NOT NULL,
  licensing_body TEXT NOT NULL,
  years_experience INTEGER NOT NULL DEFAULT 0 CHECK (years_experience >= 0),
  specializations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  languages TEXT[] NOT NULL DEFAULT ARRAY['English', 'Swahili'],
  consultation_fee_kes NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (consultation_fee_kes >= 0),
  physical_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  phone_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  video_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  chat_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  verification_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (verification_status IN ('unverified', 'pending_review', 'verified', 'rejected')),
  verified_at TIMESTAMPTZ,
  verified_by TEXT,
  rejection_reason TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_professionals_facility_verified ON public.professionals(facility_id, verification_status, status);

-- 7. Professional Credentials & Licenses
CREATE TABLE IF NOT EXISTS public.professional_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id UUID NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  credential_type TEXT NOT NULL CHECK (credential_type IN ('practice_license', 'degree_certificate', 'national_id', 'specialist_certificate', 'indemnity_cover')),
  document_name TEXT NOT NULL,
  license_number TEXT,
  issuing_body TEXT,
  expiry_date DATE,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  document_url TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (review_status IN ('pending_review', 'verified', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  review_notes TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Professional Services & Pricing
CREATE TABLE IF NOT EXISTS public.professional_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  professional_id UUID REFERENCES public.professionals(id) ON DELETE CASCADE,
  service_category TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes >= 5),
  fee_kes NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (fee_kes >= 0),
  supported_modes TEXT[] NOT NULL DEFAULT ARRAY['physical', 'phone', 'video', 'chat'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Professional Availability Schedules
CREATE TABLE IF NOT EXISTS public.professional_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id UUID NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.facility_branches(id) ON DELETE SET NULL,
  consultation_room TEXT,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (slot_duration_minutes BETWEEN 10 AND 180),
  allowed_modes TEXT[] NOT NULL DEFAULT ARRAY['physical', 'phone', 'video', 'chat'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Consultation Modes Configuration per Facility
CREATE TABLE IF NOT EXISTS public.consultation_modes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  mode_type TEXT NOT NULL CHECK (mode_type IN ('physical', 'phone', 'video', 'chat')),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  provider_ref TEXT,
  instructions TEXT,
  reschedule_window_hours INTEGER NOT NULL DEFAULT 6,
  cancellation_window_hours INTEGER NOT NULL DEFAULT 12,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (facility_id, mode_type)
);

-- 11. Appointments (Physical & Virtual Consultations)
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_number TEXT UNIQUE NOT NULL,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE RESTRICT,
  branch_id UUID REFERENCES public.facility_branches(id) ON DELETE SET NULL,
  professional_id UUID NOT NULL REFERENCES public.professionals(id) ON DELETE RESTRICT,
  service_id UUID REFERENCES public.professional_services(id) ON DELETE SET NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  consultation_mode TEXT NOT NULL CHECK (consultation_mode IN ('physical', 'phone', 'video', 'chat')),
  scheduled_date DATE NOT NULL,
  scheduled_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  consultation_room TEXT,
  fee_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'personal_mpesa' CHECK (payment_method IN ('personal_mpesa', 'personal_dtb', 'corporate_full', 'corporate_split')),
  corporate_client_id UUID,
  corporate_member_id UUID,
  corporate_covered_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  customer_copay_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'corporate_billed', 'partial_paid', 'refunded')),
  payment_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'confirmed', 'awaiting_consultation', 'in_progress', 'completed', 'cancelled', 'rescheduled', 'no_show')),
  reason_notes TEXT,
  cancellation_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_appointments_facility_date ON public.appointments(facility_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON public.appointments(customer_id, created_at DESC);

-- 12. Consultation Sessions (Confidential Clinical Encounters — Restricted Access)
CREATE TABLE IF NOT EXISTS public.consultation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID UNIQUE NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  professional_id UUID NOT NULL REFERENCES public.professionals(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('physical', 'phone', 'video', 'chat')),
  video_room_url TEXT,
  video_access_token TEXT,
  telephony_call_id TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  confidential_clinical_notes TEXT,
  customer_summary TEXT,
  recommendations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  prescribed_medications JSONB NOT NULL DEFAULT '[]'::jsonb,
  follow_up_date DATE,
  follow_up_notes TEXT,
  session_status TEXT NOT NULL DEFAULT 'scheduled' CHECK (session_status IN ('scheduled', 'active', 'completed', 'terminated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Consultation Messages (Confidential Participant Messaging — Restricted Access)
CREATE TABLE IF NOT EXISTS public.consultation_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL CHECK (sender_type IN ('customer', 'professional', 'system')),
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  message_text TEXT NOT NULL,
  attachment_url TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_consultation_messages_appt ON public.consultation_messages(appointment_id, sent_at ASC);

-- 14. Corporate Clients (Owned by Pharmacy or Professional Centre)
CREATE TABLE IF NOT EXISTS public.corporate_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  organization_name TEXT NOT NULL,
  registration_number TEXT,
  contact_person TEXT NOT NULL,
  corporate_email TEXT NOT NULL,
  corporate_phone TEXT NOT NULL,
  billing_address TEXT NOT NULL DEFAULT '',
  billing_contact TEXT,
  payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'inactive')),
  credit_limit_kes NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (credit_limit_kes >= 0),
  current_balance_kes NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (current_balance_kes >= 0),
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  contract_attachment_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_corporate_clients_facility ON public.corporate_clients(facility_id, status);

-- 15. Corporate Members (Whitelisted Beneficiaries)
CREATE TABLE IF NOT EXISTS public.corporate_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  corporate_client_id UUID NOT NULL REFERENCES public.corporate_clients(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  employee_member_number TEXT,
  department TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'expired')),
  authorized_services TEXT[] NOT NULL DEFAULT ARRAY['otc_medicines', 'prescription_medicines', 'consultations'],
  benefit_limit_kes NUMERIC(12, 2),
  used_benefit_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_corporate_members_lookup ON public.corporate_members(facility_id, corporate_client_id, phone, email);

-- 16. Corporate Service Entitlements & Agreed Rates
CREATE TABLE IF NOT EXISTS public.corporate_service_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  corporate_client_id UUID NOT NULL REFERENCES public.corporate_clients(id) ON DELETE CASCADE,
  service_category TEXT NOT NULL CHECK (service_category IN ('otc_medicines', 'prescription_medicines', 'consultations', 'diagnostics', 'delivery', 'all_services')),
  is_authorized BOOLEAN NOT NULL DEFAULT TRUE,
  coverage_percentage NUMERIC(5, 2) NOT NULL DEFAULT 100 CHECK (coverage_percentage >= 0 AND coverage_percentage <= 100),
  copay_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (copay_percentage >= 0 AND copay_percentage <= 100),
  agreed_rate_kes NUMERIC(12, 2),
  per_visit_cap_kes NUMERIC(12, 2),
  annual_member_cap_kes NUMERIC(12, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (corporate_client_id, service_category)
);

-- 17. Corporate Billing Accounts (Receivables Ledger Snapshot)
CREATE TABLE IF NOT EXISTS public.corporate_billing_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  corporate_client_id UUID UNIQUE NOT NULL REFERENCES public.corporate_clients(id) ON DELETE CASCADE,
  credit_limit_kes NUMERIC(14, 2) NOT NULL DEFAULT 0,
  outstanding_balance_kes NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_billed_kes NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_collected_kes NUMERIC(14, 2) NOT NULL DEFAULT 0,
  last_statement_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. Corporate Transactions (Immutable Atomic Charge Log)
CREATE TABLE IF NOT EXISTS public.corporate_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  corporate_client_id UUID NOT NULL REFERENCES public.corporate_clients(id) ON DELETE RESTRICT,
  corporate_member_id UUID NOT NULL REFERENCES public.corporate_members(id) ON DELETE RESTRICT,
  reference_type TEXT NOT NULL CHECK (reference_type IN ('otc_order', 'prescription_order', 'consultation', 'service_charge')),
  reference_id TEXT NOT NULL,
  service_category TEXT NOT NULL,
  gross_amount_kes NUMERIC(12, 2) NOT NULL CHECK (gross_amount_kes >= 0),
  corporate_covered_kes NUMERIC(12, 2) NOT NULL CHECK (corporate_covered_kes >= 0),
  customer_copay_kes NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (customer_copay_kes >= 0),
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'invoiced', 'settled', 'reversed')),
  invoice_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. Corporate Invoices (Receivables)
CREATE TABLE IF NOT EXISTS public.corporate_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  corporate_client_id UUID NOT NULL REFERENCES public.corporate_clients(id) ON DELETE RESTRICT,
  invoice_number TEXT UNIQUE NOT NULL,
  billing_period_start DATE NOT NULL,
  billing_period_end DATE NOT NULL,
  total_amount_kes NUMERIC(14, 2) NOT NULL CHECK (total_amount_kes >= 0),
  amount_paid_kes NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount_paid_kes >= 0),
  balance_due_kes NUMERIC(14, 2) NOT NULL CHECK (balance_due_kes >= 0),
  due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'partial', 'paid', 'overdue', 'void')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Corporate Payments
CREATE TABLE IF NOT EXISTS public.corporate_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id UUID NOT NULL REFERENCES public.facilities(id) ON DELETE CASCADE,
  corporate_client_id UUID NOT NULL REFERENCES public.corporate_clients(id) ON DELETE RESTRICT,
  corporate_invoice_id UUID REFERENCES public.corporate_invoices(id) ON DELETE SET NULL,
  amount_kes NUMERIC(14, 2) NOT NULL CHECK (amount_kes > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('bank_transfer', 'mpesa_paybill', 'cheque', 'eft', 'rtgs')),
  payment_reference TEXT NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_by TEXT NOT NULL,
  notes TEXT
);

-- Atomic Server-Side Corporate Charge Function (prevents race-condition credit overruns)
CREATE OR REPLACE FUNCTION public.record_corporate_charge(
  p_facility_id UUID,
  p_corporate_client_id UUID,
  p_corporate_member_id UUID,
  p_reference_type TEXT,
  p_reference_id TEXT,
  p_service_category TEXT,
  p_gross_amount_kes NUMERIC,
  p_corporate_covered_kes NUMERIC,
  p_customer_copay_kes NUMERIC
)
RETURNS UUID AS $$
DECLARE
  v_client_credit NUMERIC;
  v_client_balance NUMERIC;
  v_client_status TEXT;
  v_member_status TEXT;
  v_member_expiry DATE;
  v_member_limit NUMERIC;
  v_member_used NUMERIC;
  v_tx_id UUID;
BEGIN
  SELECT credit_limit_kes, current_balance_kes, status
  INTO v_client_credit, v_client_balance, v_client_status
  FROM public.corporate_clients
  WHERE id = p_corporate_client_id AND facility_id = p_facility_id
  FOR UPDATE;

  IF NOT FOUND OR v_client_status <> 'active' THEN
    RAISE EXCEPTION 'Corporate client is inactive or does not belong to this facility';
  END IF;

  IF (v_client_balance + p_corporate_covered_kes) > v_client_credit THEN
    RAISE EXCEPTION 'Corporate credit limit exceeded';
  END IF;

  SELECT status, expiry_date, benefit_limit_kes, used_benefit_kes
  INTO v_member_status, v_member_expiry, v_member_limit, v_member_used
  FROM public.corporate_members
  WHERE id = p_corporate_member_id AND corporate_client_id = p_corporate_client_id AND facility_id = p_facility_id
  FOR UPDATE;

  IF NOT FOUND OR v_member_status <> 'active' THEN
    RAISE EXCEPTION 'Corporate member is suspended or inactive';
  END IF;

  IF v_member_expiry IS NOT NULL AND v_member_expiry < CURRENT_DATE THEN
    RAISE EXCEPTION 'Corporate membership has expired';
  END IF;

  IF v_member_limit IS NOT NULL AND (v_member_used + p_corporate_covered_kes) > v_member_limit THEN
    RAISE EXCEPTION 'Corporate member benefit cap exceeded';
  END IF;

  UPDATE public.corporate_clients
  SET current_balance_kes = current_balance_kes + p_corporate_covered_kes,
      updated_at = NOW()
  WHERE id = p_corporate_client_id;

  UPDATE public.corporate_members
  SET used_benefit_kes = used_benefit_kes + p_corporate_covered_kes,
      updated_at = NOW()
  WHERE id = p_corporate_member_id;

  INSERT INTO public.corporate_transactions (
    facility_id, corporate_client_id, corporate_member_id,
    reference_type, reference_id, service_category,
    gross_amount_kes, corporate_covered_kes, customer_copay_kes
  ) VALUES (
    p_facility_id, p_corporate_client_id, p_corporate_member_id,
    p_reference_type, p_reference_id, p_service_category,
    p_gross_amount_kes, p_corporate_covered_kes, p_customer_copay_kes
  ) RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- ROW LEVEL SECURITY (STRICT TENANCY + CLINICAL ISOLATION)
-- ==========================================
ALTER TABLE public.facility_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.professional_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_modes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_service_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_billing_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corporate_payments ENABLE ROW LEVEL SECURITY;

-- Reference catalogs readable publicly
CREATE POLICY p_facility_types_read ON public.facility_types FOR SELECT USING (true);
CREATE POLICY p_prof_categories_read ON public.professional_categories FOR SELECT USING (true);
CREATE POLICY p_prof_categories_superadmin_write ON public.professional_categories FOR ALL
  USING (public.afyaconnect_current_role() = 'superadmin');

-- Public discovery strictly shows ACTIVE facilities and VERIFIED professionals only
CREATE POLICY p_facilities_access ON public.facilities FOR SELECT
  USING (
    status = 'active'
    OR id::text = public.afyaconnect_current_facility_id()
    OR public.afyaconnect_current_role() = 'superadmin'
  );
CREATE POLICY p_facilities_write ON public.facilities FOR ALL
  USING (id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');

CREATE POLICY p_professionals_read ON public.professionals FOR SELECT
  USING (
    (verification_status = 'verified' AND status = 'active')
    OR facility_id::text = public.afyaconnect_current_facility_id()
    OR user_id = public.afyaconnect_current_user_id()
    OR public.afyaconnect_current_role() = 'superadmin'
  );
CREATE POLICY p_professionals_facility_write ON public.professionals FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');

-- Facility-scoped tables
CREATE POLICY p_branches_tenant ON public.facility_branches FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_facility_users_tenant ON public.facility_users FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_credentials_tenant ON public.professional_credentials FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_services_read ON public.professional_services FOR SELECT
  USING (is_active = TRUE OR facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_services_write ON public.professional_services FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_availability_read ON public.professional_availability FOR SELECT
  USING (is_active = TRUE OR facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_availability_write ON public.professional_availability FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_modes_tenant ON public.consultation_modes FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');

-- Appointments: owning customer, owning facility, or superadmin oversight metadata
CREATE POLICY p_appointments_access ON public.appointments FOR ALL
  USING (
    customer_id = public.afyaconnect_current_user_id()
    OR facility_id::text = public.afyaconnect_current_facility_id()
    OR public.afyaconnect_current_role() = 'superadmin'
  );

-- CRITICAL CONFIDENTIALITY GATE: SuperAdmin explicitly excluded from confidential consultation clinical notes & messages!
CREATE POLICY p_consultation_sessions_confidential ON public.consultation_sessions FOR ALL
  USING (
    customer_id = public.afyaconnect_current_user_id()
    OR facility_id::text = public.afyaconnect_current_facility_id()
  );

CREATE POLICY p_consultation_messages_confidential ON public.consultation_messages FOR ALL
  USING (
    facility_id::text = public.afyaconnect_current_facility_id()
    OR EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = consultation_messages.appointment_id
        AND a.customer_id = public.afyaconnect_current_user_id()
    )
  );

-- Corporate Client & Billing Isolation: Strictly bounded to owning facility (+ SuperAdmin oversight)
CREATE POLICY p_corp_clients_tenant ON public.corporate_clients FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_corp_members_tenant ON public.corporate_members FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_corp_entitlements_tenant ON public.corporate_service_entitlements FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_corp_billing_tenant ON public.corporate_billing_accounts FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_corp_tx_tenant ON public.corporate_transactions FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_corp_invoices_tenant ON public.corporate_invoices FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
CREATE POLICY p_corp_payments_tenant ON public.corporate_payments FOR ALL
  USING (facility_id::text = public.afyaconnect_current_facility_id() OR public.afyaconnect_current_role() = 'superadmin');
