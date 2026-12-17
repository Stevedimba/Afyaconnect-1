import React from 'react';
import { X, ShieldCheck, FileText, Lock, AlertTriangle, CheckCircle2, Building2, Phone } from 'lucide-react';

interface LegalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<LegalModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl border border-slate-200 w-full flex flex-col animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">AfyaConnect Privacy Policy</h3>
              <p className="text-[11px] text-slate-400">
                Built with Kenya healthcare privacy and regulatory requirements in mind
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto text-xs text-slate-700 space-y-4 leading-relaxed">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 text-[11px]">
            <strong>Kenya Data Protection Act 2019 Notice:</strong> Klinik Telehealth and AfyaConnect handle health records, identity documents, and prescription data as sensitive personal data under strict purpose limitation, confidentiality, and technical safeguards.
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              1. Information We Collect
            </h4>
            <p>
              To deliver clinical pharmacy access, prescription quotation, and verified medicine dispatch, AfyaConnect collects:
            </p>
            <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-600">
              <li><strong>Patient &amp; Customer Information:</strong> Legal name, verified Kenyan phone number (+254), optional email, delivery address/town/county, date of birth, and dependant details.</li>
              <li><strong>Prescription &amp; Clinical Data:</strong> Uploaded medical doctor scripts, scripted medicine details, clinical notes, dosage instructions, and two-way pharmacist clarification messages.</li>
              <li><strong>Pharmacy &amp; Practitioner Credentials:</strong> PPB premises registration numbers, superintendent pharmacist licenses, staff roles, and facility physical premises.</li>
              <li><strong>Logistics Data:</strong> Delivery location coordinates, handover verification pins (OTPs), and courier assignment tracking for active fulfillment tasks only.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              2. Lawful Basis &amp; Purpose of Processing
            </h4>
            <p>
              We process personal and health data strictly for:
            </p>
            <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-600">
              <li>Facilitating clinical pharmacist prescription review, stock verification, and itemised quotation.</li>
              <li>Dispensary packaging and handover authentication complying with Kenya Pharmacy and Poisons Board standards.</li>
              <li>Processing secure digital payments via licensed payment service providers (Safaricom M-Pesa / Bank rails).</li>
              <li>Maintaining immutable dispensary audit trails for patient safety and regulatory accountability.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              3. Strict Multi-Tenant Isolation &amp; Role-Based Access Control
            </h4>
            <p>
              AfyaConnect enforces cryptographic separation and Row Level Security (RLS) across three distinct boundaries:
            </p>
            <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-600">
              <li><strong>Facility Staff:</strong> Only pharmacists and assistants authorized by an approved facility can inspect tickets assigned to their premises.</li>
              <li><strong>Customers:</strong> Patients can only access their own uploaded scripts, quotations, and health profiles.</li>
              <li><strong>Fleet Couriers:</strong> Delivery riders never have access to patient clinical histories, diagnoses, or prescriptions. Couriers receive only delivery address coordinates and single-use handover OTPs.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              4. Zero Commercial Sale of Health Data
            </h4>
            <p>
              AfyaConnect does not sell, rent, or monetize patient medical records, contact numbers, or health histories to third-party advertisers or insurance brokers.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              5. Your Rights as a Data Subject
            </h4>
            <p>
              Under Kenya DPA 2019, you have the right to request access to your personal data, rectify inaccurate records, withdraw optional marketing consent at any time, or request account closure subject to medical record retention laws.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Policy Version: 2026.1 (Effective November 2026)</span>
            <span>Data Controller: Klinik Telehealth Ltd</span>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            I Understand &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const TermsOfServiceModal: React.FC<LegalModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-slate-950/80 backdrop-blur-sm items-start sm:items-center overflow-y-auto overflow-x-hidden p-2 sm:p-4">
      <div className="bg-white shadow-2xl border border-slate-200 w-full flex flex-col animate-in fade-in zoom-in-95 duration-150 rounded-xl max-w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[92dvh] overflow-y-auto overflow-x-hidden">
        {/* Header */}
        <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">AfyaConnect Terms of Service</h3>
              <p className="text-[11px] text-slate-400">
                Operating rules for clinical pharmacy, telehealth, and delivery services
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto text-xs text-slate-700 space-y-4 leading-relaxed">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-950 text-[11px] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Emergency Medical Notice:</strong> AfyaConnect is an elective pharmacy telehealth and medication access platform. In life-threatening medical emergencies, please immediately visit the nearest emergency hospital or dial 999 / 112.
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              1. Platform Nature &amp; Scope
            </h4>
            <p>
              AfyaConnect, operated by Klinik Telehealth Ltd, provides digital technology infrastructure connecting verified clinical pharmacies, patients, licensed healthcare professionals, and contracted delivery fleets across Kenya.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              2. Prescription Medication &amp; Pharmacist Clinical Authority
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-600">
              <li>All prescription-only medicines (POM) require a legitimate prescription issued by a recognized practitioner registered with the Kenya Medical Practitioners and Dentists Council (KMPDC).</li>
              <li>The dispensing pharmacist retains full statutory clinical independence to clarify dosages, suggest equivalent generic alternatives, or decline dispensing where contraindicated.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              3. Transparent Itemised Quotations &amp; Payments
            </h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-600">
              <li>Pharmacies issue itemised quotes displaying medicine unit prices, distance-based delivery fees, and platform service fees in Kenya Shillings (KES).</li>
              <li>Customers have the absolute right to accept, decline, or request clinical clarifications on any quotation before payment.</li>
              <li>Payments are processed securely via verified M-Pesa or bank transfer settlement channels.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              4. Safe Delivery &amp; Handover Protocol
            </h4>
            <p>
              Deliveries require single-use 6-digit Handover OTP verification between customer and rider to verify custody transfer. For pharmacy self-pickup, dispensary staff inspect valid legal identification before release.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-1">
              5. Governing Law
            </h4>
            <p>
              These terms are governed by the laws of the Republic of Kenya, including the Health Act 2017, the Pharmacy and Poisons Act (Cap 244), and the Data Protection Act 2019.
            </p>
          </div>

          <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Terms Version: 2026.1 (Effective November 2026)</span>
            <span>Klinik Telehealth Ltd • Nairobi, Kenya</span>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            I Agree &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
