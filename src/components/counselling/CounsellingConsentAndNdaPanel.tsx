import React, { useState } from 'react';
import {
  FileCheck,
  ShieldCheck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { CounsellingConsentRecord, UserSession } from '../../types';
import { api } from '../../services/api';
import {
  emitAppToast,
  isValidEmail,
  sanitizeFriendlyErrorMessage,
  useCreateForm,
} from '../../hooks/useCreateForm';
import {
  FormBannerError,
  FormFieldError,
  FormSubmitButton,
  getInputErrorClass,
} from '../common/FormError';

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
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const ndaFormHook = useCreateForm<
    'counsellor_name' | 'centre_official_email' | 'digital_signature' | 'signed_date'
  >();
  const roiFormHook = useCreateForm<
    'booking_case_id' | 'authorising_person' | 'recipient' | 'purpose' | 'information_authorized' | 'digital_signature'
  >();

  const notify = (msg: string) => {
    setSuccessMsg(msg);
    emitAppToast(msg, 'success');
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleSignNda = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = ndaFormHook.validateFields([
      { field: 'counsellor_name', value: ndaForm.counsellor_name, required: true },
      {
        field: 'centre_official_email',
        value: ndaForm.centre_official_email,
        required: true,
        custom: (v) => (!isValidEmail(v) ? 'Enter a valid email address' : null),
      },
      { field: 'digital_signature', value: ndaForm.digital_signature, required: true },
      { field: 'signed_date', value: ndaForm.signed_date, required: true },
    ]);
    if (!valid) return;

    await ndaFormHook.runSubmit(async () => {
      await api.signCounsellorNda(facilityId, ndaForm);
      notify('Counsellor Non-Disclosure Statement executed and logged.');
      onRefresh();
    });
  };

  const handleRecordRoi = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const valid = roiFormHook.validateFields([
      { field: 'booking_case_id', value: roiForm.booking_case_id, required: true },
      { field: 'authorising_person', value: roiForm.authorising_person, required: true },
      { field: 'recipient', value: roiForm.recipient, required: true },
      { field: 'purpose', value: roiForm.purpose, required: true },
      { field: 'information_authorized', value: roiForm.information_authorized, required: true },
      { field: 'digital_signature', value: roiForm.digital_signature, required: true },
    ]);
    if (!valid) return;

    await roiFormHook.runSubmit(async () => {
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
      roiFormHook.resetFormState();
      onRefresh();
    });
  };

  const handleRevoke = async (consentId: string) => {
    if (revokingId) return;
    setRevokingId(consentId);
    setErrorMsg(null);
    try {
      await api.revokeCounsellingConsent(consentId, 'Revoked via Consent Governance Desk');
      notify('Consent revoked cleanly under Kenya Data Protection Act, 2019.');
      onRefresh();
    } catch (err: any) {
      const friendly = sanitizeFriendlyErrorMessage(err?.message);
      setErrorMsg(friendly);
      emitAppToast(friendly, 'error');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <FormBannerError message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {canSignNda && (
          <form
            ref={ndaFormHook.formRef}
            noValidate
            onSubmit={handleSignNda}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Counsellor Non-Disclosure Statement (NDA)</span>
            </h3>
            <p className="text-slate-600">
              All counsellors and intake personnel must execute confidentiality commitments binding under Kenya Data Protection Act 2019.
            </p>
            <FormBannerError
              message={ndaFormHook.fieldErrors.form}
              onDismiss={() => ndaFormHook.clearFieldError('form')}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Counsellor Name</label>
                <input
                  type="text"
                  name="counsellor_name"
                  value={ndaForm.counsellor_name}
                  onChange={(e) => {
                    setNdaForm((p) => ({ ...p, counsellor_name: e.target.value }));
                    ndaFormHook.clearFieldError('counsellor_name');
                  }}
                  className={getInputErrorClass(
                    Boolean(ndaFormHook.fieldErrors.counsellor_name),
                    'w-full px-3 py-2 border rounded-lg'
                  )}
                />
                <FormFieldError message={ndaFormHook.fieldErrors.counsellor_name} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Centre Official Email</label>
                <input
                  type="email"
                  name="centre_official_email"
                  value={ndaForm.centre_official_email}
                  onChange={(e) => {
                    setNdaForm((p) => ({ ...p, centre_official_email: e.target.value }));
                    ndaFormHook.clearFieldError('centre_official_email');
                  }}
                  className={getInputErrorClass(
                    Boolean(ndaFormHook.fieldErrors.centre_official_email),
                    'w-full px-3 py-2 border rounded-lg'
                  )}
                />
                <FormFieldError message={ndaFormHook.fieldErrors.centre_official_email} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Digital Signature</label>
                <input
                  type="text"
                  name="digital_signature"
                  value={ndaForm.digital_signature}
                  onChange={(e) => {
                    setNdaForm((p) => ({ ...p, digital_signature: e.target.value }));
                    ndaFormHook.clearFieldError('digital_signature');
                  }}
                  className={getInputErrorClass(
                    Boolean(ndaFormHook.fieldErrors.digital_signature),
                    'w-full px-3 py-2 border rounded-lg font-mono'
                  )}
                />
                <FormFieldError message={ndaFormHook.fieldErrors.digital_signature} />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  name="signed_date"
                  value={ndaForm.signed_date}
                  onChange={(e) => {
                    setNdaForm((p) => ({ ...p, signed_date: e.target.value }));
                    ndaFormHook.clearFieldError('signed_date');
                  }}
                  className={getInputErrorClass(
                    Boolean(ndaFormHook.fieldErrors.signed_date),
                    'w-full px-3 py-2 border rounded-lg'
                  )}
                />
                <FormFieldError message={ndaFormHook.fieldErrors.signed_date} />
              </div>
            </div>
            <FormSubmitButton
              isSubmitting={ndaFormHook.isSubmitting}
              isSlow={ndaFormHook.isSlow}
              label="Sign Counsellor NDA"
              loadingLabel="Signing NDA..."
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
            />
          </form>
        )}

        {/* Release of Information (ROI) */}
        <form
          ref={roiFormHook.formRef}
          noValidate
          onSubmit={handleRecordRoi}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-emerald-600" />
            <span>Release of Information (ROI) Authorization</span>
          </h3>
          <FormBannerError
            message={roiFormHook.fieldErrors.form}
            onDismiss={() => roiFormHook.clearFieldError('form')}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Counselling Booking</label>
              <select
                name="booking_case_id"
                value={roiForm.booking_case_id}
                onChange={(e) => {
                  setRoiForm((p) => ({ ...p, booking_case_id: e.target.value }));
                  roiFormHook.clearFieldError('booking_case_id');
                }}
                className={getInputErrorClass(
                  Boolean(roiFormHook.fieldErrors.booking_case_id),
                  'w-full px-3 py-2 border rounded-lg bg-white'
                )}
              >
                <option value="">Select booking...</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_reference} · {b.client_display_name}
                  </option>
                ))}
              </select>
              <FormFieldError message={roiFormHook.fieldErrors.booking_case_id} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Authorising Person</label>
              <input
                type="text"
                name="authorising_person"
                value={roiForm.authorising_person}
                onChange={(e) => {
                  setRoiForm((p) => ({ ...p, authorising_person: e.target.value }));
                  roiFormHook.clearFieldError('authorising_person');
                }}
                className={getInputErrorClass(
                  Boolean(roiFormHook.fieldErrors.authorising_person),
                  'w-full px-3 py-2 border rounded-lg'
                )}
              />
              <FormFieldError message={roiFormHook.fieldErrors.authorising_person} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Recipient (Person / Facility)</label>
              <input
                type="text"
                name="recipient"
                value={roiForm.recipient}
                onChange={(e) => {
                  setRoiForm((p) => ({ ...p, recipient: e.target.value }));
                  roiFormHook.clearFieldError('recipient');
                }}
                className={getInputErrorClass(
                  Boolean(roiFormHook.fieldErrors.recipient),
                  'w-full px-3 py-2 border rounded-lg'
                )}
              />
              <FormFieldError message={roiFormHook.fieldErrors.recipient} />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Purpose &amp; Expiry Date</label>
              <div className="flex gap-2">
                <div className="flex-1">
                  <input
                    type="text"
                    name="purpose"
                    value={roiForm.purpose}
                    onChange={(e) => {
                      setRoiForm((p) => ({ ...p, purpose: e.target.value }));
                      roiFormHook.clearFieldError('purpose');
                    }}
                    placeholder="Purpose"
                    className={getInputErrorClass(
                      Boolean(roiFormHook.fieldErrors.purpose),
                      'w-full px-3 py-2 border rounded-lg'
                    )}
                  />
                  <FormFieldError message={roiFormHook.fieldErrors.purpose} />
                </div>
                <input
                  type="date"
                  value={roiForm.expiry_date}
                  onChange={(e) => setRoiForm((p) => ({ ...p, expiry_date: e.target.value }))}
                  className="px-2 py-2 border border-slate-300 rounded-lg h-fit"
                />
              </div>
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <input
                  type="text"
                  name="information_authorized"
                  value={roiForm.information_authorized}
                  onChange={(e) => {
                    setRoiForm((p) => ({ ...p, information_authorized: e.target.value }));
                    roiFormHook.clearFieldError('information_authorized');
                  }}
                  placeholder="Specific information authorised for release"
                  className={getInputErrorClass(
                    Boolean(roiFormHook.fieldErrors.information_authorized),
                    'w-full px-3 py-2 border rounded-lg'
                  )}
                />
                <FormFieldError message={roiFormHook.fieldErrors.information_authorized} />
              </div>
              <div>
                <input
                  type="text"
                  name="digital_signature"
                  value={roiForm.digital_signature}
                  onChange={(e) => {
                    setRoiForm((p) => ({ ...p, digital_signature: e.target.value }));
                    roiFormHook.clearFieldError('digital_signature');
                  }}
                  placeholder="Authorising digital signature"
                  className={getInputErrorClass(
                    Boolean(roiFormHook.fieldErrors.digital_signature),
                    'w-full px-3 py-2 border rounded-lg font-mono'
                  )}
                />
                <FormFieldError message={roiFormHook.fieldErrors.digital_signature} />
              </div>
            </div>
          </div>
          <FormSubmitButton
            isSubmitting={roiFormHook.isSubmitting}
            isSlow={roiFormHook.isSlow}
            disabled={bookings.length === 0}
            label="Record ROI Authorization"
            loadingLabel="Recording..."
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-2 disabled:opacity-60"
          />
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
                    disabled={revokingId === c.id}
                    onClick={() => handleRevoke(c.id)}
                    className="px-3 py-1.5 border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-lg font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>{revokingId === c.id ? 'Revoking...' : 'Revoke Consent'}</span>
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
