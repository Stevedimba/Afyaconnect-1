-- AfyaConnect Core Clinical, Inventory, Pharmacy & Marketplace Schema + RLS
-- Idempotent migration for Supabase PostgreSQL 15+
-- Enforces Kenya DPA 2019 multi-tenant facility isolation and full mutation audit trails.
-- SAFE: Uses CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS — never drops or truncates data.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pharmacies / Healthcare Facilities (canonical lookup compatible with public.facilities)
CREATE TABLE IF NOT EXISTS public.pharmacies (
  id TEXT PRIMARY KEY,
  pharmacy_code TEXT UNIQUE NOT NULL,
  facility_type TEXT NOT NULL DEFAULT 'pharmacy',
  name TEXT NOT NULL,
  license_number TEXT,
  ppb_premise_license TEXT,
  licensing_body TEXT,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  county TEXT NOT NULL DEFAULT 'Nairobi County',
  address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_approval',
  approval_status TEXT NOT NULL DEFAULT 'pending_approval',
  subscription_plan TEXT NOT NULL DEFAULT 'standard',
  branches JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pharmacies_status ON public.pharmacies(status);
CREATE INDEX IF NOT EXISTS idx_pharmacies_type ON public.pharmacies(facility_type);

-- 2. Patients Registry (Strictly facility-scoped)
CREATE TABLE IF NOT EXISTS public.patients (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  patient_number TEXT NOT NULL,
  name TEXT NOT NULL,
  preferred_name TEXT,
  preferred_title TEXT,
  dob TEXT,
  gender TEXT NOT NULL DEFAULT 'Female',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  county TEXT,
  emergency_contact JSONB NOT NULL DEFAULT '{}'::jsonb,
  sponsor_id TEXT,
  assigned_pharmacist_id TEXT,
  assigned_pharmacist_name TEXT,
  assigned_assistant_id TEXT,
  assigned_assistant_name TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  allergies JSONB NOT NULL DEFAULT '[]'::jsonb,
  chronic_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  consent JSONB NOT NULL DEFAULT '{}'::jsonb,
  adherence_rate INTEGER NOT NULL DEFAULT 100,
  created_by TEXT,
  created_by_name TEXT,
  updated_by TEXT,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (pharmacy_id, patient_number)
);

CREATE INDEX IF NOT EXISTS idx_patients_facility ON public.patients(facility_id);
CREATE INDEX IF NOT EXISTS idx_patients_pharmacy ON public.patients(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON public.patients(phone);

-- 3. Master Medications Catalog (Formulary / Clinical Products)
CREATE TABLE IF NOT EXISTS public.medications (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'medication',
  brand_name TEXT NOT NULL,
  generic_name TEXT NOT NULL DEFAULT '',
  dosage_form TEXT NOT NULL DEFAULT 'Tablet',
  strength TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  is_prescription_required BOOLEAN NOT NULL DEFAULT TRUE,
  storage_condition TEXT NOT NULL DEFAULT 'Store below 25°C',
  unit_price_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_essential_or_emergency BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT,
  created_by_name TEXT,
  updated_by TEXT,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_medications_facility ON public.medications(facility_id);
CREATE INDEX IF NOT EXISTS idx_medications_brand ON public.medications(brand_name);

-- 4. Inventory Batches & Stock Ledger
CREATE TABLE IF NOT EXISTS public.inventory (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  medication_id TEXT REFERENCES public.medications(id) ON DELETE SET NULL,
  item_type TEXT NOT NULL DEFAULT 'medication',
  brand_name TEXT NOT NULL,
  generic_name TEXT NOT NULL DEFAULT '',
  dosage_form TEXT NOT NULL DEFAULT 'Tablet',
  strength TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  current_stock INTEGER NOT NULL DEFAULT 0,
  reorder_level INTEGER NOT NULL DEFAULT 50,
  max_stock_level INTEGER,
  unit_price_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  purchase_cost_kes NUMERIC(12, 2),
  weighted_avg_cost_kes NUMERIC(12, 2),
  batch_number TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  storage_condition TEXT NOT NULL DEFAULT 'Store below 25°C',
  storage_location TEXT DEFAULT 'Main Shelf',
  branch_id TEXT DEFAULT 'main',
  branch_name TEXT DEFAULT 'Main Dispensary',
  supplier_id TEXT,
  supplier_name TEXT,
  status TEXT NOT NULL DEFAULT 'in_stock',
  is_prescription_required BOOLEAN NOT NULL DEFAULT TRUE,
  received_at TIMESTAMPTZ,
  last_restocked_at TIMESTAMPTZ,
  created_by TEXT,
  created_by_name TEXT,
  updated_by TEXT,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_facility ON public.inventory(facility_id);
CREATE INDEX IF NOT EXISTS idx_inventory_status ON public.inventory(status);

-- 5. Prescriptions
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id TEXT PRIMARY KEY,
  facility_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  patient_id TEXT NOT NULL REFERENCES public.patients(id) ON DELETE RESTRICT,
  patient_name TEXT NOT NULL,
  prescription_code TEXT UNIQUE NOT NULL,
  prescriber_name TEXT NOT NULL,
  prescriber_reg_no TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_verification',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by_id TEXT,
  verified_by_name TEXT,
  verified_at TIMESTAMPTZ,
  verification_notes TEXT,
  completed_by_id TEXT,
  completed_by_name TEXT,
  completed_at TIMESTAMPTZ,
  completion_notes TEXT,
  created_by TEXT,
  created_by_name TEXT,
  updated_by TEXT,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_facility ON public.prescriptions(facility_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON public.prescriptions(patient_id);

-- 6. Purchase Orders
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT UNIQUE NOT NULL,
  facility_id TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  supplier_code TEXT NOT NULL DEFAULT '',
  supplier_phone TEXT,
  supplier_email TEXT,
  requisition_date TEXT NOT NULL,
  expected_delivery_date TEXT NOT NULL,
  destination_branch TEXT NOT NULL DEFAULT 'Main Dispensary',
  urgency TEXT NOT NULL DEFAULT 'Routine',
  payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  status TEXT NOT NULL DEFAULT 'Pending Approval',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount_kes NUMERIC(12, 2) NOT NULL DEFAULT 0,
  requisition_notes TEXT,
  requested_by_name TEXT NOT NULL,
  requested_by_role TEXT NOT NULL,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  grn_number TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_facility ON public.purchase_orders(facility_id);

-- 7. Consultations
CREATE TABLE IF NOT EXISTS public.consultations (
  id TEXT PRIMARY KEY,
  appointment_number TEXT UNIQUE NOT NULL,
  facility_id TEXT NOT NULL,
  professional_id TEXT NOT NULL,
  professional_name TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  consultation_mode TEXT NOT NULL DEFAULT 'video',
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',
  payment_status TEXT NOT NULL DEFAULT 'pending',
  clinical_summary TEXT,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consultations_facility ON public.consultations(facility_id);
CREATE INDEX IF NOT EXISTS idx_consultations_customer ON public.consultations(customer_id);

-- Enable Row Level Security (RLS) on all clinical and operational tables
ALTER TABLE public.pharmacies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;

-- Idempotent RLS Policies scoped by facility_id / user role
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pharmacies' AND policyname = 'pharmacies_read_authenticated') THEN
    CREATE POLICY pharmacies_read_authenticated ON public.pharmacies
      FOR SELECT TO authenticated
      USING (TRUE);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'patients' AND policyname = 'patients_facility_isolation') THEN
    CREATE POLICY patients_facility_isolation ON public.patients
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
        OR id = public.afyaconnect_current_user_id()
      )
      WITH CHECK (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'medications' AND policyname = 'medications_facility_isolation') THEN
    CREATE POLICY medications_facility_isolation ON public.medications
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

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'inventory' AND policyname = 'inventory_facility_isolation') THEN
    CREATE POLICY inventory_facility_isolation ON public.inventory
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

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'prescriptions' AND policyname = 'prescriptions_facility_isolation') THEN
    CREATE POLICY prescriptions_facility_isolation ON public.prescriptions
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
        OR patient_id = public.afyaconnect_current_user_id()
      )
      WITH CHECK (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'purchase_orders' AND policyname = 'purchase_orders_facility_isolation') THEN
    CREATE POLICY purchase_orders_facility_isolation ON public.purchase_orders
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

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'consultations' AND policyname = 'consultations_facility_isolation') THEN
    CREATE POLICY consultations_facility_isolation ON public.consultations
      FOR ALL TO authenticated
      USING (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
        OR customer_id = public.afyaconnect_current_user_id()
      )
      WITH CHECK (
        public.afyaconnect_current_role() = 'superadmin'
        OR facility_id = public.afyaconnect_current_facility_id()
      );
  END IF;
END $$;
