import React, { useState } from 'react';
import {
  ShieldCheck,
  FileText,
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  Layers,
  FileCheck,
  AlertCircle,
  Eye,
} from 'lucide-react';
import { emitAppToast } from '../../hooks/useCreateForm';

export const DigitalHealthCertificationCentre: React.FC = () => {
  const [activeSection, setActiveSection] = useState<'attestation' | 'requirements' | 'architecture' | 'odpc' | 'risk'>('attestation');

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-5 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Kenya Digital Health Certification Centre
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Compliance dossier under Kenya 2025 Digital Health (HIM Procedures) Regulations & PPB Good Pharmacy Practice 2026
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
            Status: Pilot Certified (Level 1)
          </span>
          <button
            onClick={() => emitAppToast('Exporting full regulatory certification binder PDF...', 'success')}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Regulatory Binder</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs border-b border-slate-100">
        {[
          { id: 'attestation', label: 'Self-Attestation Statement' },
          { id: 'requirements', label: 'System Manual & Specifications' },
          { id: 'architecture', label: 'Architecture & Data Flow' },
          { id: 'odpc', label: 'ODPC Data Protection Pack' },
          { id: 'risk', label: 'Risk Assessment & Incident Plan' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSection(tab.id as any)}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="space-y-4 text-xs text-slate-700">
        {activeSection === 'attestation' && (
          <div className="space-y-4 p-4 rounded-xl border border-emerald-200 bg-emerald-50/40">
            <div className="flex items-center gap-2 text-emerald-950 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>Digital Health Solution Self-Attestation Report</span>
            </div>
            <p className="leading-relaxed">
              Klinik Telehealth certifies that the <strong>AfyaCare Platform</strong> complies with the Digital Health Act, 2023, Kenya Data Protection Act, 2019, and the Pharmacy and Poisons Board (PPB) Good Pharmacy Practice (GPP) Guidelines published in September 2026.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px]">
              <div className="p-3 bg-white rounded border border-slate-200 space-y-1">
                <span className="text-slate-400 block font-sans">ODPC Registration No.</span>
                <span className="font-bold text-slate-900">ODPC/DPO/REG/2025/0819</span>
              </div>
              <div className="p-3 bg-white rounded border border-slate-200 space-y-1">
                <span className="text-slate-400 block font-sans">PPB E-Health Interoperability Code</span>
                <span className="font-bold text-slate-900">PPB-EH-AFYA-KE-2026</span>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'requirements' && (
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">System Requirements & Specifications (SRS)</h3>
            <div className="space-y-2">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <strong>1. Multitenancy Isolation:</strong> Complete logical partition of patient records per independent registered pharmacy business (`pharmacy_id`). Cross-tenant access is programmatically rejected with 403 Forbidden and sealed audit records.
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <strong>2. Controlled Prescription Lifecycle:</strong> Linear progression: `Created` ➔ `Pending Verification` ➔ `Verified` ➔ `Dispensed` ➔ `Completed`. Technicians and Assistants are strictly blocked from clinical sign-off.
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <strong>3. Non-Dismissible Clinical CDSS:</strong> All drug-drug interactions, severe allergies, and contraindications require active pharmacist review and typed clinical rationale.
              </div>
            </div>
          </div>
        )}

        {activeSection === 'architecture' && (
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">Architecture & Secure Data Flow</h3>
            <div className="p-4 bg-slate-900 text-white rounded-xl space-y-2 font-mono text-[11px]">
              <div>KLINIK CLOUD PLATFORM (Kenya Data Residency)</div>
              <div>├── Identity & Access Management (OAuth 2.0 / Bearer Tokens / ABAC)</div>
              <div>├── Immutable Security Log (Append-only SHA-256 Audit Trail)</div>
              <div>├── RP Digital Communications Gateway (Voice DID, SMS, WhatsApp)</div>
              <div>└── Tenant DB Instances (Strict Facility &amp; Supabase RLS Isolation)</div>
            </div>
          </div>
        )}

        {activeSection === 'odpc' && (
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">Kenya ODPC Data Protection & Patient Rights Compliance</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                <span className="font-semibold text-slate-900 block">Section 26: Right to Be Informed</span>
                <p className="text-[11px] text-slate-600">Explicit privacy policy and granular consent capture on intake.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded border border-slate-200 space-y-1">
                <span className="font-semibold text-slate-900 block">Section 40: Right to Erasure / Portability</span>
                <p className="text-[11px] text-slate-600">Built-in Data Subject Request (DSR) centre with audit controls.</p>
              </div>
            </div>
          </div>
        )}

        {activeSection === 'risk' && (
          <div className="space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">Clinical Risk Assessment & Incident Response Matrix</h3>
            <div className="space-y-2">
              <div className="p-3 bg-rose-50 border border-rose-200 rounded text-rose-950">
                <strong>Severity 1 (Patient Safety Hazard):</strong> Immediate system lock of offending batch, instant push notification to supervising pharmacist, and automatic notification to PPB Pharmacovigilance.
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded text-amber-950">
                <strong>Severity 2 (Unauthorized Data Access Attempt):</strong> Immediate IP ban, token revocation, and high-severity notification dispatched to Klinik Platform Security Officer.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
