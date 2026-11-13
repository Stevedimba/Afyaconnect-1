-- AfyaConnect Legal, Privacy, Risk & Compliance Module
-- Compatible with Supabase PostgreSQL 15+ and Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Legal Documents Summary
CREATE TABLE IF NOT EXISTS public.legal_documents (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL CHECK (slug IN ('privacy-policy', 'terms-of-service', 'return-refund-policy')),
  title TEXT NOT NULL,
  subtitle TEXT,
  current_version TEXT NOT NULL,
  effective_date DATE NOT NULL,
  last_updated_date DATE NOT NULL,
  jurisdiction TEXT NOT NULL DEFAULT 'Republic of Kenya',
  requires_reconsent_version TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Legal Document Versions (Only status='published' readable publicly)
CREATE TABLE IF NOT EXISTS public.legal_document_versions (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL REFERENCES public.legal_documents(slug) ON DELETE CASCADE,
  document_title TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
  effective_date DATE NOT NULL,
  last_updated_date DATE NOT NULL,
  change_summary TEXT NOT NULL DEFAULT '',
  is_material_change BOOLEAN NOT NULL DEFAULT FALSE,
  requires_reconsent BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by_id TEXT,
  approved_by_name TEXT,
  published_at TIMESTAMPTZ,
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (slug, version)
);
CREATE INDEX IF NOT EXISTS idx_legal_doc_versions_slug_status ON public.legal_document_versions(slug, status);

-- 3. Immutable Append-Only User Consent Records
CREATE TABLE IF NOT EXISTS public.user_consents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  customer_id TEXT,
  user_name TEXT,
  user_email TEXT,
  user_phone TEXT,
  policy_type TEXT NOT NULL CHECK (policy_type IN ('terms_of_service', 'privacy_policy', 'return_refund_policy', 'health_data_processing', 'marketing_communications')),
  policy_version TEXT NOT NULL,
  consent_purpose TEXT NOT NULL,
  consent_status TEXT NOT NULL CHECK (consent_status IN ('granted', 'withdrawn')),
  marketing_consent BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL CHECK (source IN ('registration', 'checkout', 'reconsent', 'profile')),
  order_or_ticket_id TEXT,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  withdrawn_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_user_consents_user ON public.user_consents(user_id, accepted_at DESC);

-- 4. Pharmacy Compliance Profiles
CREATE TABLE IF NOT EXISTS public.pharmacy_compliance_profiles (
  id TEXT PRIMARY KEY,
  pharmacy_id TEXT UNIQUE NOT NULL,
  pharmacy_name TEXT NOT NULL,
  legal_entity_name TEXT NOT NULL,
  kra_pin TEXT,
  ppb_premise_license_no TEXT NOT NULL,
  ppb_license_expiry_date DATE NOT NULL,
  superintendent_pharmacist_name TEXT NOT NULL,
  superintendent_reg_no TEXT NOT NULL,
  superintendent_license_expiry_date DATE NOT NULL,
  physical_address TEXT NOT NULL,
  county TEXT,
  emergency_contact_phone TEXT NOT NULL,
  direct_mpesa_paybill_or_till TEXT,
  direct_mpesa_account_owner TEXT,
  compliance_status TEXT NOT NULL CHECK (compliance_status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED', 'SUSPENDED')),
  review_notes TEXT,
  verified_by_id TEXT,
  verified_by_name TEXT,
  verified_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Compliance Supporting Documents (Private Storage Bucket Metadata)
CREATE TABLE IF NOT EXISTS public.compliance_documents (
  id TEXT PRIMARY KEY,
  pharmacy_id TEXT NOT NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('ppb_premise_license', 'pharmacist_license', 'business_registration', 'kra_pin_cert', 'other')),
  doc_label TEXT NOT NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER,
  uploaded_by_id TEXT NOT NULL,
  uploaded_by_name TEXT NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  reviewer_notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_compliance_docs_pharmacy ON public.compliance_documents(pharmacy_id);

-- 6. Customer Return, Cancellation & Medicine Quality Requests
CREATE TABLE IF NOT EXISTS public.return_requests (
  id TEXT PRIMARY KEY,
  return_code TEXT UNIQUE NOT NULL,
  order_id TEXT NOT NULL,
  order_type TEXT NOT NULL CHECK (order_type IN ('otc', 'prescription_ticket')),
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  pharmacy_id TEXT NOT NULL,
  pharmacy_name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  affected_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_medicine_quality_incident BOOLEAN NOT NULL DEFAULT FALSE,
  quarantined_inventory_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  within_48_hours BOOLEAN NOT NULL DEFAULT TRUE,
  statutory_rights_note TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SUBMITTED', 'UNDER_PHARMACY_REVIEW', 'AWAITING_CUSTOMER_INFO', 'APPROVED_FOR_REPLACEMENT', 'APPROVED_FOR_REFUND', 'QUARANTINED', 'REJECTED', 'ESCALATED_TO_KLINIK', 'RESOLVED', 'CLOSED', 'CANCELLED_BEFORE_ACCEPTANCE')),
  requested_resolution TEXT NOT NULL,
  requested_refund_kes NUMERIC(12,2),
  pharmacy_response TEXT,
  rejection_reason TEXT,
  escalation_reason TEXT,
  resolution_notes TEXT,
  thread JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_return_requests_pharmacy ON public.return_requests(pharmacy_id, status);
CREATE INDEX IF NOT EXISTS idx_return_requests_customer ON public.return_requests(customer_id);

-- 7. Dual-Payment Refund Transactions (With Idempotency Key)
CREATE TABLE IF NOT EXISTS public.refund_transactions (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  return_request_id TEXT NOT NULL REFERENCES public.return_requests(id) ON DELETE RESTRICT,
  order_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  pharmacy_id TEXT NOT NULL,
  pharmacy_name TEXT NOT NULL,
  payment_recipient_type TEXT NOT NULL CHECK (payment_recipient_type IN ('pharmacy_direct', 'klinik_sasapay', 'intermediary')),
  payment_channel TEXT NOT NULL,
  original_tx_ref TEXT,
  refund_amount_kes NUMERIC(12,2) NOT NULL CHECK (refund_amount_kes > 0),
  refund_channel TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'DIRECT_PHARMACY_INSTRUCTED', 'INITIATED', 'COMPLETED', 'FAILED', 'REJECTED')),
  approved_by_id TEXT,
  approved_by_name TEXT,
  approved_at TIMESTAMPTZ,
  initiated_by_id TEXT,
  initiated_by_name TEXT,
  initiated_at TIMESTAMPTZ,
  refund_tx_ref TEXT,
  completed_at TIMESTAMPTZ,
  failure_reason TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Courier Delivery Liability Incidents (Strictly No Clinical/Rx Access)
CREATE TABLE IF NOT EXISTS public.delivery_incidents (
  id TEXT PRIMARY KEY,
  incident_code TEXT UNIQUE NOT NULL,
  delivery_task_id TEXT NOT NULL,
  order_id TEXT,
  order_code TEXT NOT NULL,
  courier_id TEXT,
  courier_name TEXT,
  pharmacy_id TEXT NOT NULL,
  pharmacy_name TEXT,
  customer_id TEXT,
  customer_name TEXT,
  incident_type TEXT NOT NULL CHECK (incident_type IN ('order_not_delivered', 'wrong_recipient', 'wrong_delivery_address', 'damaged_package', 'tampered_package', 'missing_package', 'delivery_delay', 'customer_unavailable', 'courier_misconduct')),
  reported_by_role TEXT NOT NULL CHECK (reported_by_role IN ('courier', 'pharmacy', 'customer', 'superadmin')),
  reported_by_id TEXT NOT NULL,
  reported_by_name TEXT NOT NULL,
  description TEXT NOT NULL,
  evidence_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'UNDER_INVESTIGATION', 'RESOLVED', 'CLOSED')),
  responsible_party TEXT CHECK (responsible_party IN ('courier_partner', 'pharmacy_partner', 'customer', 'platform', 'undetermined')),
  investigation_outcome TEXT,
  resolution TEXT,
  resolved_by_id TEXT,
  resolved_by_name TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Customer Data Protection / Privacy DSR Requests
CREATE TABLE IF NOT EXISTS public.privacy_requests (
  id TEXT PRIMARY KEY,
  request_code TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL,
  customer_id TEXT,
  requester_name TEXT NOT NULL,
  requester_email TEXT,
  requester_phone TEXT,
  request_type TEXT NOT NULL CHECK (request_type IN ('access_data', 'correct_data', 'delete_data', 'withdraw_consent', 'restrict_processing', 'data_portability', 'privacy_complaint')),
  details TEXT NOT NULL,
  identity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  identity_verified_by TEXT,
  identity_verified_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('SUBMITTED', 'IDENTITY_VERIFIED', 'UNDER_REVIEW', 'COMPLETED', 'PARTIALLY_FULFILLED', 'REJECTED_STATUTORY_RETENTION')),
  assigned_to_id TEXT,
  assigned_to_name TEXT,
  lawful_retention_basis TEXT,
  response_summary TEXT,
  due_date DATE NOT NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Compliance Settings & Configurable Placeholders
CREATE TABLE IF NOT EXISTS public.compliance_settings (
  id TEXT PRIMARY KEY,
  registered_legal_entity TEXT NOT NULL,
  registered_office_address TEXT NOT NULL,
  dpo_name_or_title TEXT NOT NULL,
  dpo_email TEXT NOT NULL,
  dpo_phone TEXT NOT NULL,
  support_email TEXT NOT NULL,
  support_phone TEXT NOT NULL,
  website_url TEXT NOT NULL,
  odpc_registration_status TEXT NOT NULL,
  odpc_registration_reference TEXT NOT NULL,
  ppb_regulatory_status TEXT NOT NULL,
  ppb_reference TEXT NOT NULL,
  updated_by_id TEXT,
  updated_by_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================
ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_compliance_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_settings ENABLE ROW LEVEL SECURITY;

-- Public Legal Policies: Only published versions are visible publicly
CREATE POLICY "public_read_legal_documents" ON public.legal_documents FOR SELECT USING (true);
CREATE POLICY "public_read_published_policy_versions" ON public.legal_document_versions FOR SELECT USING (status = 'published');
CREATE POLICY "superadmin_manage_policies" ON public.legal_document_versions FOR ALL USING ((auth.jwt() ->> 'role') = 'superadmin');

-- User Consents: Own read/insert only; SuperAdmin full read; NO delete/update on historical rows
CREATE POLICY "user_read_own_consents" ON public.user_consents FOR SELECT USING (auth.uid()::text = user_id OR (auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "user_insert_own_consents" ON public.user_consents FOR INSERT WITH CHECK (auth.uid()::text = user_id);

-- Pharmacy Compliance Profiles: Tenant-isolated + SuperAdmin
CREATE POLICY "pharmacy_own_compliance_read" ON public.pharmacy_compliance_profiles FOR SELECT USING (pharmacy_id = (auth.jwt() ->> 'pharmacy_id') OR (auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "pharmacy_own_compliance_upsert" ON public.pharmacy_compliance_profiles FOR INSERT WITH CHECK (pharmacy_id = (auth.jwt() ->> 'pharmacy_id'));
CREATE POLICY "pharmacy_own_compliance_update" ON public.pharmacy_compliance_profiles FOR UPDATE USING (pharmacy_id = (auth.jwt() ->> 'pharmacy_id') OR (auth.jwt() ->> 'role') = 'superadmin');

-- Return Requests: Customer owns own; Pharmacy sees assigned pharmacy; SuperAdmin sees all
CREATE POLICY "customer_own_returns" ON public.return_requests FOR SELECT USING (customer_id = (auth.jwt() ->> 'customer_id') OR pharmacy_id = (auth.jwt() ->> 'pharmacy_id') OR (auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "customer_create_returns" ON public.return_requests FOR INSERT WITH CHECK (customer_id = (auth.jwt() ->> 'customer_id'));

-- Privacy DSR Requests: Strictly requester own + SuperAdmin
CREATE POLICY "user_own_privacy_requests" ON public.privacy_requests FOR SELECT USING (auth.uid()::text = user_id OR (auth.jwt() ->> 'role') = 'superadmin');
CREATE POLICY "user_create_privacy_requests" ON public.privacy_requests FOR INSERT WITH CHECK (auth.uid()::text = user_id);

-- Delivery Incidents: Courier sees own assigned; Pharmacy sees own pharmacy; SuperAdmin sees all (never exposing Rx/clinical tables)
CREATE POLICY "scoped_delivery_incidents" ON public.delivery_incidents FOR SELECT USING (
  courier_id = (auth.jwt() ->> 'courier_id')
  OR pharmacy_id = (auth.jwt() ->> 'pharmacy_id')
  OR customer_id = (auth.jwt() ->> 'customer_id')
  OR (auth.jwt() ->> 'role') = 'superadmin'
);

-- Private Storage Bucket Policy Concept (afyaconnect-compliance-docs & afyaconnect-prescriptions)
-- Bucket public = false; accessible strictly via server-signed URLs after role/tenant check.
INSERT INTO storage.buckets (id, name, public)
VALUES ('afyaconnect-compliance-docs', 'afyaconnect-compliance-docs', false)
ON CONFLICT (id) DO NOTHING;
