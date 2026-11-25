import React, { useState } from 'react';
import {
  FileCheck,
  ShieldCheck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { CounsellingConsentRecord, UserSession } from '../../types';
import { api } from '../../services/api';

interface CounsellingConsentAndNdaPanelProps {
  facilityId: string;
  facilityEmail?: string;
  currentUser: UserSession;
  consents: CounsellingConsentRecord[];
  bookings: any[];
  canSignNda: boolean;
  canRevokeConsent: boolean;
  onRefresh: () => void;
}

export const CounsellingConsentAndNdaPanel: React.FC<CounsellingConsentAndNdaPanelProps> = ({
  facilityId,
  facilityEmail,
  currentUser,
  consents,
  bookings,
  canSignNda,
  canRevokeConsent,
  onRefresh,
}) => {
  const [ndaForm, setNdaForm] = useState({
    counsellor_name: currentUser.name,
    centre_official_email: facilityEmail || currentUser.email,
    digital_signature: currentUser.name,
    signed_date: new Date().toISOString().slice(0, 10),
  });
  const [roiForm, setRoiForm] = useState({
    booking_case_id: bookings[0]?.id || '',
    authorising_person: '',
    recipient: '',
    information_authorized: '',
    purpose: '',
    expiry_date: '',
    digital_signature: '',
  });
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleSignNda = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.signCounsellorNda(facilityId, ndaForm);
      notify('Counsellor Non-Disclosure Statement executed and logged.');
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record Counsellor NDA.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordRoi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roiForm.booking_case_id) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.signCounsellingConsent(roiForm.booking_case_id, {
        consent_type: 'release_of_information',
        signer_name: roiForm.authorising_person,
        digital_signature: roiForm.digital_signature,
        roi_details: {
          authorising_person: roiForm.authorising_person,
          recipient: roiForm.recipient,
          information_authorized: roiForm.information_authorized,
          purpose: roiForm.purpose,
          date: new Date().toISOString().slice(0, 10),
          expiry_date: roiForm.expiry_date || undefined,
        },
      });
      notify('Release of Information (ROI) authorization recorded.');
      setRoiForm({
        booking_case_id: bookings[0]?.id || '',
        authorising_person: '',
        recipient: '',
        information_authorized: '',
        purpose: '',
        expiry_date: '',
        digital_signature: '',
      });
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to record Release of Information.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (consentId: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.revokeCounsellingConsent(consentId, 'Revoked via Consent Governance Desk');
      notify('Consent revoked cleanly under Kenya Data Protection Act, 2019.');
      onRefresh();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to revoke consent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      {errorMsg && <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800">{errorMsg}</div>}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {canSignNda && (
          <form onSubmit={handleSignNda} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Counsellor Non-Disclosure Statement (NDA)</span>
            </h3>
            <p className="text-slate-600">
              All counsellors and intake personnel must execute confidentiality commitments binding under Kenya Data Protection Act 2019.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Counsellor Name</label>
                <input
                  type="text"
                  value={ndaForm.counsellor_name}
                  onChange={(e) => setNdaForm((p) => ({ ...p, counsellor_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Centre Official Email</label>
                <input
                  type="email"
                  value={ndaForm.centre_official_email}
                  onChange={(e) => setNdaForm((p) => ({ ...p, centre_official_email: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Digital Signature</label>
                <input
                  type="text"
                  value={ndaForm.digital_signature}
                  onChange={(e) => setNdaForm((p) => ({ ...p, digital_signature: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  required
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={ndaForm.signed_date}
                  onChange={(e) => setNdaForm((p) => ({ ...p, signed_date: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold cursor-pointer">
              Sign Counsellor NDA
            </button>
          </form>
        )}

        {/* Release of Information (ROI) */}
        <form onSubmit={handleRecordRoi} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-emerald-600" />
            <span>Release of Information (ROI) Authorization</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Counselling Booking</label>
              <select
                value={roiForm.booking_case_id}
                onChange={(e) => setRoiForm((p) => ({ ...p, booking_case_id: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                required
              >
                <option value="">Select booking...</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference} · {b.client_display_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Authorising Person</label>
              <input
                type="text"
                value={roiForm.authorising_person}
                onChange={(e) => setRoiForm((p) => ({ ...p, authorising_person: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Recipient (Person / Facility)</label>
              <input
                type="text"
                value={roiForm.recipient}
                onChange={(e) => setRoiForm((p) => ({ ...p, recipient: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Purpose &amp; Expiry Date</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={roiForm.purpose}
                  onChange={(e) => setRoiForm((p) => ({ ...p, purpose: e.target.value }))}
                  placeholder="Purpose"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                  required
                />
                <input
                  type="date"
                  value={roiForm.expiry_date}
                  onChange={(e) => setRoiForm((p) => ({ ...p, expiry_date: e.target.value }))}
                  className="px-2 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={roiForm.information_authorized}
                onChange={(e) => setRoiForm((p) => ({ ...p, information_authorized: e.target.value }))}
                placeholder="Specific information authorised for release"
                className="px-3 py-2 border border-slate-300 rounded-lg"
                required
              />
              <input
                type="text"
                value={roiForm.digital_signature}
                onChange={(e) => setRoiForm((p) => ({ ...p, digital_signature: e.target.value }))}
                placeholder="Authorising digital signature"
                className="px-3 py-2 border border-slate-300 rounded-lg font-mono"
                required
              />
            </div>
          </div>
          <button type="submit" disabled={busy || bookings.length === 0} className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-semibold cursor-pointer">
            Record ROI Authorization
          </button>
        </form>
      </div>

      {/* Consent & NDA Audit Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
          Consent, Guardian Assent, NDA &amp; ROI Ledger ({consents.length})
        </div>
        {consents.length === 0 ? (
          <div className="p-8 text-center text-slate-500">No consent or NDA records captured yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {consents.map((c) => (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">
                    {c.consent_type.replace(/_/g, ' ').toUpperCase()} ({c.consent_version}) · Signer: {c.signer_name} ({c.signer_role})
                  </div>
                  <div className="text-slate-600">
                    {c.client_code ? `Client ${c.client_code} · ` : ''}
                    Signature: <span className="font-mono">{c.digital_signature}</span> · Status:{' '}
                    <strong className={c.status === 'signed' ? 'text-emerald-700' : 'text-rose-700'}>
                      {c.status.toUpperCase()}
                    </strong>
                    {c.revocation_reason ? ` (${c.revocation_reason})` : ''}
                  </div>
                </div>
                {canRevokeConsent && c.status === 'signed' && c.consent_type !== 'counsellor_nda' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRevoke(c.id)}
                    className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Revoke Consent</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
