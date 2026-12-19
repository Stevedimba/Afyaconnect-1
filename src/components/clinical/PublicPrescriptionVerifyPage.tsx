import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Clock,
  Building2,
  UserCheck,
  Calendar,
  Lock,
  Search,
  ArrowLeft,
  CheckCircle2,
  FileText,
  ExternalLink,
} from 'lucide-react';

interface VerificationResult {
  verified: boolean;
  document_reference?: string;
  verification_code?: string;
  document_type?: string;
  status?: string;
  validity_status?: string;
  facility_name?: string;
  facility_license_number?: string;
  prescriber_name?: string;
  prescriber_reg_number?: string;
  issued_at?: string;
  valid_until?: string;
  is_expired?: boolean;
  is_cancelled?: boolean;
  patient_name_masked?: string;
  privacy_shield?: string;
  error?: string;
}

interface Props {
  initialCode?: string | null;
  onReturnHome?: () => void;
}

export const PublicPrescriptionVerifyPage: React.FC<Props> = ({
  initialCode,
  onReturnHome,
}) => {
  const [searchInput, setSearchInput] = useState(initialCode || '');
  const [activeCode, setActiveCode] = useState(initialCode || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerificationResult | null>(null);

  const performVerification = async (codeToVerify: string) => {
    const trimmed = codeToVerify.trim();
    if (!trimmed) {
      setResult(null);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/prescriptions/verify/${encodeURIComponent(trimmed)}`);
      const data: VerificationResult = await res.json();
      setResult(data);
    } catch {
      setResult({
        verified: false,
        error: 'Unable to reach the AfyaConnect Verification Gateway. Please check your network connection.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeCode) {
      performVerification(activeCode);
    }
  }, [activeCode]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setActiveCode(searchInput.trim());
      window.history.replaceState({}, '', `/verify/${encodeURIComponent(searchInput.trim())}`);
    }
  };

  const formatEAT = (isoDate?: string): string => {
    if (!isoDate) return 'N/A';
    try {
      const d = new Date(isoDate);
      if (isNaN(d.getTime())) return isoDate;
      return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: 'Africa/Nairobi',
        timeZoneName: 'short',
      }).format(d);
    } catch {
      return isoDate;
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans">
      {/* Top Banner Navigation */}
      <header className="bg-slate-900 text-white border-b border-slate-800 py-3.5 px-4 sm:px-8">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center font-black text-white text-lg tracking-wider shadow-sm">
              AC
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white leading-tight">
                AfyaConnect Verification Portal
              </h1>
              <p className="text-[11px] text-slate-400">
                Official Digital Prescription & Clinical Document Authenticity Gateway
              </p>
            </div>
          </div>
          {onReturnHome && (
            <button
              type="button"
              onClick={onReturnHome}
              className="text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-8 space-y-6">
        {/* Verification Code Search Form */}
        <section className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
              Verify Digital Prescription or Clinical Document
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter verification code (e.g. AFYA-RX-8F32C0) or Ref (e.g. RX-2026-0102)"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-emerald-600 font-mono text-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !searchInput.trim()}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:bg-slate-300 disabled:cursor-not-allowed shadow-sm shrink-0 flex items-center gap-1.5"
              >
                {loading ? 'Verifying...' : 'Verify Authenticity'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Scanned the QR code on an AfyaConnect electronic document? The code is verified directly against the healthcare facility's clinical records.
            </p>
          </form>
        </section>

        {/* Loading State */}
        {loading && (
          <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-700">Validating cryptographic signature & status...</p>
          </div>
        )}

        {/* Verification Result Display */}
        {!loading && result && (
          <div className="space-y-6 animate-in fade-in">
            {/* Status Banner */}
            {result.verified ? (
              <div
                className={`p-6 rounded-2xl border-2 shadow-sm ${
                  result.is_cancelled
                    ? 'bg-rose-50 border-rose-500 text-rose-950'
                    : result.is_expired
                    ? 'bg-amber-50 border-amber-500 text-amber-950'
                    : 'bg-emerald-50 border-emerald-600 text-emerald-950'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {result.is_cancelled ? (
                      <div className="w-12 h-12 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <ShieldAlert className="w-7 h-7" />
                      </div>
                    ) : result.is_expired ? (
                      <div className="w-12 h-12 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <Clock className="w-7 h-7" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <ShieldCheck className="w-7 h-7" />
                      </div>
                    )}
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider block opacity-75">
                        Verification Status
                      </span>
                      <h2 className="text-xl font-extrabold tracking-tight">
                        {result.validity_status || (result.is_cancelled ? 'CANCELLED' : result.is_expired ? 'EXPIRED' : 'AUTHENTIC & VALID')}
                      </h2>
                      <p className="text-xs mt-0.5 opacity-90">
                        {result.is_cancelled
                          ? 'This document was cancelled and revoked by the issuing clinician. Do not dispense.'
                          : result.is_expired
                          ? 'The validity period for dispensing this prescription has expired.'
                          : 'This digital prescription was officially signed and issued by a registered practitioner via AfyaConnect.'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-white/80 border border-current">
                      {result.status}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-2xl border-2 border-rose-500 bg-rose-50 text-rose-950 shadow-sm flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-rose-950">Document Not Verified</h2>
                  <p className="text-xs text-rose-900 mt-1">
                    {result.error || 'The code provided does not correspond to any authentic AfyaConnect digital prescription or clinical continuity document.'}
                  </p>
                  <p className="text-[11px] text-rose-800 mt-2 font-medium">
                    Please ensure the verification code was typed correctly from the official PDF footer or QR code.
                  </p>
                </div>
              </div>
            )}

            {/* Document Details Cards if Verified */}
            {result.verified && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Identification & Dates Card */}
                <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-3.5">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                    <FileText className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Document Identification
                    </h3>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Document Type</span>
                      <span className="font-semibold text-slate-900">{result.document_type}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Document Reference</span>
                      <span className="font-mono font-bold text-slate-900">{result.document_reference}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Verification Code</span>
                      <span className="font-mono font-bold text-emerald-700">{result.verification_code}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Issued Timestamp (EAT)</span>
                      <span className="font-semibold text-slate-900">{formatEAT(result.issued_at)}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">Validity End Date</span>
                      <span className="font-semibold text-slate-900">{formatEAT(result.valid_until)}</span>
                    </div>
                  </div>
                </div>

                {/* Healthcare Provider & Prescriber Card */}
                <div className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-3.5">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                    <Building2 className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Issuing Facility & Prescriber
                    </h3>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Healthcare Facility</span>
                      <span className="font-bold text-slate-900 text-right">{result.facility_name}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Facility Licence No.</span>
                      <span className="font-mono font-semibold text-slate-800">{result.facility_license_number}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-50">
                      <span className="text-slate-500">Prescribing Practitioner</span>
                      <span className="font-bold text-slate-900 text-right">{result.prescriber_name}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500">KMPDC Registration No.</span>
                      <span className="font-mono font-semibold text-slate-800">{result.prescriber_reg_number}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Kenya Data Protection Act 2019 Privacy Notice */}
            {result.verified && (
              <div className="p-5 bg-slate-900 text-white rounded-2xl shadow-sm space-y-3 border border-slate-800">
                <div className="flex items-center gap-2 text-emerald-400">
                  <Lock className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Patient Privacy & Data Protection Compliance (KDPA 2019)
                  </span>
                </div>

                <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700 flex items-center justify-between text-xs">
                  <span className="text-slate-300">Protected Patient Name:</span>
                  <span className="font-mono font-bold text-emerald-300 tracking-wider">
                    {result.patient_name_masked || 'P*** P***'}
                  </span>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">
                  In compliance with Sections 29 & 30 of the <strong>Kenya Data Protection Act 2019</strong>, patient clinical diagnoses, medication lines, dosages, and contact telephone numbers are strictly protected and withheld from unauthenticated public verification.
                </p>
                <p className="text-[11px] text-slate-400">
                  Licensed pharmacy personnel can access the unmasked prescription, execute electronic dispensing, and record batch/expiry details by logging into the authenticated AfyaConnect Pharmacy Portal.
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-4 px-4 text-center text-xs text-slate-500">
        <p>
          AfyaConnect Health Cloud &bull; Cryptographically Verified Electronic Prescriptions &bull; Nairobi, Kenya
        </p>
      </footer>
    </div>
  );
};
